# STATE — TAB

## 3.18 Production deploy + AI token accounting (2026-11-27, updated 2026-12-09)

**Merged and deployed:**
- PR #86 merged to `main` as `250a5f6` (squash).
- PR #87 merged to `main` as `31f41ce` (squash) with AI token accounting and failed-stream
  rollback, then Pages `smartboard-eg` and Worker `smartboard-ai-api` deployed from `main`.
- Production evidence:
  ```text
  GET https://smartboard-ai-api.yk445kauod.workers.dev/api/health
    → {"ok":true,"db":true,...}
  GET https://smartboard-ai-api.yk445kauod.workers.dev/api/config
    → {"verificationRequired":false,"authConfigured":true}
  GET https://smartboard-eg.pages.dev/                    → 200 text/html
  GET https://smartboard-eg.pages.dev/api/health          → {"ok":true,"db":true,...}
  GET https://smartboard-eg.pages.dev/app/projects        → 200
  PATCH /api/orgs/:id without token                       → 401 unauthorized
  Pages headers                                           → HSTS, nosniff, SAMEORIGIN
  ```

**Phase 2 — P2-RTR-03 (AI token accounting):**
- `ProviderCompletion`/`CompletionResult` carry optional `usage`; OpenAI-compatible, Anthropic
  and Workers AI adapters read `prompt_tokens`/`completion_tokens` and
  `input_tokens`/`output_tokens` (including usage in streamed chunks when a provider sends it).
- `finish_ai_usage` accepts `p_input_tokens`/`p_output_tokens` and writes them to `ai_usage`;
  absent values stay NULL. The 7-argument function is applied to the production database and
  verified via `pg_proc`:
  `p_id uuid, p_status text, p_provider text, p_model text, p_latency integer,
  p_input_tokens integer, p_output_tokens integer`.

**Phase 2 — P2-AGT-03 partial:** a failed stream rolls the board back to the pre-generation
snapshot. `board.restore` carries a validated `BoardDoc`; the agent waits for the live-draw queue
before restoring, so no late step can overwrite the rollback. User-initiated stop still keeps the
partial board for «أكمل».

**Phase 2 — P2-AUD-01:** browser speech is now the primary TTS path (`speechSynthesis` with the
Arabic voice selector); `/api/tts` is retired (410) and only acts as a legacy fallback. A unit
test proves browser playback and cancellation.

**Phase 2 — P2-SRC-01:** the board now receives a «المصادر» text line after a completed lesson
(first three Wikipedia titles, placed with `findFreeSpot`). The agent also sends freshly found
sources to the server instead of the stale pre-search list.

**Evidence (2026-12-09):** `pnpm test` → 43 files / 241 tests passed; `pnpm typecheck` exit 0;
`pnpm lint` 0 errors / 1 pre-existing warning; `pnpm build` exit 0. PRs #91 (Whisper),
#92 (lesson templates), and #93 (provider order) are merged and deployed; `/api/health` returns
`{"ok":true,"db":true}` on the Worker and through Pages.

**Phase 2 — P2-RTR-04:** added `scripts/provider-benchmark.ts` and ran it against every
configured provider. Only BlockRun produced a valid Arabic lesson (100/100, 12.3 s); Workers AI
is out of its 10,000 daily neurons, OVH/OpenRouter returned 429, Kilo timed out, and
Pollinations/Free.ai returned invalid lesson JSON. Report:
`docs/benchmarks/providers-arabic-2026-12-08.md`.

**Phase 2 — P2-AUD-02:** `POST /ai/transcribe` now validates a base64 audio payload, reserves AI
quota, calls Workers AI `@cf/openai/whisper-large-v3-turbo`, releases/refunds on failure, and
returns `{ text }`. The agent panel records with `MediaRecorder` when Web Speech is unavailable.
Unit tests cover success, missing binding, and RBAC. **Not live-tested:** Workers AI quota is
exhausted for the current UTC day.

**Phase 2 — P2-VIS-06:** `/app/library` now shows the seven built-in lesson templates and creates
a full editable board from any of them (`src/board/templateGallery.ts`). The unit test parses
every generated board with `BoardDoc`. No browser E2E because it needs an authenticated account.

**Phase 2 — P2-RTR-06:** provider priority was restored to the mandated order (ADR-117):
Workers AI → OpenRouter → Pollinations → BlockRun → OVHcloud → Free.ai → Kilo → FreeLLMAPI →
CodeCraft. Keyless adapters are fallback layers again. `ai.test.ts` asserts the order in
development and production. **Risk:** Workers AI is exhausted today, so the first call of a
lesson fails before the fallback chain takes over.

**Limits:**
- Token counts are only present when a provider returns `usage`; some free/keyless providers do
  not. Streaming usage is captured only if the provider includes it in a chunk.
- Browser TTS quality depends on installed device voices; no human Arabic voice evaluation yet.
- Workers AI is exhausted for the current UTC day; production must rely on BlockRun until the
  quota resets. This is a live availability risk, not a code bug.


## 3.17 Commercial polish: navigation, organisation editing, runtime auth config (2026-11-27)

**Implemented:**
1. **Desktop navigation no longer overflows.** The shell now shows six primary destinations
   plus a keyboard-accessible «المزيد» disclosure; Atlas, Science Lab, Study, Pricing, quick
   board and the admin console live there. At 1024 px the chrome uses the five-tab mobile
   navigation instead of squeezing fourteen labels into one row. Verified with Playwright:
   `scrollWidth === innerWidth` at 390, 1024, 1280 and 1440.
2. **Organisation editing:** owners can rename a workspace and change its kind
   (school / center / independent / shared) from Settings. `PATCH /api/orgs/:orgId` is
   guarded by `org.manage`; `platform` cannot be selected through the API. The repository
   update is covered by a real Neon isolation test (`owner can rename and retype a workspace`,
   `workspace update is persisted`).
3. **Shared-teacher onboarding:** choosing «حساب مشترك» now maps the pedagogical profile to
   `teacher` while changing the workspace kind to `shared`; Settings shows «حساب مشترك» from
   the workspace kind. Onboarding writes are resilient to an older API deployment: a failed
   profile/kind write no longer strands the user before the guide step.
4. **Runtime auth configuration:** new public `GET /api/config` returns
   `verificationRequired` and `authConfigured`. The client no longer hard-codes the email gate;
   it follows the API. `REQUIRE_VERIFIED_EMAIL` is **0** in production and staging until real
   Neon Auth email delivery is proven, so a new account is not locked out. The verification
   screen and OTP endpoints remain available and the gate can be switched back with one var.
5. **Design/contrast pass:** the warm neutral scale replaces cool slate; `slate-500` was
   darkened to `#75685A` for AA text on paper, and dark-surface secondary text uses
   `slate-400`. Empty states and pricing rows now use Lucide icons; no new icon library.
6. **E2E reality check:** `account-deletion.spec.ts` now handles the real signup destination
   (`/app/onboarding`) and skips the guide before continuing. It passed end to end against a
   local Wrangler API + real Neon Auth/database, including upload and deletion.

**Evidence (2026-11-27, local):**
```text
pnpm typecheck                         → exit 0 (app, api, legacy, worker)
pnpm lint                              → 0 errors, 2 pre-existing warnings
pnpm test                              → 41 files, 229/229 passed
pnpm test:isolation (Neon)             → ISOLATION PASS (incl. workspace update)
pnpm build                             → exit 0 (~33 s)
PLAYWRIGHT_EXECUTABLE_PATH=/usr/bin/chromium pnpm e2e
                                       → 39 passed / 11 skipped
account-deletion.spec.ts (local API)   → 1 passed (signup → onboarding skip → upload → delete)
GET /api/config (local Worker)         → {"verificationRequired":false,"authConfigured":true}
GET /api/health (local Worker)         → {"ok":true,"db":true,...}
```
Browser screenshots at 1440, 1024 and 390 px show no horizontal overflow on `/`,
`/app/projects`, `/app/onboarding` and `/app/settings`.

**Limits / untested:**
- The authenticated E2E suite still skips without `E2E_EMAIL`/`E2E_PASSWORD`; only the
  disposable account-deletion flow was run against the real API in this session.
- Real verification/reset email delivery and the Neon Auth `/reset-password` allowlist are
  still **untested**; the gate is intentionally off until they are proven.
- Deployed after merge; see §3.18 for production evidence.
- Legal/privacy copy still needs human legal review; staging/production database separation
  and a restore drill remain owner gates.


## 3.16 Launch polish: clean paths, durable onboarding, password recovery, social card (2026-11-27)

**Implemented:**
1. **Clean routes:** the account shell now uses `BrowserRouter` (`/login`, `/app/projects`,
   `/admin`, `/studio`). A startup `hashchange`/`popstate` bridge rewrites legacy
   `#/login`-style links (legacy cloud panel, bookmarks, old E2E fixtures) to clean paths, so
   no existing link breaks. `/modern.html` redirects to `/`.
2. **Durable smart onboarding:** `org_profiles`, `org_classes` and `org_subjects` store the
   role, subject, grades, goal and skip state per organisation. The onboarding screen loads
   and upserts that profile; it creates class/subject records additively and logs
   `org.onboarding` in the audit log. Settings shows the saved teaching profile.
3. **Password recovery:** `/forgot-password` and `/reset-password` use the Neon Auth
   `request-password-reset` and `reset-password` endpoints. The request answer is generic so
   it cannot enumerate accounts; reset validates length and confirmation. Login links to it.
4. **Mobile navigation:** the phone bottom bar now exposes the Studio directly (Projects,
   Studio, Library, Files, More); knowledge moved into the More sheet.
5. **Social launch surface:** `public/og-tab.png` (1200×630) and Open Graph/Twitter/canonical
   metadata were added to `index.html`. The landing hero no longer causes 4 px of horizontal
   overflow at 390 px.
6. **Migration:** additive `0013_skinny_maginty.sql` plus RLS policies for the three new
   tables. `org_profiles` is keyed by `org_id`; all three force RLS through
   `app.current_org_id`.
7. **Static framing header:** `public/_headers` changed from `X-Frame-Options: DENY` to
   `SAMEORIGIN`, because Pages would otherwise block the same-origin `/studio` iframe. A
   unit test (`tests/unit/static-headers.test.ts`) guards the change.
8. **Admin preview flag:** `POST /api/admin/orgs/:orgId/preview` now also checks the
   `admin_impersonation` feature flag; the preview stays read-only and audited, never a
   substitute session.

**Evidence (2026-11-27, local):**
- `pnpm typecheck` → exit 0 (app, api, legacy, worker).
- `pnpm lint` → exit 0 (2 pre-existing warnings only).
- `pnpm test` → **227 passed / 41 files** (new onboarding contract tests).
- `pnpm build` → exit 0.
- `PLAYWRIGHT_EXECUTABLE_PATH=/usr/bin/chromium pnpm e2e` → **39 passed / 11 skipped**
  (50 tests), including password reset and clean-route/hash-bridge coverage.
- `pnpm test:isolation` against Neon → **ISOLATION PASS**, including onboarding persistence,
  org scoping, RLS read isolation and RLS write rejection.
- `pnpm db:migrate` → migration `0013` applied; `pg_class` shows `relrowsecurity` and
  `relforcerowsecurity` true for all three tables.
- GitHub Actions `verify` → success on `f0c2434`:
  https://github.com/yk445kauod-coder/smart-board.io/actions/runs/48068729534
- Browser checks at 390×844 and 1440×900: `/`, `/login`, `/studio` have
  `scrollWidth === innerWidth`; `/studio` iframe renders the original board.

**Limits / untested:**
- Real password-reset email delivery and the Neon Auth allowed-redirect configuration were
  **not tested** (no mailbox in this runtime). The request/reset endpoints were probed
  directly: request returned 200; an invalid token returned 400.
- Live AI/TTS/search still need provider keys; legal/privacy text still needs human legal
  review; physical tablet/pen and a restore drill remain owner gates. Commercial launch is
  **not yet certified** by this document.

## 3.15 Unified product shell, original studio, and design refresh (2026-11-27)

**Implemented:**
1. `/` is now the account product (landing, auth, verification, onboarding, projects,
   library, files, knowledge, settings, pricing, legal, admin). The original engine is no
   longer the landing page.
2. The original agent and React Flow board are unchanged and are hosted at `/studio`
   (guest) and `/app/studio` (authenticated) inside a same-origin iframe. The iframe shares
   cookies and `localStorage`, so `CloudBoardModal` and Neon Auth keep working. The legacy
   `onOpenAccount` and cloud links navigate the top window, not the iframe.
3. New signups now go to `/app/onboarding`; verification preserves that return; onboarding
   ends at `/app/studio`. Login still goes to `/app/projects`.
4. The design system is now warm paper `#F3EFE6`, teal `#0F766E`, saffron `#E8B45A`, with
   dark `#0B1220` chrome. `src/app/styles.css` remaps legacy cyan/emerald utilities, and
   `brand-assets/design-tokens.*` and `docs/DESIGN_SYSTEM.md` are updated.
5. All Material Symbols spans in `App.tsx`/`components/` were replaced by
   `components/Icon.tsx` (Lucide, ISC). Toolbar and panel icon names are mapped explicitly.
6. The login/signup shell is a two-panel layout with a brand story; the original studio top
   bar is responsive at 390px (brand text/title collapse, icon actions remain).
7. `playwright.config.ts` accepts `PLAYWRIGHT_EXECUTABLE_PATH` for environments without
   Playwright-managed browsers; CI remains unchanged.

**Evidence (2026-11-27, local):**
- `pnpm typecheck` → exit 0 (app, api, legacy, worker).
- `pnpm lint` → exit 0 (2 pre-existing warnings only).
- `pnpm test` → **219 passed / 39 files**.
- `pnpm build` → exit 0; main `modern` chunk 765.16 kB (221.24 kB gzip), legacy chunks
  200.92/294.45 kB.
- `PLAYWRIGHT_EXECUTABLE_PATH=/usr/bin/chromium pnpm e2e` → **36 passed / 11 skipped**
  (47 tests). New tests: account shell primary, original studio in shell, standalone
  original engine.
- Browser checks: `/` and `/login` at 1440×900, `/` and `/studio` at 390×844 with no
  horizontal overflow; `/studio` iframe renders the Arabic top bar and distinct Lucide icons.

**Limits / untested:**
- The studio iframe is same-origin; a future CSP/`sandbox` hardening pass must preserve
  Neon cookies and downloads.
- The original studio's mobile toolbar is still its own UI; a full one-handed redesign was
  not done in this pass.
- Live AI/TTS/search were not exercised (no provider keys in this runtime).
- `pnpm test:isolation` still skips without `DATABASE_URL`.
- Commercial launch remains **not ready**: staging/production separation, tested backups and
  restore, real mobile/tablet/pen testing, and human legal review are open.

## 3.14 Completion pass: real cloud round-trip and agent controls (2026-11-27)

**Implemented:**
1. Cloud sign-in now returns to the board, not the landing page. The Cloud panel sets
   `smartboard:return-to-board` before sending the user to Neon Auth; `App.tsx` consumes the
   marker and mounts the board directly after `/modern.html#/login?return=%2F`.
2. The agent protocol gained `duplicate { id, x?, y? }`, `update { ..., x?, y? }`,
   `openPdf`, `openScience`, and `openAtlas`. `applyBoardCommands` preserves the source ID for
   `duplicate` and gives control actions no coordinates. `App.tsx` clones nodes, moves nodes,
   and opens the PDF/Science/Atlas panels.
3. `tests/e2e/legacy-cloud-auth.spec.ts` drives the real flow: guest board → cloud sign-in →
   save (201) → reload → reopen. It skips without `E2E_EMAIL`/`E2E_PASSWORD`.

**Evidence (2026-11-27):**
- `pnpm verify` → **exit 0**: lint (2 pre-existing warnings), typecheck, **219 unit tests**,
  isolation skip, build, **34 E2E passed / 11 skipped** (45 tests).
- `pnpm exec vitest run tests/unit/board-schema.test.ts` → **3 passed**.
- Local preview built with `VITE_API_BASE=https://smartboard-ai-api.yk445kauod.workers.dev`
  against the real Neon Auth/API, driven by Playwright:
  `RETURNED_TO_BOARD http://127.0.0.1:3000/`, `SAVE_STATUS 201`, `SAVE_NOTICE_OK`,
  `OPEN_OK http://127.0.0.1:3000/`.
- Direct API proof against the deployed Worker: `POST /api/orgs/:orgId/boards` 201 and
  `GET` returned `{ title: 'Cloud E2E 3', legacyNodes: 1, subject: 'Math' }`.
- Production health: Pages `200`; `/api/health` `{"ok":true,"db":true,...}`; `/api/me`
  unauth `401`.

**Limits / untested:**
- The cloud E2E ran on a desktop Chromium; no physical tablet/pen test.
- `duplicate` clones the node, not its connected edges.
- `openPdf` opens the PDF Lab; it does not import a specific PDF page.
- Real TTS still needs `GEMINI_API_KEY`; not exercised in this pass.

## 3.13 Original board cloud save/open (2026-12-27)

**Implemented:**
1. `BoardDoc` gained an optional `legacy` payload. The original React Flow snapshot
   (`nodes`, `edges`, `settings`, `slides`, `chatMessages`, theme/pen/prefs, knowledge docs)
   round-trips through the existing Neon board API without changing the modern renderer.
2. `components/CloudBoardModal.tsx` lists the user's organisations/projects/boards, creates
   the project `TAB — سبورات المحرك الأصلي` on first save, saves/updates a board, opens a
   cloud board, and creates a new board. The TopBar has a `Cloud` button with save status.
3. Login return is preserved: `/modern.html#/login?return=%2F` returns to the original board
   after sign-in; verification keeps the return path too.
4. After the first save/open, the original engine auto-saves the board to Neon 4 seconds after
   edits. Local `localStorage` remains the offline copy.
5. `tests/unit/legacy-cloud.test.ts` (3 tests) covers snapshot round-trip and malformed
   payloads; `tests/e2e/legacy-cloud.spec.ts` opens the cloud panel from the original board.

