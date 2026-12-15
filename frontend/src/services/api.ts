import type {
  LearnerUser,
  ScenarioMeta,
  ScenarioDetail,
  StarValidationResponse,
  RoleplayChatResponse,
  EvaluationResult,
  AppSettings,
  ChatMessage,
  PracticeSessionRecord,
  PracticeSessionSummary,
  GenerateScenarioPayload,
  ElevenLabsVoice,
  CaptureMode,
  RetentionPolicy,
  AiSpeechEvent,
  InterruptionEvent,
  EmotionTag,
  VocalTone
} from '../types';

const API_BASE = '/api';

export async function fetchHealth(): Promise<{ status: string }> {
  const res = await fetch(`${API_BASE}/health`);
  if (!res.ok) throw new Error('Health check failed');
  return res.json();
}

export async function fetchLearnerUsers(): Promise<LearnerUser[]> {
  const res = await fetch(`${API_BASE}/users`);
  if (!res.ok) throw new Error('Failed to fetch learner users');
  return res.json();
}

export async function fetchSettings(): Promise<AppSettings> {
  const res = await fetch(`${API_BASE}/settings`);
  if (!res.ok) throw new Error('Failed to fetch settings');
  return res.json();
}

export async function updateSettings(payload: {
  gemini_roleplay_model?: string;
  gemini_evaluation_model?: string;
  demo_mode?: boolean;
  avatar_provider?: string;
  anam_persona_id?: string;
  anam_avatar_id?: string;
  anam_avatar_model?: string;
  elevenlabs_agent_id?: string;
  elevenlabs_voice_id?: string;
  elevenlabs_model_id?: string;
}): Promise<AppSettings> {
  const res = await fetch(`${API_BASE}/settings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error('Failed to update settings');
  return res.json();
}

export async function fetchScenarios(): Promise<ScenarioMeta[]> {
  const res = await fetch(`${API_BASE}/scenarios`);
  if (!res.ok) throw new Error('Failed to fetch scenarios');
  return res.json();
}

export async function fetchScenarioDetail(scenarioId: string): Promise<ScenarioDetail> {
  const res = await fetch(`${API_BASE}/scenarios/${scenarioId}`);
  if (!res.ok) throw new Error(`Failed to fetch scenario ${scenarioId}`);
  return res.json();
}

export async function validateStarSubmission(payload: {
  situation_task: string;
  action: string;
  result: string;
  alternative_action: string;
  enhanced_result: string;
  case_type?: 'aaron' | 'kayla';
}): Promise<StarValidationResponse> {
  const res = await fetch(`${API_BASE}/star/validate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error('Validation request failed');
  return res.json();
}

export async function sendRoleplayMessage(payload: {
  scenario_id: string;
  messages: ChatMessage[];
  force_simulated?: boolean;
}): Promise<RoleplayChatResponse> {
  const res = await fetch(`${API_BASE}/roleplay/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error('Roleplay chat failed');
  return res.json();
}

export async function fetchRoleplayTriggers(scenarioId: string): Promise<{
  scenario_id: string;
  prolonged_speech_ms: number;
  trigger_keywords: string[];
}> {
  const res = await fetch(`${API_BASE}/roleplay/triggers/${scenarioId}`);
  if (!res.ok) {
    return {
      scenario_id: scenarioId,
      prolonged_speech_ms: 8000,
      trigger_keywords: [
        'your fault',
        'stop complaining',
        'stop whining',
        "you're slacking",
        'you are slacking',
        'making excuses',
        'stop making excuses',
        'you always',
        'you never',
        'bad attitude',
        'your attitude',
        "you're lazy",
        'you are lazy',
        'completely unacceptable',
        'sarah said',
      ],
    };
  }
  return res.json();
}

export async function triggerPersonaInterjection(payload: {
  scenario_id: string;
  partial_text: string;
  speech_duration_ms: number;
  trigger_reason: string;
  trigger_keyword?: string | null;
  messages?: ChatMessage[];
}): Promise<{
  interjection_text: string;
  persona_name: string;
  emotional_state: string;
  emotion_tag: EmotionTag;
  vocal_tone: VocalTone;
  trigger_reason: string;
  trigger_keyword?: string | null;
  ai_interrupted: boolean;
}> {
  const res = await fetch(`${API_BASE}/roleplay/interject`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error('Interjection request failed');
  return res.json();
}

export async function submitEvaluation(payload: {
  scenario_id: string;
  star_submission?: Record<string, string>;
  transcript?: ChatMessage[];
  kayla_submission?: Record<string, string>;
  duration_seconds?: number;
  recording_id?: string | null;
  capture_mode?: CaptureMode;
  retention_policy?: RetentionPolicy;
  ai_speech_events?: AiSpeechEvent[];
  interruption_events?: InterruptionEvent[];
  client_vision_telemetry?: Record<string, any>;
  force_simulated?: boolean;
}): Promise<EvaluationResult> {
  const res = await fetch(`${API_BASE}/evaluate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error('Evaluation submission failed');
  return res.json();
}

export async function savePracticeSession(payload: Partial<PracticeSessionRecord>): Promise<PracticeSessionRecord> {
  const res = await fetch(`${API_BASE}/history`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error('Failed to save session history');
  return res.json();
}

export async function fetchPracticeHistory(email?: string): Promise<PracticeSessionSummary[]> {
  const url = email ? `${API_BASE}/history?email=${encodeURIComponent(email)}` : `${API_BASE}/history`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('Failed to fetch history');
  return res.json();
}

export async function fetchSessionDetail(sessionId: string): Promise<PracticeSessionRecord> {
  const res = await fetch(`${API_BASE}/history/${sessionId}`);
  if (!res.ok) throw new Error(`Failed to fetch session ${sessionId}`);
  return res.json();
}

export async function deletePracticeSession(sessionId: string): Promise<{ message: string }> {
  const res = await fetch(`${API_BASE}/history/${sessionId}`, {
    method: 'DELETE',
  });
  if (!res.ok) throw new Error(`Failed to delete session ${sessionId}`);
  return res.json();
}

export async function generateCustomScenario(payload: GenerateScenarioPayload): Promise<ScenarioDetail> {
  const res = await fetch(`${API_BASE}/scenarios/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error('Failed to generate custom scenario');
  return res.json();
}

export async function fetchAvatarStatus(): Promise<{
  active_provider: string;
  providers: Record<string, { label: string; configured: boolean; cost_tier: string }>;
}> {
  const res = await fetch(`${API_BASE}/avatar/status`);
  if (!res.ok) throw new Error('Failed to fetch avatar capabilities');
  return res.json();
}

export async function createAvatarSession(payload: {
  provider: string;
  scenario_id: string;
  persona_name: string;
  persona_role: string;
}): Promise<Record<string, any>> {
  const res = await fetch(`${API_BASE}/avatar/session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const errText = await res.text();
    let msg = errText;
    try {
      const parsed = JSON.parse(errText);
      if (parsed?.detail) msg = String(parsed.detail);
    } catch {}
    throw new Error(msg || 'Failed to start avatar session');
  }
  return res.json();
}

export async function stopAvatarSession(payload: {
  provider: string;
  session_id?: string;
  session_token?: string;
}): Promise<void> {
  await fetch(`${API_BASE}/avatar/stop`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export async function synthesizeAnamTurn(
  payload: {
    session_id?: string;
    scenario_id?: string;
    persona_name?: string;
    text: string;
    emotion_tag?: string;
    emotional_state?: string;
    voice_id?: string;
    model_id?: string;
    turn_index?: number;
  },
  signal?: AbortSignal
): Promise<{
  status: string;
  encoding: 'pcm_s16le';
  sample_rate: number;
  channels: number;
  director_note_cue?: string;
  idle_director_note_cue?: string;
  preset_style?: string;
  audio_tag?: string;
  chunks_b64: string[];
  pcm_bytes: number;
  latency_ms?: number;
}> {
  const res = await fetch(`${API_BASE}/avatar/speak`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal,
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(errText || 'Failed to synthesize ElevenLabs PCM stream for Anam');
  }
  return res.json();
}

export async function synthesizeAnamTurnStream(
  payload: {
    session_id?: string;
    scenario_id?: string;
    persona_name?: string;
    text: string;
    emotion_tag?: string;
    emotional_state?: string;
    voice_id?: string;
    model_id?: string;
    turn_index?: number;
  },
  handlers: {
    onMeta?: (meta: {
      encoding?: 'pcm_s16le';
      sample_rate?: number;
      channels?: number;
      director_note_cue?: string;
      idle_director_note_cue?: string;
    }) => void;
    onChunk: (b64Frame: string) => void;
    onDone?: (done: { pcm_bytes: number; ttfb_ms?: number; latency_ms?: number }) => void;
  },
  signal?: AbortSignal
): Promise<void> {
  const res = await fetch(`${API_BASE}/avatar/speak-stream`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal,
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(errText || 'Failed to stream ElevenLabs PCM for Anam');
  }

  const dispatchLine = (rawLine: string) => {
    const line = rawLine.trim();
    if (!line) return;
    const msg = JSON.parse(line);
    if (msg.type === 'error') throw new Error(msg.detail || 'TTS stream error');
    if (msg.type === 'meta') handlers.onMeta?.(msg);
    else if (msg.type === 'chunk' && msg.data) handlers.onChunk(msg.data);
    else if (msg.type === 'done') handlers.onDone?.(msg);
  };

  if (!res.body) {
    const full = await res.text();
    for (const ln of full.split('\n')) dispatchLine(ln);
    return;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let nlIdx = buffer.indexOf('\n');
    while (nlIdx !== -1) {
      const line = buffer.slice(0, nlIdx);
      buffer = buffer.slice(nlIdx + 1);
      dispatchLine(line);
      nlIdx = buffer.indexOf('\n');
    }
  }
  if (buffer.trim()) {
    dispatchLine(buffer);
  }
}

export async function fetchElevenLabsVoices(): Promise<ElevenLabsVoice[]> {
  const res = await fetch(`${API_BASE}/tts/voices`);
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(errText || 'Failed to load ElevenLabs voices');
  }
  const data = await res.json();
  return data.voices || [];
}

export async function speakElevenLabsAudio(
  payload: {
    scenario_id?: string;
    persona_name?: string;
    text: string;
    emotion_tag?: string;
    emotional_state?: string;
    voice_id?: string;
    turn_index?: number;
  },
  signal?: AbortSignal
): Promise<Blob> {
  const res = await fetch(`${API_BASE}/tts/speak`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal,
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(errText || 'ElevenLabs TTS failed');
  }
  return res.blob();
}

export async function transcribeAudioBase64(payload: {
  audio_base64: string;
  mime_type: string;
}): Promise<{ text: string }> {
  const res = await fetch(`${API_BASE}/speech/transcribe`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(errText || 'Audio transcription failed');
  }
  return res.json();
}

export async function startMediaRecordingSession(payload: {
  scenario_id: string;
  learner_id: string;
  capture_mode: CaptureMode;
  consent_accepted: boolean;
  retention_policy: RetentionPolicy;
}): Promise<{
  recording_id: string;
  capture_mode: CaptureMode;
  retention_policy: RetentionPolicy;
  chunk_interval_seconds: number;
  status: string;
}> {
  const res = await fetch(`${API_BASE}/media/sessions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(errText || 'Failed to start media session');
  }
  return res.json();
}

export async function uploadMediaChunk(
  recordingId: string,
  chunkIndex: number,
  blob: Blob,
  mimeType: string = 'video/webm'
): Promise<{ recording_id: string; chunk_index: number; encrypted_bytes: number }> {
  const form = new FormData();
  form.append('chunk', blob, `chunk_${chunkIndex}.webm`);
  form.append('mime_type', mimeType);
  const res = await fetch(`${API_BASE}/media/sessions/${recordingId}/chunks/${chunkIndex}`, {
    method: 'POST',
    body: form,
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(errText || 'Chunk upload failed');
  }
  return res.json();
}

export async function deleteMediaRecordingSession(recordingId: string): Promise<void> {
  await fetch(`${API_BASE}/media/sessions/${recordingId}`, { method: 'DELETE' });
}
