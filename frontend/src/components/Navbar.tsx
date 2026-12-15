import React from 'react';
import { Sparkles, Sliders, RefreshCw, Award, BookOpen } from 'lucide-react';
import type { AppSettings } from '../types';

interface NavbarProps {
  settings: AppSettings | null;
  onOpenSettings: () => void;
  onGoHome: () => void;
  currentStepTitle?: string;
}

export const Navbar: React.FC<NavbarProps> = ({
  settings,
  onOpenSettings,
  onGoHome,
  currentStepTitle
}) => {
  return (
    <header className="bg-white border-b border-slate-200 sticky top-0 z-30 shadow-xs">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        {/* Brand */}
        <div className="flex items-center space-x-3 cursor-pointer" onClick={onGoHome}>
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-indigo-600 to-indigo-500 flex items-center justify-center text-white shadow-md shadow-indigo-100">
            <Award className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <span className="font-bold text-slate-900 text-lg tracking-tight">AI Practice Lab</span>
              <span className="text-[10px] font-semibold tracking-wider uppercase px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-100">
                POC
              </span>
            </div>
            <p className="text-xs text-slate-500 hidden sm:block">Conversational Leadership Simulation & KPI Assessment</p>
          </div>
        </div>

        {/* Center Breadcrumb / Step */}
        {currentStepTitle && (
          <div className="hidden md:flex items-center space-x-2 text-xs text-slate-500 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200">
            <BookOpen className="w-3.5 h-3.5 text-indigo-600" />
            <span className="font-medium text-slate-700">{currentStepTitle}</span>
          </div>
        )}

        {/* Right Actions */}
        <div className="flex items-center space-x-3">
          {/* AI Mode Pill */}
          {settings && (
            <button
              onClick={onOpenSettings}
              className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-colors border ${
                settings.is_gemini_active
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                  : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
              }`}
              title="Click to configure AI Models & Runtime Settings (.env keys)"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>
                {settings.is_gemini_active
                  ? `Gemini Live: ${settings.gemini_roleplay_model}`
                  : 'Interactive Demo Mode'}
              </span>
            </button>
          )}

          {/* Settings Trigger */}
          <button
            onClick={onOpenSettings}
            className="p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors border border-slate-200"
            title="AI Configuration & Settings"
          >
            <Sliders className="w-4 h-4" />
          </button>

          {/* Reset / Home */}
          <button
            onClick={onGoHome}
            className="flex items-center space-x-1 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Scenarios</span>
          </button>
        </div>
      </div>
    </header>
  );
};
