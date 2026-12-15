import React, { useState } from 'react';
import {
  Sparkles,
  X,
  Clock,
  User,
  AlertTriangle,
  ListChecks,
  ChevronDown,
  ChevronUp,
  Smile,
  ShieldCheck,
} from 'lucide-react';
import type { ScenarioDetail } from '../types';
import { generateCustomScenario } from '../services/api';

interface NewScenarioModalProps {
  isOpen: boolean;
  onClose: () => void;
  onScenarioGenerated: (newScenario: ScenarioDetail) => void;
}

const PRESET_SKILLS = [
  'Respond to Defensive Reactions',
  'Document Performance with STAR/AR',
  'Delivering Constructive Feedback',
  'Addressing Chronic Underperformance',
  'De-escalating Workplace Conflict',
  'Managing Delegation & Follow-through'
];

const PRESET_PROMPTS = [
  'Employee defensive about a missed client deliverable and blaming dependencies',
  'Senior developer resisting peer code reviews and architectural guidelines',
  'Team lead burning out and refusing to delegate critical tasks to teammates',
  'Account executive pushing back aggressively on revised quarterly sales targets'
];

const EMOTIONAL_STATES = [
  'Defensive & Frustrated',
  'Anxious & Overwhelmed',
  'Disengaged / Passive',
  'Superficial Compliance ("Fine, whatever")'
];

const STRUGGLED_OPTIONS = [
  'Handling defensive responses',
  'Avoiding premature closure of conversations',
  'Returning conversation to facts and expectations',
  'Giving actionable alternative actions vs vague criticism',
  'Protecting employee esteem under pressure'
];

