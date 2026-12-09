# PLAN — TAB

## Commercial polish: navigation, organisation editing, runtime auth config (2026-11-27)

- [x] **SHELL-NAV-03** Replace the fourteen-item desktop row with six primary destinations and
  a «المزيد» disclosure; use the mobile bar at 1024 px.
  - Evidence: `src/app/components/Shell.tsx`, Playwright overflow checks at 390/1024/1280/1440.
  - Acceptance: no horizontal overflow; Atlas/Science/Study/Pricing/admin stay reachable;
    the disclosure is keyboard operable and closes after navigation.
- [x] **ORG-EDIT-01** Let owners rename a workspace and change its kind from Settings.
  - Evidence: `db/repo.ts#updateOrg`, `api/index.ts` (`PATCH /api/orgs/:orgId`, `org.manage`),
    `Settings.tsx`, `tests/integration/isolation.ts`.
  - Acceptance: owner succeeds; non-owner gets 403; `platform` cannot be set via API; change
    survives reload.
- [x] **ONBOARD-SHARED-01** Map «حساب مشترك» to a shared workspace and keep onboarding
  resilient to an older API.
  - Evidence: `Onboarding.tsx` (`WORKSPACE_KIND`, `PROFILE_ROLE`, guarded writes).
  - Acceptance: profile role is `teacher`, workspace kind becomes `shared`, Settings shows
    «حساب مشترك»; a failed PATCH does not block the guide step.
- [x] **AUTH-CONFIG-02** Serve runtime auth configuration and stop hard-coding the email gate.
  - Evidence: `GET /api/config`, `src/app/auth.tsx`, `RequireAuth` in `Shell.tsx`,
    `tests/unit/api-permissions.test.ts`, `tests/e2e/auth-verify.spec.ts`.
  - Acceptance: `/api/config` is public; `verificationRequired` controls both sign-in and
    `/app`; production/staging stay at `0` until email delivery is proven.
- [x] **DESIGN-CONTRAST-01** Finish the warm neutral remap and check secondary text contrast.
  - Evidence: `src/app/styles.css` (`slate-500` = `#75685A`), landing/settings/legal/admin
    text classes, screenshots.
  - Acceptance: paper secondary text reaches AA; dark surfaces use `slate-400`; no icon
    library drift.
- [x] **VERIFY-3.17** Run the gate and record exact counts.
  - Evidence: `pnpm typecheck`, `pnpm lint` (0 errors), `pnpm test` (229), `pnpm build`,
    `pnpm e2e` (39 passed / 11 skipped), `pnpm test:isolation` (`ISOLATION PASS`),
    disposable account-deletion E2E against local API + Neon.
- [ ] **LAUNCH-GATE-01** Still not satisfied: real email delivery/allowlist, staging/production
  DB separation, tested restore, live provider keys and human legal review. See `STATE.md`.


## Launch polish: clean paths, onboarding, recovery, mobile and social (2026-11-27)

- [x] **SHELL-ROUTE-01** Replace hash routing with clean `BrowserRouter` paths while keeping
  every legacy `#/...` link working through a startup + `hashchange` + `popstate` bridge.
  - Evidence: `modern.tsx`, `src/app/App.tsx`, `tests/e2e/auth-verify-email.spec.ts`,
    `legacy-primary.spec.ts`.
  - Acceptance: `/login`, `/app/projects`, `/admin`, `/studio` are direct URLs;
    `/modern.html#/verify?...` and `/#/studio` still reach the same screens.
- [x] **ONBOARD-PERSIST-01** Persist the smart onboarding profile per organisation.
  - Evidence: `shared/onboarding/model.ts`, `db/schema.ts` (`org_profiles`, `org_classes`,
    `org_subjects`), `db/repo.ts` (`saveOrgOnboarding`, `getOrgOnboarding`),
    `api/index.ts` (`GET/PUT /api/orgs/:orgId/onboarding`), `Onboarding.tsx`, `Settings.tsx`,
    `tests/unit/onboarding.test.ts`, `tests/integration/isolation.ts`.
  - Acceptance: reloading onboarding restores role/subject/grades/goal; repeated saves are
    idempotent; another org cannot read the profile; RLS rejects writes from another org.
- [x] **AUTH-RESET-01** Add forgot/reset password with Neon Auth, generic request response and
  password confirmation validation.
  - Evidence: `src/app/auth.tsx` (`requestPasswordReset`, `resetPassword`),
    `src/app/pages/PasswordReset.tsx`, `src/app/pages/Auth.tsx` (login link),
    `tests/e2e/password-reset.spec.ts` (3 passing).
  - Acceptance: request posts email + redirect; unknown emails get the same success copy;
    reset rejects mismatch/short passwords; invalid/missing token has a recovery path.
- [x] **MOBILE-NAV-02** Expose Studio in the phone bottom bar and keep the More sheet for
  knowledge/settings/account.
  - Evidence: `src/app/components/Shell.tsx`, E2E `responsive.spec.ts` and
    `legacy-primary.spec.ts` at 390 px.
  - Acceptance: Projects, Studio, Library, Files and More are reachable one-handed; no
    horizontal overflow.
- [x] **SOCIAL-OG-01** Add a 1200×630 social card and Open Graph/Twitter/canonical metadata.
  - Evidence: `public/og-tab.png`, `index.html`.
- [x] **LANDING-OVERFLOW-01** Remove the 4 px horizontal overflow caused by decorative hero
  glows at 390 px.
  - Evidence: `src/app/pages/Landing.tsx`, `docs/evidence/2026-11-27/landing-mobile.png`.
- [x] **VERIFY-3.16** Run the local gate and record exact counts.
  - Evidence: `pnpm lint`, `pnpm typecheck`, `pnpm test` (227), `pnpm build`,
    `pnpm e2e` (39 passed / 11 skipped), `pnpm test:isolation` (`ISOLATION PASS`).
- [ ] **AUTH-RESET-02** Owner must allow the production `/reset-password` origin in Neon Auth
  and send a real reset email; email delivery is **untested** here.
- [ ] **LAUNCH-GATE-01** Commercial launch gate is **not** satisfied yet: live AI/TTS calls
  need provider keys, staging/production DB separation and a tested restore need owner
  action, and privacy/guardian documents still need human legal review. See `STATE.md`.

## Product shell unification and design refresh (2026-11-27)

- [x] **SHELL-ENTRY-01** The account product is the primary entry at `/`: landing, login,
  signup, OTP verification, smart onboarding, organisation settings, library, files, knowledge,
  pricing, legal and `/admin`.
  - Evidence: `index.html` loads `modern.tsx`; `src/app/App.tsx`; E2E `legacy-primary.spec.ts`
    checks the landing headline and studio link.
  - Acceptance: `/` is the account shell; the original engine is not required to sign up.
- [x] **SHELL-STUDIO-01** Keep the original agent/board unchanged and expose it at `/studio`
  (guest) and `/app/studio` (signed in) through a same-origin iframe.
  - Evidence: `src/app/pages/StudioPage.tsx`, `legacy.html?studio=1`, `App.tsx` initial view,
    E2E `legacy-primary.spec.ts` and `legacy-cloud.spec.ts`.
  - Acceptance: the original React Flow board renders; cloud/account buttons work; the iframe
    shares the Neon session; no rewrite of the board engine.
- [x] **SHELL-FLOW-01** New accounts go to `/app/onboarding`; onboarding ends at
  `/app/studio`; returning users land on `/app/projects`; safe `return` still wins.
  - Evidence: `src/app/pages/Auth.tsx`, `src/app/pages/Onboarding.tsx`,
    `src/app/pages/Projects.tsx`.
  - Acceptance: signup → verify → onboarding → studio; login → projects; cloud return →
    studio.
- [x] **DESIGN-TOKENS-01** Replace the navy/cyan/emerald mix with the warm paper, teal and
  saffron system in app CSS, brand tokens and documentation.
  - Evidence: `src/app/styles.css`, `brand-assets/design-tokens.css/json`,
    `docs/DESIGN_SYSTEM.md`.
  - Acceptance: landing, auth, shell and admin inherit the new palette without broken contrast.
- [x] **ICONS-LUCIDE-01** Replace Material Symbols in the original chrome with the Lucide
  compatibility component and map every used name.
  - Evidence: `components/Icon.tsx`, `components/TopBar.tsx`, `components/BottomToolbar.tsx`,
    all `components/*.tsx` that previously used Material spans.
  - Acceptance: no `material-symbols` class remains in `components/` or `App.tsx`; toolbar
    icons are distinct; icon-only buttons keep Arabic labels.
- [x] **AUTH-DESIGN-01** Rebuild the login/signup shell as a two-panel warm surface with the
  brand story and a focused form.
  - Evidence: `src/app/pages/Auth.tsx` (`AuthAside`, `AuthShell`).
  - Acceptance: no horizontal overflow at 390px; desktop shows the brand panel; form controls
    remain keyboard accessible.
- [x] **STUDIO-MOBILE-01** Make the original studio top bar usable at 390px and keep the
  board full-height.
  - Evidence: `components/TopBar.tsx` responsive classes; Playwright mobile screenshot.
  - Acceptance: header fits, no page overflow, cloud/account/export remain reachable.
- [x] **VERIFY-SHELL-01** Run the full local gate and record evidence.
  - Evidence: `pnpm typecheck`, `pnpm lint`, `pnpm test` (219), `pnpm build`,
    `PLAYWRIGHT_EXECUTABLE_PATH=/usr/bin/chromium pnpm e2e` (36 passed / 11 skipped).
- [ ] **LAUNCH-GATE-01** Commercial launch gate is **not** satisfied yet: live AI/TTS calls
  need provider keys, staging/production DB separation and a tested restore need owner
  action, and privacy/guardian documents still need human legal review. See `STATE.md`.

## Agent productization on the original engine (2026-12-27) — Phase 2 slice

- [x] **AGENT-NATIVE-01** The original engine's AI sheet is a first-class product surface:
  streaming, stop, continue, new board, duration, audience, source chips, and account entry.
  - Evidence: `components/AISheet.tsx`, `App.tsx`, `tests/e2e/legacy-primary.spec.ts`.
  - Acceptance: controls are reachable from the sheet; stop aborts the request and keeps the
    board; new board clears the canvas; sources render as links.
- [x] **AGENT-API-01** Restore a production AI endpoint on Pages Functions: `POST /api/chat`
  and `POST /api/chat/stream` (SSE), with body caps and rate limiting.
  - Evidence: `functions/api/chat.ts`, `functions/api/chat/stream.ts`, `api/ai/legacy.ts`,
    `tests/unit/legacy-ai.test.ts`.
  - Acceptance: malformed bodies fail; provider failure falls back to a deterministic lesson;
    streaming emits deltas and ends with the same validated payload.
- [x] **AGENT-CTX-01** Send selection, board summary, PDF text/pages, duration, audience and
  search sources to the model; cite source titles/URLs in the prompt.
  - Evidence: `services/ai/assistant.ts` (`buildUserPrompt`, `buildRoutingHint`), `services/search.ts`.
  - Acceptance: `tests/ai-agent.test.ts` checks duration, audience, URL and control commands.
- [x] **AGENT-TOOLS-01** Add `newBoard` and `setTheme` to the single validated board protocol
  and handle them in `App.tsx`.
  - Evidence: `types.ts`, `services/ai/omnirouter/{providers,boardSchema}.ts`, `App.tsx`.
  - Acceptance: unknown/malformed ops are rejected; control ops are not given coordinates.
- [x] **AGENT-TOOLS-02** The agent can copy and move existing elements and open PDF Lab,
  Science Lab, and Atlas.
  - Evidence: `types.ts` (`duplicate`, `update.x/y`, `openPdf`, `openScience`, `openAtlas`),
    `services/ai/omnirouter/{providers,boardSchema}.ts`, `services/ai/assistant.ts`,
    `App.tsx`, `tests/unit/board-schema.test.ts`.
  - Acceptance: duplicate keeps the source ID until the handler clones it; panel actions
    carry no coordinates; layout does not overwrite explicit positions.
- [x] **AGENT-VOICE-01** No Web Speech API. Gemini TTS only, through `/api/tts` with the key
  in Cloudflare secrets; STT disabled until a Whisper adapter exists.
  - Evidence: `functions/api/tts.ts`, `services/tts.ts`, `src/ai/speech.ts`,
    `services/stt.ts`, `src/ai/recognition.ts`.
  - Acceptance: no `speechSynthesis`/`SpeechRecognition` calls in production paths.
- [x] **AGENT-PROVIDERS-01** Remove the direct Gemini LLM provider; production chain is
  Workers AI → OpenRouter → Pollinations; CodeCraft remains development-only.
  - Evidence: `api/ai/providers.ts`, `worker/src/{models,omni,providers}.ts`, `wrangler-api.toml`,
    `tests/unit/provider-adapters.test.ts`.
  - Acceptance: Gemini is never built even when `GEMINI_API_KEY` is set.
