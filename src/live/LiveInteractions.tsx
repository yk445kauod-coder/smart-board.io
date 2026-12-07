import { useCallback, useEffect, useRef, useState } from 'react';
import { apiFetch } from '../app/api';
import { createSpeechRecognizer, type SpeechRecognizer } from '../ai/recognition';
import { messageFromError } from '../../shared/errors';

type EventKind = 'hand' | 'chat' | 'question';

interface LiveEvent {
  id: string;
  authorName: string;
  kind: EventKind;
  text: string;
  status: 'open' | 'resolved';
  createdAt: string;
}

const KIND_LABEL: Record<EventKind, string> = {
  hand: 'رفع يد',
  chat: 'سؤال كتابي',
  question: 'سؤال صوتي',
};

function eventTime(value: string): string {
  try {
    return new Date(value).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export function LiveInteractions({
  orgId,
  boardId,
  token,
  share = '',
  mode,
}: {
  orgId: string;
  boardId: string;
  token: string | null;
  share?: string;
  mode: 'student' | 'teacher';
}) {
  const [events, setEvents] = useState<LiveEvent[]>([]);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [raised, setRaised] = useState(false);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const recognizerRef = useRef<SpeechRecognizer | null>(null);
  const openRef = useRef(open);
  useEffect(() => { openRef.current = open; }, [open]);

  const query = share ? `?share=${encodeURIComponent(share)}` : '';
  const url = `/api/orgs/${orgId}/boards/${boardId}/live/events${query}`;

  const load = useCallback(async () => {
    if (!token || !orgId || !boardId) return;
    try {
      const result = await apiFetch<{ events: LiveEvent[] }>(url, { token });
      setEvents(result.events);
    } catch (err) {
      if (openRef.current) setError(messageFromError(err, 'تعذّر تحميل إشارات الحصة'));
    }
  }, [token, orgId, boardId, url]);

  useEffect(() => {
    if (!token) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- polling starts with an immediate fetch
    void load();
    const id = window.setInterval(() => { void load(); }, 4000);
    return () => window.clearInterval(id);
  }, [load, token]);

  useEffect(() => {
    recognizerRef.current = createSpeechRecognizer({
      onFinal: (value) => {
        setText((current) => `${current} ${value}`.trim());
        setInterim('');
        setListening(false);
      },
      onInterim: setInterim,
      onError: (message) => { setError(message); setListening(false); },
      onEnd: () => { setListening(false); setInterim(''); },
    });
    return () => { recognizerRef.current?.stop(); };
  }, []);

  const send = async (kind: EventKind, bodyText = '') => {
    if (!token) return;
    if (kind !== 'hand' && !bodyText.trim()) {
      setError('اكتب سؤالك أولاً.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await apiFetch<{ event: LiveEvent }>(url, {
        method: 'POST',
        token,
        body: { kind, text: kind === 'hand' ? '' : bodyText.trim() },
      });
      setEvents((current) => [...current, result.event]);
      if (kind === 'hand') {
        setRaised(true);
        setNotice('وصلت إشارتك للمدرس. انتظر دوره.');
      } else {
        setText('');
        setNotice(kind === 'question' ? 'تم إرسال سؤالك الصوتي للمدرس.' : 'تم إرسال سؤالك للمدرس.');
      }
      window.setTimeout(() => setNotice(null), 3500);
    } catch (err) {
      setError(messageFromError(err, 'تعذّر إرسال الإشارة'));
    } finally {
      setBusy(false);
    }
  };

  const resolve = async (event: LiveEvent) => {
    if (!token || mode !== 'teacher') return;
    try {
      await apiFetch(`/api/orgs/${orgId}/boards/${boardId}/live/events/${event.id}`, {
        method: 'PATCH',
        token,
        body: { status: event.status === 'open' ? 'resolved' : 'open' },
      });
      setEvents((current) => current.map((item) => item.id === event.id ? { ...item, status: event.status === 'open' ? 'resolved' : 'open' } : item));
    } catch (err) {
      setError(messageFromError(err, 'تعذّر تحديث الإشارة'));
    }
  };

  const startVoice = () => {
    if (listening) {
      recognizerRef.current?.stop();
      setListening(false);
      return;
    }
    setError(null);
    const started = recognizerRef.current?.start('ar-SA') ?? false;
    setListening(started);
    if (!started) setError('التعرف على الصوت غير مدعوم في هذا المتصفح. اكتب سؤالك في الشات.');
  };

  if (!token || !orgId || !boardId) return null;
  const openCount = events.filter((event) => event.status === 'open').length;

  return (
    <div className="fixed bottom-20 left-3 z-40 sm:bottom-5 sm:left-5" dir="rtl">
      {open && (
        <section className="mb-2 w-[min(22rem,calc(100vw-1.5rem))] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-elev-3" aria-label={mode === 'teacher' ? 'إشارات الطلاب' : 'تواصل مع المدرس'}>
          <header className="flex items-center justify-between gap-2 bg-slate-900 px-4 py-3 text-white">
            <div>
              <h2 className="text-sm font-bold">{mode === 'teacher' ? 'إشارات الطلاب' : 'اسأل المدرس'}</h2>
              <p className="text-[10px] text-slate-300">{mode === 'teacher' ? `${openCount} إشارة مفتوحة` : 'سؤالك يذهب للمدرس الحقيقي، لا للوكيل'}</p>
            </div>
            <button type="button" onClick={() => setOpen(false)} aria-label="إغلاق" className="rounded-lg px-2 py-1 text-slate-300 hover:bg-white/10">×</button>
          </header>

          <div className="max-h-72 space-y-2 overflow-auto p-3">
            {events.length === 0 && <p className="rounded-xl bg-slate-50 px-3 py-4 text-center text-xs text-slate-500">{mode === 'teacher' ? 'لا إشارات بعد. سيظهر هنا رفع اليد والأسئلة.' : 'ارفع يدك أو أرسل سؤالاً. المدرس يرى رسالتك فوراً.'}</p>}
            {events.map((event) => (
              <div key={event.id} className={`rounded-xl border px-3 py-2 ${event.status === 'resolved' ? 'border-slate-100 bg-slate-50 opacity-70' : event.kind === 'hand' ? 'border-amber-200 bg-amber-50' : 'border-sky-100 bg-sky-50'}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-700">{KIND_LABEL[event.kind]} · {event.authorName}</span>
                  <span className="text-[10px] text-slate-400">{eventTime(event.createdAt)}</span>
                </div>
                {event.text && <p className="mt-1 text-xs leading-5 text-slate-700">{event.text}</p>}
                {mode === 'teacher' && (
                  <button type="button" onClick={() => void resolve(event)} className="mt-1 text-[10px] font-semibold text-emerald-700 hover:underline">
                    {event.status === 'open' ? 'تم' : 'إعادة فتح'}
                  </button>
                )}
              </div>
            ))}
          </div>

          {mode === 'student' && (
            <div className="border-t border-slate-100 p-3">
              {error && <p className="mb-2 rounded-lg bg-rose-50 px-2 py-1 text-[11px] text-rose-700">{error}</p>}
              {notice && <p className="mb-2 rounded-lg bg-emerald-50 px-2 py-1 text-[11px] text-emerald-700">{notice}</p>}
              <div className="flex items-end gap-2">
                <textarea value={text} onChange={(event) => setText(event.target.value)} rows={2} maxLength={1000} placeholder="اكتب سؤالك للمدرس…" className="min-h-10 flex-1 resize-none rounded-xl border border-slate-200 px-2 py-2 text-xs" />
                <button type="button" onClick={() => void send('chat', text)} disabled={busy || !text.trim()} className="rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">إرسال</button>
              </div>
              {(interim || listening) && <p className="mt-1 text-[10px] text-sky-700">{listening ? 'جارٍ الاستماع…' : ''} {interim}</p>}
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" onClick={startVoice} className={`rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold ${listening ? 'border-rose-300 bg-rose-50 text-rose-700' : 'border-sky-200 bg-sky-50 text-sky-800'}`}>{listening ? 'أوقف الصوت' : 'سؤال صوتي'}</button>
                <button type="button" onClick={() => void send('question', text)} disabled={busy || !text.trim()} className="rounded-xl border border-sky-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-sky-800 disabled:opacity-50">أرسل كسؤال صوتي</button>
                <button type="button" onClick={() => void send('hand')} disabled={busy || raised} className={`rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold ${raised ? 'border-amber-200 bg-amber-50 text-amber-700' : 'border-amber-300 bg-white text-amber-800'}`}>{raised ? 'يدك مرفوعة' : 'ارفع يدك'}</button>
              </div>
              <p className="mt-2 text-[9px] leading-4 text-slate-400">الصوت يتحول إلى نص داخل متصفحك فقط. لا تشارك بيانات شخصية في السؤال.</p>
            </div>
          )}
        </section>
      )}

      <button type="button" onClick={() => setOpen((value) => !value)} className="flex items-center gap-2 rounded-full bg-slate-900 px-4 py-2.5 text-xs font-bold text-white shadow-elev-3 active:scale-95" aria-expanded={open}>
        <span className="grid h-5 w-5 place-items-center rounded-full bg-emerald-400 text-[10px] text-slate-900">{mode === 'teacher' ? openCount : '✋'}</span>
        {mode === 'teacher' ? 'إشارات الطلاب' : 'اسأل المدرس'}
      </button>
    </div>
  );
}
