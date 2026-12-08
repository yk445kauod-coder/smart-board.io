import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  BookOpen,
  Building2,
  Check,
  CreditCard,
  GraduationCap,
  LayoutGrid,
  PenLine,
  Play,
  ShieldCheck,
  Sparkles,
  UsersRound,
  WifiOff,
  type LucideIcon,
} from 'lucide-react';
import { PUBLIC_PLANS, egp } from '../../../shared/billing/public-plans';

const productLinks = [
  { href: '#product', label: 'المنتج' },
  { href: '#workflow', label: 'كيف يعمل' },
  { href: '#roles', label: 'لمن' },
  { href: '#pricing', label: 'الأسعار' },
];

const capabilities: Array<{ title: string; body: string; points: string[]; icon: LucideIcon }> = [
  {
    title: 'سبورة تفهم الدرس',
    icon: LayoutGrid,
    body: 'قلم وكتابة وأشكال وملاحظات لاصقة، مع تراجع وإعادة وحفظ تلقائي. كل تغيير يمر عبر أمر واحد، فيبقى التراجع والحفظ والمزامنة متسقين.',
    points: ['قلم وهايلايتر وممحاة', 'أشكال ونصوص وملاحظات', 'تراجع وإعادة وحفظ تلقائي'],
  },
  {
    title: 'وكيل يرتّب الفكرة',
    icon: Sparkles,
    body: 'اكتب الموضوع والمدة والصف، فيبني الوكيل خطوات الدرس ويرسم على اللوحة. يمكنك مقاطعته، تعديل ما رسمه، أو البدء من سبورة موجودة.',
    points: ['خطوات مرتّبة على 1600×900', 'رسم وأسهم وتسميات', 'تعديل وإكمال من حالة السبورة'],
  },
  {
    title: 'مساحة عمل لا سبورة فقط',
    icon: Building2,
    body: 'مشاريع، مكتبة قوالب، ملفات PDF، وقاعدة معرفة. حسابك يعرف مؤسستك ودورك، والبيانات معزولة بين المؤسسات.',
    points: ['مشاريع وسبورات متعددة', 'مكتبة وملفات ومعرفة', 'أدوار وعزل للمؤسسات'],
  },
];

const roles: Array<{ title: string; body: string; icon: LucideIcon }> = [
  { title: 'مدرّس مستقل', body: 'حضّر سبورة الدرس قبل الحصة، أو ارسم مباشرة أمام الطلاب.', icon: PenLine },
  { title: 'سنتر أو مدرسة', body: 'مساحة مشتركة للمدرسين، مع فصل بيانات كل مؤسسة.', icon: Building2 },
  { title: 'حساب مشترك', body: 'مدرسان أو أكثر في مساحة واحدة، بدعوات وأدوار بدل مشاركة كلمة المرور. يتطلب خطة بمقعدين.', icon: UsersRound },
  { title: 'طالب', body: 'راجع سبورة الدرس والملاحظات من أي جهاز، بنفس الترتيب.', icon: GraduationCap },
];

const workflow: Array<{ step: string; title: string; body: string; icon: LucideIcon }> = [
  { step: '01', title: 'اكتب الموضوع', body: 'موضوع الدرس، الصف، والمدة. أو ارفع ملف PDF وابدأ منه.', icon: PenLine },
  { step: '02', title: 'راجع الخطة', body: 'الوكيل يقترح خطوات ورسماً لكل خطوة. أوقفه أو عدّل قبل العرض.', icon: Sparkles },
  { step: '03', title: 'اشرح على السبورة', body: 'شغّل الشرح خطوة بخطوة، واكتب فوقه أو عدّل ما رسمه الوكيل.', icon: Play },
];

