import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Check, ShieldCheck } from 'lucide-react';
import { useAuth } from '../auth';
import { Brand } from '../components/Shell';
import { PUBLIC_PLANS, PRICING_UPDATED_AT, egp, type PublicPlan } from '../../../shared/billing/public-plans';

type Cycle = 'monthly' | 'annual';

function priceFor(plan: PublicPlan, cycle: Cycle): string {
  if (plan.priceEgp === null) return 'حسب الطلب';
  if (plan.priceEgp === 0) return egp(0);
  return cycle === 'annual' ? `${egp(plan.annualEgp ?? 0)} / سنة` : `${egp(plan.priceEgp)} / شهر`;
}

function PlanCard({ plan, cycle, signedIn }: { plan: PublicPlan; cycle: Cycle; signedIn: boolean }) {
  const href = signedIn ? '/app/settings' : '/signup';
  return (
    <article
      className={`flex flex-col rounded-3xl border bg-white p-6 shadow-sm ${
        plan.highlight ? 'border-emerald-500 ring-2 ring-emerald-100' : 'border-slate-200'
      }`}
      data-testid={`plan-${plan.id}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-slate-900">{plan.name}</h2>
          <p className="mt-1 text-sm leading-6 text-slate-500">{plan.tagline}</p>
        </div>
        {plan.highlight && (
          <span className="shrink-0 rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-semibold text-emerald-800">
            الأكثر اختياراً
          </span>
        )}
      </div>

      <p className="mt-5 text-2xl font-black text-slate-900" data-testid={`plan-price-${plan.id}`}>
        {priceFor(plan, cycle)}
      </p>
      {plan.priceEgp !== null && plan.priceEgp > 0 && (
        <p className="mt-1 text-xs text-slate-500">
          {cycle === 'annual' ? 'شهران مجاناً عند الدفع السنوي' : 'يُدفع شهرياً، ويمكن الإلغاء قبل التجديد'}
        </p>
      )}
      <p className="mt-3 text-sm font-medium text-slate-700">{plan.seats}</p>

      <ul className="mt-5 flex-1 space-y-2.5 text-sm text-slate-600">
        {plan.features.map((feature) => (
          <li key={feature} className="flex gap-2">
            <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
            <span>{feature}</span>
          </li>
        ))}
      </ul>

      <Link
        to={href}
        className={`mt-6 rounded-xl px-4 py-3 text-center text-sm font-semibold ${
          plan.highlight
            ? 'bg-emerald-600 text-white hover:bg-emerald-700'
            : 'border border-slate-200 bg-[#f3efe6] text-slate-800 hover:bg-slate-100'
        }`}
      >
        {signedIn && plan.id !== 'free' ? 'إدارة الخطة' : plan.cta}
      </Link>
    </article>
  );
}

export function PricingPage() {
  const { user } = useAuth();
  const [cycle, setCycle] = useState<Cycle>('monthly');

  return (
    <div className="min-h-dvh bg-[#f3efe6] text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link to="/" aria-label="TAB">
            <Brand />
          </Link>
          <nav className="flex items-center gap-2 text-sm">
            <Link to="/board" className="hidden rounded-lg px-3 py-2 text-slate-600 hover:bg-slate-100 sm:inline">
              جرّب السبورة
            </Link>
            <Link to={user ? '/app/projects' : '/login'} className="rounded-lg px-3 py-2 text-slate-600 hover:bg-slate-100">
              {user ? 'مساحتي' : 'دخول'}
            </Link>
            <Link to="/signup" className="rounded-xl bg-emerald-600 px-4 py-2 font-semibold text-white hover:bg-emerald-700">
              ابدأ مجاناً
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
        <section className="mx-auto max-w-3xl text-center">
          <span className="inline-flex rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800">
            أسعار الإطلاق بالجنيه المصري
          </span>
          <h1 className="mt-4 text-3xl font-black tracking-tight sm:text-5xl">أسعار واضحة. ابدأ مجاناً.</h1>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-8 text-slate-600">
            السبورة والحفظ المجاني متاحان دائماً. الخطط المدفوعة تضيف دروساً غير محدودة، وطلبات ذكاء اصطناعي
            أكثر، ومكتبة مشتركة للمدارس. لا نطلب بطاقة للبدء.
          </p>
          <p className="mt-2 text-xs text-slate-500">آخر تحديث للأسعار: {PRICING_UPDATED_AT}</p>
        </section>

        <div className="mt-8 flex justify-center">
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1" role="group" aria-label="دورة الدفع">
            <button
              type="button"
              aria-pressed={cycle === 'monthly'}
              onClick={() => setCycle('monthly')}
              className={`rounded-lg px-4 py-2 text-sm font-medium ${cycle === 'monthly' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
            >
              شهري
            </button>
            <button
              type="button"
              aria-pressed={cycle === 'annual'}
              onClick={() => setCycle('annual')}
              className={`rounded-lg px-4 py-2 text-sm font-medium ${cycle === 'annual' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
            >
              سنوي — شهران مجاناً
            </button>
          </div>
        </div>

        <section className="mt-8 grid gap-5 md:grid-cols-2 xl:grid-cols-4" aria-label="الخطط">
          {PUBLIC_PLANS.map((plan) => (
            <PlanCard key={plan.id} plan={plan} cycle={cycle} signedIn={Boolean(user)} />
          ))}
        </section>

        <p className="mx-auto mt-6 max-w-3xl text-center text-xs leading-6 text-slate-500">
          الأسعار بالجنيه المصري. رسوم التحويل البنكي أو المحفظة، إن وجدت، تُوضح قبل التفعيل. الأسعار لا تشمل
          أي ضريبة قد تُطلب قانوناً.
        </p>

        <section className="mt-12 grid gap-6 rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 md:grid-cols-2">
          <div>
            <h2 className="flex items-center gap-2 text-xl font-bold"><ShieldCheck className="h-5 w-5 text-emerald-700" aria-hidden="true" />كيف أدفع وأفعّل؟</h2>
            <ol className="mt-4 space-y-3 text-sm leading-7 text-slate-600">
              <li>1. أنشئ حساباً مجاناً وابدأ السبورة.</li>
              <li>2. اختر الخطة الشهرية أو السنوية.</li>
              <li>3. يتم الدفع يدوياً عبر إنستاباي أو محفظة إلكترونية أو تحويل بنكي.</li>
              <li>4. بعد تأكيد الدفع، تُصدر إدارة المنصة كود تفعيل لمرة واحدة.</li>
              <li>5. أدخل الكود من الإعدادات → كود التفعيل.</li>
            </ol>
          </div>
          <div className="rounded-2xl bg-[#f3efe6] p-5">
            <h2 className="text-base font-bold">قبل أن تدفع</h2>
            <ul className="mt-3 space-y-2 text-sm leading-7 text-slate-600">
              <li>• الخطة المجانية دائمة ولا تحتاج بطاقة.</li>
              <li>• الترقية اليدوية تعني أن التفعيل لا يحدث فوراً قبل مراجعة الدفع.</li>
              <li>• يمكنك إلغاء التجديد الشهري قبل بداية الشهر التالي.</li>
              <li>• للمدارس: نراجع عدد المقاعد والفاتورة قبل التفعيل.</li>
            </ul>
          </div>
        </section>

        <section className="mt-10">
          <h2 className="text-xl font-bold">أسئلة شائعة</h2>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {[
              ['هل الخطة المجانية محدودة بالوقت؟', 'لا. الخطة المجانية دائمة، وتشمل سبورة كاملة، و50 طلب ذكاء اصطناعي يومياً، وملفَي PDF، و50 MB تخزيناً سحابياً.'],
              ['ما الذي يحدث عند انتهاء حصة الذكاء الاصطناعي؟', 'تبقى السبورة والحفظ والتعديل تعمل. يتوقف توليد الدروس بالذكاء الاصطناعي حتى اليوم التالي أو حتى الترقية.'],
              ['هل الأسعار ثابتة؟', 'هذه أسعار الإطلاق المنشورة. أي تغيير مستقبلي يُعلن قبل تطبيقه على الاشتراكات الجديدة.'],
              ['هل أحتاج بطاقة بنكية؟', 'لا. الدفع اليدوي عبر إنستاباي أو المحفظة أو التحويل البنكي، ولا تُطلب بطاقة للبدء.'],
            ].map(([question, answer]) => (
              <details key={question} className="rounded-2xl border border-slate-200 bg-white p-4">
                <summary className="cursor-pointer text-sm font-semibold text-slate-800">{question}</summary>
                <p className="mt-2 text-sm leading-7 text-slate-600">{answer}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="mt-12 rounded-3xl bg-slate-900 p-7 text-center text-white sm:p-10">
          <h2 className="text-2xl font-bold">جاهز تبدأ؟</h2>
          <p className="mx-auto mt-2 max-w-xl text-sm leading-7 text-slate-300">
            ابدأ بالخطة المجانية، وجرّب السبورة والوكيل. الترقية متاحة عندما تحتاج إليها.
          </p>
          <Link to={user ? '/app/projects' : '/signup'} className="mt-5 inline-flex rounded-xl bg-emerald-500 px-6 py-3 text-sm font-semibold text-slate-950 hover:bg-emerald-400">
            {user ? 'اذهب إلى مساحتي' : 'أنشئ حساباً مجانياً'}
          </Link>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white py-6 text-center text-xs text-slate-500">
        <div className="mb-2 flex flex-wrap justify-center gap-4">
          <Link className="inline-flex items-center gap-1 hover:text-slate-700" to="/"><ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />الرئيسية</Link>
          <Link className="hover:text-slate-700" to="/privacy">الخصوصية</Link>
          <Link className="hover:text-slate-700" to="/terms">الشروط</Link>
          <Link className="hover:text-slate-700" to="/guardian-consent">موافقة ولي الأمر</Link>
        </div>
        TAB — أسعار بالجنيه المصري
      </footer>
    </div>
  );
}
