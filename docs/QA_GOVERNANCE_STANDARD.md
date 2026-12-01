# Memory Weaver Studio — Interactive QA & Playwright Governance Standard

> **Canonical Reference Extracted Verbatim from `.agents/AGENTS.md` (2026-12-01)**
> Consult this specification whenever authoring, updating, seeding, or syncing `qa_checklist_interactive.html`, `/admin/qa`, or native Playwright visual regression suites (`Rule 30` & `Rule 36` in `.agents/AGENTS.md`).

---
# 30. Mandatory Interactive QA Verification Artifact Standard (`qa_checklist_interactive.html`)
- **Strict Prohibition of Raw Text / Chat Step Lists**: The agent is **STRICTLY FORBIDDEN** from presenting testing checklists, QA step lists, or verification questionnaires as plain chat text or raw markdown bullet lists in chat mode.
- **Exclusive Live Cloud QA Portal Handoff (`/admin/qa`)**: ALL staging verification handoffs MUST link exclusively to the live cloud QA portal at **`https://dev.memoryweaver.studio/admin/qa#card-N`** (powered by `C:\Users\home\studio\qa_checklist_interactive.html` -> `src/lib/qa/qaHtmlContent.ts` and Cloud Firestore `qa_suites/active_deck/items`). Do NOT copy or link `<appDataDir>\brain\<conversation-id>/qa_checklist_interactive.html`.
- **Canonical Gold-Standard Archetype**: Every generated `qa_checklist_interactive.html` MUST strictly adhere to the layout, styling, and functionality established in archetype `404e609c-deb4-4f50-ad10-9ecb37719a78/qa_checklist_interactive.html`.
- **Mandatory 9-Zone Test Card Architecture (`#card-N`)**:
  Every test card MUST render all 9 visual zones in this exact order:
  1. **Zone 1: Header & Direct Route Trigger**:
     - Card container: `class="obsidian-card rounded-2xl p-6 border border-gray-800 transition" id="card-N" tabindex="0" onpaste="handleCardPaste(event, N)"`
     - Test badge (`TEST N`) + functional subcategory tag + bold descriptive title.
     - Step-by-step numbered test instructions `1)`, `2)`, `3)` with concrete actions and expected outcomes.
     - Clickable `[ 🔗 Open Test Route ↗ ]` button linking to the fully-qualified staging URL. Zero relative paths or placeholders permitted.
  2. **Zone 2: 📜 Governing Rules & Architectural Standards Strip**:
     - Visual tag pills linking relevant system rules (e.g. `Rule 5: Staging Verification`, `Rule 7: Universal Non-Degradation`, `Rule 12: Zero-Latency UI`, `Rule 20: Mandatory British English Orthography`, `Rule 27: Dual-Sweep Cognitive Protocol`).
  3. **Zone 3: 📊 Test Data & Input Parameters Grid**:
     - 3-column card grid containing key test parameters (e.g. Memory ID, Target URL, Commit SHA, Route Path, Input Strings).
     - Every single parameter card MUST render an inline `[ 📋 Copy ]` button calling `copyToClipboard(...)` providing 0ms clipboard copy and visual `✅ Copied!` confirmation.
  4. **Zone 4: 🛡️ Status Attribution & Rationale Banner**:
     - Dedicated banner showing **Status Attribution** (e.g. `Naresh Mepani / Antigravity Lead`) and **Status Rationale** explaining technical justification and test evidence.
  5. **Zone 5: 🥊 In-Flight Punch-List Resolutions Section**:
     - Dedicated container (`#punchlist-container-N`) with amber glow styling (`border-amber-500/25 bg-amber-950/20 rounded-xl p-3.5`).
     - Real-time verification tally badge (`#punchlist-badge-N`, e.g. `1/1 verified`).
     - Granular checklist items for in-flight micro-fixes and edge-case synchronisations batched during test sweeps.
     - Interactive `+ Add Fix` input bar (`#punchlist-new-input-N`) with Enter-key trigger, toggleable verification checkboxes (`togglePunchListItem(N, idx)`), and item removal triggers (`✕`).
     - Full `localStorage` persistence and automatic inclusion in both single-test copy and suite-level Markdown reports.
  6. **Zone 6: Evaluation Strip with Toggle-Off & Per-Card Reset**:
     - `[ ✅ PASS ]`, `[ ❌ FAIL ]`, `[ ⚠️ BACKLOG ]`, and `[ ↺ Reset ]` buttons calling `setStatus(N, 'PASS')` / `setVerdict(N, 'pass')` with active glow states and live HUD updating.
     - **Toggle-Off / Unclick Support**: Clicking an already active verdict button (e.g. clicking PASS when already marked PASS) immediately deselects / unclicks it, reverting the card back to PENDING.
     - **Per-Card Reset Button**: Clicking `[ ↺ Reset ]` immediately clears the card's verdict back to PENDING without requiring a full suite reset. All actions update the live HUD ring, tally strip, and storage in 0ms.
  7. **Zone 7: Observations & Telemetry Vector Ingestion (2-Column Grid)**:
     - Left: `Feedback & Observations` textarea (`#notes-N`) with `oninput="saveNotes(N)"`.
     - Right: `Per-Test Telemetry Vector Ingestion` textarea (`#telemetry-N`) with `oninput="parseTelemetry(N)"` auto-generating live visual chips (`🏷️ Trace`, `👤 Email`, `🆔 UID`, `📍 Path`, `🔖 Ver`) with 0ms targeted DOM updating without losing textarea focus.
  8. **Zone 8: 📷 Screenshot & Evidence Engine**:
     - Dropzone (`#dropzone-N`) supporting drag-and-drop, file browser trigger, and card-level clipboard paste (`Ctrl+V` on card).
     - Responsive thumbnail gallery with lightbox zoom, image download link, and individual delete `×` button.
  9. **Zone 9: Global Lightbox Modal**:
     - Fixed image overlay with zoom preview, download button, and `Esc` / click-to-close handler.
