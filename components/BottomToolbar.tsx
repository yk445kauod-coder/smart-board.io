import React, { useState } from 'react';
import { Icon } from './Icon';
import { ToolType, BoardTheme, BoardMode } from '../types';
import { IconBtn, ToolSeparator } from './ui';
import { THEME_LIST } from '../data/themes';
import { MoreSheet, ComingSoonSheet } from './ClassroomSheets';

export const SHAPES: { id: string; icon: string; labelAr: string; labelEn: string }[] = [
  { id: 'rectangle', icon: 'crop_square', labelAr: 'مستطيل', labelEn: 'Rectangle' },
  { id: 'ellipse', icon: 'circle', labelAr: 'دائرة', labelEn: 'Ellipse' },
  { id: 'circle', icon: 'radio_button_unchecked', labelAr: 'دائرة مفرغة', labelEn: 'Circle' },
  { id: 'triangle', icon: 'change_history', labelAr: 'مثلث', labelEn: 'Triangle' },
  { id: 'diamond', icon: 'diamond', labelAr: 'معين', labelEn: 'Diamond' },
  { id: 'hexagon', icon: 'hexagon', labelAr: 'سداسي', labelEn: 'Hexagon' },
  { id: 'line', icon: 'horizontal_rule', labelAr: 'خط', labelEn: 'Line' },
  { id: 'arrow', icon: 'arrow_outward', labelAr: 'سهم', labelEn: 'Arrow' },
];

export interface ToolbarProps {
  activeTool: ToolType;
  setActiveTool: (t: ToolType) => void;
  isRunning: boolean;
  onToggleRun: () => void;
  onToggleChat: () => void;
  onTogglePdf: () => void;
  onOpenSettings: () => void;
  onClearBoard: () => void;
  onUndo?: () => void;
  onRedo?: () => void;
  canUndo?: boolean;
  canRedo?: boolean;
  language: string;
  isMuted: boolean;
  onToggleMute: () => void;
  onAddNote: () => void;
  onAddText: () => void;
  hasSelected?: boolean;
  // Classroom tools (opened from the More sheet)
  onOpenAtlas: () => void;
  onOpenLab: () => void;
  onOpenWheel?: () => void;
  onOpenGeometry?: () => void;
  onOpenCalculator?: () => void;
  boardTheme: BoardTheme;
  onSelectTheme: (t: BoardTheme) => void;
  activeShape: string;
  onSelectShape: (s: string) => void;
  penColor: string;
  // Boards, board mode
  onOpenBoards?: () => void;
  boardMode?: BoardMode;
  onSwitchBoardMode?: (m: BoardMode) => void;
}

/**
 * One compact white toolbar at the bottom. Drawing tools and the most used
 * board actions sit on the row; everything else opens a temporary sheet.
 */