**Evidence (local, 2026-12-27):**
- `pnpm typecheck` → exit 0.
- `pnpm lint` → exit 0 (2 pre-existing warnings).
- `pnpm test` → **218 passed / 39 files**.
- `pnpm build` → exit 0; `index-legacy` chunk 270.60 kB (78.26 kB gzip).
- `pnpm verify` → exit 0: **218 unit tests**, build, **34 E2E passed / 10 skipped**.
- `pnpm test:isolation` → `ISOLATION SKIP - DATABASE_URL is not set` (not a pass).

**Limits / untested:**
- Real authenticated save/open was **not run in 3.13**; it was later proven in 3.14 with a
  verified Neon Auth account and a local preview against the production API.
- The original engine still has no in-app login form; it links to `/modern.html#/login` and
  returns to `/`.
- Boards with a `legacy` payload show as empty in the modern Konva renderer; only the
  original engine reads them. A cross-engine adapter is not implemented.
- The API body cap is 2 MB; large PDFs/images in the snapshot may be rejected and are not
  offloaded to object storage yet.

## 3.12 Agent productization on the original engine (2026-12-27)

**Implemented:**
1. `/api/chat` is live again (it previously returned 410) and `/api/chat/stream` streams SSE.
   Both share `api/ai/legacy.ts`, the existing ModelRouter, rate-limit buckets, a 64 KB body cap,
   and a deterministic offline lesson fallback.
2. The AI sheet now exposes streaming progress, stop, continue, new board, lesson duration,
   audience (class/student), and clickable Wikipedia sources. The account button links to the
   existing modern account shell.
3. Lesson context is actually sent: selection, board summary, PDF text/pages, duration,
   audience, and search sources. The prompt asks the model to cite source titles/URLs.
4. The board protocol gained `newBoard { title? }` and `setTheme { theme }`; both are validated
   and handled by `App.tsx`. Unknown actions remain rejected.
5. Web Speech API is removed from production paths. Gemini TTS is proxied through
   `POST /api/tts`; STT returns `supported: false` until a Whisper adapter exists.
6. Direct Gemini LLM code was removed from `api/` and `worker/src/`; the approved production
   chain is Workers AI → OpenRouter → Pollinations, with CodeCraft development-only.

**Evidence (local, 2026-12-27):**
- `pnpm verify` → **exit 0** (secret scan, lint, typecheck, 214 unit tests, isolation skip, build, 33 E2E passed / 10 skipped).
- `pnpm typecheck` → exit 0 (app, api, legacy, worker).
- `pnpm lint` → exit 0 (2 pre-existing warnings only).
- `pnpm test` → **214 passed / 38 files**, including new `tests/unit/legacy-ai.test.ts`.
- `pnpm run test:legacy:ai` → **52 passed / 0 failed**.
- `pnpm build` → exit 0 (Vite production build).
- `pnpm e2e` → **33 passed / 10 skipped** (authenticated suites skip without credentials).
- `pnpm test:isolation` → `ISOLATION SKIP - DATABASE_URL is not set` (not a pass).

**Limits / untested:**
- Live AI and Gemini TTS calls are **untested**: no provider keys are present in this runtime.
- Cloud save/open of the original board into Neon is not implemented; storage remains
  `localStorage`. Account/admin live in `/modern.html#/`.
- Streaming after a partial invalid response falls back to the offline lesson; the client only
  applies the final payload, so no partial commands reach the board.
- `pnpm test:isolation` needs `DATABASE_URL`; it skipped here.

## 3.11 Original engine restored as the primary entry (2026-12-07)

**Implemented:**
1. `/` now loads the original engine (`index-legacy.tsx` → `App.tsx` + `components/` +
   `services/`, React Flow). The modern app is archived at `/modern.html#/` and is no longer
   the default entry.
2. `modern.tsx` uses `HashRouter` so the archived app keeps working on a static host without
   server rewrites. `/login`, `/app`, and `/admin` remain available there.
3. Material Symbols Rounded is loaded explicitly in all three HTML entries; the original
   engine's icon font was previously missing.
4. E2E tests now target the archived modern app explicitly (`/modern.html#/...`), and a new
   `legacy-primary.spec.ts` proves `/` renders the original engine and that `/modern.html#/login`
   remains reachable.

**Evidence (local, 2026-12-07):**
- `pnpm verify` → exit 0 (secret scan, lint, typecheck, 212 unit tests, isolation, build, E2E).
- `pnpm typecheck` → exit 0.
- `pnpm lint` → exit 0 (one pre-existing `BoardEditor` exhaustive-deps warning).
- `pnpm test` → **212 passed / 37 files**.
- `pnpm build` → exit 0; `dist/index.html` loads `index-legacy`, `dist/modern.html` loads
  `modern`, and both are emitted.
- Playwright: `/` showed “Enter Workspace”; the 6-step setup opened the React Flow board with
  its toolbar and minimap. `/modern.html` showed the modern landing page with hash links.

**Limits / pending:**
- The modern engine and agent are **not physically deleted**. They remain at
  `/modern.html#/` because they still own accounts and `/admin`; deleting them now would
  remove working auth/admin UI. Final deletion needs an explicit owner decision after those
  services are moved onto the original engine.
- The original engine still persists its board to `localStorage`; it is not yet connected to
  the Neon board API, so authenticated cloud save/multi-board sync is **untested** on `/`.
- The original engine's AI services still exist and are reachable from its UI; they were not
  deleted or rewired in this step.
- `pnpm e2e` → exit 0: **33 passed / 10 skipped**. Includes `legacy-primary.spec.ts`
  (`/` legacy entry + `/modern.html#/login`) and the offline shell test for both entries.



## 3.10 TAB board modes, inline simulations, deck export, and auth fix (2026-12-07)

**Implemented:**
1. `BoardDoc` now carries a backward-compatible slide deck (`slides`, `activeSlide`).
   `board.slide.add|duplicate|delete|select` are Zod commands in the single reducer;
   legacy boards open as a one-slide deck. `SlideBar` supports add, duplicate, delete,
   page chips, previous/next, and arrow-key navigation.
2. `BoardDoc.mode` supports `canvas | infinite | slides | document | timeline | visuals`.
   Infinite mode removes the 1600×900 stage clamp and hides the paper rectangle; visuals
   mode renders Markdown as responsive cards using the same sanitized renderer.
3. Simulations now run **inline** in `.board-canvas-wrap` as sandboxed iframes positioned
   over their board element (drag via the frame bar, reset, fullscreen fallback). The old
   modal is kept only as a fallback button; inserting a simulation no longer opens it.
   Presets grew from 6 to 12 (physics, chemistry, biology, math, geography) and remain
   fully offline p5.js/Matter.js with `sandbox="allow-scripts"` and no network CSP.
4. `SlideBar` exports the whole deck client-side as a multi-page PDF (jsPDF) or PNGs.
   Rendering uses an offscreen Konva stage, so slides do not need to be visited first.
5. Auth bug fixed: `/verify` now follows the `email` query parameter even when the route
   is reused, and sign-in/sign-up/verify clear a stale unverified session before switching
   accounts. `verifyEmail` trusts the successful OTP response and stores the new user
   before navigating to `/app/projects`.

**Evidence (local, 2026-12-07):**
- `pnpm verify` → exit 0: secret scan, lint, typecheck, **205 unit tests**, RLS
  `ISOLATION PASS`, build, **24 E2E passed / 10 skipped** (authenticated suites skip
  without credentials). Key new tests: `board-slides`, `board-modes`, `slide-export`,
  `simulation-presets`, `slides.spec.ts`, `slides-export.spec.ts`,
  `inline-simulation.spec.ts`, `auth-verify-email.spec.ts`.
- `pnpm build` succeeds; `simulationRuntime` stays a lazy 1,142.91 kB chunk
  (278.35 kB gzip); main bundle 855.48 kB (248.21 kB gzip).
- `slides-export.spec.ts` captures a real browser download ending in `.pdf`.
- Cloudflare Pages checks for `smartboard-eg` and `smartboardai` completed successfully on
  commit `3450c5f`. GitHub Actions run `47900315243` ended in `startup_failure` with no jobs
  assigned; this is an infrastructure/startup issue, not a test failure, and must be rerun
  before the CI gate is considered green.

**Limits / untested:**
- Inline simulation frames were tested on the guest board, not with an authenticated
  account or a physical tablet/pen. Marked **untested** for those two environments.
- PNG deck export triggers one download per slide; browsers may ask to allow multiple
  downloads. PDF is the recommended export path.
- Infinite mode is unbounded for pan/zoom, but deck export still renders the standard
  1600×900 page; exporting the full content bounds of an infinite board is not implemented.
- Slide thumbnails are numeric chips, not live previews.
- Auth E2E with a real Neon account still skips without `E2E_EMAIL`/`E2E_PASSWORD`.


## 3.9 p5.js + Matter.js simulation runtime (2026-12-07)

**Implemented:**
1. `src/board/simulationRuntime.ts` lazy-loads `p5@1.11.10` and `matter-js@0.20.0` as raw
   strings; `interactiveDocument(html, runtime)` injects both before generated scripts.
   The iframe stays `sandbox="allow-scripts"` with `connect-src 'none'`.
2. `InteractiveModal` shows a loading state while the 1.14 MB runtime chunk loads, then
   renders the simulation. No CDN and no keys.
3. `SimulationGallery` adds six presets to the board: water cycle, Matter pendulum,
   wave interference, genetics/Punnett, 118-element periodic table, Matter collision lab.
4. AI prompt now tells the model that `p5` and `Matter` globals are available offline and
   how to use them.

**Evidence (local, sandboxed iframe):**
- `tests/unit/interactive.test.ts`: runtime injection, 6 safe presets, CSP, and existing
  interactive tests pass (194 total).
- Playwright loaded every preset in `sandbox="allow-scripts"`: `p5=function`,
  `Matter=object`, `canvases=1`, `errors=none` for all six.
- Screenshots: `docs/evidence/simulation-water-cycle-2026-12-07.png`,
  `simulation-periodic-table-2026-12-07.png`, `simulation-pendulum-2026-12-07.png`,
  `simulation-matter-playground-2026-12-07.png`.
- `pnpm build`: runtime chunk 1,142.91 kB (278.35 kB gzip), lazy; existing chunk warnings.
- `pnpm verify`: exit 0 — lint, typecheck, 194 unit tests, isolation skip, build, 19 E2E passed / 10 skipped.
- Production `https://smartboard-eg.pages.dev/board` (guest document with an interactive water-cycle):
  iframe rendered, `p5=function`, `Matter=object`, `canvases=1`, `.vapor=34`; screenshot
  `docs/evidence/simulation-production-modal-2026-12-07.png`.
- CI `verify` and both Cloudflare Pages projects completed successfully (commit `30c234e`).

**Limits:**
- p5 is LGPL-2.1; keep it unmodified and preserve the license notice. Matter is MIT.
- Presets are fixed HTML, not typed `SimulationSpec` templates; agent code is still raw
  JS inside the sandbox (P2-SIM-01 remains open).
- Runtime chunk is large for slow networks; only loaded when a simulation is opened.
- Not yet tested on a physical tablet/pen.
- The gallery button/insertion flow was not exercised with an authenticated account (guest boards
  are read-only); the preset iframe/runtime path was tested in production via a guest board.
  Marked untested, not claimed as verified.

## 3.8 Document-like Lesson and project board tabs (2026-12-07)

**Implemented:**
1. `BoardDoc.mode` (`canvas|document|timeline|infinite`) + `document` Markdown field.
   `board.mode` and `board.document` are Zod commands handled by the reducer.
2. `DocumentBoard`: rendered article with `marked` GFM, KaTeX, DOMPurify, Mermaid,
   typewriter (stop/start), edit/preview, document/timeline switch, back to canvas.
3. AI `markdown` op and AgentPanel `درس مستند` mode; API accepts `mode: 'document'`.
4. Project board tabs in `BoardPage`: sibling boards + “＋” creates a new board via
   `POST /api/orgs/:orgId/boards` and navigates to it.

**Evidence:**
- `tests/unit/document.test.ts`: 2 tests pass (old boards default to canvas; markdown op
  becomes a single `board.document` command).
- Full suite 191 tests, lint, typecheck, build pass locally.
- **Production proof (2026-12-07):** `POST /ai/lesson` mode=document returned 1 step with `markdown` (731 chars), provider `workers-ai`, 94.2s. Mobile screenshot `docs/evidence/document-mode-mobile-2026-12-07.png` at 390×844: no horizontal overflow, table and KaTeX rendered, native mind-map cards (التبخر/التكاثف/الهطول) rendered, no `Syntax error` text, and two project board tabs (`دورة الماء`, `سبورة 2`) visible.

**Not implemented / limits:**
- True infinite canvas (P2-DOC-05) is pending. Agent-created `board.new` is implemented (P2-DOC-06).
- Tabs navigate routes; they do not keep several canvases mounted at once.
- Markdown HTML is sanitized but not reviewed visually on a real phone.
- Bundle grew by Markdown/KaTeX extension; build still passes with existing chunk warnings.

## 3.7 AI-generated interactive experiments on the board (2026-12-07)

**Trigger:** owner wants the agent to be free like Claude artifacts: generate interactive
graphical tests/simulations itself, and the teacher can run/stop them.

**Implemented:**
1. `interactive` BoardElement (`title`, `html`, 120k cap) + `interactive` AI op.
2. `isSafeInteractiveHtml` rejects external scripts, iframes/objects/embeds/forms,
   `fetch`/XHR/WebSocket/EventSource/import, parent/top access, cookies and storage.
3. `interactiveDocument` wraps the fragment in a no-network CSP.
4. `BoardEditor` shows an interactive placeholder; double-click opens a modal with
   `iframe sandbox="allow-scripts"` (no same-origin), plus **إيقاف / تشغيل / إعادة / إغلاق**.
   Stop unmounts the iframe, so timers and animation stop.
5. Prompt asks the model to write a self-contained canvas/SVG experiment with inline
   controls when the teacher asks for a test/simulation.

**Evidence:**
- `tests/unit/interactive.test.ts`: 3 tests pass (element creation, unsafe HTML rejection,
  CSP wrapping).
- `pnpm typecheck`, `pnpm lint`, `pnpm build` pass locally.
- **Production proof (Worker `37722932-05a4-4bf2-8f0f-cfd85aab0f6f`):**
  ```text
  POST /api/orgs/:id/ai/lesson (Arabic water-cycle interactive test)
  200 provider=blockrun model=nvidia/nemotron-3.5-bolt, 20.5s
  title=دورة الماء في الطبيعة steps=9
  step6 ops=[interactive] htmlLen=515
  cleanup DELETE /api/me → 200
  ```
  The model chose an `interactive` experiment for the guided-practice step without
  a hard-coded template. This proves generation, not visual quality on a phone.

**Limits:**
- The iframe can still spin CPU; the teacher must stop it. No execution timeout yet.
- No physical-device test; modal layout is responsive but not screenshot-proven.
- Model may return HTML over 120k; that request is rejected, not silently truncated.

## 3.6 Lesson media, mind maps, and the compact-protocol root cause (2026-12-07)

**Trigger:** owner reported that the default AI teacher cannot draw or add content,
that mobile UI is broken, and that the TTS voice sounds like a children's cartoon.
The owner then asked for much stronger graphics/simulations, images, SVG, experiments,
full LaTeX, and animation.

**Root cause found and fixed:** the keyless compact prompt emits `{"op":"write",...}`,
but `normalizeBoardCommand` read only `action/type/command/name`, so every compact
command was rejected. `op` is now accepted, short names are aliased, and compact
`w/h` map to `width/height` for shapes. This was the main reason lessons looked empty.

**Changed:**
1. `services/ai/omnirouter/providers.ts` — accept `op`, map compact aliases
   (`write`, `title`, `sticky`, `rect`, `ellipse`, `line`, `path`, ...), and map
   compact shape sizes. `services/ai/omnirouter/boardSchema.ts` lays Arabic boards
   out from the right edge.
2. `shared/ai/protocol.ts` — new `image` op (https only) and `svg` op (static SVG,
   rejects script/foreignObject/on*/javascript:); both become `image` elements through
   `BoardCommand`. `requireVisual` accepts them.
3. `shared/ai/prompt.ts` — asks for a Mermaid mind map, images, static SVG, full LaTeX,
   and annotation lines around formulas. Compact prompt also emits `mindmap`/`list`.
4. `src/ai/speech.ts` / `src/ai/tts.ts` — rate 0.92 / pitch 0.96 for browser speech;
   remote voice pitch lift removed.
5. `src/app/pages/Project.tsx` / `src/app/components/Shell.tsx` — mobile-first header,
   empty state, and logical spacing (`ms-auto`).
6. `docs/SIMULATION_LIBRARIES.md` — research: p5.js + Matter.js + Mafs + D3 +
   Anime.js; Three.js/Rapier lazy; PhET is CC BY-NC and **not allowed commercially**
   without a license; NetLogo GPL is a poor fit.

**Production evidence (Worker `ff20a1e5-2466-4b9c-a055-9e773e89278f`):**
```text
POST /api/orgs/:id/ai/lesson (Arabic water cycle, grade 5, 10 min)
200 provider=blockrun model=nvidia/nemotron-3.5-bolt
title=دورة الماء في الطبيعة steps=9
step2 ops=[mermaid] code="mindmap\n  root((دورة الماء))\n    التبخر\n    التكاثف\n    الهطول"
step3 ops=[mermaid] code="flowchart TD ..."
cleanup DELETE /api/me → 200
```
This proves the model now returns a real 9-step lesson with a mind map, not an empty
board. It does **not** prove the mobile rendering or the voice quality on a physical
device.

**Gemini TTS:** the owner asked for Gemini TTS. It remains disabled: the project rule
and ADR-070/ADR-085 forbid Gemini API for apps aimed at under-18 users, and no
production key is added. Current voice is browser speech + configured Edge proxy,
with calmer prosody. Piper is the next candidate but needs a voice-license review.

**Known limits / not tested:**
- `image` URLs can break; no proxy/MIME validation yet.
- `svg` is static, not interactive. Real interactive simulations need P2-SIM-01
  (sandboxed iframe, p5/Matter/Mafs) and are **not implemented**.
