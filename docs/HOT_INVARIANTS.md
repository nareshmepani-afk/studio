# Memory Weaver — Hot Subsystem Invariants (`<8 KB` Un-Truncatable Index)

> Quick-reference engineering guardrails distilled from `MW-415` through `MW-454`.  
> Always run `npm.cmd run bug:radar -- <target>` before fixing a bug so prior invariants are never undone.

---

## 1. Viewport, Windows DPI Scaling & CSS Cascade
- **Never mix `px-*` shorthand with `pr-*`/`pl-*` across breakpoints (`MW-453`):** `xl:px-8` (`>=1280px`) overrides `lg:pr-64` (`>=1024px`) back down to `32px`. Always split `pl-*` and `pr-*` axes explicitly (e.g. `pl-2 sm:pl-4 xl:pl-8 md:pr-16 lg:pr-[17.5rem]`).
- **Assume `600px–735px` browser height on Windows 125%/150% DPI laptops (`MW-454`):** Never hardcode tall pixel heights (`height: '530px'`) or raw `100vh`/`78vh` limits inside an `overflow-hidden` stage frame.
- **Bounded Floating Panels + Sticky CTA Footers (`MW-454`):** Floating calibration cards inside `videoContainerRef` must use `max-h-[calc(100%-60px)]` on their `absolute` wrapper, `max-h-full min-h-0` on the card, `overflow-y-auto` on the middle body, and `shrink-0` on the bottom CTA footer (`Confirm Alignment` / `Just Roll Camera`).
- **No Unconditional `lg:pr-72` on `ProductionDeck` Header/Footer (`MW-454`):** Header/footer must stay single-row on `1280px–1536px` laptops; never render duplicate `StudioSurfaceSwitcher` pills inside `SoloStage`.
- **Single-Line Mobile Pills (`MW-439`, `MW-450`):** Keep badge rows `whitespace-nowrap` in a dedicated flex header row separated from body text + CTA buttons; never squeeze badges beside a wide button on `390px` screens.
- **Scrollable Stage Door & Theatre Clearance (`MW-441`, `MW-454`):** `StudioLobby` must use `min-h-0 overflow-y-auto`; Maximum Theatre View must keep `stage-bottom-capture-dock` unoccluded at `z-[70]` with `bottom-36` clearance.
- **No Structural Wrapper `<div>` Injection (Rule 8):** Never wrap flex/grid children in extra `<div>`s just for telemetry; use capturing window listeners.

---

## 2. 5-Act State, Persistence & Cold Hydration
- **Wait for Cloud Vault Hydration Before Auto-Resume (`MW-448`, `MW-449`):** On `/studio/fireside`, never auto-open a fallback scene before Firestore `scenes` hydration finishes; open the most recently edited scene in pure chronological order at its saved Act.
- **Story Hook Resolution Priority (Rule 14):** Always resolve active narrative text in strict order `prose > originalHook > description`, and dual-sync `description` + `narratorLocationAtEvent` (`MW-438`) on flush so placeholders never survive.
- **Zero-Latency Optimistic UI (Rule 12):** Flip modal/review visibility flags synchronously (`0ms`) on click; never block UI transitions on `await flush(...)`.
- **Workspace Back-Arrow Isolation (`MW-447`):** Fireside top-left back arrow stays inside Fireside (stepping back to Chapters & Story Scenes at Act I); Soundstage back arrow flushes draft and calls `router.push('/studio')`.
- **Master Reel & Recording Truth (`MW-447`, `MW-455`):** UI surfaces (`FiresideStudioClient`, `SingleCardPromptCarousel`, `FiresideMobileSheets`, `FiresideCinemaView`) MUST import `isSceneCompleted` from `@/types/curriculum` (playable `takes` / `videoUrl` / `audioUrl`), NEVER `@/hooks/useCurriculumVault` (`actsCompleted: ['act2']` fires on unrecorded Act II Weave). `FiresideCinemaLightbox` must reset `duration` to `0` across scenes and never flip `isPlaying` to `true` when `mediaUrl` is empty.

---

