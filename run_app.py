"""
AI Practice Lab - Unified Launcher
Runs the integrated FastAPI server serving both the backend API and the compiled React frontend.
Open http://localhost:8001 in your browser to start practicing.
"""

import os
import sys
import socket
import uvicorn
from pathlib import Path


def is_port_in_use(port: int, host: str = "0.0.0.0") -> bool:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        try:
            s.bind((host, port))
            return False
        except OSError:
            return True


def get_available_port(preferred: int = 8001, fallbacks: tuple = (8000, 8002, 8088)) -> int:
    env_port = os.environ.get("PORT")
    if env_port:
        return int(env_port)
    if not is_port_in_use(preferred):
        return preferred
    for fb in fallbacks:
        if not is_port_in_use(fb):
            return fb
    return preferred


if __name__ == "__main__":
    # Ensure current directory is in sys.path
    root_dir = Path(__file__).resolve().parent
    sys.path.insert(0, str(root_dir))

    port = get_available_port(preferred=8001, fallbacks=(8000, 8002, 8088))
    host = os.environ.get("HOST", "0.0.0.0")

    print("=" * 65)
    print("   AI PRACTICE LAB - Standalone Conversational Leadership POC")
    print(f"   Server running at: http://localhost:{port}")
    print(f"   API Documentation: http://localhost:{port}/docs")
    print("=" * 65)

    uvicorn.run("backend.main:app", host=host, port=port, reload=False)


