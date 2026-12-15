"""
Avatar & Voice Service for AI Practice Lab.
Supports:
- anam: Anam.ai Cara 4 real-time WebRTC avatar paired with ElevenLabs Conversational AI
        (signed WebSocket URL) OR ElevenLabs dynamic emotional PCM passthrough + Director Notes
- elevenlabs: ElevenLabs Natural Voice Only (0 video credits)
- off: Text-only conversation mode

All permanent API keys remain securely on the backend; only short-lived Anam session
tokens and ElevenLabs signed URLs / synthesized audio frames are sent to the browser.
"""

import base64
import json
import logging
import ssl
import time
from typing import Any, AsyncIterator, Dict, List, Optional

import httpx

try:
    import truststore

    _SSL_CONTEXT: Any = truststore.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
except ImportError:
    _SSL_CONTEXT = True

from backend.config.settings import settings
from backend.agents.elevenlabs_emotion import (
    build_scenario_anam_director_notes,
    format_tts_payload,
    map_to_anam_director_cue,
    map_to_anam_idle_cue,
    stream_elevenlabs_tts,
    synthesize_elevenlabs_expressive,
)
from backend.agents.elevenlabs_service import (
    is_male_persona,
    resolve_default_voice_id,
    resolve_scenario_voice_id,
)
from backend.scenarios.scenario_repository import get_scenario

ANAM_NEUTRAL_FEMALE_AVATAR_ID = "071b0286-4cce-4808-bee2-e642f1062de3"  # Liv (neutral expression)
ANAM_NEUTRAL_MALE_AVATAR_ID = "8bbf1f70-c286-4da9-8bd7-e99fcf9834a6"    # Robert (executive neutral)
_SMILING_OR_DEFAULT_AVATAR_IDS = {
    "",
    "8c3c843d-ac96-5306-82b2-a8e618c6980a",  # "My clone" (smiling photo baseline)
    ANAM_NEUTRAL_FEMALE_AVATAR_ID,
    ANAM_NEUTRAL_MALE_AVATAR_ID,
}


def resolve_scenario_avatar_id(
    scenario_id: Optional[str],
    persona_name: Optional[str],
    configured_avatar_id: Optional[str],
) -> Optional[str]:
    """Select non-smiling neutral studio avatar matched to persona gender unless custom ID is forced."""
    clean = (configured_avatar_id or "").strip()
    if clean not in _SMILING_OR_DEFAULT_AVATAR_IDS:
        return clean
    if is_male_persona(persona_name=persona_name, scenario_id=scenario_id):
        return ANAM_NEUTRAL_MALE_AVATAR_ID
    return ANAM_NEUTRAL_FEMALE_AVATAR_ID

logger = logging.getLogger("avatar_service")

ANAM_SESSION_ENDPOINTS = (
    "https://api.anam.ai/v1/auth/session-token",
    "https://api.anam.ai/v1/session-tokens",
)

# 24kHz * 2 bytes * 0.25s = 12,000 bytes per PCM passthrough frame (smooth low-latency Anam lip-sync)
_ANAM_PCM_FRAME_BYTES = 12000


def _http_client(timeout: float = 25.0) -> httpx.AsyncClient:
    """Create an httpx AsyncClient using the OS truststore so corporate root CAs verify cleanly."""
    return httpx.AsyncClient(timeout=timeout, verify=_SSL_CONTEXT)


def get_avatar_capabilities() -> Dict[str, Any]:
    """Return non-secret configuration state for supported voice/avatar modes."""
    active = settings.avatar_provider if settings.avatar_provider in ("anam", "elevenlabs", "off") else "off"
    return {
        "active_provider": active,
        "providers": {
            "off": {
                "label": "Text Only (No Avatar)",
                "configured": True,
                "cost_tier": "Free (0 streaming credits)",
            },
            "elevenlabs": {
                "label": "ElevenLabs Voice Only (Dynamic Emotion)",
                "configured": bool(settings.elevenlabs_api_key),
                "voice_id": settings.elevenlabs_voice_id,
                "model_id": settings.elevenlabs_model_id,
                "cost_tier": "Audio only (0 video credits)",
            },
            "anam": {
                "label": "Anam.ai Cara 4 + ElevenLabs (Director Notes)",
                "configured": bool(settings.anam_api_key),
                "persona_id": settings.anam_persona_id,
                "avatar_id": settings.anam_avatar_id,
                "avatar_model": settings.anam_avatar_model or "cara-4.1-express",
                "elevenlabs_ready": bool(settings.elevenlabs_api_key),
                "elevenlabs_agent_id": settings.elevenlabs_agent_id,
                "cost_tier": "Anam Cara 4 WebRTC + ElevenLabs",
            },
        },
    }


