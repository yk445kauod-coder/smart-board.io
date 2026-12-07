import type { Env } from '../env';
import type { AiTask, CompletionRequest, ProviderAdapter, ProviderCompletion } from '../../shared/ai/router';
import { ModelRouter, ProviderError } from '../../shared/ai/router';
import type { ProviderCatalogEntry, ProviderOverrides } from '../../shared/ai/provider-settings';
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

function geminiText(payload: unknown): string {
  if (!payload || typeof payload !== 'object') return '';
  const record = payload as Record<string, unknown>;
  const candidates = record.candidates;
  if (!Array.isArray(candidates)) return '';
  for (const candidate of candidates) {
    if (!candidate || typeof candidate !== 'object') continue;
    const content = (candidate as Record<string, unknown>).content;
    if (!content || typeof content !== 'object') continue;
    const parts = (content as Record<string, unknown>).parts;
    if (!Array.isArray(parts)) continue;
    const text = parts
      .map((part) => (part && typeof part === 'object' ? (part as Record<string, unknown>).text : ''))
      .filter((part): part is string => typeof part === 'string')
      .join('');
    if (text.trim()) return text.trim();
  }
  return '';
}

function geminiMessages(messages: CompletionRequest['messages']): { contents: unknown[]; systemInstruction?: unknown } {
  const system = messages.filter((message) => message.role === 'system').map((message) => message.content).join('\n\n');
  const contents = messages
    .filter((message) => message.role !== 'system')
    .map((message) => ({
      role: message.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: message.content }],
    }));
  return {
    contents,
    ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
  };
}

function geminiAdapter(env: Env, model: string): ProviderAdapter | null {
  const apiKey = env.GEMINI_API_KEY;
  if (!apiKey) return null;
  const baseUrl = 'https://generativelanguage.googleapis.com/v1beta/models';

  const requestBody = (request: CompletionRequest) => ({
    ...geminiMessages(request.messages),
    generationConfig: {
      temperature: request.temperature ?? 0.4,
      maxOutputTokens: request.maxTokens ?? 4096,
      responseMimeType: 'application/json',
    },
  });

  return {
    id: 'gemini',
    label: `Google Gemini (${model})`,
    tasks: ['draw', 'explain', 'vision'],
    contextPolicy: 'full',
    async complete(request: CompletionRequest): Promise<ProviderCompletion> {
      const response = await providerFetch('gemini', `${baseUrl}/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify(requestBody(request)),
        signal: request.signal,
      });
      const payload = (await response.json().catch(() => ({}))) as Record<string, unknown>;
      if (!response.ok) throw providerFailure('gemini', response.status, payload);
      const text = geminiText(payload);
      if (!text) throw new ProviderError('gemini returned empty content', { code: 'empty_content', retryable: true });
      return { text, provider: 'gemini', model };
    },
    async stream(request: CompletionRequest, onDelta: (text: string) => void): Promise<ProviderCompletion> {
      const response = await providerFetch('gemini', `${baseUrl}/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify(requestBody(request)),
        signal: request.signal,
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => ({}))) as Record<string, unknown>;
        throw providerFailure('gemini', response.status, payload);
      }
      let text = '';
      await readSse(response, (data) => {
        let payload: Record<string, unknown> = {};
        try {
          payload = JSON.parse(data) as Record<string, unknown>;
        } catch {
          return;
        }
        const chunk = geminiText(payload);
        if (chunk) {
          text += chunk;
          onDelta(chunk);
        }
      });
      if (!text) throw new ProviderError('gemini returned empty stream', { code: 'empty_stream', retryable: true });
      return { text, provider: 'gemini', model };
    },
  };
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

const PROVIDER_TIMEOUT_MS = 20_000;
/** Free keyless endpoints measured 23–56s on a full Arabic lesson; 20s killed them. */
const KEYLESS_TIMEOUT_MS = 90_000;

