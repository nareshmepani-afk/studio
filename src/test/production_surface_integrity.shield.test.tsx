import React from 'react';
import fs from 'node:fs';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/studio/production/tVXxRw1UwRdqlyWgUICb',
}));

vi.mock('sonner', () => ({
  toast: {
    info: vi.fn(),
    success: vi.fn(),
    warning: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock('@/hooks/studio/useAudioFeedback', () => ({
  useAudioFeedback: () => ({
    playClick: vi.fn(),
    playSuccess: vi.fn(),
    playHover: vi.fn(),
  }),
}));

vi.mock('@/components/studio/TechScoutPortal', () => ({
  TechScoutPortal: () => <div data-testid="mock-tech-scout-portal" />,
}));

vi.mock('@/components/studio/OpticsPrivacyShield', () => ({
  OpticsPrivacyShield: () => <div data-testid="mock-optics-privacy-shield" />,
}));

vi.mock('@/components/feedback/ReportIssueTrigger', () => ({
  ReportIssueTrigger: () => <button type="button">Report Issue</button>,
}));

import { toast } from 'sonner';
import { StudioProvider } from '@/hooks/studio/useStudioState';
import { StudioLobby } from '@/components/studio/StudioLobby';
import { ProductionControlBar } from '@/components/studio/ProductionControlBar';
import { FiresideChapterSheet } from '@/components/fireside/FiresideMobileSheets';
import { evaluateSceneAccess } from '@/lib/curriculum/entitlements';
import {
  resolveCurrentlyWorkingScene,
  resolveSceneActivityStatusLabel,
  resolveSceneCompactStatusBadge,
} from '@/utils/sceneActivityFormatter';

describe('MW-448: Production Surface Integrity & Option (a) V1 Remote Safeguard Shield', () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('1. Keeps SoloStage authoritative across Acts I–V in ProductionDeck and keeps CollaborativeStage untouched', () => {
    const deckSrc = fs
      .readFileSync('src/components/studio/ProductionDeck.tsx', 'utf8')
      .replace(/\r\n/g, '\n');

    // ProductionDeck must never mount CollaborativeStage or switch activeRoom away from solo
    expect(deckSrc).not.toContain('<CollaborativeStage');
    expect(deckSrc).toContain('wirelessCameraModalRequest={wirelessCameraModalRequest}');
    expect(deckSrc).toContain('onOpenWirelessCamera={handleOpenWirelessCamera}');

    // RemoteControlDialog passive defence: zero hardcoded :3000 on non-localhost origins + safe query separator
    const dialogSrc = fs
      .readFileSync('src/components/studio/RemoteControlDialog.tsx', 'utf8')
      .replace(/\r\n/g, '\n');
    expect(dialogSrc).toContain("const separator = remoteUrl.includes('?') ? '&' : '?';");
    expect(dialogSrc).not.toContain('`${window.location.protocol}//${window.location.hostname}:3000`');

    // CollaborativeStage.tsx has zero pre-hold experimental draft testids
    const collabSrc = fs.readFileSync('src/components/studio/CollaborativeStage.tsx', 'utf8');
    expect(collabSrc).not.toContain('collaborative-stage-scroll-root');
    expect(collabSrc).not.toContain('act3-phone-remote-stage');

    // SoloStage mounts canonical top-level Wireless Lens Bridge modal and never ejects to collaborative/guest rooms from its tip card
    const soloSrc = fs.readFileSync('src/components/studio/SoloStage.tsx', 'utf8');
    expect(soloSrc).toContain('data-testid="solo-wireless-camera-qr-modal"');
    expect(soloSrc).toContain('data-testid="HS_SOLO_OPEN_PHONE_QR_BTN"');
    expect(soloSrc).not.toContain("onSelectRoom?.('collaborative')");
    expect(soloSrc).not.toContain("onSelectRoom?.('guest')");
  });

  it('2. Badges Collab Suite & Director Chair as Coming in V1.2 (non-trapping) in StudioLobby while confirming Solo Booth cleanly', () => {
    const onConfirmSpy = vi.fn();
    render(
      <StudioProvider>
        <StudioLobby onConfirm={onConfirmSpy} />
      </StudioProvider>
    );

    expect(screen.getByTestId('lobby-collab-v12-badge')).toHaveTextContent('Coming in V1.2');
    expect(screen.getByTestId('lobby-director-v12-badge')).toHaveTextContent('Coming in V1.2');

    // Clicking Collab Suite or Director Chair shows informative V1.2 toast and NEVER traps user outside Solo Booth
    fireEvent.click(screen.getByTestId('lobby-station-collab'));
    expect(onConfirmSpy).not.toHaveBeenCalled();
    expect(toast.info).toHaveBeenCalledWith(
      'Collab Suite · Coming in V1.2',
      expect.any(Object)
    );

    fireEvent.click(screen.getByTestId('lobby-station-director'));
    expect(onConfirmSpy).not.toHaveBeenCalled();
    expect(toast.info).toHaveBeenCalledWith(
      'Remote Director · Coming in V1.2',
      expect.any(Object)
    );

    // Primary Step into Solo Booth confirms 'solo'
    fireEvent.click(screen.getByRole('button', { name: /Step into Solo Booth/i }));
    expect(onConfirmSpy).toHaveBeenCalledWith('solo');
  });

  it('3. Routes Act III Phone Camera pill to SoloStage QR modal callback and keeps Remote Director non-trapping in ProductionControlBar', () => {
    const onSelectRoomSpy = vi.fn();
    const onOpenWirelessCameraSpy = vi.fn();

    const { container } = render(
      <StudioProvider initialState={{ currentStage: 2 }}>
        <ProductionControlBar
          currentStage={2}
          isComplete={false}
          onNext={vi.fn()}
          onPrev={vi.fn()}
          activeRoom="solo"
          onSelectRoom={onSelectRoomSpy}
          onOpenWirelessCamera={onOpenWirelessCameraSpy}
          isLobbyConfirmed={true}
        />
      </StudioProvider>
    );

    const soloBtn = container.querySelector('[data-hotspot-id="HS_STAGE_CONTROL_MODE_SOLO_BTN"]')!;
    const phoneQrBtn = container.querySelector('[data-hotspot-id="HS_STAGE_CONTROL_MODE_COLLAB_BTN"]')!;
    const guestDirBtn = container.querySelector('[data-hotspot-id="HS_STAGE_CONTROL_MODE_GUEST_DIR_BTN"]')!;

    expect(soloBtn).toBeTruthy();
    expect(phoneQrBtn).toHaveTextContent(/Phone Camera \(QR\)/i);
    expect(guestDirBtn).toHaveTextContent(/Coming in V1\.2/i);

    // Clicking Phone Camera (QR) opens SoloStage's signed-off wireless QR modal without switching rooms
    fireEvent.click(phoneQrBtn);
    expect(onOpenWirelessCameraSpy).toHaveBeenCalledTimes(1);
    expect(onSelectRoomSpy).not.toHaveBeenCalledWith('collaborative');

    // Clicking Remote Director triggers V1.2 notice and never switches activeRoom to 'guest'
    fireEvent.click(guestDirBtn);
    expect(onSelectRoomSpy).not.toHaveBeenCalledWith('guest');
    expect(toast.info).toHaveBeenCalledWith(
      'Remote Director · Coming in V1.2',
      expect.any(Object)
    );
  });

  it('4. Enforces pure chronological Last Worked On order, 4 status badges, cold-load cloud hydration gate, and Next to Tell link when In Cinema', () => {
    const fixedNow = new Date(2026, 10, 30, 15, 0, 0).getTime();
    const earlierToday = new Date(2026, 10, 30, 12, 21, 0).getTime();

    // Verify all 4 status badge states
    expect(resolveSceneActivityStatusLabel({ prose: 'Raw script', status: 'draft' })).toBe('✍️ Draft');
    expect(
      resolveSceneActivityStatusLabel({
        prose: 'Woven script',
        activeVision: 'the_memory_weave',
        productionStage: 2,
      })
    ).toBe('✨ Woven');
    expect(
      resolveSceneActivityStatusLabel({
        prose: 'Recorded script',
        videoUrl: 'https://storage.googleapis.com/test/reel.webm',
        takes: [
          {
            id: 't1',
            takeNumber: 1,
            source: 'fireside_mobile',
            mediaMode: 'video',
            label: 'Take 1',
            isPreferred: true,
            mediaUrl: 'https://storage.googleapis.com/test/reel.webm',
            durationSeconds: 45,
            createdAt: '2026-11-30T14:00:00Z',
          },
        ],
      })
    ).toBe('🎬 Recorded');
    expect(resolveSceneActivityStatusLabel({ prose: 'Published', status: 'published' })).toBe(
      '🚀 In Cinema'
    );
    expect(resolveSceneCompactStatusBadge({ prose: 'Draft', status: 'draft' })).toBe('DRAFT');
    expect(
      resolveSceneCompactStatusBadge({ prose: 'Woven', activeVision: 'poetic', productionStage: 2 })
    ).toBe('WOVEN');

    // When most recently edited scene IS In Cinema, pure chronological order still surfaces it first AND provides nextToTellScene
    const scenesMap: Record<string, any> = {
      'part-1-scene-1': {
        id: 'doc_pub_1',
        sceneId: 'part-1-scene-1',
        prose: 'Premiered childhood memory.',
        status: 'published',
        updatedAt: fixedNow,
      },
      'part-2-scene-3': {
        id: 'doc_draft_3',
        sceneId: 'part-2-scene-3',
        prose: 'Crossroads draft.',
        status: 'draft',
        updatedAt: earlierToday,
      },
    };

    const working = resolveCurrentlyWorkingScene(
      scenesMap,
      (sid) =>
        evaluateSceneAccess({
          sceneId: sid,
          user: { role: 'Super Admin' } as any,
          existingMemory: scenesMap[sid],
        }),
      fixedNow
    );

    expect(working?.sceneId).toBe('part-1-scene-1');
    expect(working?.statusLabel).toBe('🚀 In Cinema');
    expect(working?.isUnfinished).toBe(false);
    expect(working?.nextToTellScene?.sceneId).toBe('part-1-scene-2');

    const onSelectSceneSpy = vi.fn();
    render(
      <FiresideChapterSheet
        open={true}
        onOpenChange={vi.fn()}
        activeSceneId="part-1-scene-1"
        activeLanguage="en"
        wovenCount={1}
        totalScenes={30}
        wovenPercent={3}
        premieredCount={1}
        getSceneMemory={(sid) => scenesMap[sid]}
        rawScenesMap={scenesMap}
        currentlyWorkingScene={working}
        getSceneAccess={(sid) =>
          evaluateSceneAccess({
            sceneId: sid,
            user: { role: 'Super Admin' } as any,
            existingMemory: scenesMap[sid],
          })
        }
        onSelectScene={onSelectSceneSpy}
        onOpenUpgradeSheet={vi.fn()}
      />
    );

    const nextLink = screen.getByTestId('HS_FIRESIDE_NEXT_TO_TELL_LINK');
    expect(nextLink).toHaveTextContent('Next to Tell:');
    expect(nextLink).toHaveTextContent('The House I Grew Up In');
    fireEvent.click(nextLink);
    expect(onSelectSceneSpy).toHaveBeenCalledWith('part-1-scene-2');

    // Verify cold-load cloud hydration gate exists in FiresideStudioClient.tsx
    const firesideClientSrc = fs.readFileSync(
      'src/app/studio/fireside/FiresideStudioClient.tsx',
      'utf8'
    );
    expect(firesideClientSrc).toContain('(requiresCloudVaultHydration && hydratedCloudUid !== user?.uid)');

    // Verify Gap A dry-run safeguard: new registration seeds directorPassStatus: 'free_host_pass_active' so Part I Act III never blocks invited testers
    const useAuthSrc = fs.readFileSync('src/hooks/useAuth.tsx', 'utf8');
    expect(useAuthSrc).toContain("directorPassStatus: 'free_host_pass_active'");
  });
});