async def get_elevenlabs_signed_url(agent_id: str) -> str:
    """
    Generate a short-lived signed WebSocket URL from ElevenLabs Conversational AI API:
    GET https://api.elevenlabs.io/v1/convai/conversation/get_signed_url?agent_id={AGENT_ID}
    """
    settings.reload_from_env()
    if not settings.elevenlabs_api_key:
        raise ValueError("ELEVENLABS_API_KEY is not configured in .env.")
    clean_agent = (agent_id or "").strip()
    if not clean_agent:
        raise ValueError("ELEVENLABS_AGENT_ID is required to request a Conversational AI signed URL.")

    async with _http_client(timeout=20.0) as client:
        resp = await client.get(
            "https://api.elevenlabs.io/v1/convai/conversation/get_signed_url",
            params={"agent_id": clean_agent},
            headers={"xi-api-key": settings.elevenlabs_api_key.strip()},
        )
        if resp.status_code >= 400:
            raise RuntimeError(f"ElevenLabs signed URL error ({resp.status_code}): {resp.text}")
        data = resp.json()
        signed_url = data.get("signed_url")
        if not signed_url:
            raise RuntimeError("ElevenLabs signed URL response did not include 'signed_url'.")
        return str(signed_url)


async def _resolve_default_anam_avatar_id(client: httpx.AsyncClient) -> str:
    """Resolve configured Anam avatar/persona ID or auto-discover the first available Anam avatar."""
    if settings.anam_avatar_id and settings.anam_avatar_id.strip():
        return settings.anam_avatar_id.strip()

    resp = await client.get(
        "https://api.anam.ai/v1/avatars",
        headers={"Authorization": f"Bearer {settings.anam_api_key.strip()}"},
    )
    if resp.status_code < 400:
        data = resp.json()
        items = data.get("data", data) if isinstance(data, dict) else data
        if isinstance(items, list) and items:
            first = items[0]
            chosen = first.get("id") or first.get("avatarId")
            if chosen:
                settings.anam_avatar_id = str(chosen)
                settings.save_to_env()
                return str(chosen)
    return ""


VALID_ANAM_PRESET_STYLES = {
    "neutral",
    "happy",
    "warm",
    "playful",
    "supportive",
    "sad",
    "angry",
    "distressed",
}


