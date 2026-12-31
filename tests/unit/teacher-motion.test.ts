import { describe, it, expect, vi, afterEach } from 'vitest';
import { clampZoom, type Viewport } from '../../services/ai/teacherAgent/camera';
import { frameRect, insetsFor, wideFrame, isCloseShot, fitContentFrame, effectiveTextPx, minZoomForText, CINEMA_MIN_ZOOM, CINEMA_MAX_ZOOM, MIN_TEXT_PX, SLIDE_FRAME, TOOLBAR_TOP } from '../../services/ai/teacherAgent/motion/framing';
import { CANVAS_FONT } from '../../services/ai/teacherAgent/canvas/model';
import { planTour, tourDuration, MOVE_MS } from '../../services/ai/teacherAgent/motion/shots';
import { deriveBeats, type BeatItem } from '../../services/ai/teacherAgent/motion/beats';
import { planReplay, BEAT_HOLD_MS } from '../../services/ai/teacherAgent/motion/replay';
import { initialPlayer, reducePlayer, nextSpeed, type PlayerState } from '../../services/ai/teacherAgent/motion/playback';
import { entranceFor, ENTRANCE_MIN_MS, ENTRANCE_MAX_MS, estimateReadMs } from '../../services/ai/teacherAgent/motion/entrance';
import { easeInOutCubic, easeAnticipate, easeWrite, clamp01 } from '../../services/ai/teacherAgent/motion/easing';
import { runShots } from '../../services/ai/teacherAgent/motion/runner';
import { interpolateViewport } from '../../services/ai/teacherAgent/motion/tween';

const SCREEN = { w: 1440, h: 900 };
const NO_AI = insetsFor(SCREEN, false);
const WITH_AI = insetsFor(SCREEN, true);
const start: Viewport = { x: 0, y: 0, zoom: 0.8 };

const item = (id: string, x: number, y: number, kind?: string, w = 400, h = 200): BeatItem =>
  ({ id, kind, rect: { x, y, w, h } });

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('clampZoom and framing', () => {
  it('clamps zoom to the camera range', () => {
    expect(clampZoom(10)).toBeLessThanOrEqual(2);
    expect(clampZoom(0)).toBeGreaterThanOrEqual(0.35);
  });

  it('frames a block with its full size visible and centred (no crop)', () => {
    const rect = { x: 100, y: 100, w: 500, h: 300 };
    const v = frameRect(rect, SCREEN, NO_AI);
    const box = { x: 0, y: 64, w: SCREEN.w, h: SCREEN.h - 64 };
    const sx = v.x + rect.x * v.zoom;
    const sy = v.y + rect.y * v.zoom;
    expect(sx).toBeGreaterThanOrEqual(box.x);
    expect(sy).toBeGreaterThanOrEqual(box.y);
    expect(sx + rect.w * v.zoom).toBeLessThanOrEqual(box.x + box.w);
    expect(sy + rect.h * v.zoom).toBeLessThanOrEqual(box.y + box.h);
  });

  it('keeps the zoom inside the cinema range for normal blocks', () => {
    const v = frameRect({ x: 0, y: 0, w: 300, h: 150 }, SCREEN, NO_AI);
    expect(v.zoom).toBeLessThanOrEqual(CINEMA_MAX_ZOOM + 1e-9);
    expect(v.zoom).toBeGreaterThanOrEqual(CINEMA_MIN_ZOOM - 1e-9);
  });

  it('lets the fit zoom win for a very big block so nothing is cropped', () => {
    const big = { x: 0, y: 0, w: 1500, h: 850 };
    const v = frameRect(big, SCREEN, WITH_AI);
    expect(v.zoom).toBeLessThan(CINEMA_MIN_ZOOM);
    expect(isCloseShot(v)).toBe(false);
  });

  it('adds no inset for a docked side panel at any width (the board box already excludes it); only the phone sheet covers the bottom', () => {
    // Reason for the change: the old rule keyed on board width (<1280), so a 1440px desktop with the
    // docked panel (board ~1060px wide) reserved a 42% bottom sheet it never had, and lesson text shrank to ~12px.
    expect(insetsFor(SCREEN, true).right).toBe(0);
    expect(insetsFor(SCREEN, true).bottom).toBe(0);
    expect(insetsFor({ w: 1060, h: 900 }, true, TOOLBAR_TOP, 'side').bottom).toBe(0);
    const sheet = insetsFor({ w: 390, h: 844 }, true, TOOLBAR_TOP, 'bottom');
    expect(sheet.right).toBe(0);
    expect(sheet.bottom).toBeGreaterThan(0);
    expect(insetsFor(SCREEN, false).right).toBe(0);
  });

  it('the wide shot fits the whole slide', () => {
    const v = wideFrame(SCREEN, NO_AI);
    expect(v.zoom).toBeGreaterThan(0);
    expect(v.zoom * SLIDE_FRAME.w).toBeLessThanOrEqual(SCREEN.w);
  });
});

