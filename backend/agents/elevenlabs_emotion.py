"""
Dynamic ElevenLabs Emotion, Audio Tag & Voice Settings Controller.

Controls ElevenLabs tone, emotional volatility, and pacing turn-by-turn across
conversation states:
  - DEFENSIVE_ANGRY       -> "[sighs, annoyed]" / "[snapping]" / "[tense]"  | stability=0.35, style=0.55
  - SKEPTICAL_RELUCTANT   -> "[skeptical]" / "[hesitant]"                   | stability=0.50, style=0.30
  - DE_ESCALATING_RELIEVED-> "[relieved sigh]" / "[calmer]"                 | stability=0.65, style=0.20
  - COLLABORATIVE_PROFESSIONAL -> "[warmly]" / "[collaborative]"            | stability=0.75, style=0.10

Includes:
1. Dynamic Audio Tag & Voice Settings Mapper
2. Context-aware Prompt Prefix Injector & Payload Formatter
3. Streaming ElevenLabs TTS API caller (/v1/text-to-speech/{voice_id}/stream)
"""

from __future__ import annotations

import logging
import re
import ssl
import time
from dataclasses import dataclass
from enum import Enum
from typing import Any, AsyncIterator, Dict, Optional, Tuple

import httpx

try:
    import truststore

    _SSL_CONTEXT: Any = truststore.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
except ImportError:
    _SSL_CONTEXT = True

from backend.config.settings import settings

logger = logging.getLogger("elevenlabs_emotion")

ELEVENLABS_STREAM_URL_TMPL = "https://api.elevenlabs.io/v1/text-to-speech/{voice_id}/stream"

# Models that interpret ElevenLabs bracketed Audio Tags ([sighs], [tense], etc.) natively
AUDIO_TAG_MODELS = ("eleven_v3", "eleven_v4")

# Default fallback voice (Sarah - conversational) if no voice_id is configured
DEFAULT_FALLBACK_VOICE_ID = "EXAVITQu4vr4xnSDxMaL"


class ConversationEmotionState(str, Enum):
    DEFENSIVE_ANGRY = "DEFENSIVE_ANGRY"
    SKEPTICAL_RELUCTANT = "SKEPTICAL_RELUCTANT"
    DE_ESCALATING_RELIEVED = "DE_ESCALATING_RELIEVED"
    COLLABORATIVE_PROFESSIONAL = "COLLABORATIVE_PROFESSIONAL"


@dataclass(frozen=True)
class EmotionVoiceProfile:
    state: ConversationEmotionState
    audio_tags: Tuple[str, ...]
    stability: float
    similarity_boost: float
    style: float
    speed: float = 1.0
    use_speaker_boost: bool = True

    def to_voice_settings(self, model_id: Optional[str] = None) -> Dict[str, Any]:
        is_v3 = supports_audio_tags(model_id)
        if is_v3:
            # Eleven v3 uses discrete creative/natural/robust stability levels:
            # 0.0 (Creative) yields sharp, genuinely frustrated/angry/stressed prosody.
            v3_stability = 0.0 if self.stability <= 0.52 else 0.5
            return {
                "stability": v3_stability,
                "similarity_boost": round(self.similarity_boost, 2),
                "style": round(self.style, 2),
                "use_speaker_boost": self.use_speaker_boost,
            }
        return {
            "stability": round(self.stability, 2),
            "similarity_boost": round(self.similarity_boost, 2),
            "style": round(self.style, 2),
            "use_speaker_boost": self.use_speaker_boost,
            "speed": round(self.speed, 2),
        }


# 1. Dynamic Audio Tag & Voice Settings Map
ANAM_DIRECTOR_CUE_MAP: Dict[ConversationEmotionState, Tuple[str, str, str]] = {
    # (Anam session presetStyle, speaking DirectorNoteCueTag, calm listening/idle DirectorNoteCueTag)
    ConversationEmotionState.DEFENSIVE_ANGRY: ("distressed", "angry", "concerned"),
    ConversationEmotionState.SKEPTICAL_RELUCTANT: ("distressed", "concerned", "concerned"),
    ConversationEmotionState.DE_ESCALATING_RELIEVED: ("supportive", "concerned", "concerned"),
    ConversationEmotionState.COLLABORATIVE_PROFESSIONAL: ("warm", "warm", "warm"),
}


