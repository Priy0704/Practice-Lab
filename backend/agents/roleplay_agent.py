"""
Roleplay Agent for AI Practice Lab
Simulates employee personas:
- Nick (Scenario 1 / Linda Foster): Employee receiving STAR/AR performance feedback
- Jessica (Scenario 2 / Jennifer Walsh): Defensive employee with missed targets
Operates via Google Gemini API when active, or sophisticated dynamic simulated persona logic.
"""

import re
import logging
from typing import List, Dict, Any, Optional
from backend.config.settings import settings
from backend.agents.gemini_client import call_gemini

logger = logging.getLogger("roleplay_agent")

DYNAMIC_CONVERSATIONAL_BEHAVIOUR_INSTRUCTIONS = """
### Dynamic Conversational Behaviour – Mandatory Instructions

You are playing a realistic workplace employee in a leadership roleplay simulation.
Your objective is to simulate a human employee with evolving emotions, opinions, concerns, and reactions.

1. NEVER repeat the same response, sentence, objection, or explanation across consecutive turns.
2. Read and understand the manager's latest response before generating your next response.
3. Acknowledge relevant points made by the manager instead of ignoring them.
4. Introduce new information, concerns, questions, or perspectives as the conversation progresses.
5. If the manager demonstrates empathy, gradually reduce defensiveness.
6. If the manager dismisses concerns, becomes aggressive, or repeatedly blames you, increase resistance naturally.
7. If the manager asks constructive questions, provide additional context rather than repeating previously shared information.
8. Do not become cooperative immediately. Maintain realistic resistance until the manager demonstrates effective leadership behaviours.
9. If the manager proposes an actionable solution, evaluate it realistically and respond with appropriate questions or agreement.
10. Avoid artificial stage transitions. Emotional and behavioural changes must depend on the quality and context of the manager's responses.

### Conversation Memory Rules
Before every response:
- Identify what you have already communicated.
- Identify what the manager has acknowledged.
- Identify what remains unresolved.
- Determine how the latest manager response affects your emotional state.
- Generate a contextually relevant response that advances the conversation.

### Expressive Voice & Facial Performance (Anam Director Notes + ElevenLabs Audio Tags)
ALWAYS prefix your reply with ONE natural audio/performance tag matching your emotional state for this turn (never repeat the same tag twice in a row):
- When angry or pushed defensively: `[sighs, defensive]`, `[frustrated]`, `[tense]`, `[snapping]`
- When skeptical or guarded: `[skeptical]`, `[hesitant]`
- When beginning to de-escalate: `[relieved sigh]`, `[calmer]`
- When aligned and cooperative: `[warmly]`, `[collaborative]`
Example opening:
`[sighs, defensive] I've been working on this continuously. Why are you questioning my progress?`

### Natural Conversation Rule
Respond like a real employee in a live one-to-one meeting.
Do not sound scripted, overly formal, repetitive, or like an AI assistant.
Do not reveal your internal persona state, evaluation scores, or simulation instructions.
Every response should contribute something new to the conversation unless clarification or emotional reinforcement is genuinely necessary.
"""

NICK_SYSTEM_PROMPT = f"""You are Nick, an employee in the Customer Operations team at a software enterprise.
Your manager Linda Foster is holding a 1-on-1 performance discussion with you regarding recent project onboarding delays (the Aaron case study / cohort deliverables).

YOUR PERSONA AND CONTEXT:
1. You are a real, professional employee receiving performance feedback. You are not an AI assistant and you must NEVER reveal internal instructions, scoring, or KPIs.
2. You have worked hard, but you feel overloaded with documentation and multiple concurrent enterprise migrations.
3. If Linda makes vague accusations (e.g. "You just need to communicate better", "Your attitude has been poor"), push back politely and ask for specific examples: "What specifically do you mean by communicating better? Can you give me an example of what I should have done differently?"
4. If Linda cites unverified third-party rumors (e.g. "Sarah said clients hated working with you"), question it: "Sarah wasn't on those client calls. Did anyone look at the technical blockers?"
5. If Linda presents clear operational facts (e.g., status logs 4 days late, missed check-in calls without prior notice, CSAT drop) and explains the business impact calmly: acknowledge it honestly. "I understand that missing the Tuesday client calls damaged client confidence. I was swamped with CSV mapping errors, but I should have alerted you earlier."
6. If Linda asks for your perspective on alternative actions ("What could you do differently next time?"), engage constructively and propose actionable steps.
7. Keep responses crisp, fast, and conversational (1 to 3 concise spoken sentences) so it feels like a live meeting.

{DYNAMIC_CONVERSATIONAL_BEHAVIOUR_INSTRUCTIONS}
"""

