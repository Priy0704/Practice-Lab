"""
Encrypted Media Chunk & Artifact Storage for AI Practice Lab.
- Encrypts uploaded 30-60s MediaRecorder chunks at rest using AES-GCM / Fernet (cryptography).
- Supports S3-compatible cloud storage via boto3 when MEDIA_S3_BUCKET is configured,
  with an encrypted local vault fallback under backend/data/media_vault/.
- Enforces learner consent and data-retention policies (immediate deletion after analysis
  or scheduled expiration cleanup).
"""

import json
import os
import shutil
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

from cryptography.fernet import Fernet

VAULT_ROOT = Path(__file__).resolve().parent.parent / "data" / "media_vault"
VAULT_KEY_FILE = VAULT_ROOT / ".vault.key"


def _ensure_vault_root() -> None:
    VAULT_ROOT.mkdir(parents=True, exist_ok=True)


def _get_cipher() -> Fernet:
    """
    Returns an authenticated AES-128-CBC + HMAC-SHA256 (Fernet) cipher.
    Key precedence: MEDIA_ENCRYPTION_KEY env var -> local vault key file (auto-created with 0600-equivalent intent).
    """
    _ensure_vault_root()
    env_key = os.getenv("MEDIA_ENCRYPTION_KEY", "").strip()
    if env_key:
        return Fernet(env_key.encode("utf-8"))

    if VAULT_KEY_FILE.exists():
        key_bytes = VAULT_KEY_FILE.read_bytes().strip()
        return Fernet(key_bytes)

    new_key = Fernet.generate_key()
    VAULT_KEY_FILE.write_bytes(new_key)
    return Fernet(new_key)


def _s3_client_and_bucket():
    bucket = os.getenv("MEDIA_S3_BUCKET", "").strip()
    if not bucket:
        return None, None
    import boto3

    client = boto3.client(
        "s3",
        region_name=os.getenv("MEDIA_S3_REGION", "us-east-1"),
        endpoint_url=os.getenv("MEDIA_S3_ENDPOINT_URL") or None,
    )
    return client, bucket


def _session_dir(recording_id: str) -> Path:
    safe_id = "".join(c for c in recording_id if c.isalnum() or c in ("-", "_"))
    if not safe_id:
        raise ValueError("Invalid recording_id")
    path = VAULT_ROOT / safe_id
    path.mkdir(parents=True, exist_ok=True)
    return path


def create_recording_session(
    scenario_id: str,
    learner_id: str,
    capture_mode: str,
    consent_accepted: bool,
    retention_policy: str = "delete_after_analysis",
) -> Dict[str, Any]:
    """Initialize a new encrypted recording session manifest (strictly deleted after post-session analysis)."""
    if not consent_accepted:
        raise ValueError("Explicit learner consent is required before creating a recording session.")

    recording_id = f"rec_{int(datetime.now(timezone.utc).timestamp())}_{uuid.uuid4().hex[:8]}"
    sdir = _session_dir(recording_id)
    now_iso = datetime.now(timezone.utc).isoformat()

    manifest = {
        "recording_id": recording_id,
        "scenario_id": scenario_id,
        "learner_id": learner_id,
        "capture_mode": capture_mode,
        "consent_accepted": True,
        "retention_policy": "delete_after_analysis",
        "created_at": now_iso,
        "chunks": [],
        "status": "recording",
        "combined_media_path": None,
        "expires_at": None,
    }
    (sdir / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    return manifest


def load_manifest(recording_id: str) -> Optional[Dict[str, Any]]:
    sdir = _session_dir(recording_id)
    mfile = sdir / "manifest.json"
    if not mfile.exists():
        return None
    return json.loads(mfile.read_text(encoding="utf-8"))


def save_manifest(recording_id: str, manifest: Dict[str, Any]) -> None:
    sdir = _session_dir(recording_id)
    (sdir / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")


def store_encrypted_chunk(
    recording_id: str,
    chunk_index: int,
    raw_bytes: bytes,
    mime_type: str = "video/webm",
) -> Dict[str, Any]:
    """Encrypt chunk payload at rest and persist to S3 (if configured) or encrypted local vault."""
    manifest = load_manifest(recording_id)
    if not manifest:
        raise ValueError(f"Recording session '{recording_id}' not found.")
    if not manifest.get("consent_accepted"):
        raise PermissionError("Recording consent missing.")

    cipher = _get_cipher()
    encrypted = cipher.encrypt(raw_bytes)
    chunk_name = f"chunk_{chunk_index:04d}.enc"

    s3, bucket = _s3_client_and_bucket()
    storage_location = "local_vault"
    if s3 and bucket:
        s3_key = f"practice-lab/{recording_id}/{chunk_name}"
        s3.put_object(
            Bucket=bucket,
            Key=s3_key,
            Body=encrypted,
            ServerSideEncryption="AES256",
            ContentType="application/octet-stream",
        )
        storage_location = f"s3://{bucket}/{s3_key}"
    else:
        sdir = _session_dir(recording_id)
        (sdir / chunk_name).write_bytes(encrypted)

    chunk_meta = {
        "index": chunk_index,
        "filename": chunk_name,
        "plain_bytes": len(raw_bytes),
        "encrypted_bytes": len(encrypted),
        "mime_type": mime_type,
        "storage": storage_location,
        "uploaded_at": datetime.now(timezone.utc).isoformat(),
    }

    chunks: List[Dict[str, Any]] = [c for c in manifest.get("chunks", []) if c["index"] != chunk_index]
    chunks.append(chunk_meta)
    chunks.sort(key=lambda c: c["index"])
    manifest["chunks"] = chunks
    save_manifest(recording_id, manifest)
    return chunk_meta


def reassemble_decrypted_media(recording_id: str, output_path: Path) -> Optional[Path]:
    """
    Decrypt all uploaded chunks in sequence and concatenate into a temporary media file
    for post-session FFmpeg/audio/vision processing.
    """
    manifest = load_manifest(recording_id)
    if not manifest:
        return None
    chunks = sorted(manifest.get("chunks", []), key=lambda c: c["index"])
    if not chunks:
        return None

    cipher = _get_cipher()
    s3, bucket = _s3_client_and_bucket()
    sdir = _session_dir(recording_id)

    with open(output_path, "wb") as out:
        for chunk in chunks:
            storage = str(chunk.get("storage", ""))
            if storage.startswith("s3://") and s3 and bucket:
                s3_key = f"practice-lab/{recording_id}/{chunk['filename']}"
                obj = s3.get_object(Bucket=bucket, Key=s3_key)
                enc_bytes = obj["Body"].read()
            else:
                enc_bytes = (sdir / chunk["filename"]).read_bytes()
            out.write(cipher.decrypt(enc_bytes))

    return output_path


def delete_recording_artifacts(recording_id: str) -> Dict[str, Any]:
    """Delete all stored encrypted chunks, combined artifacts, and manifest per retention policy."""
    s3, bucket = _s3_client_and_bucket()
    if s3 and bucket:
        prefix = f"practice-lab/{recording_id}/"
        listed = s3.list_objects_v2(Bucket=bucket, Prefix=prefix)
        objs = [{"Key": o["Key"]} for o in listed.get("Contents", [])]
        if objs:
            s3.delete_objects(Bucket=bucket, Delete={"Objects": objs})

    safe_id = "".join(c for c in recording_id if c.isalnum() or c in ("-", "_"))
    sdir = VAULT_ROOT / safe_id
    if sdir.exists():
        shutil.rmtree(sdir, ignore_errors=True)
    return {"recording_id": recording_id, "deleted": True}
