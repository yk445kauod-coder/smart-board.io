import type { ParamDef, SimMeta } from './types';

/** Batch C metadata: chemistry simulations (offline, fixed-step). */

function num(key: string, en: string, ar: string, min: number, max: number, step: number, def: number, unit?: string): ParamDef {
  return { kind: 'number', key, label: { ar, en }, min, max, step, default: def, ...(unit ? { unit } : {}) };
}

function flag(key: string, en: string, ar: string, def: boolean): ParamDef {
  return { kind: 'bool', key, label: { ar, en }, default: def };
}

export const META_C: SimMeta[] = [
  {
    id: 'atomBuilder', subject: 'chemistry', title: { ar: 'بناء الذرة', en: 'Atom builder' },
    summary: { ar: 'أضف بروتونات ونيوترونات وإلكترونات وشوف الذرة والشحنة والكتلة', en: 'Add protons, neutrons and electrons and see the atom, charge and mass' },
    keywords: ['ذرة', 'بروتون', 'نيوترون', 'إلكترون', 'شحنة', 'atom', 'proton', 'neutron', 'electron', 'charge', 'mass number'],
    params: [num('protons', 'Protons', 'البروتونات', 1, 20, 1, 6), num('neutrons', 'Neutrons', 'النيوترونات', 0, 20, 1, 6), num('electrons', 'Electrons', 'الإلكترونات', 0, 20, 1, 6)],
  },
  {
    id: 'isotopes', subject: 'chemistry', title: { ar: 'النظائر والكتلة الذرية المتوسطة', en: 'Isotopes and average atomic mass' },
    summary: { ar: 'نسبة كل نظير تغير الكتلة الذرية المتوسطة للعنصر', en: 'The abundance of each isotope sets the average atomic mass' },
    keywords: ['نظائر', 'كتلة ذرية', 'متوسط', 'كلور', 'isotope', 'average atomic mass', 'chlorine', 'abundance'],
    params: [num('element', 'Element (0 Cl, 1 Ne, 2 C)', 'العنصر (0 كلور، 1 نيون، 2 كربون)', 0, 2, 1, 0), num('abundance', 'Abundance of first isotope', 'نسبة النظير الأول', 0, 100, 0.01, 75.77, '%')],
  },
  {
    id: 'periodicTrends', subject: 'chemistry', title: { ar: 'اتجاهات الجدول الدوري', en: 'Periodic trends' },
    summary: { ar: 'نصف القطر والكهرسلبية وطاقة التأين لأول 20 عنصر', en: 'Radius, electronegativity and ionisation energy for the first 20 elements' },
    keywords: ['جدول دوري', 'نصف القطر', 'كهرسلبية', 'طاقة تأين', 'periodic table', 'atomic radius', 'electronegativity', 'ionisation energy'],
    params: [num('z', 'Atomic number Z', 'العدد الذري Z', 1, 20, 1, 11), num('prop', 'Property (0 radius, 1 EN, 2 IE)', 'الخاصية (0 نصف القطر، 1 الكهرسلبية، 2 التأين)', 0, 2, 1, 0)],
  },
  {
    id: 'electronConfig', subject: 'chemistry', title: { ar: 'التوزيع الإلكتروني', en: 'Electron configuration' },
    summary: { ar: 'ترتيب الإلكترونات في الأوربيتالات بقاعدة هوند', en: 'Electron filling of orbitals with Hund\'s rule' },
    keywords: ['توزيع إلكتروني', 'أوربيتال', 'هوند', 'electron configuration', 'orbital', 'Hund', 'unpaired'],
    params: [num('z', 'Electrons', 'عدد الإلكترونات', 1, 30, 1, 8)],
  },
  {
    id: 'vseprShapes', subject: 'chemistry', title: { ar: 'أشكال الجزيئات (VSEPR)', en: 'VSEPR molecular shapes' },
    summary: { ar: 'عدد الروابط والأزواج الحرة يحدد شكل الجزيء (ثلاثي الأبعاد)', en: 'Bonds and lone pairs set the molecular shape (3D view)' },
    keywords: ['شكل الجزيء', 'VSEPR', 'زوج حر', 'رباعي الأوجه', 'vsepr', 'molecular shape', 'lone pair', 'tetrahedral', '3D'],
    params: [num('bonds', 'Bonded atoms', 'عدد الذرات المرتبطة', 2, 6, 1, 4), num('lonePairs', 'Lone pairs', 'الأزواج الحرة', 0, 3, 1, 0)],
  },
  {
    id: 'polarity', subject: 'chemistry', title: { ar: 'القطبية في الجزيئات', en: 'Bond and molecule polarity' },
    summary: { ar: 'فرق الكهرسلبية يرسم ثنائيات القطب ومحصلتها', en: 'Electronegativity differences draw bond dipoles and the net dipole' },
    keywords: ['قطبية', 'ثنائي القطب', 'كهرسلبية', 'polarity', 'dipole', 'electronegativity', 'polar molecule'],
    params: [num('molecule', 'Molecule (0 HCl, 1 CO2, 2 H2O, 3 CH4)', 'الجزيء (0 HCl، 1 CO2، 2 H2O، 3 CH4)', 0, 3, 1, 2)],
  },
  {
    id: 'ionicCovalent', subject: 'chemistry', title: { ar: 'الرابطة الأيونية والتساهمية', en: 'Ionic vs covalent bonding' },
    summary: { ar: 'مقارنة بين NaCl وHCl وH₂ حسب فرق الكهرسلبية', en: 'Compare NaCl, HCl and H₂ by electronegativity difference' },
    keywords: ['رابطة أيونية', 'رابطة تساهمية', 'ionic', 'covalent', 'NaCl', 'bond type'],
    params: [num('pair', 'Pair (0 NaCl, 1 HCl, 2 H2)', 'المادة (0 NaCl، 1 HCl، 2 H2)', 0, 2, 1, 0)],
  },
  {
    id: 'balanceEquations', subject: 'chemistry', title: { ar: 'موازنة المعادلات الكيميائية', en: 'Balancing chemical equations' },
    summary: { ar: 'عدّل المعاملات وشوف عدد ذرات كل عنصر على الجانبين', en: 'Change the coefficients and check atoms on both sides' },
    keywords: ['موازنة', 'معادلة كيميائية', 'معاملات', 'balance', 'chemical equation', 'coefficient', 'stoichiometry'],
    params: [
      num('eq', 'Equation (0 to 4)', 'المعادلة (0 إلى 4)', 0, 4, 1, 0),
      num('c1', 'Coefficient 1', 'المعامل 1', 1, 9, 1, 2),
      num('c2', 'Coefficient 2', 'المعامل 2', 1, 9, 1, 1),
      num('c3', 'Coefficient 3', 'المعامل 3', 1, 9, 1, 2),
      num('c4', 'Coefficient 4', 'المعامل 4', 1, 9, 1, 1),
    ],
  },
  {
    id: 'limitingReagent', subject: 'chemistry', title: { ar: 'المادة المحددة للتفاعل (سندوتش)', en: 'Limiting reagent (sandwich)' },
    summary: { ar: 'كل سندوتش يحتاج 2 عيش و1 جبنة و1 بسطرمة', en: 'Each sandwich needs 2 bread, 1 cheese and 1 ham' },
    keywords: ['مادة محددة', 'limiting reagent', 'stoichiometry', 'سندوتش', 'sandwich'],
    params: [num('bread', 'Bread', 'العيش', 0, 30, 1, 10), num('cheese', 'Cheese', 'الجبنة', 0, 30, 1, 3), num('ham', 'Ham', 'البسطرمة', 0, 30, 1, 6)],
  },
  {
    id: 'moleConverter', subject: 'chemistry', title: { ar: 'محول المول', en: 'Mole converter' },
    summary: { ar: 'من الجرام إلى المول إلى عدد الجزيئات', en: 'From grams to moles to number of particles' },
    keywords: ['مول', 'كتلة مولية', 'جرام', 'mole', 'molar mass', 'grams', 'Avogadro'],
    params: [num('substance', 'Substance (0 water, 1 NaCl, 2 CO2, 3 glucose)', 'المادة (0 ماء، 1 ملح، 2 ثاني أكسيد الكربون، 3 جلوكوز)', 0, 3, 1, 0), num('grams', 'Mass', 'الكتلة', 0, 500, 0.1, 36, 'g')],
  },
  {
    id: 'molarity', subject: 'chemistry', title: { ar: 'التركيز المولاري والتخفيف', en: 'Molarity and dilution' },
    summary: { ar: 'كتلة الملح والحجم يحددان التركيز، والماء يخففه', en: 'Salt mass and volume set the molarity; added water dilutes it' },
    keywords: ['تركيز', 'مولارية', 'تخفيف', 'molarity', 'dilution', 'concentration', 'mol/L'],
    params: [num('grams', 'Salt mass', 'كتلة الملح', 0, 60, 0.1, 11.7, 'g'), num('volume', 'Solution volume', 'حجم المحلول', 0.1, 1, 0.01, 0.5, 'L'), num('water', 'Water added', 'الماء المضاف', 0, 1, 0.01, 0, 'L')],
  },
  {
    id: 'solubility', subject: 'chemistry', title: { ar: 'منحنيات الذوبان', en: 'Solubility curves' },
    summary: { ar: 'الذوبان يتغير مع الحرارة، والزيادة تبقى صلبة', en: 'Solubility changes with temperature; extra solid stays undissolved' },
    keywords: ['ذوبان', 'مشبع', 'منحنى الذوبان', 'solubility', 'saturated', 'solubility curve', 'KNO3', 'NaCl'],
    params: [num('salt', 'Salt (0 NaCl, 1 KNO3, 2 Ca(OH)2)', 'الملح (0 NaCl، 1 KNO3، 2 Ca(OH)2)', 0, 2, 1, 1), num('temp', 'Temperature', 'الحرارة', 0, 100, 1, 20, '°C'), num('amount', 'Salt added', 'الكمية المضافة', 0, 150, 1, 40, 'g')],
  },
  {
    id: 'titrationIndicator', subject: 'chemistry', title: { ar: 'معايرة حمض بقاعدة مع الكاشف', en: 'Acid-base titration with indicator' },
    summary: { ar: 'أضف الصودا للحمض وشوف لون الكاشف عند نقطة التكافؤ', en: 'Add base to acid and watch the indicator colour at the endpoint' },
    keywords: ['معايرة', 'كاشف', 'تكافؤ', 'فينول فثالين', 'titration', 'indicator', 'endpoint', 'phenolphthalein', 'methyl orange'],
    params: [num('indicator', 'Indicator (0 phenolphthalein, 1 methyl orange, 2 bromothymol blue)', 'الكاشف (0 فينول فثالين، 1 ميثيل برتقالي، 2 أزرق بروموثيمول)', 0, 2, 1, 0), num('added', 'Base added', 'الصودا المضافة', 0, 50, 0.1, 0, 'mL')],
  },
  {
    id: 'bufferSolution', subject: 'chemistry', title: { ar: 'المحلول المنظم', en: 'Buffer solution' },
    summary: { ar: 'حمض الخليك مع خلات الصوديوم يقاوم تغير الـ pH', en: 'Acetic acid with sodium acetate resists pH change' },
    keywords: ['محلول منظم', 'بافر', 'buffer', 'Henderson', 'pKa', 'acetic acid', 'pH'],
    params: [num('acid', 'Acetic acid', 'حمض الخليك', 10, 100, 1, 50, 'mmol'), num('salt', 'Sodium acetate', 'خلات الصوديوم', 10, 100, 1, 50, 'mmol'), num('add', 'Strong acid added', 'الحمض القوي المضاف', 0, 20, 0.1, 0, 'mmol')],
  },
  {
    id: 'maxwellBoltzmann', subject: 'chemistry', title: { ar: 'التصادم وتوزيع ماكسويل-بولتزمان', en: 'Collision theory and Maxwell-Boltzmann' },
    summary: { ar: 'الحرارة ترفع عدد الجزيئات فوق طاقة التنشيط', en: 'Heat raises how many molecules are above the activation energy' },
    keywords: ['ماكسويل بولتزمان', 'طاقة التنشيط', 'تصادم', 'سرعة التفاعل', 'Maxwell-Boltzmann', 'activation energy', 'collision theory', 'reaction rate'],
    params: [num('temp', 'Temperature', 'الحرارة', 200, 800, 1, 300, 'K'), num('ea', 'Activation energy', 'طاقة التنشيط', 0, 100, 1, 50, 'kJ/mol')],
  },
  {
    id: 'energyProfile', subject: 'chemistry', title: { ar: 'مخطط طاقة التفاعل: طارد وماص', en: 'Energy profile: exothermic and endothermic' },
    summary: { ar: 'الحاجز وΔH للتفاعل الطارد والماص', en: 'Barrier and ΔH for exothermic and endothermic reactions' },
    keywords: ['طاقة التفاعل', 'طارد للحرارة', 'ماص للحرارة', 'enthalpy', 'exothermic', 'endothermic', 'energy profile', 'activation'],
    params: [num('ea', 'Activation energy', 'طاقة التنشيط', 20, 200, 1, 80, 'kJ/mol'), num('dh', 'Enthalpy change ΔH', 'التغير في الحرارة ΔH', -150, 150, 1, -60, 'kJ/mol')],
  },
  {
    id: 'chemEquilibrium', subject: 'chemistry', title: { ar: 'الاتزان الكيميائي (N₂O₄ ⇌ 2NO₂)', en: 'Chemical equilibrium (N₂O₄ ⇌ 2NO₂)' },
    summary: { ar: 'الضغط والحرارة يغيران نسبة التفكك في الاتزان', en: 'Pressure and temperature change the dissociation at equilibrium' },
    keywords: ['اتزان', 'كيمياء الاتزان', 'ليشاتلييه', 'equilibrium', 'Le Chatelier', 'Kp', 'N2O4', 'NO2'],
    params: [num('pressure', 'Pressure', 'الضغط', 0.2, 5, 0.01, 1, 'atm'), num('temp', 'Temperature', 'الحرارة', 280, 400, 1, 298, 'K')],
  },
  {
    id: 'calorimetry', subject: 'chemistry', title: { ar: 'قياس الحرارة (المسعر)', en: 'Calorimetry' },
    summary: { ar: 'q = m × c × ΔT للماء في مسعر', en: 'q = m × c × ΔT for water in a calorimeter' },
    keywords: ['حرارة', 'مسعر', 'سعة حرارية', 'calorimetry', 'heat', 'specific heat', 'q = mcΔT'],
    params: [num('mass', 'Water mass', 'كتلة الماء', 50, 500, 1, 200, 'g'), num('heat', 'Heat energy', 'الطاقة الحرارية', 0, 20, 0.1, 5, 'kJ')],
  },
  {
    id: 'gasParticles', subject: 'chemistry', title: { ar: 'نموذج الجسيمات للغازات', en: 'Gas particle model (combined gas law)' },
    summary: { ar: 'الحرارة والحجم يغيران الضغط، وحركة الجسيمات تتبعهم', en: 'Temperature and volume change pressure; particles follow' },
    keywords: ['غاز', 'ضغط', 'حجم', 'حرارة', 'جسيمات', 'gas law', 'particles', 'pressure', 'combined gas law', 'PV/T'],
    params: [num('temp', 'Temperature', 'الحرارة', 200, 500, 1, 300, 'K'), num('volume', 'Volume', 'الحجم', 1, 10, 0.1, 5, 'L'), num('moles', 'Moles of gas', 'عدد مولات الغاز', 0.05, 1, 0.01, 0.2, 'mol')],
  },
  {
    id: 'graham', subject: 'chemistry', title: { ar: 'الانتشار وقانون جراهام', en: "Diffusion and Graham's law" },
    summary: { ar: 'الغاز الخفيف يتسرب أسرع، والسرعة تتناسب عكسيا مع الجذر التربيعي للكتلة', en: 'Lighter gases leak faster; rate is inversely proportional to the square root of the mass' },
    keywords: ['انتشار', 'تسرب', 'جراهام', 'Graham', 'effusion', 'diffusion', 'molar mass', 'hydrogen', 'helium'],
    params: [num('gas', 'Gas (0 H2, 1 He, 2 N2, 3 O2, 4 CO2)', 'الغاز (0 هيدروجين، 1 هيليوم، 2 نيتروجين، 3 أكسجين، 4 ثاني أكسيد الكربون)', 0, 4, 1, 2)],
  },
  {
    id: 'phaseDiagram', subject: 'chemistry', title: { ar: 'مخطط الأطوار للماء', en: 'Water phase diagram' },
    summary: { ar: 'الحرارة والضغط يحددان الطور (صلب، سائل، غاز)', en: 'Temperature and pressure set the phase (solid, liquid, gas)' },
    keywords: ['مخطط الأطوار', 'غليان', 'تجمد', 'phase diagram', 'boiling point', 'melting', 'water', 'vapour pressure'],
    params: [num('temp', 'Temperature', 'الحرارة', -20, 150, 1, 25, '°C'), num('pressure', 'Pressure', 'الضغط', 0.1, 5, 0.01, 1, 'atm')],
  },
  {
    id: 'galvanicCell', subject: 'chemistry', title: { ar: 'الخلية الجلفانية', en: 'Galvanic cell' },
    summary: { ar: 'خلية زنك ونحاس تولد جهدا وتتغير مع التركيز', en: 'A zinc-copper cell makes voltage that changes with concentration' },
    keywords: ['خلية جلفانية', 'بطارية', 'جهد', 'galvanic cell', 'battery', 'voltage', 'Nernst', 'zinc copper', 'electrochemistry'],
    params: [num('zn', 'Zn²⁺ concentration', 'تركيز Zn²⁺', 0.01, 2, 0.01, 1, 'M'), num('cu', 'Cu²⁺ concentration', 'تركيز Cu²⁺', 0.01, 2, 0.01, 1, 'M')],
  },
  {
    id: 'electrolysis', subject: 'chemistry', title: { ar: 'التحليل الكهربائي وفاراداي', en: 'Electrolysis and Faraday' },
    summary: { ar: 'التيار والزمن يحددان كتلة الفلز المترسب', en: 'Current and time set the mass of metal deposited' },
    keywords: ['تحليل كهربائي', 'فاراداي', 'ترسيب', 'electrolysis', 'Faraday', 'electroplating', 'current', 'deposit'],
    params: [num('metal', 'Metal (0 Cu, 1 Ag, 2 Al)', 'الفلز (0 نحاس، 1 فضة، 2 ألومنيوم)', 0, 2, 1, 0), num('current', 'Current', 'التيار', 0.1, 5, 0.1, 1, 'A'), num('minutes', 'Time', 'الزمن', 0, 60, 1, 10, 'min')],
  },
  {
    id: 'organicBuilder', subject: 'chemistry', title: { ar: 'الألكانات والألكينات', en: 'Alkanes and alkenes' },
    summary: { ar: 'تسمية الألكانات والألكينات وعدد الأيزومرات', en: 'Naming alkanes and alkenes and counting isomers' },
    keywords: ['ألكان', 'ألكين', 'تسمية', 'أيزومر', 'alkane', 'alkene', 'naming', 'isomer', 'organic'],
    params: [num('carbons', 'Carbon atoms', 'عدد ذرات الكربون', 1, 8, 1, 4), flag('alkene', 'Alkene (double bond)', 'ألكين (رابطة ثنائية)', false)],
  },
  {
    id: 'polymerization', subject: 'chemistry', title: { ar: 'نمو سلسلة البوليمر', en: 'Polymer chain growth' },
    summary: { ar: 'وحدات المونومر تتصل واحدة تلو الأخرى لتكوين البوليمر', en: 'Monomer units join one by one to form a polymer' },
    keywords: ['بوليمر', 'مونومر', 'بلمرة', 'polymer', 'monomer', 'polymerisation', 'polystyrene', 'chain growth'],
    params: [num('units', 'Monomer units', 'عدد وحدات المونومر', 5, 60, 1, 20)],
  },
  {
    id: 'densityBlock', subject: 'chemistry', title: { ar: 'الكثافة: كتلة في الماء', en: 'Density: a block in water' },
    summary: { ar: 'الكثافة = الكتلة ÷ الحجم، وتحدد هل الكتلة تطفو أو تغرق', en: 'Density = mass ÷ volume decides whether a block floats or sinks' },
    keywords: ['كثافة', 'طفو', 'غرق', 'density', 'float', 'sink', 'mass', 'volume', 'Archimedes'],
    params: [num('mass', 'Mass', 'الكتلة', 10, 500, 1, 100, 'g'), num('volume', 'Volume', 'الحجم', 10, 300, 1, 100, 'cm³')],
  },
];
