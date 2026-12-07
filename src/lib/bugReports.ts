import { PRODUCTION_APP_URL, STAGING_APP_URL, resolvePublicAppUrl } from '@/config/environment';
import type {
  AdminCheckResultsMap,
  AdminEvidenceAttachment,
} from '@/types/adminVerification';

export const BUG_REPORT_STATUSES = ['OPEN', 'TRIAGED', 'FIXED_ON_DEV', 'VERIFIED'] as const;

export type BugReportStatus = (typeof BUG_REPORT_STATUSES)[number];

export interface BugReportRecord {
  reportId: string;
  traceId: string;
  userId: string;
  userEmail: string;
  path: string;
  appVersion: string;
  userAgent: string;
  viewport?: string | null;
  title?: string | null;
  description: string;
  testSteps?: string[];
  verificationChecks?: string[];
  checkedIndices?: number[];
  checkResults?: AdminCheckResultsMap;
  attachments?: AdminEvidenceAttachment[];
  founderFeedback?: string | null;
  consoleLog?: string | null;
  telemetryTrace?: string | null;
  status: BugReportStatus;
  createdAt: number;
  createdAtIso: string;
  updatedAt: number;
  updatedBy?: string;
  environmentHost: string;
  planeIssueId: string | null;
  resolutionNotes: string;
  fixedInCommitSha?: string | null;
  cardId?: number | null;
  source?: 'IN_APP_MODAL' | 'CHAT_TRIAGE' | string;
  planeClosedAt?: number | null;
  // INVARIANT (Dual-Lane Bug Sign-Off): Track origin environment and Production live smoke verification independently from DEV PASS.
  originEnv?: 'PROD' | 'STAGING';
  prodVerifiedStatus?: 'PENDING' | 'VERIFIED' | 'FAILED' | null;
  prodVerifiedSha?: string | null;
  prodVerifiedAtIso?: string | null;
}

// INVARIANT (Dual-Lane Bug Sign-Off): Identify [PROD] / [ENV: BOTH] bugs without hardcoding Staging origins; reserve PROD Smoke pending state strictly for newly VERIFIED cards so historical VERIFIED backlog remains untouched.
export function isProdOriginBug(
  report: Partial<
    Pick<
      BugReportRecord,
      'originEnv' | 'title' | 'description' | 'environmentHost'
    >
  >
): boolean {
  if (report.originEnv === 'PROD') return true;
  const title = (report.title || '').trim();
  const desc = (report.description || '').trim();
  const host = (report.environmentHost || '').trim().replace(/\/+$/, '');
  const prodHost = PRODUCTION_APP_URL.replace(/\/+$/, '');
  const stagingHost = STAGING_APP_URL.replace(/\/+$/, '');
  if (/^\[PROD\]/i.test(title) || /^\[PROD\]/i.test(desc)) return true;
  if (/\[ENV:\s*(?:PROD|BOTH)\]/i.test(title) || /\[ENV:\s*(?:PROD|BOTH)\]/i.test(desc)) {
    return true;
  }
  if (host && host === prodHost) return true;
  if (desc.includes(prodHost) && !desc.includes(stagingHost)) return true;
  return false;
}

export function isProdSmokePending(
  report: Pick<BugReportRecord, 'status' | 'prodVerifiedStatus'>
): boolean {
  if (report.status !== 'VERIFIED') return false;
  return report.prodVerifiedStatus === 'PENDING' || report.prodVerifiedStatus === 'FAILED';
}

// INVARIANT (Dual-Lane Bug Sign-Off): Probe PRODUCTION_APP_URL/api/version with a 2000ms timeout and 30s in-memory cache returning null on error so /admin?suite=bugs never stalls.
const LIVE_PROD_SHA_CACHE_TTL_MS = 30_000;
const LIVE_PROD_SHA_TIMEOUT_MS = 2_000;
let liveProdShaCache: { sha: string | null; fetchedAt: number } | null = null;

export function __resetLiveProdShaCacheForTests(): void {
  liveProdShaCache = null;
}

export async function fetchLiveProdSha(): Promise<string | null> {
  const now = Date.now();
  if (liveProdShaCache && now - liveProdShaCache.fetchedAt < LIVE_PROD_SHA_CACHE_TTL_MS) {
    return liveProdShaCache.sha;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), LIVE_PROD_SHA_TIMEOUT_MS);
  try {
    const res = await fetch(`${PRODUCTION_APP_URL.replace(/\/+$/, '')}/api/version`, {
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!res.ok) {
      liveProdShaCache = { sha: null, fetchedAt: now };
      return null;
    }
    const data = (await res.json().catch(() => null)) as { commitSha?: unknown } | null;
    const sha =
      typeof data?.commitSha === 'string' && data.commitSha.trim() ? data.commitSha.trim() : null;
    liveProdShaCache = { sha, fetchedAt: now };
    return sha;
  } catch {
    liveProdShaCache = { sha: null, fetchedAt: now };
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export interface DerivedBugCardPresentation {
  originEnv: 'PROD' | 'STAGING';
  stagingTestUrl: string;
  prodTestUrl: string;
  title: string;
  routeSlug: string;
  routePathname: string;
  exactRoute: string;
  fullTestUrl: string;
  testAccountEmail: string;
  testAccountUserId: string | null;
  testAccountSummary: string;
  testSteps: string[];
  verificationChecks: string[];
}

export function isValidBugReportStatus(value: unknown): value is BugReportStatus {
  return typeof value === 'string' && (BUG_REPORT_STATUSES as readonly string[]).includes(value);
}

export function generateBugReportId(now = Date.now()): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `bug_${now}_${rand}`;
}

export function sanitizeBugDeepLinkRoute(rawPath?: string | null): string {
  const trimmed = (rawPath || '/').trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) {
    return '/';
  }
  return trimmed;
}