async function providerFetch(
  id: string,
  input: RequestInfo | URL,
  init: RequestInit,
  timeoutMs: number = PROVIDER_TIMEOUT_MS,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const external = init.signal;
  const forwardAbort = () => controller.abort();
  if (external?.aborted) controller.abort();
  else external?.addEventListener('abort', forwardAbort, { once: true });
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } catch (error) {
    if (external?.aborted) {
      throw new ProviderError(`${id} aborted`, { code: 'aborted', retryable: false });
    }
    if (controller.signal.aborted) {
      throw new ProviderError(`${id} timed out after ${timeoutMs}ms`, { code: 'timeout', retryable: true });
    }
    const message = error instanceof Error ? error.message : String(error);
    throw new ProviderError(`${id} network error: ${message}`, { code: 'network_error', retryable: true });
  } finally {
    clearTimeout(timer);
    external?.removeEventListener('abort', forwardAbort);
  }
}

function workersAiAdapter(env: Env, modelOverride?: string): ProviderAdapter | null {
  const model = modelOverride ?? env.AI_MODEL ?? '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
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
  timeoutMs?: number;
  maxTransportAttempts?: number;
  /** Some free tiers cap output near 1K tokens; ask for a shorter but still valid lesson. */
  compact?: boolean;
}

const COMPACT_LESSON_PROMPT = `أنت SmartBoard AI. أعد JSON فقط بلا أي نص خارجه.
الشكل: {"title":"عنوان","steps":[{"title":"خطوة","say":"شرح قصير","ops":[...]}]}
استخدم مفتاح "op" وليس type. أمثلة صحيحة حرفياً:
{"op":"title","title":"عنوان الدرس"}
{"op":"write","text":"نص","x":80,"y":140,"fontSize":28}
{"op":"ellipse","x":500,"y":300,"w":220,"h":140,"color":"#0f766e"}
{"op":"rect","x":100,"y":300,"w":260,"h":140,"color":"#0f766e"}
{"op":"line","x1":100,"y1":200,"x2":400,"y2":200,"arrow":true}
{"op":"path","points":[{"x":100,"y":500},{"x":160,"y":540}]}
{"op":"sticky","text":"فكرة","x":1000,"y":140}
{"op":"list","title":"خطوات","items":["أولاً","ثانياً","ثالثاً"]}
{"op":"mindmap","title":"خريطة المفهوم","centerLabel":"الفكرة","nodes":[{"id":"1","label":"تعريف"},{"id":"2","label":"مثال"},{"id":"3","label":"تطبيق"}]}
اللوحة 1600x900. اكتب 4 خطوات كحد أقصى، وفي كل خطوة 3–5 عمليات.
في الدرس الكامل أضف خريطة ذهنية واحدة على الأقل، ورسمًا حقيقيًا واحدًا على الأقل.
كل خطوة يجب أن تحتوي معلومة أو تعريفًا أو مثالًا أو سؤالًا محددًا، لا كلامًا عامًا.
لا تضع نصاً فوق نص، ولا إحداثيات خارج اللوحة. اجعل say جملة أو جملتين.`;

function compactLessonMessages(messages: CompletionRequest['messages']): CompletionRequest['messages'] {
  const request = [...messages].reverse().find((message) => message.role === 'user');
  return [
    { role: 'system', content: COMPACT_LESSON_PROMPT },
    { role: 'user', content: request?.content ?? 'اشرح الدرس' },
  ];
}

