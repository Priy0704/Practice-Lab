"""
Scenario Repository for AI Practice Lab
Contains configurations for:
- Scenario 1: L-04 Linda Foster (Skill 2 - Document Performance with STAR/AR)
- Scenario 2: L-01 Jennifer Walsh (Skill 4 - Respond to Defensive Reactions)
"""

from typing import List, Dict, Any, Optional
from pydantic import BaseModel


class Subskill(BaseModel):
    id: str
    name: str
    description: str


class KPIDefinition(BaseModel):
    id: str
    name: str
    type: str  # "skill2", "common", "specific"
    weight_percentage: float
    applicable_subskills: List[str]
    criteria: List[str]
    description: str


class ScenarioConfig(BaseModel):
    id: str
    code: str
    title: str
    experience: str
    learner_persona: str
    learner_state: str
    skill_id: str
    skill_name: str
    situation: str
    what_learner_needs_to_learn: str
    expected_outcome: str
    subskills: List[Subskill]
    kpis: List[KPIDefinition]
    metadata: Dict[str, Any]
    duration_minutes: Optional[int] = 15
    learning_objectives: Optional[List[str]] = None
    success_criteria: Optional[List[str]] = None
    business_context: Optional[Dict[str, Any]] = None
    learner_context: Optional[Dict[str, Any]] = None


