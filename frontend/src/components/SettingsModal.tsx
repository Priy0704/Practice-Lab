import React, { useState } from 'react';
import {
  X,
  Key,
  Cpu,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  Video,
  Volume2,
  RefreshCw,
} from 'lucide-react';
import type { AppSettings, AvatarProviderId, ElevenLabsVoice } from '../types';
import { fetchElevenLabsVoices, fetchSettings, updateSettings } from '../services/api';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: AppSettings | null;
  onSettingsUpdated: (updated: AppSettings) => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  settings,
  onSettingsUpdated,
}) => {
  if (!isOpen || !settings) return null;

  const [activeTab, setActiveTab] = useState<'gemini' | 'avatar'>('gemini');

  // Gemini non-secret model state
  const [roleplayModel, setRoleplayModel] = useState(settings.gemini_roleplay_model);
  const [evalModel, setEvalModel] = useState(settings.gemini_evaluation_model);
  const [demoMode, setDemoMode] = useState(settings.demo_mode);

  // Avatar & Voice non-secret runtime state
  const initialProvider: AvatarProviderId =
    settings.avatar_provider === 'anam'
      ? 'anam'
      : settings.avatar_provider === 'elevenlabs'
      ? 'elevenlabs'
      : 'off';

  const [avatarProvider, setAvatarProvider] = useState<AvatarProviderId>(initialProvider);
  const [anamPersonaId, setAnamPersonaId] = useState(settings.anam_persona_id || '');
  const [anamAvatarId, setAnamAvatarId] = useState(settings.anam_avatar_id || '');
  const [anamModel, setAnamModel] = useState(settings.anam_avatar_model || 'cara-4.1-express');

  // ElevenLabs non-secret voice/model/agent state
  const [elevenAgentId, setElevenAgentId] = useState(settings.elevenlabs_agent_id || '');
  const [elevenVoiceId, setElevenVoiceId] = useState(settings.elevenlabs_voice_id || '');
  const [elevenModelId, setElevenModelId] = useState(settings.elevenlabs_model_id || 'eleven_turbo_v2_5');
  const [elevenVoices, setElevenVoices] = useState<ElevenLabsVoice[]>([]);
  const [loadingVoices, setLoadingVoices] = useState(false);
  const [reloadingEnv, setReloadingEnv] = useState(false);

  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  const handleReloadEnv = async () => {
    setReloadingEnv(true);
    try {
      const fresh = await fetchSettings();
      onSettingsUpdated(fresh);
      setRoleplayModel(fresh.gemini_roleplay_model);
      setEvalModel(fresh.gemini_evaluation_model);
      setDemoMode(fresh.demo_mode);
      setAnamPersonaId(fresh.anam_persona_id || '');
      setAnamAvatarId(fresh.anam_avatar_id || '');
      setAnamModel(fresh.anam_avatar_model || 'cara-4.1-express');
      setElevenAgentId(fresh.elevenlabs_agent_id || '');
      setElevenVoiceId(fresh.elevenlabs_voice_id || '');
      setElevenModelId(fresh.elevenlabs_model_id || 'eleven_turbo_v2_5');
    } catch (err) {
      console.error(err);
      alert('Failed to reload settings from .env');
    } finally {
      setReloadingEnv(false);
    }
  };

  const handleLoadElevenVoices = async () => {
    setLoadingVoices(true);
    try {
      const voices = await fetchElevenLabsVoices();
      setElevenVoices(voices);
      if (!elevenVoiceId && voices.length > 0) {
        setElevenVoiceId(voices[0].voice_id);
      }
    } catch (err: any) {
      alert(err?.message || 'Could not load ElevenLabs voices. Ensure ELEVENLABS_API_KEY is set in .env.');
    } finally {
      setLoadingVoices(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      const finalDemoMode = settings.gemini_api_key_configured ? demoMode : true;

      const payload: Record<string, any> = {
        gemini_roleplay_model: roleplayModel,
        gemini_evaluation_model: evalModel,
        demo_mode: finalDemoMode,
        avatar_provider: avatarProvider,
        anam_persona_id: anamPersonaId.trim(),
        anam_avatar_id: anamAvatarId.trim(),
        anam_avatar_model: anamModel.trim(),
        elevenlabs_agent_id: elevenAgentId.trim(),
        elevenlabs_voice_id: elevenVoiceId.trim(),
        elevenlabs_model_id: elevenModelId,
      };

      const updated = await updateSettings(payload);
      onSettingsUpdated(updated);
      setSaveSuccess(true);
      setTimeout(() => {
        setSaveSuccess(false);
        onClose();
      }, 900);
    } catch (err) {
      console.error(err);
      alert('Failed to update settings');
    } finally {
      setIsSaving(false);
    }
  };

  const providersCfg = settings.avatar_providers || {};
  const elevenConfigured = Boolean(providersCfg.elevenlabs || settings.elevenlabs_api_key_configured);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
      <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[92vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/80 shrink-0">
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-100 text-indigo-600 flex items-center justify-center">
              <Cpu className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">AI Architecture &amp; Avatar Configuration</h3>
              <p className="text-xs text-slate-500">Models &amp; runtime options (API keys are read strictly from .env)</p>
            </div>
          </div>
          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={handleReloadEnv}
              disabled={reloadingEnv}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center space-x-1 cursor-pointer disabled:opacity-50"
              title="Re-read API keys and defaults from .env"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${reloadingEnv ? 'animate-spin' : ''}`} />
              <span>Reload .env</span>
            </button>
            <button
              onClick={onClose}
              className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="px-6 pt-3 border-b border-slate-100 flex space-x-2 shrink-0 bg-white">
          <button
            type="button"
            onClick={() => setActiveTab('gemini')}
            className={`px-3.5 py-2 text-xs font-bold border-b-2 transition-colors cursor-pointer flex items-center space-x-1.5 ${
              activeTab === 'gemini'
                ? 'border-indigo-600 text-indigo-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Gemini LLM &amp; Evaluation</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('avatar')}
            className={`px-3.5 py-2 text-xs font-bold border-b-2 transition-colors cursor-pointer flex items-center space-x-1.5 ${
              activeTab === 'avatar'
                ? 'border-[#e11d48] text-[#e11d48]'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Video className="w-3.5 h-3.5" />
            <span>Voice &amp; Avatar (Anam.ai / ElevenLabs)</span>
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSave} className="p-6 space-y-5 overflow-y-auto flex-1">
          {activeTab === 'gemini' ? (
            <>
              <div
                className={`p-4 rounded-xl border flex items-start space-x-3 ${
                  settings.is_gemini_active
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-amber-50 border-amber-200 text-amber-900'
                }`}
              >
                {settings.is_gemini_active ? (
                  <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                )}
                <div className="text-xs">
                  <p className="font-semibold">
                    {settings.is_gemini_active ? 'Gemini Live AI Connection Active' : 'Interactive Demo Mode Active'}
                  </p>
                  <p className="mt-0.5 opacity-90">
                    {settings.is_gemini_active
                      ? `Real-time roleplay using ${settings.gemini_roleplay_model} and KPI assessment using ${settings.gemini_evaluation_model}.`
                      : 'Operating in deterministic simulated mode. Add GEMINI_API_KEY in .env to enable live Gemini responses.'}
                  </p>
                </div>
              </div>

              <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 flex items-center justify-between">
                <div className="flex items-center space-x-2.5 text-xs">
                  <Key className="w-4 h-4 text-slate-500" />
                  <div>
                    <p className="font-bold text-slate-800">GEMINI_API_KEY (.env)</p>
                    <p className="text-[11px] text-slate-500">Managed strictly in backend .env — never stored in browser UI</p>
                  </div>
                </div>
                <span
                  className={`text-[10px] font-bold px-2.5 py-1 rounded-full ${
                    settings.gemini_api_key_configured
                      ? 'bg-emerald-100 text-emerald-700'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {settings.gemini_api_key_configured ? 'Loaded from .env ✓' : 'Missing in .env'}
                </span>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5 flex items-center justify-between">
                  <span>Agent 1: Roleplay Model</span>
                  <span className="text-[10px] text-indigo-600 font-semibold normal-case">Low Latency Persona</span>
                </label>
                <select
                  value={roleplayModel}
                  onChange={(e) => setRoleplayModel(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-indigo-500 bg-white"
                >
                  <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite (Recommended Fast Live)</option>
                  <option value="gemini-3-flash-preview">gemini-3-flash-preview (Balanced Live)</option>
                  <option value="gemini-2.5-flash">gemini-2.5-flash (Legacy Key Only)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5 flex items-center justify-between">
                  <span>Agent 2: KPI Evaluation Model</span>
                  <span className="text-[10px] text-indigo-600 font-semibold normal-case">Structured KPI Rubrics</span>
                </label>
                <select
                  value={evalModel}
                  onChange={(e) => setEvalModel(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-indigo-500 bg-white"
                >
                  <option value="gemini-3-flash-preview">gemini-3-flash-preview (Recommended Structured KPIs)</option>
                  <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite (Fast Evaluation)</option>
                  <option value="gemini-2.5-flash">gemini-2.5-flash (Legacy Key Only)</option>
                </select>
              </div>

              <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold text-slate-800">Force Simulated Demo Mode</span>
                  <p className="text-[11px] text-slate-500">
                    Use built-in deterministic personas and KPI calculations without calling external API
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={demoMode}
                  onChange={(e) => setDemoMode(e.target.checked)}
                  className="w-4 h-4 text-indigo-600 rounded-sm border-slate-300 focus:ring-indigo-500"
                />
              </div>
            </>
          ) : (
            <div className="space-y-4 text-xs">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Interaction Mode
                </label>
                <select
                  value={avatarProvider}
                  onChange={(e) => setAvatarProvider(e.target.value as AvatarProviderId)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white font-semibold"
                >
                  <option value="off">Text Only (No Video Avatar)</option>
                  <option value="elevenlabs">ElevenLabs Voice Only (Dynamic Emotion)</option>
                  <option value="anam">Anam.ai Cara 4 + ElevenLabs (Director Notes)</option>
                </select>
              </div>

              {/* ElevenLabs Card */}
              <div className="p-4 rounded-xl border border-indigo-200/80 bg-indigo-50/40 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900 flex items-center space-x-1.5">
                    <Volume2 className="w-3.5 h-3.5 text-indigo-600" />
                    <span>ElevenLabs Voice (ELEVENLABS_API_KEY in .env)</span>
                  </span>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      elevenConfigured ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {elevenConfigured ? 'Loaded from .env ✓' : 'Set in .env'}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[10px] font-semibold text-slate-500">Voice ID (auto-discovered if blank)</label>
                      <button
                        type="button"
                        onClick={handleLoadElevenVoices}
                        disabled={loadingVoices || !elevenConfigured}
                        className="text-[10px] font-semibold text-indigo-600 hover:text-indigo-800 flex items-center space-x-1 cursor-pointer disabled:opacity-50"
                      >
                        <RefreshCw className={`w-2.5 h-2.5 ${loadingVoices ? 'animate-spin' : ''}`} />
                        <span>{loadingVoices ? 'Loading...' : 'Load Voices'}</span>
                      </button>
                    </div>
                    {elevenVoices.length > 0 ? (
                      <select
                        value={elevenVoiceId}
                        onChange={(e) => setElevenVoiceId(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-[11px] rounded-lg border border-slate-300 bg-white"
                      >
                        {elevenVoices.map((v) => (
                          <option key={v.voice_id} value={v.voice_id}>
                            {v.name} ({v.category || 'voice'})
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="text"
                        value={elevenVoiceId}
                        onChange={(e) => setElevenVoiceId(e.target.value)}
                        placeholder="Auto-discover"
                        className="w-full px-2.5 py-1.5 text-[11px] rounded-lg border border-slate-300 bg-white"
                      />
                    )}
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-500 mb-1">TTS Model</label>
                    <select
                      value={elevenModelId}
                      onChange={(e) => setElevenModelId(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-[11px] rounded-lg border border-slate-300 bg-white"
                    >
                      <option value="eleven_turbo_v2_5">eleven_turbo_v2_5 (Fast + Dynamic Emotion — Recommended)</option>
                      <option value="eleven_flash_v2_5">eleven_flash_v2_5 (~75ms Ultra Low Latency)</option>
                      <option value="eleven_multilingual_v2">eleven_multilingual_v2 (High Richness)</option>
                      <option value="eleven_v3">eleven_v3 (Audio Tags [frustrated], slower ~2-4s)</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Anam.ai Cara 4 Card */}
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900">Anam.ai Cara 4 (ANAM_API_KEY in .env)</span>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      providersCfg.anam ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {providersCfg.anam ? 'Loaded from .env ✓' : 'Set ANAM_API_KEY in .env'}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-500 mb-1">Anam Persona ID</label>
                    <input
                      type="text"
                      value={anamPersonaId}
                      onChange={(e) => setAnamPersonaId(e.target.value)}
                      placeholder="ANAM_PERSONA_ID (optional if Avatar ID set)"
                      className="w-full px-2.5 py-1.5 text-[11px] rounded-lg border border-slate-300 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-500 mb-1">Anam Avatar ID (auto-discovered if blank)</label>
                    <input
                      type="text"
                      value={anamAvatarId}
                      onChange={(e) => setAnamAvatarId(e.target.value)}
                      placeholder="ANAM_AVATAR_ID"
                      className="w-full px-2.5 py-1.5 text-[11px] rounded-lg border border-slate-300 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-500 mb-1">Avatar Model</label>
                    <select
                      value={anamModel}
                      onChange={(e) => setAnamModel(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-[11px] rounded-lg border border-slate-300 bg-white"
                    >
                      <option value="cara-4.1-express">cara-4.1-express (Best Idle &amp; Emotional Expressions)</option>
                      <option value="cara-4">cara-4 (Standard Director Notes)</option>
                      <option value="cara-3">cara-3 (Legacy)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-500 mb-1">ElevenLabs ConvAI Agent ID (Optional WS Mode)</label>
                    <input
                      type="text"
                      value={elevenAgentId}
                      onChange={(e) => setElevenAgentId(e.target.value)}
                      placeholder="Blank = Roleplay Gemini + ElevenLabs PCM"
                      className="w-full px-2.5 py-1.5 text-[11px] rounded-lg border border-slate-300 bg-white"
                    />
                  </div>
                </div>
                {!elevenConfigured && (
                  <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                    Set ELEVENLABS_API_KEY in .env for ElevenLabs emotional voice passthrough and click &quot;Reload .env&quot;.
                  </p>
                )}
              </div>
            </div>
          )}

          <div className="pt-3 border-t border-slate-100 flex items-center justify-end space-x-3 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="flex items-center space-x-1.5 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-sm transition-colors disabled:opacity-50 cursor-pointer"
            >
              {saveSuccess ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emerald-300" />
                  <span>Saved!</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>{isSaving ? 'Saving...' : 'Apply Configuration'}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
