import { useCallback, useEffect, useState } from 'react';
import type { ProviderCatalogEntry } from '../../../shared/ai/provider-settings';
import { apiFetch } from '../api';
import { useAuth } from '../auth';
import { ErrorNote, Splash } from '../components/Shell';
import { messageFromError } from '../../../shared/errors';

interface Draft {
  enabled: boolean;
  model: string;
  baseUrl: string;
  priority: number;
}

const REASON: Record<string, string> = {
  disabled: 'موقوف من لوحة التحكم',
  missing_key: 'يحتاج مفتاحاً في Cloudflare secrets',
  missing_binding: 'ربط Workers AI غير متاح',
  production_not_approved: 'غير معتمد للإنتاج',
  development_only: 'تطوير فقط',
  unavailable: 'غير متاح',
};

function draftFrom(provider: ProviderCatalogEntry): Draft {
  return {
    enabled: provider.enabled,
    model: provider.model,
    baseUrl: provider.baseUrl,
    priority: provider.priority,
  };
}

export function AdminProvidersPage() {
  const { token } = useAuth();
  const [providers, setProviders] = useState<ProviderCatalogEntry[]>([]);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await apiFetch<{ providers: ProviderCatalogEntry[] }>('/api/admin/providers', { token });
      setProviders(result.providers);
      setDrafts(Object.fromEntries(result.providers.map((provider) => [provider.id, draftFrom(provider)])));
    } catch (err) {
      setError(messageFromError(err, 'تعذّر تحميل مزودي المنصة'));
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial async fetch
    void load();
  }, [load]);

  const flash = (message: string) => {
    setNotice(message);
    setTimeout(() => setNotice(null), 3000);
  };

  const updateDraft = (id: string, patch: Partial<Draft>) => {
    setDrafts((current) => {
      const base = current[id] ?? { enabled: false, model: '', baseUrl: '', priority: 100 };
      return { ...current, [id]: { ...base, ...patch } };
    });
  };

  const save = async (provider: ProviderCatalogEntry) => {
    const draft = drafts[provider.id];
    if (!draft) return;
    setBusy(provider.id);
    setError(null);
    try {
      const result = await apiFetch<{ provider: ProviderCatalogEntry }>(`/api/admin/providers/${provider.id}`, {
        method: 'PATCH',
        token,
        body: {
          enabled: draft.enabled,
          model: draft.model.trim() || null,
          baseUrl: draft.baseUrl.trim() || null,
          priority: draft.priority,
        },
      });
      setProviders((current) => current.map((item) => item.id === provider.id ? result.provider : item));
      setDrafts((current) => ({ ...current, [provider.id]: draftFrom(result.provider) }));
      flash('تم حفظ إعداد المزود');
    } catch (err) {
      setError(messageFromError(err, 'تعذّر حفظ إعداد المزود'));
    } finally {
      setBusy(null);
    }
  };

  const reset = async (provider: ProviderCatalogEntry) => {
    setBusy(provider.id);
    setError(null);
    try {
      const result = await apiFetch<{ provider: ProviderCatalogEntry }>(`/api/admin/providers/${provider.id}`, {
        method: 'DELETE',
        token,
      });
      setProviders((current) => current.map((item) => item.id === provider.id ? result.provider : item));
      setDrafts((current) => ({ ...current, [provider.id]: draftFrom(result.provider) }));
      flash('تمت إعادة المزود إلى الافتراضي');
    } catch (err) {
      setError(messageFromError(err, 'تعذّر إعادة ضبط المزود'));
    } finally {
      setBusy(null);
    }
  };

  if (loading && providers.length === 0) return <Splash label="جارٍ تحميل مزودي المنصة…" />;

  return (
    <div className="flex flex-col gap-5" data-testid="admin-providers">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">المزودون والموديلات</h1>
        <p className="mt-1 text-sm leading-7 text-slate-500">
          تحكم على مستوى المنصة: الترتيب، التشغيل، الموديل، وعنوان الـAPI. التغييرات تطبق على كل المؤسسات.
          المفاتيح تبقى في Cloudflare secrets ولا تُدخل هنا.
        </p>
      </div>

      {error && <ErrorNote>{error}</ErrorNote>}
      {notice && <div className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{notice}</div>}

      <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-6 text-amber-800">
        المزود لا يعمل في production إلا إذا كان اسمه في <code dir="ltr">AI_APPROVED_PROVIDERS</code>.
        المصدر المجاني قد يرفض الطلب (429)؛ الترتيب هنا يحدد الـfallback.
      </div>

      <div className="flex flex-col gap-3">
        {providers.map((provider) => {
          const draft = drafts[provider.id] ?? draftFrom(provider);
          const saving = busy === provider.id;
          return (
            <section key={provider.id} className="rounded-2xl border border-slate-200 bg-white p-4" data-testid={`provider-${provider.id}`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-semibold text-slate-900" dir="ltr">{provider.id}</h2>
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      provider.active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                    }`}>
                      {provider.active ? 'يعمل الآن' : 'غير نشط'}
                    </span>
                    {provider.overridden && <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[11px] text-sky-700">مخصص</span>}
                    {!provider.productionApproved && <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[11px] text-rose-700">غير معتمد للإنتاج</span>}
                    {provider.requiresKey && !provider.keyPresent && <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] text-amber-700">لا يوجد مفتاح</span>}
                  </div>
                  <p className="mt-1 truncate text-xs text-slate-500" dir="ltr">{provider.label}</p>
                  {provider.reason && <p className="mt-1 text-xs text-slate-400">{REASON[provider.reason] ?? provider.reason}</p>}
                </div>
                <label className="flex items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={draft.enabled}
                    disabled={saving}
                    onChange={(event) => updateDraft(provider.id, { enabled: event.target.checked })}
                  />
                  مفعّل
                </label>
              </div>

              <div className="mt-3 grid gap-2 md:grid-cols-[1.4fr_1.6fr_90px]">
                <label className="text-xs text-slate-500">
                  الموديل
                  <input
                    dir="ltr"
                    className="mt-1 w-full rounded-lg border border-slate-200 px-2 py-1.5 text-sm text-slate-800"
                    value={draft.model}
                    disabled={saving}
                    onChange={(event) => updateDraft(provider.id, { model: event.target.value })}
                  />
                </label>
                <label className="text-xs text-slate-500">
                  Base URL
                  <input
                    dir="ltr"
                    className="mt-1 w-full rounded-lg border border-slate-200 px-2 py-1.5 text-sm text-slate-800 disabled:bg-[#f3efe6]"
                    value={draft.baseUrl}
                    disabled={saving || provider.id === 'workers-ai'}
                    placeholder={provider.id === 'workers-ai' ? 'غير مستخدم (binding)' : 'https://…'}
                    onChange={(event) => updateDraft(provider.id, { baseUrl: event.target.value })}
                  />
                </label>
                <label className="text-xs text-slate-500">
                  الترتيب
                  <input
                    type="number"
                    min={0}
                    max={999}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-2 py-1.5 text-sm text-slate-800"
                    value={draft.priority}
                    disabled={saving}
                    onChange={(event) => updateDraft(provider.id, { priority: Number(event.target.value) })}
                  />
                </label>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void save(provider)}
                  className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
                >
                  {saving ? 'جارٍ الحفظ…' : 'حفظ'}
                </button>
                {provider.overridden && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void reset(provider)}
                    className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-600 hover:bg-[#f3efe6] disabled:opacity-60"
                  >
                    إعادة الافتراضي
                  </button>
                )}
                <span className="text-[11px] text-slate-400">
                  {provider.requiresKey ? (provider.keyPresent ? 'المفتاح موجود في secrets' : 'أضف المفتاح في Cloudflare secrets') : 'لا يحتاج مفتاحاً'}
                </span>
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