describe('shot planning', () => {
  const steps = [
    { kind: 'frame' as const, rect: { x: 100, y: 100, w: 400, h: 200 } },
    { kind: 'frame' as const, rect: { x: 100, y: 400, w: 400, h: 200 } },
  ];

  it('full slide mode is one wide establishing shot with no focus', () => {
    const shots = planTour({ steps, start, screen: SCREEN, insets: NO_AI, establish: true, cinematic: false, reduced: false });
    expect(shots).toHaveLength(1);
    expect(shots[0].kind).toBe('establish');
    expect(shots[0].focus).toBeNull();
    expect(shots[0].view).toEqual(wideFrame(SCREEN, NO_AI));
  });

  it('cinematic mode starts wide, pushes in on each block and ends back on the wide shot', () => {
    const shots = planTour({ steps, start, screen: SCREEN, insets: NO_AI, establish: true, cinematic: true, reduced: false });
    expect(shots[0].kind).toBe('establish');
    const pushes = shots.filter((s) => s.kind === 'push' || s.kind === 'pan');
    expect(pushes.length).toBeGreaterThanOrEqual(2);
    pushes.forEach((s) => expect(s.focus).not.toBeNull());
    const last = shots[shots.length - 1];
    expect(last.view.zoom).toBeCloseTo(wideFrame(SCREEN, NO_AI).zoom, 5);
  });

  it('reduced motion gives instant moves', () => {
    const shots = planTour({ steps, start, screen: SCREEN, insets: NO_AI, establish: true, cinematic: true, reduced: true });
    shots.forEach((s) => expect(s.moveMs).toBe(0));
  });

  it('total duration is the sum of move and hold times', () => {
    const shots = planTour({ steps, start, screen: SCREEN, insets: NO_AI, establish: true, cinematic: true, reduced: false });
    const sum = shots.reduce((t, s) => t + s.moveMs + s.holdMs, 0);
    expect(tourDuration(shots)).toBe(sum);
    expect(MOVE_MS.push).toBeGreaterThan(0);
  });
});

describe('beats and replay', () => {
  const items: BeatItem[] = [
    item('t', 100, 40, undefined, 900, 120),
    item('c1', 100, 220, 'text'),
    item('c2', 600, 220, 'text'),
    item('e1', 100, 460, 'image', 500, 300),
    item('d1', 700, 460, 'shape'),
    item('s1', 100, 800, 'note'),
  ];

  it('derives beats in order: title, concept, example, diagram, summary', () => {
    const beats = deriveBeats(items);
    expect(beats.map((b) => b.kind)[0]).toBe('title');
    expect(beats.map((b) => b.kind)).toContain('example');
    expect(beats.map((b) => b.kind)).toContain('diagram');
    const all = beats.flatMap((b) => b.ids);
    expect(all.sort()).toEqual(items.map((i) => i.id).sort());
  });

  it('replay plan has start times that add up and a hold for title and summary beats', () => {
    const plan = planReplay({ items, start, screen: SCREEN, insets: NO_AI, cinematic: true, reduced: false });
    expect(plan.beatStart[0]).toBe(0);
    for (let i = 1; i < plan.beatStart.length; i += 1) {
      expect(plan.beatStart[i]).toBe(plan.beatStart[i - 1] + plan.beatMs[i - 1]);
    }
    expect(plan.totalMs).toBe(plan.beatStart[plan.beatStart.length - 1] + plan.beatMs[plan.beatMs.length - 1]);
    const titleIdx = plan.beatKinds.indexOf('title');
    expect(titleIdx).toBe(0);
    expect(plan.beatMs[0]).toBeGreaterThanOrEqual(BEAT_HOLD_MS.title);
  });

  it('full slide replay never zooms past the wide shot', () => {
    const plan = planReplay({ items, start, screen: SCREEN, insets: NO_AI, cinematic: false, reduced: false });
    const wide = wideFrame(SCREEN, NO_AI).zoom;
    plan.shots.forEach((s) => expect(s.view.zoom).toBeCloseTo(wide, 5));
  });
});

