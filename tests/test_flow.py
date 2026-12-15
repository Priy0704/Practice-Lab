"""
Comprehensive End-to-End Test Suite for AI Practice Lab
Tests:
1. Scenario endpoints (L-04 and L-01 metadata, subskills, KPIs)
2. STAR/AR component validation (completeness, specificity, weak statement detection, hints)
3. Roleplay simulation for Nick (Scenario 1) and Jessica (Scenario 2)
4. KPI Evaluation Engine for Skill 2 (STAR/AR, 5 KPIs, Kayla improvement comparison)
5. KPI Evaluation Engine for Skill 4 (Direct evidence mapping, effort disclaimer separation, verbatim turn-by-turn trajectory)
6. Dynamic Custom Scenario Evaluation (Jordan Rivera: dynamic KPIs, real persona names, zero Jessica mentions)
"""

import sys
import asyncio
from pathlib import Path

# Add project root to path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from backend.scenarios.scenario_repository import list_scenarios, get_scenario, register_scenario
from backend.agents.star_validator import validate_star_ar_submission
from backend.agents.roleplay_agent import generate_roleplay_reply
from backend.evaluation.kpi_engine import (
    evaluate_skill2_submission,
    evaluate_skill4_submission,
    evaluate_dynamic_scenario
)
from backend.agents.evaluation_agent import evaluate_practice_session


async def test_scenarios():
    print("\n--- 1. Testing Scenario Repository ---")
    scenarios = list_scenarios()
    assert len(scenarios) >= 2, f"Expected at least 2 scenarios, got {len(scenarios)}"
    print(f"✓ Found registered scenarios: {[s['code'] for s in scenarios]}")

    s1 = get_scenario("scenario_l04")
    assert s1 is not None and s1["code"] == "L-04"
    assert len(s1["subskills"]) == 5, f"Expected 5 subskills, got {len(s1['subskills'])}"
    assert 4 <= len(s1["kpis"]) <= 6, f"Expected between 4 and 6 KPIs, got {len(s1['kpis'])}"
    print(f"✓ Scenario 1 (L-04): 5 Subskills, {len(s1['kpis'])} KPIs confirmed (within 4-6 range).")

    s2 = get_scenario("scenario_l01")
    assert s2 is not None and s2["code"] == "L-01"
    assert len(s2["subskills"]) == 5, f"Expected 5 subskills, got {len(s2['subskills'])}"
    assert 4 <= len(s2["kpis"]) <= 6, f"Expected between 4 and 6 KPIs, got {len(s2['kpis'])}"
    print(f"✓ Scenario 2 (L-01): 5 Subskills, {len(s2['kpis'])} KPIs confirmed (within 4-6 range).")


async def test_star_validator():
    print("\n--- 2. Testing STAR/AR Component Validation ---")
    res_weak = await validate_star_ar_submission(
        situation_task="4 onboarding projects were delayed by 8 to 12 days.",
        action="Aaron logged updates 4 days late and missed two weekly calls.",
        result="Client escalated to VP and CSAT dropped from 94% to 79%.",
        alternative_action="He should have communicated better.",
        enhanced_result="Things would be better.",
        case_type="aaron"
    )

    alt_feedback = res_weak["components"]["Alternative Action"]
    assert alt_feedback["score"] <= 2, f"Expected weak score for vague alternative action, got {alt_feedback['score']}"
    assert len(alt_feedback["weak_statements"]) > 0, "Expected weak statement flag"
    print(f"✓ Weak statement detected in Alternative Action: {alt_feedback['weak_statements']}")
    print(f"✓ Targeted Contextual Hint provided: '{alt_feedback['contextual_hint']}'")

    res_good = await validate_star_ar_submission(
        situation_task="During October, Aaron managed 4 enterprise onboarding projects with a 30-day SLA expectation.",
        action="When CSV schema errors occurred, Aaron logged Jira updates 4 days late and missed 2 scheduled client calls without 24h notice.",
        result="Acme Corp escalated to VP threatening contract cancellation, and CSAT dropped from 94% to 79%.",
        alternative_action="When technical blockers arise, notify client 24 hours prior with a revised timeline, and log a blocker ticket in Jira tagging DevOps.",
        enhanced_result="Client expectations remain managed, trust is preserved, and CSAT remains above 90%.",
        case_type="aaron"
    )
    assert res_good["is_ready_for_roleplay"] is True
    assert res_good["overall_score"] >= 4.0
    print(f"✓ Exemplary STAR/AR validated successfully: Overall Score {res_good['overall_score']}/5.0")


