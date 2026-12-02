import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { adminAuth } from '@/lib/firebase-admin';
import { verifyAuthToken } from '@/lib/auth-verification';
import { SESSION_COOKIE_NAME } from '@/lib/constants';
import { APP_VERSION } from '@/config/version';

const TURN_TTL_SECONDS = 14400; // 4 hours
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT_MAX_MINTS = 30;

const ipMintBucket = new Map<string, { count: number; resetAt: number }>();

const VALID_STUDIO_LENS_SESSION_RE =
  /^solo-remote-(first_flight_rehearsal|[A-Za-z0-9_-]{8,128})-host$/;

export function buildFallbackStunServers(): RTCIceServer[] {
  const servers: RTCIceServer[] = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
  ];
  const staticTurnUrl = process.env.NEXT_PUBLIC_TURN_URL?.trim();
  if (staticTurnUrl) {
    servers.push({
      urls: staticTurnUrl,
      ...(process.env.NEXT_PUBLIC_TURN_USERNAME
        ? { username: process.env.NEXT_PUBLIC_TURN_USERNAME }
        : {}),
      ...(process.env.NEXT_PUBLIC_TURN_CREDENTIAL
        ? { credential: process.env.NEXT_PUBLIC_TURN_CREDENTIAL }
        : {}),
    });
  }
  return servers;
}

function checkRateLimit(clientKey: string): boolean {
  const now = Date.now();
  if (ipMintBucket.size > 500) {
    ipMintBucket.forEach((v, k) => {
      if (now > v.resetAt) ipMintBucket.delete(k);
    });
  }
  const existing = ipMintBucket.get(clientKey);
  if (!existing || now > existing.resetAt) {
    ipMintBucket.set(clientKey, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }
  if (existing.count >= RATE_LIMIT_MAX_MINTS) {
    return false;
  }
  existing.count += 1;
  return true;
}

async function verifyStudioTurnCaller(
  req: NextRequest,
  sessionId?: string | null
): Promise<{ authorised: boolean; method?: 'bearer' | 'session_cookie' | 'studio_lens_session' }> {
  // 1. Verify Firebase Bearer ID token
  const authHeader = req.headers.get('authorization') || '';
  if (authHeader.toLowerCase().startsWith('bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) {
      try {
        if (adminAuth) {
          await adminAuth.verifyIdToken(token);
          return { authorised: true, method: 'bearer' };
        }
      } catch {
        // Fall through to jose JWT verification
      }
      try {
        await verifyAuthToken(token);
        return { authorised: true, method: 'bearer' };
      } catch {
        // Fall through to cookie / lens session checks
      }
    }
  }

  // 2. Verify Studio HTTP-only session cookie
  try {
    const cookieStore = await cookies();
    const sessionCookie = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (sessionCookie && adminAuth) {
      await adminAuth.verifySessionCookie(sessionCookie, false);
      return { authorised: true, method: 'session_cookie' };
    }
  } catch {
    // Fall through to mobile QR lens session check
  }

  // 3. Allow valid active Studio QR Lens sessionId (for mobile browsers scanning the QR code without login)
  const trimmedSession = String(sessionId || '').trim();
  if (trimmedSession && VALID_STUDIO_LENS_SESSION_RE.test(trimmedSession)) {
    return { authorised: true, method: 'studio_lens_session' };
  }

  return { authorised: false };
}

function normaliseCloudflareIceServers(rawIceServers: unknown): RTCIceServer[] {
  const baseStun: RTCIceServer[] = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
  ];

  const entries = Array.isArray(rawIceServers)
    ? rawIceServers
    : rawIceServers && typeof rawIceServers === 'object'
    ? [rawIceServers]
    : [];

  const relayEntries: RTCIceServer[] = [];

  for (const item of entries) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const rawUrls = rec.urls;
    const urlList = Array.isArray(rawUrls)
      ? rawUrls.map((u) => String(u).trim()).filter(Boolean)
      : typeof rawUrls === 'string' && rawUrls.trim()
      ? [rawUrls.trim()]
      : [];
    if (urlList.length === 0) continue;

    const username = typeof rec.username === 'string' ? rec.username : undefined;
    const credential = typeof rec.credential === 'string' ? rec.credential : undefined;

    // Skip pure STUN entries already covered by baseStun
    if (!username && !credential && urlList.every((u) => u.startsWith('stun:'))) {
      continue;
    }

    // Ensure port 443 TLS + port 3478 UDP/TCP are present for Cloudflare TURN keys
    const enrichedUrls = [...urlList];
    const isCloudflareTurn = enrichedUrls.some((u) => u.includes('turn.cloudflare.com'));
    if (isCloudflareTurn && username && credential) {
      if (!enrichedUrls.includes('turns:turn.cloudflare.com:443?transport=tcp')) {
        enrichedUrls.push('turns:turn.cloudflare.com:443?transport=tcp');
      }
      if (
        !enrichedUrls.includes('turn:turn.cloudflare.com:3478?transport=udp') &&
        !enrichedUrls.includes('turn:turn.cloudflare.com:3478')
      ) {
        enrichedUrls.push('turn:turn.cloudflare.com:3478?transport=udp');
      }
    }

    relayEntries.push({
      urls: enrichedUrls.length === 1 ? enrichedUrls[0] : enrichedUrls,
      ...(username ? { username } : {}),
      ...(credential ? { credential } : {}),
    });
  }

  return relayEntries.length > 0 ? [...baseStun, ...relayEntries] : buildFallbackStunServers();
}

