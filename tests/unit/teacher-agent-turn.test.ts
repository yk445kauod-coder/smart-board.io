import { afterEach, describe, expect, it, vi } from 'vitest';
import { runAgentTurn, type AgentContext } from '../../services/ai/teacherAgent/agent';
import type { AgentBoard } from '../../services/ai/teacherAgent/executor';

const context: AgentContext = { subject: 'Science', language: 'en', topic: 'Plants', durationMinutes: 10, audience: 'class' };

const board = (): AgentBoard => ({
  active: 0,
  pages: [{ id: 'p1', name: 'Page 1', nodes: [{ id: 'n1', type: 'note', position: { x: 10, y: 10 }, data: { content: 'Plants', type: 'note' } }], edges: [] }],
});

const sseReply = (text: string): Response => {
  const frame = `event: done\ndata: ${JSON.stringify({ text })}\n\n`;
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(encoder.encode(frame));
      controller.close();
    },
  });
  return new Response(stream, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('runAgentTurn with a mocked model reply', () => {
  it('applies a valid batch and returns the explanation', async () => {
    const reply = JSON.stringify({
      explanation: 'Added the parts of a plant.',
      actions: [
        { type: 'text', text: 'Parts of a plant', x: 200, y: 120 },
        { type: 'shape', shape: 'ellipse', x: 200, y: 300, w: 200, h: 120, label: 'Leaf' },
        { type: 'bogus' },
      ],
    });
    const fetchMock = vi.fn(async (url: string) => (url.endsWith('/api/chat/stream') ? sseReply(reply) : new Response('{}', { status: 500 })));
    vi.stubGlobal('fetch', fetchMock);

    const before = board();
    const result = await runAgentTurn({ message: 'Show the parts of a plant', context, board: before });

    expect(result.ok).toBe(true);
    expect(result.explanation).toBe('Added the parts of a plant.');
    expect(result.applied).toBe(2);
    expect(result.dropped).toBe(1);
    expect(result.board.pages[0].nodes.length).toBeGreaterThan(1);
    expect(before.pages[0].nodes).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalled();
  });

  it('sends a board summary with ids and the lesson context to the model', async () => {
    let sentBody = '';
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
      sentBody = String(init?.body ?? '');
      return sseReply('{"explanation":"ok","actions":[]}');
    }));
    await runAgentTurn({ message: 'Explain', context, board: board() });
    const body = JSON.parse(sentBody) as { system: string; user: string; req: { subject: string } };
    // The digest lists each element as: id kind x,y,w,h label (see teacherAgent/world.ts).
    expect(body.user).toContain('n1 note');
    expect(body.user).toContain('"Plants"');
    expect(body.system).toContain('Science');
    expect(body.req.subject).toBe('Science');
  });

  it('leaves the board unchanged when no provider answers', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 503 })));
    const before = board();
    const result = await runAgentTurn({ message: 'Add a title', context, board: before });
    expect(result.ok).toBe(false);
    expect(result.applied).toBe(0);
    expect(result.board).toBe(before);
  });

  it('reports a broken reply without touching the board', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (url.endsWith('/api/chat/stream') ? sseReply('{"actions": [') : new Response('{}', { status: 500 }))));
    const before = board();
    const result = await runAgentTurn({ message: 'Add a title', context, board: before });
    expect(result.ok).toBe(false);
    expect(result.board).toBe(before);
  });

  it('stops right away when the teacher presses stop', async () => {
    const controller = new AbortController();
    controller.abort();
    vi.stubGlobal('fetch', vi.fn(async () => sseReply('{"explanation":"x","actions":[]}')));
    await expect(runAgentTurn({ message: 'Add', context, board: board(), signal: controller.signal })).rejects.toMatchObject({ name: 'AbortError' });
  });
});
