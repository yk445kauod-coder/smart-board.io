import { Link } from 'react-router-dom';

function DraftNotice() {
  return (
    <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm leading-7 text-amber-900" role="note">
      <strong className="block">مسودة — تحتاج مراجعة قانونية بشرية قبل الإطلاق.</strong>
      هذه الصفحة توضح النية الحالية للمنتج ولا تُعد استشارة قانونية ولا عقداً نهائياً.
      لا تُنشئ حساباً لطفل قبل اعتماد نص موافقة ولي الأمر من مستشار قانوني.
    </div>
  );
}

function LegalShell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-slate-50 px-5 py-8">
      <main className="mx-auto flex max-w-3xl flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link to="/" className="text-sm font-semibold text-emerald-700 hover:underline">← العودة إلى SmartBoard AI</Link>
          <Link to="/board" className="text-sm text-slate-500 hover:text-slate-800">جرّب السبورة</Link>
        </div>
        <DraftNotice />
        <article className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-9">
          <h1 className="text-3xl font-bold text-slate-900">{title}</h1>
          <p className="mt-1 text-xs text-slate-400">آخر تحديث للمسودة: 2026-12-01</p>
          <div className="mt-6 flex flex-col gap-6 text-sm leading-8 text-slate-700">{children}</div>
        </article>
        <nav className="flex flex-wrap gap-4 text-sm text-slate-500" aria-label="الصفحات القانونية">
          <Link className="hover:text-emerald-700" to="/privacy">الخصوصية</Link>
          <Link className="hover:text-emerald-700" to="/terms">الشروط</Link>
          <Link className="hover:text-emerald-700" to="/guardian-consent">موافقة ولي الأمر</Link>
        </nav>
      </main>
    </div>
  );
}

export function PrivacyPage() {
  return (
    <LegalShell title="سياسة الخصوصية (مسودة)">
      <section>
        <h2 className="text-lg font-semibold text-slate-900">ما نجمعه</h2>
        <ul className="mt-2 list-disc space-y-1 pr-5">
          <li>بيانات الحساب: الاسم والبريد الإلكتروني ومعرّف الحساب الذي يديره Neon Auth.</li>
          <li>بيانات المؤسسة: اسمها ونوعها وعضويتها وأدوار المستخدمين.</li>
          <li>محتوى السبورة: العناصر والملاحظات والنصوص التي تنشئها أو يولدها الوكيل.</li>
          <li>الملفات التي ترفعها إلى PDF Lab والتخزين، وبيانات الاستخدام اللازمة لحدود الخدمة.</li>
          <li>بيانات تشغيلية: سجلات الأخطاء ومعرّف الطلب وعنوان IP المختصر لأغراض الأمان والحدود.</li>
        </ul>
      </section>
      <section>
        <h2 className="text-lg font-semibold text-slate-900">لماذا نعالجها</h2>
        <p>لتشغيل السبورة والحسابات والعزل بين المؤسسات، وتقديم الوكيل والبحث والصوت عند تفعيلها،
          وحماية الخدمة من الإساءة، وقياس الاستخدام ضمن الحدود المجانية.</p>
      </section>
      <section>
        <h2 className="text-lg font-semibold text-slate-900">من يعالجها</h2>
        <p>نستخدم Neon لاستضافة Postgres والمصادقة والتخزين، وCloudflare لتقديم الواجهة والـ API،
          ومزودي استدلال مجانيين مثل Workers AI وOpenRouter وPollinations عند تفعيل الوكيل.
          لا نضع مفاتيح المزودين في المتصفح. قد يمر نص طلب الوكيل إلى المزود المختار وفق شروطه،
          ولذلك لا تُرسل بيانات طلاب حقيقية إلى الوكيل قبل اعتماد المزود ومراجعة شروطه.</p>
      </section>
      <section>
        <h2 className="text-lg font-semibold text-slate-900">الاحتفاظ والحذف</h2>
        <p>تبقى بيانات المؤسسة ما دام الحساب قائماً. عند حذف الحساب من صفحة المؤسسة:
          تُحذف مساحات العمل التي أنت عضوها الوحيد وكل سبوراتها وملفاتها المرتبطة؛
          وفي المساحات المشتركة يبقى محتوى المؤسسة، ويُنقل الملك عند الحاجة، وتُستبدل مراجع
          اسمك بـ«deleted-user». قد تُحتفظ سجلات أمنية مجهولة الهوية للمدة التي يفرضها القانون
          أو تمنع فيها الاحتفاظ لأغراض منع الإساءة؛ ويُوضح ذلك في سجل السياسة المعتمد.</p>
      </section>
      <section>
        <h2 className="text-lg font-semibold text-slate-900">الأطفال وأقل من 18</h2>
        <p>المنتج تعليمي وقد يستخدمه طلاب. لا نطلب من الطالب أكثر من الاسم والبريد الذي يقدمه
          الحساب، ولا نعرض بيانات الطلاب في السجلات العامة. التسجيل لمن هم أقل من 18 يتطلب
          إقرار موافقة ولي الأمر في نموذج التسجيل، لكن التحقق الفعلي من الولاية أمر مفتوح
          ويحتاج اعتماداً قانونياً قبل الإطلاق التجاري.</p>
      </section>
      <section>
        <h2 className="text-lg font-semibold text-slate-900">حقوقك</h2>
        <p>يمكنك الوصول إلى بياناتك وتصحيحها من صفحات المؤسسة، وطلب الحذف من إعدادات المؤسسة.
          لطلبات الخصوصية غير المغطاة بالواجهة، استخدم قناة الدعم داخل المنصة بعد اعتمادها.</p>
      </section>
      <section>
        <h2 className="text-lg font-semibold text-slate-900">الأمان</h2>
        <p>نستخدم جلسات قصيرة الأجل، وعزلاً على مستوى المؤسسة في طبقة الاستعلام وRLS،
          وحدوداً للطلبات، وترويسات أمان. لا يوجد نظام آمن تماماً، ولا ندّعي امتثالاً
          لأي إطار تنظيمي قبل مراجعته.</p>
      </section>
    </LegalShell>
  );
}

