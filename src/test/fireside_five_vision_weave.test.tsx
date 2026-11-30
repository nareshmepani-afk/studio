// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { SingleCardPromptCarousel } from '@/components/fireside/SingleCardPromptCarousel';
import {
  buildCompleteFiveVisions,
  mapVisionTypeToSoundstageKey,
  resolveRevertibleOriginalDraft,
  type FiresideSceneVisionDeck,
} from '@/components/fireside/FiresideVisionWeaveBar';
import { generateDraftOptions } from '@/actions/aiWeaver';

vi.mock('@/actions/aiWeaver', () => ({
  checkAndPolishGrammar: vi.fn(async (t: string) => t),
  generateDraftOptions: vi.fn(),
}));

const MOCK_FOUR_SYNTHESISED_VISIONS = [
  {
    visionType: 'The Soul-Print',
    visionFocus: 'Internal resonance and family devotion.',
    cleanScript:
      'Cut to a frame of Heathrow in 1972. My father waited in his heavy woollen coat, carrying our whole family’s quiet hope across the grey arrival hall.',
    stageDirections: [],
    beatSheet: ['Arrival'],
    preFlightBrief: {
      sensoryAnchors: ['woollen coat'],
      vocalInstructions: ['Warm and steady'],
      heroMoment: 'Quiet hope',
    },
  },
  {
    visionType: 'The Atmospheric Weave',
    visionFocus: 'Tactile contrast of cold rain and warm chai.',
    cleanScript:
      'Cold London drizzle clung to the glass outside Terminal 3 while the scent of cardamom chai waited in our small Chalk Farm room.',
    stageDirections: [],
    beatSheet: ['Rain and Chai'],
    preFlightBrief: {
      sensoryAnchors: ['cardamom chai'],
      vocalInstructions: ['Grounded'],
      heroMoment: 'Chalk Farm warmth',
    },
  },
  {
    visionType: 'The Flow',
    visionFocus: 'Spoken momentum and natural breath rhythm.',
    cleanScript:
      'When our flight touched down in 1972, my father stood right by the barrier in his dark coat, smiling before he even spoke a word.',
    stageDirections: [],
    beatSheet: ['The Barrier'],
    preFlightBrief: {
      sensoryAnchors: ['dark coat'],
      vocalInstructions: ['Conversational'],
      heroMoment: 'First smile',
    },
  },
  {
    visionType: 'The Memory Weave',
    visionFocus: 'Crown master synthesis uniting soul, atmosphere, and cadence.',
    cleanScript:
      'Stepping into Heathrow in the autumn of 1972, I saw my father waiting in his woollen coat — a steady harbor of warmth against the unfamiliar London chill.',
    stageDirections: [],
    beatSheet: ['Crown Arrival'],
    preFlightBrief: {
      sensoryAnchors: ['woollen coat', 'London chill'],
      vocalInstructions: ['Intimate armchair pace'],
      heroMoment: 'Steady harbour of warmth',
    },
  },
];

