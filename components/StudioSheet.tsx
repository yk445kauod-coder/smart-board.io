import React, { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Icon } from './Icon';
import type { KnowledgeDoc } from '../types';
import type { AgentAction } from '../services/ai/teacherAgent/schema';
import { buildStudioChunks, resolveCites, sourceHash, type StudioChunk } from '../services/ai/teacherAgent/studio/sources';
import { generateStudio, studioCacheKey, readStudioCache, writeStudioCache, type StudioFailure } from '../services/ai/teacherAgent/studio/generate';
import type { StudioData, StudioKind } from '../services/ai/teacherAgent/studio/schemas';
import { createDeck, deckReducer, currentCard, deckIsDone } from '../services/ai/teacherAgent/studio/flashcards';
import { gradeAnswer, scoreQuiz, type QuizResponse } from '../services/ai/teacherAgent/studio/quiz';
import {
  StudioAudioQueue, synthesizeStudioLine, AUDIO_RATES, type AudioPlayer, type AudioSnapshot,
} from '../services/ai/teacherAgent/studio/audio';
import { summaryCardActions, flashcardNoteActions, mindMapActions } from '../services/ai/teacherAgent/studio/boardAdapter';

/**
 * Studio: a bottom sheet that turns the chosen sources (PDF passages, board text,
 * pasted notes) into a summary, study guide, flashcards, quiz, audio overview or
 * mind map. Every output is generated once per source set and cached on this device.
 */

export interface StudioSheetProps {
  language: string;
  docs: KnowledgeDoc[];
  /** Board as text for the model. Only read when the member ticks "use the board". */
  getBoardText: () => string;
  /** Places actions on the board and returns how many were placed. */
  onAddActions: (actions: AgentAction[]) => number;
  onClose: () => void;
}

type Result = {
  key: string;
  status: 'loading' | 'ready' | 'error';
  data?: StudioData[StudioKind];
  reason?: StudioFailure;
};

const TABS: Array<{ kind: StudioKind; icon: string; ar: string; en: string }> = [
  { kind: 'summary', icon: 'summarize', ar: 'ملخص', en: 'Summary' },
  { kind: 'quiz', icon: 'quiz', ar: 'اختبار', en: 'Quiz' },
  { kind: 'cards', icon: 'lightbulb', ar: 'كروت', en: 'Flashcards' },
  { kind: 'audio', icon: 'play_circle', ar: 'صوت', en: 'Audio' },
  { kind: 'guide', icon: 'menu_book', ar: 'دليل', en: 'Guide' },
  { kind: 'mindmap', icon: 'account_tree', ar: 'خريطة ذهنية', en: 'Mind map' },
];

const FAIL_TEXT: Record<StudioFailure, { ar: string; en: string }> = {
  empty: { ar: 'أضف ملف PDF أو الصق ملاحظات الأول.', en: 'Add a PDF or paste notes first.' },
  unreachable: { ar: 'المساعد مش بيرد دلوقتي. جرّب تاني بعد شوية.', en: 'The assistant is not responding right now. Try again in a moment.' },
  malformed: { ar: 'الرد جه ناقص أو مش مظبوط. جرّب تاني.', en: 'The reply came back incomplete. Try again.' },
  cancelled: { ar: 'اتلغى.', en: 'Cancelled.' },
};

const CiteChips: React.FC<{ ids?: string[]; chunks: StudioChunk[] }> = ({ ids, chunks }) => {
  const found = resolveCites(ids, chunks);
  if (found.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-1 mt-1.5">
      {found.map((c) => (
        <span key={c.id} title={c.text} className="px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[11px]">
          [{c.id}] {c.label}
        </span>
      ))}
    </div>
  );
};

interface ViewProps<K extends StudioKind> {
  data: StudioData[K];
  chunks: StudioChunk[];
  isAr: boolean;
  language: string;
  onAdd: (actions: AgentAction[]) => number;
}

