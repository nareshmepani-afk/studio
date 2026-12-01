/**
 * Privacy-Safe Public & Private Analytics Taxonomy & Payload Sanitizer
 *
 * Strictly enforces ZERO private memoir prose, audio/video URLs, gift voucher codes,
 * or sensitive PII (emails, phone numbers, passcodes, tokens) in telemetry and
 * daily aggregate counters.
 */

export const ANALYTICS_DAILY_COLLECTION = 'analytics_daily';

export type AnalyticsBucket = 'public' | 'studio' | 'error';

export const ALLOWED_ANALYTICS_METRICS = {
  // Public funnel steps
  public_home_view: 'public',
  public_how_it_works_view: 'public',
  public_pricing_view: 'public',
  public_gift_view: 'public',
  public_cinema_view: 'public',
  public_contact_view: 'public',
  public_cta_register_click: 'public',
  public_cta_gift_click: 'public',
  public_cta_pricing_click: 'public',
  auth_register_view: 'public',
  auth_login_view: 'public',

  // Private studio & tester milestones
  tester_unboxing_view: 'studio',
  tester_voucher_redeemed: 'studio',
  studio_hub_view: 'studio',
  studio_soundstage_view: 'studio',
  studio_fireside_view: 'studio',
  studio_weave_completed: 'studio',
  studio_take_recorded: 'studio',
  studio_cinema_published: 'studio',

  // Error & stability counters
  client_runtime_error: 'error',
  telemetry_warning_or_error: 'error',
} as const satisfies Record<string, AnalyticsBucket>;

export type AnalyticsMetricKey = keyof typeof ALLOWED_ANALYTICS_METRICS;

const FORBIDDEN_PAYLOAD_KEYS = new Set([
  'prose',
  'description',
  'originalhook',
  'cleanscript',
  'script',
  'scriptblocks',
  'structuredscript',
  'productiontakes',
  'aitakes',
  'preweaveoriginaldraft',
  'selectedtake',
  'transcript',
  'transcriptiontext',
  'notes',
  'bonusnotes',
  'content',
  'dedication',
  'giftmessage',
  'messagetext',
  'email',
  'useremail',
  'recipientemail',
  'giveremail',
  'recipientname',
  'givername',
  'phone',
  'phonenumber',
  'passcode',
  'password',
  'token',
  'idtoken',
  'sessioncookie',
  'secret',
  'audiourl',
  'videourl',
  'mediaurl',
  'storageurl',
  'audiostorageurl',
  'videostorageurl',
  'localuri',
  'blob',
  'voucher',
  'vouchercode',
  'code',
]);

const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const VOUCHER_REGEX = /\bMW-[A-Z0-9]{2,}(?:-[A-Z0-9]{2,})+\b/gi;
const BEARER_OR_TOKEN_REGEX = /(?:token|passcode|stage_key|stage_token)=([^&\s]+)/gi;

export function isAllowedAnalyticsMetric(key: unknown): key is AnalyticsMetricKey {
  return typeof key === 'string' && Object.prototype.hasOwnProperty.call(ALLOWED_ANALYTICS_METRICS, key);
}

export function getBucketForMetric(key: AnalyticsMetricKey): AnalyticsBucket {
  return ALLOWED_ANALYTICS_METRICS[key];
}

export function sanitizeStringValue(raw: string, maxLen = 160): string {
  const scrubbed = raw
    .replace(EMAIL_REGEX, '[redacted-email]')
    .replace(VOUCHER_REGEX, 'MW-[REDACTED]')
    .replace(BEARER_OR_TOKEN_REGEX, '$1=[redacted]');
  return scrubbed.length > maxLen ? `${scrubbed.slice(0, maxLen)}…` : scrubbed;
}

/**
 * Strips private memoir text, media URLs, voucher codes, and PII from telemetry metadata.
 */
