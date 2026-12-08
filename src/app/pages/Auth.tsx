import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { authConfigured, useAuth } from '../auth';
import { Brand, ErrorNote } from '../components/Shell';
import { OtpInput, OTP_LENGTH, extractOtpCode, formatOtpCountdown } from '../components/OtpInput';
import { messageFromError } from '../../../shared/errors';

function AuthAside() {
  return (
    <aside className="relative hidden overflow-hidden bg-[#0b1220] p-8 text-white lg:flex lg:flex-col lg:justify-between">
      <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full bg-amber-300/20 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-teal-400/20 blur-3xl" />
      <div className="relative">
        <div className="flex items-center gap-3">
          <img src="/smartboard-logo.png" alt="" className="h-10 w-10 rounded-2xl object-cover ring-1 ring-white/15" />
          <div>
            <p className="font-display text-base font-bold">TAB</p>
            <p className="text-[11px] text-slate-400">The AI Board</p>
          </div>
        </div>
        <p className="mt-10 text-xs font-semibold tracking-[0.18em] text-amber-300">مساحة تعليم واحدة</p>
        <h2 className="mt-3 font-display text-3xl font-bold leading-tight">
          سبورة تُبنى معك،
          <br />
          لا أمامك.
        </h2>
        <p className="mt-3 text-sm leading-6 text-slate-400">الوكيل يرسم ويشرح، وأنت تعدّل وتكمل. من أول حصة إلى آخر فصل.</p>
        <ul className="mt-8 space-y-4 text-sm text-slate-300">
          <li className="flex items-center gap-3"><span className="grid h-8 w-8 place-items-center rounded-full bg-amber-300/15 text-amber-300 ring-1 ring-amber-300/30">١</span> سبورة عربية أولاً مع أدوات كاملة</li>
          <li className="flex items-center gap-3"><span className="grid h-8 w-8 place-items-center rounded-full bg-teal-400/15 text-teal-300 ring-1 ring-teal-400/30">٢</span> وكيل يشرح بالصوت ويعدّل السبورة</li>
          <li className="flex items-center gap-3"><span className="grid h-8 w-8 place-items-center rounded-full bg-white/5 text-slate-300 ring-1 ring-white/10">٣</span> حسابات ومؤسسات ومساحات عمل</li>
        </ul>
      </div>
      <p className="relative text-[11px] leading-5 text-slate-500">الخطة المجانية تبدأ بلا بطاقة. بيانات الطلاب محفوظة في مساحة مؤسستك.</p>
    </aside>
  );
}

export function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="relative grid min-h-dvh place-items-center overflow-hidden bg-[#f3efe6] p-3 sm:p-6">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(232,180,90,0.18),transparent_38%),radial-gradient(circle_at_bottom_left,rgba(15,118,110,0.12),transparent_34%)]" />
      <div className="relative grid w-full max-w-5xl overflow-hidden rounded-[2rem] border border-slate-200/80 bg-white shadow-[0_24px_80px_-32px_rgba(15,23,42,0.35)] lg:grid-cols-[minmax(0,1fr)_380px]">
        <main className="min-w-0 p-5 sm:p-8 lg:p-10">
          <div className="mx-auto w-full max-w-md">
            <div className="mb-6 flex flex-col gap-1">
              <Brand />
              <h1 className="mt-4 text-2xl font-bold text-slate-900">{title}</h1>
              <p className="text-sm text-slate-500">{subtitle}</p>
            </div>
            {children}
          </div>
        </main>
        <AuthAside />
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