const AddToBoard: React.FC<{ label: string; disabled?: boolean; onClick: () => void; isAr: boolean; applied: number | null }> = ({ label, disabled, onClick, isAr, applied }) => (
  <div className="flex items-center gap-2 mt-3">
    <button type="button" disabled={disabled} onClick={onClick}
      className="flex items-center gap-1.5 px-3 py-2 rounded-full bg-primary text-white text-xs font-semibold disabled:opacity-40">
      <Icon name="account_tree" className="text-sm" />
      {label}
    </button>
    {applied !== null && (
      <span className="text-xs text-on-surface/70">
        {applied > 0
          ? (isAr ? 'اتضاف على السبورة.' : 'Added to the board.')
          : (isAr ? 'مقدرتش أضيفه على السبورة دلوقتي.' : 'Could not place it on the board right now.')}
      </span>
    )}
  </div>
);

const SummaryView: React.FC<ViewProps<'summary'>> = ({ data, chunks, isAr, onAdd }) => {
  const [applied, setApplied] = useState<number | null>(null);
  return (
    <div className="space-y-3">
      <h3 className="text-base font-bold">{data.title}</h3>
      <p className="text-sm">{data.short}</p>
      {data.sections.map((s, i) => (
        <div key={i} className="rounded-xl bg-surface-variant/40 p-3">
          <div className="text-sm font-semibold">{s.heading}</div>
          <p className="text-sm mt-1">{s.text}</p>
          <CiteChips ids={s.cites} chunks={chunks} />
        </div>
      ))}
      <AddToBoard isAr={isAr} label={isAr ? 'أضف الملخص على السبورة' : 'Add summary to board'}
        applied={applied} onClick={() => setApplied(onAdd(summaryCardActions(data, isAr)))} />
    </div>
  );
};

const GuideView: React.FC<ViewProps<'guide'>> = ({ data, chunks }) => (
  <div className="space-y-3">
    <h3 className="text-base font-bold">{data.title}</h3>
    <dl className="space-y-2">
      {data.terms.map((t, i) => (
        <div key={i} className="rounded-xl bg-surface-variant/40 p-3">
          <dt className="text-sm font-semibold">{t.term}</dt>
          <dd className="text-sm mt-0.5">{t.meaning}</dd>
          <CiteChips ids={t.cites} chunks={chunks} />
        </div>
      ))}
    </dl>
    {data.questions.length > 0 && (
      <ol className="list-decimal ps-5 text-sm space-y-1">
        {data.questions.map((q, i) => <li key={i}>{q}</li>)}
      </ol>
    )}
  </div>
);

