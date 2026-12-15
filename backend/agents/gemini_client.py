"""
Gemini Client Wrapper for AI Practice Lab
Provides direct integration with Google Gemini API using google.genai / google.generativeai,
with graceful fallback and configuration handling.
"""

import os
import json
import base64
import logging
from typing import List, Dict, Any, Optional
from backend.config.settings import settings

logger = logging.getLogger("gemini_client")

# Attempt imports
_genai_client = None
_legacy_genai = None

try:
    from google import genai
    from google.genai import types
    _genai_available = True
except ImportError:
    _genai_available = False

try:
    import google.generativeai as legacy_genai
    _legacy_available = True
except ImportError:
    _legacy_available = False


def get_genai_client():
    global _genai_client
    if not settings.gemini_api_key:
        return None
    if _genai_available:
        try:
            return genai.Client(api_key=settings.gemini_api_key)
        except Exception as e:
            logger.warning(f"Failed to initialize google.genai Client: {e}")
    return None


async def call_gemini(
    model: str,
    system_instruction: str,
    messages: List[Dict[str, str]],
    temperature: float = 0.7,
    json_mode: bool = False,
    thinking_budget: Optional[int] = None,
) -> Dict[str, Any]:
    """
    Call Gemini model with system instruction and chat messages.
    Returns: {"text": str, "mode": "gemini", "model": str} or raises error.
    """
    api_key = settings.gemini_api_key
    if not api_key:
        raise ValueError("GEMINI_API_KEY is not configured")

    # Format history
    # 1. Try google.genai (Modern SDK)
    if _genai_available:
        try:
            client = genai.Client(api_key=api_key)
            contents = []
            for m in messages:
                role = "user" if m.get("role") in ("user", "manager") else "model"
                contents.append(
                    types.Content(
                        role=role,
                        parts=[types.Part.from_text(text=m.get("content", ""))]
                    )
                )

            config = types.GenerateContentConfig(
                system_instruction=system_instruction,
                temperature=temperature,
            )
            if json_mode:
                config.response_mime_type = "application/json"
            if thinking_budget is not None:
                try:
                    config.thinking_config = types.ThinkingConfig(thinking_budget=thinking_budget)
                except Exception:
                    pass

            try:
                response = client.models.generate_content(
                    model=model,
                    contents=contents,
                    config=config,
                )
            except Exception as inner_exc:
                err_lower = str(inner_exc).lower()
                if thinking_budget is not None and (
                    "thinking" in err_lower or "invalid_argument" in err_lower or "invalid argument" in err_lower
                ):
                    config.thinking_config = None
                    response = client.models.generate_content(
                        model=model,
                        contents=contents,
                        config=config,
                    )
                else:
                    raise inner_exc
            return {
                "text": response.text,
                "mode": "gemini",
                "model": model,
            }
        except Exception as e:
            logger.error(f"Error calling modern google.genai: {e}")
            # fall through to legacy if available

    # 2. Try google.generativeai (Legacy SDK)
    if _legacy_available:
        try:
            legacy_genai.configure(api_key=api_key)
            gen_model = legacy_genai.GenerativeModel(
                model_name=model,
                system_instruction=system_instruction
            )
            history = []
            for m in messages[:-1]:
                role = "user" if m.get("role") in ("user", "manager") else "model"
                history.append({"role": role, "parts": [m.get("content", "")]})

            last_msg = messages[-1].get("content", "") if messages else ""
            chat = gen_model.start_chat(history=history)
            gen_config = {"temperature": temperature}
            if json_mode:
                gen_config["response_mime_type"] = "application/json"

            resp = chat.send_message(last_msg, generation_config=gen_config)
            return {
                "text": resp.text,
                "mode": "gemini",
                "model": model,
            }
        except Exception as e:
            logger.error(f"Error calling legacy google.generativeai: {e}")
            raise e

    raise RuntimeError("No Google Gemini SDK available in Python environment")


