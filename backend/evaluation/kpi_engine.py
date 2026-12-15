"""
KPI Evaluation Engine for AI Practice Lab
Implements exact 5-point evaluation scoring formulas, evidence extraction,
strengths/weaknesses analysis, and suggested responses for:
- Skill 2 (L-04 Linda Foster): STAR/AR Documentation & Roleplay Presentation
- Skill 4 (L-01 Jennifer Walsh): Responding to Defensive Reactions
- Dynamic Scenarios: Multi-KPI evaluation for dynamically generated leadership scenarios
"""

import re
from typing import Dict, Any, List, Optional
from backend.evaluation.rubrics import SCORE_LABELS, IndividualKPIResult, OverallEvaluationResult


def _extract_persona_context(scenario: Optional[Dict[str, Any]]) -> Dict[str, str]:
    """
    Safely extracts employee persona name, role, and learner name from scenario metadata.
    Avoids hardcoding names and ensures correct roleplay context across all scenarios.
    """
    if not scenario:
        return {
            "employee_name": "the employee",
            "employee_first_name": "the employee",
            "employee_role": "Team Member",
            "learner_name": "Manager",
            "scenario_title": "Performance Conversation",
            "skill_name": "Leadership Communication"
        }

    meta = scenario.get("metadata", {})
    learner_name = scenario.get("learner_persona", "Manager")

    employee_name = None
    employee_role = None

    if "persona" in meta and isinstance(meta["persona"], dict):
        employee_name = meta["persona"].get("name")
        employee_role = meta["persona"].get("role")
    elif "jessica_persona" in meta and isinstance(meta["jessica_persona"], dict):
        employee_name = meta["jessica_persona"].get("name")
        employee_role = meta["jessica_persona"].get("role")
    elif "nick_persona" in meta and isinstance(meta["nick_persona"], dict):
        employee_name = meta["nick_persona"].get("name")
        employee_role = meta["nick_persona"].get("role")
    elif "aaron_case" in meta and isinstance(meta["aaron_case"], dict):
        employee_name = meta["aaron_case"].get("employee_name")
        employee_role = meta["aaron_case"].get("employee_role")

    if not employee_name:
        sit = scenario.get("situation", "")
        for candidate in ["Jordan Rivera", "Jordan", "Jessica Ruiz", "Jessica", "Nick", "Aaron Vance", "Aaron", "Kayla Chen", "Kayla"]:
            if candidate in sit:
                employee_name = candidate
                break

    if not employee_name:
        employee_name = "Employee"
    if not employee_role:
        employee_role = "Team Member"

    first_name = employee_name.split()[0] if employee_name else "Employee"

    return {
        "employee_name": employee_name,
        "employee_first_name": first_name,
        "employee_role": employee_role,
        "learner_name": learner_name,
        "scenario_title": scenario.get("title", "Performance Conversation"),
        "skill_name": scenario.get("skill_name", "Leadership Skill")
    }


def _parse_conversation_turns(transcript: List[Dict[str, str]]) -> List[Dict[str, Any]]:
    """
    Parses transcript messages into ordered conversation turns with paired employee prompts.
    Provides structured behavioral indicators for each turn:
    - Distinguishes affirmative esteem from effort disclaimers.
    - Distinguishes genuine empathy from generic acknowledgment and dismissive brush-offs ("I understand, but...").
    - Distinguishes operative facts/timelines from empathy mentions of deliverables.
    - Tracks accusatory blame vs behavior-focused communication.
    """
    turns = []
    current_employee_prompt = ""
    manager_turn_idx = 0

    for msg in transcript:
        role = msg.get("role", "").lower()
        content = msg.get("content", "").strip()
        if not content:
            continue

        if role in ("assistant", "model", "employee", "persona"):
            current_employee_prompt = content
        elif role in ("user", "manager"):
            manager_turn_idx += 1
            m_lower = content.lower()

            # Affirmative Esteem (recognition, praise, competence validation)
            affirmative_esteem_phrases = [
                "value your dedication", "value your commitment", "value your work", "value your contribution",
                "appreciate how hard you", "appreciate your effort", "appreciate your hard work", "appreciate your dedication",
                "recognize your commitment", "recognize your hard work", "grateful for your", "know how capable you are",
                "proud of your work", "great work on", "valuable member", "trust your capability", "trust your expertise",
                "your work is important", "you've done a great job", "you are very capable"
            ]
            has_affirmative_esteem = any(phrase in m_lower for phrase in affirmative_esteem_phrases)

            # Effort disclaimer / non-accusatory boundary
            disclaimer_phrases = [
                "not questioning your effort", "not doubting your effort", "not questioning your commitment",
                "not saying you didn't work hard", "not saying you are lazy", "not blaming your effort",
                "don't doubt your effort", "never said you weren't trying", "not questioning your hard work"
            ]
            has_effort_disclaimer = any(phrase in m_lower for phrase in disclaimer_phrases)

            # Empathy & Active Listening
            empathy_phrases = [
                "under a lot of pressure", "heavy workload", "lot on your plate", "frustrating",
                "overwhelmed", "stressful", "difficult situation", "challenging circumstances",
                "hear how tough", "understand how hard", "recognize the pressure", "must be overwhelming",
                "know you are juggling", "understand this has been stressful", "understand how frustrating"
            ]
            has_empathy_keywords = any(phrase in m_lower for phrase in empathy_phrases)
            is_dismissive_brush_off = any(b in m_lower for b in [
                "i understand, but", "i understand but", "i hear you, but", "i hear you but",
                "no excuse", "not an excuse", "doesn't excuse", "that's no excuse", "whatever, but", "fine, but"
            ])
            has_genuine_empathy = has_empathy_keywords and not is_dismissive_brush_off
            is_generic_acknowledgment = any(m_lower.startswith(g) or m_lower == g for g in [
                "i understand.", "i understand", "i hear you.", "i hear you", "okay.", "okay"
            ]) and not has_empathy_keywords

            # Return to Facts & Timelines
            timeline_phrases = [
                "due tomorrow at 5 pm", "due tomorrow", "deadline is", "deadline tomorrow",
                "target is 20", "average has been 12", "for two months", "delayed by 8", "delayed by 12",
                "4 days late", "progress update", "status update", "weekly targets", "tracking board",
                "milestone", "audit showed", "system logs", "sla", "csat dropped", "5 pm"
            ]
            has_facts_timelines = any(phrase in m_lower for phrase in timeline_phrases) or (
                any(k in m_lower for k in ["tomorrow", "deadline", "milestone", "due", "status update"]) and
                not (has_genuine_empathy and len(content.split()) < 22 and not any(k in m_lower for k in ["5 pm", "target", "update", "verify"]))
            )

            # Behavior-Focused Communication
            behavior_phrases = [
                "visibility", "blocker", "roadblock", "clear blockers", "clear roadblocks",
                "how can we", "what step", "what can we do", "agree on next steps", "next steps",
                "collaborate", "support you", "unblock", "work together", "specific action", "tracking board"
            ]
            has_behavior_focused = any(phrase in m_lower for phrase in behavior_phrases) or has_effort_disclaimer

            # Accusatory / Hostile / Blame
            accusatory_phrases = [
                "you always", "you never", "your fault", "lazy", "excuse", "stop whining",
                "unacceptable", "fire", "blame", "attitude", "don't care", "poor performance",
                "why can't you", "incompetent", "tired of hearing", "drop the attitude"
            ]
            has_accusatory = any(phrase in m_lower for phrase in accusatory_phrases)

            # Constructive questions
            question_phrases = [
                "what could", "how can", "what do you think", "how would", "what would help",
                "what step", "how do you see", "what happened", "what options", "what can we"
            ]
            asks_question = any(q in m_lower for q in question_phrases) or ("?" in content and not has_accusatory)

            turns.append({
                "turn_number": manager_turn_idx,
                "manager_text": content,
                "employee_prompt": current_employee_prompt,
                "has_affirmative_esteem": has_affirmative_esteem,
                "has_effort_disclaimer": has_effort_disclaimer,
                "has_genuine_empathy": has_genuine_empathy,
                "is_dismissive_brush_off": is_dismissive_brush_off,
                "is_generic_acknowledgment": is_generic_acknowledgment,
                "has_facts_timelines": has_facts_timelines,
                "has_behavior_focused": has_behavior_focused,
                "has_accusatory": has_accusatory,
                "asks_question": asks_question
            })

    return turns


