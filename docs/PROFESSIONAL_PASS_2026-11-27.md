# Professional pass — 2026-11-27

This pass was driven by four read-only subagent audits (mobile/APK, AI/voice/PDF, backend/security, Atlas/Science/Live) and then implemented as small, tested changes. The product is **not** declared production-ready by this document; the remaining blockers are listed at the end.

## What was actually broken (audit evidence)

| Area | Finding | Severity |
|---|---|---|
| Mobile board | The first two-finger pinch painted a 41–51 point stroke instead of zooming (3/3 CDP runs). | P0 |
| Mobile board | `المزيد` was partly/fully off-screen at 360 and 320 px; logged-in 11-button bar overflowed at 390 px. | P0 |
| Mobile board | Fit-to-page on a 390×844 phone produced 0.224 scale → 24 px lesson text rendered at 4–6 px. | P0 |
| Mobile board | Sticky/text editors rendered at 120×44 with 4.5–5.8 px font. | P0 |
| Mobile board | Agent step focus centred inside the full canvas, behind the 62dvh sheet. | P0 |
| Mobile board | Every first stroke / rotation / keyboard resize re-ran `fitInitial`, throwing away zoom and pan. | P1 |
| Mobile board | E2E used `toBeVisible()` (viewport-blind) and `page.mouse` for touch; it could not fail on any of the above. | P0 |
| Science | Periodic table rendered all 118 elements in atomic-number order in an 18-column grid; He was at column 2, O at column 8. The correct `data/periodic.ts` dataset was unused. | High |
| Science | A new WebGL viewer was created for every molecule switch (context leak). | Medium |
| Live | No reconnect/token refresh; “إعادة الاتصال…” was cosmetic. | High |
| PWA | Precache included 6.5 MB of unused promo assets and `cache.addAll` failed atomically on one flaky request. | High |
| AI | Provider `fetch` had no timeout; a stalled upstream could hold the Worker until wall clock. | High |
| AI | Failed generations kept the credit and consumed the daily quota. | High |
| AI | Client-supplied “sources” were interpolated into the **system** prompt; URL scheme was not restricted to http(s). | High |
| AI privacy | Keyless/free providers all declared `contextPolicy: 'full'`, so board summary and PDF text were sent to them. | High |
| AI | Search was manual and Wikipedia-only; no automatic source lookup on lesson generation. | Medium |
| PDF | OCR recognized the display-resolution canvas (often ~1×), not an upscaled render. | Medium |
| Security | Any student could overwrite any board in the org; `getBoard` had no per-resource check. | High |
| Security | A JWT with `email_verified: false` still received full access. | High |
| Security | Seat limit was read-then-insert (TOCTOU). | Medium |
| Security | Admin provider `baseUrl` accepted private/localhost URLs (SSRF). | Medium |

## What changed

### Mobile / board
- Pinch start cancels the active draft and clears eraser state; non-primary pointer events and events during pinch are ignored.
- Pinch scale is clamped to `0.15..3`; stage position is clamped so at least 25% of the board stays visible; two-finger pan uses the moving centroid.
- Initial fit runs **once** after the real measured size. On resize, the board point at the viewport centre is preserved instead of re-fitting.
- Phone initial fit uses the content **width** (min 0.45) rather than shrinking the whole 16:9 page; text stays readable.
- Agent step focus accepts a bottom inset equal to the mobile sheet height.
- Sticky/text editors are at least 160×96 with a 14–20 px font.
- Bottom bar is a 5-column grid (no horizontal scroll, no off-screen tools); desktop toolbar wraps at landscape widths.
- Mobile zoom percentage is exposed as `نسبة التكبير (هاتف)`.

### Science / Atlas / Live / PWA
- Science table now renders `data/periodic.ts` with explicit `grid-row`/`grid-column` (He = 1/18, O = 2/16, lanthanides row 9, actinides row 10).
- One 3Dmol viewer is created per page; molecule switches call `removeAllModels()`/`addModel()`.
- Atlas map is created once, `flyTo`s on region changes, clears transient tile errors after `idle`, and has a 12 s load timeout.
- Live reconnects with exponential backoff (1–30 s, 5 attempts) and re-seals the query; status becomes `stale` while reconnecting.
- Service worker precaches only `/`, `/index.html`, the logo and hashed assets, each independently, and bumps cache to `v7`.

### AI / PDF
- `providerFetch` aborts after 20 s and maps the abort to a retryable `timeout` error.
- Failure paths call `releaseAiQuota` and refund the credit; success still calls `finishAiQuota`.
- Client sources are rendered only in the **user** message, after the untrusted-data fence; titles are stripped of newlines and URLs must be `http(s)`.
- Keyless/free providers (OVH, BlockRun, Free.ai, Kilo, OpenRouter, Pollinations) are `prompt-only`.
- Lesson requests auto-fetch Wikipedia sources when the client sends none (failures are non-fatal).
- PDF OCR renders the page at `max(2, 1600/width)` into an offscreen canvas before Tesseract.

### Security
- `requireAuth` rejects `email_verified: false` on everything except `/api/me`.
- Students can only PATCH their own boards; they can read their own boards or boards created by a non-student (teacher/admin/owner).
- `addMember` takes `maxSeats` and performs the count under a per-org advisory lock.
- Provider `baseUrl` rejects localhost, `.local`, loopback/private/link-local IPv4, and `::1`.
- AI rate-limit buckets are keyed by user id (not only shared Cloudflare egress IP).

## Verification (exact commands and results)

```text
npx eslint .                         → 0 errors
npx tsc -p tsconfig.app.json          → pass
npx tsc -p tsconfig.api.json          → pass
npx tsc -p tsconfig.legacy.json       → pass
npx tsc -p worker/tsconfig.json       → pass
npx vitest run                        → 25 files, 161/161 tests pass
npx vite build                        → pass
npx playwright test                   → 18 passed, 8 skipped (auth/env), 0 failed
npx playwright test mobile-board responsive → 10/10 pass
node scripts/check-secrets.mjs        → 411 tracked files, no keys
```

The 8 skipped E2E tests require `E2E_EMAIL`/`E2E_PASSWORD` or a configured database/storage; they were not run in this session.

## Remaining blockers (not fixed here)

1. **Under-18 / parental consent** is now persisted in `user_consents` and enforced by `ConsentGate`, but the guardian's identity is still self-declared. Legal review and verification remain required; G-09 stays open.
2. **Impersonation** exists only as an audit enum; there is no endpoint/UI.
3. **RLS isolation is now proven against the real branch** (`ISOLATION PASS`, including `board_shares` and `user_consents`). CI still needs a `DATABASE_URL` secret to run it instead of skipping.
4. **TTS now goes through the Worker** (`POST /api/orgs/:orgId/tts`, 20/min, ≤800 chars), and signed-in clients use it. The upstream is still an unofficial keyless endpoint with no SLA; guests fall back to Web Speech.
5. **STT is browser-only.** No Whisper/Workers AI transcription exists.
6. **Provider live behavior** (429/5xx/timeout) and real Arabic TTS/OCR quality were not exercised against external services.
7. **Atlas tiles and 3Dmol rendering** were not visually verified in an authenticated E2E run this session.
8. **APK was not rebuilt** with this bundle; the published `android-v1.0.0` APK still contains the previous web build.
9. **Rate limiting remains per-isolate** (now keyed by user for AI); shared KV/DO counters are not implemented.
10. **Atlas/Science authenticated E2E** and storage E2E were skipped without credentials.