const BottomToolbar: React.FC<ToolbarProps> = ({
  activeTool,
  setActiveTool,
  isRunning,
  onToggleRun,
  onToggleChat,
  onTogglePdf,
  onOpenSettings,
  onClearBoard,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
  language,
  isMuted,
  onToggleMute,
  onAddNote,
  onAddText,
  onOpenAtlas,
  onOpenLab,
  onOpenWheel,
  onOpenGeometry,
  onOpenCalculator,
  boardTheme,
  onSelectTheme,
  activeShape,
  onSelectShape,
  penColor,
  onOpenBoards,
  boardMode,
  onSwitchBoardMode,
}) => {
  const isAr = language.toLowerCase().startsWith('ar');
  const L = (ar: string, en: string) => (isAr ? ar : en);
  const toolBtn = (id: ToolType, icon: string, label: string) => (
    <IconBtn label={label} icon={icon} active={activeTool === id} onClick={() => setActiveTool(id)} />
  );

  const shapeLabel = SHAPES.find(s => s.id === activeShape);
  const [shapeMenuOpen, setShapeMenuOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [comingSoon, setComingSoon] = useState<string | null>(null);

  return (
    <>
      <div className="pointer-events-auto w-full flex justify-center pb-3 relative">
        <div
          role="toolbar"
          aria-label={L('شريط الأدوات', 'Toolbar')}
          className="bg-white rounded-2xl shadow-elev-2 border border-black/5 px-2 py-1.5 flex items-center gap-0.5 flex-nowrap justify-center max-w-[calc(100vw-1rem)]"
        >
          {/* Drawing tools */}
          {toolBtn('pen', 'edit', L('القلم', 'Pen'))}
          {toolBtn('eraser', 'ink_eraser', L('الممحاة', 'Eraser'))}
          {toolBtn('pointer', 'near_me', L('تحديد وتحريك', 'Selection'))}

          {/* Shapes (drop-down) */}
          <div className="relative">
            <button
              onClick={() => setShapeMenuOpen(v => !v)}
              aria-label={L('أشكال', 'Shapes')}
              title={L('أشكال', 'Shapes')}
              aria-expanded={shapeMenuOpen}
              className={`mat-btn flex items-center justify-center rounded-xl w-10 h-10 transition-colors select-none ${
                activeTool === 'add-shape' ? 'mat-btn--active' : 'text-on-surface/80 hover:bg-surface-variant/70'
              }`}
            >
              <Icon name={shapeLabel?.icon || 'category'} />
            </button>
            {shapeMenuOpen && (
              <div className="absolute bottom-full mb-2 -start-2 z-50 bg-white rounded-2xl shadow-elev-3 border border-black/5 p-2 grid grid-cols-4 gap-1 w-[220px] animate-fade-in">
                {SHAPES.map((s) => (
                  <button
                    key={s.id}
                    onClick={() => { onSelectShape(s.id); setActiveTool('add-shape'); setShapeMenuOpen(false); }}
                    aria-label={isAr ? s.labelAr : s.labelEn}
                    title={isAr ? s.labelAr : s.labelEn}
                    className={`mat-btn flex flex-col items-center gap-0.5 rounded-xl px-2 py-2 ${activeShape === s.id && activeTool === 'add-shape' ? 'bg-tonal text-[#4a3f9e]' : 'hover:bg-surface-variant/70'}`}
                  >
                    <Icon name={s.icon} className="text-lg" />
                    <span className="text-[9px]">{isAr ? s.labelAr : s.labelEn}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {toolBtn('add-text', 'text_fields', L('نص', 'Text'))}
          <IconBtn label={L('ملاحظة', 'Note')} icon="sticky_note_2" onClick={onAddNote} />

          <ToolSeparator />

          <IconBtn label={L('تراجع', 'Undo')} icon="undo" onClick={onUndo} disabled={!canUndo} />
          <IconBtn label={L('إعادة', 'Redo')} icon="redo" onClick={onRedo} disabled={!canRedo} />

          <ToolSeparator />

          {/* Board and AI */}
          <IconBtn label={L('السبورات', 'Boards')} icon="cloud" onClick={() => onOpenBoards?.()} />
          <IconBtn label="PDF" icon="picture_as_pdf" onClick={onTogglePdf} />
          <IconBtn label={L('المعلم الذكي', 'AI Teacher')} icon="smart_toy" onClick={onToggleChat} className="text-primary" />
          <IconBtn label={L('المحادثة', 'Chat')} icon="edit_note" onClick={() => setComingSoon(L('المحادثة', 'Chat'))} />
          <IconBtn
            label={L(isMuted ? 'تشغيل الصوت' : 'كتم الصوت', isMuted ? 'Turn voice on' : 'Mute voice')}
            icon="volume_up" className={isMuted ? 'opacity-40' : ''}
            onClick={onToggleMute}
            active={isMuted}
          />

          <ToolSeparator />

          {/* Run board */}
          <button
            onClick={onToggleRun}
            aria-label={isRunning ? L('إنهاء العرض', 'Exit run') : L('تشغيل اللوحة', 'Run board')}
            title={isRunning ? L('إنهاء العرض', 'Exit run') : L('تشغيل اللوحة', 'Run board')}
            className={`mat-btn flex items-center gap-1.5 h-10 px-3 rounded-full font-semibold text-sm shadow-elev-1 transition-colors focus-visible:ring-2 focus-visible:ring-primary whitespace-nowrap ${
              isRunning ? 'bg-red-50 text-red-600 border border-red-200' : 'bg-primary text-white hover:shadow-elev-2'
            }`}
          >
            <Icon name={isRunning ? 'stop' : 'play_arrow'} />
            {isRunning ? L('إنهاء', 'Exit') : L('تشغيل', 'Run')}
          </button>

          {/* Settings and more */}
          <IconBtn label={L('الإعدادات والمزيد', 'Settings and more')} icon="settings" onClick={() => setMoreOpen(true)} />
        </div>
      </div>

      <MoreSheet
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        language={language}
        setActiveTool={setActiveTool}
        activeTool={activeTool}
        boardTheme={boardTheme}
        onSelectTheme={onSelectTheme}
        onOpenSettings={onOpenSettings}
        onOpenAtlas={onOpenAtlas}
        onOpenLab={onOpenLab}
        onOpenWheel={onOpenWheel}
        onOpenGeometry={onOpenGeometry}
        onOpenCalculator={onOpenCalculator}
        boardMode={boardMode}
        onSwitchBoardMode={onSwitchBoardMode}
        onClearBoard={onClearBoard}
      />

      <ComingSoonSheet
        open={comingSoon !== null}
        onClose={() => setComingSoon(null)}
        language={language}
        featureName={comingSoon ?? ''}
      />
    </>
  );
};

export default BottomToolbar;