- Animation is step-by-step lesson playback only; no stroke-draw animation yet.
- No physical-device voice test; no mobile screenshot after this deploy yet.
- The owner's request for "much more than a normal teacher" is broader than this
  increment; see P2-SIM-01/02/03 in `docs/PLAN.md`.


## 3.5 Production release 1.0.2 and SMTP proof (2026-12-06)

**Trigger:** owner asked to enable SMTP and ship a new release with the new settings.

**Changed:**
1. Neon Auth `email_provider=shared` (`auth@mail.myneon.app`) and
   `sendVerificationEmailOnSignUp=true`. Signup now receives the OTP from Neon Auth
   automatically; the duplicate client-side send was removed from `SignupPage`.
2. `pnpm-lock.yaml` unchanged; app/Tauri/Cargo versions bumped to `1.0.2`.
3. Android 1.0.2 loads `https://smartboard-eg.pages.dev/` from
   `src-tauri/tauri.android.conf.json`, so content updates ship without a new APK.
4. PR #81 merged (squash `39cff8f`); production Pages deployed by the Cloudflare
   integration. No Cloudflare token was present locally, so no manual deploy was run.

**SMTP evidence (real inbox, 2026-12-06):**
```text
mail.tm inbox → subject: "Verify Your Email Address - Smai"
from: auth@mail.myneon.app
verify-email → 200 {"status":true,"user":{"emailVerified":true}}
production UI: /signup → /verify?email=… → OTP → /app/projects
page errors: 0
```

**Production evidence:**
```text
https://smartboard-eg.pages.dev/ → 200
bundle: /assets/main-BAVpkr32.js
h1: "درسك يبدأ بسبورة واضحة."
desktop 1440×900 and mobile 390×844: 0 page errors
```

**Android 1.0.2 evidence (CI run 47707365101, success):**
- Release: https://github.com/yk445kauod-coder/smart-board.io/releases/tag/android-v1.0.2
- arm64: `smartboard-ai-1.0.2-arm64-v8a.apk`, 22,141,192 B,
  SHA-256 `1f7a1ca3e384cbabdc7dc4ac5a6032426f61074fe0f1cc67b6dff9e551d23913`.
- armv7: `smartboard-ai-1.0.2-armeabi-v7a.apk`, 20,732,170 B,
  SHA-256 `c21f53ca38e8fff12dfc057ebc18a73dffbb1e13236e38c80e2ace2548f43a7d`.
- Downloaded arm64 APK inspected: `versionCode=1000002`, `versionName=1.0.2`,
  `minSdk=24`, `targetSdk=37`, `assets/tauri.conf.json` has
  `"url":"https://smartboard-eg.pages.dev/"`.
- Signature verification was not run locally (no Java); CI's `apksigner` step passed.
- **Not tested:** installing 1.0.2 on a physical Samsung M11.

**Known limits / open risks:**
- Shared SMTP is Neon's development provider; production needs custom SMTP with a
  verified domain. No SMTP credentials were available.
- `REQUIRE_VERIFIED_EMAIL=1` in production and staging (2026-12-06). All old unverified
  test accounts are locked: they can reach `/verify`, `/api/me`, and `/api/consent` only;
  every organisation data endpoint returns `403 email_not_verified`.
- The client now gates `/app` on `user.emailVerified` too, so an old cached session is
  redirected to `/verify` without waiting for the first API 403.
- **Production proof after Worker deploy `219aaf54-733a-471a-b35f-3d79576944b9`:**
  a fresh unverified account got `200` from `/api/me` and `403 email_not_verified` from
  `POST /api/orgs`; after `email-otp/verify-email` returned `200` with
  `emailVerified:true`, the same route passed the verification gate and returned
  `403 consent_required` (the next legitimate gate). The test account was deleted with
  `DELETE /api/me` (`200`).
- Password reset delivery was not tested in this session.
- Without Android signing secrets, CI uses an ephemeral key; updating an installed
  1.0.1 APK requires uninstalling first.

## 3.4 Keyless-first providers, BlockRun primary (2026-12-06)

**Trigger:** owner corrected ADR-077: keyless providers and BlockRun are primary, not
fallback, because the keyed free quotas are too small.

**Changed:**
1. Router priority: `blockrun(10) → ovhcloud(20) → freeai(30) → kilo(40) →
   workers-ai(50) → openrouter(60) → pollinations(70) → freellmapi(75, dev) →
   gemini(80, disabled) → codecraft(90, dev)`.
2. BlockRun default model is now `nvidia/nemotron-3.5-bolt`. The previous
   `nemotron-3-ultra-550b` and `nemotron-3.5-lightning` returned empty content or
   exceeded 45 s on a full Arabic lesson.
3. Production `AI_APPROVED_PROVIDERS` now includes the four keyless providers;
   `BLOCKRUN_ENABLED`, `OVH_AI_ENABLED`, `FREEAI_ENABLED`, `KILO_ENABLED` are `1`
   in both production and staging.
4. Keyless adapters use a 45 s timeout and one transport attempt; keyed providers keep
   20 s and two attempts. This prevents four keyless providers from multiplying a
   failure into the old 139 s request.
5. Keyless stays `prompt-only`: no board summary, PDF text, student name, email or phone.

**Evidence (real requests, 2026-12-06):**
```text
Direct adapter benchmark, Arabic water-cycle lesson:
blockrun / nvidia/nemotron-3.5-bolt → 15.2s, 10 steps, valid JSON
blockrun / nemotron-3-ultra-550b   → >45s, empty
blockrun / nemotron-3.5-lightning  → 43.8s, empty
blockrun / minimax-m3.1-flash      → 37.4s, empty
kilo / nemotron-3.5-lightning:free → >45s
freeai / qwen7b                    → >45s
ovhcloud                           → HTTP 429 (2/min IP limit)

Production Worker lesson after deploy:
POST /api/orgs/:id/ai/lesson → 200 in 19.72s, provider=blockrun,
model=nvidia/nemotron-3.5-bolt, 9 steps.
```
Before the model change the same production lesson took 59–74 s and ended on
`workers-ai`; the keyless attempts had all failed. The test account was deleted with
`DELETE /api/me` (1 org removed).

**Verification:**
```text
corepack pnpm test      → 27 files, 177/177 tests
corepack pnpm typecheck → exit 0
corepack pnpm lint      → exit 0
corepack pnpm build     → exit 0 (28.49s)
Worker deploy           → version e6b92ba3-0ea1-49e4-a638-53115256008c
```

**Known limits / open risks:**
- BlockRun/Kilo free tiers may log or use prompts; no PII is sent, but legal review for
  commercial use and under-18 users is still open. Owner explicitly accepted this risk.
- Keyless is `prompt-only`, so PDF/board context is not sent to the primary provider.
  This is a product limitation for PDF lessons, not a silent success.
- No SLA: BlockRun 30/min, OVH 2/min, Free.ai 30K tokens/day, Kilo 200/hr. 429s are
  expected; Workers AI remains the first keyed fallback.
- The 1.0.1 APK install on a physical Samsung M11 is still untested.

## 3.3 Mobile shell, honest quotas, and Android 1.0.1 (2026-12-06)

**Trigger:** owner reported a broken mobile layout, an APK that will not install on a Samsung M11 (2 GB RAM), and asked for the real free-tier limits.

**Audit evidence:**
- Playwright at 390×844: no horizontal overflow on `/app/projects`, `/app/library`, `/app/files`, `/app/knowledge`, `/app/settings`, `/app/atlas`; the old shell hid 5 of 9 destinations behind a single scrollable strip and the fixed bottom bar covered the last ~56 px of every page.
- `/app/science` scrolled horizontally but its periodic table started at the wrong edge because the scroll container inherited RTL.
- One real Arabic lesson (1 minute, `الكسور`) returned 200 with 8 steps and provider `workers-ai`; Workers AI measured **396.55 Neurons** for that lesson, so the 10,000/day free allocation is **~25 full lessons/day for the whole account**, not 2,000–10,000.
- The shipped APK was **79 MB** (four ABIs, including x86/x86_64) and its native libraries were aligned to 4 KB. Android 15+ devices with 16 KB pages can reject such packages.

**Changed:**
1. **Mobile shell:** four primary tabs + a `المزيد` sheet; `lg` breakpoint for the desktop nav; `pb-24` content padding; safe-area padding; Escape/backdrop close; no page covered by the bar.
2. **Science:** the periodic table scroll container is `dir="ltr"` (the legend stays RTL), so it opens at hydrogen and can be panned.
3. **Plan-aware quotas:** `getOrgPlan` reads the organisation's plan; AI and storage limits now use `min(env guard, plan limit)` instead of the plan being display-only. `/api/orgs/:orgId/ai/usage` returns the effective limit.
4. **Honest billing copy:** settings no longer says “غير محدود” for a zero monthly credit; it distinguishes “no monthly credits on free” from “credits activate after upgrade”.
5. **RAG observability:** lesson responses include `knowledge: [{title, score}]` so a retrieval test can prove which organisation documents were injected.
6. **Provider order:** Workers AI/OpenRouter/Pollinations first; OVHcloud/BlockRun/Free.ai/Kilo are fallback-only, and FreeLLMAPI/OmniRoute is a development-only external gateway (`FREELLMAPI_*`/`OMNIROUTE_*`). This removes the 139 s first-call latency caused by trying keyless providers first.
7. **Android 1.0.1:** versionCode `1000001`; arm64 + armv7 only (x86 emulator ABIs removed); Rust `max-page-size=16384` for all Android targets; `zipalign -P 16` with a 4 KB fallback.

8. **Signup unblocked:** Neon Auth creates users with `emailVerified:false`, but no verification email is configured, so `requireAuth` rejected every new account at `/api/consent`. `REQUIRE_VERIFIED_EMAIL` now defaults to `0`; the gate is available for when a real email flow exists. `account-deletion.spec.ts` passes end to end.

**Verification (this session):**
```text
corepack pnpm typecheck → exit 0
corepack pnpm lint      → exit 0
corepack pnpm test      → 27 files, 176/176 tests pass
corepack pnpm build     → built in 29.13s
pnpm test:isolation     → ISOLATION PASS (real Neon DATABASE_URL)
account-deletion.spec   → 1 passed (5.7s)
responsive.spec         → 7 passed (12.6s), including the new phone-shell test
mobile-board + touch    → 5 passed (8.2s)
POST /ai/lesson (ar, 1 min) → provider=workers-ai, 8 steps, 13,348 ms model / 14.755 s total
POST /ai/lesson + RAG  → knowledge=[{title:"مذكرة الكسور للصف الرابع", score:0.534}], 24,092 ms
GET /ai/usage          → limits {platform:3000, org:50, user:50} for free plan
```
**Android build (CI run 47669712015):** `apk` job passed in 9m35s. Artifacts:
`smartboard-ai-1.0.1-arm64-v8a.apk` (22,133,000 B, native-code `arm64-v8a`) and
`smartboard-ai-1.0.1-armeabi-v7a.apk` (20,723,978 B, native-code `armeabi-v7a`).
Both `aapt2` versionCode `1000001`, targetSdk 37, `zipalign -c -P 16` OK, `apksigner`
v2/v3 OK. Published at
https://github.com/yk445kauod-coder/smart-board.io/releases/tag/android-v1.0.1.
**Not tested:** installing either APK on a physical Samsung M11; that is the remaining
acceptance item.

**Deployment (2026-12-06):**
- PR: https://github.com/yk445kauod-coder/smart-board.io/pull/78 (squash `64a35c3`).
- Production API: version `7bffa14f-bc5c-4d77-a018-d5d22779e3af`; `GET /health` → 200 `{ok:true,db:true}`.
- Production Pages: `https://smartboard-eg.pages.dev` → 200; deployment `d17f8c8c.smartboard-eg.pages.dev`.
- Production signup proof: new account → `/api/consent` 201 → `/api/me` returned one owner workspace → `DELETE /api/me` removed 1 org; no test data left.
- Android release: `https://github.com/yk445kauod-coder/smart-board.io/releases/tag/android-v1.0.1` (arm64 22.1 MB, armv7 20.7 MB).

**Known limits / pending:**
- Plan rows still advertise 50–10,000 AI requests/day while the measured free ceiling is ~25 full lessons/day. `docs/CAPACITY.md` contains the measured numbers and a conservative proposal; **the owner must approve changing plan rows**.
- The APK is rebuilt only by `.github/workflows/android.yml`; the keystore must be the same as the previously installed APK or Android reports “app not installed” on update. Required secrets: `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`. Without them CI generates an ephemeral key, so the 1.0.1 APKs are installable but future updates will require uninstalling first.
- The 1.0.1 release is split per ABI (22.1 MB arm64 / 20.7 MB armv7); there is no universal APK in that release. `docs/ANDROID_RELEASE.md` explains which file to install.
- Email verification is delivered by Neon Auth (see §3.5); password reset delivery is still unverified. The API gate is off (`REQUIRE_VERIFIED_EMAIL=0`) so existing unverified accounts keep working.
- Server TTS still points at the unofficial `texttospeechh.com`; this is not an approved production provider and remains a Phase 2 blocker.

## 3.2i Professional pass: mobile, AI privacy, security, Science, Live (2026-11-27)

**Trigger:** owner asked to fix every gap in the feature-assessment table so the product is genuinely professional, with subagent evaluation.

**Audit:** four read-only subagents reviewed mobile/APK, AI/voice/PDF, backend/security, and Atlas/Science/Live. The full evidence table and remaining blockers are in `docs/PROFESSIONAL_PASS_2026-11-27.md`.

**Fixed (with evidence):**
1. **Pinch no longer paints ink.** Second finger cancels the draft; non-primary pointers ignored; scale clamped 0.15–3 and pan clamped to keep 25% of the board visible. E2E `first pinch zooms instead of painting ink` passes.
2. **Mobile tools fit.** Bottom bar is a 5-column grid; 320/360/390 px and landscape 844×390 all keep every button inside the viewport (E2E bounding-box assertions).
3. **Readable lessons.** Phone initial fit uses content width with min scale 0.45; sticky/text editors are ≥160×96 at 14–20 px; agent focus subtracts the 62dvh sheet height.
4. **Zoom survives.** Initial fit runs once; resize/rotation/keyboard preserves the centre board point.
5. **Science periodic table is scientifically correct.** Shipped `data/periodic.ts` with explicit grid positions (He 1/18, O 2/16, lanthanides 9, actinides 10); one 3Dmol viewer per page.
6. **Live reconnects** with exponential backoff and re-seals the query; `stale` is shown while reconnecting.
7. **PWA precache** dropped 6.5 MB of unused promo assets; per-asset install; cache `v7`.
8. **AI hardening:** 20 s provider timeout; failed generations release quota and refund the credit; client sources moved out of the system prompt and restricted to http(s); keyless/free providers are `prompt-only`; automatic Wikipedia lookup when no sources are supplied.
9. **PDF OCR** renders at `max(2, 1600/width)` before Tesseract.
10. **Security:** `email_verified:false` is rejected (except `/api/me`); students cannot PATCH other students' boards; a student can read a teacher board only with a valid, unexpired, unrevoked share token; seat count is locked atomically; provider `baseUrl` rejects private/localhost URLs; AI rate limits key on user id.

**Verification:**
```text
npx eslint .                         → 0 errors
npx tsc -p tsconfig.app/api/legacy/worker → pass
npx vitest run                       → 25 files, 161/161 tests pass
npx vite build                       → pass
npx playwright test                  → 18 passed, 8 skipped, 0 failed
pnpm test:isolation (real DATABASE_URL) → ISOLATION PASS
node scripts/check-secrets.mjs       → pass
```

**Correction to earlier claims:** §3.2g said mobile E2E was 8/8; the suite actually had 7 tests and used viewport-blind assertions. It now has 10 real assertions and passes. The Science table was previously marked verified while rendering in atomic-number order; that is fixed.

**Still not production-ready:** legal review/guardian identity verification, impersonation, server STT, real-device APK/Atlas/3Dmol verification, rebuilt APK, and an SLA for the unofficial TTS upstream. See the professional-pass document for the full list.


## 3.2m المدرس الكامل + قاعدة معرفة المؤسسة (RAG) (2026-11-27)

**الطلب:** اجعل الوكيل مدرساً كاملاً (درس/إكمال/امتحان/أسئلة/واجب، ومن PDF أو بحث)، وكل مؤسسة تستطيع تزويد وكيلها بمستنداتها مع حدود استخدام.

**ما تغيّر:**
1. **أوضاع المدرس:** `lesson | continue | exam | questions | homework` في عقد الطلب، ولكل وضع تعليمات نظام مختلفة؛ `continue` يبني على `boardSummary` بدل البدء من الصفر.
2. **PDF كسياق:** النص يُستخرج في المتصفح، ويُقصّ عند 16,000 حرف، ويُوسم كل جزء برقم الصفحة `[صفحة N]`.
3. **قاعدة معرفة المؤسسة:** صفحة `/app/knowledge` ترفع PDF/DOCX/TXT/MD. المتصفح يستخرج النص (pdf.js/mammoth) ولا يرفع الملف الخام. الخادم يقطّع (1200 حرفاً، تراكب 150، 120 مقطعاً كحد أقصى)، ثم يضمّن بـ`@cf/baai/bge-m3` (1024 بعداً) ويخزّن في `knowledge_documents`/`knowledge_chunks`.
4. **الاسترجاع:** `retrieveKnowledge` يضمّن سؤال الدرس، يسترجع أفضل 6 مقاطع عبر pgvector/HNSW، ويحقنها في رسالة المستخدم كبيانات غير موثوقة. فشل التضمين/الاسترجاع لا يفشل الدرس؛ ولو لا توجد مستندات لا يُستدعى الموديل.
5. **العزل والحدود:** كل استعلام عبر `withOrg` وRLS مفروضة، واختبارات عزل تثبت أن مؤسسة B لا تقرأ/تحذف مستندات A. 5 رفع/دقيقة، 200 مستند/مؤسسة، 120 مقطعاً/مستند، ورفض النص الأطول من 144,000 حرف بدل اقتطاعه.
6. **الواجهة:** مفتاح «استخدم قاعدة معرفة المؤسسة» في لوحة الوكيل، ورابط «قاعدة المعرفة» في التنقل.

