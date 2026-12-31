import React from 'react';
import { Icon } from '../Icon';

export interface ShellTopBarProps {
  title: string;
  onTitleChange: (title: string) => void;
  isAr: boolean;
  isDark: boolean;
  onToggleTheme: () => void;
  onShare: () => void;
  onExport: () => void;
  onOpenMenu: () => void;
}

/** One quiet line: the board title and four actions. Everything else lives in dialogs. */
export const ShellTopBar: React.FC<ShellTopBarProps> = ({
  title, onTitleChange, isAr, isDark, onToggleTheme, onShare, onExport, onOpenMenu,
}) => {
  const shareLabel = isAr ? 'مشاركة' : 'Share';
  const exportLabel = isAr ? 'تصدير PDF' : 'Export PDF';
  const themeLabel = isAr ? 'الوضع الداكن' : 'Dark mode';
  return (
    <header className="sb-topbar">
      <div className="sb-topbar-title">
        <input
          type="text"
          className="sb-topbar-input"
          aria-label={isAr ? 'عنوان اللوحة' : 'Board title'}
          placeholder={isAr ? 'لوحة بدون عنوان' : 'Untitled board'}
          value={title}
          onChange={(e) => onTitleChange(e.target.value)}
        />
      </div>
      <nav className="sb-topbar-actions" aria-label={isAr ? 'إجراءات اللوحة' : 'Board actions'}>
        <button type="button" className="sb-topbar-icon" onClick={onToggleTheme} aria-pressed={isDark} aria-label={themeLabel} title={themeLabel}>
          <Icon name={isDark ? 'light_mode' : 'dark_mode'} />
        </button>
        <button type="button" className="sb-topbar-btn" onClick={onShare} aria-label={shareLabel}>
          <Icon name="ios_share" />
          <span className="sb-topbar-text">{shareLabel}</span>
        </button>
        <button type="button" className="sb-topbar-btn" onClick={onExport} aria-label={exportLabel}>
          <Icon name="picture_as_pdf" />
          <span className="sb-topbar-text">{isAr ? 'تصدير' : 'Export'}</span>
        </button>
        <button type="button" className="sb-topbar-icon" onClick={onOpenMenu} aria-haspopup="dialog" aria-label={isAr ? 'القائمة والأوامر (Ctrl+K)' : 'Menu and commands (Ctrl+K)'} title={isAr ? 'القائمة (Ctrl+K)' : 'Menu (Ctrl+K)'}>
          <Icon name="more_vert" />
        </button>
      </nav>
    </header>
  );
};
