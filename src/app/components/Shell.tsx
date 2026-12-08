import { NavLink, Navigate, Outlet, useLocation } from 'react-router-dom';
import { useEffect, useState, type ReactNode } from 'react';
import {
  BookOpen,
  Building2,
  CreditCard,
  Files,
  FlaskConical,
  FolderKanban,
  GraduationCap,
  Library,
  LogOut,
  Map,
  MoreHorizontal,
  PenLine,
  Presentation,
  ShieldCheck,
  Sparkles,
  type LucideIcon,
} from 'lucide-react';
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
  const { user, loading, verificationRequired } = useAuth();
  const location = useLocation();
  if (loading) return <Splash />;
  if (!user) return <Navigate to="/login" replace state={{ next: location.pathname }} />;
  if (verificationRequired && !user.emailVerified) {
    return <Navigate to={`/verify?email=${encodeURIComponent(user.email)}`} replace />;
  }
  return <>{children}</>;
}

const navLink = ({ isActive }: { isActive: boolean }) =>
  `inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
    isActive ? 'bg-emerald-50 text-emerald-700' : 'text-slate-600 hover:bg-[#f3efe6]'
  }`;

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  admin?: boolean;
  feature?: 'atlas' | 'science_lab';
}

const DESKTOP_PRIMARY: NavItem[] = [
  { to: '/app/studio', label: 'الاستوديو', icon: Presentation },
  { to: '/app/projects', label: 'المشاريع', icon: FolderKanban },
  { to: '/app/library', label: 'المكتبة', icon: Library },
  { to: '/app/files', label: 'الملفات', icon: Files },
  { to: '/app/knowledge', label: 'المعرفة', icon: BookOpen },
  { to: '/app/settings', label: 'المؤسسة', icon: Building2 },
];

const DESKTOP_MORE: NavItem[] = [
  { to: '/app/onboarding', label: 'المرشد', icon: Sparkles },
  { to: '/app/study', label: 'سبورتي', icon: GraduationCap },
  { to: '/app/atlas', label: 'Atlas', icon: Map, feature: 'atlas' },
  { to: '/app/science', label: 'Science Lab', icon: FlaskConical, feature: 'science_lab' },
  { to: '/pricing', label: 'الأسعار', icon: CreditCard },
  { to: '/board', label: 'سبورة سريعة', icon: PenLine },
  { to: '/app/admin', label: 'إدارة المنصة', icon: ShieldCheck, admin: true },
  { to: '/app/admin/billing', label: 'الخطط والأرصدة', icon: CreditCard, admin: true },
  { to: '/app/admin/providers', label: 'مزودو الذكاء', icon: Sparkles, admin: true },
];

const MOBILE_PRIMARY: NavItem[] = [
  { to: '/app/projects', label: 'المشاريع', icon: FolderKanban },
  { to: '/app/studio', label: 'الاستوديو', icon: Presentation },
  { to: '/app/library', label: 'المكتبة', icon: Library },
  { to: '/app/files', label: 'الملفات', icon: Files },
];

const MOBILE_MORE: NavItem[] = [
  { to: '/app/studio', label: 'الاستوديو', icon: Presentation },
  { to: '/app/knowledge', label: 'قاعدة المعرفة', icon: BookOpen },
  { to: '/app/settings', label: 'المؤسسة', icon: Building2 },
  { to: '/app/onboarding', label: 'المرشد', icon: Sparkles },
  { to: '/app/study', label: 'سبورتي', icon: GraduationCap },
  { to: '/app/atlas', label: 'Atlas', icon: Map, feature: 'atlas' },
  { to: '/app/science', label: 'Science Lab', icon: FlaskConical, feature: 'science_lab' },
  { to: '/pricing', label: 'الأسعار', icon: CreditCard },
  { to: '/board', label: 'سبورة سريعة', icon: PenLine },
  { to: '/app/admin', label: 'إدارة المنصة', icon: ShieldCheck, admin: true },
  { to: '/app/admin/billing', label: 'الخطط والأرصدة', icon: CreditCard, admin: true },
  { to: '/app/admin/providers', label: 'مزودو الذكاء', icon: Sparkles, admin: true },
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
          <nav className="hidden items-center gap-1 xl:flex" aria-label="التنقل الرئيسي">
            {DESKTOP_PRIMARY.map((item) => (
              <NavLink key={item.to} to={item.to} className={navLink}>
                <item.icon className="h-4 w-4" aria-hidden="true" />
                {item.label}
              </NavLink>
            ))}
            <details className="group relative">
              <summary className="flex cursor-pointer list-none items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-[#f3efe6] [&::-webkit-details-marker]:hidden">
                <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                المزيد
              </summary>
              <div className="absolute end-0 top-full z-50 mt-2 w-64 rounded-2xl border border-slate-200 bg-white p-2 shadow-elev-3">
                {DESKTOP_MORE.filter((item) =>
                  (!item.admin || platformAdmin) && (!item.feature || features[item.feature] !== false),
                ).map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={(event) => {
                      const details = event.currentTarget.closest('details');
                      if (details) details.open = false;
                    }}
                    className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-slate-700 hover:bg-[#f3efe6]"
                  >
                    <item.icon className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                    {item.label}
                  </NavLink>
                ))}
              </div>
            </details>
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
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-2 text-xs text-slate-600 hover:bg-[#f3efe6] sm:px-3 sm:text-sm"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              خروج
            </button>
          </div>
        </div>
      </header>}
      <main className={immersiveBoard ? 'h-dvh w-full overflow-hidden' : 'mx-auto w-full max-w-7xl px-3 py-4 pb-24 sm:px-4 sm:py-6 xl:pb-6'}>
        {error && <div className="mb-4"><ErrorNote>{error}</ErrorNote></div>}
        {loading && orgs.length === 0 ? <Splash label="جارٍ تجهيز مساحة العمل…" /> : consentRequired ? <ConsentGate /> : <Outlet />}
      </main>
      {!immersiveBoard && <nav
        className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur xl:hidden"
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
                  <item.icon className="h-4 w-4" aria-hidden="true" />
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
            <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
            المزيد
          </button>
        </div>
      </nav>}
      {!immersiveBoard && moreOpen && (
        <div className="fixed inset-0 z-40 xl:hidden" role="dialog" aria-modal="true" aria-label="المزيد من التنقل">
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
                  <span className="flex items-center gap-2">
                    <item.icon className="h-4 w-4" aria-hidden="true" />
                    {item.label}
                  </span>
                </NavLink>
              ))}
            </div>
            <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
              <span className="min-w-0 truncate text-xs text-slate-500">{org?.name ?? user?.email}</span>
              <button
                type="button"
                onClick={() => void signOut()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-600"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                خروج
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