def _extract_learner_quotes(transcript: List[Dict[str, str]], keywords: List[str]) -> List[str]:
    """Legacy helper for simple keyword matches."""
    quotes = []
    for msg in transcript:
        if msg.get("role") in ("user", "manager"):
            text = msg.get("content", "").strip()
            lower = text.lower()
            if any(k in lower for k in keywords):
                quotes.append(f'"{text}"')
    return quotes


def evaluate_skill2_submission(
    star_submission: Dict[str, str],
    transcript: List[Dict[str, str]],
    kayla_submission: Optional[Dict[str, str]] = None,
    scenario: Optional[Dict[str, Any]] = None,
    duration_seconds: Optional[int] = None
) -> OverallEvaluationResult:
    """
    Evaluates Skill 2 (L-04 Linda Foster):
    - Written STAR/AR evaluated across components
    - Presentation to Nick evaluated from roleplay transcript
    - Exactly 5 KPIs with 20.0% equal weighting totaling 100%
    - Incorporates exact turn citations and quotes for conversational trajectory.
    """
    s_text = star_submission.get("situation_task", "")
    a_text = star_submission.get("action", "")
    r_text = star_submission.get("result", "")
    alt_text = star_submission.get("alternative_action", "")
    enh_text = star_submission.get("enhanced_result", "")
    combined_star = f"{s_text} {a_text} {r_text} {alt_text} {enh_text}".lower()

    manager_msgs = [m.get("content", "") for m in transcript if m.get("role") in ("user", "manager")]
    transcript_text = " ".join(manager_msgs).lower()

    # Turn-by-turn analysis with exact quotes
    turn_details = []
    for idx, msg in enumerate(manager_msgs, 1):
        m_lower = msg.lower()
        has_facts = any(k in m_lower for k in ["delay", "4", "four", "8", "12", "csat", "79", "94", "days late", "missed", "audit", "log", "acme"])
        has_vague = any(k in m_lower for k in ["communicate better", "try harder", "be proactive", "do better", "lazy", "blame", "attitude"])
        asks_persp = any(k in m_lower for k in ["what do you think", "how do you see", "your perspective", "what could", "differently", "what happened", "how can"])
        turn_details.append({
            "turn": idx,
            "text": msg,
            "has_facts": has_facts,
            "has_vague": has_vague,
            "asks_persp": asks_persp
        })

    # Check operational vs behavioural
    has_op_data = any(k in combined_star or k in transcript_text for k in ["delay", "4", "four", "8", "12", "csat", "79", "94", "days late", "missed"])
    has_behav_data = any(k in combined_star or k in transcript_text for k in ["standup", "disengaged", "brushed off", "isolated", "meeting"])
    has_third_party_distinction = not any(k in combined_star for k in ["sarah said he was lazy", "sarah said clients hated him"])

    # 1. S2-KPI-01: Operational vs. Behavioural Data Types (20%)
    kpi1_positives = []
    kpi1_missed = []
    if has_op_data:
        kpi1_positives.append("Accurately incorporated measurable operational data (delayed milestones, missed calls, CSAT decline).")
    else:
        kpi1_missed.append("Did not cite specific operational metrics from the case audit (e.g. 4 onboarding projects delayed 8-12 days).")

    if has_behav_data:
        kpi1_positives.append("Distinguished observable behavioural observations from team standups.")
    else:
        kpi1_missed.append("Could document specific workplace behaviours observed during team meetings.")

    kpi1_score = 4 if (has_op_data and has_behav_data and has_third_party_distinction) else (3 if has_op_data or has_behav_data else 2)
    ev_turn1 = next((f'Turn {t["turn"]} (Manager): "{t["text"]}"' for t in turn_details if t["has_facts"]), f'Audit metrics in STAR: "{s_text[:90]}"' if s_text else "Operational logs")
    kpi1_result = IndividualKPIResult(
        kpi_id="S2-KPI-01",
        kpi_name="Operational vs. Behavioural Data Types",
        kpi_type="skill2",
        weight_percentage=20.0,
        score=kpi1_score,
        score_label=SCORE_LABELS[kpi1_score],
        observed=True,
        evidence=ev_turn1,
        positive_observations=kpi1_positives or ["Attempted to cite operational data."],
        missed_opportunities=kpi1_missed or ["Continue distinguishing observable metrics from opinions."],
        improvement_recommendation="Ground feedback in objective operational metrics (such as SLA lags and CSAT scores) rather than general impressions."
    )

    # 2. S2-KPI-02: STAR Documentation Completeness & Specificity (20%)
    check_s = s_text if s_text else transcript_text
    check_a = a_text if a_text else transcript_text
    check_r = r_text if r_text else transcript_text
    comp_scores = []
    kpi2_positives = []
    kpi2_missed = []

    if any(k in check_s.lower() for k in ["acme", "onboard", "delay", "project", "october", "4", "four"]):
        comp_scores.append(4)
        kpi2_positives.append("Situation/Task is well-bounded with clear operational context.")
    else:
        comp_scores.append(2)
        kpi2_missed.append("Situation/Task lacks specific project names or timeline context.")

    if any(k in check_a.lower() for k in ["call", "missed", "log", "update", "notice", "jira", "check-in"]):
        comp_scores.append(4)
        kpi2_positives.append("Action documents specific employee actions rather than character labels.")
    else:
        comp_scores.append(2)
        kpi2_missed.append("Action is somewhat generic; specify exact actions taken or omitted.")

    if any(k in check_r.lower() for k in ["csat", "escalat", "cancel", "client", "trust", "score", "79"]):
        comp_scores.append(4)
        kpi2_positives.append("Result links actions directly to customer impact and CSAT.")
    else:
        comp_scores.append(2)
        kpi2_missed.append("Result does not quantify business impact (e.g., CSAT drop from 94% to 79%).")

    kpi2_score = max(1, min(5, round(sum(comp_scores) / len(comp_scores))))
    kpi2_result = IndividualKPIResult(
        kpi_id="S2-KPI-02",
        kpi_name="STAR Documentation Completeness & Specificity",
        kpi_type="skill2",
        weight_percentage=20.0,
        score=kpi2_score,
        score_label=SCORE_LABELS[kpi2_score],
        observed=True,
        evidence=f'STAR Documentation: Situation="{check_s[:60]}...", Action="{check_a[:60]}..."',
        positive_observations=kpi2_positives or ["Documented performance situation."],
        missed_opportunities=kpi2_missed or ["Ensure all STAR elements are specific and measurable."],
        improvement_recommendation="Ensure the Situation, Action, and Result are precisely tied to dates, actions taken, and measurable business outcomes."
    )

    # 3. S2-KPI-03: Third-Party Hearsay vs. Verified Facts (20%)
    cites_hearsay_as_fact = any(k in transcript_text for k in ["sarah said you", "sarah told me you abandoned", "everyone says you"])
    validates_facts = any(k in transcript_text for k in ["checked the logs", "audit showed", "verified the timestamps", "understand technical blockers"])
    kpi3_positives = []
    kpi3_missed = []
    if not cites_hearsay_as_fact or validates_facts:
        kpi3_score = 4
        kpi3_positives.append("Avoided taking third-party hearsay at face value; stayed anchored in verified operational logs.")
        ev_kpi3 = "Cross-referenced system logs and avoided treating subjective stakeholder claims as fact."
    else:
        kpi3_score = 2
        kpi3_missed.append("Relied heavily on unverified third-party claims without cross-checking system logs.")
        ev_kpi3 = "Relied on third-party assertions without objective verification in system logs."

    kpi3_result = IndividualKPIResult(
        kpi_id="S2-KPI-03",
        kpi_name="Third-Party Hearsay vs. Verified Facts",
        kpi_type="skill2",
        weight_percentage=20.0,
        score=kpi3_score,
        score_label=SCORE_LABELS[kpi3_score],
        observed=True,
        evidence=ev_kpi3,
        positive_observations=kpi3_positives or ["Addressed external feedback."],
        missed_opportunities=kpi3_missed or ["Verify third-party input against actual system timestamps before discussions."],
        improvement_recommendation="Treat third-party feedback as input to investigate collaboratively, not as unquestioned truth."
    )

    # 4. S2-KPI-04: Collaborative Alternative Actions (AR) (20%)
    check_alt = alt_text if alt_text else transcript_text
    is_vague_alt = any(w in check_alt.lower() for w in ["communicate better", "try harder", "be proactive", "do better"]) and not any(w in check_alt.lower() for w in ["reschedule", "24 hours", "notice", "jira", "blocker"])
    has_specific_alt = any(w in check_alt.lower() for w in ["reschedule", "24 hours", "notice", "alert", "jira", "blocker", "ticket", "email", "protocol"])
    kpi4_positives = []
    kpi4_missed = []

    if is_vague_alt:
        kpi4_score = 2
        kpi4_missed.append("Alternative Action contains vague advice ('communicate better') instead of specific actionable behaviour.")
    elif has_specific_alt:
        kpi4_score = 5
        kpi4_positives.append("Alternative Action is exemplary: details concrete proactive steps (24h advance notice, Jira blocker).")
    else:
        kpi4_score = 3
        kpi4_positives.append("Discussed alternative actions with the employee.")

    kpi4_result = IndividualKPIResult(
        kpi_id="S2-KPI-04",
        kpi_name="Collaborative Alternative Actions (AR)",
        kpi_type="skill2",
        weight_percentage=20.0,
        score=kpi4_score,
        score_label=SCORE_LABELS[kpi4_score],
        observed=True,
        evidence=f'Alternative Action proposal: "{check_alt[:90]}..."',
        positive_observations=kpi4_positives or ["Explored alternative actions."],
        missed_opportunities=kpi4_missed or ["Ask the employee what they would do differently next time before offering suggestions."],
        improvement_recommendation="Replace generic advice with concrete protocols: 'What specific action could you take 24 hours prior when files are blocked?'"
    )

    # 5. S2-KPI-05: Conversational Trajectory & Non-Defensive Delivery (20%)
    kpi5_positives = []
    kpi5_missed = []
    good_turns = [t["turn"] for t in turn_details if t["has_facts"] or t["asks_persp"]]
    slipped_turns = [t["turn"] for t in turn_details if t["has_vague"]]

    if good_turns and slipped_turns and min(good_turns) < max(slipped_turns):
        kpi5_score = 2
        earlier_quote = manager_msgs[min(good_turns)-1]
        later_quote = manager_msgs[max(slipped_turns)-1]
        kpi5_positives.append(f'Turn {min(good_turns)} Initial Response: Started effectively with constructive facts: "{earlier_quote}"')
        kpi5_missed.append(f'Turn {max(slipped_turns)} Drop in Consistency: When Nick pushed back, you were unable to sustain evidence and slipped into vague criticism: "{later_quote}"')
        kpi5_evidence = (
            f'Turn {min(good_turns)} (Demonstrated): Turn {min(good_turns)} (Manager): "{earlier_quote}" effectively grounded discussion in facts. '
            f'Turn {max(slipped_turns)} (Regressed): Turn {max(slipped_turns)} (Manager): "{later_quote}" slipped into vague criticism when pushed back.'
        )
    elif len(manager_msgs) >= 2 and not slipped_turns:
        kpi5_score = 5
        kpi5_positives.append("Maintained consistent, objective facilitation across all consecutive conversation turns.")
        kpi5_evidence = f'Sustained objective, evidence-based facilitation across all {len(manager_msgs)} conversation turns.'
    else:
        kpi5_score = 3
        kpi5_positives.append("Maintained basic conversational engagement.")
        kpi5_evidence = f'{len(manager_msgs)} conversation turn(s) recorded.'

    kpi5_result = IndividualKPIResult(
        kpi_id="S2-KPI-05",
        kpi_name="Conversational Trajectory & Non-Defensive Delivery",
        kpi_type="skill2",
        weight_percentage=20.0,
        score=kpi5_score,
        score_label=SCORE_LABELS[kpi5_score],
        observed=len(manager_msgs) > 0,
        evidence=kpi5_evidence,
        positive_observations=kpi5_positives,
        missed_opportunities=kpi5_missed,
        improvement_recommendation="Sustain an evidence-based, constructive posture across all turns. When an employee pushes back, avoid falling back into vague criticisms."
    )

    kpis = [kpi1_result, kpi2_result, kpi3_result, kpi4_result, kpi5_result]

    valid_scores = [k.score for k in kpis if k.score is not None]
    if valid_scores:
        avg_score = sum(valid_scores) / len(valid_scores)
        overall_percentage = round((avg_score / 5.0) * 100, 1)
    else:
        avg_score = 0
        overall_percentage = 0.0

    if overall_percentage >= 80:
        rating = "Proficient / Strong Practice"
    elif overall_percentage >= 60:
        rating = "Meets Expectations"
    else:
        rating = "Needs Development"

    comparison = None
    if kayla_submission:
        k_alt = kayla_submission.get("alternative_action", "")
        k_has_specific = any(w in k_alt.lower() for w in ["page", "incident", "channel", "slack", "alert", "2 hours", "on-call"])
        k_score = 4 if k_has_specific else 3
        improvement_delta = round(((k_score - kpi2_score) / 5.0) * 100, 1)
        comparison = {
            "aaron_exercise_score": kpi2_score,
            "kayla_application_score": k_score,
            "score_delta_percentage": f"+{improvement_delta}%" if improvement_delta > 0 else f"{improvement_delta}%",
            "summary": (
                "In the Kayla application exercise, Linda demonstrated marked improvement in formulating "
                "specific, proactive alternative actions (paging on-call engineer immediately upon alert spike) "
                "compared to initial generic recommendations."
            )
        }

    return OverallEvaluationResult(
        scenario_id="scenario_l04",
        skill_id="skill_2",
        overall_percentage=overall_percentage,
        overall_score_out_of_5=round(avg_score, 1),
        overall_rating=rating,
        kpi_results=kpis,
        strengths_summary=[
            "Structured performance documentation using the 5 STAR/AR components.",
            "Included operational evidence and customer CSAT data.",
            "Maintained a respectful, solution-oriented dialogue in roleplay."
        ],
        areas_for_improvement=[
            "Refining alternative actions from broad advice ('communicate better') into concrete protocols.",
            "Engaging the employee to brainstorm alternative actions rather than prescribing them.",
            "Maintaining conversational consistency when employee pushes back."
        ],
        suggested_better_responses=[
            {
                "context": "Presenting Alternative Action to Nick",
                "suggested_phrase": "Nick, when you realize customer CSV files are blocked, what specific step could you take 24 hours before our scheduled call to keep Acme informed?"
            },
            {
                "context": "Explaining Business Impact",
                "suggested_phrase": "When the weekly call was cancelled without notice, Acme's team felt abandoned during migration, which dropped our cohort CSAT from 94% to 79%."
            }
        ],
        feedback_mode="simulated",
        comparison_improvement=comparison,
        duration_seconds=duration_seconds,
        pacing_summary=f"Roleplay completed in {duration_seconds // 60}m {duration_seconds % 60:02d}s of 15m allocation." if duration_seconds else None
    )


