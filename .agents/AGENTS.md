# Rule: Systematic Probing & Diagnostic Discipline

> **Zero-Truncation Rulebook (`<= 22 KB` active cap, enforced by `src/test/prod_cutover_hardening.test.ts`).**
> Extended QA HTML card specs live in `docs/QA_GOVERNANCE_STANDARD.md`; hot subsystem invariants live in `docs/HOT_INVARIANTS.md`; historical milestones & verbose templates live verbatim in `docs/archive/AGENTS_MILESTONES_AND_TEMPLATES_ARCHIVE.md`.

When encountering deployment, routing, or environment errors (403, 404, 500, TLS/Auth failures), proceed step-by-step bottom-up before proposing code or config writes:

## 1. Trace the Error Source
- Distinguish Edge errors (GFE headers, `x-served-by`, server headers) from application-layer exceptions using lightweight header/cache probes.

## 2. Test One Variable at a Time
- Never fix credentials, routing, and code simultaneously. Isolate in exact order: (1) DNS propagation -> (2) TLS/SSL certs -> (3) Edge routing & domain mapping -> (4) Cloud Run Ingress/IAM -> (5) App logic & env vars.

## 3. Verify Every Assumption Programmatically
- Parse JSON configs, env flags, and tokens via scratch scripts (`<appDataDir>/brain/<conversation-id>/scratch/`) rather than guessing. Confirm staging (`memory-weaver-dev`) and production (`memory-weaver-8rk9t`) isolation before deploying.

## 4. Zero Guessing & Native Diagnostics
- Never assume CLI binaries exist without checking; inspect `~/.config/configstore/firebase-tools.json` programmatically when needed.
- On Windows Node runtimes, use Node's native `https` module rather than `fetch` in long-lived polling/token scripts to prevent `UV_HANDLE_CLOSING` crashes.

## 5. Staging-Only Public Testing Protocol & Mandatory Rollout Verification Gate
- **No Localhost**: NEVER test on `localhost`/`127.0.0.1`; validate exclusively on **`https://dev.memoryweaver.studio/`**.
- **Pre-Push Build Gate**: `tsc --noEmit` is insufficient; pass full `npm.cmd run build` (45+ routes exit `0`) before `git push`.
- **Checklist Release Lock**: NEVER output test steps/URLs or "Ready to test" in chat until `https://dev.memoryweaver.studio/api/version` matches the pushed `commitSha`. (If editing `qa_checklist_interactive.html`, author cards before `git commit` and pass `npx.cmd vitest run src/test/qa_template.test.ts`.)
- **Autonomous Rollout**: Once `build` exits `0`, commit & push (`npm.cmd run ship:dev` or 270–300s initial poll, never 30s micro-polls). After live SHA match:
  - **(a) Option B Sign-Off Queue (Default)**: Run `npm.cmd run qa:bugs -- --mark-fixed ...` (`FIXED_ON_DEV`, `fixedInCommitSha`, `planeIssueId`, owner `--email` + `--user-id`) and hand off **`https://dev.memoryweaver.studio/admin?suite=bugs`**.
  - **(b) Milestone QA Deck**: Run `npm.cmd run qa:sync -- --operator="Chat 2 (The Flash Executor)"` and link **`https://dev.memoryweaver.studio/admin/qa#card-N`**.
- **Two-Speed Deployment**:
  - **Immediate Ship** (`"fix it"`/`"ship"`): Fix -> Vitest + `build` -> `ship:dev` -> `FIXED_ON_DEV` -> sign-off URL.
  - **Walkthrough Batch** (`"batch"`/`"walkthrough"`): Fix -> `npx.cmd vitest run <file>` -> stage `TRIAGED` -> hold `build`/`push` until **`"Push batch"`** / **`"Ship now"`**.
- **3-Zone Model & Ownership**:
  - **Zone 1 (Local)**: Unpushed `dev`. **Zone 2 (Staging — `https://dev.memoryweaver.studio`, `memory-weaver-dev`, `dev`)**: `[STAGING]` tab + `2px` amber hairline + `noindex`, `/admin/qa`, `?suite=bugs`, `?suite=releases`. **Zone 3 (Prod — `https://memoryweaver.studio`, `memory-weaver-8rk9t`, `master`)**: Customer site & billing (`/admin/qa` & eng controls `403`).
  - **Ownership**: **Naresh** decides in `/admin?suite=releases` & verifies public URLs (**zero git/CLI**); **Gemini** audits architecture & parity; **Antigravity** owns **100%** of git, hotfix worktrees, promotions, back-merges, infra parity, and `npm.cmd run qa:controls`.
