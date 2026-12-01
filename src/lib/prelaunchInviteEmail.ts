import { Resend } from 'resend';
import { STUDIO_EMAIL_SENDERS } from '@/config/emailConfig';
import {
  isStagingProject,
  resolveProjectId,
  resolvePublicAppUrl,
  STAGING_APP_URL,
} from '@/config/environment';
import { computeSignedStagingInviteToken } from '@/lib/stagingAuth';

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function buildPrelaunchTesterInviteUrl(params: {
  email: string;
  name?: string;
  isStaging?: boolean;
  nowMs?: number;
}): Promise<string> {
  const isStaging =
    typeof params.isStaging === 'boolean'
      ? params.isStaging
      : isStagingProject(resolveProjectId());

  const baseUrl = (isStaging ? STAGING_APP_URL : resolvePublicAppUrl()).replace(/\/+$/, '');
  const url = new URL('/register', baseUrl);
  url.searchParams.set('email', params.email.trim().toLowerCase());
  if (params.name && params.name.trim()) {
    url.searchParams.set('name', params.name.trim());
  }

  if (isStaging) {
    const expiresAtMs = (params.nowMs ?? Date.now()) + SEVEN_DAYS_MS;
    const stageToken = await computeSignedStagingInviteToken(expiresAtMs);
    url.searchParams.set('stage_token', stageToken);
  }

  return url.toString();
}

export function renderPrelaunchTesterInviteEmail(params: {
  email: string;
  name?: string;
  inviteUrl: string;
  isStaging: boolean;
}): { subject: string; html: string } {
  const cleanEmail = escapeHtml(params.email.trim().toLowerCase());
  const greetingName = params.name?.trim() ? escapeHtml(params.name.trim()) : cleanEmail;
  const safeInviteUrl = escapeHtml(params.inviteUrl);
  const envBadge = params.isStaging ? '[STAGING PREVIEW] ' : '';

  const subject = `${envBadge}🎬 You're Invited to Test Memory Weaver Studio — 1-Click Access`;

  const html = `<!DOCTYPE html>
<html lang="en-GB">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#070709;color:#E5E5E5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#070709;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#111216;border:1px solid #2A261D;border-radius:20px;padding:36px 32px;">
          <tr>
            <td>
              <p style="margin:0 0 8px 0;font-size:11px;letter-spacing:0.18em;text-transform:uppercase;color:#F59E0B;font-weight:700;">
                Memory Weaver Studio ${params.isStaging ? '• Staging Preview' : '• Early Director Access'}
              </p>
              <h1 style="margin:0 0 16px 0;font-size:24px;line-height:1.3;color:#FFFFFF;font-family:Georgia,serif;font-weight:700;">
                Welcome aboard, ${greetingName}
              </h1>
              <p style="margin:0 0 16px 0;font-size:14px;line-height:1.65;color:#CBD5E1;">
                Your email address (<strong style="color:#FDE68A;">${cleanEmail}</strong>) has been authorised as an active Studio Tester with a complimentary <strong>Director Host Pass</strong>.
              </p>
              <p style="margin:0 0 24px 0;font-size:14px;line-height:1.65;color:#CBD5E1;">
                Click the button below to ${params.isStaging ? 'unlock the Staging preview automatically and ' : ''}open your pre-filled registration page:
              </p>
              <table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 0 24px 0;">
                <tr>
                  <td style="border-radius:12px;background-color:#F59E0B;">
                    <a href="${safeInviteUrl}" style="display:inline-block;padding:14px 26px;font-size:14px;font-weight:700;color:#0A0A0A;text-decoration:none;border-radius:12px;">
                      Accept Invite &amp; Create Account &rarr;
                    </a>
                  </td>
                </tr>
              </table>
              ${
                params.isStaging
                  ? `<div style="margin:0 0 20px 0;padding:14px 16px;border-radius:12px;background-color:#181920;border:1px solid #2E3240;font-size:12px;line-height:1.6;color:#94A3B8;">
                      <strong style="color:#FBBF24;">Tip for other browsers or mobile devices:</strong>
                      This 1-click link automatically unlocks the Staging perimeter for 30 days. If you ever open <code style="color:#E2E8F0;">${STAGING_APP_URL}/register</code> directly and see the Staging lock screen, simply enter your invited email (<strong style="color:#FFFFFF;">${cleanEmail}</strong>) to unlock immediately.
                    </div>`
                  : ''
              }
              <p style="margin:0;font-size:12px;line-height:1.6;color:#64748B;word-break:break-all;">
                Direct link: <a href="${safeInviteUrl}" style="color:#F59E0B;text-decoration:underline;">${safeInviteUrl}</a>
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return { subject, html };
}

export interface TesterInviteDispatchResult {
  inviteUrl: string;
  sent: boolean;
  status: 'DELIVERED' | 'SIMULATED' | 'FAILED';
  messageId?: string;
  error?: string;
}

export async function dispatchPrelaunchTesterInviteEmail(params: {
  email: string;
  name?: string;
  isStaging?: boolean;
  sendFn?: (payload: { from: string; to: string[]; subject: string; html: string }) => Promise<{
    data?: { id?: string } | null;
    error?: { message?: string } | null;
  }>;
}): Promise<TesterInviteDispatchResult> {
  const isStaging =
    typeof params.isStaging === 'boolean'
      ? params.isStaging
      : isStagingProject(resolveProjectId());

  const inviteUrl = await buildPrelaunchTesterInviteUrl({
    email: params.email,
    name: params.name,
    isStaging,
  });

  const { subject, html } = renderPrelaunchTesterInviteEmail({
    email: params.email,
    name: params.name,
    inviteUrl,
    isStaging,
  });

  // Never send real outbound network emails during automated Vitest suites unless sendFn is injected
  if (process.env.NODE_ENV === 'test' && !params.sendFn) {
    return {
      inviteUrl,
      sent: false,
      status: 'SIMULATED',
    };
  }

  const apiKey = process.env.RESEND_API_KEY;
  if (!params.sendFn && (!apiKey || apiKey === 're_123456789')) {
    return {
      inviteUrl,
      sent: false,
      status: 'SIMULATED',
    };
  }

  try {
    const sender = params.sendFn
      ? params.sendFn
      : async (payload: { from: string; to: string[]; subject: string; html: string }) => {
          const resend = new Resend(apiKey);
          return resend.emails.send(payload);
        };

    const res = await sender({
      from: STUDIO_EMAIL_SENDERS.STUDIO,
      to: [params.email.trim().toLowerCase()],
      subject,
      html,
    });

    if (res?.error) {
      return {
        inviteUrl,
        sent: false,
        status: 'FAILED',
        error: res.error.message || 'Resend API error',
      };
    }

    return {
      inviteUrl,
      sent: true,
      status: 'DELIVERED',
      messageId: res?.data?.id,
    };
  } catch (err: any) {
    return {
      inviteUrl,
      sent: false,
      status: 'FAILED',
      error: err?.message || 'Failed to send tester invitation email',
    };
  }
}