describe('playback state machine', () => {
  const loaded = (): PlayerState => reducePlayer(initialPlayer, { type: 'load', beatMs: [1000, 2000, 1500] });

  it('starts idle, plays, pauses and resumes', () => {
    let s = loaded();
    expect(s.status).toBe('idle');
    s = reducePlayer(s, { type: 'play' });
    expect(s.status).toBe('playing');
    s = reducePlayer(s, { type: 'toggle' });
    expect(s.status).toBe('paused');
    s = reducePlayer(s, { type: 'toggle' });
    expect(s.status).toBe('playing');
  });

  it('skips beats within range and ends after the last one', () => {
    let s = reducePlayer(loaded(), { type: 'play' });
    s = reducePlayer(s, { type: 'skip', by: 1 });
    expect(s.beat).toBe(1);
    s = reducePlayer(s, { type: 'skip', by: -1 });
    expect(s.beat).toBe(0);
    s = reducePlayer(s, { type: 'skip', by: -1 });
    expect(s.beat).toBe(0);
    s = reducePlayer(s, { type: 'skip', by: 1 });
    s = reducePlayer(s, { type: 'skip', by: 1 });
    s = reducePlayer(s, { type: 'skip', by: 1 });
    expect(s.status).toBe('ended');
  });

  it('restart goes back to the first beat and plays; play after the end starts again', () => {
    let s = reducePlayer(loaded(), { type: 'seek', beat: 2 });
    s = reducePlayer(s, { type: 'restart' });
    expect(s.beat).toBe(0);
    expect(s.status).toBe('playing');
    s = reducePlayer(s, { type: 'end' });
    s = reducePlayer(s, { type: 'play' });
    expect(s.status).toBe('playing');
    expect(s.beat).toBe(0);
  });

  it('cycles speed 0.75, 1, 1.5 and toggles camera mode', () => {
    expect(nextSpeed(1)).toBe(1.5);
    expect(nextSpeed(1.5)).toBe(0.75);
    expect(nextSpeed(0.75)).toBe(1);
    let s = reducePlayer(loaded(), { type: 'toggleCamera' });
    expect(s.camera).toBe('full');
    s = reducePlayer(s, { type: 'toggleCamera' });
    expect(s.camera).toBe('cinematic');
  });

  it('runShots fires shots on fake timers, honours speed, and ends on time', () => {
    vi.useFakeTimers();
    vi.stubGlobal('window', globalThis);
    vi.stubGlobal('requestAnimationFrame', (cb: (t: number) => void) => setTimeout(() => cb(0), 16) as unknown as number);
    vi.stubGlobal('cancelAnimationFrame', (id: number) => clearTimeout(id));
    const shots = [
      { kind: 'establish' as const, view: start, moveMs: 0, holdMs: 500, ease: 'inOut' as const, focus: null },
      { kind: 'push' as const, view: { x: -100, y: -100, zoom: 1.5 }, moveMs: 800, holdMs: 900, ease: 'inOut' as const, focus: { x: 300, y: 200 } },
    ];
    const fired: number[] = [];
    const ended = vi.fn();
    runShots(shots, {
      speed: 1,
      read: () => start,
      apply: () => {},
      pointer: () => {},
      isBlocked: () => false,
      onShot: (i) => fired.push(i),
      onEnd: ended,
    });
    vi.advanceTimersByTime(0);
    expect(fired).toEqual([0]);
    vi.advanceTimersByTime(500);
    expect(fired).toEqual([0, 1]);
    vi.advanceTimersByTime(900 + 800 + 900);
    expect(ended).toHaveBeenCalledTimes(1);
  });

  it('runShots at 1.5x finishes in two-thirds of the time', () => {
    vi.useFakeTimers();
    vi.stubGlobal('window', globalThis);
    vi.stubGlobal('requestAnimationFrame', (cb: (t: number) => void) => setTimeout(() => cb(0), 16) as unknown as number);
    vi.stubGlobal('cancelAnimationFrame', (id: number) => clearTimeout(id));
    const shots = [{ kind: 'establish' as const, view: start, moveMs: 0, holdMs: 1500, ease: 'inOut' as const, focus: null }];
    const ended = vi.fn();
    runShots(shots, { speed: 1.5, read: () => start, apply: () => {}, pointer: () => {}, isBlocked: () => false, onEnd: ended });
    vi.advanceTimersByTime(999);
    expect(ended).not.toHaveBeenCalled();
    vi.advanceTimersByTime(2);
    expect(ended).toHaveBeenCalledTimes(1);
  });
});

