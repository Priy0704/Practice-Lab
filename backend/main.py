"""
FastAPI Backend for AI Practice Lab
Provides REST endpoints for:
- Scenario definitions & details
- STAR/AR component validation and contextual hints
- Dynamic conversational roleplay with Nick and Jessica personas
- Evidence-based KPI evaluation engine
- Settings & API status
"""

import os
from typing import Dict, Any, List, Optional
from fastapi import FastAPI, HTTPException, Body, UploadFile, File, Form
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from backend.config.settings import settings
from backend.scenarios.scenario_repository import list_scenarios, get_scenario, register_scenario
from backend.agents.star_validator import validate_star_ar_submission
from backend.agents.roleplay_agent import (
    generate_roleplay_reply,
    generate_persona_interjection,
    PERSONA_CUTIN_TRIGGERS,
)
from backend.agents.evaluation_agent import evaluate_practice_session
from backend.agents.scenario_generator import generate_custom_scenario
from backend.agents.gemini_client import transcribe_audio_base64
from backend.agents.avatar_service import (
    get_avatar_capabilities,
    create_avatar_session,
    stream_anam_passthrough_turn,
    synthesize_anam_passthrough_turn,
    close_avatar_session,
)
from backend.agents.elevenlabs_service import (
    list_elevenlabs_voices,
    resolve_scenario_voice_id,
    stream_speech_chunks,
    synthesize_speech,
)
from backend.agents.elevenlabs_emotion import format_tts_payload
from backend.media.storage import (
    create_recording_session,
    store_encrypted_chunk,
    delete_recording_artifacts,
)
from backend.media.processor import process_recorded_session
from backend.history_manager import save_session, list_sessions, get_session, delete_session
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse, Response, StreamingResponse
from pathlib import Path

# --- Predefined Learner Users ---
LEARNER_USERS = [
    {
        "id": "user_linda",
        "email": "linda.foster@company.com",
        "name": "Linda Foster",
        "role": "Customer Operations Manager",
        "scenario_id": "scenario_l04",
        "scenario_code": "L-04",
        "scenario_title": "Scenario 1 – L-04: Linda Foster",
        "skill_name": "Skill 2 – Document Performance with STAR/AR",
        "persona_name": "Nick",
        "persona_role": "Client Onboarding Specialist",
        "objective": "Practice presenting an evidence-based STAR/AR performance discussion to Nick.",
    },
    {
        "id": "user_jennifer",
        "email": "jennifer.walsh@company.com",
        "name": "Jennifer Walsh",
        "role": "First-Time Manager",
        "scenario_id": "scenario_l01",
        "scenario_code": "L-01",
        "scenario_title": "Scenario 2 – L-01: Jennifer Walsh",
        "skill_name": "Skill 4 – Respond to Defensive Reactions",
        "persona_name": "Jessica",
        "persona_role": "Account Executive",
        "objective": "Practice de-escalating defensive reactions and sidetracking with Jessica.",
    }
]

app = FastAPI(
    title=settings.app_name,
    version=settings.version,
    description="Scenario-based conversational leadership practice & KPI evaluation POC"
)

# Enable CORS for local Vite development
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# --- Request Models ---
class StarValidationRequest(BaseModel):
    situation_task: str
    action: str
    result: str
    alternative_action: str
    enhanced_result: str
    case_type: str = "aaron"  # "aaron" or "kayla"


class RoleplayChatRequest(BaseModel):
    scenario_id: str
    messages: List[Dict[str, Any]]
    force_simulated: Optional[bool] = False


class RoleplayInterjectRequest(BaseModel):
    scenario_id: str
    partial_text: str = ""
    speech_duration_ms: int = 0
    trigger_reason: str = "defensive_trigger"
    trigger_keyword: Optional[str] = None
    messages: Optional[List[Dict[str, Any]]] = None
    force_simulated: Optional[bool] = False


