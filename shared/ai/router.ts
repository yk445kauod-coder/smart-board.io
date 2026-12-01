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

export interface CompletionResult {
  text: string;
  provider: string;
  model: string;
  latencyMs: number;
}

export interface ProviderCompletion {
  text: string;
  provider: string;
  model: string;
}

export interface ProviderAdapter {
  id: string;
  label: string;
  tasks: AiTask[];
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

  constructor(providers: ProviderAdapter[], options: ModelRouterOptions = {}) {
    this.providers = providers;
    this.breaker = options.breaker ?? new CircuitBreaker();
    this.maxValidationAttempts = Math.max(1, options.maxValidationAttempts ?? 2);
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
      let messages = request.messages;
      for (let attempt = 1; attempt <= this.maxValidationAttempts; attempt += 1) {
        const started = Date.now();
        let text = '';
        let emitted = false;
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
            if (request.validate) request.validate(output);
            if (!emitted && result.text) request.onDelta?.(result.text);
            this.breaker.success(provider.id);
            return { ...result, text: output, latencyMs: Date.now() - started };
          }
          const result = await provider.complete({ ...request, messages });
          if (request.validate) request.validate(result.text);
          request.onDelta?.(result.text);
          this.breaker.success(provider.id);
          return { ...result, latencyMs: Date.now() - started };
        } catch (error) {
          const reason = error instanceof Error ? error.message : String(error);
          attempts.push(`${provider.id}#${attempt}: ${reason}`);
          if (emitted) {
            this.breaker.failure(provider.id);
            throw new RouterError('stream failed after partial output', attempts);
          }
          if (request.validate && attempt < this.maxValidationAttempts) {
            messages = [...request.messages, repairMessage(reason)];
            continue;
          }
          break;
        }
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
      let messages = request.messages;
      for (let attempt = 1; attempt <= this.maxValidationAttempts; attempt += 1) {
        const started = Date.now();
        try {
          const result = await provider.complete({ ...request, messages });
          if (request.validate) request.validate(result.text);
          this.breaker.success(provider.id);
          return { ...result, latencyMs: Date.now() - started };
        } catch (error) {
          const reason = error instanceof Error ? error.message : String(error);
          attempts.push(`${provider.id}#${attempt}: ${reason}`);
          if (request.validate && attempt < this.maxValidationAttempts) {
            messages = [...request.messages, repairMessage(reason)];
            continue;
          }
          break;
        }
      }
      this.breaker.failure(provider.id);
    }
    throw new RouterError('all AI providers failed', attempts);
  }
}
