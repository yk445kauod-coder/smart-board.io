import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  agentFx,
  beatStarts,
  createFxBus,
  defaultEffectsFor,
  reduceMotion,
  sanitizeBeats,
  scheduleBeats,
  type FxBeat,
  type FxEffect,
} from '../../services/ai/teacherAgent/agentFx';
import {
  FALLBACK_SAFE_INSETS,
  createAgentCameraGate,
  cinematicSteps,
  easeInOutCubic,
  fitZoom,
  lookAheadRect,
  readSafeInsets,
  setSafeInsetsSource,
  applyTourSteps,
  tweenViewports,
  viewportForInsets,
  READABLE_ZOOM,
  type SafeInsets,
} from '../../services/ai/teacherAgent/cameraTour';
import { buildRepairUser, runAgentTurn, summarizeBoard, type AgentContext } from '../../services/ai/teacherAgent/agent';
import type { AgentBoard } from '../../services/ai/teacherAgent/executor';
import { MAX_ZOOM, MIN_ZOOM } from '../../services/ai/teacherAgent/camera';

const NO_INSETS: SafeInsets = { top: 0, right: 0, bottom: 0, left: 0 };
const SCREEN = { w: 1440, h: 900 };

describe('effects bus', () => {
  it('delivers events to every listener and stops after unsubscribe', () => {
    const bus = createFxBus();
    const seen: string[] = [];
    const off = bus.subscribe((e) => seen.push(`a:${e.kind}`));
    bus.subscribe((e) => seen.push(`b:${e.kind}`));
    bus.emit({ kind: 'pulse' });
    off();
    bus.emit({ kind: 'stamp' });
    expect(seen).toEqual(['a:pulse', 'b:pulse', 'b:stamp']);
    expect(bus.listenerCount()).toBe(1);
  });

  it('keeps going when one listener throws', () => {
    const bus = createFxBus();
    const seen: number[] = [];
    bus.subscribe(() => {
      throw new Error('broken');
    });
    bus.subscribe((e) => seen.push(e.id));
    bus.emit({ kind: 'appear' });
    expect(seen).toHaveLength(1);
    expect(agentFx.listenerCount()).toBe(0);
  });
});

describe('beat parsing and sequencing', () => {
  it('drops unknown kinds and bad rectangles, keeps numeric strings, clamps durations', () => {
    const beats = sanitizeBeats([
      { effects: [{ kind: 'spotlight', target: 'n1', ms: '300' }, { kind: 'explode' }, { kind: 'pulse', rect: { x: 1, y: 1, w: -4, h: 9 } }] },
      { effects: [{ kind: 'shake', ms: 99999 }] },
      'junk',
      { effects: [] },
    ]);
    expect(beats).toHaveLength(2);
    expect(beats[0].effects).toEqual([{ kind: 'spotlight', target: 'n1', ms: 300 }, { kind: 'pulse' }]);
    expect(beats[1].effects[0].ms).toBe(2500);
  });

  it('caps the number of beats', () => {
    const many = Array.from({ length: 30 }, () => ({ effects: [{ kind: 'appear' }] }));
    expect(sanitizeBeats(many)).toHaveLength(12);
  });

  it('starts beats at cumulative delays, first beat at once', () => {
    const beats: FxBeat[] = [{ effects: [{ kind: 'appear' }] }, { delay: 300, effects: [{ kind: 'pulse' }] }, { effects: [{ kind: 'stamp' }] }];
    expect(beatStarts(beats)).toEqual([0, 300, 1000]);
  });

  it('plays beats in order and cancels the ones not yet played', () => {
    vi.useRealTimers();
    const bus = createFxBus();
    const order: string[] = [];
    bus.subscribe((e) => order.push(e.kind));
    const timers: Array<{ fn: () => void; ms: number; done: boolean }> = [];
    const cancel = scheduleBeats(
      [{ effects: [{ kind: 'spotlight' }] }, { delay: 200, effects: [{ kind: 'drawOn' }] }, { delay: 500, effects: [{ kind: 'stamp' }] }],
      {
        bus,
        setTimer: (fn, ms) => {
          const t = { fn, ms, done: false };
          timers.push(t);
          return t;
        },
        clearTimer: (h) => {
          (h as { done: boolean }).done = true;
        },
      },
    );
    expect(order).toEqual(['spotlight']);
    expect(timers.map((t) => t.ms)).toEqual([200, 700]);
    timers[0].fn();
    cancel();
    timers[1].fn();
    expect(order).toEqual(['spotlight', 'drawOn']);
    expect(timers.every((t) => t.done)).toBe(true);
  });

  it('turns moving effects into still ones with reduced motion', () => {
    const bus = createFxBus();
    const kinds: FxEffect[] = [];
    bus.subscribe((e) => kinds.push(e));
    scheduleBeats([{ effects: [{ kind: 'laserTrail', ms: 900 }, { kind: 'shake' }, { kind: 'spotlight', ms: 400 }] }], { bus, reducedMotion: true });
    expect(kinds.map((e) => e.kind)).toEqual(['appear', 'stamp', 'spotlight']);
    expect(kinds.every((e) => e.ms === 0 || e.ms === undefined)).toBe(true);
    expect(reduceMotion({ kind: 'drawOn' }).kind).toBe('appear');
  });

  it('gives default effects for what changed when the reply sent none', () => {
    expect(defaultEffectsFor(['annotate', 'delete', 'text']).map((e) => e.kind)).toEqual(['drawOn', 'disappear', 'appear']);
    expect(defaultEffectsFor(['move', 'move', 'arrange'])).toEqual([{ kind: 'laserTrail' }]);
  });
});

