import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { NextRequest } from 'next/server';
import { render, fireEvent, waitFor } from '@testing-library/react';
import { STUDIO_EMAILS, STUDIO_EMAIL_SENDERS } from '@/config/emailConfig';

const mockRequireAdminSession = vi.fn();
const mockUpsertPrelaunchTesterForGift = vi.fn();
const mockResendSend = vi.fn();
const mockToastError = vi.fn();
const mockToastSuccess = vi.fn();
const mockVoucherStore = new Map<string, Record<string, any>>();

vi.mock('@/lib/session', () => ({
  requireAdminSession: (...args: any[]) => mockRequireAdminSession(...args),
}));

vi.mock('@/lib/prelaunch', () => ({
  upsertPrelaunchTesterForGift: (...args: any[]) => mockUpsertPrelaunchTesterForGift(...args),
}));

vi.mock('@/actions/aiWeaver', () => ({
  checkAndPolishGrammar: vi.fn(),
}));

vi.mock('resend', () => ({
  Resend: class {
    emails = {
      send: (...args: any[]) => mockResendSend(...args),
    };
  },
}));

vi.mock('sonner', () => ({
  toast: {
    error: (...args: any[]) => mockToastError(...args),
    success: (...args: any[]) => mockToastSuccess(...args),
    info: vi.fn(),
  },
}));

vi.mock('@/lib/firebaseAdmin', () => ({
  adminDb: {
    collection: (name: string) => ({
      doc: (id: string) => ({
        get: async () => {
          const data = mockVoucherStore.get(`${name}/${id}`);
          return {
            exists: Boolean(data),
            data: () => data,
          };
        },
        set: async (payload: Record<string, any>) => {
          const existing = mockVoucherStore.get(`${name}/${id}`) || {};
          mockVoucherStore.set(`${name}/${id}`, { ...existing, ...payload });
        },
      }),
    }),
  },
}));