const faqs = [
  { q: 'هل أحتاج بطاقة بنكية؟', a: 'لا. الخطة المجانية لا تطلب بطاقة. الميزات التي تعتمد على مزود خارجي قد تتوقف عند نفاد الحصة المجانية، لكن السبورة والحفظ يبقيان يعملان.' },
  { q: 'هل يعمل بدون إنترنت؟', a: 'السبورة السريعة والحفظ المحلي يعملان دون اتصال. المزامنة والوكيل والبحث يحتاجان اتصالاً.' },
  { q: 'هل بيانات المدرسة معزولة؟', a: 'نعم. كل استعلام يمر بطبقة تفرض معرّف المؤسسة، مع سياسات عزل في قاعدة البيانات واختبارات عزل.' },
  { q: 'ما مصادر الشرح؟', a: 'الوكيل يستخدم مزودي استدلال مجانيين، والبحث يعرض مصادره عند توفره. راجع المحتوى قبل عرضه على الطلاب؛ مخرجات النماذج قد تخطئ.' },
];


function BoardMockup() {
  return (
    <div className="float-slow relative mx-auto w-full max-w-[560px]">
      <div className="absolute -inset-6 -z-10 rounded-[2.5rem] bg-cyan-400/10 blur-2xl" />
      <div className="overflow-hidden rounded-[1.75rem] border border-white/15 bg-[#0a1428] shadow-2xl shadow-black/40">
        <div className="flex items-center gap-2 border-b border-white/10 px-4 py-3">
          <span className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#febc2e]" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#28c840]" />
          <span className="mr-auto text-[11px] text-slate-400">دورة الماء · الصف الخامس</span>
          <span className="rounded-full border border-cyan-300/30 bg-cyan-300/10 px-2 py-0.5 text-[10px] text-cyan-200">Agent</span>
        </div>
        <div className="relative aspect-[16/9] bg-[#fbfaf6] p-4 text-slate-800">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_1px_1px,rgba(15,23,42,.10)_1px,transparent_1.2px)] [background-size:20px_20px]" />
          <div className="relative flex h-full flex-col">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-[#0b2a4a]">دورة الماء في الطبيعة</h3>
              <span className="rounded-md bg-[#0b2a4a] px-2 py-1 text-[9px] font-bold text-white">الخطوة 2 / 5</span>
            </div>
            <div className="mt-3 grid flex-1 grid-cols-[1.2fr_.8fr] gap-3">
              <div className="relative rounded-xl border border-slate-200 bg-white/70">
                <svg viewBox="0 0 260 150" className="h-full w-full" aria-hidden="true">
                  <circle cx="45" cy="34" r="16" fill="#f6c453" />
                  <path d="M18 116 Q65 96 112 116 T206 112 L206 138 L18 138 Z" fill="#bfe4f4" />
                  <path d="M58 86 Q64 58 92 60 Q98 38 124 44 Q150 36 154 60 Q178 60 174 84 Z" fill="#dbeafe" stroke="#93c5fd" />
                  <path d="M88 88 L82 106" stroke="#2563eb" strokeWidth="2.5" strokeLinecap="round" />
                  <path d="M108 88 L102 106" stroke="#2563eb" strokeWidth="2.5" strokeLinecap="round" />
                  <path d="M128 88 L122 106" stroke="#2563eb" strokeWidth="2.5" strokeLinecap="round" />
                  <path d="M148 80 Q170 54 194 62" fill="none" stroke="#0f766e" strokeWidth="2.5" strokeLinecap="round" markerEnd="url(#arrow)" />
                  <defs>
                    <marker id="arrow" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
                      <path d="M0 0 L6 3 L0 6 Z" fill="#0f766e" />
                    </marker>
                  </defs>
                  <text x="24" y="34" fontSize="10" fill="#64748b">التبخر</text>
                  <text x="94" y="32" fontSize="10" fill="#64748b">التكاثف</text>
                  <text x="168" y="54" fontSize="10" fill="#64748b">الهطول</text>
                </svg>
              </div>
              <div className="flex flex-col gap-2">
                <div className="rounded-lg bg-amber-100 p-2 text-[10px] leading-5 text-amber-900">الشمس تسخّن الماء ← بخار</div>
                <div className="rounded-lg bg-emerald-50 p-2 text-[10px] leading-5 text-emerald-900">البخار يبرد ← قطرات</div>
                <div className="rounded-lg bg-cyan-50 p-2 text-[10px] leading-5 text-cyan-900">القطرات تسقط ← مطر</div>
              </div>
            </div>
            <div className="mt-2 flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2 py-1.5">
              <span className="pulse-ring h-4 w-4 rounded-full bg-emerald-500" />
              <span className="text-[10px] text-slate-500">يشرح: «البخار يتصاعد، ثم يبرد ويصبح سحباً…»</span>
              <span className="mr-auto text-[9px] text-slate-500">00:42</span>
            </div>
          </div>
        </div>
      </div>
      <div className="absolute -bottom-5 right-4 rounded-xl border border-white/15 bg-[#0d1b33] px-3 py-2 text-[11px] text-slate-300 shadow-xl">
        <span className="mr-1 inline-block h-2 w-2 rounded-full bg-emerald-400" /> حفظ تلقائي · محلي
      </div>
    </div>
  );
}