describe('MW-446: Fireside Act II 5-Vision Sync Pill Strip + 1-Tap Crown Weave + 0ms Original Revert', () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('1. buildCompleteFiveVisions constructs all 5 Soundstage visions, strips screenplay cues (Rule 11), and enforces British English (Rule 20)', () => {
    const rawOriginal =
      'When I arrived in London in 1972, my father met me at Heathrow in his woolen coat.';
    const { productionTakes, aiTakes, crownTake } = buildCompleteFiveVisions(rawOriginal, {
      polishedOriginalHook:
        'When I arrived in London in 1972, my father met me at Heathrow in his woollen coat with favorite warm tea.',
      visions: MOCK_FOUR_SYNTHESISED_VISIONS,
      temporalSummary: 'Autumn 1972 • Age 8',
    });

    expect(productionTakes).toHaveLength(5);
    expect(productionTakes.map((t) => mapVisionTypeToSoundstageKey(t.visionType))).toEqual([
      'original',
      'soul',
      'sensory',
      'cinematic',
      'master',
    ]);

    // Rule 20 UK English check ("favorite" -> "favourite", "harbor" -> "harbour")
    expect(productionTakes[0].cleanScript).toContain('favourite');
    expect(crownTake.cleanScript).toContain('harbour');

    // Rule 11 Screenplay cue stripping ("Cut to a frame of " stripped from Soul-Print)
    expect(productionTakes[1].cleanScript.toLowerCase()).not.toContain('cut to a frame of');
    expect(aiTakes.poetic).toBe(productionTakes[1].cleanScript);
    expect(aiTakes.direct).toBe(productionTakes[2].cleanScript);
    expect(aiTakes.nostalgic).toBe(productionTakes[3].cleanScript);
    expect(aiTakes.master).toBe(crownTake.cleanScript);
  });

  it('2. 1-tap Weave Story calls generateDraftOptions, auto-applies 05 The Memory Weave in-place, and supports 0ms pill swaps + 0ms Original revert', async () => {
    const rawUserDraft =
      'When I arrived in London in 1972, my father met me at Heathrow in his heavy coat and held my hand.';

    vi.mocked(generateDraftOptions).mockResolvedValueOnce({
      polishedOriginalHook: rawUserDraft,
      visions: MOCK_FOUR_SYNTHESISED_VISIONS,
      temporalSummary: '1972 • London',
    });

    const mockSceneMem = {
      id: 'mem_mw446_test',
      sceneId: 'part-1-scene-1',
      prose: rawUserDraft,
      originalHook: rawUserDraft,
      description: rawUserDraft,
      productionStage: 2,
    };

    const onPersistSpy = vi.fn();

    render(
      <SingleCardPromptCarousel
        activeLanguage="en"
        selectedActStage={2}
        activeSceneMemory={mockSceneMem}
        getSceneMemory={() => mockSceneMem}
        onPersistVisionSelection={onPersistSpy}
      />
    );

    const weaveBtn = document.querySelector(
      '[data-testid="HS_FIRESIDE_WEAVE_STORY_BTN"]'
    ) as HTMLButtonElement;
    expect(weaveBtn).toBeTruthy();
    expect(weaveBtn.textContent).toContain('Weave Story');

    // 1-tap Weave Story -> calls generateDraftOptions and auto-applies 05 Memory Weave
    fireEvent.click(weaveBtn);

    await waitFor(() => {
      expect(generateDraftOptions).toHaveBeenCalledTimes(1);
      expect(
        document.querySelector('[data-testid="fireside-five-vision-strip"]')
      ).toBeTruthy();
    });

    const strip = document.querySelector(
      '[data-testid="fireside-five-vision-strip"]'
    ) as HTMLElement;
    expect(strip.getAttribute('data-no-act-swipe')).toBe('true');

    // Crown take ("steady harbour of warmth") applied directly in-place!
    expect(document.body.textContent).toContain('steady harbour of warmth');
    expect(onPersistSpy).toHaveBeenCalledTimes(1);
    const firstPersist = onPersistSpy.mock.calls[0][1];
    expect(firstPersist.activeVision).toBe('master');
    expect(firstPersist.activeVisionLabel).toBe('The Memory Weave');
    expect(firstPersist.originalHook).toBe(rawUserDraft);
    expect(firstPersist.preWeaveOriginalDraft).toBe(rawUserDraft);
    expect(firstPersist.productionTakes).toHaveLength(5);

    // Tap 02 Soul-Print -> 0ms swap
    const soulPill = document.querySelector(
      '[data-testid="HS_FIRESIDE_VISION_PILL_soul"]'
    ) as HTMLButtonElement;
    expect(soulPill).toBeTruthy();
    fireEvent.click(soulPill);
    expect(document.body.textContent).toContain('grey arrival hall');
    expect(onPersistSpy).toHaveBeenLastCalledWith(
      'part-1-scene-1',
      expect.objectContaining({
        activeVision: 'soul',
        activeVisionLabel: 'The Soul-Print',
        originalHook: rawUserDraft,
      })
    );

    // Tap ↺ Original -> 0ms revert to exact pre-weave raw draft while keeping all 5 Vision pills intact
    const revertBtn = document.querySelector(
      '[data-testid="HS_FIRESIDE_VISION_REVERT_ORIGINAL"]'
    ) as HTMLButtonElement;
    expect(revertBtn).toBeTruthy();
    fireEvent.click(revertBtn);

    expect(document.body.textContent).toContain('met me at Heathrow in his heavy coat');
    expect(onPersistSpy).toHaveBeenLastCalledWith(
      'part-1-scene-1',
      expect.objectContaining({
        prose: rawUserDraft,
        activeVision: '',
        activeVisionLabel: '',
        isProductionLocked: false,
      })
    );

    // All 5 Vision pills remain mounted so tapping 03 Atmospheric swaps right back with ZERO extra AI calls
    const sensoryPill = document.querySelector(
      '[data-testid="HS_FIRESIDE_VISION_PILL_sensory"]'
    ) as HTMLButtonElement;
    expect(sensoryPill).toBeTruthy();
    fireEvent.click(sensoryPill);
    expect(document.body.textContent).toContain('cardamom chai waited in our small Chalk Farm room');
    expect(generateDraftOptions).toHaveBeenCalledTimes(1);
  });

  it('3. Hydrates all 5 Vision pills immediately with 0 AI calls when scene was already woven on Desktop Soundstage', () => {
    const rawOriginal =
      'Our family shop in Nairobi smelled of roasted coffee beans and morning rain.';
    const { productionTakes, aiTakes, crownTake } = buildCompleteFiveVisions(rawOriginal, {
      polishedOriginalHook: rawOriginal,
      visions: MOCK_FOUR_SYNTHESISED_VISIONS,
      temporalSummary: '1968 • Nairobi',
    });

    const soundstageDeck: FiresideSceneVisionDeck = {
      productionTakes,
      aiTakes,
      originalHook: crownTake.cleanScript, // Simulates Desktop MemoryForm having written crown script into originalHook
      activeVision: 'master',
      activeVisionLabel: 'The Memory Weave',
      structuredScript: crownTake,
    };

    // Even when Desktop Soundstage set originalHook === crownTake.cleanScript, resolveRevertibleOriginalDraft recovers 01 Original Polished!
    expect(resolveRevertibleOriginalDraft(soundstageDeck)).toBe(rawOriginal);

    const mockMem = {
      id: 'mem_soundstage_synced',
      sceneId: 'part-1-scene-1',
      prose: crownTake.cleanScript,
      description: crownTake.cleanScript,
      originalHook: crownTake.cleanScript,
      activeVision: 'master',
      activeVisionLabel: 'The Memory Weave',
      productionStage: 2,
    };

    render(
      <SingleCardPromptCarousel
        activeLanguage="en"
        selectedActStage={2}
        activeSceneMemory={mockMem}
        getSceneMemory={() => mockMem}
        sceneVisionDeck={soundstageDeck}
      />
    );

    expect(generateDraftOptions).not.toHaveBeenCalled();
    const syncedBadge = document.querySelector(
      '[data-testid="fireside-visions-synced-badge"]'
    ) as HTMLElement;
    expect(syncedBadge?.textContent).toContain('5 Visions Ready');
    expect(syncedBadge?.className).toContain('whitespace-nowrap');

    const weaveTrigger = document.querySelector(
      '[data-testid="HS_FIRESIDE_WEAVE_STORY_BTN"]'
    ) as HTMLElement;
    expect(weaveTrigger?.className).toContain('whitespace-nowrap');

    const helperCue = document.querySelector(
      '[data-testid="fireside-weave-helper-cue"]'
    ) as HTMLElement;
    const actHeaderSpan = Array.from(helperCue.querySelectorAll('span')).find((el) =>
      el.textContent?.includes('Act II: Weave')
    );
    expect(actHeaderSpan?.className).toContain('whitespace-nowrap');

    expect(document.querySelector('[data-testid="HS_FIRESIDE_VISION_PILL_original"]')).toBeTruthy();
    expect(document.querySelector('[data-testid="HS_FIRESIDE_VISION_PILL_soul"]')).toBeTruthy();
    expect(document.querySelector('[data-testid="HS_FIRESIDE_VISION_PILL_sensory"]')).toBeTruthy();
    expect(document.querySelector('[data-testid="HS_FIRESIDE_VISION_PILL_cinematic"]')).toBeTruthy();
    expect(document.querySelector('[data-testid="HS_FIRESIDE_VISION_PILL_master"]')).toBeTruthy();
    expect(document.querySelector('[data-testid="HS_FIRESIDE_VISION_REVERT_ORIGINAL"]')).toBeTruthy();
  });
});