- **Mandatory Top HUD Header Architecture**:
  - Glow blur accent backdrop.
  - Rollout verification status badge, target commit SHA, and staging environment URL.
  - Circular SVG progress ring (radius 28, circumference 175.929) with animated `stroke-dashoffset` tracking completion percentage.
  - Completion tally strip (`X Pass • Y Fail • Z Backlog • W Pend`).
  - `[ ⚡ Ping Edge ]` live latency probe fetching `/api/version` and reporting round-trip latency and live edge `commitSha`.
  - `[ 🎯 Next Test ]` smooth-scroll navigation button jumping to the first pending test card.
  - `[ Reset ]` confirmation reset button.
  - Quick Actions Bar: `[ 📋 Copy Markdown Report ]` (formats complete evaluation markdown ready to paste into chat), `[ 💾 Export JSON ]`, `[ 📂 Import JSON ]`, and Staging Passcode badge (`MW-STAGE-2026`).
- **Prerequisite Deployment Gate (Rule 5)**: The artifact MUST NOT be generated, linked, or handed off until a programmatic live probe against `https://dev.memoryweaver.studio/api/version` confirms that the active `commitSha` matches the newly committed Git SHA.

# 30.1. QA Status State Preservation, Cross-Commit State Migration & Status Lineage Protocol
- **Zero Status Loss Principle**: When the user submits a QA Verification Suite report in chat, the agent MUST treat that evaluation as the definitive source of truth. Test statuses, feedback notes, observations, telemetry, and attachments MUST NEVER be wiped, discarded, or silently reset when regenerating the QA checklist artifact for a new commit SHA.
- **Cross-Commit State Migration Bridge in Browser Storage**:
  - The client-side storage engine in `qa_checklist_interactive.html` MUST NOT use isolated, ephemeral storage keys that abandon previous results when `commitSha` changes.
  - When loading a new commit version, the engine MUST check for previous test session data across all prior commit keys (and a unified persistent session store `mw_qa_state_v1_latest`) and seamlessly migrate existing evaluations (Statuses, Notes, Telemetry Vectors, Screenshots) into the new version.
  - **Strict Title-Based Lineage & True Untested Initialisation**: Cross-commit state migration MUST match tests strictly by exact test `title` (or signature), NEVER by numeric array indices (`state.statuses[i]`). Brand-new tests in a sprint/release MUST initialize cleanly in `UNTESTED` (Pending) state without inheriting previous tests' PASS statuses.
- **Mandatory Status Attribution & Lineage Field**:
  - Every test card MUST render an explicit **Status Attribution & Lineage** badge and a **Status Rationale** description explaining *why* the test is currently in that state:
    1. `✅ PASS — Verified by User (Commit [SHA])`: Retained from previous user QA submission because the test passed and was unaffected by recent changes.
    2. `⏳ RE-TEST — Fix Deployed by Agent (Commit [SHA])`: Reset from `❌ FAIL` because a targeted code fix was deployed. The card MUST display a dedicated summary of what was fixed and what to verify.
    3. `⏳ PENDING — Awaiting Verification`: Newly introduced test or untested path awaiting evaluation.
    4. `⚠️ BACKLOG — Tracked in Backlog ([Ticket ID])`: Deferred to a documented backlog item.
- **Permanent Test Suite State Sync in Generator Scripts**:
  - Whenever generating or modifying `scripts/generate_qa_checklist.js`, the agent MUST synchronize the default test suite definitions with the user's latest verified results and provide explicit `statusAttribution` and `statusRationale` entries for each test item.

# 30.2. Mandatory Line-by-Line QA Ingestion Sweep & Actionable Observation Protocol
- **The Zero-Skipped-Notes Mandate**: When the user submits ANY QA Verification Suite report, markdown summary, or test feedback (whether 1 test or 10 tests), the agent is **STRICTLY FORBIDDEN** from merely reading the top-level summary line (e.g. `8 Passed | 0 Failed`) and assuming all tests require zero action.
- **Systematic Line-by-Line Ingestion Sweep**:
  - The agent MUST parse and audit EVERY individual test card in the report line-by-line, regardless of whether the card is marked `✅ PASS`, `❌ FAIL`, or `⏳ PENDING`.
  - The agent MUST inspect and evaluate:
    1. The exact text in `Feedback / Notes`
    2. Any attached screenshot tally (`Screenshots Attached: N`)
    3. Any user questions, edge cases, or feedback annotations (e.g. `COUNTRY - GERMANY`, `Worked after refresh`, `Should i see invoice in the sandbox?`)
- **Mandatory Explicit Itemisation in Agent Responses**:
  - The agent's response MUST explicitly itemise, quote, and directly address EVERY user comment and note found in the submission.
  - The agent MUST NEVER summarize passed tests into a generic bullet list that conceals, glosses over, or ignores user observations or attached notes.
