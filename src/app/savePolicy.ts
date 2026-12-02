const NON_RETRYABLE_SAVE_STATUSES = new Set([400, 401, 403, 404, 409, 413, 415, 422]);

export function shouldRetrySave(status: number): boolean {
  return !NON_RETRYABLE_SAVE_STATUSES.has(status);
}

export function saveRetryDelay(attempt: number): number {
  return Math.min(30_000, 2_000 * 2 ** Math.min(Math.max(0, attempt), 4));
}
