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
    features: ['سبورة كاملة وحفظ محلي', '50 طلب ذكاء اصطناعي يومياً', 'ملفا PDF يومياً', '50 MB تخزين سحابي'],
    cta: 'ابدأ مجاناً',
  },
  {
    id: 'pro',
    name: 'المعلم',
    tagline: 'للمعلم المستقل الذي يحضّر دروساً كل أسبوع.',
    priceEgp: 299,
    annualEgp: 2990,
    seats: 'معلم واحد',
    features: ['500 طلب ذكاء اصطناعي يومياً', '50,000 حرف تحويل صوتي يومياً', '50 ملف PDF يومياً', '1 GB تخزين سحابي', '500 اعتماد شهري'],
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
    features: ['حتى 25 معلماً', 'مكتبة دروس مشتركة', 'لوحة إدارة المؤسسة', '2,000 طلب AI يومياً', '5 GB تخزين سحابي'],
    cta: 'ابدأ للمدرسة',
  },
  {
    id: 'enterprise',
    name: 'المؤسسة',
    tagline: 'للمجموعات التعليمية والمناطق والمدارس الكبيرة.',
    priceEgp: null,
    annualEgp: null,
    seats: 'مقاعد مخصصة',
    features: ['حتى 250 مقعداً', '10,000 طلب AI يومياً', '1,000,000 حرف TTS يومياً', '100 GB تخزين سحابي'],
    cta: 'اطلب عرضاً',
  },
];

export function egp(value: number): string {
  return `${new Intl.NumberFormat('en-EG').format(value)} ج.م`;
}
