import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, renderHook, act, waitFor } from '@testing-library/react';
import {
  validateAct1RequiredFields,
  resolveAct1ValidationFields,
} from '@/lib/curriculum/actValidation';
import { useMemoryPersistence } from '@/hooks/studio/useMemoryPersistence';
import { resolveEffectiveStudioSessionId } from '@/hooks/studio/useMemorySlateMetadata';
import { deriveBugCardPresentation } from '@/lib/bugReports';

/**
 * Emulates Firebase Client SDK's strict runtime rejection of `undefined` anywhere in a document payload.
 */
function assertNoUndefinedFirestoreValues(value: unknown, path = 'root'): void {
  if (value === undefined) {
    throw new Error(`FirebaseError: Function write called with invalid data. Unsupported field value: undefined (found in field ${path})`);
  }
  if (Array.isArray(value)) {
    value.forEach((item, idx) => assertNoUndefinedFirestoreValues(item, `${path}[${idx}]`));
    return;
  }
  if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      assertNoUndefinedFirestoreValues(v, `${path}.${k}`);
    }
  }
}

const mockAddDoc = vi.fn();
const mockUpdateDoc = vi.fn();
const mockGetDoc = vi.fn();
let capturedDeckProps: { memoryData: any; onUpdate: (u: any) => Promise<void> } | null = null;
let mockSearchString = 'custom=true&groupId=part-i';

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(mockSearchString),
  usePathname: () => '/add-memory',
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
}));

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({
    user: { uid: 'TQdB395kXxaAGPhFxk1LVWuT8cg2', email: 'nareshmepani@hotmail.com' },
    loading: false,
  }),
}));

vi.mock('@/lib/firebase', () => ({
  db: {},
  auth: { currentUser: { uid: 'TQdB395kXxaAGPhFxk1LVWuT8cg2' } },
}));

vi.mock('firebase/firestore', () => ({
  collection: (_db: unknown, ...segments: string[]) => ({ path: segments.join('/') }),
  doc: (_db: unknown, ...segments: string[]) => ({ path: segments.join('/'), id: segments[segments.length - 1] }),
  addDoc: (...args: any[]) => mockAddDoc(...args),
  updateDoc: (...args: any[]) => mockUpdateDoc(...args),
  getDoc: (...args: any[]) => mockGetDoc(...args),
  onSnapshot: vi.fn(() => () => {}),
}));