describe('Wave 1: Admin Voucher Send-Email P0 Auth, State & UI Error Toast Guardrails', () => {
  const originalFetch = global.fetch;
  const originalResendKey = process.env.RESEND_API_KEY;
  const originalFrom = process.env.RESEND_FROM_EMAIL;

  beforeEach(() => {
    vi.clearAllMocks();
    mockVoucherStore.clear();
    process.env.RESEND_API_KEY = 're_test_wave1_mock';
    delete process.env.RESEND_FROM_EMAIL;
    mockRequireAdminSession.mockResolvedValue({
      authorized: true,
      session: { uid: 'admin-1', email: 'nareshmepani@googlemail.com', isAdmin: true, mfaVerified: true },
    });
    mockUpsertPrelaunchTesterForGift.mockResolvedValue(undefined);
    mockResendSend.mockResolvedValue({ data: { id: 'resend_msg_wave1_001' }, error: null });
  });

  afterEach(() => {
    global.fetch = originalFetch;
    if (originalResendKey === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = originalResendKey;
    if (originalFrom === undefined) delete process.env.RESEND_FROM_EMAIL;
    else process.env.RESEND_FROM_EMAIL = originalFrom;
  });

  it('rejects unauthenticated requests (401) and cross-origin mutations (403) before touching Firestore or Resend', async () => {
    const { POST } = await import('@/app/api/admin/vouchers/send-email/route');

    mockRequireAdminSession.mockResolvedValueOnce({
      authorized: false,
      status: 401,
      error: 'Unauthorised: Admin session required. Please sign in.',
    });

    const unauthReq = new NextRequest('https://memoryweaver.studio/api/admin/vouchers/send-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'https://memoryweaver.studio' },
      body: JSON.stringify({ code: 'MW-VAULT-ABCD-1234', recipientEmail: 'family@example.com' }),
    });
    const unauthRes = await POST(unauthReq);
    expect(unauthRes.status).toBe(401);
    expect(mockResendSend).not.toHaveBeenCalled();

    const evilOriginReq = new NextRequest('https://memoryweaver.studio/api/admin/vouchers/send-email', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://evil.example.com',
        'Sec-Fetch-Site': 'cross-site',
      },
      body: JSON.stringify({ code: 'MW-VAULT-ABCD-1234', recipientEmail: 'family@example.com' }),
    });
    const originRes = await POST(evilOriginReq);
    expect(originRes.status).toBe(403);
    expect(mockResendSend).not.toHaveBeenCalled();
  });

  it('fails closed with 404 for unknown voucher and 409 for already redeemed/revoked vouchers before Resend send', async () => {
    const { POST } = await import('@/app/api/admin/vouchers/send-email/route');

    const missingReq = new NextRequest('https://memoryweaver.studio/api/admin/vouchers/send-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'https://memoryweaver.studio' },
      body: JSON.stringify({ code: 'MW-MISSING-0001', recipientEmail: 'family@example.com' }),
    });
    const missingRes = await POST(missingReq);
    expect(missingRes.status).toBe(404);
    expect(mockResendSend).not.toHaveBeenCalled();

    mockVoucherStore.set('gift_vouchers/MW-CLAIMED-0002', { status: 'redeemed' });
    const redeemedReq = new NextRequest('https://memoryweaver.studio/api/admin/vouchers/send-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'https://memoryweaver.studio' },
      body: JSON.stringify({ code: 'MW-CLAIMED-0002', recipientEmail: 'family@example.com' }),
    });
    const redeemedRes = await POST(redeemedReq);
    expect(redeemedRes.status).toBe(409);
    expect(mockResendSend).not.toHaveBeenCalled();
  });

  it('HTML-escapes fields, uses concierge@memoryweaver.studio, persists receipt, and syncs prelaunch tester on unredeemed vouchers', async () => {
    const { POST } = await import('@/app/api/admin/vouchers/send-email/route');
    mockVoucherStore.set('gift_vouchers/MW-VAULT-9A8B', { status: 'unredeemed', tier: 'generational_vault' });

    const req = new NextRequest('https://memoryweaver.studio/api/admin/vouchers/send-email', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://memoryweaver.studio',
        'Sec-Fetch-Site': 'same-origin',
      },
      body: JSON.stringify({
        code: 'mw-vault-9a8b',
        recipientEmail: 'Grandma@Example.com',
        recipientName: 'Ba <script>alert(1)</script>',
        giverName: 'Naresh & Family',
        giftMessage: 'Share your stories & <love>',
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.ok).toBe(true);
    expect(json.resendMessageId).toBe('resend_msg_wave1_001');

    expect(mockResendSend).toHaveBeenCalledWith(
      expect.objectContaining({
        from: STUDIO_EMAIL_SENDERS.CONCIERGE,
        replyTo: STUDIO_EMAILS.CONCIERGE,
        to: ['grandma@example.com'],
        html: expect.stringContaining('&lt;script&gt;alert(1)&lt;/script&gt;'),
      })
    );

    const saved = mockVoucherStore.get('gift_vouchers/MW-VAULT-9A8B');
    expect(saved?.recipientEmail).toBe('grandma@example.com');
    expect(saved?.resendMessageId).toBe('resend_msg_wave1_001');
    expect(typeof saved?.emailSentAt).toBe('number');
    expect(mockUpsertPrelaunchTesterForGift).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ email: 'grandma@example.com' })
    );
  });

  it('VoucherMintingConsole surfaces toast.error when /api/admin/vouchers/send-email returns 409 without marking Email Sent', async () => {
    const { VoucherMintingConsole } = await import('@/components/admin/VoucherMintingConsole');

    global.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/api/gift/create')) {
        return new Response(JSON.stringify({ code: 'MW-VAULT-ERR1', tier: 'generational_vault' }), {
          status: 200,
        });
      }
      if (url.includes('/api/admin/vouchers/send-email')) {
        return new Response(
          JSON.stringify({ ok: false, error: 'Voucher pass MW-VAULT-ERR1 is already redeemed.' }),
          { status: 409 }
        );
      }
      return new Response(JSON.stringify({}), { status: 404 });
    }) as any;

    const view = render(React.createElement(VoucherMintingConsole));

    fireEvent.change(view.getByTestId('VOUCHER_RECIPIENT_EMAIL_INPUT'), {
      target: { value: 'auntie@example.com' },
    });
    fireEvent.click(view.getByText('Mint Custom Voucher Pass'));

    await waitFor(() => {
      expect(view.getByText('MW-VAULT-ERR1')).toBeDefined();
    });

    const sendBtn = view.getByText('Send Gift Email');
    fireEvent.click(sendBtn);

    await waitFor(() => {
      expect(mockToastError).toHaveBeenCalledWith(
        'Could not send gift email',
        expect.objectContaining({
          description: expect.stringContaining('already redeemed'),
        })
      );
    });
    expect(view.queryByText('Email Sent ✓')).toBeNull();
    view.unmount();
  });
});
