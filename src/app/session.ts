const REFRESH_LEAD_MS = 60_000;
const MIN_REFRESH_DELAY_MS = 5_000;

/** Reads the JWT `exp` claim without verifying the signature. */
export function jwtExpiresAt(token: string): number | null {
  const payload = token.split('.')[1];
  if (!payload) return null;
  try {
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
    const claims = JSON.parse(atob(padded)) as { exp?: unknown };
    return typeof claims.exp === 'number' && Number.isFinite(claims.exp) ? claims.exp * 1000 : null;
  } catch {
    return null;
  }
}

/** Delay until the token should be refreshed; never returns a negative timer. */
export function refreshDelay(expiresAt: number, now = Date.now()): number {
  return Math.max(MIN_REFRESH_DELAY_MS, expiresAt - now - REFRESH_LEAD_MS);
}

export function tokenExpiresSoon(token: string, now = Date.now()): boolean {
  const expiresAt = jwtExpiresAt(token);
  return expiresAt !== null && expiresAt - now <= REFRESH_LEAD_MS;
}
