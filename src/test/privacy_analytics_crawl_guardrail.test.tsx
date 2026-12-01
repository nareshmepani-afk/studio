import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { NextRequest } from 'next/server';
import {
  sanitizeTelemetryPayload,
  sanitizeAnalyticsPath,
  resolveMetricForPathname,
  resolveMetricForActionTag,
} from '@/lib/telemetry/privacySafeAnalytics';
import robots from '@/app/robots';
import { shouldApplyNoIndexHeader } from '@/middleware';
import { AdminPulseSummaryStrip } from '@/components/admin/AdminPulseSummaryStrip';

let mockAuthorized = true;
const mockPrelaunchDocs: Array<{ id: string; data: () => Record<string, any> }> = [];
const mockVoucherDocs: Array<{ id: string; data: () => Record<string, any> }> = [];
const mockBugDocs: Array<{ id: string; data: () => Record<string, any> }> = [];
const mockLogDocs: Array<{ id: string; data: () => Record<string, any> }> = [];
const mockDailyDocs = new Map<string, Record<string, any>>();

vi.mock('@/lib/session', () => ({
  requireAdminSession: async () =>
    mockAuthorized
      ? { authorized: true, email: 'admin@gmail.com', uid: 'admin_1' }
      : { authorized: false, error: 'Unauthorized', status: 401 },
}));

vi.mock('@/lib/prelaunch', () => ({
  PRELAUNCH_LIST_COLLECTION: 'prelaunch_list',
  getPrelaunchMode: async () => ({ mode: 'RESTRICTED' }),
}));

vi.mock('@/lib/firebaseAdmin', () => ({
  adminDb: {
    collection: (name: string) => {
      if (name === 'prelaunch_list') {
        return { limit: () => ({ get: async () => ({ docs: mockPrelaunchDocs }) }) };
      }
      if (name === 'gift_vouchers') {
        return { limit: () => ({ get: async () => ({ docs: mockVoucherDocs }) }) };
      }
      if (name === 'bug_reports') {
        return { limit: () => ({ get: async () => ({ docs: mockBugDocs }) }) };
      }
      if (name === 'system_logs') {
        return {
          orderBy: () => ({ limit: () => ({ get: async () => ({ docs: mockLogDocs }) }) }),
        };
      }
      if (name === 'analytics_daily') {
        return {
          doc: (key: string) => ({
            get: async () => ({
              exists: mockDailyDocs.has(key),
              data: () => mockDailyDocs.get(key),
            }),
          }),
        };
      }
      return { limit: () => ({ get: async () => ({ docs: [] }) }) };
    },
  },
}));

