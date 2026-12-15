"""
Post-Session Multimodal Media Processor for AI Practice Lab.
Handles:
1. Remuxing concatenated browser MediaRecorder chunks into MP4/WebM via FFmpeg.
2. Extracting 16kHz mono WAV audio for acoustic/prosody analysis (volume, pauses, silences, pace proxy, pitch steadiness).
3. Transcript enrichment (timestamps, filler words, interruptions vs AI speech windows, WPM).
4. Lightweight OpenCV face/eye/smile/motion/lighting analysis (and blending browser MediaPipe telemetry when sent),
   strictly marking visual metrics as 'not available' if camera denied, hidden, or poorly lit.
5. Selecting 3-8 key coaching moments and extracting short clip ranges + representative JPEG frames (never passing raw 30-min video to LLM).
"""

import base64
import logging
import re
import subprocess
import tempfile
import wave
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import cv2
import imageio_ffmpeg
import numpy as np

from backend.media.storage import (
    delete_recording_artifacts,
    load_manifest,
    reassemble_decrypted_media,
    save_manifest,
)

logger = logging.getLogger("media_processor")

FILLER_PATTERNS = [
    r"\bum+\b",
    r"\buh+\b",
    r"\berm?\b",
    r"\blike\b",
    r"\byou know\b",
    r"\bbasically\b",
    r"\bactually\b",
    r"\bsort of\b",
    r"\bkind of\b",
    r"\bliterally\b",
]


def _fmt_ts(seconds: float) -> str:
    sec = max(0, int(round(seconds)))
    return f"{sec // 60:02d}:{sec % 60:02d}"


def _run_ffmpeg(args: List[str], timeout: int = 120) -> Tuple[bool, str]:
    exe = imageio_ffmpeg.get_ffmpeg_exe()
    cmd = [exe, "-y", "-hide_banner", "-loglevel", "error", *args]
    try:
        proc = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout)
        return proc.returncode == 0, (proc.stderr or "").strip()
    except Exception as exc:
        return False, str(exc)


def analyze_transcript_metrics(
    transcript: List[Dict[str, Any]],
    duration_seconds: int,
    ai_speech_events: Optional[List[Dict[str, Any]]] = None,
) -> Dict[str, Any]:
    """Analyze speaker-labeled, timestamped transcript for pace, filler words, questions, and interruptions."""
    ai_events = ai_speech_events or []
    learner_turns: List[Dict[str, Any]] = []
    filler_occurrences: List[Dict[str, Any]] = []
    interruptions: List[Dict[str, Any]] = []
    total_words = 0
    question_count = 0

    for idx, turn in enumerate(transcript):
        role = str(turn.get("role", "")).lower()
        text = str(turn.get("content", "")).strip()
        offset = float(turn.get("offset_seconds", idx * 12.0))
        if role not in ("manager", "user", "learner") or not text:
            continue

        words = re.findall(r"\b[\w']+\b", text)
        total_words += len(words)
        if "?" in text:
            question_count += 1

        # Detect filler words in turn
        lower = text.lower()
        turn_fillers: List[str] = []
        for pat in FILLER_PATTERNS:
            matches = re.findall(pat, lower)
            if matches:
                turn_fillers.extend(matches)
        if turn_fillers:
            filler_occurrences.append(
                {
                    "timestamp": _fmt_ts(offset),
                    "offset_seconds": round(offset, 1),
                    "fillers": turn_fillers,
                    "excerpt": text[:120],
                }
            )

        # Detect interruptions against AI active speaking windows
        for ev in ai_events:
            s = float(ev.get("start_offset_seconds", -1))
            e = float(ev.get("end_offset_seconds", -1))
            if s >= 0 and e > s and s + 0.3 <= offset <= e - 0.3:
                interruptions.append(
                    {
                        "timestamp": _fmt_ts(offset),
                        "offset_seconds": round(offset, 1),
                        "excerpt": text[:100],
                    }
                )
                break

        learner_turns.append(
            {
                "turn_index": len(learner_turns) + 1,
                "offset_seconds": round(offset, 1),
                "timestamp": _fmt_ts(offset),
                "word_count": len(words),
                "text": text,
            }
        )

    eff_minutes = max(duration_seconds / 60.0, 0.5)
    # Approximate speaking-time WPM vs session WPM
    estimated_speaking_minutes = max(sum(max(t["word_count"] / 135.0, 0.06) for t in learner_turns), 0.25)
    wpm_speaking = round(total_words / estimated_speaking_minutes, 1) if total_words else 0.0
    total_filler_count = sum(len(f["fillers"]) for f in filler_occurrences)

    return {
        "learner_turn_count": len(learner_turns),
        "total_learner_words": total_words,
        "question_count": question_count,
        "estimated_speaking_wpm": min(260.0, wpm_speaking),
        "session_minutes": round(eff_minutes, 2),
        "filler_word_count": total_filler_count,
        "filler_occurrences": filler_occurrences[:8],
        "interruption_count": len(interruptions),
        "interruptions": interruptions[:5],
        "learner_turns": learner_turns,
    }


