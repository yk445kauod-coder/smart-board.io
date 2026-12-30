import { CursorSwarmController } from '../../components/CursorSwarm/controller';
import { describe, it, expect } from 'vitest';
import {
  planElement,
  planFlight,
  perimeterPoint,
  elementDurationMs,
  cursorCount,
  seededRandom,
  pointOnPath,
  cursorPose,
  planProgress,
  MIN_ELEMENT_MS,
  MAX_ELEMENT_MS,
} from '../../components/CursorSwarm/geometry';
import { startSwarm, staggerStarts, type CursorDraw, type SwarmHost, type SwarmItem } from '../../components/CursorSwarm/engine';

/** Fake clock: frames run only when the test advances time. */
function fakeHost(stepMs = 16) {
  let now = 0;
  let nextId = 1;
  const queue = new Map<number, () => void>();
  const log = {
    reveals: [] as { id: string; p: number }[],
    cleared: [] as string[],
    dones: 0,
    lastDraw: [] as CursorDraw[],
    drawCalls: 0,
  };
  const host: SwarmHost = {
    now: () => now,
    schedule: (cb) => {
      const id = nextId++;
      queue.set(id, cb);
      return id;
    },
    cancel: (h) => {
      queue.delete(h);
    },
    reveal: (id, _dir, p) => log.reveals.push({ id, p }),
    clearReveal: (id) => log.cleared.push(id),
    draw: (c) => {
      log.drawCalls += 1;
      log.lastDraw = c.map((d) => ({ ...d }));
    },
    done: () => {
      log.dones += 1;
    },
  };
  const step = (): void => {
    now += stepMs;
    const pending = [...queue.entries()];
    queue.clear();
    for (const [, cb] of pending) cb();
  };
  return { host, log, step, pendingCount: () => queue.size };
}

const items: SwarmItem[] = [
  { id: 'a', kind: 'text', rect: { x: 0, y: 0, w: 300, h: 120 } },
  { id: 'b', kind: 'card', rect: { x: 400, y: 0, w: 200, h: 200 } },
  { id: 'c', kind: 'image', rect: { x: 0, y: 300, w: 240, h: 180 } },
];