const CardsView: React.FC<ViewProps<'cards'>> = ({ data, chunks, isAr, onAdd }) => {
  const [deck, dispatch] = useReducer(deckReducer, data.cards.length, createDeck);
  const [applied, setApplied] = useState<number | null>(null);
  const index = currentCard(deck);
  const card = index >= 0 ? data.cards[index] : null;
  const done = deckIsDone(deck);
  return (
    <div className="space-y-3">
      <h3 className="text-base font-bold">{data.title}</h3>
      <div className="text-xs text-on-surface/70">
        {isAr ? `جولة ${deck.round} · عرفتها ${deck.known.length} · لسه ${deck.unknown.length}` : `Round ${deck.round} · known ${deck.known.length} · still learning ${deck.unknown.length}`}
      </div>
      {!done && card && (
        <>
          <button type="button" onClick={() => dispatch({ type: 'flip' })} aria-label={isAr ? 'اقلب الكارت' : 'Flip card'}
            className="w-full min-h-[180px] rounded-2xl border border-black/10 bg-white p-4 text-start"
            style={{ perspective: 800 }}>
            <div className="relative w-full min-h-[150px] transition-transform duration-500"
              style={{ transformStyle: 'preserve-3d', transform: deck.flipped ? 'rotateY(180deg)' : 'none' }}>
              <div className="absolute inset-0 flex flex-col justify-center" style={{ backfaceVisibility: 'hidden' }}>
                <span className="text-[11px] text-on-surface/60">{isAr ? 'السؤال' : 'Question'}</span>
                <p className="text-sm font-semibold mt-1">{card.front}</p>
              </div>
              <div className="absolute inset-0 flex flex-col justify-center" style={{ backfaceVisibility: 'hidden', transform: 'rotateY(180deg)' }}>
                <span className="text-[11px] text-on-surface/60">{isAr ? 'الإجابة' : 'Answer'}</span>
                <p className="text-sm mt-1">{card.back}</p>
                <CiteChips ids={card.cites} chunks={chunks} />
              </div>
            </div>
          </button>
          <div className="flex gap-2">
            <button type="button" onClick={() => dispatch({ type: 'unknown' })}
              className="flex-1 py-2 rounded-full bg-surface-variant text-sm font-semibold">{isAr ? 'لسه بتعلمها' : 'Still learning'}</button>
            <button type="button" onClick={() => dispatch({ type: 'know' })}
              className="flex-1 py-2 rounded-full bg-primary text-white text-sm font-semibold">{isAr ? 'عرفتها' : 'Got it'}</button>
          </div>
        </>
      )}
      {done && (
        <div className="space-y-2 text-sm">
          <p>{isAr ? `خلصت الجولة. عرفت ${deck.known.length} من ${deck.total}.` : `Round done. You knew ${deck.known.length} of ${deck.total}.`}</p>
          <div className="flex flex-wrap gap-2">
            {deck.unknown.length > 0 && (
              <button type="button" onClick={() => dispatch({ type: 'nextRound' })} className="px-3 py-2 rounded-full bg-primary text-white text-xs font-semibold">
                {isAr ? 'راجع اللي لسه' : 'Review the rest'}
              </button>
            )}
            <button type="button" onClick={() => dispatch({ type: 'reset' })} className="px-3 py-2 rounded-full bg-surface-variant text-xs font-semibold">
              {isAr ? 'ابدأ من الأول' : 'Start over'}
            </button>
          </div>
        </div>
      )}
      <AddToBoard isAr={isAr} label={isAr ? 'أضف الكروت على السبورة' : 'Add cards to board'}
        applied={applied} onClick={() => setApplied(onAdd(flashcardNoteActions(data.cards, isAr)))} />
    </div>
  );
};

