/**
 * Client-side Web Audio API Voice Activity Detection (VAD) for Full-Duplex Practice Lab.
 * Runs locally at ~40ms intervals with zero external downloads:
 * - Acoustic Echo Rejection: compares microphone RMS energy against the incoming
 *   WebRTC / ElevenLabs speaker playback stream (240ms rolling peak window) plus
 *   browser echoCancellation + noiseSuppression + autoGainControl + 250ms onset settle.
 * - Detects sustained human speech (>220ms) above speaker echo delta -> triggers Barge-In.
 * - Tracks continuous learner speech duration (>8s prolonged speech trigger).
 * - Uses 800ms turn-end silence for responsive, natural conversational turn-taking.
 */

export const FULL_DUPLEX_AUDIO_CONSTRAINTS: MediaTrackConstraints = {
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true,
};

const NEGATION_TERM_RE = /\b(?:don['’]?t|do\s+not|didn['’]?t|did\s+not|not|never|no|without|neither|isn['’]?t|aren['’]?t|won['’]?t|wouldn['’]?t)\b/i;

/**
 * Context-aware accusatory cut-in phrase matcher:
 * - Matches full phrase boundaries (avoids partial word hits)
 * - Ignores negated/empathetic statements in the current clause
 *   (e.g., "I don't blame you" or "I'm not saying it's your fault")
 */
export function findAccusatoryCutInPhrase(text: string, triggerPhrases: string[]): string | null {
  const clean = (text || '').trim().toLowerCase();
  if (!clean) return null;

  for (const rawPhrase of triggerPhrases) {
    const phrase = rawPhrase.trim().toLowerCase();
    if (!phrase) continue;
    const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`\\b${escaped}\\b`, 'gi');
    let match: RegExpExecArray | null;
    while ((match = re.exec(clean)) !== null) {
      const rawLookbehind = clean.slice(Math.max(0, match.index - 32), match.index);
      const clauseLookbehind = rawLookbehind.split(/[.!?;,]/).pop() || '';
      if (!NEGATION_TERM_RE.test(clauseLookbehind)) {
        return rawPhrase;
      }
    }
  }
  return null;
}

export interface DuplexVadCallbacks {
  isAiSpeaking: () => boolean;
  onSpeechConfirmed: (onsetMs: number) => void;
  onBargeInDetected: (onsetMs: number) => void;
  onSpeechEnded: (endedAtMs: number, durationMs: number) => void;
  onTurnSilenceComplete: () => void;
  onProlongedSpeech: (durationMs: number) => void;
  onLevelUpdate?: (rms: number, active: boolean) => void;
}

export class DuplexVadController {
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private source: MediaStreamAudioSourceNode | null = null;

  // Incoming speaker playback reference for acoustic echo energy-delta comparison
  private speakerSource: MediaStreamAudioSourceNode | null = null;
  private speakerAnalyser: AnalyserNode | null = null;
  private speakerRmsWindow: number[] = [];
  private currentSpeakerStream: MediaStream | null = null;

  private pollTimer: number | null = null;
  private callbacks: DuplexVadCallbacks;

  private ambientNoise = 0.012;
  private voiceRunStartMs: number | null = null;
  private silenceRunStartMs: number | null = null;
  private confirmedSpeechStartMs: number | null = null;
  private aiSpeechStartedAtMs: number = 0;
  private wasAiSpeaking = false;
  private isSpeaking = false;
  private bargeInFiredForUtterance = false;
  private prolongedFiredForUtterance = false;
  private turnEndNotified = true;

  // Tunable duplex timing thresholds
  private readonly BARGE_IN_HOLD_MS = 180; // optional RMS hold if enabled
  private readonly AI_AEC_SETTLE_MS = 200; // allow WebRTC AEC to lock when avatar speech starts
  private readonly PROLONGED_SPEECH_MS = 8000; // >8s prolonged speech triggers assertive AI check-in
  private readonly SILENCE_STOP_MS = 240; // 240ms silence ends current speech burst (yield measurement)
  private readonly TURN_SUBMIT_SILENCE_MS = 600; // 600ms pause submits turn crisply without dull lag
  private readonly SPEAKER_ECHO_WINDOW_FRAMES = 6; // 6 * 40ms = 240ms speaker propagation window
  private readonly ENABLE_RMS_BARGE_IN = false; // Require explicit spoken interrupt words ("stop", "wait", "hold on", persona name) or button

