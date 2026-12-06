import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import {
  PROMPT_PLAYBOOKS,
  interpolatePromptPlaybook,
  compilePromptTemplatesMarkdown,
} from '@/config/promptPlaybooks';
import { BugTriageConsole } from '@/components/admin/BugTriageConsole';
import type { BugReportRecord } from '@/lib/bugReports';

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

const SAMPLE_BUG: BugReportRecord = {
  reportId: 'bug_1796554005691_923rqp',
  traceId: 'mw_telemetry_4y1htt131xk',
  userId: 's8e3HheyIKQwbpGJaJwig8zuqcs2',
  userEmail: 'nareshmepani@hotmail.com',
  path: '/studio',
  appVersion: 'v1.1.0-beta-MW-71.1d87971',
  userAgent: 'Chrome',
  title: "[PROD] /studio scene toolbar/buttons ('A Child of Two Worlds') partially cut off at top",
  description: 'Watch in Cinema header clipped behind Navbar.',
  status: 'FIXED_ON_DEV',
  createdAt: 1796554005691,
  createdAtIso: '2026-12-06T10:46:45.000Z',
  updatedAt: 1796554005691,
  environmentHost: 'https://dev.memoryweaver.studio',
  resolutionNotes: 'Portalled FiresideCinemaLightbox to document.body.',
  planeIssueId: 'MW-472',
  fixedInCommitSha: '8a07ecb4',
};

describe('Prompt Playbooks SSOT & Staging Drawer', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('1. keeps PROMPT_PLAYBOOKS SSOT in lockstep with generated docs/PROMPT_TEMPLATES.md', () => {
    expect(PROMPT_PLAYBOOKS.map((p) => p.id)).toEqual([
      'bug-intake-prod',
      'surgical-fix-regression-lock',
      'gated-cutover-check',
      'prod-verification',
    ]);

    const compiledMd = compilePromptTemplatesMarkdown();
    const docPath = path.resolve(process.cwd(), 'docs/PROMPT_TEMPLATES.md');
    const diskMd = fs.readFileSync(docPath, 'utf8').replace(/\r\n/g, '\n');
    expect(diskMd).toBe(compiledMd.replace(/\r\n/g, '\n'));

    const rendered = interpolatePromptPlaybook(PROMPT_PLAYBOOKS[1], SAMPLE_BUG);
    expect(rendered).toContain('MW-472');
    expect(rendered).toContain('mw_telemetry_4y1htt131xk');
    expect(rendered).toContain('nareshmepani@hotmail.com');
    expect(rendered).toContain('s8e3HheyIKQwbpGJaJwig8zuqcs2');
  });

  it('2. hides Prompt Playbooks button completely when isLiveProduction=true', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/api/admin/bugs')) {
        return new Response(JSON.stringify({ success: true, reports: [SAMPLE_BUG] }), { status: 200 });
      }
      return new Response(JSON.stringify({ commitSha: '8a07ecb' }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<BugTriageConsole isLiveProduction={true} />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());

    expect(screen.queryByTestId('OPEN_PROMPT_PLAYBOOKS_BTN')).toBeNull();
    expect(screen.queryByTestId('PROMPT_PLAYBOOKS_DRAWER')).toBeNull();
  });

  it('3. renders Staging drawer, interpolates selected bug, and copies with zero extra network calls', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/api/admin/bugs')) {
        return new Response(JSON.stringify({ success: true, reports: [SAMPLE_BUG] }), { status: 200 });
      }
      return new Response(JSON.stringify({ commitSha: '8a07ecb' }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const writeTextMock = vi.fn(async () => {});
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    render(<BugTriageConsole isLiveProduction={false} />);
    await waitFor(() =>
      expect(screen.queryByText(/Loading Founder Sign-Off Cards/i)).toBeNull()
    );

    const initialCalls = fetchMock.mock.calls.length;
    fireEvent.click(screen.getByTestId('OPEN_PROMPT_PLAYBOOKS_BTN'));

    expect(screen.getByTestId('PROMPT_PLAYBOOKS_DRAWER')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('PLAYBOOK_TAB_surgical-fix-regression-lock'));
    fireEvent.change(screen.getByTestId('PLAYBOOK_BUG_SELECT'), {
      target: { value: SAMPLE_BUG.reportId },
    });

    const textarea = screen.getByTestId('PLAYBOOK_PROMPT_TEXTAREA') as HTMLTextAreaElement;
    expect(textarea.readOnly).toBe(true);
    expect(textarea.value).toContain('Fix MW-472');
    expect(textarea.value).toContain('mw_telemetry_4y1htt131xk');

    fireEvent.click(screen.getByTestId('COPY_PLAYBOOK_PROMPT_BTN'));
    await waitFor(() => expect(writeTextMock).toHaveBeenCalledWith(textarea.value));
    expect(fetchMock.mock.calls.length).toBe(initialCalls);
  });
});
