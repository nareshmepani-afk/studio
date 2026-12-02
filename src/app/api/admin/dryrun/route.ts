import { NextRequest, NextResponse } from 'next/server';
import { isProductionProject, resolveProjectId } from '@/config/environment';
import { adminDb } from '@/lib/firebaseAdmin';
import { requireAdminSession } from '@/lib/session';
import {
  sanitizeCheckResultsMap,
  sanitizeEvidenceAttachmentList,
  type AdminCheckResultsMap,
  type AdminEvidenceAttachment,
} from '@/types/adminVerification';

export const dynamic = 'force-dynamic';

export const FOUNDER_DRY_RUNS_COLLECTION = 'founder_dry_runs';
const ACTIVE_DOC_ID = 'active';
const SAFE_STEP_ID_RE = /^[a-zA-Z0-9_-]{2,80}$/;

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate',
};

export interface PersistedDryRunStepRecord {
  status: 'PENDING' | 'PASS' | 'SNAG';
  note: string;
  consoleLog?: string;
  telemetryTrace?: string;
  checkResults?: AdminCheckResultsMap;
  attachments?: AdminEvidenceAttachment[];
  loggedReportId?: string | null;
  updatedAtIso?: string | null;
}

export interface PersistedDryRunDocument {
  commitSha: string;
  steps: Record<string, PersistedDryRunStepRecord>;
  updatedAt: number;
  updatedAtIso: string;
  updatedBy: string;
}

function assertStagingDryRunOnly(): NextResponse | null {
  if (isProductionProject(resolveProjectId())) {
    return NextResponse.json(
      {
        success: false,
        error: 'Founder Dry-Run Runway is managed exclusively on the Staging Control Plane.',
      },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }
  return null;
}

function sanitizeStepsPayload(raw: unknown): Record<string, PersistedDryRunStepRecord> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, PersistedDryRunStepRecord> = {};
  for (const [stepId, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!SAFE_STEP_ID_RE.test(stepId)) continue;
    if (!val || typeof val !== 'object') continue;
    const rec = val as Record<string, unknown>;
    const status =
      rec.status === 'PASS' || rec.status === 'SNAG' ? rec.status : 'PENDING';
    const note = typeof rec.note === 'string' ? rec.note.trim().slice(0, 4000) : '';
    const consoleLog =
      typeof rec.consoleLog === 'string' ? rec.consoleLog.trim().slice(0, 4000) : '';
    const telemetryTrace =
      typeof rec.telemetryTrace === 'string' ? rec.telemetryTrace.trim().slice(0, 2000) : '';
    const checkResults = sanitizeCheckResultsMap(rec.checkResults);
    const attachments = sanitizeEvidenceAttachmentList(rec.attachments);
    const loggedReportId =
      typeof rec.loggedReportId === 'string' && rec.loggedReportId.trim()
        ? rec.loggedReportId.trim().slice(0, 120)
        : null;
    const updatedAtIso =
      typeof rec.updatedAtIso === 'string' && rec.updatedAtIso.trim()
        ? rec.updatedAtIso.trim().slice(0, 48)
        : new Date().toISOString();

    out[stepId] = {
      status,
      note,
      ...(consoleLog ? { consoleLog } : {}),
      ...(telemetryTrace ? { telemetryTrace } : {}),
      ...(Object.keys(checkResults).length > 0 ? { checkResults } : {}),
      ...(attachments.length > 0 ? { attachments } : {}),
      loggedReportId,
      updatedAtIso,
    };
  }
  return out;
}

export async function GET(_req: NextRequest) {
  try {
    const prodBlocked = assertStagingDryRunOnly();
    if (prodBlocked) return prodBlocked;

    const authResult = await requireAdminSession();
    if (!authResult.authorized) {
      return NextResponse.json(
        { success: false, error: authResult.error },
        { status: authResult.status, headers: NO_STORE_HEADERS }
      );
    }

    if (!adminDb) {
      return NextResponse.json(
        { success: false, error: 'Database not initialised' },
        { status: 503, headers: NO_STORE_HEADERS }
      );
    }

    const snap = await adminDb.collection(FOUNDER_DRY_RUNS_COLLECTION).doc(ACTIVE_DOC_ID).get();
    const data = snap.exists ? (snap.data() as PersistedDryRunDocument) : null;

    return NextResponse.json(
      {
        success: true,
        status: 'online',
        endpoint: '/api/admin/dryrun',
        dryRun: data || { commitSha: '', steps: {}, updatedAt: 0, updatedAtIso: '', updatedBy: '' },
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    console.error('[GET /api/admin/dryrun] Error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Internal server error' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const prodBlocked = assertStagingDryRunOnly();
    if (prodBlocked) return prodBlocked;

    const authResult = await requireAdminSession();
    if (!authResult.authorized) {
      return NextResponse.json(
        { success: false, error: authResult.error },
        { status: authResult.status, headers: NO_STORE_HEADERS }
      );
    }

    if (!adminDb) {
      return NextResponse.json(
        { success: false, error: 'Database not initialised' },
        { status: 503, headers: NO_STORE_HEADERS }
      );
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json(
        { success: false, error: 'Invalid JSON body' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const now = Date.now();
    const commitSha =
      typeof body.commitSha === 'string' ? body.commitSha.trim().slice(0, 64) : '';
    const steps = sanitizeStepsPayload(body.steps);
    const updatedBy = authResult.session?.email || 'admin@memoryweaver.studio';

    const docPayload: PersistedDryRunDocument = {
      commitSha,
      steps,
      updatedAt: now,
      updatedAtIso: new Date(now).toISOString(),
      updatedBy,
    };

    await adminDb
      .collection(FOUNDER_DRY_RUNS_COLLECTION)
      .doc(ACTIVE_DOC_ID)
      .set(docPayload, { merge: false });

    return NextResponse.json(
      { success: true, dryRun: docPayload },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    console.error('[PATCH /api/admin/dryrun] Error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Internal server error' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export const POST = PATCH;