**التحقق:**
```text
pnpm verify (with DATABASE_URL)       → exit 0
  secret check                        → 420 tracked files, no keys
  unit tests                          → 27 files, 175/175 pass
  isolation                           → ISOLATION PASS (incl. RAG org isolation)
  build                               → pass (mammoth chunk 305 kB lazy-loaded)
  E2E                                 → 18 passed, 9 skipped, 0 failed
drizzle-kit migrate + db/extra.ts     → migration 0011 applied; extra SQL applied
Workers AI probe @cf/baai/bge-m3      → success true, 1 vector, 1024 dims
```

**غير مختبر / حدود:**
- E2E المصادق لقاعدة المعرفة أُضيف لكنه متخطى بلا `E2E_EMAIL`/`E2E_PASSWORD`؛ لم يُرفع ملف حقيقي من متصفح مصادق في هذه الجلسة.
- لم يُختبر درس حقيقي يستخدم RAG ضد موديل حي (يتطلب حساباً + حصة Workers AI).
- الكتب الأكبر من ~144 ألف حرف مرفوضة؛ الفهرسة الكاملة عبر Neon Functions مؤجلة (`P2-RAG-06`).
- لا إعادة فهرسة تلقائية عند تغيير موديل التضمين (`P2-RAG-07`).

## 3.2l سياق العنصر المحدد للوكيل ودقة قالب الكسور (2026-11-27)

**الطلب:** التأكد أن السبورة والوكيل في مستوى منتج ينافس، ثم دمج تحسين ملموس.

**ما تغيّر:**
1. **سياق التحديد:** `BoardEditor` يمرّر العنصر المحدد إلى `BoardPage` ثم `AgentPanel`. الملخص يضم `id` والنوع والموضع والنص، وشريط «المحدد — سياق للوكيل» يظهر فوق الطلب. تعليمات الوكيل تسمح بـ`erase` للمعرّف المحدد ثم إعادة الرسم.
2. **قالب الكسور:** البيتزا صارت مربعة بأربعة أرباع، ربع واحد فقط ملوّن (`#fbbf24`)، والإجابة `3/5` استُبدلت بـ`؟`؛ الإجابة في `say` فقط.
3. **تعليمات الوكيل:** «الإجابة في say فقط» و«العنصر المحدد» ووسم `boardSummary` كبيانات غير موثوقة.

**التحقق:**
```text
npx tsc -p tsconfig.app.json --noEmit → pass
npx tsc -p tsconfig.api.json --noEmit  → pass
npx eslint .                          → pass
npx vitest run                        → 26 files, 165/165 tests pass
```
`pnpm verify` الكامل: exit 0 — 165 اختباراً، `ISOLATION PASS`، build، 18 E2E ناجحاً و8 متخطاة. الدمج: PR #75 → `acb458f`. النشر: Pages (`smartboard-eg` و`smartboardai`) وWorker `smartboard-ai-api`؛ `/api/health` = `{"ok":true,"db":true}`، `/api/consent` = 401، `/board` = 200. **غير مختبر:** تفاعل تحديد حقيقي مع الوكيل في متصفح مصادق (يحتاج `E2E_EMAIL`/`E2E_PASSWORD`).

## 3.2k تعطيل Gemini في إعداد النشر (2026-11-27)

`wrangler-api.toml` كان يضع `gemini` في `AI_APPROVED_PROVIDERS` مع `GEMINI_ENABLED=1` رغم منع قواعد المشروع الحالية. أُزيل من قائمة production وstaging وضُبط `GEMINI_ENABLED=0`؛ المحول يبقى في الكود للتاريخ فقط. راجع ADR-070.

## 3.2j Share-only teacher boards, server TTS proxy, and persisted consent (2026-11-27)

**Trigger:** the owner asked for sharing, and approved merging. This closes three blockers from §3.2i without weakening the student isolation rule.

**What changed:**
1. **Teacher boards are share-only for students.** `assertBoardRead` no longer lets a student read any teacher board in the org. It requires a `board_shares` token: 32 random bytes, stored only as SHA-256, scoped to the org/board, expiring after 7 days, and revocable. The live panel creates one on open and shows a copyable link.
2. **TTS goes through the Worker.** `POST /api/orgs/:orgId/tts` requires a session, `board.read`, a 20/min bucket, and `text` ≤800 chars. It calls the upstream server-side and returns `audio/mpeg`; the browser no longer needs to know the provider. Signed-in clients use the proxy; guests and proxy failures fall back to browser TTS.
3. **Consent is persisted and enforced.** New `user_consents` table (age band, guardian consent, guardian email, legal version). `GET/POST /api/consent`; `/api/me` returns `consentRequired` whenever no consent record exists; `ConsentGate` blocks the app until the adult/minor declaration is saved. Signup writes the consent immediately after the Neon Auth session exists.
4. **Migrations applied** to the production Neon branch: `board_shares`, `user_consents`, grants and self-only RLS policy.

**Verification:**
```text
pnpm verify                         → exit 0 (lint, 4 typechecks, 161 unit tests, build, 18 E2E passed / 8 skipped); isolation skips without DATABASE_URL
DATABASE_URL=.env.local pnpm test:isolation → ISOLATION PASS (includes share revoke + consent RLS checks)
POST /api/orgs/:orgId/tts (unit)    → 200 audio/mpeg
texttospeechh.com (live probe)      → 200, COMPLETED, audio/mpeg data URI
pnpm db:migrate                     → migrations applied successfully; extra SQL applied
```

**Limits / not tested:**
- The TTS upstream is an unofficial keyless service with no SLA; the proxy hides it but does not make it contractual. A paid/contracted voice is still a launch decision.
- Share links are Live-only. There is no read-only snapshot share, no per-viewer identity, and the teacher's `LivePanel` revokes previous links when it creates a new one.
- Guardian consent is a self-declaration plus an email address; there is no verification email or identity check. Legal review remains a launch blocker (G-09).
- The authenticated E2E share flow was not run because `E2E_EMAIL`/`E2E_PASSWORD` are absent; the RBAC/unit and real-DB isolation paths are covered.

## 3.2h إصدار Android APK عالمي (2026-12-06)

**الطلب:** «النسخة على الهاتف زبالة، اعمل على GitHub نسخة release APK، وتأكد أنه يشتغل
على أجهزة كثيرة حتى Android 32-bit».

**ما تم:**
1. **GitHub Release:** `android-v1.0.0` — https://github.com/yk445kauod-coder/smart-board.io/releases/tag/android-v1.0.0
   ويحتوي `smartboard-ai-1.0.0-universal.apk` (82,487,802 بايت) وملف SHA-256.
2. **أربع معماريات في APK واحد:** `arm64-v8a`، `armeabi-v7a` (32-bit ARM)، `x86`
   (32-bit)، `x86_64`. `minSdk 24` (Android 7+) و`targetSdk 37`.
3. **التوقيع:** APK المنشور موقّع v2/v3 بمفتاح محلي في
   `~/.config/smartboard-android/` (خارج Git). CI يدعم
   `ANDROID_KEYSTORE_BASE64`/`ANDROID_KEYSTORE_PASSWORD`/`ANDROID_KEY_ALIAS`،
   ويولّد مفتاحاً مؤقتاً إن لم توجد الأسرار.
4. **Workflow:** `.github/workflows/android.yml` يبني APK عالمي عند tag `android-v*`
   أو يدوياً، ويرفع artifact، وينشر Release على tags. أُصلح فشل
   `android-actions/setup-android@v3` باستخدام SDK المثبّت و`sdkmanager` مباشرة.
5. **التحقق:** `aapt dump badging` (package/ABIs/minSdk)، `apksigner verify`
   (v2/v3)، وCI run ناجح: https://github.com/yk445kauod-coder/smart-board.io/actions/runs/47575434778

**غير مختبر:** التثبيت والتشغيل على جهاز Android فعلي (32-bit و64-bit) أو محاكي؛
لا يوجد جهاز/KVM في الجلسة. هذا يبقى بند G-08/G-11 مفتوحاً.

**الحدود:** APK عالمي ~79MiB؛ يمكن إنتاج APK لكل ABI لاحقاً. التوقيع المحلي يحتاج
نسخة احتياطية لضمان تحديثات فوق نفس الحزمة.

## 3.2g إلغاء بروتوكول whiteboard-ai-tutor + تركيز الموبايل (2026-12-06)

**قرار المالك:** «الغي بروتوكول الai-whiteboard-tutor، خلي محركنا القديم أفضل وطوّره».

**ما تم:**
1. **حُذف محرك البروتوكول من المنتج:** `components/ProtocolBoard.tsx`، زر «استوديو
   البروتوكول» في `TopBar`، ومدخل `?protocol=1` في `App.tsx`. لا يوجد `src/protocol`
   في مسار المنتج.
2. **بقايا الـD1 فقط:** نُقل محرك البروتوكول إلى `worker/src/protocol` للـworker القديم
   غير المنشور، مع تحديث استيرادات `worker/src` و`worker/tsconfig`؛ لا route إنتاجي
   يستخدمه. الاختبار القديم نُقل إلى `tests/protocol.test.ts` بنفس 32 فحصاً.
3. **المحرك المعتمد:** `shared/ai/protocol.ts` + `opsToCommands` + `BoardCommand` +
   `BoardEditor` (Konva). لا محرك سبورة ثانٍ.
4. **الموبايل:** بعد كل دفعة وكيل، تُحسب حدود عناصر الخطوة الأخيرة وتُملّأ هي (لا الصفحة
   كلها) بعد debounce 450ms. النص يصبح أكبر وقابلاً للقراءة. زر «المدرس الذكي» العائم
   ظاهر على الهاتف، ولوحة الوكيل `62dvh`.
5. **التوثيق:** AGENTS، ADR-063، و`docs/whiteboard-protocol-recon.md` (مرفوض) محدّثون.

**الدليل:**
- `pnpm typecheck` ✅ (app + api + legacy + worker)
- `pnpm lint` ✅
- `pnpm test` ✅ 155/155
- `pnpm test:legacy:protocol` ✅ 32/32
- `pnpm build` ✅
- E2E موبايل/لمس/استجابة ✅ 8/8 (390/320/tablet/desktop)
- **غير مختبر بعد:** تركيز الخطوة مع درس AI حقيقي على هاتف فعلي؛ سيُختبر بعد نشر المعاينة.

**الحدود:** التركيز التلقائي يكبّر آخر خطوة، لكنه لا يعيد تخطيط الدرس عمودياً؛ المستخدم
قد يحتاج سحباً/تصغيراً لمراجعة الخطوات السابقة. `worker/src/protocol` أرشيف D1 غير منشور.

## 3.2e إصلاح الموبايل وصوت العربية والمحتوى (2026-12-06)

**المشكلة:** المالك قال إن واجهة الهاتف «زبالة»، وإن صوت TTS العربي عميق ومخيف، وإن رسوم
السبورة والشرح والمحتوى ضعيفة. كان سبب المحتوى أن `applyVisualTemplate` يستبدل **كل** درس
يطابق قالباً ثابتاً حتى لو كان الموديل أنتج رسماً غنياً.

**ما تم:**
1. **موبايل:** صفحات `/app/boards/:id` أصبحت immersive: يُخفى هيدر التطبيق وشريط التنقل
   السفلي، وتأخذ السبورة `100dvh`. شريط التنقل في بقية الصفحات أصبح صفين (`grid-cols-4`)
   بدل صف واحد مكسور.
2. **ملاءمة السبورة:** على الشاشات <640px تُلاءم **اللوحة كاملة** عند الفتح بدل تكبير
   محتوى متفرق حتى يُقص؛ زر «ملاءمة» ما زال يلاءم المحتوى عند الطلب.
3. **الصوت:** `ar-EG-SalmaNeural` بدل `ar-SA-ZariyahNeural`، بسرعة `-5%` وpitch `+5Hz`.
   المتصفح ينتظر `voiceschanged` ويختار صوتاً عربياً نسائياً هادئاً بدل الصوت العميق
   الافتراضي. أُضيف `pickArabicVoice` واختبار له.
4. **المحتوى:** لم يعد القالب يستبدل خطوات الموديل الغنية. `templateStepAt` يستبدل فقط
   الخطوات النصية/البطاقات الضعيفة، ويحتفظ بعنوان الموديل ورسمه وشرحه. أُزيل قطع البث
   عند طول القالب.
5. **الصلاحيات:** قائمة الأعضاء أصبحت `members.manage` فقط، والطالب لا يرى إيميلات
   الأعضاء. أزرار إنشاء المشروع/السبورة/الحذف/الرفع مخفية عن الطالب حسب دوره.
6. **المقاعد:** `POST /members` يتحقق من `billing.seats`/`plan.maxSeats` ويرفض
   `seat_limit` عند الامتلاء.

**الدليل (محلي):**
- `pnpm typecheck` و`pnpm lint`: ناجحة.
- `pnpm test`: **154/154** اختبار ناجح (منها اختبار الصوت واختبار عدم استبدال الرسم الغني).
- `pnpm build`: ناجح.
- `pnpm exec playwright test mobile-board touch-board responsive`: **8/8** ناجح.
- `POST texttospeechh` بالصوت `ar-EG-SalmaNeural`: `200`، `providerUsed: EdgeProvider`،
  CORS `*`، ملف MP3 صالح.

**الحدود:** جودة الصوت تعتمد على مزود keyless (EdgeProvider) أو صوت المتصفح؛ لم يُسمع
على جهاز حقيقي في هذه الجلسة. القوالب ما زالت تغطي 7 موضوعات فقط. اختبار الإنتاج بعد
النشر مطلوب.

**تحديث إنتاج (2026-12-05/06):** نُشر PR #66 (merge `dab095d`) إلى
`smartboard-eg.pages.dev` (deployment `b50d8319`). فحص إنتاج بحساب اختبار:
- `/api/health` → `200 {"ok":true,"db":true}`.
- موبايل 390×844: لوحة السبورة `390×844`، لا هيدر تطبيق ولا شريط تنقل سفلي داخل السبورة،
  لا overflow أفقي، و0 أخطاء صفحة.
- درس إنتاج فعلي «دورة الماء»: 6 خطوات، TTS request `voice=ar-EG-SalmaNeural` → `200`،
  و`تم التوليد في 11.0 ثانية`.
- حساب طالب (عضوية اختبار): زر «مشروع جديد» = 0، عنوان «الأعضاء» = 0، وجدول الإيميلات = 0.
- **متابعة:** لوحة الوكيل صغّرت إلى `62dvh` (كانت 82) ومساحة الطلب `min-h-20`؛
  البطاقة + سهم واحد لم تعد «رسماً غنياً»، فتُستبدل بقالب دورة الماء الحقيقي.
- **بعد PR #67:** Pages deployment `646c3729` + Worker `smartboard-ai-api` version
  `a12019ed`. فحص نهائي: لوحة الوكيل `390×523` (62dvh) والسبورة مرئية فوقها،
  TTS `ar-EG-SalmaNeural` → 200، ودرس «دورة الماء» استخدم قالب الشمس/السحاب/البحر
  والأسهم بدل بطاقات فقط.
- **حد معروف:** الرسم كله على صفحة 1600×900، لذا النص على شاشة 390px صغير؛
  الحل التالي هو تخطيط درس عمودي/تكبير تلقائي للمحتوى، وليس مجرد fit للصفحة.




آخر تحديث: 2026-12-06 · الفرع: `main` @ `8213624` · الحالة: **PR #64 مدموج ومنشور إلى production `smartboard-eg.pages.dev` (deployment `d6cf3c42`). Mermaid/LaTeX والصور الحقيقية وطابور الرسم اللحظي على الإنتاج. main CI ناجح، وفحص الإنتاج: `/api/health` 200 `db:true`، `/board` 200 مع 3 canvases و0 page errors. تبقّى G-08 (جهاز/قلم) وG-09 (مراجعة قانونية) ومراجعة شروط المزودين قبل إعلان «جاهز للإنتاج» الكامل**.

## 3.2c Mermaid وLaTeX والرسم اللحظي (2026-12-06)

**ما تم:**
1. **صور حقيقية:** `ImageElement` كان يُعرض كمربع placeholder؛ أصبح `BoardImage` يحمّل
   `src` ويعرضه داخل Konva. هذا يفتح الباب لأي مكتبة تُنتج SVG/PNG.
2. **Mermaid:** `src/board/diagrams.ts` يحمّل Mermaid ديناميكياً داخل المتصفح، ويحوّل الكود
   إلى SVG data URL، ثم يضيفه كـ`ImageElement` عبر `BoardCommand`. `DiagramLab` في لوحة
   الوكيل يتيح كتابة الكود ومعاينته وإضافته.
3. **LaTeX:** KaTeX + `html-to-image` يحوّلان المعادلة إلى PNG داخل المتصفح، بلا خدمة خارجية.
   `skipFonts` يمنع فشل CORS عند قراءة خطوط Google، والنتيجة صورة واضحة.
4. **بروتوكول الوكيل:** أُضيف `mermaid` و`latex` إلى `AiOp` مع تحقق Zod؛ `opsToCommands`
   يتجاهلهما عمداً، و`AgentPanel` يرسمهما بعد انتهاء البث. هذا يمنع الـ Worker من محاولة DOM.
5. **رسم لحظي:** `applyLive` يطبّق أوامر كل خطوة واحداً واحداً كل 90ms بدل دفعة واحدة؛
   زر الإيقاف يوقف الطابور.

**الدليل:**
- `pnpm typecheck` و`pnpm lint` و`pnpm build`: ناجحة.
- `pnpm test`: **151/151** اختبار وحدة، منها اختبار Mermaid/LaTeX في `tests/unit/ai.test.ts`.
- `pnpm e2e`: **14 ناجح، 8 متخطى** (المتخطاة تحتاج `E2E_EMAIL`/`E2E_PASSWORD`).
- Mermaid: `renderDiagram('mermaid', ...)` أنتج SVG بطول 21,621 حرفاً، وظهر على السبورة.
- LaTeX: `renderDiagram('latex', '\\frac{1}{4}+...')` أنتج PNG بطول 22,086 حرفاً وظهر واضحاً.
- لقطات: `docs/evidence/visual-engine-mermaid-lab-2026-12-06.png`،
  `...-mermaid-board-...png`، `...-latex-...png`، `...-fractions-...png`.
