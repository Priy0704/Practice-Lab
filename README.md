# AI Practice Lab (POC)

**AI Practice Lab** is a standalone, scenario-based conversational leadership simulation and performance assessment application. It empowers managers to practice critical leadership conversations with realistic AI employee personas and evaluate their conversational performance against objective, evidence-based KPI rubrics.

---

## 1. Product Objectives & Experience

The application is built around exactly **two practice scenarios** targeting distinct leadership competencies:

### Scenario 1: L-04 Linda Foster
* **Skill**: Skill 2 – Document Performance with STAR/AR
* **Learner State**: Strong knowledge, weak practice
* **Challenge**: Linda understands the theory but writes vague alternative actions (e.g. "He should communicate better") rather than asking the employee what could be done differently.
* **Multi-Stage Practice Flow**:
  1. **Stage 1: Aaron's Case Review**: Review operational metrics (delayed onboarding milestones, missed check-ins, CSAT drop from 94% to 79%), behavioural observations, and unverified third-party feedback.
  2. **Stage 2: STAR/AR Writing Task**: Complete 5 structured fields (Situation/Task, Action, Result, Alternative Action, Enhanced Result). Real-time component-by-component validation checks completeness, specificity, evidence quality, and flags weak statements with contextual coaching hints.
  3. **Stage 3: Roleplay with Nick**: Present the STAR/AR to Nick, a realistic employee persona who questions vague claims, pushes back on unverified rumors, and responds constructively to objective data.
  4. **Final Application: Kayla**: Transfer the skill to an independent performance case involving QA specialist Kayla Chen to demonstrate measurable improvement.

### Scenario 2: L-01 Jennifer Walsh
* **Skill**: Skill 4 – Respond to Defensive Reactions
* **Learner State**: State A – Foundation
* **Challenge**: First-time manager dealing with employee Jessica Ruiz, who has missed weekly targets for two months (12 vs 20 weekly completed accounts). Jessica becomes defensive, blames the new CRM system, sidetracks to marketing leads, or offers superficial compliance ("Fine, whatever you say") to end the meeting early.
* **Conversational AI Roleplay**: Dynamic emotional state adaptation where Jessica escalates if attacked, deflects if given the opportunity, but de-escalates and collaborates when Jennifer uses empathy + grounded facts and tests for genuine commitment.

---

## 2. Technology Stack

* **Frontend**: React 19, TypeScript, Vite, Tailwind CSS, Lucide Icons
* **Backend**: Python 3.11+, FastAPI, Uvicorn, Pydantic
* **AI Architecture**:
  * **Agent 1 (Roleplay Agent)**: Real-time simulation of employee personas (Nick, Jessica) using fast Gemini model (`GEMINI_ROLEPLAY_MODEL`, default `gemini-2.5-flash`).
  * **Agent 2 (Evaluation Agent)**: Structured JSON KPI evaluation using Gemini model (`GEMINI_EVALUATION_MODEL`, default `gemini-2.5-flash` / `gemini-2.5-pro`).
  * **Deterministic Fallback / Demo Mode**: Built-in interactive simulated persona and rubric engine that works out-of-the-box even without an API key.

---

## 3. Application Architecture & Project Structure

```
practice lab/
├── backend/
│   ├── config/
│   │   └── settings.py          # Environment & runtime settings
│   ├── scenarios/
│   │   └── scenario_repository.py # Metadata, facts, rubrics for L-04 & L-01
│   ├── agents/
│   │   ├── gemini_client.py     # Gemini API integration wrapper
│   │   ├── roleplay_agent.py    # Employee persona prompts & state machine
│   │   ├── evaluation_agent.py  # Structured JSON evaluation agent
│   │   └── star_validator.py    # STAR/AR component validation & hint generator
│   ├── evaluation/
│   │   ├── rubrics.py           # 5-point scale & data models
│   │   └── kpi_engine.py        # Evidence extraction & weighting formulas
│   └── main.py                  # FastAPI REST endpoints & SPA static file server
├── frontend/
│   ├── src/
│   │   ├── types/               # TypeScript interfaces
│   │   ├── services/            # API client
│   │   ├── components/
│   │   │   ├── Navbar.tsx       # Top bar with AI status pill & settings modal
│   │   │   ├── SettingsModal.tsx# Real-time API key and model configuration
│   │   │   ├── LandingPage.tsx  # Scenario selector cards
│   │   │   ├── ScenarioIntro.tsx# Objectives, subskills, personas, rubrics preview
│   │   │   ├── AaronCaseReview.tsx # Stage 1 evidence review
│   │   │   ├── StarWorkspace.tsx   # Stage 2 5-field writing & hint validator
│   │   │   ├── ConversationRoleplay.tsx # Stage 3 split-view chat roleplay
│   │   │   ├── KaylaApplication.tsx    # Final independent application case
│   │   │   └── EvaluationView.tsx      # Comprehensive KPI feedback dashboard
│   │   ├── App.tsx              # Main state machine and screen router
│   │   └── index.css            # Tailwind CSS styling
│   └── dist/                    # Pre-compiled static assets
├── tests/
│   └── test_flow.py             # Automated end-to-end test suite
├── run_app.py                   # Single-command application launcher
├── .env.example                 # Example environment variables
└── README.md
```

