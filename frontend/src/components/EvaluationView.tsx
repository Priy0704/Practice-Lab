import React, { useState } from 'react';
import {
  RotateCcw,
  MessageSquare,
  History,
  Target,
  CheckCircle2,
  Lightbulb,
  ArrowLeft,
} from 'lucide-react';
import type { EvaluationResult, ScenarioDetail } from '../types';
import { ReportScorecard } from './ReportScorecard';

interface EvaluationViewProps {
  evaluation: EvaluationResult;
  scenario: ScenarioDetail;
  onRetry: () => void;
  onGoHome: () => void;
  onOpenHistory?: () => void;
}

export const EvaluationView: React.FC<EvaluationViewProps> = ({
  evaluation,
  scenario,
  onRetry,
  onGoHome,
  onOpenHistory,
}) => {
  const [showContext, setShowContext] = useState(true);
  const isSkill2 = scenario.id === 'scenario_l04';
  const personaName =
    scenario.metadata?.persona?.name || (isSkill2 ? 'Nick' : scenario.id === 'scenario_l01' ? 'Jessica' : 'Employee');
  const personaRole =
    scenario.metadata?.persona?.role ||
    (isSkill2 ? 'Onboarding Specialist, Operations' : scenario.id === 'scenario_l01' ? 'Account Executive, Sales' : 'Team Member');

  return (
    <div className="flex-1 flex flex-col h-full bg-gradient-to-br from-[#f4f5fc] via-[#eceef9] to-[#e7eaf7] overflow-hidden">
      {/* Top Frosted Header Bar matching Practice Lab aesthetic */}
      <header className="h-16 px-6 flex items-center justify-between gap-4 shrink-0">
        <div className="min-w-0">
          <div className="flex items-center space-x-2">
            <span className="text-[11px] font-semibold text-[#e11d48]">
              Evaluation Report &bull; {scenario.code}
            </span>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/80 border border-indigo-100 text-slate-700">
              {evaluation.overall_rating}
            </span>
          </div>
          <h1 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight truncate">
            {scenario.title || scenario.learner_persona}
          </h1>
        </div>

        <div className="flex items-center space-x-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowContext((v) => !v)}
            className={`px-3.5 py-1.5 rounded-full border text-xs font-semibold transition-all flex items-center space-x-1.5 shadow-2xs cursor-pointer ${
              showContext
                ? 'bg-[#161936] border-[#161936] text-white'
                : 'bg-white/90 border-indigo-100/80 text-slate-700 hover:bg-white'
            }`}
          >
            <Lightbulb className={`w-3.5 h-3.5 ${showContext ? 'text-amber-300' : 'text-indigo-600'}`} />
            <span>{showContext ? 'Hide Context' : 'Scenario Info'}</span>
          </button>

          {onOpenHistory && (
            <button
              type="button"
              onClick={onOpenHistory}
              className="px-3.5 py-1.5 rounded-full bg-white/90 hover:bg-white border border-indigo-100/80 text-xs font-semibold text-slate-700 transition-colors flex items-center space-x-1.5 shadow-2xs cursor-pointer"
            >
              <History className="w-3.5 h-3.5 text-[#e11d48]" />
              <span>Practice History</span>
            </button>
          )}

          <button
            type="button"
            onClick={onGoHome}
            className="px-3.5 py-1.5 rounded-full bg-white/90 hover:bg-white border border-indigo-100/80 text-xs font-semibold text-slate-600 transition-colors flex items-center space-x-1.5 shadow-2xs cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Lab</span>
          </button>

          <button
            type="button"
            onClick={onRetry}
            className="flex items-center space-x-1.5 px-4 py-1.5 rounded-full text-xs font-bold text-white bg-[#e11d48] hover:bg-[#be123c] transition-all shadow-sm cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Retry Practice</span>
          </button>
        </div>
      </header>

      {/* Main Content Area: Visual Scorecard + Collapsible Right Context Card */}
      <div className="flex-1 flex gap-5 px-6 pb-6 overflow-hidden min-h-0">
        <div className="flex-1 overflow-y-auto pr-1">
          <ReportScorecard evaluation={evaluation} />
        </div>

        {showContext && (
          <aside className="w-80 xl:w-88 bg-white/90 backdrop-blur-md rounded-3xl border border-white/80 shadow-xl p-6 overflow-y-auto space-y-5 shrink-0">
            <div className="flex items-center space-x-2 text-slate-900 font-bold text-sm border-b border-slate-100 pb-3">
              <MessageSquare className="w-4 h-4 text-[#e11d48]" />
              <span>Scenario Context</span>
            </div>

            <div className="space-y-1.5">
              <h4 className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Situation</h4>
              <p className="text-xs text-slate-700 leading-relaxed">{scenario.situation}</p>
            </div>

            <div className="space-y-1.5">
              <h4 className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Your Role</h4>
              <p className="text-xs text-slate-800 font-semibold">{scenario.learner_persona} &bull; Manager</p>
            </div>

            <div className="space-y-1.5">
              <h4 className="text-[10px] font-bold uppercase tracking-wider text-slate-400">AI Persona</h4>
              <div className="bg-slate-50/90 p-3.5 rounded-2xl border border-slate-200/80">
                <p className="text-xs font-bold text-slate-900">{personaName}</p>
                <p className="text-[11px] text-slate-500 mt-0.5">{personaRole}</p>
              </div>
            </div>

            {scenario.learning_objectives && scenario.learning_objectives.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center space-x-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  <Target className="w-3.5 h-3.5 text-[#e11d48]" />
                  <span>Learning Objectives</span>
                </div>
                <ul className="space-y-1.5 text-[11px] text-slate-700">
                  {scenario.learning_objectives.map((obj, i) => (
                    <li key={i} className="flex items-start space-x-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                      <span className="leading-snug">{obj}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={onRetry}
                className="w-full flex items-center justify-center space-x-2 py-2.5 rounded-full bg-[#161936] hover:bg-[#232752] text-white text-xs font-bold transition-all shadow-sm cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Start New Practice Session</span>
              </button>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
};
