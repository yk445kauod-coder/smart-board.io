import type { Env } from '../env';
import type { AiTask, CompletionRequest, ProviderAdapter, ProviderCompletion } from '../../shared/ai/router';
import { ModelRouter, ProviderError } from '../../shared/ai/router';
import { isRetryableStatus } from '../../shared/errors';

const ALL_TASKS: AiTask[] = ['draw', 'explain', 'vision', 'audio'];

function textFrom(payload: unknown): string {
  if (typeof payload === 'string') return payload.trim();
  if (!payload || typeof payload !== 'object') return '';
  const record = payload as Record<string, unknown>;
  const choices = record.choices;
  if (Array.isArray(choices) && choices[0] && typeof choices[0] === 'object') {
    const message = (choices[0] as Record<string, unknown>).message;
    if (message && typeof message === 'object') {
      const content = (message as Record<string, unknown>).content;
      if (typeof content === 'string') return content.trim();
    }
  }
  for (const key of ['response', 'result', 'text', 'content']) {
    const value = record[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
    if (value && typeof value === 'object') {
      const nested = textFrom(value);
      if (nested) return nested;
    }
  }
  return '';
}

async function readSse(response: Response, onData: (data: string) => void): Promise<void> {
  const body = response.body;
  if (!body) throw new ProviderError('stream has no body', { code: 'empty_stream', retryable: true });
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  const consume = (line: string) => {
    const clean = line.replace(/\r$/, '');
    if (!clean.startsWith('data:')) return;
    const data = clean.slice(5).trim();
    if (!data || data === '[DONE]') return;
    onData(data);
  };
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let newline = buffer.indexOf('\n');
    while (newline >= 0) {
      consume(buffer.slice(0, newline));
      buffer = buffer.slice(newline + 1);
      newline = buffer.indexOf('\n');
    }
  }
  buffer += decoder.decode();
  if (buffer) consume(buffer);
}

function providerError(payload: Record<string, unknown>, fallback: string): string {
  const error = payload.error;
  if (error && typeof error === 'object') {
    return String((error as Record<string, unknown>).message ?? fallback);
  }
  const errors = payload.errors;
  if (Array.isArray(errors) && errors[0] && typeof errors[0] === 'object') {
    return String((errors[0] as Record<string, unknown>).message ?? fallback);
  }
  return fallback;
}

function providerFailure(id: string, status: number, payload: Record<string, unknown>): ProviderError {
  const raw = payload.error;
  const code = raw && typeof raw === 'object' ? String((raw as Record<string, unknown>).code ?? 'provider_error') : 'provider_error';
  const message = providerError(payload, `${id} HTTP ${status}`);
  // 401/402/403/404 are account/model problems: retrying cannot fix them.
  const retryable = status !== 401 && status !== 402 && status !== 403 && status !== 404 && isRetryableStatus(status);
  return new ProviderError(`${id} HTTP ${status}: ${message}`, { status, code, retryable });
}

async function providerFetch(id: string, input: RequestInfo | URL, init: RequestInit): Promise<Response> {
  try {
    return await fetch(input, init);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new ProviderError(`${id} network error: ${message}`, { code: 'network_error', retryable: true });
  }
}

