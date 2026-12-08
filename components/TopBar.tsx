import React, { useState, useEffect } from 'react';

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
    <header className="w-full bg-[#080D1E]/90 backdrop-blur border-b border-white/10 text-white px-4 py-2 flex items-center justify-between select-none z-40 transition-all font-sans">
      {/* Right side (RTL): Brand Logo + editable Title */}
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2">
          <img
            src="/smartboard-logo.png"
            alt="SmartBoard Logo"
            className="w-8 h-8 object-contain drop-shadow"
            onError={(e) => {
              (e.target as HTMLElement).style.display = 'none';
            }}
          />
          <span className="font-bold text-sm tracking-wide text-[#00E5FF] font-numbers">
            SmartBoard
          </span>
          {/* Subtle Clean Badge */}
          <span className="bg-[#00E5FF]/10 text-[#00E5FF] text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border border-[#00E5FF]/30 font-numbers">
            v2.4
          </span>
        </div>

        <div className="h-4 w-px bg-white/20" />

        {/* Lesson Title Input */}
        <div className="flex items-center gap-1.5">
          <span className="material-symbols-rounded text-xs text-white/50">edit_note</span>
          <input
            type="text"
            value={lessonTitle}
            onChange={(e) => onLessonTitleChange(e.target.value)}
            placeholder={isAr ? 'عنوان الدرس...' : 'Lesson Title...'}
            aria-label={isAr ? 'عنوان الدرس' : 'Lesson Title'}
            className="bg-transparent border-b border-white/20 hover:border-white/40 focus:border-[#00E5FF] focus:bg-white/5 px-1 py-0.5 text-sm font-semibold text-white/90 focus:outline-none transition-all rounded w-40 sm:w-60 font-arabic"
          />
        </div>
      </div>

      {/* Center: Local Save Indicator + Timer */}
      <div className="flex items-center gap-4">
        {/* Offline local save indicator in Cyan/Amber theme */}
        <div className="flex items-center gap-2 bg-[#00E5FF]/10 border border-[#00E5FF]/30 px-2.5 py-1 rounded-full text-xs text-[#00E5FF]">
          <span className="w-2 h-2 rounded-full bg-[#00E5FF] animate-pulse" />
          <span className="font-medium">{isAr ? 'تم الحفظ محلياً ✓' : 'Saved locally ✓'}</span>
        </div>

        {/* Classroom Activity Timer */}
        <div className="hidden md:flex items-center gap-2 bg-white/5 border border-white/10 px-3 py-1 rounded-full">
          <span className="material-symbols-rounded text-sm text-[#F59E0B]">timer</span>
          <span className="font-mono text-xs font-bold text-[#F59E0B] tracking-wider">
            {formatTime(seconds)}
          </span>
          <button
            onClick={toggleTimer}
            aria-label={isActive ? (isAr ? 'إيقاف المؤقت' : 'Pause Timer') : (isAr ? 'تشغيل المؤقت' : 'Start Timer')}
            className="hover:text-[#00E5FF] text-white/80 transition-colors focus-visible:ring-1 focus-visible:ring-[#00E5FF]"
            title={isActive ? (isAr ? 'إيقاف' : 'Pause') : (isAr ? 'تشغيل' : 'Start')}
          >
            <span className="material-symbols-rounded text-base">
              {isActive ? 'pause_circle' : 'play_circle'}
            </span>
          </button>
          <button
            onClick={resetTimer}
            aria-label={isAr ? 'إعادة ضبط المؤقت' : 'Reset Timer'}
            className="hover:text-[#00E5FF] text-white/60 transition-colors focus-visible:ring-1 focus-visible:ring-[#00E5FF]"
            title={isAr ? 'إعادة ضبط' : 'Reset'}
          >
            <span className="material-symbols-rounded text-sm">restart_alt</span>
          </button>
        </div>
      </div>

      {/* Left side: Export PDF & Fullscreen */}
      <div className="flex items-center gap-2">
        {onOpenCloud && (
          <button
            onClick={onOpenCloud}
            aria-label={isAr ? 'سبورات السحابة' : 'Cloud boards'}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#00E5FF]/15 hover:bg-[#00E5FF]/25 text-xs font-bold text-[#00E5FF] transition-all border border-[#00E5FF]/30 focus-visible:ring-2 focus-visible:ring-[#00E5FF]"
            title={isAr ? 'حفظ وفتح من Neon' : 'Save and open from Neon'}
          >
            <span className="material-symbols-rounded text-sm">{cloudStatus === 'saved' ? 'cloud_done' : cloudStatus === 'error' ? 'cloud_off' : 'cloud'}</span>
            <span className="hidden sm:inline">{isAr ? 'السحابة' : 'Cloud'}</span>
          </button>
        )}
        {onOpenAccount && (
          <button
            onClick={onOpenAccount}
            aria-label={isAr ? 'الحساب والمؤسسة' : 'Account & organisation'}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold text-white transition-all border border-white/10 focus-visible:ring-2 focus-visible:ring-[#00E5FF]"
            title={isAr ? 'الحساب والمؤسسة' : 'Account & organisation'}
          >
            <span className="material-symbols-rounded text-sm">account_circle</span>
            <span className="hidden sm:inline">{isAr ? 'الحساب' : 'Account'}</span>
          </button>
        )}
        {onOpenBilling && (
          <button
            onClick={onOpenBilling}
            aria-label={isAr ? 'الخطة والفوترة' : 'Plan & billing'}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold text-white transition-all border border-white/10 focus-visible:ring-2 focus-visible:ring-[#00E5FF]"
            title={isAr ? 'الخطة والفوترة' : 'Plan & billing'}
          >
            <span className="material-symbols-rounded text-sm text-[#F59E0B]">workspace_premium</span>
            <span className="hidden sm:inline">{isAr ? 'الخطة' : 'Plan'}</span>
          </button>
        )}
        <button
          onClick={onExportPdf}
          aria-label={isAr ? 'تصدير الدرس بصيغة PDF' : 'Export Lesson PDF'}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium text-white transition-all border border-white/10 focus-visible:ring-2 focus-visible:ring-[#00E5FF]"
          title={isAr ? 'تصدير الدرس PDF' : 'Export Lesson PDF'}
        >
          <span className="material-symbols-rounded text-sm text-[#00E5FF]">picture_as_pdf</span>
          <span className="hidden sm:inline font-mono">{isAr ? 'تصدير PDF' : 'Export PDF'}</span>
        </button>

        <button
          onClick={toggleFullscreen}
          aria-label={isAr ? 'ملء الشاشة' : 'Fullscreen'}
          className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white/80 hover:text-white transition-all border border-white/10 focus-visible:ring-2 focus-visible:ring-[#00E5FF]"
          title={isAr ? 'ملء الشاشة' : 'Fullscreen'}
        >
          <span className="material-symbols-rounded text-base">fullscreen</span>
        </button>
      </div>
    </header>
  );
};

export default TopBar;
