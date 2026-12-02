export const ADMIN_VERIFICATION_SCOPES = ['bugs', 'releases', 'dryrun', 'decisions'] as const;

export type AdminVerificationScope = (typeof ADMIN_VERIFICATION_SCOPES)[number];

export type AdminCheckVerdict = 'PENDING' | 'PASS' | 'FAIL';

export type AdminAttachmentKind = 'image' | 'video' | 'log';

export interface AdminEvidenceAttachment {
  path: string;
  url: string;
  name: string;
  contentType: string;
  sizeBytes: number;
  kind: AdminAttachmentKind;
  uploadedAtIso: string;
  uploadedBy?: string;
}

export interface AdminCheckItemResult {
  status: AdminCheckVerdict;
  note?: string;
  consoleLog?: string;
  telemetryTrace?: string;
  attachments?: AdminEvidenceAttachment[];
  updatedAtIso?: string;
  /** Standard Retest Provenance: stamped when a previously FAILed check is fixed & ready to retest */
  retestRequested?: boolean;
  fixAppliedAtIso?: string;
  fixDetails?: string;
}

export type AdminCheckResultsMap = Record<string, AdminCheckItemResult>;

export const MAX_IMAGE_EVIDENCE_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_VIDEO_EVIDENCE_BYTES = 25 * 1024 * 1024; // 25 MB
export const MAX_LOG_EVIDENCE_BYTES = 2 * 1024 * 1024; // 2 MB

const IMAGE_MIMES: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

const VIDEO_MIMES: Record<string, string> = {
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
};

const LOG_MIMES: Record<string, string> = {
  'text/plain': 'txt',
  'text/x-log': 'log',
  'application/json': 'json',
};

export function isValidAdminVerificationScope(val: unknown): val is AdminVerificationScope {
  return (
    typeof val === 'string' &&
    (ADMIN_VERIFICATION_SCOPES as readonly string[]).includes(val)
  );
}

export function classifyAttachmentContentType(
  rawContentType?: string | null,
  fileName?: string | null
):
  | { ok: true; ext: string; kind: AdminAttachmentKind; contentType: string; maxBytes: number }
  | { ok: false; error: string } {
  const mime = (rawContentType || '').trim().toLowerCase().split(';')[0];
  const lowerName = (fileName || '').trim().toLowerCase();

  if (IMAGE_MIMES[mime]) {
    return {
      ok: true,
      ext: IMAGE_MIMES[mime],
      kind: 'image',
      contentType: mime,
      maxBytes: MAX_IMAGE_EVIDENCE_BYTES,
    };
  }

  if (VIDEO_MIMES[mime]) {
    return {
      ok: true,
      ext: VIDEO_MIMES[mime],
      kind: 'video',
      contentType: mime,
      maxBytes: MAX_VIDEO_EVIDENCE_BYTES,
    };
  }

  if (LOG_MIMES[mime] || /\.(txt|log|json)$/.test(lowerName)) {
    const ext = lowerName.endsWith('.json') || mime === 'application/json'
      ? 'json'
      : lowerName.endsWith('.log')
      ? 'log'
      : 'txt';
    const resolvedMime =
      ext === 'json' ? 'application/json' : 'text/plain';
    return {
      ok: true,
      ext,
      kind: 'log',
      contentType: resolvedMime,
      maxBytes: MAX_LOG_EVIDENCE_BYTES,
    };
  }

  return {
    ok: false,
    error: `Unsupported attachment type "${mime || lowerName || 'unknown'}". Allowed: PNG, JPG, WEBP, GIF (<=10MB), MP4/WEBM (<=25MB), or TXT/LOG/JSON (<=2MB).`,
  };
}

/**
 * Validates Storage object paths for both legacy `/admin/qa` (`qa-evidence/12/12.1_...`)
 * and scoped `/admin` suites (`qa-evidence/bugs/bug_mw_454/check_0_...`).
 */
