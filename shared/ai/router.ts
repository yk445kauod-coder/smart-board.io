export type AiTask = 'draw' | 'explain' | 'vision' | 'audio';

export interface AiMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface CompletionRequest {
  task: AiTask;
  messages: AiMessage[];
  temperature?: number;
  maxTokens?: number;
  signal?: AbortSignal;
  /** Receives model text as it arrives (used by the SSE lesson route). */
  onDelta?: (text: string) => void;
  /** Throws when the response cannot be used (for example invalid BoardCommand JSON). */
  validate?: (text: string) => void;
}

export interface AiUsage {
  inputTokens?: number;
  outputTokens?: number;
}

export interface CompletionResult {
  text: string;
  provider: string;
  model: string;
  latencyMs: number;
  usage?: AiUsage;
}

export interface ProviderCompletion {
  text: string;
  provider: string;
  model: string;
  usage?: AiUsage;
}

export interface ProviderAdapter {
  id: string;
  label: string;
  tasks: AiTask[];
  /**
   * Free tiers that may log prompts must not receive board/PDF context.
   * 'prompt-only' keeps the teacher request and drops everything before it.
   */
  contextPolicy?: 'full' | 'prompt-only';
  /** Per-provider HTTP timeout. Slow free tiers get a larger budget than keyed fallbacks. */
  timeoutMs?: number;
  /** Free tiers should fail over after one 429/5xx instead of retrying the same IP-limited endpoint. */
  maxTransportAttempts?: number;
  complete(request: CompletionRequest): Promise<ProviderCompletion>;
  /** Optional token stream. Must return the full text as well. */
  stream?(request: CompletionRequest, onDelta: (text: string) => void): Promise<ProviderCompletion>;
}

export class RouterError extends Error {
  readonly attempts: string[];

  constructor(message: string, attempts: string[] = []) {
    super(message);
    this.name = 'RouterError';
    this.attempts = attempts;
  }
}

export class ValidationError extends Error {
  readonly reason: string;

  constructor(reason: string) {
    super(reason);
    this.name = 'ValidationError';
    this.reason = reason;
  }
}

/** HTTP/provider failure with an explicit retry decision. */
export class ProviderError extends Error {
  readonly status: number;
  readonly code: string;
  readonly retryable: boolean;

  constructor(message: string, options: { status?: number; code?: string; retryable?: boolean } = {}) {
    super(message);
    this.name = 'ProviderError';
    this.status = options.status ?? 0;
    this.code = options.code ?? 'provider_error';
    this.retryable = options.retryable ?? false;
  }
}

export function isRetryableProviderError(error: unknown): boolean {
  if (error instanceof ProviderError) return error.retryable;
  if (error instanceof ValidationError) return false;
  if (error instanceof Error && /validation|invalid json|not valid json|no json/i.test(error.message)) return false;
  const message = error instanceof Error ? error.message : String(error);
  return /\b(408|425|429|500|502|503|504)\b|timeout|timed out|temporar|network|fetch failed|ECONN|rate limit/i.test(message);
}

interface BreakerState {
  failures: number;
  openUntil: number;
}

export interface CircuitBreakerOptions {
  threshold?: number;
  cooldownMs?: number;
  now?: () => number;
}

/** Small per-provider breaker. Opens after N consecutive failures, then half-opens. */
export class CircuitBreaker {
  private readonly threshold: number;
  private readonly cooldownMs: number;
  private readonly now: () => number;
  private readonly states = new Map<string, BreakerState>();

  constructor(options: CircuitBreakerOptions = {}) {
    this.threshold = options.threshold ?? 3;
    this.cooldownMs = options.cooldownMs ?? 60_000;
    this.now = options.now ?? (() => Date.now());
  }

  allow(providerId: string): boolean {
    const state = this.states.get(providerId);
    if (!state) return true;
    return state.openUntil === 0 || this.now() >= state.openUntil;
  }

  success(providerId: string): void {
    this.states.delete(providerId);
  }

  failure(providerId: string): void {
    const current = this.states.get(providerId) ?? { failures: 0, openUntil: 0 };
    const failures = current.failures + 1;
    this.states.set(providerId, {
      failures,
      openUntil: failures >= this.threshold ? this.now() + this.cooldownMs : 0,
    });
  }

  snapshot(): Record<string, BreakerState> {
    return Object.fromEntries(this.states);
  }
}

export interface ModelRouterOptions {
  breaker?: CircuitBreaker;
  maxValidationAttempts?: number;
  /** Retries for 429/5xx/network failures before moving to the next provider. */
  maxTransportAttempts?: number;
  retryDelayMs?: number;
  sleep?: (ms: number) => Promise<void>;
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Markers that open the teacher's own words. Everything before the last one (board, files) is dropped. */
const TEACHER_REQUEST_MARKERS = ['طلب المدرس:', 'Teacher request:'];

function promptOnlyMessages(messages: AiMessage[]): AiMessage[] {
  return messages.map((message) => {
    if (message.role !== 'user') return message;
    const index = Math.max(...TEACHER_REQUEST_MARKERS.map((marker) => message.content.lastIndexOf(marker)));
    return index < 0 ? message : { ...message, content: message.content.slice(index) };
  });
}

function repairMessage(reason: string): AiMessage {
  return {
    role: 'user',
    content: `الرد السابق غير صالح (${reason}). أعد الإخراج الآن بصيغة JSON فقط مطابقة للمخطط، دون أي شرح أو Markdown.`,
  };
}

/**
 * Task-aware provider router with validation retry, fallback and circuit breaking.
 * Providers are adapters; this class has no network or database code.
 */
export class ModelRouter {
  private readonly providers: ProviderAdapter[];
  private readonly breaker: CircuitBreaker;
  private readonly maxValidationAttempts: number;
  private readonly maxTransportAttempts: number;
  private readonly retryDelayMs: number;
  private readonly sleep: (ms: number) => Promise<void>;

