import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, fireEvent, waitFor, screen } from '@testing-library/react';
import {
  __resetLiveProdShaCacheForTests,
  deriveBugCardPresentation,
  doesCommitShaMatchLive,
  fetchLiveProdSha,
  formatPlaneBrowseUrl,
  isProdOriginBug,
  isProdSmokePending,
  requiresExplicitResourceOwnerAccount,
  sanitizeBugDeepLinkRoute,
  validateBugReportTestAccount,
  type BugReportRecord,
} from '@/lib/bugReports';
import { PRODUCTION_APP_URL, STAGING_APP_URL } from '@/config/environment';
import { BugTriageConsole } from '@/components/admin/BugTriageConsole';
import { injectFounderSignOffBanner } from '@/app/admin/qa/route';

describe('Option B Fast Sign-Off Queue & /admin/qa-Grade Sign-Off Cards (MW-432)', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('validates commit SHA matching, Plane browse URLs, deep-link route sanitization, and derived human card titles/steps', () => {
    expect(doesCommitShaMatchLive('73b480147fc6', '73b4801')).toBe(true);
    expect(doesCommitShaMatchLive('73b4801', '73b4801')).toBe(true);
    expect(doesCommitShaMatchLive('039bf36', '73b4801')).toBe(false);
    expect(doesCommitShaMatchLive(null, '73b4801')).toBe(false);

    expect(formatPlaneBrowseUrl('MW-411')).toBe('https://app.plane.so/memory-weaver-studio/browse/MW-411/');
    expect(formatPlaneBrowseUrl('mw-411')).toBe('https://app.plane.so/memory-weaver-studio/browse/MW-411/');
    expect(formatPlaneBrowseUrl('invalid')).toBeNull();

    expect(sanitizeBugDeepLinkRoute('/studio/production/0xuACyXAE3uFDuahqfd8')).toBe(
      '/studio/production/0xuACyXAE3uFDuahqfd8'
    );
    expect(sanitizeBugDeepLinkRoute('//evil.example.com')).toBe('/');
    expect(sanitizeBugDeepLinkRoute('https://evil.example.com')).toBe('/');

    const derived = deriveBugCardPresentation({
      reportId: 'bug_mw_427_fireside_2_0',
      path: '/studio/fireside?id=part-1-scene-1',
      description: '[ENV: BOTH] Fireside 2.0 Mobile UX: 52px top bar + slide-up Bottom Sheets',
      resolutionNotes: 'Verified at 412x968.',
      environmentHost: 'https://dev.memoryweaver.studio',
    });
    expect(derived.title).toBe('Fireside 2.0 Mobile UX');
    expect(derived.routePathname).toBe('/studio/fireside');
    expect(derived.fullTestUrl).toBe('https://dev.memoryweaver.studio/studio/fireside?id=part-1-scene-1');
    expect(derived.testSteps.length).toBeGreaterThanOrEqual(2);
    expect(derived.verificationChecks.length).toBeGreaterThanOrEqual(2);
  });

  it('renders /admin/qa-grade Sign-Off Card without duplicating FIXED_ON_DEV items, hides raw engineering fields by default, and signs off PASS -> VERIFIED', async () => {
    const fixedReport: BugReportRecord = {
      reportId: 'bug_1795020000_abc123',
      traceId: 'mw_telemetry_yho6skt5tei',
      userId: 'dNq8qhzsz1WPpRarKwJBe5EpQYX2',
      userEmail: 'nareshmepani@googlemail.com',
      path: '/studio/production/0xuACyXAE3uFDuahqfd8',
      appVersion: 'v1.1.0-beta',
      userAgent: 'Chrome',
      title: 'Soundstage Header Badges & Hover Tooltips',
      description: 'Header badges looked like clicked buttons without tooltips.',
      testSteps: [
        'Open https://dev.memoryweaver.studio/studio/production/0xuACyXAE3uFDuahqfd8.',
        'Hover over the top Studio Master badge.',
      ],
      verificationChecks: [
        'Passive status pill does not look like a pressed button.',
        'Hovering displays the explanatory tooltip.',
      ],
      status: 'FIXED_ON_DEV',
      createdAt: 1795020000000,
      createdAtIso: '2026-11-18T16:00:00.000Z',
      updatedAt: 1795020000000,
      environmentHost: 'https://dev.memoryweaver.studio',
      planeIssueId: 'MW-411',
      fixedInCommitSha: '73b4801',
      cardId: 12,
      resolutionNotes: 'Defaulted Desktop Soundstage drafts to Studio Master & added tooltips.',
    };

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/api/version')) {
        return new Response(JSON.stringify({ commitSha: '73b4801' }), { status: 200 });
      }
      if (url.includes('/api/admin/plane/issues/MW-411')) {
        return new Response(
          JSON.stringify({
            success: true,
            configured: true,
            key: 'MW-411',
            issue: {
              id: 'issue-uuid-411',
              key: 'MW-411',
              sequenceId: 411,
              projectId: 'ef45f4c8-ea7e-490d-8282-e959e484ae07',
              name: 'Header tooltips fix',
              descriptionText: 'Verified plain-text description.',
              priority: 'medium',
              stateId: 'st-1',
              stateName: 'In Progress',
              stateGroup: 'started',
              createdAt: '2026-11-18T16:00:00Z',
              updatedAt: '2026-11-18T16:10:00Z',
            },
            comments: [],
            states: [{ id: 'st-1', name: 'In Progress', group: 'started' }],
          }),
          { status: 200 }
        );
      }
      if (url.includes('/api/admin/bugs') && (!init?.method || init.method === 'GET')) {
        return new Response(JSON.stringify({ success: true, reports: [fixedReport] }), { status: 200 });
      }
      if (url.includes('/api/admin/bugs') && init?.method === 'PATCH') {
        const body = JSON.parse(String(init.body || '{}'));
        return new Response(
          JSON.stringify({ success: true, ...body, planeSync: { attempted: true, ok: true, issueKey: 'MW-411' } }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({}), { status: 404 });
    });
    global.fetch = fetchMock as any;

    const { container, getByTestId, queryByTestId } = render(React.createElement(BugTriageConsole));

    await waitFor(() => {
      expect(getByTestId('READY_FOR_FOUNDER_SIGNOFF_SECTION')).toBeDefined();
    });

    expect(getByTestId('LIVE_STAGING_SHA_BADGE').textContent).toContain('73b4801');

    // Deduplicated: FIXED_ON_DEV card renders ONCE in sign-off section and NOT duplicated below
    expect(getByTestId('signoff-card-bug_1795020000_abc123')).toBeDefined();
    expect(queryByTestId('bug-report-card-bug_1795020000_abc123')).toBeNull();

    // Human title, numbered steps, visible Test Account banner, interactive assertion checkboxes, and collapsed engineering metadata
    expect(getByTestId('bug-card-title-bug_1795020000_abc123').textContent).toBe(
      'Soundstage Header Badges & Hover Tooltips'
    );
    expect(getByTestId('bug-test-account-bug_1795020000_abc123').textContent).toContain(
      'nareshmepani@googlemail.com'
    );
    expect(getByTestId('bug-test-account-bug_1795020000_abc123').textContent).toContain(
      'dNq8qhzsz1WPpRarKwJBe5EpQYX2'
    );
    expect(getByTestId('copy-test-email-bug_1795020000_abc123')).toBeDefined();
    expect(queryByTestId('eng-meta-panel-bug_1795020000_abc123')).toBeNull();
    const check0 = getByTestId('bug-assertion-check-bug_1795020000_abc123-0') as HTMLInputElement;
    expect(check0.checked).toBe(false);
    fireEvent.click(check0);
    expect(check0.checked).toBe(true);

    // Zero outbound app.plane.so links; clicking MW-411 opens in-app PlaneTicketDrawer
    expect(container.querySelectorAll('a[href*="app.plane.so"]')).toHaveLength(0);
    const planeBtn = getByTestId('signoff-plane-link-bug_1795020000_abc123');
    expect(planeBtn.tagName).toBe('BUTTON');
    fireEvent.click(planeBtn);

    await waitFor(() => {
      expect(getByTestId('PLANE_TICKET_DRAWER')).toBeDefined();
      expect(getByTestId('PLANE_DRAWER_TITLE').textContent).toContain('Header tooltips fix');
    });
    fireEvent.click(getByTestId('PLANE_DRAWER_CLOSE'));

    const shaBadge = getByTestId('signoff-sha-badge-bug_1795020000_abc123');
    expect(shaBadge.textContent).toContain('Live Fix: 73b4801');
    expect(shaBadge.className).toContain('text-emerald-300');

    const routeBtn = getByTestId('signoff-open-route-bug_1795020000_abc123') as HTMLAnchorElement;
    expect(routeBtn.getAttribute('href')).toBe('/studio/production/0xuACyXAE3uFDuahqfd8');

    const qaLink = getByTestId('signoff-qa-link-bug_1795020000_abc123') as HTMLAnchorElement;
    expect(qaLink.getAttribute('href')).toBe('/admin/qa#card-12');

    // MW-434 (Option 1A): Unclicked PASS / FAIL / BACKLOG start in neutral dark outline with NO ✓ icon on load
    const passBtn = getByTestId('signoff-verified-bug_1795020000_abc123');
    expect(passBtn.className).toContain('bg-slate-900');
    expect(passBtn.className).not.toContain('bg-emerald-500');
    expect(passBtn.querySelector('svg')).toBeNull();
    expect(getByTestId('signoff-reopen-bug_1795020000_abc123').querySelector('svg')).toBeNull();
    expect(getByTestId('verdict-backlog-bug_1795020000_abc123').querySelector('svg')).toBeNull();
    expect(getByTestId('verdict-reset-bug_1795020000_abc123')).toBeDefined();

    // Click PASS -> PATCH status: 'VERIFIED' and removes card from Ready for Sign-Off section
    fireEvent.click(passBtn);

    await waitFor(() => {
      expect(queryByTestId('READY_FOR_FOUNDER_SIGNOFF_SECTION')).toBeNull();
    });

    const patchCall = fetchMock.mock.calls.find(
      ([u, i]) => String(u).includes('/api/admin/bugs') && i?.method === 'PATCH'
    );
    expect(patchCall).toBeDefined();
    expect(JSON.parse(String(patchCall![1]!.body))).toEqual({
      reportId: 'bug_1795020000_abc123',
      status: 'VERIFIED',
    });
  });

  it('FAIL transitions FIXED_ON_DEV report to OPEN, expands inline Founder Feedback + Console/Telemetry drawer, and supports BACKLOG -> TRIAGED', async () => {
    const fixedReport: BugReportRecord = {
      reportId: 'bug_reopen_test',
      traceId: 'mw_telemetry_reopen',
      userId: 'u1',
      userEmail: 'tester@example.com',
      path: '/studio',
      appVersion: 'v1.1.0-beta',
      userAgent: 'Chrome',
      description: 'Test reopen flow',
      status: 'FIXED_ON_DEV',
      createdAt: 1795020000000,
      createdAtIso: '2026-11-18T16:00:00.000Z',
      updatedAt: 1795020000000,
      environmentHost: 'https://dev.memoryweaver.studio',
      planeIssueId: 'MW-412',
      fixedInCommitSha: 'abcdef1',
      resolutionNotes: 'Attempted fix',
    };

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/api/version')) {
        return new Response(JSON.stringify({ commitSha: '73b4801' }), { status: 200 });
      }
      if (url.includes('/api/admin/bugs') && (!init?.method || init.method === 'GET')) {
        return new Response(JSON.stringify({ success: true, reports: [fixedReport] }), { status: 200 });
      }
      if (url.includes('/api/admin/bugs') && init?.method === 'PATCH') {
        return new Response(JSON.stringify({ success: true }), { status: 200 });
      }
      return new Response(JSON.stringify({}), { status: 404 });
    });
    global.fetch = fetchMock as any;

    const { getByTestId, queryByTestId } = render(React.createElement(BugTriageConsole));

    await waitFor(() => {
      expect(getByTestId('signoff-reopen-bug_reopen_test')).toBeDefined();
    });

    fireEvent.click(getByTestId('signoff-reopen-bug_reopen_test'));

    await waitFor(() => {
      expect(queryByTestId('READY_FOR_FOUNDER_SIGNOFF_SECTION')).toBeNull();
    });

    // Card remains visible in Action Queue as OPEN with Founder Feedback + Console/Telemetry drawer expanded!
    expect(screen.getByTestId('founder-feedback-drawer-bug_reopen_test')).toBeInTheDocument();
    fireEvent.change(screen.getByTestId('founder-feedback-input-bug_reopen_test'), {
      target: { value: 'Mobile menu sheet overlapped bottom bar.' },
    });
    fireEvent.change(screen.getByTestId('founder-telemetry-input-bug_reopen_test'), {
      target: { value: 'mw_telemetry_test_99' },
    });
    fireEvent.click(screen.getByTestId('verdict-backlog-bug_reopen_test'));

    await waitFor(() => {
      const calls = fetchMock.mock.calls.filter(
        ([u, i]) => String(u).includes('/api/admin/bugs') && i?.method === 'PATCH'
      );
      expect(calls.length).toBeGreaterThanOrEqual(2);
      expect(JSON.parse(String(calls[0][1]!.body))).toEqual({
        reportId: 'bug_reopen_test',
        status: 'OPEN',
      });
      expect(JSON.parse(String(calls[1][1]!.body))).toEqual({
        reportId: 'bug_reopen_test',
        status: 'TRIAGED',
        founderFeedback: 'Mobile menu sheet overlapped bottom bar.',
        telemetryTrace: 'mw_telemetry_test_99',
      });
    });

    // MW-434: Clicking ↺ Reset on a TRIAGED/VERIFIED card restores READY FOR SIGN-OFF (FIXED_ON_DEV)
    fireEvent.click(screen.getByTestId('verdict-reset-bug_reopen_test'));

    await waitFor(() => {
      expect(getByTestId('READY_FOR_FOUNDER_SIGNOFF_SECTION')).toBeDefined();
      const calls = fetchMock.mock.calls.filter(
        ([u, i]) => String(u).includes('/api/admin/bugs') && i?.method === 'PATCH'
      );
      expect(calls.length).toBeGreaterThanOrEqual(3);
      expect(JSON.parse(String(calls[2][1]!.body))).toEqual({
        reportId: 'bug_reopen_test',
        status: 'FIXED_ON_DEV',
        checkedIndices: [],
      });
    });
  });

  it('(1B) injectFounderSignOffBanner injects the live Sign-Off Queue counter, Test Account pill, & link into /admin/qa HTML without mutating card anchors', () => {
    const sampleHtml = '<!DOCTYPE html><html><body class="min-h-screen"><header>HUD</header></body></html>';
    const injected = injectFounderSignOffBanner(sampleHtml);
    expect(injected).toContain('id="mw-founder-signoff-bridge-banner"');
    expect(injected).toContain('href="/admin?suite=bugs"');
    expect(injected).toContain("fetch('/api/admin/bugs'");
    expect(injected).toContain('nareshmepani@hotmail.com');
    expect(injected).toContain('TQdB395kXxaAGPhFxk1LVWuT8cg2');
    expect(injected).toContain('<header>HUD</header>');
  });

  it('enforces the mandatory /admin Test Account & UID rule across validators, POST /api/admin/bugs, FounderInbox, DryRun, and Decisions', async () => {
    // 1. Resource-owner route detection & fail-closed validator
    expect(requiresExplicitResourceOwnerAccount('/studio/production/YMUAxOUHG1uGRvEt72rS')).toBe(true);
    expect(requiresExplicitResourceOwnerAccount('/cinema/tv?id=ey96djU6qR1BrDGnvZwp')).toBe(true);
    expect(requiresExplicitResourceOwnerAccount('/studio/fireside?id=tVXxRw1UwRdqlyWgUICb')).toBe(true);
    expect(requiresExplicitResourceOwnerAccount('/studio/fireside?id=part-1-scene-1')).toBe(false);
    expect(requiresExplicitResourceOwnerAccount('/studio')).toBe(false);
    expect(requiresExplicitResourceOwnerAccount('/admin?suite=bugs')).toBe(false);

    expect(
      validateBugReportTestAccount({
        path: '/studio/production/YMUAxOUHG1uGRvEt72rS',
        userEmail: '',
        userId: 'founder',
      }).valid
    ).toBe(false);
    expect(
      validateBugReportTestAccount({
        path: '/studio/production/YMUAxOUHG1uGRvEt72rS',
        userEmail: 'nareshmepani+20261130-2137@yahoo.com',
        userId: 'O6mengyML9cX4ylcpqe042XGs2Q2',
      }).valid
    ).toBe(true);

    // 2. deriveBugCardPresentation auto-prepends Step 1 Sign-In instruction when testSteps omit the email
    const derived = deriveBugCardPresentation({
      reportId: 'bug_mw_453',
      path: '/studio/production/YMUAxOUHG1uGRvEt72rS',
      userEmail: 'nareshmepani+20261130-2137@yahoo.com',
      userId: 'O6mengyML9cX4ylcpqe042XGs2Q2',
      description: 'First memory layout check',
      testSteps: ['Open https://dev.memoryweaver.studio/studio/production/YMUAxOUHG1uGRvEt72rS.'],
      environmentHost: 'https://dev.memoryweaver.studio',
    });
    expect(derived.testAccountEmail).toBe('nareshmepani+20261130-2137@yahoo.com');
    expect(derived.testAccountUserId).toBe('O6mengyML9cX4ylcpqe042XGs2Q2');
    expect(derived.testSteps[0]).toContain('nareshmepani+20261130-2137@yahoo.com');
    expect(derived.testSteps[0]).toContain('O6mengyML9cX4ylcpqe042XGs2Q2');

    // 3. FounderDryRunConsole renders Test Account + UID + Copy Email on every card
    const { FounderDryRunConsole, FOUNDER_DRY_RUN_STEPS } = await import('@/components/admin/FounderDryRunConsole');
    global.fetch = vi.fn(async () => new Response(JSON.stringify({ commitSha: '3f8eeb3' }), { status: 200 })) as any;
    const dryRunRender = render(React.createElement(FounderDryRunConsole));
    for (const step of FOUNDER_DRY_RUN_STEPS) {
      const badge = dryRunRender.getByTestId(`DRY_RUN_TEST_ACCOUNT_${step.id}`);
      expect(badge.textContent).toContain(step.testAccountEmail);
      expect(badge.textContent).toContain(step.testAccountUserId);
      expect(dryRunRender.getByTestId(`DRY_RUN_COPY_EMAIL_${step.id}`)).toBeDefined();
    }
    dryRunRender.unmount();

    // 4. FounderDecisionForm renders explicit Admin Session / Account badge on every decision card
    const { FounderDecisionForm } = await import('@/components/admin/FounderDecisionForm');
    global.fetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          success: true,
          decisions: [
            {
              id: 'dec-test-1',
              order: 1,
              title: 'Test Decision',
              context: 'Context',
              recommendedOptionId: 'opt-a',
              selectedOptionId: 'opt-a',
              status: 'PENDING',
              options: [{ id: 'opt-a', label: 'Option A', summary: 'Summary A' }],
            },
          ],
        }),
        { status: 200 }
      )
    ) as any;
    const decRender = render(React.createElement(FounderDecisionForm));
    await waitFor(() => {
      expect(decRender.getByTestId('DECISION_ACCOUNT_dec-test-1').textContent).toContain(
        'nareshmepani@googlemail.com'
      );
    });
    decRender.unmount();
  });

  it('Dual-Lane Option 1: probes liveProdSha with 30s cache + null fallback and separates DEV Sign-Off vs PROD Live Smoke without touching historical VERIFIED cards', async () => {
    __resetLiveProdShaCacheForTests();

    // 1. Origin & smoke helper invariants
    expect(
      isProdOriginBug({
        title: '[PROD] Checkout fold alignment',
        description: 'Spacing issue on live',
        environmentHost: PRODUCTION_APP_URL,
      })
    ).toBe(true);
    expect(
      isProdOriginBug({
        description: '[ENV: BOTH] Cross-surface smoke fix',
        environmentHost: STAGING_APP_URL,
      })
    ).toBe(true);
    expect(
      isProdOriginBug({
        title: 'Staging-only label typo',
        description: 'Minor UI polish',
        environmentHost: STAGING_APP_URL,
      })
    ).toBe(false);

    // Historical VERIFIED card without prodVerifiedStatus MUST stay settled
    expect(isProdSmokePending({ status: 'VERIFIED', prodVerifiedStatus: null })).toBe(false);
    expect(isProdSmokePending({ status: 'VERIFIED', prodVerifiedStatus: undefined })).toBe(false);
    expect(isProdSmokePending({ status: 'VERIFIED', prodVerifiedStatus: 'PENDING' })).toBe(true);
    expect(isProdSmokePending({ status: 'VERIFIED', prodVerifiedStatus: 'FAILED' })).toBe(true);
    expect(isProdSmokePending({ status: 'OPEN', prodVerifiedStatus: 'FAILED' })).toBe(false);

    const derivedProd = deriveBugCardPresentation({
      reportId: 'bug_prod_mw475',
      path: '/studio',
      title: '[PROD] Soundstage mobile fold',
      description: '[PROD] Strip overlap on Fold viewport',
      verificationChecks: ['[PROD] Fold viewport shows both tabs cleanly.'],
      environmentHost: PRODUCTION_APP_URL,
    });
    expect(derivedProd.originEnv).toBe('PROD');
    expect(derivedProd.stagingTestUrl).toBe(`${STAGING_APP_URL}/studio`);
    expect(derivedProd.prodTestUrl).toBe(`${PRODUCTION_APP_URL}/studio`);
    expect(derivedProd.verificationChecks[0]).toBe('Fold viewport shows both tabs cleanly.');

    // 2. fetchLiveProdSha caches valid response for 30s & falls back safely to null on error
    const probeMock = vi.fn(async () => new Response(JSON.stringify({ commitSha: '4e2e30e' }), { status: 200 }));
    global.fetch = probeMock as any;
    expect(await fetchLiveProdSha()).toBe('4e2e30e');
    expect(await fetchLiveProdSha()).toBe('4e2e30e');
    expect(probeMock).toHaveBeenCalledTimes(1);

    __resetLiveProdShaCacheForTests();
    global.fetch = vi.fn(async () => new Response('upstream timeout', { status: 504 })) as any;
    expect(await fetchLiveProdSha()).toBeNull();
    __resetLiveProdShaCacheForTests();
  });

  it('Dual-Lane Option 1 UI: seeds PROD Smoke on [PROD] DEV PASS, allows Verify Live on PROD when Prod SHA advances, and supports Reopen Regression', async () => {
    const legacyVerified: BugReportRecord = {
      reportId: 'bug_legacy_verified_001',
      traceId: 'trace_legacy_1',
      userId: 'user-1',
      userEmail: 'nareshmepani@googlemail.com',
      path: '/pricing',
      appVersion: 'v1.0.0',
      userAgent: 'Chrome',
      title: '[PROD] Historical verified card',
      description: 'Old verified card before Dual-Lane rollout.',
      status: 'VERIFIED',
      createdAt: 1794000000000,
      createdAtIso: '2026-11-01T10:00:00.000Z',
      updatedAt: 1794000000000,
      environmentHost: PRODUCTION_APP_URL,
      planeIssueId: 'MW-300',
      resolutionNotes: 'Legacy verified.',
    };

    const prodFixedCard: BugReportRecord = {
      reportId: 'bug_mw_475_prod',
      traceId: 'trace_mw_475',
      userId: 'TQdB395kXxaAGPhFxk1LVWuT8cg2',
      userEmail: 'nareshmepani@hotmail.com',
      path: '/studio',
      appVersion: 'v1.1.0-beta',
      userAgent: 'Fold Chrome',
      title: '[PROD] Galaxy Z Fold dual pane clipping',
      description: '[PROD] Left panel clips on unfolded view.',
      status: 'FIXED_ON_DEV',
      createdAt: 1796646679629,
      createdAtIso: '2026-12-07T12:00:00.000Z',
      updatedAt: 1796646679629,
      environmentHost: PRODUCTION_APP_URL,
      planeIssueId: 'MW-475',
      fixedInCommitSha: '4e2e30e',
      resolutionNotes: 'Fixed grid break at 700px.',
    };

    const stagingOnlyCard: BugReportRecord = {
      reportId: 'bug_staging_only_999',
      traceId: 'trace_staging_999',
      userId: 'TQdB395kXxaAGPhFxk1LVWuT8cg2',
      userEmail: 'nareshmepani@hotmail.com',
      path: '/admin/qa',
      appVersion: 'v1.1.0-beta',
      userAgent: 'Chrome',
      title: 'Staging tooltip polish',
      description: 'Staging-only check.',
      status: 'FIXED_ON_DEV',
      createdAt: 1796646679999,
      createdAtIso: '2026-12-07T12:05:00.000Z',
      updatedAt: 1796646679999,
      environmentHost: STAGING_APP_URL,
      planeIssueId: 'MW-479',
      fixedInCommitSha: '4e2e30e',
      resolutionNotes: 'Staging tooltip polished.',
    };

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/api/version')) {
        return new Response(JSON.stringify({ commitSha: '4e2e30e' }), { status: 200 });
      }
      if (url.includes('/api/admin/bugs') && (!init?.method || init.method === 'GET')) {
        return new Response(
          JSON.stringify({
            success: true,
            liveProdSha: 'f999000',
            reports: [legacyVerified, prodFixedCard, stagingOnlyCard],
          }),
          { status: 200 }
        );
      }
      if (url.includes('/api/admin/bugs') && init?.method === 'PATCH') {
        const body = JSON.parse(String(init.body || '{}'));
        return new Response(JSON.stringify({ success: true, ...body }), { status: 200 });
      }
      return new Response(JSON.stringify({}), { status: 404 });
    });
    global.fetch = fetchMock as any;

    const ui = render(React.createElement(BugTriageConsole));

    await waitFor(() => {
      expect(ui.getByTestId('signoff-card-bug_mw_475_prod')).toBeDefined();
    });

    // Historical VERIFIED card is settled -> PROD Smoke counter starts at 0
    expect(ui.getByTestId('filter-prod-smoke').textContent).toContain('PROD Smoke (0)');
    expect(ui.getByTestId('LIVE_PROD_SHA_BADGE').textContent).toContain('Live Prod: f999000');

    // Staging-only card does NOT show Lane B; PROD card shows Lane B disabled until DEV PASS
    expect(ui.queryByTestId('lane-b-prod-smoke-bug_staging_only_999')).toBeNull();
    const verifyProdDisabled = ui.getByTestId('lane-b-verify-prod-bug_mw_475_prod') as HTMLButtonElement;
    expect(verifyProdDisabled.disabled).toBe(true);

    // Click DEV PASS on [PROD] card -> transitions to VERIFIED & seeds PROD Smoke (1)
    fireEvent.click(ui.getByTestId('signoff-verified-bug_mw_475_prod'));
    await waitFor(() => {
      expect(ui.getByTestId('filter-prod-smoke').textContent).toContain('PROD Smoke (1)');
    });

    // Switch to PROD Smoke filter pill -> renders ONLY bug_mw_475_prod (never legacyVerified)
    fireEvent.click(ui.getByTestId('filter-prod-smoke'));
    await waitFor(() => {
      expect(ui.getByTestId('bug-report-card-bug_mw_475_prod')).toBeDefined();
    });
    expect(ui.queryByTestId('bug-report-card-bug_legacy_verified_001')).toBeNull();

    // Non-matching Prod SHA displays "Prod at f999000" while keeping Verify Live on PROD clickable
    expect(ui.getByTestId('prod-sha-badge-bug_mw_475_prod').textContent).toContain('Prod at f999000');
    const launchProd = ui.getByTestId('lane-b-launch-prod-bug_mw_475_prod') as HTMLAnchorElement;
    expect(launchProd.getAttribute('href')).toBe(`${PRODUCTION_APP_URL}/studio`);

    const verifyProdActive = ui.getByTestId('lane-b-verify-prod-bug_mw_475_prod') as HTMLButtonElement;
    expect(verifyProdActive.disabled).toBe(false);
    fireEvent.click(verifyProdActive);

    await waitFor(() => {
      expect(ui.getByTestId('filter-prod-smoke').textContent).toContain('PROD Smoke (0)');
    });

    const prodPatch = fetchMock.mock.calls.find(([u, i]) => {
      if (!String(u).includes('/api/admin/bugs') || i?.method !== 'PATCH') return false;
      const body = JSON.parse(String(i.body || '{}'));
      return body.reportId === 'bug_mw_475_prod' && body.prodVerifiedStatus === 'VERIFIED';
    });
    expect(prodPatch).toBeDefined();

    // Also confirm Reopen Regression action dispatches OPEN + FAILED
    ui.unmount();
    const pendingForReopen: BugReportRecord = {
      ...prodFixedCard,
      reportId: 'bug_mw_478_prod',
      status: 'VERIFIED',
      prodVerifiedStatus: 'PENDING',
    };
    global.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/api/version')) {
        return new Response(JSON.stringify({ commitSha: '4e2e30e' }), { status: 200 });
      }
      if (url.includes('/api/admin/bugs') && (!init?.method || init.method === 'GET')) {
        return new Response(
          JSON.stringify({
            success: true,
            liveProdSha: '4e2e30e',
            reports: [pendingForReopen],
          }),
          { status: 200 }
        );
      }
      if (url.includes('/api/admin/bugs') && init?.method === 'PATCH') {
        const body = JSON.parse(String(init.body || '{}'));
        return new Response(JSON.stringify({ success: true, ...body }), { status: 200 });
      }
      return new Response(JSON.stringify({}), { status: 404 });
    }) as any;

    const ui2 = render(React.createElement(BugTriageConsole));
    await waitFor(() => {
      expect(ui2.getByTestId('filter-prod-smoke').textContent).toContain('PROD Smoke (1)');
    });
    fireEvent.click(ui2.getByTestId('filter-prod-smoke'));
    await waitFor(() => {
      expect(ui2.getByTestId('prod-sha-badge-bug_mw_478_prod').textContent).toContain(
        'Exact SHA Live (4e2e30e)'
      );
    });
    fireEvent.click(ui2.getByTestId('lane-b-reopen-prod-bug_mw_478_prod'));
    await waitFor(() => {
      expect(ui2.getByTestId('filter-prod-smoke').textContent).toContain('PROD Smoke (0)');
    });
    const reopenCall = (global.fetch as any).mock.calls.find(([u, i]: any[]) => {
      if (!String(u).includes('/api/admin/bugs') || i?.method !== 'PATCH') return false;
      const body = JSON.parse(String(i.body || '{}'));
      return (
        body.reportId === 'bug_mw_478_prod' &&
        body.status === 'OPEN' &&
        body.prodVerifiedStatus === 'FAILED'
      );
    });
    expect(reopenCall).toBeDefined();
    ui2.unmount();
  });
});