function openAiCompatibleAdapter(config: OpenAiAdapterConfig): ProviderAdapter {
  return {
    id: config.id,
    label: config.label,
    tasks: config.tasks ?? ALL_TASKS,
    contextPolicy: config.contextPolicy,
    timeoutMs: config.timeoutMs,
    maxTransportAttempts: config.maxTransportAttempts,
    async complete(request: CompletionRequest): Promise<ProviderCompletion> {
      const messages = config.compact && request.task === 'draw' ? compactLessonMessages(request.messages) : request.messages;
      const response = await providerFetch(config.id, `${config.baseUrl.replace(/\/$/, '')}/chat/completions`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(config.apiKey ? { authorization: `Bearer ${config.apiKey}` } : {}),
          ...config.extraHeaders,
        },
        body: JSON.stringify({
          model: config.model,
          messages,
          temperature: request.temperature ?? 0.4,
          max_tokens: request.maxTokens ?? 4096,
          response_format: { type: 'json_object' },
        }),
        signal: request.signal,
      }, config.timeoutMs);
      const payload = (await response.json().catch(() => ({}))) as Record<string, unknown>;
      if (!response.ok) throw providerFailure(config.id, response.status, payload);
      const text = textFrom(payload);
      if (!text) throw new ProviderError(`${config.id} returned empty content`, { code: 'empty_content', retryable: true });
      return { text, provider: config.id, model: config.model };
    },
    async stream(request: CompletionRequest, onDelta: (text: string) => void): Promise<ProviderCompletion> {
      const messages = config.compact && request.task === 'draw' ? compactLessonMessages(request.messages) : request.messages;
      const response = await providerFetch(config.id, `${config.baseUrl.replace(/\/$/, '')}/chat/completions`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(config.apiKey ? { authorization: `Bearer ${config.apiKey}` } : {}),
          ...config.extraHeaders,
        },
        body: JSON.stringify({
          model: config.model,
          messages,
          temperature: request.temperature ?? 0.4,
          max_tokens: request.maxTokens ?? 4096,
          stream: true,
        }),
        signal: request.signal,
      }, config.timeoutMs);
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

function anthropicAdapter(config: { id: string; label: string; baseUrl: string; apiKey: string; model: string; tasks?: AiTask[]; timeoutMs?: number }): ProviderAdapter {
  return {
    id: config.id,
    label: config.label,
    tasks: config.tasks ?? ALL_TASKS,
    timeoutMs: config.timeoutMs,
    maxTransportAttempts: 1,
    async complete(request: CompletionRequest): Promise<ProviderCompletion> {
      const system = request.messages
        .filter((message) => message.role === 'system')
        .map((message) => message.content)
        .join('\n\n');
      const messages = request.messages
        .filter((message) => message.role !== 'system')
        .map((message) => ({ role: message.role, content: message.content }));
      const response = await providerFetch(config.id, `${config.baseUrl.replace(/\/$/, '')}/v1/messages`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-api-key': config.apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: config.model,
          max_tokens: request.maxTokens ?? 4096,
          temperature: request.temperature ?? 0.4,
          ...(system ? { system } : {}),
          messages,
        }),
        signal: request.signal,
      }, config.timeoutMs);
      const payload = (await response.json().catch(() => ({}))) as Record<string, unknown>;
      if (!response.ok) throw providerFailure(config.id, response.status, payload);
      const content = payload.content;
      const anthropicText = Array.isArray(content)
        ? content
            .map((part) => (part && typeof part === 'object' && typeof (part as Record<string, unknown>).text === 'string' ? (part as Record<string, unknown>).text as string : ''))
            .join('')
            .trim()
        : '';
      const text = anthropicText || textFrom(payload);
      if (!text) throw new ProviderError(`${config.id} returned empty content`, { code: 'empty_content', retryable: true });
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

type ProviderKind = 'openai' | 'workers' | 'gemini' | 'anthropic';

interface ProviderSpec {
  id: string;
  label: string;
  kind: ProviderKind;
  tasks: AiTask[];
  model: string;
  baseUrl: string;
  apiKey?: string;
  extraHeaders?: Record<string, string>;
  contextPolicy?: 'full' | 'prompt-only';
  priority: number;
  enabled: boolean;
  available: boolean;
  reason: string | null;
  requiresKey: boolean;
  keyPresent: boolean;
  productionApproved: boolean;
  configurable: boolean;
  timeoutMs?: number;
  maxTransportAttempts?: number;
  compact?: boolean;
}