function safeReturnPath(value: string | null): string | null {
  if (!value) return null;
  if (!value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return null;
  return value;
}

function afterAuth(target: string, navigate: (path: string) => void): void {
  if (target === '/' || target.startsWith('/modern.html')) {
    window.location.assign(target);
    return;
  }
  navigate(target);
}

export const inputClass =
  'w-full min-w-0 rounded-xl border border-slate-200 px-3 py-3 text-base outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100';

export function LoginPage() {
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const requestedReturn = safeReturnPath(params.get('return'));
  const next = requestedReturn ?? (location.state as { next?: string } | null)?.next ?? '/app/projects';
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
        navigate(`/verify?email=${encodeURIComponent(email.trim())}${requestedReturn ? `&return=${encodeURIComponent(requestedReturn)}` : ''}`, { replace: true });
        return;
      }
      afterAuth(next, (path) => navigate(path, { replace: true }));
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
        <div className="text-left">
          <Link className="text-xs font-semibold text-emerald-700 hover:underline" to="/forgot-password">نسيت كلمة المرور؟</Link>
        </div>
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

function MailIcon({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="m3 7 9 6 9-6" />
    </svg>
  );
}

function ShieldCheckIcon({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M12 3 5 6v5c0 4.4 2.9 8.4 7 10 4.1-1.6 7-5.6 7-10V6l-7-3Z" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  );
}

function CheckIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="m5 12 4 4L19 6" />
    </svg>
  );
}

function RefreshIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M20 11a8 8 0 0 0-14.8-4L3 10" />
      <path d="M3 4v6h6" />
      <path d="M4 13a8 8 0 0 0 14.8 4L21 14" />
      <path d="M21 20v-6h-6" />
    </svg>
  );
}

function ClipboardIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <rect x="8" y="8" width="12" height="12" rx="2" />
      <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" />
    </svg>
  );
}

function VerifyShell({ children }: { children: ReactNode }) {
  return (
    <div className="relative grid min-h-dvh place-items-center overflow-hidden bg-[#f3efe6] px-4 py-6 sm:px-6">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(232,180,90,0.18),transparent_38%),radial-gradient(circle_at_bottom_left,rgba(15,118,110,0.12),transparent_32%)]"
      />
      <div className="auth-card-enter relative grid w-full max-w-4xl overflow-hidden rounded-[2rem] border border-slate-200/80 bg-white shadow-[0_24px_80px_-32px_rgba(15,23,42,0.35)] lg:grid-cols-[minmax(0,1fr)_360px]">
        <main className="auth-panel-enter min-w-0 p-5 sm:p-8 lg:p-10">{children}</main>
        <aside className="auth-panel-enter relative hidden overflow-hidden bg-slate-950 p-8 text-white lg:flex lg:flex-col lg:justify-between">
          <div aria-hidden="true" className="pointer-events-none absolute -left-24 top-10 h-64 w-64 rounded-full bg-emerald-400/20 blur-3xl" />
          <div className="relative">
            <div className="flex items-center gap-3">
              <img src="/smartboard-logo.png" alt="" className="h-10 w-10 rounded-2xl object-cover ring-1 ring-white/15" />
              <div>
                <p className="font-display text-base font-bold">TAB</p>
                <p className="text-[11px] text-slate-400">The AI Board</p>
              </div>
            </div>
            <p className="mt-10 text-xs font-semibold tracking-[0.18em] text-emerald-300">تفعيل الحساب</p>
            <h2 className="mt-3 font-display text-3xl font-bold leading-tight">
              خطوة واحدة
              <br />
              وتبدأ الحصة.
            </h2>
            <p className="mt-3 text-sm leading-6 text-slate-400">رمز قصير يحمي مساحة عملك وبيانات طلابك.</p>
            <ol className="mt-8 space-y-5">
              <li className="flex gap-3">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-emerald-400/15 text-emerald-300 ring-1 ring-emerald-400/30">
                  <CheckIcon />
                </span>
                <div>
                  <p className="text-sm font-semibold text-slate-300">البريد الإلكتروني</p>
                  <p className="mt-0.5 text-xs text-slate-500">تم إدخال البريد</p>
                </div>
              </li>
              <li className="flex gap-3">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-emerald-400 text-xs font-bold text-slate-950 shadow-[0_0_0_4px_rgba(52,211,153,0.12)]">2</span>
                <div>
                  <p className="text-sm font-semibold text-white">رمز التحقق</p>
                  <p className="mt-0.5 text-xs text-slate-400">الخطوة الحالية</p>
                </div>
              </li>
              <li className="flex gap-3">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/5 text-xs font-bold text-slate-500 ring-1 ring-white/10">3</span>
                <div>
                  <p className="text-sm font-semibold text-slate-500">مساحة العمل</p>
                  <p className="mt-0.5 text-xs text-slate-600">ابدأ أول درس</p>
                </div>
              </li>
            </ol>
          </div>
          <div className="relative mt-8 rounded-2xl border border-white/10 bg-white/5 p-4">
            <div className="flex gap-3">
              <ShieldCheckIcon className="mt-0.5 h-5 w-5 shrink-0 text-emerald-300" />
              <div>
                <p className="text-sm font-semibold">لا تشارك الرمز</p>
                <p className="mt-1 text-xs leading-5 text-slate-400">فريق TAB لن يطلبه منك أبداً.</p>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

