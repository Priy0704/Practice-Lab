import React from 'react';
import {
  Video,
  Sparkles,
  Sliders,
  LogOut,
  Users,
  History,
} from 'lucide-react';
import type { AppSettings, LearnerUser, ScenarioDetail } from '../types';
import harbingerLogo from '../assets/harbinger-logo.png';

interface SidebarProps {
  currentStep: string;
  onGoHome: () => void;
  onOpenSettings: () => void;
  onSwitchUser: () => void;
  onOpenHistory: () => void;
  onOpenNewScenario: () => void;
  currentUser: LearnerUser | null;
  currentScenario?: ScenarioDetail | null;
  settings: AppSettings | null;
  historyCount?: number;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentStep,
  onGoHome,
  onOpenSettings,
  onSwitchUser,
  onOpenHistory,
  onOpenNewScenario,
  currentUser,
  currentScenario,
  settings,
  historyCount = 0,
}) => {
  return (
    <aside className="w-60 bg-[#161936] text-slate-300 flex flex-col justify-between shrink-0 border-r border-[#242852] select-none">
      {/* Brand Header with official Harbinger Group Logo */}
      <div>
        <div className="px-4 pt-5 pb-4">
          <button
            type="button"
            onClick={onGoHome}
            className="w-full bg-white rounded-2xl px-3.5 py-2.5 shadow-sm hover:shadow-md transition-all flex items-center justify-center cursor-pointer"
            title="Harbinger Group — AI Practice Lab"
          >
            <img
              src={harbingerLogo}
              alt="Harbinger Group"
              className="h-7 w-auto object-contain"
            />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="px-3 py-2 space-y-1.5 text-xs font-medium">
          <button
            onClick={onGoHome}
            className={`w-full flex items-center space-x-3 px-4 py-2.5 rounded-full transition-all cursor-pointer ${
              currentStep === 'practice'
                ? 'bg-[#2b2d5c] text-white shadow-sm font-semibold border border-indigo-400/20'
                : 'text-slate-300/85 hover:text-white hover:bg-white/5'
            }`}
          >
            <Video className="w-4 h-4 shrink-0" />
            <span>Practice Lab</span>
          </button>

          <button
            onClick={onOpenNewScenario}
            className="w-full flex items-center space-x-3 px-4 py-2.5 rounded-full text-slate-300/85 hover:text-white hover:bg-white/5 transition-all cursor-pointer"
          >
            <Sparkles className="w-4 h-4 shrink-0 text-rose-400" />
            <span>Create New Scenario</span>
          </button>

          <button
            onClick={onOpenHistory}
            className={`w-full flex items-center justify-between px-4 py-2.5 rounded-full transition-all cursor-pointer ${
              currentStep === 'history'
                ? 'bg-[#2b2d5c] text-white shadow-sm font-semibold border border-indigo-400/20'
                : 'text-slate-300/85 hover:text-white hover:bg-white/5'
            }`}
          >
            <div className="flex items-center space-x-3">
              <History className="w-4 h-4 shrink-0" />
              <span>Practice History</span>
            </div>
            {historyCount > 0 && (
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                  currentStep === 'history' ? 'bg-[#e11d48] text-white' : 'bg-white/10 text-slate-200'
                }`}
              >
                {historyCount}
              </span>
            )}
          </button>

          <button
            onClick={onSwitchUser}
            className="w-full flex items-center space-x-3 px-4 py-2.5 rounded-full text-slate-300/85 hover:text-white hover:bg-white/5 transition-all cursor-pointer"
          >
            <Users className="w-4 h-4 shrink-0" />
            <span>Switch User Account</span>
          </button>

          <button
            onClick={onOpenSettings}
            className="w-full flex items-center justify-between px-4 py-2.5 rounded-full text-slate-300/85 hover:text-white hover:bg-white/5 transition-all cursor-pointer"
          >
            <div className="flex items-center space-x-3">
              <Sliders className="w-4 h-4 shrink-0" />
              <span>AI Model &amp; Settings</span>
            </div>
            {settings?.is_gemini_active ? (
              <span className="w-2 h-2 rounded-full bg-emerald-400" title="Gemini Live Active" />
            ) : (
              <span className="w-2 h-2 rounded-full bg-amber-400" title="Simulated Fallback Mode" />
            )}
          </button>
        </nav>
      </div>

      {/* Bottom Active Track & Learner Profile (Session Guide removed) */}
      <div className="px-3 pb-4 space-y-2.5">
        {currentScenario && (
          <div className="px-3.5 py-2.5 rounded-2xl bg-white/[0.04] border border-white/10 text-[11px] space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-[9px] font-bold uppercase tracking-wider text-rose-400">Active Track</span>
              <span className="text-[10px] font-mono text-slate-400 font-semibold">
                {currentScenario.code || currentUser?.scenario_code}
              </span>
            </div>
            <p className="text-white font-semibold leading-tight truncate" title={currentScenario.skill_name}>
              {currentScenario.skill_name}
            </p>
          </div>
        )}

        {/* User Profile Bar */}
        <div className="px-3 py-2.5 rounded-2xl bg-black/20 border border-white/5 flex items-center justify-between">
          <div className="flex items-center space-x-2.5 truncate">
            <div className="w-7 h-7 rounded-full bg-[#2b2d5c] text-white flex items-center justify-center font-bold text-[11px] border border-indigo-400/30 shrink-0">
              {currentUser ? currentUser.name.charAt(0) : 'U'}
            </div>
            <div className="text-left text-xs truncate">
              <p className="font-semibold text-white leading-tight truncate text-[11px]">
                {currentUser ? currentUser.name : 'Learner'}
              </p>
              <p className="text-[10px] text-slate-400 truncate">
                {currentUser ? currentUser.email : 'learner@company.com'}
              </p>
            </div>
          </div>
          <button
            onClick={onSwitchUser}
            className="text-slate-400 hover:text-rose-400 p-1 rounded-md transition-colors cursor-pointer"
            title="Switch User / Logout"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </aside>
  );
};