/**
 * Returns true when a deep-link route targets a specific user-owned memory or screening
 * document (e.g. /studio/production/<id>, /review/<id>, /share/<id>, /cinema?id=...).
 */
export function requiresExplicitResourceOwnerAccount(rawPath?: string | null): boolean {
  const clean = sanitizeBugDeepLinkRoute(rawPath);
  const [pathname, query = ''] = clean.split('?');
  if (
    /^\/studio\/production\/[^/]+/.test(pathname) ||
    /^\/review\/[^/]+/.test(pathname) ||
    /^\/share\/[^/]+/.test(pathname)
  ) {
    return true;
  }
  if ((pathname === '/cinema' || pathname === '/cinema/tv') && /(?:^|&)id=[^&]+/.test(query)) {
    return true;
  }
  const firesideIdMatch = pathname === '/studio/fireside' ? query.match(/(?:^|&)id=([^&]+)/) : null;
  if (firesideIdMatch && !/^part-\d+/i.test(decodeURIComponent(firesideIdMatch[1]))) {
    return true;
  }
  return false;
}

/**
 * Fail-closed validator ensuring any user-owned test route explicitly records the
 * owning email and non-generic UID so /admin cards always tell the tester which account to sign into.
 */
export function validateBugReportTestAccount(params: {
  path?: string | null;
  userEmail?: string | null;
  userId?: string | null;
}): { valid: true } | { valid: false; error: string } {
  const cleanPath = sanitizeBugDeepLinkRoute(params.path);
  if (!requiresExplicitResourceOwnerAccount(cleanPath)) {
    return { valid: true };
  }
  const email = (params.userEmail || '').trim();
  const uid = (params.userId || '').trim();
  const isGenericUid =
    !uid ||
    uid === 'founder_chat' ||
    uid === 'founder' ||
    uid === 'guest' ||
    uid === 'anonymous' ||
    uid === 'system-admin' ||
    uid === 'unauthenticated';

  if (!email || !email.includes('@') || email === 'admin@memoryweaver.studio' || isGenericUid) {
    return {
      valid: false,
      error: `Route "${cleanPath}" targets a user-owned document and MUST specify explicit --email=<ownerEmail> and --user-id=<ownerUid> so /admin cards display which account to sign in with.`,
    };
  }
  return { valid: true };
}

export function formatPlaneBrowseUrl(
  planeIssueId?: string | null,
  workspaceSlug: string = 'memory-weaver-studio'
): string | null {
  const clean = (planeIssueId || '').trim().toUpperCase();
  if (!/^MW-\d+$/.test(clean)) return null;
  return `https://app.plane.so/${workspaceSlug}/browse/${clean}/`;
}

export function doesCommitShaMatchLive(
  fixedSha?: string | null,
  liveSha?: string | null
): boolean {
  const a = (fixedSha || '').trim().toLowerCase();
  const b = (liveSha || '').trim().toLowerCase();
  if (!a || !b) return false;
  const minLen = Math.min(a.length, b.length, 7);
  if (minLen < 6) return false;
  return a.startsWith(b.slice(0, minLen)) || b.startsWith(a.slice(0, minLen));
}

