import { describe, expect, it } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseAgentReply } from '../../services/ai/teacherAgent/schema';
import { applyAgentActions, type AgentBoard } from '../../services/ai/teacherAgent/executor';
import { MAX_READ_ROUNDS, readReply, runToolLoop, stageCalls, type Ask } from '../../services/ai/teacherAgent/toolLoop';
import { buildToolSystem, SYSTEM_PROMPT_BUDGET_CHARS } from '../../services/ai/teacherAgent/agent';
import { agentRegistry } from '../../services/ai/teacherAgent/tools';
import { toolPromptLines } from '../../services/ai/teacherAgent/tools/prompt';

const board = (): AgentBoard => ({
  active: 0,
  pages: [{ id: 'p1', name: 'Page 1', nodes: [{ id: 'n1', type: 'note', position: { x: 10, y: 10 }, data: { content: 'Plants', type: 'note' } }], edges: [] }],
});

/** A scripted model: each call takes the next reply (null = no answer). */
function scripted(replies: Array<string | null>) {
  const calls: Array<{ system: string; user: string }> = [];
  let i = 0;
  const ask: Ask = async (system, user) => {
    calls.push({ system, user });
    return i < replies.length ? replies[i++] : null;
  };
  return { ask, calls };
}

const toolReply = (explanation: string, calls: Array<{ tool: string; args: Record<string, unknown> }>) =>
  JSON.stringify({ explanation, calls });
const LEGACY = 'L';
const SYS = 'S';

function loop(replies: Array<string | null>) {
  const s = scripted(replies);
  return { s, run: () => runToolLoop({ system: SYS, legacySystem: LEGACY, user: 'U', board: board(), isAr: false, first: s.ask, next: s.ask }) };
}

describe('tool format reads', () => {
  it('runs a read tool, sends its result back, then applies the action batch', async () => {
    const { s, run } = loop([
      toolReply('Look first', [{ tool: 'board.get_world', args: {} }]),
      toolReply('Added', [{ tool: 'board.text', args: { text: 'Hi', x: 200, y: 120 } }]),
    ]);
    const out = await run();
    expect(out.readRounds).toBe(1);
    expect(out.fellBack).toBe(false);
    expect(out.reply?.actions.map((a) => a.type)).toEqual(['text']);
    expect(s.calls[1].system).toBe(SYS);
    expect(s.calls[1].user).toContain('Results of the read tools');
    expect(s.calls[1].user).toContain('board.get_world:');
  });

  it('stops after the read-round limit and uses the last reply', async () => {
    const read = toolReply('again', [{ tool: 'board.get_world', args: {} }]);
    const { s, run } = loop([read, read, read, read]);
    const out = await run();
    expect(out.readRounds).toBe(MAX_READ_ROUNDS);
    expect(s.calls.length).toBe(MAX_READ_ROUNDS + 1);
    expect(out.reply?.actions).toEqual([]);
  });

  it('accepts a near-miss tool name and resolves it', async () => {
    const { run } = loop([toolReply('ok', [{ tool: 'Board-Text', args: { text: 'Hi', x: 1, y: 2 } }])]);
    const out = await run();
    expect(out.reply?.actions[0]?.type).toBe('text');
    expect(out.reply?.malformed).toBe(false);
  });

  it('refuses a bad tool name and asks once for a corrected batch', async () => {
    const { s, run } = loop([
      toolReply('bad', [{ tool: 'board.fly', args: {} }]),
      toolReply('fixed', [{ tool: 'board.text', args: { text: 'Hi', x: 1, y: 2 } }]),
    ]);
    const out = await run();
    expect(out.reply?.actions.length).toBe(1);
    expect(out.reply?.malformed).toBe(false);
    expect(s.calls[1].user).toContain('refused');
  });

  it('marks the reply malformed when the corrected batch is also bad', async () => {
    const bad = toolReply('bad', [{ tool: 'board.fly', args: {} }]);
    const { run } = loop([bad, bad]);
    const out = await run();
    expect(out.reply?.malformed).toBe(true);
    expect(out.reply?.actions).toEqual([]);
  });
});

describe('all or nothing', () => {
  it('one bad call in a batch stages nothing', () => {
    const r = stageCalls(agentRegistry(), [
      { name: 'board.text', arguments: { text: 'Hi', x: 1, y: 2 } },
      { name: 'board.shape', arguments: { shape: 'ellipse' } },
    ], board(), false);
    expect(r.ok).toBe(false);
    const reply = readReply(toolReply('x', [
      { tool: 'board.text', args: { text: 'Hi', x: 1, y: 2 } },
      { tool: 'board.shape', args: { shape: 'ellipse' } },
    ]), board(), false);
    expect(reply.actions).toEqual([]);
    expect(reply.errors.length).toBeGreaterThan(0);
  });
});

