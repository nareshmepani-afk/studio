'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/utils';
import { renderPrompterCadenceHtml } from '@/utils/scriptFormatter';

/**
 * MW-441: Standard 60-word open-vowel warm-up passage teaching / (half-breath)
 * and // (deep breath + lift eyes to camera lens) without touching saved Firestore prose.
 */
export const VOCAL_COACH_WARMUP_TEXT =
  'Take a quiet moment to settle into your chair. // Notice the distance to the lens, / and adjust the text size until each word feels effortless. Speak as if sharing a story across the kitchen table / with someone you love. // Every pause belongs to the memory. / Whenever you see the double slash, // breathe softly and lift your eyes to the camera.';

export const VOCAL_COACH_WORD_COUNT = VOCAL_COACH_WARMUP_TEXT
  .replace(/\/\/?/g, ' ')
  .trim()
  .split(/\s+/)
  .filter(Boolean).length;

/**
 * Shared calibrated teleprompter velocity helper (~132 WPM at 1.0x Conversational on a ~640px Lens Corridor).
 * Normalises frame delta-time so 60Hz and 120Hz displays scroll at identical physical WPM.
 */
export const CALIBRATED_BASE_PX_PER_60HZ_FRAME = 0.21;

export function computeCalibratedScrollStep(
  speedMultiplier: number,
  dtMs?: number
): number {
  const normalizedFrames =
    typeof dtMs === 'number' && dtMs > 0
      ? Math.min(2.5, Math.max(0.25, dtMs / 16.667))
      : 1.0;
  return speedMultiplier * CALIBRATED_BASE_PX_PER_60HZ_FRAME * normalizedFrames;
}

export function estimateWpmFromMultiplier(speedMultiplier: number): number {
  return Math.round(speedMultiplier * 132);
}

export interface VocalCoachCalibrationResult {
  wpm: number;
  scrollSpeed: number;
  presetLabel: 'Dramatic' | 'Conversational' | 'Expressive' | 'Custom';
  micWarning: boolean;
}

export function calculateVocalCoachCalibration(
  wordCount: number,
  elapsedSeconds: number,
  peakMicRms?: number
): VocalCoachCalibrationResult {
  const safeSeconds = Math.max(8, elapsedSeconds);
  const wpm = Math.round((wordCount / safeSeconds) * 60);
  const rawMultiplier = Math.round((wpm / 132) * 10) / 10;
  const clamped = Math.min(1.5, Math.max(0.6, rawMultiplier));

  let snapped = clamped;
  let presetLabel: VocalCoachCalibrationResult['presetLabel'] = 'Custom';
  if (Math.abs(clamped - 0.8) <= 0.05) {
    snapped = 0.8;
    presetLabel = 'Dramatic';
  } else if (Math.abs(clamped - 1.0) <= 0.05) {
    snapped = 1.0;
    presetLabel = 'Conversational';
  } else if (Math.abs(clamped - 1.2) <= 0.05) {
    snapped = 1.2;
    presetLabel = 'Expressive';
  }

  return {
    wpm,
    scrollSpeed: snapped,
    presetLabel,
    micWarning: typeof peakMicRms === 'number' && peakMicRms < 0.035,
  };
}

export interface VocalCoachModalProps {
  isOpen: boolean;
  onClose: () => void;
  stream?: MediaStream | null;
  fontSize: number;
  scrollSpeed: number;
  onChangeFontSize: (nextSize: number) => void;
  onApplyCalibration: (nextSpeed: number, nextFontSize: number) => void;
}

type CoachPhase = 'breath' | 'read' | 'result';