export function VerifyEmailPage() {
  const { verifyEmail, sendVerificationEmail } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const requestedReturn = safeReturnPath(params.get('return'));
  const queryEmail = params.get('email') ?? '';
  const urlOtp = extractOtpCode(params.get('otp') ?? params.get('code') ?? params.get('token') ?? '');
  const [initialOtp] = useState(() => urlOtp);
  const [email, setEmail] = useState(queryEmail);
  const [code, setCode] = useState(initialOtp);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editingEmail, setEditingEmail] = useState(!queryEmail);
  const [seconds, setSeconds] = useState(queryEmail ? 30 : 0);
  const [otpKey, setOtpKey] = useState(0);
  const formRef = useRef<HTMLFormElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const autoSubmitted = useRef(Boolean(initialOtp && queryEmail));
  const clipboardChecked = useRef(false);

  useEffect(() => {
    // Keep the form in sync when the route changes email without remounting.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (queryEmail) setEmail(queryEmail);
  }, [queryEmail]);

  useEffect(() => {
    // The OTP can arrive in a verification link; do not leave it in browser history.
    if (!initialOtp) return;
    navigate(queryEmail ? `/verify?email=${encodeURIComponent(queryEmail)}` : '/verify', { replace: true });
  }, [initialOtp, navigate, queryEmail]);

  useEffect(() => {
    if (!initialOtp || !queryEmail) return;
    const timer = window.setTimeout(() => formRef.current?.requestSubmit(), 450);
    return () => window.clearTimeout(timer);
  }, [initialOtp, queryEmail]);

  useEffect(() => {
    // Read a code already placed on the clipboard only when the browser has
    // already granted permission; otherwise the explicit paste button asks.
    if (initialOtp || code || clipboardChecked.current) return;
    clipboardChecked.current = true;
    let cancelled = false;
    const read = async () => {
      if (!navigator.clipboard?.readText) return;
      try {
        const permission = navigator.permissions
          ? await navigator.permissions.query({ name: 'clipboard-read' as unknown as PermissionName })
          : null;
        if (permission && permission.state !== 'granted') return;
        const found = extractOtpCode(await navigator.clipboard.readText());
        if (!cancelled && found) {
          autoSubmitted.current = true;
          setCode(found);
          setMessage('وجدت رمزاً في الحافظة. راجعه ثم اضغط «تفعيل الحساب».');
        }
      } catch {
        // Clipboard access is optional; manual entry and the paste button remain.
      }
    };
    void read();
    return () => { cancelled = true; };
  }, [code, initialOtp]);

  useEffect(() => {
    if (seconds <= 0) return;
    const timer = window.setTimeout(() => setSeconds((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [seconds]);

  useEffect(() => {
    if (editingEmail) emailRef.current?.focus();
  }, [editingEmail]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    setError(null);
    setMessage(null);
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError('أدخل البريد الإلكتروني الذي سجّلت به.');
      return;
    }
    if (!new RegExp(`^\\d{${OTP_LENGTH}}$`).test(code.trim())) {
      setError(`أدخل رمز التحقق المكوّن من ${OTP_LENGTH} أرقام كما وصل في البريد.`);
      return;
    }
    setBusy(true);
    try {
      await verifyEmail(email.trim(), code);
      afterAuth(requestedReturn ?? '/app/projects', (path) => navigate(path, { replace: true }));
    } catch (err) {
      autoSubmitted.current = false;
      setError(messageFromError(err, 'تعذّر التحقق من البريد'));
    } finally {
      setBusy(false);
    }
  };

  const handleCodeChange = (next: string) => {
    setCode(next);
    setError(null);
    if (next.length < OTP_LENGTH) autoSubmitted.current = false;
  };

  const handleComplete = useCallback(() => {
    if (autoSubmitted.current) return;
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return;
    autoSubmitted.current = true;
    window.setTimeout(() => formRef.current?.requestSubmit(), 250);
  }, [email]);

  const pasteCode = async () => {
    setError(null);
    setMessage(null);
    try {
      if (!navigator.clipboard?.readText) {
        setError('المتصفح لا يسمح بقراءة الحافظة. الصق الرمز يدوياً.');
        return;
      }
      const found = extractOtpCode(await navigator.clipboard.readText());
      if (!found) {
        setError(`لم أجد رمزاً من ${OTP_LENGTH} أرقام في الحافظة. الصقه يدوياً.`);
        return;
      }
      autoSubmitted.current = true;
      setCode(found);
      setMessage('لصقنا الرمز من الحافظة. راجعه ثم اضغط «تفعيل الحساب».');
    } catch {
      setError('تعذّر قراءة الحافظة. الصق الرمز يدوياً.');
    }
  };

  const resend = async () => {
    if (busy || seconds > 0) return;
    setError(null);
    setMessage(null);
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError('أدخل بريدك أولاً.');
      return;
    }
    setBusy(true);
    try {
      await sendVerificationEmail(email.trim());
      setCode('');
      setOtpKey((value) => value + 1);
      autoSubmitted.current = false;
      setSeconds(30);
      setMessage('أرسلنا رمزاً جديداً. راجع صندوق الوارد والبريد المزعج.');
    } catch (err) {
      setError(messageFromError(err, 'تعذّر إرسال الرمز'));
    } finally {
      setBusy(false);
    }
  };

  const emailLocked = Boolean(queryEmail) && !editingEmail;

  return (
    <VerifyShell>
      <div className="flex items-center justify-between gap-4">
        <Brand />
        <Link className="text-sm font-semibold text-slate-500 transition hover:text-emerald-700" to="/login">دخول</Link>
      </div>
      <div className="mt-7">
        <span className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
          <MailIcon className="h-4 w-4" />
          التحقق من البريد
        </span>
        <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">تحقق من بريدك</h1>
        <p className="mt-2 max-w-md text-sm leading-6 text-slate-500">
          أرسلنا رمزاً من {OTP_LENGTH} أرقام إلى بريدك. أدخله لتفعيل الحساب وبدء العمل.
        </p>
      </div>
      <div className="mt-5">
        <ConfigNotice />
      </div>
      <form ref={formRef} className="mt-6 flex flex-col gap-5" onSubmit={submit} noValidate>
        {error && <ErrorNote>{error}</ErrorNote>}
        {message && (
          <div className="auth-message-in flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900" role="status" aria-live="polite">
            <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-emerald-100 text-emerald-700">
              <CheckIcon />
            </span>
            <span className="leading-6">{message}</span>
          </div>
        )}

        {emailLocked ? (
          <div className="rounded-2xl border border-slate-200 bg-[#f3efe6]/70 p-3">
            <div className="flex items-center gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white text-emerald-600 shadow-elev-1">
                <MailIcon />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-medium text-slate-500">أرسلنا الرمز إلى</p>
                <p className="truncate text-sm font-semibold text-slate-900" dir="ltr">{email}</p>
              </div>
              <button className="shrink-0 rounded-lg px-2 py-1 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-50" type="button" onClick={() => setEditingEmail(true)}>
                تغيير
              </button>
            </div>
          </div>
        ) : (
          <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-700">
            البريد الإلكتروني
            <input
              ref={emailRef}
              className={inputClass}
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                setCode('');
                autoSubmitted.current = false;
                setError(null);
              }}
              placeholder="teacher@school.edu"
            />
          </label>
        )}

        <div>
          <div className="mb-2 flex items-center justify-between gap-3">
            <label className="text-sm font-medium text-slate-700" htmlFor="otp-code">رمز التحقق</label>
            <span className="font-display text-xs font-semibold tabular-nums text-slate-400" dir="ltr">{code.length}/{OTP_LENGTH}</span>
          </div>
          <OtpInput
            key={otpKey}
            value={code}
            onChange={handleCodeChange}
            onComplete={handleComplete}
            disabled={busy}
            invalid={Boolean(error)}
            autoFocus={Boolean(queryEmail)}
          />
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs leading-5 text-slate-400">الصق الرمز أو اكتبه رقماً رقماً. يمكنك تعديله قبل التفعيل.</p>
            <button
              className="inline-flex items-center gap-1.5 rounded-lg px-1.5 py-1 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-50 disabled:opacity-50"
              type="button"
              onClick={pasteCode}
              disabled={busy}
            >
              <ClipboardIcon />
              لصق من الحافظة
            </button>
          </div>
        </div>

        <button
          className={`inline-flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3.5 font-semibold transition active:scale-[0.99] ${
            busy
              ? 'cursor-wait bg-emerald-600 text-white'
              : 'bg-emerald-600 text-white shadow-[0_12px_28px_-14px_rgba(5,150,105,0.9)] hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500 disabled:opacity-100 disabled:shadow-none'
          }`}
          type="submit"
          disabled={busy || code.length !== OTP_LENGTH}
        >
          {busy ? (
            <>
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
              جارٍ التحقق…
            </>
          ) : (
            'تفعيل الحساب'
          )}
        </button>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            className="inline-flex items-center gap-2 rounded-xl px-1 py-1 text-sm font-semibold text-slate-600 transition hover:text-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
            type="button"
            aria-label="إعادة إرسال الرمز"
            onClick={resend}
            disabled={busy || seconds > 0}
          >
            <RefreshIcon />
            <span>إعادة إرسال الرمز</span>
            {seconds > 0 && (
              <span className="rounded-full bg-slate-100 px-2 py-0.5 font-display text-[11px] tabular-nums text-slate-500" dir="ltr">
                {formatOtpCountdown(seconds)}
              </span>
            )}
          </button>
          <Link className="text-sm font-semibold text-slate-500 transition hover:text-emerald-700" to="/login">العودة للدخول</Link>
        </div>
      </form>

      <div className="mt-7 rounded-2xl border border-slate-200 bg-[#f3efe6] p-4 text-xs leading-6 text-slate-500">
        <p className="font-semibold text-slate-700">لم يصلك الرمز؟</p>
        <ul className="mt-2 list-disc space-y-1 pr-4">
          <li>راجع البريد المزعج أو مجلد العروض؛ قد يستغرق وصول الرمز دقيقة.</li>
          <li>تأكد أن البريد مكتوب بشكل صحيح، ثم أعد الإرسال بعد انتهاء العدّاد.</li>
          <li>الرمز صالح لفترة قصيرة ولا يعمل أكثر من مرة.</li>
        </ul>
      </div>
    </VerifyShell>
  );
}

export function SignupPage() {
  const { signUp } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const requestedReturn = safeReturnPath(params.get('return'));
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
      const next = requestedReturn ?? '/app/onboarding';
      if (result.needsVerification) {
        // Neon Auth sends the signup OTP itself when sendVerificationEmailOnSignUp is enabled.
        navigate(`/verify?email=${encodeURIComponent(email.trim())}&return=${encodeURIComponent(next)}`, { replace: true });
        return;
      }
      afterAuth(next, (path) => navigate(path, { replace: true }));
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