vi.mock('@/components/layout/AuthenticatedPageWrapper', () => ({
  AuthenticatedPageWrapper: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock('@/components/studio/ProductionDeck', () => ({
  default: (props: any) => {
    capturedDeckProps = props;
    return <div data-testid="mock-production-deck">{props.memoryData?.title || 'UNTITLED'}</div>;
  },
}));

describe('Dry-Run Check 3 End-to-End Regression Shield (/add-memory + Act I Flush + Act III Scroll)', () => {
  beforeEach(() => {
    capturedDeckProps = null;
    mockSearchString = 'custom=true&groupId=part-i';
    vi.clearAllMocks();
    window.localStorage.clear();
    window.history.replaceState(null, '', '/add-memory?custom=true&groupId=part-i');

    mockAddDoc.mockImplementation(async (_ref: any, payload: any) => {
      assertNoUndefinedFirestoreValues(payload);
      return { id: 'mem_dryrun_20261203' };
    });

    mockUpdateDoc.mockImplementation(async (_ref: any, payload: any) => {
      assertNoUndefinedFirestoreValues(payload);
    });
  });

  it('1. /add-memory?custom=true&groupId=part-i persists title, coordinates, year, groupId & prose with zero undefined crashes or duplicate docs, and passes Act I validation before parent re-render', async () => {
    const { default: AddMemoryPage } = await import('@/app/add-memory/page');
    render(<AddMemoryPage />);

    await waitFor(() => {
      expect(capturedDeckProps).not.toBeNull();
    });

    const initialStaleMemoryData = capturedDeckProps!.memoryData;
    expect(initialStaleMemoryData.groupId).toBe('part-i');
    expect(initialStaleMemoryData.promptId).toBe('custom');
    expect(initialStaleMemoryData.isCustom).toBe(true);
    expect(initialStaleMemoryData.editingAuthority).toBe('desktop_locked');

    // Simulate real useMemoryPersistence flush() wired directly to AddMemoryPage's handleUpdate
    const proseText =
      'To hold a moment steady against the rush of time, one must first build an intentional sanctuary for its colours.';
    const { result } = renderHook(() =>
      useMemoryPersistence({
        data: initialStaleMemoryData,
        update: (delta) => capturedDeckProps!.onUpdate(delta),
        title: 'Dry Run 2026/12/03 17:16',
        description: proseText,
        location: 'London',
        country: 'United Kingdom',
        tags: [],
        day: 'none',
        month: 'none',
        year: '2026',
        sensoryValues: {},
        scriptBlocks: [{ id: 'b1', text: proseText, type: 'beat', catalysts: [] }],
        chapterTitle: 'Part I: Roots and Foundations',
        usePoster: true,
        posterStyle: 'cinematic',
        posterImageUrl: '',
        director: '',
        producer: '',
        starring: '',
        billingLine: '',
        aiTakes: null,
        setDescription: vi.fn(),
        prose: proseText,
        modality: 'pen',
      })
    );

    // Fire concurrent mount modality update + full form flush() (reproducing real browser race)
    let flushedState: any = null;
    await act(async () => {
      const p1 = capturedDeckProps!.onUpdate({ modality: 'pen' });
      const p2 = result.current.flush().then((res) => {
        flushedState = res;
      });
      await Promise.all([p1, p2]);
    });

    // Only ONE Firestore document created (zero orphan duplicates) and zero undefined field crashes
    expect(mockAddDoc).toHaveBeenCalledTimes(1);
    expect(mockUpdateDoc).toHaveBeenCalledTimes(1);

    const savedPayload = mockUpdateDoc.mock.calls[0][1];
    expect(savedPayload).toMatchObject({
      title: 'Dry Run 2026/12/03 17:16',
      location: 'London',
      narratorLocationAtEvent: 'London',
      country: 'United Kingdom',
      year: 2026,
      dateComponents: { day: '', month: '', year: '2026' },
      promptId: 'custom',
      isCustom: true,
      groupId: 'part-i',
      editingAuthority: 'desktop_locked',
      prose: proseText,
      description: proseText,
    });

    // URL updated with editMemoryId so F5 reload rehydrates Title + Coordinates + Year + Prose
    expect(window.location.search).toContain('editMemoryId=mem_dryrun_20261203');
    expect(window.location.search).toContain('groupId=part-i');
    expect(resolveEffectiveStudioSessionId('default')).toBe('mem_dryrun_20261203');

    // CRITICAL REGRESSION ASSERTION: Even if ProductionDeck's closure still holds initialStaleMemoryData
    // (where title/location/country/year are empty), resolveAct1ValidationFields extracts them from flushedState!
    const validationInput = resolveAct1ValidationFields(flushedState, initialStaleMemoryData);
    const check = validateAct1RequiredFields(validationInput);
    expect(check).toEqual({ isValid: true, missing: [] });
  });

  it('2. Act III Teleprompter renders Scroll/Resume controls in default interview mode and isolates scrollbar pointer events from window drag', async () => {
    vi.doMock('@/hooks/studio/useStudioState', () => ({
      useStudioState: () => ({
        state: {
          sessionId: 'mem_dryrun_20261203',
          selectedTake: 'A long spoken monologue ready for lens capture.',
          script: 'A long spoken monologue ready for lens capture.',
          isScrolling: false,
          scrollSpeed: 1.0,
          isMirrored: false,
          fontSize: 32,
          isRecording: false,
          pacingProfile: 'conversational',
          showBreathingMarks: true,
          enablePunctuationBraking: true,
          isolateSentenceHighlight: false,
        },
        actions: {
          toggleScrolling: vi.fn(),
          setScrolling: vi.fn(),
          setScrollSpeed: vi.fn(),
          toggleMirror: vi.fn(),
          setFontSize: vi.fn(),
          toggleRecording: vi.fn(),
          setPacingProfile: vi.fn(),
          setShowBreathingMarks: vi.fn(),
          setEnablePunctuationBraking: vi.fn(),
          setIsolateSentenceHighlight: vi.fn(),
        },
      }),
    }));
    vi.doMock('@/hooks/useCamera', () => ({
      useCamera: () => ({ stream: null }),
    }));

    const { Teleprompter } = await import('@/components/studio/Teleprompter');
    const outerPointerDown = vi.fn();

    const { container } = render(
      <div onPointerDown={outerPointerDown}>
        <Teleprompter modalityMode="interview" />
      </div>
    );

    // Both Scroll and Next Cue are accessible in Act III's default interview mode
    expect(container.querySelector('[data-hotspot-id="HS_PROMPTER_SCROLL_BTN"]')).not.toBeNull();
    expect(container.querySelector('[data-hotspot-id="HS_PROMPTER_NEXT_CUE_BTN"]')).not.toBeNull();
    expect(screen.getByText(/Resume \(Space\)/i)).toBeInTheDocument();

    // Dragging/clicking inside the scroll viewport stops pointerDown propagation so SoloStage never hijacks scrollbar drags
    const scrollViewport = container.querySelector('[data-teleprompter-scroll-viewport="true"]') as HTMLElement;
    expect(scrollViewport).not.toBeNull();
    expect(scrollViewport.style.touchAction).toBe('pan-y');
    fireEvent.pointerDown(scrollViewport, { clientX: 600, clientY: 200 });
    expect(outerPointerDown).not.toHaveBeenCalled();
  });

  it('3. Admin Bug Card schema enforces non-root fullTestUrl, explicit Test Account + UID, and Plane issue link', () => {
    const card = deriveBugCardPresentation({
      reportId: 'bug_dryrun_add_memory_autosave_coords',
      planeIssueId: 'MW-461',
      path: '/add-memory?custom=true&groupId=part-i',
      userEmail: 'nareshmepani@hotmail.com',
      userId: 'TQdB395kXxaAGPhFxk1LVWuT8cg2',
      environmentHost: 'https://dev.memoryweaver.studio',
      title: 'MW-461: /add-memory Full Field Persistence & Act I Enter The Weave Validation',
      testSteps: [
        'Sign in as nareshmepani@hotmail.com (UID: TQdB395kXxaAGPhFxk1LVWuT8cg2) and click Open Test Route.',
      ],
      verificationChecks: [
        'Filling Title, City/Venue, Country, Year, and Story Hook advances cleanly on ENTER THE WEAVE without any error toast.',
      ],
    });

    expect(card.fullTestUrl).toBe('https://dev.memoryweaver.studio/add-memory?custom=true&groupId=part-i');
    expect(card.testAccountSummary).toBe('nareshmepani@hotmail.com (UID: TQdB395kXxaAGPhFxk1LVWuT8cg2)');
    expect(card.verificationChecks.length).toBeGreaterThan(0);
  });
});
