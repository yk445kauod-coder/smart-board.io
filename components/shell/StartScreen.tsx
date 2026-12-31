import React from 'react';
import { Icon } from '../Icon';

interface StartScreenProps {
  isAr: boolean;
  onDraw: () => void;
  onAskAI: () => void;
  onUploadPdf: () => void;
  onTemplates: () => void;
  onSearch: () => void;
}

/** Empty state for a blank board: five first steps, shown until something is drawn. */
export const StartScreen: React.FC<StartScreenProps> = ({ isAr, onDraw, onAskAI, onUploadPdf, onTemplates, onSearch }) => {
  const items = [
    { id: 'draw', icon: 'draw', label: isAr ? 'ارسم على اللوحة' : 'Draw on the board', detail: isAr ? 'قلم وألوان وأشكال' : 'Pen, colours and shapes', run: onDraw },
    { id: 'ai', icon: 'smart_toy', label: isAr ? 'اسأل المعلم الذكي' : 'Ask the AI teacher', detail: isAr ? 'اكتب درسًا أو سؤالًا' : 'Write a lesson or a question', run: onAskAI },
    { id: 'pdf', icon: 'upload_file', label: isAr ? 'ارفع ملف PDF' : 'Upload a PDF', detail: isAr ? 'ادرس من ملفك مباشرة' : 'Teach from your own file', run: onUploadPdf },
    { id: 'templates', icon: 'dashboard', label: isAr ? 'القوالب' : 'Templates', detail: isAr ? 'ابدأ من لوحة جاهزة' : 'Start from a ready board', run: onTemplates },
    { id: 'search', icon: 'search', label: isAr ? 'ابحث عن أمر' : 'Find a command', detail: 'Ctrl+K', run: onSearch },
  ];
  return (
    <section className="sb-start" aria-labelledby="sb-start-title">
      <h2 id="sb-start-title">{isAr ? 'لوحة فارغة' : 'A blank board'}</h2>
      <p>{isAr ? 'ابدأ بخطوة واحدة. تختفي هذه البطاقة عند أول رسم.' : 'Pick a first step. This card goes away when you draw.'}</p>
      <ul className="sb-start-grid">
        {items.map((item) => (
          <li key={item.id}>
            <button type="button" className="sb-start-action" onClick={item.run}>
              <Icon name={item.icon} />
              <span className="sb-start-label">{item.label}</span>
              <span className="sb-start-detail">{item.detail}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
};