- **Observation-to-Action Pipeline on Passed Tests**:
  - If a test is marked `✅ PASS` but contains a user observation, metadata discrepancy, or refinement request (such as `COUNTRY - GERMANY` indicating an unpopulated Country field), the agent MUST:
    1. Treat the observation as a high-priority production defect / refinement vector.
    2. Trace the root cause immediately across data fixtures, schemas, and UI forms.
    3. Implement the fix, run local unit tests (`npm.cmd test`) and production build gates (`npm.cmd run build`), commit, push, and verify rollout on staging per Rule 5.
    4. Report the exact resolution to the user before closing the test cycle.
- **The Premature Milestone Celebration Lock**:
  - The agent is **STRICTLY FORBIDDEN** from declaring a milestone 100% complete, closing tickets, or transitioning to future ideation/suggestions if ANY user comment, note, observation, or question in the QA submission remains unanalyzed, unanswered, or unaddressed.

# 30.3. Attention-First Test Card Organisation & Smart Triage
- **Attention-First Default (Actionable & Newest on Top)**:
  Whenever generating or updating `qa_checklist_interactive.html`, the default top view 
  MUST present the **Active Verification Deck** containing all `PENDING`, `RETEST`, and 
  newly introduced sprint test cards in reverse chronological order (Newest first, e.g. Test 35, 34...).
  Historical `PASS` cards MUST be grouped into a **Verified Reel Archive** that is neatly 
  categorised by target route and collapsed by default, preventing tester scroll fatigue 
  while preserving complete historical evidence.
- **Deep-Link Anchor Navigation Mandate**:
  Every handoff message provided by agents MUST include the exact target anchor hash 
  (e.g. `file:///C:/Users/home/studio/qa_checklist_interactive.html#card-35`).
  The interactive script MUST auto-expand, scroll to, and visually highlight the targeted 
  card with a luminous focus ring on page load.
- **Interactive View Toggles in HUD**:
  The checklist header HUD MUST provide dynamic view toggles:
  1. `🔥 Active & Newest First` (Default: Pending/Retests at top, newest first)
  2. `🗺️ Journey Route Flow` (Grouped by Route URL, Act I → Act III sequence)
  3. `📦 Milestone Sprints` (Grouped by MW milestone/sprint release)

# 30.4. Canonical Hotspot (HS_) Taxonomy, Panel-Based QA Indexing & Deep-Linking Protocol

To prevent syntax drift, fragmented test identifiers, and cognitive search friction between staging overlays and the interactive verification harness, all testable UI elements MUST adhere to the canonical 4-segment hotspot grammar and panel indexing standards:

## 30.4.1 Canonical 4-Segment Grammar
Every interactive element, input container, modal trigger, or lifecycle badge MUST define its `data-hotspot-id` (and matching `data-testid`) using this strict 4-segment structure:

$$\mathbf{HS\_[SURFACE]\_[PANEL/VIEW]\_[ELEMENT/ACTION]\_[TYPE]}$$

1. **Namespace Prefix**:
   - Always `HS_` in uppercase snake_case.
   - **Strict Prohibition**: Kebab-case (e.g. `fireside-script-toggle-btn`) and unprefixed identifiers are strictly forbidden.
2. **Surface Scope (`[SURFACE]`)**:
   - `DESKTOP_`: Act I–V Theatrical Soundstage (`/studio`, `/studio/production/[id]`).
   - `FIRESIDE_`: Mobile Armchair Experience (`/studio/fireside`).
   - `SHARED_`: Cross-surface universal components (Global Modals, Auth Sheets, Drawers).
3. **View / Panel Container (`[PANEL/VIEW]`)**:
   - `HEADER_`: Top navigation HUD, user account badge, language tray, staging environment indicator.
   - `SPINE_`: Chapter Spine Rail, Part steppers, scene tokens, and Act progress tabs.
   - `CAROUSEL_`: Prompt spark storytelling card deck, narrative script body, armchair editor.
   - `RECORDER_`: Video viewfinder, audio waveform meters, capture slates, retake docks.
   - `DRAWER_`: Slide-over sheets, selection room, bonus recollection forms, follow-up inquiries.
   - `MODAL_`: Full-screen dialogs, confirmation interlocks, soundcheck sandboxes.
4. **Element & Action Descriptor (`[ELEMENT/ACTION]`)**:
   - Concise, intent-based naming (e.g. `SCRIPT_EDIT`, `SPARK_TOGGLE`, `DOCK_MINIMISE`, `STAGE_PROGRESSION`, `NAV_DESKTOP`).
5. **Semantic Type Suffix (`[TYPE]`)**:
   - `_BTN`: Clickable interactive button or link action.
   - `_TAB`: Navigational tab or stepper pill.
   - `_DRAWER` / `_MODAL`: Flyout containers and modal dialogs.
   - `_INPUT` / `_TEXTAREA`: User input and text entry surfaces.
   - `_SLATE` / `_CARD`: Content cards or state wrappers.
   - `_BADGE`: Read-only indicators, status chips, or lifecycle pills.

## 30.4.2 Interactive Checklist Panel Indexing & Hotspot Cloud
In `qa_checklist_interactive.html`:
1. **Tier 3 Panel-Based Filtering**: The header HUD MUST provide physical UI panel filter buttons:
   - `[ 🌐 All Panels ]`
   - `[ 🧭 Top Dock & Auth ]` (Filters cards validating Header, Auth, and Dock components)
   - `[ 📜 Spine & Stepper ]` (Filters cards validating ChapterSpineRail and Steppers)
   - `[ 🃏 Story Card & Prose ]` (Filters cards validating Carousel, Scriptorium, and Script Editor)
   - `[ 🎙️ Studio Recorder ]` (Filters cards validating Act III Viewfinder and Audio Recorders)
   - `[ 🎞️ Selection Reel ]` (Filters cards validating Darkroom and Selection Drawers)
