"""
ElevenLabs TTS Service for AI Practice Lab.
Provides low-latency speech synthesis (Flash v2.5 / Multilingual v2) with
emotion-aware voice_settings tuned to roleplay persona states, plus voice
auto-discovery and PCM 24kHz audio streaming for Anam.ai Cara 4 passthrough.
"""

import logging
import ssl
from typing import Any, AsyncIterator, Dict, List, Optional
import httpx

try:
    import truststore
    _SSL_CONTEXT: Any = truststore.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
except ImportError:
    _SSL_CONTEXT = True

from backend.config.settings import settings
from backend.agents.elevenlabs_emotion import (
    format_tts_payload,
    map_emotional_state,
    stream_elevenlabs_tts,
    synthesize_elevenlabs_expressive,
)

logger = logging.getLogger("elevenlabs_service")

ELEVENLABS_BASE_URL = "https://api.elevenlabs.io/v1"

# Premade ElevenLabs voices that work on Free Tier AND scoped TTS-only API keys
PREMADE_FREE_VOICES: List[Dict[str, Any]] = [
    {"voice_id": "cgSgspJ2msm6clMCkdW9", "name": "Jessica", "category": "premade", "labels": {"accent": "american", "gender": "female", "use_case": "conversational"}},
    {"voice_id": "FGY2WhTYpPnrIDTdsKH5", "name": "Laura", "category": "premade", "labels": {"accent": "american", "gender": "female", "use_case": "expressive"}},
    {"voice_id": "Xb7hH8MSUJpSbSDYk0k2", "name": "Alice", "category": "premade", "labels": {"accent": "british", "gender": "female", "use_case": "assertive"}},
    {"voice_id": "EXAVITQu4vr4xnSDxMaL", "name": "Sarah", "category": "premade", "labels": {"accent": "american", "gender": "female", "use_case": "conversational"}},
    {"voice_id": "pFZP5JQG7iQjIQuC4Bku", "name": "Lily", "category": "premade", "labels": {"accent": "british", "gender": "female", "use_case": "narration"}},
    {"voice_id": "CwhRBWXzGAHq8TQ4Fs17", "name": "Roger", "category": "premade", "labels": {"accent": "american", "gender": "male", "use_case": "conversational"}},
    {"voice_id": "JBFqnCBsd6RMkjVDRZzb", "name": "George", "category": "premade", "labels": {"accent": "british", "gender": "male", "use_case": "narrative"}},
    {"voice_id": "nPczCjzI2devNBz1zQrb", "name": "Brian", "category": "premade", "labels": {"accent": "american", "gender": "male", "use_case": "narration"}},
]

DEFAULT_FEMALE_VOICE_ID = "cgSgspJ2msm6clMCkdW9"  # Jessica
DEFAULT_MALE_VOICE_ID = "CwhRBWXzGAHq8TQ4Fs17"    # Roger
_GENERIC_DEFAULT_VOICE_IDS = {
    "",
    "EXAVITQu4vr4xnSDxMaL",
    "cgSgspJ2msm6clMCkdW9",
    "CwhRBWXzGAHq8TQ4Fs17",
}
_MALE_PERSONA_NAMES = {
    "nick", "aaron", "marcus", "david", "dave", "john", "mike", "michael",
    "robert", "simon", "gabriel", "finn", "alex", "ryan", "chris", "daniel",
    "james", "kevin", "jason", "brian", "roger", "thomas", "mark", "paul",
}


def is_male_persona(persona_name: Optional[str] = None, scenario_id: Optional[str] = None) -> bool:
    """Detect whether the scenario's AI persona is male so voice and avatar match automatically."""
    if (scenario_id or "").strip().lower() == "scenario_l04":
        return True
    first = ((persona_name or "").strip().lower().split() or [""])[0]
    return first in _MALE_PERSONA_NAMES


def resolve_scenario_voice_id(
    scenario_id: Optional[str] = None,
    persona_name: Optional[str] = None,
    explicit_voice_id: Optional[str] = None,
) -> Optional[str]:
    """Match male/female expressive voice to the scenario persona when using default voice config."""
    if explicit_voice_id and explicit_voice_id.strip():
        return explicit_voice_id.strip()
    configured = (settings.elevenlabs_voice_id or "").strip()
    if configured not in _GENERIC_DEFAULT_VOICE_IDS:
        return configured
    if is_male_persona(persona_name=persona_name, scenario_id=scenario_id):
        return DEFAULT_MALE_VOICE_ID
    return configured or DEFAULT_FEMALE_VOICE_ID

# Map normalized roleplay emotion_tag -> ElevenLabs voice_settings
EMOTION_VOICE_PRESETS: Dict[str, Dict[str, Any]] = {
    "angry": {
        "stability": 0.32,
        "similarity_boost": 0.80,
        "style": 0.25,
        "use_speaker_boost": True,
    },
    "defensive": {
        "stability": 0.38,
        "similarity_boost": 0.78,
        "style": 0.15,
        "use_speaker_boost": True,
    },
    "concerned": {
        "stability": 0.45,
        "similarity_boost": 0.75,
        "style": 0.10,
        "use_speaker_boost": True,
    },
    "neutral": {
        "stability": 0.55,
        "similarity_boost": 0.75,
        "style": 0.0,
        "use_speaker_boost": True,
    },
    "encouraging": {
        "stability": 0.50,
        "similarity_boost": 0.75,
        "style": 0.10,
        "use_speaker_boost": True,
    },
    "happy": {
        "stability": 0.42,
        "similarity_boost": 0.78,
        "style": 0.20,
        "use_speaker_boost": True,
    },
}


