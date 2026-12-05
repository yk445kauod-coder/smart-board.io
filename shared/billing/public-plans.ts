export interface PublicPlan {
  id: 'free' | 'pro' | 'school' | 'enterprise';
  name: string;
  tagline: string;
  priceEgp: number | null;
  annualEgp: number | null;
  seats: string;
  features: string[];
  cta: string;
  highlight?: boolean;
}

export const PRICING_UPDATED_AT = '2026-12-05';

export const PUBLIC_PLANS: PublicPlan[] = [
  {
    id: 'free',
    name: 'مجاني',
    tagline: 'جرّب السبورة والوكيل قبل الدفع.',
    priceEgp: 0,
    annualEgp: 0,
    seats: 'معلم واحد',
    features: ['30 درساً محفوظاً', '50 طلب ذكاء اصطناعي يومياً', 'مفتاح API واحد', 'السبورة والحفظ المحلي'],
    cta: 'ابدأ مجاناً',
  },
  {
    id: 'pro',
    name: 'المعلم',
    tagline: 'للمعلم المستقل الذي يحضّر دروساً كل أسبوع.',
    priceEgp: 299,
    annualEgp: 2990,
    seats: 'معلم واحد',
    features: ['دروس غير محدودة', '500 طلب ذكاء اصطناعي يومياً', '5 مفاتيح API', 'أولوية في توجيه النماذج', 'دعم عبر فريق المنصة'],
    cta: 'ابدأ بالخطة',
    highlight: true,
  },
  {
    id: 'school',
    name: 'المدرسة',
    tagline: 'لقسم أو مدرسة تريد مكتبة مشتركة ولوحة إدارة.',
    priceEgp: 1499,
    annualEgp: 14990,
    seats: 'حتى 25 معلماً',
    features: ['كل مزايا خطة المعلم', 'مكتبة دروس مشتركة', 'لوحة إدارة المؤسسة', '2,000 طلب ذكاء اصطناعي يومياً', 'دعم أولوية'],
    cta: 'ابدأ للمدرسة',
  },
  {
    id: 'enterprise',
    name: 'المؤسسة',
    tagline: 'للمجموعات التعليمية والمناطق والمدارس الكبيرة.',
    priceEgp: null,
    annualEgp: null,
    seats: 'مقاعد مخصصة',
    features: ['مقاعد وحدود حسب الاتفاق', 'فواتير سنوية', 'دعم إعداد وترحيل', 'اتفاقية مستوى خدمة'],
    cta: 'اطلب عرضاً',
  },
];

export function egp(value: number): string {
  return `${new Intl.NumberFormat('en-EG').format(value)} ج.م`;
}
