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

  return (
    <header className="w-full bg-[#080D1E]/90 backdrop-blur border-b border-white/10 text-white px-2 sm:px-4 py-2 flex items-center justify-between gap-1 select-none z-40 transition-all font-sans overflow-hidden">
      {/* Right side (RTL): Brand Logo + editable Title */}
      <div className="flex items-center gap-2 sm:gap-3 min-w-0 shrink">
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          <img
            src="/smartboard-logo.png"
            alt="TAB logo"
            className="w-8 h-8 object-contain drop-shadow"
            onError={(e) => {
              (e.target as HTMLElement).style.display = 'none';
            }}
          />
          <span className="hidden sm:inline font-bold text-sm tracking-wide text-[#e8b45a] font-numbers">
            TAB
          </span>
          {/* Subtle Clean Badge */}
          <span className="hidden sm:inline bg-[#e8b45a]/10 text-[#e8b45a] text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border border-[#e8b45a]/30 font-numbers">
            v2.4
          </span>
        </div>

        <div className="hidden sm:block h-4 w-px bg-white/20" />

        {/* Lesson Title Input */}
        <div className="hidden md:flex items-center gap-1.5 min-w-0">
          <Icon name="edit_note" className="text-xs text-white/50" />
          <input
            type="text"
            value={lessonTitle}
            onChange={(e) => onLessonTitleChange(e.target.value)}
            placeholder={isAr ? 'عنوان الدرس...' : 'Lesson Title...'}
            aria-label={isAr ? 'عنوان الدرس' : 'Lesson Title'}
            className="bg-transparent border-b border-white/20 hover:border-white/40 focus:border-[#e8b45a] focus:bg-white/5 px-1 py-0.5 text-sm font-semibold text-white/90 focus:outline-none transition-all rounded w-32 lg:w-60 font-arabic"
          />
        </div>
      </div>

      {/* Center: Local Save Indicator + Timer */}
      <div className="hidden sm:flex items-center gap-2 lg:gap-4 shrink-0">
        {/* Offline local save indicator in Cyan/Amber theme */}
        <div className="flex items-center gap-2 bg-[#e8b45a]/10 border border-[#e8b45a]/30 px-2.5 py-1 rounded-full text-xs text-[#e8b45a]">
          <span className="w-2 h-2 rounded-full bg-[#e8b45a] animate-pulse" />
          <span className="hidden md:inline font-medium">{isAr ? 'تم الحفظ محلياً ✓' : 'Saved locally ✓'}</span>
        </div>

        {/* Classroom Activity Timer */}
        <div className="hidden md:flex items-center gap-2 bg-white/5 border border-white/10 px-3 py-1 rounded-full">
          <Icon name="timer" className="text-sm text-[#F59E0B]" />
          <span className="font-mono text-xs font-bold text-[#F59E0B] tracking-wider">
            {formatTime(seconds)}
          </span>
          <button
            onClick={toggleTimer}
            aria-label={isActive ? (isAr ? 'إيقاف المؤقت' : 'Pause Timer') : (isAr ? 'تشغيل المؤقت' : 'Start Timer')}
            className="hover:text-[#e8b45a] text-white/80 transition-colors focus-visible:ring-1 focus-visible:ring-[#e8b45a]"
            title={isActive ? (isAr ? 'إيقاف' : 'Pause') : (isAr ? 'تشغيل' : 'Start')}
          >
            <Icon name={isActive ? 'pause_circle' : 'play_circle'} className="text-base" />
          </button>
          <button
            onClick={resetTimer}
            aria-label={isAr ? 'إعادة ضبط المؤقت' : 'Reset Timer'}
            className="hover:text-[#e8b45a] text-white/60 transition-colors focus-visible:ring-1 focus-visible:ring-[#e8b45a]"
            title={isAr ? 'إعادة ضبط' : 'Reset'}
          >
            <Icon name="restart_alt" className="text-sm" />
          </button>
        </div>
      </div>

      {/* Left side: Export PDF & Fullscreen */}
      <div className="flex items-center gap-1 sm:gap-2 shrink-0">
        {onOpenCloud && (
          <button
            onClick={onOpenCloud}
            aria-label={isAr ? 'سبورات السحابة' : 'Cloud boards'}
            className="flex items-center gap-1.5 px-2 sm:px-3 py-1.5 rounded-lg bg-[#e8b45a]/15 hover:bg-[#e8b45a]/25 text-xs font-bold text-[#e8b45a] transition-all border border-[#e8b45a]/30 focus-visible:ring-2 focus-visible:ring-[#e8b45a]"
            title={isAr ? 'حفظ وفتح من Neon' : 'Save and open from Neon'}
          >
            <Icon name={cloudStatus === 'saved' ? 'cloud_done' : cloudStatus === 'error' ? 'cloud_off' : 'cloud'} className="text-sm" />
            <span className="hidden sm:inline">{isAr ? 'السحابة' : 'Cloud'}</span>
          </button>
        )}
        {onOpenAccount && (
          <button
            onClick={onOpenAccount}
            aria-label={isAr ? 'الحساب والمؤسسة' : 'Account & organisation'}
            className="flex items-center gap-1.5 px-2 sm:px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold text-white transition-all border border-white/10 focus-visible:ring-2 focus-visible:ring-[#e8b45a]"
            title={isAr ? 'الحساب والمؤسسة' : 'Account & organisation'}
          >
            <Icon name="account_circle" className="text-sm" />
            <span className="hidden sm:inline">{isAr ? 'الحساب' : 'Account'}</span>
          </button>
        )}
        {onOpenBilling && (
          <button
            onClick={onOpenBilling}
            aria-label={isAr ? 'الخطة والفوترة' : 'Plan & billing'}
            className="flex items-center gap-1.5 px-2 sm:px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold text-white transition-all border border-white/10 focus-visible:ring-2 focus-visible:ring-[#e8b45a]"
            title={isAr ? 'الخطة والفوترة' : 'Plan & billing'}
          >
            <Icon name="workspace_premium" className="text-sm text-[#F59E0B]" />
            <span className="hidden sm:inline">{isAr ? 'الخطة' : 'Plan'}</span>
          </button>
        )}
        <button
          onClick={onExportPdf}
          aria-label={isAr ? 'تصدير الدرس بصيغة PDF' : 'Export Lesson PDF'}
          className="flex items-center gap-1.5 px-2 sm:px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium text-white transition-all border border-white/10 focus-visible:ring-2 focus-visible:ring-[#e8b45a]"
          title={isAr ? 'تصدير الدرس PDF' : 'Export Lesson PDF'}
        >
          <Icon name="picture_as_pdf" className="text-sm text-[#e8b45a]" />
          <span className="hidden sm:inline font-mono">{isAr ? 'تصدير PDF' : 'Export PDF'}</span>
        </button>

        <button
          onClick={toggleFullscreen}
          aria-label={isAr ? 'ملء الشاشة' : 'Fullscreen'}
          className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white/80 hover:text-white transition-all border border-white/10 focus-visible:ring-2 focus-visible:ring-[#e8b45a]"
          title={isAr ? 'ملء الشاشة' : 'Fullscreen'}
        >
          <Icon name="fullscreen" className="text-base" />
        </button>
      </div>
    </header>
  );
};

export default TopBar;
