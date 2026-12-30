import { afterEach, describe, expect, it } from 'vitest';
import {
  CursorSwarmController,
  bboxOfPoints,
  boardToScreen,
  clipFor,
  cursorCountFor,
  drawTransform,
  itemRect,
  kindOf,
  nodeBoardRect,
  planBatch,
  prefersReducedMotion,
  revealFraction,
  type SwarmItem,
} from '../../components/CursorSwarm/controller';

/** Fake clock: frames run only when the test advances time. */
function fakeClock() {
  let now = 0;
  let nextId = 1;
  const queue = new Map<number, () => void>();
  return {
    clock: {
      now: () => now,
      schedule: (cb: () => void) => {
        const id = nextId++;
        queue.set(id, cb);
        return id;
      },
      cancel: (id: number) => {
        queue.delete(id);
      },
    },
    get pending() {
      return queue.size;
    },
    advance(ms: number, stepMs = 16) {
      for (let t = 0; t < ms; t += stepMs) {
        now += stepMs;
        const cbs = [...queue.values()];
        queue.clear();
        for (const cb of cbs) cb();
      }
    },
  };
}

/** A canvas-context stand-in: every method is a no-op and every property is accepted. */
function fakeContext() {
  const sink: unknown = new Proxy(function () {}, {
    get: (_t, key) => (key === Symbol.toPrimitive ? () => 0 : sink),
    apply: () => sink,
    set: () => true,
  });
  return sink as CanvasRenderingContext2D;
}

function fakeCanvas(w = 1440, h = 900) {
  const ctx = fakeContext();
  let cleared = 0;
  const canvas = {
    width: w,
    height: h,
    clientWidth: w,
    clientHeight: h,
    getContext: () => ctx,
  } as unknown as HTMLCanvasElement;
  return { canvas, get cleared() { return cleared; }, markCleared: () => cleared++ };
}

/** Node elements keyed by id, as React Flow renders them. */
function fakeBoard(ids: string[]) {
  const els = new Map<string, { style: { clipPath: string }; isConnected: boolean }>();
  for (const id of ids) els.set(id, { style: { clipPath: '' }, isConnected: true });
  const container = {
    clientWidth: 1440,
    clientHeight: 900,
    querySelector: (sel: string) => {
      const m = /data-id="([^"]+)"/.exec(sel);
      return (m && els.get(m[1])) as unknown as HTMLElement | null;
    },
  } as unknown as HTMLElement;
  return { container, els };
}

const VP = { x: 100, y: 50, zoom: 2 };
const VIEW = { w: 1440, h: 900 };

function items(n: number, kind: SwarmItem['kind'] = 'card'): SwarmItem[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `n${i}`,
    kind,
    rect: { x: 20 + (i % 4) * 220, y: 20 + Math.floor(i / 4) * 120, w: 180, h: 90 },
    chars: 20,
  }));
}

afterEach(() => {
  delete (globalThis as { window?: unknown }).window;
});

