import { useState } from 'react';

interface LivePanelProps {
  boardId: string;
  onClose: () => void;
}

export function LivePanel({ boardId, onClose }: LivePanelProps) {
  const [copied, setCopied] = useState(false);
  const link = `${window.location.origin}/app/boards/${boardId}?live=1`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-slate-900/50 p-4" role="dialog" aria-label="وضع Live">
      <div className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-elev-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">وضع Live</h2>
            <p className="mt-1 text-sm text-slate-500">شارك رابط العرض مع الطلاب في نفس المؤسسة. كل حفظ يظهر عندهم خلال ثانية.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="إغلاق" className="rounded-lg px-2 py-1 text-slate-400 hover:bg-slate-100">×</button>
        </div>

        <label className="mt-4 block text-xs font-semibold text-slate-600">
          رابط المشاهدة
          <input
            readOnly
            value={link}
            onFocus={(event) => event.currentTarget.select()}
            aria-label="رابط المشاهدة المباشرة"
            className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-700"
          />
        </label>

        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={() => void copy()} className="rounded-xl bg-emerald-600 px-3 py-2 text-sm font-semibold text-white">
            {copied ? 'تم النسخ' : 'نسخ الرابط'}
          </button>
          <a href={link} target="_blank" rel="noreferrer" className="rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-700">
            افتح عرض الطالب
          </a>
          <button type="button" onClick={onClose} className="rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-500">
            إغلاق
          </button>
        </div>

        <p className="mt-4 rounded-xl bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-800">
          العرض للقراءة فقط. الطالب يحتاج حساباً وعضوية في نفس المؤسسة. لا تشارك الرابط خارج الفصل.
        </p>
      </div>
    </div>
  );
}
