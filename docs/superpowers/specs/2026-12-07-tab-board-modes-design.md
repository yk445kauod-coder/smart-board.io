# TAB — Board Modes, Slides, Inline Simulations, and Launch Design

**Status:** proposed — waiting for owner approval
**Date:** 2026-12-07
**Owner:** SmartBoard AI / TAB

## 1. Intent

Turn the current single-canvas product into **TAB — The AI Board** with several first-class
board modes, a real slide deck, and simulations that run directly on the board instead of in
a modal. The landing demo is visual only: **no narration**.

## 2. Goals

- Rename the visible product to **TAB — The AI Board**.
- Add first-class modes: **Infinite**, **Slides**, **Visuals**, **Timeline**, **Doc Board**,
  while keeping **Canvas** as the normal board.
- Slides: create multiple pages, navigate, duplicate, delete, reorder; all pages belong to
  one board (one Live link, one title, one history); export all as PNGs or one PDF.
- Simulations: insert and run inside the board surface, inline, not in a modal; support
  multiple simulations per board and keep the existing sandbox security model.
- Keep the existing `BoardCommand` contract and make every change undoable/saveable.
- Make the new work testable and deployable on the current free stack.

## 3. Non-goals

- Not a native desktop/mobile rewrite.
- Not replacing the current Konva renderer with a new engine.
- Not adding paid services or bypassing free-tier limits.
- Not claiming legal/commercial launch readiness; legal review, parental consent, SMTP,
  real-device testing, and provider terms remain launch gates.
- No server-side TTS for the landing demo.

## 4. Current state (verified in repo)

- `shared/board/model.ts` already lists `canvas | document | timeline | infinite`; `infinite`
  is not implemented, and `document/timeline` render through a separate `DocumentBoard`.
- `BoardDoc` has one `elements` array and one `document` string; there is no page/slide model.
- Simulations are `interactive` elements rendered as a Konva card; `InteractiveModal` opens
  them in a dialog. The p5.js + Matter.js runtime is already sandboxed.
- Export is PNG only (`stage.toDataURL`); `jspdf` is installed but not used.
- Existing project sibling-board navigation is not a slide deck: each sibling has its own
  route, title, Live token, and history.

## 5. Approaches considered

### A. Pages inside `BoardDoc` (recommended)

Add `slides` and `activeSlide` to `BoardDoc`; each slide is a snapshot of elements, background,
document, and mode. Keep the existing `elements/document/mode` fields as the **active page**
mirror for compatibility. The reducer syncs the active page after every command.

- **Pros:** one Live link, one history, one project item; export all pages from one doc;
  the agent can target a slide; page navigation is instant; no new database table.
- **Cons:** schema/reducer complexity; old docs need a compatibility path; export needs an
  offscreen renderer.

### B. Slides as sibling boards

Use the existing project board list as slides and add a strip that creates/opens siblings.

- **Pros:** smallest change; no schema migration.
- **Cons:** each page has a separate URL, title, Live token, and save state; "export all"
  becomes a project export; not a real deck; worse for students and Live.

### C. Separate `decks`/`pages` database entities

Normalize pages into Postgres tables and load pages on demand.

- **Pros:** best for very large decks and collaboration.
- **Cons:** new migrations/API/RLS, slower first release, overkill for the current product.

**Recommendation: A.** It matches the owner's wording ("same board, multiple pages, navigate
instead of erasing") and keeps the free architecture simple.

## 6. Design

### 6.1 Product name

Visible strings become **TAB** and **The AI Board**. Keep repository name, package name,
Worker names, Pages project, and storage keys unchanged to avoid breaking deployment and
existing data. Update:
`index.html`, `manifest`, landing, auth shell, app shell, legal pages, docs, and alt text.
The logo remains the existing asset until a new mark is approved.

### 6.2 Board data model

```ts
BoardSlide = {
  id: string
  title: string
  background: #rrggbb
  elements: BoardElement[]
  document: string
  mode: 'canvas' | 'document' | 'timeline' | 'visuals' | 'infinite'
}

BoardDoc = {
  version: 1
  title: string
  background: #rrggbb          // active slide mirror
  elements: BoardElement[]     // active slide mirror
  mode: BoardMode              // active slide mirror
  document: string             // active slide mirror
  slides: BoardSlide[]         // canonical pages; empty means legacy single page
  activeSlide: number          // 0-based
}
```

Compatibility:
- Parsing a legacy doc with no `slides` creates one slide from the existing fields.
- Every `BoardCommand` applies to the active page; the reducer writes the active page back
  into `slides[activeSlide]` and mirrors it to the legacy fields.
- A malformed/empty `slides` array falls back to one page; never render an empty deck.

New commands (all Zod-validated):
- `board.slide.add` (blank page after current, optional title)
- `board.slide.duplicate` (copy current after current)
- `board.slide.delete` (never below one page)
- `board.slide.select` (index)
- `board.slide.move` (from/to, optional; phase 2 if not needed)

### 6.3 Modes