## 3. WebRTC, Optics & Hardware Privacy
- **Gate `remote-camera-active` on Real Video Track Unmute / ICE (`MW-450`):** Never toast or flip Desktop Soundstage to wireless active before WebRTC RTP video frames unmute (`track.onunmute` / ICE connected).
- **Persistent `<video>` Mount & JSDOM-Safe `.play()` (`MW-450`):** Keep mobile `RemoteCameraView` `<video>` persistently mounted so `srcObject` binds on frame 1; always chain `videoRef.current.play?.()?.catch?.(() => {})` so JSDOM tests never throw.
- **V1 Remote Safeguard (`MW-448`):** Keep `SoloStage` authoritative across Acts I–V; route Act III `Phone Camera (QR)` to Solo Booth's QR modal and keep `Collab Suite` / `Remote Director` badged `Coming in V1.2` (non-trapping).
- **Digital Zoom & Virtual Camera Guard (`MW-435`, `MW-437`):** Lock zoom/softening during active recording; never trust local hardware PTZ while Wireless Lens is active; detect virtual cameras (e.g. NuroumBlur) before applying CSS softening.

---

## 4. Auth, Pre-Launch Gate & Gift Vouchers
- **Client-Safe Shared Helpers Only:** `useAuth.tsx`, `LoginForm.tsx`, `RegisterContent.tsx`, and `StagingLockContent.tsx` must **never** import `@/lib/prelaunch` (`firebase-admin`); always import `extractUnboxingVoucherCode` from `@/lib/prelaunch-shared`.
- **Unboxing Flow Contract (`MW-452`):**
  1. `/staging-lock` pre-fills `MW-...` from `?from=/unboxing/MW-...` and `staging-unlock` accepts valid `status === 'unredeemed'` `gift_vouchers/{CODE}` alongside `STAGING_ACCESS_PASSCODE`.
  2. Unauthenticated `UnboxingCeremonyStage` Claim routes to `/register?redirect=/unboxing/MW-...&name=...&email=...` with prominent `Already have an account? Sign in →` link.
  3. `/register` & `/login` pre-fill editable Name/Email (guarded by `TouchedRef`) and render `AUTH_CLAIMING_VOUCHER_BADGE`.
  4. `useAuth` auto-calls `/api/gift/redeem` after `createSessionAction` and routes directly to `/studio?claimed=heirloom`.
- **New Registration Host Pass Seed (`MW-451`):** `useAuth.tsx` seeds `directorPassStatus: 'free_host_pass_active'` on registration so invited testers do not hit `DirectorialUpsellDialog` in Part I Act III.
- **Transactional Auth Trigger & Gifted Plan Parity (`MW-467`):** `functions/src/index.ts` (`createUserProfile`) MUST run inside `db.runTransaction` with `{ merge: true }` and never overwrite existing `users/{uid}` fields (`membershipTier`, `directorPassStatus`, `role`, `vaultQuotaGb`, `giftRedeemedCode`). `createSessionAction` self-heals via `reconcileUserEntitlements`, and `/pricing` maps `'director_pass'`/`'director_monthly'` -> `'director'` and `'free_host_pass_active'` -> `'complimentary'`.

---

## 5. Dual-Surface Fireside <-> Soundstage Sync & Admin Governance
- **Single Source of Truth for 5-Vision Weave (`MW-446`):** Fireside Act II 5-Vision pills and Soundstage `productionTakes` sync bidirectionally via Firestore with 0ms Original revert.
- **Staging-Only `qa:bugs` & 3-Zone Parity:** `npm.cmd run qa:bugs` fails closed on `memory-weaver-8rk9t` (Prod); never push `dev` without local `npm.cmd run build` exit `0` and `/api/version` SHA confirmation.
- **Mandatory `/admin` Test-Account & UID Rule (`MW-453`, `MW-454`):** Every item, test URL, sign-off card, release gate, decision card, and dry-run step across `/admin` (`?suite=bugs`, `?suite=releases`, `?suite=dryrun`, `?suite=decisions`, `/admin/qa`) MUST visibly state the exact `Test Account` email + `UID` / session role required to verify it. `qa:bugs --create` and `POST /api/admin/bugs` fail closed (`validateBugReportTestAccount`) on user-owned document routes (`/studio/production/<id>`, `/review/<id>`, `/share/<id>`, `/cinema?id=...`) unless explicit `--email=<ownerEmail>` and `--user-id=<ownerUid>` are supplied.
