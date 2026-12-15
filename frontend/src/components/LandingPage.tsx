import React from 'react';
import { ArrowRight, BookOpen, Target, UserCheck, Shield, Sparkles, CheckCircle, BrainCircuit } from 'lucide-react';
import type { ScenarioMeta } from '../types';

interface LandingPageProps {
  scenarios: ScenarioMeta[];
  onSelectScenario: (scenarioId: string) => void;
  isLoading: boolean;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  scenarios,
  onSelectScenario,
  isLoading
}) => {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-12">
      {/* Hero Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-white p-8 sm:p-12 shadow-xl border border-indigo-900/40">
        <div className="absolute top-0 right-0 -mt-12 -mr-12 w-96 h-96 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-1/3 -mb-16 w-80 h-80 bg-purple-500/10 rounded-full blur-2xl pointer-events-none" />

        <div className="relative z-10 max-w-3xl space-y-4">
          <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 text-xs font-semibold uppercase tracking-wider">
            <BrainCircuit className="w-3.5 h-3.5" />
            <span>AI Practice Lab &bull; Enterprise Leadership Sim</span>
          </div>
          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white leading-tight">
            Realistic workplace roleplay. Objective KPI mastery.
          </h1>
          <p className="text-slate-300 text-base sm:text-lg leading-relaxed">
            Practice essential management conversations with dynamic AI personas. Receive real-time evidence-based evaluation against strict leadership rubrics and improve through structured reflection.
          </p>

          <div className="pt-2 flex flex-wrap gap-4 text-xs font-medium text-slate-300">
            <div className="flex items-center space-x-1.5">
              <CheckCircle className="w-4 h-4 text-emerald-400" />
              <span>Two Core Leadership Skills</span>
            </div>
            <div className="flex items-center space-x-1.5">
              <CheckCircle className="w-4 h-4 text-emerald-400" />
              <span>Evidence-Based 5-Point KPI Rubrics</span>
            </div>
            <div className="flex items-center space-x-1.5">
              <CheckCircle className="w-4 h-4 text-emerald-400" />
              <span>Separate Roleplay & Evaluation Agents</span>
            </div>
          </div>
        </div>
      </div>

      {/* Scenarios Section */}
      <div className="space-y-6">
        <div className="flex items-end justify-between border-b border-slate-200 pb-4">
          <div>
            <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Available Practice Scenarios</h2>
            <p className="text-sm text-slate-500 mt-0.5">
              Select a scenario below to explore the case, review learning objectives, and start your practice.
            </p>
          </div>
          <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
            2 Scenarios
          </span>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {[1, 2].map((i) => (
              <div key={i} className="h-96 rounded-2xl bg-white border border-slate-200 p-8 animate-pulse space-y-4">
                <div className="h-6 w-1/3 bg-slate-200 rounded-sm" />
                <div className="h-8 w-3/4 bg-slate-200 rounded-sm" />
                <div className="h-24 bg-slate-100 rounded-xl" />
                <div className="h-10 bg-slate-200 rounded-lg mt-auto" />
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            {scenarios.map((scenario) => {
              const isSkill2 = scenario.id === 'scenario_l04';
              return (
                <div
                  key={scenario.id}
                  className="bg-white rounded-2xl border border-slate-200 hover:border-indigo-300 shadow-sm hover:shadow-lg transition-all duration-200 flex flex-col justify-between overflow-hidden group"
                >
                  {/* Card Header & Badges */}
                  <div className="p-7 space-y-5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-2">
                        <span className="text-xs font-mono font-bold px-2.5 py-1 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-100">
                          {scenario.code}
                        </span>
                        <span className="text-xs font-semibold px-2.5 py-1 rounded-md bg-slate-100 text-slate-700">
                          {scenario.experience}
                        </span>
                      </div>
                      <span className={`text-xs font-semibold px-2.5 py-1 rounded-full border ${
                        isSkill2
                          ? 'bg-blue-50 text-blue-700 border-blue-200'
                          : 'bg-purple-50 text-purple-700 border-purple-200'
                      }`}>
                        {scenario.learner_state}
                      </span>
                    </div>

                    {/* Titles */}
                    <div className="space-y-1">
                      <h3 className="text-xl font-bold text-slate-900 group-hover:text-indigo-600 transition-colors">
                        {scenario.title}
                      </h3>
                      <div className="flex items-center space-x-1.5 text-xs font-semibold text-indigo-700">
                        <BookOpen className="w-3.5 h-3.5" />
                        <span>{scenario.skill_name}</span>
                      </div>
                    </div>

                    {/* Learner Persona & Situation */}
                    <div className="bg-slate-50/80 rounded-xl p-4 border border-slate-100 space-y-3">
                      <div className="flex items-center justify-between text-xs text-slate-600">
                        <span className="flex items-center space-x-1 font-semibold text-slate-900">
                          <UserCheck className="w-3.5 h-3.5 text-indigo-500" />
                          <span>Learner Persona:</span>
                        </span>
                        <span className="font-bold text-slate-800">{scenario.learner_persona}</span>
                      </div>

                      <div className="text-xs text-slate-600 leading-relaxed">
                        <span className="font-semibold text-slate-900 block mb-1">Workplace Situation:</span>
                        {scenario.situation}
                      </div>
                    </div>

                    {/* Expected Outcome */}
                    <div className="space-y-1 text-xs text-slate-600">
                      <span className="font-semibold text-slate-900 flex items-center space-x-1">
                        <Target className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Expected Learning Outcome:</span>
                      </span>
                      <p className="text-slate-600 leading-relaxed italic pl-5">
                        "{scenario.expected_outcome}"
                      </p>
                    </div>

                    {/* Meta tags */}
                    <div className="pt-2 flex flex-wrap gap-2 text-[11px] font-medium text-slate-500">
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200">
                        {scenario.subskills_count} Subskills Practised
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200">
                        {scenario.kpis_count} Evaluation KPIs
                      </span>
                      {isSkill2 ? (
                        <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200">
                          3 Stages (Case Review + STAR/AR + Roleplay)
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-md bg-purple-50 text-purple-700 border border-purple-200">
                          Dynamic Defensive Roleplay Simulation
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Card Footer Button */}
                  <div className="p-7 pt-0">
                    <button
                      onClick={() => onSelectScenario(scenario.id)}
                      className="w-full flex items-center justify-center space-x-2 py-3 px-4 rounded-xl text-sm font-bold text-white bg-indigo-600 hover:bg-indigo-700 group-hover:bg-indigo-600 shadow-md shadow-indigo-100 transition-all duration-150"
                    >
                      <span>Start Practice</span>
                      <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
