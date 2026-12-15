export interface LearnerUser {
  id: string;
  email: string;
  name: string;
  role: string;
  scenario_id: string;
  scenario_code: string;
  scenario_title: string;
  skill_name: string;
  persona_name: string;
  persona_role: string;
  objective: string;
}

export interface Subskill {
  id: string;
  name: string;
  description: string;
}

export interface KPIDefinition {
  id: string;
  name: string;
  type: string; // "skill2" | "common" | "specific"
  weight_percentage: number;
  applicable_subskills: string[];
  criteria: string[];
  description: string;
}

export interface ScenarioMeta {
  id: string;
  code: string;
  title: string;
  experience: string;
  learner_persona: string;
  learner_state: string;
  skill_id: string;
  skill_name: string;
  situation: string;
  what_learner_needs_to_learn: string;
  expected_outcome: string;
  subskills_count: number;
  kpis_count: number;
  duration_minutes?: number;
  learning_objectives?: string[];
  success_criteria?: string[];
  business_context?: {
    situation?: string;
    problem?: string;
    stakeholders?: string[];
    impact?: string;
  };
  learner_context?: {
    learner_id?: string;
    role?: string;
    management_experience?: string;
    proficiency_level?: string;
    previously_struggled_with?: string[];
  };
}

export interface ScenarioDetail extends ScenarioMeta {
  subskills: Subskill[];
  kpis: KPIDefinition[];
  metadata: Record<string, any>;
}

export interface ComponentValidation {
  component: string;
  status: 'proficient' | 'acceptable' | 'needs_revision';
  score: number;
  specificity: string;
  evidence_quality: string;
  missing_information: string;
  weak_statements: string[];
  contextual_hint: string;
  positive_notes: string[];
}

export interface StarValidationResponse {
  overall_score: number;
  is_ready_for_roleplay: boolean;
  overall_feedback: string;
  components: Record<string, ComponentValidation>;
}

export interface ChatMessage {
  role: 'user' | 'model' | 'manager' | 'employee';
  content: string;
  timestamp?: string;
  offset_seconds?: number;
  truncated?: boolean;
  interrupted_by?: 'learner' | 'ai';
}

export type CaptureMode = 'audio_video' | 'audio_only' | 'transcript_only';
export type RetentionPolicy = 'delete_after_analysis';

export interface AiSpeechEvent {
  start_offset_seconds: number;
  end_offset_seconds: number;
}

export interface InterruptionEvent {
  id: string;
  type: 'learner_interrupted_ai' | 'ai_interrupted_learner';
  timestamp: string;
  offset_seconds: number;
  trigger_reason: string;
  trigger_keyword?: string | null;
  truncated_spoken_text?: string;
  original_text?: string;
  latency_to_yield_ms?: number | null;
  yielded_within_500ms?: boolean | null;
}

export interface InterruptionSummary {
  total_interruptions: number;
  learner_barge_in_count: number;
  ai_cut_in_count: number;
  avg_latency_to_yield_ms?: number | null;
  yielded_within_500ms_count: number;
  truncated_dialogue_snippet?: Array<{
    turn_index: number;
    speaker: string;
    offset_seconds?: number;
    timestamp?: string;
    text: string;
    truncated?: boolean;
    interrupted_by?: string | null;
  }>;
  events?: InterruptionEvent[];
}

export interface CommunicationDimensionScore {
  label: string;
  weight_percentage: number;
  score_out_of_100: number | null;
  status: 'scored' | 'not available';
  summary: string;
}

export interface TimestampedFeedbackItem {
  timestamp: string;
  example: string;
  explanation: string;
}

export interface ClipObservation {
  start_time: string;
  end_time: string;
  observed_behavior: string;
  suggested_improvement: string;
}

export interface CommunicationReport {
  overall_communication_score: number;
  dimension_scores: Record<string, CommunicationDimensionScore>;
  strengths: TimestampedFeedbackItem[];
  improvement_areas: TimestampedFeedbackItem[];
  action_items: string[];
  supportive_summary: string;
  clip_observations?: ClipObservation[];
  interruption_summary?: InterruptionSummary;
  capture_mode?: CaptureMode | string;
  raw_media_retained?: boolean;
}