describe('coordinate mapping', () => {
  it('maps board points to screen pixels under pan and zoom', () => {
    expect(boardToScreen({ x: 10, y: 20, w: 30, h: 40 }, VP)).toEqual({ x: 120, y: 90, w: 60, h: 80 });
  });

  it('keeps a point on the same board spot after a pan', () => {
    const built = VP;
    const now = { x: 150, y: 50, zoom: 2 };
    const t = drawTransform(built, now);
    // Board point (10, 20) was at screen (120, 90) when built; now it is at (170, 90).
    const screen = { x: 120, y: 90 };
    expect({ x: t.scale * screen.x + t.tx, y: t.scale * screen.y + t.ty }).toEqual({ x: 170, y: 90 });
  });

  it('keeps a point on the same board spot after a zoom', () => {
    const built = { x: 0, y: 0, zoom: 1 };
    const now = { x: 0, y: 0, zoom: 2 };
    const t = drawTransform(built, now);
    // Built at zoom 1, a point at screen (50, 40) is board (50, 40); at zoom 2 it sits at (100, 80).
    expect({ x: t.scale * 50 + t.tx, y: t.scale * 40 + t.ty }).toEqual({ x: 100, y: 80 });
  });

  it('is the identity when the view has not changed', () => {
    expect(drawTransform(VP, VP)).toEqual({ scale: 1, tx: 0, ty: 0 });
  });

  it('uses the bounding box of a connector path, and of the node rect otherwise', () => {
    expect(bboxOfPoints([{ x: 5, y: 9 }, { x: 25, y: 3 }, { x: 10, y: 30 }])).toEqual({ x: 5, y: 3, w: 20, h: 27 });
    const conn: SwarmItem = { id: 'c', kind: 'connector', rect: { x: 0, y: 0, w: 1, h: 1 }, path: [{ x: 0, y: 0 }, { x: 8, y: 6 }] };
    expect(itemRect(conn)).toEqual({ x: 0, y: 0, w: 8, h: 6 });
    expect(itemRect({ id: 'b', kind: 'card', rect: { x: 1, y: 2, w: 3, h: 4 } })).toEqual({ x: 1, y: 2, w: 3, h: 4 });
  });

  it('reads node rect from position and size, with defaults', () => {
    expect(nodeBoardRect({ position: { x: 4, y: 5 }, width: 100, height: 60 })).toEqual({ x: 4, y: 5, w: 100, h: 60 });
    expect(nodeBoardRect({ position: { x: 4, y: 5 }, data: { width: 70 } })).toEqual({ x: 4, y: 5, w: 70, h: 80 });
    expect(nodeBoardRect({ position: { x: 0, y: 0 } })).toEqual({ x: 0, y: 0, w: 160, h: 80 });
  });

  it('plans layers in screen pixels at the viewport that was current at build time', () => {
    const plan = planBatch([{ id: 'a', kind: 'card', rect: { x: 10, y: 20, w: 30, h: 40 } }], VP, VIEW, {
      cap: 40,
      rtl: true,
    });
    expect(plan.layers[0].layer.box).toEqual({ x: 120, y: 90, w: 60, h: 80 });
  });

  it('maps the kinds of board nodes to swarm kinds', () => {
    expect(kindOf('image')).toBe('image');
    expect(kindOf('arrow')).toBe('connector');
    expect(kindOf('text')).toBe('text');
    expect(kindOf('sticky')).toBe('card');
    expect(kindOf(undefined)).toBe('card');
  });
});

describe('cursor count', () => {
  it('stays between 24 and the device cap', () => {
    expect(cursorCountFor(1, 40)).toBe(24);
    expect(cursorCountFor(10000, 40)).toBe(40);
    expect(cursorCountFor(16, 40)).toBe(24);
    expect(cursorCountFor(100, 40)).toBe(40);
  });

  it('never goes above a low-end cap of 20', () => {
    expect(cursorCountFor(10000, 20)).toBe(20);
    expect(cursorCountFor(1, 20)).toBe(20);
  });

  it('gives the planner the count it was asked for', () => {
    const plan = planBatch(items(12), VP, VIEW, { cap: 40, cursors: 30, rtl: false });
    expect(plan.cursors.length).toBe(30);
    expect(plan.layers.length).toBe(12);
  });

  it('squeezes a long batch into the requested time', () => {
    const plan = planBatch(items(30), VP, VIEW, { cap: 40, durationMs: 3000, rtl: false });
    expect(plan.duration).toBeLessThan(6);
  });
});

describe('reveal', () => {
  it('reveals a text node over its own time, from the right for right-to-left text', () => {
    expect(clipFor(0, true)).toBe('inset(0 0 0 100.00%)');
    expect(clipFor(0.5, true)).toBe('inset(0 0 0 50.00%)');
    expect(clipFor(0.5, false)).toBe('inset(0 50.00% 0 0)');
    expect(clipFor(1, true)).toBe('');
  });

  it('moves from 0 to 1 and never goes back', () => {
    const plan = planBatch([{ id: 't', kind: 'text', rect: { x: 0, y: 0, w: 200, h: 40 }, chars: 30 }], VP, VIEW, {
      cap: 40,
      rtl: true,
    });
    const p = plan.layers[0];
    let prev = -1;
    for (let t = 0; t <= p.end + 1; t += 0.05) {
      const f = revealFraction(p, t);
      expect(f).toBeGreaterThanOrEqual(prev);
      prev = f;
    }
    expect(revealFraction(p, p.end)).toBe(1);
    expect(revealFraction(p, p.start)).toBe(0);
  });
});

