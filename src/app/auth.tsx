import { createAuthClient } from '@neon/auth';
import { apiFetch, setTokenRefresher } from './api';
import { jwtExpiresAt, refreshDelay, tokenExpiresSoon } from './session';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  emailVerified: boolean;
}

interface AuthClientLike {
  signUp: { email: (input: { email: string; password: string; name?: string }) => Promise<unknown> };
  signIn: { email: (input: { email: string; password: string }) => Promise<unknown> };
  signOut: () => Promise<unknown>;
  getSession: () => Promise<unknown>;
  sendVerificationEmail: (input: { email: string; callbackURL?: string }) => Promise<unknown>;
  emailOtp: {
    sendVerificationOtp: (input: { email: string; type: 'email-verification' }) => Promise<unknown>;
    verifyEmail: (input: { email: string; otp: string }) => Promise<unknown>;
  };
}

const baseUrl = (import.meta.env.VITE_NEON_AUTH_BASE_URL as string | undefined) ?? '';
const AUTH_CACHE_KEY = 'smartboard:auth-user';
const PENDING_CONSENT_KEY = 'smartboard:pending-consent';
const client = baseUrl ? (createAuthClient(baseUrl) as unknown as AuthClientLike) : null;

export const authConfigured = Boolean(client);

export const authBaseUrl = baseUrl;

function authEndpoint(path: string): string {
  return `${baseUrl.replace(/\/$/, '')}${path}`;
}

async function authJson(path: string, body: unknown): Promise<Record<string, unknown>> {
  if (!baseUrl) throw new Error('إعداد المصادقة غير مكتمل (VITE_NEON_AUTH_BASE_URL)');
  const response = await fetch(authEndpoint(path), {
    method: 'POST',
    credentials: 'include',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify(body),
  }).catch(() => {
    throw new Error('تعذّر الاتصال بخدمة الدخول. تحقق من الشبكة ثم أعد المحاولة.');
  });
  const payload = await response.json().catch(() => null) as Record<string, unknown> | null;
  if (!response.ok) {
    const message = typeof payload?.message === 'string' ? payload.message : '';
    if (/invalid token|expired/i.test(message)) throw new Error('رابط استعادة كلمة المرور غير صالح أو منتهي الصلاحية.');
    throw new Error('تعذّر إكمال العملية. حاول مرة أخرى.');
  }
  return payload ?? {};
}

/** Sends the Neon Auth reset email. The API intentionally answers the same
 * way for unknown emails so the form cannot be used to enumerate accounts. */
export async function requestPasswordReset(email: string): Promise<void> {
  await authJson('/request-password-reset', {
    email: email.trim(),
    redirectTo: `${window.location.origin}/reset-password`,
  });
}

export async function resetPassword(token: string, password: string): Promise<void> {
  await authJson('/reset-password', { token, newPassword: password });
}

function readEmailVerified(user: Record<string, unknown>): boolean | null {
  if (typeof user.emailVerified === 'boolean') return user.emailVerified;
  if (typeof user.email_verified === 'boolean') return user.email_verified;
  return null;
}

function extractUser(result: unknown): SessionUser | null {
  if (!result || typeof result !== 'object') return null;
  const data = 'data' in result ? (result as { data?: unknown }).data : result;
  if (!data || typeof data !== 'object') return null;
  const user = 'user' in data ? (data as { user?: unknown }).user : data;
  if (!user || typeof user !== 'object') return null;
  const u = user as Record<string, unknown>;
  if (typeof u.id !== 'string') return null;
  return {
    id: u.id,
    email: typeof u.email === 'string' ? u.email : '',
    name: typeof u.name === 'string' ? u.name : '',
    emailVerified: readEmailVerified(u) ?? true,
  };
}

function needsEmailVerification(result: unknown): boolean {
  if (!result || typeof result !== 'object') return false;
  const data = 'data' in result ? (result as { data?: unknown }).data : result;
  if (!data || typeof data !== 'object') return false;
  const user = 'user' in data ? (data as { user?: unknown }).user : data;
  return Boolean(user && typeof user === 'object' && readEmailVerified(user as Record<string, unknown>) === false);
}

function savePendingConsent(consent: SignupConsent) {
  try { localStorage.setItem(PENDING_CONSENT_KEY, JSON.stringify(consent)); } catch { /* storage may be disabled */ }
}

async function flushPendingConsent(token: string) {
  let consent: SignupConsent | null = null;
  try {
    const raw = localStorage.getItem(PENDING_CONSENT_KEY);
    consent = raw ? (JSON.parse(raw) as SignupConsent) : null;
  } catch { return; }
  if (!consent) return;
  try {
    await apiFetch('/api/consent', { method: 'POST', token, body: consent });
    localStorage.removeItem(PENDING_CONSENT_KEY);
  } catch { /* keep it for the next authenticated visit */ }
}

