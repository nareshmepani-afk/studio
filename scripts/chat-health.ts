#!/usr/bin/env tsx
/**
 * scripts/chat-health.ts — Zero-Credit Antigravity Chat & Rulebook Bloat Auditor
 *
 * Scans local Antigravity conversation directories (`~/.gemini/antigravity/brain/*`)
 * and `.agents/AGENTS.md` on disk (0 AI credits, <200ms) to flag bloated threads
 * using active post-compaction window size alongside cumulative disk transcript size.
 *
 * Usage:
 *   npm.cmd run chat:health
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export interface TranscriptWindowMetrics {
  activeWindowKb: number;
  diskTranscriptKb: number;
  compactionCount: number;
  lineCount: number;
}

interface ChatHealthRow extends TranscriptWindowMetrics {
  id: string;
  updatedAt: Date;
  artifactCount: number;
  verdict: 'GREEN' | 'AMBER' | 'RED';
  advice: string;
}

const AMBER_ACTIVE_KB = 250;
const RED_ACTIVE_KB = 600;
const AMBER_ARTIFACTS = 15;
const RED_ARTIFACTS = 30;
const SAFE_AGENTS_MD_KB = 24;

const CHECKPOINT_LINE_RE = /"type"\s*:\s*"CHECKPOINT"/;

/**
 * Computes active post-compaction transcript size (bytes from the latest SYSTEM
 * CHECKPOINT record onward) alongside total cumulative on-disk transcript size.
 */
export function computeTranscriptWindowMetrics(rawContent: string): TranscriptWindowMetrics {
  const diskBytes = Buffer.byteLength(rawContent, 'utf8');
  const diskTranscriptKb = Math.round(diskBytes / 1024);
  if (!rawContent) {
    return { activeWindowKb: 0, diskTranscriptKb: 0, compactionCount: 0, lineCount: 0 };
  }

  const lines = rawContent.split(/\r?\n/).filter(Boolean);
  let lastCheckpointIdx = -1;
  let compactionCount = 0;

  for (let i = 0; i < lines.length; i++) {
    if (CHECKPOINT_LINE_RE.test(lines[i])) {
      compactionCount++;
      lastCheckpointIdx = i;
    }
  }

  const activeSlice =
    lastCheckpointIdx >= 0 ? lines.slice(lastCheckpointIdx).join('\n') : rawContent;
  const activeWindowKb = Math.round(Buffer.byteLength(activeSlice, 'utf8') / 1024);

  return {
    activeWindowKb,
    diskTranscriptKb,
    compactionCount,
    lineCount: lines.length,
  };
}

export function runChatHealthAudit(maxChats = 8): void {
  console.log('\n🩺 ANTIGRAVITY CREDIT & CONTEXT HEALTH AUDIT (0-Credit Local Scan)\n');

  // 1. Check .agents/AGENTS.md size vs. auto-truncation ceiling
  const agentsMdPath = path.resolve(process.cwd(), '.agents/AGENTS.md');
  if (fs.existsSync(agentsMdPath)) {
    const bytes = fs.statSync(agentsMdPath).size;
    const kb = (bytes / 1024).toFixed(1);
    if (bytes > SAFE_AGENTS_MD_KB * 1024) {
      console.log(
        `⚠️  Rulebook (.agents/AGENTS.md): ${kb} KB [🔴 RED — >${SAFE_AGENTS_MD_KB} KB auto-truncates bottom rules & adds prompt overhead; archive old retrospectives to docs/archive/]`
      );
    } else {
      console.log(`✅ Rulebook (.agents/AGENTS.md): ${kb} KB [🟢 Healthy — <= ${SAFE_AGENTS_MD_KB} KB, 0% truncation]`);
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
    const content = fs.readFileSync(transcriptPath, 'utf8');
    const metrics = computeTranscriptWindowMetrics(content);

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
    let advice = 'Healthy active context window';
    if (metrics.activeWindowKb >= RED_ACTIVE_KB || artifactCount >= RED_ARTIFACTS) {
      verdict = 'RED';
      advice = 'Rotate -> + New Conversation w/ Opening Prompt (~85% credit savings)';
    } else if (metrics.activeWindowKb >= AMBER_ACTIVE_KB || artifactCount >= AMBER_ARTIFACTS) {
      verdict = 'AMBER';
      advice = 'Run /compact soon (~50% credit savings)';
    }

    rows.push({
      id: dir.name,
      updatedAt: stat.mtime,
      ...metrics,
      artifactCount,
      verdict,
      advice,
    });
  }

  rows.sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
  const recent = rows.slice(0, maxChats);

  console.log(`\n📊 ${recent.length} Most Recently Active Conversations (judged by post-compaction Active KB):`);
  for (const r of recent) {
    const badge = r.verdict === 'RED' ? '🔴 RED  ' : r.verdict === 'AMBER' ? '🟡 AMBER' : '🟢 GREEN';
    const dateStr = r.updatedAt.toISOString().slice(0, 16).replace('T', ' ');
    const compactTag =
      r.compactionCount > 0
        ? `Disk ${String(r.diskTranscriptKb).padStart(5)} KB · ${r.compactionCount}x compacted`
        : `Disk ${String(r.diskTranscriptKb).padStart(5)} KB`;
    console.log(
      `  ${badge} | ${r.id.slice(0, 8)}… | Active ${String(r.activeWindowKb).padStart(4)} KB (${compactTag}) | ${String(
        r.artifactCount
      ).padStart(2)} files | ${dateStr}Z | ${r.advice}`
    );
  }
  console.log(
    '\nℹ️  Note: /compact is a manual button/command you type when Antigravity warns your thread is over 250 KB (or right after a push finishes).\n'
  );
}

const isDirectRun =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1] &&
  path.resolve(process.argv[1]).endsWith('chat-health.ts');

if (isDirectRun) {
  runChatHealthAudit();
}
