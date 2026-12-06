/**
 * Canonical Prompt Playbooks — Single Typed Source of Truth (SSOT)
 *
 * Compiled at build-time by `scripts/generateLivingDocs.js` into `docs/PROMPT_TEMPLATES.md`
 * and rendered inside the Staging-only `BugTriageConsole` Prompt Playbooks drawer.
 */

import { STAGING_APP_URL } from './environment';

export type PromptPlaybookId =
  | 'bug-intake-prod'
  | 'surgical-fix-regression-lock'
  | 'gated-cutover-check'
  | 'prod-verification';

export interface PromptBugContext {
  reportId?: string | null;
  planeIssueId?: string | null;
  title?: string | null;
  description?: string | null;
  traceId?: string | null;
  userId?: string | null;
  userEmail?: string | null;
  path?: string | null;
  appVersion?: string | null;
  fixedInCommitSha?: string | null;
}

export interface PromptPlaybook {
  id: PromptPlaybookId;
  order: number;
  title: string;
  modelHeader: string;
  operationalMode: '[Use Fast]' | '[Use Planning]';
  purpose: string;
  template: string;
}

const HARD_HOLDS_LINE =
  'Hard Holds (0 edits): ctrl-stripe-live-mode-switch = PENDING, master (Production), /pricing, 6-Month Pass scope, nareshmepani@hotmail.com, Super Admin roles, AGENTS.md, useCurriculumVault.ts, use-media-recorder.ts, CollaborativeStage.tsx.';

export const PROMPT_PLAYBOOKS: readonly PromptPlaybook[] = [
  {
    id: 'bug-intake-prod',
    order: 1,
    title: '1. @bug-intake [PROD]',
    modelHeader: 'Model: [Gemini 4 Hydrogen — High] | Operational Mode: [Use Planning]',
    operationalMode: '[Use Planning]',
    purpose: 'Register a Production bug + telemetry trace into Staging /admin?suite=bugs & Plane.so (0 app edits).',
    template: `Model: [Gemini 4 Hydrogen — High] | Operational Mode: [Use Planning] — Using the @bug-intake skill rules, register this [PROD] bug into Staging (memory-weaver-dev /admin?suite=bugs) and Plane.so with title "[PROD] {{title}}", traceId "{{traceId}}", userId "{{userId}}", userEmail "{{userEmail}}", path "{{path}}", and version "{{appVersion}}" (0 app code edits; 0 browser subagent launches; 0 full-doc reads).

Symptom:
{{description}}

Check prior VERIFIED bugs and docs/HOT_INVARIANTS.md for any regression link, inspect only targeted lines on the affected component(s), and challenge our hypothesis as an equal partner before patching.
${HARD_HOLDS_LINE}`,
  },
  {
    id: 'surgical-fix-regression-lock',
    order: 2,
    title: '2. Surgical Fix + Regression Lock',
    modelHeader: 'Model: [Gemini 4 Hydrogen — Low] | Operational Mode: [Use Fast]',
    operationalMode: '[Use Fast]',
    purpose: 'Apply a targeted fix on dev for an existing MW-xxx card, add // INVARIANT + Vitest regression lock, and ship to Staging.',
    template: `Model: [Gemini 4 Hydrogen — Low] | Operational Mode: [Use Fast] — Fix {{planeOrReportId}} ("{{title}}") on dev for route {{path}} (traceId: {{traceId}}, account: {{userEmail}} / {{userId}}).

Requirements:
1. Run \`npm.cmd run bug:radar -- <target>\` and check docs/HOT_INVARIANTS.md before editing.
2. Add an inline \`// INVARIANT ({{planeOrReportId}}): ...\` comment at the edited line and a \`regression {{planeOrReportId}}\` Vitest test asserting real DOM/behaviour bounds.
3. Run targeted Vitest, then \`npm.cmd run ship:dev\` until ${STAGING_APP_URL}/api/version matches the pushed SHA, and mark {{reportId}} FIXED_ON_DEV via \`qa:bugs\`.
${HARD_HOLDS_LINE}`,
  },
  {
    id: 'gated-cutover-check',
    order: 3,
    title: '3. Gated dev -> master Cutover Check',
    modelHeader: 'Model: [Gemini 4 Hydrogen — High] | Operational Mode: [Use Fast]',
    operationalMode: '[Use Fast]',
    purpose: 'Verify prod:preflight, qa:bugs, qa:controls, and origin/master..origin/dev diff before fast-forwarding to Production.',
    template: `Model: [Gemini 4 Hydrogen — High] | Operational Mode: [Use Fast] — {{planeOrReportId}} is VERIFIED (PASS) on ${STAGING_APP_URL}{{path}}. Run a quiet pre-cutover check (\`npm.cmd run prod:preflight\`, \`qa:bugs\`, \`qa:controls\`, and \`git diff --stat origin/master..origin/dev\`; 0 browser subagent launches, 0 full-doc reads, <=20 lines output) and prepare the dev -> master fast-forward cutover for memory-weaver-8rk9t.

Challenge our cutover assumptions as an equal partner—flagging any rule/index/secret/project-switch edge cases or simpler steps before pushing master.
${HARD_HOLDS_LINE}`,
  },
  {
    id: 'prod-verification',
    order: 4,
    title: '4. Prod Verification',
    modelHeader: 'Model: [Gemini 4 Hydrogen — Low] | Operational Mode: [Use Fast]',
    operationalMode: '[Use Fast]',
    purpose: 'Confirm live Production SHA, HTTP 200 routes, and 3-zone parity after master rollout.',
    template: `Model: [Gemini 4 Hydrogen — Low] | Operational Mode: [Use Fast] — Verify Production cutover for {{planeOrReportId}} (expected SHA: {{sha}}) on https://memoryweaver.studio/api/version, plus HTTP 200 on https://memoryweaver.studio{{path}}, /pricing, and /studio. Confirm active Firebase CLI project is restored to memory-weaver-dev and report 3-zone parity in <=10 lines.
${HARD_HOLDS_LINE}`,
  },
] as const;