export async function GET() {
  const keyId = process.env.CLOUDFLARE_TURN_KEY_ID?.trim();
  const apiToken = process.env.CLOUDFLARE_TURN_API_TOKEN?.trim();
  const staticTurn = process.env.NEXT_PUBLIC_TURN_URL?.trim();

  return NextResponse.json({
    status: 'online',
    endpoint: '/api/studio/turn',
    method: 'POST',
    description:
      'Mints ephemeral Cloudflare Realtime TURN ICE servers (TTL 14400s, port 443 TLS + 3478 UDP/TCP) for Studio Wireless Lens Bridge.',
    usage: 'POST JSON { "sessionId": "solo-remote-<memoryId>-host" } with Firebase Bearer token, session cookie, or active Studio QR session.',
    turnConfigured: Boolean((keyId && apiToken) || staticTurn),
    ttlSeconds: TURN_TTL_SECONDS,
    version: APP_VERSION,
  });
}

export async function POST(req: NextRequest) {
  let bodySessionId: string | null = null;
  try {
    const body = await req.json();
    if (body && typeof body.sessionId === 'string') {
      bodySessionId = body.sessionId;
    }
  } catch {
    // Allow empty body when authenticated via Bearer token or session cookie
  }

  const querySessionId = req.nextUrl?.searchParams?.get('sessionId') ?? null;
  const sessionId = bodySessionId || querySessionId;

  const authCheck = await verifyStudioTurnCaller(req, sessionId);
  if (!authCheck.authorised) {
    return NextResponse.json(
      { error: 'Unauthorised Studio TURN credential request.' },
      { status: 401 }
    );
  }

  const forwardedFor = req.headers.get('x-forwarded-for') || 'local';
  const clientIp = forwardedFor.split(',')[0].trim() || 'local';
  if (!checkRateLimit(clientIp)) {
    return NextResponse.json(
      {
        iceServers: buildFallbackStunServers(),
        turnConfigured: Boolean(process.env.NEXT_PUBLIC_TURN_URL?.trim()),
        provider: 'stun-rate-limited-fallback',
      },
      { status: 200 }
    );
  }

  const keyId = process.env.CLOUDFLARE_TURN_KEY_ID?.trim();
  const apiToken = process.env.CLOUDFLARE_TURN_API_TOKEN?.trim();

  if (!keyId || !apiToken) {
    const fallback = buildFallbackStunServers();
    return NextResponse.json({
      iceServers: fallback,
      turnConfigured: Boolean(process.env.NEXT_PUBLIC_TURN_URL?.trim()),
      provider: process.env.NEXT_PUBLIC_TURN_URL?.trim() ? 'static-turn' : 'stun-fallback',
      ttlSeconds: TURN_TTL_SECONDS,
    });
  }

  try {
    const cfRes = await fetch(
      `https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(keyId)}/credentials/generate-ice-servers`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ ttl: TURN_TTL_SECONDS }),
        cache: 'no-store',
      }
    );

    if (!cfRes.ok) {
      console.warn(`[StudioTURN] Cloudflare TURN mint returned HTTP ${cfRes.status}; falling back to STUN.`);
      return NextResponse.json({
        iceServers: buildFallbackStunServers(),
        turnConfigured: Boolean(process.env.NEXT_PUBLIC_TURN_URL?.trim()),
        provider: 'stun-fallback',
        ttlSeconds: TURN_TTL_SECONDS,
      });
    }

    const cfPayload = (await cfRes.json()) as { iceServers?: unknown };
    const iceServers = normaliseCloudflareIceServers(cfPayload?.iceServers);
    const hasRelay = iceServers.some((s) =>
      (Array.isArray(s.urls) ? s.urls : [s.urls]).some(
        (u) => String(u).startsWith('turn:') || String(u).startsWith('turns:')
      )
    );

    return NextResponse.json({
      iceServers,
      turnConfigured: hasRelay,
      provider: hasRelay ? 'cloudflare-realtime-turn' : 'stun-fallback',
      ttlSeconds: TURN_TTL_SECONDS,
    });
  } catch (err) {
    console.warn('[StudioTURN] Cloudflare TURN credential fetch failed; falling back to STUN:', err);
    return NextResponse.json({
      iceServers: buildFallbackStunServers(),
      turnConfigured: Boolean(process.env.NEXT_PUBLIC_TURN_URL?.trim()),
      provider: 'stun-fallback',
      ttlSeconds: TURN_TTL_SECONDS,
    });
  }
}
