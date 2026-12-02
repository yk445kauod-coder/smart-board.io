import { describe, expect, it, vi } from 'vitest';
import {
  codeForStatus,
  errorMessage,
  isDatabaseUnavailable,
  isRetryableStatus,
  isTransientDatabaseError,
  messageFromError,
} from '../../shared/errors';
import { isNetworkError, retry, TransientError } from '../../shared/retry';

describe('shared error catalog', () => {
  it('maps known API codes to Arabic copy', () => {
    expect(errorMessage('ai_daily_limit_reached')).toContain('للحد اليومي');
    expect(errorMessage('storage_unavailable')).toContain('التخزين');
    expect(errorMessage('database_unavailable')).toContain('قاعدة البيانات');
  });

  it('keeps a human server detail but hides raw codes', () => {
    expect(errorMessage('http_error', 'key is required')).toBe('key is required');
    expect(errorMessage('unknown_code', 'unknown_code')).toBe('حدث خطأ غير متوقع. حاول مرة أخرى.');
    expect(errorMessage(undefined, 'invalid input')).toBe('invalid input');
    expect(errorMessage('http_error', 'ai_daily_limit_reached')).toContain('للحد اليومي');
  });

  it('maps statuses and retryability', () => {
    expect(codeForStatus(401)).toBe('unauthorized');
    expect(codeForStatus(429)).toBe('rate_limited');
    expect(codeForStatus(503)).toBe('service_unavailable');
    expect(isRetryableStatus(429)).toBe(true);
    expect(isRetryableStatus(503)).toBe(true);
    expect(isRetryableStatus(402)).toBe(false);
    expect(isRetryableStatus(400)).toBe(false);
  });

  it('recognises transient database failures without retrying quota exhaustion', () => {
    expect(isDatabaseUnavailable({ code: '53000', message: 'insufficient resources' })).toBe(true);
    expect(isDatabaseUnavailable(new Error('Connection terminated due to connection timeout'))).toBe(true);
    expect(isDatabaseUnavailable({ status: 402, message: 'quota' })).toBe(true);
    expect(isTransientDatabaseError({ status: 402, message: 'quota' })).toBe(false);
    expect(isTransientDatabaseError(new Error('validation failed'))).toBe(false);
  });

  it('turns a coded error into its Arabic message', () => {
    const error = Object.assign(new Error('raw detail'), { code: 'search_unavailable' });
    expect(messageFromError(error, 'تعذّر البحث')).toContain('البحث');
    expect(messageFromError(new Error('plain detail'), 'تعذّر البحث')).toBe('plain detail');
  });
});

describe('retry helper', () => {
  it('retries transient failures with exponential backoff', async () => {
    const sleeps: number[] = [];
    let calls = 0;
    const result = await retry(async () => {
      calls += 1;
      if (calls < 3) throw new TransientError('503', 503);
      return 'ok';
    }, { attempts: 3, baseDelayMs: 10, sleep: async (ms) => { sleeps.push(ms); } });

    expect(result).toBe('ok');
    expect(calls).toBe(3);
    expect(sleeps).toEqual([10, 20]);
  });

  it('stops immediately when shouldRetry says no', async () => {
    const operation = vi.fn(async () => { throw new TransientError('402', 402); });
    await expect(retry(operation, { attempts: 3, shouldRetry: () => false })).rejects.toThrow('402');
    expect(operation).toHaveBeenCalledTimes(1);
  });

  it('recognises browser and Node network failures', () => {
    expect(isNetworkError(new TypeError('Failed to fetch'))).toBe(true);
    expect(isNetworkError(new Error('fetch failed'))).toBe(true);
    expect(isNetworkError(new Error('ECONNRESET'))).toBe(true);
    expect(isNetworkError(new Error('invalid json'))).toBe(false);
    expect(isNetworkError(Object.assign(new Error('aborted'), { name: 'AbortError' }))).toBe(false);
  });

  it('honours Retry-After from a transient error', async () => {
    const sleeps: number[] = [];
    let calls = 0;
    await retry(async () => {
      calls += 1;
      if (calls === 1) throw new TransientError('429', 429, 900);
      return true;
    }, { attempts: 2, baseDelayMs: 10, sleep: async (ms) => { sleeps.push(ms); } });
    expect(sleeps).toEqual([900]);
  });
});