const DEMO_SCENES = [
  {
    id: 'lesson',
    kicker: 'درس كامل',
    title: 'الوكيل يبني السبورة أمامك',
    body: 'عنوان، أهداف، رسم للمفهوم، أمثلة، تدريب، وملخص. كل خطوة تُرسم على 1600×900 وتظهر أمام الطالب.',
    image: '/demo/lesson.png',
  },
  {
    id: 'agent',
    kicker: 'تحكم كامل',
    title: 'عدّل، أكمل، أو اسأل',
    body: 'أوقف الوكيل في أي لحظة، اكتب فوق ما رسمه، أو اطلب تعديلاً. كل تغيير يمر بأمر واحد، فيبقى التراجع والحفظ متسقين.',
    image: '/demo/agent.png',
  },
  {
    id: 'visuals',
    kicker: 'وسائل بصرية',
    title: 'مخططات ومعادلات ومحاكاة',
    body: 'Mermaid وLaTeX وPDF ومحاكاة p5/Matter داخل السبورة. الوكيل يختار الوسيلة المناسبة للدرس، لا بطاقات نصية فقط.',
    image: '/demo/mermaid.png',
  },
  {
    id: 'live',
    kicker: 'فصل مباشر',
    title: 'رابط مشاهدة، يد مرفوعة، وسؤال',
    body: 'شارك رابط الدرس للطلاب. العرض للقراءة فقط، والطالب يرفع يده أو يرسل سؤالاً كتابياً أو صوتياً للمدرس الحقيقي.',
    image: '/demo/simulation.png',
  },
] as const;

