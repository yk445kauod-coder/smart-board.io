import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { authConfigured, useAuth } from '../auth';
import { Brand, ErrorNote } from '../components/Shell';
import { messageFromError } from '../../../shared/errors';

function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="grid min-h-dvh place-items-center bg-slate-50 p-4 sm:p-5">
      <div className="w-full min-w-0 max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white p-5 shadow-elev-2 sm:p-8">
        <div className="mb-6 flex flex-col gap-1">
          <Brand />
          <h1 className="mt-4 text-2xl font-bold text-slate-900">{title}</h1>
          <p className="text-sm text-slate-500">{subtitle}</p>
        </div>
        {children}
      </div>
    </div>
  );
}

function ConfigNotice() {
  if (authConfigured) return null;
  return (
    <div className="mb-4">
      <ErrorNote>
        إعداد المصادقة غير مكتمل. أضف VITE_NEON_AUTH_BASE_URL في البيئة. يمكنك تجربة السبورة من{' '}
        <Link className="font-semibold text-emerald-700" to="/board">السبورة السريعة</Link>.
      </ErrorNote>
    </div>
  );
}

const inputClass =
  'w-full min-w-0 rounded-xl border border-slate-200 px-3 py-3 text-base outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100';

export function LoginPage() {
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const next = (location.state as { next?: string } | null)?.next ?? '/app/projects';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const result = await signIn(email.trim(), password);
      if (result.needsVerification) {
        navigate(`/verify?email=${encodeURIComponent(email.trim())}`, { replace: true });
        return;
      }
      navigate(next, { replace: true });
    } catch (err) {
      setError(messageFromError(err, 'تعذّر الدخول'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell title="تسجيل الدخول" subtitle="ادخل بإيميلك وكلمة المرور للمتابعة.">
      <ConfigNotice />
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
            onChange={(e) => setEmail(e.target.value)}
            placeholder="teacher@school.edu"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
          كلمة المرور
          <input
            className={inputClass}
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
          />
        </label>
        <button
          className="mt-2 rounded-xl bg-emerald-600 px-4 py-3 font-semibold text-white disabled:opacity-60"
          type="submit"
          disabled={busy}
        >
          {busy ? 'جارٍ الدخول…' : 'دخول'}
        </button>
      </form>
      <p className="mt-5 text-center text-sm text-slate-500">
        ليس لديك حساب؟{' '}
        <Link className="font-semibold text-emerald-700" to="/signup">أنشئ حساباً</Link>
      </p>
      <p className="mt-2 text-center text-xs text-slate-400">
        لم يصلك رمز التحقق؟{' '}
        <Link className="font-semibold text-emerald-700" to={`/verify${email ? `?email=${encodeURIComponent(email)}` : ''}`}>أعد إرساله</Link>
      </p>
      <p className="mt-3 text-center text-xs text-slate-400">
        <Link className="hover:underline" to="/privacy">الخصوصية</Link>
        {' · '}
        <Link className="hover:underline" to="/terms">الشروط</Link>
      </p>
    </AuthShell>
  );
}

export function VerifyEmailPage() {
  const { verifyEmail, sendVerificationEmail } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const queryEmail = params.get('email') ?? '';
  const [email, setEmail] = useState(queryEmail);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    // Keep the form in sync when the route changes email without remounting.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (queryEmail) setEmail(queryEmail);
  }, [queryEmail]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setMessage(null);
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError('أدخل البريد الإلكتروني الذي سجّلت به.');
      return;
    }
    if (!/^\d{4,8}$/.test(code.trim())) {
      setError('أدخل رمز التحقق المكوّن من أرقام كما وصل في البريد.');
      return;
    }
    setBusy(true);
    try {
      await verifyEmail(email.trim(), code);
      navigate('/app/projects', { replace: true });
    } catch (err) {
      setError(messageFromError(err, 'تعذّر التحقق من البريد'));
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    setError(null);
    setMessage(null);
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError('أدخل بريدك أولاً.');
      return;
    }
    setBusy(true);
    try {
      await sendVerificationEmail(email.trim());
      setMessage('أرسلنا رمزاً جديداً. راجع صندوق الوارد والبريد المزعج.');
    } catch (err) {
      setError(messageFromError(err, 'تعذّر إرسال الرمز'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell title="تحقق من بريدك" subtitle="أرسلنا رمز تحقق إلى بريدك. أدخله لتفعيل الحساب.">
      <ConfigNotice />
      <form className="flex flex-col gap-4" onSubmit={submit}>
        {error && <ErrorNote>{error}</ErrorNote>}
        {message && <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{message}</div>}
        <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
          البريد الإلكتروني
          <input className={inputClass} type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
          رمز التحقق
          <input className={inputClass} inputMode="numeric" autoComplete="one-time-code" required value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 8))} placeholder="123456" />
        </label>
        <button className="mt-2 rounded-xl bg-emerald-600 px-4 py-3 font-semibold text-white disabled:opacity-60" type="submit" disabled={busy}>
          {busy ? 'جارٍ التحقق…' : 'تفعيل الحساب'}
        </button>
        <button className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 disabled:opacity-60" type="button" onClick={resend} disabled={busy}>
          إعادة إرسال الرمز
        </button>
      </form>
      <p className="mt-5 text-center text-sm text-slate-500">
        لديك حساب مفعّل؟ <Link className="font-semibold text-emerald-700" to="/login">دخول</Link>
      </p>
    </AuthShell>
  );
}

