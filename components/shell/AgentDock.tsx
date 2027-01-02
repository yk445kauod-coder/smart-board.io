import React, { useEffect, useRef, useState } from 'react';
import { AGENT_MAX_WIDTH, AGENT_MIN_WIDTH, clampAgentWidth, getShellLayout } from './boardInsets';

interface AgentDockProps {
  open: boolean;
  onClose: () => void;
  width: number;
  onWidthChange: (width: number) => void;
  rtl: boolean;
  /** Phone: a bottom sheet with a scrim. Otherwise a docked side panel that sits beside the board. */
  phone: boolean;
  title: string;
  /** True while the teacher is building; on phones the sheet folds to a pill when a build starts or ends. */
  busy?: boolean;
  /** Reports whether the phone sheet is folded to its pill, so the board can reserve less room. */
  onCollapsedChange?: (collapsed: boolean) => void;
  children: React.ReactNode;
  /** While a lesson builds the chat folds: phone shows a low peek, desktop shows a slim pill. */
  collapsed?: boolean;
  onExpand?: () => void;
  /** Live build status shown in the folded strip. */
  progress?: string;
}

const FOCUSABLE =
  'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

/**
 * The AI Teacher panel. On wide screens it docks beside the board (right in LTR, left in RTL) and
 * the board shrinks to make room, so the panel never covers writing. Its inner edge can be dragged
 * or moved with the arrow keys. On phones it is a modal bottom sheet with a focus trap.
 * Esc closes it in both forms, and focus goes back to the control that opened it.
 */