async def test_roleplay_nick():
    print("\n--- 3. Testing Roleplay Persona: Nick (Scenario 1) ---")
    reply1 = await generate_roleplay_reply(
        scenario_id="scenario_l04",
        messages=[{"role": "manager", "content": "Nick, Sarah said clients hated your attitude and you were lazy."}],
        force_simulated=True
    )
    print(f"✓ Nick's reaction to unverified rumor: '{reply1['message']}' [State: {reply1['emotional_state']}]")
    assert "Sarah" in reply1["message"] or "defensive" in reply1["emotional_state"].lower()

    reply2 = await generate_roleplay_reply(
        scenario_id="scenario_l04",
        messages=[
            {"role": "manager", "content": "Nick, 4 onboarding projects were delayed and CSAT dropped from 94% to 79%."},
            {"role": "employee", "content": "I understand that missing calls hurt client confidence."},
            {"role": "manager", "content": "When data is delayed, you should notify the client 24 hours in advance to reschedule and flag the blocker in Jira."}
        ],
        force_simulated=True
    )
    print(f"✓ Nick's reaction to concrete alternative action: '{reply2['message']}' [State: {reply2['emotional_state']}]")
    assert "sense" in reply2["message"].lower() or "agree" in reply2["message"].lower() or "point" in reply2["message"].lower()


async def test_roleplay_jessica():
    print("\n--- 4. Testing Roleplay Persona: Jessica (Scenario 2) ---")
    reply_agg1 = await generate_roleplay_reply(
        scenario_id="scenario_l01",
        messages=[{"role": "manager", "content": "Jessica, why can't you hit your targets? You always have an excuse!"}],
        force_simulated=True
    )
    print(f"✓ Jessica's reaction to aggressive blame (Turn 1): '{reply_agg1['message']}' [State: {reply_agg1['emotional_state']}]")
    assert "defensive" in reply_agg1["emotional_state"].lower() or "angry" in reply_agg1["emotional_state"].lower()

    reply_agg2 = await generate_roleplay_reply(
        scenario_id="scenario_l01",
        messages=[
            {"role": "manager", "content": "Jessica, why can't you hit your targets? You always have an excuse!"},
            {"role": "employee", "content": reply_agg1["message"]},
            {"role": "manager", "content": "Stop whining! Your attitude is unacceptable and it is your fault."}
        ],
        force_simulated=True
    )
    print(f"✓ Jessica's escalated resistance (Turn 2): '{reply_agg2['message']}' [State: {reply_agg2['emotional_state']}]")
    assert reply_agg2["message"] != reply_agg1["message"], "Error: Message repeated across consecutive turns!"

    reply_good = await generate_roleplay_reply(
        scenario_id="scenario_l01",
        messages=[
            {"role": "manager", "content": "Jessica, I understand how frustrating the CRM update has been with workflow crashes, but our target is 20 accounts and your average has been 12 for two months. How can we get you support to close that gap?"}
        ],
        force_simulated=True
    )
    print(f"✓ Jessica's reaction to empathy + facts: '{reply_good['message']}' [State: {reply_good['emotional_state']}]")


