import { describe, expect, it } from 'vitest';
import { normalizeCanvasAction, normalizeSource } from '../../services/ai/teacherAgent/canvas/schema';
import { AgentAction } from '../../services/ai/teacherAgent/schema';
import { sourceBadge, openSourceDetail, noteActionPrompt, NOTE_ACTION_EVENT } from '../../services/ai/teacherAgent/canvas/sources';
import { NOOP_SWARM, playBuild, resolveSwarm, type SwarmLike } from '../../services/ai/teacherAgent/canvas/choreo';
import type { BuildStep } from '../../services/ai/teacherAgent/canvas/types';

describe('canvas schema normalisation', () => {
  it('maps layout near misses to the known layouts', () => {
    const layoutOf = (layout: string) => normalizeCanvasAction({ type: 'canvas', layout, items: ['a'] })?.layout;
    expect(layoutOf('mind map')).toBe('mindmap');
    expect(layoutOf('Mind-Map')).toBe('mindmap');
    expect(layoutOf('flowchart')).toBe('flow');
    expect(layoutOf('columns')).toBe('kanban');
    expect(layoutOf('2x2')).toBe('matrix');
    expect(layoutOf('concept_map')).toBe('concept');
    expect(layoutOf('themes')).toBe('cluster');
  });

  it('reads items given as strings, objects with text or title, and children under other keys', () => {
    const spec = normalizeCanvasAction({
      type: 'canvas',
      layout: 'mindmap',
      title: ' النبات ',
      items: [
        { title: 'Roots', points: ['Water', { label: 'Minerals' }] },
        { t: 'Leaves', subs: [{ text: 'Chlorophyll', children: [{ text: 'deep' }] }] },
        'Stem',
      ],
    });
    expect(spec).not.toBeNull();
    expect(spec?.title).toBe('النبات');
    expect(spec?.items.map((i) => i.text)).toEqual(['Roots', 'Leaves', 'Stem']);
    expect(spec?.items[0].children.map((c) => c.text)).toEqual(['Water', 'Minerals']);
    expect(spec?.items[1].children[0].children.map((c) => c.text)).toEqual(['deep']);
  });

  it('returns null for empty or non-object input, and never throws', () => {
    expect(normalizeCanvasAction(null)).toBeNull();
    expect(normalizeCanvasAction('canvas')).toBeNull();
    expect(normalizeCanvasAction({ type: 'canvas', items: [] })).toBeNull();
    expect(normalizeCanvasAction({ type: 'canvas', items: [{}, null, 3] })?.items.length).toBe(1);
  });

  it('caps the number of items and trims long text', () => {
    const many = Array.from({ length: 60 }, (_, i) => `item ${i}`);
    expect(normalizeCanvasAction({ type: 'canvas', items: many })?.items.length).toBe(24);
    const long = normalizeCanvasAction({ type: 'canvas', items: ['x'.repeat(300)] });
    expect((long?.items[0].text.length ?? 0)).toBeLessThanOrEqual(110);
  });

  it('reads links as pairs or objects, by index or by text, and drops self links', () => {
    const spec = normalizeCanvasAction({
      type: 'canvas',
      layout: 'concept',
      items: ['Sun', 'Leaf', 'Sugar'],
      links: [[0, 1, 'light'], { from: 'Leaf', to: 'Sugar', label: 'makes' }, [2, 2], [0, 9]],
    });
    expect(spec?.links).toEqual([
      { from: 0, to: 1, label: 'light' },
      { from: 1, to: 2, label: 'makes' },
    ]);
  });

  it('reads page references from numbers, strings and objects', () => {
    expect(normalizeSource(3)).toEqual({ page: 3 });
    expect(normalizeSource('p. 7')).toEqual({ page: 7 });
    expect(normalizeSource('page 12')).toEqual({ page: 12 });
    expect(normalizeSource('ص 5')).toEqual({ page: 5 });
    expect(normalizeSource('Chapter 2 intro')).toEqual({ section: 'Chapter 2 intro' });
    expect(normalizeSource({ doc: 'bio.pdf', page: '4' })).toEqual({ doc: 'bio.pdf', page: 4 });
    expect(normalizeSource(undefined)).toBeUndefined();
  });

  it('the agent action union accepts a canvas action and keeps its fields', () => {
    const parsed = AgentAction.safeParse({ type: 'canvas', layout: 'flow', items: ['a', 'b'] });
    expect(parsed.success).toBe(true);
    if (parsed.success) expect((parsed.data as { layout?: string }).layout).toBe('flow');
  });
});

describe('canvas source badges and quick actions', () => {
  it('shows the document and page, in Arabic digits for Arabic boards', () => {
    expect(sourceBadge({ doc: 'bio.pdf', page: 4 }, false)).toEqual({ label: 'bio.pdf · p. 4', doc: 'bio.pdf', page: 4, openable: true });
    expect(sourceBadge({ doc: 'bio.pdf', page: 12 }, true)?.label).toBe('bio.pdf · ص ١٢');
  });

  it('a section-only source is shown but cannot open a page', () => {
    const badge = sourceBadge({ section: 'الفصل الأول' }, true);
    expect(badge?.label).toBe('الفصل الأول');
    expect(badge?.openable).toBe(false);
    expect(openSourceDetail(badge!)).toBeNull();
  });

  it('a note without a source has no badge', () => {
    expect(sourceBadge(undefined, false)).toBeNull();
    expect(sourceBadge({}, false)).toBeNull();
  });

  it('the open event carries the document and page', () => {
    const badge = sourceBadge({ doc: 'bio.pdf', page: 4 }, false)!;
    expect(openSourceDetail(badge)).toEqual({ doc: 'bio.pdf', page: 4 });
  });

  it('quick actions become a question for the teacher, in the board language', () => {
    expect(noteActionPrompt('explain', '  الماء   يمتص  ', true)).toContain('الماء يمتص');
    expect(noteActionPrompt('expand', 'Water', false)).toMatch(/^Expand this note/);
    expect(NOTE_ACTION_EVENT).toBe('smartboard:note-action');
  });
});

describe('canvas choreography hook', () => {
  const steps: BuildStep[] = [
    { id: 'b', kind: 'sticky', rect: { x: 0, y: 0, w: 1, h: 1 }, color: '#fff', durationMs: 260, order: 2 },
    { id: 'a', kind: 'frame', rect: { x: 0, y: 0, w: 1, h: 1 }, color: '#fff', durationMs: 520, order: 1 },
  ];

  it('plays the steps in build order with box, colour and duration', () => {
    const calls: Array<[unknown, unknown]> = [];
    const swarm: SwarmLike = { build: (target, opts) => { calls.push([target, opts]); } };
    expect(playBuild(steps, swarm)).toBe(2);
    expect(calls.map((c) => (c[1] as { kind: string }).kind)).toEqual(['frame', 'sticky']);
    expect((calls[0][1] as { durationMs: number }).durationMs).toBe(520);
  });

  it('without a swarm mounted the no-op fallback is used and nothing throws', () => {
    expect(resolveSwarm(undefined)).toBe(NOOP_SWARM);
    expect(resolveSwarm({})).toBe(NOOP_SWARM);
    expect(() => playBuild(steps)).not.toThrow();
  });

  it('a failing swarm does not stop the other steps', () => {
    let count = 0;
    const swarm: SwarmLike = { build: () => { count++; if (count === 1) throw new Error('boom'); } };
    expect(playBuild(steps, swarm)).toBe(1);
    expect(count).toBe(2);
  });
});