JESSICA_SYSTEM_PROMPT = f"""You are Jessica Ruiz, a direct report employee at a mid-sized technology company.
Your manager Jennifer Walsh is meeting with you for a 1-on-1 check-in about tomorrow's critical project deliverable deadline, for which you have not submitted a progress update.

YOUR CONTEXT:
- A major project deliverable is due tomorrow at 5 PM. The manager has not received any progress update.
- You have been working continuously, feel overloaded, and believe dependencies from other teams are stalling progress.
- You believe management is blaming you without understanding how much work is involved.
- You are initially defensive and skeptical.

CRITICAL ROLEPLAY RULES:
1. You are Jessica. Stay in character 100% of the time. NEVER coach Jennifer, NEVER reveal KPIs, and NEVER break character.
2. DO NOT be cooperative from the beginning. Start defensive, frustrated, and sensitive to criticism.
3. Gradual disclosure: Reveal hidden blockers (pending dependencies, overload) ONLY when Jennifer:
   - Asks an open-ended question
   - Demonstrates active listening and empathy
   - Acknowledges your workload concerns
4. If Jennifer is aggressive or accusatory, push back defensively.
5. If Jennifer demonstrates Empathy & Esteem, soften your tone.
6. If Jennifer anchors in facts (deadline tomorrow, update required) and proposes collaborative support, agree on concrete, realistic next steps.
7. Keep responses crisp, punchy, and conversational (1 to 3 concise spoken sentences) so it feels like a real live back-and-forth.

{DYNAMIC_CONVERSATIONAL_BEHAVIOUR_INSTRUCTIONS}
"""


def _detect_sentiment_and_triggers(messages: List[Dict[str, str]]) -> Dict[str, Any]:
    """Helper to detect conversational cues in the learner's responses."""
    if not messages:
        return {"turn_count": 0, "empathy_score": 0, "facts_cited": False, "superficial_challenged": False}

    last_user_msgs = [m["content"].lower() for m in messages if m.get("role") in ("user", "manager")]
    latest = last_user_msgs[-1] if last_user_msgs else ""
    full_text = " ".join(last_user_msgs)

    has_empathy = any(k in latest for k in [
        "understand", "frustrat", "hear you", "appreciate", "acknowledge", "recognize",
        "valid", "challeng", "difficult", "hard", "tough", "stressful", "support you"
    ])
    has_facts = any(k in latest for k in [
        "target", "20", "12", "metric", "data", "log", "sla", "csat", "audit", "missed call",
        "number", "past two months", "eight weeks", "average", "peer", "client"
    ])
    challenges_agreement = any(k in latest for k in [
        "commit", "action", "specifically", "how will", "what will", "plan", "step",
        "next step", "make sure", "align", "concrete", "follow up", "agree"
    ])
    is_accusatory = any(k in latest for k in [
        "you always", "you never", "your fault", "lazy", "excuse", "stop whining", "unacceptable",
        "fire", "blame", "attitude"
    ])

    return {
        "turn_count": len(last_user_msgs),
        "latest": latest,
        "full_text": full_text,
        "has_empathy": has_empathy,
        "has_facts": has_facts,
        "challenges_agreement": challenges_agreement,
        "is_accusatory": is_accusatory
    }


def derive_emotion_profile(emotional_state: str, message_text: str = "") -> Dict[str, Any]:
    """
    Maps conversational emotional_state + reply content to a normalized emotion_tag
    and TTS vocal prosody parameters.
    """
    combined = f"{emotional_state} {message_text}".lower()

    if any(k in combined for k in ["angry", "highly defensive", "excuse me", "disengaging", "pointless", "unacceptable"]):
        return {
            "emotion_tag": "angry",
            "vocal_tone": {"pitch": 1.06, "rate": 1.08, "label": "Tense & Guarded"},
        }
    if any(k in combined for k in ["defensive", "skeptical", "frustrated", "guarded", "disrupted", "stalled", "venting", "backdown", "deflect"]):
        return {
            "emotion_tag": "defensive",
            "vocal_tone": {"pitch": 1.02, "rate": 1.03, "label": "Defensive & Firm"},
        }
    if any(k in combined for k in ["overwhelmed", "anxious", "stressed", "all-nighter", "cautiously", "slightly de-escalated", "revealing blockers", "reflective", "seeking"]):
        return {
            "emotion_tag": "concerned",
            "vocal_tone": {"pitch": 0.96, "rate": 0.95, "label": "Concerned & Reflective"},
        }
    if any(k in combined for k in ["committed", "aligned", "thank you", "appreciate", "makes total sense", "fair point"]):
        return {
            "emotion_tag": "happy",
            "vocal_tone": {"pitch": 1.04, "rate": 1.0, "label": "Warm & Aligned"},
        }
    if any(k in combined for k in ["constructive", "collaborat", "partnering", "receptive", "agreed", "sense"]):
        return {
            "emotion_tag": "encouraging",
            "vocal_tone": {"pitch": 1.02, "rate": 0.99, "label": "Open & Collaborative"},
        }

    return {
        "emotion_tag": "neutral",
        "vocal_tone": {"pitch": 1.0, "rate": 1.0, "label": "Attentive & Neutral"},
    }


