export interface ElementInfo {
  number: number;
  symbol: string;
  name: string;
  category: string;
}

const SYMBOLS = [
  'H', 'He', 'Li', 'Be', 'B', 'C', 'N', 'O', 'F', 'Ne',
  'Na', 'Mg', 'Al', 'Si', 'P', 'S', 'Cl', 'Ar', 'K', 'Ca',
  'Sc', 'Ti', 'V', 'Cr', 'Mn', 'Fe', 'Co', 'Ni', 'Cu', 'Zn',
  'Ga', 'Ge', 'As', 'Se', 'Br', 'Kr', 'Rb', 'Sr', 'Y', 'Zr',
  'Nb', 'Mo', 'Tc', 'Ru', 'Rh', 'Pd', 'Ag', 'Cd', 'In', 'Sn',
  'Sb', 'Te', 'I', 'Xe', 'Cs', 'Ba', 'La', 'Ce', 'Pr', 'Nd',
  'Pm', 'Sm', 'Eu', 'Gd', 'Tb', 'Dy', 'Ho', 'Er', 'Tm', 'Yb',
  'Lu', 'Hf', 'Ta', 'W', 'Re', 'Os', 'Ir', 'Pt', 'Au', 'Hg',
  'Tl', 'Pb', 'Bi', 'Po', 'At', 'Rn', 'Fr', 'Ra', 'Ac', 'Th',
  'Pa', 'U', 'Np', 'Pu', 'Am', 'Cm', 'Bk', 'Cf', 'Es', 'Fm',
  'Md', 'No', 'Lr', 'Rf', 'Db', 'Sg', 'Bh', 'Hs', 'Mt', 'Ds',
  'Rg', 'Cn', 'Nh', 'Fl', 'Mc', 'Lv', 'Ts', 'Og',
];

const NAMES = [
  'هيدروجين', 'هيليوم', 'ليثيوم', 'بيريليوم', 'بورون', 'كربون', 'نيتروجين', 'أكسجين', 'فلور', 'نيون',
  'صوديوم', 'مغنيسيوم', 'ألومنيوم', 'سيليكون', 'فوسفور', 'كبريت', 'كلور', 'أرجون', 'بوتاسيوم', 'كالسيوم',
  'سكانديوم', 'تيتانيوم', 'فاناديوم', 'كروم', 'منجنيز', 'حديد', 'كوبالت', 'نيكل', 'نحاس', 'زنك',
  'غاليوم', 'جرمانيوم', 'زرنيخ', 'سيلينيوم', 'بروم', 'كريبتون', 'روبيديوم', 'سترونشيوم', 'إيتريوم', 'زركونيوم',
  'نيوبيوم', 'موليبدينوم', 'تكنيشيوم', 'روثينيوم', 'روديوم', 'بلاديوم', 'فضة', 'كادميوم', 'إنديوم', 'قصدير',
  'أنتيمون', 'تيلوريوم', 'يود', 'زينون', 'سيزيوم', 'باريوم', 'لانثانوم', 'سيريوم', 'براسيوديميوم', 'نيوديميوم',
  'بروميثيوم', 'ساماريوم', 'يوروبيوم', 'جادولينيوم', 'تيربيوم', 'ديسبروسيوم', 'هولميوم', 'إربيوم', 'ثوليوم', 'إيتربيوم',
  'لوتيشيوم', 'هافنيوم', 'تانتالوم', 'تنجستن', 'رينيوم', 'أوزميوم', 'إيريديوم', 'بلاتين', 'ذهب', 'زئبق',
  'ثاليوم', 'رصاص', 'بزموت', 'بولونيوم', 'أستاتين', 'رادون', 'فرانسيوم', 'راديوم', 'أكتينيوم', 'ثوريوم',
  'بروتكتينيوم', 'يورانيوم', 'نبتونيوم', 'بلوتونيوم', 'أمريسيوم', 'كوريوم', 'بيركيليوم', 'كاليفورنيوم', 'أينشتاينيوم', 'فيرميوم',
  'مندليفيوم', 'نوبيليوم', 'لورنسيوم', 'رذرفورديوم', 'دوبنيوم', 'سيبورجيوم', 'بوريوم', 'هاسيوم', 'مايتنريوم', 'دارمشتاتيوم',
  'رونتجينيوم', 'كوبرنيسيوم', 'نيهونيوم', 'فليروفيوم', 'موسكوفيوم', 'ليفرموريوم', 'تنسين', 'أوغانيسون',
];

const NONMETALS = new Set(['H', 'C', 'N', 'O', 'P', 'S', 'Se']);
const NOBLE = new Set(['He', 'Ne', 'Ar', 'Kr', 'Xe', 'Rn', 'Og']);
const ALKALI = new Set(['Li', 'Na', 'K', 'Rb', 'Cs', 'Fr']);
const ALKALINE = new Set(['Be', 'Mg', 'Ca', 'Sr', 'Ba', 'Ra']);
const METALLOID = new Set(['B', 'Si', 'Ge', 'As', 'Sb', 'Te', 'Po']);
const HALOGEN = new Set(['F', 'Cl', 'Br', 'I', 'At', 'Ts']);
const POST_TRANSITION = new Set(['Al', 'Ga', 'In', 'Sn', 'Tl', 'Pb', 'Bi', 'Nh', 'Fl', 'Mc', 'Lv']);

function categoryOf(symbol: string, number: number): string {
  if (NONMETALS.has(symbol)) return 'nonmetal';
  if (NOBLE.has(symbol)) return 'noble';
  if (ALKALI.has(symbol)) return 'alkali';
  if (ALKALINE.has(symbol)) return 'alkaline';
  if (METALLOID.has(symbol)) return 'metalloid';
  if (HALOGEN.has(symbol)) return 'halogen';
  if (POST_TRANSITION.has(symbol)) return 'post';
  if ((number >= 57 && number <= 71) || (number >= 89 && number <= 103)) return 'lanthanide';
  return 'transition';
}

export const ELEMENTS: ElementInfo[] = SYMBOLS.map((symbol, index) => ({
  number: index + 1,
  symbol,
  name: NAMES[index] ?? symbol,
  category: categoryOf(symbol, index + 1),
}));

export const CATEGORY_LABEL: Record<string, string> = {
  nonmetal: 'لافلز',
  noble: 'غاز نبيل',
  alkali: 'فلز قلوي',
  alkaline: 'فلز قلوي ترابي',
  metalloid: 'شبه فلز',
  halogen: 'هالوجين',
  post: 'فلز بعد انتقالي',
  lanthanide: 'لانثانيد',
  transition: 'فلز انتقالي',
};

export const CATEGORY_COLOR: Record<string, string> = {
  nonmetal: 'bg-emerald-100 text-emerald-900',
  noble: 'bg-sky-100 text-sky-900',
  alkali: 'bg-rose-100 text-rose-900',
  alkaline: 'bg-orange-100 text-orange-900',
  metalloid: 'bg-amber-100 text-amber-900',
  halogen: 'bg-cyan-100 text-cyan-900',
  post: 'bg-slate-200 text-slate-900',
  lanthanide: 'bg-violet-100 text-violet-900',
  transition: 'bg-indigo-100 text-indigo-900',
};