- PR: https://github.com/yk445kauod-coder/smart-board.io/pull/64 — `verify` ناجح (2m42s)،
  وCloudflare Pages `smartboard-eg` و`smartboardai` وVercel ناجحة.
- `smartboardai` كان يفشل لأن أمر بنائه `pnpm install --no-frozen-lockfile && pnpm build`؛
  غُيّر عبر Cloudflare API إلى `npm run build`، ثم أُعيد النشر ونجح (deployment
  `8c763b1d-1e37-4285-baec-1beb20cde5b8`). لا تغيير كود لهذا الإصلاح.

### نشر الإنتاج (2026-12-06)

- **الدمج:** PR #64 squash في `main` عند `8213624`؛ main CI `verify` ناجح (run `47556818292`).
- **النشر:** `wrangler pages deploy dist --project-name smartboard-eg --branch main` → deployment
  `d6cf3c42.smartboard-eg.pages.dev` أصبح canonical production.
- **فحص الصحة:** `GET https://smartboard-eg.pages.dev/api/health` → `200 {"ok":true,"db":true}`.
- **فحص الواجهة:** Playwright على `https://smartboard-eg.pages.dev/board` → 3 Konva canvases،
  0 page errors، والصفحة الرئيسية 200، وملفات `main/konva/react/styles` 200.
- **التحقق من الميزة:** كود Mermaid/LaTeX موجود في حزمة الإنتاج (chunks ديناميكية)، لكن اختبار
  Diagram Lab على الإنتاج يحتاج حساباً مسجلاً؛ لم يُختبر بحساب إنتاج في هذه الجلسة.
- **الدفع:** لا توجد بوابة دفع آلية في هذه الجلسة؛ البيع الحالي يدوي عبر أكواد التفعيل/الخطط.
  تحصيل الأموال فعلياً يحتاج بيانات حساب الدفع/التحويل من المالك.

**حدود:**
- Mermaid حزمة ثقيلة (chunks ديناميكية كبيرة)؛ لا تُحمّل إلا عند فتح المختبر أو وجود op.
- `latex`/`mermaid` ops تعمل بعد انتهاء البث، لا أثناءه؛ الرسم اللحظي الحالي للأوامر
  العادية (line/rect/...) وليس لصور المخططات.
- `applyLive` لم يُختبر مع موديل حقيقي في هذه الجلسة؛ اختُبر منطق البناء والاختبارات.
- لا توجد بعد مكتبة Charts جديدة؛ MapLibre/3Dmol/Atlas قائمة من المرحلة السابقة.

## 3.2b إعادة بناء جودة الرسم (2026-12-06)

**المشكلة:** المالك رفض الإنتاج: دروس الوكيل ظهرت كبطاقات مستطيلة ونصوص، لا كرسوم تعليمية،
وواجهة الموبايل سيئة. السبب المباشر أن `normalizeFlowLayout` كان يفرض بطاقة لكل خطوة ويرمي
`line/ellipse/path` من الموديل.

**ما تم:**
1. حُذف `normalizeFlowLayout` وخيار `flowLayout` من `opsToCommands`؛ الرسم الحر عاد، مع
   `findFreeSpot` ومنع الأسهم التي تقطع النص.
2. أُضيف `shared/ai/visuals.ts`: سبعة قوالب رسم حتمية (كسور، دورة الماء، بناء ضوئي، خلية،
   هندسة، مجموعة شمسية، حالات المادة) تُطبَّق على الدرس المطابق وتحتفظ بـ`say` من الموديل.
3. برومبت diagram-first يمنع تحويل الدرس إلى بطاقات نص ويطلب رسماً لكل خطوة.
4. لوحة الوكيل على الموبايل bottom sheet، وأُضيف pinch-to-zoom بإصبعين.
5. مرجعية المنافسة في `docs/COMPETITIVE_ROADMAP.md`؛ `learnharness` (AGPL) مرجع مفاهيمي
   فقط ولم يُنسخ منه كود.

**الدليل:**
- `pnpm test`: **152/152** اختبار وحدة، منها اختبارات كل قالب واختبار استبدال درس بطاقات.
- `pnpm typecheck` و`pnpm lint` و`pnpm build`: ناجحة.
- لقطة قالب دورة الماء: `docs/evidence/visual-engine-water-cycle-desktop-2026-12-06.png`
  و`...-mobile-2026-12-06.png`؛ 32 عنصراً، منها 17 خطاً و5 أشكال و10 نصوص.
- لقطة لوحة الوكيل على الموبايل: `docs/evidence/visual-engine-agent-sheet-mobile-2026-12-06.png`
  (bottom sheet بعرض 390px، ارتفاع 540px، ولا تغطي شريط الأدوات).
- جلسة الدخول: Playwright clock قدّم 16 دقيقة → طلب `/token` ثانٍ، والبقاء مسجلاً في
  `/app/settings`؛ التفاصيل ADR-060.
- لم يُختبر القالب مع موديل حقيقي بعد؛ القوالب تُطبَّق على الاستجابة المطابقة للبرومبت.

**حدود:** القوالب تغطي 7 موضوعات فقط؛ الموضوعات الأخرى ما زالت تعتمد على الموديل. لا توجد
بعد بوابة تمنع بطاقات النص لكل الحالات. pinch-to-zoom لم يُختبر على جهاز لمس حقيقي.

> **إغلاق الإنتاج (2026-12-03):** دُمج PR #58 squash في `main` (`7e35d73`)، وCI `verify` ناجح
> (133 اختبار وحدة + E2E). نُشر Worker `smartboard-ai-api` وPages production.
> أُصلح: Workers AI كان يُرجع stream غير JSON، وكانت خطوات الوكيل السريعة تُفقد بسبب React batching،
> وكان MapLibre worker غير موجود في `dist/assets`. الأدلة أدناه.

> **حساب المؤسس (2026-12-03):** أُنشئ حساب `yk445kauod@gmail.com` عبر `/signup`، وأصبح
> platform admin كامل عبر `PLATFORM_ADMIN_EMAILS` في Worker. `/app/admin` و`/app/admin/billing`
> يعملان، ويظهر «إدارة المنصة» في التنقل. كلمة المرور لا تُحفظ في الريبو أو docs.

## 3.2 إصلاح جودة درس الوكيل (2026-12-05) — تاريخي

> **مُستبدل:** تخطيط البطاقات أدناه أُزيل في 3.2b؛ لا تعتمد على `flowLayout`.

**المشكلة:** دروس الوكيل كانت تظهر أحياناً كلوحة فارغة، أو نصوصاً متراكبة، أو أسهم تقطع
النصوص، أو سبورة تُمسح في نهاية الدرس. على الموبايل لم يكن للوكيل زر ظاهر، وكانت لوحة
الوكيل تغطي السبورة بالكامل.

**ما تم إصلاحه (كله في الكود، لا في الموديل):**
1. `parseLessonScript(..., { requireVisual: true })` يرفض الدرس النصي فقط ويعيد المحاولة.
2. `opsToCommands` يتجاهل `clear` القادم من سكربت الدرس، و`erase` لا يحذف إلا عناصر `ai-*`.
3. `flowLayout` يبني تخطيطاً حتمياً: عنوان + حتى 6 بطاقات، صفوف متعرجة (snake)، أسهم بين
   البطاقات، وإزالة تكرار العنوان. المواضع تعتمد على رقم الخطوة، لذا لا تتحرك البطاقات
   السابقة أثناء streaming.
4. `findFreeSpot` لا يمنع النص إلا بسبب عناصر نصية (text/sticky/tool)، فيسمح بتسمية داخل
   مستطيل البطاقة.
5. `BoardEditor` يعيد `fitToContent` بعد كل دفعة وكيل وعند تغيّر حجم النافذة (فتح اللوحة).
6. زر «المدرس الذكي» ظاهر في شريط أدوات الموبايل، ولوحة الوكيل على الموبايل بحد أقصى
   `62dvh` حتى تبقى السبورة مرئية.

**الدليل:**
- `pnpm test`: **137/137** اختبار ناجح (منها 38 في `tests/unit/ai.test.ts`).
- `pnpm typecheck` و`pnpm lint` و`pnpm build`: ناجحة.
- إنتاج (`https://smartboard-eg.pages.dev`): SSE أعاد **20 عنصراً**، منها **5 بطاقات**،
  و**0** خط يقطع نصاً، والعنوان «دورة الماء» مرة واحدة.
  لقطة: `docs/evidence/ai-lesson-flow-2026-12-05.png`.
- موبايل 390×844: زر وكيل مرئي واحد، واللوحة تفتح وتُبقي جزءاً من السبورة؛
  لقطة: `docs/evidence/ai-agent-mobile-2026-12-05.png`.

**حدود معروفة:** المحتوى نفسه ما زال يتغير بين تشغيل وآخر (الموديل قد يعطي 4–5 بطاقات
أو تفاصيل عامة من `say`)؛ هذا تحسين تخطيط وعقد، وليس ضماناً لعرض كل درس بشكل مثالي.
لا يوجد TTS عربي على أجهزة بلا صوت عربي مثبت؛ الصوت يستخدم Web Speech API.

## 3.3 أسعار عامة بالجنيه المصري (2026-12-05)

**المشكلة:** الصفحة الرئيسية كانت تقول «0 ريال»، ولا توجد صفحة `/pricing` (كانت 404)،
بينما قاعدة `plans` كانت تخزّن أسعاراً بالدولار (school 4900 USD، center 9900 USD).

**ما تم:**
1. صفحة `/pricing` عامة: 4 خطط (مجاني 0، المعلم 299، المدرسة 1,499، المؤسسة حسب الطلب)،
   تبديل شهري/سنوي، السنوي = 10 أشهر (2,990 و14,990)، حدود الخطة المجانية، وطريقة الدفع اليدوي.
2. الصفحة الرئيسية: «0 ج.م» بدل «0 ريال»، بطاقات أسعار مختصرة، رابط «الأسعار»، وتحديث وصف
   المرحلة (المدرس الذكي تجريبي بدل «المرحلة التالية»).
3. قاعدة البيانات: `plans` أصبحت EGP وأُضيف `pro`؛ `free` = 50 طلب AI يومياً، `pro` = 500،
   `school` = 2,000. طُبّق `pnpm db:migrate` على production.
4. `/app/admin/billing` يعرض «ج.م» و«حسب الطلب» بدل `$`.

**الدليل:**
- `pnpm verify`: ناجح (137 اختبار وحدة، 12 E2E، ISOLATION PASS، build).
- `pnpm exec playwright test tests/e2e/pricing.spec.ts`: **2/2**.
- استعلام DB: `free 0 EGP`, `pro 299 EGP`, `school 1499 EGP`, `center 2999 EGP`, `enterprise 0 EGP`.
- لا يظهر «ريال» في `Landing.tsx` أو `Pricing.tsx`.
- لقطات: `docs/evidence/pricing-egp-2026-12-05.png` و`docs/evidence/pricing-egp-mobile-2026-12-05.png`.

**حدود:** الدفع والتفعيل ما زالا يدويين (كود تفعيل)؛ لا بوابة دفع. السعر السنوي يُفعّل
بكود مدة 365 يوماً من `/admin`، وليس تجديداً تلقائياً. خطة `center` موجودة في DB وغير معروضة
في الصفحة العامة. الأسعار لا تشمل أي ضريبة قد تُطلب قانوناً.

## 3.4 مراجعة 2026-12-05: إصلاحات تجربة المستخدم

**المشاكل من تقرير المراجعة النقدية:**
1. بطاقة الدخول كانت أعرض من شاشة 390px وتُقطع من اليسار.
2. كلمة مرور خاطئة كانت تظهر «Failed to fetch» بدل رسالة عربية.
3. شارة «محفوظ» كانت تظهر قبل تثبيت نص الملاحظة الجاري في المحرر.
4. درس الوكيل الثاني كان يُضاف فوق الأول بدل استبداله.
5. `normalizeFlowLayout` كان يتجاهل الخطوة الأولى ويسقط المقدمة/الخلاصة عند كثرة الخطوات.
6. معرّف الموديل الداخلي كان ظاهراً للمدرس.
7. شريط الأدوات السفلي كان يُقطع في نافذة 993px.

**ما تم:**
- `Auth.tsx`: `min-w-0` و`overflow-hidden` للبطاقة، و`Brand` قابل للانكماش؛ اختبار E2E 390px.
- `auth.tsx`: `authError()` يترجم أخطاء الشبكة وكلمة المرور إلى رسائل عربية منفصلة.
- `BoardEditor`/`BoardPage`: `onEditingChange` يجعل الحالة «تغييرات غير محفوظة» أثناء الكتابة، ويمنع `beforeunload` الصامت.
- `AgentPanel`: تأكيد قبل مسح كل عناصر السبورة عند درس جديد، و«أعد الرسم» يمسح الكل أولاً؛ إخفاء provider/model.
- `protocol.ts`: الاحتفاظ بكل الخطوات (حتى 7 بطاقات) مع إبقاء أول تعريف وآخر خطوة عند الزيادة.
- `prompt.ts`: قواعد تعريف/تمرين بسؤال/وحدات قياس.
- `BoardEditor` + CSS: شريط أدوات أفقي قابل للتمرير في الشاشات القصيرة.
- `Landing.tsx`: توضيح أن الصوت صوت المتصفح، وأن المزامنة تحتاج اتصالاً.

**الدليل:**
- `pnpm verify`: **138 اختبار وحدة + 14 E2E + ISOLATION PASS + build**.
- `tests/e2e/guest-board.spec.ts`: شارة «تغييرات غير محفوظة» ثم «محفوظ» بعد التثبيت.
- `tests/e2e/responsive.spec.ts`: 390px login، و1280×993 toolbar، و320/390/768/1440.
- `tests/unit/ai.test.ts`: 6 بطاقات لست خطوات، وحفظ التعريف والخلاصة.

**حدود:** لم نختبر صوتاً/رسماً متحركاً على جهاز حقيقي، ولا بريد تحقق، ولا صفحة الدفع. المحتوى نفسه يظل معتمداً على الموديل؛ الإصلاح يضمن البنية والتحقق لا صحة كل معلومة.

هذا الملف هو «أين وصلنا الآن». الخطة ومعايير القبول في `PLAN.md`، والقرارات في `DECISIONS.md`،
وتعارض D1/Neon في `MIGRATION_D1_TO_NEON.md`.

---

## 3.5 مراجعة جودة الأدوار الأربعة (2026-12-05)

**النطاق:** حساب معلم جديد → مساحة مدرسة → مشروع/سبورة → درسا وكيل → طالب مدعو → صلاحيات
وعزل → مؤسسة/فواتير/تدقيق → حذف الحسابين. التقرير الكامل: `docs/QUALITY_REVIEW_2026-12-05.md`.

**النتيجة:** 7.0/10. ما نجح: 20 عنصراً لكل درس، 0 بقايا من الدرس السابق أو عنصر المستخدم،
الطالب يقرأ ويكتب (200)، منع إنشاء المشروع/التدقيق/الفواتير (403)، عزل المؤسسة (403)،
حذف الحساب (200). ما بقي: أخطاء مصطلحات/وحدات في محتوى الموديل، TTS ليس خادمياً،
غموض «1 مقعد» مع وجود طالب، ولا دعوة جماعية.

**أُصلح في هذه الجولة:**
1. `AgentPanel`: عند الاستبدال يُرسل `{...doc, elements: []}` إلى `opsToCommands` والخادم،
   فلا تخرج تسميات البطاقات عن مستطيلاتها (كان `findFreeSpot` يرى نص الدرس القديم).
2. `BoardEditor`: ملاءمة السبورة الفارغة/المحمّلة على أول تحميل وعند تغيّر الحجم
   (كانت الموبايل تفتح على 100% وتقطع معظم اللوحة).
3. `Settings`/`Legal`: استبدال `«deleted-user»` الحرفي بـ«مستخدم محذوف».
4. اختبار E2E للتكبير يقيس الزيادة بدل توقع «120%» ثابتة؛ أُضيف `aria-label="نسبة التكبير"`.
5. `prompt`: جملة شرح كاملة لكل بطاقة، ومنع خلط الحروف الإنجليزية، وتذكير بالمصطلحات.

**الأدلة:** `pnpm test` 139/139، `playwright test` 14 ناجح/8 متخطّى، typecheck/lint/build ناجحة،
الصور في `docs/evidence/quality-review-2026-12-05/`، وحُذفت الحسابات التجريبية.

**حدود:** لم يُختبر قلم/جهاز فعلي، ولا TTS عربي خادمي، ولا PDF/Atlas/Science/Live في هذه الجولة.
**طلب TTS/Gemini/Groq/keyless:** Gemini ممنوع بقواعد المشروع (ADR-014/046) ولم يُضف؛ Groq بلا
مفتاح؛ keyless الإضافي يحتاج مراجعة شروط. التفاصيل في تقرير الجودة §8.

## 3.6 Gemini وTTS keyless (2026-12-05)

**Gemini (طلب المالك الصريح):** أُضيف `gemini` كـ`ProviderAdapter` مستقل في
`api/ai/providers.ts` (لا OpenAI-compatible): `generateContent` للطلب العادي،
`streamGenerateContent?alt=sse` للبث، مع `systemInstruction` و`responseMimeType=application/json`.
الموديل الافتراضي `gemini-2.5-flash`، والمفتاح في Cloudflare secret `GEMINI_API_KEY`،
و`AI_APPROVED_PROVIDERS` يضم `gemini` في production وstaging. **تحذير:** شروط Google ما زالت
تمنع التطبيقات الموجّهة لمن هم أقل من 18؛ أُضيف بقرار المالك (ADR-058) ولا يُستخدم مع بيانات
طلاب حقيقية قبل مراجعة قانونية.
**الأدلة:** اختبار حي `provider=gemini model=gemini-2.5-flash chars=81`، وبث `chunks=2`،
واختبارا وحدة في `provider-adapters.test.ts`، و`pnpm test` = **145/145**.
**إثبات الإنتاج:** بعد تعطيل مؤقت لمزودي workers-ai/openrouter/pollinations في حساب QA، أعاد
`POST /api/orgs/:orgId/ai/lesson` من Worker المنشور:
`status=200 provider=gemini model=gemini-2.5-flash steps=3 title=الكسور الاعتيادية`.
ثم أُعيدت إعدادات المزودين، وحُذف حساب QA وsecret الإدارة المؤقت؛ لا توجد بيانات اختبار متبقية.

