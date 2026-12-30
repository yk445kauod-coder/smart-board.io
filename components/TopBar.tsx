import React, { useState, useEffect } from 'react';
import { Icon } from './Icon';

interface TopBarProps {
  lessonTitle: string;
  onLessonTitleChange: (title: string) => void;
  isOffline: boolean;
  language: string;
  onExportPdf: () => void;
  onOpenBilling?: () => void;
  onOpenCloud?: () => void;
  cloudStatus?: 'idle' | 'saving' | 'saved' | 'error';
  onOpenAccount?: () => void;
}

/**
 * Light, minimal top bar. Only the lesson title and the save state stay visible
 * on tablets; the timer and the account links appear on wide screens.
 */
export const TopBar: React.FC<TopBarProps> = ({
  lessonTitle,
  onLessonTitleChange,
  isOffline,
  language,
  onExportPdf,
  onOpenBilling,
  onOpenCloud,
  cloudStatus,
  onOpenAccount,
}) => {
  const isAr = language.toLowerCase().startsWith('ar');

  // Classroom Timer State
  const [seconds, setSeconds] = useState(300); // Default 5 mins
  const [isActive, setIsActive] = useState(false);

  useEffect(() => {
    let interval: any = null;
    if (isActive && seconds > 0) {
      interval = setInterval(() => {
        setSeconds((s) => s - 1);
      }, 1000);
    } else if (seconds === 0) {
      setIsActive(false);
    }
    return () => clearInterval(interval);
  }, [isActive, seconds]);

  const toggleTimer = () => setIsActive(!isActive);
  const resetTimer = () => {
    setIsActive(false);
    setSeconds(300);
  };

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60).toString().padStart(2, '0');
    const s = (secs % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
    }
  };

  const chip =
    'flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-medium text-on-surface/80 hover:bg-surface-variant/70 transition-colors focus-visible:ring-2 focus-visible:ring-primary';

  return (
    <header className="w-full bg-white/95 backdrop-blur border-b border-black/5 text-on-surface px-3 sm:px-4 py-2 flex items-center justify-between gap-2 select-none z-40 font-sans">
      {/* Start side: logo and lesson title */}
      <div className="flex items-center gap-2 min-w-0 shrink">
        <img
          src="/smartboard-logo.png"
          alt="TAB logo"
          className="w-7 h-7 object-contain shrink-0"
          onError={(e) => {
            (e.target as HTMLElement).style.display = 'none';
          }}
        />
        <input
          type="text"
          value={lessonTitle}
          onChange={(e) => onLessonTitleChange(e.target.value)}
          placeholder={isAr ? 'عنوان الدرس...' : 'Lesson title...'}
          aria-label={isAr ? 'عنوان الدرس' : 'Lesson title'}
          className="bg-transparent border-b border-transparent hover:border-black/15 focus:border-primary px-1 py-0.5 text-sm font-semibold text-on-surface focus:outline-none transition-colors rounded w-36 md:w-48 lg:w-72 font-arabic min-w-0"
        />
        <span
          className="hidden lg:flex items-center gap-1.5 text-xs text-on-surface/60 shrink-0"
          title={isOffline ? (isAr ? 'أنت غير متصل بالإنترنت' : 'You are offline') : undefined}
        >
          <span className={`w-1.5 h-1.5 rounded-full ${isOffline ? 'bg-amber-500' : 'bg-emerald-500'}`} />
          {isAr ? 'محفوظ على الجهاز' : 'Saved on this device'}
        </span>
      </div>

      {/* Center: timer (wide screens only) */}
      <div className="hidden xl:flex items-center gap-1.5 bg-surface-variant/60 px-3 py-1 rounded-full shrink-0">
        <Icon name="timer" className="text-sm text-primary" />
        <span className="font-mono text-xs font-bold text-on-surface tracking-wider">{formatTime(seconds)}</span>
        <button
          onClick={toggleTimer}
          aria-label={isActive ? (isAr ? 'إيقاف المؤقت' : 'Pause timer') : (isAr ? 'تشغيل المؤقت' : 'Start timer')}
          className="text-on-surface/70 hover:text-primary transition-colors"
          title={isActive ? (isAr ? 'إيقاف' : 'Pause') : (isAr ? 'تشغيل' : 'Start')}
        >
          <Icon name={isActive ? 'pause_circle' : 'play_circle'} className="text-base" />
        </button>
        <button
          onClick={resetTimer}
          aria-label={isAr ? 'إعادة ضبط المؤقت' : 'Reset timer'}
          className="text-on-surface/50 hover:text-primary transition-colors"
          title={isAr ? 'إعادة ضبط' : 'Reset'}
        >
          <Icon name="restart_alt" className="text-sm" />
        </button>
      </div>

      {/* End side: cloud, account, plan, export, fullscreen */}
      <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
        {onOpenCloud && (
          <button
            onClick={onOpenCloud}
            aria-label={isAr ? 'سبورات السحابة' : 'Cloud boards'}
            className={chip}
            title={isAr ? 'حفظ وفتح من السحابة' : 'Save and open from the cloud'}
          >
            <Icon name={cloudStatus === 'saved' ? 'cloud_done' : cloudStatus === 'error' ? 'cloud_off' : 'cloud'} className="text-sm" />
            <span className="hidden md:inline">{isAr ? 'السحابة' : 'Cloud'}</span>
          </button>
        )}
        {onOpenAccount && (
          <button
            onClick={onOpenAccount}
            aria-label={isAr ? 'الحساب والمؤسسة' : 'Account & organisation'}
            className={`${chip} hidden lg:flex`}
            title={isAr ? 'الحساب والمؤسسة' : 'Account & organisation'}
          >
            <Icon name="account_circle" className="text-sm" />
            <span>{isAr ? 'الحساب' : 'Account'}</span>
          </button>
        )}
        {onOpenBilling && (
          <button
            onClick={onOpenBilling}
            aria-label={isAr ? 'الخطة والفوترة' : 'Plan & billing'}
            className={`${chip} hidden lg:flex`}
            title={isAr ? 'الخطة والفوترة' : 'Plan & billing'}
          >
            <Icon name="workspace_premium" className="text-sm text-[#F59E0B]" />
            <span>{isAr ? 'الخطة' : 'Plan'}</span>
          </button>
        )}
        <button
          onClick={onExportPdf}
          aria-label={isAr ? 'تصدير الدرس بصيغة PDF' : 'Export lesson as PDF'}
          className={chip}
          title={isAr ? 'تصدير الدرس PDF' : 'Export lesson as PDF'}
        >
          <Icon name="picture_as_pdf" className="text-sm text-primary" />
          <span className="hidden md:inline">{isAr ? 'تصدير PDF' : 'Export PDF'}</span>
        </button>

        <button
          onClick={toggleFullscreen}
          aria-label={isAr ? 'ملء الشاشة' : 'Fullscreen'}
          className="p-1.5 rounded-full text-on-surface/70 hover:bg-surface-variant/70 transition-colors focus-visible:ring-2 focus-visible:ring-primary"
          title={isAr ? 'ملء الشاشة' : 'Fullscreen'}
        >
          <Icon name="fullscreen" className="text-base" />
        </button>
      </div>
    </header>
  );
};

export default TopBar;
