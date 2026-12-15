"""
STAR/AR Validator for AI Practice Lab (Scenario 1 / Linda Foster)
Validates the 5 components of a STAR/AR submission:
1. Situation / Task
2. Action
3. Result
4. Alternative Action
5. Enhanced Result
Provides component-level completeness, specificity, evidence quality, weak statement detection,
and actionable contextual hints without revealing the ideal answer directly.
"""

import re
import json
import logging
from typing import Dict, Any, List
from backend.config.settings import settings
from backend.agents.gemini_client import call_gemini

logger = logging.getLogger("star_validator")


STAR_VALIDATOR_PROMPT = """You are an expert instructional designer and leadership coach evaluating a manager's STAR/AR performance documentation.
The case involves Aaron Vance, an Enterprise Onboarding Specialist who had 4 onboarding projects delayed by 8-12 days, missed 2 client check-in calls without notice, had status updates logged 4 days late, leading to CSAT dropping from 94% to 79% and premier client Acme Corp threatening cancellation.

Evaluate the learner's submitted 5 components:
1. Situation / Task
2. Action
3. Result
4. Alternative Action
5. Enhanced Result

CRITICAL GUIDELINES:
- DO NOT immediately provide the ideal answer. Allow the learner to learn and revise.
- For each component, evaluate:
  * completeness (score 1-5)
  * specificity (high/medium/low)
  * evidence_quality (operational vs behavioural vs opinion)
  * missing_information (what key facts are omitted)
  * weak_statements (quote vague or subjective phrases)
  * contextual_hint (targeted question prompting revision, e.g. "What specific action could Aaron have taken differently? What should he have communicated, to whom and when?")
- Return STRICT JSON conforming to the schema.
"""


def _rule_based_validate_component(component_name: str, text: str, case_type: str = "aaron") -> Dict[str, Any]:
    text_clean = text.strip()
    words = text_clean.split()
    word_count = len(words)
    lower = text_clean.lower()

    if word_count < 4:
        return {
            "component": component_name,
            "status": "needs_revision",
            "score": 1,
            "specificity": "low",
            "evidence_quality": "insufficient",
            "missing_information": "Field is too brief or incomplete to evaluate.",
            "weak_statements": [text_clean] if text_clean else ["Empty input"],
            "contextual_hint": f"Provide more concrete details for {component_name} based on the case facts.",
            "positive_notes": []
        }

    missing = []
    weak_statements = []
    positive_notes = []
    hints = []
    score = 3
    specificity = "medium"
    evidence_quality = "mixed"

    if component_name == "Situation / Task":
        if case_type == "aaron":
            if not any(k in lower for k in ["acme", "zenith", "onboarding", "4", "four", "client"]):
                missing.append("Specific client name(s) or number of delayed projects (4 enterprise accounts).")
            if not any(k in lower for k in ["delay", "8", "12", "sla", "timeline", "week", "october"]):
                missing.append("Timeline context (delayed 8–12 business days).")
            if any(k in lower for k in ["bad attitude", "slacking", "terrible", "problem"]):
                weak_statements.append("Subjective characterization of the employee instead of objective workplace context.")
                hints.append("Ground the situation in observable context: which projects were delayed, by how long, and what was the milestone expectation?")
            else:
                positive_notes.append("Frames the workplace situation objectively.")
            if not missing and not weak_statements:
                score = 5 if word_count >= 12 else 4
                specificity = "high"
                evidence_quality = "high"
        else:
            # Kayla
            if not any(k in lower for k in ["v3.2", "release", "checkout", "mobile", "app", "crash"]):
                missing.append("Specific release version (v3.2) or impact area (checkout crash).")
            if not any(k in lower for k in ["14", "unassigned", "48 hours", "sla", "bug"]):
                missing.append("Operational facts regarding unassigned bug tickets and 48-hour delay.")
            if not missing:
                score = 5 if word_count >= 12 else 4
                specificity = "high"

    elif component_name == "Action":
        if case_type == "aaron":
            if any(k in lower for k in ["bad communication", "didn't communicate well", "lazy", "ignored"]):
                weak_statements.append("Vague statement: 'communicated poorly' or 'ignored clients'")
                hints.append("What specific observable actions did Aaron take or fail to take regarding the weekly check-in calls and Jira status logs?")
            if not any(k in lower for k in ["call", "check-in", "meeting", "notice", "reschedule", "log", "update", "jira", "4 days"]):
                missing.append("Specific behavioural and operational actions (e.g. missing 2 weekly check-in calls without notice, logging status updates 4 days late).")
            else:
                positive_notes.append("Identifies concrete employee actions rather than character judgments.")
            if not missing and not weak_statements:
                score = 5 if word_count >= 14 else 4
                specificity = "high"
                evidence_quality = "high"
        else:
            if not any(k in lower for k in ["datadog", "dashboard", "tuesday", "retrospective", "thursday", "page", "alert", "channel"]):
                missing.append("Specific action: saw Datadog crash spike Tuesday 9:30 AM but did not alert war room or page on-call, waiting until Thursday.")
            if not missing:
                score = 5 if word_count >= 14 else 4
                specificity = "high"

    elif component_name == "Result":
        if case_type == "aaron":
            if any(k in lower for k in ["client was mad", "everyone angry", "bad result"]):
                weak_statements.append("Vague emotional description instead of measurable business impact.")
                hints.append("Include measurable operational impact: what happened to CSAT scores (94% to 79%) and customer contract status?")
            if not any(k in lower for k in ["csat", "79", "94", "escalat", "cancel", "vp", "sarah", "trust"]):
                missing.append("Quantifiable business outcome (CSAT drop from 94% to 79%, client escalation to VP threatening cancellation).")
            else:
                positive_notes.append("Connects employee actions to verifiable business and customer outcomes.")
            if not missing and not weak_statements:
                score = 5 if word_count >= 12 else 4
                specificity = "high"
                evidence_quality = "high"
        else:
            if not any(k in lower for k in ["35%", "surge", "42,000", "abandon", "checkout", "hotfix", "3 days"]):
                missing.append("Measurable impact: 35% crash surge, 3-day hotfix turnaround, $42,000 in abandoned checkouts.")
            if not missing:
                score = 5 if word_count >= 12 else 4
                specificity = "high"

    elif component_name == "Alternative Action":
        # Critical Linda Foster learning point
        is_vague = any(w in lower for w in [
            "communicate better", "communicated better", "better communication", "try harder", "tried harder",
            "be proactive", "more proactive", "proactively", "do better", "work harder", "worked harder",
            "not be lazy", "manage time better", "managed his time", "listen more", "listened more"
        ]) or ("better" in lower and any(stem in lower for stem in ["communicat", "proactiv", "harder", "time"]))

        if is_vague:
            weak_statements.append("Vague generic alternative action ('communicated better' / 'be more proactive').")
            hints.append("What specific action could Aaron have taken differently? What should he have communicated, to whom and when?")
            score = 2
            specificity = "low"
        elif not any(k in lower for k in ["reschedule", "24 hours", "notice", "alert", "flag", "jira", "blocker", "ticket", "email", "coworker"]):
            missing.append("Concrete feasible action (e.g., notify client 24 hours prior with revised ETA, log CSV blocker in Jira immediately).")
            hints.append("Describe the exact alternate step: e.g., 'If technical blockers arise, email client 24 hours in advance to reschedule and flag the blocker in Jira.'")
            score = 3
        else:
            positive_notes.append("Specifies concrete, actionable alternative behavior.")
            score = 5 if word_count > 15 else 4
            specificity = "high"

    elif component_name == "Enhanced Result":
        if any(k in lower for k in ["things would be good", "better", "happy"]):
            weak_statements.append("Vague projected outcome.")
            hints.append("What realistic, measurable improvement would occur for the client, the project timeline, and customer confidence?")
        if any(k in lower for k in ["trust", "informed", "csat", "sla", "retention", "expectations", "confidence", "prepared"]):
            positive_notes.append("Articulates clear, positive operational and relationship benefits.")
            score = 4 if score >= 3 else score
        else:
            missing.append("Clear articulation of how the alternate action protects CSAT, client trust, and prevents escalations.")

    # Calculate overall component status
    if score >= 4 and not weak_statements:
        status = "proficient"
        evidence_quality = "high"
    elif score >= 3:
        status = "acceptable"
        evidence_quality = "moderate"
    else:
        status = "needs_revision"
        evidence_quality = "low"

    hint = hints[0] if hints else ("Refine with exact metrics and timeframes from the case file." if missing else "Looks solid and objective.")

    return {
        "component": component_name,
        "status": status,
        "score": score,
        "specificity": specificity,
        "evidence_quality": evidence_quality,
        "missing_information": "; ".join(missing) if missing else "None identified",
        "weak_statements": weak_statements,
        "contextual_hint": hint,
        "positive_notes": positive_notes
    }


