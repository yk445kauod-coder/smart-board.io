import { NavLink, Navigate, Outlet, useLocation } from 'react-router-dom';
import { useEffect, useState, type ReactNode } from 'react';
import { useAuth } from '../auth';
import { useWorkspace } from '../workspace';
import { ConsentGate } from '../pages/Consent';

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-2">
      <img src="/smartboard-logo.png" alt="" className="h-9 w-9 rounded-xl object-cover shadow-elev-2" />
      {!compact && (
        <span className="flex min-w-0 flex-col leading-tight">
          <span className="truncate font-display text-base font-bold text-slate-900">TAB</span>
          <span className="truncate text-[11px] text-slate-500">The AI Board</span>
        </span>
      )}
    </span>
  );
}

export function Splash({ label = 'جارٍ التحميل…' }: { label?: string }) {
  return (
    <div className="grid min-h-[60vh] place-items-center p-8 text-center">
      <div className="flex flex-col items-center gap-3 text-slate-600">
        <span className="h-8 w-8 animate-spin rounded-full border-2 border-slate-200 border-t-emerald-600" />
        <p className="text-sm">{label}</p>
      </div>
    </div>
  );
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700" role="alert">
      {children}
    </div>
  );
}

export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <Splash />;
  if (!user) return <Navigate to="/login" replace state={{ next: location.pathname }} />;
  if (!user.emailVerified) {
    return <Navigate to={`/verify?email=${encodeURIComponent(user.email)}`} replace />;
  }
  return <>{children}</>;
}

const navLink = ({ isActive }: { isActive: boolean }) =>
  `rounded-lg px-3 py-2 text-sm font-medium transition ${
    isActive ? 'bg-emerald-50 text-emerald-700' : 'text-slate-600 hover:bg-[#f3efe6]'
  }`;

const MOBILE_PRIMARY = [
  { to: '/app/projects', label: 'المشاريع' },
  { to: '/app/studio', label: 'الاستوديو' },
  { to: '/app/library', label: 'المكتبة' },
  { to: '/app/files', label: 'الملفات' },
];

interface MobileLink {
  to: string;
  label: string;
  admin?: boolean;
  feature?: 'atlas' | 'science_lab';
}

const MOBILE_MORE: MobileLink[] = [
  { to: '/app/studio', label: 'الاستوديو' },
  { to: '/app/knowledge', label: 'قاعدة المعرفة' },
  { to: '/app/settings', label: 'المؤسسة' },
  { to: '/app/onboarding', label: 'المرشد' },
  { to: '/app/study', label: 'سبورتي' },
  { to: '/app/atlas', label: 'Atlas', feature: 'atlas' },
  { to: '/app/science', label: 'Science Lab', feature: 'science_lab' },
  { to: '/pricing', label: 'الأسعار' },
  { to: '/board', label: 'سبورة سريعة' },
  { to: '/app/admin', label: 'إدارة المنصة', admin: true },
  { to: '/app/admin/billing', label: 'الخطط والأرصدة', admin: true },
  { to: '/app/admin/providers', label: 'مزودو الذكاء', admin: true },
];