function extractError(result: unknown): string | null {
  if (!result || typeof result !== 'object') return null;
  const error = (result as { error?: unknown }).error;
  if (!error) return null;
  if (typeof error === 'string') return error;
  if (typeof error === 'object' && 'message' in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === 'string') return message;
  }
  return 'تعذّر إكمال العملية';
}

function authError(error: unknown): Error {
  const message = error instanceof Error ? error.message : '';
  if (/failed to fetch|networkerror|load failed|fetch failed|network request failed/i.test(message)) {
    return new Error('تعذّر الاتصال بخدمة الدخول. تحقق من الشبكة ثم أعد المحاولة.');
  }
  if (/invalid otp|invalid code|otp/i.test(message)) {
    return new Error('رمز التحقق غير صحيح أو منتهي الصلاحية. اطلب رمزاً جديداً.');
  }
  if (/invalid|incorrect|credentials|password|unauthorized/i.test(message)) {
    return new Error('البريد الإلكتروني أو كلمة المرور غير صحيحة.');
  }
  return error instanceof Error ? error : new Error('تعذّر إكمال العملية');
}

async function readToken(): Promise<string | null> {
  if (!baseUrl) return null;
  try {
    const response = await fetch(`${baseUrl}/token`, {
      credentials: 'include',
      headers: { accept: 'application/json' },
    });
    if (!response.ok) return null;
    const data = (await response.json()) as { token?: unknown };
    return typeof data.token === 'string' ? data.token : null;
  } catch {
    return null;
  }
}

export interface SignupConsent {
  ageBand: 'adult' | 'minor';
  guardianConsent: boolean;
  guardianEmail?: string;
}

interface AuthContextValue {
  user: SessionUser | null;
  verificationRequired: boolean;
  token: string | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<{ needsVerification: boolean }>;
  signUp: (email: string, password: string, name: string, consent?: SignupConsent) => Promise<{ needsVerification: boolean }>;
  sendVerificationEmail: (email: string) => Promise<void>;
  verifyEmail: (email: string, otp: string) => Promise<void>;
  signOut: () => Promise<void>;
  deleteAccount: () => Promise<void>;
  refresh: () => Promise<void>;
}

