#!/usr/bin/env tsx
/**
 * scripts/bug-radar.ts — Zero-Credit Local Bug Memory & Blast-Radius Radar
 * Usage:
 *   npm.cmd run bug:radar -- SoloStage.tsx
 *   npm.cmd run bug:radar -- src/components/studio/MemoryForm.tsx
 *   npm.cmd run bug:radar -- unboxing
 */

import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

interface CouplingRule {
  match: RegExp;
  subsystem: string;
  twins: string[];
  invariantRef: string;
}

const TWIN_SURFACE_MAP: CouplingRule[] = [
  {
    match: /MemoryForm|FilofaxDesktopSpine|folioTokens|ProductionDeck/i,
    subsystem: 'Desktop Scriptorium & Viewport Layout',
    twins: [
      'src/components/studio/MemoryForm.tsx',
      'src/components/studio/ProductionDeck.tsx',
      'src/components/navigation/folio/FilofaxDesktopSpine.tsx',
      'src/components/fireside/SingleCardPromptCarousel.tsx',
    ],
    invariantRef: 'docs/HOT_INVARIANTS.md §1 (Viewport, DPI Scaling & CSS Cascade)',
  },
  {
    match: /SoloStage|StudioLobby|CinemaStageSwitch|Teleprompter|useQRBridge|RemoteCameraView/i,
    subsystem: 'Act III Capture, WebRTC Wireless Lens & Optics',
    twins: [
      'src/components/studio/SoloStage.tsx',
      'src/components/studio/StudioLobby.tsx',
      'src/components/studio/RemoteCameraView.tsx',
      'src/hooks/useQRBridge.ts',
    ],
    invariantRef: 'docs/HOT_INVARIANTS.md §1 & §3 (Viewport + WebRTC/Optics)',
  },
  {
    match: /Fireside|SingleCardPromptCarousel|StudioDashboard/i,
    subsystem: 'Fireside Mobile <-> Desktop Soundstage Sync',
    twins: [
      'src/app/studio/fireside/FiresideStudioClient.tsx',
      'src/components/fireside/SingleCardPromptCarousel.tsx',
      'src/components/studio/FiresideMobileSheets.tsx',
      'src/components/studio/StudioDashboard.tsx',
    ],
    invariantRef: 'docs/HOT_INVARIANTS.md §2 & §5 (5-Act State + Dual-Surface Sync)',
  },
  {
    match: /RegisterContent|LoginForm|StagingLock|staging-unlock|useAuth|Unboxing|VoucherMinting|gift/i,
    subsystem: 'Auth, Pre-Launch Gate & Gift Vouchers',
    twins: [
      'src/components/auth/StagingLockContent.tsx',
      'src/app/api/auth/staging-unlock/route.ts',
      'src/components/gifting/UnboxingCeremonyStage.tsx',
      'src/app/register/RegisterContent.tsx',
      'src/components/auth/LoginForm.tsx',
      'src/hooks/useAuth.tsx',
    ],
    invariantRef: 'docs/HOT_INVARIANTS.md §4 (Auth, Pre-Launch & Gift Vouchers)',
  },
  {
    match: /Admin|BugTriage|FounderInbox|FounderDryRun|FounderDecision|bugReports|read-bug-reports|qa/i,
    subsystem: 'Admin Control Plane, Sign-Off Queue & Mandatory Test-Account Rule',
    twins: [
      'src/components/admin/BugTriageConsole.tsx',
      'src/components/admin/FounderInboxConsole.tsx',
      'src/components/admin/FounderDryRunConsole.tsx',
      'src/components/admin/FounderDecisionForm.tsx',
      'src/lib/bugReports.ts',
      'scripts/read-bug-reports.ts',
    ],
    invariantRef: 'docs/HOT_INVARIANTS.md §5 (Mandatory /admin Test-Account & UID Rule)',
  },
];

function runGit(cmd: string): string {
  try {
    return execSync(cmd, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  } catch {
    return '';
  }
}

function main() {
  const target = process.argv.slice(2).find((a) => !a.startsWith('--')) || '';
  if (!target) {
    console.log('Usage: npm.cmd run bug:radar -- <file-path-or-keyword>');
    process.exit(1);
  }

  console.log(`\n🧭 BUG RADAR // Target: "${target}"\n`);

  // 1. Recent git history for file path or keyword
  const resolved = path.resolve(process.cwd(), target);
  if (fs.existsSync(resolved)) {
    const rel = path.relative(process.cwd(), resolved).replace(/\\/g, '/');
    const history = runGit(`git log -n 8 --oneline -- "${rel}"`);
    console.log(`📜 Recent Commits Touching ${rel}:`);
    console.log(history || '  (no commits found)');
  } else {
    const byMsg = runGit(`git log -n 8 --oneline --grep="${target}" -i`);
    const byPath = runGit(`git log -n 8 --oneline -- "*${target}*"`);
    console.log(`📜 Recent Commits Matching "${target}":`);
    console.log(byMsg || byPath || '  (no matching commits found)');
  }

  // 2. Twin-surface blast-radius checklist
  const matchedRules = TWIN_SURFACE_MAP.filter((r) => r.match.test(target));
  console.log('\n🔗 Twin-Surface Blast Radius:');
  if (matchedRules.length === 0) {
    console.log('  (No preset coupling rule matched — verify desktop/mobile & /register+/login twins manually.)');
  } else {
    for (const rule of matchedRules) {
      console.log(`  • Subsystem: ${rule.subsystem}`);
      console.log(`    Invariants: ${rule.invariantRef}`);
      console.log(`    Check twins:`);
      for (const twin of rule.twins) {
        console.log(`      - ${twin}`);
      }
    }
  }

  // 3. 5-Question Root-Cause Gate
  console.log('\n🛡️ 5-Question Root-Cause Gate (Before Editing):');
  console.log('  1. Prior History : Did a past MW-xxx commit protect an invariant on these lines?');
  console.log('  2. Sibling Sweep : Does this exact pattern exist on any twin surface above?');
  console.log('  3. Full Cascade  : Checked base->2xl CSS, 125%/150% DPI height, & cold cloud hydration?');
  console.log('  4. Real Contract : Does the regression test assert behaviour/bounds (not just strings)?');
  console.log('  5. Admin Account : Does every /admin card & qa:bugs item specify the exact Test Account Email + UID?\n');
}

main();