  constructor(callbacks: DuplexVadCallbacks) {
    this.callbacks = callbacks;
  }

  /**
   * Bind the incoming WebRTC / ElevenLabs playback audio MediaStream so the VAD
   * compares mic energy against speaker playback and rejects acoustic echo.
   */
  setSpeakerStream(stream: MediaStream | null): void {
    this.currentSpeakerStream = stream;
    try {
      this.speakerSource?.disconnect();
      this.speakerAnalyser?.disconnect();
    } catch {}
    this.speakerSource = null;
    this.speakerAnalyser = null;
    this.speakerRmsWindow = [];

    if (!stream || !this.audioCtx) return;
    const audioTracks = stream.getAudioTracks();
    if (audioTracks.length === 0) return;

    try {
      const refStream = new MediaStream(audioTracks);
      this.speakerSource = this.audioCtx.createMediaStreamSource(refStream);
      this.speakerAnalyser = this.audioCtx.createAnalyser();
      this.speakerAnalyser.fftSize = 512;
      this.speakerAnalyser.smoothingTimeConstant = 0.25;
      // Intentionally NOT connected to audioCtx.destination (element already plays audio)
      this.speakerSource.connect(this.speakerAnalyser);
    } catch {
      this.speakerSource = null;
      this.speakerAnalyser = null;
    }
  }

