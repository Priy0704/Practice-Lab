import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Mic,
  ShieldCheck,
  Lock,
  AlertTriangle,
  CheckCircle2,
  FileText,
  Loader2,
} from 'lucide-react';
import type { CaptureMode, RetentionPolicy } from '../types';
import { startMediaRecordingSession } from '../services/api';
import { FULL_DUPLEX_AUDIO_CONSTRAINTS } from '../services/duplexVadService';

export interface ConsentStartPayload {
  captureMode: CaptureMode;
  retentionPolicy: RetentionPolicy;
  stream: MediaStream | null;
  recordingId: string | null;
}

interface ConsentModalProps {
  scenarioId: string;
  scenarioTitle: string;
  personaName: string;
  learnerId: string;
  maxMinutes: number;
  onConsentAccepted: (result: ConsentStartPayload) => void;
}

export const ConsentModal: React.FC<ConsentModalProps> = ({
  scenarioId,
  scenarioTitle,
  personaName,
  learnerId,
  maxMinutes,
  onConsentAccepted,
}) => {
  const [consentChecked, setConsentChecked] = useState(false);
  const retentionPolicy: RetentionPolicy = 'delete_after_analysis';
  const [selectedMode, setSelectedMode] = useState<CaptureMode | null>(null);
  const [previewStream, setPreviewStream] = useState<MediaStream | null>(null);
  const [permissionNotice, setPermissionNotice] = useState<string | null>(null);
  const [cameraBlocked, setCameraBlocked] = useState(false);
  const [isStarting, setIsStarting] = useState(false);

  const previewVideoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (previewVideoRef.current && previewStream) {
      previewVideoRef.current.srcObject = previewStream;
    }
  }, [previewStream]);

  // Do NOT stop stream on unmount if handed off cleanly — parent owns it once accepted.
  const handedOffRef = useRef(false);
  useEffect(() => {
    return () => {
      if (!handedOffRef.current && previewStream) {
        previewStream.getTracks().forEach((t) => t.stop());
      }
    };
  }, [previewStream]);

  const startWithMode = async (requestedMode: CaptureMode) => {
    setSelectedMode(requestedMode);
    if (!consentChecked) {
      setPermissionNotice('Please check the consent box above before starting your practice session.');
      return;
    }
    setPermissionNotice(null);
    setIsStarting(true);

    let activeStream: MediaStream | null = null;
    let finalMode: CaptureMode = requestedMode;

    try {
      if (requestedMode === 'audio_video') {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('Camera/Mic API requires localhost or HTTPS.');
        }
        try {
          activeStream = await navigator.mediaDevices.getUserMedia({
            video: { width: { ideal: 640 }, height: { ideal: 360 }, facingMode: 'user' },
            audio: FULL_DUPLEX_AUDIO_CONSTRAINTS,
          });
          setPreviewStream(activeStream);
        } catch (camErr: any) {
          setCameraBlocked(true);
          // Camera denied or missing -> try Audio-Only fallback automatically if user allows mic
          try {
            activeStream = await navigator.mediaDevices.getUserMedia({
              audio: FULL_DUPLEX_AUDIO_CONSTRAINTS,
            });
            finalMode = 'audio_only';
            setPermissionNotice(
              `Camera unavailable (${camErr?.name || 'denied'}). Continuing in Audio-Only mode — body language will be marked "not available".`
            );
          } catch (micErr: any) {
            finalMode = 'transcript_only';
            setPermissionNotice(
              `Camera and microphone permission denied (${micErr?.name || 'blocked'}). You can continue in Transcript-Only mode.`
            );
            setIsStarting(false);
            return;
          }
        }
      } else if (requestedMode === 'audio_only') {
        try {
          activeStream = await navigator.mediaDevices.getUserMedia({
            audio: FULL_DUPLEX_AUDIO_CONSTRAINTS,
          });
        } catch (micErr: any) {
          setPermissionNotice(
            `Microphone access denied (${micErr?.name || 'blocked'}). Select Transcript-Only mode below to practice without audio.`
          );
          setIsStarting(false);
          return;
        }
      }

      let recordingId: string | null = null;
      if (finalMode !== 'transcript_only') {
        const mediaSess = await startMediaRecordingSession({
          scenario_id: scenarioId,
          learner_id: learnerId,
          capture_mode: finalMode,
          consent_accepted: true,
          retention_policy: retentionPolicy,
        });
        recordingId = mediaSess.recording_id;
      }

      handedOffRef.current = true;
      onConsentAccepted({
        captureMode: finalMode,
        retentionPolicy,
        stream: activeStream,
        recordingId,
      });
    } catch (err: any) {
      if (activeStream) {
        activeStream.getTracks().forEach((t) => t.stop());
      }
      setPermissionNotice(err?.message || 'Could not initialize recording session.');
    } finally {
      setIsStarting(false);
    }
  };

  return (
    <div className="flex-1 flex items-center justify-center bg-slate-900/95 p-4 sm:p-6 overflow-y-auto">
      <div className="bg-white rounded-3xl max-w-2xl w-full shadow-2xl border border-slate-200 overflow-hidden my-auto">
        <div className="px-6 py-5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-rose-100 text-[#e11d48] flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#e11d48]">
                Pre-Session Permission &amp; Consent
              </span>
              <h2 className="text-base font-bold text-slate-900">{scenarioTitle}</h2>
            </div>
          </div>
          <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-slate-200 text-slate-700">
            Up to {maxMinutes}m
          </span>
        </div>

        <div className="p-6 space-y-5 text-xs text-slate-700">
          <p className="leading-relaxed text-slate-600">
            You are about to practice a live conversation with <strong>{personaName}</strong>. To give you coaching
            feedback on verbal clarity, vocal delivery, emotional intelligence, and presence, this lab requests
            access to your <strong>camera and microphone</strong>.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
              <div className="font-bold text-slate-900 flex items-center space-x-1.5">
                <Camera className="w-4 h-4 text-[#e11d48]" />
                <span>What We Capture &amp; Analyze</span>
              </div>
              <ul className="text-[11px] text-slate-600 space-y-1 list-disc list-inside">
                <li>Webcam video &amp; mic audio in encrypted 30s chunks</li>
                <li>Timestamped speaker transcript &amp; AI speech windows</li>
                <li>Short keyframe clips for post-session AI coaching</li>
              </ul>
            </div>

            <div className="p-3.5 rounded-xl bg-indigo-50/60 border border-indigo-200 space-y-1.5">
              <div className="font-bold text-slate-900 flex items-center space-x-1.5">
                <Lock className="w-4 h-4 text-indigo-600" />
                <span>Coaching Guardrails &amp; Privacy</span>
              </div>
              <ul className="text-[11px] text-slate-700 space-y-1 list-disc list-inside">
                <li>Expressions, tone &amp; gestures are coaching cues only</li>
                <li>Never used for medical or psychological diagnosis</li>
                <li>Missing camera/lighting marks visuals &quot;not available&quot;</li>
              </ul>
            </div>
          </div>

          {previewStream && (
            <div className="rounded-xl overflow-hidden border border-slate-300 bg-black h-36 w-56 mx-auto">
              <video ref={previewVideoRef} autoPlay muted playsInline className="w-full h-full object-cover" />
            </div>
          )}

          {/* Single Fixed Retention Notice */}
          <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/50 flex items-start space-x-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold text-slate-900 block">
                Auto-Delete After Conversation Ends
              </span>
              <span className="text-[11px] text-slate-600">
                Your raw webcam video and audio chunks are deleted automatically right after generating your coaching report — only your feedback scorecard and transcript are saved in Practice History.
              </span>
            </div>
          </div>

          {/* Mandatory Explicit Consent Checkbox */}
          <label className="flex items-start space-x-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={consentChecked}
              onChange={(e) => setConsentChecked(e.target.checked)}
              className="mt-0.5 w-4 h-4 text-[#e11d48] rounded-sm border-slate-300"
            />
            <span className="text-xs text-slate-800 leading-snug">
              I consent to video/audio capture and automated communication coaching analysis for this practice session (raw media deleted automatically once the report finishes).
            </span>
          </label>

          {permissionNotice && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 flex items-start space-x-2 text-[11px]">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>{permissionNotice}</span>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
            <button
              type="button"
              disabled={isStarting}
              onClick={() => startWithMode('transcript_only')}
              className={`px-4 py-2.5 rounded-xl text-xs font-bold border shadow-sm transition-all flex items-center space-x-1.5 cursor-pointer active:scale-[0.98] disabled:opacity-60 ${
                selectedMode === 'transcript_only'
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-700 ring-2 ring-emerald-300 shadow-md'
                  : 'bg-slate-700 hover:bg-slate-800 text-white border-slate-800'
              }`}
            >
              {isStarting && selectedMode === 'transcript_only' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FileText className="w-3.5 h-3.5" />
              )}
              <span>Transcript-Only Mode</span>
            </button>
            <button
              type="button"
              disabled={isStarting}
              onClick={() => startWithMode('audio_only')}
              className={`px-4 py-2.5 rounded-xl text-xs font-bold border shadow-sm transition-all flex items-center space-x-1.5 cursor-pointer active:scale-[0.98] disabled:opacity-60 ${
                selectedMode === 'audio_only'
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-700 ring-2 ring-emerald-300 shadow-md'
                  : 'bg-indigo-600 hover:bg-indigo-700 text-white border-indigo-700'
              }`}
            >
              {isStarting && selectedMode === 'audio_only' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Mic className="w-3.5 h-3.5" />
              )}
              <span>Audio-Only Mode</span>
            </button>
            {!cameraBlocked && (
              <button
                type="button"
                disabled={isStarting}
                onClick={() => startWithMode('audio_video')}
                className={`px-5 py-2.5 rounded-xl text-xs font-bold border shadow-sm transition-all flex items-center space-x-2 cursor-pointer active:scale-[0.98] disabled:opacity-60 ${
                  selectedMode === 'audio_video'
                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-700 ring-2 ring-emerald-300 shadow-md'
                    : 'bg-[#e11d48] hover:bg-[#be123c] text-white border-[#be123c]'
                }`}
              >
                {isStarting && selectedMode === 'audio_video' ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Initializing Devices...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Accept &amp; Enable Camera + Mic</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
