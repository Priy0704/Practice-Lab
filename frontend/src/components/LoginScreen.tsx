import React, { useState } from 'react';
import { Mail, ArrowRight, UserCheck, Sparkles, Award, ShieldCheck, Flame } from 'lucide-react';
import type { LearnerUser, AppSettings } from '../types';

interface LoginScreenProps {
  users: LearnerUser[];
  onLogin: (user: LearnerUser) => void;
  settings: AppSettings | null;
  onOpenSettings: () => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  users,
  onLogin,
  settings,
  onOpenSettings,
}) => {
  const [emailInput, setEmailInput] = useState('');

  const handleCustomEmailSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = emailInput.trim().toLowerCase();
    if (!trimmed) return;

    // Check if matches linda or jennifer
    if (trimmed.includes('linda') || trimmed === users[0]?.email) {
      onLogin(users[0]);
    } else if (trimmed.includes('jennifer') || trimmed === users[1]?.email) {
      onLogin(users[1]);
    } else {
      // Default to Linda if unmatched
      onLogin({
        ...users[0],
        email: trimmed,
        name: trimmed.split('@')[0].replace('.', ' ').replace(/\b\w/g, (l) => l.toUpperCase()),
      });
    }
  };

  return (
    <div className="min-h-screen bg-slate-900 text-white flex flex-col justify-between p-6 sm:p-12 relative overflow-hidden selection:bg-rose-500 selection:text-white">
      {/* Subtle Background Glows */}
      <div className="absolute top-0 right-0 -mt-20 -mr-20 w-96 h-96 bg-rose-600/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 left-0 -mb-20 -ml-20 w-96 h-96 bg-indigo-600/10 rounded-full blur-3xl pointer-events-none" />

      {/* Top Brand Bar */}
      <div className="flex items-center justify-between max-w-5xl mx-auto w-full z-10">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-rose-600 to-rose-500 flex items-center justify-center text-white shadow-lg shadow-rose-950">
            <Flame className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-extrabold text-white text-lg tracking-tight">AI Practice Lab</h1>
            <p className="text-[11px] text-slate-400">Conversational Leadership Simulation</p>
          </div>
        </div>

        {/* AI Mode status */}
        <button
          onClick={onOpenSettings}
          className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-all ${
            settings?.is_gemini_active
              ? 'bg-emerald-950/80 text-emerald-300 border-emerald-800 hover:bg-emerald-900'
              : 'bg-amber-950/80 text-amber-300 border-amber-800 hover:bg-amber-900'
          }`}
          title="View AI Model & .env Configuration"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>{settings?.is_gemini_active ? `Gemini Live: ${settings.gemini_roleplay_model}` : 'Interactive Demo Mode'}</span>
        </button>
      </div>

      {/* Main Login Card */}
      <div className="max-w-3xl mx-auto w-full py-10 z-10 space-y-8">
        <div className="text-center space-y-3">
          <span className="text-xs font-bold uppercase tracking-widest text-[#e11d48] bg-rose-950/60 border border-rose-800/60 px-3 py-1 rounded-full">
            Learner Sign In
          </span>
          <h2 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
            Select Your Learner Account
          </h2>
          <p className="text-slate-400 text-sm max-w-xl mx-auto leading-relaxed">
            Choose one of the two learner profiles below to start your practice lab session. The workplace scenario context will be loaded as your reference.
          </p>
        </div>

        {/* 2 User Selection Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* User 1: Linda Foster */}
          {users[0] && (
            <div
              onClick={() => onLogin(users[0])}
              className="bg-slate-800/90 border border-slate-700 hover:border-[#e11d48] rounded-2xl p-6 shadow-xl hover:shadow-2xl hover:shadow-rose-950/40 transition-all duration-200 cursor-pointer flex flex-col justify-between group"
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="w-12 h-12 rounded-2xl bg-rose-600/20 text-[#e11d48] border border-rose-500/30 flex items-center justify-center font-bold text-lg">
                    LF
                  </div>
                  <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-slate-700 text-slate-300">
                    {users[0].scenario_code}
                  </span>
                </div>

                <div>
                  <h3 className="text-lg font-bold text-white group-hover:text-[#e11d48] transition-colors">
                    {users[0].name}
                  </h3>
                  <p className="text-xs text-rose-400 font-mono flex items-center space-x-1 mt-0.5">
                    <Mail className="w-3.5 h-3.5" />
                    <span>{users[0].email}</span>
                  </p>
                </div>

                <div className="space-y-2 pt-2 text-xs text-slate-300 border-t border-slate-700/60">
                  <div>
                    <span className="text-slate-500 block text-[10px] uppercase font-bold">Role:</span>
                    <span className="font-medium text-slate-200">{users[0].role}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[10px] uppercase font-bold">Skill Practice:</span>
                    <span className="font-semibold text-white">{users[0].skill_name}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[10px] uppercase font-bold">AI Employee Persona:</span>
                    <span className="text-slate-300">{users[0].persona_name} ({users[0].persona_role})</span>
                  </div>
                </div>
              </div>

              <div className="pt-6">
                <button
                  type="button"
                  className="w-full py-2.5 px-4 rounded-xl text-xs font-bold text-white bg-[#e11d48] hover:bg-[#be123c] shadow-md shadow-rose-950/60 transition-colors flex items-center justify-center space-x-2"
                >
                  <span>Sign In as Linda Foster</span>
                  <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                </button>
              </div>
            </div>
          )}

          {/* User 2: Jennifer Walsh */}
          {users[1] && (
            <div
              onClick={() => onLogin(users[1])}
              className="bg-slate-800/90 border border-slate-700 hover:border-indigo-400 rounded-2xl p-6 shadow-xl hover:shadow-2xl hover:shadow-indigo-950/40 transition-all duration-200 cursor-pointer flex flex-col justify-between group"
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="w-12 h-12 rounded-2xl bg-indigo-600/20 text-indigo-400 border border-indigo-500/30 flex items-center justify-center font-bold text-lg">
                    JW
                  </div>
                  <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-slate-700 text-slate-300">
                    {users[1].scenario_code}
                  </span>
                </div>

                <div>
                  <h3 className="text-lg font-bold text-white group-hover:text-indigo-400 transition-colors">
                    {users[1].name}
                  </h3>
                  <p className="text-xs text-indigo-300 font-mono flex items-center space-x-1 mt-0.5">
                    <Mail className="w-3.5 h-3.5" />
                    <span>{users[1].email}</span>
                  </p>
                </div>

                <div className="space-y-2 pt-2 text-xs text-slate-300 border-t border-slate-700/60">
                  <div>
                    <span className="text-slate-500 block text-[10px] uppercase font-bold">Role:</span>
                    <span className="font-medium text-slate-200">{users[1].role}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[10px] uppercase font-bold">Skill Practice:</span>
                    <span className="font-semibold text-white">{users[1].skill_name}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[10px] uppercase font-bold">AI Employee Persona:</span>
                    <span className="text-slate-300">{users[1].persona_name} ({users[1].persona_role})</span>
                  </div>
                </div>
              </div>

              <div className="pt-6">
                <button
                  type="button"
                  className="w-full py-2.5 px-4 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 shadow-md shadow-indigo-950/60 transition-colors flex items-center justify-center space-x-2"
                >
                  <span>Sign In as Jennifer Walsh</span>
                  <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Or enter custom email */}
        <div className="bg-slate-800/50 p-4 rounded-2xl border border-slate-800 max-w-md mx-auto">
          <form onSubmit={handleCustomEmailSubmit} className="flex items-center space-x-2">
            <div className="relative flex-1">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-500">
                <Mail className="w-4 h-4" />
              </div>
              <input
                type="email"
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                placeholder="Or type learner email (e.g. linda.foster@company.com)..."
                className="w-full pl-9 pr-3 py-2 text-xs rounded-xl bg-slate-900 border border-slate-700 text-white placeholder-slate-500 focus:outline-hidden focus:ring-2 focus:ring-[#e11d48]"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-xl text-xs font-bold transition-colors"
            >
              Sign In
            </button>
          </form>
        </div>
      </div>

      {/* Footer */}
      <div className="text-center text-[11px] text-slate-500 z-10">
        AI Practice Lab &bull; Standalone Conversational Leadership POC
      </div>
    </div>
  );
};

