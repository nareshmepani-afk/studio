import { describe, it, expect, afterEach } from 'vitest';
import { buildWebRtcIceServers, hasTurnServerConfigured } from '@/hooks/studio/useQRBridge';

describe('MW-450: WebRTC ICE & TURN server configuration', () => {
  const origTurnUrl = process.env.NEXT_PUBLIC_TURN_URL;
  const origTurnUser = process.env.NEXT_PUBLIC_TURN_USERNAME;
  const origTurnCred = process.env.NEXT_PUBLIC_TURN_CREDENTIAL;

  afterEach(() => {
    if (origTurnUrl === undefined) delete process.env.NEXT_PUBLIC_TURN_URL;
    else process.env.NEXT_PUBLIC_TURN_URL = origTurnUrl;

    if (origTurnUser === undefined) delete process.env.NEXT_PUBLIC_TURN_USERNAME;
    else process.env.NEXT_PUBLIC_TURN_USERNAME = origTurnUser;

    if (origTurnCred === undefined) delete process.env.NEXT_PUBLIC_TURN_CREDENTIAL;
    else process.env.NEXT_PUBLIC_TURN_CREDENTIAL = origTurnCred;
  });

  it('returns STUN servers only and reports TURN unconfigured when NEXT_PUBLIC_TURN_URL is unset', () => {
    delete process.env.NEXT_PUBLIC_TURN_URL;
    expect(hasTurnServerConfigured()).toBe(false);
    const servers = buildWebRtcIceServers();
    expect(servers.length).toBe(3);
    expect(servers.every((s) => String(s.urls).startsWith('stun:'))).toBe(true);
  });

  it('appends TURN server with optional credentials when NEXT_PUBLIC_TURN_URL is configured', () => {
    process.env.NEXT_PUBLIC_TURN_URL = 'turn:relay.memoryweaver.studio:3478';
    process.env.NEXT_PUBLIC_TURN_USERNAME = 'mw-user';
    process.env.NEXT_PUBLIC_TURN_CREDENTIAL = 'mw-secret';

    expect(hasTurnServerConfigured()).toBe(true);
    const servers = buildWebRtcIceServers();
    expect(servers.length).toBe(4);
    expect(servers[3]).toEqual({
      urls: 'turn:relay.memoryweaver.studio:3478',
      username: 'mw-user',
      credential: 'mw-secret',
    });
  });
});