**TTS keyless:** `src/ai/tts.ts` يغلّف TextToSpeechH (`/api/generate`) بلا مفتاح، والصوت
`ar-SA-ZariyahNeural` (MSA) أو `en-US-JennyNeural`. `src/ai/speech.ts` يشغّل السحابة أولاً
ثم يعود لـWeb Speech، ويُسلسل الخطوات ويلغي عند `stopSpeaking`. **دليل حقيقي:** رد 200 من
أصل الإنتاج، MP3 مدته **3.7 ثانية**، `canPlayType=probably`، و`tests/unit/tts.test.ts`.
**حدود:** endpoint غير رسمي بلا SLA؛ قد يتوقف أو يغيّر شكله. BelMasry (وزارة الاتصالات)
مجاني لكنه يتطلب حساب Keycloak وليس keyless، فلم يُدمج. لا Groq بطلب المالك.

**النشر (2026-12-05):** Worker `smartboard-ai-api` version `1d0b2632-d2a8-48b7-9437-f074ebad9f95`
مع `GEMINI_API_KEY` في secrets؛ Pages `bfb8198d.smartboard-eg.pages.dev` وأُسند
`smartboard-eg.pages.dev`. الحزمة الإنتاجية تحتوي `texttospeechh.com/api/generate`
و`ar-SA-ZariyahNeural`.

## 1. كيف تتحقق بنفسك

```bash
pnpm install --frozen-lockfile
pnpm verify                    # lint + typecheck + unit + isolation + build + e2e
E2E_EMAIL=... E2E_PASSWORD=... pnpm e2e   # يضيف اختبار المصادقة الحقيقي
pnpm api:dev                   # API على 8787 (يحتاج .dev.vars)
pnpm dev                       # واجهة على 3000 مع proxy إلى 8787
```

`pnpm test:isolation` يحتاج `DATABASE_URL` (أو `DATABASE_URL_UNPOOLED`)؛ بدونه يطبع
`ISOLATION SKIP` وينجح، حتى لا يفشل CI بلا قاعدة بيانات.

## 2. خط الأساس (قبل المرحلة 1)

الريبو عند `ff89c0c`: تطبيق demo قديم (React Flow + localStorage) + Worker قديم على D1.
`pnpm typecheck` كان ينجح مع strict مطفأ، و`pnpm test` القديم 148 فحصاً لكنه ليس Vitest.
لا حسابات/عزل/حفظ سحابي في التطبيق الرئيسي.

## 3. الحالة الحالية — ما يعمل بدليل

| البند | الحالة | الدليل |
|---|---|---|
| Neon: postgres + auth + object-storage + functions + realtime | ✅ | `neon deploy` سابق؛ `hello` منشور؛ bucket `uploads` |
| Drizzle schema + migrations + RLS | ✅ | `drizzle-kit migrate` + `db/extra.sql`؛ `ISOLATION PASS` |
| API Hono على Neon | ✅ | `/health`, `/api/me`, orgs/members/projects/boards/library/uploads |
| مصادقة Neon Auth (إيميل/باسورد) | ✅ | auth E2E: دخول حقيقي → `/app/projects` |
| عزل المؤسسات (طبقة `withOrg` + RLS) | ✅ | مؤسستان، قراءة/كتابة عبر SQL خام: `ISOLATION PASS` |
| الأدوار | ✅ | `shared/auth/roles.ts` + 5 اختبارات Vitest |
| السبورة Konva + BoardCommand واحد | ✅ | 16 اختبار reducer/geometry/history + E2E |
| Sticky notes + autosave + استرجاع بعد reload | ✅ | E2E: عنصران بعد reload؛ auth sticky + PATCH 200 |
| المشاريع + المكتبة | ✅ | auth E2E: إنشاء مشروع/سبورة، حفظ في المكتبة، ظهورها في `/app/library` |
| بحث/فرز المشاريع | ✅ | auth E2E: بحث بالعنوان + فرز + حالة لا نتائج |
| إعدادات المؤسسة: أعضاء/أدوار/مساحات/تدقيق | ✅ | `/app/settings` + auth E2E يفتحها ويتحقق من «الأعضاء» |
| zoom/fit + offline للضيف | ✅ | guest E2E: `120%` ثم «ملاءمة»؛ 3 عناصر بعد قطع الشبكة وإعادة التحميل |
| ملفات (Neon Object Storage) | ✅ | `/app/files`: رفع/قائمة/تنزيل/حذف، عزل `orgId/`، 10 MB، cache خاص immutable + ETag/304؛ E2E يثبت الدورة كاملة |
| ديسكتوب Linux (Tauri 2) | ✅ | `src-tauri` + `.deb`/`.rpm`/`.AppImage`؛ `cargo check` و`pnpm desktop:build` نجحا؛ تشغيل تحت Xvfb ولقطة `docs/assets/tauri-linux.png`؛ binary 3.5MB |
| واجهة الهاتف (السبورة) | ✅ | شريط سفلي 8 أدوات + bottom sheets لكل الأدوات + safe area؛ `mobile-board.spec.ts` و4 مقاسات في `responsive.spec.ts` (320/390/768/1440) ناجحة |
| Android APK (Tauri 2) | 🟡 | Release `android-v1.0.0`: APK عالمي موقّع 79MiB بأربع ABIs (arm64/armv7/x86/x86_64) عبر `pnpm android:release`؛ `minSdk 24`/`targetSdk 37`؛ SHA-256 موثّق؛ **لم يُثبّت على جهاز/محاكي بعد** |
| Windows/macOS/webOS/ROS/MCP | ❌ | لم تبدأ؛ تنتظر قرارات المنصة والتوقيع في `docs/PLATFORMS.md`؛ APK Studio مرفوض كأداة بناء |
| سقف تخزين ذري (Q-01) | ✅ | `storage_usage` + `storage_budget`، 4.5 GB/مؤسسة ومنصة، حجز/commit/release، RLS، واجهة نسبة الاستخدام؛ 10 حجوزات متوازية → 5 فقط، والثاني على سقف المنصة يُرفض |
| Realtime (sealed query) | ✅ | سكربت اشتراك + تحديث صف؛ Live UI: زر Live، رابط، ومشاهد read-only (E2E) |
| `/admin` (مستخدمون/أدوار/أكواد/دفع/مفاتيح/تقارير/معاينة) | ✅ | `AdminConsole.tsx` + 10 مسارات + `db/admin.sql`؛ `ISOLATION PASS` + `tests/e2e/admin.spec.ts` ناجح بحساب مالك مؤقت |
| أكواد تفعيل مُهشّرة + استبدال ذري | ✅ | `shared/admin/code.ts` + `billing_redeem_code`؛ اختبارا تطبيع/توليد + فحص عزل «plan school + 5000 credit» |
| دفع يدوي + feature flags + audit | ✅ (API/DB) | `manual_payments` و`feature_flags` و`platform_audit`؛ تقرير المنصة يعرض الإيرادات والاستهلاك |
| Atlas (MapLibre/OpenFreeMap) | 🟡 | صفحة + pins + region + `VITE_MAP_STYLE_URL`؛ `tools.spec.ts` ناجح؛ بلاطات OpenFreeMap نفسها غير مختبرة عند الانقطاع |
| Science Lab (118 عنصراً + 3Dmol) | 🟡 | `src/science/elements.ts` + `ScienceLabPage`؛ `tools.spec.ts` يفتح الصفحة/البطاقة؛ رسم 3Dmol غير مختبر بصرياً |
| عنصر أداة على السبورة (`tool`) | ✅ | `ToolElement` + بطاقة Konva + فتح بنقرة مزدوجة + op للوكيل؛ 3 اختبارات |
| `pnpm verify` | ✅ (مع تخطي 8 E2E محمية) | exit 0: secrets + lint + typecheck + 133 اختبار + `ISOLATION PASS` + build + 10 E2E ضيف؛ E2E المحمية تحتاج `E2E_EMAIL`/`E2E_PASSWORD` |
| CI GitHub Actions | ✅ | main بعد #12: https://github.com/yk445kauod-coder/smart-board.io/actions/runs/46671832569 |
| AI protocol `{title,say,ops}` → BoardCommand | ✅ | `shared/ai/protocol.ts` + 4 اختبارات protocol |
| AI router: task/fallback/validation retry/transport retry/circuit breaker | ✅ | `shared/ai/router.ts` + 13 اختبارات؛ 402 غير قابل للإعادة، و429/5xx/network يعاد مرة واحدة |
| Error matrix + retries + board save safety | ✅ | `shared/errors.ts` + `shared/retry.ts`؛ S3 3 محاولات، Wikipedia محاولتان + 8s، Neon اتصال فقط؛ حفظ محلي متسلسل وbackoff 2→30s و`beforeunload` |
| OVHcloud keyless ← BlockRun ← Free.ai ← Kilo ← Workers AI/OpenRouter/Pollinations/CodeCraft | ✅ | `api/ai/providers.ts`؛ الترتيب الافتراضي كما هو، ويمكن لمالك المنصة تغييره من `/app/admin/providers`. الثلاثة الجدد `contextPolicy: 'full'`، وخلف flags وproduction gate. |
| إدارة المزودين على مستوى المنصة | ✅ | `/app/admin/providers` + `GET/PATCH/DELETE /api/admin/providers` + `ai_provider_config` + migration 0005 + `db/extra.sql`؛ 123 اختبار وحدة، lint/typecheck/build ناجحة. |
| AI usage ledger + RLS | ✅ | migration `0002_ai_usage`؛ سجل تفصيلي لكل محاولة؛ `ISOLATION PASS`؛ صف `mock/success` في DB |
| حصة AI ذرية + سقف منصة + إيقاف عام | ✅ | `ai_quota_reservations` + `ai_platform_settings` + دوال security definer وقفل استشاري؛ 3000/300/60 UTC؛ زر في `/app/settings`؛ 10 حجوزات متوازية → 5، وتعطيل/تشغيل في `ISOLATION PASS` |
| Agent panel (توليد درس وتطبيقه على السبورة) | ✅ | auth E2E: POST `/ai/lesson` 200 + زيادة `data-element-count` + PATCH 200 |
| TTS | ✅ | وكيل Worker `POST /api/orgs/:orgId/tts` + Web Speech كبديل؛ لا Piper |
| AI feature flag + production provider approval gate | ✅ | `FEATURE_AI_AGENT` + `AI_APPROVED_PROVIDERS` |
| SSE رسم تدريجي + إيقاف + أكمل | ✅ | `/ai/lesson/stream` + `LessonStepScanner` + E2E يعيد الطلب الثاني 200 |
| إدخال صوتي (Web Speech) | [~] | `src/ai/recognition.ts` + 3 اختبارات + زر «استمع»؛ غير مختبر بميكروفون حقيقي |
| PDF Lab | ✅ | `src/pdf/PdfLab.tsx` + `src/pdf/text.ts`؛ عرض/تنقل/تكبير/نص/إرسال للوكيل؛ E2E على PDF حقيقي |
| OCR داخل المتصفح | ✅ | Tesseract.js 7 + اختيار لغة + زر OCR؛ E2E على PDF ممسوح إنجليزي (Water cycle OCR test) |
| Lesson mode | ✅ | مؤقت مدة/تقدم + جمهور طالب/فصل + `audience` في الطلب؛ 3 اختبارات وحدة + E2E |
| Live mode | ✅ | مشاهد read-only عبر Neon Realtime sealed query؛ زر «إنشاء رابط مشاركة» بتوكن منتهٍ/قابل للإلغاء؛ E2E بصفحتين |
| Agent control | ✅ | مفتاح تعديل/معاينة، سجل خطوات، وتراجع لآخر خطوة كمعاملة واحدة؛ E2E |
| API permission gate | ✅ | 56 مساراً بلا توكن → 401، 25 مساراً حساساً بـ`permit`؛ اختبارات الصلاحيات والمشاركة |
| Secret scan | ✅ | `pnpm check:secrets` داخل `verify`؛ لا `.env`/`.dev.vars` متعقّبة؛ قائمة Cloudflare secrets نفسها غير متحققة |
| Responsive layout | ✅ | E2E phone/tablet/desktop بلا overflow + رسم + لمس مُحاكى؛ جهاز/قلم فعلي غير مختبر |
| Offline shell | ✅ | Service Worker v6 + precache للأصول + كاش جلسة/مؤسسات + إعادة تحميل offline ومزامنة عند العودة؛ 2 E2E |
| Wikipedia search بمصادر | ✅ | `/ai/search` + E2E يحقق 200 وظهور المصادر؛ 3 نتائج عربية في الاختبار اليدوي |
| صفحات قانونية | [~] | `/privacy` و`/terms` و`/guardian-consent` مسودات واضحة؛ تحتاج مراجعة قانونية بشرية |
| حذف الحساب والبيانات | ✅ | `DELETE /api/me` + `delete_auth_user`؛ E2E بحساب جديد: 200، تحويل ملكية/تجهيل، ثم فشل الدخول 401 |
| موافقة ولي الأمر | [~] | محفوظة في `user_consents` وبوابة `ConsentGate` تمنع المتابعة؛ إقرار ذاتي بلا تحقق من هوية الولي |
| Staging منفصل | ✅ | قاعدة `smartboard_staging` + Worker `smartboard-ai-api-staging` + Pages `smartboard-ai-staging`؛ `/health` 200 `db:true`، وتسجيل/`/api/me` 200 من أصل staging |
| Backup/restore مجرّب | ✅ | 576 صفاً من 13 جدولاً → قاعدة `smartboard_restore_test` بعد migrations → 0 اختلاف → حذف قاعدة الاختبار |
| إغلاق المسارات القديمة | ✅ | `/api/chat` و`/api/tts` يرجعان 410؛ حُذف `GEMINI_API_KEY` من Worker وPages |

### 3.1 تحقق الإنتاج الفعلي (2026-12-03)

| الاختبار | الناتج |
|---|---|
| `pnpm typecheck` + `pnpm test` + `pnpm build` | نجحت؛ 133 اختبار وحدة، build 9.4s |
| نشر Worker | `Uploaded smartboard-ai-api`، version `6a247da8…` |
| نشر Pages production | `https://c6ca86a9.smartboard-eg.pages.dev` ثم إصلاح Atlas `7edb4ac3…` |
| درس AI حقيقي على سبورة جديدة | 5 خطوات، 7–9 عناصر، `workers-ai · llama-3.3-70b-instruct-fp8-fast · 9753ms`، PATCH 200، بلا أخطاء console |
| السبورة بعد إغلاق اللوحة | عنوان «دورة الماء» + نص «التبخر/التكثيف/الهطول/الترسيب» + أشكال؛ لقطة `lesson-board.png` |
| sticky + حفظ بعد 4 ثوانٍ | عنصر واحد، PATCH 200، ثم reload ما زال عنصراً واحداً |
| Atlas | خريطة OpenFreeMap ظهرت، 0 أخطاء console بعد نسخ `maplibre-gl-worker.mjs` إلى `dist/assets` |
| Science Lab | 118 عنصراً + عارض 3Dmol ظهر بصرياً (H₂O) |
| PDF Lab | `simple.pdf` → 1/1 صفحة و40 حرفاً مستخرجاً، بلا أخطاء |
| `/app/admin` و`/app/admin/billing` | ظهرت المؤسسات (7) والخطط والاستهلاك وسجل `platform_audit`؛ 0 أخطاء console |
| موبايل iPhone 13 | لا overflow أفقي (390/390)، والسبورة تفتح؛ **زر «المدرس الذكي» غير ظاهر** في شريط الأدوات المصغّر |

**حدود ظاهرة من الاختبار:** تخطيط درس Workers AI يضع بعض الأسهم فوق النصوص (لا تداخل نص-نص، لكن
الخط يقطع النص)، واللوحة الجانبية تغطي نصف السبورة على سطح المكتب. هذه جودة تخطيط تحتاج تحسيناً
في المرحلة 2، وليست عطلاً في الحفظ أو العرض.

## 4. سجل التحقق (ناتج الأوامر)

### جلسة 2026-11-27 — إغلاق المرحلة 1

```
$ pnpm typecheck
> tsc -p tsconfig.app.json --noEmit && tsc -p tsconfig.api.json --noEmit && tsc -p tsconfig.legacy.json --noEmit && tsc -p worker/tsconfig.json --noEmit
# exit 0

$ pnpm lint
> eslint .
# exit 0

$ pnpm test
Test Files  21 passed (21)
     Tests  133 passed (133)

$ pnpm test:isolation
...
ok - activation code upgrades the plan and credits the ledger
ok - activation code cannot be redeemed twice by the same org
ok - platform owner sees activation code usage
ok - platform owner lists memberships across orgs
ok - platform report aggregates orgs and payments
ok - read-only org preview returns counts and billing
ok - feature flags are readable and seeded
ISOLATION PASS

$ pnpm build
✓ 781 modules transformed.
✓ built in 9.51s

$ pnpm verify
secret check passed: 359 tracked files
Test Files  21 passed (21) · Tests 133 passed (133)
ISOLATION PASS
✓ built in 9.45s
E2E: 10 passed, 8 skipped (authenticated specs)
exit 0
```

**E2E إضافي (بحساب مؤقت ثم حُذف):** 10 ضيف + 2 `tools.spec.ts` + 1 `admin.spec.ts` ناجحة.

**غير مختبر:** `wrangler deploy` (لا `CLOUDFLARE_API_TOKEN` في البيئة)، وبلاطات الخريطة عند انقطاع الشبكة، ورسم 3Dmol بصرياً.


### `pnpm verify` بعد الدمج على `main` (مع `.env.local` وبيانات E2E)

```
pnpm lint      → exit 0
pnpm typecheck → exit 0
pnpm test      → Test Files 11 passed (11) · Tests 68 passed (68)
pnpm test:isolation → ISOLATION PASS
pnpm build     → ✓ 768 modules transformed · built in 4.96s
pnpm e2e       → 12 passed (1.2m)
exit code      → 0
```

