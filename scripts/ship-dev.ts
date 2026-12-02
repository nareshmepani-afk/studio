#!/usr/bin/env tsx
/**
 * scripts/ship-dev.ts — Quiet 1-Turn Build, Commit, Push, Staging Rollout & Sign-Off Runner
 *
 * Pipes verbose tsc / next build / pre-push Vitest stdout to `.tmp/ship-dev.log` and prints
 * a <1 KB summary (plus post-compaction `chat:health` audit) so batch pushes stay fast and
 * token-lean.
 *
 * Usage:
 *   npm.cmd run ship:dev
 *   npm.cmd run ship:dev -- --commit="fix(studio): ..." --mark-fixed=bug_mw_454 --plane=MW-454 --notes="..."
 *   npm.cmd run ship:dev -- --skip-build
 *   npm.cmd run ship:dev -- --poll-only
 *   npm.cmd run ship:dev -- --verbose
 */

import { execFileSync, execSync } from 'node:child_process';
import fs from 'node:fs';
import https from 'node:https';
import path from 'node:path';
import { runChatHealthAudit } from './chat-health';

const STAGING_VERSION_URL = 'https://dev.memoryweaver.studio/api/version';
const POLL_INTERVAL_MS = 20_000;
const MAX_WAIT_MS = 12 * 60 * 1000;
const LOG_DIR = path.resolve(process.cwd(), '.tmp');
const LOG_FILE = path.join(LOG_DIR, 'ship-dev.log');

function readFlag(args: string[], name: string): string | undefined {
  const prefix = `--${name}=`;
  const match = args.find((a) => a.startsWith(prefix));
  if (match) return match.slice(prefix.length);
  const idx = args.indexOf(`--${name}`);
  if (idx >= 0 && idx + 1 < args.length && !args[idx + 1].startsWith('--')) {
    return args[idx + 1];
  }
  return undefined;
}

function appendLog(header: string, content: string) {
  fs.mkdirSync(LOG_DIR, { recursive: true });
  fs.appendFileSync(LOG_FILE, `\n=== ${header} (${new Date().toISOString()}) ===\n${content}\n`, 'utf8');
}

function extractSummaryHint(output: string): string {
  const testFilesMatch = output.match(/Test Files\s+[^\r\n]+/);
  const testsMatch = output.match(/Tests\s+[^\r\n]+/);
  if (testFilesMatch || testsMatch) {
    return [testFilesMatch?.[0]?.trim(), testsMatch?.[0]?.trim()].filter(Boolean).join(' | ');
  }
  const staticPagesMatch = output.match(/Generating static pages \((\d+\/\d+)\)/);
  if (staticPagesMatch) {
    return `Static pages ${staticPagesMatch[1]}`;
  }
  return 'OK';
}

function runStep(label: string, cmd: string, verbose: boolean): string {
  const t0 = Date.now();
  if (verbose) {
    console.log(`\n▶ ${label}: ${cmd}`);
    execSync(cmd, { stdio: 'inherit' });
    return 'OK';
  }

  try {
    const out = execSync(cmd, {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      maxBuffer: 32 * 1024 * 1024,
    });
    const sec = ((Date.now() - t0) / 1000).toFixed(1);
    appendLog(label, out);
    const hint = extractSummaryHint(out);
    console.log(`✅ ${label} (${sec}s) — ${hint}`);
    return out;
  } catch (err: any) {
    const stdout = String(err?.stdout || '');
    const stderr = String(err?.stderr || '');
    const combined = `${stdout}\n${stderr}`.trim();
    appendLog(`${label} [FAILED]`, combined);
    const tail = combined.split(/\r?\n/).slice(-40).join('\n');
    console.error(`\n❌ ${label} failed. Last 40 lines (full log: .tmp/ship-dev.log):\n${tail}`);
    throw err;
  }
}

function restoreBuildChurn() {
  try {
    execSync(
      'git checkout -- tsconfig.tsbuildinfo src/lib/qa/qaHtmlContent.ts docs/living-manifest.md src/app/admin/living-manifest.json',
      { stdio: 'ignore' }
    );
  } catch {
    // Ignore if files are already clean
  }
}

function getHeadSha(): string {
  return execSync('git rev-parse HEAD', { encoding: 'utf8' }).trim();
}

function getBranch(): string {
  return execSync('git rev-parse --abbrev-ref HEAD', { encoding: 'utf8' }).trim();
}