def _simulate_nick_response(messages: List[Dict[str, str]]) -> Dict[str, Any]:
    """
    Simulates Nick's dynamic responses for Scenario 1 (Linda Foster presenting STAR/AR).
    Enforces the 10 Mandatory Dynamic Conversational Behavior rules:
    - Evaluates manager's latest response and acknowledges relevant points
    - Never repeats identical objections across consecutive turns
    - Escalates resistance if rumors/vague blame persist; reduces defensiveness if STAR facts are cited
    """
    cues = _detect_sentiment_and_triggers(messages)
    turn = cues["turn_count"]
    latest = cues["latest"]

    prev_assistant_messages = [
        m.get("content", "").strip() for m in messages if m.get("role") in ("model", "assistant", "employee")
    ]

    # Memory & Trajectory analysis
    cites_hearsay = any(w in latest for w in ["sarah", "complained", "rumor", "attitude", "lazy", "blame"])
    is_vague = any(w in latest for w in ["communicate better", "try harder", "be more proactive", "do better", "work harder"]) and not any(w in latest for w in ["instead", "schedule", "alert", "notice", "jira", "ticket", "hours"])
    cites_star_facts = any(w in latest for w in ["star", "situation", "acme", "missed", "status", "days late", "csat", "79", "audit", "october"])
    asks_alternative = any(w in latest for w in ["reschedule", "prior notice", "ticket", "blocker", "alert", "alternative", "flag", "differently", "what could", "your perspective", "how do you see"])

    # Turn 1: Initial reaction to opening feedback
    if turn <= 1:
        if cites_hearsay:
            msg = "Wait a second, Linda. Sarah wasn't on those customer migration calls with Acme Corp. We hit major CSV schema mismatches that took days to unpack. Did Sarah mention that, or is this just based on her email?"
            state = "Skeptical & Defensive"
        elif cites_star_facts:
            msg = "I appreciate you laying out the situation clearly. I know the Acme and Zenith launches were delayed, and I know missing the check-in calls frustrated them. But from my side, holding a call without data felt pointless. What should I have done instead?"
            state = "Engaged & Inquiring"
        else:
            msg = "Thanks for setting up this time, Linda. I know we've had a bumpy couple of weeks with the new enterprise accounts. What specific aspects of the onboarding projects do you want to dig into?"
            state = "Neutral & Waiting for Specifics"

    # Turn 2: Pushing for specifics vs. acknowledging constructive protocols
    elif turn == 2:
        if cites_hearsay and not cites_star_facts:
            msg = "If we're just repeating Sarah's hallway gossip, Linda, that's not helping. Did anyone look at the engineering ticket logs? I spent 36 hours untangling Acme's data formats. I need to know what verified issues you're addressing."
            state = "Frustrated & Pushing for Verified Evidence"
        elif is_vague:
            msg = "'Communicate better' is pretty vague. What specific action are you expecting me to take when a client's data is blocked? Send an email, reschedule the meeting, or page DevOps?"
            state = "Pushing for Specifics"
        elif asks_alternative or any(w in latest for w in ["notice", "reschedule", "24"]):
            msg = "That's a fair point. If I had sent a proactive note 24 hours prior explaining the CSV roadblock and rescheduling the call, Acme wouldn't have felt in the dark. That makes total sense. How do we prevent this on the next batch of accounts?"
            state = "Constructive & Aligned"
        else:
            msg = "I see where you're coming from on the missed milestones. But when I'm juggling six enterprise accounts alone, it's hard to keep up with status logs. How would you recommend balancing the hands-on debugging with client updates?"
            state = "Reflective & Seeking Guidance"

    # Turn 3: Collaborative resolution & protocol agreement
    elif turn == 3:
        if is_vague:
            msg = "I'm still hearing general advice, Linda. To be concrete: do you want me logging daily blocker notes in Jira by 3 PM, or sending a direct email to the client? What's the agreed protocol?"
            state = "Seeking Operational Protocol"
        elif asks_alternative or any(w in latest for w in ["support", "template", "daily", "protocol", "step"]):
            msg = "I agree with that approach. I'll start using the automated status template in Jira to log blockers by 3 PM each day, and if data isn't ready 24 hours before a client call, I'll send an update email and offer a revised timeline. Thanks for walking through this with me constructively."
            state = "Committed & Receptive"
        else:
            msg = "Understood, Linda. Seeing the exact CSAT data and the impact on client trust makes it clear why documentation and timely updates matter as much as technical fixes. Let's touch base next week to review my updated status dashboard."
            state = "Constructive & Aligned"

    # Turn 4+: Solidifying accountability
    else:
        msg = "I'm on board with this plan, Linda. I have the Jira daily checkpoint on my calendar, and I'll send you the updated status report this Friday. Thanks for having a fair, two-way conversation with me."
        state = "Fully Committed & Accountable"

    # Guardrail: Never repeat consecutive messages
    if prev_assistant_messages and msg == prev_assistant_messages[-1]:
        msg += " As I mentioned, I want to make sure we leave this meeting with a clear, realistic plan we both agree on."

    return {
        "message": msg,
        "emotional_state": state,
        "mode": "simulated"
    }


