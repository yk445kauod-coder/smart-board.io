import React, { useEffect, useRef, useState } from 'react';
import { Icon } from './Icon';
import { tr, dirOf, type UiLocale } from '../services/locale';
import { toolbarVisible } from '../services/runMode';
import type { ToolType } from '../types';

export interface RunSlideNav {
  index: number;
  total: number;
  onPrev: () => void;
  onNext: () => void;
}

interface RunModeToolbarProps {
  locale: UiLocale;
  activeTool: ToolType;
  onSelectTool: (tool: ToolType) => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  slide: RunSlideNav | null;
  onAiTeacher: () => void;
  onExit: () => void;
}

const POLL_MS = 400;

/**
 * Mini toolbar for Run mode. It is the only control layer on top of the white
 * board. It fades out after a short pause and comes back on any pointer or key
 * activity, so it never blocks the board for long.
 */
const RunModeToolbar: React.FC<RunModeToolbarProps> = ({
  locale,
  activeTool,
  onSelectTool,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
  slide,
  onAiTeacher,
  onExit,
}) => {
  const [visible, setVisible] = useState(true);
  const lastActivity = useRef(Date.now());

  useEffect(() => {
    const wake = () => {
      lastActivity.current = Date.now();
      setVisible(true);
    };
    const tick = window.setInterval(() => {
      setVisible(toolbarVisible(lastActivity.current, Date.now()));
    }, POLL_MS);
    window.addEventListener('pointermove', wake);
    window.addEventListener('pointerdown', wake);
    window.addEventListener('keydown', wake);
    return () => {
      window.clearInterval(tick);
      window.removeEventListener('pointermove', wake);
      window.removeEventListener('pointerdown', wake);
      window.removeEventListener('keydown', wake);
    };
  }, []);

  const wake = () => {
    lastActivity.current = Date.now();
    setVisible(true);
  };

  const toolButton = (tool: ToolType, icon: string, label: string) => {
    const active = activeTool === tool;
    return (
      <button
        type="button"
        onClick={() => onSelectTool(tool)}
        aria-pressed={active}
        aria-label={label}
        title={label}
        className={`mat-btn p-2 rounded-full ${active ? 'bg-tonal text-primary' : 'text-on-surface/80 hover:bg-surface-variant'}`}
      >
        <Icon name={icon} className="text-xl" />
      </button>
    );
  };

  return (
    <div
      dir={dirOf(locale)}
      className="pointer-events-none absolute inset-x-0 bottom-4 z-[60] flex justify-center px-3"
      onPointerEnter={wake}
    >
      <div
        role="toolbar"
        aria-label={tr(locale, 'run.toolbar')}
        className={`flex items-center gap-1 rounded-full border border-black/10 bg-white/95 px-2 py-1.5 shadow-elev-2 backdrop-blur transition-opacity duration-300 ${
          visible ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
        }`}
      >
        {toolButton('pointer', 'near_me', tr(locale, 'run.select'))}
        {toolButton('pen', 'edit', tr(locale, 'run.pen'))}
        {toolButton('eraser', 'ink_eraser', tr(locale, 'run.eraser'))}
        <span className="mx-1 h-6 w-px bg-black/10" aria-hidden="true" />
        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          aria-label={tr(locale, 'run.undo')}
          title={tr(locale, 'run.undo')}
          className="mat-btn p-2 rounded-full text-on-surface/80 hover:bg-surface-variant disabled:opacity-30"
        >
          <Icon name="undo" className="text-xl" />
        </button>
        <button
          type="button"
          onClick={onRedo}
          disabled={!canRedo}
          aria-label={tr(locale, 'run.redo')}
          title={tr(locale, 'run.redo')}
          className="mat-btn p-2 rounded-full text-on-surface/80 hover:bg-surface-variant disabled:opacity-30"
        >
          <Icon name="redo" className="text-xl" />
        </button>
        {slide && (
          <>
            <span className="mx-1 h-6 w-px bg-black/10" aria-hidden="true" />
            <button
              type="button"
              onClick={slide.onPrev}
              disabled={slide.index <= 0}
              aria-label={tr(locale, 'run.prevSlide')}
              title={tr(locale, 'run.prevSlide')}
              className="mat-btn p-2 rounded-full text-on-surface/80 hover:bg-surface-variant disabled:opacity-30"
            >
              <Icon name={locale === 'ar' ? 'chevron_right' : 'chevron_left'} className="text-xl" />
            </button>
            <span className="min-w-[3rem] text-center text-xs font-semibold tabular-nums text-on-surface/80">
              {slide.index + 1} / {slide.total}
            </span>
            <button
              type="button"
              onClick={slide.onNext}
              disabled={slide.index >= slide.total - 1}
              aria-label={tr(locale, 'run.nextSlide')}
              title={tr(locale, 'run.nextSlide')}
              className="mat-btn p-2 rounded-full text-on-surface/80 hover:bg-surface-variant disabled:opacity-30"
            >
              <Icon name={locale === 'ar' ? 'chevron_left' : 'chevron_right'} className="text-xl" />
            </button>
          </>
        )}
        <span className="mx-1 h-6 w-px bg-black/10" aria-hidden="true" />
        <button
          type="button"
          onClick={onAiTeacher}
          className="mat-btn flex items-center gap-1.5 rounded-full bg-primary px-3.5 py-1.5 text-sm font-semibold text-white shadow-elev-2"
        >
          <Icon name="smart_toy" className="ms-fill text-base" />
          {tr(locale, 'run.aiTeacher')}
        </button>
        <button
          type="button"
          onClick={onExit}
          aria-label={tr(locale, 'run.exit')}
          title={tr(locale, 'run.exit')}
          className="mat-btn flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium text-on-surface hover:bg-surface-variant"
        >
          <Icon name="fullscreen_exit" className="text-xl" />
          {tr(locale, 'run.exit')}
        </button>
      </div>
    </div>
  );
};

export default RunModeToolbar;