function probeVersion(): Promise<{ status: number; commitSha?: string; raw: string }> {
  return new Promise((resolve, reject) => {
    const req = https.get(
      STAGING_VERSION_URL,
      { headers: { 'Cache-Control': 'no-cache' } },
      (res) => {
        let data = '';
        res.on('data', (chunk) => (data += chunk));
        res.on('end', () => {
          try {
            const parsed = JSON.parse(data);
            resolve({ status: res.statusCode || 0, commitSha: parsed.commitSha, raw: data });
          } catch {
            resolve({ status: res.statusCode || 0, raw: data });
          }
        });
      }
    );
    req.on('error', reject);
    req.setTimeout(15_000, () => {
      req.destroy(new Error('Request timed out'));
    });
  });
}

async function waitForRollout(targetSha: string, verbose: boolean) {
  const shortTarget = targetSha.slice(0, 7);
  const startedAt = Date.now();
  console.log(`🔭 Watching ${STAGING_VERSION_URL} for commitSha=${shortTarget}...`);

  while (Date.now() - startedAt < MAX_WAIT_MS) {
    try {
      const res = await probeVersion();
      const elapsedSec = Math.round((Date.now() - startedAt) / 1000);
      if (res.status === 200 && res.commitSha && targetSha.startsWith(res.commitSha)) {
        console.log(`✅ LIVE ON STAGING (${elapsedSec}s): ${res.raw}`);
        return;
      }
      if (verbose) {
        console.log(
          `  [${elapsedSec}s] HTTP ${res.status} | live=${res.commitSha || 'unknown'} (waiting for ${shortTarget})`
        );
      }
    } catch (err: any) {
      if (verbose) {
        console.warn(`  [probe warning] ${err?.message || err}`);
      }
    }
    await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS));
  }

  console.error(`\n❌ Timed out after 12m waiting for ${shortTarget} on ${STAGING_VERSION_URL}`);
  process.exit(1);
}

async function main() {
  const args = process.argv.slice(2);
  const skipBuild = args.includes('--skip-build');
  const pollOnly = args.includes('--poll-only');
  const verbose = args.includes('--verbose');
  const commitMsg = readFlag(args, 'commit');
  const markFixedRaw = readFlag(args, 'mark-fixed');
  const planeId = readFlag(args, 'plane');
  const notes = readFlag(args, 'notes');

  const branch = getBranch();
  if (branch !== 'dev') {
    console.error(`❌ ship:dev only operates on branch "dev" (current: "${branch}").`);
    process.exit(1);
  }

  fs.mkdirSync(LOG_DIR, { recursive: true });
  fs.writeFileSync(LOG_FILE, `ship:dev started at ${new Date().toISOString()}\n`, 'utf8');

  if (!pollOnly) {
    if (!skipBuild) {
      runStep('Typecheck (tsc --noEmit)', 'npx.cmd tsc --noEmit', verbose);
      runStep('Production Build (next build)', 'npm.cmd run build', verbose);
      restoreBuildChurn();
    }

    if (commitMsg) {
      execSync('git add -A', { stdio: 'ignore' });
      const statusOut = execSync('git status --porcelain', { encoding: 'utf8' }).trim();
      if (statusOut) {
        const out = execFileSync('git', ['commit', '-m', commitMsg], {
          encoding: 'utf8',
          stdio: ['ignore', 'pipe', 'pipe'],
        });
        appendLog('Git Commit', out);
        console.log(`✅ Git Commit (${getHeadSha().slice(0, 8)}) — ${commitMsg}`);
      } else {
        console.log('ℹ️  Working tree clean — skipping commit.');
      }
    }

    runStep('Git Push + Pre-Push Vitest Gate', 'git push origin dev', verbose);
  }

  const headSha = getHeadSha();
  await waitForRollout(headSha, verbose);

  if (markFixedRaw) {
    const ids = markFixedRaw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    for (const reportId of ids) {
      const qaArgs = [
        'tsx',
        'scripts/read-bug-reports.ts',
        '--mark-fixed',
        `--report-id=${reportId}`,
        `--sha=${headSha.slice(0, 8)}`,
      ];
      if (planeId && ids.length === 1) qaArgs.push(`--plane=${planeId}`);
      if (notes) qaArgs.push(`--notes=${notes}`);
      const qaOut = execFileSync('npx.cmd', qaArgs, {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
        shell: process.platform === 'win32',
      });
      appendLog(`qa:bugs --mark-fixed ${reportId}`, qaOut);
      console.log(`✅ Marked FIXED_ON_DEV: ${reportId} @ ${headSha.slice(0, 8)}`);
    }
  }

  runChatHealthAudit(5);
}

main().catch((err) => {
  console.error('❌ ship:dev failed:', err?.message || err);
  process.exit(1);
});
