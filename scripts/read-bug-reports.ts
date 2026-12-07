import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { getStagingAdmin } from './lib/stagingAdmin';
import { loadPlaneEnv, createPlaneIssue, updatePlaneIssueState } from './lib/planeClient';
import {
  deriveBugCardPresentation,
  generateBugReportId,
  isValidBugReportStatus,
  sanitizeBugDeepLinkRoute,
  validateBugReportTestAccount,
  type BugReportRecord,
  type BugReportStatus,
} from '../src/lib/bugReports';

export function formatBugReportForPlane(report: Partial<BugReportRecord>): {
  title: string;
  description: string;
} {
  const shortDesc = (report.description || 'No description').replace(/\s+/g, ' ').trim().slice(0, 90);
  const title = `[BUG ${report.reportId || 'unknown'}] ${shortDesc}`;
  const description = [
    `**Report ID:** ${report.reportId || 'N/A'}`,
    `**Trace ID:** ${report.traceId || 'N/A'}`,
    `**Status:** ${report.status || 'OPEN'}`,
    `**Route:** ${report.path || '/'}`,
    `**Test Account:** ${deriveBugCardPresentation(report).testAccountSummary}`,
    `**Reporter:** ${report.userEmail || 'unauthenticated'} (${report.userId || 'guest'})`,
    `**Version:** ${report.appVersion || 'unknown'}`,
    ...(report.fixedInCommitSha ? [`**Fixed Commit SHA:** ${report.fixedInCommitSha}`] : []),
    ...(report.cardId ? [`**QA Card Ref:** /admin/qa#card-${report.cardId}`] : []),
    `**Origin:** ${report.environmentHost || 'https://dev.memoryweaver.studio'}`,
    `**Logged At:** ${report.createdAtIso || 'N/A'}`,
    '',
    '### Description',
    report.description || '',
  ].join('\n');
  return { title, description };
}

function readArgValue(argv: string[], flag: string): string | undefined {
  const prefix = `--${flag}=`;
  const eqArg = argv.find((a) => a.startsWith(prefix));
  if (eqArg) return eqArg.slice(prefix.length);
  const idx = argv.indexOf(`--${flag}`);
  if (idx !== -1 && argv[idx + 1] && !argv[idx + 1].startsWith('--')) {
    return argv[idx + 1];
  }
  return undefined;
}

