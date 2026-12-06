import { useState, type FormEvent } from 'react';
import { apiFetch } from '../api';
import { useAuth } from '../auth';
import { useWorkspace } from '../workspace';
import { messageFromError } from '../../../shared/errors';

export function ConsentGate() {
  const { token } = useAuth();
  const { refresh } = useWorkspace();
  const [adult, setAdult] = useState<boolean | null>(null);
  const [guardianConsent, setGuardianConsent] = useState(false);
  const [guardianEmail, setGuardianEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    if (adult === null) {
      setError('حدّد عمرك أولاً.');
      return;
    }
    if (!adult && !guardianConsent) {
      setError('موافقة ولي الأمر مطلوبة لحسابات أقل من 18.');
      return;
    }
    if (!adult && !/^\S+@\S+\.\S+$/.test(guardianEmail.trim())) {
      setError('أدخل بريد ولي الأمر.');
      return;
    }
    setBusy(true);
    try {
      await apiFetch('/api/consent', {
        method: 'POST',
        token,
        body: {
          ageBand: adult ? 'adult' : 'minor',
          guardianConsent,
          guardianEmail: adult ? undefined : guardianEmail.trim(),
        },
      });
      await refresh();
    } catch (err) {
      setError(messageFromError(err, 'تعذّر حفظ الموافقة'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-5 shadow-elev-2" aria-labelledby="consent-title">
      <h1 id="consent-title" className="text-xl font-bold text-slate-900">قبل متابعة استخدام مساحة العمل</h1>
      <p className="mt-2 text-sm leading-6 text-slate-600">
        نحتاج معرفة الفئة العمرية وموافقة ولي الأمر لحسابات أقل من 18. لا نحفظ تاريخ الميلاد، فقط الفئة.
      </p>
      <form className="mt-4 flex flex-col gap-4" onSubmit={submit}>
        {error && <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700" role="alert">{error}</div>}
        <fieldset className="flex flex-col gap-2 rounded-xl border border-slate-200 p-3">
          <legend className="px-1 text-sm font-medium text-slate-700">العمر</legend>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="radio" name="age" checked={adult === true} onChange={() => setAdult(true)} />
            18 سنة أو أكثر
          </label>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="radio" name="age" checked={adult === false} onChange={() => setAdult(false)} />
            أقل من 18
          </label>
        </fieldset>
        {adult === false && (
          <>
            <label className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-sm leading-6 text-amber-900">
              <input className="mt-1" type="checkbox" checked={guardianConsent} onChange={(event) => setGuardianConsent(event.target.checked)} />
              <span>أقر بأن ولي أمري اطّلع على الشروط وسياسة الخصوصية ووافق على إنشاء الحساب.</span>
            </label>
            <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
              بريد ولي الأمر
              <input
                className="rounded-xl border border-slate-200 px-3 py-2"
                type="email"
                autoComplete="email"
                value={guardianEmail}
                onChange={(event) => setGuardianEmail(event.target.value)}
                required={adult === false}
              />
            </label>
          </>
        )}
        <button type="submit" disabled={busy} className="rounded-xl bg-emerald-600 px-4 py-3 font-semibold text-white disabled:opacity-60">
          {busy ? 'جارٍ الحفظ…' : 'متابعة'}
        </button>
      </form>
    </section>
  );
}