export type AvatarProviderId = 'anam' | 'elevenlabs' | 'off';

export type EmotionTag = 'angry' | 'defensive' | 'concerned' | 'neutral' | 'encouraging' | 'happy';

export interface VocalTone {
  pitch: number;
  rate: number;
  label: string;
}

export interface RoleplayChatResponse {
  message: string;
  tagged_message?: string;
  director_note_cue?: string;
  audio_tag?: string;
  persona_name: string;
  emotional_state: string;
  emotion_tag?: EmotionTag;
  vocal_tone?: VocalTone;
  mode: 'gemini' | 'simulated';
  model: string;
}

export interface IndividualKPIResult {
  kpi_id: string;
  kpi_name: string;
  kpi_type: string;
  weight_percentage: number;
  score: number | null;
  score_label: string;
  observed: boolean;
  evidence: string;
  positive_observations: string[];
  missed_opportunities: string[];
  improvement_recommendation: string;
}

export interface EvaluationResult {
  scenario_id: string;
  skill_id: string;
  overall_percentage: number;
  overall_score_out_of_5: number;
  overall_rating: string;
  kpi_results: IndividualKPIResult[];
  strengths_summary: string[];
  areas_for_improvement: string[];
  suggested_better_responses: Array<{
    context: string;
    suggested_phrase: string;
  }>;
  feedback_mode: string;
  evaluation_model?: string;
  duration_seconds?: number;
  pacing_summary?: string;
  communication_report?: CommunicationReport;
  comparison_improvement?: {
    aaron_exercise_score: number;
    kayla_application_score: number;
    score_delta_percentage: string;
    summary: string;
  };
}

export interface AppSettings {
  app_name: string;
  version: string;
  gemini_roleplay_model: string;
  gemini_evaluation_model: string;
  gemini_api_key_configured: boolean;
  demo_mode: boolean;
  is_gemini_active: boolean;
  avatar_provider?: AvatarProviderId;
  avatar_providers?: Record<string, boolean>;
  anam_api_key_configured?: boolean;
  anam_persona_id?: string;
  anam_avatar_id?: string;
  anam_avatar_model?: string;
  elevenlabs_api_key_configured?: boolean;
  elevenlabs_agent_id?: string;
  elevenlabs_voice_id?: string;
  elevenlabs_model_id?: string;
}

export interface ElevenLabsVoice {
  voice_id: string;
  name: string;
  category?: string;
  labels?: Record<string, string>;
  preview_url?: string;
}

export interface AvatarBenchmarkEntry {
  provider: AvatarProviderId;
  turns: number;
  avgLatencyMs: number;
  lipSyncRating?: number;
  emotionRating?: number;
  notes?: string;
}

export interface PracticeSessionRecord {
  id: string;
  learner_id?: string;
  learner_email?: string;
  learner_name?: string;
  scenario_id: string;
  scenario_title: string;
  skill_name: string;
  persona_name: string;
  capture_mode?: string;
  started_at: string;
  completed_at: string;
  duration_seconds: number;
  turn_count: number;
  overall_score_out_of_5: number;
  overall_percentage: number;
  overall_communication_score?: number | null;
  overall_rating: string;
  scenario_detail?: ScenarioDetail | null;
  transcript: ChatMessage[];
  evaluation_result: EvaluationResult;
}

export interface PracticeSessionSummary {
  id: string;
  learner_id?: string;
  learner_email?: string;
  learner_name?: string;
  scenario_id: string;
  scenario_title: string;
  skill_name: string;
  persona_name: string;
  capture_mode?: string;
  started_at: string;
  completed_at: string;
  duration_seconds: number;
  turn_count: number;
  overall_score_out_of_5: number;
  overall_percentage: number;
  overall_communication_score?: number | null;
  overall_rating: string;
}

export interface GenerateScenarioPayload {
  skill_name: string;
  topic_prompt: string;
  difficulty?: string;
  duration_minutes?: number;
  management_experience?: string;
  initial_emotional_state?: string;
  previously_struggled_with?: string[];
  learning_objectives?: string[];
  success_criteria?: string[];
}
