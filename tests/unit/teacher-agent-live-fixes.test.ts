import { describe, expect, it } from 'vitest';
import { ModelRouter, type ProviderAdapter } from '../../shared/ai/router';
import { buildAgentUser } from '../../services/ai/teacherAgent/agent';
import { isAgentEnvelope, parseAgentReply } from '../../services/ai/teacherAgent/schema';
import { textToBoardCommands } from '../../services/ai/omnirouter/providers';
import { buildProviders } from '../../api/ai/providers';
import { vi } from 'vitest';

describe('live-test fixes: prompt-only providers', () => {
  it('sends only the teacher request to prompt-only providers for agent turns', async () => {
    let seenUser = '';
    const promptOnly: ProviderAdapter = {
      id: 'freeai-test',
      label: 'test',
      tasks: ['draw'],
      contextPolicy: 'prompt-only',
      complete: async (request) => {
        seenUser = request.messages.filter((m) => m.role === 'user').at(-1)?.content ?? '';
        return { text: '{"explanation":"ok","actions":[]}', provider: 'freeai-test', model: 'm' };
      },
    };
    const user = buildAgentUser(
      'Clean up the board.',
      'Pages: 1. Active page 1: "Test page"\n- id=n1 note "Test title" at (100,100)',
      'Teacher material: [SYNTH FILE] Plant cells have a cell wall.',
    );
    await new ModelRouter([promptOnly], { retryDelayMs: 0 }).complete({
      task: 'draw',
      messages: [{ role: 'system', content: 'system prompt' }, { role: 'user', content: user }],
    });
    expect(seenUser).toBe('Teacher request:\nClean up the board.');
    expect(seenUser).not.toContain('id=n1');
    expect(seenUser).not.toContain('SYNTH FILE');
  });

  it('keeps the Arabic marker behaviour for the older lesson path', async () => {
    let seenUser = '';
    const promptOnly: ProviderAdapter = {
      id: 'blockrun-test',
      label: 'test',
      tasks: ['draw'],
      contextPolicy: 'prompt-only',
      complete: async (request) => {
        seenUser = request.messages.filter((m) => m.role === 'user').at(-1)?.content ?? '';
        return { text: '{}', provider: 'blockrun-test', model: 'm' };
      },
    };
    await new ModelRouter([promptOnly], { retryDelayMs: 0 }).complete({
      task: 'draw',
      messages: [{ role: 'user', content: 'اسم الطالب: أحمد\nطلب المدرس: اشرح الماء' }],
    });
    expect(seenUser).toBe('طلب المدرس: اشرح الماء');
  });

  it('accepts an agent diagram envelope at the route validator (real reply shape)', () => {
    // Diagram-only replies were the ones the legacy validator rejected (texts happened to pass).
    const reply = '{"explanation":"ارسمت خريطة ذهنية.","actions":[{"type":"mindMap","center":"البناء الضوئي","branches":[{"label":"الضوء","children":["الشمس"]},{"label":"الماء","children":["الجذور"]}]}]}';
    expect(textToBoardCommands(reply)).toEqual([]);
    expect(isAgentEnvelope(reply)).toBe(true);
    expect(parseAgentReply(reply).actions).toHaveLength(1);
  });

  it('does not accept prose or a non-agent object as an agent envelope', () => {
    expect(isAgentEnvelope('Sure, here is an explanation of fractions.')).toBe(false);
    expect(isAgentEnvelope('{"title":"x","steps":[]}')).toBe(false);
  });

  it('keeps the agent system prompt when a compact (free-tier) provider is called', async () => {
    const bodies: any[] = [];
    vi.stubGlobal('fetch', vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      bodies.push(JSON.parse(String(init?.body)));
      return new Response(JSON.stringify({ choices: [{ message: { content: '{"explanation":"","actions":[]}' } }] }), {
        status: 200, headers: { 'content-type': 'application/json' },
      });
    }));
    try {
      const provider = buildProviders({ ENVIRONMENT: 'development', FREEAI_ENABLED: '1' } as never).find((item) => item.id === 'freeai');
      expect(provider).toBeDefined();
      await new ModelRouter([provider!], { retryDelayMs: 0 }).complete({
        task: 'draw',
        messages: [
          { role: 'system', content: 'You are the AI Teacher working as an operator of a classroom whiteboard.\nReply with ONE JSON object.' },
          { role: 'user', content: 'Board summary (active page):\nnone\n\nTeacher request:\nاكتب عنواناً' },
        ],
      });
      const sent = bodies[0].messages.find((m: any) => m.role === 'system').content;
      expect(sent).toContain('You are the AI Teacher');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