class EvaluationRequest(BaseModel):
    scenario_id: str
    star_submission: Optional[Dict[str, str]] = None
    transcript: Optional[List[Dict[str, Any]]] = None
    kayla_submission: Optional[Dict[str, str]] = None
    duration_seconds: Optional[int] = None
    recording_id: Optional[str] = None
    capture_mode: Optional[str] = "transcript_only"
    retention_policy: Optional[str] = "delete_after_analysis"
    ai_speech_events: Optional[List[Dict[str, Any]]] = None
    interruption_events: Optional[List[Dict[str, Any]]] = None
    client_vision_telemetry: Optional[Dict[str, Any]] = None
    force_simulated: Optional[bool] = False


class MediaSessionStartRequest(BaseModel):
    scenario_id: str
    learner_id: Optional[str] = "learner"
    capture_mode: str = "audio_video"  # audio_video | audio_only | transcript_only
    consent_accepted: bool = False
    retention_policy: str = "delete_after_analysis"


class MediaFinalizeRequest(BaseModel):
    scenario_id: str
    transcript: List[Dict[str, Any]] = []
    duration_seconds: int = 0
    started_at: Optional[str] = None
    ended_at: Optional[str] = None
    capture_mode: str = "audio_video"
    retention_policy: str = "delete_after_analysis"
    ai_speech_events: Optional[List[Dict[str, Any]]] = None
    client_vision_telemetry: Optional[Dict[str, Any]] = None
    force_simulated: Optional[bool] = False


class GenerateScenarioRequest(BaseModel):
    skill_name: str
    topic_prompt: str
    difficulty: Optional[str] = "Foundation"
    duration_minutes: Optional[int] = 15
    management_experience: Optional[str] = "First-time Manager"
    initial_emotional_state: Optional[str] = "Defensive & Stressed"
    previously_struggled_with: Optional[List[str]] = None
    learning_objectives: Optional[List[str]] = None
    success_criteria: Optional[List[str]] = None


class SaveSessionRequest(BaseModel):
    learner_id: Optional[str] = ""
    learner_email: Optional[str] = ""
    learner_name: Optional[str] = "Manager"
    scenario_id: str
    scenario_title: str
    skill_name: str
    persona_name: Optional[str] = "Employee"
    capture_mode: Optional[str] = "transcript_only"
    started_at: Optional[str] = None
    completed_at: Optional[str] = None
    duration_seconds: Optional[int] = 0
    turn_count: Optional[int] = 0
    overall_score_out_of_5: float
    overall_percentage: float
    overall_communication_score: Optional[float] = None
    overall_rating: str
    scenario_detail: Optional[Dict[str, Any]] = None
    transcript: List[Dict[str, Any]]
    evaluation_result: Dict[str, Any]


class SettingsUpdateRequest(BaseModel):
    gemini_roleplay_model: Optional[str] = None
    gemini_evaluation_model: Optional[str] = None
    demo_mode: Optional[bool] = None
    avatar_provider: Optional[str] = None
    anam_persona_id: Optional[str] = None
    anam_avatar_id: Optional[str] = None
    anam_avatar_model: Optional[str] = None
    elevenlabs_agent_id: Optional[str] = None
    elevenlabs_voice_id: Optional[str] = None
    elevenlabs_model_id: Optional[str] = None


class AvatarSessionRequest(BaseModel):
    provider: Optional[str] = None
    scenario_id: str
    persona_name: Optional[str] = "Employee"
    persona_role: Optional[str] = "Team Member"
    agent_id: Optional[str] = None


class AvatarCloseRequest(BaseModel):
    provider: str
    session_id: Optional[str] = None
    session_token: Optional[str] = None


class AvatarSpeakRequest(BaseModel):
    model_config = {"protected_namespaces": ()}
    session_id: Optional[str] = None
    scenario_id: Optional[str] = None
    persona_name: Optional[str] = None
    text: str
    emotion_tag: Optional[str] = "neutral"
    emotional_state: Optional[str] = None
    voice_id: Optional[str] = None
    model_id: Optional[str] = None
    turn_index: Optional[int] = 0


