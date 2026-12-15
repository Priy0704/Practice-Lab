import React, { useState, useEffect } from 'react';
import {
  History,
  RotateCcw,
  MessageSquare,
  Award,
  Trash2,
  Calendar,
  BookOpen,
  Target,
  CheckCircle2,
  CheckCircle,
  ArrowLeft,
  Clock,
  RefreshCw,
  Zap,
} from 'lucide-react';
import type {
  PracticeSessionSummary,
  PracticeSessionRecord,
  LearnerUser,
  ScenarioDetail,
} from '../types';
import {
  fetchPracticeHistory,
  fetchScenarioDetail,
  fetchSessionDetail,
  deletePracticeSession,
} from '../services/api';
import { ReportScorecard } from './ReportScorecard';

interface HistoryViewProps {
  currentUser: LearnerUser;
  onSelectScenarioToPractice: (scenarioId: string, fallbackScenario?: ScenarioDetail | null) => void;
  onClose: () => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  currentUser,
  onSelectScenarioToPractice,
  onClose,
}) => {
  const [sessions, setSessions] = useState<PracticeSessionSummary[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [selectedSession, setSelectedSession] = useState<PracticeSessionRecord | null>(null);
  const [fallbackScenarioDetail, setFallbackScenarioDetail] = useState<ScenarioDetail | null>(null);
  const [isLoadingList, setIsLoadingList] = useState(true);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);
  const [activeTab, setActiveTab] = useState<'evaluation' | 'scenario' | 'transcript'>('evaluation');

  useEffect(() => {
    loadHistory();
  }, []);

  const loadHistory = async () => {
    setIsLoadingList(true);
    try {
      const data = await fetchPracticeHistory(currentUser.email);
      setSessions(data);
      if (data.length > 0 && !selectedSessionId) {
        loadDetail(data[0].id);
      }
    } catch (err) {
      console.error('Failed to load history:', err);
    } finally {
      setIsLoadingList(false);
    }
  };

  const loadDetail = async (id: string) => {
    setSelectedSessionId(id);
    setIsLoadingDetail(true);
    setFallbackScenarioDetail(null);
    try {
      const detail = await fetchSessionDetail(id);
      setSelectedSession(detail);
      if (detail.scenario_detail) {
        setFallbackScenarioDetail(detail.scenario_detail);
      } else if (detail.scenario_id) {
        try {
          const scn = await fetchScenarioDetail(detail.scenario_id);
          setFallbackScenarioDetail(scn);
        } catch {}
      }
    } catch (err) {
      console.error('Failed to load session details:', err);
    } finally {
      setIsLoadingDetail(false);
    }
  };

  const handleDelete = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm('Are you sure you want to delete this practice record?')) return;
    try {
      await deletePracticeSession(id);
      setSessions((prev) => prev.filter((s) => s.id !== id));
      if (selectedSessionId === id) {
        setSelectedSessionId(null);
        setSelectedSession(null);
        setFallbackScenarioDetail(null);
      }
    } catch (err) {
      console.error(err);
      alert('Failed to delete session');
    }
  };

  const formatDuration = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}m ${s}s`;
  };

  const formatOffset = (offset?: number) => {
    if (offset === undefined || offset === null) return '';
    const sec = Math.max(0, Math.round(offset));
    return `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
  };

  const formatDate = (isoString?: string) => {
    if (!isoString) return 'Recent';
    try {
      const d = new Date(isoString);
      return d.toLocaleDateString([], {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return isoString;
    }
  };

  const activeScenario = selectedSession?.scenario_detail || fallbackScenarioDetail;

  return (
    <div className="flex-1 flex flex-col h-full bg-gradient-to-br from-[#f4f5fc] via-[#eceef9] to-[#e7eaf7] overflow-hidden">
      {/* Top Frosted Header matching Practice Lab aesthetic */}
      <header className="h-16 px-6 flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center space-x-3">
          <div className="w-9 h-9 rounded-2xl bg-white/90 border border-indigo-100 text-[#e11d48] flex items-center justify-center shadow-2xs">
            <History className="w-4 h-4" />
          </div>
          <div>
            <span className="text-[11px] font-bold text-[#e11d48] uppercase tracking-wider block leading-none">
              Session Archive
            </span>
            <h1 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight mt-0.5">
              Practice History &amp; Full Reports
            </h1>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="px-4 py-1.5 rounded-full bg-white/90 hover:bg-white border border-indigo-100/80 text-xs font-semibold text-slate-700 transition-all shadow-2xs flex items-center space-x-1.5 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Practice Lab</span>
        </button>
      </header>

      {/* Main Content Layout: Frosted Session List + Detail Pane */}
      <div className="flex-1 flex gap-5 px-6 pb-6 overflow-hidden min-h-0">
        {/* Left List of Past Sessions */}
        <aside className="w-72 lg:w-80 xl:w-88 bg-white/90 backdrop-blur-md rounded-3xl border border-white/80 shadow-xl flex flex-col shrink-0 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-white/60">
            <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wider">
              Saved Sessions ({sessions.length})
            </span>
            <button
              type="button"
              onClick={loadHistory}
              className="px-2.5 py-1 rounded-full bg-rose-50 hover:bg-rose-100 text-[11px] text-[#e11d48] font-semibold flex items-center space-x-1 transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-3 h-3 ${isLoadingList ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5">
            {isLoadingList ? (
              <div className="p-8 text-center text-xs text-slate-400">Loading history...</div>
            ) : sessions.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <History className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="text-xs text-slate-500 font-medium">No past sessions recorded yet.</p>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  Complete a conversation roleplay and click &quot;End Session&quot; to archive your report here.
                </p>
              </div>
            ) : (
              sessions.map((sess) => {
                const isSelected = sess.id === selectedSessionId;
                return (
                  <div
                    key={sess.id}
                    onClick={() => loadDetail(sess.id)}
                    className={`p-3.5 rounded-2xl border text-xs cursor-pointer transition-all relative group ${
                      isSelected
                        ? 'bg-indigo-50/75 border-indigo-300 shadow-sm ring-1 ring-indigo-200/70'
                        : 'bg-white/80 border-slate-200/80 hover:border-indigo-200 hover:bg-white'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-0.5 min-w-0">
                        <span className="text-[10px] font-bold text-[#e11d48] block truncate">
                          {sess.skill_name || 'Leadership Practice'}
                        </span>
                        <h4 className="font-bold text-slate-900 line-clamp-1">{sess.scenario_title}</h4>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => handleDelete(sess.id, e)}
                        className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-rose-600 p-1 rounded-full hover:bg-rose-50 transition-all cursor-pointer shrink-0"
                        title="Delete record"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-[10px]">
                      <span className="text-slate-500 flex items-center space-x-1 truncate">
                        <Calendar className="w-3 h-3 text-slate-400 shrink-0" />
                        <span className="truncate">{formatDate(sess.completed_at)}</span>
                      </span>

                      <div className="flex items-center space-x-1.5 shrink-0">
                        <span className="text-slate-500 font-medium">{formatDuration(sess.duration_seconds)}</span>
                        {sess.overall_communication_score !== undefined &&
                          sess.overall_communication_score !== null && (
                            <span className="px-2 py-0.5 rounded-full font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                              {sess.overall_communication_score}/100
                            </span>
                          )}
                        <span className="px-2 py-0.5 rounded-full font-bold bg-[#161936] text-white">
                          {sess.overall_score_out_of_5}/5
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </aside>

        {/* Right Detail Pane */}
        <div className="flex-1 min-w-0 flex flex-col gap-4 overflow-hidden">
          {isLoadingDetail ? (
            <div className="flex-1 bg-white/80 backdrop-blur-md rounded-3xl border border-white/80 shadow-xl flex items-center justify-center p-8 text-xs text-slate-500">
              Loading session details...
            </div>
          ) : !selectedSession ? (
            <div className="flex-1 bg-white/80 backdrop-blur-md rounded-3xl border border-white/80 shadow-xl flex flex-col items-center justify-center p-8 text-center text-slate-400 space-y-2">
              <MessageSquare className="w-10 h-10 text-slate-300" />
              <p className="text-xs font-medium text-slate-500">
                Select a practice session from the left to inspect the full report, scenario, and transcript.
              </p>
            </div>
          ) : (
            <>
              {/* Selected Session Top Frosted Card with Non-Wrapping Pill Tabs */}
              <div className="bg-white/90 backdrop-blur-md rounded-3xl border border-white/80 shadow-lg px-6 py-4 shrink-0 space-y-3.5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 space-y-1">
                    <span className="text-[11px] font-bold text-[#e11d48] uppercase tracking-wider block">
                      {selectedSession.skill_name}
                    </span>
                    <h2 className="text-lg font-bold text-slate-900 tracking-tight truncate">
                      {selectedSession.scenario_title}
                    </h2>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                      <span>
                        Learner: <strong className="text-slate-800">{selectedSession.learner_name}</strong>
                      </span>
                      <span>&bull;</span>
                      <span>
                        AI Persona: <strong className="text-slate-800">{selectedSession.persona_name}</strong>
                      </span>
                      <span>&bull;</span>
                      <span className="inline-flex items-center space-x-1">
                        <Clock className="w-3 h-3 text-slate-400" />
                        <span>{formatDuration(selectedSession.duration_seconds)}</span>
                      </span>
                      <span>&bull;</span>
                      <span>{selectedSession.turn_count} turns</span>
                      {selectedSession.capture_mode && (
                        <>
                          <span>&bull;</span>
                          <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold text-[10px]">
                            {selectedSession.capture_mode.replace('_', ' + ')}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectScenarioToPractice(selectedSession.scenario_id, activeScenario)}
                    className="flex items-center space-x-1.5 px-4 py-2 rounded-full text-xs font-bold text-white bg-[#e11d48] hover:bg-[#be123c] transition-all shadow-sm cursor-pointer shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Practice Again</span>
                  </button>
                </div>

                {/* Single-line Segmented Pill Tab Switcher (no text wrapping / focus boxes) */}
                <div className="inline-flex items-center flex-wrap gap-1.5 bg-slate-100/90 p-1 rounded-full border border-slate-200/70 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => setActiveTab('evaluation')}
                    className={`px-4 py-1.5 rounded-full flex items-center space-x-1.5 transition-all whitespace-nowrap cursor-pointer focus:outline-hidden ${
                      activeTab === 'evaluation'
                        ? 'bg-[#161936] text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                    }`}
                  >
                    <Award className="w-3.5 h-3.5" />
                    <span>
                      Full Report (
                      {selectedSession.evaluation_result.communication_report
                        ? `${selectedSession.evaluation_result.communication_report.overall_communication_score}/100 • `
                        : ''}
                      {selectedSession.overall_score_out_of_5}/5)
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('scenario')}
                    className={`px-4 py-1.5 rounded-full flex items-center space-x-1.5 transition-all whitespace-nowrap cursor-pointer focus:outline-hidden ${
                      activeTab === 'scenario'
                        ? 'bg-[#161936] text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                    }`}
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>Scenario &amp; Objectives</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('transcript')}
                    className={`px-4 py-1.5 rounded-full flex items-center space-x-1.5 transition-all whitespace-nowrap cursor-pointer focus:outline-hidden ${
                      activeTab === 'transcript'
                        ? 'bg-[#161936] text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                    }`}
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>Transcript ({selectedSession.transcript.length})</span>
                  </button>
                </div>
              </div>

              {/* Scrollable Tab Body */}
              <div className="flex-1 overflow-y-auto pr-1 min-h-0">
                {activeTab === 'evaluation' ? (
                  <ReportScorecard evaluation={selectedSession.evaluation_result} />
                ) : activeTab === 'scenario' ? (
                  <div className="max-w-5xl mx-auto bg-white/95 backdrop-blur-md rounded-3xl border border-white/90 p-7 shadow-md space-y-6 text-xs">
                    {activeScenario ? (
                      <>
                        <div className="border-b border-slate-100 pb-4">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-[#e11d48]">
                            {activeScenario.code} &bull; {activeScenario.skill_name}
                          </span>
                          <h3 className="text-lg font-bold text-slate-900 mt-0.5">{activeScenario.title}</h3>
                          <p className="text-slate-600 leading-relaxed mt-2">{activeScenario.situation}</p>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div className="p-4 rounded-2xl bg-slate-50/90 border border-slate-200/80 space-y-1">
                            <span className="text-[10px] font-bold uppercase text-slate-500">Learner Role (Human)</span>
                            <p className="font-bold text-slate-900">
                              {activeScenario.learner_persona || selectedSession.learner_name} &bull; Manager
                            </p>
                          </div>
                          <div className="p-4 rounded-2xl bg-rose-50/60 border border-rose-200/80 space-y-1">
                            <span className="text-[10px] font-bold uppercase text-rose-700">AI Persona</span>
                            <p className="font-bold text-slate-900">
                              {activeScenario.metadata?.persona?.name || selectedSession.persona_name} &bull;{' '}
                              {activeScenario.metadata?.persona?.role || 'Team Member'}
                            </p>
                            {activeScenario.learner_state && (
                              <p className="text-[11px] text-slate-600">State: {activeScenario.learner_state}</p>
                            )}
                          </div>
                        </div>

                        {activeScenario.learning_objectives && activeScenario.learning_objectives.length > 0 && (
                          <div className="space-y-2">
                            <h4 className="font-bold text-slate-900 flex items-center space-x-1.5">
                              <Target className="w-4 h-4 text-[#e11d48]" />
                              <span>Learning Objectives</span>
                            </h4>
                            <ul className="space-y-1.5 text-slate-700">
                              {activeScenario.learning_objectives.map((obj, i) => (
                                <li key={i} className="flex items-start space-x-2">
                                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                                  <span>{obj}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {activeScenario.success_criteria && activeScenario.success_criteria.length > 0 && (
                          <div className="p-4 rounded-2xl bg-slate-50/90 border border-slate-200/80 space-y-2">
                            <h4 className="font-bold text-slate-900 flex items-center space-x-1.5">
                              <CheckCircle className="w-4 h-4 text-[#e11d48]" />
                              <span>Success Criteria</span>
                            </h4>
                            <ul className="space-y-1 text-slate-700">
                              {activeScenario.success_criteria.map((c, i) => (
                                <li key={i} className="flex items-start space-x-2">
                                  <span className="text-[#e11d48] font-bold">&bull;</span>
                                  <span>{c}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {activeScenario.kpis && activeScenario.kpis.length > 0 && (
                          <div className="space-y-2.5 pt-2 border-t border-slate-100">
                            <h4 className="font-bold text-slate-900 uppercase tracking-wider text-[11px]">
                              Evaluated Scenario KPIs
                            </h4>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              {activeScenario.kpis.map((kpi) => (
                                <div
                                  key={kpi.id}
                                  className="p-3.5 rounded-2xl border border-slate-200/80 bg-slate-50/60 flex items-center justify-between gap-2"
                                >
                                  <div>
                                    <span className="font-mono text-[10px] text-slate-400 block">{kpi.id}</span>
                                    <span className="font-bold text-slate-800">{kpi.name}</span>
                                  </div>
                                  <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-rose-50 text-[#e11d48] border border-rose-200 shrink-0">
                                    {kpi.weight_percentage}%
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </>
                    ) : (
                      <p className="text-slate-500">
                        Scenario snapshot unavailable for this archive record ({selectedSession.scenario_title}).
                      </p>
                    )}
                  </div>
                ) : (
                  /* Frosted Transcript Feed */
                  <div className="max-w-4xl mx-auto bg-white/95 backdrop-blur-md rounded-3xl border border-white/90 p-6 shadow-md space-y-4">
                    {selectedSession.transcript.map((msg, idx) => {
                      const isManager = msg.role === 'manager' || msg.role === 'user';
                      const off = formatOffset(msg.offset_seconds);
                      return (
                        <div key={idx} className="flex flex-col space-y-1">
                          {!isManager ? (
                            <div className="flex items-start space-x-3 max-w-2xl">
                              <div className="w-8 h-8 rounded-full bg-rose-100 text-[#e11d48] font-bold text-xs flex items-center justify-center shrink-0 mt-1 border border-rose-200">
                                {selectedSession.persona_name.charAt(0)}
                              </div>
                              <div className="space-y-1">
                                <div className="flex items-center space-x-2 flex-wrap text-[11px] text-slate-500">
                                  <span className="font-bold text-slate-800">{selectedSession.persona_name}</span>
                                  <span>{msg.timestamp || ''}</span>
                                  {off && <span className="font-mono text-[10px] text-slate-400">[{off}]</span>}
                                  {msg.interrupted_by === 'ai' && (
                                    <span className="px-2 py-0.5 rounded-full bg-rose-100 text-[#e11d48] border border-rose-200 text-[10px] font-bold inline-flex items-center space-x-1">
                                      <Zap className="w-2.5 h-2.5" />
                                      <span>AI Interrupted</span>
                                    </span>
                                  )}
                                  {msg.truncated && msg.interrupted_by === 'learner' && (
                                    <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200 text-[10px] font-bold">
                                      Learner Barge-In
                                    </span>
                                  )}
                                </div>
                                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 text-xs text-slate-800 shadow-2xs leading-relaxed">
                                  {msg.content}
                                </div>
                              </div>
                            </div>
                          ) : (
                            <div className="flex items-start space-x-3 max-w-2xl ml-auto flex-row-reverse space-x-reverse">
                              <div className="w-8 h-8 rounded-full bg-[#161936] text-white font-bold text-xs flex items-center justify-center shrink-0 mt-1">
                                {(selectedSession.learner_name || 'M').charAt(0)}
                              </div>
                              <div className="space-y-1 text-right">
                                <div className="flex items-center justify-end space-x-2 flex-wrap text-[11px] text-slate-500">
                                  {msg.truncated && msg.interrupted_by === 'ai' && (
                                    <span className="px-2 py-0.5 rounded-full bg-rose-100 text-[#e11d48] border border-rose-200 text-[10px] font-bold">
                                      Cut off by AI
                                    </span>
                                  )}
                                  {off && <span className="font-mono text-[10px] text-slate-400">[{off}]</span>}
                                  <span>{msg.timestamp || ''}</span>
                                  <span className="font-bold text-slate-800">
                                    You ({selectedSession.learner_name || 'Manager'})
                                  </span>
                                </div>
                                <div className="bg-[#be123c] text-white rounded-2xl p-4 text-xs text-left shadow-xs leading-relaxed">
                                  {msg.content}
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
