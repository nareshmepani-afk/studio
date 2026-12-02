import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, fireEvent, waitFor } from '@testing-library/react';
import {
  classifyAttachmentContentType,
  deriveCheckSummaryCounts,
  isSafeAdminEvidencePath,
  MAX_IMAGE_EVIDENCE_BYTES,
  MAX_LOG_EVIDENCE_BYTES,
  MAX_VIDEO_EVIDENCE_BYTES,
} from '@/types/adminVerification';
import { AdminBugSignOffCard } from '@/components/admin/shared/AdminBugSignOffCard';
import type { BugReportRecord } from '@/lib/bugReports';

describe('Supreme /admin Verification Cards & Per-Check Evidence Engine', () => {
  const savedEnv = {
    NEXT_PUBLIC_FIREBASE_PROJECT_ID: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    GCLOUD_PROJECT: process.env.GCLOUD_PROJECT,
    GOOGLE_CLOUD_PROJECT: process.env.GOOGLE_CLOUD_PROJECT,
  };

  beforeEach(() => {
    vi.restoreAllMocks();
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = 'memory-weaver-dev';
    delete process.env.GCLOUD_PROJECT;
    delete process.env.GOOGLE_CLOUD_PROJECT;
  });

  afterEach(() => {
    if (savedEnv.NEXT_PUBLIC_FIREBASE_PROJECT_ID === undefined) {
      delete process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
    } else {
      process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = savedEnv.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
    }
    if (savedEnv.GCLOUD_PROJECT !== undefined) process.env.GCLOUD_PROJECT = savedEnv.GCLOUD_PROJECT;
    if (savedEnv.GOOGLE_CLOUD_PROJECT !== undefined) {
      process.env.GOOGLE_CLOUD_PROJECT = savedEnv.GOOGLE_CLOUD_PROJECT;
    }
  });

  it('classifies images (<=10MB), short clips (<=25MB), and logs (<=2MB) while rejecting unsafe types & paths', () => {
    const png = classifyAttachmentContentType('image/png', 'shot.png');
    expect(png.ok).toBe(true);
    if (png.ok) {
      expect(png.kind).toBe('image');
      expect(png.maxBytes).toBe(MAX_IMAGE_EVIDENCE_BYTES);
    }

    const mp4 = classifyAttachmentContentType('video/mp4', 'clip.mp4');
    expect(mp4.ok).toBe(true);
    if (mp4.ok) {
      expect(mp4.kind).toBe('video');
      expect(mp4.maxBytes).toBe(MAX_VIDEO_EVIDENCE_BYTES);
    }

    const log = classifyAttachmentContentType('text/plain', 'console.log');
    expect(log.ok).toBe(true);
    if (log.ok) {
      expect(log.kind).toBe('log');
      expect(log.maxBytes).toBe(MAX_LOG_EVIDENCE_BYTES);
    }

    expect(classifyAttachmentContentType('application/x-msdownload', 'evil.exe').ok).toBe(false);

    expect(isSafeAdminEvidencePath('qa-evidence/bugs/bug_mw_454/check_0_1796200.png')).toBe(true);
    expect(isSafeAdminEvidencePath('qa-evidence/dryrun/fireside-e2e/card_1796200.webm')).toBe(true);
    expect(isSafeAdminEvidencePath('qa-evidence/12/12.1_1796200.png')).toBe(true);
    expect(isSafeAdminEvidencePath('qa-evidence/bugs/../secret.png')).toBe(false);
    expect(isSafeAdminEvidencePath('users/uid/private.mp4')).toBe(false);

    const counts = deriveCheckSummaryCounts(2, {
      '0': { status: 'PASS' },
      '1': { status: 'PASS' },
    });
    expect(counts.allPassed).toBe(true);
    expect(counts.passed).toBe(2);
    expect(counts.failed).toBe(0);
  });

  it('auto-opens per-check drawer on Fail, highlights main PASS when N/N checks pass without auto-closing, and autosaves after 800ms', async () => {
    const sampleReport: BugReportRecord = {
      reportId: 'bug_mw_454_test',
      traceId: 'mw_telemetry_454',
      userId: 'O6mengyML9cX4ylcpqe042XGs2Q2',
      userEmail: 'nareshmepani+20261130-2137@yahoo.com',
      path: '/studio/production/YMUAxOUHG1uGRvEt72rS',
      appVersion: 'v1.1.0-beta',
      userAgent: 'Chrome',
      title: 'Act III Tech Scout Scroll on Laptop DPI',
      description: 'Tech Scout clipped on 125% DPI laptop.',
      verificationChecks: [
        'Confirm Alignment & Just Roll Camera reachable via scroll.',
        'Header stays on a single clean row.',
      ],
      status: 'FIXED_ON_DEV',
      createdAt: 1796100000000,
      createdAtIso: '2026-12-01T12:00:00.000Z',
      updatedAt: 1796100000000,
      environmentHost: 'https://dev.memoryweaver.studio',
      planeIssueId: 'MW-454',
      fixedInCommitSha: '9fc710fb',
      resolutionNotes: 'Added responsive max-h + overflow-y-auto.',
    };

    const onUpdate = vi.fn().mockResolvedValue(undefined);
    const { getByTestId, queryByTestId } = render(
      React.createElement(AdminBugSignOffCard, {
        report: sampleReport,
        liveCommitSha: '9fc710f',
        isSignOffSection: true,
        onUpdate,
      })
    );

    // 1. Clicking Fail on Check #2 (idx 1) auto-opens its inline feedback + evidence drawer
    expect(queryByTestId('bug-check-row-bug_mw_454_test-drawer-1')).toBeNull();
    fireEvent.click(getByTestId('bug-check-row-bug_mw_454_test-fail-1'));
    expect(getByTestId('bug-check-row-bug_mw_454_test-drawer-1')).toBeInTheDocument();
    expect(getByTestId('bug-check-row-bug_mw_454_test-evidence-1-dropzone')).toBeInTheDocument();

    // 2. Typing a note in Check #2 triggers 800ms debounced autosave -> Saved ✓
    fireEvent.change(getByTestId('bug-check-row-bug_mw_454_test-note-1'), {
      target: { value: 'Header wrapped slightly at 150% DPI.' },
    });
    expect(getByTestId('bug-check-row-bug_mw_454_test-autosave-saving')).toBeInTheDocument();

    await waitFor(
      () => {
        expect(onUpdate).toHaveBeenCalledWith(
          'bug_mw_454_test',
          expect.objectContaining({
            checkResults: expect.objectContaining({
              '1': expect.objectContaining({
                status: 'FAIL',
                note: 'Header wrapped slightly at 150% DPI.',
              }),
            }),
          }),
          { silentAutosave: true }
        );
      },
      { timeout: 2000 }
    );
    expect(getByTestId('bug-check-row-bug_mw_454_test-autosave-saved')).toBeInTheDocument();

    // 3. Marking both Check #1 and Check #2 Pass highlights main PASS button (Decision 1/4 Option 1)
    //    WITHOUT auto-closing or calling status: 'VERIFIED' until PASS is clicked!
    fireEvent.click(getByTestId('bug-check-row-bug_mw_454_test-pass-0'));
    fireEvent.click(getByTestId('bug-check-row-bug_mw_454_test-pass-1'));

    expect(getByTestId('bug-check-row-bug_mw_454_test-all-passed-banner')).toBeInTheDocument();
    const passBtn = getByTestId('signoff-verified-bug_mw_454_test');
    expect(passBtn.getAttribute('data-all-checks-passed')).toBe('true');
    expect(passBtn.textContent).toContain('PASS (2/2 Ready)');
    expect(
      onUpdate.mock.calls.some(([, payload]) => payload && payload.status === 'VERIFIED')
    ).toBe(false);
  });

  it('fails closed with 403 on Production memory-weaver-8rk9t for /api/admin/qa/evidence and /api/admin/dryrun', async () => {
    vi.resetModules();
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = 'memory-weaver-8rk9t';

    const evidenceRoute = await import('@/app/api/admin/qa/evidence/route');
    const getEvRes = await evidenceRoute.GET(
      new Request('https://memoryweaver.studio/api/admin/qa/evidence?path=qa-evidence/bugs/b1/c.png') as any
    );
    expect(getEvRes.status).toBe(403);

    const postEvRes = await evidenceRoute.POST(
      new Request('https://memoryweaver.studio/api/admin/qa/evidence', { method: 'POST' })
    );
    expect(postEvRes.status).toBe(403);

    const dryRunRoute = await import('@/app/api/admin/dryrun/route');
    const getDrRes = await dryRunRoute.GET(
      new Request('https://memoryweaver.studio/api/admin/dryrun') as any
    );
    expect(getDrRes.status).toBe(403);

    const patchDrRes = await dryRunRoute.PATCH(
      new Request('https://memoryweaver.studio/api/admin/dryrun', {
        method: 'PATCH',
        body: JSON.stringify({ commitSha: 'abc', steps: {} }),
      })
    );
    expect(patchDrRes.status).toBe(403);
  });

  it('auto-marks [Auto-Verified checks as PASS and renders Fix Applied + Retest Provenance banner on previously failed checks', () => {
    const reportWithAutoAndRetest: BugReportRecord = {
      reportId: 'bug_retest_and_auto',
      traceId: 'trc_retest',
      userId: 'u1',
      userEmail: 'nareshmepani@hotmail.com',
      path: '/studio',
      appVersion: 'v1.1.0-beta',
      userAgent: 'Chrome',
      title: 'Retest & Auto-Verify Check',
      description: 'Tests auto-pass and retest provenance.',
      verificationChecks: [
        'Manual UI check ready to retest',
        '[Auto-Verified by Vitest 3/3 PASS] Backend sanitizer invariant',
      ],
      checkResults: {
        '0': {
          status: 'PENDING',
          retestRequested: true,
          fixAppliedAtIso: '2026-12-02T15:50:00.000Z',
          fixDetails: 'SHA 8dea6e9 — Added same-Wi-Fi retest note.',
        },
      },
      status: 'FIXED_ON_DEV',
      createdAt: 1796200000000,
      createdAtIso: '2026-12-02T15:00:00.000Z',
      updatedAt: 1796200000000,
      environmentHost: 'https://dev.memoryweaver.studio',
      planeIssueId: null,
      resolutionNotes: '',
    };

    const onUpdate = vi.fn().mockResolvedValue(undefined);
    const { getByTestId } = render(
      React.createElement(AdminBugSignOffCard, {
        report: reportWithAutoAndRetest,
        liveCommitSha: '8dea6e9',
        onUpdate,
      })
    );

    // Check #1 displays Fix Applied + Please Retest provenance banner
    const banner = getByTestId('bug-check-row-bug_retest_and_auto-retest-banner-0');
    expect(banner.textContent).toContain('Fix Applied');
    expect(banner.textContent).toContain('SHA 8dea6e9');
    expect(banner.textContent).toContain('Please Retest');

    // Check #2 ([Auto-Verified...]) is automatically checked as PASS
    const autoCheckbox = getByTestId(
      'bug-assertion-check-bug_retest_and_auto-1'
    ) as HTMLInputElement;
    expect(autoCheckbox.checked).toBe(true);
  });
});