function workersAiAdapter(env: Env): ProviderAdapter | null {
  const model = env.AI_MODEL ?? '@cf/meta/llama-3.1-8b-instruct';
  const canRest = Boolean(env.CLOUDFLARE_ACCOUNT_ID && env.CLOUDFLARE_API_TOKEN);
  if (!env.AI?.run && !canRest) return null;

  return {
    id: 'workers-ai',
    label: `Cloudflare Workers AI (${model})`,
    tasks: ALL_TASKS,
    async complete(request: CompletionRequest): Promise<ProviderCompletion> {
      const body = {
        messages: request.messages,
        temperature: request.temperature ?? 0.4,
        max_tokens: request.maxTokens ?? 4096,
      };
      if (env.AI?.run) {
        const result = await env.AI.run(model, body);
        const text = textFrom(result);
        if (!text) throw new ProviderError('Workers AI returned empty content', { code: 'empty_content', retryable: true });
        return { text, provider: 'workers-ai', model };
      }
      const response = await providerFetch(
        'workers-ai',
        `https://api.cloudflare.com/client/v4/accounts/${env.CLOUDFLARE_ACCOUNT_ID}/ai/run/${model}`,
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            authorization: `Bearer ${env.CLOUDFLARE_API_TOKEN}`,
          },
          body: JSON.stringify(body),
          signal: request.signal,
        },
      );
      const payload = (await response.json().catch(() => ({}))) as Record<string, unknown>;
      if (!response.ok) throw providerFailure('workers-ai', response.status, payload);
      const text = textFrom(payload.result ?? payload);
      if (!text) throw new ProviderError('Workers AI returned empty content', { code: 'empty_content', retryable: true });
      return { text, provider: 'workers-ai', model };
    },
    ...(canRest ? {
      async stream(request: CompletionRequest, onDelta: (text: string) => void): Promise<ProviderCompletion> {
        const response = await providerFetch(
          'workers-ai',
          `https://api.cloudflare.com/client/v4/accounts/${env.CLOUDFLARE_ACCOUNT_ID}/ai/run/${model}`,
          {
            method: 'POST',
            headers: {
              'content-type': 'application/json',
              authorization: `Bearer ${env.CLOUDFLARE_API_TOKEN}`,
            },
            body: JSON.stringify({
              messages: request.messages,
              temperature: request.temperature ?? 0.4,
              max_tokens: request.maxTokens ?? 4096,
              stream: true,
            }),
            signal: request.signal,
          },
        );
        if (!response.ok) {
          const payload = (await response.json().catch(() => ({}))) as Record<string, unknown>;
          throw providerFailure('workers-ai', response.status, payload);
        }
        let text = '';
        await readSse(response, (data) => {
          let payload: Record<string, unknown> = {};
          try {
            payload = JSON.parse(data) as Record<string, unknown>;
          } catch {
            return;
          }
          const delta = typeof payload.response === 'string'
            ? payload.response
            : textFrom(payload);
          if (!delta) return;
          text += delta;
          onDelta(delta);
        });
        if (!text) throw new ProviderError('Workers AI returned empty stream', { code: 'empty_stream', retryable: true });
        return { text, provider: 'workers-ai', model };
      },
    } : {}),
  };
}

interface OpenAiAdapterConfig {
  id: string;
  label: string;
  baseUrl: string;
  apiKey?: string;
  model: string;
  tasks?: AiTask[];
  extraHeaders?: Record<string, string>;
  contextPolicy?: 'full' | 'prompt-only';
}

function openAiCompatibleAdapter(config: OpenAiAdapterConfig): ProviderAdapter {
  return {
    id: config.id,
    label: config.label,
    tasks: config.tasks ?? ALL_TASKS,
    contextPolicy: config.contextPolicy,
    async complete(request: CompletionRequest): Promise<ProviderCompletion> {
      const response = await providerFetch(config.id, `${config.baseUrl.replace(/\/$/, '')}/chat/completions`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(config.apiKey ? { authorization: `Bearer ${config.apiKey}` } : {}),
          ...config.extraHeaders,
        },
        body: JSON.stringify({
          model: config.model,
          messages: request.messages,
          temperature: request.temperature ?? 0.4,
          max_tokens: request.maxTokens ?? 4096,
          response_format: { type: 'json_object' },
        }),
        signal: request.signal,
      });
      const payload = (await response.json().catch(() => ({}))) as Record<string, unknown>;
      if (!response.ok) throw providerFailure(config.id, response.status, payload);
      const text = textFrom(payload);
      if (!text) throw new ProviderError(`${config.id} returned empty content`, { code: 'empty_content', retryable: true });
      return { text, provider: config.id, model: config.model };
    },
    async stream(request: CompletionRequest, onDelta: (text: string) => void): Promise<ProviderCompletion> {
      const response = await providerFetch(config.id, `${config.baseUrl.replace(/\/$/, '')}/chat/completions`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(config.apiKey ? { authorization: `Bearer ${config.apiKey}` } : {}),
          ...config.extraHeaders,
        },
        body: JSON.stringify({
          model: config.model,
          messages: request.messages,
          temperature: request.temperature ?? 0.4,
          max_tokens: request.maxTokens ?? 4096,
          stream: true,
        }),
        signal: request.signal,
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => ({}))) as Record<string, unknown>;
        throw providerFailure(config.id, response.status, payload);
      }
      let text = '';
      await readSse(response, (data) => {
        let payload: Record<string, unknown> = {};
        try {
          payload = JSON.parse(data) as Record<string, unknown>;
        } catch {
          return;
        }
        const choices = payload.choices;
        if (!Array.isArray(choices) || !choices[0] || typeof choices[0] !== 'object') return;
        const delta = (choices[0] as Record<string, unknown>).delta;
        if (!delta || typeof delta !== 'object') return;
        const content = (delta as Record<string, unknown>).content;
        if (typeof content === 'string' && content) {
          text += content;
          onDelta(content);
        }
      });
      if (!text) throw new ProviderError(`${config.id} returned empty stream`, { code: 'empty_stream', retryable: true });
      return { text, provider: config.id, model: config.model };
    },
  };
}