describe('fallback to one legacy reply when the model fails', () => {
  it('uses the legacy single-shot reply when the first call gives nothing', async () => {
    const legacy = JSON.stringify({ explanation: 'Hi.', actions: [{ type: 'text', text: 'Hi', x: 200, y: 120 }] });
    const { s, run } = loop([null, legacy]);
    const out = await run();
    expect(out.fellBack).toBe(true);
    expect(out.reply?.actions[0]?.type).toBe('text');
    expect(s.calls[1].system).toBe(LEGACY);
  });

  it('falls back when a read round gets no answer (timeout), with the original prompt', async () => {
    const legacy = JSON.stringify({ explanation: 'Hi.', actions: [{ type: 'text', text: 'Hi', x: 200, y: 120 }] });
    const { s, run } = loop([toolReply('look', [{ tool: 'board.get_world', args: {} }]), null, legacy]);
    const out = await run();
    expect(out.fellBack).toBe(true);
    expect(out.reply?.actions.length).toBe(1);
    expect(s.calls[2].system).toBe(LEGACY);
    expect(s.calls[2].user).toBe('U');
  });

  it('gives no reply when both the tool call and the fallback fail', async () => {
    const { run } = loop([null, null]);
    const out = await run();
    expect(out.text).toBeNull();
    expect(out.reply).toBeNull();
  });
});

describe('short tool prompt', () => {
  const prompt = buildToolSystem({ subject: 'علوم', language: 'ar' } as never);

  it('stays inside the character budget and has one line per chunk', () => {
    expect(prompt.length).toBeLessThanOrEqual(SYSTEM_PROMPT_BUDGET_CHARS);
    expect(prompt.split('\n').every((l) => l.length <= 600)).toBe(true);
  });

  it('lists the groups and the read tools by name', () => {
    const lines = toolPromptLines();
    expect(lines.some((l) => l.startsWith('Board:'))).toBe(true);
    expect(lines.some((l) => l.startsWith('Models:'))).toBe(true);
    expect(lines.some((l) => l.startsWith('Read:'))).toBe(true);
    for (const n of ['board.get_world', 'board.find_free_space', 'assets.search_icons', 'assets.search_scenes', 'models.list']) expect(prompt).toContain(n);
    expect(prompt).toContain('board.text(');
    expect(prompt).not.toContain('convert_to_3d');
  });
});

// Saved real replies: each must read to the same actions, and apply to the same result, as before.
function fixtureText(name: string): string | null {
  const url = new URL(`../fixtures/teacher-live/${name}`, import.meta.url);
  const path = fileURLToPath(url);
  if (!existsSync(path)) return null;
  const raw = readFileSync(path, 'utf8');
  if (name.endsWith('.jsonl')) return null;
  const obj = JSON.parse(raw) as { text?: unknown };
  return typeof obj.text === 'string' ? obj.text : null;
}

describe('saved live replies still reach the same outcome', () => {
  for (const name of ['blockrun-page-flat.json', 'blockrun-page-wrapped.json']) {
    it(`replays ${name} through the new reader and executor`, () => {
      const text = fixtureText(name);
      expect(text).not.toBeNull();
      const legacy = parseAgentReply(text as string);
      const next = readReply(text as string, board(), false);
      expect(next.actions).toEqual(legacy.actions);
      expect(next.dropped).toBe(legacy.dropped);
      expect(next.malformed).toBe(legacy.malformed);
      const before = applyAgentActions(board(), legacy.actions, { isAr: false });
      const after = applyAgentActions(board(), next.actions, { isAr: false });
      expect(after.applied).toBe(before.applied);
      expect(after.skipped.length).toBe(before.skipped.length);
    });
  }

  it('replays the saved jsonl replies the same way', () => {
    const url = new URL('../fixtures/teacher-live/r2-blockrun-saved.jsonl', import.meta.url);
    let replayed = 0;
    for (const line of readFileSync(fileURLToPath(url), 'utf8').split('\n')) {
      if (!line.trim()) continue;
      const obj = JSON.parse(line) as { text?: unknown };
      if (typeof obj.text !== 'string') continue;
      const legacy = parseAgentReply(obj.text);
      const next = readReply(obj.text, board(), false);
      expect(next.actions).toEqual(legacy.actions);
      replayed += 1;
    }
    expect(replayed).toBeGreaterThan(0);
  });
});
