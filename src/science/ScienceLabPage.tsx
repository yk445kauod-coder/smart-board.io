import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { GLViewer } from '3dmol';
import { CATEGORY_COLOR, CATEGORY_LABEL as PERIODIC_LABEL, ELEMENTS as PERIODIC_ELEMENTS } from '../../data/periodic';
import { useWorkspace } from '../app/workspace';
import { ErrorNote } from '../app/components/Shell';

const ELEMENTS = PERIODIC_ELEMENTS.map((element) => ({
  number: element.n,
  symbol: element.sym,
  name: element.ar,
  category: element.cat,
  row: element.r,
  col: element.c,
  mass: element.mass,
}));
type ElementInfo = (typeof ELEMENTS)[number];
const CATEGORY_LABEL: Record<string, string> = Object.fromEntries(
  Object.entries(PERIODIC_LABEL).map(([key, value]) => [key, value.ar]),
);

interface Molecule {
  id: string;
  label: string;
  formula: string;
  xyz: string;
}

const MOLECULES: Molecule[] = [
  {
    id: 'water',
    label: 'الماء',
    formula: 'H₂O',
    xyz: `3
water
O 0.0000 0.0000 0.1173
H 0.0000 0.7572 -0.4692
H 0.0000 -0.7572 -0.4692`,
  },
  {
    id: 'methane',
    label: 'الميثان',
    formula: 'CH₄',
    xyz: `5
methane
C 0.0000 0.0000 0.0000
H 0.6291 0.6291 0.6291
H -0.6291 -0.6291 0.6291
H -0.6291 0.6291 -0.6291
H 0.6291 -0.6291 -0.6291`,
  },
  {
    id: 'co2',
    label: 'ثاني أكسيد الكربون',
    formula: 'CO₂',
    xyz: `3
carbon dioxide
C 0.0000 0.0000 0.0000
O 0.0000 0.0000 1.1600
O 0.0000 0.0000 -1.1600`,
  },
  {
    id: 'ammonia',
    label: 'الأمونيا',
    formula: 'NH₃',
    xyz: `4
ammonia
N 0.0000 0.0000 0.1173
H 0.0000 0.9377 -0.2739
H 0.8121 -0.4689 -0.2739
H -0.8121 -0.4689 -0.2739`,
  },
];

