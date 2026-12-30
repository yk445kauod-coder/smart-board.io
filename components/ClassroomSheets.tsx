import React from 'react';
import { Icon } from './Icon';
import { Sheet } from './ui';
import { THEME_LIST } from '../data/themes';
import { BoardTheme, BoardMode, ToolType } from '../types';

const rowBtn =
  'flex items-center gap-3 w-full px-3 py-2.5 rounded-xl text-start text-sm text-on-surface hover:bg-surface-variant/70 transition-colors';
const sectionTitle = 'text-xs font-semibold text-on-surface/60 px-1 pt-3 pb-1';

export interface MoreSheetProps {
  open: boolean;
  onClose: () => void;
  language: string;
  activeTool: ToolType;
  setActiveTool: (t: ToolType) => void;
  boardTheme: BoardTheme;
  onSelectTheme: (t: BoardTheme) => void;
  onOpenSettings: () => void;
  onOpenAtlas: () => void;
  onOpenLab: () => void;
  onOpenWheel?: () => void;
  onOpenGeometry?: () => void;
  onOpenCalculator?: () => void;
  boardMode?: BoardMode;
  onSwitchBoardMode?: (m: BoardMode) => void;
  onClearBoard: () => void;
}

/** Everything that is not on the bottom row: tools, classroom kit, board color, board mode, settings, clear. */
export const MoreSheet: React.FC<MoreSheetProps> = (p) => {
  const isAr = p.language.toLowerCase().startsWith('ar');
  const L = (ar: string, en: string) => (isAr ? ar : en);
  // Run an action and close the sheet.
  const act = (fn: () => void) => () => { fn(); p.onClose(); };

  return (
    <Sheet open={p.open} onClose={p.onClose} title={L('المزيد', 'More')}>
      <div className="flex flex-col gap-0.5 font-arabic">
        <div className={sectionTitle}>{L('أدوات الرسم', 'Drawing tools')}</div>
        <button className={rowBtn} onClick={act(() => p.setActiveTool('highlighter'))}>
          <Icon name="border_color" />
          {L('قلم التظليل', 'Highlighter')}
        </button>
        <button className={rowBtn} onClick={act(() => p.setActiveTool('pan'))}>
          <Icon name="pan_tool_alt" />
          {L('تحريك اللوحة', 'Pan the board')}
        </button>

        <div className={sectionTitle}>{L('أدوات الفصل', 'Classroom kit')}</div>
        <button className={rowBtn} onClick={act(p.onOpenLab)}>
          <Icon name="science" />
          {L('المختبر الكيميائي 3D', 'Smart Lab 3D')}
        </button>
        <button className={rowBtn} onClick={act(p.onOpenAtlas)}>
          <Icon name="map" />
          {L('أطلس الجغرافيا', 'Geography Atlas')}
        </button>
        {p.onOpenWheel && (
          <button className={rowBtn} onClick={act(p.onOpenWheel)}>
            <Icon name="casino" />
            {L('قرعة الطلاب', 'Student Wheel')}
          </button>
        )}
        {p.onOpenGeometry && (
          <button className={rowBtn} onClick={act(p.onOpenGeometry)}>
            <Icon name="straighten" />
            {L('الهندسة والرياضيات', 'Geometry & Math')}
          </button>
        )}
        {p.onOpenCalculator && (
          <button className={rowBtn} onClick={act(p.onOpenCalculator)}>
            <Icon name="calculate" />
            {L('الحاسبة العلمية', 'Scientific Calculator')}
          </button>
        )}

        <div className={sectionTitle}>{L('لون السبورة', 'Board color')}</div>
        <div className="flex flex-wrap gap-2 px-2 py-1">
          {THEME_LIST.map((t) => (
            <button
              key={t.id}
              onClick={() => p.onSelectTheme(t.id)}
              aria-label={isAr ? t.ar : t.en}
              title={isAr ? t.ar : t.en}
              aria-pressed={p.boardTheme === t.id}
              className={`w-9 h-9 rounded-full border-2 transition-transform hover:scale-105 ${
                p.boardTheme === t.id ? 'border-primary scale-110' : 'border-black/15'
              }`}
              style={{ backgroundColor: t.bg }}
            />
          ))}
        </div>

        {p.onSwitchBoardMode && (
          <>
            <div className={sectionTitle}>{L('نوع السبورة', 'Board type')}</div>
            <button
              className={`${rowBtn} ${p.boardMode !== 'slides' ? 'bg-tonal' : ''}`}
              onClick={act(() => p.onSwitchBoardMode?.('infinite'))}
              aria-pressed={p.boardMode !== 'slides'}
            >
              <Icon name="near_me" />
              {L('سبورة حرة', 'Free board')}
            </button>
            <button
              className={`${rowBtn} ${p.boardMode === 'slides' ? 'bg-tonal' : ''}`}
              onClick={act(() => p.onSwitchBoardMode?.('slides'))}
              aria-pressed={p.boardMode === 'slides'}
            >
              <Icon name="sticky_note_2" />
              {L('شرائح', 'Slides')}
            </button>
          </>
        )}

        <div className={sectionTitle}>{L('عام', 'General')}</div>
        <button className={rowBtn} onClick={act(p.onOpenSettings)}>
          <Icon name="settings" />
          {L('الإعدادات', 'Settings')}
        </button>
        <button className={`${rowBtn} text-red-600`} onClick={act(p.onClearBoard)}>
          <Icon name="delete" />
          {L('مسح السبورة', 'Clear board')}
        </button>
      </div>
    </Sheet>
  );
};

export interface ComingSoonSheetProps {
  open: boolean;
  onClose: () => void;
  language: string;
  featureName: string;
}

/** Placeholder for a button whose feature does not exist yet. */
export const ComingSoonSheet: React.FC<ComingSoonSheetProps> = ({ open, onClose, language, featureName }) => {
  const isAr = language.toLowerCase().startsWith('ar');
  return (
    <Sheet open={open} onClose={onClose} title={featureName}>
      <div className="flex flex-col items-center gap-3 py-6 text-center font-arabic">
        <Icon name="timer" className="text-3xl text-primary" />
        <p className="text-sm text-on-surface/80">
          {isAr ? 'هذه الميزة قريباً. لم تُضَف بعد.' : 'This feature is coming soon. It is not available yet.'}
        </p>
        <button
          onClick={onClose}
          className="mt-2 px-4 py-2 rounded-full bg-tonal text-sm font-semibold text-on-surface hover:shadow-elev-1"
        >
          {isAr ? 'حسناً' : 'OK'}
        </button>
      </div>
    </Sheet>
  );
};
