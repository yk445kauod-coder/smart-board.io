/** Element data for the first 20 elements. Masses in u, electronegativity (Pauling; 0 = none), radius in pm, first ionisation energy in eV. */
export interface El {
  z: number;
  sym: string;
  ar: string;
  en: string;
  m: number;
  chi: number;
  rad: number;
  ie: number;
}

const E = (z: number, sym: string, ar: string, en: string, m: number, chi: number, rad: number, ie: number): El => ({ z, sym, ar, en, m, chi, rad, ie });

const FALLBACK = E(1, 'H', 'هيدروجين', 'Hydrogen', 1.008, 2.2, 37, 13.6);

export const ELEMENTS: El[] = [
  FALLBACK,
  E(2, 'He', 'هيليوم', 'Helium', 4.003, 0, 31, 24.59),
  E(3, 'Li', 'ليثيوم', 'Lithium', 6.94, 0.98, 128, 5.39),
  E(4, 'Be', 'بيريليوم', 'Beryllium', 9.012, 1.57, 96, 9.32),
  E(5, 'B', 'بورون', 'Boron', 10.81, 2.04, 84, 8.3),
  E(6, 'C', 'كربون', 'Carbon', 12.011, 2.55, 76, 11.26),
  E(7, 'N', 'نيتروجين', 'Nitrogen', 14.007, 3.04, 71, 14.53),
  E(8, 'O', 'أكسجين', 'Oxygen', 15.999, 3.44, 66, 13.62),
  E(9, 'F', 'فلور', 'Fluorine', 18.998, 3.98, 57, 17.42),
  E(10, 'Ne', 'نيون', 'Neon', 20.18, 0, 58, 21.56),
  E(11, 'Na', 'صوديوم', 'Sodium', 22.99, 0.93, 166, 5.14),
  E(12, 'Mg', 'ماغنسيوم', 'Magnesium', 24.305, 1.31, 141, 7.65),
  E(13, 'Al', 'ألومنيوم', 'Aluminium', 26.982, 1.61, 121, 5.99),
  E(14, 'Si', 'سيليكون', 'Silicon', 28.085, 1.9, 111, 8.15),
  E(15, 'P', 'فوسفور', 'Phosphorus', 30.974, 2.19, 107, 10.49),
  E(16, 'S', 'كبريت', 'Sulfur', 32.06, 2.58, 105, 10.36),
  E(17, 'Cl', 'كلور', 'Chlorine', 35.45, 3.16, 102, 12.97),
  E(18, 'Ar', 'أرجون', 'Argon', 39.948, 0, 106, 15.76),
  E(19, 'K', 'بوتاسيوم', 'Potassium', 39.098, 0.82, 203, 4.34),
  E(20, 'Ca', 'كالسيوم', 'Calcium', 40.078, 1.0, 176, 6.11),
];

/** The element with atomic number z (clamped to 1..20). */
export function elementOf(z: number): El {
  const want = Math.min(20, Math.max(1, Math.round(Number.isFinite(z) ? z : 1)));
  return ELEMENTS.find((e) => e.z === want) ?? FALLBACK;
}
