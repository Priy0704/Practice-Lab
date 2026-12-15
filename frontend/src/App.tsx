import React, { useState, useEffect } from 'react';
import type {
  LearnerUser,
  ScenarioDetail,
  EvaluationResult,
  AppSettings,
  ChatMessage
} from './types';
import {
  fetchLearnerUsers,
  fetchScenarioDetail,
  fetchSettings,
  submitEvaluation,
  savePracticeSession,
  fetchPracticeHistory
} from './services/api';
import { Sidebar } from './components/Sidebar';
import { LoginScreen } from './components/LoginScreen';
import { SettingsModal } from './components/SettingsModal';
import { ConversationRoleplay, type PracticeMediaMeta } from './components/ConversationRoleplay';
import { EvaluationView } from './components/EvaluationView';
import { HistoryView } from './components/HistoryView';
import { NewScenarioModal } from './components/NewScenarioModal';

type AppStep = 'login' | 'practice' | 'evaluation' | 'history';

export function App() {
  const [step, setStep] = useState<AppStep>('login');
  const [users, setUsers] = useState<LearnerUser[]>([]);
  const [currentUser, setCurrentUser] = useState<LearnerUser | null>(null);
  const [currentScenario, setCurrentScenario] = useState<ScenarioDetail | null>(null);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isNewScenarioModalOpen, setIsNewScenarioModalOpen] = useState(false);
  const [historyCount, setHistoryCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isEvaluating, setIsEvaluating] = useState(false);

  // Session state
  const [evaluationResult, setEvaluationResult] = useState<EvaluationResult | null>(null);

  useEffect(() => {
    loadInitialData();
  }, []);

  const loadInitialData = async () => {
    setIsLoading(true);
    try {
      const [usersData, settingsData] = await Promise.all([
        fetchLearnerUsers(),
        fetchSettings(),
      ]);
      setUsers(usersData);
      setSettings(settingsData);
    } catch (err) {
      console.error('Failed to load initial data:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const loadUserHistoryCount = async (email: string) => {
    try {
      const historyList = await fetchPracticeHistory(email);
      setHistoryCount(historyList.length);
    } catch (err) {
      console.warn('Failed to load history count:', err);
    }
  };

  const handleLogin = async (user: LearnerUser) => {
    setIsLoading(true);
    setCurrentUser(user);
    try {
      const scenario = await fetchScenarioDetail(user.scenario_id);
      setCurrentScenario(scenario);
      setEvaluationResult(null);
      setStep('practice');
      loadUserHistoryCount(user.email);
    } catch (err) {
      console.error(err);
      alert('Failed to load scenario for user.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSwitchUser = () => {
    setStep('login');
    setCurrentUser(null);
    setCurrentScenario(null);
    setEvaluationResult(null);
    setHistoryCount(0);
  };

  const handleEndPractice = async (
    transcript: ChatMessage[],
    durationSeconds: number = 0,
    startedAt?: string,
    mediaMeta?: PracticeMediaMeta
  ) => {
    if (!currentScenario || !currentUser) return;
    setIsEvaluating(true);
    try {
      const result = await submitEvaluation({
        scenario_id: currentScenario.id,
        transcript,
        duration_seconds: durationSeconds,
        recording_id: mediaMeta?.recordingId ?? null,
        capture_mode: mediaMeta?.captureMode ?? 'transcript_only',
        retention_policy: mediaMeta?.retentionPolicy ?? 'delete_after_analysis',
        ai_speech_events: mediaMeta?.aiSpeechEvents,
        interruption_events: mediaMeta?.interruptionEvents,
        client_vision_telemetry: mediaMeta?.clientVisionTelemetry,
      });
      setEvaluationResult(result);
      setStep('evaluation');

      // Automatically persist practice session & feedback to history!
      try {
        await savePracticeSession({
          learner_id: currentUser.id,
          learner_email: currentUser.email,
          learner_name: currentUser.name,
          scenario_id: currentScenario.id,
          scenario_title: currentScenario.title,
          skill_name: currentScenario.skill_name,
          persona_name:
            currentScenario.metadata?.persona?.name ||
            (currentScenario.id === 'scenario_l04' ? 'Nick' : 'Jessica'),
          capture_mode: mediaMeta?.captureMode ?? 'transcript_only',
          started_at: startedAt || new Date().toISOString(),
          completed_at: new Date().toISOString(),
          duration_seconds: durationSeconds,
          turn_count: transcript.filter((m) => m.role === 'manager' || m.role === 'user').length,
          overall_score_out_of_5: result.overall_score_out_of_5,
          overall_percentage: result.overall_percentage,
          overall_communication_score: result.communication_report?.overall_communication_score ?? null,
          overall_rating: result.overall_rating,
          scenario_detail: currentScenario,
          transcript,
          evaluation_result: result,
        });
        loadUserHistoryCount(currentUser.email);
      } catch (saveErr) {
        console.warn('Could not save session to history:', saveErr);
      }
    } catch (err) {
      console.error('Evaluation failed:', err);
      alert('Evaluation failed. Please try again.');
    } finally {
      setIsEvaluating(false);
    }
  };

  const handleRetry = () => {
    setEvaluationResult(null);
    setStep('practice');
  };

  const handleScenarioGenerated = (newScenario: ScenarioDetail) => {
    setCurrentScenario(newScenario);
    setEvaluationResult(null);
    setStep('practice');
  };

  const handleSelectScenarioFromHistory = async (
    scenarioId: string,
    fallbackScenario?: ScenarioDetail | null
  ) => {
    try {
      const scn = await fetchScenarioDetail(scenarioId);
      setCurrentScenario(scn);
      setEvaluationResult(null);
      setStep('practice');
    } catch (err) {
      if (fallbackScenario) {
        setCurrentScenario(fallbackScenario);
        setEvaluationResult(null);
        setStep('practice');
        return;
      }
      console.error(err);
      alert('Failed to load selected scenario from history.');
    }
  };

  // If user is at login step, render LoginScreen
  if (step === 'login' || !currentUser || !currentScenario) {
    return (
      <>
        <LoginScreen
          users={users}
          onLogin={handleLogin}
          settings={settings}
          onOpenSettings={() => setIsSettingsOpen(true)}
        />
        <SettingsModal
          isOpen={isSettingsOpen}
          onClose={() => setIsSettingsOpen(false)}
          settings={settings}
          onSettingsUpdated={(updated) => setSettings(updated)}
        />
      </>
    );
  }

  return (
    <div className="h-screen w-screen flex bg-slate-100 text-slate-900 font-sans overflow-hidden">
      {/* Sleek Dark Left Sidebar */}
      <Sidebar
        currentStep={step}
        onGoHome={() => setStep('practice')}
        onOpenSettings={() => setIsSettingsOpen(true)}
        onSwitchUser={handleSwitchUser}
        onOpenHistory={() => setStep('history')}
        onOpenNewScenario={() => setIsNewScenarioModalOpen(true)}
        currentUser={currentUser}
        currentScenario={currentScenario}
        settings={settings}
        historyCount={historyCount}
      />

      {/* Main Practice Lab Area */}
      <div className="flex-1 flex flex-col h-full overflow-hidden">
        {isEvaluating ? (
          <div className="flex-1 flex items-center justify-center p-8 bg-[#f8fafc]">
            <div className="max-w-md w-full p-8 bg-white rounded-3xl border border-slate-200 shadow-xl text-center space-y-4">
              <div className="w-16 h-16 rounded-2xl bg-rose-50 text-[#e11d48] flex items-center justify-center mx-auto animate-pulse">
                <div className="w-8 h-8 rounded-full border-3 border-[#e11d48] border-t-transparent animate-spin" />
              </div>
              <h3 className="text-lg font-bold text-slate-900">Evaluating Practice Session</h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                Analyzing your conversation against predefined leadership KPI rubrics and generating evidence-based coaching feedback...
              </p>
            </div>
          </div>
        ) : (
          <>
            {step === 'practice' && currentScenario && (
              <ConversationRoleplay
                key={currentScenario.id}
                scenario={currentScenario}
                currentUser={currentUser}
                settings={settings}
                onOpenSettings={() => setIsSettingsOpen(true)}
                onEndPractice={handleEndPractice}
                onSwitchUser={handleSwitchUser}
              />
            )}

            {step === 'evaluation' && evaluationResult && (
              <EvaluationView
                evaluation={evaluationResult}
                scenario={currentScenario}
                onRetry={handleRetry}
                onGoHome={() => setStep('practice')}
                onOpenHistory={() => setStep('history')}
              />
            )}

            {step === 'history' && (
              <HistoryView
                currentUser={currentUser}
                onSelectScenarioToPractice={handleSelectScenarioFromHistory}
                onClose={() => setStep('practice')}
              />
            )}
          </>
        )}
      </div>

      {/* New Scenario Context Generator Modal */}
      <NewScenarioModal
        isOpen={isNewScenarioModalOpen}
        onClose={() => setIsNewScenarioModalOpen(false)}
        onScenarioGenerated={handleScenarioGenerated}
      />

      {/* Global Settings Modal */}
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        settings={settings}
        onSettingsUpdated={(updated) => setSettings(updated)}
      />
    </div>
  );
}

export default App;
