"""
Evaluation Agent for AI Practice Lab
Coordinates evidence-based KPI evaluation AND multimodal communication coaching assessment
(Verbal 25%, Tone & Delivery 20%, Confidence & Presence 15%, Emotional Intelligence 15%,
Body Language & Gestures 10%, Scenario Objective Completion 15%).
Enforces strict privacy/non-clinical rules ('not available' when face/camera absent or poorly lit).
"""

import json
import logging
from typing import Any, Dict, List, Optional

from backend.agents.gemini_client import call_gemini, call_gemini_multimodal
from backend.config.settings import settings
from backend.evaluation.kpi_engine import (
    _extract_persona_context,
    evaluate_dynamic_scenario,
)
from backend.scenarios.scenario_repository import get_scenario

logger = logging.getLogger("evaluation_agent")

COMMUNICATION_RUBRIC_WEIGHTS: Dict[str, int] = {
    "verbal_communication": 25,
    "tone_and_delivery": 20,
    "confidence_and_presence": 15,
    "emotional_intelligence": 15,
    "body_language_and_gestures": 10,
    "scenario_objective_completion": 15,
}


def build_dynamic_evaluation_prompt(
    scenario: Dict[str, Any],
    include_multimodal: bool = False,
    vision_available: bool = False,
) -> str:
    """
    Builds a comprehensive Gemini evaluation prompt dynamically tailored to the scenario's
    configured KPIs, persona context, and (when multimodal metrics exist) the 6-dimension rubric.
    """
    persona = _extract_persona_context(scenario)
    employee_name = persona["employee_name"]
    employee_role = persona["employee_role"]
    learner_name = persona["learner_name"]
    scenario_title = scenario.get("title", "Performance Conversation")
    skill_name = scenario.get("skill_name", "Leadership Communication")
    situation = scenario.get("situation", "")
    kpis = scenario.get("kpis", [])

    kpi_lines = []
    for idx, k in enumerate(kpis, 1):
        k_id = k.get("id", f"KPI-{idx}")
        k_name = k.get("name", "Leadership Behavior")
        k_weight = k.get("weight_percentage", round(100.0 / max(1, len(kpis)), 1))
        k_desc = k.get("description", "")
        k_crit = "; ".join(k.get("criteria", []))
        kpi_lines.append(f"{idx}. {k_id}: {k_name} (Weight: {k_weight}%) - {k_desc}. Criteria: {k_crit}")

    kpi_text = "\n".join(kpi_lines) if kpi_lines else "5 Behavior-based KPIs (20% each totaling 100%)."

    multimodal_block = ""
    if include_multimodal:
        body_lang_rule = (
            "Body language and video visual telemetry are AVAILABLE; use the vision summary and attached clip keyframes strictly as communication coaching cues."
            if vision_available
            else "CRITICAL: Camera/face vision metrics are NOT AVAILABLE (camera denied, absent, or poorly lit). You MUST set dimension_scores.body_language_and_gestures.score_out_of_100 to null and status to 'not available'. NEVER guess facial expressions, eye contact, or body language. Normalize overall_communication_score over the remaining observed weights (90%)."
        )
        multimodal_block = f"""
MULTIMODAL COMMUNICATION COACHING RUBRIC (100-POINT SCALE):
- verbal_communication (25%): clarity, structure, relevance, active listening, questioning, low filler words, closing/next steps
- tone_and_delivery (20%): vocal pace (WPM), pauses/long silences, volume variation, steadiness, avoiding interruptions
- confidence_and_presence (15%): composure under pushback, assured phrasing, steady delivery
- emotional_intelligence (15%): empathy, validation of feelings, esteem vs effort disclaimers, objection handling
- body_language_and_gestures (10%): eye-contact orientation, facial engagement, posture stability, hand gestures
- scenario_objective_completion (15%): achieving scenario goal and actionable mutual commitment

NON-CLINICAL & MISSING-DATA GUARDRAILS:
- Treat all facial expressions, vocal tone, pauses, and gestures strictly as practical communication coaching indicators — NEVER make medical, clinical, personality, or psychological/mental-health diagnoses.
- {body_lang_rule}
- Include "communication_report" inside your JSON response with:
  - overall_communication_score (0-100 float, rounded to 1 decimal)
  - dimension_scores (all 6 keys above, each with label, weight_percentage, score_out_of_100 (float or null), status ('scored' or 'not available'), summary)
  - strengths: [{{ "timestamp": "MM:SS", "example": string, "explanation": string }}]
  - improvement_areas: [{{ "timestamp": "MM:SS", "example": string, "explanation": string }}]
  - action_items: [3-5 concise, practical next-session action strings]
  - supportive_summary: string (short, warm, plain-language summary)
  - clip_observations: [{{ "start_time": "MM:SS", "end_time": "MM:SS", "observed_behavior": string, "suggested_improvement": string }}]
"""

    return f"""You are an expert executive communication coach and workplace leadership performance assessor.
Scenario: {scenario_title}
Skill: {skill_name}
Learner (Manager): {learner_name}
Employee Persona: {employee_name} ({employee_role})
Scenario Situation: {situation}

You will receive structured conversation data: scenario rubric, timestamped transcript, acoustic/prosody telemetry, vision/pose summary (or 'not available'), and 3-8 selected key moment excerpts/keyframes.

EVALUATE AGAINST THE CONFIGURED KPIS:
{kpi_text}

Using a 5-point scale (1: Poor, 2: Below Expectations, 3: Meets Expectations, 4: Good, 5: Excellent, or Not Observed if evidence is absent).

MANDATORY EVALUATION QUALITY GUIDELINES (10 RULES):
1. DIRECT EVIDENCE MAPPING & NO FALSE ESTEEM:
   - Each KPI must be evaluated strictly against its own configured behavioural indicators.
   - Effort disclaimers ("I am not questioning your effort...") belong under Behavior-Focused Communication, NOT Affirmative Esteem.
2. TURN-LEVEL EVALUATION ACCURACY:
   - Quote the learner's exact statement and turn number: 'Turn X (Manager): "..."'.
3. EMPATHY & ACTIVE LISTENING:
   - Distinguish genuine empathy from generic brush-offs ("I understand, but...").
4. BEHAVIOR-FOCUSED COMMUNICATION:
   - Distinguish observable actions/deliverables from questioning effort.
5. RETURN TO FACTS & TIMELINES:
   - Check factual metrics, deadlines, and dependencies throughout.
6. CONVERSATIONAL TRAJECTORY & SUSTAINED DE-ESCALATION:
   - Track progression across turns; flag regression if it occurs.
7. CORRECT PERSONA & LEARNER NAMES:
   - Employee Name: '{employee_name}'. Manager Name: '{learner_name}'. NEVER leak other scenario names.
8. SUGGESTED PHRASING & COACHING MODELS:
   - Tie suggestions to concrete missed turns without duplicating across KPIs.
9. STRENGTHS AND AREAS TO IMPROVE:
   - Unique, evidence-backed, non-duplicative items with timestamps when available.
10. COVERAGE & RELIABILITY:
    - If a KPI or modality is absent, mark 'not observed' / 'not available' instead of guessing.
{multimodal_block}

Return ONLY valid JSON matching this schema:
{{
  "scenario_id": "{scenario.get("id", "scenario_l01")}",
  "skill_id": "{scenario.get("skill_id", "skill_4")}",
  "overall_percentage": float,
  "overall_score_out_of_5": float,
  "overall_rating": string,
  "kpi_results": [
    {{
      "kpi_id": string,
      "kpi_name": string,
      "kpi_type": string,
      "weight_percentage": float,
      "score": int or null,
      "score_label": string,
      "observed": boolean,
      "evidence": string,
      "positive_observations": [string],
      "missed_opportunities": [string],
      "improvement_recommendation": string
    }}
  ],
  "strengths_summary": [string],
  "areas_for_improvement": [string],
  "suggested_better_responses": [
    {{"context": string, "suggested_phrase": string}}
  ]{', "communication_report": { ... }' if include_multimodal else ''}
}}
"""


