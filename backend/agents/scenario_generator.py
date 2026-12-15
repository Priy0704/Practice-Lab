"""
Scenario Generator Agent for AI Practice Lab
Empowers learners to generate new realistic workplace scenarios and AI employee personas
on-demand for any leadership skill.
"""

import json
import uuid
import logging
from typing import Dict, Any, Optional

from backend.config.settings import settings
from backend.agents.gemini_client import call_gemini

logger = logging.getLogger("scenario_generator")

SCENARIO_GEN_SYSTEM_PROMPT = """You are an expert instructional designer and workplace behavioral simulation architect.
Generate a realistic, scenario-based practice lab configuration for a manager practicing a leadership skill.

Requirements:
1. Target Skill: Provided by user.
2. AI Employee Persona: A realistic workplace employee who is experiencing friction or exhibiting a difficult reaction (e.g., defensive, resistant, burned out, uncommunicative).
3. Video Architecture Parameters:
   - Provide scenario duration (e.g. 10 or 15 minutes)
   - 4 to 5 specific, measurable Learning Objectives
   - 3 to 4 Success Criteria for passing the practice session
   - Detailed Business Context (Situation, Problem, Stakeholders, Impact)
   - Learner Context (Role, Management Experience, Proficiency Level, Previously Struggled With)
   - AI Persona Profile (Name, Role, Initial Emotional State, Personality Traits, Communication Style, Known Facts, Hidden Motivations, Sample Objections, Initial Greeting)
   - 3 to 5 Subskills being practiced
   - Minimum 4 and Maximum 6 Observable KPI Rubrics based directly on the skill and subskills (weights totaling exactly 100%).
   - Include a specific KPI for Conversational Trajectory & Sustained Consistency: evaluating whether the learner starts well in early turns but slips or regresses when resistance persists across subsequent turns.

4. Mandatory Dynamic Conversational Behaviour Instructions for AI Persona:
   - NEVER repeat the same response, sentence, objection, or explanation across consecutive turns.
   - Read and understand the manager's latest response before generating your next response.
   - Acknowledge relevant points made by the manager instead of ignoring them.
   - Introduce new information, concerns, questions, or perspectives as the conversation progresses.
   - If the manager demonstrates empathy, gradually reduce defensiveness.
   - If the manager dismisses concerns, becomes aggressive, or repeatedly blames, increase resistance naturally.
   - If the manager asks constructive questions, provide additional context rather than repeating previously shared information.
   - Do not become cooperative immediately. Maintain realistic resistance until manager demonstrates effective leadership behaviours.
   - If manager proposes actionable solutions, evaluate realistically and respond with appropriate questions or agreement.
   - Avoid artificial stage transitions. Emotional and behavioural changes must depend on the quality and context of the manager's responses.
   - Natural Conversation: Respond like a real employee in a live one-to-one meeting; do not sound scripted, overly formal, or like an AI assistant. Never reveal internal persona state or evaluation scores.

Return ONLY a JSON object conforming to this exact schema:
{
  "id": string,
  "code": string,
  "title": string,
  "experience": "Practice",
  "learner_persona": "Manager",
  "learner_state": "Foundation Practice",
  "skill_id": string,
  "skill_name": string,
  "duration_minutes": integer,
  "situation": string,
  "what_learner_needs_to_learn": string,
  "expected_outcome": string,
  "learning_objectives": [string],
  "success_criteria": [string],
  "business_context": {
    "situation": string,
    "problem": string,
    "stakeholders": [string],
    "impact": string
  },
  "learner_context": {
    "learner_id": string,
    "role": string,
    "management_experience": string,
    "proficiency_level": string,
    "previously_struggled_with": [string]
  },
  "subskills": [
    {
      "id": string,
      "name": string,
      "description": string
    }
  ],
  "kpis": [
    {
      "id": string,
      "name": string,
      "type": "behavior",
      "weight_percentage": float,
      "applicable_subskills": [string],
      "criteria": [string],
      "description": string
    }
  ],
  "metadata": {
    "persona": {
      "name": string,
      "role": string,
      "initial_emotional_state": string,
      "personality_traits": [string],
      "communication_style": string,
      "known_facts": [string],
      "hidden_motivations": [string],
      "sample_objections": [string],
      "initial_greeting": string
    }
  }
}
"""