2. **Visual Hotspot Chip Cloud on Every QA Card**:
   - Each test card MUST render a dedicated **Covered Hotspots** chip cloud in Zone 1.
   - Clicking any chip copies its `data-testid` directly to the tester's clipboard and displays an instant confirmation toast.
3. **Staging-to-Checklist Deep-Linking (`#hotspot-HS_...`)**:
   - When given a URL hash matching a hotspot ID (e.g. `#hotspot-HS_FIRESIDE_CAROUSEL_SPARK_TOGGLE_BTN`), the checklist MUST automatically locate the card testing that component, open the Verified Reel Archive if collapsed, clear route filters if hidden, smooth-scroll to the card, and pulse an amber highlight halo (`ring-4 ring-amber-400`).

# 30.5. In-Flight Punch-List Resolution Protocol & Micro-Defect Triage
- **Zero-Backlog In-Flight Resolution**: When a tester identifies a focused snag, edge-case bug, or alignment defect during live staging testing of an active test card (e.g. Test 49 initial deep-link query parameter synchronisation), the engineering lead may resolve it in-flight via a targeted micro-commit rather than forcing premature backlog deferral or abandoning the ongoing verification cycle.
- **Dedicated Punch-List Section per Test Card**:
  - Every test card in `qa_checklist_interactive.html` renders a dedicated **`🥊 In-Flight Punch-List Resolutions (Test N)`** container (`#punchlist-container-N`) with amber warning glow and verification tally badge (`#punchlist-badge-N`, e.g. `1/1 verified`).
  - Contains an interactive `+ Add Fix` input bar (`#punchlist-new-input-N`) allowing testers and agents to record granular micro-defects (`Punch-List N.M: [Description]`) on the fly.
  - Each item renders an interactive verification checkbox calling `togglePunchListItem(N, idx)`, a direct route link (`🔗 Open ↗`), and an item removal trigger `✕` (`removePunchListItem(N, idx)`).
- **Persistent State & Multi-Channel Export**:
  - Punch-list entries are saved into `state.punchLists` and persisted to browser `localStorage` under both the commit key and `mw_qa_state_v1_latest`.
  - When new commits are deployed, punch-list resolutions migrate seamlessly across versions alongside notes, telemetry, and screenshots.
  - Both Single Test Copy (`[ 📋 Copy Test N ]`) and Suite-Level Markdown Reports (`[ 📋 Copy Markdown Report ]`) automatically include verified punch-list line items (`- [x] Punch-List N.M: [Description]`), providing an immutable verification trail.

# 30.6. Mandatory Tester Persona State Audit & Bifurcated Clean-Slate/Progressed Test Protocol (Rule 30.5 / GOV-MW-142)

## 30.6.1 Pre-Flight Account State Audit
Before creating, updating, or formatting ANY test checklist card (`#card-N`) in `qa_checklist_interactive.html` or QA release templates, the agent MUST programmatically query the designated tester’s live database state via MCP tools (`auth_get_users` + `firestore_list_documents`):
1. **Identify Existing Memories**: Extract active document IDs, canonical `sceneId`, title, active `productionStage` (1, 2, 3, 4), and `actsCompleted`.
2. **Identify Clean-Slate Scenes**: Extract curriculum scenes (from the 31 available) that have NO document and 0 draft prose under that user's UID.

## 30.6.2 Strict Bifurcated Test Categorisation
Every test item within a card MUST explicitly declare its pre-condition category:
- **Category A: Clean Slate (Zero-State / Unrecorded)**:
  - *Applicability*: Features verifying empty state affordances, suppression of premature next-act buttons, initial prompt placeholder display, unedited sensory seed chips, or initial draft CTAs.
  - *Mandatory Route*: Must point strictly to a verified clean-slate scene (e.g. Scene 2 `part-1-scene-2`). Linking to an existing memory scene for a clean-slate test is strictly prohibited.
- **Category B: Progressed State (Existing Memory / Non-Degradation)**:
  - *Applicability*: Features verifying stage resumption, downstream act progression, cross-reload persistence, or edit preservation on previously saved records.
  - *Mandatory Route*: Must point strictly to the active document ID route (e.g. `/studio/production/ey96djU6qR1BrDGnvZwp?act=1`).

## 30.6.3 Clean-Slate Preservation Guardrail & Fallback Candidates
- **The Clean-Slate Burn Hazard**: If a tester clicks `[ 🔗 Open Clean Slate (Scene 2) ↗ ]` and types into the box or tests autosave, Scene 2 is no longer a clean slate—it becomes a persisted Firestore draft document. The next time they re-test Category A, Scene 2 will behave as a progressed state rather than an empty slate.
- **Mandatory Fallback Designation**: In the Zone 2 Persona Audit, always designate two alternative clean-slate candidate scenes:
  - **Primary Zero-State Candidate**: e.g., Part I Scene 2 (`part-1-scene-2` • *The Brass Spice Tin*)
  - **Fallback Zero-State Candidate**: e.g., Part I Scene 4 (`part-1-scene-4` • *The Family Album*)
- **Administrative Draft Reset Protocol**: Provide a copyable 1-click administrative reset curl/command or Firestore delete snippet in Zone 2 to purge test drafts for the designated scene if soiled during QA execution.

## 30.6.4 Mandatory Zone 2 Tester Persona Callout Card
Every checklist card MUST render a dedicated, visually elevated `TESTER PERSONA AUDIT` box within Zone 2 displaying:
- Tester Email and Firebase UID.
- Table of existing memory document IDs, their scene titles, and active stages.
- Explicit designation of both Primary and Fallback verified clean-slate routes for zero-state testing.
- Target edge commit SHA verified live via `/api/version`.