describe('cursor swarm geometry', () => {
  it('keeps element time between 0.6 and 2.5 seconds and scales it by speed', () => {
    expect(elementDurationMs({ x: 0, y: 0, w: 10, h: 10 })).toBeGreaterThanOrEqual(MIN_ELEMENT_MS);
    expect(elementDurationMs({ x: 0, y: 0, w: 2000, h: 2000 })).toBeLessThanOrEqual(MAX_ELEMENT_MS);
    const normal = elementDurationMs({ x: 0, y: 0, w: 300, h: 300 }, 1);
    const fast = elementDurationMs({ x: 0, y: 0, w: 300, h: 300 }, 2);
    expect(fast).toBeLessThan(normal);
  });

  it('keeps cursor counts between 20 and the device cap', () => {
    expect(cursorCount({ x: 0, y: 0, w: 5, h: 5 }, 40)).toBe(20);
    expect(cursorCount({ x: 0, y: 0, w: 2000, h: 2000 }, 40)).toBe(40);
    expect(cursorCount({ x: 0, y: 0, w: 2000, h: 2000 }, 20)).toBe(20);
  });

  it('walks the card outline clockwise and returns to the start', () => {
    const r = { x: 10, y: 20, w: 100, h: 50 };
    // Perimeter is 300: a third of the way is the top-right corner, half way the bottom-right, two thirds bottom-left-ish.
    expect(perimeterPoint(r, 0)).toEqual({ x: 10, y: 20 });
    const third = perimeterPoint(r, 1 / 3);
    expect(third.x).toBeCloseTo(110, 6);
    expect(third.y).toBeCloseTo(20, 6);
    const half = perimeterPoint(r, 0.5);
    expect(half.x).toBeCloseTo(110, 6);
    expect(half.y).toBeCloseTo(70, 6);
    const twoThirds = perimeterPoint(r, 2 / 3);
    expect(twoThirds.x).toBeCloseTo(60, 6);
    expect(twoThirds.y).toBeCloseTo(70, 6);
  });

  it('lands the flight exactly on its target and starts near the origin', () => {
    const rand = seededRandom(3);
    const start = { x: 0, y: 0 };
    const end = { x: 500, y: 200 };
    const f = planFlight(start, end, rand);
    const at1 = f(1);
    expect(at1.x).toBeCloseTo(end.x, 5);
    expect(at1.y).toBeCloseTo(end.y, 5);
    const at0 = f(0);
    expect(Math.hypot(at0.x - start.x, at0.y - start.y)).toBeLessThan(60);
  });

  it('plans one track per cursor with a stagger inside the first part of the element', () => {
    const rand = seededRandom(9);
    const plan = planElement({
      rect: items[1].rect,
      kind: 'card',
      origin: { x: 1000, y: 100 },
      count: 24,
      duration: 1500,
      rand,
    });
    expect(plan.tracks).toHaveLength(24);
    for (const t of plan.tracks) {
      expect(t.departMs).toBeGreaterThanOrEqual(0);
      expect(t.departMs).toBeLessThanOrEqual(1500 * 0.4);
    }
  });

  it('keeps reveal progress between 0 and 1 and never moves backwards', () => {
    const rand = seededRandom(5);
    const plan = planElement({ rect: items[0].rect, kind: 'text', origin: { x: 0, y: 0 }, count: 20, duration: 1000, rand });
    let prev = -1;
    for (let t = 0; t <= 1000; t += 50) {
      const p = planProgress(plan, t);
      expect(p).toBeGreaterThanOrEqual(0);
      expect(p).toBeLessThanOrEqual(1);
      expect(p).toBeGreaterThanOrEqual(prev);
      prev = p;
    }
    expect(planProgress(plan, 1000)).toBe(1);
  });

  it('follows a connector path by length', () => {
    const path = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }];
    expect(pointOnPath(path, 0.5)).toEqual({ x: 100, y: 0 });
    expect(pointOnPath(path, 1)).toEqual({ x: 100, y: 100 });
  });

  it('gives each cursor a pose inside the element while it draws', () => {
    const rand = seededRandom(11);
    const plan = planElement({ rect: items[2].rect, kind: 'image', origin: { x: 800, y: 400 }, count: 20, duration: 1200, rand });
    const track = plan.tracks[3];
    const p = cursorPose(plan, track, 900);
    expect(Number.isFinite(p.x)).toBe(true);
    expect(Number.isFinite(p.y)).toBe(true);
  });
});

describe('stagger', () => {
  it('starts elements in order and keeps the batch within its time budget', () => {
    const starts = staggerStarts([1000, 1000, 1000, 1000], 12000);
    expect(starts[0]).toBe(0);
    for (let i = 1; i < starts.length; i += 1) expect(starts[i]).toBeGreaterThan(starts[i - 1]);
    const long = staggerStarts(Array.from({ length: 200 }, () => 2000), 12000);
    expect(long[long.length - 1]).toBeLessThanOrEqual(12000);
  });
});