class TtsSpeakRequest(BaseModel):
    model_config = {"protected_namespaces": ()}
    scenario_id: Optional[str] = None
    persona_name: Optional[str] = None
    text: str
    emotion_tag: Optional[str] = "neutral"
    emotional_state: Optional[str] = None
    voice_id: Optional[str] = None
    model_id: Optional[str] = None
    turn_index: Optional[int] = 0


class TranscribeRequest(BaseModel):
    audio_base64: str
    mime_type: Optional[str] = "audio/webm"


# --- Endpoints ---
@app.get("/api/health")
def health_check():
    return {
        "status": "healthy",
        "app_name": settings.app_name,
        "version": settings.version,
        "demo_mode": settings.demo_mode,
        "gemini_active": settings.is_gemini_active(),
        "avatar_provider": settings.avatar_provider,
    }


@app.get("/api/users")
def get_learner_users():
    """Returns the 2 predefined learner user accounts."""
    return LEARNER_USERS


@app.get("/api/settings")
def get_settings():
    settings.reload_from_env()
    return {
        "app_name": settings.app_name,
        "version": settings.version,
        "gemini_roleplay_model": settings.gemini_roleplay_model,
        "gemini_evaluation_model": settings.gemini_evaluation_model,
        "gemini_api_key_configured": bool(settings.gemini_api_key),
        "demo_mode": settings.demo_mode,
        "is_gemini_active": settings.is_gemini_active(),
        "avatar_provider": settings.avatar_provider,
        "avatar_providers": settings.configured_avatar_providers(),
        "anam_api_key_configured": bool(settings.anam_api_key),
        "anam_persona_id": settings.anam_persona_id,
        "anam_avatar_id": settings.anam_avatar_id,
        "anam_avatar_model": settings.anam_avatar_model,
        "elevenlabs_api_key_configured": bool(settings.elevenlabs_api_key),
        "elevenlabs_agent_id": settings.elevenlabs_agent_id,
        "elevenlabs_voice_id": settings.elevenlabs_voice_id,
        "elevenlabs_model_id": settings.elevenlabs_model_id,
    }


@app.post("/api/settings")
def update_settings(payload: SettingsUpdateRequest):
    # API keys are sourced strictly from .env and never accepted via UI requests.
    settings.reload_from_env()

    if payload.gemini_roleplay_model is not None:
        settings.gemini_roleplay_model = payload.gemini_roleplay_model.strip()
    if payload.gemini_evaluation_model is not None:
        settings.gemini_evaluation_model = payload.gemini_evaluation_model.strip()
    if payload.demo_mode is not None:
        if not settings.gemini_api_key:
            settings.demo_mode = True
        else:
            settings.demo_mode = payload.demo_mode

    if payload.avatar_provider is not None:
        prov = payload.avatar_provider.strip().lower()
        settings.avatar_provider = prov if prov in ("anam", "elevenlabs", "off") else "off"
    if payload.anam_persona_id is not None:
        settings.anam_persona_id = payload.anam_persona_id.strip()
    if payload.anam_avatar_id is not None:
        settings.anam_avatar_id = payload.anam_avatar_id.strip()
    if payload.anam_avatar_model is not None and payload.anam_avatar_model.strip():
        settings.anam_avatar_model = payload.anam_avatar_model.strip()

    if payload.elevenlabs_agent_id is not None:
        settings.elevenlabs_agent_id = payload.elevenlabs_agent_id.strip()
    if payload.elevenlabs_voice_id is not None:
        settings.elevenlabs_voice_id = payload.elevenlabs_voice_id.strip()
    if payload.elevenlabs_model_id is not None and payload.elevenlabs_model_id.strip():
        settings.elevenlabs_model_id = payload.elevenlabs_model_id.strip()

    settings.save_to_env()

    return {
        "message": "Settings updated successfully",
        "gemini_api_key_configured": bool(settings.gemini_api_key),
        "demo_mode": settings.demo_mode,
        "is_gemini_active": settings.is_gemini_active(),
        "gemini_roleplay_model": settings.gemini_roleplay_model,
        "gemini_evaluation_model": settings.gemini_evaluation_model,
        "avatar_provider": settings.avatar_provider,
        "avatar_providers": settings.configured_avatar_providers(),
        "anam_api_key_configured": bool(settings.anam_api_key),
        "anam_persona_id": settings.anam_persona_id,
        "anam_avatar_id": settings.anam_avatar_id,
        "anam_avatar_model": settings.anam_avatar_model,
        "elevenlabs_api_key_configured": bool(settings.elevenlabs_api_key),
        "elevenlabs_agent_id": settings.elevenlabs_agent_id,
        "elevenlabs_voice_id": settings.elevenlabs_voice_id,
        "elevenlabs_model_id": settings.elevenlabs_model_id,
    }