export function ScienceLabPage() {
  const { features } = useWorkspace();
  const [params, setParams] = useSearchParams();
  const requested = Number(params.get('element') ?? 0);
  const [selected, setSelected] = useState<ElementInfo | null>(
    ELEMENTS.find((element) => element.number === requested) ?? ELEMENTS[7]!,
  );
  const [molecule, setMolecule] = useState<Molecule>(MOLECULES[0]!);
  const viewerHost = useRef<HTMLDivElement | null>(null);
  const [viewerError, setViewerError] = useState<string | null>(null);
  const [viewerReady, setViewerReady] = useState(false);

  const viewerRef = useRef<GLViewer | null>(null);

  useEffect(() => {
    const el = viewerHost.current;
    if (!el) return;
    let cancelled = false;
    setViewerError(null);
    void import('3dmol').then(($3Dmol) => {
      if (cancelled || !viewerHost.current) return;
      viewerRef.current = $3Dmol.createViewer(viewerHost.current, { backgroundColor: 'white' });
      setViewerReady(true);
    }).catch((reason: unknown) => {
      if (!cancelled) setViewerError(reason instanceof Error ? reason.message : 'تعذّر تحميل عارض الجزيئات');
    });
    return () => {
      cancelled = true;
      viewerRef.current?.clear();
      viewerRef.current = null;
      el.replaceChildren();
    };
  }, []);

  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer || !viewerReady) return;
    viewer.removeAllModels();
    viewer.addModel(molecule.xyz, 'xyz');
    viewer.setStyle({}, { stick: { radius: 0.16 }, sphere: { scale: 0.28 } });
    viewer.zoomTo();
    viewer.render();
  }, [molecule, viewerReady]);

  const choose = (element: ElementInfo) => {
    setSelected(element);
    params.set('element', String(element.number));
    setParams(params, { replace: true });
  };

  if (features.science_lab === false) return <ErrorNote>Science Lab موقوف من إدارة المنصة.</ErrorNote>;

  return (
    <div className="flex flex-col gap-5" data-testid="science-lab">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Science Lab</h1>
        <p className="mt-1 text-sm leading-7 text-slate-500">
          جدول دوري تفاعلي وعارض جزيئات ثلاثي الأبعاد داخل المتصفح. لا مفاتيح ولا خدمات مدفوعة.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.35fr_.65fr]">
        <section className="overflow-x-auto rounded-2xl border border-slate-200 bg-white p-3" dir="ltr">
          <div className="grid min-w-[720px] grid-cols-[repeat(18,minmax(0,1fr))] grid-rows-[repeat(10,minmax(0,1fr))] gap-1" aria-label="الجدول الدوري">
            {ELEMENTS.map((element) => (
              <button
                key={element.number}
                type="button"
                data-element={element.symbol}
                style={{ gridRow: element.row, gridColumn: element.col }}
                onClick={() => choose(element)}
                aria-label={`${element.name} ${element.symbol}`}
                aria-pressed={selected?.number === element.number}
                className={`min-h-12 rounded-md p-1 text-center transition hover:ring-2 hover:ring-slate-400 ${CATEGORY_COLOR[element.category] ?? 'bg-slate-100'} ${selected?.number === element.number ? 'ring-2 ring-slate-900' : ''}`}
              >
                <span className="block text-[9px] leading-none opacity-60">{element.number}</span>
                <span className="block text-sm font-bold leading-tight" dir="ltr">{element.symbol}</span>
                <span className="block truncate text-[8px] leading-tight">{element.name}</span>
              </button>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap gap-2 text-[10px] text-slate-500" dir="rtl">
            {Object.entries(CATEGORY_LABEL).map(([key, label]) => (
              <span key={key} className={`rounded-full px-2 py-0.5 ${CATEGORY_COLOR[key as keyof typeof CATEGORY_COLOR] ?? 'bg-slate-100'}`}>{label}</span>
            ))}
          </div>
        </section>

        <div className="flex flex-col gap-4">
          <section className="rounded-2xl border border-slate-200 bg-white p-4" data-testid="element-card">
            {selected ? (
              <>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs text-slate-500">العنصر {selected.number}</p>
                    <h2 className="text-xl font-bold text-slate-900">{selected.name}</h2>
                  </div>
                  <span className={`rounded-xl px-3 py-2 text-2xl font-black ${CATEGORY_COLOR[selected.category]}`} dir="ltr">{selected.symbol}</span>
                </div>
                <p className="mt-2 text-sm text-slate-600">{CATEGORY_LABEL[selected.category] ?? selected.category}</p>
              </>
            ) : <p className="text-sm text-slate-500">اختر عنصراً من الجدول.</p>}
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-4">
            <h2 className="font-semibold text-slate-900">عارض الجزيئات</h2>
            <div className="mt-2 flex flex-wrap gap-2">
              {MOLECULES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setMolecule(item)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${molecule.id === item.id ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600'}`}
                >
                  {item.label} <span dir="ltr">{item.formula}</span>
                </button>
              ))}
            </div>
            <div className="relative mt-3 h-64 overflow-hidden rounded-xl border border-slate-100 bg-white" aria-label="عارض الجزيئات ثلاثي الأبعاد">
              <div ref={viewerHost} className="h-full w-full" />
              {!viewerReady && !viewerError && <div className="absolute inset-0 grid place-items-center text-xs text-slate-400">جارٍ تحميل العارض…</div>}
              {viewerError && <div className="absolute inset-0 grid place-items-center p-4 text-center text-xs text-amber-700">تعذّر تشغيل WebGL ({viewerError}). الجدول الدوري يعمل.</div>}
            </div>
            <p className="mt-2 text-[11px] text-slate-400">اسحب للتدوير، ومرّر للتكبير.</p>
          </section>
        </div>
      </div>

      <p className="text-[11px] leading-6 text-slate-400">
        3Dmol.js رخصة BSD-3-Clause. بيانات العناصر حقائق علمية عامة. لا نضمّن محاكاة PhET
        حتى تُراجع شروط الاستخدام التجاري؛ الصفحة قابلة للتوسعة خلف feature flag.
      </p>
    </div>
  );
}