export const VocalCoachModal: React.FC<VocalCoachModalProps> = ({
  isOpen,
  onClose,
  stream,
  fontSize,
  scrollSpeed,
  onChangeFontSize,
  onApplyCalibration,
}) => {
  const [phase, setPhase] = useState<CoachPhase>('breath');
  const [breathRemainingSec, setBreathRemainingSec] = useState(8);
  const [isTimingRead, setIsTimingRead] = useState(false);
  const [voiceDetected, setVoiceDetected] = useState(false);
  const [liveMicLevel, setLiveMicLevel] = useState(0);
  const [elapsedReadSec, setElapsedReadSec] = useState(0);
  const [result, setResult] = useState<VocalCoachCalibrationResult | null>(null);
  const [previewSpeed, setPreviewSpeed] = useState<number>(scrollSpeed || 1.0);
  const [isPreviewScrolling, setIsPreviewScrolling] = useState(false);

  const readStartMsRef = useRef<number | null>(null);
  const peakRmsRef = useRef<number | undefined>(undefined);
  const speechRecRef = useRef<any>(null);
  const previewContainerRef = useRef<HTMLDivElement | null>(null);
  const previewAccumRef = useRef<number>(0);

  // Reset cleanly on open
  useEffect(() => {
    if (!isOpen) {
      setIsTimingRead(false);
      setIsPreviewScrolling(false);
      readStartMsRef.current = null;
      return;
    }
    setPhase('breath');
    setBreathRemainingSec(8);
    setIsTimingRead(false);
    setVoiceDetected(false);
    setElapsedReadSec(0);
    setResult(null);
    setPreviewSpeed(scrollSpeed || 1.0);
    setIsPreviewScrolling(false);
    readStartMsRef.current = null;
    peakRmsRef.current = undefined;
  }, [isOpen, scrollSpeed]);

  // Step 1: 8s Top-Centre Breath Ring (4s inhale -> 4s soft exhale)
  useEffect(() => {
    if (!isOpen || phase !== 'breath') return;
    if (breathRemainingSec <= 0) {
      setPhase('read');
      return;
    }
    const timer = setTimeout(() => {
      setBreathRemainingSec((prev) => prev - 1);
    }, 1000);
    return () => clearTimeout(timer);
  }, [isOpen, phase, breathRemainingSec]);

  const finishCalibration = useCallback(
    (overrideElapsedSec?: number) => {
      const elapsed =
        typeof overrideElapsedSec === 'number'
          ? overrideElapsedSec
          : readStartMsRef.current
          ? (Date.now() - readStartMsRef.current) / 1000
          : elapsedReadSec || 27;
      setIsTimingRead(false);
      readStartMsRef.current = null;
      try {
        speechRecRef.current?.stop?.();
      } catch {}
      const calibrated = calculateVocalCoachCalibration(
        VOCAL_COACH_WORD_COUNT,
        elapsed,
        peakRmsRef.current
      );
      setResult(calibrated);
      setPreviewSpeed(calibrated.scrollSpeed);
      setPhase('result');
    },
    [elapsedReadSec]
  );

  const beginReadingTimer = useCallback(() => {
    if (!readStartMsRef.current) {
      readStartMsRef.current = Date.now();
    }
    setIsTimingRead(true);
  }, []);

  // Elapsed timer while reading
  useEffect(() => {
    if (!isOpen || !isTimingRead) return;
    const interval = setInterval(() => {
      if (readStartMsRef.current) {
        setElapsedReadSec(
          Math.round(((Date.now() - readStartMsRef.current) / 100) ) / 10
        );
      }
    }, 200);
    return () => clearInterval(interval);
  }, [isOpen, isTimingRead]);

  // Engine V1-A: Live Mic RMS Voice-Onset & Projection Monitor (100% Cross-Browser)
  useEffect(() => {
    if (!isOpen || phase !== 'read' || !stream) return;
    const audioTracks = stream.getAudioTracks?.() || [];
    if (audioTracks.length === 0) return;

    const AudioCtx =
      typeof window !== 'undefined'
        ? window.AudioContext || (window as any).webkitAudioContext
        : null;
    if (!AudioCtx) return;

    let audioCtx: AudioContext | null = null;
    let rafId: number | null = null;
    try {
      audioCtx = new AudioCtx();
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      peakRmsRef.current = 0;

      const sampleMic = () => {
        analyser.getByteTimeDomainData(dataArray);
        let sumSq = 0;
        for (let i = 0; i < dataArray.length; i++) {
          const norm = (dataArray[i] - 128) / 128;
          sumSq += norm * norm;
        }
        const rms = Math.sqrt(sumSq / dataArray.length);
        setLiveMicLevel(Math.min(100, Math.round(rms * 320)));
        if (peakRmsRef.current === undefined || rms > peakRmsRef.current) {
          peakRmsRef.current = rms;
        }
        // Auto-start timer on first clear spoken syllable
        if (rms > 0.045 && !readStartMsRef.current) {
          readStartMsRef.current = Date.now();
          setVoiceDetected(true);
          setIsTimingRead(true);
        }
        rafId = requestAnimationFrame(sampleMic);
      };
      rafId = requestAnimationFrame(sampleMic);
    } catch {
      // JSDOM or restricted AudioContext fallback — manual Start/Finish buttons remain fully active
    }

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      try {
        audioCtx?.close?.();
      } catch {}
    };
  }, [isOpen, phase, stream]);

  // Progressive Enhancement: Web Speech end-phrase auto-finish when available
  useEffect(() => {
    if (!isOpen || phase !== 'read' || typeof window === 'undefined') return;
    const SpeechRec =
      (window as any).SpeechRecognition ||
      (window as any).webkitSpeechRecognition;
    if (!SpeechRec) return;

    let rec: any = null;
    try {
      rec = new SpeechRec();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = 'en-GB';
      rec.onresult = (event: any) => {
        let transcript = '';
        for (let i = 0; i < event.results.length; i++) {
          transcript += ' ' + event.results[i][0].transcript;
        }
        const lower = transcript.toLowerCase();
        if (!readStartMsRef.current && lower.trim().length > 2) {
          readStartMsRef.current = Date.now();
          setVoiceDetected(true);
          setIsTimingRead(true);
        }
        if (
          readStartMsRef.current &&
          (lower.includes('eyes to the camera') ||
            lower.includes('lift your eyes'))
        ) {
          finishCalibration();
        }
      };
      rec.onerror = () => {};
      rec.start();
      speechRecRef.current = rec;
    } catch {}

    return () => {
      try {
        rec?.stop?.();
      } catch {}
      speechRecRef.current = null;
    };
  }, [isOpen, phase, finishCalibration]);

  // Step 3: Live Test-Read Scroll Preview on the warm-up passage
  useEffect(() => {
    if (!isOpen || phase !== 'result' || !isPreviewScrolling) return;
    const el = previewContainerRef.current;
    if (!el) return;
    let lastTs = 0;
    let rafId = 0;

    const tick = (ts: number) => {
      const dt = lastTs > 0 ? ts - lastTs : 16.67;
      lastTs = ts;
      previewAccumRef.current += computeCalibratedScrollStep(previewSpeed, dt);
      el.scrollTop = Math.floor(previewAccumRef.current);
      if (el.scrollTop >= el.scrollHeight - el.clientHeight - 2) {
        setIsPreviewScrolling(false);
        previewAccumRef.current = 0;
        el.scrollTop = 0;
        return;
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isOpen, phase, isPreviewScrolling, previewSpeed]);

  if (!isOpen || typeof document === 'undefined') return null;

  const isInhaling = breathRemainingSec > 4;
  const formattedWarmupHtml = renderPrompterCadenceHtml(VOCAL_COACH_WARMUP_TEXT, {
    autoBreath: false,
    highlightSensory: true,
  });

  return createPortal(
    <div
      data-testid="vocal-coach-modal"
      className="fixed inset-0 z-[10020] bg-slate-950/92 backdrop-blur-2xl flex flex-col items-center justify-start pt-4 sm:pt-6 px-4 pb-6 overflow-y-auto select-none"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl bg-zinc-950 border border-emerald-500/25 rounded-3xl shadow-[0_0_90px_rgba(0,0,0,0.9)] overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top-Centre Camera Alignment Strip (Directly Beneath Top-Bezel Webcam) */}
        <div className="px-6 py-3 bg-emerald-950/30 border-b border-emerald-500/20 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-[10px] font-black uppercase tracking-[0.28em] text-emerald-300">
              Vocal Coach &amp; Pace Calibrator
            </span>
          </div>
          <div className="flex items-center gap-2 text-[10px] font-mono font-bold uppercase tracking-widest text-sky-300">
            <span>◉ Eyes to Top Camera Lens ↑</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Vocal Coach"
            className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[10px] font-black uppercase tracking-wider text-zinc-400 hover:text-white cursor-pointer"
          >
            Close ✕
          </button>
        </div>

        {/* Phase Stepper */}
        <div className="px-6 py-2.5 bg-black/40 border-b border-white/5 flex items-center justify-between text-[10px] font-mono uppercase tracking-wider">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => {
                setBreathRemainingSec(8);
                setPhase('breath');
              }}
              className={cn(
                'cursor-pointer transition-colors',
                phase === 'breath'
                  ? 'text-emerald-300 font-bold'
                  : 'text-zinc-500 hover:text-zinc-300'
              )}
            >
              1. Breath Reset (8s)
            </button>
            <span className="text-zinc-700">→</span>
            <button
              type="button"
              onClick={() => setPhase('read')}
              className={cn(
                'cursor-pointer transition-colors',
                phase === 'read'
                  ? 'text-emerald-300 font-bold'
                  : 'text-zinc-500 hover:text-zinc-300'
              )}
            >
              2. Warm-Up &amp; Pace Read
            </button>
            <span className="text-zinc-700">→</span>
            <span
              className={cn(
                phase === 'result' ? 'text-emerald-300 font-bold' : 'text-zinc-500'
              )}
            >
              3. Lock In Comfort Speed
            </span>
          </div>

          {/* Live Font Comfort Sizer Always Available */}
          <div className="flex items-center gap-1.5 bg-white/5 border border-white/10 rounded-xl px-2.5 py-1">
            <span className="text-[9px] font-black uppercase tracking-wider text-zinc-400">
              Font
            </span>
            <button
              type="button"
              data-testid="vocal-coach-font-down"
              onClick={() => onChangeFontSize(Math.max(18, fontSize - 2))}
              className="px-2 py-0.5 rounded bg-white/5 hover:bg-white/15 text-white text-xs font-bold cursor-pointer"
            >
              −
            </button>
            <span
              data-testid="vocal-coach-font-value"
              className="text-[11px] font-mono font-bold text-emerald-300 w-9 text-center"
            >
              {fontSize}px
            </span>
            <button
              type="button"
              data-testid="vocal-coach-font-up"
              onClick={() => onChangeFontSize(Math.min(48, fontSize + 2))}
              className="px-2 py-0.5 rounded bg-white/5 hover:bg-white/15 text-white text-xs font-bold cursor-pointer"
            >
              +
            </button>
          </div>
        </div>

        {/* PHASE 1: 8-SECOND TOP-CENTRE BREATHWORK */}
        {phase === 'breath' && (
          <div
            data-testid="vocal-coach-breath-phase"
            className="p-8 sm:p-10 flex flex-col items-center text-center space-y-6"
          >
            <div className="relative flex items-center justify-center w-36 h-36">
              <div
                className={cn(
                  'absolute inset-0 rounded-full border-2 transition-all duration-1000 ease-in-out',
                  isInhaling
                    ? 'scale-110 border-emerald-400/60 bg-emerald-500/15 shadow-[0_0_45px_rgba(16,185,129,0.3)]'
                    : 'scale-90 border-sky-400/50 bg-sky-500/10 shadow-[0_0_25px_rgba(56,189,248,0.2)]'
                )}
              />
              <div className="relative z-10 flex flex-col items-center">
                <span className="text-3xl font-mono font-black text-white tabular-nums">
                  {breathRemainingSec}s
                </span>
                <span className="text-[10px] font-black uppercase tracking-widest text-emerald-300 mt-1">
                  {isInhaling ? 'Inhale Gently' : 'Exhale Softly'}
                </span>
              </div>
            </div>

            <div className="space-y-2 max-w-md">
              <h3 className="text-xl font-serif italic text-white">
                {isInhaling
                  ? 'Drop your shoulders & breathe in through your nose…'
                  : 'Let your jaw relax & release the breath slowly…'}
              </h3>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Keep your gaze softly lifted toward the top bezel right above this ring. Your real script remains completely untouched.
              </p>
            </div>

            <button
              type="button"
              data-testid="vocal-coach-skip-breath-btn"
              onClick={() => setPhase('read')}
              className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-[10px] font-black uppercase tracking-widest text-zinc-300 hover:text-white cursor-pointer"
            >
              Skip to Warm-Up Passage →
            </button>
          </div>
        )}

        {/* PHASE 2: STATIC 60-WORD WARM-UP PASSAGE + PACE CALIBRATION */}
        {phase === 'read' && (
          <div
            data-testid="vocal-coach-read-phase"
            className="p-6 sm:p-8 flex flex-col items-center space-y-6"
          >
            <div className="w-full max-w-[640px] flex items-center justify-between gap-3 px-4 py-2.5 rounded-2xl bg-slate-900/80 border border-white/10 text-xs">
              <div className="flex items-center gap-2.5">
                <span
                  className={cn(
                    'w-2.5 h-2.5 rounded-full',
                    isTimingRead
                      ? 'bg-emerald-400 animate-ping'
                      : 'bg-amber-400'
                  )}
                />
                <span className="text-[11px] text-zinc-200 font-medium">
                  {isTimingRead
                    ? voiceDetected
                      ? `Listening to your natural pace… (${elapsedReadSec.toFixed(1)}s)`
                      : `Timing your natural read… (${elapsedReadSec.toFixed(1)}s)`
                    : 'Read aloud at your natural armchair pace (starts automatically on your first word, or tap Start)'}
                </span>
              </div>
              {stream && (
                <div
                  title="Live microphone projection level"
                  className="hidden sm:flex items-center gap-1.5 shrink-0"
                >
                  <span className="text-[9px] font-mono uppercase text-zinc-400">
                    Mic
                  </span>
                  <div className="w-16 h-2 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-emerald-400 transition-all duration-100"
                      style={{ width: `${Math.max(8, liveMicLevel)}%` }}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Narrow ~640px Lens Corridor Warm-Up Card */}
            <div className="w-full max-w-[640px] mx-auto rounded-2xl bg-black/50 border border-white/10 p-6 sm:p-8">
              <p
                data-testid="vocal-coach-warmup-passage"
                style={{ fontSize: `${fontSize}px` }}
                className="font-serif italic leading-relaxed text-zinc-100 select-none"
                dangerouslySetInnerHTML={{ __html: formattedWarmupHtml }}
              />
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              {!isTimingRead ? (
                <button
                  type="button"
                  data-testid="vocal-coach-start-read-btn"
                  onClick={beginReadingTimer}
                  className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black uppercase tracking-wider shadow-[0_0_20px_rgba(16,185,129,0.35)] cursor-pointer"
                >
                  ▶ Start Warm-Up Read
                </button>
              ) : (
                <button
                  type="button"
                  data-testid="vocal-coach-finish-read-btn"
                  onClick={() => finishCalibration()}
                  className="px-6 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black uppercase tracking-wider shadow-[0_0_20px_rgba(16,185,129,0.4)] cursor-pointer"
                >
                  ✓ Finished Reading — Calibrate My Speed
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-[10px] font-black uppercase tracking-widest text-zinc-400 hover:text-white cursor-pointer"
              >
                Cancel (Keep {scrollSpeed.toFixed(1)}x)
              </button>
            </div>
          </div>
        )}

        {/* PHASE 3: CALIBRATION RESULT + LIVE SCROLL COMFORT PREVIEW */}
        {phase === 'result' && result && (
          <div
            data-testid="vocal-coach-result-phase"
            className="p-6 sm:p-8 flex flex-col items-center space-y-5"
          >
            <div className="w-full max-w-[640px] rounded-2xl bg-emerald-500/10 border border-emerald-500/30 p-4 flex flex-wrap items-center justify-between gap-4">
              <div>
                <span className="text-[9px] font-black uppercase tracking-[0.25em] text-emerald-300 block">
                  Personal Pacing Calibrated
                </span>
                <div
                  data-testid="vocal-coach-calibrated-summary"
                  className="text-lg font-serif italic text-white mt-0.5"
                >
                  ~{estimateWpmFromMultiplier(previewSpeed)} WPM •{' '}
                  <span className="font-mono font-bold not-italic text-emerald-300">
                    {previewSpeed.toFixed(1)}x
                  </span>{' '}
                  ({result.presetLabel})
                </div>
              </div>

              <div className="flex items-center gap-1.5 bg-black/40 border border-white/15 rounded-xl px-2.5 py-1.5">
                <span className="text-[9px] font-black uppercase tracking-wider text-zinc-400">
                  Fine-Tune
                </span>
                <button
                  type="button"
                  data-testid="vocal-coach-speed-down"
                  onClick={() =>
                    setPreviewSpeed((s) =>
                      Math.max(0.4, Math.round((s - 0.1) * 10) / 10)
                    )
                  }
                  className="px-2 py-0.5 rounded bg-white/5 hover:bg-white/15 text-white text-xs font-bold cursor-pointer"
                >
                  −
                </button>
                <span className="text-xs font-mono font-bold text-emerald-300 w-10 text-center">
                  {previewSpeed.toFixed(1)}x
                </span>
                <button
                  type="button"
                  data-testid="vocal-coach-speed-up"
                  onClick={() =>
                    setPreviewSpeed((s) =>
                      Math.min(2.5, Math.round((s + 0.1) * 10) / 10)
                    )
                  }
                  className="px-2 py-0.5 rounded bg-white/5 hover:bg-white/15 text-white text-xs font-bold cursor-pointer"
                >
                  +
                </button>
              </div>
            </div>

            {result.micWarning && (
              <div
                data-testid="vocal-coach-mic-warning"
                className="w-full max-w-[640px] rounded-xl bg-amber-500/10 border border-amber-500/30 px-4 py-2.5 text-xs text-amber-200"
              >
                Mic check note: Your microphone input sounded very quiet during warm-up. Check your mic selection or speak slightly closer before recording your take.
              </div>
            )}

            {/* Test-Read My Calibrated Speed Scroll Box */}
            <div className="w-full max-w-[640px] mx-auto space-y-2">
              <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                <span>Comfort Check (Lens Corridor • {fontSize}px)</span>
                <button
                  type="button"
                  data-testid="vocal-coach-preview-scroll-btn"
                  onClick={() => {
                    if (previewContainerRef.current && !isPreviewScrolling) {
                      previewAccumRef.current = 0;
                      previewContainerRef.current.scrollTop = 0;
                    }
                    setIsPreviewScrolling((p) => !p);
                  }}
                  className="px-3 py-1 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/30 text-sky-300 font-bold cursor-pointer"
                >
                  {isPreviewScrolling
                    ? '⏸ Pause Test Scroll'
                    : '▶ Test-Read My Calibrated Speed'}
                </button>
              </div>
              <div
                ref={previewContainerRef}
                className="max-h-48 overflow-y-auto custom-scrollbar rounded-2xl bg-black/50 border border-white/10 p-6"
              >
                <p
                  style={{ fontSize: `${fontSize}px` }}
                  className="font-serif italic leading-relaxed text-zinc-100 pb-28"
                  dangerouslySetInnerHTML={{ __html: formattedWarmupHtml }}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                type="button"
                data-testid="vocal-coach-apply-btn"
                onClick={() => {
                  setIsPreviewScrolling(false);
                  onApplyCalibration(previewSpeed, fontSize);
                  onClose();
                }}
                className="px-6 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black uppercase tracking-wider shadow-[0_0_24px_rgba(16,185,129,0.4)] cursor-pointer"
              >
                ✓ Lock In {previewSpeed.toFixed(1)}x &amp; Return to My Script
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsPreviewScrolling(false);
                  readStartMsRef.current = null;
                  setElapsedReadSec(0);
                  setPhase('read');
                }}
                className="px-4 py-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-[10px] font-black uppercase tracking-widest text-zinc-300 hover:text-white cursor-pointer"
              >
                ↺ Re-Measure Pace
              </button>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};
