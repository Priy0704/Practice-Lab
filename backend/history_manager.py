"""
History Manager for AI Practice Lab
Persists completed practice sessions (transcript, evaluation report, metadata)
to local JSON storage so learners can review past conversations and feedback anytime.
"""

import json
import os
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import List, Dict, Any, Optional

DATA_DIR = Path(__file__).resolve().parent.parent / "data"
HISTORY_FILE = DATA_DIR / "practice_history.json"


def _ensure_storage():
    """Ensures data directory and history file exist."""
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    if not HISTORY_FILE.exists():
        with open(HISTORY_FILE, "w", encoding="utf-8") as f:
            json.dump([], f, indent=2)


def _load_all_records() -> List[Dict[str, Any]]:
    """Loads all session records from disk."""
    _ensure_storage()
    try:
        with open(HISTORY_FILE, "r", encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return []


def _save_all_records(records: List[Dict[str, Any]]):
    """Saves records back to disk atomically."""
    _ensure_storage()
    temp_file = HISTORY_FILE.with_suffix(".tmp")
    with open(temp_file, "w", encoding="utf-8") as f:
        json.dump(records, f, indent=2, ensure_ascii=False)
    temp_file.replace(HISTORY_FILE)


def save_session(session_data: Dict[str, Any]) -> Dict[str, Any]:
    """
    Saves a completed practice session.
    Generates unique session ID and timestamp if not present.
    """
    records = _load_all_records()
    now_iso = datetime.now(timezone.utc).isoformat()

    session_id = session_data.get("id") or f"sess_{int(datetime.now().timestamp())}_{uuid.uuid4().hex[:6]}"

    comm_score = session_data.get("overall_communication_score")
    if comm_score is None:
        comm_score = (session_data.get("evaluation_result") or {}).get("communication_report", {}).get("overall_communication_score")

    record = {
        "id": session_id,
        "learner_id": session_data.get("learner_id", ""),
        "learner_email": session_data.get("learner_email", ""),
        "learner_name": session_data.get("learner_name", "Manager"),
        "scenario_id": session_data.get("scenario_id", ""),
        "scenario_title": session_data.get("scenario_title", ""),
        "skill_name": session_data.get("skill_name", ""),
        "persona_name": session_data.get("persona_name", "Employee"),
        "capture_mode": session_data.get("capture_mode", "transcript_only"),
        "started_at": session_data.get("started_at", now_iso),
        "completed_at": session_data.get("completed_at", now_iso),
        "duration_seconds": session_data.get("duration_seconds", 0),
        "turn_count": session_data.get("turn_count", len(session_data.get("transcript", []))),
        "overall_score_out_of_5": session_data.get("overall_score_out_of_5", 0.0),
        "overall_percentage": session_data.get("overall_percentage", 0.0),
        "overall_communication_score": comm_score,
        "overall_rating": session_data.get("overall_rating", "Completed"),
        "scenario_detail": session_data.get("scenario_detail"),
        "transcript": session_data.get("transcript", []),
        "evaluation_result": session_data.get("evaluation_result", {}),
    }

    # Prepend new session so latest appears first
    records.insert(0, record)
    _save_all_records(records)
    return record


def list_sessions(learner_email: Optional[str] = None) -> List[Dict[str, Any]]:
    """
    Lists saved practice sessions, optionally filtered by learner email.
    Omits full transcript and raw details in summary list for performance.
    """
    records = _load_all_records()
    if learner_email:
        records = [r for r in records if r.get("learner_email", "").lower() == learner_email.lower()]

    summaries = []
    for r in records:
        summaries.append({
            "id": r["id"],
            "learner_id": r.get("learner_id"),
            "learner_email": r.get("learner_email"),
            "learner_name": r.get("learner_name"),
            "scenario_id": r.get("scenario_id"),
            "scenario_title": r.get("scenario_title"),
            "skill_name": r.get("skill_name"),
            "persona_name": r.get("persona_name"),
            "capture_mode": r.get("capture_mode"),
            "started_at": r.get("started_at"),
            "completed_at": r.get("completed_at"),
            "duration_seconds": r.get("duration_seconds"),
            "turn_count": r.get("turn_count"),
            "overall_score_out_of_5": r.get("overall_score_out_of_5"),
            "overall_percentage": r.get("overall_percentage"),
            "overall_communication_score": r.get("overall_communication_score") or (r.get("evaluation_result") or {}).get("communication_report", {}).get("overall_communication_score"),
            "overall_rating": r.get("overall_rating"),
        })
    return summaries


def get_session(session_id: str) -> Optional[Dict[str, Any]]:
    """Retrieves full details of a saved session by ID."""
    records = _load_all_records()
    for r in records:
        if r["id"] == session_id:
            return r
    return None


def delete_session(session_id: str) -> bool:
    """Deletes a session record by ID."""
    records = _load_all_records()
    initial_len = len(records)
    records = [r for r in records if r["id"] != session_id]
    if len(records) < initial_len:
        _save_all_records(records)
        return True
    return False