function readCachedUser(): SessionUser | null {
  try {
    const raw = localStorage.getItem(AUTH_CACHE_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as Record<string, unknown>;
    if (typeof value.id !== 'string') return null;
    return {
      id: value.id,
      email: typeof value.email === 'string' ? value.email : '',
      name: typeof value.name === 'string' ? value.name : '',
      emailVerified: value.emailVerified !== false,
    };
  } catch {
    return null;
  }
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [verificationRequired, setVerificationRequired] = useState(false);
  const refreshing = useRef<Promise<string | null> | null>(null);

  const refreshToken = useCallback(async (): Promise<string | null> => {
    if (!client) return null;
    if (refreshing.current) return refreshing.current;
    const pending = readToken()
      .then((next) => {
        if (next) setToken(next);
        return next;
      })
      .finally(() => {
        refreshing.current = null;
      });
    refreshing.current = pending;
    return pending;
  }, []);

  const refresh = useCallback(async () => {
    if (!client) {
      setUser(null);
      setToken(null);
      setLoading(false);
      return;
    }
    const session = await client.getSession().catch(() => null);
    const nextUser = extractUser(session);
    if (nextUser) {
      try { localStorage.setItem(AUTH_CACHE_KEY, JSON.stringify(nextUser)); } catch { /* storage may be disabled */ }
    } else if (navigator.onLine) {
      try { localStorage.removeItem(AUTH_CACHE_KEY); } catch { /* ignore */ }
    } else {
      const cached = readCachedUser();
      if (cached) {
        setUser(cached);
        setToken(null);
        setLoading(false);
        return;
      }
    }
    setUser(nextUser);
    setToken(nextUser ? await readToken() : null);
    setLoading(false);
  }, []);

  useEffect(() => {
    setTokenRefresher(refreshToken);
    return () => setTokenRefresher(null);
  }, [refreshToken]);

  useEffect(() => {
    if (!token) return;
    const expiresAt = jwtExpiresAt(token);
    if (expiresAt === null) return;
    const timer = window.setTimeout(() => {
      void refreshToken();
    }, refreshDelay(expiresAt));
    return () => window.clearTimeout(timer);
  }, [token, refreshToken]);

  useEffect(() => {
    if (!token) return;
    const refreshIfNeeded = () => {
      if (document.visibilityState === 'visible' && tokenExpiresSoon(token)) void refreshToken();
    };
    document.addEventListener('visibilitychange', refreshIfNeeded);
    window.addEventListener('focus', refreshIfNeeded);
    return () => {
      document.removeEventListener('visibilitychange', refreshIfNeeded);
      window.removeEventListener('focus', refreshIfNeeded);
    };
  }, [token, refreshToken]);

  useEffect(() => {
    void apiFetch<{ verificationRequired?: boolean }>('/api/config')
      .then((config) => setVerificationRequired(Boolean(config.verificationRequired)))
      .catch(() => { /* keep the permissive default; the API still enforces its own flag */ });
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial async fetch
    void refresh();
  }, [refresh]);

  useEffect(() => {
    const onOnline = () => { void refresh(); };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [refresh]);

  const signIn = useCallback(async (email: string, password: string) => {
    if (!client) throw new Error('إعداد المصادقة غير مكتمل (VITE_NEON_AUTH_BASE_URL)');
    try {
      // A previous unverified account may still have a cookie. Clear it before
      // switching accounts, otherwise the next refresh can restore the old user.
      await client.signOut().catch(() => undefined);
      try { localStorage.removeItem(AUTH_CACHE_KEY); } catch { /* storage may be disabled */ }
      setUser(null);
      setToken(null);
      const result = await client.signIn.email({ email, password });
      const error = extractError(result);
      if (error) throw new Error(error);
      const session = await client.getSession().catch(() => null);
      const sessionUser = extractUser(session);
      const needsVerification = verificationRequired && (needsEmailVerification(result) || (sessionUser ? !sessionUser.emailVerified : false));
      await refresh();
      return { needsVerification };
    } catch (error) {
      throw authError(error);
    }
  }, [refresh, verificationRequired]);

  const signUp = useCallback(async (email: string, password: string, name: string, consent?: SignupConsent) => {
    if (!client) throw new Error('إعداد المصادقة غير مكتمل (VITE_NEON_AUTH_BASE_URL)');
    try {
      await client.signOut().catch(() => undefined);
      try { localStorage.removeItem(AUTH_CACHE_KEY); } catch { /* storage may be disabled */ }
      setUser(null);
      setToken(null);
      const result = await client.signUp.email({ email, password, name });
      const error = extractError(result);
      if (error) throw new Error(error);
      const needsVerification = verificationRequired && needsEmailVerification(result);
      if (consent) savePendingConsent(consent);
      await refresh();
      if (consent && !needsVerification) {
        const sessionToken = await readToken();
        if (sessionToken) await flushPendingConsent(sessionToken);
      }
      return { needsVerification };
    } catch (error) {
      throw authError(error);
    }
  }, [refresh, verificationRequired]);

  const sendVerificationEmail = useCallback(async (email: string) => {
    if (!client) throw new Error('إعداد المصادقة غير مكتمل (VITE_NEON_AUTH_BASE_URL)');
    try {
      const result = await client.emailOtp.sendVerificationOtp({ email, type: 'email-verification' });
      const error = extractError(result);
      if (error) throw new Error(error);
    } catch (error) {
      throw authError(error);
    }
  }, []);

  const verifyEmail = useCallback(async (email: string, otp: string) => {
    if (!client) throw new Error('إعداد المصادقة غير مكتمل (VITE_NEON_AUTH_BASE_URL)');
    try {
      // Drop any stale cookie from a previous account before verifying this one.
      await client.signOut().catch(() => undefined);
      try { localStorage.removeItem(AUTH_CACHE_KEY); } catch { /* storage may be disabled */ }
      setUser(null);
      setToken(null);
      const result = await client.emailOtp.verifyEmail({ email, otp: otp.trim() });
      const error = extractError(result);
      if (error) throw new Error(error);
      const verified = extractUser(result);
      if (verified) {
        const nextUser = { ...verified, emailVerified: true };
        setUser(nextUser);
        try { localStorage.setItem(AUTH_CACHE_KEY, JSON.stringify(nextUser)); } catch { /* storage may be disabled */ }
        const sessionToken = await readToken();
        setToken(sessionToken);
        if (sessionToken) await flushPendingConsent(sessionToken);
      } else {
        await refresh();
      }
    } catch (error) {
      throw authError(error);
    }
  }, [refresh]);

  const signOut = useCallback(async () => {
    if (client) await client.signOut().catch(() => undefined);
    try { localStorage.removeItem(AUTH_CACHE_KEY); } catch { /* ignore */ }
    setUser(null);
    setToken(null);
  }, []);

  const deleteAccount = useCallback(async () => {
    if (!client) throw new Error('إعداد المصادقة غير مكتمل (VITE_NEON_AUTH_BASE_URL)');
    if (!token) throw new Error('انتهت الجلسة؛ سجّل الدخول ثم أعد المحاولة');
    await apiFetch('/api/me', { method: 'DELETE', token, body: { confirm: 'DELETE' } });
    try { localStorage.removeItem(AUTH_CACHE_KEY); } catch { /* ignore */ }
    setUser(null);
    setToken(null);
  }, [token]);

  const value = useMemo(
    () => ({ user, verificationRequired, token, loading, signIn, signUp, sendVerificationEmail, verifyEmail, signOut, deleteAccount, refresh }),
    [user, verificationRequired, token, loading, signIn, signUp, sendVerificationEmail, verifyEmail, signOut, deleteAccount, refresh],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
