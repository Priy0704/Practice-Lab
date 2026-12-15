import React from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  User,
  Bot,
  Target,
  CheckCircle2,
  Award,
  Layers,
  Sparkles,
  Info
} from 'lucide-react';
import type { ScenarioDetail } from '../types';

interface ScenarioIntroProps {
  scenario: ScenarioDetail;
  onBack: () => void;
  onStartPractice: () => void;
}

export const ScenarioIntro: React.FC<ScenarioIntroProps> = ({
  scenario,
  onBack,
  onStartPractice,
}) => {
  const isSkill2 = scenario.id === 'scenario_l04';
  const personaMeta = isSkill2
    ? scenario.metadata?.nick_persona
    : scenario.metadata?.jessica_persona;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Top Navigation */}
      <div className="flex items-center justify-between">
        <button
          onClick={onBack}
          className="inline-flex items-center space-x-1.5 text-xs font-semibold text-slate-600 hover:text-indigo-600 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to All Scenarios</span>
        </button>

        <div className="flex items-center space-x-2">
          <span className="text-xs font-mono font-bold px-2.5 py-1 rounded-md bg-slate-100 text-slate-700">
            {scenario.code}
          </span>
          <span className="text-xs font-semibold px-2.5 py-1 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-100">
            {scenario.experience} Mode
          </span>
        </div>
      </div>

      {/* Main Title Header */}
      <div className="bg-white rounded-2xl p-6 sm:p-8 border border-slate-200 shadow-xs space-y-4">
        <div className="space-y-1">
          <span className="text-xs font-bold text-indigo-600 uppercase tracking-wider">
            {scenario.skill_name}
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            {scenario.title}
          </h1>
        </div>

        {/* Situation Card */}
        <div className="bg-slate-50 rounded-xl p-5 border border-slate-200 space-y-2">
          <h2 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center space-x-1.5">
            <Info className="w-4 h-4 text-indigo-500" />
            <span>Workplace Situation</span>
          </h2>
          <p className="text-sm text-slate-700 leading-relaxed">
            {scenario.situation}
          </p>
          <div className="pt-2 text-xs font-semibold text-indigo-900 flex items-center space-x-1.5">
            <Target className="w-3.5 h-3.5 text-indigo-600" />
            <span>Focus: {scenario.what_learner_needs_to_learn}</span>
          </div>
        </div>
      </div>

      {/* Roles & Personas Section */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Learner Role Card */}
        <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs space-y-4 flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center font-bold">
                <User className="w-5 h-5" />
              </div>
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-blue-600">Your Role</span>
                <h3 className="text-base font-bold text-slate-900">{scenario.learner_persona}</h3>
              </div>
            </div>

            <div className="text-xs text-slate-600 space-y-2 pt-2">
              <div className="flex items-center justify-between py-1 border-b border-slate-100">
                <span className="text-slate-500">Proficiency / State:</span>
                <span className="font-semibold text-slate-800">{scenario.learner_state}</span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-slate-100">
                <span className="text-slate-500">Skill Track:</span>
                <span className="font-semibold text-slate-800">{scenario.skill_name}</span>
              </div>
              <p className="pt-1 text-slate-600 leading-relaxed italic">
                "{scenario.expected_outcome}"
              </p>
            </div>
          </div>
          <div className="text-[11px] bg-blue-50/60 text-blue-800 p-3 rounded-lg border border-blue-100">
            You will act as the manager in this simulation. Apply leadership communication principles throughout.
          </div>
        </div>

        {/* AI Employee Persona Card */}
        <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs space-y-4 flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center font-bold">
                <Bot className="w-5 h-5" />
              </div>
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-purple-600">AI Employee Persona</span>
                <h3 className="text-base font-bold text-slate-900">{personaMeta?.name || 'Employee Persona'}</h3>
              </div>
            </div>

            <div className="text-xs text-slate-600 space-y-2 pt-2">
              <div className="flex items-center justify-between py-1 border-b border-slate-100">
                <span className="text-slate-500">Role:</span>
                <span className="font-semibold text-slate-800">{personaMeta?.role || 'Team Member'}</span>
              </div>
              <div className="py-1">
                <span className="text-slate-500 block mb-1">Behavioral Disposition:</span>
                <p className="text-slate-700 leading-relaxed font-medium">
                  {isSkill2
                    ? 'Realistic employee receiving STAR/AR feedback. Questioning vague claims, sensitive to unverified rumors, receptive to objective operational data and collaborative solutions.'
                    : 'Defensive, stressed by CRM rollout, prone to sidetracking to external issues, prone to superficial compliance ("fine whatever") unless engaged with genuine empathy and grounded facts.'}
                </p>
              </div>
            </div>
          </div>
          <div className="text-[11px] bg-purple-50/60 text-purple-800 p-3 rounded-lg border border-purple-100 flex items-center space-x-1.5">
            <Sparkles className="w-4 h-4 text-purple-600 shrink-0" />
            <span>AI will dynamically adapt emotional state based on your conversational choices.</span>
          </div>
        </div>
      </div>

      {/* Subskills Table / Grid */}
      <div className="bg-white rounded-2xl p-6 sm:p-8 border border-slate-200 shadow-xs space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900 flex items-center space-x-2">
              <Layers className="w-5 h-5 text-indigo-600" />
              <span>Subskills Being Practised</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Targeted behavioral competencies evaluated during this practice session
            </p>
          </div>
          <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700">
            {scenario.subskills.length} Subskills
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {scenario.subskills.map((subskill) => (
            <div
              key={subskill.id}
              className="bg-slate-50 rounded-xl p-4 border border-slate-100 space-y-1.5"
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-mono font-bold text-indigo-600 bg-indigo-100/60 px-2 py-0.5 rounded-sm">
                  {subskill.id}
                </span>
              </div>
              <h4 className="text-xs font-bold text-slate-900">{subskill.name}</h4>
              <p className="text-[11px] text-slate-600 leading-relaxed">
                {subskill.description}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Evaluation Rubrics Overview */}
      <div className="bg-white rounded-2xl p-6 sm:p-8 border border-slate-200 shadow-xs space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900 flex items-center space-x-2">
              <Award className="w-5 h-5 text-indigo-600" />
              <span>Performance Evaluation KPIs</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Assessed on a strict 5-point scale (Poor, Below Expectations, Meets Expectations, Good, Excellent)
            </p>
          </div>
          <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">
            {scenario.kpis.length} Defined KPIs
          </span>
        </div>

        <div className="space-y-3">
          {scenario.kpis.map((kpi) => (
            <div
              key={kpi.id}
              className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
            >
              <div className="space-y-1">
                <div className="flex items-center space-x-2">
                  <span className="font-mono font-bold text-slate-900">{kpi.id}</span>
                  <span className="font-semibold text-slate-800">{kpi.name}</span>
                  <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-slate-200 text-slate-700">
                    {kpi.type} ({kpi.weight_percentage}%)
                  </span>
                </div>
                <p className="text-slate-600 text-[11px]">{kpi.description}</p>
              </div>

              <div className="text-[11px] text-slate-500 sm:text-right shrink-0">
                <span className="font-medium">Subskills: </span>
                {kpi.applicable_subskills.join(', ')}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Start Button Footer */}
      <div className="pt-2 flex justify-end">
        <button
          onClick={onStartPractice}
          className="flex items-center space-x-2 py-3.5 px-8 rounded-xl text-sm font-bold text-white bg-indigo-600 hover:bg-indigo-700 shadow-lg shadow-indigo-100 transition-all duration-150 transform hover:-translate-y-0.5"
        >
          <span>{isSkill2 ? 'Enter Stage 1: Review Aaron\'s Case' : 'Start Practice Conversation with Jessica'}</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