def _build_deterministic_multimodal_report(
    base_eval: Dict[str, Any],
    multimodal_bundle: Dict[str, Any],
) -> Dict[str, Any]:
    """
    Constructs an objective, deterministic 6-dimension communication coaching report
    from transcript, acoustic prosody, vision telemetry, and base KPI rubric results.
    Strictly enforces 'not available' when camera/face/lighting is missing.
    """
    t_metrics = multimodal_bundle.get("transcript_metrics", {})
    a_metrics = multimodal_bundle.get("audio_metrics", {})
    v_metrics = multimodal_bundle.get("vision_metrics", {})
    moments = multimodal_bundle.get("selected_key_moments", [])

    kpi_pct = float(base_eval.get("overall_percentage", 70.0))
    fillers = int(t_metrics.get("filler_word_count", 0))
    interrupts = int(t_metrics.get("interruption_count", 0))
    questions = int(t_metrics.get("question_count", 0))
    wpm = float(t_metrics.get("estimated_speaking_wpm", 0.0))

    # 1. Verbal Communication (25%)
    verbal_score = max(35.0, min(98.0, kpi_pct * 0.85 + min(15.0, questions * 5.0) - min(15.0, fillers * 2.5)))

    # 2. Tone & Delivery (20%)
    if a_metrics.get("available"):
        long_sil = int(a_metrics.get("long_silence_count", 0))
        vol_std = float(a_metrics.get("volume_db_std", 4.0))
        pace_penalty = 8.0 if (wpm > 185 or (0 < wpm < 85)) else 0.0
        tone_base = 82.0 if 2.5 <= vol_std <= 9.0 else 72.0
        tone_score: Optional[float] = max(40.0, min(96.0, tone_base - long_sil * 4.0 - interrupts * 5.0 - pace_penalty))
        tone_status = "scored"
        tone_summary = (
            f"Measured pace ~{int(wpm)} WPM, volume variation {vol_std} dB, "
            f"{long_sil} extended pause(s), and {interrupts} overlap/interruption(s)."
        )
    else:
        tone_score = max(45.0, min(90.0, 76.0 - interrupts * 5.0 - fillers * 2.0))
        tone_status = "scored"
        tone_summary = f"Estimated from turn pacing (~{int(wpm)} WPM) and {interrupts} interruption(s); raw mic waveform unavailable."

    # 3. Confidence & Presence (15%)
    conf_score = max(40.0, min(96.0, (kpi_pct * 0.6) + ((tone_score or 75.0) * 0.4) - fillers * 1.5))

    # 4. Emotional Intelligence (15%)
    ei_score = max(35.0, min(98.0, kpi_pct))

    # 5. Body Language & Gestures (10%) — strict Rule 9 check
    if v_metrics.get("available"):
        eye_pct = float(v_metrics.get("eye_contact_orientation_pct", 65.0))
        posture_sc = float(v_metrics.get("posture_stability_score") or 75.0)
        smile_pct = float(v_metrics.get("smile_engagement_pct", 20.0))
        body_score: Optional[float] = round(max(40.0, min(98.0, eye_pct * 0.45 + posture_sc * 0.4 + min(100.0, smile_pct * 1.5) * 0.15)), 1)
        body_status = "scored"
        body_summary = (
            f"Face visible {v_metrics.get('face_visible_pct')}% of frames; forward eye orientation ~{eye_pct}%, "
            f"posture steadiness {posture_sc}/100 ({v_metrics.get('gesture_note', 'composed')})."
        )
    else:
        body_score = None
        body_status = "not available"
        body_summary = f"Not available: {v_metrics.get('reason', 'Camera unavailable or learner not clearly visible.')}"

    # 6. Scenario Objective Completion (15%)
    obj_score = max(30.0, min(98.0, kpi_pct))

    dims = {
        "verbal_communication": {
            "label": "Verbal Communication",
            "weight_percentage": 25,
            "score_out_of_100": round(verbal_score, 1),
            "status": "scored",
            "summary": f"{t_metrics.get('learner_turn_count', 0)} turns, {questions} open/clarifying question(s), {fillers} filler word(s) detected.",
        },
        "tone_and_delivery": {
            "label": "Tone & Delivery",
            "weight_percentage": 20,
            "score_out_of_100": round(tone_score, 1) if tone_score is not None else None,
            "status": tone_status,
            "summary": tone_summary,
        },
        "confidence_and_presence": {
            "label": "Confidence & Presence",
            "weight_percentage": 15,
            "score_out_of_100": round(conf_score, 1),
            "status": "scored",
            "summary": "Coaching estimate based on conversational composure, steady pacing, and direct phrasing.",
        },
        "emotional_intelligence": {
            "label": "Emotional Intelligence",
            "weight_percentage": 15,
            "score_out_of_100": round(ei_score, 1),
            "status": "scored",
            "summary": "Reflects empathy, acknowledgement of pressure, and respectful boundary setting.",
        },
        "body_language_and_gestures": {
            "label": "Body Language & Gestures",
            "weight_percentage": 10,
            "score_out_of_100": body_score,
            "status": body_status,
            "summary": body_summary,
        },
        "scenario_objective_completion": {
            "label": "Scenario Objective Completion",
            "weight_percentage": 15,
            "score_out_of_100": round(obj_score, 1),
            "status": "scored",
            "summary": f"KPI mastery {kpi_pct}% against scenario objectives and concrete next steps.",
        },
    }

    weighted_sum = 0.0
    observed_weight = 0.0
    for d in dims.values():
        if d["score_out_of_100"] is not None:
            weighted_sum += float(d["score_out_of_100"]) * float(d["weight_percentage"])
            observed_weight += float(d["weight_percentage"])
    overall_comm = round(weighted_sum / max(1.0, observed_weight), 1)

    turns = t_metrics.get("learner_turns", [])
    first_ts = turns[0]["timestamp"] if turns else "00:00"
    last_ts = turns[-1]["timestamp"] if turns else "00:00"

    strengths = [
        {
            "timestamp": first_ts if i == 0 else last_ts,
            "example": s[:160],
            "explanation": "Demonstrated effective leadership communication behavior at this point in the discussion.",
        }
        for i, s in enumerate(base_eval.get("strengths_summary", [])[:3])
    ]
    improvements = [
        {
            "timestamp": (t_metrics.get("filler_occurrences") or [{}])[0].get("timestamp", last_ts),
            "example": imp[:160],
            "explanation": "Targeted refinement here can improve clarity and stakeholder buy-in.",
        }
        for imp in base_eval.get("areas_for_improvement", [])[:3]
    ]

    action_items = [
        "Open challenging 1-on-1s with specific empathy before introducing operational deadlines or metrics.",
        "Replace filler pauses with a deliberate 1-second breath when framing next steps.",
        "Close every practice conversation by confirming owner, deadline, and follow-up check-in time.",
    ]
    if body_score is None:
        action_items.append("Enable good front lighting and keep camera at eye level in your next session to unlock body-language coaching.")
    else:
        action_items.append("Maintain steady eye-level camera orientation while listening to objections to reinforce calm executive presence.")

    clip_obs = [
        {
            "start_time": m["start_time"],
            "end_time": m["end_time"],
            "observed_behavior": f"{m['trigger_reason']}: {m['excerpt']}",
            "suggested_improvement": "Pause briefly, acknowledge the concern objectively, and anchor the next sentence on a concrete action.",
        }
        for m in moments[:6]
    ]

    supportive_summary = (
        f"You scored {overall_comm}/100 overall across observed communication dimensions. "
        + (
            "Camera cues were marked 'not available' due to capture/visibility conditions, so your score reflects verbal, vocal, and scenario mastery cleanly."
            if body_score is None
            else "Your vocal delivery, facial engagement, and conversation flow were analyzed together to give you practical coaching pointers for your next run."
        )
    )

    interruption_telemetry = multimodal_bundle.get("interruption_telemetry") or {}
    return {
        "overall_communication_score": overall_comm,
        "dimension_scores": dims,
        "strengths": strengths,
        "improvement_areas": improvements,
        "action_items": action_items[:5],
        "supportive_summary": supportive_summary,
        "clip_observations": clip_obs,
        "interruption_summary": interruption_telemetry,
        "capture_mode": multimodal_bundle.get("capture_mode", "transcript_only"),
        "raw_media_retained": multimodal_bundle.get("raw_media_retained", False),
    }