export async function readBugReports(argv: string[] = process.argv.slice(2)) {
  const syncPlane = argv.includes('--sync-plane');
  const shouldCreate = argv.includes('--create') || argv.includes('--upsert');
  const shouldUpdate = argv.includes('--mark-fixed') || argv.includes('--update');
  const { adminDb } = getStagingAdmin();

  if (shouldCreate) {
    const desc = readArgValue(argv, 'desc') || readArgValue(argv, 'description');
    if (!desc || !desc.trim()) {
      throw new Error('--create requires --desc="..."');
    }
    const now = Date.now();
    const reportId = readArgValue(argv, 'report-id') || generateBugReportId(now);
    const traceId = readArgValue(argv, 'trace') || readArgValue(argv, 'trace-id') || `chat_${now}`;
    const rawStatus = readArgValue(argv, 'status');
    const status: BugReportStatus = isValidBugReportStatus(rawStatus) ? rawStatus : 'OPEN';
    const routePath = sanitizeBugDeepLinkRoute(readArgValue(argv, 'path') || '/');
    const fixedInCommitSha = readArgValue(argv, 'sha') || null;
    const cardRaw = readArgValue(argv, 'card');
    const cardId = cardRaw && Number.isInteger(Number(cardRaw)) && Number(cardRaw) > 0 ? Number(cardRaw) : null;
    let planeIssueId = readArgValue(argv, 'plane') || null;
    const resolutionNotes = readArgValue(argv, 'notes') || '';
    const title = readArgValue(argv, 'title') || undefined;
    const rawSteps = readArgValue(argv, 'steps');
    const rawChecks = readArgValue(argv, 'checks');
    const testSteps = rawSteps ? rawSteps.split('||').map((s) => s.trim()).filter(Boolean) : undefined;
    const verificationChecks = rawChecks ? rawChecks.split('||').map((c) => c.trim()).filter(Boolean) : undefined;
    const userEmail = readArgValue(argv, 'email') || 'nareshmepani@googlemail.com';
    const userId = readArgValue(argv, 'user-id') || 'founder_chat';

    const accountCheck = validateBugReportTestAccount({
      path: routePath,
      userEmail,
      userId,
    });
    if (!accountCheck.valid) {
      throw new Error(accountCheck.error);
    }

    const record: BugReportRecord = {
      reportId,
      traceId,
      userId,
      userEmail,
      path: routePath,
      appVersion: readArgValue(argv, 'version') || 'v1.1.0-beta',
      userAgent: 'Chat Triage CLI',
      ...(title ? { title } : {}),
      description: desc.trim(),
      ...(testSteps && testSteps.length > 0 ? { testSteps } : {}),
      ...(verificationChecks && verificationChecks.length > 0 ? { verificationChecks } : {}),
      status,
      createdAt: now,
      createdAtIso: new Date(now).toISOString(),
      updatedAt: now,
      updatedBy: 'qa:bugs --create',
      environmentHost: 'https://dev.memoryweaver.studio',
      planeIssueId,
      resolutionNotes,
      fixedInCommitSha,
      cardId,
      source: 'CHAT_TRIAGE',
    };

    if (syncPlane && !planeIssueId) {
      const planeCfg = loadPlaneEnv();
      if (!planeCfg) {
        throw new Error('PLANE_API_KEY is missing in environment or .env.local; cannot --sync-plane.');
      }
      const formatted = formatBugReportForPlane(record);
      planeIssueId = await createPlaneIssue(planeCfg, formatted.title, formatted.description);
      record.planeIssueId = planeIssueId;
    }

    await adminDb.collection('bug_reports').doc(reportId).set(record, { merge: true });
    console.log(
      `📝 Logged chat bug report ${reportId} [${record.status}] -> route=${record.path} | Plane=${record.planeIssueId || 'UNLINKED'}`
    );
    return { total: 1, synced: planeIssueId ? 1 : 0, closed: 0, reportId };
  }

  if (shouldUpdate) {
    const reportId = readArgValue(argv, 'report-id');
    if (!reportId) {
      throw new Error('--update / --mark-fixed requires --report-id=<id>');
    }
    const updates: Record<string, unknown> = {
      updatedAt: Date.now(),
      updatedBy: 'qa:bugs --update',
    };
    const rawStatus = readArgValue(argv, 'status');
    if (rawStatus) {
      if (!isValidBugReportStatus(rawStatus)) {
        throw new Error(`Invalid --status=${rawStatus}`);
      }
      updates.status = rawStatus;
    } else if (argv.includes('--mark-fixed')) {
      updates.status = 'FIXED_ON_DEV';
    }
    const sha = readArgValue(argv, 'sha');
    if (sha !== undefined) updates.fixedInCommitSha = sha || null;
    const plane = readArgValue(argv, 'plane');
    if (plane !== undefined) updates.planeIssueId = plane || null;
    const notes = readArgValue(argv, 'notes');
    if (notes !== undefined) updates.resolutionNotes = notes;
    const title = readArgValue(argv, 'title');
    if (title !== undefined) updates.title = title || null;
    const rawSteps = readArgValue(argv, 'steps');
    if (rawSteps !== undefined) {
      updates.testSteps = rawSteps.split('||').map((s) => s.trim()).filter(Boolean);
    }
    const rawChecks = readArgValue(argv, 'checks');
    if (rawChecks !== undefined) {
      updates.verificationChecks = rawChecks.split('||').map((c) => c.trim()).filter(Boolean);
    }
    const cardRaw = readArgValue(argv, 'card');
    if (cardRaw !== undefined) {
      updates.cardId = Number.isInteger(Number(cardRaw)) && Number(cardRaw) > 0 ? Number(cardRaw) : null;
    }

    // Standard Retest Provenance: whenever marking FIXED_ON_DEV, automatically transition any
    // previously FAILed checks (or --retest-check=<idx>) into PENDING + retestRequested with date/time & fix details.
    if (updates.status === 'FIXED_ON_DEV') {
      const existingSnap = await adminDb.collection('bug_reports').doc(reportId).get().catch(() => null);
      const existingData = existingSnap?.exists ? (existingSnap.data() as Partial<BugReportRecord>) : null;
      const retestIdxArg = readArgValue(argv, 'retest-check');
      const explicitIndices = retestIdxArg
        ? new Set(retestIdxArg.split(',').map((s) => s.trim()).filter(Boolean))
        : null;
      if (existingData?.checkResults && typeof existingData.checkResults === 'object') {
        const nextCheckResults = { ...existingData.checkResults };
        const nowIso = new Date().toISOString();
        const shaTag = updates.fixedInCommitSha ? `SHA ${String(updates.fixedInCommitSha).slice(0, 7)} — ` : '';
        const detailText = `${shaTag}${String(updates.resolutionNotes || existingData.resolutionNotes || 'Updated build ready to retest.')}`;
        let changed = false;
        for (const [k, entry] of Object.entries(nextCheckResults)) {
          if (entry && (entry.status === 'FAIL' || explicitIndices?.has(k))) {
            nextCheckResults[k] = {
              ...entry,
              status: 'PENDING',
              retestRequested: true,
              fixAppliedAtIso: nowIso,
              fixDetails: detailText.slice(0, 1000),
            };
            changed = true;
          }
        }
        if (changed) {
          updates.checkResults = nextCheckResults;
        }
      }
    }

    await adminDb.collection('bug_reports').doc(reportId).set(updates, { merge: true });
    console.log(`✅ Updated ${reportId} in Firestore:`, JSON.stringify(updates));
  }

  const snap = await adminDb.collection('bug_reports').orderBy('createdAt', 'desc').limit(100).get();
  const reports: BugReportRecord[] = snap.docs.map((d) => ({
    ...(d.data() as BugReportRecord),
    reportId: d.id,
  }));

  console.log(`\n🐞 STAGING BUG TRIAGE QUEUE [bug_reports] (memory-weaver-dev)`);
  console.log(
    `Total Loaded: ${reports.length} | OPEN: ${reports.filter((r) => r.status === 'OPEN').length} | TRIAGED: ${reports.filter((r) => r.status === 'TRIAGED').length} | FIXED_ON_DEV: ${reports.filter((r) => r.status === 'FIXED_ON_DEV').length} | VERIFIED: ${reports.filter((r) => r.status === 'VERIFIED').length}\n`
  );

  if (reports.length === 0) {
    console.log('🟢 Zero bug reports found in staging Firestore.');
    return { total: 0, synced: 0, closed: 0 };
  }

  for (const r of reports) {
    const derived = deriveBugCardPresentation(r);
    console.log(`────────────────────────────────────────────────────────────`);
    console.log(`[${r.status}] ${r.reportId} | Plane: ${r.planeIssueId || 'UNLINKED'}${r.fixedInCommitSha ? ` | SHA: ${r.fixedInCommitSha}` : ''}`);
    console.log(`Route: ${r.path} | Test Account: ${derived.testAccountSummary} | Trace: ${r.traceId}`);
    console.log(`Description: ${r.description}`);
    if (r.resolutionNotes) console.log(`Resolution: ${r.resolutionNotes}`);
    if (r.founderFeedback) console.log(`Founder Feedback: ${r.founderFeedback}`);
    if (r.consoleLog) console.log(`Console Log: ${r.consoleLog}`);
    if (Array.isArray(r.attachments) && r.attachments.length > 0) {
      console.log(
        `Card Attachments (${r.attachments.length}): ${r.attachments.map((a) => a.path).join(', ')}`
      );
    }
    if (r.checkResults && Object.keys(r.checkResults).length > 0) {
      for (const [k, item] of Object.entries(r.checkResults)) {
        const attStr =
          item.attachments && item.attachments.length > 0
            ? ` | Attachments: ${item.attachments.map((a) => a.path).join(', ')}`
            : '';
        const noteStr = item.note ? ` | Note: ${item.note}` : '';
        console.log(`  • Check #${Number(k) + 1} [${item.status}]${noteStr}${attStr}`);
      }
    }
  }
  console.log(`────────────────────────────────────────────────────────────\n`);

  const pullEvidenceId = readArgValue(argv, 'pull-evidence');
  if (pullEvidenceId) {
    const target = reports.find(
      (r) =>
        r.reportId === pullEvidenceId ||
        (r.planeIssueId && r.planeIssueId.toUpperCase() === pullEvidenceId.toUpperCase())
    );
    if (!target) {
      throw new Error(`No bug_reports record matched --pull-evidence=${pullEvidenceId}`);
    }
    const allPaths = new Set<string>();
    for (const a of target.attachments || []) {
      if (a?.path) allPaths.add(a.path);
    }
    for (const item of Object.values(target.checkResults || {})) {
      for (const a of item?.attachments || []) {
        if (a?.path) allPaths.add(a.path);
      }
    }
    if (allPaths.size === 0) {
      console.log(`ℹ️  No attachments recorded on ${target.reportId}.`);
    } else {
      const outDir =
        readArgValue(argv, 'out-dir') ||
        path.join(os.tmpdir(), 'mw-evidence', target.reportId);
      fs.mkdirSync(outDir, { recursive: true });
      const { adminStorage } = await import('../src/lib/firebaseAdmin');
      if (!adminStorage) {
        throw new Error('adminStorage is not initialised — cannot download evidence.');
      }
      const bucket = adminStorage.bucket();
      for (const objPath of Array.from(allPaths)) {
        const baseName = path.basename(objPath);
        const dest = path.join(outDir, baseName);
        await bucket.file(objPath).download({ destination: dest });
        console.log(`📥 Pulled ${objPath} -> ${dest}`);
      }
    }
  }

  let synced = 0;
  let closed = 0;
  if (syncPlane) {
    const planeCfg = loadPlaneEnv();
    if (!planeCfg) {
      throw new Error('PLANE_API_KEY is missing in environment or .env.local; cannot --sync-plane.');
    }
    const targetReportId = readArgValue(argv, 'report-id') || readArgValue(argv, 'id');

    // INVARIANT (Plane sync parity): Sync unlinked OPEN, TRIAGED, and FIXED_ON_DEV reports (not just OPEN) while preserving non-OPEN status and isolating transient Plane errors per item.
    const unsyncedReports = reports.filter(
      (r) =>
        !r.planeIssueId &&
        (r.status === 'OPEN' || r.status === 'TRIAGED' || r.status === 'FIXED_ON_DEV') &&
        (!targetReportId || r.reportId === targetReportId)
    );
    for (const r of unsyncedReports) {
      try {
        const { title, description } = formatBugReportForPlane(r);
        const planeKey = await createPlaneIssue(planeCfg, title, description);
        const nextStatus = r.status === 'OPEN' ? 'TRIAGED' : r.status;
        await adminDb.collection('bug_reports').doc(r.reportId).set(
          {
            planeIssueId: planeKey,
            status: nextStatus,
            updatedAt: Date.now(),
            updatedBy: 'qa:bugs --sync-plane',
          },
          { merge: true }
        );
        console.log(`📌 Created Plane ticket ${planeKey} for ${r.reportId} (${nextStatus})`);
        synced++;
      } catch (err: any) {
        console.warn(`⚠️ Skipped Plane create for ${r.reportId}: ${err?.message || err}`);
      }
    }

    const verifiedToClose = reports.filter(
      (r) =>
        r.status === 'VERIFIED' &&
        Boolean(r.planeIssueId) &&
        !r.planeClosedAt &&
        (!targetReportId || r.reportId === targetReportId)
    );
    for (const r of verifiedToClose) {
      if (!r.planeIssueId) continue;
      try {
        await updatePlaneIssueState(planeCfg, r.planeIssueId, 'done');
        await adminDb.collection('bug_reports').doc(r.reportId).set(
          {
            planeClosedAt: Date.now(),
            updatedAt: Date.now(),
            updatedBy: 'qa:bugs --sync-plane',
          },
          { merge: true }
        );
        console.log(`🏁 Marked Plane ticket ${r.planeIssueId} Done for VERIFIED report ${r.reportId}`);
        closed++;
      } catch (err: any) {
        console.warn(`⚠️ Skipped Plane close for ${r.planeIssueId} (${r.reportId}): ${err?.message || err}`);
      }
    }

    if (unsyncedReports.length === 0 && verifiedToClose.length === 0) {
      console.log('✅ All active reports have Plane tickets and all VERIFIED reports are closed in Plane.');
    }
  }

  return { total: reports.length, synced, closed };
}

if (require.main === module) {
  readBugReports()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('❌ Failed to inspect staging bug_reports:', err?.message || err);
      process.exit(1);
    });
}