@app.get("/api/avatar/status")
def avatar_status():
    """Returns configured status for Anam.ai Cara 4, ElevenLabs Voice Only, and Text Only mode."""
    settings.reload_from_env()
    return get_avatar_capabilities()


@app.post("/api/avatar/session")
async def avatar_create_session(payload: AvatarSessionRequest):
    """
    Provisions a short-lived Anam sessionToken (optionally backed by an ElevenLabs
    Conversational AI signed WebSocket URL) without exposing permanent keys.
    """
    try:
        return await create_avatar_session(
            provider=payload.provider or settings.avatar_provider,
            scenario_id=payload.scenario_id,
            persona_name=payload.persona_name or "Employee",
            persona_role=payload.persona_role or "Team Member",
            agent_id=payload.agent_id,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@app.post("/api/avatar/speak")
async def avatar_speak_anam(payload: AvatarSpeakRequest):
    """
    Synthesizes ElevenLabs PCM 24kHz frames tuned by emotional_state + emotion_tag and
    returns base64 audio frames + Anam Cara 4 DirectorNoteCueTag for WebRTC passthrough.
    """
    try:
        return await synthesize_anam_passthrough_turn(
            text=payload.text,
            emotion_tag=payload.emotion_tag,
            emotional_state=payload.emotional_state,
            voice_id=payload.voice_id,
            model_id=payload.model_id,
            turn_index=payload.turn_index or 0,
            scenario_id=payload.scenario_id,
            persona_name=payload.persona_name,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@app.post("/api/avatar/speak-stream")
async def avatar_speak_anam_stream(payload: AvatarSpeakRequest):
    """
    Streams ElevenLabs PCM 24kHz chunks as NDJSON lines (`meta`, `chunk`, `done`)
    so Anam lip-sync begins immediately on first audio byte without waiting for full synthesis.
    """
    try:
        async def _ndjson_gen():
            async for item in stream_anam_passthrough_turn(
                text=payload.text,
                emotion_tag=payload.emotion_tag,
                emotional_state=payload.emotional_state,
                voice_id=payload.voice_id,
                model_id=payload.model_id,
                turn_index=payload.turn_index or 0,
                scenario_id=payload.scenario_id,
                persona_name=payload.persona_name,
            ):
                yield item

        return StreamingResponse(_ndjson_gen(), media_type="application/x-ndjson")
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@app.post("/api/avatar/stop")
async def avatar_stop_session(payload: AvatarCloseRequest):
    """Acknowledges teardown of an active Anam WebRTC streaming session."""
    return await close_avatar_session(
        provider=payload.provider,
        session_id=payload.session_id,
        session_token=payload.session_token,
    )


@app.get("/api/tts/voices")
async def tts_list_voices():
    """Lists available voices from the configured ElevenLabs account."""
    try:
        voices = await list_elevenlabs_voices()
        return {"voices": voices}
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@app.post("/api/tts/speak")
async def tts_speak_endpoint(payload: TtsSpeakRequest):
    """Synthesizes persona speech using ElevenLabs tuned dynamically to emotional_state + emotion_tag."""
    try:
        resolved_voice = resolve_scenario_voice_id(
            scenario_id=payload.scenario_id,
            persona_name=payload.persona_name,
            explicit_voice_id=payload.voice_id,
        )
        audio_bytes = await synthesize_speech(
            text=payload.text,
            emotion_tag=payload.emotion_tag,
            emotional_state=payload.emotional_state,
            output_format="mp3_44100_128",
            voice_id=resolved_voice,
            model_id=payload.model_id,
            turn_index=payload.turn_index or 0,
        )
        return Response(content=audio_bytes, media_type="audio/mpeg")
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@app.post("/api/tts/stream")
async def tts_stream_endpoint(payload: TtsSpeakRequest):
    """Streams ElevenLabs MP3 audio chunks with dynamic emotional voice_settings and v3/v4 audio tags."""
    try:
        async def _chunk_gen():
            async for chunk in stream_speech_chunks(
                text=payload.text,
                emotion_tag=payload.emotion_tag,
                emotional_state=payload.emotional_state,
                output_format="mp3_44100_128",
                voice_id=payload.voice_id,
                model_id=payload.model_id,
                turn_index=payload.turn_index or 0,
            ):
                yield chunk

        return StreamingResponse(_chunk_gen(), media_type="audio/mpeg")
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@app.post("/api/tts/preview-emotion")
async def tts_preview_emotion(payload: TtsSpeakRequest):
    """Preview the mapped ElevenLabs audio tag, spoken text, and voice_settings for a turn without calling ElevenLabs."""
    try:
        api_payload, meta = format_tts_payload(
            raw_text=payload.text,
            emotional_state=payload.emotional_state,
            emotion_tag=payload.emotion_tag,
            turn_index=payload.turn_index or 0,
            model_id=payload.model_id,
        )
        return {"payload": api_payload, "meta": meta}
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@app.post("/api/speech/transcribe")
async def transcribe_speech_endpoint(payload: TranscribeRequest):
    """Transcribes learner mic audio via Gemini multimodal model."""
    try:
        transcript = await transcribe_audio_base64(
            audio_base64=payload.audio_base64,
            mime_type=payload.mime_type or "audio/webm",
        )
        return {"text": transcript}
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@app.get("/api/scenarios")
def get_all_scenarios():
    """List available practice scenarios (exactly TWO)."""
    return list_scenarios()


@app.get("/api/scenarios/{scenario_id}")
def get_scenario_by_id(scenario_id: str):
    """Retrieve full details of a scenario."""
    scenario = get_scenario(scenario_id)
    if not scenario:
        raise HTTPException(status_code=404, detail="Scenario not found")
    return scenario


@app.post("/api/star/validate")
async def validate_star(payload: StarValidationRequest):
    """Validates 5 components of a STAR/AR submission."""
    result = await validate_star_ar_submission(
        situation_task=payload.situation_task,
        action=payload.action,
        result=payload.result,
        alternative_action=payload.alternative_action,
        enhanced_result=payload.enhanced_result,
        case_type=payload.case_type
    )
    return result


@app.post("/api/roleplay/chat")
async def roleplay_chat(payload: RoleplayChatRequest):
    """Conversational AI roleplay endpoint."""
    if not get_scenario(payload.scenario_id):
        raise HTTPException(status_code=400, detail="Invalid scenario ID")

    reply = await generate_roleplay_reply(
        scenario_id=payload.scenario_id,
        messages=payload.messages,
        force_simulated=payload.force_simulated or settings.demo_mode or not settings.gemini_api_key
    )
    return reply


@app.get("/api/roleplay/triggers/{scenario_id}")
def get_roleplay_triggers(scenario_id: str):
    """Returns persona defensive cut-in trigger keywords and prolonged-speech threshold for full-duplex mode."""
    scn = get_scenario(scenario_id)
    if not scn:
        raise HTTPException(status_code=404, detail="Scenario not found")
    extra_triggers = scn.get("metadata", {}).get("persona", {}).get("cutin_triggers", [])
    merged = list(dict.fromkeys([*PERSONA_CUTIN_TRIGGERS, *extra_triggers]))
    return {
        "scenario_id": scenario_id,
        "prolonged_speech_ms": 8000,
        "trigger_keywords": merged,
    }


@app.post("/api/roleplay/interject")
async def roleplay_interject(payload: RoleplayInterjectRequest):
    """Generate an assertive short in-character interjection when learner rambles (>8s) or hits a trigger phrase."""
    if not get_scenario(payload.scenario_id):
        raise HTTPException(status_code=400, detail="Invalid scenario ID")

    return await generate_persona_interjection(
        scenario_id=payload.scenario_id,
        partial_text=payload.partial_text,
        speech_duration_ms=payload.speech_duration_ms,
        trigger_reason=payload.trigger_reason,
        trigger_keyword=payload.trigger_keyword,
        messages=payload.messages,
        force_simulated=payload.force_simulated or settings.demo_mode or not settings.gemini_api_key,
    )


@app.post("/api/evaluate")
async def evaluate_session(payload: EvaluationRequest):
    """Evidence-based KPI + multimodal communication evaluation endpoint."""
    import asyncio
    if not get_scenario(payload.scenario_id):
        raise HTTPException(status_code=400, detail="Invalid scenario ID")

    multimodal_bundle = None
    if payload.recording_id or payload.capture_mode != "transcript_only" or payload.transcript or payload.interruption_events:
        multimodal_bundle = await asyncio.to_thread(
            process_recorded_session,
            recording_id=payload.recording_id,
            transcript=payload.transcript or [],
            duration_seconds=payload.duration_seconds or 0,
            capture_mode=payload.capture_mode or "transcript_only",
            retention_policy=payload.retention_policy or "delete_after_analysis",
            ai_speech_events=payload.ai_speech_events,
            interruption_events=payload.interruption_events,
            client_vision_telemetry=payload.client_vision_telemetry,
        )

    evaluation = await evaluate_practice_session(
        scenario_id=payload.scenario_id,
        star_submission=payload.star_submission,
        transcript=payload.transcript,
        kayla_submission=payload.kayla_submission,
        duration_seconds=payload.duration_seconds,
        force_simulated=payload.force_simulated or settings.demo_mode or not settings.gemini_api_key,
        multimodal_bundle=multimodal_bundle,
    )
    return evaluation


@app.post("/api/media/sessions")
def start_media_recording_session(payload: MediaSessionStartRequest):
    """Create a consent-verified encrypted recording session."""
    try:
        manifest = create_recording_session(
            scenario_id=payload.scenario_id,
            learner_id=payload.learner_id or "learner",
            capture_mode=payload.capture_mode,
            consent_accepted=payload.consent_accepted,
            retention_policy=payload.retention_policy,
        )
        return {
            "recording_id": manifest["recording_id"],
            "capture_mode": manifest["capture_mode"],
            "retention_policy": manifest["retention_policy"],
            "chunk_interval_seconds": 30,
            "status": manifest["status"],
        }
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@app.post("/api/media/sessions/{recording_id}/chunks/{chunk_index}")
async def upload_media_chunk(
    recording_id: str,
    chunk_index: int,
    chunk: UploadFile = File(...),
    mime_type: str = Form("video/webm"),
):
    """Receive and encrypt a 30-60s MediaRecorder chunk into secure storage."""
    try:
        raw_bytes = await chunk.read()
        meta = store_encrypted_chunk(
            recording_id=recording_id,
            chunk_index=chunk_index,
            raw_bytes=raw_bytes,
            mime_type=mime_type,
        )
        return {
            "recording_id": recording_id,
            "chunk_index": chunk_index,
            "encrypted_bytes": meta["encrypted_bytes"],
            "storage": meta["storage"],
        }
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@app.post("/api/media/sessions/{recording_id}/finalize")
async def finalize_media_recording_session(recording_id: str, payload: MediaFinalizeRequest):
    """Assemble uploaded chunks, extract audio/vision metrics & 3-8 clips, and evaluate via Gemini."""
    import asyncio
    if not get_scenario(payload.scenario_id):
        raise HTTPException(status_code=400, detail="Invalid scenario ID")

    bundle = await asyncio.to_thread(
        process_recorded_session,
        recording_id=recording_id,
        transcript=payload.transcript,
        duration_seconds=payload.duration_seconds,
        capture_mode=payload.capture_mode,
        retention_policy=payload.retention_policy,
        ai_speech_events=payload.ai_speech_events,
        client_vision_telemetry=payload.client_vision_telemetry,
    )
    evaluation = await evaluate_practice_session(
        scenario_id=payload.scenario_id,
        transcript=payload.transcript,
        duration_seconds=payload.duration_seconds,
        force_simulated=payload.force_simulated or settings.demo_mode or not settings.gemini_api_key,
        multimodal_bundle=bundle,
    )
    return evaluation


@app.delete("/api/media/sessions/{recording_id}")
def delete_media_recording_session(recording_id: str):
    """Delete stored encrypted recording chunks and artifacts for a session."""
    return delete_recording_artifacts(recording_id)


@app.post("/api/scenarios/generate")
async def generate_scenario_endpoint(payload: GenerateScenarioRequest):
    """Dynamically generates a new scenario context and AI persona for any skill."""
    new_scenario = await generate_custom_scenario(
        skill_name=payload.skill_name,
        topic_prompt=payload.topic_prompt,
        difficulty=payload.difficulty or "Foundation",
        duration_minutes=payload.duration_minutes or 15,
        management_experience=payload.management_experience or "First-time Manager",
        initial_emotional_state=payload.initial_emotional_state or "Defensive & Stressed",
        previously_struggled_with=payload.previously_struggled_with,
        learning_objectives=payload.learning_objectives,
        success_criteria=payload.success_criteria
    )
    registered = register_scenario(new_scenario)
    return registered


@app.post("/api/history")
def save_history_endpoint(payload: SaveSessionRequest):
    """Saves completed conversation transcript and KPI evaluation report."""
    saved = save_session(payload.model_dump())
    return saved


@app.get("/api/history")
def list_history_endpoint(email: Optional[str] = None):
    """Lists saved practice sessions, optionally filtered by user email."""
    return list_sessions(learner_email=email)


@app.get("/api/history/{session_id}")
def get_history_detail_endpoint(session_id: str):
    """Retrieves full conversation transcript and KPI evaluation for a past session."""
    session = get_session(session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Session record not found")
    return session


@app.delete("/api/history/{session_id}")
def delete_history_endpoint(session_id: str):
    """Deletes a practice session record."""
    deleted = delete_session(session_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Session record not found")
    return {"message": "Session deleted successfully"}


# --- Serve Built Frontend SPA if available ---
FRONTEND_DIST = Path(__file__).resolve().parent.parent / "frontend" / "dist"

@app.get("/api")
@app.get("/api/")
def api_index():
    """API Directory and documentation links."""
    return {
        "app": settings.app_name,
        "version": settings.version,
        "ui_url": "/",
        "api_docs": "/docs",
        "health_check": "/api/health",
        "scenarios_endpoint": "/api/scenarios"
    }

if FRONTEND_DIST.exists():
    app.mount("/assets", StaticFiles(directory=FRONTEND_DIST / "assets"), name="assets")

    @app.get("/")
    def serve_root():
        return FileResponse(FRONTEND_DIST / "index.html")

    @app.get("/favicon.svg")
    def serve_favicon():
        fav = FRONTEND_DIST / "favicon.svg"
        if fav.exists():
            return FileResponse(fav)
        return FileResponse(FRONTEND_DIST / "index.html")

    @app.get("/icons.svg")
    def serve_icons():
        icn = FRONTEND_DIST / "icons.svg"
        if icn.exists():
            return FileResponse(icn)
        return FileResponse(FRONTEND_DIST / "index.html")

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str):
        file_path = FRONTEND_DIST / full_path
        if file_path.is_file():
            return FileResponse(file_path)
        return FileResponse(FRONTEND_DIST / "index.html")