async def validate_star_ar_submission(
    situation_task: str,
    action: str,
    result: str,
    alternative_action: str,
    enhanced_result: str,
    case_type: str = "aaron"
) -> Dict[str, Any]:
    """
    Validates the 5 STAR/AR components.
    Uses Gemini when configured, or specialized rule-based validation.
    """
    inputs = {
        "Situation / Task": situation_task,
        "Action": action,
        "Result": result,
        "Alternative Action": alternative_action,
        "Enhanced Result": enhanced_result
    }

    # First run rule-based component checks
    component_results = {}
    total_score = 0
    for name, content in inputs.items():
        res = _rule_based_validate_component(name, content, case_type)
        component_results[name] = res
        total_score += res["score"]

    avg_score = round(total_score / 5.0, 1)
    is_ready_for_roleplay = all(c["score"] >= 2 for c in component_results.values()) and component_results["Alternative Action"]["score"] >= 3

    # Summary synthesis
    weak_count = sum(len(c["weak_statements"]) for c in component_results.values())
    if avg_score >= 4.0 and weak_count == 0:
        overall_feedback = "Excellent STAR/AR construction! All five components are specific, evidence-grounded, and clearly articulate actionable alternatives."
    elif avg_score >= 3.0:
        overall_feedback = "Good progress. You have captured the main context, but review the contextual hints—especially the Alternative Action—to ensure it specifies exact actions rather than generic advice."
    else:
        overall_feedback = "Needs refinement before presenting to the employee. Ground your statements in verified operational metrics (dates, CSAT, specific missed calls) and replace vague guidance with concrete alternative actions."

    return {
        "overall_score": avg_score,
        "is_ready_for_roleplay": is_ready_for_roleplay,
        "overall_feedback": overall_feedback,
        "components": component_results
    }