export const NewScenarioModal: React.FC<NewScenarioModalProps> = ({
  isOpen,
  onClose,
  onScenarioGenerated,
}) => {
  const [selectedSkill, setSelectedSkill] = useState(PRESET_SKILLS[0]);
  const [customSkill, setCustomSkill] = useState('');
  const [topicPrompt, setTopicPrompt] = useState(PRESET_PROMPTS[0]);
  const [difficulty, setDifficulty] = useState('Foundation');
  const [durationMinutes, setDurationMinutes] = useState<number>(10);
  const [managementExperience, setManagementExperience] = useState('First-time Manager');
  const [initialEmotionalState, setInitialEmotionalState] = useState(EMOTIONAL_STATES[0]);
  const [selectedStruggles, setSelectedStruggles] = useState<string[]>([
    'Handling defensive responses',
    'Avoiding premature closure of conversations'
  ]);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [customObjectives, setCustomObjectives] = useState('');
  const [customSuccessCriteria, setCustomSuccessCriteria] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);

  if (!isOpen) return null;

  const toggleStruggle = (opt: string) => {
    setSelectedStruggles(prev =>
      prev.includes(opt) ? prev.filter(x => x !== opt) : [...prev, opt]
    );
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    const finalSkill = customSkill.trim() || selectedSkill;
    if (!topicPrompt.trim() || isGenerating) return;

    setIsGenerating(true);
    try {
      const objectives = customObjectives.trim()
        ? customObjectives.split('\n').map(s => s.trim()).filter(Boolean)
        : undefined;

      const criteria = customSuccessCriteria.trim()
        ? customSuccessCriteria.split('\n').map(s => s.trim()).filter(Boolean)
        : undefined;

      const generated = await generateCustomScenario({
        skill_name: finalSkill,
        topic_prompt: topicPrompt.trim(),
        difficulty,
        duration_minutes: durationMinutes,
        management_experience: managementExperience,
        initial_emotional_state: initialEmotionalState,
        previously_struggled_with: selectedStruggles,
        learning_objectives: objectives,
        success_criteria: criteria
      });

      onScenarioGenerated(generated);
      onClose();
    } catch (err) {
      console.error(err);
      alert('Failed to generate scenario context. Please try again.');
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-2xl w-full max-h-[92vh] flex flex-col relative overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 p-6 pb-4 shrink-0">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-rose-50 text-[#e11d48] flex items-center justify-center font-bold">
              <Sparkles className="w-5 h-5 text-[#e11d48]" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">Create New Scenario Context</h3>
              <p className="text-xs text-slate-500">Configure instructional parameters & generate AI persona + KPIs</p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form onSubmit={handleGenerate} className="p-6 overflow-y-auto space-y-5 text-xs flex-1">
          {/* 1. Skill Selector */}
          <div className="space-y-1.5">
            <label className="font-bold text-slate-700 block text-[11px] uppercase tracking-wider">
              1. Target Leadership Skill
            </label>
            <select
              value={selectedSkill}
              onChange={(e) => {
                setSelectedSkill(e.target.value);
                if (e.target.value !== 'Other Custom Skill...') setCustomSkill('');
              }}
              className="w-full p-3 rounded-xl border border-slate-200 bg-white font-medium text-slate-800 text-xs focus:ring-2 focus:ring-[#e11d48] focus:border-[#e11d48]"
            >
              {PRESET_SKILLS.map((sk) => (
                <option key={sk} value={sk}>
                  {sk}
                </option>
              ))}
              <option value="Other Custom Skill...">Other Custom Skill...</option>
            </select>

            {selectedSkill === 'Other Custom Skill...' && (
              <input
                type="text"
                placeholder="Enter custom leadership skill name..."
                value={customSkill}
                onChange={(e) => setCustomSkill(e.target.value)}
                required
                className="w-full mt-2 p-3 rounded-xl border border-slate-200 text-xs text-slate-800 focus:ring-2 focus:ring-[#e11d48]"
              />
            )}
          </div>

          {/* 2. Situation Context */}
          <div className="space-y-1.5">
            <label className="font-bold text-slate-700 block text-[11px] uppercase tracking-wider">
              2. Workplace Situation Context & Challenge
            </label>
            <textarea
              rows={3}
              value={topicPrompt}
              onChange={(e) => setTopicPrompt(e.target.value)}
              placeholder="Describe the performance issue, employee friction, or workplace challenge..."
              required
              className="w-full p-3.5 rounded-xl border border-slate-200 text-xs text-slate-800 resize-none focus:ring-2 focus:ring-[#e11d48]"
            />

            {/* Quick Inspiration Chips */}
            <div className="space-y-1 pt-1">
              <span className="text-[10px] text-slate-400 font-medium">Quick Inspiration Presets:</span>
              <div className="flex flex-wrap gap-1.5">
                {PRESET_PROMPTS.map((pr, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setTopicPrompt(pr)}
                    className="text-[10px] px-2.5 py-1 bg-slate-50 hover:bg-rose-50 text-slate-600 hover:text-[#e11d48] rounded-md border border-slate-200 transition-colors text-left"
                  >
                    "{pr.slice(0, 42)}..."
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 3. Duration & Difficulty Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Duration Selector */}
            <div className="space-y-1.5">
              <label className="font-bold text-slate-700 flex items-center space-x-1.5 text-[11px] uppercase tracking-wider">
                <Clock className="w-3.5 h-3.5 text-[#e11d48]" />
                <span>Practice Duration (Countdown Timer)</span>
              </label>
              <div className="grid grid-cols-4 gap-1.5">
                {[5, 10, 15, 20].map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => setDurationMinutes(mins)}
                    className={`py-2 rounded-xl border text-xs font-bold transition-all ${durationMinutes === mins
                      ? 'bg-rose-50 border-[#e11d48] text-[#e11d48]'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                  >
                    {mins}m
                  </button>
                ))}
              </div>
            </div>

            {/* Difficulty Level */}
            <div className="space-y-1.5">
              <label className="font-bold text-slate-700 flex items-center space-x-1.5 text-[11px] uppercase tracking-wider">
                <ShieldCheck className="w-3.5 h-3.5 text-[#e11d48]" />
                <span>Proficiency Level</span>
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {['Foundation', 'Intermediate', 'Advanced'].map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setDifficulty(lvl)}
                    className={`py-2 px-1 text-center rounded-xl border text-[11px] font-bold transition-all truncate ${difficulty === lvl
                      ? 'bg-rose-50 border-[#e11d48] text-[#e11d48]'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Advanced Instructional Parameters Accordion (From Video Reference) */}
          <div className="border border-slate-200 rounded-2xl overflow-hidden bg-slate-50/60 transition-all">
            <button
              type="button"
              onClick={() => setShowAdvanced(!showAdvanced)}
              className="w-full p-3.5 flex items-center justify-between text-left hover:bg-slate-100/70 transition-colors cursor-pointer"
            >
              <div className="flex items-center space-x-2">
                <div className="w-6 h-6 rounded-lg bg-rose-100 text-[#e11d48] flex items-center justify-center font-bold text-xs">
                  ⚙️
                </div>
                <div>
                  <span className="font-bold text-slate-800 text-xs block">
                    Advanced Parameters
                  </span>
                  <span className="text-[10px] text-slate-500">
                    Learner profile, employee emotional state, focus traps & criteria
                  </span>
                </div>
              </div>
              {showAdvanced ? (
                <ChevronUp className="w-4 h-4 text-slate-400" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-400" />
              )}
            </button>

            {showAdvanced && (
              <div className="p-4 pt-2 space-y-4 border-t border-slate-200/80 bg-white">
                {/* Manager Experience */}
                <div className="space-y-1.5">
                  <label className="font-bold text-slate-700 flex items-center space-x-1.5 text-[11px]">
                    <User className="w-3.5 h-3.5 text-slate-400" />
                    <span>Manager Experience Level</span>
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {['First-time Manager', 'Mid-level Manager', 'Senior Leader'].map((exp) => (
                      <button
                        key={exp}
                        type="button"
                        onClick={() => setManagementExperience(exp)}
                        className={`py-1.5 px-2 rounded-lg border text-[11px] font-medium transition-all ${managementExperience === exp
                          ? 'bg-rose-50 border-[#e11d48] text-[#e11d48] font-bold'
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                          }`}
                      >
                        {exp}
                      </button>
                    ))}
                  </div>
                </div>

                {/* AI Employee Initial Emotional State */}
                <div className="space-y-1.5">
                  <label className="font-bold text-slate-700 flex items-center space-x-1.5 text-[11px]">
                    <Smile className="w-3.5 h-3.5 text-slate-400" />
                    <span>AI Employee Persona Initial State</span>
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {EMOTIONAL_STATES.map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setInitialEmotionalState(st)}
                        className={`py-2 px-2.5 text-left rounded-lg border text-[11px] font-medium transition-all ${initialEmotionalState === st
                          ? 'bg-rose-50 border-[#e11d48] text-[#e11d48] font-bold'
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                          }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Previously Struggled With (Focus Traps) */}
                <div className="space-y-1.5">
                  <label className="font-bold text-slate-700 flex items-center space-x-1.5 text-[11px]">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
                    <span>Learner Historical Focus Areas (Previously Struggled With)</span>
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {STRUGGLED_OPTIONS.map((opt) => {
                      const isSelected = selectedStruggles.includes(opt);
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => toggleStruggle(opt)}
                          className={`px-2.5 py-1 rounded-lg border text-[10px] font-medium transition-all ${isSelected
                            ? 'bg-amber-50 border-amber-300 text-amber-800 font-bold'
                            : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                            }`}
                        >
                          {isSelected ? '✓ ' : '+ '}
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Custom Objectives & Success Criteria (Optional) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div className="space-y-1">
                    <label className="font-bold text-slate-700 flex items-center space-x-1 text-[10px]">
                      <ListChecks className="w-3 h-3 text-slate-400" />
                      <span>Custom Learning Objectives (Optional, 1 per line)</span>
                    </label>
                    <textarea
                      rows={2}
                      value={customObjectives}
                      onChange={(e) => setCustomObjectives(e.target.value)}
                      placeholder="Leave blank for AI auto-generation..."
                      className="w-full p-2.5 rounded-lg border border-slate-200 text-[11px] text-slate-800 resize-none focus:ring-1 focus:ring-[#e11d48]"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="font-bold text-slate-700 flex items-center space-x-1 text-[10px]">
                      <ShieldCheck className="w-3 h-3 text-slate-400" />
                      <span>Success Criteria Checklist (Optional, 1 per line)</span>
                    </label>
                    <textarea
                      rows={2}
                      value={customSuccessCriteria}
                      onChange={(e) => setCustomSuccessCriteria(e.target.value)}
                      placeholder="Leave blank for AI auto-generation..."
                      className="w-full p-2.5 rounded-lg border border-slate-200 text-[11px] text-slate-800 resize-none focus:ring-1 focus:ring-[#e11d48]"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Footer Submit */}
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
            <span className="text-[11px] text-slate-400 font-medium">
              ⏱️ Timer: {durationMinutes}m &bull; {difficulty}
            </span>

            <div className="flex items-center space-x-3">
              <button
                type="button"
                onClick={onClose}
                disabled={isGenerating}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isGenerating || !topicPrompt.trim()}
                className="px-5 py-2.5 rounded-xl bg-[#e11d48] hover:bg-[#be123c] text-white text-xs font-bold transition-all shadow-xs flex items-center space-x-2 cursor-pointer disabled:opacity-60"
              >
                {isGenerating ? (
                  <>
                    <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Generating Scenario & Persona...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Generate & Start Roleplay</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