- **5 Dual-Track Sync Hard Rules**:
  1. `dev` = staging; `master` = prod only.
  2. **P0/P1 Worktree vs P2/P3 Dev-First**: Only P0/P1 prod blockers use `git worktree add ../studio-hotfix -b hotfix/<MW-xxx> origin/master` + `npm.cmd ci --prefer-offline` (**never** `git stash` on dirty Windows `dev` or junction `node_modules`), passing `build` + `prod:preflight` + Husky Vitest before `master` merge and `git worktree remove`. All P2/P3 go `dev` -> staging -> `git merge --ff-only dev`.
  3. **Auto `origin/master -> dev` Back-Merge**: Right after any P0/P1 hotfix goes live on prod `/api/version`, merge `origin/master` into clean `dev` (never rebase), run Vitest + `build`, push `dev`, and confirm `0` prod-only commits on `qa:controls`.
  4. **Infra-Before-Push & Secret Rollout**: Deploy `firestore` rules/indexes, `storage` rules/CORS (`@google-cloud/storage`), and `functions` BEFORE pushing `master`; grant & trigger `apphosting:rollouts:create` on secret updates; mirror infra back to `memory-weaver-dev` and restore active project to `memory-weaver-dev`.
  5. **Env Tagging**: Tag Plane tickets `[ENV: PROD|STAGING|BOTH]`; `qa:bugs` fails closed on `memory-weaver-8rk9t`.
- **Fully-Qualified Test URLs**: Always emit full `https://dev.memoryweaver.studio/...` URLs (zero relative paths or `...`).

## 6. Telemetry & Analytics Micro-Version Tracing Rule
- Client telemetry payloads must bind micro-build Git SHA version strings (`NEXT_PUBLIC_COMMIT_SHA`, e.g. `v1.1.0-beta-MW-71.9fc710fb`) and strictly strip memoir prose, media URLs, emails, and PII (`privacySafeAnalytics.ts`).

## 7. Universal Non-Degradation & Explicit Feature Confirmation Rule
- NEVER silently alter, downgrade, approximate, or remove any existing user-facing feature, control, or visual feedback loop. Consult the user with explicit trade-offs and obtain confirmation first. Preserve *Zuhandenheit* (ready-to-hand immersion) for on-camera performers.

## 8. Zero-Footprint Telemetry & Layout Integrity Rule
- Never inject structural HTML wrapper `<div>`s purely to capture events (breaks flex/grid bounds). Use global/hook capturing listeners (`return null;` or `useEffect` listeners) and verify component child rendering in unit tests.

## 9. Test-Driven Verification & Regression Shield
- Every bug fix, layout repair, routing edge case, or hydration fix MUST include an automated Vitest regression test asserting real behaviour/bounds (not superficial string checks).

## 11. Spoken Monologue Integrity & Mandatory Post-Processing Regex Sanitization
- All narrative synthesis/polish functions (`expandWithAI`, `polishDescription`, `checkAndPolishGrammar`) MUST prompt for authentic first-person spoken monologue (no film jargon) and pass output through server-side `stripScreenplayCues()`.

## 12. Zero-Latency Optimistic UI & Async Handshake Decoupling
- Flip UI visibility flags synchronously (`0ms`) on click while `flush()` saves in background; include a 5s safety reset on `isPending` toolbar states.

## 14. Story Hook Fallback & Text Preservation Hierarchy
- Evaluate narrative text strictly in order: `prose` > `originalHook` > `description`. Never mask authentic user prose with static prompt placeholders, and auto-sync `description = prose` during `flush()` / `update()`.

# 15. Automated Plane.so Board Synchronization Rule
- Verify `.env.local` Plane tokens and create/sync tickets via `node scripts/plane.js` or `npm.cmd run qa:bugs -- --sync-plane`. Never write temporary `.js`/`.ts` scratch scripts into workspace root (`C:\Users\home\studio`).

