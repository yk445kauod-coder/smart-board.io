import { describe, expect, it } from 'vitest';
import {
  anchorPoint, attachEdge, chooseSides, handleIdFor, sideFromHandle, spanRect,
} from '../../services/ai/teacherAgent/canvas/connectors';
import type { Rect } from '../../services/ai/teacherAgent/layout';

const box = (x: number, y: number, w = 200, h = 100): Rect => ({ x, y, w, h });

const onBoundary = (p: { x: number; y: number }, r: Rect): boolean => {
  const onX = Math.abs(p.x - r.x) < 1e-6 || Math.abs(p.x - (r.x + r.w)) < 1e-6;
  const onY = Math.abs(p.y - r.y) < 1e-6 || Math.abs(p.y - (r.y + r.h)) < 1e-6;
  const inX = p.x >= r.x - 1e-6 && p.x <= r.x + r.w + 1e-6;
  const inY = p.y >= r.y - 1e-6 && p.y <= r.y + r.h + 1e-6;
  return inX && inY && (onX || onY);
};

describe('canvas connectors: attachment', () => {
  it('attaches left-to-right boxes on the facing horizontal sides', () => {
    expect(chooseSides(box(0, 0), box(400, 20))).toEqual({ sourceSide: 'right', targetSide: 'left' });
    expect(chooseSides(box(400, 0), box(0, 20))).toEqual({ sourceSide: 'left', targetSide: 'right' });
  });

  it('attaches top-to-bottom boxes on the vertical sides when the gap is vertical', () => {
    expect(chooseSides(box(0, 0), box(10, 300))).toEqual({ sourceSide: 'bottom', targetSide: 'top' });
    expect(chooseSides(box(0, 300), box(10, 0))).toEqual({ sourceSide: 'top', targetSide: 'bottom' });
  });

  it('every anchor point sits on the boundary of its box', () => {
    const r = box(100, 50, 240, 120);
    for (const side of ['top', 'right', 'bottom', 'left'] as const) {
      expect(onBoundary(anchorPoint(r, side), r)).toBe(true);
    }
  });

  it('an attached edge starts on the source side and ends on the target side', () => {
    const from = box(0, 0);
    const to = box(500, 300);
    const att = attachEdge(from, to);
    expect(onBoundary(anchorPoint(from, att.sourceSide), from)).toBe(true);
    expect(onBoundary(anchorPoint(to, att.targetSide), to)).toBe(true);
    expect(att.sourceHandle).toBe(handleIdFor('out', att.sourceSide));
    expect(att.targetHandle).toBe(handleIdFor('in', att.targetSide));
  });

  it('handle ids round-trip to a side, and foreign ids are rejected', () => {
    expect(sideFromHandle('out-top')).toBe('top');
    expect(sideFromHandle('in-left')).toBe('left');
    expect(sideFromHandle('target')).toBeNull();
    expect(sideFromHandle(null)).toBeNull();
  });

  it('the connector build box spans both attachment points', () => {
    const r = spanRect({ x: 10, y: 80 }, { x: 110, y: 20 });
    expect(r).toEqual({ x: 10, y: 20, w: 100, h: 60 });
  });
});