def map_to_anam_director_cue(
    emotional_state: Optional[str] = None,
    emotion_tag: Optional[str] = None,
    text: str = "",
) -> Tuple[str, str]:
    """Return `(preset_style, speaking_director_note_cue_tag)` for Anam Cara 4 facial expressions."""
    state = normalize_emotion_state(emotional_state=emotional_state, emotion_tag=emotion_tag, text=text)
    preset, speaking_cue, _ = ANAM_DIRECTOR_CUE_MAP.get(state, ("distressed", "concerned", "concerned"))
    return preset, speaking_cue


def map_to_anam_idle_cue(
    emotional_state: Optional[str] = None,
    emotion_tag: Optional[str] = None,
    text: str = "",
) -> str:
    """
    Return a calm, steady listening cue for Anam Cara 4 between turns so the employee
    listens attentively without smiling AND without restless/over-animated facial shifts.
    """
    state = normalize_emotion_state(emotional_state=emotional_state, emotion_tag=emotion_tag, text=text)
    _, _, idle_cue = ANAM_DIRECTOR_CUE_MAP.get(state, ("distressed", "concerned", "concerned"))
    return idle_cue


def build_scenario_anam_director_notes(
    scenario: Optional[Dict[str, Any]] = None,
    persona_name: str = "Employee",
    persona_role: str = "Team Member",
) -> Dict[str, Any]:
    """
    Build scenario-specific Anam Cara 4 Director Notes (`customStylePrompt`,
    `customIdlingStylePrompt`, `expressivity`, and safe fallback `presetStyle`).
    Keeps resting/listening posture calm, steady, attentive, and non-smiling with low
    motion amplitude so the employee listens carefully before responding.
    """
    scn = scenario or {}
    meta = scn.get("metadata") or {}
    persona_cfg = (
        meta.get("persona")
        or meta.get("jessica_persona")
        or meta.get("nick_persona")
        or {}
    )
    init_state = str(
        persona_cfg.get("initial_emotional_state")
        or persona_cfg.get("temperament")
        or ""
    ).strip()
    traits = ", ".join(persona_cfg.get("personality_traits") or [])
    situation = str(scn.get("situation") or "").strip()
    combined = f"{init_state} {traits} {situation} {persona_role}".lower()

    is_tense_or_defensive = any(
        k in combined
        for k in (
            "defensive",
            "angry",
            "frustrated",
            "stressed",
            "missed",
            "deadline",
            "burn",
            "conflict",
            "escalation",
            "overload",
            "push back",
            "resistant",
            "skeptical",
        )
    )

    if is_tense_or_defensive:
        preset_style = "distressed"
        speaking_cue = "angry" if any(k in combined for k in ("angry", "frustrated")) else "concerned"
        idle_cue = "concerned"
        custom_style_prompt = (
            f"You are {persona_name} ({persona_role}) in a serious 1-on-1 conversation with your manager. "
            "Speak naturally with a serious, firm, slightly guarded tone and expression. "
            "Do not smile while tense or defensive, and avoid exaggerated facial reactions."
        )
        custom_idling_style_prompt = (
            "Listen quietly and carefully to your manager with a calm, composed, serious face. "
            "Keep your head still, steady eye contact, relaxed closed mouth, no smiling, and minimal facial movement while waiting to respond."
        )
        expressivity = 0.45
    else:
        preset_style = "distressed"
        speaking_cue = "concerned"
        idle_cue = "concerned"
        custom_style_prompt = (
            f"You are {persona_name} ({persona_role}) in a serious 1-on-1 performance discussion with your manager. "
            "Speak with a composed, sober, attentive expression without grinning."
        )
        custom_idling_style_prompt = (
            "Listen calmly and carefully to your manager with a steady, composed, neutral face. "
            "Keep head and eyebrows still, relaxed closed mouth, no smiling, waiting patiently before responding."
        )
        expressivity = 0.40

    return {
        "preset_style": preset_style,
        "speaking_cue": speaking_cue,
        "idle_cue": idle_cue,
        "custom_style_prompt": custom_style_prompt,
        "custom_idling_style_prompt": custom_idling_style_prompt,
        "expressivity": expressivity,
    }