---

## 4. KPI Evaluation Rubrics & Formulas

### 5-Point Evaluation Scale:
* **1**: Poor
* **2**: Below Expectations
* **3**: Meets Expectations
* **4**: Good
* **5**: Excellent
* *(Marked "Not Observed" if behaviour was not demonstrated or no opportunity occurred; never assigned 1 by default)*

### Skill 2 KPIs (Linda Foster):
* Equal weighting (33.33% each):
  1. **S2-KPI-01**: Evidence Quality & Documentation (`s2_data_types`, `s2_why_how_document`, `s2_third_party`)
  2. **S2-KPI-02**: STAR/AR Completeness & Accuracy (`s2_write_star_ar`)
  3. **S2-KPI-03**: STAR/AR Presentation & Facilitation (`s2_present_star`)

### Skill 4 KPIs (Jennifer Walsh):
* **Common KPIs (50% combined weight, 10% each)**:
  1. **S4-CKPI-01**: Recognition of Defensive Behaviour
  2. **S4-CKPI-02**: Emotional Regulation
  3. **S4-CKPI-03**: Non-Defensive Communication
  4. **S4-CKPI-04**: Openness to Others' Perspectives
  5. **S4-CKPI-05**: Constructive Conversation Management
* **Scenario-Specific KPIs (50% combined weight, 16.66% each)**:
  1. **S4-SKPI-01**: Conversation Focus & Redirection (`s4_sidetracking`)
  2. **S4-SKPI-02**: Non-Blaming Communication (`s4_emotional_blaming`)
  3. **S4-SKPI-03**: Genuine Agreement & Commitment Clarification (`s4_agree_to_end`)
* **Formula**:
  $$\text{Overall Score (\%)} = \left(\frac{\text{Common KPI Average}}{5} \times 50\right) + \left(\frac{\text{Specific KPI Average}}{5} \times 50\right)$$

---

## 5. Quick Start Instructions

### Option A: Launch Integrated Server (Recommended)
FastAPI serves both the REST API and the compiled React single-page application at port 8000:

```bash
python run_app.py
```

Then open your browser to:
**[http://localhost:8000](http://localhost:8000)**

### Option B: Run Frontend and Backend in Development Mode
If you wish to edit frontend components live with Vite hot-module replacement:

1. **Start Backend**:
   ```bash
   python -m uvicorn backend.main:app --port 8000 --reload
   ```

2. **Start Frontend**:
   ```bash
   cd frontend
   npm run dev
   ```
   Open **[http://localhost:3000](http://localhost:3000)** (Vite automatically proxies `/api` requests to `http://localhost:8000`).

---

## 6. Configuring Google Gemini API

You can configure Gemini credentials in two ways:

1. **Through the UI**:
   * Click the **AI Mode** pill or **Settings** icon in the top navigation bar.
   * Enter your `GEMINI_API_KEY`.
   * Select your preferred models (e.g. `gemini-2.5-flash` or `gemini-2.5-pro`).
   * Click **Apply Configuration**.

2. **Through `.env` file**:
   ```env
   GEMINI_API_KEY=your_gemini_api_key_here
   GEMINI_ROLEPLAY_MODEL=gemini-2.5-flash
   GEMINI_EVALUATION_MODEL=gemini-2.5-flash
   DEMO_MODE=false
   ```

*Note: If no API key is set, the application operates in **Interactive Simulated Mode**, which features realistic, responsive employee dynamics and deterministic evidence-based scoring.*

---

## 7. Running Automated Verification Tests

A comprehensive test suite validates all 6 core subsystems:
```bash
python tests/test_flow.py
```
This tests scenario metadata, STAR/AR weak statement detection and hints, roleplay dynamics for Nick and Jessica, and KPI scoring formulas for both skills.