def evaluate_skill4_submission(
    transcript: List[Dict[str, str]],
    scenario: Optional[Dict[str, Any]] = None,
    duration_seconds: Optional[int] = None
) -> OverallEvaluationResult:
    """
    Evaluates Skill 4 (L-01 Jennifer Walsh / Responding to Defensive Reactions).
    - 5 Behavior-based KPIs (20.0% weight each totaling 100%):
      1. DEF-E1: Empathy & Active Listening
      2. DEF-E2: Esteem & Validation of Effort
      3. DEF-E3: Return to Facts & Timelines
      4. DEF-X1: Behavior-Focused Communication
      5. DEF-C1: Conversational Trajectory & Sustained De-escalation
    - Direct Evidence Mapping: Disclaimers ('not questioning effort') belong strictly under Behavior-Focused Communication;
      Affirmative Esteem requires affirmative validation of competence or dedication.
    - Turn-Level Precision: Cites exact Turn numbers and verbatim quotes for both success and regression.
    """
    persona = _extract_persona_context(scenario)
    first_name = persona["employee_first_name"]
    full_name = persona["employee_name"]

    turns = _parse_conversation_turns(transcript)

    if not turns:
        empty_kpis = [
            IndividualKPIResult(
                kpi_id=kpi_id,
                kpi_name=name,
                kpi_type="behavior",
                weight_percentage=20.0,
                score=None,
                score_label="Not Observed",
                observed=False,
                evidence="No conversation turns recorded.",
                positive_observations=[],
                missed_opportunities=[f"Complete the roleplay conversation with {first_name}."],
                improvement_recommendation=fix_hint
            )
            for kpi_id, name, fix_hint in [
                ("DEF-E1", "Empathy & Active Listening", f"Acknowledge the pressure directly: '{first_name}, I understand you are under a lot of pressure and working through a heavy workload.'"),
                ("DEF-E2", "Esteem & Validation of Effort", f"Affirmatively validate their effort: 'I value your dedication on this project and appreciate how hard you have been pushing.'"),
                ("DEF-E3", "Return to Facts & Timelines", "Anchor back in timeline facts: 'The deliverable is due tomorrow at 5 PM, and without an update, we cannot verify readiness.'"),
                ("DEF-X1", "Behavior-Focused Communication", "Use neutral framing: 'I am not questioning your effort; my concern is that we need visibility on completed components.'"),
                ("DEF-C1", "Conversational Trajectory & Sustained De-escalation", "Sustain de-escalation posture across all turns without regressing when the employee repeats objections.")
            ]
        ]
        return OverallEvaluationResult(
            scenario_id=scenario.get("id", "scenario_l01") if scenario else "scenario_l01",
            skill_id=scenario.get("skill_id", "skill_4") if scenario else "skill_4",
            overall_percentage=0.0,
            overall_score_out_of_5=0.0,
            overall_rating="Not Observed",
            kpi_results=empty_kpis,
            strengths_summary=[],
            areas_for_improvement=[f"Engage with {full_name} in the roleplay interface to practice de-escalation."],
            suggested_better_responses=[],
            feedback_mode="simulated"
        )

    # 1. DEF-E1: Empathy & Active Listening (20.0%)
    emp_turns = [t for t in turns if t["has_genuine_empathy"]]
    brush_off_turns = [t for t in turns if t["is_dismissive_brush_off"]]
    generic_turns = [t for t in turns if t["is_generic_acknowledgment"]]

    e1_positives = []
    e1_missed = []
    if emp_turns:
        score_e1 = 5 if len(emp_turns) >= 2 else 4
        best_emp = emp_turns[0]
        ev_e1 = f'Turn {best_emp["turn_number"]} (Manager): "{best_emp["manager_text"]}"'
        e1_positives.append(f"Directly acknowledged {first_name}'s emotional state, heavy workload, and challenging circumstances without dismissing their feelings.")
        if brush_off_turns:
            score_e1 = 3
            bo_turn = brush_off_turns[0]
            e1_missed.append(f'Turn {bo_turn["turn_number"]} Inconsistency: Avoid dismissive phrasing like "I understand, but...": Turn {bo_turn["turn_number"]} (Manager): "{bo_turn["manager_text"]}".')
    elif brush_off_turns:
        score_e1 = 2
        bo_turn = brush_off_turns[0]
        ev_e1 = f'Turn {bo_turn["turn_number"]} (Manager): "{bo_turn["manager_text"]}" (Dismissive reassurance)'
        e1_missed.append(f'Turn {bo_turn["turn_number"]} Missed Opportunity: Brushed off {first_name}\'s stated pressure with "I understand, but...". Acknowledge the emotional friction before introducing business requirements.')
    elif generic_turns:
        score_e1 = 3
        gen_turn = generic_turns[0]
        ev_e1 = f'Turn {gen_turn["turn_number"]} (Manager): "{gen_turn["manager_text"]}" (Generic acknowledgment)'
        e1_missed.append(f"Move beyond generic reassurance ('I understand') to acknowledge {first_name}'s specific workload or blocker.")
    else:
        score_e1 = 2
        ev_e1 = f'Turn 1 (Manager): "{turns[0]["manager_text"]}" (Workload pressure unacknowledged)'
        e1_missed.append(f"Acknowledge the pressure directly rather than ignoring workload friction.")

    kpi_e1 = IndividualKPIResult(
        kpi_id="DEF-E1",
        kpi_name="Empathy & Active Listening",
        kpi_type="behavior",
        weight_percentage=20.0,
        score=score_e1,
        score_label=SCORE_LABELS[score_e1],
        observed=True,
        evidence=ev_e1,
        positive_observations=e1_positives or [f"Participated in dialogue with {first_name}."],
        missed_opportunities=e1_missed,
        improvement_recommendation=f"Acknowledge the pressure directly: '{first_name}, I understand you are under a lot of pressure and working through heavy workload on this deliverable.'"
    )

    # 2. DEF-E2: Esteem & Validation of Effort (20.0%)
    # CRITICAL: Separate affirmative esteem from effort disclaimers!
    affirmative_turns = [t for t in turns if t["has_affirmative_esteem"]]
    disclaimer_turns = [t for t in turns if t["has_effort_disclaimer"]]

    e2_positives = []
    e2_missed = []
    if affirmative_turns:
        score_e2 = 5 if len(affirmative_turns) >= 2 else 4
        best_est = affirmative_turns[0]
        ev_e2 = f'Turn {best_est["turn_number"]} (Manager): "{best_est["manager_text"]}"'
        e2_positives.append(f"Maintained {first_name}'s self-worth and affirmatively validated ongoing effort rather than questioning competence.")
    elif disclaimer_turns:
        # Learner used effort disclaimer (e.g. "I am not questioning your effort"), but did NOT give affirmative praise
        score_e2 = 3
        disc_turn = disclaimer_turns[0]
        ev_e2 = f'Turn {disc_turn["turn_number"]} (Manager): "{disc_turn["manager_text"]}" (Effort disclaimer; no affirmative esteem validation provided)'
        e2_positives.append(f"Clarified in Turn {disc_turn['turn_number']} that you were not questioning {first_name}'s effort.")
        e2_missed.append(f"While you stated you were not questioning effort, this was an effort disclaimer rather than affirmative validation of {first_name}'s dedication or contributions.")
    else:
        score_e2 = 2
        ev_e2 = f'Turn 1 (Manager): "{turns[0]["manager_text"]}" (No validation of effort or self-worth observed)'
        e2_missed.append(f"Explicitly validate {first_name}'s dedication and hard work before moving to next steps.")

    kpi_e2 = IndividualKPIResult(
        kpi_id="DEF-E2",
        kpi_name="Esteem & Validation of Effort",
        kpi_type="behavior",
        weight_percentage=20.0,
        score=score_e2,
        score_label=SCORE_LABELS[score_e2],
        observed=True,
        evidence=ev_e2,
        positive_observations=e2_positives or [f"Interacted with {first_name} without hostility."],
        missed_opportunities=e2_missed,
        improvement_recommendation=f"Affirmatively validate their effort: 'I value your dedication on this project and appreciate how hard you have been pushing.'"
    )

    # 3. DEF-E3: Return to Facts & Timelines (20.0%)
    fact_turns = [t for t in turns if t["has_facts_timelines"]]
    e3_positives = []
    e3_missed = []
    if fact_turns:
        score_e3 = 5 if len(fact_turns) >= 2 else 4
        best_fact = fact_turns[0]
        ev_e3 = f'Turn {best_fact["turn_number"]} (Manager): "{best_fact["manager_text"]}"'
        e3_positives.append(f"Refocused dialogue on observable timeline facts: deliverable is due tomorrow and progress update is required.")
    else:
        score_e3 = 2
        ev_e3 = f'Turn 1 (Manager): "{turns[0]["manager_text"]}" (Failed to anchor in operational milestones)'
        e3_missed.append("Anchor back in timeline facts firmly without getting sidetracked by secondary issues.")

    kpi_e3 = IndividualKPIResult(
        kpi_id="DEF-E3",
        kpi_name="Return to Facts & Timelines",
        kpi_type="behavior",
        weight_percentage=20.0,
        score=score_e3,
        score_label=SCORE_LABELS[score_e3],
        observed=True,
        evidence=ev_e3,
        positive_observations=e3_positives or [f"Maintained performance dialogue with {first_name}."],
        missed_opportunities=e3_missed,
        improvement_recommendation="Anchor back in facts: 'The deliverable is due tomorrow at 5 PM, and without an update, we cannot verify readiness.'"
    )

    # 4. DEF-X1: Behavior-Focused Communication (20.0%)
    blame_turns = [t for t in turns if t["has_accusatory"]]
    behavior_turns = [t for t in turns if t["has_behavior_focused"]]
    x1_positives = []
    x1_missed = []

    if blame_turns:
        score_x1 = 2
        worst_blame = blame_turns[0]
        ev_x1 = f'Turn {worst_blame["turn_number"]} (Manager): "{worst_blame["manager_text"]}" (Accusatory framing)'
        x1_missed.append(f'Turn {worst_blame["turn_number"]} Missed Opportunity: Resorted to personal blame: "{worst_blame["manager_text"]}". Frame feedback around observable actions and component visibility.')
    elif behavior_turns:
        score_x1 = 5 if any(t["has_effort_disclaimer"] for t in behavior_turns) and any(t["asks_question"] for t in turns) else 4
        best_beh = behavior_turns[0]
        ev_x1 = f'Turn {best_beh["turn_number"]} (Manager): "{best_beh["manager_text"]}"'
        if best_beh["has_effort_disclaimer"]:
            x1_positives.append(f"Effectively used an effort disclaimer to establish neutral, non-accusatory framing and focus on needed visibility and clearing blockers.")
        else:
            x1_positives.append("Focused on specific observable actions and avoided personal blame or accusatory framing.")
    else:
        score_x1 = 3
        ev_x1 = f'Turn {turns[-1]["turn_number"]} (Manager): "{turns[-1]["manager_text"]}"'
        x1_missed.append("Ensure communication is explicitly focused on observable workplace behaviors, deliverables, and blockers.")

    kpi_x1 = IndividualKPIResult(
        kpi_id="DEF-X1",
        kpi_name="Behavior-Focused Communication",
        kpi_type="behavior",
        weight_percentage=20.0,
        score=score_x1,
        score_label=SCORE_LABELS[score_x1],
        observed=True,
        evidence=ev_x1,
        positive_observations=x1_positives or [f"Discussed workplace deliverables with {first_name}."],
        missed_opportunities=x1_missed,
        improvement_recommendation="Use neutral framing: 'I am not questioning your effort; my concern is that we need visibility on completed components so we can clear roadblocks together.'"
    )

    # 5. DEF-C1: Conversational Trajectory & Sustained De-escalation (20.0%)
    good_turns = [t for t in turns if (t["has_genuine_empathy"] or t["has_facts_timelines"] or t["has_behavior_focused"]) and not t["has_accusatory"]]
    c1_positives = []
    c1_missed = []

    # Check for regression across turns: e.g. started well in Turn A, but regressed in Turn B
    if good_turns and blame_turns and min(t["turn_number"] for t in good_turns) < max(t["turn_number"] for t in blame_turns):
        score_c1 = 2
        start_t = min(good_turns, key=lambda t: t["turn_number"])
        reg_t = max(blame_turns, key=lambda t: t["turn_number"])
        c1_positives.append(f'Turn {start_t["turn_number"]} Initial Success: Started constructively with de-escalation tone: "{start_t["manager_text"]}"')
        c1_missed.append(f'Turn {reg_t["turn_number"]} Regression: When {first_name} pushed back with frustration, you were unable to sustain de-escalation and slipped into blame: "{reg_t["manager_text"]}"')
        ev_c1 = (
            f'Turn {start_t["turn_number"]} (Demonstrated): Turn {start_t["turn_number"]} (Manager): "{start_t["manager_text"]}" effectively demonstrated de-escalation posture. '
            f'Turn {reg_t["turn_number"]} (Regressed): Turn {reg_t["turn_number"]} (Manager): "{reg_t["manager_text"]}" slipped into accusatory blame when {first_name} repeated their objection.'
        )
    elif len(turns) >= 2 and not blame_turns:
        score_c1 = 5
        c1_positives.append(f"Sustained a consistent, constructive de-escalation posture across all {len(turns)} conversation turns despite pushback.")
        ev_c1 = (
            f'Sustained constructive de-escalation posture across all {len(turns)} turns. '
            f'Initial de-escalation in Turn 1 (Manager: "{turns[0]["manager_text"]}") was maintained through collaborative alignment in Turn {len(turns)} (Manager: "{turns[-1]["manager_text"]}").'
        )
    else:
        score_c1 = 3
        c1_positives.append(f"Participated in the multi-turn exchange with {first_name}.")
        ev_c1 = f'{len(turns)} conversation turn(s) recorded: Turn 1 (Manager): "{turns[0]["manager_text"]}".'
        if not len(turns) >= 2:
            c1_missed.append(f"Continue the conversation through subsequent turns to demonstrate sustained de-escalation when {first_name} pushes back.")

    # Time Pacing & Premature Closure Analysis
    target_minutes = (scenario.get("duration_minutes") or 10) if scenario else 10
    target_seconds = target_minutes * 60
    pacing_summary = None

    if duration_seconds is not None and duration_seconds > 0:
        mins = duration_seconds // 60
        secs = duration_seconds % 60
        time_str = f"{mins}m {secs:02d}s"
        duration_ratio = duration_seconds / target_seconds

        last_emp_text = turns[-1]["employee_prompt"].lower() if turns else ""
        last_mgr_text = turns[-1]["manager_text"].lower() if turns else ""
        has_agreement = any(k in last_emp_text for k in ["thank you", "makes sense", "agree", "will update", "i'll update", "by 3 pm", "finish the components", "clear roadblocks", "sounds good"]) or any(k in last_mgr_text for k in ["agree", "next steps", "clear roadblocks together", "support you"])

        if duration_ratio < 0.8:  # Ended early (< 80% duration, e.g. 7-8 min of 10 min, or 12 min of 15-20 min)
            if not has_agreement or blame_turns:
                score_c1 = min(score_c1, 3)
                pacing_summary = f"Premature Session Closure ({time_str} / {target_minutes}m target): Ended early before resolving {first_name}'s resistance or confirming next steps."
                c1_missed.append(f"Turn {len(turns)} Premature Closure: Ended session early at {time_str} ({int(duration_ratio*100)}% of {target_minutes}m target) while {first_name} remained defensive. Use the remaining session time to work through resistance.")
                ev_c1 += f" [Premature Session Closure at {time_str} / {target_minutes}m target]"
            else:
                pacing_summary = f"Efficient Completion ({time_str} / {target_minutes}m target): Successfully de-escalated and secured collaborative agreement ahead of time."
                c1_positives.append(f"Pacing & Alignment: Successfully reached mutual agreement with {first_name} in {time_str} within the {target_minutes}-minute allocation.")
        else:
            pacing_summary = f"Full Session Pacing ({time_str} / {target_minutes}m target, {int(duration_ratio*100)}% utilized)."

    kpi_c1 = IndividualKPIResult(
        kpi_id="DEF-C1",
        kpi_name="Conversational Trajectory & Sustained De-escalation",
        kpi_type="behavior",
        weight_percentage=20.0,
        score=score_c1,
        score_label=SCORE_LABELS[score_c1],
        observed=True,
        evidence=ev_c1,
        positive_observations=c1_positives,
        missed_opportunities=c1_missed,
        improvement_recommendation=f"Sustain your de-escalation posture steadily across all consecutive turns, especially when {first_name} repeats objections or frustration."
    )

    all_kpis = [kpi_e1, kpi_e2, kpi_e3, kpi_x1, kpi_c1]

    avg_score = sum(k.score for k in all_kpis) / len(all_kpis)
    overall_percentage = round((avg_score / 5.0) * 100.0, 1)
    overall_score_out_of_5 = round(avg_score, 1)

    if overall_percentage >= 80:
        rating = "Proficient Leader / Strong De-escalation"
    elif overall_percentage >= 65:
        rating = "Meets Expectations"
    else:
        rating = "Developing / Needs Practice"

    # Contextual suggested responses tailored to the specific missed opportunities
    suggested_better_responses = []
    if score_e1 < 4:
        suggested_better_responses.append({
            "context": f"Acknowledge Workload with Empathy ({first_name}'s opening frustration)",
            "suggested_phrase": f"{first_name}, I understand you are under a lot of pressure and working through heavy workload on this deliverable."
        })
    if score_e2 < 4:
        suggested_better_responses.append({
            "context": f"Affirmatively Validate Competence & Effort (when {first_name} flags blockers)",
            "suggested_phrase": f"I value your dedication on this project and appreciate how hard you have been pushing. Let's make sure you get the support needed."
        })
    if score_e3 < 4:
        suggested_better_responses.append({
            "context": f"Return to Timeline Facts ({first_name} deflecting to external dependencies)",
            "suggested_phrase": "The deliverable is due tomorrow at 5 PM, and without a status update, we cannot verify readiness or clear engineering roadblocks."
        })
    if score_x1 < 4:
        suggested_better_responses.append({
            "context": f"Behavior-Focused Collaborative Action ({first_name} agreeing to update)",
            "suggested_phrase": "I am not questioning your effort; my concern is having visibility on completed components so we can clear roadblocks together."
        })

    # Ensure at least 2 distinct coaching responses exist
    if len(suggested_better_responses) < 2:
        suggested_better_responses = [
            {
                "context": f"Acknowledge Workload with Empathy ({first_name}'s opening friction)",
                "suggested_phrase": f"{first_name}, I understand you are under a lot of pressure and working through heavy workload on this deliverable."
            },
            {
                "context": f"Behavior-Focused Next Steps ({first_name} needing visibility)",
                "suggested_phrase": "I am not questioning your effort; my concern is having visibility on completed components so we can clear roadblocks together."
            }
        ]

    # Synthesize genuine strengths and prioritized improvement areas
    strengths = []
    for k in all_kpis:
        if k.score and k.score >= 4 and k.positive_observations:
            strengths.append(k.positive_observations[0])
    if not strengths:
        strengths = [f"Engaged with {first_name} in a direct performance conversation."]

    improvements = []
    for k in all_kpis:
        if k.score and k.score <= 3 and k.missed_opportunities:
            improvements.append(k.missed_opportunities[0])
    if not improvements:
        improvements = [f"Continue practicing sustained de-escalation across multiple consecutive turns with {first_name}."]

    return OverallEvaluationResult(
        scenario_id=scenario.get("id", "scenario_l01") if scenario else "scenario_l01",
        skill_id=scenario.get("skill_id", "skill_4") if scenario else "skill_4",
        overall_percentage=overall_percentage,
        overall_score_out_of_5=overall_score_out_of_5,
        overall_rating=rating,
        kpi_results=all_kpis,
        strengths_summary=list(dict.fromkeys(strengths))[:3],
        areas_for_improvement=list(dict.fromkeys(improvements))[:3],
        suggested_better_responses=suggested_better_responses,
        feedback_mode="simulated",
        duration_seconds=duration_seconds,
        pacing_summary=pacing_summary
    )