- [~] **AGENT-LIVE-01** Live provider calls and Gemini TTS are **not tested** in this session:
  the runtime has no `OPENROUTER_API_KEY`, `POLLINATIONS_API_KEY`, `GEMINI_API_KEY`, or
  `CLOUDFLARE_API_TOKEN`. Offline fallback is tested.
- [x] **AGENT-ACCOUNT-SYNC-01** Cloud save/open of original-engine boards into Neon.
  - Evidence: `components/CloudBoardModal.tsx`, `services/cloudBoards.ts`,
    `shared/board/model.ts` (`BoardDoc.legacy`), `tests/unit/legacy-cloud.test.ts`,
    `tests/e2e/legacy-cloud.spec.ts`.
  - Acceptance: signed-in users can save a React Flow snapshot, open it on another device,
    create a new cloud board, and see the saved state after reload. Auth still lives in the
    modern account shell; the panel links to it and returns to `/` after login.
  - Live proof (2026-11-27): verified Neon Auth user, `POST /api/consent` 201,
    `GET /api/me` 200, board create 201 and read-back `legacyNodes:1`.
  - Browser proof (2026-11-27): local preview built against the production API and real
    Neon Auth; cloud sign-in returned to the board, `Save to cloud` returned 201, the
    success notice appeared, and the saved board reopened after reload (`OPEN_OK`).
  - E2E: `tests/e2e/legacy-cloud-auth.spec.ts` (skipped when `E2E_EMAIL` is absent).

## Original engine restoration (2026-12-07)

- [x] **ENGINE-LEGACY-01** جعل المحرك الأصلي (`App.tsx` + `components/` + `services/` + React Flow)
  هو مدخل `/`، مع إبقاء التطبيق الحديث على `/modern.html#/` كأرشيف مؤقت.
  - دليل: `index.html` يشير إلى `/index-legacy.tsx`؛ `modern.html` يشير إلى `/modern.tsx`؛
    `tests/e2e/legacy-primary.spec.ts`.
  - القبول: `/` يعرض «Enter Workspace» ثم خطوات الإعداد ثم سبورة React Flow؛
    `/modern.html#/login` يظل يعمل.
- [x] **ENGINE-ICONS-01** تحميل خط Material Symbols Rounded في الصفحات الثلاث، لأن أيقونات
  المحرك الأصلي كانت تظهر كنص.
  - دليل: `<link ...Material+Symbols+Rounded...>` في `index.html` و`legacy.html` و`modern.html`.
- [ ] **ENGINE-DELETE-01** الحذف الفعلي للمحرك الحديث والوكيل (`src/board`, `src/ai`, ومسارات
  الحسابات الحديثة) **مؤجل**. السبب: هذه الملفات ما زالت تملك الحسابات و`/admin`؛ الحذف الآن
  يكسر وظائف شغالة. يحتاج قرار المالك بعد نقل الحسابات إلى المحرك الأصلي.
- [x] **ENGINE-DATA-01** ربط سبورة المحرك الأصلي بـ Neon (حفظ/فتح/تعدد سبورات) بدلاً من
  `localStorage` فقط.
  - دليل: `BoardDoc.legacy` + `components/CloudBoardModal.tsx` + `services/cloudBoards.ts`؛
    حفظ/فتح/تحديث تلقائي بعد 4 ثوانٍ، وقائمة سبورات المشروع.
  - القبول: بعد تسجيل الدخول يظهر زر «السحابة» في الشريط العلوي؛ الحفظ ينشئ مشروع
    `TAB — سبورات المحرك الأصلي` عند الحاجة، والفتح يعيد nodes/edges/settings/slides/chat.
  - **غير مختبر:** حفظ/فتح حقيقي بجلسة Neon Auth (لا توجد بيانات حساب في الجلسة)؛
    الاختبارات تغطي الواجهة غير المسجلة وذهاب/عودة snapshot.
- [x] **ENGINE-E2E-01** تشغيل `pnpm e2e` بعد إعادة توجيه الاختبارات إلى `/modern.html#/...`.
  - دليل: 33 passed / 10 skipped، ومنها `legacy-primary.spec.ts` و`offline-shell.spec.ts`.

## OTP verification UX, login guard, TTS retirement, and agent ID collision (2026-12-07)

- [x] **AUTH-OTP-02** ترقية صفحة `/verify` إلى تجربة OTP مقسّمة إلى 6 خانات مع لصق،
  انتقال تلقائي، عدّاد إعادة إرسال، وتعديل البريد قبل التحقق.
  - دليل: `src/app/components/OtpInput.tsx`، `tests/unit/otp-input.test.ts`،
    `tests/e2e/auth-verify.spec.ts` (6/6).
  - القبول: اللصق يوزّع الأرقام، Backspace ينتقل للخانة السابقة، والخطأ يهزّ الخانات.
- [x] **AUTH-OTP-03** استخراج OTP تلقائياً من رابط التحقق `?otp=` أو من الحافظة عند
  وجود إذن، مع زر لصق صريح ومسح الرمز من تاريخ المتصفح.
  - دليل: E2E «a code in the verification link…» و«clipboard button extracts…».
  - القبول: الرمز من الرابط يُملأ ويُزال من URL؛ زر الحافظة يملأ 6 خانات دون إرسال تلقائي.
- [x] **AUTH-LOGIN-01** تأكيد أن تسجيل الدخول لحساب غير مُتحقق ينتهي على `/verify`،
  مع دعم `emailVerified` و`email_verified` وقراءة الجلسة كبديل.
  - دليل: E2E «unverified login lands on the verification page» (محاكاة Neon Auth).
  - القبول: لا يختفي التحقق عند تسجيل الدخول، ولا يُوجّه الحساب غير المُتحقق إلى `/app`.
- [x] **TTS-02** تعطيل مزوّد `texttospeechh` نهائياً في الإنتاج والاكتفاء بصوت المتصفح،
  مع اختيار صوت عربي غير ذكوري وتعديل النبرة.
  - دليل: `src/ai/speech.ts` بلا مزود بعيد، `POST /api/orgs/:orgId/tts` → 410،
    `tests/unit/speech.test.ts` و`tests/unit/api-rbac.test.ts`.
  - القبول: لا طلب شبكة لـ TTS من المتصفح، والنطق يظل يعمل عبر Web Speech.
- [x] **AGENT-ID-01** منع `duplicate element id: ai-1-1-text` عند تشغيل الوكيل مع ترويسة
  السبورة/وضع المستند عبر بادئة ID مستقلة للترويسة.
  - دليل: `shared/ai/protocol.ts` (`idPrefix`)، `src/ai/AgentPanel.tsx`،
    `tests/unit/document.test.ts` (تطبيق الترويسة + الدرس على نفس الأساس).
  - القبول: IDs الترويسة والدرس لا تتقاطع، وتطبيق الأمرين معاً ينتج عنصرين.

## TAB board modes, inline simulations, export, and auth (2026-12-07)

- [x] **TAB-BRAND-01** الاسم الظاهر للمنتج TAB مع الحفاظ على الوصف العربي.
  - دليل: `tests/unit/brand.test.ts`، `index.html`، `manifest.webmanifest`، E2E guest/landing.
  - القبول: لا يظهر «SmartBoard AI» في واجهات المستخدم الأساسية.
- [x] **TAB-SLIDE-01** سبورة متعددة السلايدات: إضافة/نسخ/حذف/تنقل، مع توافق خلفي.
  - دليل: `board.slide.*` في reducer، `SlideBar`، `tests/unit/board-slides.test.ts`،
    `tests/e2e/slides.spec.ts` (إنشاء صفحة، رجوع، إعادة تحميل).
  - القبول: `slides.length` و`activeSlide` يُحفظان ويعودان بعد reload.
- [x] **TAB-MODE-01** أوضاع `canvas | infinite | slides | document | timeline | visuals`.
  - دليل: `tests/unit/board-modes.test.ts`، `DocumentBoard`، `MarkdownView`، `BoardEditor`.
  - القبول: تبديل الوضع لا يفقد عناصر الصفحة النشطة، و`infinite` يزيل قيد المسرح.
- [x] **TAB-SIM-01** المحاكاة تعمل inline على السبورة بدل مودال منفصل.
  - دليل: `SimulationLayer.tsx`، `tests/e2e/inline-simulation.spec.ts` (iframe داخل
    `.board-canvas-wrap`، لا `[role=dialog]`).
  - القبول: الإدراج لا يفتح مودال، والإطار قابل للسحب وإعادة التشغيل.
- [x] **TAB-SIM-02** 12 محاكاة offline على الأقل تغطي فيزياء/كيمياء/أحياء/رياضيات/جغرافيا.
  - دليل: `tests/unit/simulation-presets.test.ts` (12+، IDs فريدة، فحص syntax للسكربتات).
  - القبول: كل محاكاة p5/Matter محلية بلا شبكة.
- [x] **TAB-EXP-01** تصدير كل السلايدات PDF أو صوراً من المتصفح.
  - دليل: `exportSlides.ts`، `tests/unit/slide-export.test.ts`،
    `tests/e2e/slides-export.spec.ts` (تنزيل PDF فعلي).
  - القبول: PDF متعدد الصفحات من دون زيارة كل صفحة يدوياً.
- [x] **TAB-AUTH-01** إصلاح الإيميل القديم في صفحة التحقق والدخول بعد رمز OTP.
  - دليل: `useEffect` لمزامنة `email` من URL، مسح الجلسة القديمة قبل تبديل الحساب،
    و`tests/e2e/auth-verify-email.spec.ts`.
  - القبول: `/verify` يعرض الإيميل الجديد، ولا يعود للقديم بعد التحقق.
- [~] **TAB-REL-01** بوابة الإطلاق: `pnpm verify` ناجح محلياً.
  - دليل: 205 unit + ISOLATION PASS + 24 E2E + build، 2026-12-07.
  - غير مختبر: جهاز لوحي/قلم حقيقي، حساب Neon حقيقي في E2E، تصدير PNG متعدد التنزيلات.

## Professional pass (2026-11-27)

- [x] **PRO-MOB-01** أول pinch يكبّر ولا يرسم. — دليل: E2E `first pinch zooms instead of painting ink` (CDP pinch، عناصر = 0).
  - القبول: تغيّر نسبة التكبير، ولا يُضاف أي stroke.
- [x] **PRO-MOB-02** كل أدوات الهاتف داخل الشاشة عند 320/360/390 ووضع أفقي. — دليل: `mobile-board.spec.ts` يفحص `boundingBox()` لكل زر؛ `responsive.spec.ts` 4 مقاسات.
  - القبول: `x >= 0 && right <= innerWidth` لكل زر.
- [x] **PRO-MOB-03** نص الدرس والمحرر مقروء على الهاتف. — دليل: fit بالعرض بحد أدنى 0.45؛ محرر ≥160×96 وخط ≥14px؛ E2E sticky.
  - القبول: خط المحرر ≥14px، ونص الدرس لا يُصغّر إلى 4px.
- [x] **PRO-MOB-04** التركيز على خطوة الوكيل لا يختبئ خلف اللوحة. — دليل: `fitBounds(box, bottomInset)` مع 62dvh.
  - القبول: صندوق الخطوة داخل المساحة المرئية أعلى اللوحة.
- [x] **PRO-MOB-05** التكبير/التمرير لا يُصفَّر عند أول رسم أو دوران أو فتح الكيبورد. — دليل: `fittedRef` + الحفاظ على نقطة المركز عند resize.
  - القبول: scale لا يتغير عند resize؛ أول stroke لا يعيد fit.
- [x] **PRO-SCI-01** الجدول الدوري صحيح علمياً. — دليل: `data/periodic.ts` مع `gridRow/gridColumn`؛ E2E authenticated يفحص He=18 وO=16 (متخطى بدون حساب).
  - القبول: 118 خلية فريدة، He 1/18، O 2/16، اللانثانيدات صف 9 والأكتينيدات صف 10.
- [x] **PRO-LIVE-01** إعادة اتصال Live مع backoff. — دليل: `useLiveBoard` 5 محاولات 1–30s و`stale`.
  - القبول: انقطاع الشبكة لا يترك «إعادة الاتصال» بلا محاولة.