const DEFAULT_PRIORITY: Record<string, number> = {
  // Owner decision 2026-12-06: keyless endpoints are primary because keyed free quotas are too small.
  blockrun: 10,
  ovhcloud: 20,
  freeai: 30,
  kilo: 40,
  'workers-ai': 50,
  openrouter: 60,
  pollinations: 70,
  freellmapi: 75,
  gemini: 80,
  codecraft: 90,
};

function clean(value: string | null | undefined): string | undefined {
  const text = value?.trim();
  return text ? text : undefined;
}

function providerSpecs(env: Env, overrides: ProviderOverrides = {}): ProviderSpec[] {
  const spec = (
    id: string,
    defaults: {
      label: (model: string) => string;
      model: string;
      baseUrl: string;
      tasks?: AiTask[];
      apiKey?: string;
      extraHeaders?: Record<string, string>;
      contextPolicy?: 'full' | 'prompt-only';
      timeoutMs?: number;
      maxTransportAttempts?: number;
      compact?: boolean;
      enabled: boolean;
      requiresKey?: boolean;
      keyPresent?: boolean;
      kind?: ProviderKind;
      configurable?: boolean;
      available?: boolean;
      reason?: string | null;
    },
  ): ProviderSpec => {
    const override = overrides[id] ?? {};
    const model = clean(override.model) ?? defaults.model;
    const baseUrl = clean(override.baseUrl) ?? defaults.baseUrl;
    const enabled = override.enabled ?? defaults.enabled;
    const priority = override.priority ?? DEFAULT_PRIORITY[id] ?? 100;
    const productionApproved = approved(env, id);
    const requiresKey = defaults.requiresKey ?? false;
    const keyPresent = defaults.keyPresent ?? true;
    const available = defaults.available ?? (!requiresKey || keyPresent);
    let reason = defaults.reason ?? null;
    if (!reason && !available) reason = requiresKey && !keyPresent ? 'missing_key' : 'unavailable';
    if (!reason && !enabled) reason = 'disabled';
    if (!reason && !productionApproved) reason = 'production_not_approved';
    return {
      id,
      label: defaults.label(model),
      kind: defaults.kind ?? 'openai',
      tasks: defaults.tasks ?? ALL_TASKS,
      model,
      baseUrl,
      apiKey: defaults.apiKey,
      extraHeaders: defaults.extraHeaders,
      contextPolicy: defaults.contextPolicy,
      priority,
      enabled,
      available,
      reason,
      requiresKey,
      keyPresent,
      productionApproved,
      configurable: defaults.configurable ?? true,
      timeoutMs: defaults.timeoutMs,
      maxTransportAttempts: defaults.maxTransportAttempts,
      compact: defaults.compact,
    };
  };

  const workersAvailable = Boolean(env.AI?.run || (env.CLOUDFLARE_ACCOUNT_ID && env.CLOUDFLARE_API_TOKEN));
  const specs: ProviderSpec[] = [
    spec('ovhcloud', {
      label: (model) => `OVHcloud AI Endpoints keyless (${model})`,
      model: env.OVH_AI_MODEL ?? 'Qwen3.5-9B',
      baseUrl: env.OVH_AI_BASE_URL ?? 'https://oai.endpoints.kepler.ai.cloud.ovh.net/v1',
      tasks: ['draw', 'explain', 'vision'],
      contextPolicy: 'prompt-only',
      timeoutMs: KEYLESS_TIMEOUT_MS,
      maxTransportAttempts: 1,
      enabled: env.OVH_AI_ENABLED === '1',
    }),
    spec('blockrun', {
      label: (model) => `BlockRun keyless (${model})`,
      model: env.BLOCKRUN_MODEL ?? 'nvidia/nemotron-3.5-bolt',
      baseUrl: env.BLOCKRUN_BASE_URL ?? 'https://blockrun.ai/api/v1',
      tasks: ['draw', 'explain', 'vision'],
      contextPolicy: 'prompt-only',
      timeoutMs: KEYLESS_TIMEOUT_MS,
      maxTransportAttempts: 1,
      enabled: env.BLOCKRUN_ENABLED === '1',
    }),
    spec('freeai', {
      label: (model) => `Free.ai ${env.FREEAI_API_KEY ? '(key)' : 'keyless'} (${model})`,
      model: env.FREEAI_MODEL ?? 'qwen7b',
      baseUrl: env.FREEAI_BASE_URL ?? 'https://api.free.ai/v1',
      apiKey: env.FREEAI_API_KEY,
      tasks: ['draw', 'explain', 'vision'],
      contextPolicy: 'prompt-only',
      timeoutMs: KEYLESS_TIMEOUT_MS,
      maxTransportAttempts: 2,
      compact: true,
      enabled: env.FREEAI_ENABLED === '1' || Boolean(env.FREEAI_API_KEY),
      keyPresent: Boolean(env.FREEAI_API_KEY),
    }),
    spec('kilo', {
      label: (model) => `Kilo Gateway keyless (${model})`,
      model: env.KILO_MODEL ?? 'particle-ai/particle-1:free',
      baseUrl: env.KILO_BASE_URL ?? 'https://api.kilo.ai/api/gateway',
      tasks: ['draw', 'explain', 'vision'],
      contextPolicy: 'prompt-only',
      timeoutMs: KEYLESS_TIMEOUT_MS,
      maxTransportAttempts: 1,
      compact: true,
      enabled: env.KILO_ENABLED === '1',
    }),
    spec('freellmapi', {
      label: (model) => `FreeLLMAPI / OmniRoute (development only, ${model})`,
      model: env.FREELLMAPI_MODEL ?? env.OMNIROUTE_MODEL ?? 'auto',
      baseUrl: env.FREELLMAPI_BASE_URL ?? env.OMNIROUTE_BASE_URL ?? '',
      apiKey: env.FREELLMAPI_API_KEY ?? env.OMNIROUTE_API_KEY,
      tasks: ['draw', 'explain', 'vision'],
      contextPolicy: 'prompt-only',
      enabled: Boolean(env.FREELLMAPI_BASE_URL ?? env.OMNIROUTE_BASE_URL),
      available: env.ENVIRONMENT !== 'production' && Boolean(env.FREELLMAPI_BASE_URL ?? env.OMNIROUTE_BASE_URL),
      reason: env.ENVIRONMENT === 'production' ? 'development_only' : null,
      requiresKey: false,
      keyPresent: Boolean(env.FREELLMAPI_API_KEY ?? env.OMNIROUTE_API_KEY),
    }),
    spec('gemini', {
      label: (model) => `Google Gemini (${model})`,
      kind: 'gemini',
      model: env.GEMINI_MODEL ?? 'gemini-2.5-flash',
      baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
      tasks: ['draw', 'explain', 'vision'],
      apiKey: env.GEMINI_API_KEY,
      contextPolicy: 'full',
      enabled: Boolean(env.GEMINI_API_KEY) && env.GEMINI_ENABLED !== '0',
      requiresKey: true,
      keyPresent: Boolean(env.GEMINI_API_KEY),
    }),
    spec('workers-ai', {
      label: (model) => `Cloudflare Workers AI (${model})`,
      kind: 'workers',
      model: env.AI_MODEL ?? '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
      baseUrl: '',
      enabled: workersAvailable,
      available: workersAvailable,
      reason: workersAvailable ? null : 'missing_binding',
      configurable: true,
    }),
    spec('openrouter', {
      label: () => 'OpenRouter (free models)',
      model: env.OPENROUTER_MODEL ?? 'particle-ai/particle-1:free',
      baseUrl: 'https://openrouter.ai/api/v1',
      contextPolicy: 'prompt-only',
      apiKey: env.OPENROUTER_API_KEY,
      extraHeaders: { 'HTTP-Referer': env.APP_ORIGIN ?? 'https://smartboard.local', 'X-Title': 'SmartBoard AI' },
      enabled: Boolean(env.OPENROUTER_API_KEY),
      requiresKey: true,
      keyPresent: Boolean(env.OPENROUTER_API_KEY),
    }),
    spec('pollinations', {
      label: () => 'Pollinations',
      model: 'openai-fast',
      baseUrl: 'https://text.pollinations.ai/openai',
      contextPolicy: 'prompt-only',
      compact: true,
      apiKey: env.POLLINATIONS_API_KEY,
      enabled: Boolean(env.POLLINATIONS_API_KEY),
      requiresKey: true,
      keyPresent: Boolean(env.POLLINATIONS_API_KEY),
    }),
    spec('codecraft', {
      label: () => 'CodeCraft (development only)',
      kind: 'anthropic',
      model: env.CODECRAFT_MODEL ?? 'claude-opus-4.8',
      baseUrl: 'https://codecraftapi.com',
      apiKey: env.CODECRAFT_API_KEY,
      enabled: Boolean(env.CODECRAFT_API_KEY) && env.ENVIRONMENT !== 'production',
      requiresKey: true,
      keyPresent: Boolean(env.CODECRAFT_API_KEY),
      available: env.ENVIRONMENT !== 'production',
      reason: env.ENVIRONMENT === 'production' ? 'development_only' : null,
    }),
  ];
  return specs.sort((a, b) => a.priority - b.priority || a.id.localeCompare(b.id));
}

