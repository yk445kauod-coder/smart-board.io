import React, { useState, useRef, useEffect } from 'react';
import { Icon } from './Icon';
import { ChatMessage, LessonMode, KnowledgeDoc, SearchSource } from '../types';
import { sanitizeHtml } from '../lib/sanitize';
import { MButton, Spinner, IconBtn } from './ui';
import { loadVectorMemories } from '../services/ai/vectorMemory';

interface AISheetProps {
  messages: ChatMessage[];
  onSendMessage: (message: string, mode?: LessonMode) => void;
  isLoading: boolean;
  prefill?: string;
  onPrefillConsumed?: () => void;
  onModeSelect?: (mode: LessonMode) => void;
  mode?: LessonMode;
  language?: string;
  isMuted?: boolean;
  docs: KnowledgeDoc[];
  onOpenPdf?: () => void;
  onStop?: () => void;
  onNewBoard?: () => void;
  onContinue?: () => void;
  sources?: SearchSource[];
  durationMinutes?: number;
  onDurationChange?: (minutes: number) => void;
  audience?: 'student' | 'class';
  onAudienceChange?: (audience: 'student' | 'class') => void;
  progress?: string;
  onPrepareLesson?: (topic: string) => void;
  onOpenStudio?: () => void;
  /** 'sheet' is the phone bottom sheet; 'panel' fills the docked side panel. */
  variant?: 'sheet' | 'panel';
  onClose?: () => void;
}

const QUICK_MODES: Array<{ mode: LessonMode; icon: string }> = [
  { mode: 'continue', icon: 'play_circle' },
  { mode: 'full-lesson', icon: 'menu_book' },
  { mode: 'explain', icon: 'lightbulb' },
  { mode: 'revision', icon: 'summarize' },
  { mode: 'questions', icon: 'quiz' },
  { mode: 'activities', icon: 'fitness_center' },
  { mode: 'visualize', icon: 'account_tree' },
];

