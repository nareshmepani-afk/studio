import { NextRequest, NextResponse } from 'next/server';
import { Resend } from 'resend';
import { STUDIO_EMAILS, STUDIO_EMAIL_SENDERS } from '@/config/emailConfig';
import { resolvePublicAppUrl } from '@/config/environment';
import { assertSameOriginMutation } from '@/lib/adminOriginGuard';
import { adminDb } from '@/lib/firebaseAdmin';
import { upsertPrelaunchTesterForGift } from '@/lib/prelaunch';
import { requireAdminSession } from '@/lib/session';

export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate',
};

const SIMPLE_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function POST(req: NextRequest) {
  try {
    // INVARIANT (Wave 1 P0 Security): Fail-closed Admin MFA session + same-origin CSRF verification before reading/mutating voucher state or calling Resend.
    const authResult = await requireAdminSession();
    if (!authResult.authorized) {
      return NextResponse.json(
        { ok: false, success: false, error: authResult.error },
        { status: authResult.status, headers: NO_STORE_HEADERS }
      );
    }

    const originBlocked = assertSameOriginMutation(req, NO_STORE_HEADERS);
    if (originBlocked) return originBlocked;

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json(
        { ok: false, success: false, error: 'Invalid JSON request body.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const code = String(body?.code || '').replace(/[\r\n]+/g, '').trim().toUpperCase();
    const cleanEmail = String(body?.recipientEmail || '').replace(/[\r\n]+/g, '').trim().toLowerCase();
    const recipientName =
      String(body?.recipientName || 'Storyteller').replace(/[\r\n]+/g, ' ').trim() || 'Storyteller';
    const giverName =
      String(body?.giverName || 'Your Family').replace(/[\r\n]+/g, ' ').trim() || 'Your Family';
    const giftMessage = String(body?.giftMessage || '').trim();

    if (!code || !cleanEmail || !SIMPLE_EMAIL_RE.test(cleanEmail)) {
      return NextResponse.json(
        { ok: false, success: false, error: 'Valid voucher code and recipientEmail are required.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    // INVARIANT (Wave 1 Integrity): Require initialized adminDb and verify gift_vouchers/{code} exists & is unredeemed BEFORE dispatching Resend email.
    if (!adminDb) {
      return NextResponse.json(
        { ok: false, success: false, error: 'Database not initialised.' },
        { status: 503, headers: NO_STORE_HEADERS }
      );
    }

    const voucherRef = adminDb.collection('gift_vouchers').doc(code);
    const voucherSnap = await voucherRef.get();
    if (!voucherSnap.exists) {
      return NextResponse.json(
        { ok: false, success: false, error: `Voucher pass ${code} was not found.` },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    const voucherData = (voucherSnap.data() || {}) as { status?: string };
    if (voucherData.status !== 'unredeemed') {
      return NextResponse.json(
        {
          ok: false,
          success: false,
          error: `Voucher pass ${code} is already ${voucherData.status || 'unavailable'} and cannot be emailed.`,
        },
        { status: 409, headers: NO_STORE_HEADERS }
      );
    }

    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { ok: false, success: false, error: 'Email service (Resend) is not configured.' },
        { status: 503, headers: NO_STORE_HEADERS }
      );
    }

    const resend = new Resend(apiKey);
    const fromEmail = process.env.RESEND_FROM_EMAIL || STUDIO_EMAIL_SENDERS.CONCIERGE;

    const unboxingUrl = `${resolvePublicAppUrl()}/unboxing/${encodeURIComponent(code)}`;
    const fallbackMessage = 'Your memories are the foundation of our family.';
    const effectiveMessage = giftMessage || fallbackMessage;

    const safeRecipientName = escapeHtml(recipientName);
    const safeGiftMessage = escapeHtml(effectiveMessage);
    const safeCode = escapeHtml(code);
    const safeUnboxingUrl = escapeHtml(unboxingUrl);

    const plainText = [
      `Welcome, ${recipientName}`,
      '',
      effectiveMessage,
      '',
      `Open Your Heirloom Pass: ${unboxingUrl}`,
      `Pass Code: ${code}`,
    ].join('\n');

    const { data, error } = await resend.emails.send({
      from: fromEmail,
      replyTo: STUDIO_EMAILS.CONCIERGE,
      to: [cleanEmail],
      subject: `${giverName} has gifted you a Memory Weaver Heirloom`,
      text: plainText,
      html: `<div style="font-family:Georgia,serif;max-width:560px;margin:0 auto;padding:24px;background:#0c0a09;color:#f5f5f4;border-radius:12px;">
        <h2 style="color:#fbbf24;margin-bottom:12px;">Welcome, ${safeRecipientName}</h2>
        <p style="line-height:1.6;color:#d6d3d1;">${safeGiftMessage}</p>
        <p style="margin:24px 0;">
          <a href="${safeUnboxingUrl}" style="display:inline-block;padding:12px 24px;background:#f59e0b;color:#0c0a09;text-decoration:none;font-weight:bold;border-radius:8px;">Open Your Heirloom Pass</a>
        </p>
        <p style="font-size:12px;color:#78716c;">Pass Code: ${safeCode}</p>
      </div>`,
    });

    if (error) {
      return NextResponse.json(
        { ok: false, success: false, error: error.message || 'Resend dispatch failed.' },
        { status: 502, headers: NO_STORE_HEADERS }
      );
    }

    const emailSentAt = Date.now();
    const resendMessageId = data?.id || null;

    await voucherRef.set(
      {
        emailSentAt,
        resendMessageId,
        recipientEmail: cleanEmail,
      },
      { merge: true }
    );

    try {
      await upsertPrelaunchTesterForGift(adminDb, {
        email: cleanEmail,
        name: recipientName,
      });
    } catch (prelaunchErr) {
      console.warn('[VoucherSendEmail] Non-blocking prelaunch tester sync warning:', prelaunchErr);
    }

    return NextResponse.json(
      { ok: true, success: true, emailSentAt, resendMessageId },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { ok: false, success: false, error: err?.message || 'Failed to send gift email.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
