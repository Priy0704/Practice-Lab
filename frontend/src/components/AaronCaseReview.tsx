import React, { useState } from 'react';
import {
  FileText,
  Activity,
  UserCheck,
  MessageSquare,
  AlertCircle,
  ArrowRight,
  ArrowLeft,
  CheckCircle,
  HelpCircle
} from 'lucide-react';
import type { ScenarioDetail } from '../types';

interface AaronCaseReviewProps {
  scenario: ScenarioDetail;
  onProceedToStar: () => void;
  onBack: () => void;
}

export const AaronCaseReview: React.FC<AaronCaseReviewProps> = ({
  scenario,
  onProceedToStar,
  onBack,
}) => {
  const [activeTab, setActiveTab] = useState<'all' | 'operational' | 'behavioural' | 'third_party'>('all');
  const aaronCase = scenario.metadata?.aaron_case;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Top Header */}
      <div className="flex items-center justify-between">
        <button
          onClick={onBack}
          className="inline-flex items-center space-x-1.5 text-xs font-semibold text-slate-600 hover:text-indigo-600 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Scenario Intro</span>
        </button>

        <div className="flex items-center space-x-2 text-xs">
          <span className="font-bold px-2.5 py-1 rounded-md bg-indigo-600 text-white">
            Stage 1 of 3
          </span>
          <span className="text-slate-500 font-medium">Review Performance Case</span>
        </div>
      </div>

      {/* Main Overview Card */}
      <div className="bg-white rounded-2xl p-6 sm:p-8 border border-slate-200 shadow-xs space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-5">
          <div className="space-y-1">
            <span className="text-xs font-bold text-indigo-600 uppercase tracking-wider">
              Performance Case Study & Evidence Log
            </span>
            <h1 className="text-2xl font-bold text-slate-900">
              Employee Case: {aaronCase?.employee_name || 'Aaron Vance'}
            </h1>
            <p className="text-xs text-slate-500">
              {aaronCase?.employee_role} &bull; {aaronCase?.department} &bull; Tenure: {aaronCase?.tenure}
            </p>
          </div>

          <div className="bg-amber-50 text-amber-900 border border-amber-200 px-3.5 py-2 rounded-xl text-xs max-w-sm">
            <div className="flex items-center space-x-1.5 font-bold mb-0.5">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>Learner Challenge</span>
            </div>
            Distinguish objective operational data from subjective opinions and third-party statements.
          </div>
        </div>

        {/* Case Summary */}
        <div className="bg-slate-50 rounded-xl p-5 border border-slate-200 text-sm text-slate-700 leading-relaxed">
          <span className="font-bold text-slate-900 block mb-1">Executive Summary:</span>
          {aaronCase?.summary}
        </div>

        {/* Filter Tabs */}
        <div className="flex items-center space-x-2 border-b border-slate-200 pb-2 overflow-x-auto text-xs font-semibold">
          <button
            onClick={() => setActiveTab('all')}
            className={`px-3 py-1.5 rounded-lg transition-colors ${
              activeTab === 'all'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            All Evidence Sources
          </button>
          <button
            onClick={() => setActiveTab('operational')}
            className={`px-3 py-1.5 rounded-lg transition-colors ${
              activeTab === 'operational'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Operational Performance Data
          </button>
          <button
            onClick={() => setActiveTab('behavioural')}
            className={`px-3 py-1.5 rounded-lg transition-colors ${
              activeTab === 'behavioural'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Behavioural Observations
          </button>
          <button
            onClick={() => setActiveTab('third_party')}
            className={`px-3 py-1.5 rounded-lg transition-colors ${
              activeTab === 'third_party'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Third-Party Feedback
          </button>
        </div>

        {/* Evidence Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Operational Data */}
          {(activeTab === 'all' || activeTab === 'operational') && (
            <div className="bg-white rounded-xl p-5 border border-slate-200 shadow-xs space-y-3">
              <div className="flex items-center space-x-2 text-indigo-700 font-bold text-xs">
                <Activity className="w-4 h-4" />
                <span className="uppercase tracking-wider">Operational Data (Metrics & Logs)</span>
              </div>
              <ul className="space-y-2 text-xs text-slate-700">
                {aaronCase?.operational_data?.map((item: string, idx: number) => (
                  <li key={idx} className="flex items-start space-x-2 bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                    <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 mt-1.5 shrink-0" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
              <p className="text-[11px] text-slate-500 italic">
                * Operational data is objective, verifiable in system audits, and measures outputs against standards.
              </p>
            </div>
          )}

          {/* Behavioural Data */}
          {(activeTab === 'all' || activeTab === 'behavioural') && (
            <div className="bg-white rounded-xl p-5 border border-slate-200 shadow-xs space-y-3">
              <div className="flex items-center space-x-2 text-purple-700 font-bold text-xs">
                <UserCheck className="w-4 h-4" />
                <span className="uppercase tracking-wider">Observed Behavioural Data</span>
              </div>
              <ul className="space-y-2 text-xs text-slate-700">
                {aaronCase?.behavioural_data?.map((item: string, idx: number) => (
                  <li key={idx} className="flex items-start space-x-2 bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                    <span className="w-1.5 h-1.5 rounded-full bg-purple-500 mt-1.5 shrink-0" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
              <p className="text-[11px] text-slate-500 italic">
                * Behavioural data documents how the employee interacts, communicates, and acts in the team.
              </p>
            </div>
          )}

          {/* Third-Party Feedback */}
          {(activeTab === 'all' || activeTab === 'third_party') && (
            <div className="bg-white rounded-xl p-5 border border-slate-200 shadow-xs space-y-3">
              <div className="flex items-center space-x-2 text-amber-700 font-bold text-xs">
                <MessageSquare className="w-4 h-4" />
                <span className="uppercase tracking-wider">Third-Party Feedback (Secondary Source)</span>
              </div>
              <ul className="space-y-2 text-xs text-slate-700">
                {aaronCase?.third_party_feedback?.map((item: string, idx: number) => (
                  <li key={idx} className="flex items-start space-x-2 bg-amber-50/50 p-2.5 rounded-lg border border-amber-100">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500 mt-1.5 shrink-0" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
              <p className="text-[11px] text-amber-800 bg-amber-50 p-2 rounded-md">
                <strong>Critical Coaching Rule:</strong> Third-party comments must be investigated and verified against operational facts before presenting them to the employee.
              </p>
            </div>
          )}

          {/* Employee's Own Perspective */}
          {activeTab === 'all' && (
            <div className="bg-white rounded-xl p-5 border border-slate-200 shadow-xs space-y-3">
              <div className="flex items-center space-x-2 text-slate-700 font-bold text-xs">
                <HelpCircle className="w-4 h-4" />
                <span className="uppercase tracking-wider">Aaron's Stated Perspective</span>
              </div>
              <div className="bg-slate-50 p-3 rounded-lg border border-slate-100 text-xs text-slate-700 leading-relaxed italic">
                "{aaronCase?.employee_perspective}"
              </div>
              <p className="text-[11px] text-slate-500">
                Understanding Aaron's workload perspective is key to developing a realistic, collaborative Alternative Action.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Action Footer */}
      <div className="flex items-center justify-between pt-2">
        <button
          onClick={onBack}
          className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900"
        >
          Back
        </button>
        <button
          onClick={onProceedToStar}
          className="flex items-center space-x-2 py-3 px-6 rounded-xl text-sm font-bold text-white bg-indigo-600 hover:bg-indigo-700 shadow-md shadow-indigo-100 transition-all duration-150"
        >
          <span>Proceed to Stage 2: Write STAR/AR</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