### `pnpm verify` قبل الدمج (نفس النتيجة)

```
pnpm lint      → exit 0
pnpm typecheck → exit 0
pnpm test      → Test Files 11 passed (11) · Tests 68 passed (68)
pnpm test:isolation → ISOLATION PASS
pnpm build     → ✓ 768 modules transformed · built in 4.96s
pnpm e2e       → 12 passed (auth + guest + live + offline + 3 responsive + touch + 2 legal + account deletion + storage)
```

### أحجام البناء

```
dist/assets/main-*.js        238.75 kB │ gzip:  69.99 kB
dist/assets/styles-*.css      89.51 kB │ gzip:  14.95 kB
dist/assets/konva-*.js       347.28 kB │ gzip: 107.82 kB
dist/assets/pdf.worker.min   1,375.84 kB
```

`legacy` و`pdf` chunks منفصلة، فلا تُحمّل مع المسار الرئيسي.

### Storage quota (Q-01)
```
10 حجوزات متوازية على سقف 5 بايت → 5 نجحت فقط، ثم تحرير كلها → reserved=0
سقف المنصة = الاستخدام الحالي + 1 → الحجز الأول ينجح، والثاني 413
RLS: مؤسسة B لا ترى storage_usage لمؤسسة A
E2E: رفع 68B → قائمة → تنزيل → 304 → حذف → 404
pnpm storage:backfill → {"objects":1,"orgs":1,"bytes":68}
```

### Storage cache (curl مع توكن E2E)

```
POST /api/orgs/:orgId/uploads          → 201 · cacheControl=private, max-age=31536000, immutable
GET  /api/orgs/:orgId/files            → 200 · files[] (key, size, lastModified, etag)
GET  /api/orgs/:orgId/files?key=…      → 200 · Cache-Control: private, max-age=31536000, immutable
                                          ETag: "651afacf…" · Content-Type: image/png · Content-Length: 68
GET  …?key=… (If-None-Match)           → 304 · bytes=0
DELETE …?key=…                         → 200 · list afterwards []
```

### Security headers (API)

```
$ curl -D - -o /dev/null http://localhost:8787/health
strict-transport-security: max-age=31536000; includeSubDomains
x-content-type-options: nosniff
x-frame-options: DENY
referrer-policy: no-referrer
permissions-policy: camera=(), microphone=(), geolocation=()
x-request-id: <uuid>
```

### E2E بدون بيانات دخول

```
4 skipped (auth, live, account deletion, storage) · 8 passed
```

### E2E مع بيانات دخول

```
12 passed (1.2m)
```

### المرحلة 2 — AI (2026-12-01)

```
pnpm test           → 11 files · 68 tests passed (منها 18 board + 14 AI + 6 API permissions + 3 lesson clock + 2 live + 3 scanner + 3 recognition + 3 PDF + 5 roles)
pnpm test:isolation → ISOLATION PASS (منها 3 فحوص AI usage + 4 فحوص storage quota)
pnpm typecheck      → exit 0
pnpm lint           → exit 0
pnpm build          → ✓ 768 modules · built in 4.96s؛ main 78.54KB gzip، Live chunk 31.76KB gzip lazy
auth E2E            → 1 passed (19.8s) مع PDF/OCR + مؤقت درس + بحث Wikipedia + بث خطوات + إيقاف/أكمل + ميكروفون
live E2E            → 1 passed (12.0s)
offline E2E         → 1 passed (2.8s)
responsive E2E      → 3 passed (7.8s)
touch E2E           → 1 passed (2.6s): مدرس يرسم ← viewer يستقبل عبر Realtime؛ أدوات التحرير مخفية
ai_usage DB query   → provider=mock · model=mock-lesson-v1 · status=success · latency_ms=1
```

**قيد/حدود المرحلة 2 الحالية:** البث والإيقاف/أكمل وWeb Speech وPDF Lab وOCR وLesson timer موجودة ومختبرة،
لكن المزودين الحقيقيين والميكروفون الحقيقي وWhisper غير مختبرة/غير منفذة،
وOCR العربي غير مقاس/غير مختبر بجودة كافية. تقييم نقل المهام في `docs/OFFLOAD.md`.
كل المزودين مقفولون في production حتى `AI_APPROVED_PROVIDERS`.

### حصة AI والإيقاف العام (2026-12-02)

```
pnpm db:migrate
  → migrations applied successfully
  → extra SQL applied (revoke direct grants + functions)

pnpm test:isolation
  ok - AI quota admits exactly the remaining daily slots under concurrency
  ok - AI quota counts committed reservations
  ok - AI quota finish writes the detailed ledger
  ok - AI platform cap blocks the next slot
  ok - app_user cannot read the quota reservation table directly
  ok - quota function rejects a mismatched org context
  ok - platform kill switch blocks new AI reservations
  → ISOLATION PASS

pnpm test
  → 19 files · 112 tests passed (31 جديدة: 9 كتالوج/retry + 4 مسار أخطاء + 3 router + 1 Wikipedia + 1 CodeCraft 402 + 2 سياسة حفظ + 4 عميل API + 3 بث SSE + 4 OVH)

pnpm verify (مع .env.local)
  → secret check · lint · typecheck · 112 tests · ISOLATION PASS
  → build 768 modules
  → e2e 10 passed / 4 skipped (E2E_EMAIL غير متاح)
  → exit 0 (2026-12-02، `pnpm verify` بعد P2-ERR-01 — PR #38)

pnpm ai:probe:codecraft gpt-5.5 deepseek-v4-flash-0731
  → models: 200 · 33 model ids
  → chat: 402 Billing verification failed (gpt-5.5, deepseek-v4-flash-0731)
```

### بوابة الإطلاق — staging وbackup (2026-12-03)

```
pnpm check:secrets → secret check passed: 352 tracked files
pnpm lint          → exit 0
pnpm typecheck     → exit 0
pnpm test          → 19 files · 124 tests passed
pnpm test:isolation→ ISOLATION PASS
pnpm build         → ✓ built in 5.10s
pnpm e2e           → 14 passed
exit code          → 0

GET https://smartboard-ai-api-staging.yk445kauod.workers.dev/health
→ 200 {"ok":true,"db":true,"time":"2026-12-03T19:19:05.143Z"}
GET https://smartboard-ai-staging.pages.dev/
→ 200
GET https://smartboard-ai-staging.pages.dev/api/chat
→ 410 legacy_endpoint_removed
تسجيل staging ثم GET /api/me → 200 · مساحة "Staging E2E" · independent

GET https://smartboard-eg.pages.dev/api/health → 200 {"ok":true,"db":true}
GET https://smartboard-eg.pages.dev/api/me → 401 unauthorized
GET https://smartboard-eg.pages.dev/api/chat → 410
GET https://smartboard-eg.pages.dev/api/tts → 410

backup 13 tables / 576 rows → restore to smartboard_restore_test
→ all counts equal · mismatches: none → DROP DATABASE ... WITH (FORCE) success
```

تفاصيل البوابة والأدلة الكاملة في `docs/RELEASE_REPORT.md`.

### الهاتف و Android (2026-12-02)

```
pnpm verify    → secret check · lint · typecheck · 68 unit tests · build
                 · e2e 10 passed / 4 skipped (auth/live/storage/delete تحتاج E2E_EMAIL)
pnpm test:isolation (بعد تحميل .env.local) → ISOLATION PASS
pnpm lint      → exit 0
pnpm typecheck → exit 0
pnpm exec playwright test tests/e2e/mobile-board.spec.ts --reporter=list
               → 1 passed (3.1s)
pnpm exec playwright test tests/e2e/responsive.spec.ts --reporter=list
               → 4 passed (11.0s): 320 / 390 / 768 / 1440، بلا overflow
pnpm android:release (ANDROID_TARGETS="aarch64 armv7 i686 x86_64")
               → Building SmartBoard AI 1.0.0 for: aarch64 armv7 i686 x86_64
               → app-universal-release-unsigned.apk
               → apksigner verify: v2 true · v3 true
               → dist-android/smartboard-ai-1.0.0-universal.apk (79MiB)
               → SHA-256: 33b1b21128b30ce398e146274171f12cd6cb7a04bea9b1218f3419efe01565d3
aapt          → minSdk 24 · targetSdk 37 · native-code arm64-v8a armeabi-v7a x86 x86_64
GitHub CI     → android.yml run 47575434778 success (11m); artifact + release path
```

**غير مختبر:** تثبيت APK على جهاز/محاكي، التحديث فوق نسخة قديمة، قلم/لمس فعلي،
أداء WebView على جهاز مدرسة قديم. لا Google Play ولا تحديث تلقائي (ADR-036).

## 5. ما هو ناقص/غير مختبر (بصراحة)

- **موبايل/تابلت/لمس** مختبرة بمحاكاة Playwright فقط (320–1440)؛ جهاز وقلم فعليان غير مختبرين.
- **Android APK**: موقّع وجاهز للتنزيل، لكن لم يُثبّت على جهاز/محاكي، ولا اختبار تحديث/تراجع،
  ولا قناة تحديث تلقائي. مفتاح التوقيع محلي ويحتاج نسخاً احتياطياً (ADR-036).
- **offline/reconnect للحساب**: إعادة تحميل offline ومزامنة العودة مختبرتان؛ صفحات لم تُزر من قبل offline غير متاحة.
- **قانوني**: الصفحات مسودات والموافقة إقرار ذاتي؛ لا تحقق من ولي الأمر ولا مراجعة قانونية.
- **حذف حساب**: E2E بحساب جديد يثبت حذف مستخدم Neon Auth عبر دالة security-definer؛ سبب تعطيل `/delete-user` موثق في ADR-031.
- **إضافة عضو ثانٍ من الواجهة**: تحتاج حساباً ثانياً؛ الصفحة والـ API يعملان، والتدفق الكامل غير مختبر.
- **`platform` org**: غير متاح من الواجهة؛ يحتاج صلاحية مالك منصة (المرحلة 3).
- **billing/plans/admin/push/api keys** مؤجلة للمرحلة 3.
- **Neon Functions `hello`** لم يُعد اختباره في هذه الجلسة.
- **AI**: streaming وإيقاف/أكمل وSTT وPDF Lab/Live وAgent control منفذة ومختبرة بـ mock؛
  لا benchmark عربي للموديلات. المزودون الحقيقيون لم يُختبروا، ولا rollback للخطوات إذا فشل المزود بعد إرسال جزء.
  بحث Wikipedia يعمل ويعرض المصادر، لكن المصادر لا تُرسم على السبورة بعد.
- **AI providers**: `AI_APPROVED_PROVIDERS=blockrun,ovhcloud,freeai,kilo,workers-ai,openrouter,pollinations`
  في Worker الإنتاج بعد ADR-079. BlockRun هو الأول وموديله `nvidia/nemotron-3.5-bolt`
  (19.72s/9 خطوات مقاسة). **المراجعة القانونية للشروط ما زالت مفتوحة**، فهذا اعتماد
  تشغيلي مؤقت وليس إغلاقاً لبند بوابة الإطلاق. `AI_MOCK=1` للتطوير فقط.
- **CodeCraft**: `GET /v1/models` 200 (33 موديلاً)، لكن chat 402 `insufficient_quota`
  (Billing verification failed) لكل موديل/طريقة إرسال. الكود يصنّفه non-retryable ويتجاوزه؛
  يبقى dev-only. تفعيل الخطة المجانية/الرصيد من لوحة CodeCraft مطلوب، وليس تغيير كود.
- **AI binding**: `[ai]` أُزيل من `wrangler-api.toml` لأن `wrangler dev` يطلب توكن Cloudflare
  لفتح remote proxy؛ Workers AI يعمل عبر REST عند وجود `CLOUDFLARE_ACCOUNT_ID`+`CLOUDFLARE_API_TOKEN`.
- **الملفات** تمر عبر الـ API (proxy) وليس presigned URL؛ cache المتصفح `private, immutable` + ETag/304 يقلل egress، ولا كاش CDN عام لأن الملفات خاصة بالمؤسسة. الحذف عند إغلاق الحساب يقتصر على 40 كائناً/مساحة في هذه النسخة.
- **Rate limit** لكل isolate وليس موزعاً؛ الحماية الحقيقية تحتاج Cloudflare WAF/rate rules.
- **Retry**: لا نعيد كتابة transaction بعد بدئها؛ فقط الحصول على اتصال Neon. S3/PUT آمن بإعادة الكتابة على نفس المفتاح.
- **Board autosave**: يحفظ محلياً ويعيد المحاولة، لكن لا يوجد conflict resolution بين جهازين؛ آخر كتابة تفوز.
- **CORS** مضبوط على `https://smartboard-eg.pages.dev,https://smartboardai.pages.dev` + localhost + Tauri.
- **المصادقة في الإنتاج (2026-12-03):** أُضيف `.env.production` بروابط Neon Auth/Realtime العامة، وضُبطت `trusted_origins` في `neon_auth.project_config` للنطاقات الإنتاجية والمعاينات وlocalhost/Tauri عبر `pnpm auth:origins`. الدليل: صفحة الدخول لم تعد تعرض تحذير التهيئة، ومحاولة دخول خاطئة ترجع `Invalid email or password` وليس `Invalid origin`.
- **JWT منتهي** لم يُختبر (401 بلا توكن/200 بتوكن فقط).
- **التوكن** يُقرأ من `GET /token` وليس `getJWTToken()`؛ موثّق في AGENTS.

## 6. تعارض D1 ← → Neon

- الـ stack المعتمد Neon. `worker/` القديم على D1 باقٍ للقراءة فقط، **غير منشور** كمسار إنتاج.
- لا كتابة مزدوجة ولا مزامنة. جدول المقابل وخطة الترحيل في `MIGRATION_D1_TO_NEON.md`.
- `wrangler-api.toml` ينشر `api/` (Hono + Neon). `worker/wrangler.toml` (D1) لا يُستخدم.
- **تحقق 2026-12-03:** نُشر `smartboard-ai-api` من `api/` (Hono + Neon) بعد إضافة أسرار
  `DATABASE_URL`/`NEON_AUTH_*`/`AWS_*`/`NEON_REALTIME_*`، وحُوّل
  `functions/api/[[path]].ts` إليه مع إبقاء المسار `/api/...` كما هو. Pages
  (`smartboard-eg` و`smartboardai`) نُشرا. الدليل: `/api/health` 200 مع `db:true`،
  و`/api/admin/providers` و`/api/me` يرجعان 401 بلا توكن (وليس 404)، و`/app/admin/providers` 200.
  الـWorker القديم `smartboard-api` على D1 لم يعد مسار الويب.
- حذف/أرشفة `worker/` يحتاج موافقة المالك.

## 3. المرحلة 3 — تقدم

### P3-BIL-01 (مكتمل)
- Migration `db/migrations/0006_shallow_orphan.sql`: `plans` (free/school/center/enterprise)،
  `org_billing` (plan/status/seats/credit_balance)، `credit_ledger` (delta/reason/ref/balance_after).
  طُبّق على production وstaging؛ production فيه 5 plans و4 org_billing.
- `db/extra.sql`: RLS على `org_billing` و`credit_ledger`، ودوال `billing_consume_credit`،
  `billing_refund_credit`، `billing_admin_set`، `billing_snapshot`، `billing_admin_list`،
  `billing_ensure_org`. الخصم يقفل صف المؤسسة ويكتب ledger في نفس المعاملة.
- API: `GET /api/orgs/:orgId/billing` بصلاحية `billing.read`، و`GET/PATCH /api/admin/billing`
  لمالك المنصة فقط. كل طلب AI يخصم اعتماداً واحداً، ويُسترد تلقائياً إذا فشل حجز الحصة.
- UI: بطاقة الخطة/الرصيد في `/app/settings`، وصفحة `/app/admin/billing` لتغيير الخطة والحالة
  والمقاعد والرصيد مع عرض الاستهلاك وledger.
- أدلة: `pnpm verify` ناجح (128 اختبار وحدة، 15 E2E، ISOLATION PASS على staging)،
  API production: خطة free 200 و`/api/admin/billing` 403 لحساب عادي، وE2E billing ناجح.

### P3-BIL-02 (متحقق)
- حدود يومية user/org/platform موجودة من P2 مع زر إيقاف؛ فحوص العزل «platform kill switch»
  و«AI platform cap» ناجحة، والسبورة لا تعتمد على حجز AI.

### P3-ADM-01 (جزئي)
- مكتمل: الخطط والحدود والاستهلاك وتغيير الخطة/الحالة/المقاعد وتصفير/تحويل الرصيد وledger.
- متبقٍ: إدارة المستخدمين والأدوار من `/admin`، أكواد التفعيل، الدفع اليدوي، impersonation
  مع audit، feature flags، تقارير الإيرادات.

### P3-ATL-01 / P3-SCI-01 / P3-GATE-01
- لم تبدأ بعد.

## 7. حدود معروفة

- Workers Free: 10ms CPU/طلب، 100k طلب/يوم، 50 subrequest → المعالجة الثقيلة في المتصفح.
- Neon Free: عند نفاد CU-hours/الشبكة يتوقف الاتصال (SQLSTATE 53000 / HTTP 402)؛ البيانات محفوظة.
- Object storage: bucket خاص؛ روابط التنزيل عبر API مع cache خاص immutable وETag/304.
- Neon Auth في التطوير يستخدم SMTP مشتركاً؛ الإنتاج يحتاج SMTP مخصصاً.
- لا أسرار في الريبو: `.env`, `.env.local`, `.dev.vars` gitignored.
- حصة AI: اليوم UTC؛ 3000/منصة، 300/مؤسسة، 60/مستخدم افتراضياً. الحجز ينتهي بعد 900 ثانية؛ لا cron تنظيف. `PLATFORM_ADMIN_EMAILS=yk445kauod@gmail.com` في Worker الإنتاج.
- CodeCraft: القائمة 200 لكن الإكمال 402؛ لا يصلح للإنتاج. Pollinations المجاني بمفتاح: رد واحد/45 ثانية/IP (مرصود).

## 8. أسئلة/قرارات معلّقة

