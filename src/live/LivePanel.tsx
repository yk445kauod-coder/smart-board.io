import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../app/api';
import { messageFromError } from '../../shared/errors';

interface LivePanelProps {
  orgId: string;
  boardId: string;
  token: string | null;
  onClose: () => void;
}

export function LivePanel({ orgId, boardId, token, onClose }: LivePanelProps) {
  const [link, setLink] = useState('');
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const create = useCallback(async () => {
    if (!token) {
      setError('يلزم تسجيل الدخول لإنشاء رابط مشاركة.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await apiFetch<{ share: { token: string; expiresAt: string } }>(
        `/api/orgs/${orgId}/boards/${boardId}/share`,
        { method: 'POST', token, body: { days: 7 } },
      );
      setLink(`${window.location.origin}/app/boards/${boardId}?live=1&share=${encodeURIComponent(result.share.token)}`);
    } catch (err) {
      setError(messageFromError(err, 'تعذّر إنشاء رابط المشاركة'));
    } finally {
      setBusy(false);
    }
  }, [boardId, orgId, token]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- opening the panel creates one server-side share link
    void create();
  }, [create]);

  const copy = async () => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const revoke = async () => {
    if (!token) return;
    setBusy(true);
    try {
      await apiFetch(`/api/orgs/${orgId}/boards/${boardId}/share`, { method: 'DELETE', token });
      setLink('');
    } catch (err) {
      setError(messageFromError(err, 'تعذّر إيقاف المشاركة'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-slate-900/50 p-4" role="dialog" aria-label="وضع Live">
      <div className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-elev-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">وضع Live</h2>
            <p className="mt-1 text-sm text-slate-500">شارك رابطاً صريحاً ومؤقتاً مع الطلاب. كل حفظ يظهر عندهم خلال ثانية.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="إغلاق" className="rounded-lg px-2 py-1 text-slate-400 hover:bg-slate-100">×</button>
        </div>

        {error && <p className="mt-4 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700" role="alert">{error}</p>}

        <label className="mt-4 block text-xs font-semibold text-slate-600">
          رابط المشاهدة (صالح 7 أيام)
          <input
            readOnly
            value={link}
            placeholder={busy ? 'جارٍ إنشاء الرابط…' : 'لا يوجد رابط نشط'}
            onFocus={(event) => event.currentTarget.select()}
            aria-label="رابط المشاهدة المباشرة"
            className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-700"
          />
        </label>

        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={() => void copy()} disabled={!link} className="rounded-xl bg-emerald-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">
            {copied ? 'تم النسخ' : 'نسخ الرابط'}
          </button>
          <a href={link || undefined} target="_blank" rel="noreferrer" aria-disabled={!link} className={`rounded-xl border border-slate-200 px-3 py-2 text-sm ${link ? 'text-slate-700' : 'pointer-events-none text-slate-300'}`}>
            افتح عرض الطالب
          </a>
          <button type="button" onClick={() => void revoke()} disabled={!link || busy} className="rounded-xl border border-rose-200 px-3 py-2 text-sm text-rose-700 disabled:opacity-50">
            إيقاف المشاركة
          </button>
          <button type="button" onClick={onClose} className="rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-500">
            إغلاق
          </button>
        </div>

        <p className="mt-4 rounded-xl bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-800">
          الرابط للقراءة فقط، وينتهي بعد 7 أيام أو عند إيقاف المشاركة. لا تشاركه خارج الفصل.
        </p>
      </div>
    </div>
  );
}
