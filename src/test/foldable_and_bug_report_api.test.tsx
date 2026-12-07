import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { NextRequest } from 'next/server';

const pushMock = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock }),
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

const submitBugReportMock = vi.fn();
vi.mock('@/lib/bugReportService', () => ({
  submitBugReport: (...args: any[]) => submitBugReportMock(...args),
}));

import { PromptCard } from '@/components/prompts/PromptCard';
import { BugReportModal } from '@/components/studio/overlays/BugReportModal';
import { GET, POST } from '@/app/api/bugs/report/route';

describe('MW-475 Foldable Routing & bug_1796646717473_2zg6br Stateless Bug API', () => {
  const originalWidth = window.innerWidth;
  const originalHeight = window.innerHeight;

  beforeEach(() => {
    pushMock.mockReset();
    submitBugReportMock.mockReset();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: originalWidth });
    Object.defineProperty(window, 'innerHeight', { writable: true, configurable: true, value: originalHeight });
  });

  it('regression MW-475: PromptCard routes unfolded Samsung Fold (673x748) to Soundstage and rotated landscape phone (844x390) to Fireside', () => {
    // 1. Unfolded Samsung Z Fold (673x748): should route to Soundstage (not Fireside)
    Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: 673 });
    Object.defineProperty(window, 'innerHeight', { writable: true, configurable: true, value: 748 });

    const { rerender } = render(
      <PromptCard
        promptId="p1"
        promptText="A Child of Two Worlds"
        storyScript="Script"
        isCompleted={false}
        isFlaggedForReuse={false}
        onStartChapter={vi.fn()}
        onToggleFlagPrompt={vi.fn()}
        canAccess={true}
      />
    );

    const links = document.querySelectorAll('a');
    expect(links[0]?.getAttribute('href')).toBe('/studio/production/p1');

    // 2. Rotated landscape smartphone (844x390): height < 500 -> should route to Fireside
    Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: 844 });
    Object.defineProperty(window, 'innerHeight', { writable: true, configurable: true, value: 390 });
    fireEvent(window, new Event('resize'));

    rerender(
      <PromptCard
        promptId="p1"
        promptText="A Child of Two Worlds"
        storyScript="Script"
        isCompleted={false}
        isFlaggedForReuse={false}
        onStartChapter={vi.fn()}
        onToggleFlagPrompt={vi.fn()}
        canAccess={true}
      />
    );

    const updatedLinks = document.querySelectorAll('a');
    expect(updatedLinks[0]?.getAttribute('href')).toBe('/studio/fireside?id=p1');
  });

  it('regression bug_1796646717473_2zg6br: GET & POST /api/bugs/report validate payload and delegate to submitBugReport', async () => {
    const getRes = await GET();
    expect(getRes.status).toBe(200);
    const getJson = await getRes.json();
    expect(getJson.status).toBe('online');
    expect(getJson.endpoint).toBe('/api/bugs/report');

    const badReq = new NextRequest('https://memoryweaver.studio/api/bugs/report', {
      method: 'POST',
      body: JSON.stringify({ description: '   ' }),
    });
    const badRes = await POST(badReq);
    expect(badRes.status).toBe(400);

    submitBugReportMock.mockResolvedValue({
      success: true,
      reportId: 'bug_test_123',
      message: 'Bug report logged to triage queue.',
    });

    const goodReq = new NextRequest('https://memoryweaver.studio/api/bugs/report', {
      method: 'POST',
      headers: { host: 'memoryweaver.studio' },
      body: JSON.stringify({
        description: 'Fold auto-switch test',
        diagnostics: {
          traceId: 'mw_telemetry_test',
          userId: 'u1',
          userEmail: 'tester@example.com',
          userAgent: 'TestAgent',
          path: '/studio',
          timestamp: '2026-12-07T12:00:00.000Z',
          version: 'v1.1.0-beta',
        },
      }),
    });
    const goodRes = await POST(goodReq);
    expect(goodRes.status).toBe(200);
    const goodJson = await goodRes.json();
    expect(goodJson).toEqual({
      success: true,
      reportId: 'bug_test_123',
      message: 'Bug report logged to triage queue.',
    });
    expect(submitBugReportMock).toHaveBeenCalledWith(
      expect.objectContaining({ description: 'Fold auto-switch test' }),
      'memoryweaver.studio'
    );
  });

  it('regression bug_1796646717473_2zg6br: BugReportModal submits via POST /api/bugs/report with viewport telemetry instead of Server Action', async () => {
    Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: 673 });
    Object.defineProperty(window, 'innerHeight', { writable: true, configurable: true, value: 748 });
    Object.defineProperty(window, 'devicePixelRatio', { writable: true, configurable: true, value: 2 });
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      configurable: true,
      value: vi.fn((q: string) => ({ matches: q === '(pointer: coarse)' })),
    });

    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          success: true,
          reportId: 'bug_rest_999',
          message: 'Bug report logged to triage queue.',
        }),
        { status: 200 }
      )
    );
    vi.stubGlobal('fetch', fetchMock);

    const onCloseMock = vi.fn();
    render(
      <BugReportModal
        isOpen={true}
        onClose={onCloseMock}
        user={{ uid: 'u1', email: 'tester@example.com' }}
      />
    );

    const textarea = screen.getByPlaceholderText(/What action did you perform/i);
    fireEvent.change(textarea, { target: { value: 'Mobile camera check' } });
    fireEvent.submit(textarea.closest('form')!);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/bugs/report',
      expect.objectContaining({ method: 'POST' })
    );
    const sentBody = JSON.parse((fetchMock.mock.calls[0] as any)[1].body);
    expect(sentBody.diagnostics.viewport).toBe('673x748 @2x | touch | unfolded-foldable');
    await waitFor(() => expect(onCloseMock).toHaveBeenCalled());

    const middlewareSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/middleware.ts'),
      'utf8'
    );
    expect(middlewareSrc).toContain("pathname.startsWith('/api/bugs/')");
  });
});