def _http_client(timeout: float = 30.0) -> httpx.AsyncClient:
    """Create an httpx AsyncClient using the Windows/OS truststore so corporate root CAs verify cleanly."""
    return httpx.AsyncClient(timeout=timeout, verify=_SSL_CONTEXT)


def _voice_settings_for_emotion(
    emotion_tag: Optional[str],
    emotional_state: Optional[str] = None,
    model_id: Optional[str] = None,
) -> Dict[str, Any]:
    profile = map_emotional_state(emotional_state=emotional_state, emotion_tag=emotion_tag)
    return profile.to_voice_settings(model_id)


async def list_elevenlabs_voices() -> List[Dict[str, Any]]:
    """Fetch available voices for the configured ElevenLabs API key, falling back to premade defaults for scoped TTS-only keys."""
    settings.reload_from_env()
    if not settings.elevenlabs_api_key:
        raise ValueError("ELEVENLABS_API_KEY is not set in .env.")

    headers = {
        "xi-api-key": settings.elevenlabs_api_key.strip(),
        "Accept": "application/json",
    }
    async with _http_client(timeout=20.0) as client:
        resp = await client.get(f"{ELEVENLABS_BASE_URL}/voices", headers=headers)
        if resp.status_code in (401, 403):
            logger.info("ElevenLabs key lacks voices_read permission; using built-in premade free-tier voices.")
            return PREMADE_FREE_VOICES
        if resp.status_code >= 400:
            raise RuntimeError(f"ElevenLabs voices error ({resp.status_code}): {resp.text}")
        raw_voices = resp.json().get("voices", [])

    return [
        {
            "voice_id": v.get("voice_id"),
            "name": v.get("name"),
            "category": v.get("category"),
            "labels": v.get("labels") or {},
            "preview_url": v.get("preview_url"),
        }
        for v in raw_voices
        if v.get("voice_id")
    ]


async def resolve_default_voice_id() -> str:
    """Return configured elevenlabs_voice_id or auto-discover the first suitable English voice."""
    if settings.elevenlabs_voice_id and settings.elevenlabs_voice_id.strip():
        return settings.elevenlabs_voice_id.strip()

    voices = await list_elevenlabs_voices()
    if not voices:
        raise RuntimeError("No voices returned for this ELEVENLABS_API_KEY. Please enter a Voice ID in Settings.")

    preferred = next(
        (
            v
            for v in voices
            if "conversational" in str(v.get("labels", {})).lower()
            or "american" in str(v.get("labels", {})).lower()
            or "english" in str(v.get("labels", {})).lower()
        ),
        voices[0],
    )
    chosen_id = str(preferred["voice_id"])
    settings.elevenlabs_voice_id = chosen_id
    settings.save_to_env()
    return chosen_id


async def stream_speech_chunks(
    text: str,
    emotion_tag: Optional[str] = "neutral",
    emotional_state: Optional[str] = None,
    output_format: str = "mp3_44100_128",
    voice_id: Optional[str] = None,
    model_id: Optional[str] = None,
    turn_index: int = 0,
    chunk_size: int = 4096,
) -> AsyncIterator[bytes]:
    """Stream expressive audio chunks from ElevenLabs `/v1/text-to-speech/{voice_id}/stream`."""
    target_voice = (voice_id or "").strip() or await resolve_default_voice_id()
    target_model = (model_id or settings.elevenlabs_model_id or "eleven_flash_v2_5").strip()
    async for chunk in stream_elevenlabs_tts(
        raw_text=text,
        emotional_state=emotional_state,
        emotion_tag=emotion_tag,
        voice_id=target_voice,
        model_id=target_model,
        output_format=output_format,
        turn_index=turn_index,
        chunk_size=chunk_size,
    ):
        yield chunk


async def synthesize_speech(
    text: str,
    emotion_tag: Optional[str] = "neutral",
    output_format: str = "mp3_44100_128",
    voice_id: Optional[str] = None,
    model_id: Optional[str] = None,
    emotional_state: Optional[str] = None,
    turn_index: int = 0,
) -> bytes:
    """
    Synthesize text via ElevenLabs streaming TTS endpoint with dynamic
    emotion voice_settings (stability, style, similarity_boost, speed) and
    inline v3/v4 audio tags when targeting Eleven v3/v4 models.
    - output_format='mp3_44100_128': direct browser <audio> playback
    - output_format='pcm_24000': raw 16-bit 24kHz mono PCM for Anam.ai audio passthrough
    """
    settings.reload_from_env()
    if not settings.elevenlabs_api_key:
        raise ValueError("ELEVENLABS_API_KEY is not set in .env.")

    clean_text = (text or "").strip()
    if not clean_text:
        raise ValueError("Cannot synthesize empty text.")

    target_voice = (voice_id or "").strip() or await resolve_default_voice_id()
    target_model = (model_id or settings.elevenlabs_model_id or "eleven_flash_v2_5").strip()
    result = await synthesize_elevenlabs_expressive(
        raw_text=clean_text,
        emotional_state=emotional_state,
        emotion_tag=emotion_tag,
        voice_id=target_voice,
        model_id=target_model,
        output_format=output_format,
        turn_index=turn_index,
    )
    return result["audio_bytes"]