export const SAFE_ADMIN_EVIDENCE_OBJECT_PATH_RE =
  /^qa-evidence\/(?:[0-9]+\/[a-zA-Z0-9._-]+|(?:bugs|releases|dryrun|decisions)\/[a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+)$/;

export function isSafeAdminEvidencePath(objectPath?: string | null): boolean {
  if (!objectPath || typeof objectPath !== 'string') return false;
  if (objectPath.includes('..') || objectPath.length > 320) return false;
  return SAFE_ADMIN_EVIDENCE_OBJECT_PATH_RE.test(objectPath);
}

export function sanitizeEvidenceAttachmentList(
  raw: unknown,
  maxItems = 20
): AdminEvidenceAttachment[] {
  if (!Array.isArray(raw)) return [];
  const out: AdminEvidenceAttachment[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const path = typeof rec.path === 'string' ? rec.path.trim() : '';
    if (!isSafeAdminEvidencePath(path)) continue;
    const contentType = typeof rec.contentType === 'string' ? rec.contentType.trim() : 'image/png';
    const name = typeof rec.name === 'string' ? rec.name.trim().slice(0, 160) : path.split('/').pop() || 'attachment';
    const classified = classifyAttachmentContentType(contentType, name);
    const kind: AdminAttachmentKind =
      rec.kind === 'video' || rec.kind === 'log' || rec.kind === 'image'
        ? rec.kind
        : classified.ok
        ? classified.kind
        : 'image';
    const url =
      typeof rec.url === 'string' && rec.url.startsWith('/api/admin/qa/evidence?')
        ? rec.url
        : `/api/admin/qa/evidence?path=${encodeURIComponent(path)}`;
    const sizeBytes = Number.isFinite(Number(rec.sizeBytes)) ? Math.max(0, Number(rec.sizeBytes)) : 0;
    const uploadedAtIso =
      typeof rec.uploadedAtIso === 'string' && rec.uploadedAtIso.trim()
        ? rec.uploadedAtIso.trim().slice(0, 48)
        : new Date().toISOString();
    const uploadedBy =
      typeof rec.uploadedBy === 'string' && rec.uploadedBy.trim()
        ? rec.uploadedBy.trim().slice(0, 160)
        : undefined;

    out.push({
      path,
      url,
      name,
      contentType,
      sizeBytes,
      kind,
      uploadedAtIso,
      ...(uploadedBy ? { uploadedBy } : {}),
    });
    if (out.length >= maxItems) break;
  }
  return out;
}

export function sanitizeCheckResultsMap(
  raw: unknown,
  maxChecks = 30
): AdminCheckResultsMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const entries = Object.entries(raw as Record<string, unknown>);
  const out: AdminCheckResultsMap = {};
  let count = 0;

  for (const [key, val] of entries) {
    if (!/^[a-zA-Z0-9_-]{1,40}$/.test(key)) continue;
    if (!val || typeof val !== 'object') continue;
    const rec = val as Record<string, unknown>;
    const status: AdminCheckVerdict =
      rec.status === 'PASS' || rec.status === 'FAIL' ? rec.status : 'PENDING';
    const note = typeof rec.note === 'string' ? rec.note.trim().slice(0, 3000) : '';
    const consoleLog = typeof rec.consoleLog === 'string' ? rec.consoleLog.trim().slice(0, 3000) : '';
    const telemetryTrace =
      typeof rec.telemetryTrace === 'string' ? rec.telemetryTrace.trim().slice(0, 2000) : '';
    const attachments = sanitizeEvidenceAttachmentList(rec.attachments, 12);
    const updatedAtIso =
      typeof rec.updatedAtIso === 'string' && rec.updatedAtIso.trim()
        ? rec.updatedAtIso.trim().slice(0, 48)
        : undefined;
    const retestRequested = rec.retestRequested === true;
    const fixAppliedAtIso =
      typeof rec.fixAppliedAtIso === 'string' && rec.fixAppliedAtIso.trim()
        ? rec.fixAppliedAtIso.trim().slice(0, 48)
        : undefined;
    const fixDetails =
      typeof rec.fixDetails === 'string' ? rec.fixDetails.trim().slice(0, 1000) : undefined;

    if (
      status === 'PENDING' &&
      !note &&
      !consoleLog &&
      !telemetryTrace &&
      attachments.length === 0 &&
      !retestRequested
    ) {
      continue;
    }

    out[key] = {
      status,
      ...(note ? { note } : {}),
      ...(consoleLog ? { consoleLog } : {}),
      ...(telemetryTrace ? { telemetryTrace } : {}),
      ...(attachments.length > 0 ? { attachments } : {}),
      ...(updatedAtIso ? { updatedAtIso } : {}),
      ...(retestRequested ? { retestRequested: true } : {}),
      ...(fixAppliedAtIso ? { fixAppliedAtIso } : {}),
      ...(fixDetails ? { fixDetails } : {}),
    };
    count++;
    if (count >= maxChecks) break;
  }
  return out;
}