describe('Light Privacy-Safe Analytics, /admin Pulse Summary & AI-Search Crawl Guardrail', () => {
  const originalProjectEnv = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const originalSaEnv = process.env.SERVICE_ACCOUNT_JSON;

  beforeEach(() => {
    mockAuthorized = true;
    mockPrelaunchDocs.length = 0;
    mockVoucherDocs.length = 0;
    mockBugDocs.length = 0;
    mockLogDocs.length = 0;
    mockDailyDocs.clear();
  });

  afterEach(() => {
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = originalProjectEnv;
    process.env.SERVICE_ACCOUNT_JSON = originalSaEnv;
    vi.restoreAllMocks();
  });

  it('1. Privacy Shield: strips private memoir prose, media URLs, emails, and voucher codes from telemetry payloads and paths', () => {
    const dirtyPayload = {
      metricKey: 'studio_weave_completed',
      prose: 'Secret childhood story in Nairobi that must never enter analytics',
      description: 'Private description',
      originalHook: 'Private hook',
      cleanScript: 'Private woven script',
      audioUrl: 'https://firebasestorage.googleapis.com/secret-voice.webm',
      videoUrl: 'https://firebasestorage.googleapis.com/secret-video.mp4',
      localBlob: 'blob:https://memoryweaver.studio/1234',
      email: 'storyteller@family.org',
      voucherCode: 'MW-VAULT-ABCD-1234',
      routeNote: 'Opened by storyteller@family.org with code MW-VAULT-ABCD-1234',
      visionsCount: 5,
    };

    const scrubbed = sanitizeTelemetryPayload(dirtyPayload);
    expect(scrubbed.prose).toBeUndefined();
    expect(scrubbed.description).toBeUndefined();
    expect(scrubbed.originalHook).toBeUndefined();
    expect(scrubbed.cleanScript).toBeUndefined();
    expect(scrubbed.audioUrl).toBeUndefined();
    expect(scrubbed.videoUrl).toBeUndefined();
    expect(scrubbed.localBlob).toBeUndefined();
    expect(scrubbed.email).toBeUndefined();
    expect(scrubbed.voucherCode).toBeUndefined();
    expect(scrubbed.visionsCount).toBe(5);
    expect(scrubbed.routeNote).toBe('Opened by [redacted-email] with code MW-[REDACTED]');

    expect(sanitizeAnalyticsPath('/unboxing/MW-VAULT-9999-XXXX?from=email')).toBe('/unboxing/[code]');
    expect(sanitizeAnalyticsPath('/studio/production/tVXxRw1UwRdqlyWgUICb?act=1')).toBe('/studio/production/[id]');
    expect(sanitizeAnalyticsPath('/share/ey96djU6qR1BrDGnvZwp')).toBe('/share/[id]');

    expect(resolveMetricForPathname('/pricing')).toBe('public_pricing_view');
    expect(resolveMetricForPathname('/unboxing/MW-VAULT-9999')).toBe('tester_unboxing_view');
    expect(resolveMetricForActionTag('FIRESIDE_VIDEO_CAPTURED', 'INFO')).toBe('studio_take_recorded');
  });

  it('2. AI-Search & Crawl Guardrail: keeps public routes crawlable on Production while blocking /share, /unboxing, /studio, /admin, and all Staging routes', () => {
    delete process.env.SERVICE_ACCOUNT_JSON;
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = 'memory-weaver-8rk9t';

    const prodRobots = robots();
    const rulesArr = Array.isArray(prodRobots.rules) ? prodRobots.rules : [prodRobots.rules];
    const wildcard = rulesArr.find((r) => r.userAgent === '*');
    const oaiSearch = rulesArr.find((r) => r.userAgent === 'OAI-SearchBot');
    const perplexity = rulesArr.find((r) => r.userAgent === 'PerplexityBot');

    expect(wildcard).toBeDefined();
    expect(oaiSearch).toBeDefined();
    expect(perplexity).toBeDefined();
    expect(wildcard?.allow).toContain('/pricing');
    expect(wildcard?.allow).toContain('/how-it-works');
    expect(wildcard?.disallow).toContain('/unboxing');
    expect(wildcard?.disallow).toContain('/share');
    expect(wildcard?.disallow).toContain('/staging-lock');
    expect(wildcard?.disallow).toContain('/studio');
    expect(wildcard?.disallow).toContain('/admin');
    expect(prodRobots.sitemap).toBe('https://memoryweaver.studio/sitemap.xml');

    // Staging robots.txt blocks everything
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = 'memory-weaver-dev';
    const stagingRobots = robots();
    const stagingRules = Array.isArray(stagingRobots.rules)
      ? stagingRobots.rules[0]
      : stagingRobots.rules;
    expect(stagingRules.disallow).toBe('/');
    expect(stagingRobots.sitemap).toBeUndefined();

    // X-Robots-Tag header helper
    expect(shouldApplyNoIndexHeader('/', new URLSearchParams(), false)).toBe(false);
    expect(shouldApplyNoIndexHeader('/pricing', new URLSearchParams(), false)).toBe(false);
    expect(shouldApplyNoIndexHeader('/cinema', new URLSearchParams(), false)).toBe(false);
    expect(shouldApplyNoIndexHeader('/cinema', new URLSearchParams('id=abc'), false)).toBe(true);
    expect(shouldApplyNoIndexHeader('/unboxing/MW-VAULT-1234', new URLSearchParams(), false)).toBe(true);
    expect(shouldApplyNoIndexHeader('/share/abc', new URLSearchParams(), false)).toBe(true);
    expect(shouldApplyNoIndexHeader('/studio/fireside', new URLSearchParams(), false)).toBe(true);
    expect(shouldApplyNoIndexHeader('/admin', new URLSearchParams(), false)).toBe(true);
    expect(shouldApplyNoIndexHeader('/', new URLSearchParams(), true)).toBe(true);
  });

  it('3. /admin Summary Readout: enforces admin auth on /api/admin/summary and renders 4 clickable KPI cards in AdminPulseSummaryStrip', async () => {
    const { GET } = await import('@/app/api/admin/summary/route');

    mockAuthorized = false;
    const unauthRes = await GET();
    expect(unauthRes.status).toBe(401);

    mockAuthorized = true;
    mockPrelaunchDocs.push(
      { id: 't1', data: () => ({ isTester: true, status: 'TESTER' }) },
      { id: 't2', data: () => ({ isTester: true, status: 'TESTER' }) },
      { id: 'w1', data: () => ({ isTester: false, status: 'WAITLIST' }) }
    );
    mockVoucherDocs.push(
      { id: 'v1', data: () => ({ status: 'redeemed' }) },
      { id: 'v2', data: () => ({ status: 'unredeemed' }) },
      { id: 'v3', data: () => ({ status: 'unredeemed' }) }
    );
    mockBugDocs.push(
      { id: 'b1', data: () => ({ status: 'OPEN' }) },
      { id: 'b2', data: () => ({ status: 'FIXED_ON_DEV' }) }
    );

    const todayKey = new Date().toISOString().slice(0, 10);
    mockDailyDocs.set(todayKey, {
      counts: {
        public_home_view: 12,
        public_pricing_view: 5,
        public_cta_register_click: 4,
        studio_fireside_view: 6,
        studio_take_recorded: 2,
        client_runtime_error: 1,
      },
      buckets: {
        public: 21,
        studio: 8,
        error: 1,
      },
    });

    const okRes = await GET();
    expect(okRes.status).toBe(200);
    const body = await okRes.json();
    expect(body.success).toBe(true);
    expect(body.summary.testers).toEqual({
      mode: 'RESTRICTED',
      activeTesters: 2,
      waitlist: 1,
      totalList: 3,
    });
    expect(body.summary.vouchers).toEqual({
      total: 3,
      redeemed: 1,
      unredeemed: 2,
    });
    expect(body.summary.activity7d.publicViews).toBe(17);
    expect(body.summary.activity7d.funnelClicks).toBe(4);
    expect(body.summary.activity7d.studioMilestones).toBe(8);
    expect(body.summary.healthAndErrors.openBugs).toBe(1);
    expect(body.summary.healthAndErrors.readySignOffBugs).toBe(1);
    expect(body.summary.healthAndErrors.errors7d).toBe(1);

    // UI render & suite navigation check
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => body,
      })
    );

    const onNavSpy = vi.fn();
    render(<AdminPulseSummaryStrip isLiveProduction={false} onNavigateSuite={onNavSpy} />);

    await waitFor(() => {
      expect(screen.getByTestId('ADMIN_PULSE_CARD_TESTERS')).toBeInTheDocument();
    });

    expect(screen.getByTestId('ADMIN_PULSE_CARD_TESTERS').textContent).toContain('2 active');
    expect(screen.getByTestId('ADMIN_PULSE_CARD_VOUCHERS').textContent).toContain('1 claimed');
    expect(screen.getByTestId('ADMIN_PULSE_CARD_ACTIVITY').textContent).toContain('17 public');
    expect(screen.getByTestId('ADMIN_PULSE_CARD_ERRORS').textContent).toContain('1 sign-off');

    fireEvent.click(screen.getByTestId('ADMIN_PULSE_CARD_VOUCHERS'));
    expect(onNavSpy).toHaveBeenCalledWith('vouchers');
  });
});