EMOTION_PROFILES: Dict[ConversationEmotionState, EmotionVoiceProfile] = {
    ConversationEmotionState.DEFENSIVE_ANGRY: EmotionVoiceProfile(
        state=ConversationEmotionState.DEFENSIVE_ANGRY,
        audio_tags=("[frustrated, tense]", "[snapping, annoyed]", "[sighs heavily, frustrated]"),
        stability=0.25,
        similarity_boost=0.85,
        style=0.75,
        speed=1.07,
        use_speaker_boost=True,
    ),
    ConversationEmotionState.SKEPTICAL_RELUCTANT: EmotionVoiceProfile(
        state=ConversationEmotionState.SKEPTICAL_RELUCTANT,
        audio_tags=("[skeptical, guarded]", "[hesitant, tense]"),
        stability=0.38,
        similarity_boost=0.80,
        style=0.45,
        speed=1.00,
        use_speaker_boost=True,
    ),
    ConversationEmotionState.DE_ESCALATING_RELIEVED: EmotionVoiceProfile(
        state=ConversationEmotionState.DE_ESCALATING_RELIEVED,
        audio_tags=("[relieved sigh]", "[calmer, measured]"),
        stability=0.60,
        similarity_boost=0.76,
        style=0.25,
        speed=0.97,
        use_speaker_boost=True,
    ),
    ConversationEmotionState.COLLABORATIVE_PROFESSIONAL: EmotionVoiceProfile(
        state=ConversationEmotionState.COLLABORATIVE_PROFESSIONAL,
        audio_tags=("[warmly]", "[collaborative]"),
        stability=0.75,
        similarity_boost=0.75,
        style=0.10,
        speed=1.00,
        use_speaker_boost=True,
    ),
}

_TAG_PREFIX_RE = re.compile(r"^\s*(\[[^\]]+\]\s*)+")
_ANY_BRACKET_TAG_RE = re.compile(r"\[[^\]]+\]")


def supports_audio_tags(model_id: Optional[str]) -> bool:
    """Return True when the model parses Eleven v3/v4 inline bracketed Audio Tags natively."""
    m = (model_id or "").strip().lower()
    return any(tok in m for tok in ("v3", "v4", "eleven_v3", "eleven_v4"))


def normalize_emotion_state(
    emotional_state: Optional[str] = None,
    emotion_tag: Optional[str] = None,
    text: str = "",
) -> ConversationEmotionState:
    """
    Map coarse roleplay emotion tags or free-text persona states
    (e.g., 'Frustrated & Highly Defensive' -> DEFENSIVE_ANGRY)
    into one of the 4 canonical ConversationEmotionState values.
    """
    raw_state = (emotional_state or "").strip()
    upper_state = raw_state.upper().replace(" ", "_").replace("/", "_").replace("-", "_")
    for candidate in ConversationEmotionState:
        if upper_state == candidate.value:
            return candidate

    combined = f"{raw_state} {emotion_tag or ''} {text}".lower()

    if any(
        k in combined
        for k in (
            "angry",
            "highly defensive",
            "frustrated",
            "annoyed",
            "snapping",
            "tense",
            "unacceptable",
            "excuse me",
            "disengaging",
            "defensive & stressed",
            "stressed",
        )
    ):
        return ConversationEmotionState.DEFENSIVE_ANGRY

    if any(
        k in combined
        for k in (
            "skeptical",
            "reluctant",
            "hesitant",
            "defensive",
            "guarded",
            "pushing for",
            "stalled",
            "unclear",
            "venting",
            "deflect",
            "inquiring",
            "firm",
        )
    ):
        return ConversationEmotionState.SKEPTICAL_RELUCTANT

    if any(
        k in combined
        for k in (
            "de-escalat",
            "de_escalat",
            "relieved",
            "calmer",
            "calm",
            "cautious",
            "slightly",
            "reflective",
            "concerned",
            "overwhelmed",
            "seeking",
            "exploring",
        )
    ):
        return ConversationEmotionState.DE_ESCALATING_RELIEVED

    if any(
        k in combined
        for k in (
            "collaborat",
            "warm",
            "aligned",
            "partnering",
            "committed",
            "accountable",
            "receptive",
            "agreed",
            "constructive",
            "encouraging",
            "happy",
        )
    ):
        return ConversationEmotionState.COLLABORATIVE_PROFESSIONAL

    tag_lower = (emotion_tag or "").strip().lower()
    if tag_lower == "angry":
        return ConversationEmotionState.DEFENSIVE_ANGRY
    if tag_lower == "defensive":
        return ConversationEmotionState.SKEPTICAL_RELUCTANT
    if tag_lower == "concerned":
        return ConversationEmotionState.DE_ESCALATING_RELIEVED
    if tag_lower in ("happy", "encouraging"):
        return ConversationEmotionState.COLLABORATIVE_PROFESSIONAL
    # Keep unknown/neutral states serious and sober instead of defaulting to warm/happy
    return ConversationEmotionState.SKEPTICAL_RELUCTANT