async def create_anam_session_token(
    persona_name: str = "Jessica",
    persona_id: Optional[str] = None,
    avatar_id: Optional[str] = None,
    agent_id: Optional[str] = None,
    scenario_id: Optional[str] = None,
    initial_preset_style: str = "distressed",
    custom_style_prompt: Optional[str] = None,
    custom_idling_style_prompt: Optional[str] = None,
    expressivity: float = 0.85,
    initial_speaking_cue: Optional[str] = None,
    initial_idle_cue: Optional[str] = None,
) -> Dict[str, Any]:
    """
    1. If an ElevenLabs Agent ID is provided/configured, mint a signed WebSocket URL.
    2. Call Anam API to mint a short-lived Cara 4 WebRTC sessionToken with scenario-aware
       Director Notes (`customStylePrompt` + `customIdlingStylePrompt`, or `presetStyle` fallback)
       and either ElevenLabs ConvAI signed URL settings or audio passthrough enabled.
    """
    settings.reload_from_env()
    if not settings.anam_api_key:
        raise ValueError("ANAM_API_KEY is not configured in .env.")

    target_agent_id = (agent_id or settings.elevenlabs_agent_id or "").strip()
    signed_url: Optional[str] = None
    if target_agent_id and settings.elevenlabs_api_key:
        signed_url = await get_elevenlabs_signed_url(target_agent_id)

    safe_preset = (initial_preset_style or "distressed").strip().lower()
    if safe_preset not in VALID_ANAM_PRESET_STYLES:
        safe_preset = "distressed"

    safe_expressivity = max(0.0, min(1.0, float(expressivity)))

    # Build ordered Director Notes candidates:
    # 1) customStylePrompt + customIdlingStylePrompt (explicitly suppresses smiling during idle)
    # 2) customStylePrompt only (if model/endpoint rejects customIdlingStylePrompt)
    # 3) presetStyle ("angry" / "distressed") fallback
    director_candidates: List[Dict[str, Any]] = []
    if custom_style_prompt and custom_idling_style_prompt:
        director_candidates.append(
            {
                "customStylePrompt": custom_style_prompt[:1900],
                "customIdlingStylePrompt": custom_idling_style_prompt[:1900],
                "expressivity": safe_expressivity,
            }
        )
    if custom_style_prompt:
        director_candidates.append(
            {
                "customStylePrompt": custom_style_prompt[:1900],
                "expressivity": safe_expressivity,
            }
        )
    director_candidates.append(
        {
            "presetStyle": safe_preset,
            "expressivity": safe_expressivity,
        }
    )

    async with _http_client(timeout=25.0) as client:
        resolved_avatar_id = (avatar_id or "").strip() or await _resolve_default_anam_avatar_id(client)
        resolved_persona_id = (persona_id or settings.anam_persona_id or "").strip()

        if not resolved_persona_id and not resolved_avatar_id:
            raise RuntimeError(
                "Could not auto-discover an Anam avatarId. Please set ANAM_PERSONA_ID or ANAM_AVATAR_ID in Settings / .env."
            )

        headers = {
            "Authorization": f"Bearer {settings.anam_api_key.strip()}",
            "Content-Type": "application/json",
        }

        last_err = ""
        session_token = ""
        applied_director_notes: Dict[str, Any] = director_candidates[-1]

        # Anam rejects mixing stateful `personaId` with ephemeral `avatarId`/`name` fields.
        # Use typed `audio_passthrough` when driving audio via ElevenLabs, or `personaId` if no avatarId exists.
        if resolved_avatar_id:
            for dir_notes in director_candidates:
                persona_config: Dict[str, Any] = {
                    "type": "audio_passthrough",
                    "avatarId": resolved_avatar_id,
                    "avatarModel": (settings.anam_avatar_model or "cara-4.1-express").strip(),
                    "enableAudioPassthrough": True,
                    "directorNotes": dir_notes,
                }
                body: Dict[str, Any] = {"personaConfig": persona_config}
                if signed_url:
                    body["environment"] = {
                        "elevenLabsAgentSettings": {
                            "agentId": target_agent_id,
                            "signedUrl": signed_url,
                        }
                    }

                retry_next_director_cfg = False
                for endpoint in ANAM_SESSION_ENDPOINTS:
                    resp = await client.post(endpoint, headers=headers, json=body)
                    if resp.status_code in (404, 405):
                        last_err = f"{endpoint} -> {resp.status_code}: {resp.text}"
                        continue
                    if resp.status_code == 400 and len(director_candidates) > 1:
                        logger.warning(
                            "Anam rejected directorNotes keys (%s): %s; trying fallback.",
                            list(dir_notes.keys()),
                            resp.text,
                        )
                        last_err = f"Anam session-token error (400): {resp.text}"
                        retry_next_director_cfg = True
                        break
                    if resp.status_code >= 400:
                        raise RuntimeError(f"Anam session-token error ({resp.status_code}): {resp.text}")
                    data = resp.json()
                    session_token = data.get("sessionToken") or data.get("token") or data.get("data", {}).get("sessionToken", "")
                    applied_director_notes = dir_notes
                    break

                if session_token:
                    break
                if not retry_next_director_cfg:
                    break
        else:
            persona_config = {"personaId": resolved_persona_id}
            body = {"personaConfig": persona_config}
            if signed_url:
                body["environment"] = {
                    "elevenLabsAgentSettings": {
                        "agentId": target_agent_id,
                        "signedUrl": signed_url,
                    }
                }
            for endpoint in ANAM_SESSION_ENDPOINTS:
                resp = await client.post(endpoint, headers=headers, json=body)
                if resp.status_code in (404, 405):
                    last_err = f"{endpoint} -> {resp.status_code}: {resp.text}"
                    continue
                if resp.status_code >= 400:
                    raise RuntimeError(f"Anam session-token error ({resp.status_code}): {resp.text}")
                data = resp.json()
                session_token = data.get("sessionToken") or data.get("token") or data.get("data", {}).get("sessionToken", "")
                break

        if not session_token:
            raise RuntimeError(f"Failed to obtain Anam sessionToken ({last_err or 'empty token'}).")

    return {
        "provider": "anam",
        "mode": "convai" if signed_url else "passthrough",
        "sessionToken": session_token,
        "session_token": session_token,
        "elevenlabs_signed_url": signed_url,
        "agent_id": target_agent_id or None,
        "persona_id": resolved_persona_id or None,
        "avatar_id": resolved_avatar_id or None,
        "avatar_model": settings.anam_avatar_model or "cara-4.1-express",
        "director_notes_enabled": True,
        "director_notes_applied": applied_director_notes,
        "initial_speaking_cue": initial_speaking_cue or safe_preset,
        "initial_idle_cue": initial_idle_cue or safe_preset,
        "scenario_id": scenario_id,
    }