describe('camera: insets, framing and readable floor', () => {
  afterEach(() => setSafeInsetsSource(null));

  it('falls back to a bottom dock when no source is registered or the source throws', () => {
    expect(readSafeInsets()).toEqual(FALLBACK_SAFE_INSETS);
    setSafeInsetsSource(() => {
      throw new Error('nope');
    });
    expect(readSafeInsets()).toEqual(FALLBACK_SAFE_INSETS);
    setSafeInsetsSource(() => ({ bottom: 9999, top: -4, left: 'x' as unknown as number }));
    expect(readSafeInsets()).toEqual({ top: 0, right: 0, bottom: 400, left: 0 });
  });

  it('centres the frame in the visible area and keeps the aspect ratio', () => {
    const insets: SafeInsets = { top: 0, right: 0, bottom: 200, left: 0 };
    const rect = { x: 100, y: 100, w: 800, h: 400 };
    const view = viewportForInsets(rect, SCREEN, insets);
    const cx = (rect.x + rect.w / 2) * view.zoom + view.x;
    const cy = (rect.y + rect.h / 2) * view.zoom + view.y;
    expect(cx).toBeCloseTo(SCREEN.w / 2, 6);
    expect(cy).toBeCloseTo((SCREEN.h - 200) / 2, 6);
    expect(view.zoom).toBeCloseTo(fitZoom(rect, SCREEN, insets), 9);
    // The framed rectangle fits inside the visible area.
    expect(rect.w * view.zoom).toBeLessThanOrEqual(SCREEN.w);
    expect((SCREEN.h - 200) - rect.h * view.zoom).toBeGreaterThanOrEqual(0);
  });

  it('push-ins never go below the readable zoom, a wide shot may', () => {
    const huge = { x: 0, y: 0, w: 4000, h: 3000 };
    const pushIn = viewportForInsets(huge, SCREEN, NO_INSETS, MAX_ZOOM, READABLE_ZOOM);
    const wide = viewportForInsets(huge, SCREEN, NO_INSETS, MAX_ZOOM, MIN_ZOOM);
    expect(pushIn.zoom).toBeCloseTo(READABLE_ZOOM, 9);
    expect(wide.zoom).toBeLessThan(READABLE_ZOOM);
    expect(wide.zoom).toBeGreaterThanOrEqual(MIN_ZOOM);
  });

  it('a spread of elements becomes wide, push-in, recap; one element is a single frame', () => {
    const spread = [
      { x: 40, y: 40, w: 300, h: 200 },
      { x: 3400, y: 600, w: 300, h: 200 },
      { x: 1800, y: 300, w: 200, h: 150 },
    ];
    const steps = cinematicSteps(spread, SCREEN, NO_INSETS);
    expect(steps).toHaveLength(1 + 3 + 1);
    // Close together, the same elements fit at readable size: one frame.
    expect(cinematicSteps([{ x: 40, y: 40, w: 300, h: 200 }, { x: 500, y: 300, w: 300, h: 200 }], SCREEN, NO_INSETS)).toHaveLength(1);
    expect(steps[0]).toMatchObject({ kind: 'frame' });
    expect(steps[steps.length - 1]).toMatchObject({ kind: 'frame' });
    expect(cinematicSteps([spread[0]], SCREEN, NO_INSETS)).toHaveLength(1);
    expect(cinematicSteps([], SCREEN, NO_INSETS)).toEqual([]);
  });

  it('applying the tour lands on each element in turn', () => {
    const spread = [{ x: 40, y: 40, w: 300, h: 200 }, { x: 3400, y: 600, w: 300, h: 200 }];
    const steps = cinematicSteps(spread, SCREEN, NO_INSETS);
    const start = { x: 0, y: 0, zoom: 1 };
    const first = applyTourSteps(start, [steps[1]], SCREEN, NO_INSETS);
    expect(first.zoom).toBeGreaterThanOrEqual(READABLE_ZOOM - 1e-9);
    const last = applyTourSteps(start, steps, SCREEN, NO_INSETS);
    expect(last.zoom).toBeLessThan(READABLE_ZOOM);
  });
});