## 30.6.5 Multi-Route Direct Action Buttons in Zone 1
Zone 1 MUST NOT render a single ambiguous link. It must provide dedicated, clearly labeled direct action buttons:
- `[ 🔗 Open [Surface] (Clean Slate • Scene X) ↗ ]`
- `[ 🔗 Open [Surface] (Existing Memory • Doc [ID]) ↗ ]`
- `[ 🔗 Open [Surface] (Fallback Clean Slate • Scene Y) ↗ ]`

# 30.7. Zero-Prompt Atomic QA Checklist Authoring & Artifact Metadata Refresh Protocol
- **Zero-Prompt Pre-Commit Mandate**: The user MUST NEVER have to prompt or remind the agent to update `qa_checklist_interactive.html` or sync `MW-QA-Deck-Active`. Whenever executing ANY user-facing feature, UI modification, or bug fix (`FEAT-*`, `UI-*`, `UX-*`, `BUG-*`), authoring the corresponding test card (`#card-N`) or sub-item (`Item N.M`) in `C:\Users\home\studio\qa_checklist_interactive.html` and verifying `npx.cmd vitest run src/test/qa_template.test.ts` is a **mandatory pre-commit step** BEFORE `npm.cmd run build` and `git commit`. Stopping a turn after writing code/unit tests without updating `qa_checklist_interactive.html`, committing, pushing, polling `/api/version`, and syncing `MW-QA-Deck-Active` is a Critical Process Violation.
- **Post-Rollout SHA Stamp & Drive Sync (`npm run qa:sync`)**: Immediately after `/api/version` confirms the pushed `commitSha` is live on staging, the agent MUST execute `npm.cmd run qa:sync -- --operator="<Actor>"` (`scripts/syncQADeck.ts`), which automatically stamps the active 8-char and 7-char Git SHA into `<title>`, `#header-target-sha`, and `#header-edge-sha` in `C:\Users\home\studio\qa_checklist_interactive.html` and updates the canonical `MW-QA-Deck-Active` (`17_Nuc3VTM1DC9V9kII9dej-Q_5XL70Rl-mZN7uA-O3c`) in Google Drive.
- **Zero Local Brain Artifact Copy (`https://dev.memoryweaver.studio/admin/qa` Exclusive)**: Do NOT copy `qa_checklist_interactive.html` into `<appDataDir>\brain\<conversation-id>/qa_checklist_interactive.html` or link local `file:///` QA artifacts in chat. All user testing occurs exclusively on `https://dev.memoryweaver.studio/admin/qa`. Always ensure `src/lib/qa/qaHtmlContent.ts` is synchronised with `C:\Users\home\studio\qa_checklist_interactive.html` before `npm.cmd run build` so `/admin/qa` serves the latest test cards.
- **In-Flight `PASS` Verdict Baking & Non-Destructive Union Merge**: When a user clicks `Pass` on an item (or shares a screenshot / states they are testing a subsequent item like `Item 58.3`) and requests an in-flight enhancement (e.g. External USB Camera/Mic), the agent MUST bake their passed sub-items (e.g. `'58_1': 'pass'`) directly into `DEFAULT_ITEM_VERDICTS` and the HTML `<button id="btn-item-pass-N-M" class="... active !bg-emerald-500 ...">` in `qa_checklist_interactive.html` so neither browser refreshes, new artifact paths, nor `npm run qa:sync` ever lose or ignore the user's `PASS` clicks. Furthermore, `loadState()` in `qa_checklist_interactive.html` MUST always perform a non-destructive union merge (`{ ...DEFAULT_ITEM_VERDICTS, ...itemVerdicts, ...state.itemVerdicts }`) across `STORAGE_KEY`, `mw_qa_state_v1_latest`, and `window.name`.

# 30.8. Mandatory Per-Item & Per-Card Inline Feedback, Screenshot, Telemetry & 1-Click Report Parity
- **Zero-Regression on Feedback & Evidence Controls (Rule 7 + Rule 30)**: When authoring multi-item cards (`Item N.1..N.M` inside `#card-N`), agents are **STRICTLY FORBIDDEN** from rendering bare `[ Pass ] [ Fail ]` sub-items that lack inline feedback, screenshot, console log, and telemetry inputs, or omitting `#telemetry-N`, `copySingleTestReport(N, this)`, or `onpaste="handleCardPaste(event, N)"` on the parent card.
- **Inline Per-Item Feedback Drawer Auto-Open on `Fail`**: Every sub-item (`Item N.M`) MUST provide an inline `[ 💬 Feedback / 📸 ]` button (`#btn-item-feedback-N-M`) and collapsible drawer (`#item-feedback-drawer-N-M`) containing Narrative Feedback (`#item-notes-N-M`), Console Error Log (`#item-console-N-M`), Telemetry Event Trace (`#item-telemetry-N-M`), Screenshot Dropzone & `Ctrl+V` Paste (`#item-dropzone-N-M`), and `[ 📋 Copy Item N.M Report ]`. Clicking `Fail` on any sub-item MUST automatically expand and focus its inline feedback drawer immediately below that item so the tester never has to scroll to the bottom of a multi-screen card.
- **Mandatory On-Disk `qa_checklist_interactive.html` Vitest Shield (`src/test/qa_template.test.ts`)**: `src/test/qa_template.test.ts` MUST read and validate the live `C:\Users\home\studio\qa_checklist_interactive.html` file on disk (not merely synthetic fixtures in `scripts/generate_qa_checklist.js`), asserting that every card `1..TOTAL` and every sub-item preserves full feedback, screenshot, telemetry, and report-copy capabilities.