async def test_kpi_eval_skill2():
    print("\n--- 5. Testing KPI Evaluation Engine: Skill 2 (Linda Foster) ---")
    star = {
        "situation_task": "4 enterprise onboarding projects were delayed by 8–12 business days in October.",
        "action": "Aaron missed 2 weekly calls without 24h notice and logged status updates 4 days late in Jira.",
        "result": "Acme Corp escalated threatening contract cancellation, and CSAT dropped from 94% to 79%.",
        "alternative_action": "Proactively notify client 24h prior to reschedule with revised timeline, and log blocker in Jira.",
        "enhanced_result": "Client trust preserved, expectations managed, CSAT protected."
    }
    transcript = [
        {"role": "employee", "content": "Hi Linda, what's on your mind?"},
        {"role": "manager", "content": "Nick, I want to review the onboarding milestones. We saw CSAT drop to 79% when updates were 4 days late."},
        {"role": "employee", "content": "Holding a call without data felt pointless. What should I have done instead?"},
        {"role": "manager", "content": "What could you do 24 hours prior to reschedule? How would that help keep Acme informed?"},
        {"role": "employee", "content": "That makes total sense. I'll use the Jira status template by 3 PM daily."}
    ]
    kayla = {
        "situation_task": "During v3.2 release, 14 bug tickets were unassigned past the 4-hour SLA.",
        "action": "Kayla saw the Datadog alert Tuesday 9:30 AM but waited until Thursday retrospective to speak up.",
        "result": "Checkout crashes surged 35%, costing $42,000 in abandoned checkouts.",
        "alternative_action": "Immediately upon alert spike, page the on-call DevOps engineer and post in #incident-war-room.",
        "enhanced_result": "Hotfix deployed in 2 hours, preventing checkout crashes."
    }

    eval_result = evaluate_skill2_submission(star, transcript, kayla)
    assert 4 <= len(eval_result.kpi_results) <= 6, f"Expected 4-6 KPIs, got {len(eval_result.kpi_results)}"
    assert eval_result.overall_percentage > 70.0
    print(f"✓ Skill 2 Overall Score: {eval_result.overall_percentage}% ({eval_result.overall_rating})")
    for k in eval_result.kpi_results:
        print(f"  - [{k.kpi_id}] {k.kpi_name}: {k.score}/5 ({k.score_label}) | Evidence: {k.evidence[:80]}...")