export function AppLayout() {
  const { user, signOut } = useAuth();
  const { orgs, org, setOrgId, loading, error, platformAdmin, features, consentRequired } = useWorkspace();
  const location = useLocation();
  const [moreOpen, setMoreOpen] = useState(false);
  const immersiveBoard = /^\/app\/(boards\/[^/]+|studio)/.test(location.pathname);

  useEffect(() => {
    if (!moreOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMoreOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [moreOpen]);

  const moreLinks = MOBILE_MORE.filter((item) =>
    (!item.admin || platformAdmin)
    && (!item.feature || features[item.feature] !== false),
  );

  return (
    <div className={immersiveBoard ? 'h-dvh overflow-hidden bg-[#f3efe6]' : 'min-h-dvh bg-[#f3efe6]'}>
      {!immersiveBoard && <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center gap-2 px-3 py-2 sm:gap-3 sm:px-4 sm:py-3">
          <NavLink to="/app/projects" aria-label="TAB" className="shrink-0">
            <span className="sm:hidden"><Brand compact /></span>
            <span className="hidden sm:inline"><Brand /></span>
          </NavLink>
          <nav className="hidden items-center gap-1 lg:flex" aria-label="التنقل الرئيسي">
            <NavLink to="/app/studio" className={navLink}>الاستوديو</NavLink>
            <NavLink to="/app/projects" className={navLink}>المشاريع</NavLink>
            <NavLink to="/app/library" className={navLink}>المكتبة</NavLink>
            <NavLink to="/app/files" className={navLink}>الملفات</NavLink>
            <NavLink to="/app/knowledge" className={navLink}>قاعدة المعرفة</NavLink>
            <NavLink to="/app/settings" className={navLink}>المؤسسة</NavLink>
            <NavLink to="/app/onboarding" className={navLink}>المرشد</NavLink>
            <NavLink to="/app/study" className={navLink}>سبورتي</NavLink>
            {features.atlas !== false && <NavLink to="/app/atlas" className={navLink}>Atlas</NavLink>}
            {features.science_lab !== false && <NavLink to="/app/science" className={navLink}>Science Lab</NavLink>}
            {platformAdmin && <NavLink to="/app/admin" className={navLink}>إدارة المنصة</NavLink>}
            {platformAdmin && <NavLink to="/app/admin/billing" className={navLink}>الخطط</NavLink>}
            <NavLink to="/pricing" className={navLink}>الأسعار</NavLink>
            <NavLink to="/board" className={navLink}>سبورة سريعة</NavLink>
          </nav>
          <div className="ms-auto flex min-w-0 items-center gap-1.5 sm:gap-2">
            {orgs.length > 1 && (
              <select
                aria-label="المؤسسة"
                className="max-w-28 rounded-lg border border-slate-200 bg-white px-2 py-2 text-xs sm:max-w-none sm:text-sm"
                value={org?.id ?? ''}
                onChange={(e) => setOrgId(e.target.value)}
              >
                {orgs.map((o) => (
                  <option key={o.id} value={o.id}>{o.name}</option>
                ))}
              </select>
            )}
            {org && orgs.length === 1 && (
              <span className="hidden max-w-40 truncate rounded-lg bg-[#f3efe6] px-3 py-2 text-xs text-slate-600 md:inline">
                {org.name}
              </span>
            )}
            <span className="hidden max-w-56 truncate text-xs text-slate-500 lg:inline">{user?.email}</span>
            <button
              type="button"
              onClick={() => void signOut()}
              className="rounded-lg border border-slate-200 px-2.5 py-2 text-xs text-slate-600 hover:bg-[#f3efe6] sm:px-3 sm:text-sm"
            >
              خروج
            </button>
          </div>
        </div>
      </header>}
      <main className={immersiveBoard ? 'h-dvh w-full overflow-hidden' : 'mx-auto w-full max-w-7xl px-3 py-4 pb-24 sm:px-4 sm:py-6 lg:pb-6'}>
        {error && <div className="mb-4"><ErrorNote>{error}</ErrorNote></div>}
        {loading && orgs.length === 0 ? <Splash label="جارٍ تجهيز مساحة العمل…" /> : consentRequired ? <ConsentGate /> : <Outlet />}
      </main>
      {!immersiveBoard && <nav
        className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
        aria-label="التنقل السفلي"
      >
        <div className="mx-auto grid max-w-lg grid-cols-5">
          {MOBILE_PRIMARY.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `flex min-h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium ${
                  isActive ? 'text-emerald-700' : 'text-slate-500'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span className={`h-1 w-6 rounded-full ${isActive ? 'bg-emerald-500' : 'bg-transparent'}`} />
                  {item.label}
                </>
              )}
            </NavLink>
          ))}
          <button
            type="button"
            aria-expanded={moreOpen}
            aria-controls="mobile-more-menu"
            onClick={() => setMoreOpen((open) => !open)}
            className={`flex min-h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium ${
              moreOpen ? 'text-emerald-700' : 'text-slate-500'
            }`}
          >
            <span className={`h-1 w-6 rounded-full ${moreOpen ? 'bg-emerald-500' : 'bg-transparent'}`} />
            المزيد
          </button>
        </div>
      </nav>}
      {!immersiveBoard && moreOpen && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="المزيد من التنقل">
          <button
            type="button"
            aria-label="إغلاق القائمة"
            className="absolute inset-0 bg-slate-900/40"
            onClick={() => setMoreOpen(false)}
          />
          <div
            id="mobile-more-menu"
            className="absolute inset-x-0 bottom-0 rounded-t-3xl border-t border-slate-200 bg-white p-4 pb-[calc(env(safe-area-inset-bottom)+1rem)] shadow-2xl"
          >
            <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-slate-200" />
            <div className="grid grid-cols-2 gap-2">
              {moreLinks.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={() => setMoreOpen(false)}
                  className={({ isActive }) =>
                    `rounded-xl border px-3 py-3 text-sm font-medium ${
                      isActive
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                        : 'border-slate-200 bg-[#f3efe6] text-slate-700'
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </div>
            <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
              <span className="min-w-0 truncate text-xs text-slate-500">{org?.name ?? user?.email}</span>
              <button
                type="button"
                onClick={() => void signOut()}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-600"
              >
                خروج
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