describe('lifecycle', () => {
  it('masks nodes while the swarm runs and clears every mask when it ends', () => {
    const timer = fakeClock();
    const board = fakeBoard(['a', 'b', 'c']);
    const cv = fakeCanvas();
    const ctl = new CursorSwarmController(timer.clock);
    ctl.attach(() => cv.canvas, () => board.container, () => VP);

    const run = ctl.build(items(3).map((it, i) => ({ ...it, id: ['a', 'b', 'c'][i] })), { durationMs: 2000 });
    expect(run.finished).toBe(false);
    expect(ctl.busy).toBe(true);
    expect(timer.pending).toBe(1);

    timer.advance(500);
    const masked = [...board.els.values()].filter((e) => e.style.clipPath !== '');
    expect(masked.length).toBeGreaterThan(0);

    timer.advance(60000);
    expect(ctl.busy).toBe(false);
    expect(run.finished).toBe(true);
    expect(timer.pending).toBe(0);
    for (const e of board.els.values()) expect(e.style.clipPath).toBe('');
  });

  it('skip finishes at once, cancels the next frame and clears masks', () => {
    const timer = fakeClock();
    const board = fakeBoard(['a', 'b']);
    const ctl = new CursorSwarmController(timer.clock);
    ctl.attach(() => fakeCanvas().canvas, () => board.container, () => VP);

    const run = ctl.build(items(2).map((it, i) => ({ ...it, id: ['a', 'b'][i] })));
    timer.advance(300);
    run.skip();
    expect(run.finished).toBe(true);
    expect(ctl.busy).toBe(false);
    expect(timer.pending).toBe(0);
    for (const e of board.els.values()) expect(e.style.clipPath).toBe('');
    // A late frame must not revive it.
    timer.advance(1000);
    expect(ctl.busy).toBe(false);
  });

  it('dispose cancels a running batch the same way', () => {
    const timer = fakeClock();
    const board = fakeBoard(['a']);
    const ctl = new CursorSwarmController(timer.clock);
    ctl.attach(() => fakeCanvas().canvas, () => board.container, () => VP);
    ctl.build(items(1).map((it) => ({ ...it, id: 'a' })));
    timer.advance(200);
    ctl.dispose();
    expect(ctl.busy).toBe(false);
    expect(timer.pending).toBe(0);
    expect(board.els.get('a')!.style.clipPath).toBe('');
  });

  it('a new batch ends the one before it', () => {
    const timer = fakeClock();
    const board = fakeBoard(['a', 'b']);
    const ctl = new CursorSwarmController(timer.clock);
    ctl.attach(() => fakeCanvas().canvas, () => board.container, () => VP);
    const first = ctl.build(items(1).map((it) => ({ ...it, id: 'a' })));
    ctl.build(items(1).map((it) => ({ ...it, id: 'b' })));
    expect(first.finished).toBe(true);
    expect(timer.pending).toBe(1);
  });

  it('clamps a long frame gap so a paused tab resumes where it stopped', () => {
    const timer = fakeClock();
    const board = fakeBoard(['a']);
    const ctl = new CursorSwarmController(timer.clock);
    ctl.attach(() => fakeCanvas().canvas, () => board.container, () => VP);
    const run = ctl.build(items(1).map((it) => ({ ...it, id: 'a' })), { durationMs: 10000 });
    // One single 5 second gap advances at most 0.1 s of build time.
    timer.advance(5000, 5000);
    expect(run.finished).toBe(false);
  });

  it('an empty batch finishes at once and schedules nothing', () => {
    const timer = fakeClock();
    const ctl = new CursorSwarmController(timer.clock);
    ctl.attach(() => null, () => null, () => VP);
    const run = ctl.build([]);
    expect(run.finished).toBe(true);
    expect(timer.pending).toBe(0);
    expect(ctl.busy).toBe(false);
  });

  it('works when attached before the board and its canvas exist', () => {
    const timer = fakeClock();
    let board: ReturnType<typeof fakeBoard> | null = null;
    const ctl = new CursorSwarmController(timer.clock);
    ctl.attach(() => null, () => (board ? board.container : null), () => VP);
    expect(() => ctl.build(items(2).map((it, i) => ({ ...it, id: `x${i}` })))).not.toThrow();
    board = fakeBoard(['x0', 'x1']);
    timer.advance(60000);
    expect(ctl.busy).toBe(false);
  });

  it('reduced motion completes at once and touches nothing', () => {
    (globalThis as { window?: unknown }).window = { matchMedia: () => ({ matches: true }), devicePixelRatio: 1 };
    expect(prefersReducedMotion()).toBe(true);
    const timer = fakeClock();
    const board = fakeBoard(['a']);
    const ctl = new CursorSwarmController(timer.clock);
    ctl.attach(() => fakeCanvas().canvas, () => board.container, () => VP);
    const run = ctl.build(items(1).map((it) => ({ ...it, id: 'a' })));
    expect(run.finished).toBe(true);
    expect(timer.pending).toBe(0);
    expect(board.els.get('a')!.style.clipPath).toBe('');
  });
});