export function sanitizeTelemetryPayload(
  input: Record<string, unknown> | null | undefined,
  depth = 0
): Record<string, unknown> {
  if (!input || typeof input !== 'object' || Array.isArray(input) || depth > 3) {
    return {};
  }

  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(input)) {
    const normalizedKey = key.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
    if (FORBIDDEN_PAYLOAD_KEYS.has(normalizedKey)) {
      continue;
    }

    if (val === null || typeof val === 'boolean') {
      out[key] = val;
    } else if (typeof val === 'number') {
      if (Number.isFinite(val)) out[key] = val;
    } else if (typeof val === 'string') {
      if (val.startsWith('blob:') || val.startsWith('data:')) {
        continue;
      }
      out[key] = sanitizeStringValue(val, key === 'path' || key === 'route' ? 120 : 160);
    } else if (Array.isArray(val)) {
      out[key] = val.slice(0, 10).map((item) => {
        if (typeof item === 'string') return sanitizeStringValue(item, 80);
        if (typeof item === 'number' && Number.isFinite(item)) return item;
        if (typeof item === 'boolean' || item === null) return item;
        return '[object]';
      });
    } else if (typeof val === 'object') {
      out[key] = sanitizeTelemetryPayload(val as Record<string, unknown>, depth + 1);
    }
  }

  return out;
}

/**
 * Normalises dynamic route parameters so individual document IDs and voucher codes
 * are never recorded in aggregate route analytics.
 */
export function sanitizeAnalyticsPath(rawPathname: string | null | undefined): string {
  if (!rawPathname || typeof rawPathname !== 'string') return '/';
  const clean = rawPathname.split('?')[0].split('#')[0].trim() || '/';
  if (clean.startsWith('/unboxing/')) return '/unboxing/[code]';
  if (clean.startsWith('/studio/production/')) return '/studio/production/[id]';
  if (clean.startsWith('/studio/chapter/')) return '/studio/chapter/[promptId]';
  if (clean.startsWith('/share/')) return '/share/[id]';
  if (clean.startsWith('/review/')) return '/review/[id]';
  if (clean.startsWith('/interviewer/')) return '/interviewer/[roomId]';
  return clean;
}

export function resolveMetricForPathname(pathname: string | null | undefined): AnalyticsMetricKey | null {
  const normalized = sanitizeAnalyticsPath(pathname);
  switch (normalized) {
    case '/':
      return 'public_home_view';
    case '/how-it-works':
      return 'public_how_it_works_view';
    case '/pricing':
      return 'public_pricing_view';
    case '/gift':
    case '/gift/confirmation':
      return 'public_gift_view';
    case '/cinema':
      return 'public_cinema_view';
    case '/contact':
      return 'public_contact_view';
    case '/register':
      return 'auth_register_view';
    case '/login':
      return 'auth_login_view';
    case '/unboxing/[code]':
      return 'tester_unboxing_view';
    case '/studio':
      return 'studio_hub_view';
    case '/studio/production':
    case '/studio/production/[id]':
      return 'studio_soundstage_view';
    case '/studio/fireside':
      return 'studio_fireside_view';
    default:
      return null;
  }
}

export function resolveMetricForActionTag(
  actionTag: string | null | undefined,
  severity: string = 'INFO'
): AnalyticsMetricKey | null {
  const tag = (actionTag || '').toUpperCase();
  if (tag === 'CLIENT_RUNTIME_CRASH' || tag === 'CLIENT_RUNTIME_ERROR') {
    return 'client_runtime_error';
  }
  if (severity === 'WARNING' || severity === 'ERROR' || severity === 'CRITICAL') {
    return 'telemetry_warning_or_error';
  }
  if (
    tag.includes('VISION_SELECTED') ||
    tag.includes('WEAVE_COMPLETED') ||
    tag.includes('WEAVE_SEALED')
  ) {
    return 'studio_weave_completed';
  }
  if (
    tag.includes('AUDIO_CAPTURED') ||
    tag.includes('VIDEO_CAPTURED') ||
    tag.includes('TAKE_SAVED') ||
    tag.includes('RECORDING_SAVED')
  ) {
    return 'studio_take_recorded';
  }
  if (tag.includes('PUBLISHED_TO_CINEMA') || tag.includes('MEMORY_PUBLISHED')) {
    return 'studio_cinema_published';
  }
  return null;
}

export function getUtcDateKey(date: Date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export function getRecentUtcDateKeys(days = 7, anchorDate: Date = new Date()): string[] {
  const keys: string[] = [];
  for (let i = 0; i < days; i += 1) {
    const d = new Date(anchorDate.getTime() - i * 24 * 60 * 60 * 1000);
    keys.push(getUtcDateKey(d));
  }
  return keys;
}
