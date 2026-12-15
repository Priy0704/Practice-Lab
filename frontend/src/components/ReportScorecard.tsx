import React from 'react';
import {
  TrendingUp,
  Sparkles,
  BarChart3,
  CheckCircle2,
  AlertTriangle,
  Video,
  CheckSquare,
  Clock,
  Zap,
  Award,
  ShieldCheck,
  Quote,
} from 'lucide-react';
import type { EvaluationResult } from '../types';

interface ReportScorecardProps {
  evaluation: EvaluationResult;
}

const ScoreRing: React.FC<{
  value: number;
  max: number;
  label: string;
  sublabel: string;
  strokeColor: string;
}> = ({ value, max, label, sublabel, strokeColor }) => {
  const pct = Math.min(100, Math.max(0, (value / max) * 100));
  const r = 34;
  const circ = 2 * Math.PI * r;
  const offset = circ - (pct / 100) * circ;

  return (
    <div className="flex flex-col items-center justify-center bg-white/[0.06] border border-white/10 rounded-2xl px-4 py-3 min-w-[126px]">
      <div className="relative w-20 h-20 flex items-center justify-center">
        <svg className="w-20 h-20 -rotate-90" viewBox="0 0 80 80">
          <circle cx="40" cy="40" r={r} stroke="rgba(255,255,255,0.12)" strokeWidth="6" fill="none" />
          <circle
            cx="40"
            cy="40"
            r={r}
            stroke={strokeColor}
            strokeWidth="6"
            strokeLinecap="round"
            fill="none"
            strokeDasharray={circ}
            strokeDashoffset={offset}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-lg font-extrabold text-white leading-none">{label}</span>
          <span className="text-[10px] text-slate-300 font-medium mt-0.5">{sublabel}</span>
        </div>
      </div>
    </div>
  );
};