export const AgentDock: React.FC<AgentDockProps> = ({ open, onClose, width, onWidthChange, rtl, phone, title, busy = false, onCollapsedChange, progress = '', onExpand, children }) => {
  const panelRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const [collapsed, setCollapsed] = useState(false);
  const seenBusy = useRef(busy);

  // A build starting or finishing folds the phone sheet to a small pill so the board stays visible; tapping the pill opens it again.
  useEffect(() => {
    if (seenBusy.current === busy) return;
    seenBusy.current = busy;
    if (phone && open) setCollapsed(true);
  }, [busy, phone, open]);
  useEffect(() => {
    if (!open) setCollapsed(false);
  }, [open]);
  useEffect(() => {
    onCollapsedChange?.(phone && open && collapsed);
  }, [collapsed, phone, open, onCollapsedChange]);

  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement as HTMLElement | null;
    const first = panelRef.current?.querySelector<HTMLElement>(FOCUSABLE);
    (first ?? panelRef.current)?.focus();
    return () => opener?.focus?.();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const dir = rtl ? 'rtl' : 'ltr';
  const stripLabel = progress || (rtl ? 'جاري بناء الدرس...' : 'Building the lesson...');
  const expandLabel = rtl ? 'إظهار المعلّم' : 'Show teacher';

  if (collapsed && !phone) {
    // Desktop: the side panel is hidden while the lesson builds; a slim pill keeps the status visible.
    return (
      <button
        type="button"
        onClick={() => { setCollapsed(false); onExpand?.(); }}
        dir={dir}
        aria-label={expandLabel}
        className="fixed bottom-[84px] start-1/2 z-[150] flex max-w-[90vw] -translate-x-1/2 items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-semibold text-slate-800 shadow-elev-12"
      >
        <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-primary" aria-hidden="true" />
        <span className="truncate">{stripLabel}</span>
        <span className="shrink-0 text-primary">{expandLabel}</span>
      </button>
    );
  }

  if (phone) {
    const trap = (e: React.KeyboardEvent) => {
      if (e.key !== 'Tab' || !panelRef.current) return;
      const items = Array.from(panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      const inside = panelRef.current.contains(active);
      if (e.shiftKey && (active === first || !inside)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || !inside)) {
        e.preventDefault();
        first.focus();
      }
    };
    const pillText = rtl ? (busy ? 'يبني الآن…' : 'اضغط للفتح') : (busy ? 'Building…' : 'Tap to open');
    return (
      <>
        {!collapsed && <div className="fixed inset-0 z-[200] sb-scrim" aria-hidden="true" onClick={onClose} />}
        {collapsed && (
          <div dir={dir} className="sb-panel fixed inset-x-3 bottom-3 z-[210] flex h-14 items-center gap-1 rounded-full ps-2 pe-1 shadow-elev-12">
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              aria-label={`${title}: ${pillText}`}
              className="flex h-12 min-w-0 flex-1 items-center gap-2 text-start"
            >
              <span className="min-w-0 flex-1 truncate font-bold">{title}</span>
              <span className="shrink-0 text-xs opacity-70">{pillText}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={rtl ? 'إغلاق' : 'Close'}
              title={rtl ? 'إغلاق' : 'Close'}
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-lg font-bold"
            >
              ×
            </button>
          </div>
        )}
        <div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-label={title}
          aria-hidden={collapsed || undefined}
          tabIndex={-1}
          dir={dir}
          onKeyDown={trap}
          className={`sb-panel fixed inset-x-0 bottom-0 z-[210] w-screen max-w-[100vw] min-w-0 max-h-[80vh] flex-col overflow-hidden rounded-t-3xl shadow-elev-12 animate-fade-in-down ${collapsed ? 'hidden' : 'flex'}`}
        >
          {collapsed ? (
            <button
              type="button"
              onClick={() => { setCollapsed(false); onExpand?.(); }}
              aria-label={expandLabel}
              className="flex shrink-0 items-center gap-2 px-4 pb-2 pt-2 text-sm font-semibold text-slate-800"
            >
              <span className="h-1.5 w-10 rounded-full bg-slate-300" aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate text-start">{stripLabel}</span>
              <span className="shrink-0 text-primary">{expandLabel}</span>
            </button>
          ) : (
            <div className="flex shrink-0 justify-center pb-1 pt-2" aria-hidden="true">
              <span className="h-1.5 w-12 rounded-full bg-slate-300" />
            </div>
          )}
          {/* Kept mounted while folded, so the chat keeps its state; only hidden. */}
          <div className={collapsed ? 'hidden' : 'flex min-h-0 flex-1 flex-col'}>{children}</div>
        </div>
      </>
    );
  }

  const applyWidth = (w: number) => onWidthChange(clampAgentWidth(w, window.innerWidth));

  const onHandleDown = (e: React.PointerEvent<HTMLDivElement>) => {
    dragging.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onHandleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging.current) return;
    applyWidth(rtl ? e.clientX : window.innerWidth - e.clientX);
  };
  const onHandleUp = () => {
    dragging.current = false;
  };
  const onHandleKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const grow = rtl ? 'ArrowRight' : 'ArrowLeft';
    const shrink = rtl ? 'ArrowLeft' : 'ArrowRight';
    if (e.key === grow) {
      e.preventDefault();
      applyWidth(width + 16);
    } else if (e.key === shrink) {
      e.preventDefault();
      applyWidth(width - 16);
    }
  };

  const top = getShellLayout().topBarHeight;
  return (
    <aside
      ref={panelRef}
      tabIndex={-1}
      aria-label={title}
      dir={dir}
      style={rtl ? { top, width, left: 0 } : { top, width, right: 0 }}
      className="sb-panel fixed bottom-0 z-[150] flex flex-col border-s border-black/10 shadow-elev-12"
    >
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label={rtl ? 'تغيير عرض اللوحة الجانبية' : 'Resize side panel'}
        aria-valuemin={AGENT_MIN_WIDTH}
        aria-valuemax={AGENT_MAX_WIDTH}
        aria-valuenow={width}
        tabIndex={0}
        onPointerDown={onHandleDown}
        onPointerMove={onHandleMove}
        onPointerUp={onHandleUp}
        onPointerCancel={onHandleUp}
        onKeyDown={onHandleKey}
        className="absolute inset-y-0 start-0 w-2 cursor-col-resize touch-none hover:bg-primary/20 focus-visible:bg-primary/30"
      />
      {children}
    </aside>
  );
};

export default AgentDock;