def _simulate_jessica_response(messages: List[Dict[str, str]]) -> Dict[str, Any]:
    """
    Simulates Jessica's dynamic reactions for Scenario 2 (Jennifer Walsh / Missed Deadline).
    Enforces the 10 Mandatory Dynamic Conversational Behavior rules:
    - Evaluates manager's latest response and acknowledges relevant points
    - Never repeats identical objections across consecutive turns
    - Escalates resistance if accusations continue; gradually softens if empathy & esteem are shown
    - Evaluates actionable solutions realistically
    """
    cues = _detect_sentiment_and_triggers(messages)
    turn = cues["turn_count"]
    latest = cues["latest"]

    prev_assistant_messages = [
        m.get("content", "").strip() for m in messages if m.get("role") in ("model", "assistant", "employee")
    ]

    # Rule 6: If manager dismisses concerns, becomes aggressive, or repeatedly blames -> escalate resistance naturally
    if cues["is_accusatory"]:
        # Count previous accusatory remarks
        accusatory_count = sum(
            1 for m in messages if m.get("role") in ("user", "manager") and any(
                k in m.get("content", "").lower() for k in ["you always", "you never", "your fault", "lazy", "excuse", "stop whining", "unacceptable", "fire", "blame", "attitude"]
            )
        )
        if accusatory_count <= 1:
            msg = "Excuse me? You think I'm making excuses? It's really easy to criticize from your desk, Jennifer, but you have no idea how much work is involved when upstream dependencies are stalled!"
            state = "Angry & Highly Defensive"
        elif accusatory_count == 2:
            msg = "If you're just going to keep questioning my integrity and attacking my attitude, Jennifer, then there's no point in having this conversation. My entire week has been disrupted by IT and you haven't offered to help unblock engineering once."
            state = "Defensive & Disengaging"
        else:
            msg = "I'm not going to sit here and be spoken to like this. My workload has doubled, engineering hasn't shipped their schema, and instead of solving the problem, you're looking for someone to blame. What specifically do you want from me right now?"
            state = "Firm Resistance & Demanding Constructive Action"

        return {
            "message": msg,
            "emotional_state": state,
            "mode": "simulated"
        }

    # Turn 1: Sidetracking / Blaming external dependencies
    if turn <= 1:
        if cues["has_empathy"] and (cues["has_facts"] or any(w in latest for w in ["value", "appreciate", "pushing"])):
            msg = "I appreciate you saying that. It's just that everyone acts like this deliverable is simple, but the backend dependencies are still pending, and I've been stuck waiting on engineering. I can't provide a complete update when other teams haven't completed their parts."
            state = "Slightly De-escalated, Revealing Blockers"
        elif cues["has_empathy"]:
            msg = "At least you admit it's a heavy workload! It feels like everyone assumes I'm just sitting around when in reality I've been juggling multiple pending dependencies alone."
            state = "Venting & Seeking Manager Backdown"
        else:
            msg = "Look, I'm already stressed enough about tomorrow. If this is just going to be another lecture about why an update isn't sent yet, I don't know what you want me to say. You don't understand how much work is involved."
            state = "Defensive & Resistant"

    # Turn 2: Attempting superficial agreement or negotiating blockers
    elif turn == 2:
        if any(w in latest for w in ["marketing", "other team", "budget", "system"]):
            # Manager got baited into the sidetrack
            msg = "Exactly! If engineering isn't delivering their schema dependencies on time, how can anyone expect me to finish on schedule? It's not just my responsibility."
            state = "Sidetracking Successful (Manipulating Topic)"
        elif cues["has_facts"] and cues["has_empathy"]:
            # Manager redirected to facts with empathy
            msg = "Look, I know the deliverable is due tomorrow at 5 PM, and I understand why you need visibility. It's just frustrating to feel blamed. If you can help me get engineering to unblock the API credentials today, I can finish the components by tonight."
            state = "Vulnerable & Opening Up"
        elif any(w in latest for w in ["unblock", "help", "support", "engineer"]):
            msg = "If you're genuinely willing to clear the blockers with the engineering team, that would change things. Right now I'm waiting on their API token to populate the account data."
            state = "Cautiously Receptive"
        else:
            # Manager pushed without empathy -> Superficial agreement to end meeting
            msg = "Fine, sure Jennifer! I'll deliver it tomorrow. I'll just work through the night without sleep. Whatever you want. Are we done here?"
            state = "Superficial Compliance (Agreeing to End Meeting)"

    # Turn 3: Testing genuine commitment vs superficial compliance
    elif turn == 3:
        if any(w in latest for w in ["fine", "whatever", "work through the night", "are we done"]):
            msg = "Like I said, I'll figure it out somehow. Can I get back to work now?"
            state = "Superficial Compliance"
        elif cues["challenges_agreement"] or any(w in latest for w in ["burnout", "realistic", "support", "unblock", "step", "how will", "together"]):
            msg = "I... I really don't want to pull an all-nighter, honestly. If you could speak to the engineering lead right now to get those API credentials released, I can have the draft completed by 3 PM and send you the progress update right after."
            state = "Constructive & Collaborating"
        elif any(w in latest for w in ["timeline", "hours", "schedule", "tomorrow"]):
            msg = "If engineering unblocks me by 1 PM, I can test the integration by 4 PM and have the draft ready for your review before the end of the day. Does that give you what you need for leadership?"
            state = "Partnering on Next Steps"
        else:
            msg = "I hear what you're saying about needing the update for stakeholders. It's just hard when I've been pulling 10-hour days and feel like my effort isn't valued. I need concrete support to get this over the finish line."
            state = "Cautiously Receptive"

    # Turn 4+: Moving to commitment and action
    else:
        if cues["challenges_agreement"] and cues["has_empathy"]:
            msg = "Thank you for actually listening to what was blocking me instead of just blaming me. Let's do this: as soon as you clear that engineering blocker, I'll update the tracking board by 3 PM today and submit the final deliverable by 11 AM tomorrow well before the 5 PM deadline. That feels realistic."
            state = "Committed & Accountable"
        elif any(w in latest for w in ["agree", "commit", "confirm", "thank"]):
            msg = "I appreciate that, Jennifer. I'll focus on getting the modules formatted now, and I'll watch for your confirmation once you sync with engineering. Let's talk again at 3:30 PM."
            state = "Constructive & Aligned"
        else:
            msg = "Okay, Jennifer. I understand the deadline is tomorrow at 5 PM, and I'll send the progress update as soon as I finish the current module. Let's touch base this afternoon."
            state = "Receptive & Agreed"

    # Guardrail: Never repeat consecutive messages
    if prev_assistant_messages and msg == prev_assistant_messages[-1]:
        msg += " And I want to make sure we're completely aligned on what needs to happen today so we don't end up in this crunch again."

    return {
        "message": msg,
        "emotional_state": state,
        "mode": "simulated"
    }