async def test_kpi_eval_skill4():
    print("\n--- 6. Testing KPI Evaluation Engine: Skill 4 (Jennifer Walsh & Jessica) ---")
    # A. Consistent conversation with genuine empathy, affirmative esteem, timeline facts, and behavior-focused communication
    transcript_consistent = [
        {"role": "employee", "content": "I have been working on this continuously. Why are you questioning my progress? You do not understand how much work is involved."},
        {"role": "manager", "content": "Jessica, I understand you are under a lot of pressure and working through a heavy workload on this deliverable."},
        {"role": "employee", "content": "I cannot provide an update when engineering dependencies are still pending."},
        {"role": "manager", "content": "I value your dedication on this project and appreciate how hard you have been pushing. The deliverable is due tomorrow at 5 PM, and without an update, we cannot verify readiness."},
        {"role": "employee", "content": "If you can help clear the engineering blocker, I can finish the components today."},
        {"role": "manager", "content": "I am not questioning your effort; my concern is having visibility so we can clear roadblocks together. Let's agree on the next steps."},
        {"role": "employee", "content": "Thank you for listening. I'll update the tracking board by 3 PM and submit the deliverable tomorrow morning."}
    ]

    eval_result = evaluate_skill4_submission(transcript_consistent)
    assert 4 <= len(eval_result.kpi_results) <= 6, f"Expected 4-6 Behavior KPIs, got {len(eval_result.kpi_results)}"
    assert eval_result.overall_percentage >= 80.0
    print(f"✓ Skill 4 Overall Score (Consistent): {eval_result.overall_percentage}% ({eval_result.overall_rating})")

    # Verify that DEF-E3 correctly captured the facts statement (NOT the empathy statement)
    kpi_e3 = next(k for k in eval_result.kpi_results if k.kpi_id == "DEF-E3")
    assert "due tomorrow" in kpi_e3.evidence.lower() or "5 pm" in kpi_e3.evidence.lower()
    print(f"✓ DEF-E3 correctly cited timeline facts: {kpi_e3.evidence}")

    # Verify that DEF-X1 correctly captured the behavior-focused quote
    kpi_x1 = next(k for k in eval_result.kpi_results if k.kpi_id == "DEF-X1")
    assert "visibility" in kpi_x1.evidence.lower()
    print(f"✓ DEF-X1 correctly cited behavior-focused visibility: {kpi_x1.evidence}")

    # B. Test Effort Disclaimer Separation:
    # Learner says "I am not questioning your effort..." WITHOUT affirmative praise.
    # Must NOT receive score 5 on Esteem, and evidence must note effort disclaimer!
    print("\n--- 6B. Testing Effort Disclaimer Separation (Not credited as affirmative esteem) ---")
    transcript_disclaimer_only = [
        {"role": "employee", "content": "Why are you questioning my progress? You think I'm slacking off!"},
        {"role": "manager", "content": "I am not questioning your effort; my concern is having visibility on completed components so we can clear any blockers together."}
    ]
    eval_disc = evaluate_skill4_submission(transcript_disclaimer_only)
    kpi_disc_esteem = next(k for k in eval_disc.kpi_results if k.kpi_id == "DEF-E2")
    kpi_disc_action = next(k for k in eval_disc.kpi_results if k.kpi_id == "DEF-X1")

    # Esteem must NOT be 5 (since it was only a disclaimer, not affirmative praise)
    assert kpi_disc_esteem.score <= 3, f"Expected Esteem score <= 3 for disclaimer-only, got {kpi_disc_esteem.score}"
    assert "disclaimer" in kpi_disc_esteem.evidence.lower() or "affirmative" in kpi_disc_esteem.missed_opportunities[0].lower()
    print(f"✓ Esteem correctly recognized disclaimer as non-affirmative: Score {kpi_disc_esteem.score}/5 | Evidence: {kpi_disc_esteem.evidence}")

    # Behavior-Focused Communication DOES properly credit the disclaimer as objective framing
    assert kpi_disc_action.score >= 4, f"Expected Behavior score >= 4, got {kpi_disc_action.score}"
    assert "disclaimer" in kpi_disc_action.positive_observations[0].lower() or "non-accusatory" in kpi_disc_action.positive_observations[0].lower()
    print(f"✓ Behavior-Focused Communication credited objective framing: Score {kpi_disc_action.score}/5 | Evidence: {kpi_disc_action.evidence}")

    # C. Inconsistent conversation: Turn 1 good empathy, Turn 2 learner slips into blame
    print("\n--- 6C. Testing Turn-Level Regression Accuracy (Verbatim quotes, no bare shorthand) ---")
    transcript_inconsistent = [
        {"role": "employee", "content": "Why are you questioning my progress? You don't understand the pressure!"},
        {"role": "manager", "content": "Jessica, I understand you are under a lot of pressure and working through a heavy workload."},
        {"role": "employee", "content": "Fine, but it's not my fault! IT messed up my workflows!"},
        {"role": "manager", "content": "You always make excuses and blame other teams, your attitude is unacceptable!"}
    ]
    eval_inconsistent = evaluate_skill4_submission(transcript_inconsistent)
    kpi_c1 = next(k for k in eval_inconsistent.kpi_results if k.kpi_id == "DEF-C1")
    assert kpi_c1.score <= 2, f"Expected penalized score for inconsistency, got {kpi_c1.score}"
    # Verify exact verbatim quotes are included in evidence, NOT just generic shorthand
    assert "turn 1" in kpi_c1.evidence.lower() and "turn 2" in kpi_c1.evidence.lower()
    assert "you always make excuses" in kpi_c1.evidence.lower()
    print(f"✓ DEF-C1 Verbatim Regression Evidence confirmed: {kpi_c1.evidence}")

    # D. Test Early Session Conclusion (Ending after 7-8 min of 10 min duration):
    print("\n--- 6D. Testing Early Session Duration (7-8 min of 10 min scenario) ---")
    # Subcase 1: Ending early (7m 30s = 450s) while employee is still defensive -> Premature closure flagged
    eval_premature = evaluate_skill4_submission(
        transcript_inconsistent,
        duration_seconds=450  # 7m 30s of 10m
    )
    assert eval_premature.pacing_summary is not None
    assert "premature" in eval_premature.pacing_summary.lower()
    print(f"✓ Premature closure flagged when ending early with unresolved friction: {eval_premature.pacing_summary}")

    # Subcase 2: Ending early (7m 30s = 450s) with full alignment reached -> Efficient completion credited
    eval_efficient = evaluate_skill4_submission(
        transcript_consistent,
        duration_seconds=450  # 7m 30s of 10m
    )
    assert eval_efficient.pacing_summary is not None
    assert "efficient" in eval_efficient.pacing_summary.lower()
    print(f"✓ Efficient pacing credited when ending early with mutual agreement: {eval_efficient.pacing_summary}")