export function SignupPage() {
  const { signUp } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [adult, setAdult] = useState<boolean | null>(null);
  const [guardianConsent, setGuardianConsent] = useState(false);
  const [guardianEmail, setGuardianEmail] = useState('');
  const [legalAccepted, setLegalAccepted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    if (adult === null) {
      setError('حدّد عمرك قبل إنشاء الحساب.');
      return;
    }
    if (!legalAccepted) {
      setError('يجب الموافقة على الشروط وسياسة الخصوصية.');
      return;
    }
    if (!adult && !guardianConsent) {
      setError('من هم أقل من 18 يحتاجون إقرار موافقة ولي الأمر. راجع صفحة موافقة ولي الأمر.');
      return;
    }
    if (!adult && !/^\S+@\S+\.\S+$/.test(guardianEmail.trim())) {
      setError('أدخل بريد ولي الأمر لحسابات أقل من 18.');
      return;
    }
    setBusy(true);
    try {
      const display = name.trim() || email.split('@')[0] || 'مدرّس';
      const result = await signUp(email.trim(), password, display, {
        ageBand: adult ? 'adult' : 'minor',
        guardianConsent,
        guardianEmail: adult ? undefined : guardianEmail.trim(),
      });
      if (result.needsVerification) {
        // Neon Auth sends the signup OTP itself when sendVerificationEmailOnSignUp is enabled.
        navigate(`/verify?email=${encodeURIComponent(email.trim())}`, { replace: true });
        return;
      }
      navigate('/app/projects', { replace: true });
    } catch (err) {
      setError(messageFromError(err, 'تعذّر إنشاء الحساب'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell title="إنشاء حساب" subtitle="حساب واحد يفتح لك مساحة عمل خاصة، ويمكن دعوة معلمين آخرين.">
      <ConfigNotice />
      <form className="flex flex-col gap-4" onSubmit={submit}>
        {error && <ErrorNote>{error}</ErrorNote>}
        <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
          الاسم
          <input
            className={inputClass}
            type="text"
            autoComplete="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="أ. محمد"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
          الإيميل
          <input
            className={inputClass}
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
          كلمة المرور
          <input
            className={inputClass}
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <span className="text-xs text-slate-400">8 أحرف على الأقل.</span>
        </label>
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
          <label className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-sm leading-6 text-amber-900">
            <input className="mt-1" type="checkbox" checked={guardianConsent} onChange={(e) => setGuardianConsent(e.target.checked)} />
            <span>
              أقر بأن ولي أمري اطّلع على الشروط وسياسة الخصوصية ووافق على إنشاء الحساب.
              هذا إقرار ذاتي مؤقت حتى اعتماد آلية تحقق قانونية.{' '}
              <Link className="font-semibold underline" to="/guardian-consent">التفاصيل</Link>
            </span>
          </label>
        )}
        {adult === false && (
          <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
            بريد ولي الأمر
            <input
              className={inputClass}
              type="email"
              autoComplete="email"
              value={guardianEmail}
              onChange={(e) => setGuardianEmail(e.target.value)}
            />
          </label>
        )}
        <label className="flex items-start gap-2 text-sm leading-6 text-slate-600">
          <input className="mt-1" type="checkbox" checked={legalAccepted} onChange={(e) => setLegalAccepted(e.target.checked)} />
          <span>
            أوافق على <Link className="font-semibold text-emerald-700 underline" to="/terms">شروط الاستخدام</Link>{' '}
            و<Link className="font-semibold text-emerald-700 underline" to="/privacy">سياسة الخصوصية</Link>.
          </span>
        </label>
        <button
          className="mt-2 rounded-xl bg-emerald-600 px-4 py-3 font-semibold text-white disabled:opacity-60"
          type="submit"
          disabled={busy}
        >
          {busy ? 'جارٍ الإنشاء…' : 'إنشاء الحساب'}
        </button>
      </form>
      <p className="mt-5 text-center text-sm text-slate-500">
        لديك حساب؟{' '}
        <Link className="font-semibold text-emerald-700" to="/login">دخول</Link>
      </p>
      <p className="mt-3 text-center text-xs text-slate-400">
        <Link className="hover:underline" to="/privacy">الخصوصية</Link>
        {' · '}
        <Link className="hover:underline" to="/terms">الشروط</Link>
        {' · '}
        <Link className="hover:underline" to="/guardian-consent">موافقة ولي الأمر</Link>
      </p>
    </AuthShell>
  );
}
