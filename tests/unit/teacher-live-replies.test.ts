import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseAgentReply } from '../../services/ai/teacherAgent/schema';
import { parseLessonPlan } from '../../services/ai/teacherAgent/agent';
import { normalizeAction, normalizePlan } from '../../services/ai/teacherAgent/normalize';
import { compactLessonMessages } from '../../api/ai/providers';
import { PLAN_SYSTEM_START } from '../../shared/ai/teacherPrompts';

// Sanitized raw replies saved from live keyless endpoints (no keys, no headers).
function fixture(name: string): { text: string } {
  const url = new URL(`../fixtures/teacher-live/${name}`, import.meta.url);
  return JSON.parse(readFileSync(fileURLToPath(url), 'utf8'));
}

describe('near-miss action shapes from live models', () => {
  it('unwraps an action written as a single named object', () => {
    const out = normalizeAction({ card: { kind: 'concept', title: 'الكلوروبلاست', body: 'عضو يحدث فيه البناء الضوئي', region: 'left' } }) as Record<string, unknown>;
    expect(out.type).toBe('card');
    expect(out.kind).toBe('concept');
    expect(out.region).toBe('left');
  });

  it('maps op, sticky and points names onto the schema', () => {
    const note = normalizeAction({ op: 'sticky', text: 'ملاحظة', region: 'middle' }) as Record<string, unknown>;
    expect(note.type).toBe('note');
    expect(note.region).toBe('center');
    const card = normalizeAction({ type: 'card', kind: 'list', title: 'متطلبات', points: ['ضوء', 'ماء'] }) as Record<string, unknown>;
    expect(card.kind).toBe('bullets');
    expect(card.items).toEqual(['ضوء', 'ماء']);
  });

  it('leaves an unknown shape alone so the schema drops it', () => {
    const raw = { type: 'star', x: 1 };
    expect(normalizeAction(raw)).toBe(raw);
  });

  it('maps pages named slides and points named bullets in a plan', () => {
    const plan = normalizePlan({ title: 'ت', slides: [{ name: 'أ', bullets: ['نقطة'] }] }) as { pages: { title: string; points: string[] }[] };
    expect(plan.pages[0]).toEqual({ name: 'أ', title: 'أ', bullets: ['نقطة'], points: ['نقطة'] });
  });
});

describe('saved live replies from the lesson run', () => {
  it('reads a page whose actions are wrapped by name (blockrun page 3)', () => {
    const reply = parseAgentReply(fixture('blockrun-page-wrapped.json').text);
    expect(reply.malformed).toBe(false);
    expect(reply.actions.length).toBeGreaterThanOrEqual(5);
    expect(reply.actions.some((a) => a.type === 'addPage')).toBe(true);
    expect(reply.actions.filter((a) => a.type === 'card').length).toBeGreaterThanOrEqual(4);
    expect(reply.dropped).toBeLessThanOrEqual(1);
  });

  it('reads a flat page with title, concept, definition, bullets and example cards (blockrun page 2)', () => {
    const reply = parseAgentReply(fixture('blockrun-page-flat.json').text);
    expect(reply.malformed).toBe(false);
    expect(reply.dropped).toBe(0);
    expect(reply.actions.filter((a) => a.type === 'card').length).toBeGreaterThanOrEqual(4);
  });

  it('reads the lesson outline from both endpoints', () => {
    const blockrun = parseLessonPlan(fixture('blockrun-plan.json').text);
    const pollinations = parseLessonPlan(fixture('pollinations-plan.json').text);
    expect(blockrun?.pages.length).toBeGreaterThanOrEqual(3);
    expect(pollinations?.pages.length).toBeGreaterThanOrEqual(3);
  });
});

describe('compact free-provider path', () => {
  it('keeps a lesson plan request instead of swapping in the legacy ops prompt', () => {
    const messages = [
      { role: 'system', content: `${PLAN_SYSTEM_START} Reply with ONE JSON object.` },
      { role: 'user', content: 'درس عن البناء الضوئي للصف الخامس' },
    ] as Parameters<typeof compactLessonMessages>[0];
    expect(compactLessonMessages(messages)).toBe(messages);
  });

  it('still swaps a request that carries no teacher marker', () => {
    const messages = [
      { role: 'system', content: 'Some other system prompt' },
      { role: 'user', content: 'درس' },
    ] as Parameters<typeof compactLessonMessages>[0];
    const out = compactLessonMessages(messages);
    expect(out).not.toBe(messages);
    expect(out[0].content.startsWith(PLAN_SYSTEM_START)).toBe(false);
  });
});