describe('camera: smoothing, look-ahead and the return gate', () => {
  it('eases in and out and tweens land on the target', () => {
    expect(easeInOutCubic(0)).toBe(0);
    expect(easeInOutCubic(1)).toBe(1);
    expect(easeInOutCubic(0.5)).toBeCloseTo(0.5, 9);
    const frames = tweenViewports({ x: 0, y: 0, zoom: 1 }, { x: 100, y: -50, zoom: 2 }, 8);
    expect(frames).toHaveLength(8);
    expect(frames[7]).toEqual({ x: 100, y: -50, zoom: 2 });
    expect(frames[0].x).toBeLessThan(frames[3].x);
  });

  it('look-ahead leans toward the next element without changing the size', () => {
    const a = { x: 0, y: 0, w: 100, h: 100 };
    const b = { x: 1000, y: 0, w: 100, h: 100 };
    const led = lookAheadRect(a, b, 0.3);
    expect(led.w).toBe(100);
    expect(led.x).toBeCloseTo(300, 9);
    expect(lookAheadRect(a, b, 9).x).toBeCloseTo(500, 9);
  });

  it('a manual pan pauses the agent camera until the member taps return', () => {
    const gate = createAgentCameraGate(4000);
    expect(gate.mayMove(0)).toBe(true);
    gate.noteUserMove(10_000);
    expect(gate.mayMove(10_500)).toBe(false);
    expect(gate.showReturnChip()).toBe(true);
    expect(gate.mayMove(20_000)).toBe(false);
    gate.returnToAgent();
    expect(gate.mayMove(20_001)).toBe(true);
    expect(gate.showReturnChip()).toBe(false);
  });
});

describe('digest and repair round', () => {
  const context: AgentContext = { subject: 'Science', language: 'en', topic: 'Plants' };
  const board = (): AgentBoard => ({
    active: 0,
    pages: [{
      id: 'p1',
      name: 'Page 1',
      nodes: [
        { id: 'n1', type: 'note', position: { x: 10, y: 10 }, data: { content: 'Plants', type: 'note' } },
        { id: 'n2', type: 'note', position: { x: 400, y: 10 }, data: { content: 'Roots', type: 'note' } },
      ],
      edges: [],
    }],
  });

  it('the summary is the same for the same board', () => {
    expect(summarizeBoard(board(), false)).toBe(summarizeBoard(board(), false));
    expect(summarizeBoard(board(), false)).toContain('n1');
  });

  it('the repair prompt names the failed actions but leaves out raw error text', () => {
    const text = buildRepairUser('Teacher request: x', '{"actions":[]}', ['move: unknown id nope', 'x'.repeat(300)], false);
    expect(text).toContain('move: unknown id nope');
    expect(text).not.toContain('x'.repeat(200));
    expect(text).toContain('ONE corrected JSON object');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('a failed batch gets one repair round and the repaired batch is used', async () => {
    const first = JSON.stringify({ explanation: 'Moving it.', actions: [{ type: 'move', id: 'missing-box', dx: 10, dy: 10 }] });
    const second = JSON.stringify({ explanation: 'Added a fact.', actions: [{ type: 'text', text: 'Roots drink water', x: 200, y: 300 }] });
    const replies = [first, second];
    const sse = (text: string): Response => {
      const frame = `event: done\ndata: ${JSON.stringify({ text })}\n\n`;
      return new Response(new ReadableStream({
        start(c) {
          c.enqueue(new TextEncoder().encode(frame));
          c.close();
        },
      }), { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
    };
    const fetchMock = vi.fn(async () => sse(replies.shift() ?? '{"actions":[]}'));
    vi.stubGlobal('fetch', fetchMock);
    const result = await runAgentTurn({ message: 'Add a fact about roots', context, board: board() });
    expect(fetchMock.mock.calls.length).toBe(2);
    expect(result.applied).toBe(1);
    expect(result.skipped).toBe(0);
    expect(result.explanation).toBe('Added a fact.');
    expect(result.beats?.[0]?.effects.length).toBeGreaterThan(0);
  });
});