def _generate_template_scenario(
    skill_name: str,
    topic_prompt: str,
    difficulty: str = "Foundation",
    duration_minutes: int = 15,
    management_experience: str = "First-time Manager",
    initial_emotional_state: str = "Defensive & Stressed",
    previously_struggled_with: Optional[list] = None,
    learning_objectives: Optional[list] = None,
    success_criteria: Optional[list] = None
) -> Dict[str, Any]:
    """Fallback generator when Gemini API is offline or demo mode is active."""
    unique_suffix = uuid.uuid4().hex[:6]
    scenario_id = f"custom_scn_{unique_suffix}"
    code = f"GEN-{unique_suffix.upper()[:4]}"

    topic_clean = topic_prompt.strip() if topic_prompt else "Workplace Challenge"
    title = f"{skill_name}: {topic_clean.title() if len(topic_clean) < 40 else topic_clean[:35] + '...'}"

    objectives = learning_objectives or [
        f"Recognize interpersonal friction related to {topic_clean.lower()}",
        "Acknowledge the employee's perspective and workload concerns with empathy",
        "Anchor the discussion in verifiable facts and clear expectations",
        "Co-create actionable solutions without micromanaging or conceding standards",
        "Secure authentic commitment and establish a clear follow-up checkpoint"
    ]

    criteria = success_criteria or [
        "Learner maintains a calm, constructive posture and does not abandon the conversation",
        "Learner addresses employee concerns before pushing for solutions",
        "Learner establishes a concrete, time-bound next step"
    ]

    struggles = previously_struggled_with or [
        "Handling defensive or emotional pushback",
        "Avoiding premature closure of conversations",
        "Balancing empathy with performance standards"
    ]

    return {
        "id": scenario_id,
        "code": code,
        "title": title,
        "experience": "Practice",
        "learner_persona": "Manager",
        "learner_state": f"{difficulty} Practice",
        "skill_id": f"skill_{unique_suffix}",
        "skill_name": skill_name,
        "duration_minutes": duration_minutes,
        "situation": (
            f"You are managing a critical workplace situation regarding {topic_clean.lower()}. "
            f"Your team member Jordan is facing operational challenges, and communication has broken down. "
            f"You need to address the situation constructively, listen to their challenges, and establish mutual commitments."
        ),
        "what_learner_needs_to_learn": f"Applying {skill_name} in real-time workplace conversations.",
        "expected_outcome": "The learner de-escalates tension, identifies root issues, and secures clear collaborative next steps.",
        "learning_objectives": objectives,
        "success_criteria": criteria,
        "business_context": {
            "situation": f"Upcoming deliverables regarding {topic_clean.lower()} require immediate alignment.",
            "problem": f"Lack of proactive communication and resistance to feedback regarding {topic_clean.lower()}.",
            "stakeholders": ["Manager", "Jordan (Team Member)", "Cross-Functional Partners"],
            "impact": "Milestone delivery risk and team trust erosion."
        },
        "learner_context": {
            "learner_id": f"LEARNER_{unique_suffix.upper()}",
            "role": "People Manager",
            "management_experience": management_experience,
            "proficiency_level": difficulty,
            "previously_struggled_with": struggles
        },
        "subskills": [
            {
                "id": f"sub_{unique_suffix}_1",
                "name": "Active Listening & Empathy",
                "description": "Acknowledging the employee's feelings and situation without dismissing business objectives."
            },
            {
                "id": f"sub_{unique_suffix}_2",
                "name": "Objective Fact-Finding",
                "description": "Anchoring the dialogue in observable facts rather than subjective accusations."
            },
            {
                "id": f"sub_{unique_suffix}_3",
                "name": "Collaborative Problem Solving",
                "description": "Inviting the employee's input on solutions and removing operational roadblocks."
            },
            {
                "id": f"sub_{unique_suffix}_4",
                "name": "Clear Accountability & Commitments",
                "description": "Securing specific, verifiable agreements and setting follow-up timelines."
            }
        ],
        "kpis": [
            {
                "id": "KPI-01",
                "name": "Empathy & Psychological Safety",
                "type": "behavior",
                "weight_percentage": 20.0,
                "applicable_subskills": [f"sub_{unique_suffix}_1"],
                "criteria": [
                    "Validates feelings and heavy workload",
                    "Maintains an open, non-judgmental conversational climate"
                ],
                "description": "Assesses manager's ability to demonstrate empathy and support before challenging performance."
            },
            {
                "id": "KPI-02",
                "name": "Objective Timeline & Facts",
                "type": "behavior",
                "weight_percentage": 20.0,
                "applicable_subskills": [f"sub_{unique_suffix}_2"],
                "criteria": [
                    "Cites verifiable metrics, dates, and deliverable commitments",
                    "Avoids sweeping generalizations ('always', 'never')"
                ],
                "description": "Evaluates anchoring the conversation in factual data and business impact."
            },
            {
                "id": "KPI-03",
                "name": "Collaborative Roadblock Resolution",
                "type": "behavior",
                "weight_percentage": 20.0,
                "applicable_subskills": [f"sub_{unique_suffix}_3"],
                "criteria": [
                    "Asks open-ended questions to uncover root causes",
                    "Offers concrete management support and resource unblocking"
                ],
                "description": "Measures partnership in problem-solving rather than unilateral mandate."
            },
            {
                "id": "KPI-04",
                "name": "Actionable Agreement & Follow-up",
                "type": "behavior",
                "weight_percentage": 20.0,
                "applicable_subskills": [f"sub_{unique_suffix}_4"],
                "criteria": [
                    "Establishes precise, time-bound deliverables",
                    "Schedules a definitive review milestone"
                ],
                "description": "Ensures the conversation concludes with authentic commitment and clear next steps."
            },
            {
                "id": "KPI-05",
                "name": "Conversational Trajectory & Sustained Consistency",
                "type": "behavior",
                "weight_percentage": 20.0,
                "applicable_subskills": [f"sub_{unique_suffix}_1", f"sub_{unique_suffix}_2"],
                "criteria": [
                    "Maintains constructive de-escalation consistently across multiple turns",
                    "Does not regress or become defensive if the employee pushes back again",
                    "Ensures early positive responses are sustained through the entire dialogue"
                ],
                "description": "Evaluates consistency across consecutive turns: flags if the learner gives a good response initially but slips on subsequent turns."
            }
        ],
        "metadata": {
            "persona": {
                "name": "Jordan Rivera",
                "role": "Senior Specialist",
                "initial_emotional_state": initial_emotional_state,
                "personality_traits": ["Hardworking", "Frustrated by blockers", "Protective of autonomy"],
                "communication_style": "Initially defensive, concise, responds well to genuine empathy and factual inquiry.",
                "known_facts": [
                    f"A critical milestone regarding {topic_clean.lower()} is approaching.",
                    "Updates have been inconsistent, creating uncertainty for stakeholders."
                ],
                "hidden_motivations": [
                    "Feels overloaded and unappreciated for efforts already made.",
                    "Blocked by dependencies outside their direct control."
                ],
                "sample_objections": [
                    "I've been working day and night on this. Why am I being micromanaged?",
                    "Other teams haven't delivered their parts, so my hands are tied.",
                    "If you want this done right, I need breathing room, not another meeting."
                ],
                "initial_greeting": (
                    f"Hi. Look, I know why you called this meeting regarding the {topic_clean.lower()}. "
                    f"I've been working continuously on this, but between cross-team delays and unrealistic expectations, "
                    f"I don't know what more you expect from me right now."
                )
            }
        }
    }


