// @vitest-environment jsdom
import React from 'react';
import fs from 'fs';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import {
  formatUkEditedTimestamp,
  resolveMemoryLastEditedMs,
  resolveCurrentlyWorkingScene,
  writeLastVisitedSceneAct,
} from '@/utils/sceneActivityFormatter';
import { FiresideMobileTopBar } from '@/components/fireside/FiresideMobileTopBar';
import { FiresideChapterSheet } from '@/components/fireside/FiresideMobileSheets';
import { SingleCardPromptCarousel } from '@/components/fireside/SingleCardPromptCarousel';
import { PromptCard } from '@/components/prompts/PromptCard';
import { evaluateSceneAccess } from '@/lib/curriculum/entitlements';
import { isSceneCompleted } from '@/types/curriculum';
import { isSceneMasterProtected } from '@/hooks/useCurriculumVault';

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
  }),
  usePathname: () => '/studio',
  useSearchParams: () => new URLSearchParams(),
}));

describe('MW-447: Fireside & Soundstage 6-Item UX Suite', () => {
  beforeEach(() => {
    cleanup();
    localStorage.clear();
  });

  it('1 & 2. Formats UK 24h edit timestamps accurately, ignores untouched memoir_* shells, and resolves pure chronological Last Worked On + status badge', () => {
    const fixedNow = new Date(2026, 10, 30, 14, 30, 0).getTime(); // 30 Nov 2026, 14:30 local
    const today1221 = new Date(2026, 10, 30, 12, 21, 0).getTime();
    const yesterday2053 = new Date(2026, 10, 29, 20, 53, 0).getTime();
    const nov28 = new Date(2026, 10, 28, 14, 10, 0).getTime();
    const prevYear = new Date(2025, 9, 14, 9, 5, 0).getTime();

    expect(formatUkEditedTimestamp(today1221, fixedNow)).toBe('Edited today, 12:21');
    expect(formatUkEditedTimestamp(yesterday2053, fixedNow)).toBe('Edited yesterday, 20:53');
    expect(formatUkEditedTimestamp(nov28, fixedNow)).toBe('Edited 28 Nov, 14:10');
    expect(formatUkEditedTimestamp(prevYear, fixedNow)).toBe('Edited 14 Oct 2025, 09:05');

    // Untouched synthetic memoir_* shell returns null
    expect(
      resolveMemoryLastEditedMs({
        id: 'memoir_part-2-scene-4',
        sceneId: 'part-2-scene-4',
        prose: '',
        lastModified: new Date(fixedNow).toISOString(),
      })
    ).toBeNull();

    // Pure chronological order: "Crossroads and Choices" edited today 12:21 beats published "A Child of Two Worlds" edited Nov 28
    writeLastVisitedSceneAct('part-2-scene-3', 2);
    const scenesMap: Record<string, any> = {
      'part-1-scene-1': {
        id: 'doc_published_1',
        sceneId: 'part-1-scene-1',
        prose: 'Published childhood memory.',
        status: 'published',
        updatedAt: nov28,
      },
      'part-2-scene-3': {
        id: 'doc_crossroads_3',
        sceneId: 'part-2-scene-3',
        prose: 'When I was in school, my early childhood education was a bliss.',
        status: 'draft',
        updatedAt: today1221,
      },
    };

    const working = resolveCurrentlyWorkingScene(
      scenesMap,
      (sceneId) =>
        evaluateSceneAccess({
          sceneId,
          user: { role: 'Super Admin' } as any,
          existingMemory: scenesMap[sceneId],
        }),
      fixedNow
    );

    expect(working).not.toBeNull();
    expect(working?.sceneId).toBe('part-2-scene-3');
    expect(working?.sceneTitle).toBe('Crossroads and Choices');
    expect(working?.statusLabel).toBe('✍️ Draft');
    expect(working?.editedLabel).toBe('Edited today, 12:21');
    expect(working?.resumeAct).toBe(2);
    expect(working?.resumeActLabel).toBe('Act II: Weave');
  });

  it('2. Renders UK timestamps across (i) Fireside Chapter Sheet + pinned card, (ii) active scene card header, and (iii) /studio PromptCard', () => {
    const now = Date.now();
    const memCrossroads: any = {
      id: 'doc_crossroads_3',
      sceneId: 'part-2-scene-3',
      prose: 'When I was in school, my early childhood education was a bliss.',
      status: 'draft',
      updatedAt: now,
    };

    const onResumeSpy = vi.fn();
    const workingInfo = resolveCurrentlyWorkingScene(
      { 'part-2-scene-3': memCrossroads },
      (sid) =>
        evaluateSceneAccess({
          sceneId: sid,
          user: { role: 'Super Admin' } as any,
          existingMemory: sid === 'part-2-scene-3' ? memCrossroads : undefined,
        }),
      now
    );

    // (i) Fireside Chapter Sheet pinned hero card + scene row
    const { unmount: unmountSheet } = render(
      <FiresideChapterSheet
        open={true}
        onOpenChange={vi.fn()}
        activeSceneId="part-1-scene-1"
        activeLanguage="en"
        wovenCount={6}
        totalScenes={30}
        wovenPercent={20}
        premieredCount={1}
        getSceneMemory={(sid) => (sid === 'part-2-scene-3' ? memCrossroads : undefined)}
        rawScenesMap={{ 'part-2-scene-3': memCrossroads }}
        currentlyWorkingScene={workingInfo}
        onResumeWorkingScene={onResumeSpy}
        getSceneAccess={(sid) =>
          evaluateSceneAccess({
            sceneId: sid,
            user: { role: 'Super Admin' } as any,
            existingMemory: sid === 'part-2-scene-3' ? memCrossroads : undefined,
          })
        }
        onSelectScene={vi.fn()}
        onOpenUpgradeSheet={vi.fn()}
      />
    );

    const pinnedCard = screen.getByTestId('HS_FIRESIDE_CURRENTLY_WORKING_CARD');
    expect(pinnedCard).toHaveTextContent('Last Worked On');
    expect(pinnedCard).toHaveTextContent('Crossroads and Choices');
    expect(pinnedCard).toHaveTextContent('Draft');
    expect(pinnedCard).toHaveTextContent('Edited today,');
    expect(screen.getByTestId('HS_FIRESIDE_SCENE_EDITED_part-2-scene-3')).toHaveTextContent(
      'Edited today,'
    );
    fireEvent.click(pinnedCard);
    expect(onResumeSpy).toHaveBeenCalledWith('part-2-scene-3', 1);
    unmountSheet();

    // (ii) Active scene card header sub-line in SingleCardPromptCarousel
    const { unmount: unmountCarousel } = render(
      <SingleCardPromptCarousel
        activePromptId="part-2-scene-3"
        fireside2MobileMode={true}
        activeSceneMemory={memCrossroads}
        rawSceneMemory={memCrossroads}
        getSceneMemory={(sid) => (sid === 'part-2-scene-3' ? memCrossroads : undefined)}
      />
    );
    const headerTimestamp = screen.getByTestId('carousel-card-edited-timestamp');
    expect(headerTimestamp).toHaveTextContent('Draft');
    expect(headerTimestamp).toHaveTextContent('Edited today,');
    unmountCarousel();

    // (iii) Desktop Soundstage /studio PromptCard
    const { unmount: unmountPromptCard } = render(
      <PromptCard
        promptId="p6"
        memoryId="doc_crossroads_3"
        promptText="Crossroads and Choices"
        storyScript="Turning points."
        isCompleted={true}
        hasRecordedMedia={false}
        isFlaggedForReuse={false}
        onStartChapter={vi.fn()}
        onToggleFlagPrompt={vi.fn()}
        canAccess={true}
        lastEditedLabel="Edited today, 12:21"
        activityStatusLabel="✍️ Draft"
        isCurrentlyWorking={true}
      />
    );
    expect(screen.getByTestId('prompt-card-working-badge-p6')).toHaveTextContent('Last Worked On');
    expect(screen.getByTestId('prompt-card-activity-status-p6')).toHaveTextContent('Draft');
    expect(screen.getByTestId('prompt-card-edited-label-p6')).toHaveTextContent(
      'Edited today, 12:21'
    );
    unmountPromptCard();
  });

  it('3 & 4. Enforces workspace back-arrow isolation in FiresideMobileTopBar and deterministic /studio routing in ProductionDeckContainer', () => {
    const onBackSpy = vi.fn();
    const { unmount } = render(
      <FiresideMobileTopBar
        partRoman="Part II"
        sceneNumberInPart={3}
        totalScenesInPart={4}
        activeLanguage="en"
        isHybrid={false}
        onBack={onBackSpy}
        onOpenChapterSheet={vi.fn()}
        onOpenLangSheet={vi.fn()}
        onOpenMenuSheet={vi.fn()}
      />
    );

    const mobileBackBtn = screen.getByTestId('HS_FIRESIDE_MOBILE_BACK_BTN');
    expect(mobileBackBtn.tagName).toBe('BUTTON');
    expect(mobileBackBtn).not.toHaveAttribute('href');
    fireEvent.click(mobileBackBtn);
    expect(onBackSpy).toHaveBeenCalledTimes(1);
    unmount();

    const containerSrc = fs
      .readFileSync('src/components/studio/ProductionDeckContainer.tsx', 'utf8')
      .replace(/\r\n/g, '\n');
    const codeWithoutComments = containerSrc.replace(/\/\/.*$/gm, '');
    expect(codeWithoutComments).not.toContain('router.back()');
    expect(containerSrc).toContain("const handleClose = () => {\n    router.push('/studio');\n  };");
  });

  it('5. Isolates Act III recorder out of Act I/II and presents soft choice when tapping Act III directly from Act I before weaving', () => {
    const clientSrc = fs.readFileSync('src/app/studio/fireside/FiresideStudioClient.tsx', 'utf8');
    expect(clientSrc).not.toContain('{!isCompleted && !isInlineAct3Active && recorderStudioBlock}');

    const onSelectStageSpy = vi.fn();
    const rawMem: any = {
      id: 'doc_unwoven_1',
      sceneId: 'part-2-scene-3',
      prose: 'When I was in school, my early childhood education was a bliss.',
      productionStage: 1,
      takes: [],
    };

    render(
      <SingleCardPromptCarousel
        activePromptId="part-2-scene-3"
        fireside2MobileMode={true}
        activeSceneMemory={rawMem}
        getSceneMemory={() => rawMem}
        onSelectActStage={onSelectStageSpy}
      />
    );

    // Tapping Act III directly from Act I on an un-woven draft shows the soft choice banner
    fireEvent.click(screen.getByTestId('HS_FIRESIDE_ACT_TAB_3'));
    expect(screen.getByTestId('HS_FIRESIDE_ACT2_SOFT_CHOICE_BANNER')).toBeInTheDocument();
    expect(screen.getByTestId('HS_FIRESIDE_ACT_TAB_1')).toHaveAttribute('aria-pressed', 'true');

    // Recommended choice routes cleanly to Act II: Weave
    fireEvent.click(screen.getByTestId('HS_FIRESIDE_SOFT_GATE_GO_ACT2_BTN'));
    expect(screen.queryByTestId('HS_FIRESIDE_ACT2_SOFT_CHOICE_BANNER')).not.toBeInTheDocument();
    expect(screen.getByTestId('HS_FIRESIDE_ACT_TAB_2')).toHaveAttribute('aria-pressed', 'true');
    expect(onSelectStageSpy).toHaveBeenLastCalledWith(2);

    // Return to Act I, tap Act III again, and confirm "Proceed with Raw Draft ->"
    fireEvent.click(screen.getByTestId('HS_FIRESIDE_ACT_TAB_1'));
    fireEvent.click(screen.getByTestId('HS_FIRESIDE_ACT_TAB_3'));
    fireEvent.click(screen.getByTestId('HS_FIRESIDE_SOFT_GATE_PROCEED_RAW_BTN'));
    expect(screen.getByTestId('HS_FIRESIDE_ACT_TAB_3')).toHaveAttribute('aria-pressed', 'true');
    expect(onSelectStageSpy).toHaveBeenLastCalledWith(3);
  });

  it('6. Restricts Master Reel Protected strictly to scenes with a genuine recorded reel (hasCompletedReel)', () => {
    const clientSrc = fs
      .readFileSync('src/app/studio/fireside/FiresideStudioClient.tsx', 'utf8')
      .replace(/\r\n/g, '\n');
    expect(clientSrc).toContain(
      'const isActiveMasterProtected = Boolean(\n    hasCompletedReel && isSceneMasterProtected(activeSceneMemory)\n  );'
    );

    // Text-only desktop_locked draft ("Crossroads and Choices") -> hasCompletedReel is false -> NOT master-protected!
    const textOnlyDesktopDraft: any = {
      id: 'doc_crossroads_3',
      sceneId: 'part-2-scene-3',
      prose: 'Written draft without any audio or video reel.',
      editingAuthority: 'desktop_locked',
      takes: [],
      videoUrl: null,
      audioUrl: null,
    };
    expect(isSceneCompleted(textOnlyDesktopDraft)).toBe(false);
    expect(
      Boolean(isSceneCompleted(textOnlyDesktopDraft) && isSceneMasterProtected(textOnlyDesktopDraft))
    ).toBe(false);

    // Recorded desktop master reel -> hasCompletedReel is true -> master-protected!
    const recordedDesktopMaster: any = {
      ...textOnlyDesktopDraft,
      videoUrl: 'https://storage.googleapis.com/test/master.webm',
      takes: [
        {
          id: 't1',
          takeNumber: 1,
          source: 'soundstage_desktop',
          mediaMode: 'video',
          label: 'Master',
          isPreferred: true,
          mediaUrl: 'https://storage.googleapis.com/test/master.webm',
          durationSeconds: 48,
          createdAt: '2026-11-29T12:00:00Z',
        },
      ],
    };
    expect(isSceneCompleted(recordedDesktopMaster)).toBe(true);
    expect(
      Boolean(
        isSceneCompleted(recordedDesktopMaster) && isSceneMasterProtected(recordedDesktopMaster)
      )
    ).toBe(true);
  });
});