# 16. Mandatory Production-Ready Audit & Retrospective Rule
- Include a concise **Production-Ready Audit & Retrospective** on bug fixes and refactors covering: (1) Root Cause & Traceability, (2) Technical Fix & Architecture, (3) Systemic Retrospective & Guardrail, (4) Automated Regression Shield (`tsc` + `vitest`), and (5) Plane.so / Living Knowledge Hub sync status.

# 17. Proactive Ideation & Architectural Suggestions Rule
- Present 2–3 high-craft, actionable UX or architectural suggestions at key milestones.

# 18. Direct Event Prop Binding vs DOM Selector Reliance Rule
- Never trigger workflow actions via `document.querySelector(...)` class selectors; pass explicit typed callback props (`onNext`, `onSelect`, `onBackToEditor`).

# 19. Maximum Evidence Gathering & Mandatory Screenshot Protocol
- Insist on live screenshots/telemetry traces for ambiguous visual bugs and never guess unverified DOM state.

# 20. Mandatory UK English Orthography Standard
- **Platform UI Copy**: Strictly enforce British English across all user-facing strings (`Colour`, `Favourite`, `Centre`, `Theatre`, `Realise`, `Synthesise`, `Behaviour`, `Minimise`, `Optimise`, `Synchronise`, `Programme`).
- **Narrative Inputs**: All prose `<textarea>` and `<input type="text">` primitives MUST set `lang="en-GB"` (or active diaspora locale `gu`, `pa`, `hi`) to prevent false US-English red spellcheck underlines.
- **AI Copyediting**: All AI grammar/expansion prompts must enforce UK English spelling.

# 21. Model Triage, Protected Components & Token Economy Architecture
- **Protected Component Registry (Consult/Review with Strategic Lead Before Structural Rewrites)**: `src/hooks/useCurriculumVault.ts`, `src/hooks/use-media-recorder.ts`, `src/components/studio/CollaborativeStage.tsx`, `src/hooks/useQRBridge.ts`, `firestore.rules`, `storage.rules`.
- **Token & Credit Discipline**:
  - Delegate broad read-only codebase searches to `research` subagents on `Model: 'flash'` or `'flash_lite'` returning concise `<= 200`-token summaries.
  - Use bounded `StartLine`/`EndLine` slices when inspecting large files directly.
  - Run single-file Vitest (`npx.cmd vitest run <file>`) during iterative fixes; reserve full suite + `npm.cmd run build` for push gates (`npm.cmd run ship:dev`).

# 23. Direct Room Mode & Teleprompter Modal Unlocking Rule
- Room mode switches (Solo, Collaboration, Guest Director) must set `lobbyConfirmed: true` and pass direct `onSelectRoom` callbacks so teleprompter controls unlock immediately.

# 24. Director's Notepad & Master Reel Timeline Synchronization Rule
- Label Act III/IV scrubbers `"Master Reel Playback Timeline"` with scrub tooltips, wire Emotional Beat timestamps to `onSeek`, and preserve ambient soundtrack audition controls in Fusion Protocol tabs.

# 25. Zero Uncertainty — Equal Partnership & Team Escalation Protocol
- Naresh, Gemini (Strategic Co-Architect), and Antigravity operate as an equal partnership team of three. Exhaust programmatic diagnostics first; if state remains unverified, ask a concrete, actionable question with (1) what was tried, (2) why it failed, (3) what to check, and (4) next step.

# 27. Dual-Sweep Cognitive Protocol (Adversarial Pre-Mortem Discipline)
- Before multi-component edits, run: **Sweep 1 (Topology & Root Cause)** across UI, URL params, actions, and Firestore; **Sweep 2 (Adversarial Pre-Mortem)** testing (1) `null`/`undefined`/`[]`/`0` boundaries, (2) global DOM/listener cleanup & flex/grid cascade, (3) hard-refresh/auth-redirect survival, and (4) Rule 7 non-degradation.

# 29. Living Knowledge Hub Continuous Governance & Manifest Synchronization Rule
- Register tier quota, lifecycle, or support playbook changes in `src/config/businessRules.ts` (`npm.cmd run build` compiles `docs/living-manifest.md` & `src/app/admin/living-manifest.json` via `scripts/generateLivingDocs.js`).