  constructor(providers: ProviderAdapter[], options: ModelRouterOptions = {}) {
    this.providers = providers;
    this.breaker = options.breaker ?? new CircuitBreaker();
    this.maxValidationAttempts = Math.max(1, options.maxValidationAttempts ?? 2);
    this.maxTransportAttempts = Math.max(1, options.maxTransportAttempts ?? 2);
    this.retryDelayMs = Math.max(0, options.retryDelayMs ?? 200);
    this.sleep = options.sleep ?? defaultSleep;
  }

  /**
   * Streams tokens from the first healthy provider. If a provider has already
   * emitted text, a failure is surfaced instead of retrying: the caller cannot
   * safely un-draw partial steps. Providers that do not stream emit once.
   */
  async stream(request: CompletionRequest): Promise<CompletionResult> {
    const candidates = this.providers.filter((provider) => provider.tasks.includes(request.task));
    if (candidates.length === 0) throw new RouterError(`no provider configured for task ${request.task}`);

    const attempts: string[] = [];
    for (const provider of candidates) {
      if (!this.breaker.allow(provider.id)) {
        attempts.push(`${provider.id}: circuit open`);
        continue;
      }
      let messages = provider.contextPolicy === 'prompt-only'
        ? promptOnlyMessages(request.messages)
        : request.messages;
      let stopProvider = false;
      validationLoop: for (let validationAttempt = 1; validationAttempt <= this.maxValidationAttempts; validationAttempt += 1) {
        const transportLimit = provider.maxTransportAttempts ?? this.maxTransportAttempts;
        for (let transportAttempt = 1; transportAttempt <= transportLimit; transportAttempt += 1) {
          const started = Date.now();
          let text = '';
          let emitted = false;
          let validating = false;
          const emit = (chunk: string) => {
            if (!chunk) return;
            text += chunk;
            emitted = true;
            request.onDelta?.(chunk);
          };
          try {
            if (provider.stream) {
              const result = await provider.stream({ ...request, messages }, emit);
              const output = text || result.text;
              validating = true;
              if (request.validate) request.validate(output);
              validating = false;
              if (!emitted && result.text) request.onDelta?.(result.text);
              this.breaker.success(provider.id);
              return { ...result, text: output, latencyMs: Date.now() - started };
            }
            const result = await provider.complete({ ...request, messages });
            validating = true;
            if (request.validate) request.validate(result.text);
            validating = false;
            request.onDelta?.(result.text);
            this.breaker.success(provider.id);
            return { ...result, latencyMs: Date.now() - started };
          } catch (error) {
            const reason = error instanceof Error ? error.message : String(error);
            attempts.push(`${provider.id}#${validationAttempt}.${transportAttempt}: ${reason}`);
            if (emitted) {
              this.breaker.failure(provider.id);
              throw new RouterError('stream failed after partial output', attempts);
            }
            if (!validating) {
              if (isRetryableProviderError(error) && transportAttempt < transportLimit) {
                if (this.retryDelayMs > 0) await this.sleep(this.retryDelayMs);
                continue;
              }
              stopProvider = true;
              break;
            }
            if (request.validate && validationAttempt < this.maxValidationAttempts) {
              messages = [...request.messages, repairMessage(reason)];
              continue validationLoop;
            }
            stopProvider = true;
            break;
          }
        }
        if (stopProvider) break;
      }
      this.breaker.failure(provider.id);
    }
    throw new RouterError('all AI providers failed', attempts);
  }

  async complete(request: CompletionRequest): Promise<CompletionResult> {
    const candidates = this.providers.filter((provider) => provider.tasks.includes(request.task));
    if (candidates.length === 0) throw new RouterError(`no provider configured for task ${request.task}`);

    const attempts: string[] = [];
    for (const provider of candidates) {
      if (!this.breaker.allow(provider.id)) {
        attempts.push(`${provider.id}: circuit open`);
        continue;
      }
      let messages = provider.contextPolicy === 'prompt-only'
        ? promptOnlyMessages(request.messages)
        : request.messages;
      let stopProvider = false;
      validationLoop: for (let validationAttempt = 1; validationAttempt <= this.maxValidationAttempts; validationAttempt += 1) {
        const transportLimit = provider.maxTransportAttempts ?? this.maxTransportAttempts;
        for (let transportAttempt = 1; transportAttempt <= transportLimit; transportAttempt += 1) {
          const started = Date.now();
          let validating = false;
          try {
            const result = await provider.complete({ ...request, messages });
            validating = true;
            if (request.validate) request.validate(result.text);
            validating = false;
            this.breaker.success(provider.id);
            return { ...result, latencyMs: Date.now() - started };
          } catch (error) {
            const reason = error instanceof Error ? error.message : String(error);
            attempts.push(`${provider.id}#${validationAttempt}.${transportAttempt}: ${reason}`);
            if (!validating) {
              if (isRetryableProviderError(error) && transportAttempt < transportLimit) {
                if (this.retryDelayMs > 0) await this.sleep(this.retryDelayMs);
                continue;
              }
              stopProvider = true;
              break;
            }
            if (request.validate && validationAttempt < this.maxValidationAttempts) {
              messages = [...request.messages, repairMessage(reason)];
              continue validationLoop;
            }
            stopProvider = true;
            break;
          }
        }
        if (stopProvider) break;
      }
      this.breaker.failure(provider.id);
    }
    throw new RouterError('all AI providers failed', attempts);
  }
}
