import React, { useState } from 'react';
import {
  FileText,
  CheckCircle,
  AlertTriangle,
  Lightbulb,
  ArrowRight,
  ArrowLeft,
  RotateCcw,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  BookOpen
} from 'lucide-react';
import type { ScenarioDetail, StarValidationResponse } from '../types';
import { validateStarSubmission } from '../services/api';

interface StarWorkspaceProps {
  scenario: ScenarioDetail;
  onProceedToRoleplay: (submission: Record<string, string>) => void;
  onBackToCase: () => void;
}

export const StarWorkspace: React.FC<StarWorkspaceProps> = ({
  scenario,
  onProceedToRoleplay,
  onBackToCase,
}) => {
  // 5 STAR/AR fields
  const [situationTask, setSituationTask] = useState('');
  const [action, setAction] = useState('');
  const [result, setResult] = useState('');
  const [alternativeAction, setAlternativeAction] = useState('');
  const [enhancedResult, setEnhancedResult] = useState('');

  const [isValidating, setIsValidating] = useState(false);
  const [validationResult, setValidationResult] = useState<StarValidationResponse | null>(null);

  // Quick load presets for testing/demonstration
  const loadLindasInitialDraft = () => {
    setSituationTask('Over the past 3 weeks, 4 enterprise onboarding projects were delayed by 8 to 12 days, including Acme Corp and Zenith Retail.');
    setAction('Aaron logged project status updates 4 days late in Jira and missed two scheduled weekly client check-in calls without giving 24h prior notice.');
    setResult('Acme Corp escalated to our VP threatening contract cancellation, and 30-day onboarding CSAT fell from 94% to 79%.');
    // Notice the classic Linda Foster weak statement:
    setAlternativeAction('He should have communicated better and managed his time more proactively.');
    setEnhancedResult('The clients would have been happier and the projects would finish faster.');
    setValidationResult(null);
  };

  const loadExemplaryDraft = () => {
    setSituationTask('During October, Aaron was responsible for 4 enterprise onboarding projects with a standard 30-day milestone delivery expectation.');
    setAction('When CSV schema errors occurred, Aaron logged Jira updates 4 days late and missed 2 scheduled client check-ins with Acme Corp and Zenith without 24h notice.');
    setResult('Acme Corp VP escalated threatening contract cancellation, milestone completion dropped from 98% to 71%, and CSAT dropped from 94% to 79%.');
    setAlternativeAction('When technical blockers arose, notify the client 24 hours in advance to reschedule with a revised timeline, and log the blocker in Jira tagging DevOps.');
    setEnhancedResult('Client expectations remain managed, trust is preserved, CSAT remains above 90%, and DevOps resolves technical bottlenecks before escalation.');
    setValidationResult(null);
  };

  const handleValidate = async () => {
    if (!situationTask.trim() || !action.trim() || !result.trim() || !alternativeAction.trim() || !enhancedResult.trim()) {
      alert('Please fill in all five STAR/AR components before submitting for validation.');
      return;
    }

    setIsValidating(true);
    try {
      const res = await validateStarSubmission({
        situation_task: situationTask,
        action,
        result,
        alternative_action: alternativeAction,
        enhanced_result: enhancedResult,
        case_type: 'aaron'
      });
      setValidationResult(res);
    } catch (err) {
      console.error(err);
      alert('Validation error occurred. Please try again.');
    } finally {
      setIsValidating(false);
    }
  };

  const handleContinue = () => {
    onProceedToRoleplay({
      situation_task: situationTask,
      action,
      result,
      alternative_action: alternativeAction,
      enhanced_result: enhancedResult,
    });
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Stage Header */}
      <div className="flex items-center justify-between">
        <button
          onClick={onBackToCase}
          className="inline-flex items-center space-x-1.5 text-xs font-semibold text-slate-600 hover:text-indigo-600 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Case Review</span>
        </button>

        <div className="flex items-center space-x-2 text-xs">
          <span className="font-bold px-2.5 py-1 rounded-md bg-indigo-600 text-white">
            Stage 2 of 3
          </span>
          <span className="text-slate-500 font-medium">STAR/AR Writing Task</span>
        </div>
      </div>

      {/* Intro Header */}
      <div className="bg-white rounded-2xl p-6 sm:p-8 border border-slate-200 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <span className="text-xs font-bold text-indigo-600 uppercase tracking-wider">
              Structured Skill Practice
            </span>
            <h1 className="text-2xl font-bold text-slate-900">
              Construct Aaron's STAR/AR Example
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Translate Aaron's case evidence into an objective, actionable STAR/AR framework.
            </p>
          </div>

          {/* Quick presets */}
          <div className="flex items-center space-x-2">
            <button
              onClick={loadLindasInitialDraft}
              className="text-xs font-semibold px-3 py-1.5 rounded-lg border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 transition-colors"
              title="Loads Linda's typical draft with a weak alternative action to test coaching feedback"
            >
              Load Linda's Draft (Weak Alternative Action)
            </button>
            <button
              onClick={loadExemplaryDraft}
              className="text-xs font-semibold px-3 py-1.5 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 transition-colors"
              title="Loads a fully specific exemplary STAR/AR"
            >
              Load Exemplary Draft
            </button>
          </div>
        </div>

        {/* Helpful Banner */}
        <div className="bg-indigo-50/60 rounded-xl p-4 border border-indigo-100 text-xs text-indigo-900 flex items-start space-x-3">
          <Lightbulb className="w-4 h-4 text-indigo-600 mt-0.5 shrink-0" />
          <div>
            <span className="font-bold">Linda's Learning Focus:</span> Avoid vague advice like "communicate better".
            Construct an Alternative Action (A) that specifies <em>what</em> to communicate, <em>to whom</em>, <em>through which channel</em>, and <em>by when</em>.
          </div>
        </div>
      </div>

      {/* 5 Input Fields */}
      <div className="space-y-6">
        {/* Field 1: Situation / Task */}
        <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center space-x-2">
              <span className="w-5 h-5 rounded-md bg-indigo-100 text-indigo-700 flex items-center justify-center text-xs font-mono">1</span>
              <span>Situation / Task (S/T)</span>
            </label>
            <span className="text-[11px] text-slate-500">Dates, operational context, and core expectations</span>
          </div>
          <textarea
            rows={2}
            value={situationTask}
            onChange={(e) => setSituationTask(e.target.value)}
            placeholder="Describe the context: e.g. Over the past 3 weeks, 4 enterprise onboarding projects were delayed by 8–12 days..."
            className="w-full p-3 text-xs rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
          />
          {validationResult?.components['Situation / Task'] && (
            <ComponentFeedbackCard feedback={validationResult.components['Situation / Task']} />
          )}
        </div>

        {/* Field 2: Action */}
        <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center space-x-2">
              <span className="w-5 h-5 rounded-md bg-indigo-100 text-indigo-700 flex items-center justify-center text-xs font-mono">2</span>
              <span>Action (A)</span>
            </label>
            <span className="text-[11px] text-slate-500">Specific actions taken or omitted (not general attitudes)</span>
          </div>
          <textarea
            rows={2}
            value={action}
            onChange={(e) => setAction(e.target.value)}
            placeholder="Document what Aaron specifically did or failed to do: e.g. Missed two weekly calls with Acme Corp without notice, logged Jira status 4 days late..."
            className="w-full p-3 text-xs rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
          />
          {validationResult?.components['Action'] && (
            <ComponentFeedbackCard feedback={validationResult.components['Action']} />
          )}
        </div>

        {/* Field 3: Result */}
        <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center space-x-2">
              <span className="w-5 h-5 rounded-md bg-indigo-100 text-indigo-700 flex items-center justify-center text-xs font-mono">3</span>
              <span>Result (R)</span>
            </label>
            <span className="text-[11px] text-slate-500">Measurable operational and customer business impact</span>
          </div>
          <textarea
            rows={2}
            value={result}
            onChange={(e) => setResult(e.target.value)}
            placeholder="Quantify the business impact: e.g. Customer CSAT dropped from 94% to 79%, client escalated to VP threatening cancellation..."
            className="w-full p-3 text-xs rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
          />
          {validationResult?.components['Result'] && (
            <ComponentFeedbackCard feedback={validationResult.components['Result']} />
          )}
        </div>

        {/* Field 4: Alternative Action */}
        <div className="bg-white rounded-2xl p-6 border-2 border-indigo-200 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold text-indigo-900 uppercase tracking-wider flex items-center space-x-2">
              <span className="w-5 h-5 rounded-md bg-indigo-600 text-white flex items-center justify-center text-xs font-mono">4</span>
              <span>Alternative Action (AR - Part 1)</span>
              <span className="text-[10px] bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded-full font-bold">Key Subskill</span>
            </label>
            <span className="text-[11px] text-indigo-600 font-semibold">What specific alternative behaviour should Aaron take?</span>
          </div>
          <textarea
            rows={3}
            value={alternativeAction}
            onChange={(e) => setAlternativeAction(e.target.value)}
            placeholder="Be specific! What should Aaron do differently, to whom, via what channel, and by when? (Avoid vague advice like 'communicate better')"
            className="w-full p-3 text-xs rounded-xl border border-indigo-300 focus:outline-hidden focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 bg-indigo-50/10"
          />
          {validationResult?.components['Alternative Action'] && (
            <ComponentFeedbackCard feedback={validationResult.components['Alternative Action']} />
          )}
        </div>

        {/* Field 5: Enhanced Result */}
        <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center space-x-2">
              <span className="w-5 h-5 rounded-md bg-indigo-100 text-indigo-700 flex items-center justify-center text-xs font-mono">5</span>
              <span>Enhanced Result (AR - Part 2)</span>
            </label>
            <span className="text-[11px] text-slate-500">Realistic, positive projected outcome</span>
          </div>
          <textarea
            rows={2}
            value={enhancedResult}
            onChange={(e) => setEnhancedResult(e.target.value)}
            placeholder="Describe the positive business outcome: e.g. Client expectations remain managed, confidence is protected, CSAT stays high..."
            className="w-full p-3 text-xs rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
          />
          {validationResult?.components['Enhanced Result'] && (
            <ComponentFeedbackCard feedback={validationResult.components['Enhanced Result']} />
          )}
        </div>
      </div>

      {/* Validation Summary & Actions */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs space-y-4">
        {validationResult && (
          <div className="p-4 rounded-xl border bg-slate-50 border-slate-200 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                Overall Validation Feedback
              </span>
              <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-indigo-100 text-indigo-800">
                Score: {validationResult.overall_score} / 5
              </span>
            </div>
            <p className="text-xs text-slate-700 leading-relaxed">
              {validationResult.overall_feedback}
            </p>
          </div>
        )}

        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-2">
          <button
            onClick={handleValidate}
            disabled={isValidating}
            className="w-full sm:w-auto flex items-center justify-center space-x-2 py-3 px-6 rounded-xl text-xs font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 transition-colors disabled:opacity-50"
          >
            <Sparkles className="w-4 h-4" />
            <span>{isValidating ? 'Validating Components...' : 'Validate STAR/AR Components'}</span>
          </button>

          <button
            onClick={handleContinue}
            disabled={!validationResult}
            className={`w-full sm:w-auto flex items-center justify-center space-x-2 py-3 px-6 rounded-xl text-xs font-bold text-white transition-all shadow-md ${
              validationResult
                ? 'bg-indigo-600 hover:bg-indigo-700 shadow-indigo-100 cursor-pointer'
                : 'bg-slate-300 cursor-not-allowed opacity-60'
            }`}
          >
            <span>Proceed to Stage 3: Roleplay with Nick</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

interface ComponentFeedbackCardProps {
  feedback: {
    status: string;
    score: number;
    specificity: string;
    evidence_quality: string;
    missing_information: string;
    weak_statements: string[];
    contextual_hint: string;
    positive_notes: string[];
  };
}

const ComponentFeedbackCard: React.FC<ComponentFeedbackCardProps> = ({ feedback }) => {
  const isGood = feedback.score >= 4;
  const isAcceptable = feedback.score === 3;

  return (
    <div className={`mt-2 p-3.5 rounded-xl border text-xs space-y-2 ${
      isGood
        ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
        : isAcceptable
        ? 'bg-blue-50/70 border-blue-200 text-blue-950'
        : 'bg-amber-50/70 border-amber-200 text-amber-950'
    }`}>
      {/* Metrics Row */}
      <div className="flex flex-wrap items-center gap-2 text-[10px] font-semibold">
        <span className={`px-2 py-0.5 rounded-md ${
          isGood ? 'bg-emerald-200 text-emerald-900' : isAcceptable ? 'bg-blue-200 text-blue-900' : 'bg-amber-200 text-amber-900'
        }`}>
          Score: {feedback.score}/5 ({feedback.status.replace('_', ' ')})
        </span>
        <span className="px-2 py-0.5 rounded-md bg-white/80 border border-current">
          Specificity: {feedback.specificity}
        </span>
        <span className="px-2 py-0.5 rounded-md bg-white/80 border border-current">
          Evidence: {feedback.evidence_quality}
        </span>
      </div>

      {/* Weak Statements */}
      {feedback.weak_statements && feedback.weak_statements.length > 0 && (
        <div className="flex items-start space-x-1.5 text-amber-900 text-[11px] bg-amber-100/60 p-2 rounded-lg">
          <AlertCircle className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />
          <div>
            <span className="font-bold">Weak Statement Detected: </span>
            {feedback.weak_statements.join('; ')}
          </div>
        </div>
      )}

      {/* Missing Information */}
      {feedback.missing_information && feedback.missing_information !== 'None identified' && (
        <div className="text-[11px] text-slate-700">
          <span className="font-semibold text-slate-900">Missing Information: </span>
          {feedback.missing_information}
        </div>
      )}

      {/* Contextual Hint */}
      {feedback.contextual_hint && (
        <div className="flex items-start space-x-1.5 bg-white p-2.5 rounded-lg border border-indigo-200 text-indigo-900 text-[11px] shadow-xs">
          <Lightbulb className="w-3.5 h-3.5 text-indigo-600 shrink-0 mt-0.5" />
          <div>
            <span className="font-bold">Contextual Coaching Hint: </span>
            {feedback.contextual_hint}
          </div>
        </div>
      )}
    </div>
  );
};