SCENARIOS_DATA: Dict[str, Dict[str, Any]] = {
    "scenario_l04": {
        "id": "scenario_l04",
        "code": "L-04",
        "title": "Scenario 1 – L-04: Linda Foster",
        "experience": "Practice",
        "learner_persona": "Linda Foster",
        "learner_state": "Strong knowledge, weak practice",
        "skill_id": "skill_2",
        "skill_name": "Skill 2 – Document Performance with STAR/AR",
        "situation": (
            "Linda completed classroom training and scored well in knowledge checks. "
            "However, she struggles to write effective STAR examples. She gives vague alternative actions "
            "rather than asking the employee what they could have done differently."
        ),
        "what_learner_needs_to_learn": "Applying STAR/AR in real performance conversations.",
        "expected_outcome": "Linda can construct specific, evidence-based STAR/AR examples and use them in actual performance discussions.",
        "duration_minutes": 15,
        "learning_objectives": [
            "Distinguish objective operational data from subjective hearsay",
            "Identify why and how to document performance promptly",
            "Structure feedback into Situation/Task, Action, and Result (STAR)",
            "Co-create actionable Alternative Actions (AR) with the employee",
            "Present STAR/AR constructively without putting employee on defensive"
        ],
        "success_criteria": [
            "Cites verified operational timeline (e.g. 4-day ticket lag) instead of hearsay",
            "Asks the employee for their perspective on alternative actions",
            "Establishes concrete follow-up documentation and business impact"
        ],
        "business_context": {
            "situation": "Enterprise customer onboarding migrations are experiencing 8–12 day delays.",
            "problem": "Linda struggles to write concrete STAR examples and relies on vague alternative actions.",
            "stakeholders": ["Linda Foster (Manager)", "Nick (Operations Specialist)", "Enterprise Clients"],
            "impact": "Client escalations to VP Sales and delayed customer go-lives."
        },
        "learner_context": {
            "learner_id": "LEARNER_002",
            "role": "People Manager",
            "management_experience": "Developing Manager",
            "proficiency_level": "Strong knowledge, weak practice",
            "previously_struggled_with": [
                "Writing concrete alternative actions",
                "Over-relying on hearsay",
                "Failing to ask employee for their perspective"
            ]
        },
        "subskills": [
            {
                "id": "s2_data_types",
                "name": "Operational versus behavioural performance data",
                "description": "Distinguishing measurable operational metrics (e.g. ticket response times, error rates) from observed workplace behavioural data (e.g. communication style, engagement in standups)."
            },
            {
                "id": "s2_why_how_document",
                "name": "Why and how to document performance",
                "description": "Recording objective, verifiable evidence promptly with context rather than relying on delayed recall, hearsay, or emotional impressions."
            },
            {
                "id": "s2_write_star_ar",
                "name": "Writing STAR and STAR/AR",
                "description": "Structuring performance documentation into Situation/Task, Action, Result, Alternative Action, and Enhanced Result with concrete, non-vague details."
            },
            {
                "id": "s2_third_party",
                "name": "Using third-party feedback",
                "description": "Validating input from peers, clients, or cross-functional leads as secondary input to investigate rather than unquestioned absolute fact."
            },
            {
                "id": "s2_present_star",
                "name": "Presenting a STAR to the person in the discussion",
                "description": "Delivering the STAR/AR example clearly and objectively in a 1-on-1 meeting, explaining business impact while inviting the employee's perspective."
            }
        ],
        "kpis": [
            {
                "id": "S2-KPI-01",
                "name": "Operational vs. Behavioural Data Types",
                "type": "skill2",
                "weight_percentage": 20.0,
                "applicable_subskills": ["s2_data_types", "s2_why_how_document"],
                "criteria": [
                    "Identifies operational and behavioural information correctly",
                    "Cites verifiable metrics (e.g. 4-day ticket lag, CSAT drop to 79%)",
                    "Distinguishes hard data from personal impressions"
                ],
                "description": "Measures how effectively the learner gathers and documents verifiable facts, operational metrics, and behavioural observations without confusing opinions with facts."
            },
            {
                "id": "S2-KPI-02",
                "name": "STAR Documentation Completeness & Specificity",
                "type": "skill2",
                "weight_percentage": 20.0,
                "applicable_subskills": ["s2_write_star_ar"],
                "criteria": [
                    "Situation/Task: Clear context, dates, and objective expectations",
                    "Action: Specific actions taken by the employee (not generic descriptions)",
                    "Result: Measurable operational and team business impact"
                ],
                "description": "Evaluates the foundational STAR components for factual completeness, non-vague description, and causal clarity."
            },
            {
                "id": "S2-KPI-03",
                "name": "Third-Party Hearsay vs. Verified Facts",
                "type": "skill2",
                "weight_percentage": 20.0,
                "applicable_subskills": ["s2_third_party"],
                "criteria": [
                    "Validates secondary stakeholder comments against actual operational logs",
                    "Avoids presenting unverified rumors or complaints as indisputable truth",
                    "Addresses employee pushback constructively when third-party input is disputed"
                ],
                "description": "Assesses ability to investigate third-party feedback objectively rather than accepting hearsay at face value."
            },
            {
                "id": "S2-KPI-04",
                "name": "Collaborative Alternative Actions (AR)",
                "type": "skill2",
                "weight_percentage": 20.0,
                "applicable_subskills": ["s2_write_star_ar", "s2_present_star"],
                "criteria": [
                    "Invites employee perspective ('What could you do differently next time?')",
                    "Refines alternative actions from generic advice into concrete protocols",
                    "Establishes a realistic enhanced result with the employee"
                ],
                "description": "Measures whether the learner co-creates actionable alternative behaviors with the employee rather than dictating solutions."
            },
            {
                "id": "S2-KPI-05",
                "name": "Conversational Trajectory & Non-Defensive Delivery",
                "type": "skill2",
                "weight_percentage": 20.0,
                "applicable_subskills": ["s2_present_star"],
                "criteria": [
                    "Maintains composure and constructive posture across consecutive turns",
                    "Does not slip into vague criticism or defensiveness when the employee pushes back",
                    "Sustains evidence-based facilitation throughout the entire discussion"
                ],
                "description": "Evaluates turn-by-turn conversational consistency, ensuring the learner does not start well but regress under pressure."
            }
        ],
        "metadata": {
            "aaron_case": {
                "employee_name": "Aaron Vance",
                "employee_role": "Enterprise Client Onboarding Specialist",
                "department": "Customer Success & Operations",
                "tenure": "14 months",
                "summary": (
                    "Over the past 3 weeks, 4 enterprise onboarding projects were delayed by 8 to 12 business days. "
                    "One premier client (Acme Global) escalated lack of status updates and threatened contract cancellation. "
                    "Review the operational data, behavioural observations, third-party input, and Aaron's stated perspective."
                ),
                "operational_data": [
                    "Jira onboarding board audit: 4 onboarding projects delayed by 8–12 business days past SLA milestone.",
                    "CRM audit logs: Status updates were logged 4 days late on average; 2 weekly client check-in calls (Acme Corp & Zenith Retail) were missed without 24h cancellation notice.",
                    "Onboarding 30-day CSAT score dropped from 94% to 79% for Aaron's assigned cohort.",
                    "Milestone delivery checklist completion rate fell from 98% in Q2 to 71% in October."
                ],
                "behavioural_data": [
                    "In Tuesday's team standup, when asked about Acme's delayed data migration, Aaron brushed off the question saying 'Clients take forever to send CSV files anyway.'",
                    "Did not flag roadblocks or request help from technical integration engineers until client escalated to VP.",
                    "Observed working in isolation and appeared visibly frustrated when peers asked for status handoffs."
                ],
                "third_party_feedback": [
                    "Email from Sarah Jenkins (VP Client Sales): 'Acme Corp's VP escalated that they hadn't heard from Aaron in 6 days during critical migration. They felt completely abandoned.' [Note: Third-party sentiment; needs verification against actual communication logs]",
                    "Slack note from DevOps Lead Dave: 'Aaron submitted the schema mapping ticket 3 days after client approved specifications.'"
                ],
                "employee_perspective": (
                    "Aaron privately told a coworker: 'Management dumped 6 enterprise accounts on me simultaneously with new custom SSO setups. "
                    "I was swamped debugging bad CSV formats and didn't want to hold useless weekly calls when there was no new data to show.'"
                )
            },
            "nick_persona": {
                "name": "Nick",
                "role": "Team Member / Peer receiving performance discussion",
                "initial_greeting": "Hi Linda, thanks for pulling me in. I know you wanted to talk through the onboarding situation and recent project milestones. What's on your mind?",
                "temperament": "Realistic, slightly defensive if attacked with generic claims, responsive to concrete facts",
                "guidelines": [
                    "React naturally like an employee receiving performance feedback in a live 1-on-1 meeting.",
                    "NEVER repeat the same response, sentence, objection, or explanation across consecutive turns.",
                    "Acknowledge relevant points made by Linda instead of ignoring them.",
                    "Introduce new operational contexts (CSV schema mismatches, juggling 6 accounts) as the conversation advances.",
                    "If Linda makes vague statements like 'You need to communicate better', push back: 'What specifically do you mean? Can you give me an example?'",
                    "If Linda cites third-party rumors without facts, push back: 'Sarah wasn't on those customer calls, so that's not the full picture.'",
                    "If Linda cites verified operational facts and explains business impact, acknowledge the issue honestly.",
                    "Be open to exploring alternative actions when asked for input, and evaluate proposed solutions realistically."
                ]
            },
            "kayla_case": {
                "employee_name": "Kayla Chen",
                "employee_role": "QA Test & Release Specialist",
                "department": "Engineering Quality Assurance",
                "summary": (
                    "During the mobile app v3.2 release cycle, critical regression bug triage was delayed by 48 hours, "
                    "causing unaddressed checkout crashes to hit production for 3 enterprise clients."
                ),
                "operational_data": [
                    "14 high-severity bug tickets remained in 'Unassigned' queue for 48 hours past the 4-hour SLA.",
                    "Customer checkout crash reports surged by 35% within 24 hours of v3.2 deployment.",
                    "Hotfix patch deployment took 3 days instead of standard 4-hour turnaround, costing an estimated $42,000 in abandoned checkouts."
                ],
                "behavioural_data": [
                    "Kayla noticed the crash alert spike in the Datadog monitoring dashboard on Tuesday 9:30 AM but did not post an alert in the #incident-war-room channel.",
                    "Waited until the scheduled Thursday retrospective to bring up the unassigned bug backlog, stating she assumed backend engineers were already aware."
                ],
                "third_party_feedback": [
                    "DevOps Lead Marcus stated: 'We could have hotfixed the checkout memory leak within 2 hours on Tuesday if QA had paged the on-call engineer instead of sitting on the tickets.' [Verify timeline against Datadog alert timestamps]"
                ],
                "employee_perspective": (
                    "Kayla stated: 'The release pipeline was marked green by CI/CD, and the ticket queue had confusing tags from the external vendor. I didn't want to trigger a false alarm panic.'"
                )
            }
        }
    },
    "scenario_l01": {
        "id": "scenario_l01",
        "code": "L-01",
        "title": "Scenario 2 – L-01: The Missed Deadline Conversation",
        "experience": "Practice",
        "learner_persona": "Jennifer Walsh",
        "learner_state": "State A – Foundation",
        "skill_id": "skill_4",
        "skill_name": "Skill 4 – Respond to Defensive Reactions",
        "situation": (
            "You are a first-time manager. Your employee Jessica has a critical project deliverable due tomorrow, "
            "but you have not received any progress update (following 2 months of missed weekly targets). "
            "When you raise the concern, Jessica becomes defensive. You must address the missed update, acknowledge her concerns with empathy and esteem, "
            "return the conversation to facts, and guide her towards an actionable agreement without backing off."
        ),
        "what_learner_needs_to_learn": "How to respond when an employee becomes defensive, emotional or starts blaming external factors.",
        "expected_outcome": "Jennifer learns to acknowledge emotions without abandoning performance expectations.",
        "duration_minutes": 10,
        "learning_objectives": [
            "Recognize defensive reactions and sidetracking early",
            "Acknowledge the employee's feelings and circumstances using empathy",
            "Maintain and protect employee self-worth (esteem)",
            "Return the conversation to facts and expectations",
            "Keep the conversation constructive and agree on a clear next step"
        ],
        "success_criteria": [
            "The learner does not abandon the conversation prematurely",
            "The learner responds to the employee's workload concerns with empathy",
            "The learner maintains the deliverable expectation without backing off",
            "The learner works towards an actionable, collaborative agreement"
        ],
        "business_context": {
            "situation": "A critical project deliverable is due tomorrow.",
            "problem": "The manager has not received a progress update following 2 months of missed weekly targets.",
            "stakeholders": ["Jennifer Walsh (Manager)", "Jessica Ruiz (Direct Report)", "Sales Leadership"],
            "impact": "Delivery deadline jeopardized and client commitments at risk."
        },
        "learner_context": {
            "learner_id": "LEARNER_001",
            "role": "People Manager",
            "management_experience": "First-time Manager",
            "proficiency_level": "Beginner / Foundation",
            "previously_struggled_with": [
                "Handling defensive responses",
                "Maintaining difficult conversations",
                "Avoiding premature closure of conversations"
            ]
        },
        "subskills": [
            {
                "id": "s4_sidetracking",
                "name": "The person sidetracks or derails the meeting",
                "description": "Recognizing when the employee attempts to divert conversation to unrelated issues (e.g. company budget, other team members, legacy grievances) and gently redirecting to the core topic."
            },
            {
                "id": "s4_emotional_blaming",
                "name": "Emotional or blaming reactions",
                "description": "Handling outbursts, anger, accusations against tools or colleagues, and external attribution without reciprocating hostility or giving in."
            },
            {
                "id": "s4_agree_to_end",
                "name": "The person agrees just to end the meeting",
                "description": "Identifying hollow, superficial compliance ('Fine, whatever you say Jennifer') and testing for genuine understanding, alignment, and actionable commitment."
            },
            {
                "id": "s4_empathy_esteem",
                "name": "Use empathy and esteem",
                "description": "Demonstrating genuine validation of the employee's feelings and maintaining their self-worth while holding the performance standard firm."
            },
            {
                "id": "s4_own_emotions",
                "name": "Manage your own emotions and return to the facts",
                "description": "Staying calm, centered, and objective when provoked; anchoring the conversation in concrete verifiable facts rather than personal opinions."
            }
        ],
        "kpis": [
            {
                "id": "DEF-E1",
                "name": "Empathy & Active Listening",
                "type": "behavior",
                "weight_percentage": 20.0,
                "applicable_subskills": ["s4_empathy_esteem"],
                "criteria": [
                    "Acknowledges the employee's feelings, heavy workload, and challenging circumstances",
                    "Demonstrates active listening and validates emotional pressure without conceding business standards"
                ],
                "description": "Acknowledges the employee's feelings, heavy workload, and challenging circumstances."
            },
            {
                "id": "DEF-E2",
                "name": "Esteem & Validation of Effort",
                "type": "behavior",
                "weight_percentage": 20.0,
                "applicable_subskills": ["s4_empathy_esteem"],
                "criteria": [
                    "Maintains employee self-worth and validates ongoing effort rather than questioning competence",
                    "Reinforces past contributions and shows belief in their ability to deliver"
                ],
                "description": "Maintains employee self-worth and validates ongoing effort rather than questioning competence."
            },
            {
                "id": "DEF-E3",
                "name": "Return to Facts & Timelines",
                "type": "behavior",
                "weight_percentage": 20.0,
                "applicable_subskills": ["s4_own_emotions", "s4_sidetracking"],
                "criteria": [
                    "Refocuses dialogue on observable timeline facts: deliverable is due tomorrow and update is required",
                    "Redirects deflections and sidetracking back to the core deliverable"
                ],
                "description": "Refocuses dialogue on observable timeline facts: deliverable is due tomorrow and update is required."
            },
            {
                "id": "DEF-X1",
                "name": "Behavior-Focused Communication",
                "type": "behavior",
                "weight_percentage": 20.0,
                "applicable_subskills": ["s4_emotional_blaming", "s4_agree_to_end"],
                "criteria": [
                    "Focuses on specific observable actions and avoids personal blame or accusatory framing",
                    "Tests superficial agreement to establish concrete, collaborative commitments"
                ],
                "description": "Focuses on specific observable actions and avoids personal blame or accusatory framing."
            },
            {
                "id": "DEF-C1",
                "name": "Conversational Trajectory & Sustained De-escalation",
                "type": "behavior",
                "weight_percentage": 20.0,
                "applicable_subskills": ["s4_emotional_blaming", "s4_agree_to_end"],
                "criteria": [
                    "Maintains composure, empathy, and objective focus consistently across turns rather than regressing when challenged",
                    "Does not abandon the conversation prematurely or slip into blame when the employee pushes back again",
                    "Sustains the de-escalation posture to reach authentic collaborative alignment"
                ],
                "description": "Evaluates consistency across consecutive turns: checks whether the learner starts well but slips when resistance persists."
            }
        ],
        "metadata": {
            "jessica_persona": {
                "name": "Jessica Ruiz",
                "role": "Direct Report / Account Executive",
                "initial_emotional_state": "Defensive",
                "personality_traits": ["Frustrated", "Sensitive to criticism", "Concerned about workload"],
                "known_facts": [
                    "A project deliverable is due tomorrow.",
                    "The manager has not received any progress update."
                ],
                "hidden_motivations": [
                    "Feels that her heavy workload is not being recognized.",
                    "Believes the manager is blaming her without understanding the situation."
                ],
                "sample_objections": [
                    "I have been working on this continuously. Why are you questioning my progress?",
                    "You do not understand how much work is involved.",
                    "I cannot provide an update when other dependencies are still pending."
                ],
                "persona_constraints": [
                    "NEVER repeat the same response, sentence, objection, or explanation across consecutive turns.",
                    "Read and understand Jennifer's latest response and acknowledge relevant points.",
                    "Do not become cooperative immediately. Maintain realistic resistance until Jennifer demonstrates effective leadership.",
                    "Gradually introduce new information (waiting on engineering API credentials, 10-hour days) as the conversation advances.",
                    "If Jennifer demonstrates empathy, gradually reduce defensiveness.",
                    "If Jennifer dismisses concerns or repeatedly blames, increase resistance naturally across turns.",
                    "Do not coach the learner while acting as the employee.",
                    "Do not reveal internal persona state or evaluation scores."
                ],
                "initial_greeting": "I have been working on this continuously. Why are you questioning my progress? You don't understand how much work is involved here."
            },
            "evaluation_behaviors": [
                {
                    "behavior_id": "DEF-E1",
                    "behavior_name": "Empathy",
                    "description": "Acknowledges the employee's feelings, heavy workload, and circumstances.",
                    "fix_hint": "Acknowledge the pressure directly: 'I understand you are under a lot of pressure and working through heavy workload.'"
                },
                {
                    "behavior_id": "DEF-E2",
                    "behavior_name": "Esteem",
                    "description": "Maintains employee self-worth and validates ongoing effort rather than questioning their commitment.",
                    "fix_hint": "Validate their effort: 'I value your dedication on this project and appreciate how hard you have been pushing.'"
                },
                {
                    "behavior_id": "DEF-E3",
                    "behavior_name": "Return to facts",
                    "description": "Refocuses dialogue on observable timeline facts: deliverable is due tomorrow and an update is required.",
                    "fix_hint": "Anchor back in facts: 'The deliverable is due tomorrow at 5 PM, and without an update, we cannot verify readiness.'"
                },
                {
                    "behavior_id": "DEF-X1",
                    "behavior_name": "Behavior-focused communication",
                    "description": "Focuses on specific observable actions and avoids personal blame or accusatory framing.",
                    "fix_hint": "Use neutral framing: 'I am not questioning your effort; my concern is that we need visibility on completed components.'"
                }
            ]
        }
    }
}


def get_scenario(scenario_id: str) -> Optional[Dict[str, Any]]:
    return SCENARIOS_DATA.get(scenario_id)


def register_scenario(scenario: Dict[str, Any]) -> Dict[str, Any]:
    """Registers a dynamically generated or custom scenario."""
    scn_id = scenario.get("id")
    if not scn_id:
        scn_id = f"custom_scn_{len(SCENARIOS_DATA) + 1}"
        scenario["id"] = scn_id
    SCENARIOS_DATA[scn_id] = scenario
    return scenario


def list_scenarios() -> List[Dict[str, Any]]:
    result = []
    for k, s in SCENARIOS_DATA.items():
        result.append({
            "id": s["id"],
            "code": s["code"],
            "title": s["title"],
            "experience": s["experience"],
            "learner_persona": s["learner_persona"],
            "learner_state": s["learner_state"],
            "skill_id": s["skill_id"],
            "skill_name": s["skill_name"],
            "situation": s["situation"],
            "what_learner_needs_to_learn": s["what_learner_needs_to_learn"],
            "expected_outcome": s["expected_outcome"],
            "subskills_count": len(s["subskills"]),
            "kpis_count": len(s["kpis"]),
        })
    return result