describe('easing, entrance and tween', () => {
  it('easings start at 0 and end at 1, and clamp input', () => {
    for (const f of [easeInOutCubic, easeWrite]) {
      expect(f(0)).toBeCloseTo(0, 5);
      expect(f(1)).toBeCloseTo(1, 5);
    }
    expect(easeAnticipate(1)).toBeCloseTo(1, 5);
    expect(clamp01(-1)).toBe(0);
    expect(clamp01(2)).toBe(1);
  });

  it('entrance durations and delays stay in bounds', () => {
    for (const kind of ['text', 'image', 'shape', 'arrow', 'note', undefined]) {
      for (let i = 0; i < 12; i += 1) {
        const spec = entranceFor(kind, i);
        expect(spec.durationMs).toBeGreaterThanOrEqual(ENTRANCE_MIN_MS);
        expect(spec.durationMs).toBeLessThanOrEqual(ENTRANCE_MAX_MS);
        expect(spec.delayMs).toBeGreaterThanOrEqual(0);
      }
    }
    expect(entranceFor('text', 0).kind).toBe('write');
    expect(entranceFor('shape', 0).kind).toBe('draw');
    expect(estimateReadMs('x'.repeat(10000))).toBeLessThanOrEqual(6000);
  });

  it('viewport interpolation hits both ends', () => {
    const a = { x: 0, y: 0, zoom: 1 };
    const b = { x: 100, y: -50, zoom: 2 };
    expect(interpolateViewport(a, b, 0)).toEqual(a);
    const end = interpolateViewport(a, b, 1);
    expect(end.x).toBeCloseTo(100, 6);
    expect(end.zoom).toBeCloseTo(2, 6);
  });
});

describe('lesson text size on a 1440x900 desktop with the docked panel', () => {
  // The board box is the screen minus the 380px docked panel. The page box is a measured lesson page (world units).
  const BOARD = { w: 1060, h: 900 };
  const PAGE = { x: 178, y: 40, w: 1382, h: 774 };
  const side = insetsFor(BOARD, true, TOOLBAR_TOP, 'side');

  it('frames a whole lesson page at zoom 0.65 or more, with nothing cropped', () => {
    const v = fitContentFrame([PAGE], BOARD, side);
    expect(v).not.toBeNull();
    expect(v!.zoom).toBeGreaterThanOrEqual(0.65);
    expect(v!.x + PAGE.x * v!.zoom).toBeGreaterThanOrEqual(0);
    expect(v!.x + (PAGE.x + PAGE.w) * v!.zoom).toBeLessThanOrEqual(BOARD.w);
    expect(v!.y + PAGE.y * v!.zoom).toBeGreaterThanOrEqual(TOOLBAR_TOP - TOOLBAR_TOP);
    expect(v!.y + (PAGE.y + PAGE.h) * v!.zoom).toBeLessThanOrEqual(BOARD.h);
  });

  it('body text reads at MIN_TEXT_PX (20px) or more on screen at that zoom', () => {
    const v = fitContentFrame([PAGE], BOARD, side)!;
    expect(effectiveTextPx(v.zoom, CANVAS_FONT)).toBeGreaterThanOrEqual(MIN_TEXT_PX);
    expect(minZoomForText(CANVAS_FONT)).toBeCloseTo(MIN_TEXT_PX / CANVAS_FONT, 9);
  });
});