const QuizView: React.FC<ViewProps<'quiz'>> = ({ data, chunks, isAr }) => {
  const total = data.questions.length;
  const [index, setIndex] = useState(0);
  const [grades, setGrades] = useState<Array<boolean | undefined>>(() => Array.from({ length: total }, () => undefined));
  const [choice, setChoice] = useState<number | null>(null);
  const [typed, setTyped] = useState('');
  const [checked, setChecked] = useState(false);
  const [finished, setFinished] = useState(false);
  const q = data.questions[index];

  const check = () => {
    if (checked) return;
    if (q.type === 'mcq' && choice === null) return;
    const response: QuizResponse = q.type === 'mcq' ? { type: 'mcq', choice: choice as number } : { type: 'short', text: typed };
    const ok = gradeAnswer(q, response);
    setGrades((g) => g.map((v, i) => (i === index ? ok : v)));
    setChecked(true);
  };
  const next = () => {
    if (index + 1 < total) {
      setIndex(index + 1);
      setChoice(null);
      setTyped('');
      setChecked(false);
    } else {
      setFinished(true);
    }
  };
  const restart = () => {
    setIndex(0);
    setGrades(Array.from({ length: total }, () => undefined));
    setChoice(null);
    setTyped('');
    setChecked(false);
    setFinished(false);
  };

  if (finished) {
    const score = scoreQuiz(total, grades);
    return (
      <div className="space-y-3 text-center">
        <div className="text-3xl font-bold">{score.percent}%</div>
        <p className="text-sm">{isAr ? `صح ${score.correct} من ${score.total}` : `${score.correct} of ${score.total} right`}</p>
        {score.wrong.length > 0 && (
          <div className="text-start space-y-2">
            <div className="text-xs font-semibold">{isAr ? 'راجع دول:' : 'Review these:'}</div>
            {score.wrong.map((i) => {
              const wq = data.questions[i];
              const answer = wq.type === 'mcq' ? wq.options[wq.answer] : wq.answer;
              return (
                <div key={i} className="rounded-xl bg-surface-variant/40 p-2 text-sm">
                  <div>{wq.question}</div>
                  <div className="text-xs mt-1">{isAr ? 'الإجابة: ' : 'Answer: '}{answer}</div>
                </div>
              );
            })}
          </div>
        )}
        <button type="button" onClick={restart} className="px-4 py-2 rounded-full bg-primary text-white text-sm font-semibold">
          {isAr ? 'اختبر نفسك تاني' : 'Try again'}
        </button>
      </div>
    );
  }

  const correct = checked && grades[index] === true;
  return (
    <div className="space-y-3">
      <div className="text-xs text-on-surface/70">{isAr ? `سؤال ${index + 1} من ${total}` : `Question ${index + 1} of ${total}`}</div>
      <p className="text-sm font-semibold">{q.question}</p>
      {q.type === 'mcq' ? (
        <div className="space-y-2">
          {q.options.map((opt, i) => {
            const isRight = checked && i === q.answer;
            const isWrongPick = checked && i === choice && i !== q.answer;
            return (
              <button key={i} type="button" disabled={checked} onClick={() => setChoice(i)}
                className={`w-full text-start px-3 py-2 rounded-xl text-sm border ${
                  isRight ? 'border-green-600 bg-green-600/10' : isWrongPick ? 'border-red-600 bg-red-600/10'
                    : choice === i ? 'border-primary bg-primary/10' : 'border-black/10'}`}>
                {opt}
              </button>
            );
          })}
        </div>
      ) : (
        <input value={typed} disabled={checked} onChange={(e) => setTyped(e.target.value)}
          placeholder={isAr ? 'اكتب إجابتك' : 'Type your answer'}
          className="w-full px-3 py-2 rounded-xl border border-black/10 bg-white text-sm" />
      )}
      {!checked ? (
        <button type="button" onClick={check} disabled={q.type === 'mcq' ? choice === null : typed.trim() === ''}
          className="px-4 py-2 rounded-full bg-primary text-white text-sm font-semibold disabled:opacity-40">
          {isAr ? 'اتأكد' : 'Check'}
        </button>
      ) : (
        <div className="space-y-2">
          <div className={`text-sm font-semibold ${correct ? 'text-green-700' : 'text-red-700'}`}>
            {correct ? (isAr ? 'صح!' : 'Right!') : (isAr ? 'لأ، مش دي.' : 'Not quite.')}
          </div>
          <p className="text-sm">{q.explanation}</p>
          <CiteChips ids={q.cites} chunks={chunks} />
          <button type="button" onClick={next} className="px-4 py-2 rounded-full bg-primary text-white text-sm font-semibold">
            {index + 1 < total ? (isAr ? 'السؤال اللي بعده' : 'Next question') : (isAr ? 'شوف النتيجة' : 'See score')}
          </button>
        </div>
      )}
    </div>
  );
};

/** Plays one audio line through an ordinary audio element. Speech comes only from the server route. */
function elementPlayer(url: string): AudioPlayer {
  const el = new Audio(url);
  let ended: (() => void) | null = null;
  el.onended = () => ended?.();
  return {
    play: () => el.play(),
    pause: () => el.pause(),
    setRate: (rate: number) => { el.playbackRate = rate; },
    onEnded: (cb: () => void) => { ended = cb; },
    release: () => { el.onended = null; el.removeAttribute('src'); el.load(); },
  };
}

