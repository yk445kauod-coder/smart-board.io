import { useState } from 'react';
import type { BoardCommand, BoardDoc } from '../../shared/board/model';
import { Icon } from './icons';
import { MarkdownView } from './MarkdownView';
import type { SaveState } from './BoardEditor';

interface DocumentBoardProps {
  doc: BoardDoc;
  saveState: SaveState;
  agentOpen: boolean;
  readOnly?: boolean;
  onBack?: () => void;
  onTitleChange: (title: string) => void;
  onCommand: (command: BoardCommand) => void;
  onAgentOpen?: () => void;
}

const SAVE_LABEL: Record<SaveState, string> = {
  saved: 'محفوظ',
  saving: 'جارٍ الحفظ…',
  dirty: 'تعديلات غير محفوظة',
  offline: 'محفوظ محلياً',
  error: 'تعذّر الحفظ',
};

export function DocumentBoard({ doc, saveState, agentOpen, readOnly = false, onBack, onTitleChange, onCommand, onAgentOpen }: DocumentBoardProps) {
  const [editing, setEditing] = useState(false);
  const [typing, setTyping] = useState(true);
  const markdown = doc.document;

  return (
    <div className={`document-shell ${agentOpen ? 'sm:pr-[23rem]' : ''}`} dir="rtl">
      <header className="document-header">
        <div className="flex min-w-0 items-center gap-2">
          {onBack && (
            <button type="button" onClick={onBack} className="tool-btn shrink-0" aria-label="رجوع">
              <Icon name="back" className="h-5 w-5" />
            </button>
          )}
          <input
            className="min-w-0 flex-1 rounded-lg border border-transparent px-2 py-1.5 text-base font-bold text-slate-900 outline-none hover:border-slate-200 focus:border-emerald-400"
            value={doc.title}
            onChange={(event) => onTitleChange(event.target.value)}
            readOnly={readOnly}
            aria-label="عنوان الدرس"
            maxLength={200}
          />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className={`rounded-full px-2 py-1 text-[10px] font-semibold ${saveState === 'error' ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700'}`}>
            {SAVE_LABEL[saveState]}
          </span>
          {!readOnly && (
            <>
              <button type="button" className={`doc-mode ${doc.mode === 'document' ? 'active' : ''}`} onClick={() => onCommand({ type: 'board.mode', mode: 'document' })}>مستند</button>
              <button type="button" className={`doc-mode ${doc.mode === 'timeline' ? 'active' : ''}`} onClick={() => onCommand({ type: 'board.mode', mode: 'timeline' })}>خط زمني</button>
              <button type="button" className={`doc-mode ${doc.mode === 'visuals' ? 'active' : ''}`} onClick={() => onCommand({ type: 'board.mode', mode: 'visuals' })}>بطاقات</button>
              <button type="button" className="doc-mode" onClick={() => onCommand({ type: 'board.mode', mode: 'slides' })}>سلايدات</button>
              <button type="button" className={`doc-mode ${editing ? 'active' : ''}`} onClick={() => { setEditing((value) => !value); setTyping(false); }}>
                {editing ? 'معاينة' : 'تحرير'}
              </button>
              <button type="button" className={`doc-mode ${typing ? 'active' : ''}`} onClick={() => setTyping((value) => !value)}>
                {typing ? 'إيقاف الكتابة' : 'تشغيل الكتابة'}
              </button>
              <button type="button" className="doc-mode" onClick={() => onCommand({ type: 'board.mode', mode: 'canvas' })}>سبورة عادية</button>
              <button type="button" className="doc-mode" onClick={() => onCommand({ type: 'board.mode', mode: 'infinite' })}>لانهائية</button>
            </>
          )}
          {onAgentOpen && (
            <button type="button" className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white" onClick={onAgentOpen}>
              المدرس الذكي
            </button>
          )}
        </div>
      </header>

      {editing ? (
        <div className="document-editor">
          <textarea
            value={markdown}
            onChange={(event) => onCommand({ type: 'board.document', markdown: event.target.value, mode: doc.mode })}
            placeholder="# عنوان الدرس&#10;&#10;## أهداف&#10;- ...&#10;&#10;اكتب Markdown هنا…"
            aria-label="محتوى الدرس Markdown"
          />
          <p className="document-hint">Markdown فقط. المعادلات $...$، والجداول GFM، وكتل mermaid مدعومة.</p>
        </div>
      ) : markdown.trim() ? (
        <main className="document-page">
          <MarkdownView markdown={markdown} timeline={doc.mode === 'timeline'} visual={doc.mode === 'visuals'} live={typing} />
        </main>
      ) : (
        <main className="document-empty">
          <div className="document-empty-card">
            <p className="text-4xl">📄</p>
            <h2>درس مستند</h2>
            <p>اطلب من المدرس الذكي كتابة الدرس، وسيظهر هنا Markdown منسقاً بدون كود.</p>
            {onAgentOpen && <button type="button" className="rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white" onClick={onAgentOpen}>اكتب الدرس</button>}
          </div>
        </main>
      )}
    </div>
  );
}