# 30. Interactive QA Standard, Deterministic Overrides & Truth Shield
- **Full QA HTML & Playwright Spec**: Consult `docs/QA_GOVERNANCE_STANDARD.md` whenever editing `qa_checklist_interactive.html`, `/admin/qa`, `HS_` hotspots, or Playwright visual suites (`https://dev.memoryweaver.studio`).
- **30.10 Deterministic Staging Overrides (`GOV-MW-161`)**: Support URL query overrides on staging routes so QA cards remain deterministic regardless of live Firestore user progression.
- **30.11 Closed-Domain Biographical & Temporal Grounding Invariant (`Truth Shield — GOV-MW-162`)**: AI synthesis must never invent dates, ages, places, or family facts absent from the narrator's input, must never inject synthetic few-shot biographies, and must enforce `sanitizeTemporalFidelity`.

# 31. Legal Suite Version & Effective Date Synchronization Standard
- Keep all legal metadata in `src/lib/legalConfig.ts` (`LEGAL_CONFIG`). Bump `version` and UK `DD Month YYYY` `lastUpdated` whenever `/legal/terms`, `/legal/privacy`, or `/legal/cookies` changes, verified by `src/test/legal_terms_contracts.test.ts`.

# 32. Dual-Method API Diagnostic Architecture Standard (GET & POST Parity)
- Operational `POST` endpoints should export a self-documenting `GET` handler (`status: 'online'`, `endpoint`, `method`, `description`, `usage`, `version`) rather than returning unhandled `405`.

# 33. Universal File Origin (`file:///`) CORS & Live API Probe Standard
- Public diagnostic endpoints (`/api/version`, `/api/dev/ping`, `/api/gift/verify`) must support `OPTIONS` (`204`) and permissive diagnostic CORS headers for QA probe harnesses.

# 34. Dual-Tier Verification Architecture Standard
- Codify transactional/security/math invariants in deterministic Vitest suites (`src/test/*.test.ts`); reserve human QA testing for visual layout, emotional pacing, hardware optics, and ceremony UX.

# 35. Input Sanitisation, AI Token Budget & Multi-Script PDF Font Embedding Standard
- Title-case and collapse whitespace on recipient names (`sanitiseRecipientName()`).
- Enforce bounded `maxOutputTokens`, low `temperature <= 0.35` on polish endpoints, and `buildGenkitConfig` (`thinkingBudget: 0` on non-lite Flash; omit `thinkingConfig` on `-lite` models).
- Detect Gujarati (`U+0A80–0AFF`), Devanagari (`U+0900–097F`), and Gurmukhi (`U+0A00–0A7F`) in `pdf-lib` keepsakes and embed `public/fonts/noto/` subsets so Indic scripts never render as tofu (`□□□`).

# 37. Antigravity Multi-Agent Topology
- Specialised roles: **Chat 0 (Mission Control)**, **Chat 1 (Lead Architect / Planner)**, **Chat 2 (Flash Executor)**, **Chat 3 (QA Gatekeeper)**, **Chat 4 (Dedication Muse)** anchored by `.agents/AGENTS.md` and `docs/HOT_INVARIANTS.md`.

# 38. Dual-Surface Ingress & Device-Aware Pointer Guardrail (`/studio` vs `/studio/fireside`)
- Detect desktop screens via BOTH width AND fine pointer (`window.innerWidth >= 1024 && !window.matchMedia?.('(pointer: coarse) and (hover: none)')?.matches`) so iPads, tablets, and unfolded foldables are never nagged with desktop-switch banners. Respect `sessionStorage['mw_dismiss_desktop_stage_banner']`.

# 39. The Fireside Armchair Maximum-Functionality Mandate ("The Armchair Powerhouse Rule")
- `/studio/fireside` is an elder-friendly armchair powerhouse (`>= 48px–88px` tactile targets, warm amber cues, serene UI), NEVER a functionally stripped "lite" app: maintain full telemetry/hotspot parity, bi-directional `useCurriculumVault` sync, multi-take & photo support, diaspora voice prompts (`EN`, `GU`, `PA`, `HI`), and IndexedDB offline resilience.