async def transcribe_audio_base64(audio_base64: str, mime_type: str = "audio/webm") -> str:
    """
    Transcribes recorded learner voice audio using Gemini multimodal Flash model.
    Acts as a universal fallback when browser SpeechRecognition is unavailable or blocked.
    """
    api_key = settings.gemini_api_key
    if not api_key:
        raise ValueError("GEMINI_API_KEY is required for server-side audio transcription fallback.")

    raw_bytes = base64.b64decode(audio_base64)
    clean_mime = mime_type.split(";")[0].strip() or "audio/webm"
    prompt = (
        "Transcribe the spoken audio accurately verbatim as plain text. "
        "Return ONLY the spoken words without timestamps, speaker labels, or commentary."
    )

    if _genai_available:
        client = genai.Client(api_key=api_key)
        response = client.models.generate_content(
            model=settings.gemini_roleplay_model or "gemini-3.5-flash-lite",
            contents=[
                types.Part.from_bytes(data=raw_bytes, mime_type=clean_mime),
                types.Part.from_text(text=prompt),
            ],
            config=types.GenerateContentConfig(temperature=0.0),
        )
        return (response.text or "").strip()

    if _legacy_available:
        legacy_genai.configure(api_key=api_key)
        gen_model = legacy_genai.GenerativeModel(model_name=settings.gemini_roleplay_model or "gemini-2.5-flash")
        resp = gen_model.generate_content([
            {"mime_type": clean_mime, "data": raw_bytes},
            prompt,
        ])
        return (resp.text or "").strip()

    raise RuntimeError("No Google Gemini SDK available for audio transcription.")


async def call_gemini_multimodal(
    model: str,
    system_instruction: str,
    prompt_text: str,
    jpeg_b64_list: Optional[List[str]] = None,
    temperature: float = 0.2,
    json_mode: bool = True,
    thinking_budget: Optional[int] = 0,
) -> Dict[str, Any]:
    """
    Call Gemini with structured JSON analysis text plus up to 4 sampled JPEG keyframes
    from selected coaching clips (never sending raw full-length video).
    """
    api_key = settings.gemini_api_key
    if not api_key:
        raise ValueError("GEMINI_API_KEY is not configured")

    frames = (jpeg_b64_list or [])[:4]

    if _genai_available:
        client = genai.Client(api_key=api_key)
        parts = [types.Part.from_text(text=prompt_text)]
        for idx, b64 in enumerate(frames):
            if not b64:
                continue
            parts.append(types.Part.from_text(text=f"[Selected Key Clip Frame {idx + 1}]"))
            parts.append(types.Part.from_bytes(data=base64.b64decode(b64), mime_type="image/jpeg"))

        config = types.GenerateContentConfig(
            system_instruction=system_instruction,
            temperature=temperature,
        )
        if json_mode:
            config.response_mime_type = "application/json"
        if thinking_budget is not None:
            try:
                config.thinking_config = types.ThinkingConfig(thinking_budget=thinking_budget)
            except Exception:
                pass

        try:
            response = client.models.generate_content(
                model=model,
                contents=[types.Content(role="user", parts=parts)],
                config=config,
            )
        except Exception as inner_exc:
            err_lower = str(inner_exc).lower()
            if thinking_budget is not None and (
                "thinking" in err_lower or "invalid_argument" in err_lower or "invalid argument" in err_lower
            ):
                config.thinking_config = None
                response = client.models.generate_content(
                    model=model,
                    contents=[types.Content(role="user", parts=parts)],
                    config=config,
                )
            else:
                raise inner_exc
        return {
            "text": response.text,
            "mode": "gemini",
            "model": model,
        }

    if _legacy_available:
        legacy_genai.configure(api_key=api_key)
        gen_model = legacy_genai.GenerativeModel(model_name=model, system_instruction=system_instruction)
        content_items: List[Any] = [prompt_text]
        for b64 in frames:
            if b64:
                content_items.append({"mime_type": "image/jpeg", "data": base64.b64decode(b64)})
        gen_config: Dict[str, Any] = {"temperature": temperature}
        if json_mode:
            gen_config["response_mime_type"] = "application/json"
        resp = gen_model.generate_content(content_items, generation_config=gen_config)
        return {"text": resp.text, "mode": "gemini", "model": model}

    raise RuntimeError("No Google Gemini SDK available in Python environment")


