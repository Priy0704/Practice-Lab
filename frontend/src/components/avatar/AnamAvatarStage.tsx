import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import {
  VideoOff,
  Volume2,
  VolumeX,
  RefreshCw,
  AlertCircle,
  Loader2,
  AudioWaveform,
  Zap,
  Mic,
  MicOff,
  PhoneOff,
  Settings,
  EyeOff,
  MessageSquare,
  Radio,
  Hand,
} from 'lucide-react';
import {
  AnamEvent,
  createClient,
  type AgentAudioInputStream,
  type AnamClient,
  type DirectorNoteCueTag,
} from '@anam-ai/js-sdk';
import type { AiSpeechEvent, AvatarProviderId, EmotionTag, VocalTone } from '../../types';
import {
  createAvatarSession,
  fetchAvatarStatus,
  speakElevenLabsAudio,
  stopAvatarSession,
  synthesizeAnamTurnStream,
} from '../../services/api';
import harbingerLogo from '../../assets/harbinger-logo.png';

export interface AnamAvatarStageHandle {
  interruptPlayback: () => Promise<{ elapsedMs: number; estTotalMs: number }>;
  isCurrentlySpeaking: () => boolean;
  getSpeakerStream: () => MediaStream | null;
}

interface AnamAvatarStageProps {
  scenarioId: string;
  personaName: string;
  personaRole: string;
  emotionalState: string;
  emotionTag: EmotionTag;
  vocalTone?: VocalTone;
  directorNoteCue?: string;
  latestSpeechText: string;
  speechTriggerId: number;
  defaultProvider?: AvatarProviderId;
  configuredProviders?: Record<string, boolean>;
  onOpenSettings: () => void;
  sessionStartMs?: number;
  onAiSpeechWindow?: (ev: AiSpeechEvent) => void;
  onSpeakingStateChange?: (speaking: boolean) => void;
  onSpeechPlaybackStart?: (triggerId: number, durationMs: number) => void;
  onSpeechPlaybackFallback?: (triggerId: number) => void;
  onManualInterrupt?: () => void;
  onSpeakerStreamChange?: (stream: MediaStream | null) => void;
  interruptionBanner?: string | null;
  // Immersive video-call controls wired from ConversationRoleplay
  learnerPiP?: React.ReactNode;
  isMicListening?: boolean;
  onToggleMic?: () => void;
  isFullDuplex?: boolean;
  showDuplexToggle?: boolean;
  vadVoiceActive?: boolean;
  onToggleFullDuplex?: () => void;
  showConversation?: boolean;
  onToggleConversation?: () => void;
  onEndSession?: () => void;
  canEndSession?: boolean;
  isEndingSession?: boolean;
}

const PROVIDER_LABELS: Record<AvatarProviderId, string> = {
  off: 'Text Only',
  elevenlabs: 'ElevenLabs Voice',
  anam: 'Anam Cara 4',
};

const VALID_ANAM_CUES: ReadonlySet<DirectorNoteCueTag> = new Set([
  'happy',
  'warm',
  'playful',
  'laughter',
  'curious',
  'supportive',
  'concerned',
  'sad',
  'surprised',
  'angry',
  'distressed',
]);

const normalizeProvider = (val?: string): AvatarProviderId => {
  if (val === 'anam') return 'anam';
  if (val === 'elevenlabs') return 'elevenlabs';
  return 'off';
};

const resolveDirectorCueTag = (
  explicitCue: string | undefined,
  emotionTag: EmotionTag,
  emotionalState: string
): DirectorNoteCueTag => {
  const lowerCue = (explicitCue || '').trim().toLowerCase() as DirectorNoteCueTag;
  if (VALID_ANAM_CUES.has(lowerCue)) return lowerCue;

  const stateLower = (emotionalState || '').toLowerCase();
  if (emotionTag === 'angry' || /angry|frustrated|highly defensive|snapping/.test(stateLower)) {
    return 'angry';
  }
  if (emotionTag === 'defensive' || /defensive|skeptical|stressed|guarded/.test(stateLower)) {
    return 'distressed';
  }
  if (emotionTag === 'concerned' || /concerned|relieved|de-escalat|reflective/.test(stateLower)) {
    return 'concerned';
  }
  if (emotionTag === 'encouraging') return 'supportive';
  if (emotionTag === 'happy') return 'happy';
  if (/collaborat|aligned|committed|warm|receptive/.test(stateLower)) return 'warm';
  return 'concerned';
};

const resolveIdleCueTag = (
  emotionTag: EmotionTag,
  emotionalState: string,
  explicitIdleCue?: string
): DirectorNoteCueTag => {
  const lowerCue = (explicitIdleCue || '').trim().toLowerCase() as DirectorNoteCueTag;
  if (VALID_ANAM_CUES.has(lowerCue)) return lowerCue;

  const stateLower = (emotionalState || '').toLowerCase();
  if (/collaborat|aligned|committed|warm|agreed/.test(stateLower) && emotionTag !== 'angry' && emotionTag !== 'defensive') {
    return 'warm';
  }
  // Calm, attentive, sober listening expression at rest (avoids restless over-acting AND smiling)
  return 'concerned';
};

/** Clean display text for speech bubble (keeps bracketed tags out of visible overlay). */
const stripBracketsForDisplay = (text: string): string =>
  (text || '').replace(/\[[^\]]+\]\s*/g, '').trim() || text;

