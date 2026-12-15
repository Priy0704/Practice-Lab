import React, { useState } from 'react';
import {
  FileText,
  Activity,
  UserCheck,
  CheckCircle,
  Lightbulb,
  ArrowRight,
  ArrowLeft,
  Sparkles,
  Award,
  AlertCircle
} from 'lucide-react';
import type { ScenarioDetail } from '../types';

interface KaylaApplicationProps {
  scenario: ScenarioDetail;
  onSubmitFinal: (kaylaSubmission: Record<string, string>) => void;
  onBackToRoleplay: () => void;
}

export const KaylaApplication: React.FC<KaylaApplicationProps> = ({
  scenario,
  onSubmitFinal,
  onBackToRoleplay,
}) => {
  const kaylaCase = scenario.metadata?.kayla_case;

  const [situationTask, setSituationTask] = useState('');
  const [action, setAction] = useState('');
  const [result, setResult] = useState('');
  const [alternativeAction, setAlternativeAction] = useState('');
  const [enhancedResult, setEnhancedResult] = useState('');

  const loadSampleDraft = () => {
    setSituationTask('During mobile app v3.2 release, 14 high-severity bug tickets remained in unassigned status for 48 hours past the 4-hour SLA.');
    setAction('Kayla noticed the Datadog crash spike at 9:30 AM Tuesday but did not page the on-call engineer or post in #incident-war-room, waiting until Thursday.');
    setResult('Checkout crash reports surged 35%, hotfix was delayed by 3 days, causing an estimated $42,000 in abandoned user checkouts.');
    // Demonstrating Linda's learned improvement (specific alternative action with clear channel, timing, and action):
    setAlternativeAction('Immediately upon observing the Datadog crash spike exceeding SLA threshold, page the on-call DevOps engineer and post the alert in #incident-war-room.');
    setEnhancedResult('DevOps deploys hotfix within 2 hours, preventing checkout crashes and protecting $42,000 in revenue.');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!situationTask.trim() || !action.trim() || !result.trim() || !alternativeAction.trim() || !enhancedResult.trim()) {
      alert('Please fill in all five STAR/AR components for Kayla before submitting.');
      return;
    }
    onSubmitFinal({
      situation_task: situationTask,
      action,
      result,
      alternative_action: alternativeAction,
      enhanced_result: enhancedResult,
    });
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Header */}
      <div className="flex items-center justify-between">
        <button
          onClick={onBackToRoleplay}
          className="inline-flex items-center space-x-1.5 text-xs font-semibold text-slate-600 hover:text-indigo-600 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Nick Roleplay</span>
        </button>

        <div className="flex items-center space-x-2 text-xs">
          <span className="font-bold px-2.5 py-1 rounded-md bg-emerald-600 text-white">
            Final Application
          </span>
          <span className="text-slate-500 font-medium">Independent Practice Case: Kayla</span>
        </div>
      </div>

      {/* Case Overview Card */}
      <div className="bg-white rounded-2xl p-6 sm:p-8 border border-slate-200 shadow-xs space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-5">
          <div className="space-y-1">
            <span className="text-xs font-bold text-emerald-600 uppercase tracking-wider">
              Independent Transfer Application
            </span>
            <h1 className="text-2xl font-bold text-slate-900">
              Employee Case: {kaylaCase?.employee_name || 'Kayla Chen'}
            </h1>
            <p className="text-xs text-slate-500">
              {kaylaCase?.employee_role} &bull; {kaylaCase?.department}
            </p>
          </div>

          <button
            onClick={loadSampleDraft}
            className="text-xs font-semibold px-3 py-1.5 rounded-lg border border-indigo-300 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 transition-colors"
          >
            Load Linda's Improved Draft
          </button>
        </div>

        {/* Situation Summary */}
        <div className="bg-slate-50 rounded-xl p-5 border border-slate-200 text-xs text-slate-700 leading-relaxed space-y-3">
          <p className="font-semibold text-slate-900">{kaylaCase?.summary}</p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
            <div className="bg-white p-3.5 rounded-lg border border-slate-200 space-y-1">
              <span className="font-bold text-indigo-700 block">Operational Data:</span>
              <ul className="list-disc list-inside text-slate-600 space-y-1">
                {kaylaCase?.operational_data?.map((d: string, i: number) => (
                  <li key={i}>{d}</li>
                ))}
              </ul>
            </div>

            <div className="bg-white p-3.5 rounded-lg border border-slate-200 space-y-1">
              <span className="font-bold text-purple-700 block">Behavioural Data & Perspective:</span>
              <ul className="list-disc list-inside text-slate-600 space-y-1">
                {kaylaCase?.behavioural_data?.map((d: string, i: number) => (
                  <li key={i}>{d}</li>
                ))}
              </ul>
              <p className="text-slate-500 italic pt-1">"{kaylaCase?.employee_perspective}"</p>
            </div>
          </div>
        </div>
      </div>

      {/* Input Form */}
      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="bg-white rounded-2xl p-6 sm:p-8 border border-slate-200 shadow-xs space-y-6">
          <div className="border-b border-slate-100 pb-4">
            <h2 className="text-lg font-bold text-slate-900">
              Construct Kayla's STAR/AR Documentation
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Apply what you practiced with Aaron: specify verified facts and write a concrete Alternative Action.
            </p>
          </div>

          <div className="space-y-4 text-xs">
            {/* 1. Situation / Task */}
            <div className="space-y-1.5">
              <label className="font-bold text-slate-800">1. Situation / Task (S/T)</label>
              <textarea
                rows={2}
                value={situationTask}
                onChange={(e) => setSituationTask(e.target.value)}
                placeholder="Operational context: v3.2 release, SLA expectations, unassigned bug backlog..."
                className="w-full p-3 rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            {/* 2. Action */}
            <div className="space-y-1.5">
              <label className="font-bold text-slate-800">2. Action (A)</label>
              <textarea
                rows={2}
                value={action}
                onChange={(e) => setAction(e.target.value)}
                placeholder="Specific action taken or omitted by Kayla regarding the Tuesday Datadog alert..."
                className="w-full p-3 rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            {/* 3. Result */}
            <div className="space-y-1.5">
              <label className="font-bold text-slate-800">3. Result (R)</label>
              <textarea
                rows={2}
                value={result}
                onChange={(e) => setResult(e.target.value)}
                placeholder="Measurable impact: 35% crash surge, 3-day turnaround, $42,000 lost revenue..."
                className="w-full p-3 rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            {/* 4. Alternative Action */}
            <div className="space-y-1.5">
              <label className="font-bold text-indigo-900 flex items-center space-x-1.5">
                <span>4. Alternative Action (AR - Part 1)</span>
                <span className="text-[10px] bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded-full font-bold">Key Focus</span>
              </label>
              <textarea
                rows={2}
                value={alternativeAction}
                onChange={(e) => setAlternativeAction(e.target.value)}
                placeholder="Concrete alternative action: page on-call DevOps engineer, alert #incident-war-room..."
                className="w-full p-3 rounded-xl border border-indigo-300 bg-indigo-50/20 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            {/* 5. Enhanced Result */}
            <div className="space-y-1.5">
              <label className="font-bold text-slate-800">5. Enhanced Result (AR - Part 2)</label>
              <textarea
                rows={2}
                value={enhancedResult}
                onChange={(e) => setEnhancedResult(e.target.value)}
                placeholder="Projected positive outcome: hotfix deployed within 2 hours, crashes prevented..."
                className="w-full p-3 rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div className="pt-4 flex justify-end">
            <button
              type="submit"
              className="flex items-center space-x-2 py-3.5 px-8 rounded-xl text-sm font-bold text-white bg-indigo-600 hover:bg-indigo-700 shadow-md shadow-indigo-100 transition-all cursor-pointer"
            >
              <span>Submit & Generate Comprehensive Evaluation</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
