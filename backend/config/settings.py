import os
import ssl
from pathlib import Path
from pydantic import BaseModel

# Inject OS certificate store (fixes corporate proxy / self-signed root CA TLS errors)
try:
    import truststore
    truststore.inject_into_ssl()
except ImportError:
    pass

# Base directory
BASE_DIR = Path(__file__).resolve().parent.parent.parent

# Load local .env if present
env_path = BASE_DIR / ".env"
if env_path.exists():
    with open(env_path, "r", encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                k, v = line.split("=", 1)
                os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))


class AppSettings(BaseModel):
    app_name: str = "AI Practice Lab"
    version: str = "1.0.0"
    gemini_api_key: str = os.getenv("GEMINI_API_KEY", "")
    gemini_roleplay_model: str = os.getenv("GEMINI_ROLEPLAY_MODEL", "gemini-3.5-flash-lite")
    gemini_evaluation_model: str = os.getenv("GEMINI_EVALUATION_MODEL", "gemini-3-flash-preview")
    # If no API key is provided, default to demo/mock mode
    demo_mode: bool = os.getenv("DEMO_MODE", "false").lower() in ("true", "1") or not os.getenv("GEMINI_API_KEY", "")

    # Avatar / Voice Provider ("anam", "elevenlabs", or "off" for Text Only)
    avatar_provider: str = os.getenv("AVATAR_PROVIDER", "off")

    # Anam.ai Cara 4 Real-Time Avatar
    anam_api_key: str = os.getenv("ANAM_API_KEY", "")
    anam_persona_id: str = os.getenv("ANAM_PERSONA_ID", "")
    anam_avatar_id: str = os.getenv("ANAM_AVATAR_ID", "")
    anam_avatar_model: str = os.getenv("ANAM_AVATAR_MODEL", "cara-4.1-express")

    # ElevenLabs Text-to-Speech & Conversational AI Agent
    elevenlabs_api_key: str = os.getenv("ELEVENLABS_API_KEY", "")
    elevenlabs_agent_id: str = os.getenv("ELEVENLABS_AGENT_ID", "")
    elevenlabs_voice_id: str = os.getenv("ELEVENLABS_VOICE_ID", "")
    elevenlabs_model_id: str = os.getenv("ELEVENLABS_MODEL_ID", "eleven_turbo_v2_5")

    def is_gemini_active(self) -> bool:
        return bool(self.gemini_api_key and not self.demo_mode)

    def configured_avatar_providers(self) -> dict:
        return {
            "off": True,
            "elevenlabs": bool(self.elevenlabs_api_key),
            "anam": bool(self.anam_api_key),
        }

    def reload_from_env(self) -> None:
        """Reload API keys and runtime defaults directly from .env (single source of truth for secrets)."""
        if not env_path.exists():
            return
        parsed: dict[str, str] = {}
        with open(env_path, "r", encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                if line and not line.startswith("#") and "=" in line:
                    k, v = line.split("=", 1)
                    parsed[k.strip()] = v.strip().strip('"').strip("'")

        for k, v in parsed.items():
            os.environ[k] = v

        self.gemini_api_key = parsed.get("GEMINI_API_KEY", os.getenv("GEMINI_API_KEY", ""))
        self.gemini_roleplay_model = parsed.get("GEMINI_ROLEPLAY_MODEL", self.gemini_roleplay_model)
        self.gemini_evaluation_model = parsed.get("GEMINI_EVALUATION_MODEL", self.gemini_evaluation_model)
        demo_flag = parsed.get("DEMO_MODE", "false").lower() in ("true", "1")
        self.demo_mode = demo_flag or not bool(self.gemini_api_key)

        self.avatar_provider = parsed.get("AVATAR_PROVIDER", self.avatar_provider)
        self.anam_api_key = parsed.get("ANAM_API_KEY", os.getenv("ANAM_API_KEY", ""))
        self.anam_persona_id = parsed.get("ANAM_PERSONA_ID", self.anam_persona_id)
        self.anam_avatar_id = parsed.get("ANAM_AVATAR_ID", self.anam_avatar_id)
        self.anam_avatar_model = parsed.get("ANAM_AVATAR_MODEL", self.anam_avatar_model)
        self.elevenlabs_api_key = parsed.get("ELEVENLABS_API_KEY", "")
        self.elevenlabs_agent_id = parsed.get("ELEVENLABS_AGENT_ID", self.elevenlabs_agent_id)
        self.elevenlabs_voice_id = parsed.get("ELEVENLABS_VOICE_ID", self.elevenlabs_voice_id)
        self.elevenlabs_model_id = parsed.get("ELEVENLABS_MODEL_ID", self.elevenlabs_model_id)

    def save_to_env(self) -> None:
        """Persist non-secret runtime settings to .env while keeping API keys sourced strictly from .env."""
        current_env: dict[str, str] = {}
        if env_path.exists():
            with open(env_path, "r", encoding="utf-8") as f:
                for line in f:
                    line = line.strip()
                    if line and not line.startswith("#") and "=" in line:
                        k, v = line.split("=", 1)
                        current_env[k.strip()] = v.strip().strip('"').strip("'")

        env_values = {
            "GEMINI_API_KEY": current_env.get("GEMINI_API_KEY", self.gemini_api_key),
            "GEMINI_ROLEPLAY_MODEL": self.gemini_roleplay_model,
            "GEMINI_EVALUATION_MODEL": self.gemini_evaluation_model,
            "DEMO_MODE": "true" if self.demo_mode else "false",
            "AVATAR_PROVIDER": self.avatar_provider,
            "ANAM_API_KEY": current_env.get("ANAM_API_KEY", self.anam_api_key),
            "ANAM_PERSONA_ID": self.anam_persona_id,
            "ANAM_AVATAR_ID": self.anam_avatar_id,
            "ANAM_AVATAR_MODEL": self.anam_avatar_model,
            "ELEVENLABS_API_KEY": current_env.get("ELEVENLABS_API_KEY", self.elevenlabs_api_key),
            "ELEVENLABS_AGENT_ID": self.elevenlabs_agent_id,
            "ELEVENLABS_VOICE_ID": self.elevenlabs_voice_id,
            "ELEVENLABS_MODEL_ID": self.elevenlabs_model_id,
        }
        # Preserve any legacy keys present in .env cleanly
        for k, v in current_env.items():
            if k not in env_values:
                env_values[k] = v
        lines = [
            "# AI Practice Lab Configuration (auto-synced with UI Settings)",
            "",
        ]
        for k, v in env_values.items():
            lines.append(f"{k}={v}")
        with open(env_path, "w", encoding="utf-8") as f:
            f.write("\n".join(lines) + "\n")


settings = AppSettings()