def map_emotional_state(
    emotional_state: Optional[str] = None,
    emotion_tag: Optional[str] = None,
    text: str = "",
) -> EmotionVoiceProfile:
    """Return the EmotionVoiceProfile (audio_tags + stability/style/similarity_boost/speed) for a turn."""
    state = normalize_emotion_state(emotional_state=emotional_state, emotion_tag=emotion_tag, text=text)
    return EMOTION_PROFILES[state]


def select_audio_tag(
    profile: EmotionVoiceProfile,
    raw_text: str,
    turn_index: int = 0,
) -> str:
    """
    Choose the most natural audio tag from the profile based on phrasing cues
    and turn rotation so consecutive replies never sound robotic.
    """
    lower = (raw_text or "").strip().lower()
    tags = profile.audio_tags

    if profile.state == ConversationEmotionState.DEFENSIVE_ANGRY:
        if any(lower.startswith(w) for w in ("look,", "honestly", "i've been", "i have been")):
            return "[sighs, annoyed]"
        if "!" in lower or any(w in lower for w in ("why are you", "wait", "stop", "enough")):
            return "[snapping]" if turn_index % 2 == 0 else "[tense]"
    elif profile.state == ConversationEmotionState.SKEPTICAL_RELUCTANT:
        if "?" in lower or any(w in lower for w in ("did anyone", "are you", "not sure", "gossip")):
            return "[skeptical]"
        if any(lower.startswith(w) for w in ("well,", "i guess", "maybe", "to be honest")):
            return "[hesitant]"
    elif profile.state == ConversationEmotionState.DE_ESCALATING_RELIEVED:
        if any(w in lower for w in ("thank", "appreciate", "fair point", "glad", "makes sense")):
            return "[relieved sigh]"
        return "[calmer]"
    elif profile.state == ConversationEmotionState.COLLABORATIVE_PROFESSIONAL:
        if any(w in lower for w in ("let's", "together", "protocol", "commit", "plan", "agree")):
            return "[collaborative]"
        return "[warmly]"

    return tags[turn_index % len(tags)]


def strip_audio_tags(text: str) -> str:
    """Remove bracketed Eleven v3/v4 audio tags when targeting v2/Flash models."""
    cleaned = _ANY_BRACKET_TAG_RE.sub("", text or "")
    return re.sub(r"\s{2,}", " ", cleaned).strip()


# 2. Prompt Prefix Injector & Payload Formatter
def inject_audio_tags(
    raw_text: str,
    emotional_state: Optional[str] = None,
    emotion_tag: Optional[str] = None,
    turn_index: int = 0,
    model_id: Optional[str] = None,
    force_audio_tags: Optional[bool] = None,
) -> Dict[str, Any]:
    """
    Takes raw LLM response text and the current emotional state, selects a natural
    inline audio tag, avoids duplicating existing tags, and prepares both the
    tagged v3/v4 string and clean v2/Flash string.
    """
    text = (raw_text or "").strip()
    if not text:
        raise ValueError("Cannot format empty response text for TTS.")

    profile = map_emotional_state(emotional_state=emotional_state, emotion_tag=emotion_tag, text=text)

    # Preserve an intentional LLM-generated opening tag if already present; else inject naturally
    existing_match = _TAG_PREFIX_RE.match(text)
    if existing_match:
        chosen_tag = existing_match.group(1).strip()
        body_text = text[existing_match.end() :].strip()
    else:
        chosen_tag = select_audio_tag(profile=profile, raw_text=text, turn_index=turn_index)
        body_text = text

    # Avoid double-tagging: keep single natural opening cue, plus subtle mid-turn beat only for long shifts
    tagged_text = f"{chosen_tag} {body_text}".strip()
    clean_text = strip_audio_tags(body_text) or text

    resolved_model = (model_id or settings.elevenlabs_model_id or "eleven_multilingual_v2").strip()
    use_tags = supports_audio_tags(resolved_model) if force_audio_tags is None else bool(force_audio_tags)
    spoken_text = tagged_text if use_tags else clean_text

    return {
        "canonical_state": profile.state.value,
        "audio_tag": chosen_tag,
        "audio_tags_enabled": use_tags,
        "tagged_text": tagged_text,
        "clean_text": clean_text,
        "spoken_text": spoken_text,
        "model_id": resolved_model,
        "voice_settings": profile.to_voice_settings(resolved_model),
    }