1. **`worker/`**: أرشفة أم حذف بعد إثبات عدم الاستخدام؟ (يحتاج موافقتك)
2. **SMTP للإنتاج**: Brevo/Resend free tier أم مزود آخر؟ (المرحلة 2)
3. **حدود أقل من 18**: مراجعة قانونية + موافقة ولي أمر قبل الإطلاق.
4. **Live UI**: منفذ read-only عبر Realtime؛ لا حضور/مؤشرات/طلاب مجهولون بعد.
5. **Billing و/admin**: الخطط والأرصدة وأكواد التفعيل والدفع اليدوي والمفاتيح والتقارير والمعاينة مكتملة (P3-ADM-01a/b).

## 9. الخطوة التالية

المرحلة 3: P3-BIL-01/02 وP3-ADM-01a/b مكتملة، وP3-ATL-01/P3-SCI-01 منفذتان مع حدود اختبار موثقة.
التالي: نشر PR #58 بعد المراجعة، ثم إغلاق G-08 (جهاز/قلم فعلي) وG-09 (مراجعة قانونية/موافقة ولي أمر).
لا تُعلن «جاهز للإنتاج» قبل إغلاقهما.

## 10. جلسة 2026-12-06 — الهوية، التسويق، التحقق، وتحديث APK

### ما تغير
- **الصفحة الرئيسية**: أُعيد تصميمها بالكامل بهوية navy/cyan من `brand-assets/BRAND.md`، مع
  mockup سبورة حقيقية (دورة الماء) بدلاً من بطاقات gradient عامة. النصوص مكتوبة بمبدأ
  الوضوح أولاً: فعل + نتيجة، بلا مبالغة أو جُمل تحميس. الأقسام: hero، منتج، كيف يعمل،
  لمن، أسعار، أسئلة، CTA. الصور: `docs/evidence/landing-2026-12-06/landing-desktop.png`
  و`landing-mobile.png`.
- **الصفحات القانونية**: أُعيدت كتابة `/privacy` و`/terms` و`/guardian-consent` كسياسات
  تشغيلية كاملة (بيانات، أغراض، أساس قانوني، أطفال، مزودون، نقل، احتفاظ، حقوق، قانون
  مصري، مسؤولية). أُزيلت عبارة «مسودة» من العنوان، وبقيت ملاحظة تشغيلية صريحة أن
  المراجعة القانونية قبل الإطلاق التجاري مطلوبة. لا يُدّعى الامتثال القانوني.
- **الهوية داخل التطبيق**: `Brand` في `Shell.tsx` يستخدم `/smartboard-logo.png` بدلاً
  من مربع «S» متدرج. الشعار نفسه ما زال PNG بحجم 1.9 MB؛ يحتاج نسخة 96/192px.
- **شخصية المدرس الافتراضية**: `shared/ai/prompt.ts` يمنع المدح المجاني و«يا أبطال» و
  «رحلة ممتعة»، ويطلب جملة تحمل معلومة، وعدم تكرار العنوان أو شرح الرسم حرفياً.
- **راوتر المزودين**: `OPENROUTER_MODEL` أُضيف إلى `Env`؛ محول Anthropic يقرأ رد
  OpenAI-compatible أيضاً؛ `compact` mode يقلل حجم الدرس؛ keyless timeout 90s وFree.ai
  محاولتان. الاختبارات: 177/177 ناجحة.
- **التحقق من البريد**: بعد التسجيل، إن كان `emailVerified:false` يُرسل
  `email-otp/send-verification-otp` ثم ينتقل إلى `/verify?email=…`؛ الدخول غير الموثق
  ينتقل لنفس الصفحة؛ خطأ OTP له رسالة مستقلة. الدليل:
  - signup API 200 و`emailVerified:false` (حساب اختبار `sb-verify-…@example.com`).
  - `POST /email-otp/send-verification-otp` → 200 `{"success":true}`.
  - `POST /email-otp/verify-email` برمز خاطئ → 400 `{"code":"INVALID_OTP"}`.
  - Playwright: التسجيل من `/signup` انتهى إلى `/verify?email=…` وظهر حقل الرمز.
  - **SMTP مُثبت (2026-12-06):** المزود المشترك `auth@mail.myneon.app` وصل فعلاً إلى صندوق
    بريد حقيقي (mail.tm). بعد تفعيل `sendVerificationEmailOnSignUp=true` أرسل التسجيل الرمز
    تلقائياً دون نداء يدوي، ثم `verify-email` أعاد `200` و`emailVerified:true`.
  - **حد الإنتاج:** المزود المشترك مخصص للتطوير حسب توثيق Neon؛ يلزم SMTP مخصص (Brevo/Resend…)
    قبل الإنتاج. لم يُضبط لعدم وجود بيانات اعتماد. حدود الإرسال غير معلنة.
- **APK/المحتوى**: `src-tauri/tauri.android.conf.json` يجعل نافذة Android تحمّل
  `https://smartboard-eg.pages.dev`، فيتحدث المحتوى من الويب دون بناء APK جديد. هذا
  يسري على APK المبني بهذا الإعداد فقط؛ APK 1.0.1 المثبت حالياً يحتاج تثبيت نسخة
  واحدة جديدة. تحديث الـshell الأصلي (أيقونة/إذن/كود Rust) ما زال يحتاج APK جديداً.
  لم يُبنَ APK جديد ولم يُختبر على جهاز في هذه الجلسة.

### الأدلة
- `pnpm typecheck` ناجح، `pnpm test` 177/177، `pnpm build` ناجح (29s، تحذير chunks >900k).
- صور الواجهة في `docs/evidence/landing-2026-12-06/`.
- `git diff --stat` يوضح الملفات المتغيرة.

### حدود/معلّق
- شروط Workers AI/OpenRouter/Pollinations/keyless لم تُراجع قانونياً بعد (ADR-079).
- SMTP المشترك يعمل ومُثبت، لكنه تطويري؛ SMTP الإنتاج المخصص غير مضبوط لعدم وجود بيانات اعتماد.
- APK: بناء/تثبيت/فتح على Samsung M11 غير مختبر (P1-APK-02).
- الشعار 1.9 MB؛ يحتاج ضغطاً قبل الإنتاج.
- المراجعة القانونية للسياسات وموافقة ولي الأمر ما زالت بند G-09 مفتوحاً.

## 11. جلسة 2026-12-07 — رحلة المنتج: العرض، المرشد، الطالب، والفصل المباشر

### ما تغير
- **Landing (`src/app/pages/Landing.tsx`)**: أُضيف `DemoTheater` بأربعة مشاهد من لقطات
  المنتج الحقيقية (`public/demo/*.png`)، تشغيل تلقائي كل 8 ثوانٍ، تنقّل، وكتم/تشغيل
  سرد عربي عبر `speechSynthesis` في المتصفح. أُضيفت حركات `demo-scene`/`float-slow`/
  `pulse-ring` مع احترام `prefers-reduced-motion`.
- **المرشد (`src/app/pages/Onboarding.tsx` + `/app/onboarding`)**: ثلاثة أدوار
  (مدرّس/سنتر/طالب)، مادة وصفوف وهدف، إنشاء مشروع وسبورة ترحيب للمدرّس/السنتر،
  دليل من ثلاث خطوات، وتخزين محلي لإكمال المرشد. بطاقة «ابدأ المرشد» على المشاريع.
- **سبورة الطالب (`src/app/pages/Study.tsx` + `/app/study`)**: سبورة محلية للطالب مع
  الوكيل وPDF Lab؛ تسمح بطلب «ذاكر لي درس…» أو رفع PDF وإضافة صفحة للسبورة والكتابة فوقها.
- **الفصل المباشر**: `live_events` (migration `0012`) + API:
  `GET/POST /api/orgs/:orgId/boards/:boardId/live/events` و`PATCH .../:eventId`.
  واجهة `LiveInteractions`: رفع يد، سؤال كتابي، سؤال صوتي (Web Speech)، وصندوق إشارات
  للمدرس مع «تم/إعادة فتح». العرض المباشر read-only، والإشارات تُخزَّن في Postgres.
- **ترويسة الدرس**: خيارات في AgentPanel لعنوان الدرس والتاريخ والمدة؛ تُطبق كأوامر
  `board.title` + `write` قبل توليد الدرس.
- **PDF Lab**: زر «أضف الصفحة للسبورة واكتب فوقها» يحوّل الصفحة الحالية إلى PNG ويضيفها
  كعنصر صورة، فيكتب المدرس فوقها بالقلم. التنقل بين الصفحات يظل في PDF Lab.
- **المؤسس**: `/admin` يعيد إلى `/app/admin`، ومنصة `platformAdmin` بلا مشاريع تُحوَّل
  تلقائياً إلى `/app/admin` بعد الدخول. جلسة المؤسس اختُبرت: `after-login /app/admin`.

### الأدلة
- `corepack pnpm typecheck` ناجح، `corepack pnpm lint` ناجح، `corepack pnpm test` **194/194**.
- `corepack pnpm build` ناجح؛ E2E: **20 passed / 10 skipped**، ومنها
  `tests/e2e/landing-demo.spec.ts` (1/1).
- اختبار API فعلي على Worker المنشور:
  `project=201 board=201 share=201 event=201 eventKind=question list=200 listCount=1 resolve=200`.
- اختبار واجهة Live: الطالب أرسل «ممكن توضيح مرحلة التكاثف؟» → ظهر في صندوق المدرس.
- `readOnly` في Live: `undoButtons=0`, `toolbar=0`, `saveText=0`.
- صور: `docs/evidence/journey-2026-12-07/` (onboarding, landing hero/demo/mobile,
  live student/teacher inbox, founder admin).
- Worker منشور: `smartboard-ai-api` version `447cbf3e-29b0-46bb-8d07-8425e58fceda` (النشر الأول `45ea4c28-c623-4806-adc9-c556b7ae0535`).
- Pages منشور: `https://36ae2bd4.smartboard-eg.pages.dev` و`https://smartboard-eg.pages.dev` (200) مع `/demo/lesson.png`؛ ومعاينة الفرع `https://journey-onboarding-live.smartboard-eg.pages.dev`.
- **ملاحظة CI:** فحص GitHub المسمى `Cloudflare Pages: smartboard-eg` أبلغ `failure` رغم أن لوحة Cloudflare تسجل النشر `success` (deployment `1b236663`)، و`wrangler pages deploy --branch main` نجح يدوياً. تحقق `verify` على GitHub نجح. هذه إشارة تكامل GitHub/Cloudflare تحتاج متابعة، وليست فشل بناء.
- `pnpm test:isolation` ناجح: `ISOLATION PASS` (RLS على الجداول الجديدة/القديمة).
- `pnpm check:secrets` ناجح: 484 ملفاً، لا مفاتيح ولا env متعقّب.

### حدود معروفة
- **الـdemo بلا سرد صوتي** بقرار المالك: العرض بصري ونصي فقط، ولا يشغّل `speechSynthesis`
  ولا TTS خادماً.
- **Live** polling كل 4 ثوانٍ، وليس WebSocket؛ لا presence/مؤشرات/زوار مجهولون. الطالب
  يحتاج حساباً مسجلاً ورابط مشاركة صالحاً. لا رد من المدرس داخل الواجهة، فقط «تم».
- **المرشد** يخزّن الملف الشخصي في localStorage فقط، ولا يحدّث اسم/نوع المؤسسة في DB.
- **سبورة الطالب** محلية في localStorage ولا تُزامن سحابياً؛ الوكيل يعمل لكن الحفظ
  السحابي للطالب يحتاج مشروعاً/سبورة من المدرس أو تصميم مساحة طالب في DB.
- **PDF**: تحويل الصفحة إلى PNG يضخّم حجم `BoardDoc` ويستهلك حصة التخزين المحلي؛
  لا تعليقات PDF كطبقة أصلية ولا OCR تلقائي لكل الصفحات.
- **البحث** ما زال Wikipedia API فقط؛ البحث الأوسع يحتاج موافقة/مزوداً.
- **الدور في التسجيل**: التسجيل ينشئ مالكاً افتراضياً؛ اختيار «طالب» في المرشد لا
  يغيّر دور العضوية في الخادم. دعوة الطالب من المدرس هي المسار الآمن حالياً.

## جلسة 2026-12-07 — OTP UX + عودة التحقق + إيقاف TTS + تعارض IDs

### ما تغيّر
- `/verify` أعيد بناؤه كصفحة تحقق مركّزة: ست خانات OTP، لصق وتوزيع تلقائي،
  انتقال تلقائي عند اكتمال 6 أرقام، عدّاد إعادة إرسال 30 ثانية، تعديل البريد،
  مساعدة «لم يصلك الرمز؟»، وشريط خطوات على سطح المكتب. المكوّن منفصل في
  `src/app/components/OtpInput.tsx`.
- استخراج OTP: يدعم `?otp=` / `?code=` / `?token=` من رابط التحقق، ويزيل الرمز من
  URL بعد قراءته. زر «لصق من الحافظة» يقرأ الرمز عند طلب المستخدم، وقراءة تلقائية
  عند وجود إذن `clipboard-read` مسبق فقط. لا يُرسل الرمز تلقائياً من الحافظة.
- حركة: دخول البطاقة، دخول اللوحة الجانبية، pop لكل خانة، shake عند الخطأ،
  واحترام `prefers-reduced-motion`.
- تسجيل الدخول: `signIn` يقرأ الجلسة بعد الدخول ويدعم `emailVerified` و
  `email_verified`، فلا يختفي مسار التحقق إذا لم يُرجع رد تسجيل الدخول الحقل.
  أضيف E2E يحاكي Neon Auth ويؤكد الانتقال إلى `/verify`.
- TTS: أزيل استدعاء `texttospeechh.com` من `src/ai/speech.ts` ومن AgentPanel.
  `POST /api/orgs/:orgId/tts` يعيد **410 tts_disabled** ولا ينادي أي مزود.
  الصوت الآن Web Speech فقط، مع تفضيل صوت عربي غير ذكوري (rate 0.94، pitch 1.02).
- تعارض IDs: `opsToCommands` يقبل `idPrefix`، وترويسة الوكيل تستخدم `header-*`
  بينما الدرس يستخدم `ai-*`. هذا يمنع `duplicate element id: ai-1-1-text` عند
  تطبيق الترويسة والدرس على نفس السبورة، خاصة في وضع المستند.

### الأدلة
- `corepack pnpm typecheck` → exit 0.
- `corepack pnpm lint` → exit 0 (تحذير قديم واحد في `BoardEditor.tsx` فقط).
- `corepack pnpm test` → **212/212** (37 ملفاً).
- E2E OTP: 7/7 ناجحة (صفحة التحقق، اللصق، الإرسال التلقائي، الحافظة، تعديل البريد،
  رابط OTP، ودخول حساب غير مُتحقق).
- `tests/unit/document.test.ts` يثبت أن ترويسة + درساً على نفس الأساس ينتجان عنصرين
  بمعرّفين مختلفين.
- `tests/unit/api-rbac.test.ts` يثبت أن مسار TTS القديم يعيد 410 ولا يستدعي الشبكة.

### حدود معروفة
- استخراج OTP التلقائي من الحافظة يعتمد على إذن المتصفح؛ إن لم يكن ممنوحاً يبقى
  زر اللصق والكتابة اليدوية.
- Web Speech يعتمد على أصوات الجهاز؛ قد تختلف الجودة بين أندرويد/iOS/سطح المكتب.
  لا يوجد مزود TTS سحابي بديل في هذه المرحلة.
- إصلاح IDs يغطي تعارض الترويسة/الدرس. أي مسار آخر يولّد IDs ثابتة يجب أن يمر
  عبر `idPrefix` أو `idFor` مع أساس محدّث.
- لم يُختبر تسجيل الدخول بحساب Neon حقيقي في هذه الجلسة؛ E2E يحاكي ردود Auth.


## Phase 2 remaining (not blocked by code)

- **P2-RTR-04:** benchmark has one provider and one sample. Needs more Arabic lessons and human
  review before the ranking is final.
- **P2-RTR-05:** provider terms, commercial use, under-18 use, and training-data policies still
  need an owner/legal review. Production approval is governed by `AI_APPROVED_PROVIDERS`.
- **P2-AGT-03:** real-provider streaming has not been tested end to end from an authenticated
  production account. Mock streaming, stop/continue, and rollback are covered.
- **P2-AUD-02:** Whisper route is tested; a live microphone test is still missing because Workers
  AI neurons are exhausted for the current UTC day.
- **P2-VIS-05, P2-LRN-01, P2-COL-01, P2-EXP-01:** not implemented in this session.
- **Launch gate G-08/G-09:** physical pen/device and human legal review remain open.


**Phase 2 — P2-EXP-01 (SVG part):** added a pure SVG exporter (`src/board/exportSvg.ts`) and wired
«SVG» into the board toolbar and the slide bar. It renders strokes, text with RTL/wrapping,
shapes, arrows, sticky notes, tool/interactive cards, and https/data images; `javascript:` image
URLs fall back to a placeholder. `tests/unit/svg-export.test.ts` covers every element type and
escaping; `tests/e2e/slides-export.spec.ts` downloads a real `.svg` and checks its contents.
**Remaining:** a dedicated full-screen presentation mode is still not implemented.


**Phase 2 — P2-LRN-01 (diagnose + local progress):** added the `diagnose` lesson mode end to end:
the shared prompt enforces a 6–8 step diagnose → gap → mini-explain → guided practice →
independent practice → summary cycle, the API accepts `mode: "diagnose"`, and the agent panel
exposes a «تشخيص» card. Lesson progress is saved after every streamed step in
`localStorage` (`tab_lesson_progress_v1`); an incomplete lesson shows a resume banner with
«أكمل» (calls the existing `continue` mode) and «تجاهل». Completed lessons are not offered as
resumable. Unit tests cover the prompt and the progress store.
**Remaining:** progress is local to the browser and keyed by board title; cross-device sync and a
stable board id are still open.


**Phase 2 — P2-EXP-01 (presentation mode):** added a full-screen presentation state to
`BoardEditor`. It hides the header, toolbars, and slide bar with a CSS `data-presenting` rule,
expands the canvas to `inset: 0`, requests the Fullscreen API (CSS fallback when denied), and
shows a floating RTL control bar with previous/next/exit. Arrow keys and Escape are handled.
`tests/e2e/presentation.spec.ts` enters and exits the mode and checks the counter.