- [x] **PRO-PWA-01** precache أصغر وغير ذري. — دليل: `public/sw.js` v7 بدون promo assets؛ كل أصل على حدة.
- [x] **PRO-AI-01** مهلة 20s لكل مزود. — دليل: `providerFetch` + `ProviderError('timeout', retryable)`.
- [x] **PRO-AI-02** استرداد الرصيد وإطلاق الحصة عند فشل التوليد. — دليل: `releaseAiQuota` + `refundOrgCredit` في مساري lesson/stream.
- [x] **PRO-AI-03** مصادر العميل ليست في system prompt وURLs http(s) فقط. — دليل: اختبار «keeps client-supplied sources out of the system prompt…».
- [x] **PRO-AI-04** المزودون المجانيون/keyless لا يستلمون السبورة أو PDF. — دليل: `contextPolicy: 'prompt-only'` واختبار router.
- [x] **PRO-AI-05** بحث تلقائي عند غياب المصادر. — دليل: `resolveLessonSources` (Wikipedia، فشل غير قاتل).
- [x] **PRO-PDF-01** OCR على رندر مكبّر. — دليل: `PdfLab.runOcr` يستخدم canvas بحد أدنى 2×/1600px.
- [x] **PRO-SEC-01** منع كتابة الطالب على سبورة طالب آخر. — دليل: فحص `createdBy` في PATCH وقراءة الطالب تقتصر على سبورته أو سبورة غير طالب.
- [x] **PRO-SEC-02** رفض `email_verified:false`. — دليل: `requireAuth` ما عدا `/api/me`.
- [x] **PRO-SEC-03** حد المقاعد ذري. — دليل: `addMember(maxSeats)` + `pg_advisory_xact_lock`.
- [x] **PRO-SEC-04** منع SSRF في `baseUrl`. — دليل: `isSafeProviderUrl` يرفض localhost/private/link-local.
- [x] **PRO-SEC-05** RLS isolation proof. — دليل: `DATABASE_URL` من `.env.local` ثم `pnpm test:isolation` → `ISOLATION PASS` (يشمل `user_consents` و`board_shares`).
- [x] **PRO-LEGAL-01** موافقة ولي الأمر/عمر المستخدم. — دليل: جدول `user_consents` + `GET/POST /api/consent` + بوابة `ConsentGate` تمنع المتابعة قبل الإقرار؛ تُحفظ فئة العمر وبريد الولي وإقراره. **التحقق القانوني من هوية الولي ما زال مطلوباً قبل الإطلاق.**
  - القبول: حساب أقل من 18 بلا إقرار لا ينشئ مساحة عمل؛ الإقرار يُحفظ مرة واحدة على الأقل.
- [ ] **PRO-ADM-01** Impersonation. — enum فقط؛ لا endpoint/UI.
- [x] **PRO-TTS-01** TTS عبر Worker مع rate limit. — دليل: `POST /api/orgs/:orgId/tts` (مصادقة + `board.read` + حد 20/دقيقة + نص ≤800) يعيد `audio/mpeg`؛ اختبار وحدة للوكيل، واختبار حي للمزوّد 200 MP3. الواجهة تستخدم الوكيل عند تسجيل الدخول، وتبقي المتصفح كبديل للضيف/الفشل.
  - القبول: لا يظهر مفتاح/مزود TTS في المتصفح للمستخدم المسجل، وكل طلب يمر بجلسة وحد.
- [x] **PRO-SHARE-01** مشاركة سبورة Live برابط منتهي. — دليل: `board_shares` (SHA-256، انتهاء 7 أيام، إلغاء)، زر «إنشاء رابط مشاركة» في `LivePanel`، و`assertBoardRead` يتحقق من التوكن؛ اختبار RBAC + `ISOLATION PASS`.
  - القبول: رابط صالح يقرأ، ورابط ملغى/منتهٍ/من مؤسسة أخرى يُرفض.
- [ ] **PRO-APK-01** إعادة بناء APK بالحزمة الجديدة. — لم يُعد البناء في هذه الجلسة.


