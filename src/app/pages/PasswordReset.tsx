import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { requestPasswordReset, resetPassword } from '../auth';
import { AuthShell, inputClass } from './Auth';
import { ErrorNote } from '../components/Shell';
import { messageFromError } from '../../../shared/errors';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await requestPasswordReset(email);
      setSent(true);
    } catch (err) {
      setError(messageFromError(err, 'تعذّر إرسال رابط الاستعادة'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell title="استعادة كلمة المرور" subtitle="سنرسل رابطاً آمناً إلى بريدك لإعادة تعيين كلمة المرور.">
      {sent ? (
        <div className="flex flex-col gap-4">
          <div className="rounded-xl bg-emerald-50 px-4 py-3 text-sm leading-6 text-emerald-800" role="status">
            إن كان هذا البريد مسجلاً لدينا، فسيصلك رابط إعادة التعيين خلال دقائق. تحقق من مجلد الرسائل غير المرغوب فيها أيضاً.
          </div>
          <Link className="rounded-xl bg-emerald-600 px-4 py-3 text-center font-semibold text-white" to="/login">العودة لتسجيل الدخول</Link>
        </div>
      ) : (
        <form className="flex flex-col gap-4" onSubmit={submit}>
          {error && <ErrorNote>{error}</ErrorNote>}
          <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
            الإيميل
            <input
              className={inputClass}
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="teacher@school.edu"
            />
          </label>
          <button className="rounded-xl bg-emerald-600 px-4 py-3 font-semibold text-white disabled:opacity-60" type="submit" disabled={busy}>
            {busy ? 'جارٍ الإرسال…' : 'أرسل رابط الاستعادة'}
          </button>
        </form>
      )}
      <p className="mt-5 text-center text-sm text-slate-500">
        <Link className="font-semibold text-emerald-700" to="/login">العودة لتسجيل الدخول</Link>
      </p>
    </AuthShell>
  );
}

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (password.length < 8) {
      setError('كلمة المرور يجب أن تكون 8 أحرف على الأقل.');
      return;
    }
    if (password !== confirm) {
      setError('كلمتا المرور غير متطابقتين.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await resetPassword(token, password);
      setDone(true);
    } catch (err) {
      setError(messageFromError(err, 'تعذّر تعيين كلمة المرور'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell title="كلمة مرور جديدة" subtitle="اختر كلمة مرور قوية لحسابك.">
      {!token ? (
        <div className="flex flex-col gap-4">
          <ErrorNote>رابط إعادة التعيين غير مكتمل. اطلب رابطاً جديداً من صفحة الاستعادة.</ErrorNote>
          <Link className="rounded-xl bg-emerald-600 px-4 py-3 text-center font-semibold text-white" to="/forgot-password">طلب رابط جديد</Link>
        </div>
      ) : done ? (
        <div className="flex flex-col gap-4">
          <div className="rounded-xl bg-emerald-50 px-4 py-3 text-sm leading-6 text-emerald-800" role="status">
            تم تعيين كلمة المرور. يمكنك الآن تسجيل الدخول بكلمة المرور الجديدة.
          </div>
          <Link className="rounded-xl bg-emerald-600 px-4 py-3 text-center font-semibold text-white" to="/login">تسجيل الدخول</Link>
        </div>
      ) : (
        <form className="flex flex-col gap-4" onSubmit={submit}>
          {error && <ErrorNote>{error}</ErrorNote>}
          <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
            كلمة المرور الجديدة
            <input
              className={inputClass}
              type="password"
              autoComplete="new-password"
              minLength={8}
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="8 أحرف على الأقل"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
            تأكيد كلمة المرور
            <input
              className={inputClass}
              type="password"
              autoComplete="new-password"
              minLength={8}
              required
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
              placeholder="أعد كتابة كلمة المرور"
            />
          </label>
          <button className="rounded-xl bg-emerald-600 px-4 py-3 font-semibold text-white disabled:opacity-60" type="submit" disabled={busy}>
            {busy ? 'جارٍ الحفظ…' : 'احفظ كلمة المرور'}
          </button>
        </form>
      )}
    </AuthShell>
  );
}