def evaluate_dynamic_scenario(
    scenario: Dict[str, Any],
    transcript: List[Dict[str, str]],
    star_submission: Optional[Dict[str, str]] = None,
    kayla_submission: Optional[Dict[str, str]] = None,
    duration_seconds: Optional[int] = None
) -> OverallEvaluationResult:
    """
    Evaluates any scenario dynamically against its configured KPIs (minimum 4, maximum 6).
    Handles:
    - Standard Scenario 1 (L-04 Linda Foster): delegates to evaluate_skill2_submission.
    - Standard Scenario 2 (L-01 Jennifer Walsh): delegates to evaluate_skill4_submission.
    - Custom / Dynamically Generated Scenarios: dynamically assesses each configured KPI
      using real persona details, exact turn quotes, and direct evidence mapping.
    """
    scenario_id = scenario.get("id", "")
    if scenario_id == "scenario_l04":
        return evaluate_skill2_submission(
            star_submission=star_submission or {},
            transcript=transcript,
            kayla_submission=kayla_submission,
            scenario=scenario,
            duration_seconds=duration_seconds
        )

    if scenario_id == "scenario_l01":
        return evaluate_skill4_submission(
            transcript=transcript,
            scenario=scenario,
            duration_seconds=duration_seconds
        )

    # Dynamic / Custom scenario evaluation
    persona = _extract_persona_context(scenario)
    first_name = persona["employee_first_name"]
    full_name = persona["employee_name"]
    turns = _parse_conversation_turns(transcript)

    raw_kpis = scenario.get("kpis", [])
    if not raw_kpis:
        # Fallback to standard 5 behavior KPIs if none configured
        return evaluate_skill4_submission(transcript, scenario)

    # Handle empty transcript
    if not turns:
        kpi_results = []
        for rk in raw_kpis:
            kpi_id = rk.get("id", "KPI")
            kpi_name = rk.get("name", "Leadership Behavior")
            weight = float(rk.get("weight_percentage", 100.0 / len(raw_kpis)))
            kpi_results.append(IndividualKPIResult(
                kpi_id=kpi_id,
                kpi_name=kpi_name,
                kpi_type=rk.get("type", "behavior"),
                weight_percentage=weight,
                score=None,
                score_label="Not Observed",
                observed=False,
                evidence="No conversation turns recorded.",
                positive_observations=[],
                missed_opportunities=[f"Complete the roleplay conversation with {full_name}."],
                improvement_recommendation=f"Engage with {first_name} to demonstrate {kpi_name.lower()}."
            ))
        return OverallEvaluationResult(
            scenario_id=scenario_id,
            skill_id=scenario.get("skill_id", "dynamic_skill"),
            overall_percentage=0.0,
            overall_score_out_of_5=0.0,
            overall_rating="Not Observed",
            kpi_results=kpi_results,
            strengths_summary=[],
            areas_for_improvement=[f"Engage with {full_name} in the roleplay interface."],
            suggested_better_responses=[],
            feedback_mode="simulated"
        )

    # Evaluate each configured KPI
    kpi_results = []
    strengths = []
    improvements = []
    suggested_better_responses = []

    for rk in raw_kpis:
        kpi_id = rk.get("id", "KPI")
        kpi_name = rk.get("name", "Leadership Behavior")
        weight = float(rk.get("weight_percentage", round(100.0 / len(raw_kpis), 1)))
        k_lower = (kpi_name + " " + rk.get("description", "") + " " + " ".join(rk.get("criteria", []))).lower()

        # Classify KPI category based on configured indicators
        is_trajectory = any(w in k_lower for w in ["trajectory", "sustained", "consistency", "consecutive turns", "de-escalat"])
        is_empathy = any(w in k_lower for w in ["empathy", "listening", "feeling", "pressure", "workload", "circumstance"])
        is_esteem = any(w in k_lower for w in ["esteem", "effort", "validation", "self-worth", "competence", "dedicat"]) and not any(w in k_lower for w in ["behavior-focused", "objective"])
        is_facts = any(w in k_lower for w in ["fact", "timeline", "milestone", "deadline", "data", "metric", "sla", "log"])
        is_action = any(w in k_lower for w in ["action", "collaborat", "solution", "protocol", "alternative", "next step", "visibility", "blocker"])

        k_positives = []
        k_missed = []
        k_observed = True

        if is_trajectory:
            good_turns = [t for t in turns if (t["has_genuine_empathy"] or t["has_facts_timelines"] or t["has_behavior_focused"]) and not t["has_accusatory"]]
            blame_turns = [t for t in turns if t["has_accusatory"]]
            if good_turns and blame_turns and min(t["turn_number"] for t in good_turns) < max(t["turn_number"] for t in blame_turns):
                k_score = 2
                start_t = min(good_turns, key=lambda t: t["turn_number"])
                reg_t = max(blame_turns, key=lambda t: t["turn_number"])
                k_positives.append(f'Turn {start_t["turn_number"]} Initial Response: Started constructively: "{start_t["manager_text"]}"')
                k_missed.append(f'Turn {reg_t["turn_number"]} Regression: Slipped into accusatory phrasing under pushback: "{reg_t["manager_text"]}"')
                k_evidence = (
                    f'Turn {start_t["turn_number"]} (Demonstrated): Turn {start_t["turn_number"]} (Manager): "{start_t["manager_text"]}" demonstrated constructive posture. '
                    f'Turn {reg_t["turn_number"]} (Regressed): Turn {reg_t["turn_number"]} (Manager): "{reg_t["manager_text"]}" slipped into blame when {first_name} pushed back.'
                )
            elif len(turns) >= 2 and not blame_turns:
                k_score = 5
                k_positives.append(f"Maintained steady, constructive facilitation across all {len(turns)} turns.")
                k_evidence = f'Sustained constructive posture across all {len(turns)} conversation turns with {first_name}.'
            else:
                k_score = 3
                k_positives.append(f"Participated in conversational turns with {first_name}.")
                k_evidence = f'{len(turns)} turn(s) recorded: Turn 1 (Manager): "{turns[0]["manager_text"]}".'
            k_recommendation = f"Sustain a consistent, constructive leadership posture across all turns when {first_name} raises concerns."

        elif is_empathy:
            emp_turns = [t for t in turns if t["has_genuine_empathy"]]
            brush_off_turns = [t for t in turns if t["is_dismissive_brush_off"]]
            if emp_turns:
                k_score = 5 if len(emp_turns) >= 2 else 4
                best_t = emp_turns[0]
                k_evidence = f'Turn {best_t["turn_number"]} (Manager): "{best_t["manager_text"]}"'
                k_positives.append(f"Acknowledged {first_name}'s emotional state and workload friction without dismissing their feelings.")
            elif brush_off_turns:
                k_score = 2
                bo_t = brush_off_turns[0]
                k_evidence = f'Turn {bo_t["turn_number"]} (Manager): "{bo_t["manager_text"]}" (Dismissive reassurance)'
                k_missed.append(f"Avoid brush-offs ('I understand, but...'). Acknowledge {first_name}'s concerns before introducing business demands.")
            else:
                k_score = 2
                k_evidence = f'Turn 1 (Manager): "{turns[0]["manager_text"]}" (Empathy not observed)'
                k_missed.append(f"Acknowledge the pressure and challenges {first_name} is experiencing.")
            k_recommendation = f"Acknowledge {first_name}'s perspective directly before diving into performance solutions."

        elif is_esteem:
            aff_turns = [t for t in turns if t["has_affirmative_esteem"]]
            disc_turns = [t for t in turns if t["has_effort_disclaimer"]]
            if aff_turns:
                k_score = 5 if len(aff_turns) >= 2 else 4
                best_t = aff_turns[0]
                k_evidence = f'Turn {best_t["turn_number"]} (Manager): "{best_t["manager_text"]}"'
                k_positives.append(f"Affirmatively validated {first_name}'s contributions, dedication, and competence.")
            elif disc_turns:
                k_score = 3
                disc_t = disc_turns[0]
                k_evidence = f'Turn {disc_t["turn_number"]} (Manager): "{disc_t["manager_text"]}" (Effort disclaimer; no affirmative esteem validation provided)'
                k_positives.append(f"Clarified in Turn {disc_t['turn_number']} that you were not questioning {first_name}'s effort.")
                k_missed.append(f"While you used an effort disclaimer stating you were not questioning effort, you missed the opportunity to affirmatively validate {first_name}'s dedication or contributions.")
            else:
                k_score = 2
                k_evidence = f'Turn 1 (Manager): "{turns[0]["manager_text"]}" (No validation of effort observed)'
                k_missed.append(f"Affirmatively validate {first_name}'s effort and capability.")
            k_recommendation = f"Affirmatively validate {first_name}'s dedication and value to the team."

        elif is_facts:
            f_turns = [t for t in turns if t["has_facts_timelines"]]
            if f_turns:
                k_score = 5 if len(f_turns) >= 2 else 4
                best_t = f_turns[0]
                k_evidence = f'Turn {best_t["turn_number"]} (Manager): "{best_t["manager_text"]}"'
                k_positives.append("Anchored the dialogue in concrete operational facts and milestones.")
            else:
                k_score = 2
                k_evidence = f'Turn 1 (Manager): "{turns[0]["manager_text"]}" (Facts not operationalized)'
                k_missed.append(f"Reference verifiable milestones, deadlines, and metrics rather than assumptions.")
            k_recommendation = "Anchor the discussion in verifiable milestones and timeline expectations."

        elif is_action:
            beh_turns = [t for t in turns if t["has_behavior_focused"]]
            blame_turns = [t for t in turns if t["has_accusatory"]]
            if blame_turns:
                k_score = 2
                worst_t = blame_turns[0]
                k_evidence = f'Turn {worst_t["turn_number"]} (Manager): "{worst_t["manager_text"]}" (Accusatory)'
                k_missed.append(f"Focus on observable behaviors and actionable solutions rather than personal criticism.")
            elif beh_turns:
                k_score = 5 if any(t["asks_question"] for t in turns) else 4
                best_t = beh_turns[0]
                k_evidence = f'Turn {best_t["turn_number"]} (Manager): "{best_t["manager_text"]}"'
                k_positives.append("Focused on observable workplace behaviors, component visibility, and clearing blockers.")
            else:
                k_score = 3
                k_evidence = f'Turn {turns[-1]["turn_number"]} (Manager): "{turns[-1]["manager_text"]}"'
                k_missed.append(f"Co-create clear, actionable next steps and unblock dependencies with {first_name}.")
            k_recommendation = f"Collaborate with {first_name} on actionable next steps and visibility protocols."

        else:
            # General / default behavioral criteria
            blame_turns = [t for t in turns if t["has_accusatory"]]
            if blame_turns:
                k_score = 2
                k_evidence = f'Turn {blame_turns[0]["turn_number"]} (Manager): "{blame_turns[0]["manager_text"]}"'
                k_missed.append(f"Maintain a neutral, constructive tone throughout the discussion with {first_name}.")
            else:
                k_score = 4
                k_evidence = f'Turn 1 (Manager): "{turns[0]["manager_text"]}"'
                k_positives.append(f"Demonstrated constructive leadership communication regarding {kpi_name.lower()}.")
            k_recommendation = f"Ensure statements are specific, evidence-backed, and focused on {kpi_name.lower()}."

        if k_score >= 4 and k_positives:
            strengths.append(k_positives[0])
        elif k_score <= 3 and k_missed:
            improvements.append(k_missed[0])
            suggested_better_responses.append({
                "context": f"{kpi_name} ({first_name}'s conversation context)",
                "suggested_phrase": f"{first_name}, {k_recommendation}"
            })

        kpi_results.append(IndividualKPIResult(
            kpi_id=kpi_id,
            kpi_name=kpi_name,
            kpi_type=rk.get("type", "behavior"),
            weight_percentage=weight,
            score=k_score,
            score_label=SCORE_LABELS[k_score],
            observed=k_observed,
            evidence=k_evidence,
            positive_observations=k_positives or [f"Interacted with {first_name}."],
            missed_opportunities=k_missed,
            improvement_recommendation=k_recommendation
        ))

    # Calculate weighted overall score
    valid_pairs = [(k.score, k.weight_percentage) for k in kpi_results if k.score is not None]
    if valid_pairs:
        total_w = sum(w for _, w in valid_pairs)
        avg_score = sum(s * w for s, w in valid_pairs) / total_w
        overall_percentage = round((avg_score / 5.0) * 100.0, 1)
        overall_score_out_of_5 = round(avg_score, 1)
    else:
        overall_percentage = 0.0
        overall_score_out_of_5 = 0.0

    if overall_percentage >= 80:
        rating = "Proficient Leader / Strong Practice"
    elif overall_percentage >= 65:
        rating = "Meets Expectations"
    else:
        rating = "Developing / Needs Practice"

    if not suggested_better_responses:
        suggested_better_responses = [
            {
                "context": f"Constructive Leadership Dialogue with {first_name}",
                "suggested_phrase": f"{first_name}, I understand the friction you're facing. Let's review the milestones and clear blockers together."
            }
        ]

    target_minutes = scenario.get("duration_minutes") or 15
    target_seconds = target_minutes * 60
    pacing_summary = None
    if duration_seconds is not None and duration_seconds > 0:
        mins = duration_seconds // 60
        secs = duration_seconds % 60
        time_str = f"{mins}m {secs:02d}s"
        duration_ratio = duration_seconds / target_seconds
        last_emp = turns[-1]["employee_prompt"].lower() if turns else ""
        has_agreement = any(k in last_emp for k in ["thank you", "makes sense", "agree", "will update", "i'll update", "sounds good"])
        if duration_ratio < 0.8 and not has_agreement:
            pacing_summary = f"Premature Session Closure ({time_str} / {target_minutes}m target): Session ended before resolving {first_name}'s friction."
        else:
            pacing_summary = f"Session Pacing ({time_str} / {target_minutes}m target)."

    return OverallEvaluationResult(
        scenario_id=scenario_id,
        skill_id=scenario.get("skill_id", "dynamic_skill"),
        overall_percentage=overall_percentage,
        overall_score_out_of_5=overall_score_out_of_5,
        overall_rating=rating,
        kpi_results=kpi_results,
        strengths_summary=list(dict.fromkeys(strengths))[:3] or [f"Engaged constructively with {full_name}."],
        areas_for_improvement=list(dict.fromkeys(improvements))[:3] or [f"Sustain consistent leadership behaviors with {first_name} across all turns."],
        suggested_better_responses=suggested_better_responses[:3],
        feedback_mode="simulated",
        duration_seconds=duration_seconds,
        pacing_summary=pacing_summary
    )
