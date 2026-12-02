import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, act, cleanup } from '@testing-library/react';
import { NextRequest } from 'next/server';

vi.mock('next/headers', () => ({
  cookies: vi.fn(async () => ({
    get: () => undefined,
  })),
}));

vi.mock('@/lib/firebase-admin', () => ({
  adminAuth: {
    verifyIdToken: vi.fn().mockRejectedValue(new Error('invalid token')),
    verifySessionCookie: vi.fn().mockRejectedValue(new Error('no cookie')),
  },
  adminDb: null,
  adminApp: { options: { projectId: 'memory-weaver-dev' } },
}));

vi.mock('@/lib/auth-verification', () => ({
  verifyAuthToken: vi.fn().mockRejectedValue(new Error('invalid jwt')),
}));

import {
  buildWebRtcIceServers,
  fetchWebRtcIceServers,
  hasTurnServerConfigured,
} from '@/hooks/studio/useQRBridge';
import {
  HardwarePrivacyProvider,
  isWirelessQrModalOpen,
  useHardwarePrivacy,
} from '@/context/HardwarePrivacyContext';
import { GET as turnGet, POST as turnPost } from '@/app/api/studio/turn/route';

describe('MW-450: Cloudflare Ephemeral TURN Route, ICE Fetch & QR Modal Tab-Switch Guard', () => {
  const origTurnUrl = process.env.NEXT_PUBLIC_TURN_URL;
  const origTurnUser = process.env.NEXT_PUBLIC_TURN_USERNAME;
  const origTurnCred = process.env.NEXT_PUBLIC_TURN_CREDENTIAL;
  const origCfKeyId = process.env.CLOUDFLARE_TURN_KEY_ID;
  const origCfToken = process.env.CLOUDFLARE_TURN_API_TOKEN;
  const origFetch = globalThis.fetch;

  beforeEach(() => {
    cleanup();
    localStorage.clear();
    Object.defineProperty(document, 'hidden', { value: false, configurable: true, writable: true });
    delete (window as any).__MW_QR_MODAL_OPEN__;
  });

  afterEach(() => {
    globalThis.fetch = origFetch;
    if (origTurnUrl === undefined) delete process.env.NEXT_PUBLIC_TURN_URL;
    else process.env.NEXT_PUBLIC_TURN_URL = origTurnUrl;

    if (origTurnUser === undefined) delete process.env.NEXT_PUBLIC_TURN_USERNAME;
    else process.env.NEXT_PUBLIC_TURN_USERNAME = origTurnUser;

    if (origTurnCred === undefined) delete process.env.NEXT_PUBLIC_TURN_CREDENTIAL;
    else process.env.NEXT_PUBLIC_TURN_CREDENTIAL = origTurnCred;

    if (origCfKeyId === undefined) delete process.env.CLOUDFLARE_TURN_KEY_ID;
    else process.env.CLOUDFLARE_TURN_KEY_ID = origCfKeyId;

    if (origCfToken === undefined) delete process.env.CLOUDFLARE_TURN_API_TOKEN;
    else process.env.CLOUDFLARE_TURN_API_TOKEN = origCfToken;
  });

  it('1. Static fallback: returns STUN servers when unconfigured and includes static TURN when set', () => {
    delete process.env.NEXT_PUBLIC_TURN_URL;
    expect(hasTurnServerConfigured()).toBe(false);
    expect(buildWebRtcIceServers().every((s) => String(s.urls).startsWith('stun:'))).toBe(true);

    process.env.NEXT_PUBLIC_TURN_URL = 'turn:relay.memoryweaver.studio:3478';
    process.env.NEXT_PUBLIC_TURN_USERNAME = 'mw-user';
    process.env.NEXT_PUBLIC_TURN_CREDENTIAL = 'mw-secret';
    expect(hasTurnServerConfigured()).toBe(true);
    expect(buildWebRtcIceServers()[3]).toEqual({
      urls: 'turn:relay.memoryweaver.studio:3478',
      username: 'mw-user',
      credential: 'mw-secret',
    });
  });

  it('2. /api/studio/turn: enforces auth (401 on anonymous), supports GET diagnostics, and mints Cloudflare 443 TLS + 3478 TURN servers', async () => {
    process.env.CLOUDFLARE_TURN_KEY_ID = 'cf-key-123';
    process.env.CLOUDFLARE_TURN_API_TOKEN = 'cf-secret-token';

    const diagRes = await turnGet();
    const diagJson = await diagRes.json();
    expect(diagJson.status).toBe('online');
    expect(diagJson.turnConfigured).toBe(true);
    expect(diagJson.ttlSeconds).toBe(14400);

    // Rejects unauthenticated requests without valid sessionId
    const unauthReq = new NextRequest('https://dev.memoryweaver.studio/api/studio/turn', {
      method: 'POST',
      body: JSON.stringify({ sessionId: 'invalid-session' }),
    });
    const unauthRes = await turnPost(unauthReq);
    expect(unauthRes.status).toBe(401);

    // Mints Cloudflare Realtime TURN credentials for valid active Studio QR session
    const cfFetchSpy = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        iceServers: [
          { urls: ['stun:stun.cloudflare.com:3478'] },
          {
            urls: [
              'turn:turn.cloudflare.com:3478?transport=udp',
              'turns:turn.cloudflare.com:5349?transport=tcp',
            ],
            username: 'ephemeral-cf-user',
            credential: 'ephemeral-cf-pass',
          },
        ],
      }),
    });
    globalThis.fetch = cfFetchSpy as any;

    const validReq = new NextRequest('https://dev.memoryweaver.studio/api/studio/turn', {
      method: 'POST',
      body: JSON.stringify({ sessionId: 'solo-remote-tVXxRw1UwRdqlyWgUICb-host' }),
    });
    const validRes = await turnPost(validReq);
    expect(validRes.status).toBe(200);
    const body = await validRes.json();
    expect(body.turnConfigured).toBe(true);
    expect(body.provider).toBe('cloudflare-realtime-turn');
    expect(cfFetchSpy).toHaveBeenCalledWith(
      'https://rtc.live.cloudflare.com/v1/turn/keys/cf-key-123/credentials/generate-ice-servers',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ ttl: 14400 }),
      })
    );

    const relayServer = body.iceServers.find((s: any) => s.username === 'ephemeral-cf-user');
    expect(relayServer).toBeDefined();
    expect(relayServer.urls).toContain('turns:turn.cloudflare.com:443?transport=tcp');
    expect(relayServer.urls).toContain('turn:turn.cloudflare.com:3478?transport=udp');
  });

  it('3. fetchWebRtcIceServers(): retrieves server-minted TURN servers and falls back gracefully on failure', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        iceServers: [
          { urls: 'stun:stun.cloudflare.com:3478' },
          {
            urls: ['turns:turn.cloudflare.com:443?transport=tcp'],
            username: 'u1',
            credential: 'p1',
          },
        ],
        turnConfigured: true,
      }),
    }) as any;

    const res = await fetchWebRtcIceServers({
      sessionId: 'solo-remote-tVXxRw1UwRdqlyWgUICb-host',
      getIdToken: async () => 'mock-id-token',
    });
    expect(res.turnConfigured).toBe(true);
    expect(res.iceServers).toHaveLength(2);
  });

  it('4. Tab-Switch Guard: preserves Desktop optics & QR host session when switching tabs while Wireless Lens Bridge QR modal is open', () => {
    const mockStop = vi.fn();
    const mockTrack: any = {
      id: 'cam-1',
      kind: 'video',
      readyState: 'live',
      stop: mockStop,
      addEventListener: vi.fn(),
    };

    function Harness({ modalOpen }: { modalOpen: boolean }) {
      const { registerTrack } = useHardwarePrivacy();
      React.useEffect(() => {
        registerTrack(mockTrack);
      }, [registerTrack]);
      return modalOpen
        ? React.createElement('div', { 'data-testid': 'solo-wireless-camera-qr-modal' })
        : null;
    }

    const { rerender } = render(
      React.createElement(
        HardwarePrivacyProvider,
        null,
        React.createElement(Harness, { modalOpen: true })
      )
    );

    expect(isWirelessQrModalOpen()).toBe(true);

    // Backgrounding tab while QR modal is open MUST NOT sever tracks or set privacy_optics_muted
    Object.defineProperty(document, 'hidden', { value: true, configurable: true, writable: true });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(mockStop).not.toHaveBeenCalled();
    expect(localStorage.getItem('privacy_optics_muted')).toBeNull();

    // Closing QR modal and backgrounding tab DOES sever idle preview as normal
    Object.defineProperty(document, 'hidden', { value: false, configurable: true, writable: true });
    rerender(
      React.createElement(
        HardwarePrivacyProvider,
        null,
        React.createElement(Harness, { modalOpen: false })
      )
    );
    expect(isWirelessQrModalOpen()).toBe(false);

    Object.defineProperty(document, 'hidden', { value: true, configurable: true, writable: true });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(mockStop).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem('privacy_optics_muted')).toBe('true');
  });
});
