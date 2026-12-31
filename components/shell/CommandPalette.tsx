import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { filterActions, type PaletteAction } from './palette';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  actions: PaletteAction[];
  isAr: boolean;
}

/**
 * Ctrl/Cmd+K command list. A combobox with a listbox: arrows move, Enter runs, Esc closes.
 * Focus goes into the search box on open and back to the opener on close.
 */
export const CommandPalette: React.FC<CommandPaletteProps> = ({ open, onClose, actions, isAr }) => {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const uid = useId();
  const listId = `${uid}-list`;
  const titleId = `${uid}-title`;
  const results = useMemo(() => filterActions(actions, query), [actions, query]);

  useEffect(() => {
    if (!open) return;
    opener.current = document.activeElement as HTMLElement | null;
    setQuery('');
    setActive(0);
    inputRef.current?.focus();
    return () => { opener.current?.focus?.(); };
  }, [open]);

  useEffect(() => { setActive(0); }, [query]);

  if (!open) return null;

  const run = (a: PaletteAction | undefined) => {
    if (!a) return;
    onClose();
    a.run();
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((i) => (results.length ? (i + 1) % results.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => (results.length ? (i - 1 + results.length) % results.length : 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      run(results[active]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'Tab') {
      e.preventDefault();
    }
  };

  const activeOption = results[active];
  return (
    <div className="sb-layer" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-labelledby={titleId} className="sb-palette">
        <h2 id={titleId} className="sb-visually-hidden">{isAr ? 'لوحة الأوامر' : 'Command palette'}</h2>
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-expanded="true"
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={activeOption ? `${listId}-${activeOption.id}` : undefined}
          aria-label={isAr ? 'ابحث عن أمر' : 'Search commands'}
          placeholder={isAr ? 'ابحث عن أمر…' : 'Search commands…'}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={onKeyDown}
          className="sb-palette-input"
        />
        {results.length === 0 ? (
          <p role="status" className="sb-palette-empty">{isAr ? 'لا توجد أوامر مطابقة' : 'No matching commands'}</p>
        ) : (
          <ul id={listId} role="listbox" aria-label={isAr ? 'الأوامر' : 'Commands'} className="sb-palette-list">
            {results.map((a, i) => (
              <li
                key={a.id}
                id={`${listId}-${a.id}`}
                role="option"
                aria-selected={i === active}
                className={`sb-palette-item${i === active ? ' is-active' : ''}`}
                onMouseEnter={() => setActive(i)}
                onClick={() => run(a)}
              >
                <span className="sb-palette-label">{a.label}</span>
                {a.hint && <span className="sb-palette-hint">{a.hint}</span>}
                {a.shortcut && <kbd className="sb-kbd">{a.shortcut}</kbd>}
              </li>
            ))}
          </ul>
        )}
        <p className="sb-palette-foot">
          {isAr ? '↑ ↓ للتنقل · Enter للتنفيذ · Esc للإغلاق' : '↑ ↓ to move · Enter to run · Esc to close'}
        </p>
      </div>
    </div>
  );
};