describe('startSwarm lifecycle', () => {
  it('plays a batch to the end, reveals every element and clears all masks', () => {
    const { host, log, step, pendingCount } = fakeHost();
    const run = startSwarm(items, { origin: { x: 900, y: 200 }, cap: 40, seed: 4 }, host);
    let guard = 0;
    while (!run.finished && guard < 2000) {
      step();
      guard += 1;
    }
    expect(run.finished).toBe(true);
    expect(log.dones).toBe(1);
    expect(log.cleared.sort()).toEqual(['a', 'b', 'c']);
    expect(pendingCount()).toBe(0);
    expect(log.lastDraw).toEqual([]);
    const aReveals = log.reveals.filter((r) => r.id === 'a').map((r) => r.p);
    // The last drawn frame is within a hair of full; the mask is then cleared, so nothing is left hidden.
    expect(aReveals[aReveals.length - 1]).toBeGreaterThan(0.99);
  });

  it('skip completes at once: masks cleared, done once, nothing scheduled afterwards', () => {
    const { host, log, step, pendingCount } = fakeHost();
    const run = startSwarm(items, { origin: { x: 900, y: 200 }, cap: 40, seed: 4 }, host);
    step();
    step();
    run.skip();
    expect(run.finished).toBe(true);
    expect(log.dones).toBe(1);
    expect(log.cleared.sort()).toEqual(['a', 'b', 'c']);
    expect(pendingCount()).toBe(0);
    const before = log.drawCalls;
    step();
    expect(log.drawCalls).toBe(before);
    run.skip();
    expect(log.dones).toBe(1);
  });

  it('reduced motion finishes immediately without reveals', () => {
    const { host, log } = fakeHost();
    const run = startSwarm(items, { origin: { x: 0, y: 0 }, reducedMotion: true }, host);
    expect(run.finished).toBe(true);
    expect(log.reveals).toHaveLength(0);
    expect(log.dones).toBe(1);
    expect(log.cleared.sort()).toEqual(['a', 'b', 'c']);
  });

  it('never draws more cursors than the device cap allows', () => {
    const { host, log, step } = fakeHost();
    startSwarm(items, { origin: { x: 900, y: 200 }, cap: 20, seed: 2 }, host);
    for (let i = 0; i < 60; i += 1) {
      step();
      expect(log.lastDraw.length).toBeLessThanOrEqual(20 * items.length);
    }
  });

  it('does not jump when frames are paused (tab hidden) and resumed', () => {
    const { host, log, step } = fakeHost(16);
    // A tab that was hidden for a minute: the clock jumps, but each frame counts at most 100 ms.
    let now = 0;
    host.now = () => now;
    const run = startSwarm([items[0]], { origin: { x: 0, y: 0 }, seed: 1 }, host);
    now = 60000;
    step();
    now = 120000;
    step();
    expect(run.finished).toBe(false);
    expect(log.dones).toBe(0);
    // 200 ms of counted time is far below the element's 600 ms minimum, so nothing is revealed yet.
    expect(log.reveals.every((r) => r.p < 0.5)).toBe(true);
  });
});

describe('controller attach timing (regression)', () => {
  // The board mounts after the home and onboarding screens, so the controller is attached first and
  // the canvas only exists later. Reading the elements at attach time left the canvas null: no cursors, no masks.
  function fakeCanvas() {
    const counts = { fills: 0 };
    const ctx = new Proxy({} as Record<string, unknown>, {
      get: (_t, key) => {
        if (key === 'fill') return () => { counts.fills += 1; };
        return () => undefined;
      },
      set: () => true,
    });
    return {
      clientWidth: 1440,
      clientHeight: 855,
      width: 1440,
      height: 855,
      getContext: () => ctx,
      counts,
    };
  }

  it('draws cursors when the canvas mounts after the controller was attached', async () => {
    let canvas: ReturnType<typeof fakeCanvas> | null = null;
    const controller = new CursorSwarmController();
    controller.attach(() => canvas as unknown as HTMLCanvasElement | null, () => null, () => ({ x: 0, y: 0, zoom: 1 }));
    canvas = fakeCanvas();
    controller.build(
      [{ id: 'card-1', kind: 'card', rect: { x: 100, y: 100, w: 220, h: 140 } }],
      { origin: { x: 1200, y: 300 }, seed: 3 },
    );
    await new Promise((r) => setTimeout(r, 120));
    expect(canvas.counts.fills).toBeGreaterThan(0);
    controller.dispose();
  });
});