function DemoTheater() {
  const [scene, setScene] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const current = DEMO_SCENES[scene]!;

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      setProgress((value) => {
        if (value >= 100) {
          setScene((currentScene) => (currentScene + 1) % DEMO_SCENES.length);
          return 0;
        }
        return value + 1.25;
      });
    }, 100);
    return () => window.clearInterval(id);
  }, [playing, scene]);

  const go = (index: number) => {
    setScene(index);
    setProgress(0);
  };

  return (
    <section id="demo" className="relative overflow-hidden border-y border-white/10 bg-[#050915] py-16 md:py-24">
      <div className="pointer-events-none absolute -left-24 top-10 h-72 w-72 rounded-full bg-cyan-400/10 blur-3xl" />
      <div className="pointer-events-none absolute -right-20 bottom-0 h-80 w-80 rounded-full bg-emerald-400/10 blur-3xl" />
      <div className="relative mx-auto max-w-6xl px-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <p className="text-xs font-bold tracking-[0.2em] text-cyan-300">شاهد المنتج</p>
            <h2 className="mt-3 text-3xl font-black leading-tight text-white sm:text-4xl">مشاهد حقيقية من السبورة.</h2>
            <p className="mt-3 text-sm leading-8 text-slate-400">أربع لقطات من المنتج الفعلي: درس، وكيل، وسائل بصرية، وفصل مباشر. شغّل العرض أو تنقّل بين المشاهد.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setPlaying((value) => !value)} className="rounded-xl bg-cyan-300 px-5 py-2.5 text-sm font-bold text-[#061224] hover:bg-cyan-200">
              {playing ? 'إيقاف العرض' : 'شغّل العرض'}
            </button>
          </div>
        </div>

        <div className="mt-8 grid gap-5 lg:grid-cols-[1fr_1.15fr]">
          <div className="flex flex-col gap-2">
            {DEMO_SCENES.map((item, index) => (
              <button key={item.id} type="button" onClick={() => go(index)} className={`group rounded-2xl border p-4 text-right transition ${index === scene ? 'border-cyan-300/50 bg-cyan-300/[0.08]' : 'border-white/10 bg-white/[0.02] hover:border-white/20 hover:bg-white/[0.04]'}`} aria-pressed={index === scene}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold tracking-[0.16em] text-cyan-300">{item.kicker}</span>
                  <span className="text-[10px] text-slate-500">0{index + 1}</span>
                </div>
                <h3 className="mt-1.5 text-sm font-bold text-white">{item.title}</h3>
                <p className="mt-1 text-[11px] leading-6 text-slate-400">{item.body}</p>
                <span className="mt-3 block h-1 overflow-hidden rounded-full bg-white/10">
                  <span className="block h-full rounded-full bg-cyan-300 transition-[width] duration-100" style={{ width: `${index === scene ? progress : 0}%` }} />
                </span>
              </button>
            ))}
          </div>

          <div className="relative overflow-hidden rounded-3xl border border-white/15 bg-[#0a1226] p-2 shadow-2xl shadow-black/50">
            <div className="flex items-center gap-2 px-2 py-2">
              <span className="h-2 w-2 rounded-full bg-rose-400" />
              <span className="h-2 w-2 rounded-full bg-amber-300" />
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              <span className="mr-auto text-[10px] text-slate-500">TAB · {current.kicker}</span>
              <span className="rounded-full border border-emerald-300/30 bg-emerald-300/10 px-2 py-0.5 text-[9px] text-emerald-200">LIVE DEMO</span>
            </div>
            <div className="relative aspect-[16/10] overflow-hidden rounded-2xl bg-slate-900">
              <img key={current.id} src={current.image} alt={`لقطة من المنتج: ${current.title}`} className="demo-scene h-full w-full object-cover object-top" loading="lazy" />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/95 via-slate-950/55 to-transparent p-4 pt-16">
                <p className="text-xs font-bold text-cyan-200">{current.kicker}</p>
                <p className="mt-1 text-sm font-semibold leading-6 text-white">{current.title}</p>
              </div>
              <div className="absolute left-3 top-3 flex items-center gap-2 rounded-full bg-slate-950/70 px-2.5 py-1 text-[10px] text-white backdrop-blur">
                <span className={`h-1.5 w-1.5 rounded-full ${playing ? 'animate-pulse bg-emerald-400' : 'bg-slate-400'}`} />
                {playing ? 'يعرض الآن' : 'جاهز'}
              </div>
            </div>
            <div className="flex items-center justify-between gap-2 px-2 py-2 text-[10px] text-slate-500">
              <span>{scene + 1} / {DEMO_SCENES.length}</span>
              <span>{playing ? 'العرض التلقائي كل 8 ثوانٍ' : 'اضغط شغّل العرض'}</span>
              <button type="button" onClick={() => go((scene + 1) % DEMO_SCENES.length)} className="rounded-lg px-2 py-1 text-cyan-300 hover:bg-white/10">التالي ←</button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function LandingPage() {
  return (
    <div className="min-h-dvh bg-[#080d1e] text-slate-100">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#080d1e]/85 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-4 px-5 py-3">
          <Link to="/" className="flex items-center gap-2.5" aria-label="TAB">
            <img src="/smartboard-logo.png" alt="" className="h-9 w-9 rounded-xl object-cover" />
            <span className="leading-tight">
              <span className="block text-sm font-black tracking-tight text-white">TAB <span className="text-cyan-300">The AI Board</span></span>
              <span className="block text-[10px] text-slate-500">سبورة الفصل الذكية</span>
            </span>
          </Link>
          <nav className="mr-auto hidden items-center gap-6 text-sm text-slate-300 md:flex" aria-label="التنقل">
            {productLinks.map((item) => (
              <a key={item.href} href={item.href} className="transition hover:text-white">{item.label}</a>
            ))}
          </nav>
          <div className="mr-auto flex items-center gap-2 md:mr-0">
            <Link to="/login" className="rounded-lg px-3 py-2 text-sm text-slate-300 transition hover:bg-white/10 hover:text-white">دخول</Link>
            <Link to="/signup" className="rounded-lg bg-cyan-300 px-3.5 py-2 text-sm font-bold text-[#061224] transition hover:bg-cyan-200">ابدأ مجاناً</Link>
          </div>
        </div>
      </header>

      <main className="overflow-x-hidden">
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 pb-16 pt-12 md:grid-cols-[1.05fr_.95fr] md:pb-24 md:pt-20">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-cyan-300/25 bg-cyan-300/[0.07] px-3 py-1 text-[11px] font-medium text-cyan-200">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              عربي أولاً · RTL · سبورة 1600×900
            </p>
            <h1 className="mt-5 text-4xl font-black leading-[1.2] tracking-tight text-white sm:text-5xl lg:text-[3.4rem]">
              درسك يبدأ
              <span className="block text-cyan-300">بسبورة واضحة.</span>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-8 text-slate-300 sm:text-lg">
              سبورة رقمية للفصل، ووكيل يرتّب الدرس ويرسمه خطوة بخطوة.
              ابدأ من سبورة فارغة، أو من ملف PDF، أو من درس محفوظ.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link to="/studio" className="inline-flex items-center gap-2 rounded-xl bg-cyan-300 px-5 py-3 text-sm font-bold text-[#061224] transition hover:bg-cyan-200">
                جرّب الاستوديو <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              </Link>
              <a href="#demo" className="rounded-xl border border-white/20 px-5 py-3 text-sm font-semibold text-slate-200 transition hover:bg-white/10">
                شاهد العرض
              </a>
              <Link to="/signup" className="rounded-xl border border-cyan-300/30 px-5 py-3 text-sm font-semibold text-cyan-200 transition hover:bg-cyan-300/10">
                أنشئ مساحة عمل
              </Link>
            </div>
            <dl className="mt-9 grid max-w-lg grid-cols-3 gap-3 border-t border-white/10 pt-5 text-xs text-slate-400">
              <div><dt className="flex items-center gap-1.5 font-bold text-slate-200"><LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />1600×900</dt><dd className="mt-1">لوحة درس قياسية</dd></div>
              <div><dt className="flex items-center gap-1.5 font-bold text-slate-200"><BookOpen className="h-3.5 w-3.5" aria-hidden="true" />RTL</dt><dd className="mt-1">عربي وإنجليزي</dd></div>
              <div><dt className="flex items-center gap-1.5 font-bold text-slate-200"><WifiOff className="h-3.5 w-3.5" aria-hidden="true" />محلي</dt><dd className="mt-1">حفظ دون اتصال</dd></div>
            </dl>
            <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-[11px] text-slate-400">
              <span className="inline-flex items-center gap-1.5"><ShieldCheck className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />عزل بين المؤسسات</span>
              <span className="inline-flex items-center gap-1.5"><CreditCard className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />بدون بطاقة للبدء</span>
              <span className="inline-flex items-center gap-1.5"><Check className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />حفظ محلي عند الانقطاع</span>
            </div>
          </div>
          <BoardMockup />
        </section>

        <DemoTheater />

        <section className="border-y border-white/10 bg-white/[0.02] py-5">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-8 gap-y-2 px-5 text-[11px] uppercase tracking-[0.18em] text-slate-400">
            <span>Cloudflare Pages</span><span>Workers</span><span>Neon Postgres</span><span>Neon Auth</span><span>Workers AI</span>
          </div>
        </section>

        <section id="product" className="mx-auto max-w-6xl px-5 py-16 md:py-24">
          <div className="max-w-2xl">
            <p className="text-xs font-bold tracking-[0.2em] text-cyan-300">المنتج</p>
            <h2 className="mt-3 text-3xl font-black leading-tight text-white sm:text-4xl">أدوات السبورة، ووكيل يفهم سياق الدرس.</h2>
            <p className="mt-4 text-sm leading-8 text-slate-400">لا نضيف زراً ذكياً فوق سبورة قديمة. كل أداة تكتب في نفس نموذج البيانات، والوكيل يستخدم نفس الأدوات التي تستخدمها أنت.</p>
          </div>
          <div className="mt-10 grid gap-px overflow-hidden rounded-2xl border border-white/10 bg-white/10 md:grid-cols-3">
            {capabilities.map((item) => (
              <article key={item.title} className="bg-[#0a1226] p-6">
                <span className="grid h-11 w-11 place-items-center rounded-2xl bg-cyan-300/10 text-cyan-200 ring-1 ring-cyan-300/20">
                  <item.icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <h3 className="mt-4 text-lg font-bold text-white">{item.title}</h3>
                <p className="mt-3 text-sm leading-7 text-slate-400">{item.body}</p>
                <ul className="mt-5 space-y-2 border-t border-white/10 pt-4 text-xs text-slate-300">
                  {item.points.map((point) => (
                    <li key={point} className="flex items-center gap-2"><span className="h-1 w-1 rounded-full bg-cyan-300" />{point}</li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </section>

        <section id="workflow" className="border-y border-white/10 bg-[#060b18] py-16 md:py-24">
          <div className="mx-auto max-w-6xl px-5">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="max-w-2xl">
                <p className="text-xs font-bold tracking-[0.2em] text-cyan-300">كيف يعمل</p>
                <h2 className="mt-3 text-3xl font-black text-white sm:text-4xl">ثلاث خطوات، ثم السبورة أمامك.</h2>
              </div>
              <p className="max-w-sm text-sm leading-7 text-slate-400">يمكنك تخطي الوكيل والرسم يدوياً. الوكيل اختياري، وليس بوابة إجبارية.</p>
            </div>
            <ol className="mt-10 grid gap-6 md:grid-cols-3">
              {workflow.map((item) => (
                <li key={item.step} className="relative rounded-2xl border border-white/10 bg-white/[0.03] p-6">
                  <div className="flex items-center justify-between">
                    <span className="font-display text-3xl font-black text-cyan-300/40">{item.step}</span>
                    <span className="grid h-9 w-9 place-items-center rounded-xl bg-cyan-300/10 text-cyan-200 ring-1 ring-cyan-300/20"><item.icon className="h-4 w-4" aria-hidden="true" /></span>
                  </div>
                  <h3 className="mt-3 text-lg font-bold text-white">{item.title}</h3>
                  <p className="mt-2 text-sm leading-7 text-slate-400">{item.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="roles" className="mx-auto max-w-6xl px-5 py-16 md:py-24">
          <div className="grid gap-10 md:grid-cols-[.8fr_1.2fr]">
            <div>
              <p className="text-xs font-bold tracking-[0.2em] text-cyan-300">لمن</p>
              <h2 className="mt-3 text-3xl font-black text-white sm:text-4xl">مساحة واحدة، وأدوار واضحة.</h2>
              <p className="mt-4 text-sm leading-8 text-slate-400">المدرّس يملك السبورة. السنتر يملك المساحة. الطالب يرى ما شاركته معه. لا تختلط البيانات بين مؤسسة وأخرى.</p>
              <Link to="/pricing" className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-cyan-300 hover:text-cyan-200">الخطط والحدود <ArrowLeft className="h-4 w-4" aria-hidden="true" /></Link>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {roles.map((role) => (
                <div key={role.title} className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-cyan-300/10 text-cyan-200 ring-1 ring-cyan-300/20"><role.icon className="h-4 w-4" aria-hidden="true" /></span>
                  <h3 className="mt-3 font-bold text-white">{role.title}</h3>
                  <p className="mt-2 text-xs leading-6 text-slate-400">{role.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="pricing" className="border-y border-white/10 bg-white/[0.02] py-16 md:py-24">
          <div className="mx-auto max-w-6xl px-5">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-xs font-bold tracking-[0.2em] text-cyan-300">الأسعار</p>
                <h2 className="mt-3 text-3xl font-black text-white sm:text-4xl">ابدأ مجاناً. ادفع عند الحاجة.</h2>
              </div>
              <Link to="/pricing" className="text-sm font-semibold text-cyan-300 hover:text-cyan-200">التفاصيل الكاملة <ArrowLeft className="h-4 w-4" aria-hidden="true" /></Link>
            </div>
            <div className="mt-8 grid gap-4 md:grid-cols-3">
              {PUBLIC_PLANS.filter((plan) => plan.id !== 'enterprise').map((plan) => (
                <Link key={plan.id} to="/pricing" className={`rounded-2xl border p-6 transition hover:-translate-y-0.5 hover:bg-white/[0.05] ${plan.highlight ? 'border-cyan-300/40 bg-cyan-300/[0.06]' : 'border-white/10 bg-[#0a1226]'}`}>
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-bold text-white">{plan.name}</p>
                    {plan.highlight && <span className="rounded-full bg-cyan-300 px-2 py-0.5 text-[10px] font-bold text-[#061224]">مقترح</span>}
                  </div>
                  <p className="mt-4 text-3xl font-black text-white">{plan.priceEgp === 0 ? '0' : plan.priceEgp === null ? '—' : egp(plan.priceEgp)} <span className="text-xs font-medium text-slate-400">{plan.priceEgp ? 'ج.م / شهر' : 'ج.م'}</span></p>
                  <p className="mt-3 min-h-10 text-xs leading-6 text-slate-400">{plan.tagline}</p>
                  <p className="mt-4 border-t border-white/10 pt-3 text-[11px] font-medium text-slate-300">{plan.seats}</p>
                </Link>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-4xl px-5 py-16 md:py-24">
          <h2 className="text-3xl font-black text-white">أسئلة قبل أن تبدأ</h2>
          <div className="mt-6 divide-y divide-white/10 border-y border-white/10">
            {faqs.map((item) => (
              <details key={item.q} className="group py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-semibold text-slate-100">
                  {item.q}<span className="text-cyan-300 transition group-open:rotate-45">+</span>
                </summary>
                <p className="mt-3 max-w-3xl text-sm leading-7 text-slate-400">{item.a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 pb-20">
          <div className="overflow-hidden rounded-3xl border border-cyan-300/20 bg-cyan-300/[0.06] px-6 py-10 text-center md:px-12">
            <h2 className="text-2xl font-black text-white sm:text-3xl">جرّب درساً واحداً على السبورة.</h2>
            <p className="mx-auto mt-3 max-w-xl text-sm leading-7 text-slate-300">لا تحتاج بطاقة، ولا إعداداً معقداً. افتح الاستوديو، واكتب الموضوع، وشاهد الخطوات تتكوّن.</p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link to="/studio" className="inline-flex items-center gap-2 rounded-xl bg-cyan-300 px-5 py-3 text-sm font-bold text-[#061224] hover:bg-cyan-200"><Play className="h-4 w-4" aria-hidden="true" />افتح الاستوديو</Link>
              <Link to="/signup" className="rounded-xl border border-white/20 px-5 py-3 text-sm font-semibold text-slate-200 hover:bg-white/10">أنشئ حساباً</Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-white/10 py-8">
        <div className="mx-auto flex max-w-6xl flex-col gap-5 px-5 text-xs text-slate-400 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <img src="/smartboard-logo.png" alt="" className="h-6 w-6 rounded-md object-cover" />
            <span>TAB — The AI Board</span>
          </div>
          <nav className="flex flex-wrap gap-4" aria-label="روابط قانونية">
            <Link className="hover:text-slate-300" to="/pricing">الأسعار</Link>
            <Link className="hover:text-slate-300" to="/privacy">الخصوصية</Link>
            <Link className="hover:text-slate-300" to="/terms">الشروط</Link>
            <Link className="hover:text-slate-300" to="/guardian-consent">موافقة ولي الأمر</Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