export const ReportScorecard: React.FC<ReportScorecardProps> = ({ evaluation }) => {
  const commReport = evaluation.communication_report;

  return (
    <div className="max-w-5xl mx-auto space-y-5 pb-4">
      {/* Executive Dark-Indigo Hero Summary Card */}
      <div className="rounded-3xl bg-gradient-to-br from-[#161936] via-[#1c2046] to-[#232858] text-white p-6 sm:p-7 shadow-xl border border-indigo-400/15 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-3 flex-1 min-w-0">
          <div className="flex items-center flex-wrap gap-2">
            <span className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full bg-[#e11d48]/20 border border-rose-400/30 text-rose-200 text-[11px] font-bold uppercase tracking-wider">
              <Award className="w-3.5 h-3.5 text-rose-400" />
              <span>{evaluation.overall_rating}</span>
            </span>

            {commReport && (
              <span className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-full bg-white/10 border border-white/10 text-[10px] text-emerald-200 font-medium">
                <ShieldCheck className="w-3 h-3 text-emerald-400" />
                <span>
                  {commReport.raw_media_retained
                    ? 'Encrypted media retained'
                    : 'Privacy-first: Raw media deleted'}
                </span>
              </span>
            )}

            {evaluation.pacing_summary && (
              <span className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-full bg-white/10 border border-white/10 text-[10px] text-slate-200">
                <Clock className="w-3 h-3 text-indigo-300" />
                <span>{evaluation.pacing_summary}</span>
              </span>
            )}
          </div>

          <h2 className="text-xl font-bold tracking-tight text-white">
            Session Performance &amp; Coaching Summary
          </h2>

          <p className="text-xs sm:text-[13px] text-slate-200/95 leading-relaxed max-w-2xl">
            {commReport?.supportive_summary ||
              `Completed leadership practice with ${evaluation.overall_percentage}% KPI alignment (${evaluation.overall_score_out_of_5}/5). Review evidence-backed KPIs and suggested phrasing below.`}
          </p>

          {commReport && (
            <p className="text-[10px] text-slate-400">
              Coaching indicator note: Vocal prosody, eye focus, and facial expressions guide practice feedback only — never clinical or personality judgements.
            </p>
          )}
        </div>

        {/* Visual Score Rings */}
        <div className="flex items-center gap-3 shrink-0">
          <ScoreRing
            value={evaluation.overall_percentage}
            max={100}
            label={`${evaluation.overall_score_out_of_5}/5`}
            sublabel={`${evaluation.overall_percentage}% KPI`}
            strokeColor="#f43f5e"
          />
          {commReport && (
            <ScoreRing
              value={commReport.overall_communication_score}
              max={100}
              label={`${commReport.overall_communication_score}`}
              sublabel="/100 Comm"
              strokeColor="#34d399"
            />
          )}
        </div>
      </div>

      {/* Multimodal 6-Dimension Grid */}
      {commReport && (
        <section className="bg-white/95 backdrop-blur-md rounded-3xl border border-white/90 p-6 shadow-md space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                <BarChart3 className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Communication Delivery Breakdown</h3>
                <p className="text-[11px] text-slate-500">
                  Weighted coaching rubric across verbal clarity, tone, presence &amp; emotional intelligence
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 text-xs">
            {Object.entries(commReport.dimension_scores || {}).map(([key, dim]) => {
              const isNA = dim.status === 'not available' || dim.score_out_of_100 === null;
              const numScore = isNA ? 0 : Math.min(100, Math.max(0, Number(dim.score_out_of_100)));
              const barColor =
                numScore >= 80
                  ? 'from-emerald-500 to-teal-500'
                  : numScore >= 65
                  ? 'from-indigo-500 to-violet-500'
                  : 'from-amber-500 to-[#e11d48]';

              return (
                <div
                  key={key}
                  className="p-4 rounded-2xl border border-slate-200/80 bg-slate-50/75 hover:bg-white transition-colors space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-bold text-slate-900 block leading-snug">{dim.label}</span>
                      <span className="text-[10px] font-semibold text-slate-400">
                        Weight: {dim.weight_percentage}%
                      </span>
                    </div>
                    {isNA ? (
                      <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-slate-200 text-slate-600 uppercase shrink-0">
                        N/A
                      </span>
                    ) : (
                      <span className="text-sm font-extrabold text-[#161936] bg-indigo-50 border border-indigo-100 px-2.5 py-0.5 rounded-full shrink-0">
                        {dim.score_out_of_100}
                      </span>
                    )}
                  </div>

                  {!isNA && (
                    <div className="w-full h-2 bg-slate-200/80 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full bg-gradient-to-r ${barColor}`}
                        style={{ width: `${numScore}%` }}
                      />
                    </div>
                  )}

                  <p className="text-[11px] text-slate-600 leading-relaxed">{dim.summary}</p>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Full-Duplex Interruption & Turn-Taking Telemetry */}
      {commReport?.interruption_summary &&
        commReport.interruption_summary.total_interruptions > 0 && (
          <section className="bg-white/95 backdrop-blur-md rounded-3xl border border-rose-200/70 p-6 shadow-md space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center space-x-2">
                <div className="w-8 h-8 rounded-xl bg-rose-50 text-[#e11d48] flex items-center justify-center">
                  <Zap className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Full-Duplex Interruption &amp; Turn-Taking Telemetry
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Real-time barge-ins, persona cut-ins, and response yield speed
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                <span className="px-3 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                  Learner Barge-Ins: {commReport.interruption_summary.learner_barge_in_count}
                </span>
                <span className="px-3 py-1 rounded-full bg-rose-50 text-[#e11d48] border border-rose-200">
                  AI Cut-Ins: {commReport.interruption_summary.ai_cut_in_count}
                </span>
                {commReport.interruption_summary.avg_latency_to_yield_ms !== undefined &&
                  commReport.interruption_summary.avg_latency_to_yield_ms !== null && (
                    <span className="px-3 py-1 rounded-full bg-indigo-50 text-indigo-800 border border-indigo-200">
                      Avg Yield Latency: {commReport.interruption_summary.avg_latency_to_yield_ms} ms (
                      {commReport.interruption_summary.yielded_within_500ms_count} &le;500ms)
                    </span>
                  )}
              </div>
            </div>

            {commReport.interruption_summary.truncated_dialogue_snippet &&
              commReport.interruption_summary.truncated_dialogue_snippet.length > 0 && (
                <div className="bg-slate-50/90 rounded-2xl border border-slate-200 p-4 space-y-2 text-[11px]">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                    Truncated Dialogue Timeline (Used in KPI Scoring)
                  </span>
                  {commReport.interruption_summary.truncated_dialogue_snippet.map((t, i) => (
                    <div
                      key={i}
                      className="flex items-start justify-between gap-2 text-slate-700 border-b border-slate-200/70 last:border-0 pb-1.5 last:pb-0"
                    >
                      <div>
                        <span className="font-mono text-[10px] text-slate-400 mr-2">
                          [{t.offset_seconds ?? 0}s]
                        </span>
                        <strong className="capitalize text-slate-900">{t.speaker}:</strong>{' '}
                        <span>{t.text}</span>
                      </div>
                      {t.interrupted_by && (
                        <span className="text-[9px] font-bold uppercase px-2 py-0.5 rounded-full bg-rose-100 text-[#e11d48] shrink-0">
                          cut by {t.interrupted_by}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
          </section>
        )}

      {/* Strengths & Improvement Areas Side-by-Side */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {(commReport?.strengths?.length || evaluation.strengths_summary?.length) ? (
          <div className="bg-white/95 backdrop-blur-md rounded-3xl border border-emerald-200/70 p-5 shadow-md space-y-3">
            <div className="flex items-center space-x-2">
              <div className="w-7 h-7 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <CheckCircle2 className="w-4 h-4" />
              </div>
              <h3 className="text-sm font-bold text-slate-900">Key Strengths Observed</h3>
            </div>
            <div className="space-y-2.5 text-xs">
              {commReport?.strengths?.map((s, i) => (
                <div key={`cs-${i}`} className="p-3 rounded-2xl bg-emerald-50/50 border border-emerald-100 space-y-1">
                  <span className="font-mono text-[10px] font-bold text-emerald-700 bg-white px-2 py-0.5 rounded-full border border-emerald-200 inline-block">
                    {s.timestamp}
                  </span>
                  <p className="font-semibold text-slate-900 text-[11px]">&quot;{s.example}&quot;</p>
                  <p className="text-slate-600 text-[11px] leading-snug">{s.explanation}</p>
                </div>
              ))}
              {(!commReport?.strengths || commReport.strengths.length === 0) &&
                evaluation.strengths_summary?.map((st, i) => (
                  <div key={`st-${i}`} className="p-3 rounded-2xl bg-emerald-50/50 border border-emerald-100 text-[11px] text-slate-700">
                    {st}
                  </div>
                ))}
            </div>
          </div>
        ) : null}

        {(commReport?.improvement_areas?.length || evaluation.areas_for_improvement?.length) ? (
          <div className="bg-white/95 backdrop-blur-md rounded-3xl border border-amber-200/70 p-5 shadow-md space-y-3">
            <div className="flex items-center space-x-2">
              <div className="w-7 h-7 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                <AlertTriangle className="w-4 h-4" />
              </div>
              <h3 className="text-sm font-bold text-slate-900">Growth Opportunities</h3>
            </div>
            <div className="space-y-2.5 text-xs">
              {commReport?.improvement_areas?.map((imp, i) => (
                <div key={`ci-${i}`} className="p-3 rounded-2xl bg-amber-50/50 border border-amber-100 space-y-1">
                  <span className="font-mono text-[10px] font-bold text-amber-700 bg-white px-2 py-0.5 rounded-full border border-amber-200 inline-block">
                    {imp.timestamp}
                  </span>
                  <p className="font-semibold text-slate-900 text-[11px]">&quot;{imp.example}&quot;</p>
                  <p className="text-slate-600 text-[11px] leading-snug">{imp.explanation}</p>
                </div>
              ))}
              {(!commReport?.improvement_areas || commReport.improvement_areas.length === 0) &&
                evaluation.areas_for_improvement?.map((imp, i) => (
                  <div key={`im-${i}`} className="p-3 rounded-2xl bg-amber-50/50 border border-amber-100 text-[11px] text-slate-700">
                    {imp}
                  </div>
                ))}
            </div>
          </div>
        ) : null}
      </div>

      {/* Action Items + Clip Observations */}
      {commReport?.action_items && commReport.action_items.length > 0 && (
        <section className="bg-white/95 backdrop-blur-md rounded-3xl border border-indigo-100 p-5 shadow-md space-y-3">
          <div className="flex items-center space-x-2">
            <div className="w-7 h-7 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <CheckSquare className="w-4 h-4" />
            </div>
            <h3 className="text-sm font-bold text-slate-900">Next Session Action Plan</h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
            {commReport.action_items.map((item, i) => (
              <div
                key={i}
                className="flex items-start space-x-2.5 p-3 rounded-2xl bg-indigo-50/40 border border-indigo-100 text-[11px] text-slate-700"
              >
                <span className="w-5 h-5 rounded-full bg-[#161936] text-white font-bold text-[10px] flex items-center justify-center shrink-0">
                  {i + 1}
                </span>
                <span className="leading-relaxed">{item}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Kayla vs Aaron Transfer Application */}
      {evaluation.comparison_improvement && (
        <div className="p-5 rounded-3xl border border-emerald-200 bg-white/95 shadow-md text-xs text-emerald-950 space-y-1.5">
          <div className="flex items-center justify-between font-bold">
            <span className="flex items-center space-x-1.5 text-emerald-900">
              <TrendingUp className="w-4 h-4 text-emerald-600" />
              <span>Skill 2 Transfer Application (Kayla vs Aaron)</span>
            </span>
            <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[11px]">
              Improvement Delta: {evaluation.comparison_improvement.score_delta_percentage}
            </span>
          </div>
          <p className="text-slate-700 text-xs leading-relaxed">
            {evaluation.comparison_improvement.summary}
          </p>
        </div>
      )}

      {/* Leadership KPI Cards Grid */}
      <section className="bg-white/95 backdrop-blur-md rounded-3xl border border-white/90 p-6 shadow-md space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Leadership KPI Evidence Breakdown</h3>
            <p className="text-[11px] text-slate-500">
              Transcript-backed scoring across each scenario competency rubric
            </p>
          </div>
          <span className="text-xs font-bold px-3 py-1 rounded-full bg-slate-100 text-slate-800">
            Coverage: 100% &bull; {evaluation.overall_score_out_of_5}/5 ({evaluation.overall_percentage}%)
          </span>
        </div>

        <div className="space-y-3 text-xs">
          {evaluation.kpi_results?.map((kpi) => {
            const isUnobserved = kpi.score === null;
            const isMissed = !isUnobserved && kpi.score! <= 2;
            const statusLabel = isUnobserved
              ? 'NOT OBSERVED'
              : isMissed
              ? 'MISSED OPPORTUNITY'
              : 'DEMONSTRATED';

            const badgeStyle = isUnobserved
              ? 'bg-slate-100 text-slate-600 border-slate-200'
              : isMissed
              ? 'bg-amber-50 text-amber-800 border-amber-200'
              : 'bg-emerald-50 text-emerald-700 border-emerald-200';

            return (
              <div
                key={kpi.kpi_id}
                className="p-4 rounded-2xl border border-slate-200/85 bg-slate-50/60 hover:bg-white transition-colors space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center space-x-2">
                    <span className="font-mono text-[10px] font-bold text-slate-400">{kpi.kpi_id}</span>
                    <h4 className="font-bold text-slate-900 text-xs sm:text-[13px]">{kpi.kpi_name}</h4>
                  </div>
                  <div className="flex items-center space-x-2">
                    <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${badgeStyle}`}>
                      {statusLabel}
                    </span>
                    <span className="text-xs font-extrabold text-[#161936] bg-white border border-slate-200 px-2.5 py-0.5 rounded-full">
                      {kpi.score !== null ? `${kpi.score}/5` : 'N/A'}
                    </span>
                  </div>
                </div>

                {kpi.evidence && (
                  <div className="text-[11px] bg-white border-l-2 border-indigo-500 rounded-r-xl px-3 py-2 text-slate-700">
                    <strong className="text-slate-900">Evidence:</strong> {kpi.evidence}
                  </div>
                )}

                {kpi.improvement_recommendation && (
                  <p className="text-[11px] text-slate-600 leading-relaxed pl-1">
                    {kpi.improvement_recommendation}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Clip Observations */}
      {commReport?.clip_observations && commReport.clip_observations.length > 0 && (
        <section className="bg-white/95 backdrop-blur-md rounded-3xl border border-white/90 p-6 shadow-md space-y-3">
          <h3 className="text-sm font-bold text-slate-900 flex items-center space-x-2">
            <Video className="w-4 h-4 text-[#e11d48]" />
            <span>Key Moment &amp; Clip Observations</span>
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {commReport.clip_observations.map((clip, i) => (
              <div key={i} className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/75 text-[11px] space-y-1.5">
                <div className="flex items-center space-x-1.5 font-mono text-[10px] font-bold text-[#e11d48]">
                  <Clock className="w-3 h-3" />
                  <span>
                    {clip.start_time} – {clip.end_time}
                  </span>
                </div>
                <p className="text-slate-800">
                  <strong>Observed:</strong> {clip.observed_behavior}
                </p>
                <p className="text-slate-600">
                  <strong>Coaching Tip:</strong> {clip.suggested_improvement}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Suggested Better Responses */}
      {evaluation.suggested_better_responses && evaluation.suggested_better_responses.length > 0 && (
        <section className="bg-white/95 backdrop-blur-md rounded-3xl border border-rose-200/70 p-6 shadow-md space-y-3">
          <h3 className="text-sm font-bold text-slate-900 flex items-center space-x-2">
            <Sparkles className="w-4 h-4 text-[#e11d48]" />
            <span>Suggested High-Impact Phrasing</span>
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {evaluation.suggested_better_responses.map((resp, i) => (
              <div
                key={i}
                className="bg-slate-50/80 p-4 rounded-2xl border border-slate-200/80 border-l-4 border-l-[#e11d48] space-y-1.5"
              >
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                  {resp.context}
                </span>
                <div className="flex items-start space-x-2">
                  <Quote className="w-3.5 h-3.5 text-[#e11d48] shrink-0 mt-0.5" />
                  <p className="text-xs text-slate-900 font-medium italic leading-relaxed">
                    &quot;{resp.suggested_phrase}&quot;
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