# 30.9. Unified Sub-Item & Card State Serialization, Auto-Rollup & Legacy Format Normalisation
- **Mandatory `itemVerdicts` & Evidence Serialization in `exportJSON()` and `generateMarkdownReport()`**: Both `exportJSON()` (`💾 Export JSON`) and `generateMarkdownReport()` (`📋 Copy Full Report for Agent`) in `qa_checklist_interactive.html` MUST serialize `itemVerdicts`, `itemNotes`, `itemConsoleLogs`, `itemTelemetry`, and `punchLists` alongside top-level `verdicts`. Exporting only card-level `verdicts` while omitting sub-item verdicts (`Item N.M`) is strictly forbidden.
- **Automatic Parent Card Roll-Up (`updateItemProgress`)**: Whenever all sub-items on a multi-item card (`CARD_ITEM_COUNTS[cardNum]`) reach `pass` (`passed === total`), `updateItemProgress(cardNum)` MUST automatically promote `verdicts[cardNum] = { verdict: 'pass', timestamp: ... }`, activate `#btn-pass-N`, and update the HUD tally and Verified Reel Archive without requiring a redundant click at the bottom of the card. Likewise, when baking a verified multi-item card into HTML defaults, the agent MUST add all sub-items to `DEFAULT_ITEM_VERDICTS` AND the parent card number to `DEFAULT_CARD_VERDICTS`.
- **Legacy Verdict Schema Normalisation (`normalizeVerdictEntry` & `getVerdictCode`)**: Because browser `localStorage` may contain historical snapshots where `verdicts[N]` was stored as a plain string (`"pass"`) rather than `{ verdict: "pass", timestamp: "..." }`, `loadState()`, `importJSON()`, `getVerdict()`, `isActionable()`, and `updateTally()` MUST always normalize entries via `normalizeVerdictEntry()` / `getVerdictCode()` so `.toUpperCase()` never throws a `TypeError` during report generation.

# 30.10. Mandatory Deterministic Query Parameter Overrides & Live Database State Independence (GOV-MW-161)

## 30.10.1 The Persistent Staging Database Reality
- **The "Clean Slate Fallacy"**: Agents frequently suffer from developer bias—assuming that testing routes (`/studio/fireside?id=part-1-scene-1`) will execute against empty, freshly initialised databases. On public staging (`dev.memoryweaver.studio`), authentic tester accounts (`nareshmepani@hotmail.com`, `nareshmepani@googlemail.com`) possess persistent Firestore memories, multiple recorded video/audio takes, and complex stage progressions.
- **The State Machine Masking Phenomenon**: When a memory scene achieves completion (`isSceneCompleted === true`), the platform intentionally unmounts earlier drafting and recording controls, replacing them with downstream review surfaces (e.g. `FiresideCompletedReelCard`). Authoring a test case that expects an uncompleted recording or drafting control without an override on an already-completed scene is an immediate test failure.

## 30.10.2 Mandatory Deterministic Staging Overrides Standard
Every user-facing test route authored in `qa_checklist_interactive.html` or chat handoffs MUST utilise deterministic staging query parameter overrides:
1. **Clean-Slate Override (`?clean_slate=true` / `&clean_slate=true`)**:
   - *Requirement*: Mandatory for any test asserting unwritten canvas states, empty sensory seed chips, or suppression of premature downstream stage progression.
   - *Architecture*: Implemented non-destructively in client memory hooks (`useStudioData.ts` and `useCurriculumVault.ts`) to return a pristine zero-state memory without modifying or deleting authentic Firestore records.
2. **Direct Recording Floor Override (`&record=true` / `&retake=true` / `&act=3`)**:
   - *Requirement*: Mandatory for any test asserting microphone/camera activation, countdown timers, take recording, video/audio memo toggles, or stream safety interlocks (e.g. Item 59.3).
   - *Architecture*: Implemented in `FiresideStudioClient.tsx` to force `forceRecordMode = true`, bypassing the completed reel card and instantly mounting the recording booth for an additional take even on scenes with 10+ existing takes.
3. **Dual-Route Link Standard in Checklist Cards**:
   - When authoring checklist cards for state-dependent actions, the agent MUST provide two explicit clickable route buttons:
     - **Primary Action Button**: The canonical route with the deterministic override (e.g. `[ 🔗 Open Recording Route (&record=true) ↗ ]`).
     - **Alternative Candidate Button**: A verified zero-take / unprogressed candidate scene (e.g. `[ 🔗 Open Alternative Unrecorded Route (Scene 3) ↗ ]`).

## 30.10.3 Cross-Surface Implementation Parity Mandate
Whenever introducing a query parameter override or state guardrail:
- **Full-Platform Parity**: The override MUST be implemented across ALL relevant surfaces (Desktop Soundstage and Mobile Fireside). Modifying Desktop hooks while leaving Fireside un-updated (or vice versa) is strictly prohibited.
- **Bi-Directional Stream Lock Parity**: All recording surfaces (`FiresideVideoRecorder` AND `TactileVoiceRecorder`) must wire their recording callbacks (`onRecordingChange`) to global surface state so that flight safety interlocks function identically across both video and voice recording modes.
- **Automated Regression Shield**: Automated unit tests in `src/test/` MUST verify that both surfaces honour the override parameter and that template tests in `src/test/qa_template.test.ts` pass before commit.

