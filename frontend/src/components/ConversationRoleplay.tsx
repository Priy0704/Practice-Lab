import React, { useState, useEffect, useRef } from 'react';
import {
  Send,
  MessageSquare,
  Sparkles,
  Info,
  CheckCircle,
  Clock,
  ArrowRight,
  RotateCcw,
  User,
  Bot,
  FileText,
  Activity,
  Layers,
  ChevronRight,
  Target,
  AlertTriangle,
  Briefcase,
  CheckCircle2,
  Mic,
  MicOff,
  Camera,
  VideoOff as CamOffIcon,
  Zap,
  Radio,
  Lightbulb,
  LogOut
} from 'lucide-react';
import type {
  ScenarioDetail,
  ChatMessage,
  LearnerUser,
  AppSettings,
  EmotionTag,
  VocalTone,
  CaptureMode,
  RetentionPolicy,
  AiSpeechEvent,
  InterruptionEvent
} from '../types';
import {
  fetchRoleplayTriggers,
  sendRoleplayMessage,
  transcribeAudioBase64,
  triggerPersonaInterjection,
  uploadMediaChunk
} from '../services/api';
import {
  DuplexVadController,
  FULL_DUPLEX_AUDIO_CONSTRAINTS,
  findAccusatoryCutInPhrase,
} from '../services/duplexVadService';
import { AnamAvatarStage, type AnamAvatarStageHandle } from './avatar/AnamAvatarStage';
import { ConsentModal, type ConsentStartPayload } from './ConsentModal';

export interface PracticeMediaMeta {
  recordingId: string | null;
  captureMode: CaptureMode;
  retentionPolicy: RetentionPolicy;
  aiSpeechEvents: AiSpeechEvent[];
  interruptionEvents: InterruptionEvent[];
  clientVisionTelemetry?: Record<string, any>;
}

interface ConversationRoleplayProps {
  scenario: ScenarioDetail;
  currentUser: LearnerUser;
  settings: AppSettings | null;
  onOpenSettings: () => void;
  onEndPractice: (
    transcript: ChatMessage[],
    durationSeconds: number,
    startedAt: string,
    mediaMeta?: PracticeMediaMeta
  ) => void;
  onSwitchUser: () => void;
}

