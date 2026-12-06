import { useEffect, useState } from 'react';
import { createRealtimeClient } from '@neon/realtime/client';
import { BoardDoc } from '../../shared/board/model';
import { apiFetch } from '../app/api';

export type LiveStatus = 'connecting' | 'live' | 'stale' | 'error' | 'closed';

export interface LiveBoardState {
  doc: BoardDoc | null;
  title: string;
  status: LiveStatus;
  error: string | null;
  updatedAt: string | null;
}

interface LiveRow {
  id: string;
  title: string;
  doc: unknown;
  updated_at: unknown;
}

export interface ParsedLiveRow {
  doc: BoardDoc;
  title: string;
  updatedAt: string | null;
}

/** Realtime rows cross a trust boundary: parse the JSONB document defensively. */
export function parseLiveRow(raw: unknown): ParsedLiveRow | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as Record<string, unknown>;
  let value = row.doc;
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value);
    } catch {
      return null;
    }
  }
  const parsed = BoardDoc.safeParse(value);
  if (!parsed.success) return null;
  const updatedAt = row.updated_at instanceof Date
    ? row.updated_at.toISOString()
    : typeof row.updated_at === 'string'
      ? row.updated_at
      : null;
  return {
    doc: parsed.data,
    title: typeof row.title === 'string' ? row.title : 'سبورة مباشرة',
    updatedAt,
  };
}

function realtimeUrl(): string {
  return ((import.meta.env.VITE_NEON_REALTIME_URL as string | undefined) ?? '').trim();
}

export function useLiveBoard(orgId: string, boardId: string, token: string | null, share = ''): LiveBoardState {
  const [state, setState] = useState<LiveBoardState>({
    doc: null,
    title: 'سبورة مباشرة',
    status: realtimeUrl() ? 'connecting' : 'error',
    error: realtimeUrl() ? null : 'Realtime غير مهيأ في هذه النسخة (VITE_NEON_REALTIME_URL).',
    updatedAt: null,
  });

  useEffect(() => {
    const url = realtimeUrl();
    if (!url || !token) {
      if (!token) {
        setState((current) => ({ ...current, status: 'error', error: 'يلزم تسجيل الدخول لمشاهدة البث.' }));
      }
      return;
    }

    let cancelled = false;
    let client: ReturnType<typeof createRealtimeClient> | null = null;
    let subscription: { unsubscribe: () => void } | null = null;
    let stop: (() => void) | null = null;
    let retry = 0;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;

    const cleanupConnection = () => {
      stop?.();
      subscription?.unsubscribe();
      client?.close();
      stop = null;
      subscription = null;
      client = null;
    };

    const scheduleReconnect = () => {
      if (cancelled || retry >= 5 || retryTimer !== null) return;
      const delay = Math.min(30_000, 1_000 * 2 ** retry);
      retry += 1;
      setState((current) => ({ ...current, status: 'stale', error: 'انقطع البث، جارٍ إعادة الاتصال…' }));
      retryTimer = setTimeout(() => {
        retryTimer = null;
        if (cancelled) return;
        cleanupConnection();
        void start();
      }, delay);
    };

    const start = async (): Promise<void> => {
      try {
        const query = share ? `?share=${encodeURIComponent(share)}` : '';
        const result = await apiFetch<{ sealed: unknown }>(`/api/orgs/${orgId}/boards/${boardId}/live${query}`, {
          method: 'POST',
          token,
        });
        if (cancelled) return;
        if (!result.sealed) throw new Error('تعذّر إنشاء قناة البث.');
        client = createRealtimeClient({ url });
        const live = client.subscribe<LiveRow>(result.sealed as never);
        subscription = live;
        stop = live.onChange((snapshot) => {
          if (cancelled) return;
          if (snapshot.error) {
            setState((current) => ({ ...current, status: 'stale', error: snapshot.error?.message ?? 'انقطع البث.' }));
            scheduleReconnect();
            return;
          }
          const parsed = parseLiveRow(snapshot.data?.[0]);
          retry = 0;
          setState((current) => ({
            ...current,
            doc: parsed?.doc ?? current.doc,
            title: parsed?.title ?? current.title,
            updatedAt: parsed?.updatedAt ?? current.updatedAt,
            status: snapshot.status,
            error: null,
          }));
          if (snapshot.status === 'closed') scheduleReconnect();
        });
      } catch (error) {
        if (!cancelled) {
          setState((current) => ({
            ...current,
            status: 'stale',
            error: error instanceof Error ? error.message : 'تعذّر الاتصال بالبث المباشر.',
          }));
          scheduleReconnect();
        }
      }
    };

    void start();
    return () => {
      cancelled = true;
      if (retryTimer !== null) clearTimeout(retryTimer);
      cleanupConnection();
    };
  }, [orgId, boardId, token, share]);

  return state;
}
