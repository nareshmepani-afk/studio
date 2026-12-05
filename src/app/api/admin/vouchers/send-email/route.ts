import { NextRequest, NextResponse } from 'next/server';
import { Resend } from 'resend';
import { adminDb } from '@/lib/firebaseAdmin';
import { resolvePublicAppUrl } from '@/config/environment';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const code = String(body?.code || '').trim().toUpperCase();
    const recipientEmail = String(body?.recipientEmail || '').trim();
    const recipientName = String(body?.recipientName || 'Storyteller').trim();
    const giverName = String(body?.giverName || 'Your Family').trim();
    const giftMessage = String(body?.giftMessage || '').trim();

    if (!code || !recipientEmail) {
      return NextResponse.json(
        { error: 'Voucher code and recipientEmail are required.' },
        { status: 400 }
      );
    }

    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: 'Email service (Resend) is not configured.' },
        { status: 503 }
      );
    }
    const resend = new Resend(apiKey);
    const fromEmail = process.env.RESEND_FROM_EMAIL || 'Memory Weaver <concierge@memoryweaver.studio>';

    const unboxingUrl = `${resolvePublicAppUrl()}/unboxing/${code}`;
    const plainText = [
      `Welcome, ${recipientName}`,
      '',
      giftMessage || 'Your memories are the foundation of our family.',
      '',
      `Open Your Heirloom Pass: ${unboxingUrl}`,
      `Pass Code: ${code}`,
    ].join('\n');

    const { data, error } = await resend.emails.send({
      from: fromEmail,
      replyTo: 'concierge@memoryweaver.studio',
      to: [recipientEmail],
      subject: `${giverName} has gifted you a Memory Weaver Heirloom`,
      text: plainText,
      html: `<div style="font-family:Georgia,serif;max-width:560px;margin:0 auto;padding:24px;background:#0c0a09;color:#f5f5f4;border-radius:12px;">
        <h2 style="color:#fbbf24;margin-bottom:12px;">Welcome, ${recipientName}</h2>
        <p style="line-height:1.6;color:#d6d3d1;">${giftMessage || 'Your memories are the foundation of our family.'}</p>
        <p style="margin:24px 0;">
          <a href="${unboxingUrl}" style="display:inline-block;padding:12px 24px;background:#f59e0b;color:#0c0a09;text-decoration:none;font-weight:bold;border-radius:8px;">Open Your Heirloom Pass</a>
        </p>
        <p style="font-size:12px;color:#78716c;">Pass Code: ${code}</p>
      </div>`,
    });

    if (error) {
      return NextResponse.json({ error: error.message || 'Resend dispatch failed.' }, { status: 502 });
    }

    const emailSentAt = Date.now();
    const resendMessageId = data?.id || null;

    if (adminDb) {
      await adminDb.collection('gift_vouchers').doc(code).set(
        {
          emailSentAt,
          resendMessageId,
          recipientEmail,
        },
        { merge: true }
      );
    }

    return NextResponse.json({ ok: true, emailSentAt, resendMessageId });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to send gift email.' }, { status: 500 });
  }
}