export const ConversationRoleplay: React.FC<ConversationRoleplayProps> = ({
  scenario,
  currentUser,
  settings,
  onOpenSettings,
  onEndPractice,
  onSwitchUser,
}) => {
  const isSkill2 = scenario.id === 'scenario_l04';
  const isCustom = scenario.id.startsWith('custom_scn_') || (!isSkill2 && scenario.id !== 'scenario_l01');
  const personaName =
    scenario.metadata?.persona?.name ||
    (isSkill2 ? 'Nick' : isCustom ? 'Jordan Rivera' : 'Jessica');
  const personaRole =
    scenario.metadata?.persona?.role ||
    (isSkill2 ? 'Client Onboarding Specialist' : isCustom ? 'Senior Specialist' : 'Account Executive, Sales');
  const managerName = currentUser.name;

  const initialGreeting =
    scenario.metadata?.persona?.initial_greeting ||
    (isSkill2
      ? scenario.metadata?.nick_persona?.initial_greeting ||
        "Hi Linda, thanks for pulling me in. I know you wanted to talk through the onboarding situation and recent project milestones. What's on your mind?"
      : scenario.id === 'scenario_l01'
      ? scenario.metadata?.jessica_persona?.initial_greeting ||
        "Hi Jennifer. Look, if this is about last week's numbers again, I already told you—that new CRM update completely wiped out my queued workflows on Tuesday, and IT took two days to fix it. I'm doing the best I can here."
      : `Hi ${managerName}. Look, I know why you called this meeting regarding the ${scenario.skill_name || 'project'}. I've been working continuously on this, but between cross-team delays and unrealistic expectations, I don't know what more you expect from me right now.`);

  const hasVoiceOrAvatar = (settings?.avatar_provider || 'off') !== 'off';
  const [messages, setMessages] = useState<ChatMessage[]>(
    hasVoiceOrAvatar
      ? []
      : [
          {
            role: 'employee',
            content: initialGreeting,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          },
        ]
  );

  const [inputText, setInputText] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [emotionalState, setEmotionalState] = useState<string>(
    scenario.metadata?.persona?.initial_emotional_state ||
    (isSkill2 ? 'Neutral & Receptive' : isCustom ? 'Skeptical & Guarded' : 'Defensive & Stressed')
  );
  const [emotionTag, setEmotionTag] = useState<EmotionTag>(
    isSkill2 ? 'neutral' : 'defensive'
  );
  const [vocalTone, setVocalTone] = useState<VocalTone | undefined>(undefined);
  const [directorNoteCue, setDirectorNoteCue] = useState<string | undefined>(undefined);
  const [latestSpeechText, setLatestSpeechText] = useState<string>(initialGreeting);
  const [speechTriggerId, setSpeechTriggerId] = useState<number>(1);
  const [isListeningMic, setIsListeningMic] = useState(false);
  const [isTranscribingMic, setIsTranscribingMic] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const recognitionRef = useRef<any>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const speechRecognizedTextRef = useRef<string>('');
  const baseInputBeforeMicRef = useRef<string>('');
  const autoSendAfterMicRef = useRef<boolean>(false);
  const micSessionActiveRef = useRef<boolean>(false);
  const [showContext, setShowContext] = useState(false);
  const [showConversation, setShowConversation] = useState(false);

  // Configurable Countdown Timer (up to 30-minute session cap)
  const maxMinutes = Math.min(30, scenario.duration_minutes || 30);
  const MAX_PRACTICE_SECONDS = maxMinutes * 60;
  const [timeRemaining, setTimeRemaining] = useState<number>(MAX_PRACTICE_SECONDS);
  const [isTimerRunning, setIsTimerRunning] = useState<boolean>(false);
  const [sessionStartTime, setSessionStartTime] = useState<string>(new Date().toISOString());

  // Consent & Multimodal Capture State
  const [consentInfo, setConsentInfo] = useState<ConsentStartPayload | null>(null);
  const [chunksUploaded, setChunksUploaded] = useState<number>(0);
  const [lowLightWarning, setLowLightWarning] = useState<boolean>(false);
  const [isEndingSession, setIsEndingSession] = useState<boolean>(false);

  const sessionStartMsRef = useRef<number>(Date.now());
  const sessionStreamRef = useRef<MediaStream | null>(null);
  const sessionRecorderRef = useRef<MediaRecorder | null>(null);
  const chunkIndexRef = useRef<number>(0);
  const uploadChainRef = useRef<Promise<void>>(Promise.resolve());
  const learnerVideoRef = useRef<HTMLVideoElement>(null);
  const aiSpeechEventsRef = useRef<AiSpeechEvent[]>([]);
  const interruptionEventsRef = useRef<InterruptionEvent[]>([]);
  const brightnessSamplesRef = useRef<number[]>([]);

  // Full-Duplex VAD & Two-Way Interruption State
  const [isFullDuplex, setIsFullDuplex] = useState<boolean>(true);
  const [vadVoiceActive, setVadVoiceActive] = useState<boolean>(false);
  const [interruptionBanner, setInterruptionBanner] = useState<string | null>(null);
  const avatarStageRef = useRef<AnamAvatarStageHandle | null>(null);
  const vadControllerRef = useRef<DuplexVadController | null>(null);
  const duplexRecRef = useRef<any>(null);
  const duplexUtteranceRef = useRef<string>('');
  const duplexResultOffsetRef = useRef<number>(0);
  const duplexLastResultsLenRef = useRef<number>(0);
  const latestSpeechCleanRef = useRef<string>('');
  const lastBargeInWallMsRef = useRef<number>(0);
  const aiPlaybackStartedWallRef = useRef<number>(0);
  const vadVoiceActiveRef = useRef<boolean>(false);
  const speechTriggerIdRef = useRef<number>(1);
  const pendingAiTurnsRef = useRef<
    Map<number, { content: string; timestamp: string; offset_seconds: number; interrupted_by?: 'ai' }>
  >(new Map());
  const chatRevealTimerRef = useRef<number | null>(null);
  const activeRevealOrigTextRef = useRef<string>('');
  const messagesRef = useRef<ChatMessage[]>(messages);
  const isSendingRef = useRef<boolean>(isSending);
  const triggerKeywordsRef = useRef<string[]>([]);
  const aiCutInPendingRef = useRef<boolean>(false);
  const lastAiCutInWallMsRef = useRef<number>(0);
  const aiCutInStartedAtMsRef = useRef<number | null>(null);
  const pendingYieldEventIdRef = useRef<string | null>(null);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    vadVoiceActiveRef.current = vadVoiceActive;
  }, [vadVoiceActive]);

  useEffect(() => {
    speechTriggerIdRef.current = speechTriggerId;
  }, [speechTriggerId]);

  const clearChatRevealTimer = () => {
    if (chatRevealTimerRef.current !== null) {
      window.clearInterval(chatRevealTimerRef.current);
      chatRevealTimerRef.current = null;
    }
  };

  const commitAiTurnImmediately = (triggerId: number) => {
    const pending = pendingAiTurnsRef.current.get(triggerId);
    if (!pending) return;
    pendingAiTurnsRef.current.delete(triggerId);
    clearChatRevealTimer();
    activeRevealOrigTextRef.current = pending.content;
    setMessages((prev) => {
      const next: ChatMessage[] = [
        ...prev,
        {
          role: 'employee',
          content: pending.content,
          timestamp: pending.timestamp,
          offset_seconds: pending.offset_seconds,
          ...(pending.interrupted_by ? { interrupted_by: pending.interrupted_by } : {}),
        },
      ];
      messagesRef.current = next;
      return next;
    });
  };

  const handleSpeechPlaybackStart = (triggerId: number, durationMs: number) => {
    const pending = pendingAiTurnsRef.current.get(triggerId);
    if (!pending) return;
    pendingAiTurnsRef.current.delete(triggerId);
    clearChatRevealTimer();

    const cleanFull = pending.content.replace(/\[[^\]]+\]\s*/g, '').trim() || pending.content;
    activeRevealOrigTextRef.current = cleanFull;
    aiPlaybackStartedWallRef.current = Date.now();
    // Flush any pre-playback SpeechRecognition buffer so old words never trigger false barge-in
    duplexResultOffsetRef.current = duplexLastResultsLenRef.current;
    duplexUtteranceRef.current = '';
    const words = cleanFull.split(/\s+/).filter(Boolean);
    const initialWords = words.length <= 2 ? cleanFull : words.slice(0, 2).join(' ');

    const newMsg: ChatMessage = {
      role: 'employee',
      content: initialWords,
      timestamp: pending.timestamp,
      offset_seconds: pending.offset_seconds,
      ...(pending.interrupted_by ? { interrupted_by: pending.interrupted_by } : {}),
    };

    const nextWithNew = [...messagesRef.current, newMsg];
    messagesRef.current = nextWithNew;
    setMessages(nextWithNew);

    if (words.length <= 2) return;

    const targetIndex = nextWithNew.length - 1;
    const started = Date.now();
    const safeDuration = Math.max(800, durationMs - 300);

    chatRevealTimerRef.current = window.setInterval(() => {
      const progress = Math.min(1, (Date.now() - started) / safeDuration);
      const count = Math.max(2, Math.min(words.length, Math.ceil(words.length * progress)));
      const partial = words.slice(0, count).join(' ');

      setMessages((prev) => {
        if (!prev[targetIndex] || prev[targetIndex].truncated) {
          clearChatRevealTimer();
          return prev;
        }
        const updated = [...prev];
        updated[targetIndex] = { ...updated[targetIndex], content: partial };
        messagesRef.current = updated;
        return updated;
      });

      if (count >= words.length) {
        clearChatRevealTimer();
      }
    }, 90);
  };

  useEffect(() => {
    latestSpeechCleanRef.current = (latestSpeechText || '').replace(/\[[^\]]+\]\s*/g, '').toLowerCase();
  }, [latestSpeechText]);

  useEffect(() => {
    isSendingRef.current = isSending;
  }, [isSending]);

  const stopDuplexControllers = () => {
    if (vadControllerRef.current) {
      vadControllerRef.current.stop();
      vadControllerRef.current = null;
    }
    if (duplexRecRef.current) {
      const rec = duplexRecRef.current;
      duplexRecRef.current = null;
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try {
        rec.abort ? rec.abort() : rec.stop();
      } catch {}
    }
    setVadVoiceActive(false);
  };

  // Stop webcam/mic & session MediaRecorder cleanly on unmount or scenario reset
  const teardownSessionCapture = async (): Promise<void> => {
    stopDuplexControllers();
    const rec = sessionRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      await new Promise<void>((resolve) => {
        const prevOnStop = rec.onstop;
        rec.onstop = (ev) => {
          if (typeof prevOnStop === 'function') prevOnStop.call(rec, ev);
          resolve();
        };
        try {
          rec.stop();
        } catch {
          resolve();
        }
      });
    }
    sessionRecorderRef.current = null;

    try {
      await uploadChainRef.current;
    } catch {}

    if (sessionStreamRef.current) {
      sessionStreamRef.current.getTracks().forEach((t) => t.stop());
      sessionStreamRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      if (sessionRecorderRef.current && sessionRecorderRef.current.state !== 'inactive') {
        try {
          sessionRecorderRef.current.stop();
        } catch {}
      }
      if (sessionStreamRef.current) {
        sessionStreamRef.current.getTracks().forEach((t) => t.stop());
        sessionStreamRef.current = null;
      }
    };
  }, []);

  // Attach consented camera stream to PiP preview & run lightweight 2s brightness telemetry
  useEffect(() => {
    if (!consentInfo || consentInfo.captureMode !== 'audio_video' || !sessionStreamRef.current) return;
    if (learnerVideoRef.current) {
      learnerVideoRef.current.srcObject = sessionStreamRef.current;
    }
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 36;
    const ctx = canvas.getContext('2d');
    const interval = window.setInterval(() => {
      const vid = learnerVideoRef.current;
      if (!vid || !ctx || vid.readyState < 2) return;
      ctx.drawImage(vid, 0, 0, 64, 36);
      const data = ctx.getImageData(0, 0, 64, 36).data;
      let sum = 0;
      for (let i = 0; i < data.length; i += 4) {
        sum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      }
      const luma = sum / (64 * 36);
      brightnessSamplesRef.current.push(luma);
      setLowLightWarning(luma < 35);
    }, 2000);
    return () => window.clearInterval(interval);
  }, [consentInfo]);

  const handleConsentAccepted = (payload: ConsentStartPayload) => {
    setConsentInfo(payload);
    sessionStartMsRef.current = Date.now();
    setSessionStartTime(new Date().toISOString());
    setTimeRemaining(MAX_PRACTICE_SECONDS);
    setIsTimerRunning(true);
    setChunksUploaded(0);
    chunkIndexRef.current = 0;
    aiSpeechEventsRef.current = [];
    interruptionEventsRef.current = [];
    brightnessSamplesRef.current = [];
    setInterruptionBanner(null);
    setIsFullDuplex(payload.captureMode !== 'transcript_only');

    fetchRoleplayTriggers(scenario.id).then((cfg) => {
      triggerKeywordsRef.current = cfg.trigger_keywords || [];
    });

    if (payload.stream && payload.recordingId) {
      sessionStreamRef.current = payload.stream;
      const recId = payload.recordingId;
      const isVideo = payload.captureMode === 'audio_video';
      const preferredMimes = isVideo
        ? ['video/webm;codecs=vp8,opus', 'video/webm']
        : ['audio/webm;codecs=opus', 'audio/webm'];
      const chosenMime = preferredMimes.find((m) => MediaRecorder.isTypeSupported(m)) || '';

      try {
        const recorder = chosenMime
          ? new MediaRecorder(payload.stream, { mimeType: chosenMime, videoBitsPerSecond: isVideo ? 500000 : undefined })
          : new MediaRecorder(payload.stream);

        recorder.ondataavailable = (ev) => {
          if (!ev.data || ev.data.size === 0) return;
          const idx = chunkIndexRef.current++;
          const blob = ev.data;
          uploadChainRef.current = uploadChainRef.current
            .then(() => uploadMediaChunk(recId, idx, blob, chosenMime || blob.type || 'video/webm'))
            .then(() => setChunksUploaded((c) => c + 1))
            .catch((err) => console.warn(`Chunk ${idx} upload warning:`, err));
        };
        sessionRecorderRef.current = recorder;
        // 30-second encrypted chunk uploads
        recorder.start(30000);
      } catch (err) {
        console.warn('Session MediaRecorder initialization fallback:', err);
      }
    }
  };

  // Reset state whenever scenario changes
  useEffect(() => {
    if (sessionRecorderRef.current && sessionRecorderRef.current.state !== 'inactive') {
      try {
        sessionRecorderRef.current.stop();
      } catch {}
    }
    if (sessionStreamRef.current) {
      sessionStreamRef.current.getTracks().forEach((t) => t.stop());
      sessionStreamRef.current = null;
    }
    clearChatRevealTimer();
    pendingAiTurnsRef.current.clear();
    setConsentInfo(null);
    const nextInitTrigger = speechTriggerIdRef.current + 1;
    speechTriggerIdRef.current = nextInitTrigger;
    if ((settings?.avatar_provider || 'off') !== 'off') {
      pendingAiTurnsRef.current.set(nextInitTrigger, {
        content: initialGreeting,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        offset_seconds: 0,
      });
      messagesRef.current = [];
      setMessages([]);
    } else {
      const initMsgs: ChatMessage[] = [
        {
          role: 'employee',
          content: initialGreeting,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          offset_seconds: 0,
        },
      ];
      messagesRef.current = initMsgs;
      setMessages(initMsgs);
    }
    setEmotionalState(
      scenario.metadata?.persona?.initial_emotional_state ||
      (isSkill2 ? 'Neutral & Receptive' : isCustom ? 'Skeptical & Guarded' : 'Defensive & Stressed')
    );
    setEmotionTag(isSkill2 ? 'neutral' : 'defensive');
    setDirectorNoteCue(undefined);
    setLatestSpeechText(initialGreeting);
    setSpeechTriggerId(nextInitTrigger);
    const secs = Math.min(30, scenario.duration_minutes || 30) * 60;
    setTimeRemaining(secs);
    setIsTimerRunning(false);
    setSessionStartTime(new Date().toISOString());
  }, [scenario.id, initialGreeting, isSkill2, isCustom, scenario.duration_minutes]);

  const chatScrollRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isSending]);

  const finalizeAndEndPractice = async (finalMessages: ChatMessage[], durationSecs: number) => {
    if (isEndingSession) return;
    setIsEndingSession(true);
    setIsTimerRunning(false);
    await teardownSessionCapture();

    const avgBrightness =
      brightnessSamplesRef.current.length > 0
        ? Number(
            (
              brightnessSamplesRef.current.reduce((a, b) => a + b, 0) /
              brightnessSamplesRef.current.length
            ).toFixed(1)
          )
        : undefined;

    const mediaMeta: PracticeMediaMeta = {
      recordingId: consentInfo?.recordingId || null,
      captureMode: consentInfo?.captureMode || 'transcript_only',
      retentionPolicy: consentInfo?.retentionPolicy || 'delete_after_analysis',
      aiSpeechEvents: aiSpeechEventsRef.current,
      interruptionEvents: interruptionEventsRef.current,
      clientVisionTelemetry:
        avgBrightness !== undefined
          ? { mean_brightness: avgBrightness, sample_count: brightnessSamplesRef.current.length }
          : undefined,
    };

    onEndPractice(finalMessages, durationSecs, sessionStartTime, mediaMeta);
  };

  // Scenario 1: Learner interrupts AI Avatar
  const handleLearnerBargeIn = async (onsetMs: number) => {
    const nowWall = Date.now();
    if (nowWall - lastBargeInWallMsRef.current < 700) return;
    lastBargeInWallMsRef.current = nowWall;

    clearChatRevealTimer();
    const timing = (await avatarStageRef.current?.interruptPlayback()) || { elapsedMs: 1200, estTotalMs: 4000 };
    const currentMsgs = [...messagesRef.current];
    const lastAiIdx = [...currentMsgs].reverse().findIndex((m) => m.role === 'employee');
    const actualIdx = lastAiIdx >= 0 ? currentMsgs.length - 1 - lastAiIdx : -1;

    let origText = '';
    let spokenText = '';
    if (actualIdx >= 0 && !currentMsgs[actualIdx].truncated) {
      const currentShown = currentMsgs[actualIdx].content.replace(/\s*\.\.\.\s*\[interrupted\]$/, '').trim();
      origText = activeRevealOrigTextRef.current || currentShown;
      const origWords = origText.split(/\s+/).filter(Boolean);
      const shownWords = currentShown.split(/\s+/).filter(Boolean);
      if (shownWords.length > 0 && shownWords.length < origWords.length) {
        spokenText = `${shownWords.join(' ')} ... [interrupted]`;
      } else {
        const ratio = Math.min(0.92, Math.max(0.15, timing.elapsedMs / Math.max(1000, timing.estTotalMs)));
        const keepWords = Math.max(2, Math.min(origWords.length, Math.round(origWords.length * ratio)));
        spokenText = origWords.slice(0, keepWords).join(' ') + ' ... [interrupted]';
      }
      currentMsgs[actualIdx] = {
        ...currentMsgs[actualIdx],
        content: spokenText,
        truncated: true,
        interrupted_by: 'learner',
      };
      messagesRef.current = currentMsgs;
      setMessages(currentMsgs);
    }

    const offsetSec = Number(Math.max(0, (onsetMs - sessionStartMsRef.current) / 1000).toFixed(1));
    const evt: InterruptionEvent = {
      id: `intr_${Date.now()}_learner`,
      type: 'learner_interrupted_ai',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      offset_seconds: offsetSec,
      trigger_reason: 'learner_barge_in_gt_200ms',
      truncated_spoken_text: spokenText || undefined,
      original_text: origText || undefined,
    };
    interruptionEventsRef.current.push(evt);
    setInterruptionBanner('Learner Barge-In • AI Truncated');
    window.setTimeout(() => setInterruptionBanner(null), 4000);
  };

  // Scenario 2: AI Persona interrupts Learner (prolonged >8s OR trigger keyword)
  const triggerAiCutIn = async (
    reason: 'prolonged_speech' | 'defensive_trigger',
    keyword: string | null,
    speechDurationMs: number
  ) => {
    const now = Date.now();
    if (aiCutInPendingRef.current || now - lastAiCutInWallMsRef.current < 11000) return;
    aiCutInPendingRef.current = true;
    lastAiCutInWallMsRef.current = now;

    const partial = (duplexUtteranceRef.current || inputText || '...').trim();
    const learnerCutText = partial.endsWith('[cut off by AI]') ? partial : `${partial} ... [cut off by AI]`;

    // Clear active speech recognition buffer cleanly
    duplexUtteranceRef.current = '';
    duplexResultOffsetRef.current = duplexLastResultsLenRef.current;
    setInputText('');
    vadControllerRef.current?.resetTurnTimers();

    const cutOffsetSec = Number(Math.max(0, (now - sessionStartMsRef.current) / 1000).toFixed(1));
    const learnerCutMsg: ChatMessage = {
      role: 'manager',
      content: learnerCutText,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      offset_seconds: cutOffsetSec,
      truncated: true,
      interrupted_by: 'ai',
    };
    const nextHistory = [...messagesRef.current, learnerCutMsg];
    setMessages(nextHistory);

    const evtId = `intr_${now}_ai`;
    aiCutInStartedAtMsRef.current = now;
    pendingYieldEventIdRef.current = evtId;
    const evt: InterruptionEvent = {
      id: evtId,
      type: 'ai_interrupted_learner',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      offset_seconds: cutOffsetSec,
      trigger_reason: reason,
      trigger_keyword: keyword,
      truncated_spoken_text: learnerCutText,
      latency_to_yield_ms: null,
      yielded_within_500ms: null,
    };
    interruptionEventsRef.current.push(evt);
    setInterruptionBanner('AI Interrupted');

    try {
      const resp = await triggerPersonaInterjection({
        scenario_id: scenario.id,
        partial_text: partial,
        speech_duration_ms: speechDurationMs,
        trigger_reason: reason,
        trigger_keyword: keyword,
        messages: nextHistory,
      });

      if (!resp.ai_interrupted) return;
      setEmotionalState(resp.emotional_state);
      if (resp.emotion_tag) setEmotionTag(resp.emotion_tag);
      if (resp.vocal_tone) setVocalTone(resp.vocal_tone);
      setDirectorNoteCue('angry');

      const aiOffset = Number(Math.max(0, (Date.now() - sessionStartMsRef.current) / 1000).toFixed(1));
      const nextCutTrigger = speechTriggerIdRef.current + 1;
      speechTriggerIdRef.current = nextCutTrigger;
      pendingAiTurnsRef.current.set(nextCutTrigger, {
        content: resp.interjection_text,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        offset_seconds: aiOffset,
        interrupted_by: 'ai',
      });
      setLatestSpeechText(resp.interjection_text);
      setSpeechTriggerId(nextCutTrigger);
    } catch (err) {
      console.warn('AI interjection error:', err);
    } finally {
      window.setTimeout(() => {
        aiCutInPendingRef.current = false;
      }, 2500);
    }
  };

  // Start / Stop Full-Duplex VAD + Streaming STT when stream & isFullDuplex active
  useEffect(() => {
    if (!consentInfo || !isFullDuplex || consentInfo.captureMode === 'transcript_only' || !sessionStreamRef.current) {
      stopDuplexControllers();
      return;
    }

    const vad = new DuplexVadController({
      isAiSpeaking: () => Boolean(avatarStageRef.current?.isCurrentlySpeaking()),
      onSpeechConfirmed: () => {
        setVadVoiceActive(true);
      },
      onBargeInDetected: (onsetMs) => {
        handleLearnerBargeIn(onsetMs);
      },
      onProlongedSpeech: (durationMs) => {
        triggerAiCutIn('prolonged_speech', null, durationMs);
      },
      onSpeechEnded: (endedAtMs) => {
        setVadVoiceActive(false);
        if (pendingYieldEventIdRef.current && aiCutInStartedAtMsRef.current) {
          const latencyMs = Math.max(0, endedAtMs - aiCutInStartedAtMsRef.current);
          const yielded = latencyMs <= 500;
          const targetId = pendingYieldEventIdRef.current;
          interruptionEventsRef.current = interruptionEventsRef.current.map((ev) =>
            ev.id === targetId
              ? { ...ev, latency_to_yield_ms: latencyMs, yielded_within_500ms: yielded }
              : ev
          );
          pendingYieldEventIdRef.current = null;
          aiCutInStartedAtMsRef.current = null;
        }
      },
      onTurnSilenceComplete: () => {
        const spoken = duplexUtteranceRef.current.trim();
        const personaFirst = personaName.trim().split(/\s+/)[0] || '';
        const escapedPersona = personaFirst.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const bareCommandRe = new RegExp(
          `^(?:hey\\s+)?(?:stop|wait|hold\\s+on|hang\\s+on|excuse\\s+me|pause|quiet|listen|one\\s+second|just\\s+a\\s+second${
            escapedPersona ? `|${escapedPersona}` : ''
          })[\\s,.!?]*$`,
          'i'
        );
        // If user only said a bare stop cue ("Stop" / "Jessica"), don't send that single word — wait for their real statement
        if (spoken && bareCommandRe.test(spoken)) {
          duplexUtteranceRef.current = '';
          duplexResultOffsetRef.current = duplexLastResultsLenRef.current;
          setInputText('');
          return;
        }
        if (spoken && !isSendingRef.current && !aiCutInPendingRef.current) {
          duplexUtteranceRef.current = '';
          submitUserMessage(spoken);
        }
      },
      onLevelUpdate: (_rms, active) => {
        setVadVoiceActive(active);
      },
    });
    vadControllerRef.current = vad;
    vad.start(sessionStreamRef.current);
    const existingSpeaker = avatarStageRef.current?.getSpeakerStream() || null;
    if (existingSpeaker) {
      vad.setSpeakerStream(existingSpeaker);
    }

    // Continuous streaming Web Speech STT while full-duplex is active
    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRec) {
      const startRecognition = () => {
        if (!vadControllerRef.current) return;
        try {
          const rec = new SpeechRec();
          rec.lang = 'en-US';
          rec.continuous = true;
          rec.interimResults = true;
          duplexResultOffsetRef.current = 0;
          duplexLastResultsLenRef.current = 0;
          rec.onresult = (event: any) => {
            if (!vadControllerRef.current) return;
            duplexLastResultsLenRef.current = event.results.length;
            let text = '';
            for (let i = duplexResultOffsetRef.current; i < event.results.length; i++) {
              text += event.results[i][0]?.transcript || '';
            }
            const clean = text.trim();
            if (!clean) return;

            // While AI is actively speaking, ONLY interrupt on clear explicit command words
            // ("stop", "wait", "hold on", "hang on", "excuse me", "pause", "listen", or persona name).
            if (avatarStageRef.current?.isCurrentlySpeaking()) {
              const sinceStart = Date.now() - aiPlaybackStartedWallRef.current;
              if (sinceStart < 350) {
                duplexResultOffsetRef.current = event.results.length;
                return;
              }
              const personaFirst = (personaName.trim().split(/\s+/)[0] || '').toLowerCase();
              const escapedPersona = personaFirst.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
              const interruptCmdRe = new RegExp(
                `\\b(?:stop|wait|hold\\s+on|hang\\s+on|excuse\\s+me|pause|quiet|one\\s+second|just\\s+a\\s+second|let\\s+me\\s+speak|listen${
                  escapedPersona ? `|${escapedPersona}` : ''
                })\\b`,
                'i'
              );
              const matchedCmd = clean.match(interruptCmdRe);
              const aiText = latestSpeechCleanRef.current;
              const spokenWords = clean.toLowerCase().split(/\s+/).filter(Boolean);
              const overlapCount = spokenWords.filter((w) => w.length > 2 && aiText.includes(w)).length;
              const looksLikeEcho = spokenWords.length > 0 && overlapCount / spokenWords.length >= 0.65;

              if (matchedCmd && (!looksLikeEcho || (personaFirst && clean.toLowerCase().includes(personaFirst)))) {
                void handleLearnerBargeIn(Date.now());
                duplexUtteranceRef.current = clean;
                setInputText(clean);
              } else if (looksLikeEcho || !vadVoiceActiveRef.current) {
                duplexResultOffsetRef.current = event.results.length;
              } else {
                duplexUtteranceRef.current = clean;
                setInputText(clean);
              }
              return;
            }

            duplexUtteranceRef.current = clean;
            setInputText(clean);

            // Context-aware accusatory cut-in check (ignores negated phrases like "I don't blame you")
            const matchedKw = findAccusatoryCutInPhrase(clean, triggerKeywordsRef.current);
            if (matchedKw && !aiCutInPendingRef.current) {
              triggerAiCutIn('defensive_trigger', matchedKw, 0);
            }
          };
          rec.onend = () => {
            if (vadControllerRef.current && duplexRecRef.current === rec) {
              window.setTimeout(startRecognition, 250);
            }
          };
          rec.onerror = () => {};
          duplexRecRef.current = rec;
          rec.start();
        } catch {}
      };
      startRecognition();
    }

    return () => {
      stopDuplexControllers();
    };
  }, [consentInfo, isFullDuplex, scenario.id]);

  // Timer Countdown Effect (Auto-ends at 30-min / scenario duration limit)
  useEffect(() => {
    if (!isTimerRunning) return;
    const interval = setInterval(() => {
      setTimeRemaining((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          setIsTimerRunning(false);
          setTimeout(() => {
            finalizeAndEndPractice(messages, MAX_PRACTICE_SECONDS);
          }, 100);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [isTimerRunning, messages, MAX_PRACTICE_SECONDS]);

  const formatTimer = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const handleManualEnd = () => {
    const duration = MAX_PRACTICE_SECONDS - timeRemaining;
    finalizeAndEndPractice(messages, duration);
  };

  const submitUserMessage = async (textToSend: string) => {
    const cleanText = textToSend.trim();
    if (!cleanText || isSendingRef.current) return;

    // Reset all mic & input buffers immediately so delayed speech events cannot restore sent text
    isSendingRef.current = true;
    micSessionActiveRef.current = false;
    autoSendAfterMicRef.current = false;
    baseInputBeforeMicRef.current = '';
    speechRecognizedTextRef.current = '';
    duplexUtteranceRef.current = '';
    duplexResultOffsetRef.current = duplexLastResultsLenRef.current;
    audioChunksRef.current = [];

    const currentTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const learnerOffset = Number(Math.max(0, (Date.now() - sessionStartMsRef.current) / 1000).toFixed(1));

    const userMsg: ChatMessage = {
      role: 'manager',
      content: cleanText,
      timestamp: currentTime,
      offset_seconds: learnerOffset,
    };

    const newHistory = [...messagesRef.current, userMsg];
    messagesRef.current = newHistory;
    setMessages(newHistory);
    setInputText('');
    setMicError(null);
    setIsSending(true);

    try {
      const resp = await sendRoleplayMessage({
        scenario_id: scenario.id,
        messages: newHistory,
      });

      setEmotionalState(resp.emotional_state);
      if (resp.emotion_tag) setEmotionTag(resp.emotion_tag);
      if (resp.vocal_tone) setVocalTone(resp.vocal_tone);
      setDirectorNoteCue(resp.director_note_cue);

      const aiOffset = Number(Math.max(0, (Date.now() - sessionStartMsRef.current) / 1000).toFixed(1));
      const nextTrigger = speechTriggerIdRef.current + 1;
      speechTriggerIdRef.current = nextTrigger;
      pendingAiTurnsRef.current.set(nextTrigger, {
        content: resp.message,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        offset_seconds: aiOffset,
      });
      setLatestSpeechText(resp.tagged_message || resp.message);
      setSpeechTriggerId(nextTrigger);
    } catch (err) {
      console.error(err);
      alert('Failed to get persona response. Please try again.');
    } finally {
      isSendingRef.current = false;
      setIsSending(false);
    }
  };

  const stopMicCapture = (autoSend = false) => {
    micSessionActiveRef.current = false;
    autoSendAfterMicRef.current = autoSend;
    if (recognitionRef.current) {
      const rec = recognitionRef.current;
      recognitionRef.current = null;
      // Detach handlers before stopping so Chrome/Edge never fire a late onresult into the cleared textbox
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try {
        rec.abort ? rec.abort() : rec.stop();
      } catch {}
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {}
    } else if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
      setIsListeningMic(false);
      if (autoSend) {
        const spoken = speechRecognizedTextRef.current.trim();
        const combined = [baseInputBeforeMicRef.current, spoken].filter(Boolean).join(' ').trim();
        setInputText('');
        if (combined) submitUserMessage(combined);
      }
    } else {
      setIsListeningMic(false);
    }
  };

  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (isListeningMic) {
      stopMicCapture(true);
      return;
    }
    if (!inputText.trim() || isSending) return;
    await submitUserMessage(inputText);
  };

  const handleToggleMic = async () => {
    setMicError(null);
    if (isListeningMic) {
      stopMicCapture(false);
      return;
    }
    if (avatarStageRef.current?.isCurrentlySpeaking()) {
      void handleLearnerBargeIn(Date.now());
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setMicError('Microphone access requires localhost or HTTPS in a supported browser (Chrome/Edge).');
      return;
    }

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: FULL_DUPLEX_AUDIO_CONSTRAINTS });
      micStreamRef.current = stream;
    } catch (err: any) {
      const name = err?.name || '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setMicError('Microphone permission denied. Please click the lock/camera icon in your browser address bar and Allow Microphone.');
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        setMicError('No microphone detected on this device.');
      } else {
        setMicError(`Could not access microphone: ${err?.message || 'Unknown error'}`);
      }
      return;
    }

    baseInputBeforeMicRef.current = inputText.trim();
    speechRecognizedTextRef.current = '';
    autoSendAfterMicRef.current = false;
    micSessionActiveRef.current = true;
    audioChunksRef.current = [];
    setIsListeningMic(true);

    // 1. Live Web Speech API dictation (instant word-by-word text)
    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRec) {
      try {
        const recognition = new SpeechRec();
        recognition.lang = 'en-US';
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.onresult = (event: any) => {
          if (!micSessionActiveRef.current) return;
          let fullTranscript = '';
          for (let i = 0; i < event.results.length; i++) {
            fullTranscript += event.results[i][0]?.transcript || '';
          }
          speechRecognizedTextRef.current = fullTranscript.trim();
          const combined = [baseInputBeforeMicRef.current, speechRecognizedTextRef.current]
            .filter(Boolean)
            .join(' ');
          setInputText(combined);
        };
        recognition.onerror = (ev: any) => {
          console.warn('Web Speech API warning:', ev?.error);
          if (ev?.error === 'not-allowed') {
            setMicError('Speech recognition permission blocked by browser.');
          }
        };
        recognitionRef.current = recognition;
        recognition.start();
      } catch (e) {
        console.warn('SpeechRecognition start failed, relying on audio recorder:', e);
      }
    }

    // 2. Parallel MediaRecorder capture (universal fallback -> Gemini audio transcription)
    try {
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : '';
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };
      recorder.onstop = async () => {
        if (micStreamRef.current) {
          micStreamRef.current.getTracks().forEach((t) => t.stop());
          micStreamRef.current = null;
        }
        setIsListeningMic(false);

        const shouldAutoSend = autoSendAfterMicRef.current;
        const liveText = speechRecognizedTextRef.current.trim();
        if (liveText) {
          const combined = [baseInputBeforeMicRef.current, liveText].filter(Boolean).join(' ').trim();
          if (shouldAutoSend && combined) {
            setInputText('');
            await submitUserMessage(combined);
          } else {
            setInputText(combined);
          }
          return;
        }

        // If browser SpeechRecognition produced no words, fallback to backend Gemini transcription
        if (audioChunksRef.current.length > 0) {
          setIsTranscribingMic(true);
          try {
            const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
            const base64Audio = await new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onloadend = () => {
                const res = String(reader.result || '');
                resolve(res.includes(',') ? res.split(',')[1] : res);
              };
              reader.onerror = reject;
              reader.readAsDataURL(blob);
            });
            const res = await transcribeAudioBase64({
              audio_base64: base64Audio,
              mime_type: recorder.mimeType || 'audio/webm',
            });
            const transcribed = (res.text || '').trim();
            if (transcribed) {
              const combined = [baseInputBeforeMicRef.current, transcribed].filter(Boolean).join(' ').trim();
              if (shouldAutoSend && combined) {
                setInputText('');
                await submitUserMessage(combined);
              } else {
                setInputText(combined);
              }
            } else {
              setMicError('Could not hear clear speech. Please speak closer to the mic and try again.');
            }
          } catch (err: any) {
            const msg = String(err?.message || '');
            if (msg.includes('GEMINI_API_KEY')) {
              setMicError('Browser SpeechRecognition returned no text; add GEMINI_API_KEY in .env to enable universal mic transcription.');
            } else {
              setMicError('Audio transcription unavailable. Please type your response or use Chrome with mic enabled.');
            }
          } finally {
            setIsTranscribingMic(false);
          }
        }
      };
      mediaRecorderRef.current = recorder;
      recorder.start(250);
    } catch (recErr) {
      console.warn('MediaRecorder fallback unavailable:', recErr);
    }
  };

  const handleResetConversation = () => {
    if (confirm('Start a fresh conversation? Current conversation history will be reset.')) {
      setMessages([
        {
          role: 'employee',
          content: initialGreeting,
          timestamp: '6:26 PM',
        },
      ]);
      const resetState =
        scenario.metadata?.persona?.initial_emotional_state ||
        (isSkill2 ? 'Neutral & Receptive' : 'Defensive & Stressed');
      setEmotionalState(resetState);
      setEmotionTag(isSkill2 ? 'neutral' : 'defensive');
      setLatestSpeechText(initialGreeting);
      setSpeechTriggerId((prev) => prev + 1);
    }
  };

  const managerTurnCount = messages.filter((m) => m.role === 'manager').length;

  // Context-specific starters to help the manager start the conversation
  const samplePrompts = isSkill2
    ? [
        "Nick, I want to talk through the onboarding milestones. Over the past 3 weeks, 4 enterprise onboarding projects were delayed by 8–12 days and CSAT dropped from 94% to 79%.",
        "When CSV data was blocked, you missed two scheduled check-ins with Acme Corp without 24 hours notice. What could you have done differently to keep them informed?",
        "If you encounter technical blockers, what specific action could you take 24 hours in advance to reschedule and flag the blocker in Jira?",
      ]
    : scenario.id === 'scenario_l01'
    ? [
        "Jessica, I understand you are under a lot of pressure and working through a heavy workload on this project.",
        "I value your dedication on this deliverable and appreciate how hard you have been pushing to get it across the line.",
        "The deliverable is due tomorrow at 5 PM, and without an update, we cannot verify readiness. What is the current status?",
        "I am not questioning your effort; my concern is having visibility on completed components so we can clear any blockers together.",
      ]
    : [
        `${personaName}, I understand you are under pressure and working through a heavy workload on this deliverable.`,
        `I value your dedication and contributions to the team. Let's look at the blockers together so we can establish next steps.`,
        `I am not questioning your effort; my concern is having visibility on completed components so we can clear roadblocks together.`,
        `What specific support do you need from me or the team to unblock the current milestones?`
      ];

  const aaronCase = scenario.metadata?.aaron_case;

  if (!consentInfo) {
    return (
      <ConsentModal
        scenarioId={scenario.id}
        scenarioTitle={scenario.title || `Conversation with ${personaName}`}
        personaName={personaName}
        learnerId={currentUser.id}
        maxMinutes={maxMinutes}
        onConsentAccepted={handleConsentAccepted}
      />
    );
  }

  const learnerPiPNode = (
    <>
      {consentInfo.captureMode === 'audio_video' ? (
        <div className="relative w-40 sm:w-44 h-24 sm:h-28 rounded-2xl overflow-hidden border-2 border-white/85 shadow-2xl bg-slate-950">
          <video ref={learnerVideoRef} autoPlay muted playsInline className="w-full h-full object-cover" />
          <div className="absolute top-1.5 left-1.5 flex items-center space-x-1 bg-black/60 backdrop-blur-xs px-2 py-0.5 rounded-full text-[9px] font-semibold text-white">
            <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" />
            <span>You &bull; {chunksUploaded} chunks</span>
          </div>
          {lowLightWarning && (
            <div className="absolute bottom-1.5 left-1.5 right-1.5 text-center bg-amber-950/85 border border-amber-500/50 text-amber-200 text-[9px] font-semibold py-0.5 rounded-full">
              Low light detected
            </div>
          )}
        </div>
      ) : consentInfo.captureMode === 'audio_only' ? (
        <div className="flex items-center space-x-2 bg-black/55 backdrop-blur-md border border-white/20 px-3 py-2 rounded-2xl text-[11px] text-white shadow-lg">
          <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
          <Mic className="w-3.5 h-3.5 text-indigo-300" />
          <span className="font-semibold">Audio-Only ({chunksUploaded})</span>
        </div>
      ) : (
        <div className="flex items-center space-x-1.5 bg-black/50 backdrop-blur-md border border-white/15 px-3 py-1.5 rounded-2xl text-[10px] text-slate-300 shadow-lg">
          <CamOffIcon className="w-3.5 h-3.5" />
          <span>Transcript-Only</span>
        </div>
      )}
    </>
  );

  return (
    <div className="flex-1 flex flex-col h-full bg-gradient-to-br from-[#f4f5fc] via-[#eceef9] to-[#e7eaf7] overflow-hidden">
      {/* Clean Top Bar matching executive video-lab layout */}
      <header className="h-16 px-6 flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center space-x-3 min-w-0">
          <div className="min-w-0">
            <div className="flex items-center space-x-2">
              <span className="text-[11px] font-medium text-slate-500">
                Scenario &bull; {scenario.code}
              </span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/80 border border-indigo-100 text-slate-700">
                Turn {managerTurnCount}
              </span>
              {consentInfo.captureMode !== 'transcript_only' && (
                <button
                  type="button"
                  onClick={() => setIsFullDuplex((v) => !v)}
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border flex items-center space-x-1 cursor-pointer transition-colors ${
                    isFullDuplex
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                      : 'bg-white/85 border-slate-200 text-slate-600'
                  }`}
                  title="Toggle real-time Dual Mode (hands-free barge-in) vs Manual Turn Mode"
                >
                  <Radio className={`w-2.5 h-2.5 ${vadVoiceActive && isFullDuplex ? 'text-rose-500 animate-ping' : ''}`} />
                  <span>{isFullDuplex ? 'Dual Mode: VAD ON' : 'Manual Mode'}</span>
                </button>
              )}
            </div>
            <h1 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight truncate">
              {scenario.title || (isSkill2
                ? "Document Performance with STAR/AR — Discussion with Nick"
                : `Respond to Defensive Reactions — Discussion with ${personaName}`)}
            </h1>
          </div>
        </div>

        <div className="flex items-center space-x-2.5 shrink-0">
          {/* Countdown Timer Pill */}
          <div
            className={`flex items-center space-x-1.5 px-3.5 py-1.5 rounded-full border text-xs font-mono font-semibold shadow-2xs transition-all ${
              timeRemaining <= 60
                ? 'bg-rose-50 border-rose-300 text-[#e11d48] animate-pulse'
                : timeRemaining <= 180
                ? 'bg-amber-50 border-amber-300 text-amber-800'
                : 'bg-white/90 border-indigo-100/80 text-slate-700'
            }`}
            title={`Max practice conversation duration: ${maxMinutes} minutes`}
          >
            <Clock className="w-3.5 h-3.5 text-slate-500" />
            <span>{formatTimer(timeRemaining)}</span>
            <span className="text-[11px] text-slate-400 font-sans font-normal hidden sm:inline">
              / {maxMinutes}:00
            </span>
          </div>

          <button
            type="button"
            onClick={() => setShowContext(!showContext)}
            className={`px-3.5 py-1.5 rounded-full border text-xs font-semibold transition-all flex items-center space-x-1.5 shadow-2xs cursor-pointer ${
              showContext
                ? 'bg-[#161936] border-[#161936] text-white'
                : 'bg-white/90 border-indigo-100/80 text-slate-700 hover:bg-white'
            }`}
            title="Show or hide scenario tips, objectives & key facts"
          >
            <Lightbulb className={`w-3.5 h-3.5 ${showContext ? 'text-amber-300' : 'text-indigo-600'}`} />
            <span>{showContext ? 'Hide Tips' : 'Show Tips'}</span>
          </button>

          <button
            type="button"
            onClick={handleResetConversation}
            className="hidden md:flex items-center space-x-1 px-3 py-1.5 rounded-full bg-white/90 border border-indigo-100/80 text-xs font-semibold text-slate-600 hover:bg-white transition-colors shadow-2xs cursor-pointer"
            title="Restart conversation from Turn 0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>

          <button
            type="button"
            onClick={handleManualEnd}
            disabled={managerTurnCount === 0 || isEndingSession}
            className={`px-4 py-1.5 rounded-full border text-xs font-semibold transition-all shadow-2xs flex items-center space-x-1.5 ${
              managerTurnCount > 0 && !isEndingSession
                ? 'bg-white/95 hover:bg-[#e11d48] text-slate-800 hover:text-white border-indigo-100/80 hover:border-[#e11d48] cursor-pointer'
                : 'bg-white/60 border-slate-200/80 text-slate-400 cursor-not-allowed'
            }`}
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{isEndingSession ? 'Finalizing...' : 'End Session'}</span>
          </button>
        </div>
      </header>

      {/* Main Content Stage + Collapsible Conversation & Tips Drawers */}
      <div className="flex-1 flex gap-4 px-5 pb-5 min-h-0 overflow-hidden">
        {/* Video Call Hero Stage + Quick Type Bar */}
        <div className="flex-1 min-w-0 flex flex-col gap-3 min-h-0">
          <div className="flex-1 min-h-0">
            <AnamAvatarStage
              ref={avatarStageRef}
              scenarioId={scenario.id}
              personaName={personaName}
              personaRole={personaRole}
              emotionalState={emotionalState}
              emotionTag={emotionTag}
              vocalTone={vocalTone}
              directorNoteCue={directorNoteCue}
              latestSpeechText={latestSpeechText}
              speechTriggerId={speechTriggerId}
              defaultProvider={settings?.avatar_provider || 'off'}
              configuredProviders={settings?.avatar_providers}
              onOpenSettings={onOpenSettings}
              sessionStartMs={sessionStartMsRef.current}
              onAiSpeechWindow={(ev) => {
                aiSpeechEventsRef.current.push(ev);
              }}
              onSpeechPlaybackStart={handleSpeechPlaybackStart}
              onSpeechPlaybackFallback={commitAiTurnImmediately}
              onManualInterrupt={() => void handleLearnerBargeIn(Date.now())}
              onSpeakerStreamChange={(stream) => {
                vadControllerRef.current?.setSpeakerStream(stream);
              }}
              interruptionBanner={interruptionBanner}
              learnerPiP={learnerPiPNode}
              isMicListening={isListeningMic}
              onToggleMic={handleToggleMic}
              isFullDuplex={isFullDuplex}
              showDuplexToggle={consentInfo.captureMode !== 'transcript_only'}
              vadVoiceActive={vadVoiceActive}
              onToggleFullDuplex={() => setIsFullDuplex((v) => !v)}
              showConversation={showConversation}
              onToggleConversation={() => setShowConversation((v) => !v)}
              onEndSession={handleManualEnd}
              canEndSession={managerTurnCount > 0}
              isEndingSession={isEndingSession}
            />
          </div>

          {/* Always-Accessible Quick Type & Manual Mic Dock when Conversation Drawer is hidden */}
          {!showConversation && (
            <div className="bg-white/90 backdrop-blur-md border border-white/80 rounded-2xl p-3 shadow-lg shrink-0 space-y-2">
              {managerTurnCount === 0 && (
                <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
                  <span className="text-[10px] font-bold text-[#e11d48] uppercase tracking-wider shrink-0 flex items-center space-x-1">
                    <Sparkles className="w-3 h-3" />
                    <span>Quick Starters:</span>
                  </span>
                  {samplePrompts.slice(0, 2).map((p, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setInputText(p)}
                      className="text-left px-3 py-1 rounded-full bg-slate-100 hover:bg-rose-50 hover:text-[#e11d48] border border-slate-200 hover:border-rose-200 text-[11px] text-slate-700 truncate max-w-xs shrink-0 cursor-pointer transition-colors"
                      title={p}
                    >
                      &quot;{p}&quot;
                    </button>
                  ))}
                </div>
              )}

              {(isListeningMic || isTranscribingMic || micError) && (
                <div className="flex items-center justify-between text-[11px] font-medium px-1">
                  {micError ? (
                    <span className="text-rose-600 flex items-center space-x-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>{micError}</span>
                    </span>
                  ) : isTranscribingMic ? (
                    <span className="text-indigo-600 flex items-center space-x-1.5 font-semibold">
                      <span className="w-2 h-2 rounded-full bg-indigo-500 animate-ping" />
                      <span>Transcribing your voice...</span>
                    </span>
                  ) : (
                    <span className="text-[#e11d48] flex items-center space-x-1.5 font-semibold">
                      <span className="w-2 h-2 rounded-full bg-[#e11d48] animate-ping" />
                      <span>Listening... Speak now (click Mic to stop, or Send to submit)</span>
                    </span>
                  )}
                </div>
              )}

              <form onSubmit={handleSendMessage} className="flex items-center gap-2">
                <input
                  type="text"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder={`Type a reply or speak to ${personaName} as ${managerName} (Enter to send)...`}
                  disabled={isSending || isTranscribingMic}
                  className="flex-1 px-4 py-2.5 text-xs rounded-xl border border-slate-200 bg-white focus:outline-hidden focus:ring-2 focus:ring-indigo-500 text-slate-900 placeholder:text-slate-400 disabled:bg-slate-50"
                />
                <button
                  type="button"
                  onClick={handleToggleMic}
                  disabled={isSending || isTranscribingMic}
                  className={`px-3 py-2.5 rounded-xl border text-xs transition-all cursor-pointer flex items-center space-x-1 shrink-0 ${
                    isListeningMic
                      ? 'bg-rose-100 border-rose-400 text-[#e11d48] animate-pulse font-semibold'
                      : 'bg-slate-100 border-slate-200 text-slate-600 hover:bg-slate-200'
                  }`}
                  title={isListeningMic ? 'Stop mic recording' : 'Speak using microphone'}
                >
                  {isListeningMic ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                  {isListeningMic && <span>Stop</span>}
                </button>
                <button
                  type="submit"
                  disabled={(!inputText.trim() && !isListeningMic) || isSending || isTranscribingMic}
                  className="px-4 py-2.5 bg-[#e11d48] hover:bg-[#be123c] text-white rounded-xl text-xs font-bold transition-all shadow-xs disabled:opacity-50 flex items-center space-x-1.5 cursor-pointer shrink-0"
                >
                  <span>{isListeningMic ? 'Stop & Send' : 'Send'}</span>
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>
            </div>
          )}
        </div>

        {/* Collapsible Conversation & Typing Drawer */}
        {showConversation && (
          <div className="w-[370px] xl:w-[410px] bg-white/90 backdrop-blur-md rounded-3xl border border-white/80 shadow-xl flex flex-col justify-between overflow-hidden shrink-0">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between bg-white/60">
              <div className="flex items-center space-x-2">
                <MessageSquare className="w-4 h-4 text-[#e11d48]" />
                <span className="text-xs font-bold text-slate-900">Live Conversation</span>
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                  {messages.length} turns
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowConversation(false)}
                className="text-[11px] font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                Hide
              </button>
            </div>

            {/* Scrollable Chat Area */}
            <div ref={chatScrollRef} className="flex-1 p-4 overflow-y-auto space-y-4">
              {messages.map((msg, index) => {
                const isManager = msg.role === 'manager' || msg.role === 'user';
                return (
                  <div key={index} className="flex flex-col space-y-1">
                    {!isManager ? (
                      <div className="flex items-start space-x-2.5">
                        <div className="w-7 h-7 rounded-full bg-rose-100 text-[#e11d48] font-bold text-[11px] flex items-center justify-center shrink-0 mt-0.5 border border-rose-200">
                          {personaName.charAt(0)}
                        </div>
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center space-x-1.5 flex-wrap text-[10px] text-slate-500">
                            <span className="font-bold text-slate-800">{personaName}</span>
                            <span>{msg.timestamp || ''}</span>
                            {msg.interrupted_by === 'ai' && (
                              <span className="px-1.5 py-0.5 rounded-full bg-rose-100 text-[#e11d48] border border-rose-300 text-[9px] font-bold flex items-center space-x-0.5">
                                <Zap className="w-2.5 h-2.5" />
                                <span>AI Interrupted</span>
                              </span>
                            )}
                            {msg.truncated && msg.interrupted_by === 'learner' && (
                              <span className="px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300 text-[9px] font-bold">
                                Learner Barge-In
                              </span>
                            )}
                          </div>
                          <div className="bg-white border border-slate-200 rounded-2xl p-3 text-xs text-slate-800 shadow-2xs leading-relaxed">
                            {msg.content}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-start space-x-2.5 ml-auto flex-row-reverse space-x-reverse">
                        <div className="w-7 h-7 rounded-full bg-[#161936] text-white font-bold text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                          {managerName.charAt(0)}
                        </div>
                        <div className="space-y-1 text-right min-w-0">
                          <div className="flex items-center justify-end space-x-1.5 text-[10px] text-slate-500">
                            {msg.truncated && msg.interrupted_by === 'ai' && (
                              <span className="px-1.5 py-0.5 rounded-full bg-rose-100 text-[#e11d48] border border-rose-300 text-[9px] font-bold">
                                Cut off by AI
                              </span>
                            )}
                            <span className="font-bold text-slate-800">You</span>
                            <span>{msg.timestamp || ''}</span>
                          </div>
                          <div className="bg-[#be123c] text-white rounded-2xl p-3 text-xs text-left shadow-2xs leading-relaxed">
                            {msg.content}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}

              {managerTurnCount === 0 && (
                <div className="bg-slate-50/90 border border-rose-200/80 rounded-2xl p-3.5 space-y-2 mt-2">
                  <div className="flex items-center space-x-1.5 text-[11px] font-bold text-slate-900">
                    <Sparkles className="w-3.5 h-3.5 text-[#e11d48]" />
                    <span>Suggested Conversation Starters:</span>
                  </div>
                  <div className="space-y-1.5">
                    {samplePrompts.map((p, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setInputText(p)}
                        className="w-full text-left p-2.5 rounded-xl border border-slate-200 bg-white hover:bg-rose-50 hover:border-rose-300 text-[11px] text-slate-700 transition-all cursor-pointer leading-snug"
                      >
                        &quot;{p}&quot;
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {isSending && (
                <div className="flex items-center space-x-2 text-xs text-slate-500 pl-2">
                  <div className="w-2 h-2 rounded-full bg-[#e11d48] animate-bounce" />
                  <div className="w-2 h-2 rounded-full bg-[#e11d48] animate-bounce [animation-delay:0.2s]" />
                  <span className="text-[11px] font-medium">{personaName} is thinking...</span>
                </div>
              )}
            </div>

            {/* Clean Chat Drawer Input Box */}
            <div className="p-3.5 bg-white/95 border-t border-slate-100 shrink-0 space-y-2">
              {(isListeningMic || isTranscribingMic || micError) && (
                <div className="text-[11px] font-medium px-1">
                  {micError ? (
                    <span className="text-rose-600 flex items-center space-x-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>{micError}</span>
                    </span>
                  ) : isTranscribingMic ? (
                    <span className="text-indigo-600 font-semibold">Transcribing voice...</span>
                  ) : (
                    <span className="text-[#e11d48] font-semibold">Listening... Speak now</span>
                  )}
                </div>
              )}

              <form onSubmit={handleSendMessage} className="relative">
                <textarea
                  rows={2}
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSendMessage();
                    }
                  }}
                  placeholder={`Type or click mic to reply to ${personaName}...`}
                  disabled={isSending || isTranscribingMic}
                  className="w-full p-3 pr-28 text-xs rounded-2xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#e11d48] resize-none text-slate-900 placeholder:text-slate-400"
                />
                <div className="absolute bottom-2.5 right-2.5 flex items-center space-x-1.5">
                  <button
                    type="button"
                    onClick={handleToggleMic}
                    disabled={isSending || isTranscribingMic}
                    className={`p-2 rounded-xl border text-xs transition-all cursor-pointer ${
                      isListeningMic
                        ? 'bg-rose-100 border-rose-400 text-[#e11d48] animate-pulse'
                        : 'bg-slate-100 border-slate-200 text-slate-600 hover:bg-slate-200'
                    }`}
                    title={isListeningMic ? 'Stop recording' : 'Speak using microphone'}
                  >
                    {isListeningMic ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="submit"
                    disabled={(!inputText.trim() && !isListeningMic) || isSending || isTranscribingMic}
                    className="px-3 py-2 bg-[#e11d48] hover:bg-[#be123c] text-white rounded-xl text-xs font-bold transition-all disabled:opacity-50 flex items-center space-x-1 cursor-pointer"
                  >
                    <span>{isListeningMic ? 'Stop' : 'Send'}</span>
                    <Send className="w-3 h-3" />
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Right Collapsible Tips / Scenario Context Panel */}
        {showContext && (
          <aside className="w-[320px] xl:w-[350px] bg-white/90 backdrop-blur-md rounded-3xl border border-white/80 shadow-xl p-5 overflow-y-auto space-y-5 shrink-0 transition-all">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center space-x-2 text-slate-900 font-bold text-sm">
                <MessageSquare className="w-4 h-4 text-[#e11d48]" />
                <span>Scenario Context</span>
              </div>
              <span className="text-[10px] font-bold px-2 py-0.5 bg-rose-50 text-[#e11d48] rounded-full border border-rose-200">
                {maxMinutes}m Practice Lab
              </span>
            </div>

            {/* Scenario Situation */}
            <div className="space-y-1.5">
              <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider text-[10px] text-slate-400">
                Workplace Context
              </h4>
              <p className="text-xs text-slate-700 leading-relaxed font-medium">
                {scenario.situation}
              </p>
            </div>

            {/* Video Parameter: Learning Objectives */}
            {scenario.learning_objectives && scenario.learning_objectives.length > 0 && (
              <div className="space-y-1.5">
                <div className="flex items-center space-x-1.5 text-slate-800">
                  <Target className="w-3.5 h-3.5 text-[#e11d48]" />
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Learning Objectives</span>
                </div>
                <ul className="space-y-1 text-[11px] text-slate-700">
                  {scenario.learning_objectives.map((obj, i) => (
                    <li key={i} className="flex items-start space-x-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                      <span className="leading-snug">{obj}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Video Parameter: Success Criteria */}
            {scenario.success_criteria && scenario.success_criteria.length > 0 && (
              <div className="space-y-1.5 bg-slate-50 p-3 rounded-xl border border-slate-200">
                <div className="flex items-center space-x-1.5 text-slate-800">
                  <CheckCircle className="w-3.5 h-3.5 text-[#e11d48]" />
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Success Criteria</span>
                </div>
                <ul className="space-y-1 text-[11px] text-slate-700">
                  {scenario.success_criteria.map((crit, i) => (
                    <li key={i} className="flex items-start space-x-1.5">
                      <span className="text-[#e11d48] font-bold shrink-0">&bull;</span>
                      <span className="leading-snug">{crit}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Specific Facts to Cite */}
            <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-2">
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                Key Facts to Reference in Conversation:
              </span>
              {isSkill2 && aaronCase ? (
                <ul className="text-[11px] text-slate-700 space-y-1.5 list-disc list-inside">
                  <li><strong>Operational:</strong> 4 enterprise onboarding projects delayed 8–12 days past SLA.</li>
                  <li><strong>Audit Logs:</strong> Status updates logged 4 days late; 2 weekly check-ins with Acme Corp & Zenith missed without notice.</li>
                  <li><strong>CSAT Impact:</strong> Customer onboarding satisfaction fell from 94% to 79%.</li>
                  <li><strong>Third-Party:</strong> VP Sarah noted Acme escalated threatening cancellation.</li>
                </ul>
              ) : scenario.metadata?.persona?.known_facts && scenario.metadata.persona.known_facts.length > 0 ? (
                <ul className="text-[11px] text-slate-700 space-y-1.5 list-disc list-inside">
                  {scenario.metadata.persona.known_facts.map((fact: string, idx: number) => (
                    <li key={idx}><strong>Known Context:</strong> {fact}</li>
                  ))}
                  {scenario.metadata?.persona?.sample_objections && scenario.metadata.persona.sample_objections.slice(0, 2).map((obj: string, idx: number) => (
                    <li key={`obj-${idx}`}><strong>Employee Perspective:</strong> "{obj}"</li>
                  ))}
                </ul>
              ) : (
                <ul className="text-[11px] text-slate-700 space-y-1.5 list-disc list-inside">
                  <li><strong>Metric Gap:</strong> Missed weekly targets for 2 months (averaging 12 accounts vs target of 20).</li>
                  <li><strong>Peer Average:</strong> Team peer average is 19 completed accounts/week.</li>
                  <li><strong>Employee Attribution:</strong> Jessica blames the new CRM system update and claims management doesn't understand.</li>
                </ul>
              )}
            </div>

            {/* Your Role & Objective */}
            <div className="space-y-1 text-xs">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                Your Role & Goal
              </span>
              <p className="font-bold text-slate-900">{managerName} &bull; {currentUser.role}</p>
              <p className="text-[11px] text-slate-600 leading-relaxed">
                {currentUser.objective}
              </p>
            </div>

            {/* Video Parameter: Learner Context & Focus Traps */}
            {scenario.learner_context?.previously_struggled_with && scenario.learner_context.previously_struggled_with.length > 0 && (
              <div className="space-y-1 bg-amber-50/70 p-2.5 rounded-xl border border-amber-200 text-xs">
                <span className="text-[10px] font-bold text-amber-800 uppercase tracking-wider flex items-center space-x-1">
                  <AlertTriangle className="w-3 h-3 text-amber-600" />
                  <span>Practice Focus Traps (Struggled With):</span>
                </span>
                <div className="flex flex-wrap gap-1 mt-1">
                  {scenario.learner_context.previously_struggled_with.map((trap, i) => (
                    <span key={i} className="text-[10px] px-2 py-0.5 rounded-md bg-white border border-amber-200 text-amber-900 font-medium">
                      {trap}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* AI Persona Nuances */}
            <div className="space-y-1.5 text-xs">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                AI Employee Persona
              </span>
              <div className="bg-rose-50/50 p-3 rounded-xl border border-rose-200 space-y-1 text-[11px] text-slate-700">
                <p className="font-bold text-rose-950">
                  {personaName} &bull; {personaRole}
                </p>
                <p className="leading-relaxed text-slate-600">
                  {isSkill2
                    ? "Nick questions vague claims like 'communicate better'. He pushes back on unverified rumors, but aligns when presented with verified operational facts and constructive alternative actions."
                    : "Jessica escalates if blamed, sidetracks to marketing leads, or offers superficial compliance ('Fine, whatever') to end the meeting early. She de-escalates when met with empathy + objective facts."}
                </p>
              </div>
            </div>

            {/* Target KPIs */}
            <div className="space-y-2 pt-2 border-t border-slate-100 text-xs">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                Observable KPIs Evaluated
              </span>
              <div className="space-y-1">
                {scenario.kpis.map((kpi) => (
                  <div key={kpi.id} className="text-[11px] text-slate-600 flex items-center justify-between py-0.5">
                    <span className="font-mono text-[10px] text-slate-400">{kpi.id}</span>
                    <span className="truncate max-w-[190px]" title={kpi.name}>{kpi.name}</span>
                    <span className="text-[10px] font-bold text-slate-400">{kpi.weight_percentage}%</span>
                  </div>
                ))}
              </div>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
};
