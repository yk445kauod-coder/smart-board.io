import { ArrowLeft, LayoutGrid } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';

/**
 * Hosts the original React Flow board (the product agent) inside the account
 * shell. A same-origin iframe separates the two render trees while sharing
 * cookies and localStorage, so cloud save and the active Neon session work.
 */
export function StudioPage() {
  const { pathname } = useLocation();
  const guest = pathname === '/studio';
  const backTo = guest ? '/' : '/app/projects';

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-[#0b1220]">
      <iframe
        src="/legacy.html?studio=1"
        title="TAB Studio — سبورة الوكيل"
        className="absolute inset-0 h-full w-full border-0"
        allow="microphone; clipboard-write; fullscreen"
        allowFullScreen
      />
      <Link
        to={backTo}
        className="absolute top-16 left-4 z-[60] inline-flex items-center gap-2 rounded-xl border border-white/15 bg-[#101a2b]/90 px-3 py-2 text-xs font-semibold text-white shadow-xl backdrop-blur transition hover:bg-[#17243a]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        {guest ? 'الرئيسية' : 'المشاريع'}
        <LayoutGrid className="h-4 w-4 text-amber-300" aria-hidden="true" />
      </Link>
    </div>
  );
}