function mockScript(request: CompletionRequest): ProviderCompletion {
  const prompt = request.messages.filter((message) => message.role === 'user').at(-1)?.content ?? 'درس';
  const topic = prompt.replace(/\s+/g, ' ').slice(0, 80);
  const script = {
    title: topic || 'درس تجريبي',
    steps: [
      {
        title: 'مقدمة',
        say: `سنتعلم اليوم ${topic}. سنبدأ بالفكرة الأساسية ثم نرسم مثالاً.`,
        ops: [
          { op: 'title', title: topic || 'درس تجريبي' },
          { op: 'write', text: `الفكرة الأساسية: ${topic}`, x: 80, y: 120, fontSize: 36, bold: true },
        ],
      },
      {
        title: 'مثال',
        say: 'نرسم مستطيلاً يمثل الفكرة، ثم نضيف سهماً يوضح العلاقة.',
        ops: [
          { op: 'rect', x: 120, y: 280, w: 420, h: 190, color: '#059669' },
          { op: 'write', text: 'مثال تطبيقي', x: 160, y: 350, fontSize: 28 },
          { op: 'line', x1: 560, y1: 375, x2: 820, y2: 375, arrow: true, color: '#059669' },
        ],
      },
      {
        title: 'خلاصة',
        say: 'نلخص الدرس في ملاحظة واحدة ونترك سؤالاً للطالب.',
        ops: [
          { op: 'sticky', text: `تذكّر: ${topic}`, x: 900, y: 300 },
        ],
      },
    ],
  };
  return { text: JSON.stringify(script), provider: 'mock', model: 'mock-lesson-v1' };
}

function mockAdapter(): ProviderAdapter {
  return {
    id: 'mock',
    label: 'Mock lesson (development only)',
    tasks: ALL_TASKS,
    async complete(request: CompletionRequest): Promise<ProviderCompletion> {
      return mockScript(request);
    },
    async stream(request: CompletionRequest, onDelta: (text: string) => void): Promise<ProviderCompletion> {
      const result = mockScript(request);
      for (let index = 0; index < result.text.length; index += 96) {
        onDelta(result.text.slice(index, index + 96));
      }
      return result;
    },
  };
}

function approved(env: Env, id: string): boolean {
  if (env.ENVIRONMENT !== 'production') return true;
  const list = (env.AI_APPROVED_PROVIDERS ?? '').split(',').map((item) => item.trim()).filter(Boolean);
  return list.includes(id);
}

