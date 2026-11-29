import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  VocalCoachModal,
  VOCAL_COACH_WORD_COUNT,
  computeCalibratedScrollStep,
  estimateWpmFromMultiplier,
  calculateVocalCoachCalibration,
} from '@/components/studio/VocalCoachModal';
import { Teleprompter } from '@/components/studio/Teleprompter';

const mockActions = {
  toggleScrolling: vi.fn(),
  setScrolling: vi.fn(),
  setScrollSpeed: vi.fn(),
  setFontSize: vi.fn(),
  toggleMirror: vi.fn(),
  increaseFontSize: vi.fn(),
  decreaseFontSize: vi.fn(),
  setShowBreathingMarks: vi.fn(),
  setEnablePunctuationBraking: vi.fn(),
  setIsolateSentenceHighlight: vi.fn(),
  setActiveDrawer: vi.fn(),
  toggleRecording: vi.fn(),
  setIsRehearsing: vi.fn(),
  setRehearsalSpeed: vi.fn(),
};

let mockStudioState: any = {
  sessionId: 'mw-441-session',
  selectedTake: 'Long before my own clear recollections began, my father journeyed ahead. Next sentence here.',
  isScrolling: false,
  isRecording: false,
  scrollSpeed: 1.0,
  fontSize: 26,
  isMirrored: false,
  showBreathingMarks: true,
  enablePunctuationBraking: true,
  isolateSentenceHighlight: false,
  narratorAgeAtTime: null,
  actions: mockActions,
};

vi.mock('@/hooks/studio/useStudioState', () => ({
  useStudioState: () => mockStudioState,
}));

