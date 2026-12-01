#!/usr/bin/env tsx
/**
 * scripts/ship-dev.ts — Zero-Credit Local One-Shot Build, Push & Staging Rollout Watcher
 *
 * Replaces 5-7 multi-turn AI polling wakeups with a single local Node command:
 *   1. Runs `npx.cmd tsc --noEmit` + `npm.cmd run build`
 *   2. Restores incidental build churn (tsconfig.tsbuildinfo, generated manifest/qaHtmlContent)
 *   3. Optionally commits staged changes if `--commit="message"` is provided
 *   4. Runs `git push origin dev` (which executes .husky/pre-push Vitest gate)
 *   5. Polls https://dev.memoryweaver.studio/api/version every 20s via Node native https
 *      until the live commitSha matches the pushed HEAD (max 10 minutes)
 *
 * Usage:
 *   npm.cmd run ship:dev
 *   npm.cmd run ship:dev -- --skip-build          # if build already verified
 *   npm.cmd run ship:dev -- --poll-only           # only watch /api/version for current HEAD
 */

import { execSync } from 'node:child_process';
import https from 'node:https';
import { runChatHealthAudit } from './chat-health';

const STAGING_VERSION_URL = 'https://dev.memoryweaver.studio/api/version';
const POLL_INTERVAL_MS = 20_000;
const MAX_WAIT_MS = 10 * 60 * 1000;

function run(cmd: string) {
  console.log(`\n▶ ${cmd}`);
  execSync(cmd, { stdio: 'inherit' });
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

async function waitForRollout(targetSha: string) {
  const shortTarget = targetSha.slice(0, 7);
  const startedAt = Date.now();
  console.log(`\n🔭 Watching ${STAGING_VERSION_URL} for commitSha=${shortTarget}...`);

  while (Date.now() - startedAt < MAX_WAIT_MS) {
    try {
      const res = await probeVersion();
      const elapsedSec = Math.round((Date.now() - startedAt) / 1000);
      if (res.status === 200 && res.commitSha && targetSha.startsWith(res.commitSha)) {
        console.log(`\n✅ LIVE ON STAGING (${elapsedSec}s): ${res.raw}\n`);
        return;
      }
      console.log(
        `  [${elapsedSec}s] HTTP ${res.status} | live=${res.commitSha || 'unknown'} (waiting for ${shortTarget})`
      );
    } catch (err: any) {
      console.warn(`  [probe warning] ${err?.message || err}`);
    }
    await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS));
  }

  console.error(`\n❌ Timed out after 10m waiting for ${shortTarget} on ${STAGING_VERSION_URL}`);
  process.exit(1);
}

async function main() {
  const args = process.argv.slice(2);
  const skipBuild = args.includes('--skip-build');
  const pollOnly = args.includes('--poll-only');

  const branch = getBranch();
  if (branch !== 'dev') {
    console.error(`❌ ship:dev only operates on branch "dev" (current: "${branch}").`);
    process.exit(1);
  }

  if (!pollOnly) {
    if (!skipBuild) {
      run('npx.cmd tsc --noEmit');
      run('npm.cmd run build');
      try {
        execSync(
          'git checkout -- tsconfig.tsbuildinfo src/lib/qa/qaHtmlContent.ts docs/living-manifest.md src/app/admin/living-manifest.json',
          { stdio: 'ignore' }
        );
      } catch {
        // Ignore if files are already clean
      }
    }

    run('git push origin dev');
  }

  const headSha = getHeadSha();
  await waitForRollout(headSha);
  runChatHealthAudit(5);
}

main().catch((err) => {
  console.error('❌ ship:dev failed:', err?.message || err);
  process.exit(1);
});