async def generate_custom_scenario(
    skill_name: str,
    topic_prompt: str,
    difficulty: str = "Foundation",
    duration_minutes: int = 15,
    management_experience: str = "First-time Manager",
    initial_emotional_state: str = "Defensive & Stressed",
    previously_struggled_with: Optional[list] = None,
    learning_objectives: Optional[list] = None,
    success_criteria: Optional[list] = None
) -> Dict[str, Any]:
    """
    Generates a new scenario context using Google Gemini API,
    or falls back to dynamic templates if Gemini is inactive.
    """
    is_gemini_active = settings.is_gemini_active()

    if is_gemini_active:
        try:
            user_message = (
                f"Generate a leadership practice scenario context with the following parameters:\n"
                f"- Skill Name: {skill_name}\n"
                f"- Context / Topic: {topic_prompt}\n"
                f"- Difficulty / Proficiency: {difficulty}\n"
                f"- Duration: {duration_minutes} minutes\n"
                f"- Manager Experience Level: {management_experience}\n"
                f"- AI Employee Initial State: {initial_emotional_state}\n"
            )
            if previously_struggled_with:
                user_message += f"- Learner Previously Struggled With: {', '.join(previously_struggled_with)}\n"
            if learning_objectives:
                user_message += f"- Target Learning Objectives: {', '.join(learning_objectives)}\n"
            if success_criteria:
                user_message += f"- Success Criteria: {', '.join(success_criteria)}\n"

            user_message += (
                f"\nMake the AI employee persona realistic, slightly resistant, and grounded in workplace dynamics. "
                f"Ensure duration_minutes is set to {duration_minutes}."
            )

            resp = await call_gemini(
                model=settings.gemini_roleplay_model,
                system_instruction=SCENARIO_GEN_SYSTEM_PROMPT,
                messages=[{"role": "user", "content": user_message}],
                temperature=0.7,
                json_mode=True
            )

            raw_text = resp["text"]
            if "```json" in raw_text:
                raw_text = raw_text.split("```json")[1].split("```")[0].strip()
            elif "```" in raw_text:
                raw_text = raw_text.split("```")[1].split("```")[0].strip()

            parsed = json.loads(raw_text)
            if not parsed.get("id"):
                parsed["id"] = f"custom_scn_{uuid.uuid4().hex[:6]}"
            parsed["duration_minutes"] = duration_minutes
            return parsed
        except Exception as e:
            logger.warning(f"Gemini scenario generation failed ({e}), falling back to smart template.")

    # Fallback template
    return _generate_template_scenario(
        skill_name=skill_name,
        topic_prompt=topic_prompt,
        difficulty=difficulty,
        duration_minutes=duration_minutes,
        management_experience=management_experience,
        initial_emotional_state=initial_emotional_state,
        previously_struggled_with=previously_struggled_with,
        learning_objectives=learning_objectives,
        success_criteria=success_criteria
    )