| Mode | Renderer | Behavior |
|---|---|---|
| `canvas` | `BoardEditor` | Current 1600×900 page |
| `infinite` | `BoardEditor` | Unbounded pan/zoom; no page border; dot grid; content bounds for fit/export |
| `slides` | `BoardEditor` + `SlideBar` | Normal canvas pages with add/duplicate/delete/prev/next/thumbnails |
| `document` | `DocumentBoard` | Existing Markdown lesson |
| `timeline` | `DocumentBoard` | Existing Markdown timeline |
| `visuals` | `DocumentBoard` | Visual outline/cards parsed from Markdown headings; no new editor |

Mode switcher lives in the board top bar. Switching to `document/timeline/visuals` uses the
existing `BoardPage` branch. Switching back preserves the active page.

### 6.4 Slides UI

```
┌ board title ─────────────────────────── mode: [Canvas][Infinite][Slides] ┐
│                                                                          │
│                         active slide canvas                              │
│                                                                          │
├──────────────────────────────────────────────────────────────────────────┤
│  ‹  1 2 3 4  ›     [+ صفحة] [نسخ] [حذف]     [تصدير PDF] [صور]           │
└──────────────────────────────────────────────────────────────────────────┘
```

- Keyboard: ArrowLeft/ArrowRight when not editing text; `Ctrl/Cmd+Enter` new slide.
- Each slide has a stable id; thumbnails are lazy (first 8 visible).
- `?slide=N` selects a page; invalid indexes clamp.
- Live viewer shows the same slide bar read-only; the teacher can change slides and the
  viewer follows via the existing board sync.

### 6.5 Export

- Add `src/board/export.ts` with an offscreen Konva renderer for a `BoardSlide`.
- `exportSlides('png')` downloads a ZIP? **No ZIP dependency:** download each PNG with
  numbered filenames (`board-title-01.png`, `board-title-02.png`) via sequential anchors.
- `exportSlides('pdf')` dynamically imports `jspdf`, adds each slide as a landscape image
  (1600×900 aspect), one page per slide, with the board title.
- Export must include strokes, text, shapes, lines, stickies, images, tool cards, and
  interactive placeholders. It cannot capture a live iframe; the placeholder is rendered.
- Show progress and cancel; do not block the editor.

### 6.6 Inline simulations

- Replace `InteractiveModal` with `SimulationLayer` rendered over the Konva stage:
  - Position = `stagePos + element.x * scale`, size = `element.w/h * scale`.
  - `pointer-events: auto` only inside the simulation; a top handle allows move/resize.
  - `sandbox="allow-scripts"` and the existing `interactiveDocument` runtime; no network.
  - Each simulation has play/pause/reset/fullscreen and an optional "فتح في نافذة" fallback.
  - Hide the Konva placeholder while the inline frame is visible; keep it for export.
- Multiple simulations per board are allowed; only visible frames are mounted (lazy).
- Expand `SIMULATION_PRESETS` from 4 to at least 12, grouped by physics/chemistry/biology/
  math/geography, with more controls and data readouts. All remain offline p5/Matter/JS.
- No `allow-same-origin`; no remote scripts; keep the existing CSP/sandbox.

### 6.7 Agent

- `BoardCommand` remains the only write path.
- Agent can add/select slides with the new commands; prompt gets the active slide number.
- The agent never edits an invisible page without selecting it first.
- Simulation insertion remains a command (`element.add` with `interactive`).

### 6.8 Security and data

- Slide commands are validated by Zod; max 100 slides, 2000 elements per slide.
- Student Live viewers are read-only and still see only their own live events.
- Export happens client-side; no PDF/PNG upload.
- No new secrets or paid services.

## 7. Migration and rollout

1. Add model + reducer + compatibility tests.
2. Add slide UI and keyboard/route behavior.
3. Add mode switcher, infinite mode, visuals renderer.
4. Add export PNG/PDF.
5. Replace modal with inline simulation layer; add presets.
6. Rename visible product to TAB.
7. Verify: typecheck, lint, unit, isolation, build, E2E, Playwright screenshots.
8. Deploy Worker (if API changes) and Pages production; update STATE/PLAN/DECISIONS.

Existing boards remain readable. New fields are additive; old clients ignore them.

## 8. Acceptance criteria

- [ ] Rename visible product to TAB; no old brand in primary UI.
- [ ] A board can have 1..100 slides; add/duplicate/delete/select works and survives reload.
- [ ] Slide changes are undoable/redoable and saved through the existing API.
- [ ] All slides export as numbered PNGs and one multi-page PDF.
- [ ] Infinite mode allows drawing/panning outside 1600×900 and fit-to-content works.
- [ ] Document, Timeline, and Visuals modes are reachable from the board and render Markdown.
- [ ] Simulations run inline on the board, are movable, and never open a modal by default.
- [ ] At least 12 simulation presets, grouped by subject, with controls and readouts.
- [ ] Landing demo has no narration and no `speechSynthesis`.
- [ ] Unit + E2E + build pass; no new paid service; no secret committed.

## 9. Open decision

**Visuals**: I interpret it as a visual card/outline view of the Markdown lesson (headings,
key points, diagrams), separate from the chronological Timeline. If the owner means
something else (e.g. image gallery or concept map), say so before implementation.

## 10. Launch note

This design closes the board/modes/simulation scope. Commercial launch still needs the
existing gates in `docs/STATE.md`: legal review, parental consent, production SMTP, real
device/pen test, provider terms, and backup/restore verification. Do not call the product
"production-ready" until those are closed.