async def evaluate_practice_session(
    scenario_id: str,
    star_submission: Optional[Dict[str, str]] = None,
    transcript: Optional[List[Dict[str, Any]]] = None,
    kayla_submission: Optional[Dict[str, str]] = None,
    duration_seconds: Optional[int] = None,
    force_simulated: bool = False,
    multimodal_bundle: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """
    Evaluates the learner's practice session.
    Invokes Gemini (multimodal keyframes + structured JSON when available) if active,
    otherwise uses the deterministic dynamic rubric + multimodal scoring engine.
    """
    transcript = transcript or []
    is_gemini_active = settings.is_gemini_active() and not force_simulated

    scenario = get_scenario(scenario_id)
    if not scenario:
        scenario = {
            "id": scenario_id,
            "title": f"Scenario {scenario_id}",
            "learner_persona": "Manager",
            "skill_id": "skill_4",
            "skill_name": "Leadership Communication",
            "kpis": [],
        }

    vision_available = bool(multimodal_bundle and multimodal_bundle.get("vision_metrics", {}).get("available"))
    include_multimodal = multimodal_bundle is not None

    if is_gemini_active:
        try:
            system_prompt = build_dynamic_evaluation_prompt(
                scenario,
                include_multimodal=include_multimodal,
                vision_available=vision_available,
            )
            user_payload: Dict[str, Any] = {
                "scenario_id": scenario_id,
                "star_submission": star_submission,
                "transcript": transcript,
                "kayla_submission": kayla_submission,
                "duration_seconds": duration_seconds,
            }
            if multimodal_bundle:
                user_payload["multimodal_analysis"] = {
                    "capture_mode": multimodal_bundle.get("capture_mode"),
                    "transcript_metrics": multimodal_bundle.get("transcript_metrics"),
                    "audio_metrics": multimodal_bundle.get("audio_metrics"),
                    "vision_metrics": multimodal_bundle.get("vision_metrics"),
                    "interruption_telemetry": multimodal_bundle.get("interruption_telemetry"),
                    "selected_key_moments": multimodal_bundle.get("selected_key_moments"),
                    "rubric_weights": COMMUNICATION_RUBRIC_WEIGHTS,
                }

            prompt_text = f"Please evaluate this practice session data:\n{json.dumps(user_payload, indent=2)}"
            frames = multimodal_bundle.get("keyframe_jpegs_b64", []) if (multimodal_bundle and vision_available) else []

            if frames:
                resp = await call_gemini_multimodal(
                    model=settings.gemini_evaluation_model,
                    system_instruction=system_prompt,
                    prompt_text=prompt_text,
                    jpeg_b64_list=frames,
                    temperature=0.2,
                    json_mode=True,
                    thinking_budget=0,
                )
            else:
                resp = await call_gemini(
                    model=settings.gemini_evaluation_model,
                    system_instruction=system_prompt,
                    messages=[{"role": "user", "content": prompt_text}],
                    temperature=0.2,
                    json_mode=True,
                    thinking_budget=0,
                )

            raw_text = resp["text"]
            if "```json" in raw_text:
                raw_text = raw_text.split("```json")[1].split("```")[0].strip()
            elif "```" in raw_text:
                raw_text = raw_text.split("```")[1].split("```")[0].strip()

            parsed = json.loads(raw_text)
            parsed["scenario_id"] = scenario_id
            parsed["feedback_mode"] = "gemini"
            parsed["evaluation_model"] = settings.gemini_evaluation_model

            # Guardrail: enforce not-available body language if camera/face absent and propagate retention flags
            if multimodal_bundle and "communication_report" in parsed and isinstance(parsed["communication_report"], dict):
                comm = parsed["communication_report"]
                comm.setdefault("capture_mode", multimodal_bundle.get("capture_mode", "transcript_only"))
                comm.setdefault("raw_media_retained", multimodal_bundle.get("raw_media_retained", False))
                comm.setdefault("interruption_summary", multimodal_bundle.get("interruption_telemetry", {}))
                if not vision_available:
                    dims = comm.get("dimension_scores", {})
                    if "body_language_and_gestures" in dims:
                        dims["body_language_and_gestures"]["score_out_of_100"] = None
                        dims["body_language_and_gestures"]["status"] = "not available"
                        dims["body_language_and_gestures"]["summary"] = (
                            multimodal_bundle.get("vision_metrics", {}).get("reason")
                            or "Not available (camera denied or face not clearly visible)."
                        )
            return parsed
        except Exception as e:
            logger.warning(f"Live Gemini evaluation failed ({e}), falling back to deterministic dynamic rubric engine.")

    # Deterministic rubric fallback
    result = evaluate_dynamic_scenario(
        scenario=scenario,
        transcript=transcript,
        star_submission=star_submission,
        kayla_submission=kayla_submission,
        duration_seconds=duration_seconds,
    )

    res_dict = result.model_dump()
    res_dict["feedback_mode"] = "simulated"
    res_dict["evaluation_model"] = "Rubric Evaluation Engine"

    if multimodal_bundle:
        res_dict["communication_report"] = _build_deterministic_multimodal_report(res_dict, multimodal_bundle)

    return res_dict
