import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { SpokenSlatePrompterCue } from '@/components/cinema/CinemaTitleOverlays';
import { Teleprompter } from '@/components/studio/Teleprompter';
import { resolveEffectiveStudioSessionId } from '@/hooks/studio/useMemorySlateMetadata';

const mockStudioActions = {
  toggleScrolling: vi.fn(),
  setScrolling: vi.fn(),
  setScrollSpeed: vi.fn(),
  setFontSize: vi.fn(),
  toggleMirror: vi.fn(),
  increaseFontSize: vi.fn(),
  decreaseFontSize: vi.fn(),
  setSelectedTake: vi.fn(),
  setShowBreathingMarks: vi.fn(),
  setEnablePunctuationBraking: vi.fn(),
  setIsolateSentenceHighlight: vi.fn(),
  setActiveDrawer: vi.fn(),
  toggleRecording: vi.fn(),
  setIsRehearsing: vi.fn(),
  setRehearsalSpeed: vi.fn(),
};

let mockStudioStateValue: any = {
  sessionId: 'default',
  selectedTake:
    'Growing up as a Gujarati boy, a professional career was more than ambition.\n\nIt carried the hopes of everyone who came before us.',
  script: '',
  isScrolling: false,
  isRecording: false,
  scrollSpeed: 1.0,
  fontSize: 22,
  isMirrored: true,
  showBreathingMarks: false,
  enablePunctuationBraking: false,
  isolateSentenceHighlight: false,
  isRehearsing: false,
  narratorAgeAtTime: 16,
  actions: mockStudioActions,
};

vi.mock('@/hooks/studio/useStudioState', () => ({
  useStudioState: () => mockStudioStateValue,
}));

vi.mock('@/hooks/useAuth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/hooks/useAuth')>();
  return {
    ...actual,
    useAuth: () => ({
      user: null,
      loading: false,
    }),
  };
});

describe('MW-457: Friction-Free Spoken Opening Slate Pop-Out, Real Memory Title & Compact Viewport', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    window.history.replaceState({}, '', '/studio/production/tVXxRw1UwRdqlyWgUICb');
    if (typeof HTMLMediaElement !== 'undefined') {
      vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => Promise.resolve());
    }
  });

  it('1. resolves memory ID from /studio/production/[id] when sessionId is "default"', () => {
    expect(resolveEffectiveStudioSessionId('default')).toBe('tVXxRw1UwRdqlyWgUICb');
    expect(resolveEffectiveStudioSessionId('default', 'explicit-mem-99')).toBe('explicit-mem-99');

    window.history.replaceState({}, '', '/studio/production/first_flight_rehearsal');
    expect(resolveEffectiveStudioSessionId('default')).toBe('first_flight_rehearsal');
  });

  it('2. renders real scene title/location/year instead of generic "Family Memory." and opens un-mirrored Pop-Out Cue Card on body portal', () => {
    const originalProse = mockStudioStateValue.selectedTake;

    render(
      <Teleprompter
        memoryId="tVXxRw1UwRdqlyWgUICb"
        initialSlateMeta={{
          title: 'Learning the Hard Way',
          chapterTitle: 'Part II: Formative Years & Early Echoes',
          sceneNumber: 2,
          location: 'Hendon, London',
          year: '1982',
          age: 16,
          narratorName: 'Naresh',
        }}
      />
    );

    const inlineLine = screen.getByTestId('HS_TELEPROMPTER_SPOKEN_SLATE_LINE');
    expect(inlineLine.textContent).toContain('Learning the Hard Way — Hendon, London, 1982.');
    expect(inlineLine.textContent).not.toContain('Family Memory');

    // Open Pop-Out Cue Card via dedicated Pop Out button
    fireEvent.click(screen.getByTestId('HS_TELEPROMPTER_SPOKEN_SLATE_POPOUT_BTN'));

    const popoutCard = screen.getByTestId('HS_TELEPROMPTER_SPOKEN_SLATE_POPOUT_CARD');
    expect(popoutCard).toBeInTheDocument();
    // Must render via document.body portal outside mirrored (-scale-x-100) scroll container
    expect(popoutCard.closest('.-scale-x-100')).toBeNull();
    expect(screen.getByTestId('HS_TELEPROMPTER_SPOKEN_SLATE_POPOUT_TEXT').textContent).toContain(
      'Learning the Hard Way — Hendon, London, 1982.'
    );
    expect(popoutCard.textContent).toContain('Part II: Formative Years & Early Echoes • Scene 2');
    expect(popoutCard.textContent).toContain('Hendon, London · 1982 · Age 16');

    // Pressing Escape dismisses the Pop-Out Cue Card cleanly
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('HS_TELEPROMPTER_SPOKEN_SLATE_POPOUT_CARD')).toBeNull();

    // Clicking the inline spoken line itself also opens the Pop-Out Cue Card
    fireEvent.click(inlineLine);
    expect(screen.getByTestId('HS_TELEPROMPTER_SPOKEN_SLATE_POPOUT_CARD')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('HS_TELEPROMPTER_SPOKEN_SLATE_POPOUT_CLOSE'));
    expect(screen.queryByTestId('HS_TELEPROMPTER_SPOKEN_SLATE_POPOUT_CARD')).toBeNull();
    expect(mockStudioStateValue.selectedTake).toBe(originalProse);
  });

  it('3. compacts Top-Centre Eye-Line Selfie Dock into a single horizontal row and passes resolved memoryId to OS window.open Pop-Out', () => {
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    const fakeStream = {
      getTracks: () => [],
      getAudioTracks: () => [],
      getVideoTracks: () => [],
    } as unknown as MediaStream;

    const { container } = render(
      <Teleprompter stream={fakeStream} memoryId="tVXxRw1UwRdqlyWgUICb" />
    );

    const dock = screen.getByTestId('top-centre-lens-dock');
    expect(dock.className).toContain('flex-row');
    expect(dock.className).not.toContain('flex-col');

    const popoutBtn = container.querySelector('[data-hotspot-id="HS_POPOUT_BTN"]') as HTMLButtonElement;
    expect(popoutBtn).toBeTruthy();
    fireEvent.click(popoutBtn);

    expect(openSpy).toHaveBeenCalledWith(
      '/studio/teleprompter-popout?sessionId=tVXxRw1UwRdqlyWgUICb',
      'TeleprompterPopout_tVXxRw1UwRdqlyWgUICb',
      expect.stringContaining('width=800')
    );
    openSpy.mockRestore();
  });

  it('4. allows toggling Speak Title ON/OFF directly inside SpokenSlatePrompterCue Pop-Out card', () => {
    const onToggle = vi.fn();
    render(
      <SpokenSlatePrompterCue
        meta={{
          title: 'The Kitchen Radio',
          chapterTitle: 'Part I: Roots and Foundations',
          location: 'Nairobi',
          year: '1972',
        }}
        enabled={true}
        onToggle={onToggle}
      />
    );

    fireEvent.click(screen.getByTestId('HS_TELEPROMPTER_SPOKEN_SLATE_POPOUT_BTN'));
    const dialog = screen.getByTestId('HS_TELEPROMPTER_SPOKEN_SLATE_POPOUT_CARD');
    const modalToggle = dialog.querySelector('button[aria-pressed="true"]') as HTMLButtonElement;
    expect(modalToggle).toBeTruthy();
    fireEvent.click(modalToggle);
    expect(onToggle).toHaveBeenCalledWith(false);
  });
});