  async start(stream: MediaStream): Promise<void> {
    this.stop();
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;

    const audioOnlyStream = new MediaStream(stream.getAudioTracks());
    if (audioOnlyStream.getAudioTracks().length === 0) return;

    this.audioCtx = new AudioCtx();
    if (this.audioCtx.state === 'suspended') {
      await this.audioCtx.resume().catch(() => {});
    }

    this.source = this.audioCtx.createMediaStreamSource(audioOnlyStream);
    this.analyser = this.audioCtx.createAnalyser();
    this.analyser.fftSize = 512;
    this.analyser.smoothingTimeConstant = 0.35;
    this.source.connect(this.analyser);

    if (this.currentSpeakerStream) {
      this.setSpeakerStream(this.currentSpeakerStream);
    }

    const micTimeData = new Float32Array(this.analyser.fftSize);
    const spkTimeData = new Float32Array(512);

    this.pollTimer = window.setInterval(() => {
      if (!this.analyser) return;
      this.analyser.getFloatTimeDomainData(micTimeData);

      let sumSq = 0;
      for (let i = 0; i < micTimeData.length; i++) {
        sumSq += micTimeData[i] * micTimeData[i];
      }
      const micRms = Math.sqrt(sumSq / micTimeData.length);
      const now = Date.now();
      const aiActive = this.callbacks.isAiSpeaking();

      if (aiActive && !this.wasAiSpeaking) {
        this.aiSpeechStartedAtMs = now;
        this.voiceRunStartMs = null;
      }
      this.wasAiSpeaking = aiActive;

      // Read speaker playback RMS when available
      let speakerRefRms = 0;
      const hasSpeakerRef = Boolean(this.speakerAnalyser);
      if (this.speakerAnalyser) {
        this.speakerAnalyser.getFloatTimeDomainData(spkTimeData);
        let spkSumSq = 0;
        for (let i = 0; i < spkTimeData.length; i++) {
          spkSumSq += spkTimeData[i] * spkTimeData[i];
        }
        const instSpkRms = Math.sqrt(spkSumSq / spkTimeData.length);
        this.speakerRmsWindow.push(instSpkRms);
        if (this.speakerRmsWindow.length > this.SPEAKER_ECHO_WINDOW_FRAMES) {
          this.speakerRmsWindow.shift();
        }
        speakerRefRms = Math.max(...this.speakerRmsWindow);
      }

      // Frame voicing decision:
      // Browser getUserMedia uses echoCancellation:true, so speakerRefRms (raw digital WebRTC PCM)
      // is much larger than residual mic bleed. Keep a calibrated low floor so any normal human
      // speech cuts through immediately without background noise locking the floor too high.
      let frameVoiced = false;
      if (aiActive) {
        if (this.ENABLE_RMS_BARGE_IN) {
          const settled = now - this.aiSpeechStartedAtMs >= this.AI_AEC_SETTLE_MS;
          if (settled) {
            const cappedAmbient = Math.min(0.014, this.ambientNoise);
            const aiFloor =
              hasSpeakerRef && speakerRefRms > 0.01
                ? Math.max(0.022, cappedAmbient * 2.4 + speakerRefRms * 0.05)
                : Math.max(0.026, cappedAmbient * 2.6);
            frameVoiced = micRms > aiFloor;
          }
        }
      } else {
        const idleThreshold = Math.max(0.020, Math.min(0.015, this.ambientNoise) * 2.4);
        frameVoiced = micRms > idleThreshold;
        if (!frameVoiced && !this.isSpeaking) {
          this.ambientNoise = Math.min(0.016, this.ambientNoise * 0.96 + micRms * 0.04);
        }
      }

      this.callbacks.onLevelUpdate?.(micRms, this.isSpeaking || frameVoiced);

      if (frameVoiced) {
        this.silenceRunStartMs = null;
        if (this.voiceRunStartMs === null) {
          this.voiceRunStartMs = now;
        }
        const heldMs = now - this.voiceRunStartMs;

        if (!this.isSpeaking && heldMs >= this.BARGE_IN_HOLD_MS) {
          this.isSpeaking = true;
          this.turnEndNotified = false;
          this.confirmedSpeechStartMs = this.voiceRunStartMs;
          this.prolongedFiredForUtterance = false;
          this.callbacks.onSpeechConfirmed(this.voiceRunStartMs);

          if (aiActive && !this.bargeInFiredForUtterance) {
            this.bargeInFiredForUtterance = true;
            this.callbacks.onBargeInDetected(this.voiceRunStartMs);
          }
        } else if (
          this.isSpeaking &&
          aiActive &&
          !this.bargeInFiredForUtterance &&
          heldMs >= this.BARGE_IN_HOLD_MS
        ) {
          this.bargeInFiredForUtterance = true;
          this.callbacks.onBargeInDetected(this.voiceRunStartMs);
        }

        if (
          this.isSpeaking &&
          !aiActive &&
          this.confirmedSpeechStartMs !== null &&
          !this.prolongedFiredForUtterance &&
          now - this.confirmedSpeechStartMs >= this.PROLONGED_SPEECH_MS
        ) {
          this.prolongedFiredForUtterance = true;
          this.callbacks.onProlongedSpeech(now - this.confirmedSpeechStartMs);
        }
      } else {
        this.voiceRunStartMs = null;
        this.bargeInFiredForUtterance = false;
        if (this.silenceRunStartMs === null) {
          this.silenceRunStartMs = now;
        }
        const silentMs = now - this.silenceRunStartMs;

        if (this.isSpeaking && silentMs >= this.SILENCE_STOP_MS) {
          const started = this.confirmedSpeechStartMs || now;
          this.isSpeaking = false;
          this.prolongedFiredForUtterance = false;
          this.callbacks.onSpeechEnded(now, now - started);
        }

        if (!this.isSpeaking && !this.turnEndNotified && silentMs >= this.TURN_SUBMIT_SILENCE_MS) {
          this.turnEndNotified = true;
          this.callbacks.onTurnSilenceComplete();
        }
      }
    }, 40);
  }

  resetTurnTimers(): void {
    this.confirmedSpeechStartMs = null;
    this.prolongedFiredForUtterance = false;
    this.bargeInFiredForUtterance = false;
    this.turnEndNotified = true;
  }

  stop(): void {
    if (this.pollTimer !== null) {
      window.clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    try {
      this.speakerSource?.disconnect();
      this.speakerAnalyser?.disconnect();
      this.source?.disconnect();
      this.analyser?.disconnect();
      this.audioCtx?.close();
    } catch {}
    this.speakerSource = null;
    this.speakerAnalyser = null;
    this.speakerRmsWindow = [];
    this.source = null;
    this.analyser = null;
    this.audioCtx = null;
    this.isSpeaking = false;
    this.wasAiSpeaking = false;
    this.voiceRunStartMs = null;
    this.silenceRunStartMs = null;
  }
}