export function interpolatePromptPlaybook(
  playbook: PromptPlaybook,
  bug?: PromptBugContext | null
): string {
  const cleanTitle = (bug?.title || bug?.description || '<short scene/route symptom>')
    .replace(/^\[PROD\]\s*/i, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);

  const tokens: Record<string, string> = {
    title: cleanTitle,
    description: (bug?.description || '<paste observed behaviour / screenshot notes>').trim(),
    reportId: bug?.reportId || '<bug_report_id>',
    planeOrReportId: bug?.planeIssueId || bug?.reportId || 'MW-xxx',
    traceId: bug?.traceId || '<mw_telemetry_xxx>',
    userId: bug?.userId || '<uid>',
    userEmail: bug?.userEmail || '<user_email>',
    path: bug?.path || '/studio',
    appVersion: bug?.appVersion || 'v1.1.0-beta',
    sha: bug?.fixedInCommitSha || '<commit_sha>',
  };

  return playbook.template.replace(/\{\{(\w+)\}\}/g, (_, key: string) => tokens[key] ?? `{{${key}}}`);
}

export function compilePromptTemplatesMarkdown(): string {
  const sections = PROMPT_PLAYBOOKS.map((p) =>
    [
      `## ${p.title}`,
      `> **Mode:** \`${p.modelHeader}\`  `,
      `> **Purpose:** ${p.purpose}`,
      '',
      '```text',
      p.template,
      '```',
    ].join('\n')
  );

  return [
    '# Memory Weaver — Canonical Prompt Playbooks',
    '',
    '*Auto-compiled at build-time from [promptPlaybooks.ts](../src/config/promptPlaybooks.ts) by `scripts/generateLivingDocs.js`. Do not edit this file directly.*',
    '',
    ...sections,
    '',
  ].join('\n');
}