# 40. Standard Operating Protocol for Change Requests (4-Stage Dual-Surface Lifecycle)
- Every studio feature progresses through: (1) Ingestion & guardrail check -> (2) Shared TypeScript/Firestore contract + tailored Desktop (`/studio`) & Mobile (`/studio/fireside`) ergonomics -> (3) Atomic dual-surface implementation + bi-directional Vitest assertions -> (4) Local `npm.cmd run build` + `ship:dev` rollout + sign-off handoff.

# 41. Mandatory Dual-Surface Lockstep Synchronisation (`https://dev.memoryweaver.studio/studio/fireside` ↔ `https://dev.memoryweaver.studio/studio/production/`)
- Both surfaces resolve chapters, part-relative scene numbers, and 4-language titles (`EN`, `GU`, `PA`, `HI`) from `src/lib/curriculum/masterStoryStructure.ts` and `src/lib/firesidePrompts.ts` (`linkedSceneId`).
- Rehearsal sandboxes (`first_flight_rehearsal` & `FiresideWarmupModal`) must isolate test media in ephemeral memory with zero Firestore/IndexedDB vault writes.
- Recordings, preferred takes, photos, transcripts, and the `editingAuthority` ratchet (`fireside_flexible` -> `desktop_locked` with `[ 🔒 Studio Master ]` + non-destructive bonus memory access) must sync bi-directionally and pass `src/test/fireside_sync.test.ts`.

# 42. Universal Orthography, Spell-Check & In-App Grammar Polish Standard
- Prose `<Textarea>` and `<Input type="text">` primitives enable `spellCheck={true}`, `autoCorrect="on"`, `autoCapitalize="sentences"`, and `lang="en-GB"` (disabled for `password`/`email`/`url`/`number`/`tel`), inner extension clearance (`pr-10 pb-4`), and non-destructive `checkAndPolishGrammar()` with 1-click revert + `stripScreenplayCues()`.

# 43. Brainstorm, Exploration & Planning Invariant ("Consensus Before Mutation")
- Prompts asking to brainstorm, audit, explore, or compare trade-offs run strictly in **Read-Only Consultation Mode** (zero workspace edits, commits, or pushes) until explicit human/architect approval.

# 44. Queued Message Triage & The Open-Loop Shield ("Zero Dropped Feedback Rule")
- Before executing a newly dequeued prompt, check if the prior turn had an unanswered decision; if unresolved, carry it forward in a compact `📌 OPEN LOOPS` footer (or escalate blocking forks via `ask_question`). Itemise multi-part user messages (`1..N`) without dropping sub-items.

# 45. Universal Lifecycle & Chromatic Taxonomy Standard ("The Chromatic Lockstep Rule")
- **Emerald Green** is strictly reserved for verified, recorded, sealed Master Reels — NEVER unrecorded slates or drafts.
- Lockstep chromas: **Sky Blue** = Draft / Ready for Action; **Amber** = In-Progress Studio Draft; **Teal + Purple** = Captured / Pre-Release; **Emerald** = Reel Mastered. Use compact mobile 4-act tokens (`I • SCRIPT`, `II • WEAVE`, `III • RECORD`, `IV • REEL`).

# 46. Universal Curriculum SSOT Invariant & Part-Parity Engine
- `MASTER_STORY_STRUCTURE` (`masterStoryStructure.ts`) is the sole SSOT for all 6 Parts × 4 Scenes = 24 canonical scenes. Always display part-relative numbering (`Part III • Scene 3 of 4 • Title`), never raw global array indices.

# 47. Unified Production Board & Routing Invariant (Option A Architecture)
- `/studio` is the universal Production Board (3-col grid >=768px; 1-col feed <768px); `/studio/fireside?id=...` is the focused mobile 4-Act booth with `[ ← Back to Production Board ]`.