describe('MW-441: Vocal Coach Calibration, Top-Centre Selfie Eye-Line & Lens Corridor', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockStudioState = {
      ...mockStudioState,
      isScrolling: false,
      isRecording: false,
      scrollSpeed: 1.0,
      fontSize: 26,
    };
    if (typeof HTMLMediaElement !== 'undefined') {
      vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => Promise.resolve());
    }
  });

  it('keeps the warm-up passage at 60 spoken words and normalises 60Hz vs 120Hz scroll velocity', () => {
    expect(VOCAL_COACH_WORD_COUNT).toBe(60);
    expect(estimateWpmFromMultiplier(1.0)).toBe(132);

    // 60 frames at 60Hz (16.667ms) vs 120 frames at 120Hz (8.333ms) travel the exact same 1-second distance
    const oneSecAt60Hz = computeCalibratedScrollStep(1.0, 16.667) * 60;
    const oneSecAt120Hz = computeCalibratedScrollStep(1.0, 8.3335) * 120;
    expect(Math.abs(oneSecAt60Hz - oneSecAt120Hz)).toBeLessThan(0.05);
  });

  it('calculates personal WPM, snaps presets cleanly, and flags quiet microphone projection', () => {
    // ~132 WPM -> 1.0x Conversational
    const conv = calculateVocalCoachCalibration(60, 27.3, 0.09);
    expect(conv.wpm).toBe(132);
    expect(conv.scrollSpeed).toBe(1.0);
    expect(conv.presetLabel).toBe('Conversational');
    expect(conv.micWarning).toBe(false);

    // ~109 WPM -> 0.8x Dramatic
    const dramatic = calculateVocalCoachCalibration(60, 33.0, 0.08);
    expect(dramatic.wpm).toBe(109);
    expect(dramatic.scrollSpeed).toBe(0.8);
    expect(dramatic.presetLabel).toBe('Dramatic');

    // ~158 WPM -> 1.2x Expressive + quiet mic warning
    const expressiveQuiet = calculateVocalCoachCalibration(60, 22.8, 0.01);
    expect(expressiveQuiet.scrollSpeed).toBe(1.2);
    expect(expressiveQuiet.presetLabel).toBe('Expressive');
    expect(expressiveQuiet.micWarning).toBe(true);
  });

  it('walks through VocalCoachModal breathwork -> static 60-word read -> speed preview & non-destructive Lock In', () => {
    const onClose = vi.fn();
    const onChangeFontSize = vi.fn();
    const onApplyCalibration = vi.fn();
    const originalTake = mockStudioState.selectedTake;

    render(
      <VocalCoachModal
        isOpen={true}
        onClose={onClose}
        fontSize={26}
        scrollSpeed={1.0}
        onChangeFontSize={onChangeFontSize}
        onApplyCalibration={onApplyCalibration}
      />
    );

    // Phase 1: 8s Top-Centre Breath Ring
    expect(screen.getByTestId('vocal-coach-breath-phase')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('vocal-coach-skip-breath-btn'));

    // Phase 2: Static 60-word warm-up passage with // eye cues & live font size buttons
    expect(screen.getByTestId('vocal-coach-read-phase')).toBeInTheDocument();
    const passage = screen.getByTestId('vocal-coach-warmup-passage');
    expect(passage.querySelector('[data-testid="double-slash-eye-icon"]')).toBeTruthy();

    fireEvent.click(screen.getByTestId('vocal-coach-font-up'));
    expect(onChangeFontSize).toHaveBeenCalledWith(28);

    fireEvent.click(screen.getByTestId('vocal-coach-start-read-btn'));
    fireEvent.click(screen.getByTestId('vocal-coach-finish-read-btn'));

    // Phase 3: Calibrated result + comfort scroll preview + Lock In
    expect(screen.getByTestId('vocal-coach-result-phase')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('vocal-coach-preview-scroll-btn'));
    expect(screen.getByTestId('vocal-coach-preview-scroll-btn')).toHaveTextContent(/Pause Test Scroll/i);

    fireEvent.click(screen.getByTestId('vocal-coach-apply-btn'));
    expect(onApplyCalibration).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
    // Saved take prose is never mutated by Vocal Coach
    expect(mockStudioState.selectedTake).toBe(originalTake);
  });

  it('relocates Selfie to Top-Centre Lens Dock (100% paused -> 45% rolling), activates ~640px Lens Corridor, and auto-tucks chrome while rolling', () => {
    const fakeStream = {
      getTracks: () => [],
      getAudioTracks: () => [],
      getVideoTracks: () => [],
    } as unknown as MediaStream;
    const { rerender } = render(<Teleprompter stream={fakeStream} />);

    // Paused state: full setup header visible, Top-Centre Selfie at 100% opacity, wide prose layout
    expect(screen.getByTestId('top-centre-lens-bullseye')).toHaveAttribute('data-brake-pulse', 'false');
    const selfiePaused = screen.getByTestId('top-centre-selfie-preview');
    expect(selfiePaused).toHaveAttribute('data-rolling-dimmed', 'false');
    expect(selfiePaused.className).toContain('opacity-100');
    expect(screen.getByTestId('teleprompter-prose-corridor')).toHaveAttribute('data-lens-corridor', 'wide');

    // Rolling state: header auto-tucks into slim 36px strip, Selfie softens to 45%, ~640px Lens Corridor engages
    mockStudioState = { ...mockStudioState, isScrolling: true };
    rerender(<Teleprompter stream={fakeStream} />);

    expect(screen.getByTestId('teleprompter-tucked-strip')).toBeInTheDocument();
    const selfieRolling = screen.getByTestId('top-centre-selfie-preview');
    expect(selfieRolling).toHaveAttribute('data-rolling-dimmed', 'true');
    expect(selfieRolling.className).toContain('opacity-45');

    const corridor = screen.getByTestId('teleprompter-prose-corridor');
    expect(corridor).toHaveAttribute('data-lens-corridor', 'active');
    expect(corridor.className).toContain('max-w-[640px]');

    // Hovering header reveals full setup controls immediately
    fireEvent.mouseEnter(screen.getByTestId('teleprompter-header-shell'));
    expect(screen.queryByTestId('teleprompter-tucked-strip')).toBeNull();
    expect(screen.getByTestId('open-vocal-coach-btn')).toBeInTheDocument();
  });

  it('MW-443: prevents // and eye icon overlap via Tailwind src/utils scan, upright not-italic styling, 7px divider gap, and bottom: -7px dot clearance', async () => {
    const fs = await import('fs');
    const path = await import('path');
    const tailwindCfg = fs.readFileSync(path.resolve(process.cwd(), 'tailwind.config.js'), 'utf8');
    expect(tailwindCfg).toContain('./src/utils/**/*.{js,ts,jsx,tsx,mdx}');

    const { renderPrompterCadenceHtml } = await import('@/utils/scriptFormatter');
    const html = renderPrompterCadenceHtml('Pause here / then lift eyes // to the camera.', {
      autoBreath: false,
      highlightSensory: true,
    });
    const host = document.createElement('div');
    host.innerHTML = html;

    const doubleCue = host.querySelector('[data-slash-cue="double"]') as HTMLElement;
    const singleCue = host.querySelector('[data-slash-cue="single"]') as HTMLElement;
    expect(doubleCue).toBeTruthy();
    expect(singleCue).toBeTruthy();
    expect(doubleCue.className).toContain('not-italic');
    expect(doubleCue.style.fontStyle).toBe('normal');
    expect(singleCue.style.fontStyle).toBe('normal');

    const eyeSvg = doubleCue.querySelector('[data-testid="double-slash-eye-icon"]') as SVGElement;
    expect(eyeSvg).toBeTruthy();
    expect(eyeSvg.getAttribute('width')).toBe('14');
    const innerRow = eyeSvg.parentElement as HTMLElement;
    expect(innerRow.style.gap).toBe('7px');

    const dotsTray = doubleCue.querySelector('[style*="bottom: -7px"]') as HTMLElement;
    expect(dotsTray).toBeTruthy();
  });
});