# 30.11. Mandatory Closed-Domain Biographical & Temporal Grounding Invariant (Truth Shield - GOV-MW-162)

## 30.11.1 The Factual Horizon Invariant (Zero Temporal Extrapolation)
- **Absolute Prohibition on Biographical Hallucination**: In an oral history and memoir application, AI-fabricated calendar years, dates, ages, medical causes, or historical facts violate the narrator's authentic trust and discredit the platform.
- **Undated Event Relative Grounding**: If the narrator recounts ancestral or personal events without specifying an exact calendar year (e.g. parents sailing from Kutch to Kenya), AI synthesis prompts and models are strictly FORBIDDEN from inventing or extrapolating a specific year (such as "In 1956"). Undated events MUST be framed using respectful relative phrasing ("In those early years,", "Generations before that turning point,", "Long before my own memory began,").

## 30.11.2 Ban on Synthetic Few-Shot Template Injection
- **Elimination of Template Bleed**: Prompts must NEVER contain synthetic opening sentence examples with specific narrative verbs or placeholder years (e.g. banning `(e.g., "In ${anchorYearStr}, a young family stepped forward...")`). LLMs treat few-shot examples as mandatory fill-in-the-blank templates and fabricate unmentioned dates to fit the sentence structure.

## 30.11.3 Deterministic Dual-Mode Temporal Sanitization (`sanitizeTemporalFidelity`)
- **Algorithmic Guard**: All AI-synthesized narrative scripts and sensory anchor chips MUST pass through deterministic post-processing before persisting to database or returning to UI.
- **Allow-List Extraction**: An authorized year Allow-List is extracted from the user's declared narrative prose, metadata `dateComponents.year`, and mathematical timeline horizon (`anchorYear + durationQuantity`).
- **Differentiated Grammar Rules**:
  1. **Narrative Prose Rule**: Unauthorized opening year clauses (`In <YEAR>,`) are replaced with natural narrative phrasing (`"In those early years,"` or `"Before that turning point,"`), and standalone unauthorized years are replaced with contextual references (`"that era"`), preserving prose fluidity without changing authentic facts.
  2. **Sensory Anchor Chip Rule**: Short UI sensory chips (e.g. `RHYTHMIC SOUND OF SEA WAVES IN 1956`) MUST cleanly strip unauthorized `" IN <YEAR>"` / `" in <YEAR>"` suffixes rather than inserting sentence clauses (e.g. resolving cleanly to `"Rhythmic sound of sea waves"`).

# 30.12. Mandatory 3-Bucket Taxonomy & Zero-State Isolation Standard for QA Checklist Authoring & Amendments (GOV-MW-163)

## 30.12.1 Mandatory 3-Bucket Taxonomy Classification
When authoring or amending ANY test card (`#card-N`) or sub-item (`Item N.M`) in `qa_checklist_interactive.html` or `/admin/qa`, the agent MUST explicitly classify the test item into one of three canonical operational buckets:

1. **Bucket 1: Zero-State / Read-Only UI Verification**:
   - *Scope*: Verifying unwritten canvas states, solid gilded ingot CTA beacons, empty sensory trays, unwritten chapter placeholders, and suppressed downstream progression buttons.
   - *Mandatory Launcher Parameter*: The test route URL MUST include `?clean_slate=true` (or `&clean_slate=true`).
   - *Strict Prohibition*: Agents are **STRICTLY FORBIDDEN** from authoring zero-state tests that point to bare canonical scene routes (e.g. `/studio/fireside?id=part-1-scene-2`) without `?clean_slate=true`. Authentic tester accounts possess persistent database records; omitting `?clean_slate=true` will inevitably cause false negative failures due to pre-existing data.
   - *Visual Badge*: Must declare badge: `❄️ CLEAN SLATE (READ-ONLY)`.

2. **Bucket 2: Mutation, Recording, AI-Weave & Write Verification**:
   - *Scope*: Verifying narrative typing and autosave, Weave AI generation, audio/video take recording, act progression (Act I -> Act II), draft resets, and scene modifications.
   - *Mandatory Launcher Parameter*: The test route URL MUST provide a deterministic sandbox fixture launcher: `?qa_seed=<itemId>` (e.g. `?id=part-1-scene-1&qa_seed=59.3`).
   - *Deterministic Sandbox Binding*: The runtime MUST bind the scene to an isolated test document:
     `docId = qa_fixture_${userId}_${itemId.replace('.', '_')}`
   - *Strict Prohibition*: Agents are **STRICTLY FORBIDDEN** from pointing mutation or recording tests directly to authentic user memories (e.g. `ey96djU6qR1BrDGnvZwp`) or un-seeded canonical scenes. Doing so corrupts authentic user data and triggers "Take in progress" or "Master reel locked" gates.
   - *Visual Button & Badge*: Must provide dedicated `[ 🧪 Launch Sandbox Scene (?qa_seed=N.M) ↗ ]` button and badge `🧪 SANDBOX FIXTURE`.

3. **Bucket 3: Direct Hardware, Platform & Authentication Verification**:
   - *Scope*: Verifying USB camera/mic discovery, media stream teardown, screen resizing/foldable responsive styling, `/staging-lock` perimeter authentication, Stripe billing checkout, `/api/version` edge checks, and administrative email operations.
   - *Mandatory Route*: Direct canonical staging URL without synthetic interception.
   - *Visual Badge*: Must declare badge: `⚡ DIRECT PLATFORM`.