export function TermsPage() {
  return (
    <LegalShell title="شروط الاستخدام (مسودة)">
      <section>
        <h2 className="text-lg font-semibold text-slate-900">الخدمة</h2>
        <p>SmartBoard AI سبورة تعليمية رقمية ووكيل مساعدة داخل الفصل. النسخة الحالية
          تجريبية وتعتمد على حصص مجانية لمزودي البنية والاستدلال؛ قد تتوقف ميزة عند نفاد
          الحصة أو انقطاع مزود، مع بقاء السبورة والحفظ المحلي.</p>
      </section>
      <section>
        <h2 className="text-lg font-semibold text-slate-900">الحساب والمسؤولية</h2>
        <p>أنت مسؤول عن سرية كلمة المرور وعن المحتوى الذي ترفعه. يجب أن يكون لديك حق
          استخدام الصور والملفات والمناهج التي ترفعها. يُمنع رفع بيانات طلاب حساسة
          دون أساس قانوني وموافقات لازمة.</p>
      </section>
      <section>
        <h2 className="text-lg font-semibold text-slate-900">الاستخدام المقبول</h2>
        <p>يُمنع تعطيل الخدمة أو تجاوز الحدود أو مشاركة الحساب بشكل مخالف أو استخدام
          الوكيل لتوليد محتوى ضار. يجوز تعليق الحساب عند وجود خطر أمني أو إساءة.</p>
      </section>
      <section>
        <h2 className="text-lg font-semibold text-slate-900">مخرجات الذكاء الاصطناعي</h2>
        <p>مخرجات الوكيل قد تكون غير دقيقة. يجب على المدرس مراجعتها قبل عرضها على الطلاب.
          البحث يذكر مصادره حين يتوفر، لكن التحقق النهائي مسؤولية المستخدم. لا نضمن دقة
          نموذج أو استمرار مزود مجاني.</p>
      </section>
      <section>
        <h2 className="text-lg font-semibold text-slate-900">الملكية والتوفر</h2>
        <p>يبقى محتواك ملكاً لك. نمنحك ترخيصاً محدوداً لمعالجته لتشغيل الخدمة. لا نضمن
          توفراً بنسبة 100% ولا نتحمل فقدان بيانات لم تُحفظ؛ استخدم التصدير والنسخ
          الاحتياطي عند توفرهما. حدود المسؤولية النهائية تُحدد في النسخة القانونية.</p>
      </section>
      <section>
        <h2 className="text-lg font-semibold text-slate-900">التغييرات والقانون الحاكم</h2>
        <p>قد تتغير هذه الشروط مع إشعار داخل المنتج. القانون الحاكم وجهة فض النزاع
          لم يُعتمدا بعد، وسيُحددان قبل الإطلاق التجاري.</p>
      </section>
    </LegalShell>
  );
}

export function GuardianConsentPage() {
  return (
    <LegalShell title="موافقة ولي الأمر (مسودة)">
      <section>
        <h2 className="text-lg font-semibold text-slate-900">لماذا هذه الصفحة؟</h2>
        <p>المنتج موجّه للفصول التعليمية وقد يستخدمه من هم أقل من 18. لا يكفي إقرار
          ذاتي في نموذج التسجيل وحده؛ يلزم التحقق من هوية ولي الأمر وطريقة موافقته
          وحفظها، وهذا يحتاج مراجعة قانونية وتنفيذاً تقنياً قبل الإطلاق.</p>
      </section>
      <section>
        <h2 className="text-lg font-semibold text-slate-900">ما نطلبه الآن</h2>
        <p>في التسجيل، من يختار أنه أقل من 18 يجب أن يقر بأن ولي الأمر وافق على
          الشروط وسياسة الخصوصية. هذا إقرار ذاتي مؤقت وليس تحققاً. لا نطلب من الطفل
          رقم هاتف أو عنواناً، ولا نعرض بريده للعامة.</p>
      </section>
      <section>
        <h2 className="text-lg font-semibold text-slate-900">قبل الإطلاق التجاري</h2>
        <ul className="mt-2 list-disc space-y-1 pr-5">
          <li>اعتماد صيغة موافقة قابلة للإثبات من مستشار قانوني.</li>
          <li>تحديد سن الموافقة الرقمية في الدولة المستهدفة وآلية التحقق.</li>
          <li>توفير مسار لولي الأمر لمراجعة بيانات الطفل أو حذفها.</li>
          <li>تحديث سياسة الاحتفاظ والمزودين لتعكس ذلك.</li>
        </ul>
      </section>
      <section>
        <h2 className="text-lg font-semibold text-slate-900">للتواصل</h2>
        <p>قناة الدعم الرسمية ستُعلن قبل الإطلاق. لا تستخدم بيانات طلاب حقيقية في
          النسخة التجريبية.</p>
      </section>
    </LegalShell>
  );
}
