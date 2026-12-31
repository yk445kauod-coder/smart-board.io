import React, { useCallback, useState } from 'react';

export type ToastKind = 'info' | 'success' | 'error';
export interface ToastItem { id: number; kind: ToastKind; text: string; }

let nextToastId = 1;

/** Short messages that disappear. Errors stay longer and are announced as alerts. */
export function useToasts() {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const dismiss = useCallback((id: number) => setToasts((list) => list.filter((t) => t.id !== id)), []);
  const push = useCallback((kind: ToastKind, text: string) => {
    const id = nextToastId++;
    setToasts((list) => [...list.slice(-2), { id, kind, text }]);
    window.setTimeout(() => dismiss(id), kind === 'error' ? 6000 : 3500);
  }, [dismiss]);
  return { toasts, push, dismiss };
}

interface ToastRegionProps {
  toasts: ToastItem[];
  onDismiss: (id: number) => void;
  isAr: boolean;
}

export const ToastRegion: React.FC<ToastRegionProps> = ({ toasts, onDismiss, isAr }) => (
  <div className="sb-toast-region">
    {toasts.map((t) => (
      <div key={t.id} role={t.kind === 'error' ? 'alert' : 'status'} className={`sb-toast sb-toast-${t.kind}`}>
        <span className="sb-toast-text">{t.text}</span>
        <button type="button" className="sb-toast-close" onClick={() => onDismiss(t.id)} aria-label={isAr ? 'إغلاق الرسالة' : 'Dismiss message'}>×</button>
      </div>
    ))}
  </div>
);