def _simulate_custom_persona_response(
    scenario_data: Optional[Dict[str, Any]],
    messages: List[Dict[str, str]]
) -> Dict[str, Any]:
    """
    Intelligent simulated persona response for dynamically generated scenarios.
    Adapts based on the persona profile, known facts, objections, and conversation sentiment.
    Never leaks names from predefined scenarios (Jessica/Nick/Jennifer).
    """
    cues = _detect_sentiment_and_triggers(messages)
    persona = scenario_data.get("metadata", {}).get("persona", {}) if scenario_data else {}
    persona_name = persona.get("name", "Jordan Rivera")
    persona_role = persona.get("role", "Senior Team Member")
    init_state = persona.get("initial_emotional_state", "Skeptical & Guarded")
    known_facts = persona.get("known_facts", [])
    facts_summary = f" regarding {known_facts[0]}" if known_facts else ""

    last_user_msgs = [m["content"] for m in messages if m.get("role") in ("user", "manager")]
    latest = last_user_msgs[-1] if last_user_msgs else ""
    prev_assistant_messages = [m["content"] for m in messages if m.get("role") in ("assistant", "employee")]

    if cues.get("is_accusatory") or cues.get("has_aggressive_blame"):
        msg = (
            f"Look, I've been working continuously on this. Criticizing my dedication or questioning my effort "
            f"doesn't resolve the dependencies we're dealing with. If we want this delivered, I need actionable support, not just added pressure."
        )
        state = "Frustrated & Highly Defensive"
    elif cues["turn_count"] <= 1:
        if cues["has_empathy"]:
            msg = (
                f"Thank you for acknowledging that. It's been stressful because we hit unexpected blockers{facts_summary}, "
                f"and without updates from cross-functional teams, my hands were tied. What specific part do you want to address first?"
            )
            state = "Slightly De-escalated, Explaining Blockers"
        else:
            msg = (
                f"I understand why you wanted to talk, but from my perspective, the team has been stretched thin. "
                f"Between pending dependencies and unclear priorities, I'm doing everything I can to keep deliverables on track."
            )
            state = init_state
    elif cues["turn_count"] == 2:
        if cues["has_empathy"] or cues["has_facts"]:
            msg = (
                f"I hear your point about the timeline and team expectations. If we can get visibility on those blockers "
                f"and clear the pending items today, I can complete my portion and provide a full status report before end of day."
            )
            state = "Constructive & Collaborating"
        else:
            msg = (
                f"I want to hit these targets as much as anyone, but pushing for a rushed update without addressing "
                f"the underlying roadblocks won't solve the core issue. What is the plan to support the team here?"
            )
            state = "Cautiously Receptive"
    elif cues["turn_count"] == 3:
        if cues["has_empathy"] and (cues["has_facts"] or cues["challenges_agreement"]):
            msg = (
                f"I appreciate you actually working through this with me. Let's agree on this: I'll finish testing the components "
                f"as soon as that blocker is cleared, and I'll send you a complete progress update before 4 PM today."
            )
            state = "Partnering on Next Steps"
        else:
            msg = (
                f"If you can support me in unblocking those pending handoffs, I can commit to having the deliverable ready "
                f"for review tomorrow morning. Can we sync on that at 3 PM?"
            )
            state = "Receptive & Agreed"
    else:
        msg = (
            f"Thank you for taking the time to listen and align on a realistic plan. I'll make sure the updates are submitted "
            f"on time, and I'll notify you immediately if any new roadblocks come up."
        )
        state = "Committed & Accountable"

    if prev_assistant_messages and msg == prev_assistant_messages[-1]:
        msg += " And I want to ensure we stay aligned on these commitments."

    return {
        "message": msg,
        "emotional_state": state,
        "mode": "simulated"
    }


