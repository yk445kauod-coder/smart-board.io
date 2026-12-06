import { NavLink, Navigate, Outlet, useLocation } from 'react-router-dom';
import type { ReactNode } from 'react';
import { useAuth } from '../auth';
import { useWorkspace } from '../workspace';
import { ConsentGate } from '../pages/Consent';

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-2">
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-[#00e5ff] to-[#059669] text-lg font-black text-[#04121f] shadow-elev-2">
        S
      </span>
      {!compact && (
        <span className="flex min-w-0 flex-col leading-tight">
          <span className="truncate font-display text-base font-bold text-slate-900">SmartBoard AI</span>
          <span className="truncate text-[11px] text-slate-500">سبورة الفصل الذكية</span>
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
  return <>{children}</>;
}

const navLink = ({ isActive }: { isActive: boolean }) =>
  `rounded-lg px-3 py-2 text-sm font-medium transition ${
    isActive ? 'bg-emerald-50 text-emerald-700' : 'text-slate-600 hover:bg-slate-100'
  }`;

const MOBILE_NAV = [
  { to: '/app/projects', label: 'المشاريع' },
  { to: '/app/library', label: 'المكتبة' },
  { to: '/app/files', label: 'الملفات' },
  { to: '/app/knowledge', label: 'قاعدة المعرفة' },
  { to: '/app/atlas', label: 'Atlas' },
  { to: '/app/science', label: 'علوم' },
  { to: '/app/settings', label: 'المؤسسة' },
  { to: '/pricing', label: 'الأسعار' },
  { to: '/board', label: 'سبورة' },
];

export function AppLayout() {
  const { user, signOut } = useAuth();
  const { orgs, org, setOrgId, loading, error, platformAdmin, features, consentRequired } = useWorkspace();
  const location = useLocation();
  const immersiveBoard = /^\/app\/boards\/[^/]+/.test(location.pathname);

  return (
    <div className={immersiveBoard ? 'h-dvh overflow-hidden bg-slate-100' : 'min-h-dvh bg-slate-50'}>
      {!immersiveBoard && <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center gap-2 px-3 py-2 sm:gap-3 sm:px-4 sm:py-3">
          <NavLink to="/app/projects" aria-label="SmartBoard AI" className="shrink-0">
            <span className="sm:hidden"><Brand compact /></span>
            <span className="hidden sm:inline"><Brand /></span>
          </NavLink>
          <nav className="hidden items-center gap-1 sm:flex" aria-label="التنقل الرئيسي">
            <NavLink to="/app/projects" className={navLink}>المشاريع</NavLink>
            <NavLink to="/app/library" className={navLink}>المكتبة</NavLink>
            <NavLink to="/app/files" className={navLink}>الملفات</NavLink>
            <NavLink to="/app/knowledge" className={navLink}>قاعدة المعرفة</NavLink>
            <NavLink to="/app/settings" className={navLink}>المؤسسة</NavLink>
            {features.atlas !== false && <NavLink to="/app/atlas" className={navLink}>Atlas</NavLink>}
            {features.science_lab !== false && <NavLink to="/app/science" className={navLink}>Science Lab</NavLink>}
            {platformAdmin && <NavLink to="/app/admin" className={navLink}>إدارة المنصة</NavLink>}
            {platformAdmin && <NavLink to="/app/admin/billing" className={navLink}>الخطط</NavLink>}
            <NavLink to="/pricing" className={navLink}>الأسعار</NavLink>
            <NavLink to="/board" className={navLink}>سبورة سريعة</NavLink>
          </nav>
          <div className="mr-auto flex min-w-0 items-center gap-1.5 sm:gap-2">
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
              <span className="hidden rounded-lg bg-slate-100 px-3 py-2 text-xs text-slate-600 sm:inline">
                {org.name}
              </span>
            )}
            <span className="hidden text-xs text-slate-500 md:inline">{user?.email}</span>
            <button
              type="button"
              onClick={() => void signOut()}
              className="rounded-lg border border-slate-200 px-2.5 py-2 text-xs text-slate-600 hover:bg-slate-100 sm:px-3 sm:text-sm"
            >
              خروج
            </button>
          </div>
        </div>
      </header>}
      <main className={immersiveBoard ? 'h-dvh w-full overflow-hidden' : 'mx-auto w-full max-w-7xl px-3 py-4 pb-28 sm:px-4 sm:py-6 sm:pb-6'}>
        {error && <div className="mb-4"><ErrorNote>{error}</ErrorNote></div>}
        {loading && orgs.length === 0 ? <Splash label="جارٍ تجهيز مساحة العمل…" /> : consentRequired ? <ConsentGate /> : <Outlet />}
      </main>
      {!immersiveBoard && <nav
        className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur sm:hidden"
        aria-label="التنقل السفلي"
      >
        <div className="grid grid-cols-4">
          {MOBILE_NAV.filter((item) =>
            (item.to !== '/app/atlas' || features.atlas !== false)
            && (item.to !== '/app/science' || features.science_lab !== false),
          ).map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
                  isActive ? 'text-emerald-700' : 'text-slate-500'
                }`
              }
            >
              <span className={`h-1 w-6 rounded-full ${item.to === '/board' ? 'bg-sky-400' : 'bg-transparent'}`} />
              {item.label}
            </NavLink>
          ))}
        </div>
      </nav>}
    </div>
  );
}