export const AnamAvatarStage = forwardRef<AnamAvatarStageHandle, AnamAvatarStageProps>(
  (
    {
      scenarioId,
      personaName,
      personaRole,
      emotionalState,
      emotionTag,
      vocalTone,
      directorNoteCue,
      latestSpeechText,
      speechTriggerId,
      defaultProvider = 'off',
      configuredProviders,
      onOpenSettings,
      sessionStartMs = 0,
      onAiSpeechWindow,
      onSpeakingStateChange,
      onSpeechPlaybackStart,
      onSpeechPlaybackFallback,
      onManualInterrupt,
      onSpeakerStreamChange,
      interruptionBanner = null,
      learnerPiP,
      isMicListening = false,
      onToggleMic,
      isFullDuplex = true,
      showDuplexToggle = false,
      vadVoiceActive = false,
      onToggleFullDuplex,
      showConversation = true,
      onToggleConversation,
      onEndSession,
      canEndSession = false,
      isEndingSession = false,
    },
    ref
  ) => {
    const [provider, setProvider] = useState<AvatarProviderId>(normalizeProvider(defaultProvider));
    const [anamConfigured, setAnamConfigured] = useState<boolean>(
      Boolean(configuredProviders?.anam)
    );
    const [elevenConfigured, setElevenConfigured] = useState<boolean>(
      Boolean(configuredProviders?.elevenlabs)
    );
    const [anamMode, setAnamMode] = useState<'convai' | 'passthrough'>('passthrough');
    const [activeCueTag, setActiveCueTag] = useState<DirectorNoteCueTag>('distressed');
    const [connStatus, setConnStatus] = useState<'idle' | 'connecting' | 'connected' | 'error'>('idle');
    const [connError, setConnError] = useState<string | null>(null);
    const [isMuted, setIsMuted] = useState(false);
    const [isSpeaking, setIsSpeaking] = useState(false);
    const [isPreparingAudio, setIsPreparingAudio] = useState(false);
    const [revealedBubbleText, setRevealedBubbleText] = useState<string>('');
    const [lastLatencyMs, setLastLatencyMs] = useState<number | null>(null);

    const videoRef = useRef<HTMLVideoElement>(null);
    const elevenAudioRef = useRef<HTMLAudioElement>(null);
    const elevenObjectUrlRef = useRef<string | null>(null);

    const anamClientRef = useRef<AnamClient | null>(null);
    const activeAudioInputRef = useRef<AgentAudioInputStream | null>(null);
    const cloudSessionMetaRef = useRef<Record<string, any> | null>(null);
    const lastDispatchedKeyRef = useRef<string>('');
    const speakAbortRef = useRef<AbortController | null>(null);
    const speakTimeoutRef = useRef<number | null>(null);
    const revealTimerRef = useRef<number | null>(null);
    const isSpeakingRef = useRef<boolean>(false);
    const speakerStreamRef = useRef<MediaStream | null>(null);
    const speechStartedWallMsRef = useRef<number>(0);
    const estSpeechDurationMsRef = useRef<number>(4000);
    const desiredIdleCueRef = useRef<DirectorNoteCueTag>(resolveIdleCueTag(emotionTag, emotionalState));
    const isMutedRef = useRef<boolean>(isMuted);
    const isUnmountedRef = useRef<boolean>(false);

    const clearRevealTimer = () => {
      if (revealTimerRef.current !== null) {
        window.clearInterval(revealTimerRef.current);
        revealTimerRef.current = null;
      }
    };

    const startSynchronizedTextReveal = (fullRawText: string, durationMs: number, triggerId: number) => {
      clearRevealTimer();
      const clean = stripBracketsForDisplay(fullRawText);
      const words = clean.split(/\s+/).filter(Boolean);
      if (words.length <= 2) {
        setRevealedBubbleText(clean);
        onSpeechPlaybackStart?.(triggerId, durationMs);
        return;
      }
      onSpeechPlaybackStart?.(triggerId, durationMs);
      const started = Date.now();
      const safeDuration = Math.max(800, durationMs - 300);
      setRevealedBubbleText(words.slice(0, 2).join(' '));
      revealTimerRef.current = window.setInterval(() => {
        const progress = Math.min(1, (Date.now() - started) / safeDuration);
        const count = Math.max(2, Math.min(words.length, Math.ceil(words.length * progress)));
        setRevealedBubbleText(words.slice(0, count).join(' '));
        if (count >= words.length) {
          clearRevealTimer();
        }
      }, 90);
    };

    const sendAnamCueSafe = (cue: DirectorNoteCueTag) => {
      const client = anamClientRef.current;
      if (!client || !client.isStreaming()) return;
      try {
        client.sendDirectorNoteCue(cue);
        setActiveCueTag(cue);
      } catch (cueErr) {
        console.debug('Anam Director Note cue deferred:', cueErr);
      }
    };

    const updateSpeaking = (val: boolean) => {
      isSpeakingRef.current = val;
      setIsSpeaking(val);
      onSpeakingStateChange?.(val);
    };

    const publishSpeakerStream = (stream: MediaStream | null) => {
      speakerStreamRef.current = stream;
      onSpeakerStreamChange?.(stream);
    };

    const stopElevenAudioPlayback = () => {
      if (elevenAudioRef.current) {
        try {
          elevenAudioRef.current.pause();
          elevenAudioRef.current.removeAttribute('src');
        } catch {}
      }
      if (elevenObjectUrlRef.current) {
        URL.revokeObjectURL(elevenObjectUrlRef.current);
        elevenObjectUrlRef.current = null;
      }
      if (provider === 'elevenlabs') {
        publishSpeakerStream(null);
      }
    };

    const cancelActiveAnamAudioStream = () => {
      if (activeAudioInputRef.current) {
        try {
          activeAudioInputRef.current.endSequence();
        } catch {}
        activeAudioInputRef.current = null;
      }
    };

    useImperativeHandle(ref, () => ({
      isCurrentlySpeaking: () => isSpeakingRef.current,
      getSpeakerStream: () => speakerStreamRef.current,
      interruptPlayback: async () => {
        const elapsedMs = speechStartedWallMsRef.current
          ? Math.max(0, Date.now() - speechStartedWallMsRef.current)
          : 0;
        const estTotalMs = estSpeechDurationMsRef.current || 4000;

        if (videoRef.current) videoRef.current.muted = true;
        stopElevenAudioPlayback();
        clearRevealTimer();
        setIsPreparingAudio(false);
        setRevealedBubbleText((prev) =>
          prev && !prev.endsWith('[interrupted]') ? `${prev} ... [interrupted]` : prev
        );

        if (speakAbortRef.current) {
          try {
            speakAbortRef.current.abort();
          } catch {}
          speakAbortRef.current = null;
        }
        if (speakTimeoutRef.current !== null) {
          window.clearTimeout(speakTimeoutRef.current);
          speakTimeoutRef.current = null;
        }

        // Anam order: interruptPersona() first to halt server synthesis, then close audio stream
        if (provider === 'anam' && anamClientRef.current) {
          try {
            anamClientRef.current.interruptPersona();
          } catch (err) {
            console.warn('Anam interruptPersona warning:', err);
          }
          cancelActiveAnamAudioStream();
          sendAnamCueSafe(desiredIdleCueRef.current);
        } else {
          cancelActiveAnamAudioStream();
        }

        updateSpeaking(false);
        return { elapsedMs, estTotalMs };
      },
    }));

    const cleanupCloudSession = async () => {
      clearRevealTimer();
      setIsPreparingAudio(false);
      if (speakAbortRef.current) {
        try {
          speakAbortRef.current.abort();
        } catch {}
        speakAbortRef.current = null;
      }
      if (speakTimeoutRef.current !== null) {
        window.clearTimeout(speakTimeoutRef.current);
        speakTimeoutRef.current = null;
      }
      cancelActiveAnamAudioStream();
      stopElevenAudioPlayback();
      updateSpeaking(false);
      publishSpeakerStream(null);

      if (anamClientRef.current) {
        try {
          await anamClientRef.current.stopStreaming();
        } catch {}
        anamClientRef.current = null;
      }

      const meta = cloudSessionMetaRef.current;
      cloudSessionMetaRef.current = null;
      if (meta && meta.provider === 'anam') {
        try {
          await stopAvatarSession({
            provider: 'anam',
            session_token: meta.sessionToken || meta.session_token,
          });
        } catch {}
      }
    };

    const connectProvider = async (targetProvider: AvatarProviderId) => {
      await cleanupCloudSession();
      if (isUnmountedRef.current) return;
      setConnError(null);
      lastDispatchedKeyRef.current = '';

      if (targetProvider === 'off') {
        setConnStatus('idle');
        return;
      }

      let hasAnam = anamConfigured;
      let hasEleven = elevenConfigured;
      try {
        const fresh = await fetchAvatarStatus();
        hasAnam = Boolean(fresh.providers?.anam?.configured);
        hasEleven = Boolean(fresh.providers?.elevenlabs?.configured);
        setAnamConfigured(hasAnam);
        setElevenConfigured(hasEleven);
      } catch {}

      if (targetProvider === 'elevenlabs') {
        if (!hasEleven) {
          setConnStatus('error');
          setConnError('ELEVENLABS_API_KEY is not set in .env.');
          return;
        }
        setConnStatus('connecting');
        try {
          const session = await createAvatarSession({
            provider: 'elevenlabs',
            scenario_id: scenarioId,
            persona_name: personaName,
            persona_role: personaRole,
          });
          cloudSessionMetaRef.current = session;
          setConnStatus('connected');
        } catch (err: any) {
          setConnStatus('error');
          setConnError(err?.message || 'Failed to initialize ElevenLabs voice');
        }
        return;
      }

      if (!hasAnam) {
        setConnStatus('error');
        setConnError('ANAM_API_KEY is not set in .env.');
        return;
      }

      setConnStatus('connecting');
      try {
        const session = await createAvatarSession({
          provider: 'anam',
          scenario_id: scenarioId,
          persona_name: personaName,
          persona_role: personaRole,
        });
        if (isUnmountedRef.current) return;

        cloudSessionMetaRef.current = session;
        setAnamMode(session.mode === 'convai' ? 'convai' : 'passthrough');
        desiredIdleCueRef.current = resolveIdleCueTag(
          emotionTag,
          emotionalState,
          session.initial_idle_cue
        );

        const sessionToken: string = session.sessionToken || session.session_token;
        const client = createClient(sessionToken, {
          disableInputAudio: session.mode !== 'convai',
        });
        anamClientRef.current = client;

        client.addListener(AnamEvent.CONNECTION_ESTABLISHED, () => {
          if (!isUnmountedRef.current) {
            setConnStatus('connected');
            setActiveCueTag(desiredIdleCueRef.current);
          }
        });

        client.addListener(AnamEvent.VIDEO_PLAY_STARTED, () => {
          if (videoRef.current) {
            videoRef.current.muted = isMuted;
            const mediaObj = videoRef.current.srcObject;
            if (mediaObj instanceof MediaStream) {
              publishSpeakerStream(mediaObj);
            }
          }
          setConnStatus('connected');
          setActiveCueTag(desiredIdleCueRef.current);
        });

        client.addListener(AnamEvent.AUDIO_STREAM_STARTED, () => {
          if (videoRef.current?.srcObject instanceof MediaStream) {
            publishSpeakerStream(videoRef.current.srcObject);
          }
        });

        client.addListener(AnamEvent.TALK_STREAM_INTERRUPTED, () => {
          // Ignore stale interrupt callbacks arriving right as a newer reply begins streaming
          if (speechStartedWallMsRef.current && Date.now() - speechStartedWallMsRef.current < 800) {
            return;
          }
          updateSpeaking(false);
        });

        client.addListener(AnamEvent.CONNECTION_CLOSED, () => {
          updateSpeaking(false);
          publishSpeakerStream(null);
        });

        await client.streamToVideoElement('anam-avatar-video');
        if (videoRef.current) {
          videoRef.current.muted = isMuted;
          if (videoRef.current.srcObject instanceof MediaStream) {
            publishSpeakerStream(videoRef.current.srcObject);
          }
        }
        setConnStatus('connected');
      } catch (err: any) {
        console.error('Anam.ai WebRTC connection failed:', err);
        setConnStatus('error');
        setConnError(err?.message || 'Failed to connect to Anam.ai avatar stream');
      }
    };

    useEffect(() => {
      isUnmountedRef.current = false;
      connectProvider(provider);
      return () => {
        isUnmountedRef.current = true;
        cleanupCloudSession();
      };
    }, [provider, scenarioId]);

    useEffect(() => {
      isMutedRef.current = isMuted;
      if (videoRef.current) videoRef.current.muted = isMuted;
      if (elevenAudioRef.current) elevenAudioRef.current.muted = isMuted;
    }, [isMuted]);

    // Keep desired idle cue reference aligned without spamming continuous facial changes at rest
    useEffect(() => {
      desiredIdleCueRef.current = resolveIdleCueTag(emotionTag, emotionalState);
    }, [emotionTag, emotionalState]);

    useEffect(() => {
      if (!latestSpeechText || speechTriggerId === 0) return;
      if (provider === 'off') {
        clearRevealTimer();
        setIsPreparingAudio(false);
        setRevealedBubbleText(stripBracketsForDisplay(latestSpeechText));
        onSpeechPlaybackStart?.(speechTriggerId, 1000);
        return;
      }
      if (connStatus !== 'connected') return;

      const dispatchKey = `${provider}:${scenarioId}:${speechTriggerId}`;
      if (lastDispatchedKeyRef.current === dispatchKey) return;
      lastDispatchedKeyRef.current = dispatchKey;

      const dispatchSpeak = async () => {
        if (speakAbortRef.current) {
          try {
            speakAbortRef.current.abort();
          } catch {}
        }
        const abortCtrl = new AbortController();
        speakAbortRef.current = abortCtrl;

        clearRevealTimer();
        setRevealedBubbleText('');
        setIsPreparingAudio(true);

        if (videoRef.current) videoRef.current.muted = isMutedRef.current;

        const startedAt = performance.now();
        const estSpeakMs = Math.min(14000, Math.max(2200, latestSpeechText.length * 60));
        estSpeechDurationMsRef.current = estSpeakMs;
        const startOffsetSec = sessionStartMs ? Math.max(0, (Date.now() - sessionStartMs) / 1000) : 0;

        if (provider === 'elevenlabs') {
          try {
            const blob = await speakElevenLabsAudio(
              {
                scenario_id: scenarioId,
                persona_name: personaName,
                text: latestSpeechText,
                emotion_tag: emotionTag,
                emotional_state: emotionalState,
                turn_index: speechTriggerId,
              },
              abortCtrl.signal
            );
            if (abortCtrl.signal.aborted) return;
            setLastLatencyMs(Math.round(performance.now() - startedAt));
            stopElevenAudioPlayback();
            const url = URL.createObjectURL(blob);
            elevenObjectUrlRef.current = url;
            if (elevenAudioRef.current) {
              elevenAudioRef.current.src = url;
              elevenAudioRef.current.muted = isMutedRef.current;
              setIsPreparingAudio(false);
              speechStartedWallMsRef.current = Date.now();
              updateSpeaking(true);
              const audioDurMs = Number.isFinite(elevenAudioRef.current.duration) && elevenAudioRef.current.duration > 0
                ? Math.round(elevenAudioRef.current.duration * 1000)
                : estSpeakMs;
              startSynchronizedTextReveal(latestSpeechText, audioDurMs, speechTriggerId);
              elevenAudioRef.current.onended = () => {
                clearRevealTimer();
                setRevealedBubbleText(stripBracketsForDisplay(latestSpeechText));
                updateSpeaking(false);
                if (onAiSpeechWindow && sessionStartMs) {
                  onAiSpeechWindow({
                    start_offset_seconds: Number(startOffsetSec.toFixed(1)),
                    end_offset_seconds: Number(
                      Math.max(startOffsetSec + 0.5, (Date.now() - sessionStartMs) / 1000).toFixed(1)
                    ),
                  });
                }
              };
              await elevenAudioRef.current.play().catch(() => {
                setIsPreparingAudio(false);
                updateSpeaking(false);
              });
              try {
                const cap =
                  (elevenAudioRef.current as any).captureStream?.() ||
                  (elevenAudioRef.current as any).mozCaptureStream?.();
                if (cap) publishSpeakerStream(cap);
              } catch {}
            } else {
              setIsPreparingAudio(false);
              setRevealedBubbleText(stripBracketsForDisplay(latestSpeechText));
              onSpeechPlaybackFallback?.(speechTriggerId);
              updateSpeaking(false);
            }
          } catch (err: any) {
            if (err?.name === 'AbortError') return;
            console.warn('ElevenLabs playback warning:', err);
            setIsPreparingAudio(false);
            setRevealedBubbleText(stripBracketsForDisplay(latestSpeechText));
            onSpeechPlaybackFallback?.(speechTriggerId);
            setConnError(err?.message || 'ElevenLabs synthesis failed');
            updateSpeaking(false);
          }
          return;
        }

        const client = anamClientRef.current;
        if (!client || !client.isStreaming()) {
          setIsPreparingAudio(false);
          setRevealedBubbleText(stripBracketsForDisplay(latestSpeechText));
          onSpeechPlaybackFallback?.(speechTriggerId);
          updateSpeaking(false);
          return;
        }

        let spokenCue: DirectorNoteCueTag = resolveDirectorCueTag(directorNoteCue, emotionTag, emotionalState);
        desiredIdleCueRef.current = resolveIdleCueTag(emotionTag, emotionalState);

        if (elevenConfigured) {
          let turnDurationMs = estSpeakMs;
          let streamRemainingMs = estSpeakMs;
          let firstChunkWallMs = 0;
          let audioStream: AgentAudioInputStream | null = null;
          let streamSampleRate = 24000;
          let streamChannels = 1;
          let streamEncoding: 'pcm_s16le' = 'pcm_s16le';

          try {
            await synthesizeAnamTurnStream(
              {
                scenario_id: scenarioId,
                persona_name: personaName,
                text: latestSpeechText,
                emotion_tag: emotionTag,
                emotional_state: emotionalState,
                turn_index: speechTriggerId,
              },
              {
                onMeta: (meta) => {
                  streamEncoding = meta.encoding || 'pcm_s16le';
                  streamSampleRate = meta.sample_rate || 24000;
                  streamChannels = meta.channels || 1;
                  if (meta.idle_director_note_cue) {
                    desiredIdleCueRef.current = resolveIdleCueTag(
                      emotionTag,
                      emotionalState,
                      meta.idle_director_note_cue
                    );
                  }
                  if (
                    meta.director_note_cue &&
                    VALID_ANAM_CUES.has(meta.director_note_cue.toLowerCase() as DirectorNoteCueTag)
                  ) {
                    spokenCue = meta.director_note_cue.toLowerCase() as DirectorNoteCueTag;
                  }
                },
                onChunk: (b64Frame) => {
                  if (abortCtrl.signal.aborted || !client.isStreaming()) return;
                  if (!audioStream) {
                    // Unmute, mark speaking, and reveal voice+text together ONLY when first real audio arrives
                    if (videoRef.current) videoRef.current.muted = isMutedRef.current;
                    firstChunkWallMs = Date.now();
                    speechStartedWallMsRef.current = firstChunkWallMs;
                    setIsPreparingAudio(false);
                    updateSpeaking(true);
                    sendAnamCueSafe(spokenCue);
                    startSynchronizedTextReveal(latestSpeechText, estSpeakMs, speechTriggerId);
                    audioStream = client.createAgentAudioInputStream({
                      encoding: streamEncoding,
                      sampleRate: streamSampleRate,
                      channels: streamChannels,
                    });
                    activeAudioInputRef.current = audioStream;
                  }
                  if (activeAudioInputRef.current === audioStream) {
                    audioStream.sendAudioChunk(b64Frame);
                  }
                },
                onDone: (done) => {
                  if (abortCtrl.signal.aborted) return;
                  setLastLatencyMs(done.ttfb_ms ?? done.latency_ms ?? Math.round(performance.now() - startedAt));
                  if (done.pcm_bytes && done.pcm_bytes > 0) {
                    // 24kHz * 2 bytes/sample = 48 bytes/ms + ~1100ms WebRTC pipeline/jitter buffer
                    turnDurationMs = Math.max(1500, Math.round(done.pcm_bytes / 48 + 1100));
                    estSpeechDurationMsRef.current = turnDurationMs;
                    const elapsedStreaming = firstChunkWallMs ? Date.now() - firstChunkWallMs : 0;
                    streamRemainingMs = Math.max(500, turnDurationMs - elapsedStreaming);
                  }
                },
              },
              abortCtrl.signal
            );

            if (abortCtrl.signal.aborted) return;

            const currentStream = audioStream as AgentAudioInputStream | null;
            if (currentStream && activeAudioInputRef.current === currentStream) {
              currentStream.endSequence();
              activeAudioInputRef.current = null;
            }

            if (!firstChunkWallMs) {
              console.warn('ElevenLabs returned 0 PCM frames; falling back to Anam native voice.');
            } else {
              if (onAiSpeechWindow && sessionStartMs) {
                const firstOffset = Math.max(0, (firstChunkWallMs - sessionStartMs) / 1000);
                onAiSpeechWindow({
                  start_offset_seconds: Number(firstOffset.toFixed(1)),
                  end_offset_seconds: Number((firstOffset + turnDurationMs / 1000).toFixed(1)),
                });
              }
              if (speakTimeoutRef.current !== null) window.clearTimeout(speakTimeoutRef.current);
              speakTimeoutRef.current = window.setTimeout(() => {
                clearRevealTimer();
                setRevealedBubbleText(stripBracketsForDisplay(latestSpeechText));
                updateSpeaking(false);
                if (spokenCue !== desiredIdleCueRef.current) {
                  sendAnamCueSafe(desiredIdleCueRef.current);
                }
              }, streamRemainingMs);
              return;
            }
          } catch (err: any) {
            if (err?.name === 'AbortError') return;
            console.warn('ElevenLabs PCM stream failed (quota/network), falling back to Anam voice:', err);
          }
        }

        const plainTextToSpeak = stripBracketsForDisplay(latestSpeechText);
        try {
          if (videoRef.current) videoRef.current.muted = isMutedRef.current;
          setIsPreparingAudio(false);
          speechStartedWallMsRef.current = Date.now();
          updateSpeaking(true);
          sendAnamCueSafe(spokenCue);
          startSynchronizedTextReveal(plainTextToSpeak, estSpeakMs, speechTriggerId);
          await client.talk(plainTextToSpeak);
          setLastLatencyMs(Math.round(performance.now() - startedAt));
          if (onAiSpeechWindow && sessionStartMs) {
            onAiSpeechWindow({
              start_offset_seconds: Number(startOffsetSec.toFixed(1)),
              end_offset_seconds: Number((startOffsetSec + estSpeakMs / 1000).toFixed(1)),
            });
          }
        } catch (err) {
          console.warn('Anam native talk warning:', err);
          setIsPreparingAudio(false);
          setRevealedBubbleText(plainTextToSpeak);
          onSpeechPlaybackFallback?.(speechTriggerId);
        } finally {
          if (!abortCtrl.signal.aborted) {
            if (speakTimeoutRef.current !== null) window.clearTimeout(speakTimeoutRef.current);
            speakTimeoutRef.current = window.setTimeout(() => {
              clearRevealTimer();
              setRevealedBubbleText(stripBracketsForDisplay(latestSpeechText));
              updateSpeaking(false);
              if (spokenCue !== desiredIdleCueRef.current) {
                sendAnamCueSafe(desiredIdleCueRef.current);
              }
            }, estSpeakMs);
          }
        }
      };

      dispatchSpeak();
    }, [speechTriggerId, latestSpeechText, provider, connStatus, scenarioId]);

    const visibleSpeechBubble = revealedBubbleText;

    return (
      <div className="relative w-full h-full min-h-[340px] rounded-3xl overflow-hidden shadow-2xl border border-white/70 bg-gradient-to-br from-[#1f243d] via-[#171b31] to-[#111426] select-none">
        {/* Audio element for ElevenLabs Voice-Only mode */}
        <audio ref={elevenAudioRef} className="hidden" />

        {/* Video Stream / Studio Canvas Layer */}
        {provider === 'anam' ? (
          <video
            id="anam-avatar-video"
            ref={videoRef}
            autoPlay
            playsInline
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center relative">
            <div
              className={`w-28 h-28 rounded-full flex flex-col items-center justify-center border-2 transition-all ${
                isSpeaking
                  ? 'bg-indigo-500/20 border-indigo-400 shadow-[0_0_50px_rgba(99,102,241,0.35)] scale-105'
                  : 'bg-white/5 border-white/15'
              }`}
            >
              {provider === 'elevenlabs' ? (
                <AudioWaveform className={`w-10 h-10 text-indigo-300 ${isSpeaking ? 'animate-pulse' : ''}`} />
              ) : (
                <VideoOff className="w-9 h-9 text-slate-400" />
              )}
            </div>
            <h3 className="mt-4 text-lg font-bold text-white">{personaName}</h3>
            <p className="text-xs text-slate-300">{personaRole}</p>
            <span className="mt-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[11px] text-slate-200 font-medium">
              {provider === 'elevenlabs' ? 'ElevenLabs Voice Studio' : 'Text-Only Mode'} &bull;{' '}
              {vocalTone?.label || emotionalState}
            </span>
          </div>
        )}

        {/* Subtle Call Vignette Gradient for Overlay Readability */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/35 via-transparent to-black/55" />

        {/* Connecting Overlay */}
        {connStatus === 'connecting' && (
          <div className="absolute inset-0 bg-slate-950/75 backdrop-blur-xs flex flex-col items-center justify-center space-y-2.5 text-xs text-slate-200 z-20">
            <Loader2 className="w-7 h-7 animate-spin text-[#e11d48]" />
            <span className="font-semibold">
              Connecting {provider === 'anam' ? 'Anam.ai Cara 4' : 'ElevenLabs Voice'}...
            </span>
          </div>
        )}

        {/* Error Overlay */}
        {connStatus === 'error' && (
          <div className="absolute inset-0 bg-slate-950/85 backdrop-blur-xs p-6 flex flex-col items-center justify-center text-center space-y-3 z-20">
            <AlertCircle className="w-7 h-7 text-amber-400" />
            <p className="text-xs text-amber-100 max-w-md leading-relaxed">{connError}</p>
            <div className="flex items-center space-x-2">
              <button
                type="button"
                onClick={onOpenSettings}
                className="px-3.5 py-1.5 bg-[#e11d48] hover:bg-[#be123c] rounded-full text-xs font-bold text-white cursor-pointer"
              >
                Open Config
              </button>
              {elevenConfigured && provider === 'anam' && (
                <button
                  type="button"
                  onClick={() => setProvider('elevenlabs')}
                  className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 rounded-full text-xs font-bold text-white cursor-pointer"
                >
                  Use ElevenLabs Voice
                </button>
              )}
              <button
                type="button"
                onClick={() => setProvider('off')}
                className="px-3.5 py-1.5 bg-slate-700 hover:bg-slate-600 rounded-full text-xs font-semibold text-white cursor-pointer"
              >
                Text-Only
              </button>
            </div>
          </div>
        )}

        {/* Top-Left Watermark + Live Persona & Director Cue Pill */}
        <div className="absolute top-4 left-5 z-10 flex items-center space-x-3">
          <div className="flex items-center bg-white/95 backdrop-blur-md border border-white/80 px-3 py-1 rounded-full shadow-sm">
            <img src={harbingerLogo} alt="Harbinger Group" className="h-4 w-auto object-contain" />
          </div>

          <div className="hidden sm:flex items-center space-x-2 bg-black/40 backdrop-blur-md border border-white/15 px-3 py-1.5 rounded-full text-[11px] text-white">
            <span
              className={`w-2 h-2 rounded-full ${
                connStatus === 'connected'
                  ? 'bg-emerald-400'
                  : connStatus === 'error'
                  ? 'bg-amber-400'
                  : 'bg-slate-400'
              }`}
            />
            <span className="font-semibold">{personaName}</span>
            <span className="text-white/50">&bull;</span>
            <span className="capitalize text-indigo-200 font-medium">
              {provider === 'anam' ? `${activeCueTag} (${anamMode})` : vocalTone?.label || emotionalState}
            </span>
            {lastLatencyMs !== null && (
              <span className="text-emerald-300 font-mono text-[10px] ml-1">{lastLatencyMs}ms</span>
            )}
          </div>
        </div>

        {/* Top-Right: Practice Lab Mode Switcher + Hide/Show Conversation Pill */}
        <div className="absolute top-4 right-5 z-10 flex items-center space-x-2">
          <div className="flex items-center space-x-1.5 bg-black/35 backdrop-blur-md border border-white/20 rounded-full px-3 py-1 text-white">
            <AudioWaveform className="w-3.5 h-3.5 text-indigo-200" />
            <select
              value={provider}
              onChange={(e) => setProvider(e.target.value as AvatarProviderId)}
              aria-label="Avatar and Voice Mode"
              className="bg-transparent text-white text-xs font-semibold focus:outline-hidden cursor-pointer pr-1 [&>option]:text-slate-900"
            >
              <option value="anam">
                {PROVIDER_LABELS.anam} {anamConfigured ? '✓' : '(.env)'}
              </option>
              <option value="elevenlabs">
                {PROVIDER_LABELS.elevenlabs} {elevenConfigured ? '✓' : '(.env)'}
              </option>
              <option value="off">{PROVIDER_LABELS.off}</option>
            </select>
          </div>

          {onToggleConversation && (
            <button
              type="button"
              onClick={onToggleConversation}
              className="px-3.5 py-1.5 rounded-full bg-black/35 hover:bg-black/55 backdrop-blur-md border border-white/25 text-white text-xs font-semibold flex items-center space-x-1.5 transition-colors cursor-pointer shadow-sm"
            >
              {showConversation ? (
                <>
                  <EyeOff className="w-3.5 h-3.5" />
                  <span>Hide Conversation</span>
                </>
              ) : (
                <>
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Show Conversation</span>
                </>
              )}
            </button>
          )}
        </div>

        {/* Mid-Right Floating Speech Bubble Overlay (syncs text with live audio) */}
        {(visibleSpeechBubble || isPreparingAudio || interruptionBanner) && (
          <div className="absolute right-6 bottom-24 z-10 max-w-xs sm:max-w-sm space-y-2 pointer-events-none">
            {interruptionBanner && (
              <div className="ml-auto w-fit px-3 py-1 rounded-full bg-[#e11d48]/90 backdrop-blur-md border border-rose-300/60 text-white text-[11px] font-bold flex items-center space-x-1.5 shadow-lg">
                <Zap className="w-3 h-3" />
                <span>{interruptionBanner}</span>
              </div>
            )}
            {isPreparingAudio && !visibleSpeechBubble ? (
              <div className="ml-auto bg-white/95 backdrop-blur-md text-slate-700 rounded-2xl shadow-xl border border-white px-4 py-2.5 flex items-center space-x-2.5">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-600 shrink-0" />
                <span className="text-xs font-medium">{personaName} is about to speak...</span>
              </div>
            ) : visibleSpeechBubble ? (
              <div className="bg-white/95 backdrop-blur-md text-slate-800 rounded-2xl shadow-xl border border-white px-4 py-3 flex items-start space-x-3">
                <div
                  className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${
                    isSpeaking ? 'bg-indigo-100 text-indigo-600' : 'bg-slate-100 text-indigo-500'
                  }`}
                >
                  <AudioWaveform className={`w-4 h-4 ${isSpeaking ? 'animate-pulse' : ''}`} />
                </div>
                <p className="text-xs font-medium leading-relaxed text-slate-800 line-clamp-4">
                  {visibleSpeechBubble}
                </p>
              </div>
            ) : null}
          </div>
        )}

        {/* Bottom-Left Learner PiP Camera / Capture Slot */}
        {learnerPiP && (
          <div className="absolute bottom-4 left-5 z-10">{learnerPiP}</div>
        )}

        {/* Bottom-Center Floating Circular Call Control Dock (matching screenshot) */}
        {isSpeaking && isFullDuplex && (
          <div className="pointer-events-none absolute bottom-20 left-1/2 -translate-x-1/2 z-10 px-3 py-1 rounded-full bg-black/55 backdrop-blur-md border border-white/15 text-[11px] font-medium text-white/90 whitespace-nowrap shadow-md">
            Say <span className="font-bold text-amber-300">&quot;Stop&quot;</span>,{' '}
            <span className="font-bold text-amber-300">&quot;Wait&quot;</span>,{' '}
            <span className="font-bold text-amber-300">&quot;Hold on&quot;</span>, or{' '}
            <span className="font-bold text-amber-300">&quot;{personaName.split(/\s+/)[0]}&quot;</span> to interrupt
          </div>
        )}
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 flex items-center space-x-2.5 bg-black/30 backdrop-blur-md px-3.5 py-2 rounded-full border border-white/15 shadow-xl">
          {isSpeaking && onManualInterrupt && (
            <button
              type="button"
              onClick={onManualInterrupt}
              className="px-3 h-10 rounded-full bg-amber-500 hover:bg-amber-600 border border-amber-300/70 text-slate-950 text-xs font-bold flex items-center space-x-1.5 shadow-lg cursor-pointer transition-colors"
              title="Interrupt Avatar Mid-Sentence"
            >
              <Hand className="w-3.5 h-3.5" />
              <span>Interrupt</span>
            </button>
          )}
          {onToggleMic && (
            <button
              type="button"
              onClick={onToggleMic}
              className={`w-10 h-10 rounded-full flex items-center justify-center transition-all cursor-pointer border ${
                isMicListening
                  ? 'bg-[#e11d48] border-rose-300 text-white animate-pulse shadow-lg'
                  : 'bg-slate-900/80 hover:bg-slate-800 border-white/20 text-white'
              }`}
              title={isMicListening ? 'Stop Mic Recording' : 'Speak via Microphone (Manual Mic)'}
            >
              {isMicListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>
          )}

          {showDuplexToggle && onToggleFullDuplex && (
            <button
              type="button"
              onClick={onToggleFullDuplex}
              className={`w-10 h-10 rounded-full flex items-center justify-center transition-all cursor-pointer border ${
                isFullDuplex
                  ? 'bg-emerald-600/85 hover:bg-emerald-600 border-emerald-300/60 text-white'
                  : 'bg-slate-900/80 hover:bg-slate-800 border-white/20 text-slate-300'
              }`}
              title={
                isFullDuplex
                  ? 'Full-Duplex Dual Mode ON (Hands-free Barge-In). Click for Manual Mode.'
                  : 'Manual Turn Mode ON. Click to enable Hands-Free Full-Duplex VAD.'
              }
            >
              <Radio className={`w-4 h-4 ${vadVoiceActive && isFullDuplex ? 'animate-ping' : ''}`} />
            </button>
          )}

          {onEndSession && (
            <button
              type="button"
              onClick={onEndSession}
              disabled={!canEndSession || isEndingSession}
              className={`w-11 h-11 rounded-full flex items-center justify-center transition-all shadow-lg border ${
                canEndSession && !isEndingSession
                  ? 'bg-[#e11d48] hover:bg-[#be123c] border-rose-400/50 text-white cursor-pointer'
                  : 'bg-rose-500/40 border-white/10 text-white/60 cursor-not-allowed'
              }`}
              title={canEndSession ? 'End Session & Generate Evaluation Report' : 'Send at least 1 response first'}
            >
              <PhoneOff className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsMuted((m) => !m)}
            className="w-10 h-10 rounded-full bg-slate-900/80 hover:bg-slate-800 border border-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
            title={isMuted ? 'Unmute Avatar Audio' : 'Mute Avatar Audio'}
          >
            {isMuted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4" />}
          </button>

          {provider !== 'off' && (
            <button
              type="button"
              onClick={() => connectProvider(provider)}
              className="w-10 h-10 rounded-full bg-slate-900/80 hover:bg-slate-800 border border-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
              title="Reconnect Avatar / Voice Stream"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={onOpenSettings}
            className="w-10 h-10 rounded-full bg-slate-900/80 hover:bg-slate-800 border border-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
            title="AI Model, Voice & Anam Avatar Settings"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }
);

AnamAvatarStage.displayName = 'AnamAvatarStage';
export default AnamAvatarStage;