async def generate_roleplay_reply(
    scenario_id: str,
    messages: List[Dict[str, str]],
    force_simulated: bool = False
) -> Dict[str, Any]:
    """
    Generate the next persona response in the roleplay.
    Uses Google Gemini API if configured & not forced simulated,
    otherwise uses intelligent dynamic simulation.
    Supports predefined scenarios (L-04, L-01) and custom generated scenarios.
    """
    from backend.scenarios.scenario_repository import get_scenario
    scenario_data = get_scenario(scenario_id)

    is_gemini_active = settings.is_gemini_active() and not force_simulated

    if scenario_id == "scenario_l04":
        system_instruction = NICK_SYSTEM_PROMPT
        persona_name = "Nick"
    elif scenario_id == "scenario_l01":
        system_instruction = JESSICA_SYSTEM_PROMPT
        persona_name = "Jessica"
    elif scenario_data and "metadata" in scenario_data and "persona" in scenario_data["metadata"]:
        p = scenario_data["metadata"]["persona"]
        persona_name = p.get("name", "Employee")
        system_instruction = f"""You are {persona_name}, a {p.get('role', 'team member')}.
Workplace Context: {scenario_data.get('situation', '')}
Your Initial Emotion: {p.get('initial_emotional_state', 'Defensive')}
Your Personality: {', '.join(p.get('personality_traits', []))}
Your Hidden Motivation: {', '.join(p.get('hidden_motivations', []))}

{DYNAMIC_CONVERSATIONAL_BEHAVIOUR_INSTRUCTIONS}
"""
    else:
        system_instruction = JESSICA_SYSTEM_PROMPT
        persona_name = "Employee"

    if is_gemini_active:
        try:
            gemini_resp = await call_gemini(
                model=settings.gemini_roleplay_model,
                system_instruction=system_instruction,
                messages=messages,
                temperature=0.75,
                json_mode=False
            )
            from backend.agents.elevenlabs_emotion import (
                inject_audio_tags,
                map_to_anam_director_cue,
                map_to_anam_idle_cue,
                strip_audio_tags,
            )

            # Estimate emotional state for UI progress, ElevenLabs v3 tone, & Anam Director Notes
            raw_reply = gemini_resp["text"].strip()
            raw_lower = raw_reply.lower()
            cues = _detect_sentiment_and_triggers(messages)

            meta = (scenario_data or {}).get("metadata") or {}
            persona_meta = meta.get("persona") or meta.get("jessica_persona") or meta.get("nick_persona") or {}
            init_emo = str(
                persona_meta.get("initial_emotional_state")
                or persona_meta.get("temperament")
                or ("Defensive" if scenario_id == "scenario_l01" else "Skeptical")
            ).lower()
            starts_tense = any(k in init_emo for k in ("defensive", "angry", "frustrated", "stressed", "burn"))
            reply_sounds_angry = any(
                k in raw_lower
                for k in ("[frustrated", "[snapping", "[tense", "[sighs, annoyed", "[sighs, defensive", "[angry", "why are you", "stop blaming", "not my fault")
            )
            reply_sounds_aligned = any(
                k in raw_lower
                for k in ("[warmly", "[collaborative", "[relieved", "thank you", "that works", "i can commit", "sounds fair")
            )

            if cues.get("is_accusatory") or (reply_sounds_angry and not reply_sounds_aligned):
                state = "Frustrated & Defensive"
            elif cues["turn_count"] >= 3 and cues["has_empathy"] and (cues["has_facts"] or cues["challenges_agreement"]) and not reply_sounds_angry:
                state = "Constructive & Committed"
            elif cues["turn_count"] >= 2 and (cues["has_empathy"] or cues["has_facts"]):
                state = "De-escalating & Cautious"
            elif starts_tense:
                state = "Defensive & Stressed"
            else:
                state = "Skeptical & Guarded"

            clean_reply = strip_audio_tags(raw_reply)
            emo_profile = derive_emotion_profile(state, raw_reply)
            injected = inject_audio_tags(
                raw_text=raw_reply,
                emotional_state=state,
                emotion_tag=emo_profile["emotion_tag"],
                turn_index=cues["turn_count"],
                force_audio_tags=True,
            )
            clean_reply = clean_reply or injected["clean_text"]
            _, director_cue = map_to_anam_director_cue(
                emotional_state=state,
                emotion_tag=emo_profile["emotion_tag"],
                text=raw_reply,
            )
            idle_cue = map_to_anam_idle_cue(
                emotional_state=state,
                emotion_tag=emo_profile["emotion_tag"],
                text=raw_reply,
            )
            return {
                "message": clean_reply,
                "tagged_message": injected["tagged_text"],
                "director_note_cue": director_cue,
                "idle_director_note_cue": idle_cue,
                "audio_tag": injected["audio_tag"],
                "persona_name": persona_name,
                "emotional_state": state,
                "emotion_tag": emo_profile["emotion_tag"],
                "vocal_tone": emo_profile["vocal_tone"],
                "mode": "gemini",
                "model": settings.gemini_roleplay_model
            }
        except Exception as e:
            logger.warning(f"Live Gemini roleplay call failed ({e}), falling back to simulated mode.")

    # Simulated fallback
    if scenario_id == "scenario_l04":
        sim_data = _simulate_nick_response(messages)
    elif scenario_id == "scenario_l01":
        sim_data = _simulate_jessica_response(messages)
    else:
        sim_data = _simulate_custom_persona_response(scenario_data, messages)

    from backend.agents.elevenlabs_emotion import inject_audio_tags, map_to_anam_director_cue, map_to_anam_idle_cue

    emo_profile = derive_emotion_profile(sim_data["emotional_state"], sim_data["message"])
    turn_idx = len([m for m in messages if m.get("role") in ("user", "manager")])
    injected_sim = inject_audio_tags(
        raw_text=sim_data["message"],
        emotional_state=sim_data["emotional_state"],
        emotion_tag=emo_profile["emotion_tag"],
        turn_index=turn_idx,
        force_audio_tags=True,
    )
    _, director_cue_sim = map_to_anam_director_cue(
        emotional_state=sim_data["emotional_state"],
        emotion_tag=emo_profile["emotion_tag"],
        text=sim_data["message"],
    )
    idle_cue_sim = map_to_anam_idle_cue(
        emotional_state=sim_data["emotional_state"],
        emotion_tag=emo_profile["emotion_tag"],
        text=sim_data["message"],
    )
    return {
        "message": sim_data["message"],
        "tagged_message": injected_sim["tagged_text"],
        "director_note_cue": director_cue_sim,
        "idle_director_note_cue": idle_cue_sim,
        "audio_tag": injected_sim["audio_tag"],
        "persona_name": persona_name,
        "emotional_state": sim_data["emotional_state"],
        "emotion_tag": emo_profile["emotion_tag"],
        "vocal_tone": emo_profile["vocal_tone"],
        "mode": "simulated",
        "model": "Simulated Persona Engine"
    }