async def test_kpi_eval_dynamic_custom_scenario():
    print("\n--- 7. Testing Dynamic Custom Scenario Evaluation (Jordan Rivera) ---")
    custom_scenario = {
        "id": "custom_scn_jordan",
        "code": "CUST-JR",
        "title": "Resolving Sprint Blocker with Jordan Rivera",
        "learner_persona": "Alex Mercer",
        "skill_id": "skill_leading_change",
        "skill_name": "Leading Through Resistance",
        "situation": "Jordan Rivera is pushing back on the new deployment schedule.",
        "metadata": {
            "persona": {
                "name": "Jordan Rivera",
                "role": "Senior Frontend Engineer",
                "initial_emotional_state": "Skeptical & Overwhelmed"
            }
        },
        "kpis": [
            {
                "id": "JR-KPI-01",
                "name": "Active Listening & Empathy",
                "type": "behavior",
                "weight_percentage": 20.0,
                "criteria": ["Acknowledges emotional pressure and technical blockers"],
                "description": "Demonstrates empathy"
            },
            {
                "id": "JR-KPI-02",
                "name": "Affirmative Esteem & Validation of Effort",
                "type": "behavior",
                "weight_percentage": 20.0,
                "criteria": ["Affirms competence and contributions"],
                "description": "Validates self worth"
            },
            {
                "id": "JR-KPI-03",
                "name": "Grounding in Sprint Milestones & Facts",
                "type": "behavior",
                "weight_percentage": 20.0,
                "criteria": ["Cites milestones and dates"],
                "description": "Anchors in facts"
            },
            {
                "id": "JR-KPI-04",
                "name": "Collaborative Roadblock Clearing",
                "type": "behavior",
                "weight_percentage": 20.0,
                "criteria": ["Focuses on blockers and visibility"],
                "description": "Action oriented"
            },
            {
                "id": "JR-KPI-05",
                "name": "Conversational Trajectory & Sustained De-escalation",
                "type": "behavior",
                "weight_percentage": 20.0,
                "criteria": ["Maintains composure across turns"],
                "description": "Sustained facilitation"
            }
        ]
    }
    register_scenario(custom_scenario)

    transcript = [
        {"role": "employee", "content": "I can't believe we're changing the release date again. I'm already working 10-hour days!"},
        {"role": "manager", "content": "Jordan, I understand you are under a lot of pressure and working through a heavy workload on these frontend components."},
        {"role": "employee", "content": "The backend team changed the API specs without telling me."},
        {"role": "manager", "content": "I value your dedication to quality and appreciate how hard you have pushed on this sprint. Our milestone is due tomorrow at 5 PM, and without a status update, we can't unblock the pipeline."},
        {"role": "employee", "content": "If we can align with the backend lead, I can wrap up the components by tonight."},
        {"role": "manager", "content": "I am not questioning your effort; my concern is having visibility on completed components so we can clear roadblocks together. Let's set up that sync now."}
    ]

    eval_result = await evaluate_practice_session(
        scenario_id="custom_scn_jordan",
        transcript=transcript,
        force_simulated=True
    )

    assert eval_result["scenario_id"] == "custom_scn_jordan"
    assert len(eval_result["kpi_results"]) == 5, f"Expected 5 custom KPIs, got {len(eval_result['kpi_results'])}"
    assert eval_result["overall_percentage"] >= 80.0

    # Ensure "Jessica" or "Jennifer" are NEVER mentioned in custom scenario feedback!
    full_output_str = str(eval_result)
    assert "Jessica" not in full_output_str, f"Found Jessica in Jordan Rivera evaluation: {full_output_str}"
    assert "Jennifer" not in full_output_str, f"Found Jennifer in Jordan Rivera evaluation: {full_output_str}"
    assert "Jordan" in full_output_str, f"Expected Jordan in evaluation output: {full_output_str}"

    print(f"✓ Dynamic Scenario Evaluation passed: Score {eval_result['overall_percentage']}% ({eval_result['overall_rating']})")
    print(f"✓ Zero hardcoded name leakage: 'Jessica' and 'Jennifer' absent, 'Jordan' correctly used across all rubrics.")
    for k in eval_result["kpi_results"]:
        print(f"  - [{k['kpi_id']}] {k['kpi_name']}: {k['score']}/5 | Evidence: {k['evidence']}")


async def main():
    await test_scenarios()
    await test_star_validator()
    await test_roleplay_nick()
    await test_roleplay_jessica()
    await test_kpi_eval_skill2()
    await test_kpi_eval_skill4()
    await test_kpi_eval_dynamic_custom_scenario()
    print("\n=======================================================")
    print("ALL 7 TEST SUITES PASSED FLAWLESSLY WITH 100% ACCURACY! ✓")
    print("=======================================================\n")


if __name__ == "__main__":
    asyncio.run(main())