const AISheet: React.FC<AISheetProps> = ({
  variant = 'sheet',
  onClose,
  messages,
  onSendMessage,
  isLoading,
  prefill = '',
  onPrefillConsumed,
  onModeSelect,
  mode = 'full-lesson',
  language = 'en',
  isMuted = false,
  docs,
  onOpenPdf,
  onStop,
  onNewBoard,
  onContinue,
  sources = [],
  durationMinutes = 10,
  onDurationChange,
  audience = 'class',
  onAudienceChange,
  progress = '',
  onPrepareLesson,
  onOpenStudio,
}) => {
  const isAr = language.toLowerCase().startsWith('ar');
  const [input, setInput] = useState('');
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  useEffect(() => {
    if (prefill) {
      setInput(prefill);
      onPrefillConsumed?.();
    }
  }, [prefill, onPrefillConsumed]);

  const handleSend = (m?: LessonMode) => {
    if (!input.trim() || isLoading) return;
    if (m && onModeSelect) onModeSelect(m);
    onSendMessage(input, m);
    setInput('');
  };

  const formatMessage = (text: string) => {
    const html = text
      .replace(/\*\*(.*?)\*\*/g, '<b>$1</b>')
      .replace(/\*(.*?)\*/g, '<i>$1</i>')
      .replace(/\n/g, '<br />');
    return sanitizeHtml(html);
  };

  const subLabel = (m: LessonMode): string => {
    const map: Record<LessonMode, { ar: string; en: string }> = {
      'full-lesson': { ar: 'حضّر درسًا كاملًا عن:', en: 'Prepare a complete lesson on:' },
      continue: { ar: 'أكمل الدرس من حالة السبورة:', en: 'Continue from the current board:' },
      'new-board': { ar: 'افتح سبورة جديدة:', en: 'Open a new board:' },
      'full-board': { ar: 'ابنِ لوحة كاملة حول:', en: 'Build a full board about:' },
      revision: { ar: 'راجع ولخّص:', en: 'Revise and summarize:' },
      activities: { ar: 'أنشئ أنشطة وتمارين حول:', en: 'Create activities on:' },
      explain: { ar: 'اشرح:', en: 'Explain:' },
      simplify: { ar: 'بسّط:', en: 'Simplify:' },
      expand: { ar: 'وسّع شرح:', en: 'Expand on:' },
      summarize: { ar: 'لخّص:', en: 'Summarize:' },
      questions: { ar: 'وجّه أسئلة حول:', en: 'Ask questions about:' },
      translate: { ar: 'ترجم:', en: 'Translate:' },
      solve: { ar: 'حل:', en: 'Solve:' },
      visualize: { ar: 'صوّر على السبورة:', en: 'Visualize on the board:' },
      arrange: { ar: 'أعد ترتيب المحدد:', en: 'Rearrange the selection:' },
      'pdf-to-board': { ar: 'انقل صفحة PDF إلى السبورة:', en: 'Place this PDF page on the board:' },
    };
    return isAr ? map[m].ar : map[m].en;
  };

  return (
    <div className={`sb-panel shadow-elev-12 flex flex-col ${variant === 'panel' ? 'h-full min-h-0' : 'rounded-t-3xl max-h-[72vh]'}`} dir={isAr ? 'rtl' : 'ltr'}>
      {/* Header */}
      <div className="relative ps-6 pe-14 pt-5 pb-3 border-b border-slate-100 flex items-center gap-3 bg-gradient-to-r from-slate-900 via-[#080D1E] to-slate-950 text-white rounded-t-3xl">
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label={isAr ? 'إغلاق' : 'Close'}
            title={isAr ? 'إغلاق' : 'Close'}
            className="mat-btn absolute top-3 end-3 w-11 h-11 rounded-full flex items-center justify-center text-white/80 hover:bg-white/10"
          >
            <Icon name="close" />
          </button>
        )}
        <div className="w-11 h-11 rounded-2xl bg-[#e8b45a] text-slate-950 flex items-center justify-center shadow-lg relative">
          <Icon name="smart_toy" className="text-2xl ms-fill" />
          <span className="absolute -bottom-1 -right-1 w-3.5 h-3.5 bg-[#e8b45a] rounded-full border-2 border-slate-900 animate-pulse" />
        </div>
        <div className="flex-1">
          <h2 className={`font-bold text-lg leading-tight text-white flex items-center gap-2 ${isAr ? 'font-display-ar' : 'font-display'}`}>
            {isAr ? 'المعلم الذكي — المساعد التفاعلي' : 'AI Classroom Assistant'}
            <span className="pixel-badge bg-[#e8b45a]/20 text-[#e8b45a] border-[#e8b45a]/40 text-[10px] px-2 py-0.5">LIVE</span>
          </h2>
          <p className="text-xs text-cyan-200/80">
            {isAr ? 'يتحكم بالسبورة ويشرح ويبني الدروس تفاعليًا' : 'Controls whiteboard, explains & builds lessons interactively'}
          </p>
        </div>
        {docs.length > 0 && (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#e8b45a]/20 text-cyan-200 border border-[#e8b45a]/30 text-xs font-medium">
            <Icon name="menu_book" className="text-sm" />
            {isAr ? `${docs.length} RAG` : `${docs.length} RAG`}
          </span>
        )}
        {loadVectorMemories().length > 0 && (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#e8b45a]/20 text-cyan-200 border border-[#e8b45a]/30 text-xs font-medium" title="Forever Vector Memory">
            <Icon name="memory" className="text-sm" />
            {isAr ? `${loadVectorMemories().length} ذاكرة` : `${loadVectorMemories().length} Mem`}
          </span>
        )}
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto scroll-thin px-5 py-4 space-y-4 bg-surface-variant/30">
        {messages.map((msg, i) => (
          <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div
              className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed shadow-elev-1 ${
                msg.role === 'user'
                  ? 'bg-primary text-white rounded-br-md'
                  : 'bg-white text-on-surface rounded-bl-md border border-black/5'
              }`}
              dir="auto"
            >
              {msg.role === 'user' ? msg.text : <span dangerouslySetInnerHTML={{ __html: formatMessage(msg.text) }} />}
            </div>
          </div>
        ))}
        {sources.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5" dir="auto">
            <Icon name="travel_explore" className="text-sm text-primary" />
            {sources.map((source) => (
              <a key={source.url} href={source.url} target="_blank" rel="noreferrer" className="max-w-[220px] truncate rounded-full border border-primary/20 bg-primary/5 px-2.5 py-1 text-[11px] text-primary hover:bg-primary/10" title={source.snippet || source.title}>
                {source.title}
              </a>
            ))}
          </div>
        )}
        {isLoading && (
          <div className="flex justify-start">
            <div className="bg-white border border-black/5 rounded-2xl rounded-bl-md px-4 py-3 flex items-center gap-2 text-sm text-on-surface/60">
              <Spinner size={16} className="text-primary" />
              {progress ? (isAr ? 'أرسم الدرس الآن...' : 'Drawing the lesson...') : (isAr ? 'أجهّز اللوحة...' : 'Preparing the board...')}
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Quick modes */}
      <div className="px-4 pt-2.5 pb-1 flex items-center gap-2 overflow-x-auto scroll-thin">
        {onOpenStudio && (
          <button
            onClick={onOpenStudio}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors bg-primary/10 text-primary hover:bg-primary/15"
          >
            <Icon name="auto_stories" className="text-sm" />
            {isAr ? 'الاستوديو' : 'Studio'}
          </button>
        )}
        {QUICK_MODES.map((qm) => (
          <button
            key={qm.mode}
            onClick={() => { setInput(subLabel(qm.mode)); }}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors ${
              mode === qm.mode ? 'bg-primary text-white' : 'bg-surface-variant/60 text-on-surface/70 hover:bg-surface-variant'
            }`}
          >
            <Icon name={qm.icon} className="text-sm" />
            {qm.mode}
          </button>
        ))}
      </div>

      {/* Agent controls */}
      <div className="px-4 pt-2 flex items-center gap-2 overflow-x-auto scroll-thin" dir={isAr ? 'rtl' : 'ltr'}>
        {onNewBoard && (
          <button onClick={onNewBoard} className="flex items-center gap-1 rounded-full border border-black/10 px-2.5 py-1.5 text-[11px] text-on-surface/70 hover:bg-surface-variant/60 whitespace-nowrap">
            <Icon name="add_box" className="text-sm" />{isAr ? 'سبورة جديدة' : 'New board'}
          </button>
        )}
        {onContinue && (
          <button onClick={onContinue} disabled={isLoading} className="flex items-center gap-1 rounded-full border border-black/10 px-2.5 py-1.5 text-[11px] text-on-surface/70 hover:bg-surface-variant/60 disabled:opacity-40 whitespace-nowrap">
            <Icon name="play_circle" className="text-sm" />{isAr ? 'أكمل' : 'Continue'}
          </button>
        )}
        {onPrepareLesson && (
          <button
            onClick={() => { if (input.trim() && !isLoading) { onPrepareLesson(input.trim()); setInput(''); } }}
            disabled={isLoading || !input.trim()}
            title={isAr ? 'اكتب موضوع الدرس في المربع ثم اضغط هنا' : 'Type the lesson topic in the box, then press here'}
            className="flex items-center gap-1 rounded-full border border-black/10 px-2.5 py-1.5 text-[11px] text-on-surface/70 hover:bg-surface-variant/60 disabled:opacity-40 whitespace-nowrap"
          >
            <Icon name="menu_book" className="text-sm" />{isAr ? 'درس كامل' : 'Full lesson'}
          </button>
        )}
        {isLoading && onStop && (
          <button onClick={onStop} className="flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] font-semibold text-red-600 whitespace-nowrap">
            <Icon name="stop_circle" className="text-sm" />{isAr ? 'إيقاف' : 'Stop'}
          </button>
        )}
        {onDurationChange && (
          <label className="flex items-center gap-1 rounded-full border border-black/10 px-2.5 py-1.5 text-[11px] text-on-surface/70 whitespace-nowrap">
            <Icon name="timer" className="text-sm" />
            <select value={durationMinutes} onChange={(e) => onDurationChange(Number(e.target.value))} className="bg-transparent outline-none">
              {[5, 10, 15, 20, 30].map((minutes) => <option key={minutes} value={minutes}>{minutes} {isAr ? 'د' : 'min'}</option>)}
            </select>
          </label>
        )}
        {onAudienceChange && (
          <button onClick={() => onAudienceChange(audience === 'class' ? 'student' : 'class')} className="flex items-center gap-1 rounded-full border border-black/10 px-2.5 py-1.5 text-[11px] text-on-surface/70 hover:bg-surface-variant/60 whitespace-nowrap">
            <Icon name={audience === 'class' ? 'groups' : 'person'} className="text-sm" />
            {audience === 'class' ? (isAr ? 'فصل' : 'Class') : (isAr ? 'طالب' : 'Student')}
          </button>
        )}
      </div>

      {/* Compose */}
      <div className="px-4 py-3 border-t border-black/5">
        <div className="flex items-end gap-2">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
            placeholder={isAr ? 'اكتب طلبك للمعلم الذكي...' : 'Ask the AI Teacher...'}
            rows={1}
            className="flex-1 px-4 py-3 rounded-2xl border border-black/10 bg-surface-variant/40 focus:bg-white focus:border-primary focus:outline-none text-sm resize-none max-h-32 scroll-thin"
          />
          <button
            onClick={() => handleSend()}
            disabled={isLoading || !input.trim()}
            aria-label="Send"
            className="mat-btn w-11 h-11 rounded-full bg-primary text-white shadow-elev-1 flex items-center justify-center disabled:opacity-40"
          >
            <Icon name="arrow_upward" className="" />
          </button>
        </div>
      </div>
    </div>
  );
};

export default AISheet;