export function buildProviders(env: Env): ProviderAdapter[] {
  const providers: ProviderAdapter[] = [];
  if (env.OVH_AI_ENABLED === '1' && approved(env, 'ovhcloud')) {
    providers.push(openAiCompatibleAdapter({
      id: 'ovhcloud',
      label: `OVHcloud AI Endpoints keyless (${env.OVH_AI_MODEL ?? 'Mistral-Small-3.2-24B-Instruct-2506'})`,
      baseUrl: env.OVH_AI_BASE_URL ?? 'https://oai.endpoints.kepler.ai.cloud.ovh.net/v1',
      model: env.OVH_AI_MODEL ?? 'Mistral-Small-3.2-24B-Instruct-2506',
      tasks: ['draw', 'explain', 'vision'],
    }));
  }

  if (env.BLOCKRUN_ENABLED === '1' && approved(env, 'blockrun')) {
    providers.push(openAiCompatibleAdapter({
      id: 'blockrun',
      label: `BlockRun keyless (${env.BLOCKRUN_MODEL ?? 'nvidia/nemotron-3-ultra-550b'})`,
      baseUrl: env.BLOCKRUN_BASE_URL ?? 'https://blockrun.ai/api/v1',
      model: env.BLOCKRUN_MODEL ?? 'nvidia/nemotron-3-ultra-550b',
      tasks: ['draw', 'explain', 'vision'],
      contextPolicy: 'prompt-only',
    }));
  }

  if ((env.FREEAI_ENABLED === '1' || env.FREEAI_API_KEY) && approved(env, 'freeai')) {
    providers.push(openAiCompatibleAdapter({
      id: 'freeai',
      label: `Free.ai ${env.FREEAI_API_KEY ? '(key)' : 'keyless'} (${env.FREEAI_MODEL ?? 'qwen7b'})`,
      baseUrl: env.FREEAI_BASE_URL ?? 'https://api.free.ai/v1',
      apiKey: env.FREEAI_API_KEY,
      model: env.FREEAI_MODEL ?? 'qwen7b',
      tasks: ['draw', 'explain', 'vision'],
      contextPolicy: 'prompt-only',
    }));
  }

  if (env.KILO_ENABLED === '1' && approved(env, 'kilo')) {
    providers.push(openAiCompatibleAdapter({
      id: 'kilo',
      label: `Kilo Gateway keyless (${env.KILO_MODEL ?? 'nvidia/nemotron-3-ultra-550b-a55b:free'})`,
      baseUrl: env.KILO_BASE_URL ?? 'https://api.kilo.ai/api/gateway',
      model: env.KILO_MODEL ?? 'nvidia/nemotron-3-ultra-550b-a55b:free',
      tasks: ['draw', 'explain', 'vision'],
      contextPolicy: 'prompt-only',
    }));
  }

  const workers = workersAiAdapter(env);
  if (workers && approved(env, 'workers-ai')) providers.push(workers);

  if (env.OPENROUTER_API_KEY && approved(env, 'openrouter')) {
    providers.push(openAiCompatibleAdapter({
      id: 'openrouter',
      label: 'OpenRouter (free models)',
      baseUrl: 'https://openrouter.ai/api/v1',
      apiKey: env.OPENROUTER_API_KEY,
      model: 'openrouter/free',
      extraHeaders: { 'HTTP-Referer': env.APP_ORIGIN ?? 'https://smartboard.local', 'X-Title': 'SmartBoard AI' },
    }));
  }

  if (env.POLLINATIONS_API_KEY && approved(env, 'pollinations')) {
    providers.push(openAiCompatibleAdapter({
      id: 'pollinations',
      label: 'Pollinations',
      baseUrl: 'https://text.pollinations.ai/openai',
      apiKey: env.POLLINATIONS_API_KEY,
      model: 'openai-fast',
    }));
  }

  if (env.CODECRAFT_API_KEY && env.ENVIRONMENT !== 'production') {
    providers.push(openAiCompatibleAdapter({
      id: 'codecraft',
      label: 'CodeCraft (development only)',
      baseUrl: 'https://codecraftapi.com/v1',
      apiKey: env.CODECRAFT_API_KEY,
      model: env.CODECRAFT_MODEL ?? 'gpt-5.5',
    }));
  }

  if (env.ENVIRONMENT !== 'production' || env.AI_MOCK === '1') providers.push(mockAdapter());
  return providers;
}

export function createRouter(env: Env): ModelRouter {
  return new ModelRouter(buildProviders(env));
}

export function providerStatus(env: Env): Array<{ id: string; label: string; tasks: AiTask[] }> {
  return buildProviders(env).map((provider) => ({ id: provider.id, label: provider.label, tasks: provider.tasks }));
}