export function deriveBugCardPresentation(
  report: Partial<BugReportRecord>
): DerivedBugCardPresentation {
  // INVARIANT (Dual-Lane Bug Sign-Off): Resolve canonical Staging (Lane A) and Production (Lane B) URLs via environment helpers per Rule 62.5.
  const exactRoute = sanitizeBugDeepLinkRoute(report.path);
  const host = (report.environmentHost || resolvePublicAppUrl()).replace(/\/+$/, '');
  const fullTestUrl = `${host}${exactRoute}`;
  const originEnv = isProdOriginBug(report) ? 'PROD' : 'STAGING';
  const stagingTestUrl = `${STAGING_APP_URL.replace(/\/+$/, '')}${exactRoute}`;
  const prodTestUrl = `${PRODUCTION_APP_URL.replace(/\/+$/, '')}${exactRoute}`;

  const qIdx = exactRoute.indexOf('?');
  const routePathname = qIdx === -1 ? exactRoute : exactRoute.slice(0, qIdx) || '/';
  const routeSlug =
    routePathname === '/'
      ? 'home'
      : routePathname.replace(/^\/+/, '').replace(/\/+/g, '_');

  const rawTitle = (report.title || '').trim();
  let derivedTitle = rawTitle;
  if (!derivedTitle) {
    const cleanedDesc = (report.description || '')
      .replace(/^\[ENV:\s*[^\]]+\]\s*/i, '')
      .replace(/^MW-\d+\s*:\s*/i, '')
      .trim();
    const colonIdx = cleanedDesc.indexOf(':');
    if (colonIdx > 4 && colonIdx <= 72) {
      derivedTitle = cleanedDesc.slice(0, colonIdx).trim();
    } else if (cleanedDesc.length > 0) {
      derivedTitle =
        cleanedDesc.length > 84 ? `${cleanedDesc.slice(0, 81).trim()}...` : cleanedDesc;
    } else {
      derivedTitle = report.planeIssueId || report.reportId || 'Staging Verification Item';
    }
  }

  const rawEmail = (report.userEmail || '').trim();
  const rawUid = (report.userId || '').trim();
  const isGenericReporterUid =
    !rawUid || rawUid === 'founder_chat' || rawUid === 'guest' || rawUid === 'unauthenticated';

  let testAccountEmail = rawEmail || 'nareshmepani@hotmail.com';
  let testAccountUserId: string | null = isGenericReporterUid ? null : rawUid;

  if (routePathname.startsWith('/admin')) {
    testAccountEmail =
      rawEmail && (rawEmail.endsWith('@gmail.com') || rawEmail.endsWith('@googlemail.com'))
        ? rawEmail
        : 'nareshmepani@googlemail.com';
    testAccountUserId = isGenericReporterUid ? 'Admin / MFA Session' : rawUid;
  } else if (
    (routePathname === '/register' || routePathname.startsWith('/unboxing/')) &&
    isGenericReporterUid
  ) {
    testAccountEmail = 'Fresh / Incognito Invited Tester or Recipient Email';
    testAccountUserId = 'New or Unauthenticated Session';
  }

  const testAccountSummary = testAccountUserId
    ? `${testAccountEmail} (UID: ${testAccountUserId})`
    : testAccountEmail;

  const explicitSteps = Array.isArray(report.testSteps)
    ? report.testSteps.map((s) => String(s || '').trim()).filter(Boolean)
    : [];
  const baseSteps =
    explicitSteps.length > 0
      ? explicitSteps
      : [
          `Open ${fullTestUrl} via the "Open Test Route" button on the top-right of this card.`,
          (report.description || '').replace(/^\[ENV:\s*[^\]]+\]\s*/i, '').trim() ||
            'Walk through the target user flow on Staging.',
          report.resolutionNotes
            ? `Verify fix behaviour: ${report.resolutionNotes}`
            : 'Confirm expected UI and functional behaviour, then select PASS, FAIL, or BACKLOG below.',
        ];

  const stepsAlreadyMentionAccount = baseSteps.some(
    (s) =>
      s.includes('@') ||
      (testAccountUserId && testAccountUserId.length > 8 && s.includes(testAccountUserId))
  );
  const needsExplicitAccountStep =
    !stepsAlreadyMentionAccount &&
    Boolean(rawEmail) &&
    (routePathname.startsWith('/studio') ||
      routePathname.startsWith('/dashboard') ||
      routePathname.startsWith('/cinema') ||
      routePathname.startsWith('/settings') ||
      routePathname.startsWith('/admin'));

  const testSteps = needsExplicitAccountStep
    ? [`Sign in as ${testAccountSummary}, then follow the steps below.`, ...baseSteps]
    : baseSteps;

  const explicitChecks = Array.isArray(report.verificationChecks)
    ? report.verificationChecks.map((c) => String(c || '').trim()).filter(Boolean)
    : [];
  const cleanDescriptionCheck = (report.description || '')
    .replace(/^(?:\[ENV:\s*[^\]]+\]|\[PROD\])\s*/gi, '')
    .replace(/^(?:\[ENV:\s*[^\]]+\]|\[PROD\])\s*/gi, '')
    .trim();
  const verificationChecks =
    explicitChecks.length > 0
      ? explicitChecks.map((c) => c.replace(/^\[PROD\]\s*/i, '').trim()).filter(Boolean)
      : [
          cleanDescriptionCheck ||
            'Target defect or polish requirement is resolved on Staging.',
          ...(report.resolutionNotes ? [report.resolutionNotes] : []),
        ];

  return {
    title: derivedTitle,
    routeSlug,
    routePathname,
    exactRoute,
    fullTestUrl,
    originEnv,
    stagingTestUrl,
    prodTestUrl,
    testAccountEmail,
    testAccountUserId,
    testAccountSummary,
    testSteps,
    verificationChecks,
  };
}
