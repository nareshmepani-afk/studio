#!/usr/bin/env tsx
/**
 * scripts/chat-health.ts — Zero-Credit Antigravity Chat & Rulebook Bloat Auditor
 *
 * Scans local Antigravity conversation directories (`~/.gemini/antigravity/brain/*`)
 * and `.agents/AGENTS.md` on disk (0 AI credits, <200ms) to flag bloated threads
 * before they silently multiply per-turn token spend.
 *
 * Usage:
 *   npm.cmd run chat:health
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

interface ChatHealthRow {
  id: string;
  updatedAt: Date;
  transcriptKb: number;
  lineCount: number;
  artifactCount: number;
  verdict: 'GREEN' | 'AMBER' | 'RED';
  advice: string;
}

const AMBER_TRANSCRIPT_KB = 250;
const RED_TRANSCRIPT_KB = 600;
const AMBER_ARTIFACTS = 15;
const RED_ARTIFACTS = 30;
const SAFE_AGENTS_MD_KB = 24;

export function runChatHealthAudit(maxChats = 8): void {
  console.log('\n🩺 ANTIGRAVITY CREDIT & CONTEXT HEALTH AUDIT (0-Credit Local Scan)\n');

  // 1. Check .agents/AGENTS.md size vs. auto-truncation ceiling
  const agentsMdPath = path.resolve(process.cwd(), '.agents/AGENTS.md');
  if (fs.existsSync(agentsMdPath)) {
    const kb = Math.round(fs.statSync(agentsMdPath).size / 1024);
    if (kb > SAFE_AGENTS_MD_KB) {
      console.log(
        `⚠️  Rulebook (.agents/AGENTS.md): ${kb} KB [🔴 RED — >${SAFE_AGENTS_MD_KB} KB auto-truncates bottom rules & adds prompt overhead; archive old retrospectives to docs/archive/]`
      );
    } else {
      console.log(`✅ Rulebook (.agents/AGENTS.md): ${kb} KB [🟢 Healthy — 0% truncation]`);
    }
  }

  // 2. Scan recent Antigravity brain directories
  const brainRoot = path.join(os.homedir(), '.gemini', 'antigravity', 'brain');
  if (!fs.existsSync(brainRoot)) {
    console.log(`ℹ️  Brain directory not found at ${brainRoot}\n`);
    return;
  }

  const dirs = fs
    .readdirSync(brainRoot, { withFileTypes: true })
    .filter((d) => d.isDirectory());

  const rows: ChatHealthRow[] = [];

  for (const dir of dirs) {
    const convDir = path.join(brainRoot, dir.name);
    const transcriptPath = path.join(convDir, '.system_generated', 'logs', 'transcript.jsonl');
    if (!fs.existsSync(transcriptPath)) continue;

    const stat = fs.statSync(transcriptPath);
    const transcriptKb = Math.round(stat.size / 1024);
    const content = fs.readFileSync(transcriptPath, 'utf8');
    const lineCount = content ? content.split('\n').filter(Boolean).length : 0;

    let artifactCount = 0;
    const uploadedDir = path.join(convDir, '.user_uploaded');
    if (fs.existsSync(uploadedDir)) {
      artifactCount += fs.readdirSync(uploadedDir).length;
    }
    try {
      artifactCount += fs
        .readdirSync(convDir, { withFileTypes: true })
        .filter((f) => f.isFile() && !f.name.startsWith('.')).length;
    } catch {
      // ignore
    }

    let verdict: ChatHealthRow['verdict'] = 'GREEN';
    let advice = 'Healthy context window';
    if (transcriptKb >= RED_TRANSCRIPT_KB || artifactCount >= RED_ARTIFACTS) {
      verdict = 'RED';
      advice = 'Rotate -> + New Conversation w/ Opening Prompt (~85% credit savings)';
    } else if (transcriptKb >= AMBER_TRANSCRIPT_KB || artifactCount >= AMBER_ARTIFACTS) {
      verdict = 'AMBER';
      advice = 'Run /compact soon (~50% credit savings)';
    }

    rows.push({
      id: dir.name,
      updatedAt: stat.mtime,
      transcriptKb,
      lineCount,
      artifactCount,
      verdict,
      advice,
    });
  }

  rows.sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
  const recent = rows.slice(0, maxChats);

  console.log(`\n📊 ${recent.length} Most Recently Active Conversations:`);
  for (const r of recent) {
    const badge = r.verdict === 'RED' ? '🔴 RED  ' : r.verdict === 'AMBER' ? '🟡 AMBER' : '🟢 GREEN';
    const dateStr = r.updatedAt.toISOString().slice(0, 16).replace('T', ' ');
    console.log(
      `  ${badge} | ${r.id.slice(0, 8)}… | ${String(r.transcriptKb).padStart(5)} KB | ${String(
        r.artifactCount
      ).padStart(3)} files | ${dateStr}Z | ${r.advice}`
    );
  }
  console.log('');
}

if (require.main === module || process.argv[1]?.endsWith('chat-health.ts')) {
  runChatHealthAudit();
}