async def create_avatar_session(
    provider: str,
    scenario_id: str,
    persona_name: str,
    persona_role: str,
    agent_id: Optional[str] = None,
) -> Dict[str, Any]:
    """Create a short-lived client streaming session for Anam.ai, ElevenLabs voice, or Text Only."""
    settings.reload_from_env()
    prov = (provider or settings.avatar_provider or "off").lower()

    if prov == "off":
        return {"provider": "off", "status": "ready"}

    if prov == "elevenlabs":
        if not settings.elevenlabs_api_key:
            raise ValueError("ELEVENLABS_API_KEY is not configured in .env.")
        voice_id = await resolve_default_voice_id()
        return {
            "provider": "elevenlabs",
            "status": "ready",
            "voice_id": voice_id,
            "model_id": settings.elevenlabs_model_id or "eleven_flash_v2_5",
        }

    if prov == "anam":
        if not settings.elevenlabs_api_key and not (agent_id or settings.elevenlabs_agent_id):
            logger.warning("Anam initialized without ELEVENLABS_API_KEY; native persona voice fallback will be used if needed.")
        scenario = get_scenario(scenario_id) if scenario_id else None
        notes_cfg = build_scenario_anam_director_notes(
            scenario=scenario,
            persona_name=persona_name,
            persona_role=persona_role,
        )
        chosen_avatar_id = resolve_scenario_avatar_id(
            scenario_id=scenario_id,
            persona_name=persona_name,
            configured_avatar_id=settings.anam_avatar_id,
        )
        return await create_anam_session_token(
            persona_name=persona_name,
            avatar_id=chosen_avatar_id,
            agent_id=agent_id,
            scenario_id=scenario_id,
            initial_preset_style=notes_cfg["preset_style"],
            custom_style_prompt=notes_cfg["custom_style_prompt"],
            custom_idling_style_prompt=notes_cfg["custom_idling_style_prompt"],
            expressivity=notes_cfg["expressivity"],
            initial_speaking_cue=notes_cfg["speaking_cue"],
            initial_idle_cue=notes_cfg["idle_cue"],
        )

    raise ValueError(f"Unsupported avatar provider: {provider}. Enabled providers: 'anam', 'elevenlabs', 'off'.")