export function resolveEffectiveCheckMap(
  totalChecks: number,
  checkResults?: AdminCheckResultsMap | null,
  legacyCheckedIndices?: number[] | null,
  checks?: string[]
): AdminCheckResultsMap {
  const merged: AdminCheckResultsMap = { ...(checkResults || {}) };
  if (Array.isArray(legacyCheckedIndices)) {
    for (const idx of legacyCheckedIndices) {
      if (Number.isInteger(idx) && idx >= 0 && idx < totalChecks) {
        const k = String(idx);
        if (!merged[k]) {
          merged[k] = { status: 'PASS' };
        }
      }
    }
  }
  if (Array.isArray(checks)) {
    for (let i = 0; i < totalChecks; i++) {
      const k = String(i);
      if (!merged[k] && /^\s*\[Auto-Verified/i.test(checks[i] || '')) {
        merged[k] = {
          status: 'PASS',
          note: 'Automatically verified by Vitest regression suite.',
        };
      }
    }
  }
  return merged;
}

export function deriveCheckSummaryCounts(
  totalChecks: number,
  checkResults?: AdminCheckResultsMap | null,
  legacyCheckedIndices?: number[] | null,
  checks?: string[]
): {
  total: number;
  passed: number;
  failed: number;
  pending: number;
  withEvidenceCount: number;
  allPassed: boolean;
} {
  const map = resolveEffectiveCheckMap(totalChecks, checkResults, legacyCheckedIndices, checks);
  let passed = 0;
  let failed = 0;
  let withEvidenceCount = 0;

  for (let i = 0; i < totalChecks; i++) {
    const entry = map[String(i)];
    if (entry?.status === 'PASS') passed++;
    else if (entry?.status === 'FAIL') failed++;

    if (
      entry &&
      (Boolean(entry.note?.trim()) ||
        Boolean(entry.consoleLog?.trim()) ||
        Boolean(entry.telemetryTrace?.trim()) ||
        (entry.attachments?.length || 0) > 0)
    ) {
      withEvidenceCount++;
    }
  }

  const pending = Math.max(0, totalChecks - passed - failed);
  return {
    total: totalChecks,
    passed,
    failed,
    pending,
    withEvidenceCount,
    allPassed: totalChecks > 0 && passed === totalChecks && failed === 0,
  };
}

export function syncCheckedIndicesFromResults(
  totalChecks: number,
  checkResults?: AdminCheckResultsMap | null
): number[] {
  if (!checkResults) return [];
  const indices: number[] = [];
  for (let i = 0; i < totalChecks; i++) {
    if (checkResults[String(i)]?.status === 'PASS') {
      indices.push(i);
    }
  }
  return indices;
}

export function formatBytesShort(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatCheckResultsMarkdownLines(
  checks: string[],
  checkResults?: AdminCheckResultsMap | null,
  legacyCheckedIndices?: number[] | null
): string[] {
  const map = resolveEffectiveCheckMap(checks.length, checkResults, legacyCheckedIndices);
  const lines: string[] = [];

  checks.forEach((label, idx) => {
    const entry = map[String(idx)];
    const status = entry?.status || 'PENDING';
    const mark = status === 'PASS' ? '[x] PASS' : status === 'FAIL' ? '[!] FAIL' : '[ ] PENDING';
    lines.push(`- ${mark} — **Check ${idx + 1}:** ${label}`);
    if (entry?.note?.trim()) {
      lines.push(`  - *Feedback:* ${entry.note.trim()}`);
    }
    if (entry?.consoleLog?.trim()) {
      lines.push(`  - *Console Log:* \`${entry.consoleLog.trim()}\``);
    }
    if (entry?.telemetryTrace?.trim()) {
      lines.push(`  - *Telemetry:* \`${entry.telemetryTrace.trim()}\``);
    }
    if (entry?.attachments && entry.attachments.length > 0) {
      lines.push(
        `  - *Evidence (${entry.attachments.length}):* ${entry.attachments
          .map((a) => `\`${a.path}\` (${a.kind})`)
          .join(', ')}`
      );
    }
  });

  return lines;
}