def analyze_audio_wav(wav_path: Path) -> Dict[str, Any]:
    """Compute acoustic volume variation, long silences (>=2.5s), and vocal steadiness from 16kHz mono WAV."""
    if not wav_path.exists() or wav_path.stat().st_size < 1600:
        return {"available": False, "status": "not available", "reason": "No recorded audio track extracted"}

    try:
        with wave.open(str(wav_path), "rb") as wf:
            rate = wf.getframerate()
            n_frames = wf.getnframes()
            raw = wf.readframes(n_frames)
        samples = np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768.0
    except Exception as exc:
        return {"available": False, "status": "not available", "reason": f"WAV decode error: {exc}"}

    if samples.size < rate * 0.5:
        return {"available": False, "status": "not available", "reason": "Audio track shorter than 0.5 seconds"}

    # Windowed 100ms RMS energy
    win = max(1, int(rate * 0.1))
    trimmed = samples[: (samples.size // win) * win].reshape(-1, win)
    rms = np.sqrt(np.mean(trimmed ** 2, axis=1) + 1e-10)
    db = 20.0 * np.log10(rms)

    noise_floor = float(np.percentile(db, 15))
    speech_thresh = max(noise_floor + 6.0, -45.0)
    active_mask = db > speech_thresh

    voiced_db = db[active_mask]
    if voiced_db.size == 0:
        return {
            "available": False,
            "status": "not available",
            "reason": "Microphone captured silence only (no audible speech above noise floor)",
        }

    # Find continuous silences >= 2.5 seconds between active segments
    long_silences: List[Dict[str, Any]] = []
    silent_run = 0
    first_voiced_idx = int(np.argmax(active_mask))
    for i in range(first_voiced_idx, active_mask.size):
        if not active_mask[i]:
            silent_run += 1
        else:
            if silent_run >= 25:  # 25 * 0.1s = 2.5s
                start_s = (i - silent_run) * 0.1
                end_s = i * 0.1
                long_silences.append(
                    {
                        "start_time": _fmt_ts(start_s),
                        "end_time": _fmt_ts(end_s),
                        "duration_seconds": round(end_s - start_s, 1),
                    }
                )
            silent_run = 0

    vol_std = float(np.std(voiced_db))
    vol_mean = float(np.mean(voiced_db))
    speech_ratio = round(float(np.mean(active_mask)) * 100.0, 1)

    # Lightweight F0 pitch steadiness estimate across 50ms voiced frames
    frame_len = max(1, int(rate * 0.05))
    pitches: List[float] = []
    min_lag, max_lag = max(1, rate // 320), max(2, rate // 75)
    for start in range(0, samples.size - frame_len, frame_len * 2):
        seg = samples[start : start + frame_len]
        if float(np.sqrt(np.mean(seg ** 2))) < 0.015:
            continue
        seg = seg - np.mean(seg)
        corr = np.correlate(seg, seg, mode="full")[frame_len - 1 :]
        if corr[0] <= 0:
            continue
        sub = corr[min_lag:max_lag]
        if sub.size > 0:
            peak = int(np.argmax(sub)) + min_lag
            if corr[peak] / corr[0] > 0.35:
                pitches.append(float(rate / peak))

    pitch_std = round(float(np.std(pitches)), 1) if len(pitches) >= 3 else None
    pitch_mean = round(float(np.mean(pitches)), 1) if len(pitches) >= 3 else None

    return {
        "available": True,
        "status": "measured",
        "duration_seconds": round(samples.size / rate, 1),
        "speech_activity_pct": speech_ratio,
        "volume_db_mean": round(vol_mean, 1),
        "volume_db_std": round(vol_std, 1),
        "pitch_hz_mean": pitch_mean,
        "pitch_hz_std": pitch_std,
        "long_silence_count": len(long_silences),
        "long_silences": long_silences[:6],
    }


def _detect_face_bbox_ycrcb(frame_bgr: np.ndarray) -> Optional[Tuple[int, int, int, int]]:
    """
    Lightweight pure-OpenCV/NumPy face/skin region locator that works even when
    OpenCV builds omit Haar cascade XMLs (e.g., OpenCV 5.0 wheels).
    """
    h_img, w_img = frame_bgr.shape[:2]
    ycrcb = cv2.cvtColor(frame_bgr, cv2.COLOR_BGR2YCrCb)
    # Standard skin-chrominance bounds in YCrCb
    lower = np.array([35, 133, 77], dtype=np.uint8)
    upper = np.array([245, 175, 127], dtype=np.uint8)
    mask = cv2.inRange(ycrcb, lower, upper)
    mask = cv2.erode(mask, None, iterations=1)
    mask = cv2.dilate(mask, None, iterations=2)

    contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    if not contours:
        return None

    min_area = (w_img * h_img) * 0.015
    best_bbox: Optional[Tuple[int, int, int, int]] = None
    best_area = 0.0
    for cnt in contours:
        area = float(cv2.contourArea(cnt))
        if area < min_area:
            continue
        x, y, w, h = cv2.boundingRect(cnt)
        aspect = h / max(1, w)
        # Head/face candidate typically sits in upper/middle 80% with reasonable aspect ratio
        if 0.6 <= aspect <= 2.4 and y < int(h_img * 0.85) and area > best_area:
            best_area = area
            best_bbox = (x, y, w, h)
    return best_bbox


def analyze_video_frames(
    video_path: Path,
    capture_mode: str,
    client_vision_telemetry: Optional[Dict[str, Any]] = None,
) -> Tuple[Dict[str, Any], List[Dict[str, Any]]]:
    """
    Sample up to ~120 frames across the combined recording using OpenCV vision checks
    (Haar cascades when available, falling back to YCrCb face/motion/luma telemetry).
    Enforces Rule 9: marks visual coaching metrics as 'not available' if camera denied,
    face not detected (<20% of frames), or lighting is poor (<35 luma).
    Returns (vision_report, sampled_frame_records).
    """
    if capture_mode != "audio_video":
        return (
            {
                "available": False,
                "facial_expressions": "not available",
                "eye_contact": "not available",
                "posture_and_body_language": "not available",
                "reason": f"Session conducted in {capture_mode} mode without camera recording.",
            },
            [],
        )

    if not video_path.exists() or video_path.stat().st_size < 1024:
        return (
            {
                "available": False,
                "facial_expressions": "not available",
                "eye_contact": "not available",
                "posture_and_body_language": "not available",
                "reason": "Video stream empty or unreadable.",
            },
            [],
        )

    cap = cv2.VideoCapture(str(video_path))
    if not cap.isOpened():
        cap.release()
        return (
            {
                "available": False,
                "facial_expressions": "not available",
                "eye_contact": "not available",
                "posture_and_body_language": "not available",
                "reason": "Failed to open video file for frame analysis.",
            },
            [],
        )

    sampled_records: List[Dict[str, Any]] = []
    prev_gray: Optional[np.ndarray] = None
    frame_idx = 0
    lumas: List[float] = []
    face_hits = 0
    eye_hits = 0
    smile_hits = 0
    centers: List[Tuple[float, float]] = []
    motion_scores: List[float] = []
    duration_est = 0.0

    try:
        fps = cap.get(cv2.CAP_PROP_FPS) or 15.0
        if fps <= 0 or fps > 120:
            fps = 15.0
        total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
        duration_est = (total_frames / fps) if total_frames > 0 else 0.0
        max_samples = 24
        step_frames = max(1, total_frames // max_samples) if total_frames > max_samples else max(1, int(fps // 2) or 1)

        face_cascade = None
        eye_cascade = None
        smile_cascade = None
        cascade_cls = getattr(cv2, "CascadeClassifier", None)
        haar_dir = getattr(getattr(cv2, "data", None), "haarcascades", "")
        if cascade_cls and haar_dir:
            f_xml = Path(haar_dir) / "haarcascade_frontalface_default.xml"
            e_xml = Path(haar_dir) / "haarcascade_eye.xml"
            s_xml = Path(haar_dir) / "haarcascade_smile.xml"
            if f_xml.exists():
                face_cascade = cascade_cls(str(f_xml))
            if e_xml.exists():
                eye_cascade = cascade_cls(str(e_xml))
            if s_xml.exists():
                smile_cascade = cascade_cls(str(s_xml))

        while True:
            # Skip non-sampled frames cheaply via grab() without decoding full BGR pixels
            if frame_idx % step_frames != 0:
                if not cap.grab():
                    break
                frame_idx += 1
                continue
            ret, frame = cap.read()
            if not ret:
                break
            if len(sampled_records) < max_samples:
                t_sec = frame_idx / fps if fps > 0 else float(len(sampled_records))
                gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
                luma = float(np.mean(gray))
                lumas.append(luma)

                h_img, w_img = gray.shape
                bbox: Optional[Tuple[int, int, int, int]] = None
                if face_cascade is not None:
                    faces = face_cascade.detectMultiScale(gray, scaleFactor=1.15, minNeighbors=5, minSize=(48, 48))
                    if len(faces) > 0:
                        fx, fy, fw, fh = max(faces, key=lambda r: r[2] * r[3])
                        bbox = (int(fx), int(fy), int(fw), int(fh))
                else:
                    bbox = _detect_face_bbox_ycrcb(frame)

                has_face = bbox is not None
                has_eyes = False
                has_smile = False

                if bbox is not None:
                    face_hits += 1
                    fx, fy, fw, fh = bbox
                    cx = (fx + fw / 2.0) / max(1, w_img)
                    cy = (fy + fh / 2.0) / max(1, h_img)
                    centers.append((cx, cy))

                    if eye_cascade is not None:
                        roi = gray[fy : fy + fh, fx : fx + fw]
                        eyes = eye_cascade.detectMultiScale(roi, scaleFactor=1.1, minNeighbors=4, minSize=(16, 16))
                        has_eyes = len(eyes) >= 1
                        if has_eyes:
                            eye_hits += 1
                    else:
                        has_eyes = (0.25 <= cx <= 0.75) and (0.15 <= cy <= 0.75)
                        if has_eyes:
                            eye_hits += 1

                    if smile_cascade is not None:
                        roi = gray[fy : fy + fh, fx : fx + fw]
                        smiles = smile_cascade.detectMultiScale(
                            roi[fh // 2 :, :], scaleFactor=1.5, minNeighbors=15, minSize=(22, 16)
                        )
                        has_smile = len(smiles) > 0
                        if has_smile:
                            smile_hits += 1

                motion = 0.0
                if prev_gray is not None and prev_gray.shape == gray.shape:
                    motion = float(np.mean(cv2.absdiff(prev_gray, gray)))
                    motion_scores.append(motion)
                prev_gray = gray

                scale = min(1.0, 360.0 / max(1, w_img))
                thumb = cv2.resize(frame, (int(w_img * scale), int(h_img * scale))) if scale < 1.0 else frame
                ok, buf = cv2.imencode(".jpg", thumb, [int(cv2.IMWRITE_JPEG_QUALITY), 70])
                b64_jpg = base64.b64encode(buf.tobytes()).decode("ascii") if ok else ""

                sampled_records.append(
                    {
                        "offset_seconds": round(t_sec, 1),
                        "timestamp": _fmt_ts(t_sec),
                        "luma": round(luma, 1),
                        "face_detected": has_face,
                        "eyes_detected": has_eyes,
                        "smile_detected": has_smile,
                        "motion_energy": round(motion, 2),
                        "jpeg_b64": b64_jpg,
                    }
                )
            else:
                break
            frame_idx += 1
    finally:
        cap.release()

    if not sampled_records:
        return (
            {
                "available": False,
                "facial_expressions": "not available",
                "eye_contact": "not available",
                "posture_and_body_language": "not available",
                "reason": "No video frames could be decoded.",
            },
            [],
        )

    mean_luma = float(np.mean(lumas))
    face_ratio = face_hits / len(sampled_records)

    # Blend browser telemetry if provided (e.g. from MediaPipe/canvas checks)
    if face_ratio < 0.20 and client_vision_telemetry:
        client_face = float(client_vision_telemetry.get("face_visible_ratio", 0.0))
        client_luma = float(client_vision_telemetry.get("mean_brightness", mean_luma))
        if client_face > face_ratio:
            face_ratio = client_face
        mean_luma = max(mean_luma, client_luma)

    if mean_luma < 35.0 or face_ratio < 0.20:
        reason = (
            "Poor camera lighting (too dark to reliably read expressions)."
            if mean_luma < 35.0
            else "Learner face was visible in fewer than 20% of sampled frames."
        )
        return (
            {
                "available": False,
                "sampled_frames": len(sampled_records),
                "mean_brightness": round(mean_luma, 1),
                "face_visible_pct": round(face_ratio * 100.0, 1),
                "facial_expressions": "not available",
                "eye_contact": "not available",
                "posture_and_body_language": "not available",
                "reason": reason,
            },
            sampled_records,
        )

    eye_contact_pct = round((eye_hits / max(1, face_hits)) * 100.0, 1)
    smile_pct = round((smile_hits / max(1, face_hits)) * 100.0, 1)
    if centers:
        xs = [c[0] for c in centers]
        ys = [c[1] for c in centers]
        center_drift = float(np.std(xs) + np.std(ys))
        posture_stability_score = round(max(20.0, min(100.0, 100.0 - center_drift * 350.0)), 1)
    else:
        posture_stability_score = None

    avg_motion = round(float(np.mean(motion_scores)), 2) if motion_scores else 0.0
    return (
        {
            "available": True,
            "sampled_frames": len(sampled_records),
            "duration_analyzed_seconds": round(duration_est, 1),
            "lighting_quality": "good" if mean_luma >= 75 else "moderate",
            "mean_brightness": round(mean_luma, 1),
            "face_visible_pct": round(face_ratio * 100.0, 1),
            "eye_contact_orientation_pct": eye_contact_pct,
            "smile_engagement_pct": smile_pct,
            "posture_stability_score": posture_stability_score,
            "average_motion_energy": avg_motion,
            "gesture_note": (
                "Noticeable upper-body/hand movement"
                if avg_motion > 6.5
                else "Composed posture with moderate movement"
                if avg_motion > 1.8
                else "Very still / low visible gesture activity"
            ),
        },
        sampled_records,
    )


def select_key_moments(
    transcript_metrics: Dict[str, Any],
    audio_metrics: Dict[str, Any],
    vision_metrics: Dict[str, Any],
    sampled_frames: List[Dict[str, Any]],
    duration_seconds: int,
    ai_turns: List[Dict[str, Any]],
) -> Tuple[List[Dict[str, Any]], List[str]]:
    """
    Pick 3-8 high-signal moments across the session (long silences, filler clusters,
    interruptions, high motion/posture shifts, objection turns, closing turn) and attach
    representative JPEG frames for Gemini without passing the full raw video.
    """
    candidates: List[Dict[str, Any]] = []

    def _nearest_frame_b64(target_s: float) -> str:
        if not sampled_frames:
            return ""
        best = min(sampled_frames, key=lambda f: abs(f["offset_seconds"] - target_s))
        return best.get("jpeg_b64", "") if vision_metrics.get("available") else ""

    # 1. Opening turn
    turns = transcript_metrics.get("learner_turns", [])
    if turns:
        t0 = turns[0]
        candidates.append(
            {
                "start_seconds": max(0, int(t0["offset_seconds"] - 2)),
                "end_seconds": int(t0["offset_seconds"] + 8),
                "trigger_reason": "Session opening & initial tone",
                "excerpt": t0["text"][:140],
            }
        )

    # 2. Long silences
    for sil in audio_metrics.get("long_silences", [])[:2]:
        m, s = map(int, sil["start_time"].split(":"))
        sec = m * 60 + s
        candidates.append(
            {
                "start_seconds": max(0, sec - 2),
                "end_seconds": int(sec + sil["duration_seconds"] + 3),
                "trigger_reason": f"Long pause / silence ({sil['duration_seconds']}s)",
                "excerpt": "Extended pause before/during response",
            }
        )

    # 3. Filler cluster or interruption
    for fill in transcript_metrics.get("filler_occurrences", [])[:2]:
        sec = int(fill["offset_seconds"])
        candidates.append(
            {
                "start_seconds": max(0, sec - 2),
                "end_seconds": sec + 8,
                "trigger_reason": f"Filler words detected ({', '.join(fill['fillers'][:3])})",
                "excerpt": fill["excerpt"],
            }
        )

    for intr in transcript_metrics.get("interruptions", [])[:1]:
        sec = int(intr["offset_seconds"])
        candidates.append(
            {
                "start_seconds": max(0, sec - 2),
                "end_seconds": sec + 7,
                "trigger_reason": "Overlap / interruption while AI persona speaking",
                "excerpt": intr["excerpt"],
            }
        )

    # 4. Mid-session objection response
    if len(turns) >= 2:
        mid = turns[len(turns) // 2]
        candidates.append(
            {
                "start_seconds": max(0, int(mid["offset_seconds"] - 2)),
                "end_seconds": int(mid["offset_seconds"] + 10),
                "trigger_reason": "Mid-session objection handling",
                "excerpt": mid["text"][:140],
            }
        )

    # 5. Peak motion / posture shift frame (if video visible)
    if vision_metrics.get("available") and sampled_frames:
        peak_frame = max(sampled_frames, key=lambda f: f.get("motion_energy", 0.0))
        if peak_frame.get("motion_energy", 0.0) > 4.0:
            sec = int(peak_frame["offset_seconds"])
            candidates.append(
                {
                    "start_seconds": max(0, sec - 3),
                    "end_seconds": sec + 7,
                    "trigger_reason": "Notable posture / gesture shift",
                    "excerpt": f"Visual motion spike at {peak_frame['timestamp']}",
                }
            )

    # 6. Closing turn
    if len(turns) >= 2:
        last_t = turns[-1]
        candidates.append(
            {
                "start_seconds": max(0, int(last_t["offset_seconds"] - 3)),
                "end_seconds": min(max(10, duration_seconds), int(last_t["offset_seconds"] + 8)),
                "trigger_reason": "Closing & next steps alignment",
                "excerpt": last_t["text"][:140],
            }
        )

    # Deduplicate overlapping windows and cap to 3-8 clips
    deduped: List[Dict[str, Any]] = []
    for c in sorted(candidates, key=lambda x: x["start_seconds"]):
        if any(abs(c["start_seconds"] - d["start_seconds"]) < 6 for d in deduped):
            continue
        mid_t = (c["start_seconds"] + c["end_seconds"]) / 2.0
        c_out = {
            "start_time": _fmt_ts(c["start_seconds"]),
            "end_time": _fmt_ts(c["end_seconds"]),
            "start_seconds": c["start_seconds"],
            "end_seconds": c["end_seconds"],
            "trigger_reason": c["trigger_reason"],
            "excerpt": c["excerpt"],
        }
        deduped.append(c_out)
        if len(deduped) >= 8:
            break

    keyframe_jpegs: List[str] = []
    for c in deduped:
        mid_t = (c["start_seconds"] + c["end_seconds"]) / 2.0
        jpg = _nearest_frame_b64(mid_t)
        if jpg:
            keyframe_jpegs.append(jpg)

    return deduped, keyframe_jpegs


def analyze_interruption_telemetry(
    transcript: List[Dict[str, Any]],
    interruption_events: Optional[List[Dict[str, Any]]] = None,
) -> Dict[str, Any]:
    """
    Aggregates two-way full-duplex interruption events, latency-to-yield metrics,
    and produces a clean truncated-dialogue JSON snippet for final KPI evaluation.
    """
    events = interruption_events or []
    learner_barge_ins = [e for e in events if e.get("type") == "learner_interrupted_ai"]
    ai_cut_ins = [e for e in events if e.get("type") == "ai_interrupted_learner"]

    yield_latencies = [
        int(e["latency_to_yield_ms"])
        for e in ai_cut_ins
        if e.get("latency_to_yield_ms") is not None
    ]
    yielded_within_500 = [
        e for e in ai_cut_ins if e.get("yielded_within_500ms") is True
    ]

    truncated_dialogue = [
        {
            "turn_index": idx + 1,
            "speaker": "learner" if str(m.get("role", "")).lower() in ("manager", "user", "learner") else "ai",
            "offset_seconds": m.get("offset_seconds"),
            "timestamp": m.get("timestamp"),
            "text": m.get("content", ""),
            "truncated": bool(m.get("truncated")),
            "interrupted_by": m.get("interrupted_by"),
        }
        for idx, m in enumerate(transcript)
        if m.get("truncated") or m.get("interrupted_by")
    ]

    return {
        "total_interruptions": len(events),
        "learner_barge_in_count": len(learner_barge_ins),
        "ai_cut_in_count": len(ai_cut_ins),
        "avg_latency_to_yield_ms": (
            round(sum(yield_latencies) / len(yield_latencies), 1)
            if yield_latencies
            else None
        ),
        "yielded_within_500ms_count": len(yielded_within_500),
        "truncated_dialogue_snippet": truncated_dialogue[:12],
        "events": events[:20],
    }


def process_recorded_session(
    recording_id: Optional[str],
    transcript: List[Dict[str, Any]],
    duration_seconds: int,
    capture_mode: str = "transcript_only",
    retention_policy: str = "delete_after_analysis",
    ai_speech_events: Optional[List[Dict[str, Any]]] = None,
    interruption_events: Optional[List[Dict[str, Any]]] = None,
    client_vision_telemetry: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """
    Orchestrates full post-session extraction:
    - Decrypts & combines chunks into MP4/WebM
    - Extracts WAV audio for prosody & silence detection
    - Runs OpenCV vision checks on sampled frames
    - Selects 3-8 key moments + compact keyframes for Gemini
    - Enforces immediate deletion if retention_policy == 'delete_after_analysis'
    """
    transcript_metrics = analyze_transcript_metrics(transcript, duration_seconds, ai_speech_events)
    ai_turns = [m for m in transcript if str(m.get("role", "")).lower() in ("employee", "model", "assistant", "ai")]

    audio_metrics: Dict[str, Any] = {
        "available": False,
        "status": "not available",
        "reason": "Audio capture not enabled",
    }
    vision_metrics: Dict[str, Any] = {
        "available": False,
        "facial_expressions": "not available",
        "eye_contact": "not available",
        "posture_and_body_language": "not available",
        "reason": f"Capture mode: {capture_mode}",
    }
    sampled_frames: List[Dict[str, Any]] = []
    combined_media_kept = False

    if recording_id:
        try:
            manifest = load_manifest(recording_id)
            if manifest and manifest.get("chunks"):
                with tempfile.TemporaryDirectory(prefix="praclab_proc_", ignore_cleanup_errors=True) as tmpdir:
                    tmp = Path(tmpdir)
                    raw_stream = tmp / "raw_capture.webm"
                    reassemble_decrypted_media(recording_id, raw_stream)

                    combined_mp4 = tmp / "combined.mp4"
                    wav_path = tmp / "learner_audio.wav"

                    # Extract 16kHz mono WAV for acoustic/prosody checks
                    wav_ok, wav_err = _run_ffmpeg(["-i", str(raw_stream), "-vn", "-ac", "1", "-ar", "16000", str(wav_path)])
                    if wav_ok:
                        audio_metrics = analyze_audio_wav(wav_path)
                    else:
                        audio_metrics = {"available": False, "status": "not available", "reason": f"Audio extract skipped: {wav_err or 'no audio stream'}"}

                    # Analyze video frames directly from WebM first (avoids slow libx264 re-encode)
                    if capture_mode == "audio_video":
                        vision_metrics, sampled_frames = analyze_video_frames(raw_stream, capture_mode, client_vision_telemetry)
                        if not sampled_frames:
                            remux_ok, _ = _run_ffmpeg(["-i", str(raw_stream), "-c:v", "libx264", "-preset", "ultrafast", "-c:a", "aac", str(combined_mp4)])
                            if remux_ok and combined_mp4.exists():
                                vision_metrics, sampled_frames = analyze_video_frames(combined_mp4, capture_mode, client_vision_telemetry)
        finally:
            # Strictly delete all raw recording chunks immediately after post-session extraction
            delete_recording_artifacts(recording_id)

    key_moments, keyframe_jpegs = select_key_moments(
        transcript_metrics=transcript_metrics,
        audio_metrics=audio_metrics,
        vision_metrics=vision_metrics,
        sampled_frames=sampled_frames,
        duration_seconds=duration_seconds,
        ai_turns=ai_turns,
    )

    interruption_telemetry = analyze_interruption_telemetry(transcript, interruption_events)

    return {
        "recording_id": recording_id,
        "capture_mode": capture_mode,
        "retention_policy": "delete_after_analysis",
        "raw_media_retained": False,
        "transcript_metrics": transcript_metrics,
        "audio_metrics": audio_metrics,
        "vision_metrics": vision_metrics,
        "interruption_telemetry": interruption_telemetry,
        "selected_key_moments": key_moments,
        "keyframe_jpegs_b64": keyframe_jpegs,
    }