async def synthesize_anam_passthrough_turn(
    text: str,
    emotion_tag: Optional[str] = "neutral",
    emotional_state: Optional[str] = None,
    voice_id: Optional[str] = None,
    model_id: Optional[str] = None,
    turn_index: int = 0,
    scenario_id: Optional[str] = None,
    persona_name: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Synthesize a turn via ElevenLabs (pcm_24000, 16-bit mono) with dynamic emotional tuning
    AND compute the live Anam Cara 4 speaking + idle DirectorNoteCueTags for facial sync.
    """
    settings.reload_from_env()
    target_voice = (
        resolve_scenario_voice_id(
            scenario_id=scenario_id,
            persona_name=persona_name,
            explicit_voice_id=voice_id,
        )
        or await resolve_default_voice_id()
    )
    preset_style, cue_tag = map_to_anam_director_cue(
        emotional_state=emotional_state,
        emotion_tag=emotion_tag,
        text=text,
    )
    idle_cue_tag = map_to_anam_idle_cue(
        emotional_state=emotional_state,
        emotion_tag=emotion_tag,
        text=text,
    )

    synth = await synthesize_elevenlabs_expressive(
        raw_text=text,
        emotional_state=emotional_state,
        emotion_tag=emotion_tag,
        voice_id=target_voice,
        model_id=model_id,
        output_format="pcm_24000",
        turn_index=turn_index,
    )
    pcm_bytes = synth["audio_bytes"]
    if len(pcm_bytes) % 2 == 1:
        pcm_bytes = pcm_bytes[:-1]

    chunks_b64: List[str] = [
        base64.b64encode(pcm_bytes[i : i + _ANAM_PCM_FRAME_BYTES]).decode("ascii")
        for i in range(0, len(pcm_bytes), _ANAM_PCM_FRAME_BYTES)
        if pcm_bytes[i : i + _ANAM_PCM_FRAME_BYTES]
    ]

    return {
        "status": "ready",
        "encoding": "pcm_s16le",
        "sample_rate": 24000,
        "channels": 1,
        "director_note_cue": cue_tag,
        "idle_director_note_cue": idle_cue_tag,
        "preset_style": preset_style,
        "audio_tag": synth["audio_tag"],
        "tagged_text": synth["tagged_text"],
        "canonical_state": synth["canonical_state"],
        "chunks_b64": chunks_b64,
        "pcm_bytes": len(pcm_bytes),
        "latency_ms": synth["latency_ms"],
    }


async def stream_anam_passthrough_turn(
    text: str,
    emotion_tag: Optional[str] = "neutral",
    emotional_state: Optional[str] = None,
    voice_id: Optional[str] = None,
    model_id: Optional[str] = None,
    turn_index: int = 0,
    scenario_id: Optional[str] = None,
    persona_name: Optional[str] = None,
) -> AsyncIterator[bytes]:
    """
    Stream ElevenLabs PCM 24kHz frames as NDJSON (`meta`, `chunk`, `done`) the moment
    bytes arrive from ElevenLabs so Anam starts speaking immediately on Time-To-First-Byte.
    """
    settings.reload_from_env()
    target_voice = (
        resolve_scenario_voice_id(
            scenario_id=scenario_id,
            persona_name=persona_name,
            explicit_voice_id=voice_id,
        )
        or await resolve_default_voice_id()
    )
    preset_style, cue_tag = map_to_anam_director_cue(
        emotional_state=emotional_state,
        emotion_tag=emotion_tag,
        text=text,
    )
    idle_cue_tag = map_to_anam_idle_cue(
        emotional_state=emotional_state,
        emotion_tag=emotion_tag,
        text=text,
    )
    _, meta = format_tts_payload(
        raw_text=text,
        emotional_state=emotional_state,
        emotion_tag=emotion_tag,
        turn_index=turn_index,
        model_id=model_id,
    )

    yield (
        json.dumps(
            {
                "type": "meta",
                "encoding": "pcm_s16le",
                "sample_rate": 24000,
                "channels": 1,
                "director_note_cue": cue_tag,
                "idle_director_note_cue": idle_cue_tag,
                "preset_style": preset_style,
                "audio_tag": meta["audio_tag"],
                "canonical_state": meta["canonical_state"],
            }
        )
        + "\n"
    ).encode("utf-8")

    t0 = time.perf_counter()
    first_byte_ms: Optional[int] = None
    total_pcm_bytes = 0
    buf = bytearray()
    min_first_emit = 4800   # 0.1s first frame for fastest Anam start
    stream_frame_bytes = 9600  # 0.2s steady frames
    first_emitted = False

    try:
        async for raw_chunk in stream_elevenlabs_tts(
            raw_text=text,
            emotional_state=emotional_state,
            emotion_tag=emotion_tag,
            voice_id=target_voice,
            model_id=model_id,
            output_format="pcm_24000",
            turn_index=turn_index,
            chunk_size=4800,
        ):
            if first_byte_ms is None:
                first_byte_ms = int((time.perf_counter() - t0) * 1000)
            buf.extend(raw_chunk)

            threshold = min_first_emit if not first_emitted else stream_frame_bytes
            while len(buf) >= threshold:
                emit_len = threshold - (threshold % 2)
                frame = bytes(buf[:emit_len])
                del buf[:emit_len]
                total_pcm_bytes += len(frame)
                first_emitted = True
                threshold = stream_frame_bytes
                yield (
                    json.dumps(
                        {
                            "type": "chunk",
                            "data": base64.b64encode(frame).decode("ascii"),
                        }
                    )
                    + "\n"
                ).encode("utf-8")
    except Exception as exc:
        logger.warning("ElevenLabs streaming error (%s)", exc)
        yield (json.dumps({"type": "error", "detail": str(exc)}) + "\n").encode("utf-8")
        return

    # Flush remaining even PCM bytes
    rem_len = len(buf) - (len(buf) % 2)
    if rem_len > 0:
        frame = bytes(buf[:rem_len])
        total_pcm_bytes += len(frame)
        yield (
            json.dumps(
                {
                    "type": "chunk",
                    "data": base64.b64encode(frame).decode("ascii"),
                }
            )
            + "\n"
        ).encode("utf-8")

    yield (
        json.dumps(
            {
                "type": "done",
                "pcm_bytes": total_pcm_bytes,
                "ttfb_ms": first_byte_ms or int((time.perf_counter() - t0) * 1000),
                "latency_ms": int((time.perf_counter() - t0) * 1000),
            }
        )
        + "\n"
    ).encode("utf-8")


async def close_avatar_session(
    provider: str,
    session_id: Optional[str] = None,
    session_token: Optional[str] = None,
) -> Dict[str, Any]:
    """Acknowledge client WebRTC stream teardown."""
    return {"status": "closed", "provider": (provider or "").lower(), "session_id": session_id}