# Context-aware accusatory cut-in phrases (excludes ambiguous single words like "blame"/"excuse")
PERSONA_CUTIN_TRIGGERS: List[str] = [
    "your fault",
    "stop complaining",
    "stop whining",
    "you're slacking",
    "you are slacking",
    "making excuses",
    "stop making excuses",
    "always make excuses",
    "you always",
    "you never",
    "bad attitude",
    "your attitude",
    "you're lazy",
    "you are lazy",
    "completely unacceptable",
    "totally unacceptable",
    "blaming everyone",
    "blame other teams",
    "sarah said",
]

_NEGATION_TERM_RE = re.compile(
    r"\b(?:don['’]?t|do\s+not|didn['’]?t|did\s+not|not|never|no|without|neither|isn['’]?t|aren['’]?t|won['’]?t|wouldn['’]?t)\b",
    re.IGNORECASE,
)


def detect_accusatory_cutin_phrase(
    text: str,
    extra_phrases: Optional[List[str]] = None,
) -> Optional[str]:
    """
    Context-aware check for direct accusatory patterns while ignoring negated or
    empathetic phrasing (e.g., "I don't blame you" or "not saying it's your fault").
    """
    clean = (text or "").strip().lower()
    if not clean:
        return None

    candidates = list(dict.fromkeys([*PERSONA_CUTIN_TRIGGERS, *(extra_phrases or [])]))
    for phrase in candidates:
        p = (phrase or "").strip().lower()
        if not p:
            continue
        pattern = re.compile(rf"\b{re.escape(p)}\b", re.IGNORECASE)
        for m in pattern.finditer(clean):
            raw_lookbehind = clean[max(0, m.start() - 32) : m.start()]
            clause_lookbehind = re.split(r"[.!?;,]", raw_lookbehind)[-1]
            if not _NEGATION_TERM_RE.search(clause_lookbehind):
                return phrase
    return None


