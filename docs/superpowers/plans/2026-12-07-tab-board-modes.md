# TAB Board Modes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship TAB — The AI Board with slides, infinite mode, visuals/timeline/doc modes, inline simulations, and full-deck export.

**Architecture:** Extend `BoardDoc` with a backward-compatible `slides` array while keeping the active page mirrored in the existing fields. Add slide commands to the Zod/reducer contract, render a slide bar in `BoardEditor`, move simulations from a modal to an overlay above the Konva stage, and export pages with an offscreen Konva renderer plus `jspdf`.

**Tech Stack:** React 19, TypeScript, Konva/react-konva, Zod, jsPDF, p5.js/Matter.js sandbox, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-07-tab-board-modes-design.md`

## Global Constraints

- `pnpm` is not directly on PATH in this environment; use `corepack pnpm`.
- Do not add paid services or secrets; keep the current free stack.
- Every board mutation goes through `BoardCommand` and `applyCommand`.
- No narration in the landing demo; no `speechSynthesis`.
- Keep repository/package/Worker/Pages names; only visible brand changes to TAB.
- Existing boards must remain readable; new fields are additive.
- Simulations stay `sandbox="allow-scripts"` with no network.
- No `allow-same-origin`; no remote scripts.
- Do not claim commercial launch readiness; legal/device/SMTP gates remain.

## Review Focus

- Legacy boards with no `slides` must open unchanged.
- Deleting the last slide must not leave an empty deck.
- Student Live viewers must stay read-only while slides change.
- Inline iframes must not swallow board pointer events outside their bounds.
- Export must not depend on the currently visible stage only.

---

### Task 1: Visible TAB rename

**Files:**
- Modify: `index.html`, `public/manifest.webmanifest`, `src/app/components/Shell.tsx`, `src/app/pages/Landing.tsx`, `src/app/pages/Auth.tsx`, `src/app/pages/Legal.tsx`, `src/app/pages/NotFound.tsx`
- Test: `tests/unit/brand.test.ts`

**Interfaces:**
- Produces: visible strings `TAB`, `The AI Board`; no technical identifier changes.

- [ ] **Step 1: Add a failing brand test**

```ts
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('TAB brand', () => {
  it('uses TAB in the document title and app shell', () => {
    expect(readFileSync('index.html', 'utf8')).toContain('TAB — The AI Board');
    expect(readFileSync('src/app/components/Shell.tsx', 'utf8')).toContain('TAB');
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `corepack pnpm vitest run tests/unit/brand.test.ts`
Expected: FAIL because the old brand is still present.

- [ ] **Step 3: Replace primary visible brand strings**

Use `TAB — The AI Board` in the page title and `TAB` + `The AI Board` in the shell/landing/auth/legal/404. Keep package/repo/Worker names.

- [ ] **Step 4: Run it to verify it passes**

Run: `corepack pnpm vitest run tests/unit/brand.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add index.html public/manifest.webmanifest src/app tests/unit/brand.test.ts
git commit -m "feat: rename visible product to TAB"
```

---

### Task 2: Slide data model and reducer

**Files:**
- Modify: `shared/board/model.ts`, `shared/board/reducer.ts`
- Test: `tests/unit/board-slides.test.ts`

**Interfaces:**
- Produces: `BoardSlide`, `BOARD_MODES` including `slides`/`visuals`, `BoardDoc.slides`, `BoardDoc.activeSlide`, commands `board.slide.add|duplicate|delete|select`, `applyCommand` keeps `elements` mirrored to the active slide.

- [ ] **Step 1: Write failing reducer tests**

```ts
import { describe, expect, it } from 'vitest';
import { applyCommand } from '../../shared/board/reducer';
import { emptyDoc } from '../../shared/board/model';

const first = applyCommand(emptyDoc('T'), { type: 'board.slide.add' });

describe('slides', () => {
  it('creates a first slide from a legacy board', () => {
    expect(first.slides).toHaveLength(2);
    expect(first.activeSlide).toBe(1);
    expect(first.mode).toBe('slides');
  });
  it('duplicates and deletes pages without losing the last one', () => {
    const duplicated = applyCommand(first, { type: 'board.slide.duplicate' });
    expect(duplicated.slides).toHaveLength(3);
    const deleted = applyCommand(duplicated, { type: 'board.slide.delete' });
    expect(deleted.slides).toHaveLength(2);
    expect(() => applyCommand({ ...deleted, slides: [deleted.slides![0]!] }, { type: 'board.slide.delete' })).toThrow();
  });
  it('keeps the active page mirrored', () => {
    const selected = applyCommand(first, { type: 'board.slide.select', index: 0 });
    expect(selected.elements).toEqual(selected.slides![0]!.elements);
    expect(selected.activeSlide).toBe(0);
  });
});
```

- [ ] **Step 2: Run to verify failure**

Run: `corepack pnpm vitest run tests/unit/board-slides.test.ts`
Expected: FAIL because `slides`/commands do not exist.

- [ ] **Step 3: Implement model and reducer**

Add `BoardSlide`, `BOARD_MODES` (`canvas`, `infinite`, `slides`, `document`, `timeline`, `visuals`), `slides`/`activeSlide` with defaults, and the four slide commands. Add `syncActiveSlide` so every command writes the active page into `slides[activeSlide]`. Initialize from legacy fields when `slides` is empty. Never delete the last slide.

- [ ] **Step 4: Run tests**

Run: `corepack pnpm vitest run tests/unit/board-slides.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add shared/board tests/unit/board-slides.test.ts
git commit -m "feat: add board slide model and commands"
```

---

### Task 3: Slide bar and mode switcher

**Files:**
- Create: `src/board/SlideBar.tsx`
- Modify: `src/board/BoardEditor.tsx`, `src/board/DocumentBoard.tsx`, `src/app/styles.css`
- Test: `tests/e2e/slides.spec.ts` (guest board; no auth)

**Interfaces:**
- Consumes: slide commands from Task 2.
- Produces: `SlideBar({ doc, onCommand, readOnly })`; mode switcher in `BoardEditor`/`DocumentBoard`.

- [ ] **Step 1: Write a failing E2E test**

Guest board: open `/board`, switch to `سلايدات`, add a slide, assert `2 / 2`, click previous, assert `1 / 2`, reload and assert it persists.

- [ ] **Step 2: Run it to verify failure**

Run: `corepack pnpm exec playwright test tests/e2e/slides.spec.ts`
Expected: FAIL because there is no slides mode.

- [ ] **Step 3: Implement SlideBar and mode switcher**

Render `SlideBar` above the bottom toolbar when `doc.mode === 'slides'`. Include previous/next, numbered page chips, add/duplicate/delete, and export buttons. Add a mode `<select>` with canvas/infinite/slides/document/timeline/visuals. Add ArrowLeft/ArrowRight shortcuts when not editing text. DocumentBoard gets `visuals`/`slides` buttons and `MarkdownView` visuals class.

- [ ] **Step 4: Run the E2E test**

Run: `corepack pnpm exec playwright test tests/e2e/slides.spec.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/board src/app/styles.css tests/e2e/slides.spec.ts
git commit -m "feat: add slide navigation and board mode switcher"
```

---

### Task 4: Infinite mode and visuals view

**Files:**
- Modify: `src/board/BoardEditor.tsx`, `src/board/MarkdownView.tsx`, `src/board/DocumentBoard.tsx`, `src/app/styles.css`
- Test: `tests/unit/board-modes.test.ts`

**Interfaces:**
- Consumes: `doc.mode === 'infinite'` and `doc.mode === 'visuals'`.
- Produces: unbounded pan/zoom, hidden 1600×900 page border, dot grid, visuals card CSS.

- [ ] **Step 1: Write a failing mode test**

Assert `emptyDoc` accepts `mode: 'infinite'` and `mode: 'visuals'`; assert `applyCommand` accepts both.

- [ ] **Step 2: Run it to verify failure**

Run: `corepack pnpm vitest run tests/unit/board-modes.test.ts`
Expected: FAIL for `visuals`.

- [ ] **Step 3: Implement infinite/visuals**

In `BoardEditor`, skip `clampStagePos` and hide the board `Rect` when `doc.mode === 'infinite'`; keep the CSS dot grid. In `MarkdownView`, add a `visual` prop and `markdown-visuals` class; `DocumentBoard` passes `visual={doc.mode === 'visuals'}`.

- [ ] **Step 4: Run tests**

Run: `corepack pnpm vitest run tests/unit/board-modes.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/board src/app/styles.css tests/unit/board-modes.test.ts
git commit -m "feat: add infinite and visuals board modes"
```

---

### Task 5: Export all slides as PNG and PDF

**Files:**
- Create: `src/board/exportSlides.ts`
- Modify: `src/board/SlideBar.tsx`, `src/board/BoardEditor.tsx`
- Test: `tests/unit/slide-export.test.ts`

**Interfaces:**
- Produces: `exportSlides(doc: BoardDoc, format: 'png' | 'pdf'): Promise<void>`; progress callback optional.

- [ ] **Step 1: Write a failing test**

Assert the export plan returns one page per slide, correct filenames, and a PDF page count equal to slides length (mock `jspdf`/canvas).

- [ ] **Step 2: Run to verify failure**

Run: `corepack pnpm vitest run tests/unit/slide-export.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement export**

Render each `BoardSlide` with an offscreen Konva stage (1600×900), fill white, draw supported elements, load images asynchronously, and return data URLs. PNG downloads are numbered; PDF uses dynamic `import('jspdf')` with one landscape page per slide.

- [ ] **Step 4: Run tests**

Run: `corepack pnpm vitest run tests/unit/slide-export.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/board/exportSlides.ts src/board/SlideBar.tsx tests/unit/slide-export.test.ts
git commit -m "feat: export all board slides as PNG or PDF"
```

---

### Task 6: Inline simulation layer

**Files:**
- Create: `src/board/SimulationLayer.tsx`
- Modify: `src/board/BoardEditor.tsx`, `src/board/SimulationGallery.tsx`, `src/app/styles.css`
- Test: `tests/e2e/inline-simulation.spec.ts`

**Interfaces:**
- Consumes: `interactive` elements and `interactiveDocument`.
- Produces: simulations render inline above the Konva stage; modal only via explicit "فتح في نافذة".

- [ ] **Step 1: Write a failing E2E test**

Open guest board, insert a simulation, assert an iframe is visible inside `.board-canvas-wrap` and no `[role=dialog]` appears. Drag the board; assert the iframe stays aligned.

- [ ] **Step 2: Run to verify failure**

Run: `corepack pnpm exec playwright test tests/e2e/inline-simulation.spec.ts`
Expected: FAIL because the modal opens.

- [ ] **Step 3: Implement SimulationLayer**

Position each iframe with `left/top/width/height` from `stagePos + element.*scale`; outer layer `pointer-events:none`, frame `pointer-events:auto`; add a drag handle that issues `element.move`; keep modal only for fullscreen fallback. Hide the Konva card while the inline frame is mounted.

- [ ] **Step 4: Run the E2E test**

Run: `corepack pnpm exec playwright test tests/e2e/inline-simulation.spec.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/board tests/e2e/inline-simulation.spec.ts
git commit -m "feat: run simulations inline on the board"
```

---

### Task 7: Expand simulation presets to 12+

**Files:**
- Modify: `src/board/simulationPresets.ts`, `src/board/SimulationGallery.tsx`
- Test: `tests/unit/simulation-presets.test.ts`

**Interfaces:**
- Produces: `SIMULATION_PRESETS.length >= 12`, unique ids, subject groups.

- [ ] **Step 1: Write failing test**

Assert at least 12 presets, unique ids, non-empty titles/html, and subject coverage.

- [ ] **Step 2: Run to verify failure**

Run: `corepack pnpm vitest run tests/unit/simulation-presets.test.ts`
Expected: FAIL with 6 presets.

- [ ] **Step 3: Add six presets**

Add projectile motion, electrical circuit, photosynthesis, fractions, plate tectonics, and chemical reaction. Each uses `simulationHtml` with offline p5/Matter JS and controls.

- [ ] **Step 4: Run tests**

Run: `corepack pnpm vitest run tests/unit/simulation-presets.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/board/simulationPresets.ts src/board/SimulationGallery.tsx tests/unit/simulation-presets.test.ts
git commit -m "feat: expand offline simulation presets"
```

---

### Task 8: Verification, docs, deploy

**Files:**
- Modify: `docs/STATE.md`, `docs/PLAN.md`, `docs/DECISIONS.md`
- Test: `tests/e2e/landing-demo.spec.ts`, `tests/e2e/slides.spec.ts`, `tests/e2e/inline-simulation.spec.ts`

- [ ] **Step 1: Run typecheck/lint/unit/isolation/build/E2E**
- [ ] **Step 2: Deploy Worker if API changed; deploy Pages production**
- [ ] **Step 3: Record commands and evidence in STATE/PLAN/DECISIONS**
- [ ] **Step 4: Commit and push; update PR body**
