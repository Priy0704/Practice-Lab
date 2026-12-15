"""
Rubrics and KPI Scoring Rules for AI Practice Lab
Defines the 5-point evaluation scale, weighting formulas, and rubric definitions
for Skill 2 (L-04 Linda Foster), Skill 4 (L-01 Jennifer Walsh), and Dynamic Scenarios.
"""

from typing import Dict, Any, List, Optional
from pydantic import BaseModel


SCORE_LABELS = {
    1: "Poor",
    2: "Below Expectations",
    3: "Meets Expectations",
    4: "Good",
    5: "Excellent"
}


class IndividualKPIResult(BaseModel):
    kpi_id: str
    kpi_name: str
    kpi_type: str  # "skill2", "common", "specific", "behavior"
    weight_percentage: float
    score: Optional[int] = None  # 1 to 5, or None for Not Observed
    score_label: str  # "Poor", "Below Expectations", ..., "Not Observed"
    observed: bool = True
    evidence: str
    positive_observations: List[str]
    missed_opportunities: List[str]
    improvement_recommendation: str


class OverallEvaluationResult(BaseModel):
    scenario_id: str
    skill_id: str
    overall_percentage: float
    overall_score_out_of_5: float
    overall_rating: str
    kpi_results: List[IndividualKPIResult]
    strengths_summary: List[str]
    areas_for_improvement: List[str]
    suggested_better_responses: List[Dict[str, str]]
    feedback_mode: str  # "gemini" or "simulated"
    comparison_improvement: Optional[Dict[str, Any]] = None  # for Kayla vs Aaron comparison
    duration_seconds: Optional[int] = None
    pacing_summary: Optional[str] = None