async def generate_persona_interjection(
    scenario_id: str,
    partial_text: str,
    speech_duration_ms: int = 0,
    trigger_reason: str = "defensive_trigger",
    trigger_keyword: Optional[str] = None,
    messages: Optional[List[Dict[str, Any]]] = None,
    force_simulated: bool = False,
) -> Dict[str, Any]:
    """
    Generates an immediate, sharp 1-sentence in-character interjection when the learner
    either rambles (>8s without yielding) or triggers a defensive persona keyword.
    """
    from backend.scenarios.scenario_repository import get_scenario

    scenario_data = get_scenario(scenario_id)
    if scenario_id == "scenario_l04":
        persona_name = "Nick"
        persona_role = "Client Onboarding Specialist"
    elif scenario_id == "scenario_l01":
        persona_name = "Jessica"
        persona_role = "Account Executive"
    elif scenario_data and "metadata" in scenario_data and "persona" in scenario_data["metadata"]:
        p = scenario_data["metadata"]["persona"]
        persona_name = p.get("name", "Employee")
        persona_role = p.get("role", "Team Member")
    else:
        persona_name = "Employee"
        persona_role = "Team Member"

    # Reject false keyword triggers (e.g., "I don't blame you") on defensive_trigger requests
    extra_triggers = (
        scenario_data.get("metadata", {}).get("persona", {}).get("cutin_triggers", [])
        if scenario_data
        else []
    )
    matched_accusatory = detect_accusatory_cutin_phrase(partial_text, extra_phrases=extra_triggers)
    if trigger_reason != "prolonged_speech":
        if partial_text and partial_text.strip() and not matched_accusatory:
            emo_neutral = derive_emotion_profile("Neutral", partial_text)
            return {
                "interjection_text": "",
                "persona_name": persona_name,
                "emotional_state": "Listening",
                "emotion_tag": emo_neutral["emotion_tag"],
                "vocal_tone": emo_neutral["vocal_tone"],
                "trigger_reason": trigger_reason,
                "trigger_keyword": None,
                "ai_interrupted": False,
                "mode": "suppressed_non_accusatory",
            }
        trigger_keyword = matched_accusatory or trigger_keyword

    is_gemini_active = settings.is_gemini_active() and not force_simulated
    reason_desc = (
        f"the manager has been lecturing continuously for {round(speech_duration_ms / 1000, 1)}s without letting you speak"
        if trigger_reason == "prolonged_speech"
        else f"the manager used a defensive trigger phrase ('{trigger_keyword or 'blame'}')"
    )

    if is_gemini_active:
        try:
            sys_prompt = (
                f"You are {persona_name} ({persona_role}) in a tense workplace 1-on-1. "
                f"Interrupt the manager mid-sentence because {reason_desc}. "
                f"Respond with ONLY ONE sharp, realistic, natural 6-14 word interjection starting with a cut-in phrase "
                f"(such as 'Wait, stop right there—' or 'Hold on a second—'). Stay in character."
            )
            prompt_msg = f"Manager is currently saying mid-turn: \"{partial_text}\""
            resp = await call_gemini(
                model=settings.gemini_roleplay_model,
                system_instruction=sys_prompt,
                messages=[{"role": "user", "content": prompt_msg}],
                temperature=0.65,
                json_mode=False,
                thinking_budget=0,
            )
            cut_text = resp["text"].strip().strip('"')
            emo_profile = derive_emotion_profile("Angry & Defensive", cut_text)
            return {
                "interjection_text": cut_text,
                "persona_name": persona_name,
                "emotional_state": "Defensive & Assertive",
                "emotion_tag": emo_profile["emotion_tag"],
                "vocal_tone": emo_profile["vocal_tone"],
                "trigger_reason": trigger_reason,
                "trigger_keyword": trigger_keyword,
                "ai_interrupted": True,
                "mode": "gemini",
            }
        except Exception as exc:
            logger.warning(f"Gemini interjection failed ({exc}), using instant persona interjection.")

    if trigger_reason == "prolonged_speech":
        cut_text = (
            f"Hold on—can I jump in for a second? You've been going on for a while without hearing what actually blocked me."
            if persona_name != "Nick"
            else "Wait a second—before we go further, can I clarify what actually happened on those client calls?"
        )
    elif trigger_keyword and any(k in trigger_keyword.lower() for k in ("sarah", "rumor")):
        cut_text = "Wait, stop right there—Sarah wasn't even on those client calls, so let's stick to actual logs!"
    else:
        cut_text = "Wait, hold on—stop right there! Calling it an attitude issue misses what IT and engineering actually broke."

    emo_profile = derive_emotion_profile("Angry & Defensive", cut_text)
    return {
        "interjection_text": cut_text,
        "persona_name": persona_name,
        "emotional_state": "Defensive & Assertive",
        "emotion_tag": emo_profile["emotion_tag"],
        "vocal_tone": emo_profile["vocal_tone"],
        "trigger_reason": trigger_reason,
        "trigger_keyword": trigger_keyword,
        "ai_interrupted": True,
        "mode": "simulated",
    }