> **المرحلة 1 مدموجة في `main` (PR #10–#13). PR #58 (`phase-1-closure`) دُمج squash في `main` (`7e35d73`) ونُشر إلى Cloudflare production في 2026-12-03.**

خطة كل المميزات ومعايير القبول، على 3 مراحل. الحالة: `[ ]` لم تبدأ، `[~]` قيد التنفيذ،
`[x]` تم التحقق بدليل، `[!]` متعطل/يحتاج قرار (انظر `STATE.md`).

آخر تحديث: 2026-12-06 (قوالب الرسم، Mermaid/LaTeX، الصور الحقيقية، الرسم اللحظي).

> `[x]` = مُتحقّق بدليل مرفق · `[~]` = منفّذ جزئياً/غير مختبر بالكامل · `[ ]` = لم يبدأ.

---

## إصلاح جودة درس الوكيل (2026-12-05)

- [x] **P1-AI-QUAL-01** رفض الدرس النصي فقط وإعادة المحاولة. — دليل: `parseLessonScript(..., { requireVisual: true })` في مساري lesson/stream؛ اختبار «rejects a text-only lesson when a visual is required».
  - القبول: لا يُقبل درس بلا عملية رسم واحدة على الأقل.
- [x] **P1-AI-QUAL-02** منع مسح السبورة من سكربت الدرس. — دليل: اختبار «never clears the board from a lesson script»؛ `opsToCommands` يتجاهل `clear`.
  - القبول: تنفيذ درس كامل لا يحذف عناصر المستخدم.
- [x] **P1-AI-QUAL-03** إلغاء تخطيط البطاقات المفروض واستعادة رسم المفهوم. — دليل: حُذف `normalizeFlowLayout`، وأصبحت `opsToCommands` تحترم `line/ellipse/path`؛ اختبارات القوالب في `tests/unit/ai.test.ts`.
  - القبول: لا يتحول الدرس كله إلى مستطيلات + نص؛ كل قالب يحتوي 3 عناصر رسم على الأقل.
- [x] **P1-AI-QUAL-03b** قوالب رسم تعليمية حتمية لسبعة موضوعات (كسور، دورة الماء، بناء ضوئي، خلية، هندسة، مجموعة شمسية، حالات المادة). — دليل: `shared/ai/visuals.ts` + اختبارات القوالب.
  - القبول: كل قالب ينتج أشكالاً/أسهمًا وتسميات، ويحافظ على شرح الموديل في `say`.
- [x] **P1-AI-QUAL-04** منع تداخل النص مع الأشكال والخطوط. — دليل: `findFreeSpot` يستثني الأشكال؛ `avoidTextForLine`؛ اختبارات collision.
  - القبول: 0 خط يقطع نصاً في اختبار الإنتاج.
- [x] **P1-AI-QUAL-05** ملاءمة السبورة بعد دفعة الوكيل وفتح اللوحة. — دليل: `fitRequest` + `fitToContent`؛ لقطة إنتاج.
  - القبول: المحتوى كله داخل المسرح بعد آخر خطوة.
- [x] **P1-AI-QUAL-06** وصول الوكيل من الموبايل. — دليل: زر «المدرس الذكي» في شريط الأدوات السفلي؛ Playwright 390×844: زر مرئي واحد ولوحة تفتح.
  - القبول: لا يحتاج المستخدم لفتح «المزيد» للوصول للوكيل.

## Mermaid وLaTeX والرسم اللحظي (2026-12-06)

- [x] **P2-VIS-01** عرض صور حقيقية داخل السبورة بدل مربع placeholder. — دليل: `BoardImage` في `src/board/BoardEditor.tsx` يحمّل `ImageElement.src` ويعرضه داخل Konva؛ لقطة المخطط بعد الإضافة.
  - القبول: صورة data URL أو SVG تُعرض فعلياً، وتُسحب/تُحدد مثل بقية العناصر.
- [x] **P2-VIS-02** Mermaid داخل المتصفح: كود → SVG → عنصر صورة عبر `BoardCommand` واحد. — دليل: `src/board/diagrams.ts`، `src/ai/DiagramLab.tsx`، لقطة `docs/evidence/visual-engine-mermaid-lab-2026-12-06.png`.
  - القبول: مخطط عربي/إنجليزي يظهر في المعاينة ثم على السبورة، دون أي خدمة خارجية.
- [x] **P2-VIS-03** LaTeX داخل المتصفح عبر KaTeX و`html-to-image` → PNG → عنصر صورة. — دليل: `renderLatex` + لقطة `docs/evidence/visual-engine-latex-2026-12-06.png`؛ الصيغة `\frac{1}{4}+...` تظهر.
  - القبول: معادلة صالحة تُعرض كصورة، والصيغة الخاطئة تعطي رسالة خطأ بلا إسقاط التطبيق.
- [x] **P2-VIS-04** ops جديدة `mermaid` و`latex` في بروتوكول الوكيل، تُتحقق بـZod وتُتجاهل في `opsToCommands` وتُرسم في المتصفح. — دليل: `tests/unit/ai.test.ts` «accepts mermaid and latex ops without rendering them on the server».
  - القبول: درس يحتوي mermaid/latex يمرّ من `requireVisual`، ولا يحاول الـ Worker تنفيذ DOM.
- [~] **P2-VIS-05** الرسم اللحظي: تطبيق أوامر الوكيل واحداً واحداً كل 90ms بدل دفعة واحدة. — دليل: `applyLive` في `AgentPanel`؛ تدفق SSE ما زال يصل خطوة بخطوة. **غير مختبر مع موديل حقيقي في هذه الجلسة.**
  - القبول: أوامر الخطوة تظهر تدريجياً، وزر الإيقاف يوقف الطابور.
- [~] **P2-VIS-06** مكتبات مرئية إضافية (Charts/MapLibre/Science) — MapLibre و3Dmol وAtlas موجودة مسبقاً؛ لا مكتبة Charts جديدة في هذه الجلسة.
  - القبول: كل مكتبة خلف feature flag/حدود واضحة، ولا تزيد الحزمة الأساسية بلا داعٍ.
- [x] **P2-VIS-07** الوكيل يرى العنصر المحدد على السبورة (id، النوع، الموضع، النص) ويستطيع تعديله بـ`erase` ثم إعادة الرسم. — دليل: `onSelectionChange` في `BoardEditor`، `selection` في `AgentPanel`، وقاعدة `العنصر المحدد` في `shared/ai/prompt.ts`؛ اختبارات `tests/unit/board-summary.test.ts` + typecheck/lint.
  - القبول: تحديد نص/شكل ثم فتح الوكيل يعرض شريط «المحدد» ويمرّر معرّفه في `boardSummary`.
- [x] **P2-VIS-08** إصلاح دقة قالب الكسور: ربع واحد فقط ملوّن في البيتزا، والإجابة لا تُرسم على السبورة. — دليل: `shared/ai/visuals.ts` + اختبار «keeps exercise answers off the board and shades exactly one pizza quarter».

### المدرس الكامل وقاعدة معرفة المؤسسة (RAG)

- [x] **P2-TCH-01** أوضاع المدرس: `lesson` و`continue` و`exam` و`questions` و`homework` تمر في عقد واحد وتغيّر تعليمات النظام. — دليل: `LessonMode` في `shared/ai/prompt.ts`، enum في `api/index.ts`، `TEACHER_MODES` في `AgentPanel.tsx`، واختبارات `tests/unit/ai.test.ts`.
- [x] **P2-TCH-02** الدرس من PDF: النص يُستخرج في المتصفح، يُقصّ بحد 16,000 حرف، ويُوسم كل مقطع برقم الصفحة. — دليل: `src/pdf/text.ts`، `src/pdf/PdfLab.tsx`، واختبارات PDF.
- [x] **P2-TCH-03** وضع `continue` يكمل من حالة السبورة بدل إعادة الرسم من الصفر. — دليل: `boardSummary` + `mode:'continue'` في `AgentPanel` و`buildLessonMessages`.
- [x] **P2-TCH-04** أوضاع الامتحان/الأسئلة/الواجب تنتج مخرجات قابلة للتحقق، ولا ترسم الإجابات على السبورة. — دليل: قواعد `mode` في `shared/ai/prompt.ts` + اختبارات «exam/questions/homework».
- [x] **P2-RAG-01** كل مؤسسة ترفع PDF/DOCX/TXT/MD؛ الاستخراج في المتصفح (pdf.js/mammoth) ولا يُرفع الملف الخام. — دليل: `src/knowledge/extract.ts`، `src/app/pages/Knowledge.tsx`، وE2E `knowledge.spec.ts` (يتخطى بلا حساب).
- [x] **P2-RAG-02** التقطيع والتضمين: 1200 حرفاً/مقطع، تراكب 150، حد 120 مقطعاً، BGE-M3 بأبعاد 1024. — دليل: `shared/knowledge/chunk.ts`، `api/ai/embeddings.ts`، واختبارات `tests/unit/knowledge.test.ts`.
- [x] **P2-RAG-03** تخزين org-scoped في Postgres مع pgvector وHNSW وRLS؛ لا وصول بين المؤسسات. — دليل: migration `0011_pink_mephisto.sql`، `db/knowledge.ts`، واختبارات عزل «org B cannot retrieve/delete org A».
- [x] **P2-RAG-04** استرجاع تلقائي في دروس المؤسسة عند تفعيل «استخدم قاعدة معرفة المؤسسة»، مع تجاهل الفشل وعدم إفشال الدرس. — دليل: `retrieveKnowledge` في `api/index.ts`، `rag` في `buildLessonMessages`، واختبار حقن المصادر.
- [x] **P2-RAG-05** حدود: 5 رفع/دقيقة لكل مستخدم، 200 مستند/مؤسسة، 120 مقطعاً/مستند، ورفض النص الأطول بدل اقتطاعه بصمت. — دليل: `limit('knowledge-upload')`، `listKnowledgeDocuments().length >= 200`، و`document_too_large`.
- [ ] **P2-RAG-06** فهرسة كتب كاملة أكبر من ~144 ألف حرف عبر Neon Functions/queue. — مؤجلة؛ الحد الحالي موثق ويُرفض ما يتجاوزه.
- [ ] **P2-RAG-07** إعادة الفهرسة عند تغيير موديل التضمين (حالياً لا يوجد ترحيل تلقائي بين الأبعاد). — مؤجلة للمرحلة 3.
  - القبول: البيتزا تحتوي مربعاً واحداً ملوّناً فقط، وسؤال التمرين لا يعرض `3/5` قبل الشرح الصوتي.

## إصلاحات مراجعة 2026-12-05

- [x] **P1-UX-01** بطاقة الدخول لا تتجاوز 390px. — دليل: `tests/e2e/responsive.spec.ts` «login card fits a 390px phone».
  - القبول: `scrollWidth <= innerWidth` و`form.x >= 0`.
- [x] **P1-UX-02** رسائل دخول عربية للشبكة وكلمة المرور. — دليل: `authError()` في `src/app/auth.tsx`.
  - القبول: لا يظهر «Failed to fetch» للمستخدم.
- [x] **P1-UX-03** شارة الحفظ لا تقول «محفوظ» ونص المحرر غير مثبت. — دليل: E2E sticky: «تغييرات غير محفوظة» ثم «محفوظ».
  - القبول: `beforeunload` يحذر أثناء الكتابة، والحالة تُحدّث بعد التثبيت.
- [x] **P1-AI-07** استبدال درس الوكيل السابق بعد تأكيد. — دليل: `window.confirm` في `AgentPanel` و`redraw` يمسح كل عناصر السبورة (`board.clear`).
  - القبول: الدرس الجديد لا يُكدّس فوق القديم عند الموافقة.
- [x] **P1-AI-08** الحفاظ على التعريف/المقدمة/الخلاصة مع رسم حقيقي. — دليل: قوالب `visuals.ts` تحتوي تعريفاً وتمريناً/خلاصة، ولا تُسقط خطوات الموديل عند التطابق.
  - القبول: القالب يبدأ بتعريف وينتهي بسؤال/تلخيص، ويحتفظ بـ`say` من الموديل.
- [x] **P1-AI-09** إخفاء معرّف الموديل عن المدرس. — دليل: `AgentPanel` يعرض زمن التوليد فقط.
- [x] **P1-UX-04** شريط الأدوات متاح في 1280×993. — دليل: E2E «short desktop keeps every tool reachable».



## إلغاء بروتوكول المرجع + موبايل المحرك القديم (2026-12-06)

- [x] **P1-ARC-01** إلغاء `whiteboard-ai-tutor` من المنتج: لا `ProtocolBoard` ولا
  `src/protocol` ولا مدخل `?protocol=1`/زر استوديو. — دليل: حذف المكوّن والمدخل، ونقل
  بقايا الـD1 إلى `worker/src/protocol`؛ `pnpm typecheck` يمر.
  - القبول: `grep ProtocolBoard` لا يجد شيئاً في المنتج؛ `/legacy` يفتح بدون المحرك الثاني.
- [x] **P1-UX-09** موبايل: تركيز تلقائي على خطوة الوكيل الأخيرة بدل تصغير الصفحة كلها. — دليل:
  `fitBounds`/`boundsOfCommands` + debounce 450ms في `BoardEditor`؛ E2E موبايل 8/8.
  - القبول: بعد دفعة وكيل، النص أكبر، واللوحة قابلة للتنقل/التصغير اليدوي.
- [x] **P1-UX-10** زر «المدرس الذكي» عائم وواضح على الهاتف. — دليل: زر emerald أسفل
  السبورة `sm:hidden`، بجانب أيقونة شريط الأدوات.
  - القبول: يظهر مرة واحدة، ويفتح لوحة الوكيل.

## Android release APK (2026-12-06)

- [x] **P1-AND-01** نشر APK release على GitHub يدعم 32-bit و64-bit. — دليل:
  Release `android-v1.0.0`؛ `smartboard-ai-1.0.0-universal.apk` بأربع ABIs
  (`arm64-v8a`/`armeabi-v7a`/`x86`/`x86_64`)، `minSdk 24`، `targetSdk 37`،
  `apksigner` v2/v3، SHA-256، وCI run 47575434778 ناجح.
  - القبول: ملف APK قابل للتنزيل من GitHub، يحتوي `armeabi-v7a`، وموقّع.
- [ ] **P1-AND-02** تثبيت APK على جهاز 32-bit وجهاز 64-bit والتقاط لقطة/سجل بدء.
  - القبول: التطبيق يفتح، السبورة تعمل، ولا crash عند الإقلاع.
- [ ] **P1-AND-03** إضافة أسرار توقيع ثابتة إلى GitHub لضمان التحديث فوق نفس الحزمة.
  - القبول: بناء CI يعيد استخدام نفس شهادة التوقيع.

## إصلاح الموبايل والصوت والمحتوى (2026-12-06)

- [x] **P1-UX-05** السبورة immersive على الموبايل: لا هيدر تطبيق/شريط تنقل مزدوج. — دليل: `immersiveBoard` في `Shell.tsx`؛ E2E mobile/responsive 8/8.
  - القبول: السبورة تملأ `100dvh`، وشريط أدواتها فقط في الأسفل.
- [x] **P1-UX-06** شريط تنقل الموبايل صفان متوازنان بدل 7+1. — دليل: `grid-cols-4`؛ E2E responsive.
  - القبول: لا عنصر منفرد في صف ثانٍ ولا overflow أفقي.
- [x] **P1-UX-07** ملاءمة اللوحة كاملة على الهاتف عند الفتح. — دليل: `fitBoard`/`fitInitial` في `BoardEditor`؛ E2E 390/320.
  - القبول: اللوحة غير مقصوصة عند الفتح، وزر «ملاءمة» يحتفظ بسلوك ملاءمة المحتوى.
- [x] **P1-AI-10** صوت عربي هادئ: `ar-EG-SalmaNeural` + اختيار صوت نسائي في المتصفح. — دليل: `pickArabicVoice` + `tests/unit/speech.test.ts` + probe 200.
  - القبول: لا صوت ذكر عميق افتراضي، والـTTS ينتظر تحميل الأصوات.
- [x] **P1-AI-11** الحفاظ على رسم الموديل الغني بدل استبداله بالقالب. — دليل: `templateStepAt` + اختبار «keeps a rich model diagram».
  - القبول: خطوة فيها line/ellipse/path/tool/mermaid/latex لا تُستبدل.
- [x] **P1-SEC-01** منع الطالب من قراءة إيميلات الأعضاء. — دليل: `permit('members.manage')` + إخفاء قسم الأعضاء + اختبارات RBAC.
  - القبول: `GET /members` للطالب 403، والواجهة لا تعرض الجدول.
- [x] **P1-BILL-01** فرض حد المقاعد. — دليل: فحص `billing.seats`/`plan.maxSeats` في `POST /members` + `seat_limit`.
  - القبول: إضافة عضو فوق الحد ترجع 409 برسالة عربية.
- [x] **P1-UX-08** لوحة الوكيل لا تغطي السبورة على الموبايل: `62dvh` بدل `82dvh`. — دليل: `AgentPanel.tsx` + لقطة إنتاج.
  - القبول: يبقى جزء كبير من السبورة مرئياً أثناء الشرح، والطلب `min-h-20`.
- [x] **P1-AI-12** البطاقة + سهم واحد ليست رسماً غنياً. — دليل: `hasStrongVisual` يشترط ellipse/path/tool/mermaid/latex أو خطين+؛ اختبار «card with a single arrow».
  - القبول: درس بطاقات بأسهم يُستبدل بقالب دورة الماء الحقيقي، والرسم الغني يبقى.

## المرحلة 1 — السبورة والحسابات (فرع `phase-1`)

### 1A. الأساس و CI

- [x] **P1-FND-01** `pnpm` هو مدير الحزم الوحيد: `pnpm-lock.yaml` محدّث، و`packageManager` في `package.json`. — دليل: `pnpm install --frozen-lockfile` → "Lockfile is up to date".
  - القبول: `pnpm install --frozen-lockfile` ينجح من صفر.
- [x] **P1-FND-02** TypeScript strict مفعّل على كل الكود الجديد (الواجهة + الـ API + المشترك). — دليل: `tsconfig.base.json` به `strict` و`noUncheckedIndexedAccess`؛ `legacy` وحده strict=false.
  - القبول: `pnpm typecheck` بلا أخطاء مع `strict: true` و`noUncheckedIndexedAccess`.
- [x] **P1-FND-03** Tailwind مبنية وقت البناء (لا CDN)، مع tokens العلامة (emerald/cyan، خطوط عربية). — دليل: Tailwind v4 عبر `@tailwindcss/vite`؛ لا `cdn.tailwindcss.com`.
  - القبول: `grep cdn.tailwindcss.com index.html` لا يجد شيئاً؛ البناء ينتج CSS محلي.
- [x] **P1-FND-04** React Router مع مسارات: `/`, `/login`, `/signup`, `/app`, `/app/projects/:id`, `/app/boards/:id`, `/app/library`, `/app/settings`, `/legacy`. — دليل: E2E يفتح `/` و`/board` و`/login` و`/app/projects` و`/app/settings` و`/app/boards/:id`؛ `/legacy` 200.
  - القبول: كل مسار يفتح مباشرة (deep link) بدون 404، و`/legacy` يعرض التطبيق القديم.
- [x] **P1-FND-05** `pnpm verify` = lint + typecheck + test + build + e2e، ويفشل عند أي فشل. — دليل: `pnpm verify` نجح: lint + typecheck + 21 اختبار + isolation PASS + build + 2 E2E.
  - القبول: الأمر يمر محلياً، ونفسه في GitHub Actions.
- [x] **P1-FND-06** CI على GitHub Actions: job واحد `verify`، يمنع الدمج عند الفشل. — دليل: run ناجح https://github.com/yk445kauod-coder/smart-board.io/actions/runs/46076819282.
  - القبول: ملف workflow موجود ويشغّل نفس الخطوات؛ نتيجة آخر run مرفقة في PR.
- [x] **P1-FND-07** إعدادات أمان أساسية: security headers من الـ Worker، CORS مقيّد، body limit. — دليل: `curl /health` يُظهر x-frame-options/x-content-type/referrer/permissions/HSTS؛ CORS allowlist؛ body 2MB؛ rate limit 240/دقيقة/IP (per-isolate).
  - القبول: اختبار يتحقق من الرؤوس على `/health`.

### 1B. السبورة وكل أدواتها

- [x] **P1-BRD-01** عقد `BoardCommand` واحد (Zod discriminated union) لكل تغيير: مستخدم/وكيل/أداة. — دليل: `shared/board/model.ts` + `applyCommand`؛ اختبارات contract.
  - القبول: كل mutation في الكود تمر عبر `applyCommand`؛ لا تعديل مباشر على الحالة من المكونات.
- [~] **P1-BRD-02** أدوات: قلم، هايلايتر، ممحاة، أشكال (مستطيل/دائرة/خط/سهم/مثلث)، نص، تحديد/تحريك. — كل الأدوات موجودة؛ E2E يرسم قلماً وsticky؛ reducer يغطي الأنواع.
  - القبول: اختبار reducer لكل نوع + E2E يرسم كل نوع ويظهر على اللوحة.
- [x] **P1-BRD-03** ألوان وحجم فرشاة، مع لوحة ألوان عربية RTL. — دليل: شريط ألوان/حجم في `BoardEditor`؛ لقطة auth E2E.
  - القبول: تغيير اللون يؤثر على الأمر التالي؛ لقطة شاشة.
- [x] **P1-BRD-04** تنقل: pan (مسافة/أداة يد)، zoom in/out/fit، شبكة اختيارية. — دليل: E2E يضغط «تكبير» ويرى `120%` ثم «ملاءمة»؛ pan موجود.
  - القبول: E2E يزوم ويلاحظ تغيّر viewport؛ لا يفقد العناصر.
- [x] **P1-BRD-05** سبورات متعددة داخل المشروع: إنشاء/تسمية/ترتيب/حذف/تبديل. — دليل: `ProjectPage` ينشئ/يعرض سبورات متعددة؛ E2E ينشئ سبورة.
  - القبول: إنشاء سبورتين، الرسم في كل واحدة مستقل، التبديل يحفظ.
- [x] **P1-BRD-06** Undo/Redo على مستوى الأمر، مع حدود (100 خطوة). — دليل: history tests (undo/redo/cap 100).
  - القبول: اختبار: draw → undo → redo يعيد الحالة حرفياً.
- [x] **P1-BRD-07** نسخ/تعديل عناصر (بما كتبه الوكيل مستقبلاً): duplicate، edit text، move، delete. — دليل: move/replace/duplicate/delete في اختبارات `applyCommand`.
  - القبول: اختبار + E2E.
- [x] **P1-BRD-08** Sticky notes: إضافة، تحرير نص، سحب، ألوان، حذف، resize. — دليل: E2E sticky عربي + autosave.
  - القبول: اختبار + E2E؛ النص العربي RTL داخل الملاحظة.
- [~] **P1-BRD-09** حفظ تلقائي مع debounce + استرجاع بعد التحديث، وعمل بدون نت (localStorage/IndexedDB). — E2E للضيف: ارسم 3 عناصر، اقطع الشبكة، ارسم عنصراً ثالثاً، أعد الاتصال → reload → 3 عناصر. إعادة اتصال الحساب (API) غير مختبرة.
  - القبول: E2E: ارسم، أعد التحميل، الرسم موجود. اختبار offline: افصل الشبكة، استمر بالرسم، أعد الاتصال، يُزامَن.
- [~] **P1-BRD-10** منع تداخل النصوص وحسابات هندسية في الكود (لا في الموديل): snap، حدود، ترتيب z-index. — geometry tests (hit-test, free spot, bounds)؛ snap/ترتيب كامل غير مختبر.
  - القبول: اختبارات geometry.
- [x] **P1-BRD-12** عناصر أدوات على السبورة (Atlas/Science) كعنصر `tool` واحد يمر عبر `BoardCommand`، ويفتح الصفحة بنقرة مزدوجة. — دليل: `ToolElement` في `shared/board/model.ts`، بطاقة في `BoardEditor`، op `tool` في `shared/ai/protocol.ts`، و3 اختبارات في `tests/unit/admin.test.ts`.
  - القبول: العنصر يُحفظ/يُنقل/يُنسخ مثل بقية العناصر، والنقر المزدوج يفتح الصفحة مع معاملاتها.
- [~] **P1-BRD-11** دعم قلم السبورة (Pointer Events + `pointerType`)، ولمس/فأرة، ومنع التمرير أثناء الرسم. — Pointer Events منفذة؛ لمس/قلم حقيقي غير مختبر.
  - القبول: E2E بلمس/فأرة؛ لا يظهر تمرير الصفحة أثناء الرسم.

### 1C. الحسابات والمؤسسات والأدوار وعزل البيانات

- [x] **P1-AUTH-01** تسجيل/دخول/خروج بإيميل وكلمة مرور عبر Neon Auth (Managed Better Auth)، بدون Google. — دليل: auth E2E دخول حقيقي على Neon ثم `/app/projects`.
  - القبول: طلب حقيقي على بيئة Neon ينجح، والجلسة تُستعاد بعد reload.
- [~] **P1-AUTH-02** التحقق من JWT في Hono لكل طلب محمي عبر JWKS، ورفض غير الصالح/المنتهي. — 401 بلا توكن و200 بتوكن مثبتان؛ توكن منتهي غير مختبر.
  - القبول: اختبار: بلا توكن 401، توكن صالح 200، توكن منتهي 401.
- [~] **P1-AUTH-03** المؤسسات وأنواعها: مالك المنصة، مدرسة/سنتر، مدرس مستقل، حساب مشترك، طالب. — `/app/settings` ينشئ ويبدّل school/center/independent/shared؛ `platform` غير متاح من الواجهة (يحتاج صلاحية مالك منصة).
  - القبول: إنشاء مؤسسة عند التسجيل، وتبديل المؤسسة من الواجهة.
- [x] **P1-AUTH-04** الأدوار: `owner` / `admin` / `teacher` / `student` مع صلاحيات محددة. — دليل: `shared/auth/roles.ts` + 5 اختبارات.
  - القبول: مصفوفة صلاحيات في الكود + اختبارات لكل دور.
- [~] **P1-AUTH-05** دعوة/إضافة عضو للمؤسسة وتغيير دوره وإزالته (للمالك/الأدمن فقط). — واجهة `/app/settings` تعرض الأعضاء وتضيف/تغيّر/تزيل؛ E2E يثبت تحميلها. إضافة عضو ثانٍ E2E تحتاج حساباً ثانياً ولم تُختبر.
  - القبول: اختبار API + واجهة.
- [x] **P1-AUTH-06** طبقة استعلام واحدة تفرض `org_id` على كل جدول، وترفض أي استعلام بلا سياق مؤسسة. — دليل: isolation test يرفض orgId فارغ.
  - القبول: اختبار وحدة: استدعاء بلا `orgId` يرمي خطأ.
- [x] **P1-AUTH-07** RLS مفعّل على جداول التطبيق مع policies على `app.current_org_id`. — دليل: ISOLATION PASS (قراءة/كتابة عبر مؤسستين).
  - القبول: اختبار عزل حقيقي: مؤسستان، جلسة A لا ترى صفوف B حتى بـ SQL خام.
- [x] **P1-AUTH-08** Audit log للعمليات الحساسة (إنشاء/حذف/تغيير دور). — `/app/settings` يعرض آخر 100 عملية لمن يملك `audit.read`.
  - القبول: صفوف audit تُكتب وتُقرأ للمالك فقط.
- [x] **P1-AUTH-09** حذف الحساب والبيانات (self-service). — دليل: `DELETE /api/me` + `deleteAccountData`/`delete_auth_user`، و`account-deletion.spec.ts` يمر بعد التسجيل الحقيقي.
  - القبول: endpoint + واجهة + اختبار؛ يُنقل للبوابة.

### 1D. المشاريع والمكتبة

- [x] **P1-PRJ-01** CRUD للمشاريع داخل المؤسسة (عنوان، وصف، مالك، تواريخ). — دليل: API + `ProjectPage` + عزل.
  - القبول: اختبارات API + واجهة؛ عزل بين المؤسسات.
- [x] **P1-PRJ-02** قائمة مشاريع مع بحث/فرز، وحالات فارغة. — بحث بالعنوان/الوصف + فرز (تحديث/إنشاء/عنوان) + حالة «لا نتائج»؛ E2E يبحث ويفرز.
  - القبول: E2E.
- [x] **P1-PRJ-03** المكتبة: حفظ سبورة/قالب، استعراض، فتح، حذف. — دليل: auth E2E يحفظ عنصراً ويفتح `/app/library`.
  - القبول: اختبار API + E2E.
- [x] **P1-PRJ-04** رفع/قائمة/تنزيل/حذف صورة أو PDF إلى object storage خلف واجهة تخزين قابلة للتبديل. — دليل: واجهة `/app/files` + API list/delete + E2E يرفع PNG ويسترجع bytes متطابقة ويحذفه؛ الكاش `private, immutable` وETag/304.
  - القبول: رفع حقيقي إلى Neon Object Storage واسترجاع؛ حدود النوع/الحجم/المفتاح وcache موثقة.
- [x] **P1-PRJ-05** Realtime: قناة مزامنة لسبورة (اشتراك/بث) — أساس Live. — دليل: realtime script اشتراك + تحديث؛ UI Live في المرحلة 2.
  - القبول: عميلان يريان نفس التغيير؛ توكن قصير العمر من الـ API.

### 1E. Neon (postgres, auth, object-storage, functions, realtime)

- [x] **P1-NEON-01** `neon init` + `neon deploy` ناجحان، و`.env.local` مسحوب وgitignored. — دليل: `neon deploy` سابق (STATE).
- [x] **P1-NEON-02** Drizzle schema + migrations مطبّقة على `production` (direct URL). — دليل: `drizzle-kit migrate` + `db/extra.sql` مطبّقان.
- [x] **P1-NEON-03** Auth مُتحقّق منه end-to-end (signup/signin/token/JWKS). — دليل: auth E2E.
- [x] **P1-NEON-04** Object storage: bucket `uploads`، رفع/تنزيل مثبتان. — دليل: upload/download.
- [~] **P1-NEON-05** Functions: `hello` منشور ويستجيب (أساس المهام الطويلة). — `hello` منشور سابقاً؛ لم يُعد اختباره في هذه الجلسة.
- [x] **P1-NEON-06** Realtime: اتصال مصادق ومزامنة مثبتان. — دليل: realtime script.
- [x] **P1-NEON-07** حدود الخطة المجانية لكل خدمة موثقة في `DECISIONS.md`. — دليل: ADR-012.

---

## تحسين المنافسة (2026-12-06)

- [x] **P2-VIS-03** وكيل الموبايل bottom sheet بدل بطاقة عائمة. — دليل: `AgentPanel` responsive classes؛ لقطة 390×844.
  - القبول: اللوحة تفتح من الأسفل، ولا تغطي شريط الأدوات، وتُغلق بزر واضح.
- [x] **P2-MOB-03** pinch-to-zoom على السبورة باللمس. — دليل: مستمعا `touchstart/touchmove` في `BoardEditor`.
  - القبول: إصبعان يكبّران/يصغّران حول مركز اللمس؛ إصبع واحد يرسم كما هو.
- [x] **P2-VIS-04** برومبت diagram-first يمنع بطاقات النص. — دليل: `shared/ai/prompt.ts`.
  - القبول: كل خطوة تطلب عملية رسم حقيقية، والمستطيل لا يُستخدم كخلفية نص.
- [x] **P2-VIS-09** `image` op: رابط https فقط، يُتحقق في Zod ويُضاف كـ`ImageElement` عبر `BoardCommand`. — دليل: `shared/ai/protocol.ts` + اختبار «renders a safe https image and a static SVG».
  - القبول: http أو رابط غير صالح يُرفض، والدرس لا يفشل كله بسبب صورة واحدة.
- [x] **P2-VIS-10** `svg` op ثابت: SVG بلا script/event handlers/foreignObject، يُحوَّل إلى data URI ويُعرض كصورة. — دليل: نفس الاختبار + اختبار «rejects unsafe SVG».
  - القبول: SVG تفاعلي حقيقي غير مدعوم بعد؛ التجارب التفاعلية عبر `tool:science` أو عنصر simulation لاحقاً.
- [x] **P2-SIM-00** `interactive` op: الوكيل يكتب HTML/CSS/JS مضمّناً، ويُعرض داخل iframe sandbox بلا شبكة، والمعلم يشغّله/يوقفه/يعيده من نافذة السبورة. — دليل: `shared/ai/protocol.ts` + `shared/board/interactive.ts` + `BoardEditor` + `tests/unit/interactive.test.ts`.
  - القبول: HTML خارجي/شبكة/parent/localStorage يُرفض؛ الـiframe بلا `allow-same-origin`؛ زر إيقاف يزيل الـiframe.

- [x] **P2-DOC-01** وضع «درس مستند»: `BoardDoc.mode` (`canvas|document|timeline|infinite`) و`document`، وأمر `board.document` عبر Zod/Reducer. — دليل: `shared/board/model.ts`, `shared/board/reducer.ts`, `tests/unit/document.test.ts`.
- [x] **P2-DOC-02** عرض Markdown حقيقي بلا كود: `marked` + GFM + KaTeX + DOMPurify، وmindmap كبطاقات أصلية، مع كتابة لحظية وزر إيقاف/تشغيل، ووضع خط زمني. — دليل: `src/board/MarkdownView.tsx`, `src/board/DocumentBoard.tsx`, CSS.
- [x] **P2-DOC-03** الوكيل يكتب الدرس المستند: `markdown` op ووضع `document` في AgentPanel/API/prompt. — دليل: `shared/ai/protocol.ts`, `shared/ai/prompt.ts`, `src/ai/AgentPanel.tsx`.
- [x] **P2-DOC-04** تبويبات سبورات المشروع: قائمة سبورات نفس المشروع + إنشاء سبورة جديدة من نفس الصفحة. — دليل: `BoardPage` `siblings` + `POST /api/orgs/:orgId/boards`.
- [ ] **P2-DOC-05** السبورة اللانهائية الحقيقية: canvas بلا حدود ثابتة مع حفظ viewport. (مؤجل)
- [x] **P2-DOC-06** الوكيل ينشئ سبورة جديدة بدل مسح الحالية: `newBoard` op → `board.new` → `createSiblingBoard` (API) — دليل: `tests/unit/document.test.ts` + `BoardPage.onAgentApply`.

- [x] **P2-SIM-01a** حقن p5.js 1.11.10 + Matter.js 0.20.0 داخل sandbox كـchunk كسول، مع CSP بلا شبكة؛ الوكيل يكتب `interactive` ويستخدم `p5`/`Matter` مباشرة. — دليل: `src/board/simulationRuntime.ts` + `shared/board/interactive.ts` + اختبار الحقن.
- [x] **P2-SIM-01b** مكتبة 6 محاكيات جاهزة (دورة الماء، بندول Matter، موجات، وراثة، جدول دوري 118 عنصراً، مختبر تصادم) + معرض «مختبر المحاكاة». — دليل: `src/board/simulationPresets.ts` + `SimulationGallery` + لقطات `docs/evidence/simulation-*`.
- [ ] **P2-SIM-01** عنصر `simulation` آمن (p5.js + Matter.js + Mafs) بقوالب ومعاملات typed بدل كود JS خام، والوكيل يختار قالباً ومعاملات.
  - القبول: قالب دورة ماء تفاعلي يعمل على 390px، بلا شبكة داخل الـiframe، ويُحفظ كـspec لا كصورة.
  - المرجع: `docs/SIMULATION_LIBRARIES.md`.
- [ ] **P2-SIM-02** حركة الرسم: Anime.js لرسم الخطوط/الظهور المتدرج مع احترام `prefers-reduced-motion`.
  - القبول: خطوة الدرس ترسم بسلاسة، ولا ترسم كل العناصر دفعة واحدة.
- [ ] **P2-SIM-03** تقييم PhET/NetLogo: **ممنوع في الإنتاج التجاري** بلا ترخيص تجاري (CC BY-NC / GPL). بديل: SceneryStack MIT + قوالبنا.
  - القبول: لا أصول PhET في الحزمة النهائية.

- [ ] **P2-VIS-05** generic concept-map fallback للموضوعات غير المطابقة.
- [x] **P2-VIS-06** معرض قوالب في المكتبة (مدرس يختار قالباً ويعدّله). — قسم «قوالب دروس جاهزة» في `/app/library` يعرض القوالب السبعة (كسور، دورة ماء، بناء ضوئي، خلية، هندسة، مجموعتنا الشمسية، حالات المادة)، وينشئ سبورة كاملة عبر `templateBoardDoc` ثم يفتحها للتعديل. اختبار `tests/unit/template-gallery.test.ts` يتحقق أن كل قالب ينتج `BoardDoc` صالحاً بعناصر رسوم. **الحد:** لا E2E للنقر على القالب (يحتاج حساباً)؛ مغطى بالاختبار والبناء.
- [~] **P2-LRN-01** دورة تشخيص → شرح → تمرين → تلخيص، وحفظ التقدم. — وضع «تشخيص» أُضيف إلى `LessonMode` وواجهة الوكيل، ويُلزم الموديل بدورة 6–8 خطوات: 3 أسئلة تشخيص، تحليل فجوة، شرح مصغر، تمرين موجه، تمرين مستقل، تلخيص وسؤال خروج، مع الإجابات في `say` فقط. التقدم يُحفظ في `localStorage` (`tab_lesson_progress_v1`) بعد كل خطوة، ويظهر شريط «درس غير مكتمل» بزرّي «أكمل» و«تجاهل». **المتبقي:** مزامنة التقدم بين الأجهزة/الحسابات، وربطه بمعرّف سبورة بدل عنوانها.
- [ ] **P2-COL-01** تحرير متعدد المستخدمين وتعليقات.
- [x] **P2-EXP-01** تصدير PNG/SVG/PDF ووضع عرض. — PNG وPDF وSVG منفذة: `exportSvg.ts` يبني SVG حقيقياً من عناصر `BoardDoc` (نص RTL، أشكال، خطوط بسهم، sticky، صور https فقط، بطاقات الأدوات) مع زر «SVG» في شريط الأدوات وشريط السلايدات. E2E `slides-export.spec.ts` ينزّل ملف `.svg` ويتحقق من محتواه. وضع العرض: زر «وضع العرض» يخفي كل الواجهة ويجعل اللوحة ملء الشاشة (Fullscreen API مع fallback CSS)، مع تنقل بالأسهم/الأزرار و«خروج» وEsc؛ E2E `presentation.spec.ts` يثبت الدخول والخروج.

## المرحلة 2 — المدرس الذكي (أول إصدار)

> **نشر 2026-12-03:** `smartboard-ai-api` (Hono/Neon) صار مسار `/api` في Pages بعد تحويل proxy؛ `ENVIRONMENT=production` و`PLATFORM_ADMIN_EMAILS=yk445kauod@gmail.com`. **تحديث 2026-12-06:** `AI_APPROVED_PROVIDERS=blockrun,ovhcloud,freeai,kilo,workers-ai,openrouter,pollinations` (ADR-079). المراجعة القانونية للشروط ما زالت مفتوحة.

- [x] **P2-RTR-01** راوتر نماذج داخل Worker: adapter موحّد متوافق OpenAI، إضافة/إيقاف من الإعدادات. — `shared/ai/router.ts` + `api/ai/providers.ts` + **إدارة المنصة** `/app/admin/providers`: تفعيل/إيقاف، تغيير الموديل وBase URL والترتيب لكل المزودين، محفوظة في `ai_provider_config` (migration 0005) عبر security-definer functions. المفاتيح تبقى في Cloudflare secrets. production ما زال محكوماً بـ`AI_APPROVED_PROVIDERS`. اختبارات: 33 في `ai.test.ts` + 6 في `ai-route.test.ts` + auth matrix. (PR #48.)
- [x] **P2-RTR-02** اختيار حسب المهمة + fallback على 429/5xx/رد غير صالح + circuit breaker. — 6 اختبارات Vitest للراوتر في `tests/unit/ai.test.ts` تغطي fallback، retry للتحقق، فتح الدائرة، وبوابة production.
- [x] **P2-RTR-03** تتبع حصة كل مزود في Postgres (نجاح/فشل/توكنز/زمن). — جدول `ai_usage` + migration 0002 + RLS + عزل مختبر؛ المحولات تقرأ `usage` من OpenAI/Anthropic/Workers AI، والـ router يمرره، و`finish_ai_usage` يكتب `input_tokens`/`output_tokens` (NULL عند غيابها). اختبارات `ai.test.ts` 59 ناجحة (4 جديدة).
- [~] **P2-RTR-04** ترتيب الموديلات باختبار فعلي على دروس عربية وتوثيق النتائج. — أُضيف `scripts/provider-benchmark.ts` (`pnpm ai:bench:providers`) وشُغّل على 7 مزودين فعلياً. النتيجة: BlockRun 100/100، والباقي فشل (Pollinations/Free.ai JSON غير صالح، Kilo timeout، OVH/OpenRouter 429، Workers AI استهلك حصة اليوم). التقرير `docs/benchmarks/providers-arabic-2026-12-08.md`. **الحد:** جولة واحدة ونموذج واحد؛ يلزم تكرار بعينات وبشر لاعتماد الترتيب النهائي.
- [~] **P2-RTR-05** مراجعة شروط كل مزود (تجاري/أقل من 18/التدريب على البيانات) وتوثيقها؛ لا مزود غير واضح في production. — الجدول في `DECISIONS.md`؛ كل المزودين مقفولون في production حتى تعبئة `AI_APPROVED_PROVIDERS` بعد المراجعة.
- [x] **P2-RTR-06** keyless adapters كطبقة احتياطية فقط. — أُعيد الترتيب بـADR-117: Workers AI ← OpenRouter ← Pollinations ← BlockRun ← OVHcloud ← Free.ai ← Kilo ← FreeLLMAPI ← CodeCraft. اختبارات `ai.test.ts` تثبت الترتيب في التطوير والإنتاج. **الحد:** عند نفاد حصة Workers AI يدفع الراوتر طلباً فاشلاً واحداً قبل الانتقال للاحتياطي.
- [!] **P2-RTR-07** Gemini LLM — **ملغى**. أُزيل من `AI_APPROVED_PROVIDERS` وأُغلق `GEMINI_ENABLED` (ADR-070)؛ لا مفتاح في Cloudflare. المحول التاريخي لا يُختار.
- [x] **P2-AGT-01** بروتوكول الخطوات `{title, say, ops}` على لوحة 1600×900، وترجمة ops إلى `BoardCommand`. — `shared/ai/protocol.ts` + اختبارات تحويل 8 ops.
- [x] **P2-AGT-02** تحقق كل op (Zod) وإصلاح/رفض بمحاولتين؛ op ناقصة = خطأ. — Zod discriminated union + إعادة محاولة واحدة + اختبار malformed op.
- [~] **P2-AGT-03** streaming للرسم مع `OpScanner`، وإمكانية المقاطعة والإكمال من حالة السبورة. — SSE `/ai/lesson/stream` + `LessonStepScanner` + إيقاف/أكمل مع `doc` الحالي؛ مختبر بـ mock. أُضيف rollback عند فشل جزئي: `board.restore` يعيد snapshot قبل التوليد (بعد انتظار طابور الرسم). المزودون الحقيقيون لم يُختبروا بعد.
- [x] **P2-AGT-04** الوكيل يعدّل/ينسخ/يكمل/يفتح سبورة جديدة، ويتحكم في Sticky/PDF/Science/Atlas. — `update` (نص/عنوان/لون/عناصر/إحداثيات)، `duplicate`، `newBoard`، `openPdf`، `openScience`، `openAtlas`، و`addSticky`/`addPeriodic`/`addAtlas`؛ دليل `tests/unit/board-schema.test.ts` و`App.tsx`.
- [x] **P2-AGT-05** Lesson mode بمدة محددة لطالب أو فصل، مع تقدم زمني. — مؤقت بدء/إيقاف/استئناف/تصفير + شريط تقدم + اختيار الجمهور + إرسال audience للخادم؛ مختبر unit/E2E.
- [x] **P2-AGT-06** Agent control mode (تفويض كامل مع سجل وخطوات قابلة للتراجع). — مفتاح تعديل/معاينة، سجل خطوات، و`commitBatch` يجعل كل خطوة معاملة واحدة؛ تراجع لآخر خطوة فقط، ولا إعادة تنفيذ من السجل.
- [x] **P2-AUD-01** TTS عربي/إنجليزي خلف interface. — `src/ai/speech.ts` يستخدم Web Speech API أولاً (اختيار صوت عربي نسائي) ويسقط إلى `/api/tts` عند غياب المتصفح؛ `/api/tts` نفسه retired ويعيد 410. اختبار وحدة جديد يثبت نطق المتصفح، و`stopSpeaking` يلغي النطق. **الحد:** جودة الصوت تعتمد على أصوات الجهاز؛ لا تقييم بشري لصوت عربي حقيقي.
- [~] **P2-AUD-02** STT عبر Web Speech API ثم Whisper على Workers AI خلف interface. — `POST /api/orgs/:orgId/ai/transcribe` يحوّل صوتاً Base64 إلى نص عبر `@cf/openai/whisper-large-v3-turbo`، مع حجز حصة/استرداد عند الفشل، وحد 10 طلبات/دقيقة، وحد 12MB. الواجهة تسجّل عبر `MediaRecorder` وترسل إلى Whisper عندما لا يتوفر Web Speech. اختبارا route + RBAC. **الحد:** لا اختبار حي بميكروفون؛ Workers AI استهلك حصة اليوم فأي محاولة حقيقية سترجع 502 حتى تجديد الحصة.
- [x] **P2-SRC-01** بحث Wikipedia API مع ذكر المصادر داخل السبورة/الشرح. — endpoint `/ai/search` + عرض المصادر في لوحة الوكيل وتمريرها للـ prompt، وأُضيف `citationCommands` لرسم سطر «المصادر» على السبورة بعد اكتمال الدرس (أول 3 مصادر، داخل حدود اللوحة وبلا تداخل). أُصلح أيضاً إرسال المصادر المكتشفة حديثاً للخادم. اختبار `tests/unit/citations.test.ts`.
- [x] **P2-PDF-01** PDF Lab: استيراد pdf.js، عرض/تحديد/استخراج نص، وربط بالوكيل. — منفذ: `src/pdf/PdfLab.tsx` + `src/pdf/text.ts` + E2E على PDF حقيقي؛ OCR منفصل في P2-PDF-02.
- [x] **P2-PDF-02** OCR عبر Tesseract.js داخل المتصفح. — منفذ: OCR للصفحة الحالية مع اختيار `ara+eng`/`ara`/`eng`؛ E2E على PDF ممسوح إنجليزي. العربية غير مقاسة بعد.
- [x] **P2-LIVE-01** Live mode: مزامنة realtime للمدرس والطلاب. — زر Live + رابط عرض + مشاهد read-only عبر sealed query؛ E2E بمدرسين/صفحتين. لا حضور/مؤشرات ولا طلاب مجهولون.
- [ ] **P2-OFF-01** نقل المهام الطويلة إلى Neon Functions عند الحاجة (وكيل طويل/تقارير). — تقييم في `docs/OFFLOAD.md`؛ لا نقل إنتاجي الآن.
- [~] **P2-FLG-01** Feature flags لكل ميزة وكيل جديدة، مقفولة افتراضياً عند الشك. — `FEATURE_AI_AGENT` (مقفول في production افتراضياً)؛ لا flags لكل ميزة فرعية.
- [x] **P2-QTA-01** سقف تخزين 5 GB ذري على مستوى المؤسسة والمنصة (4.5 GB هامش أمان)، مع حجز قبل الرفع وتحرير عند الفشل/الحذف. — جدول `storage_usage` + `storage_budget`، RLS، اختبار 10 رفعات متزامنة لا تتجاوز السقف، وواجهة تعرض المستخدم/السقف. دليل: `ISOLATION PASS` + E2E storage.
  - القبول: لا يمكن لعملية رفع أن تتجاوز `used + reserved + size`; فشل S3 يحرر الحجز؛ الحذف ينقص الرصيد.
- [x] **P2-DESK-01** غلاف Tauri 2 للديسكتوب مع Linux `.deb`/`.rpm`/`.AppImage`، CSP، capabilities، وCI مستقل. — دليل: `cargo check` + `pnpm desktop:build` + تشغيل Xvfb + لقطة `docs/assets/tauri-linux.png`.
- [ ] **P2-DESK-02** Windows/macOS bundles + توقيع/notarization. — مقفول على ميزانية الشهادات.
- [ ] **P2-WEBOS-01** حزمة webOS/PWA. — مقفول على تحديد المنصة.
- [ ] **P2-ROS-01** جسر ROS 2. — مقفول على distro والعتاد.
- [~] **P2-AND-01** APK أندرويد (Tauri 2 Android) بواجهة واحدة وأدوار طالب/مدرس/سنتر/إدارة، مع بناء debug APK وCI. — ✅ واجهة هاتف كاملة (شريط سفلي + bottom sheets + safe area) وE2E عند 320/390px؛ ✅ APK عالمي موقّع 79MiB (arm64/armv7/x86/x86_64، v2/v3) عبر `pnpm android:release` ومنشور في Release `android-v1.0.0`. **يبقى:** تثبيت/تحديث على جهاز Android حقيقي وقلم فعلي. لا نستخدم APK Studio.
- [x] **P2-AND-02** توزيع Android مباشر بدون Google Play: APK موقّع بمفتاح محلي خارج الريبو، سكربت بناء/توقيع، توثيق النسخ الاحتياطي ورفع `versionCode`. — دليل: `dist-android/smartboard-ai-1.0.0-universal.apk` + `apksigner verify` v2/v3 + SHA-256 + `docs/PLATFORMS.md` + ADR-036.
- [ ] **P2-MCP-01** سيرفر MCP محلي/سحابي بأدوات محدودة وaudit.
- [x] **P2-QTA-02** سقف AI يومي على مستوى المنصة + حجز ذري قبل الطلب + زر إيقاف عام. — جدول `ai_quota_reservations` + `ai_platform_settings`، دوال security definer وقفل استشاري، حدود 3000/300/60 (UTC)، وحجز/إنهاء/تحرير. واجهة `/app/settings` تعرض الاستهلاك وتتيح الإيقاف لـ`PLATFORM_ADMIN_EMAILS`/`USER_IDS`. دليل: `ISOLATION PASS` (10 حجوزات متوازية → 5، سقف المنصة، تعطيل/تشغيل)، 13 اختبار وحدة جديداً، و`pnpm verify`.
- [x] **P2-AI-04** إضافة مزودي keyless الإضافيين بعد موافقة المالك: `blockrun` (30/min، Nemotron 550B) و`kilo` (200/hr، Nemotron 550B) بلا مفتاح، و`freeai` (qwen7b، 60 RPM) بلا مفتاح (مفتاح اختياري). الترتيب الحالي بعد ADR-079: BlockRun ← OVH ← Free.ai ← Kilo ← Workers AI ← OpenRouter ← Pollinations ← CodeCraft ← mock، وكل keyless `prompt-only` (لا boardSummary/PDF). أدلة: BlockRun 25.6s/4 خطوات/13 عملية، Free.ai 28.9s/4/16، Kilo 35.7s/4/10، 119 اختبار وحدة، lint/typecheck/build ناجحة. التفاصيل `docs/KEYLESS_PROVIDERS.md` وADR-040. (PR #44 ثم PR #46.)
- [x] **P2-AI-03** benchmark عربي وترقية OVHcloud إلى المزود الأساسي عند تفعيله. — 4 موديلات على درس دورة الماء: Mistral Small 24B وLlama 3.3 70B صالحان (100 نقطة، 12 عملية، 4 أنواع رسم)؛ Qwen 397B JSON غير صالح وQwen3.6 فارغ. الموديل الأساسي `Mistral-Small-3.2-24B-Instruct-2506` (أسرع 23.1s)، والبديل `Meta-Llama-3_3-70B-Instruct`. الترتيب: OVH ← Workers AI ← OpenRouter ← Pollinations ← CodeCraft ← mock. محاولة موضوع ثانٍ = 429 لكل الموديلات، لذا fallback إلزامي. **production ما زال مقفولاً** حتى `AI_APPROVED_PROVIDERS=ovhcloud` + مراجعة الشروط/السن. (PR #42، `0655252`.)
- [x] **P2-AI-02** مزود keyless احتياطي موثوق: OVHcloud AI Endpoints بلا مفتاح. — محول `ovhcloud` لا يرسل `Authorization`، افتراضي `Meta-Llama-3_3-70B-Instruct`، مهام draw/explain/vision، ولا يعمل إلا بـ`OVH_AI_ENABLED=1` وبعد المزودين ذوي المفاتيح. دليل: `GET /v1/models` 200 (33)، فحص محلي لـQwen 397B/27B/9B 200، فحص edge لـLlama 3.3 70B 200، و429 للطلب الثالث (حد 2/min). **صعد إلى production** بقرار المالك 2026-12-06 (ADR-079) بعد قياس عربي؛ مراجعة الشروط والسن ما زالت مفتوحة. (PR #40، `d5fa71c`.)
- [x] **P2-AI-01** فحص حي لمزودي AI وإصلاح المحولات: OpenRouter `openrouter/free` 200، Pollinations `/openai` + `openai-fast` 200، CodeCraft `/v1/models` 200 (33 موديلاً) لكن chat 402 «Billing verification failed»؛ السكربت `pnpm ai:probe:codecraft` والاختبارات تغطي المسارات. — التالي: إعادة فحص CodeCraft بعد التحقق من الفوترة، وbenchmark عربي.
- [x] **P2-ERR-01** مصفوفة أخطاء/fallback: S3/Neon/AI/بحث، مع retry ورسائل واضحة وعدم فقدان السبورة. — `shared/errors.ts` كتالوج عربي و`shared/retry.ts`؛ الـAPI يرسل `database_unavailable`/`storage_unavailable`/`search_unavailable`/`ai_unavailable` بأكواد ثابتة. S3 3 محاولات، Wikipedia محاولتان + مهلة 8s، AI محاولتان للنقل قبل fallback، وNeon يعيد محاولة الاتصال فقط. السبورة: حفظ محلي متسلسل، backoff 2→30s، منع `beforeunload` عند وجود تغييرات. دليل: 108 اختبار وحدة، `ISOLATION PASS`، وE2E offline-shell + guest reload؛ اختبار resync الموثّق يُتخطى بلا `E2E_EMAIL`. (PR #38، `4f54049`.)
- [~] **P2-GATE-01** بوابة الإطلاق كاملة قبل نهاية المرحلة. — G-02/G-03/G-06/G-10 مغلقة بدليل، وG-01 ينتظر CI. G-08 (جهاز/قلم فعلي) وG-09 (مراجعة قانونية/موافقة ولي أمر) ما زالت مفتوحة، لذا البوابة غير مغلقة والحكم «غير جاهز للإنتاج» في `docs/RELEASE_REPORT.md`.

## المرحلة 3 — المنصة والمعامل

- [x] **P3-QA-01** مراجعة جودة الأدوار الأربعة على الإنتاج (معلم/طالب/مؤسسة/لجنة تحكيم). — تقرير `docs/QUALITY_REVIEW_2026-12-05.md`؛ 7.0/10. أُصلح تخطيط الدرس البديل، ملاءمة الموبايل، و`deleted-user`. أدلة: 20 عنصراً/درس، 0 بقايا، 403 للطالب/العزل، 200 لحذف الحساب، 139 اختبار وحدة و14 E2E، وصور في `docs/evidence/quality-review-2026-12-05/`. المتبقي: محتوى الموديل، TTS خادمي، وضوح المقاعد، دعوة جماعية.

- [x] **P3-BIL-01** خطط وحدود (مقاعد، AI، TTS، PDF، تخزين) + رصيد atomic مع ledger.
  - [x] **P3-BIL-01a** مخطط `plans` (5 خطط: free/pro/school/center/enterprise) و`org_billing` و`credit_ledger` مع قيود CHECK وRLS وربط كل مؤسسة بخطة free عند الإنشاء. دليل: migration `0006` مطبّق على production وstaging، و4 صفوف plans و4 صفوف org_billing في production.
  - [x] **P3-BIL-01b** دوال ذرية `billing_consume_credit` / `billing_refund_credit` / `billing_admin_set` / `billing_snapshot` / `billing_admin_list` مع قفل الصف وledger. دليل: 8 فحوص عزل جديدة في `ISOLATION PASS` (رصيد 10 → خصم 3 → 7 → رفض 8 → استرداد 2 → 9، وعزل ledger بين مؤسستين).
  - [x] **P3-BIL-01c** API: `GET /api/orgs/:orgId/billing` (billing.read)، `GET/PATCH /api/admin/billing` (platform admin فقط) + خصم اعتماد واحد لكل طلب AI مع استرداد عند فشل الحجز. دليل: production API أرجع 200 لخطة free و403 `platform_admin_required` لحساب عادي.
  - [x] **P3-BIL-01d** واجهة: بطاقة «الخطة والرصيد» في الإعدادات، وصفحة `/app/admin/billing` لتغيير الخطة/الحالة/المقاعد/الرصيد وعرض الاستهلاك. دليل: `tests/e2e/billing.spec.ts` ناجح، و14/14 E2E.
- [x] **P3-BIL-03** نشر أسعار حقيقية بالجنيه المصري على صفحة عامة. — `/pricing` + بطاقات الأسعار في الصفحة الرئيسية + EGP في `/app/admin/billing`؛ كتالوج `shared/billing/public-plans.ts` (0 / 299 / 1,499 / حسب الطلب) وسنوي 2,990 / 14,990؛ قاعدة `plans` حُدّثت إلى EGP وأُضيف `pro`؛ اختبارات `tests/e2e/pricing.spec.ts` ناجحة. القبول: لا يظهر «ريال» في الصفحة الرئيسية أو الأسعار، والسعر الظاهر يطابق الكتالوج.
- [x] **P3-BIL-02** حدود يومية لكل مستخدم/مؤسسة/منصة + زر إيقاف؛ السبورة تعمل عند النفاد. — `reserveAiQuota` + `ai_platform_settings` + `PATCH /api/orgs/:orgId/ai/control`؛ أدلة: فحوص العزل «AI platform cap» و«platform kill switch» و«AI quota admits exactly…» ناجحة، والسبورة/الحفظ لا يمران عبر حجز AI. (موجود من P2، أُعيد التحقق في هذه الجلسة.)
- [x] **P3-ADM-01** `/admin` كامل: مؤسسات، مستخدمون وأدوار، خطط وحدود، استهلاك، دفع يدوي وأكواد تفعيل، تعليق/تفعيل، تغيير خطة، تحويل/تصفير، impersonation + audit، feature flags، تقارير.
  - [x] **P3-ADM-01a** الخطط والحدود والاستهلاك وتغيير الخطة والتعليق/التفعيل وتصفير/تحويل الرصيد وledger — `/app/admin/billing` + `/api/admin/billing`.
  - [x] **P3-ADM-01b** بقية `/admin`: إدارة المستخدمين والأدوار من واجهة المنصة، أكواد التفعيل، الدفع اليدوي، impersonation + audit، feature flags، تقارير الإيرادات. — `src/app/pages/AdminConsole.tsx` + 12 دالة في `db/admin.sql` + 10 مسارات API + migration `0008`؛ `ISOLATION PASS` يثبت الترقية والرصيد ومنع التكرار والتقارير والمعاينة. دليل E2E: `tests/e2e/admin.spec.ts` ناجح بحساب مالك منصة مؤقت (تبويبات المستخدمين/الأكواد/المفاتيح)، ثم حُذف الحساب.
- [x] **P3-ATL-01** Atlas بـ MapLibre + OpenFreeMap (مصدر قابل للتبديل) وتحكم الوكيل. — `src/atlas/AtlasPage.tsx` (MapLibre + pins + region) و`op:"tool"` للوكيل، وOpenFreeMap قابل للتبديل عبر `VITE_MAP_STYLE_URL`؛ تحقق إنتاج 2026-12-03: الخريطة والبلاطات ظهرت، 0 أخطاء console بعد نسخ `maplibre-gl-worker.mjs` إلى `dist/assets`. **حد:** لم يُختبر انقطاع OpenFreeMap نفسه.
- [x] **P3-SCI-01** Science Lab: PhET/3Dmol.js/جدول دوري مفتوح — فقط رخص واضحة تسمح بالاستخدام التجاري. — 118 عنصراً من `data/periodic.ts` (مصدر الحقيقة بعد إصلاح 2026-11-27) مع `gridRow/gridColumn`، عارض 3Dmol (BSD-3-Clause) في `ScienceLabPage`، ولا رابط PhET (لم يُدمج لأن الشروط التجارية تحتاج مراجعة). **تصحيح:** التحقق السابق 2026-12-03 لم يكتشف أن الجدول كان يُرسم بترتيب العدد الذري؛ أُصلح وأُضيف فحص E2E.
- [~] **P3-GATE-01** إعادة بوابة الإطلاق. — `/admin` وAtlas وScience Lab تحققت في الإنتاج 2026-12-03؛ البوابة نفسها ما زالت مفتوحة على G-08 (جهاز/قلم) وG-09 (مراجعة قانونية) وSMTP مخصص.

---

## بوابة الإطلاق (G)

- [x] **G-01** `pnpm verify` واحد يشغّل lint/typecheck/test/build/E2E ويعمل في CI ويمنع النشر. — `pnpm verify` محلياً ناجح (133 اختباراً + 14 E2E)، وCI `verify` نجح على PR #54: https://github.com/yk445kauod-coder/smart-board.io/actions/runs/47185136628
- [x] **G-02** staging و production بداتابيز منفصلة. — قاعدة `smartboard_staging` منفصلة عن `neondb` على نفس مشروع Neon، وWorker/Pages staging منشوران: `https://smartboard-ai-api-staging.yk445kauod.workers.dev` و`https://smartboard-ai-staging.pages.dev`. الدليل: `/health` 200 `db:true`، وتسجيل ثم `/api/me` 200. **حد:** Neon Auth وObject Storage مشتركان، والعزل الكامل يحتاج مشروعاً ثانياً أو Branch (يتطلب `NEON_API_KEY`).
- [x] **G-03** backup واسترجاع مجرّبان فعلاً + rollback موثق. — 576 صفاً من 13 جدولاً نُسخت إلى JSON، ثم استُرجعت إلى قاعدة `smartboard_restore_test` بعد migrations: كل الأعداد متطابقة و`mismatches: none`، ثم حُذفت القاعدة. Rollback: `wrangler rollback <version-id>` (آخر نسخة سليمة `f714ea40-9188-423a-b8f5-a226ce24d88b`) وPages rollback من اللوحة. التفاصيل في `docs/RELEASE_REPORT.md`.
- [x] **G-04** اختبارات صلاحيات لكل endpoint. — 32 مساراً بلا توكن → 401، 12 مساراً محظوراً لدور student → 403 فعلي، وكل مسار كتابة/قراءة حساسة يعلن `permit`؛ 6 اختبارات Vitest + مصفوفة الأدوار.
- [x] **G-05** validation + rate limiting + security headers. — Zod + body limit + rate limit + headers.
- [x] **G-06** الأسرار في Cloudflare secrets فقط. — `pnpm check:secrets` مرّ على 352 ملفاً؛ `.env`/`.env.local`/`.dev.vars` متجاهلة؛ قائمة secrets فُحصت عبر Wrangler وحُذف `GEMINI_API_KEY` من Worker وPages، وحُذفت مفاتيح Pages غير المستخدمة (OpenRouter/Pollinations/Cloudflare).
- [x] **G-07** error logging + health check. — health + onError مع requestId.
- [~] **G-08** موبايل/تابلت/شاشة كبيرة + نت ضعيف/مقطوع + لا ضياع بيانات عند التحديث. — E2E لأربعة مقاسات (320/390/768/1440) + شريط أدوات هاتف + bottom sheets + لمس مُحاكى + Service Worker + إعادة تحميل offline للضيف ولحساب مسجّل، ثم إعادة مزامنة تلقائية عند العودة. يبقى جهاز/قلم فعلي غير مختبر.
- [~] **G-09** مسودة خصوصية وشروط + حذف الحساب والبيانات + موافقة ولي الأمر (مراجعة قانونية بشرية). — صفحات `/privacy` و`/terms` و`/guardian-consent` مسودات موسومة؛ حذف ذاتي عبر `DELETE /api/me` + دالة `delete_auth_user`، مع نقل ملكية المساحات المشتركة وتجهيل المراجع، وE2E بحساب disposable؛ السن وموافقة ولي الأمر إقرار ذاتي فقط. المراجعة القانونية والتحقق من الولاية غير منفذين.
- [x] **G-10** `docs/RELEASE_REPORT.md` بكل بند: ناجح/فاشل/غير مختبر. — التقرير يغطي G-01..G-10 بالأدلة والحدود، والحكم: غير جاهز للإنتاج بسبب G-08/G-09.

## Phase 1 polish — mobile, quotas, Android 1.0.1 (2026-12-06)

- [x] **P1-MOB-01** شريط تنقل سفلي بأربع وجهات + «المزيد» بدل 9 روابط مزدحمة.
  - القبول: 5 عناصر على الأكثر، كلها قابلة للنقر عند 320–390px، ولا يغطي الشريط آخر محتوى الصفحة.
- [x] **P1-MOB-02** الجدول الدوري يبدأ من اليسار ويمكن سحبه أفقياً على الهاتف.
  - القبول: `scrollWidth` للصفحة لا يتجاوز العرض، والجدول يبدأ عند H.
- [x] **P1-QUOTA-01** حدود AI والتخزين تُطبّق من الخطة، لا للعرض فقط.
  - القبول: `min(env, plan)` في `reserveAi` و`storageLimits`، و`/ai/usage` يعيد الحد الفعلي.
- [x] **P1-BILL-01** واجهة الرصيد لا تدّعي «غير محدود» عند رصيد شهري صفر.
  - القبول: الخطة المجانية تعرض «لا يوجد رصيد شهري»، والخطة المدفوعة غير المفعّلة تعرض الرصيد المستحق.
- [x] **P1-RAG-01** إثبات الاسترجاع من قاعدة معرفة المؤسسة.
  - القبول: رد الدرس يحتوي `knowledge` بعناوين المستندات ودرجات التشابه.
- [x] **P1-APK-01** بناء APK 1.0.1 منفصل لكل ABI (arm64 + armv7، 16KB).
  - القبول: `versionCode=1000001`، `apksigner verify` ناجح، حجم < 50 MB. — دليل: CI 47669712015، arm64 22,133,000 B وarmv7 20,723,978 B، منشور في Release `android-v1.0.1`.
- [ ] **P1-APK-02** تثبيت APK 1.0.1 على Samsung M11 فعلي والتحقق من الفتح والرسم.
  - القبول: تثبيت ناجح، فتح السبورة، رسم بإصبع/قلم، ولقطة/سجل. **غير مختبر.**
- [ ] **P1-CAP-01** اعتماد أرقام الخطط بعد قياس السعة (تحتاج موافقة المالك).

- [x] **P1-AUTH-10** تسجيل حساب جديد لا يُحظر بسبب بريد غير موثق عند غياب خدمة تحقق.
  - القبول: `signup → consent → /app/projects` ينجح؛ `account-deletion.spec.ts` يمر.
- [~] **P1-PROV-01** الـkeyless طبقة احتياطية لا أساس. — **أُلغي بقرار المالك 2026-12-06 (ADR-079)**: الـkeyless أساسية.
- [x] **P1-PROV-02** الـkeyless أساسية وBlockRun أول مزود، والمفاتيح fallback.
  - القبول: `blockrun → ovhcloud → freeai → kilo → workers-ai → openrouter → pollinations`؛ درس production يرجع `provider=blockrun`؛ مهلة keyless 45s ومحاولة واحدة. دليل: 19.72s/9 خطوات عبر Worker منشور، 177 اختبار، ADR-079.

## Phase 1 — تحسينات 2026-12-06 (الهوية والتسويق والتحقق)

- [x] **P1-UX-01** إعادة كتابة الصفحة الرئيسية بلغة تسويقية عربية واضحة وهوية navy/cyan.
  - القبول: لا عبارات تحميس أو «أبطال» أو وعود مطلقة؛ كل قسم يحمل نتيجة ملموسة؛ CTA بفعل + نتيجة؛
    الصفحة تعمل على 390px و1440px بلا تمرير أفقي. دليل: `docs/evidence/landing-2026-12-06/landing-*.png`.
- [x] **P1-UX-02** سياسات خصوصية/شروط/موافقة ولي أمر تشغيلية بدل «مسودة».
  - القبول: تغطي البيانات والأغراض والأساس القانوني والأطفال والمزودين والنقل والاحتفاظ والحقوق
    والقانون المصري والمسؤولية؛ لا تدّعي امتثالاً غير مُتحقق؛ تبقى ملاحظة المراجعة القانونية.
- [x] **P1-UX-03** شعار العلامة الحقيقي في `Brand` بدلاً من حرف «S».
  - القبول: `/smartboard-logo.png` يظهر في الشل وصفحات الدخول؛ لا كسر تخطيط عند 390px.
- [x] **P1-AI-02** منع شخصية المدرس الافتراضية المبتذلة في الـprompt.
  - القبول: قائمة منع صريحة (مدح/تحميس/تكرار عنوان/شرح الرسم حرفياً)؛ الاختبارات لا تتأثر.
- [x] **P1-AUTH-11** إرسال رمز تحقق فعلي بعد التسجيل + صفحة `/verify` + إعادة توجيه الدخول غير الموثق.
  - القبول: `signup → /verify`؛ `send-verification-otp` 200؛ رمز خاطئ 400 برسالة عربية واضحة؛
    لا يكسر `P1-AUTH-10` عند تعطيل التحقق. دليل: STATE §10.
  - **SMTP:** `email_provider=shared` و`sendVerificationEmailOnSignUp=true`؛ وصل الرمز إلى
    صندوق mail.tm حقيقي، و`verify-email` أعاد `200` و`emailVerified:true`.
- [x] **P1-AUTH-12** قفل الحسابات القديمة غير الموثقة.
  - القبول: `REQUIRE_VERIFIED_EMAIL=1` في production وstaging؛ `/app` يحوّل أي مستخدم
    `emailVerified=false` إلى `/verify`؛ وكل مسارات بيانات المؤسسة ترجع
    `403 email_not_verified` لغير الموثق. الاستثناء `/api/me` و`/api/consent` فقط.
  - دليل: تغيير `wrangler-api.toml` + `RequireAuth` + `SessionUser.emailVerified`؛
    Worker منشور `219aaf54-733a-471a-b35f-3d79576944b9`؛ حساب غير موثق: `/api/me` 200،
    `POST /api/orgs` 403 `email_not_verified`؛ بعد التحقق: `verify-email` 200 و`POST /api/orgs`
    تجاوز بوابة التحقق إلى `403 consent_required`. اختبار وحدة `auth-gate.test.ts` (4 حالات).
- [x] **P1-APK-03** تحديث محتوى APK من الويب بدل حرق الـsource في الحزمة.
  - القبول: `tauri.android.conf.json` يحمّل `https://smartboard-eg.pages.dev`؛ APK جديد يفتح
    النسخة الحالية من الموقع.
  - دليل: Release `android-v1.0.2` (CI 47707365101)؛ `versionCode=1000002`،
    `versionName=1.0.2`، و`assets/tauri.conf.json` داخل APK يحمل
    `https://smartboard-eg.pages.dev/`؛ arm64 22,141,192 B، armv7 20,732,170 B.
    **التثبيت على جهاز فعلي غير مختبر.**
- [ ] **P1-PROV-03** إعادة قياس المزودين بعد compact mode/90s (درس عربي كامل من Worker منشور).
  - القبول: سجل زمن/خطوات/JSON لكل مزود، وتحديث ADR-079 إن تغير الترتيب.
- [ ] **P1-SEO-01** صور OG وميتا للصفحة الرئيسية (تحتاج صورة 1200×630).

## Journey polish — 2026-12-07

- [x] **J-01** Landing demo theater: 4 scenes from real product screenshots, auto-play, controls, **no narration**.
  - القبول: مشاهد قابلة للتنقل، زر تشغيل/إيقاف، صور حقيقية، بلا `speechSynthesis`/صوت،
    `prefers-reduced-motion`؛ E2E `landing-demo.spec.ts` يمر.
- [x] **J-02** Onboarding guide for teacher/center/student: role, subject/grades/goal, first project/board, 3-step guide.
  - القبول: `/app/onboarding` يعمل بلا أخطاء، ينشئ مشروعاً وسبورة للدور المصرح، ويحفظ الإكمال محلياً؛
    بطاقة البدء تظهر في المشاريع الفارغة. دليل: `onboarding-desktop.png`.
- [x] **J-03** Student study board with agent + PDF fallback.
  - القبول: `/app/study` يفتح BoardEditor محلياً، AgentPanel، وPDF Lab؛ «عندي PDF» يفتح الرفع.
- [x] **J-04** Live interactions: hand raise, chat, voice question, teacher inbox/resolve.
  - القبول: طالب يرسل سؤالاً، المدرس يراه ويعلّمه «تم»؛ API 201/200 وRLS org-scoped؛
    العرض read-only. دليل: STATE §11.
- [x] **J-05** Lesson header options (title/date/duration) applied as board commands.
  - القبول: تفعيل الخيار يضيف `board.title` و`write` قبل الدرس، بلا تكرار عنوان داخل الرسم.
- [x] **J-06** PDF page rasterized to board image for pen annotation.
  - القبول: زر يضيف الصفحة الحالية كصورة قابلة للرسم فوقها؛ لا يرفع PDF للخادم.
- [x] **J-07** Founder `/admin` alias + platform-admin redirect when no projects.
  - القبول: دخول المؤسس ينتهي `/app/admin`، و`/admin` يعيد هناك.
- [ ] **J-08** Server-side Arabic TTS voiceover for landing/demo (needs provider/quota decision).
- [ ] **J-09** Persist onboarding profile/org kind/name in DB and create class/subject records.
- [ ] **J-10** Live presence, teacher reply, and anonymous student join with a short-lived guest token.
- [ ] **J-11** Broader web search with citations (needs provider approval).
- [ ] **J-12** Native PDF annotation layer (no rasterization) + page persistence in object storage.