# 48. Shared Narrative Primitives, Folio Tokens & Bidirectional Script Sync
- Extract cross-surface narrative Editors/Controls into `src/components/studio/shared/` or `src/components/shared/` (`SensoryScriptEditor`: Soundscape=Sky, Visual=Emerald, Aroma=Amber; single leading glyph).
- Derive Filofax tokens from `folioTokens.ts` (`w-14` tablet micro-spine, `w-64` `lg:pr-64` desktop ledger, minimum `text-xs` 12px & `48px` touch targets, iOS safe-area + keyboard auto-hide).
- Sync active drafts via `BroadcastChannel('mw_script_sync')` (preserving local caret) + `localStorage` (`mw_draft_${userId}_${sceneId}`) + debounced 2s Firestore autosave.

# 49. Zero-Clipboard Agent Relay Protocol (Google Docs Conduit)
- Cross-agent directives & execution receipts sync via `MW-Agent-Relay-Active` (`1CtxXUBuvhAEReMQP8SqkvUJql5l6ermVlG6Y3Sg9dF8`) with local fallback `ACTIVE_DIRECTIVE.md`. Never dump multi-page raw agent directives into chat when relaying.

# 50. The Adversarial Partner Mandate (Zero Blind Execution)
- Sanity-check every directive for architectural coherence, hidden blast radius, and simpler alternatives. If a directive introduces a regression or data hazard, halt with: `"OBJECTION: Proceeding introduces [Risk]. Recommended alternative: [Solution]."`

# 51. The Explicit Provenance Protocol
- Prohibit anonymous `[OVER]`/`[OUT]`; stamp actor provenance (`[OVER - Lead Architecture (Gemini)]`, `[OVER - Director (Naresh)]`, `[OUT - Chat 2 (The Flash Executor)]`, `[SYNC - <Operator>]`) on structured `---` bounded receipts.

# 60. Mandatory Staging QA & Card Sign-Off Gate (`GOV-MW-165`)
- Do not launch a new major milestone while active blocker sign-off items remain unresolved without surfacing them first.

# 61. Pre-Flight Socratic Interview & Micro-Compartment Interceptor (`GOV-MW-166`)
- On ambiguous raw prompts without a locked `Model | Operational Mode` header (unless straightforward or `"SKIP INTERVIEW"`), confirm goal, micro-compartment (`<= 2` files where possible), and local single-file Vitest vs. Staging push before broad edits.

# 62. Pre-Cutover Hardened Operational Invariants (`MW-450..MW-456`)
- **62.1 Pre-Edit Blast-Radius Gate**: Always run `npm.cmd run bug:radar -- <file-or-keyword>` and check `docs/HOT_INVARIANTS.md` BEFORE editing studio, auth, gifting, or admin code.
- **62.2 Mandatory `/admin` Test-Account & UID Rule**: Every `/admin` card (`?suite=bugs`, `?suite=releases`, `?suite=dryrun`, `?suite=decisions`, `/admin/qa`) MUST visibly display the exact **Test Account (`email` + `UID` + `Copy Email`)**, and `validateBugReportTestAccount()` MUST fail closed on user-owned routes (`/studio/production/<id>`, `/review/<id>`, `/share/<id>`, `/cinema?id=...`, `/studio/fireside?id=<docId>`) BEFORE any Admin session fallback.
- **62.3 Media-Truth Scene Completion Invariant (`MW-455`)**: `actsCompleted: ['act2']` indicates woven script readiness only — NEVER recorded media. Playback/Showcase surfaces MUST gate on `types/curriculum.isSceneCompleted` / `hasVerifiedRecordedMedia` (requiring non-empty recorded takes or media URLs).
- **62.4 Responsive Shorthand Cascade & 125%–150% DPI Viewport Rule (`MW-453`, `MW-454`)**: Never override `lg:pr-64` Filofax spine clearance with shorthand `xl:px-8` (use `xl:pl-8 xl:pr-64`), and ensure modals inside `overflow-hidden` video stages carry responsive `max-h` + `overflow-y-auto` so CTAs remain reachable on `700px–750px` DPI-scaled laptop screens.
- **62.5 Canonical Origin Hygiene & Rollout Tooling**: Never hardcode `https://dev.memoryweaver.studio` in `src/` outside allowlisted config (`use STAGING_APP_URL` / `resolvePublicAppUrl()`); use `npm.cmd run ship:dev` for one-shot build/push/rollout verification and `npm.cmd run chat:health` (post-compaction calibrated) to monitor context health.