export function buildProviders(env: Env, overrides: ProviderOverrides = {}): ProviderAdapter[] {
  const providers = providerSpecs(env, overrides)
    .filter((item) => item.enabled && item.available && item.productionApproved)
    .map((item) => {
      if (item.kind === 'workers') return workersAiAdapter(env, item.model);
      if (item.kind === 'gemini') return geminiAdapter(env, item.model);
      if (item.kind === 'anthropic') return anthropicAdapter({ id: item.id, label: item.label, baseUrl: item.baseUrl, apiKey: item.apiKey ?? '', model: item.model, tasks: item.tasks, timeoutMs: item.timeoutMs });
      return openAiCompatibleAdapter({
        id: item.id,
        label: item.label,
        baseUrl: item.baseUrl,
        apiKey: item.apiKey,
        model: item.model,
        tasks: item.tasks,
        extraHeaders: item.extraHeaders,
        contextPolicy: item.contextPolicy,
        timeoutMs: item.timeoutMs,
        maxTransportAttempts: item.maxTransportAttempts,
        compact: item.compact,
      });
    })
    .filter((item): item is ProviderAdapter => Boolean(item));
  if (env.ENVIRONMENT !== 'production' && env.AI_MOCK === '1') return [mockAdapter(), ...providers];
  if (env.ENVIRONMENT !== 'production') providers.push(mockAdapter());
  return providers;
}

export function providerCatalog(env: Env, overrides: ProviderOverrides = {}): ProviderCatalogEntry[] {
  return providerSpecs(env, overrides).map((item) => ({
    id: item.id,
    label: item.label,
    tasks: item.tasks,
    enabled: item.enabled,
    active: item.enabled && item.available && item.productionApproved,
    configurable: item.configurable,
    requiresKey: item.requiresKey,
    keyPresent: item.keyPresent,
    productionApproved: item.productionApproved,
    model: item.model,
    baseUrl: item.baseUrl,
    priority: item.priority,
    reason: item.reason,
    overridden: Boolean(overrides[item.id]),
  }));
}

export function createRouter(env: Env, overrides: ProviderOverrides = {}): ModelRouter {
  return new ModelRouter(buildProviders(env, overrides));
}

export function providerStatus(env: Env, overrides: ProviderOverrides = {}): Array<{ id: string; label: string; tasks: AiTask[] }> {
  return buildProviders(env, overrides).map((provider) => ({ id: provider.id, label: provider.label, tasks: provider.tasks }));
}
