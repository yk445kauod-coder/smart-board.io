import React, { useEffect, useRef } from 'react';

interface ShortcutsSheetProps {
  open: boolean;
  onClose: () => void;
  isAr: boolean;
}

/** The "?" sheet: the keys this board really responds to. */
export const ShortcutsSheet: React.FC<ShortcutsSheetProps> = ({ open, onClose, isAr }) => {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    ref.current?.querySelector<HTMLElement>('button')?.focus();
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const rows: [string, string][] = isAr
    ? [
        ['Ctrl+K / ⌘K', 'فتح قائمة الأوامر'],
        ['?', 'إظهار هذه القائمة'],
        ['Esc', 'إغلاق النافذة أو اللوحة'],
        ['Tab', 'التنقل بين الأزرار'],
        ['↑ ↓ و Enter', 'التنقل في قائمة الأوامر واختيار أمر'],
      ]
    : [
        ['Ctrl+K / ⌘K', 'Open the command list'],
        ['?', 'Show this list'],
        ['Esc', 'Close a dialog or panel'],
        ['Tab', 'Move between controls'],
        ['↑ ↓ and Enter', 'Move and choose in the command list'],
      ];

  return (
    <div className="sb-layer" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby="sb-shortcuts-title" className="sb-sheet">
        <h2 id="sb-shortcuts-title" className="sb-sheet-title">{isAr ? 'اختصارات لوحة المفاتيح' : 'Keyboard shortcuts'}</h2>
        <dl className="sb-shortcut-list">
          {rows.map(([keys, what]) => (
            <div key={keys} className="sb-shortcut-row">
              <dt><kbd className="sb-kbd">{keys}</kbd></dt>
              <dd>{what}</dd>
            </div>
          ))}
        </dl>
        <button type="button" className="sb-text-btn" onClick={onClose}>{isAr ? 'إغلاق' : 'Close'}</button>
      </div>
    </div>
  );
};