def format_tts_payload(
    raw_text: str,
    emotional_state: Optional[str] = None,
    emotion_tag: Optional[str] = None,
    turn_index: int = 0,
    model_id: Optional[str] = None,
    force_audio_tags: Optional[bool] = None,
) -> Tuple[Dict[str, Any], Dict[str, Any]]:
    """
    Format the exact JSON body expected by ElevenLabs `/v1/text-to-speech/{voice_id}/stream`
    and return `(api_payload, telemetry_metadata)`.
    """
    injected = inject_audio_tags(
        raw_text=raw_text,
        emotional_state=emotional_state,
        emotion_tag=emotion_tag,
        turn_index=turn_index,
        model_id=model_id,
        force_audio_tags=force_audio_tags,
    )
    api_payload: Dict[str, Any] = {
        "text": injected["spoken_text"],
        "model_id": injected["model_id"],
        "voice_settings": injected["voice_settings"],
    }
    return api_payload, injected


# 3. ElevenLabs Streaming API Call Function
async def stream_elevenlabs_tts(
    raw_text: str,
    emotional_state: Optional[str] = None,
    emotion_tag: Optional[str] = None,
    voice_id: Optional[str] = None,
    model_id: Optional[str] = None,
    output_format: str = "mp3_44100_128",
    turn_index: int = 0,
    force_audio_tags: Optional[bool] = None,
    api_key: Optional[str] = None,
    chunk_size: int = 4096,
) -> AsyncIterator[bytes]:
    """
    Streams synthesized audio chunks from ElevenLabs `/v1/text-to-speech/{voice_id}/stream`
    using dynamic `voice_settings` (stability, similarity_boost, style, speed) and optional
    v3/v4 bracketed Audio Tags.
    """
    settings.reload_from_env()
    resolved_key = (api_key or settings.elevenlabs_api_key or "").strip()
    if not resolved_key:
        raise ValueError("ELEVENLABS_API_KEY is not configured in .env.")

    target_voice = (voice_id or settings.elevenlabs_voice_id or DEFAULT_FALLBACK_VOICE_ID).strip()
    api_payload, meta = format_tts_payload(
        raw_text=raw_text,
        emotional_state=emotional_state,
        emotion_tag=emotion_tag,
        turn_index=turn_index,
        model_id=model_id,
        force_audio_tags=force_audio_tags,
    )

    url = ELEVENLABS_STREAM_URL_TMPL.format(voice_id=target_voice)
    headers = {
        "xi-api-key": resolved_key,
        "Content-Type": "application/json",
        "Accept": "audio/mpeg" if output_format.startswith("mp3") else "application/octet-stream",
    }

    logger.debug(
        "ElevenLabs stream TTS: state=%s tag=%s model=%s settings=%s",
        meta["canonical_state"],
        meta["audio_tag"],
        meta["model_id"],
        meta["voice_settings"],
    )

    async with httpx.AsyncClient(timeout=45.0, verify=_SSL_CONTEXT) as client:
        async with client.stream(
            "POST",
            url,
            headers=headers,
            params={"output_format": output_format},
            json=api_payload,
        ) as resp:
            if resp.status_code >= 400:
                err_body = (await resp.aread()).decode("utf-8", errors="ignore")
                raise RuntimeError(f"ElevenLabs TTS stream error ({resp.status_code}): {err_body}")

            async for chunk in resp.aiter_bytes(chunk_size=chunk_size):
                if chunk:
                    yield chunk


async def synthesize_elevenlabs_expressive(
    raw_text: str,
    emotional_state: Optional[str] = None,
    emotion_tag: Optional[str] = None,
    voice_id: Optional[str] = None,
    model_id: Optional[str] = None,
    output_format: str = "mp3_44100_128",
    turn_index: int = 0,
    force_audio_tags: Optional[bool] = None,
    api_key: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Collects all chunks from `stream_elevenlabs_tts` and returns audio bytes alongside
    the applied voice_settings, canonical state, and audio tag telemetry.
    """
    t0 = time.perf_counter()
    _, meta = format_tts_payload(
        raw_text=raw_text,
        emotional_state=emotional_state,
        emotion_tag=emotion_tag,
        turn_index=turn_index,
        model_id=model_id,
        force_audio_tags=force_audio_tags,
    )

    chunks = []
    async for chunk in stream_elevenlabs_tts(
        raw_text=raw_text,
        emotional_state=emotional_state,
        emotion_tag=emotion_tag,
        voice_id=voice_id,
        model_id=model_id,
        output_format=output_format,
        turn_index=turn_index,
        force_audio_tags=force_audio_tags,
        api_key=api_key,
    ):
        chunks.append(chunk)

    return {
        "audio_bytes": b"".join(chunks),
        "latency_ms": int((time.perf_counter() - t0) * 1000),
        **meta,
    }