const AudioView: React.FC<ViewProps<'audio'>> = ({ data, isAr, language }) => {
  const queueRef = useRef<StudioAudioQueue | null>(null);
  const [snap, setSnap] = useState<AudioSnapshot | null>(null);

  useEffect(() => {
    const queue = new StudioAudioQueue(data.lines, {
      synthesize: synthesizeStudioLine,
      createPlayer: elementPlayer,
      revoke: (url) => URL.revokeObjectURL(url),
    }, language);
    queueRef.current = queue;
    const unsubscribe = queue.subscribe(setSnap);
    setSnap(queue.snapshot());
    return () => {
      unsubscribe();
      queue.dispose();
      queueRef.current = null;
    };
  }, [data, language]);

  const queue = queueRef.current;
  if (!snap || !queue) return null;
  const currentLine = snap.lines[snap.current];
  const nextRate = AUDIO_RATES[(AUDIO_RATES.indexOf(snap.rate as typeof AUDIO_RATES[number]) + 1) % AUDIO_RATES.length];
  const voiceBroken = currentLine?.status === 'error';

  let status = isAr ? 'جاهز' : 'Ready';
  if (snap.done) status = isAr ? 'خلصت' : 'Finished';
  else if (voiceBroken) status = isAr ? 'السطر ده مش بيتحمّل. جرّب تاني.' : 'This line did not load. Try again.';
  else if (snap.lines.some((l) => l.status === 'loading')) status = isAr ? 'بنجهّز الصوت...' : 'Preparing voice...';
  else if (snap.playing) status = isAr ? 'بيتشغّل' : 'Playing';

  return (
    <div className="space-y-3">
      <h3 className="text-base font-bold">{data.title}</h3>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => (snap.playing ? queue.pause() : queue.play())}
          className="px-4 py-2 rounded-full bg-primary text-white text-sm font-semibold">
          {snap.playing ? (isAr ? 'وقف' : 'Pause') : (isAr ? 'شغّل' : 'Play')}
        </button>
        <button type="button" onClick={() => queue.skip(-1)} disabled={snap.current === 0}
          className="px-3 py-2 rounded-full bg-surface-variant text-xs font-semibold disabled:opacity-40">{isAr ? 'السطر اللي قبله' : 'Previous'}</button>
        <button type="button" onClick={() => queue.skip(1)} disabled={snap.current >= snap.lines.length - 1}
          className="px-3 py-2 rounded-full bg-surface-variant text-xs font-semibold disabled:opacity-40">{isAr ? 'السطر اللي بعده' : 'Next'}</button>
        <button type="button" onClick={() => queue.setRate(nextRate)}
          className="px-3 py-2 rounded-full bg-surface-variant text-xs font-semibold">{`${snap.rate}x`}</button>
      </div>
      <div className="text-xs text-on-surface/70" role="status">{status}</div>
      <ol className="space-y-2">
        {snap.lines.map((line, i) => (
          <li key={i} className={`rounded-xl p-2 text-sm ${i === snap.current ? 'bg-primary/15' : 'bg-surface-variant/30'}`}>
            <span className="text-[11px] font-semibold me-2">
              {line.speaker === 'teacher' ? (isAr ? 'المعلم' : 'Teacher') : (isAr ? 'الطالب' : 'Student')}
            </span>
            {line.text}
            {line.status === 'error' && (
              <button type="button" onClick={() => queue.retry(i)} className="ms-2 text-xs text-primary font-semibold">
                {isAr ? 'جرّب السطر ده تاني' : 'Retry line'}
              </button>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
};

const MindMapView: React.FC<ViewProps<'mindmap'>> = ({ data, isAr, onAdd }) => {
  const [applied, setApplied] = useState<number | null>(null);
  return (
    <div className="space-y-3">
      <div className="text-base font-bold">{data.center}</div>
      <ul className="space-y-2">
        {data.branches.map((b, i) => (
          <li key={i} className="rounded-xl bg-surface-variant/40 p-2 text-sm">
            <div className="font-semibold">{b.label}</div>
            {b.children && b.children.length > 0 && (
              <ul className="ps-4 list-disc text-xs mt-1">{b.children.map((c, j) => <li key={j}>{c}</li>)}</ul>
            )}
          </li>
        ))}
      </ul>
      <AddToBoard isAr={isAr} label={isAr ? 'أضف الخريطة على السبورة' : 'Add mind map to board'}
        applied={applied} onClick={() => setApplied(onAdd(mindMapActions(data)))} />
    </div>
  );
};

interface Slot { key: string; status: Result['status']; data?: StudioData[StudioKind]; reason?: StudioFailure }

const StudioSheet: React.FC<StudioSheetProps> = ({ language, docs, getBoardText, onAddActions, onClose }) => {
  const isAr = language.toLowerCase().startsWith('ar');
  const [tab, setTab] = useState<StudioKind>('summary');
  const [selected, setSelected] = useState<string[] | undefined>(undefined);
  const [useBoard, setUseBoard] = useState(false);
  const [notes, setNotes] = useState('');
  const [results, setResults] = useState<Partial<Record<StudioKind, Result>>>({});
  const controllers = useRef(new Map<StudioKind, AbortController>());

  const boardText = useMemo(() => (useBoard ? getBoardText() : undefined), [useBoard, getBoardText]);
  const chunks = useMemo(() => buildStudioChunks({
    docs, selectedDocIds: selected, includeBoard: useBoard, boardText, notes, isAr,
  }), [docs, selected, useBoard, boardText, notes, isAr]);
  const sourcesKey = useMemo(() => sourceHash(chunks), [chunks]);

  useEffect(() => {
    const live = controllers.current;
    return () => { live.forEach((c) => c.abort()); live.clear(); };
  }, []);

  const slotFor = (kind: StudioKind): Slot | undefined => {
    const r = results[kind];
    if (!r || r.key !== `${kind}:${sourcesKey}:${language}`) return undefined;
    return { key: r.key, status: r.status, data: r.data, reason: r.reason };
  };

  const run = useCallback((kind: StudioKind) => {
    const key = `${kind}:${sourcesKey}:${language}`;
    const cacheKey = studioCacheKey(kind, language, chunks);
    const cached = readStudioCache(kind, cacheKey);
    if (cached) {
      setResults((r) => ({ ...r, [kind]: { key, status: 'ready', data: cached } }));
      return;
    }
    controllers.current.get(kind)?.abort();
    const controller = new AbortController();
    controllers.current.set(kind, controller);
    setResults((r) => ({ ...r, [kind]: { key, status: 'loading' } }));
    generateStudio(kind, { chunks, language, signal: controller.signal }).then((res) => {
      if (controller.signal.aborted) return;
      controllers.current.delete(kind);
      if (res.ok) {
        writeStudioCache(cacheKey, res.data);
        setResults((r) => ({ ...r, [kind]: { key, status: 'ready', data: res.data } }));
      } else {
        const reason: StudioFailure = 'reason' in res ? res.reason : 'unreachable';
        setResults((r) => ({ ...r, [kind]: { key, status: 'error', reason } }));
      }
    });
  }, [chunks, language, sourcesKey]);

  const cancel = (kind: StudioKind) => {
    controllers.current.get(kind)?.abort();
    controllers.current.delete(kind);
    setResults((r) => ({ ...r, [kind]: undefined }));
  };

  const toggleDoc = (id: string) => {
    const current = selected ?? docs.map((d) => d.id);
    setSelected(current.includes(id) ? current.filter((x) => x !== id) : [...current, id]);
  };

  const slot = slotFor(tab);
  const tabLabel = (t: typeof TABS[number]) => (isAr ? t.ar : t.en);
  const sourcesReady = chunks.length > 0;

  let body: React.ReactNode;
  if (!sourcesReady) {
    body = (
      <div className="rounded-xl bg-surface-variant/40 p-4 text-sm">{isAr ? FAIL_TEXT.empty.ar : FAIL_TEXT.empty.en}</div>
    );
  } else if (!slot) {
    body = (
      <div className="flex flex-col items-start gap-2 py-2">
        <p className="text-sm">{isAr ? 'جاهز نعمل ' : 'Ready to make the '}{tabLabel(TABS.find((t) => t.kind === tab)!)}{isAr ? ' من المصادر دي.' : ' from these sources.'}</p>
        <button type="button" onClick={() => run(tab)} className="px-4 py-2 rounded-full bg-primary text-white text-sm font-semibold">
          {isAr ? 'اعمله' : 'Make it'}
        </button>
      </div>
    );
  } else if (slot.status === 'loading') {
    body = (
      <div className="flex items-center gap-3 py-4 text-sm" role="status">
        <span className="animate-spin inline-block w-4 h-4 border-2 border-primary border-t-transparent rounded-full" />
        <span>{isAr ? 'بنعمله...' : 'Making it...'}</span>
        <button type="button" onClick={() => cancel(tab)} className="ms-auto text-xs font-semibold text-primary">{isAr ? 'الغي' : 'Cancel'}</button>
      </div>
    );
  } else if (slot.status === 'error') {
    body = (
      <div className="space-y-2 py-2">
        <p className="text-sm">{isAr ? FAIL_TEXT[slot.reason ?? 'unreachable'].ar : FAIL_TEXT[slot.reason ?? 'unreachable'].en}</p>
        <button type="button" onClick={() => run(tab)} className="px-4 py-2 rounded-full bg-primary text-white text-sm font-semibold">
          {isAr ? 'جرّب تاني' : 'Try again'}
        </button>
      </div>
    );
  } else {
    const common = { chunks, isAr, language, onAdd: onAddActions };
    const data = slot.data;
    body = (
      <div key={`${tab}:${sourcesKey}`}>
        {tab === 'summary' && data && <SummaryView {...common} data={data as StudioData['summary']} />}
        {tab === 'quiz' && data && <QuizView {...common} data={data as StudioData['quiz']} />}
        {tab === 'cards' && data && <CardsView {...common} data={data as StudioData['cards']} />}
        {tab === 'audio' && data && <AudioView {...common} data={data as StudioData['audio']} />}
        {tab === 'guide' && data && <GuideView {...common} data={data as StudioData['guide']} />}
        {tab === 'mindmap' && data && <MindMapView {...common} data={data as StudioData['mindmap']} />}
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[210] flex items-end justify-center bg-black/30 animate-fade-in" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={isAr ? 'الاستوديو' : 'Studio'} dir={isAr ? 'rtl' : 'ltr'}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl mx-auto bg-white text-on-surface rounded-t-[28px] shadow-2xl flex flex-col max-h-[88vh]">
        <div className="flex items-center gap-2 px-5 pt-4 pb-2">
          <Icon name="menu_book" className="text-xl" />
          <h2 className="text-base font-bold flex-1">{isAr ? 'الاستوديو' : 'Studio'}</h2>
          <button type="button" onClick={onClose} aria-label={isAr ? 'اقفل' : 'Close'} className="p-1 rounded-full hover:bg-surface-variant">
            <Icon name="close" className="text-lg" />
          </button>
        </div>

        <div className="px-5 space-y-2 pb-2 border-b border-black/10">
          <div className="text-xs font-semibold">{isAr ? 'المصادر' : 'Sources'}</div>
          <div className="flex flex-wrap gap-1.5">
            {docs.map((d) => {
              const on = (selected ?? docs.map((x) => x.id)).includes(d.id);
              return (
                <button key={d.id} type="button" onClick={() => toggleDoc(d.id)} aria-pressed={on}
                  className={`px-2.5 py-1 rounded-full text-xs ${on ? 'bg-primary text-white' : 'bg-surface-variant text-on-surface/70'}`}>
                  {d.name}
                </button>
              );
            })}
            <button type="button" onClick={() => setUseBoard((v) => !v)} aria-pressed={useBoard}
              className={`px-2.5 py-1 rounded-full text-xs ${useBoard ? 'bg-primary text-white' : 'bg-surface-variant text-on-surface/70'}`}>
              {isAr ? 'السبورة' : 'Board'}
            </button>
          </div>
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2}
            placeholder={isAr ? 'أو الصق ملاحظاتك هنا' : 'Or paste your notes here'}
            className="w-full px-3 py-2 rounded-xl border border-black/10 bg-white text-sm" />
          <div className="text-[11px] text-on-surface/60">
            {sourcesReady
              ? (isAr ? `${chunks.length} جزء جاهز من المصادر` : `${chunks.length} parts ready from the sources`)
              : (isAr ? 'مفيش مصادر لسه' : 'No sources yet')}
          </div>
        </div>

        <div role="tablist" className="flex gap-1.5 px-5 py-2 overflow-x-auto scroll-thin">
          {TABS.map((t) => (
            <button key={t.kind} type="button" role="tab" aria-selected={tab === t.kind} onClick={() => setTab(t.kind)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap ${
                tab === t.kind ? 'bg-primary text-white' : 'bg-surface-variant/60 text-on-surface/70'}`}>
              <Icon name={t.icon} className="text-sm" />
              {tabLabel(t)}
            </button>
          ))}
        </div>

        <div className="px-5 pb-5 pt-2 overflow-y-auto scroll-thin">{body}</div>
      </div>
    </div>
  );
};

export default StudioSheet;