## 30.12.2 Dual-Key Test Scene Cleanup Engine
- The top HUD of `qa_checklist_interactive.html` and `/admin/qa` MUST provide a dedicated **[ 🧹 Clean Up QA Test Scenes ]** action button.
- Clicking triggers a safety confirmation modal and invokes `cleanUpAllQaFixtures(userId)`.
- **Absolute Preservation of Authentic User Data**: The cleanup engine is cryptographically restricted to deleting ONLY documents matching `id >= 'qa_fixture_' && id <= 'qa_fixture_\uf8ff'`. Under NO circumstances may authentic user memoirs or recordings be purged.

## 30.12.3 Strict Metadata-Only Firestore Seeding Invariant (`seed-qa-firestore.ts`)
- When running `scripts/seed-qa-firestore.ts` to sync or seed Firestore collection `qa_suites/active_deck/items`:
  1. The script MUST perform a **strict metadata-only merge** on existing documents.
  2. The script updates `title`, `steps`, `targetRoute`, `bucket`, and `syncedAt`.
  3. **Zero-Overwrite Invariant**: The script is **STRICTLY FORBIDDEN** from overwriting or resetting existing `verdict`, `notes`, `telemetryTrace`, or `screenshots`. Any seed operation that wipes a tester's verified `PASS` verdict or uploaded test screenshot is an immediate Critical Process Violation.

# 30.13. Mandatory Chrome DevTools Preset & Viewport Dimension Specification Rule (GOV-MW-164)
- **Zero Ambiguity on Viewport Testing**: Whenever authoring or presenting ANY testing instructions, QA cards, or checklist sub-items (`Item N.M`) involving viewport dimensions, responsive breakpoints, mobile safe areas, or device touch simulation, the agent is **STRICTLY FORBIDDEN** from specifying ambiguous widths (e.g. *"test at 850px"*, *"in mobile viewport"*, *"resize browser"*) without explicitly designating:
  1. **Canonical Chrome DevTools Built-In Preset**: An exact, existing device from Chrome DevTools' standard dropdown list.
  2. **Explicit Dimensions (`Width × Height`)**: Realistic viewport height (never squished netbook heights like `531px`).
  3. **DevTools Zoom & Orientation Guidance**: Explicitly specifying `Fit to window` and Portrait/Landscape where appropriate.
- **Canonical DevTools Device Preset Hierarchy**:
  - **Mobile Tier (`< 768px`)**:
    - *Default Standard*: **`iPhone 16 Pro Max` (`440 × 956`)** or **`iPhone 16` (`393 × 852`)**.
    - *Compact Mobile Fallback*: **`iPhone SE` (`375 × 667`)**.
  - **Tablet Tier (`768px – 1023px`)**:
    - *Default Standard*: **`iPad Mini` (`768 × 1024`)** (under DevTools *TABLETS & DESKTOPS*).
    - *Alternative Tablet (Responsive Mode)*: `Dimensions: Responsive` set to **`850 × 1000`** with Zoom `Fit to window`.
  - **Desktop Tier (`≥ 1024px`)**:
    - *Default Standard*: **Toggle Device Mode OFF (`Ctrl + Shift + M`)** in standard maximised desktop browser window.
    - *Emulated Desktop Preset*: **`iPad Pro 13` (`1024+ × 1366`)** or `Dimensions: Responsive` set to **`1280 × 800`**.
- **Mandatory Visual Display on QA Cards**: In `qa_checklist_interactive.html` and `/admin/qa`, every responsive sub-item's `⚠️ HOW TO REACH & TEST:` box MUST include an explicit device preset directive:
  `📱 DevTools Preset: Select "[Device Preset Name]" ([W × H]) from Dimensions dropdown (Zoom: Fit to window).`


---

# 36. Native Playwright Staging Visual Regression Protocol & Automated Release Gate

## 36.1 Zero-Cost Native Playwright Architecture
- **Mandatory Native Playwright (`@playwright/test`)**: To eliminate repetitive manual human viewport checking across mobile (360px), tablet (820px), and desktop (1440px), visual regression testing MUST use native Playwright (`expect(page).toHaveScreenshot()`).
- **No Paid Third-Party SaaS (Percy)**: The project MUST NEVER introduce paid third-party snapshot SaaS (like Percy/BrowserStack) when native Playwright provides identical pixel-diffing capabilities for free, with zero monthly quotas, zero external network egress requirements, and instant local execution.

## 36.2 Staging-Targeted Headless Execution
- **Exclusive Staging Base URL**: Playwright E2E suites MUST target `https://dev.memoryweaver.studio` to test the true Firebase Auth, Cloud Run, and App Hosting edge runtime rather than broken localhost environments.
- **Three Standard Device Viewport Profiles**:
  1. `Small Mobile`: Samsung Galaxy S8+ (`360×740px`) & iPhone SE (`375×667px`) — Validates zero horizontal overflow (`scrollWidth <= clientWidth`), no clipped buttons, and 2-column grid contracts.
  2. `Tablet`: iPad Air (`820×1180px`) — Validates intermediate `[ 🧭 Explore ▾ ]` popover navigation and teleprompter console layout.
  3. `Desktop`: Widescreen (`1440×900px`) — Validates full 5-Act production timeline, right-column keepsake canvas previews, and full navbar.

## 36.3 Automated QA Checklist Artifact Integration
- **Zero-Friction Screenshot Ingestion**: Playwright test runs MUST output captured screenshots into the artifact directory and automatically inject them into `qa_checklist_interactive.html`, rendering green verified visual cards and eliminating manual DevTools screenshot taking for human reviewers.

