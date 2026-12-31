import React, { useEffect } from 'react';
import { Icon } from '../../../../components/Icon';
import type { CameraMode, PlayStatus, Speed } from './playback';

export interface PlaybackBarProps {
  status: PlayStatus;
  beat: number;
  beatCount: number;
  speed: Speed;
  camera: CameraMode;
  isAr: boolean;
  onToggle: () => void;
  onSkip: (by: 1 | -1) => void;
  onRestart: () => void;
  onCycleSpeed: () => void;
  onSetCamera: (mode: CameraMode) => void;
}

const isEditable = (target: EventTarget | null): boolean => {
  const el = target as HTMLElement | null;
  if (!el || !el.tagName) return false;
  return el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName);
};

/** Playback controls for a replayed lesson page. Keys: Space play/pause, arrows next/previous beat, R restart, C camera, S speed. */
export default function PlaybackBar(props: PlaybackBarProps): React.ReactElement {
  const { status, beat, beatCount, speed, camera, isAr, onToggle, onSkip, onRestart, onCycleSpeed, onSetCamera } = props;

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.altKey || e.ctrlKey || e.metaKey || isEditable(e.target)) return;
      const k = e.key;
      if (k === ' ' || k === 'k' || k === 'K') { e.preventDefault(); onToggle(); }
      else if (k === 'ArrowRight' || k === 'PageDown') { e.preventDefault(); onSkip(1); }
      else if (k === 'ArrowLeft' || k === 'PageUp') { e.preventDefault(); onSkip(-1); }
      else if (k === 'r' || k === 'R') onRestart();
      else if (k === 'c' || k === 'C') onSetCamera(camera === 'cinematic' ? 'full' : 'cinematic');
      else if (k === 's' || k === 'S') onCycleSpeed();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onToggle, onSkip, onRestart, onCycleSpeed, onSetCamera, camera]);

  const btn = 'mat-btn p-1.5 rounded-full text-on-surface/80 hover:bg-surface-variant disabled:opacity-30';
  const playing = status === 'playing';
  const none = beatCount === 0;
  const modes: Array<{ mode: CameraMode; label: string; icon: string }> = [
    { mode: 'cinematic', label: isAr ? 'سينمائي' : 'Cinematic', icon: 'play_circle' },
    { mode: 'full', label: isAr ? 'الشريحة كاملة' : 'Full slide', icon: 'fullscreen' },
  ];

  return (
    <div role="toolbar" aria-label={isAr ? 'تشغيل الدرس' : 'Lesson playback'} className="bg-white/90 backdrop-blur rounded-full shadow-elev-2 border border-black/10 px-2 py-1.5 flex items-center gap-1 text-on-surface">
      <button type="button" onClick={onRestart} disabled={none} className={btn} title={isAr ? 'من الأول (R)' : 'Restart (R)'} aria-label={isAr ? 'من الأول' : 'Restart'}>
        <Icon name="restart_alt" className="text-xl" />
      </button>
      <button type="button" onClick={() => onSkip(-1)} disabled={none || beat <= 0} className={btn} title={isAr ? 'الجزء السابق (السهم الأيسر)' : 'Previous beat (Left arrow)'} aria-label={isAr ? 'الجزء السابق' : 'Previous beat'}>
        <Icon name={isAr ? 'chevron_right' : 'chevron_left'} className="text-xl" />
      </button>
      <button type="button" onClick={onToggle} className="mat-btn bg-primary text-white rounded-full p-2 flex items-center justify-center" title={playing ? (isAr ? 'إيقاف مؤقت (مسافة)' : 'Pause (Space)') : (isAr ? 'تشغيل (مسافة)' : 'Play (Space)')} aria-label={playing ? (isAr ? 'إيقاف مؤقت' : 'Pause') : (isAr ? 'تشغيل' : 'Play')}>
        <Icon name={playing ? 'pause_circle' : 'play_arrow'} className="text-xl" />
      </button>
      <button type="button" onClick={() => onSkip(1)} disabled={none || beat >= beatCount - 1} className={btn} title={isAr ? 'الجزء التالي (السهم الأيمن)' : 'Next beat (Right arrow)'} aria-label={isAr ? 'الجزء التالي' : 'Next beat'}>
        <Icon name={isAr ? 'chevron_left' : 'chevron_right'} className="text-xl" />
      </button>
      <span className="text-xs font-semibold text-on-surface/80 tabular-nums min-w-[3.5rem] text-center">{none ? '-' : `${beat + 1} / ${beatCount}`}</span>
      <button type="button" onClick={onCycleSpeed} className="mat-btn px-2 py-1 rounded-full text-xs font-semibold tabular-nums text-on-surface/80 hover:bg-surface-variant" title={isAr ? 'السرعة (S)' : 'Speed (S)'} aria-label={isAr ? 'تغيير السرعة' : 'Change speed'}>
        {speed}x
      </button>
      <div role="group" aria-label={isAr ? 'طريقة الكاميرا' : 'Camera style'} className="flex items-center rounded-full bg-surface-variant p-0.5 ms-1">
        {modes.map((m) => (
          <button key={m.mode} type="button" aria-pressed={camera === m.mode} onClick={() => onSetCamera(m.mode)} title={isAr ? `${m.label} (C)` : `${m.label} (C)`} className={`px-3 py-1 rounded-full text-xs font-semibold flex items-center gap-1 ${camera === m.mode ? 'bg-white text-primary shadow-elev-1' : 'text-on-surface/70'}`}>
            <Icon name={m.icon} className="text-base" />
            {m.label}
          </button>
        ))}
      </div>
    </div>
  );
}
