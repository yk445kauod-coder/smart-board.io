import type { SimMeta } from './types';

type Num = { kind: 'number'; key: string; label: { en: string; ar: string }; min: number; max: number; step: number; default: number; unit?: string };

function num(key: string, en: string, ar: string, min: number, max: number, step: number, def: number, unit?: string): Num {
  return unit ? { kind: 'number', key, label: { en, ar }, min, max, step, default: def, unit } : { kind: 'number', key, label: { en, ar }, min, max, step, default: def };
}

function sim(id: string, title: [string, string], summary: [string, string], keywords: string[], params: Num[]): SimMeta {
  return {
    id,
    subject: 'physics',
    title: { en: title[0], ar: title[1] },
    summary: { en: summary[0], ar: summary[1] },
    keywords,
    params,
  };
}

/** Batch A: mechanics, oscillations, statics, fluids and thermal physics. Offline, 2D unless marked. */
export const META_A: SimMeta[] = [
  sim('netForce', ['Net force (vector sum)', 'المحصلة للقوى'], ['Add two forces as vectors and see the net force.', 'اجمع قوتين كمتجهات وشوف المحصلة.'], ['net force', 'vector', 'محصلة', 'متجهات'], [
    num('f1', 'Force 1', 'القوة الأولى', 0, 100, 1, 40, 'N'),
    num('a1', 'Angle of force 1', 'زاوية القوة الأولى', -180, 180, 1, 0, '°'),
    num('f2', 'Force 2', 'القوة الثانية', 0, 100, 1, 30, 'N'),
    num('a2', 'Angle of force 2', 'زاوية القوة الثانية', -180, 180, 1, 90, '°'),
    num('mass', 'Mass', 'الكتلة', 0.5, 20, 0.5, 4, 'kg'),
  ]),
  sim('surfaceFriction', ['Static and kinetic friction', 'الاحتكاك السكوني والحركي'], ['Push a block and see when friction holds it and when it slides.', 'ادفع كتلة وشوف متى يثبتها الاحتكاك ومتى تنزلق.'], ['friction', 'احتكاك', 'static', 'kinetic', 'سكوني', 'حركي'], [
    num('mass', 'Mass', 'الكتلة', 1, 20, 0.5, 5, 'kg'),
    num('push', 'Push force', 'قوة الدفع', 0, 100, 1, 20, 'N'),
    num('muS', 'Static friction coefficient', 'معامل الاحتكاك السكوني', 0, 1, 0.05, 0.5),
    num('muK', 'Kinetic friction coefficient', 'معامل الاحتكاك الحركي', 0, 1, 0.05, 0.3),
  ]),
  sim('atwood', ['Atwood machine', 'آلة أتوود'], ['Two masses over a pulley. Find the acceleration.', 'كتلتان على بكرة. احسب التسارع.'], ['atwood', 'pulley', 'بكرة', 'أتوود', 'كتلتين'], [
    num('m1', 'Mass 1', 'الكتلة الأولى', 0.5, 10, 0.5, 2, 'kg'),
    num('m2', 'Mass 2', 'الكتلة الثانية', 0.5, 10, 0.5, 3, 'kg'),
    num('pulley', 'Pulley mass', 'كتلة البكرة', 0, 5, 0.5, 0, 'kg'),
  ]),
  sim('newton2', ['Newton second law: cart', 'قانون نيوتن الثاني: العربة'], ['Push a cart with a force and watch speed grow over time.', 'ادفع عربة بقوة وشوف السرعة بتزيد إزاي.'], ['newton', 'second law', 'نيوتن', 'قانون نيوتن الثاني', 'عربة'], [
    num('force', 'Force', 'القوة', 0, 50, 0.5, 10, 'N'),
    num('mass', 'Mass', 'الكتلة', 0.5, 20, 0.5, 4, 'kg'),
  ]),
  sim('circularMotion', ['Circular motion', 'الحركة الدائرية'], ['An object on a circle: centripetal force and acceleration.', 'جسم على دائرة: قوة وتسارع مركزي.'], ['circular', 'centripetal', 'دائرية', 'مركزية', 'دوران'], [
    num('radius', 'Radius', 'نصف القطر', 0.5, 5, 0.1, 2, 'm'),
    num('speed', 'Speed', 'السرعة', 0.5, 10, 0.1, 3, 'm/s'),
    num('mass', 'Mass', 'الكتلة', 0.5, 10, 0.5, 1, 'kg'),
  ]),
  sim('torque', ['Torque and seesaw', 'العزم واللوح المتأرجح'], ['Balance a seesaw with masses and distances.', 'وازن اللوح المتأرجح بالكتل والمسافات.'], ['torque', 'seesaw', 'عزم', 'لوح', 'ترانس'], [
    num('m1', 'Mass 1', 'الكتلة الأولى', 0.5, 10, 0.5, 3, 'kg'),
    num('d1', 'Distance 1', 'المسافة الأولى', 0.5, 4, 0.1, 2, 'm'),
    num('m2', 'Mass 2', 'الكتلة الثانية', 0.5, 10, 0.5, 2, 'kg'),
    num('d2', 'Distance 2', 'المسافة الثانية', 0.5, 4, 0.1, 3, 'm'),
  ]),
  sim('momentInertia', ['Moment of inertia: rolling race', 'عزم القصور الذاتي: سباق التدحرج'], ['Which shape rolls down a slope first?', 'أنهي شكل بينزل المنحدر الأول؟'], ['inertia', 'rolling', 'قصور', 'تدحرج', 'عزم القصور'], [
    num('angle', 'Slope angle', 'زاوية المنحدر', 5, 45, 1, 20, '°'),
  ]),
  sim('skatePark', ['Work and energy: skate park', 'الشغل والطاقة: حديقة التزلج'], ['A skater on a curved track. Kinetic and potential energy.', 'متزلج على مسار منحني. طاقة حركية وكامنة.'], ['skate', 'work energy', 'حديقة التزلج', 'شغل وطاقة'], [
    num('height', 'Release height', 'ارتفاع البداية', 1, 5, 0.1, 3, 'm'),
    num('start', 'Start position', 'موضع البداية', -2, 2, 0.1, -1.5, 'm'),
    num('mass', 'Mass', 'الكتلة', 0.5, 10, 0.5, 2, 'kg'),
  ]),
  sim('shmPhase', ['Simple harmonic motion and phase plot', 'الحركة التوافقية البسيطة ومخطط الطور'], ['A spring mass and its phase plot (position against velocity).', 'كتلة على زنبرك ومخطط الطور (الموضع مقابل السرعة).'], ['shm', 'harmonic', 'phase', 'توافقية', 'طور', 'زنبرك'], [
    num('amp', 'Amplitude', 'السعة', 0.2, 2, 0.1, 1, 'm'),
    num('k', 'Spring constant', 'ثابت الزنبرك', 1, 100, 1, 20, 'N/m'),
    num('mass', 'Mass', 'الكتلة', 0.5, 10, 0.5, 2, 'kg'),
  ]),
  sim('dampedDriven', ['Damped and driven oscillator', 'المتذبذب المخمد والمقسور'], ['Damping and a periodic drive: resonance curve and time response.', 'تخميد وقوة دورية: منحنى الرنين والاستجابة مع الزمن.'], ['damped', 'driven', 'resonance', 'رنين', 'تخميد', 'قسري'], [
    num('damping', 'Damping', 'التخميد', 0, 2, 0.05, 0.2),
    num('drive', 'Drive frequency', 'تردد القوة الدورية', 0.2, 3, 0.05, 1.5, 'rad/s'),
    num('force', 'Drive amplitude', 'سعة القوة الدورية', 0, 2, 0.1, 0.5),
  ]),
  sim('coupledPendulums', ['Coupled pendulums', 'البندولان المرتبطان'], ['Two pendulums joined by a spring. Energy passes between them.', 'بندولان مربوطان بزنبرك. الطاقة تنتقل بينهما.'], ['coupled pendulums', 'مرتبط', 'ازدواج'], [
    num('coupling', 'Coupling strength', 'قوة الربط', 0, 4, 0.1, 1),
    num('angle', 'Starting angle', 'زاوية البداية', 5, 30, 1, 15, '°'),
  ]),
  sim('collisions2D', ['Collisions in two dimensions', 'التصادم في بعدين'], ['Two balls collide on a table. Check momentum and energy.', 'كرتان تتصادمان على سطح. شوف كمية الحركة والطاقة.'], ['collision', 'momentum', 'تصادم', 'كمية الحركة', 'ارتداد'], [
    num('m1', 'Mass 1', 'الكتلة الأولى', 0.5, 5, 0.5, 2, 'kg'),
    num('m2', 'Mass 2', 'الكتلة الثانية', 0.5, 5, 0.5, 2, 'kg'),
    num('restitution', 'Elasticity (e)', 'المرونة (e)', 0, 1, 0.05, 0.8),
    num('speed', 'Speed of ball 1', 'سرعة الكرة الأولى', 0, 10, 0.5, 4, 'm/s'),
    num('aim', 'Aim angle', 'زاوية التصويب', -30, 30, 1, 0, '°'),
  ]),
  sim('projectileDrag', ['Projectile with air drag', 'المقذوف مع مقاومة الهواء'], ['A projectile with and without air resistance.', 'مقذوف بمقاومة هواء وبدونها.'], ['projectile', 'drag', 'مقاومة الهواء', 'مقذوف بمقاومة'], [
    num('speed', 'Launch speed', 'سرعة الإطلاق', 1, 60, 1, 30, 'm/s'),
    num('angle', 'Launch angle', 'زاوية الإطلاق', 5, 85, 1, 45, '°'),
    num('drag', 'Drag coefficient', 'معامل المقاومة', 0, 0.2, 0.005, 0.02),
  ]),
  sim('riverCrossing', ['River crossing and relative velocity', 'عبور النهر والسرعة النسبية'], ['Cross a river with a current. Drift and the best heading.', 'اعبر نهر فيه تيار. الانجراف وأفضل اتجاه.'], ['river', 'current', 'relative', 'نهر', 'تيار', 'سرعة نسبية'], [
    num('boat', 'Boat speed', 'سرعة القارب', 1, 5, 0.1, 3, 'm/s'),
    num('current', 'Current speed', 'سرعة التيار', 0, 4, 0.1, 1.5, 'm/s'),
    num('heading', 'Heading', 'اتجاه التوجيه', -60, 60, 1, 20, '°'),
  ]),
  sim('kepler', ["Kepler's laws and orbits", 'قوانين كبلر والمدارات'], ['Planet orbit shape and equal-area sweeping.', 'شكل مدار الكوكب ومساحات متساوية في أزمنة متساوية.'], ['kepler', 'gravity', 'كبلر', 'جاذبية', 'مدار'], [
    num('ecc', 'Eccentricity', 'الاختلاف المركزي', 0, 0.9, 0.05, 0.5),
  ]),
  sim('springSeriesParallel', ['Springs in series and parallel', 'الزنبركات على التوالي والتوازي'], ['Compare effective spring constants for two springs.', 'قارن الثابت المكافئ لزنبركين.'], ['springs series parallel', 'توالي وتوازي الزنبركات'], [
    num('k1', 'Spring 1 constant', 'ثابت الزنبرك الأول', 5, 200, 5, 40, 'N/m'),
    num('k2', 'Spring 2 constant', 'ثابت الزنبرك الثاني', 5, 200, 5, 80, 'N/m'),
    num('load', 'Load', 'الحمل', 0, 50, 1, 10, 'N'),
  ]),
  sim('buoyancy', ['Buoyancy (Archimedes)', 'الطفو (أرخميدس)'], ['Will an object float? Buoyant force against weight.', 'هل الجسم هيطفو؟ قوة الطفو مقابل الوزن.'], ['buoyancy', 'archimedes', 'طفو', 'أرخميدس', 'كثافة'], [
    num('objDensity', 'Object density', 'كثافة الجسم', 100, 3000, 50, 600, 'kg/m³'),
    num('fluidDensity', 'Fluid density', 'كثافة السائل', 500, 1600, 10, 1000, 'kg/m³'),
    num('volume', 'Volume', 'الحجم', 0.5, 10, 0.5, 2, 'L'),
  ]),
  sim('pascal', ["Pascal's law and hydraulic press", 'قانون باسكال والمكبس الهيدروليكي'], ['Hydraulic pistons and pressure at depth.', 'مكابس هيدروليكية والضغط مع العمق.'], ['pascal', 'hydraulic', 'pressure', 'باسكال', 'هيدروليك', 'ضغط'], [
    num('smallArea', 'Small piston area', 'مساحة المكبس الصغير', 0.5, 10, 0.5, 2, 'cm²'),
    num('bigArea', 'Large piston area', 'مساحة المكبس الكبير', 2, 100, 2, 20, 'cm²'),
    num('force', 'Force on small piston', 'القوة على المكبس الصغير', 1, 300, 1, 50, 'N'),
    num('depth', 'Depth', 'العمق', 0, 10, 0.5, 2, 'm'),
    num('density', 'Fluid density', 'كثافة السائل', 500, 1600, 10, 1000, 'kg/m³'),
  ]),
  sim('bernoulli', ["Bernoulli's principle (Venturi)", 'مبدأ برنولي (فنتوري)'], ['Flow through a narrow pipe: speed goes up, pressure goes down.', 'مرور مائع في ماسورة ضيقة: السرعة تزيد والضغط يقل.'], ['bernoulli', 'venturi', 'flow', 'برنولي', 'فنتوري', 'سريان'], [
    num('flow', 'Flow rate', 'معدل التدفق', 2, 50, 1, 10, 'L/s'),
    num('ratio', 'Area ratio', 'نسبة المساحة', 1, 4, 0.1, 2),
  ]),
  sim('calorimetry', ['Calorimetry: mixing water', 'قياس الحرارة: خلط الماء'], ['Mix hot and cold water and find the final temperature.', 'اخلط ماء ساخن وبارد واحسب درجة الحرارة النهائية.'], ['calorimetry', 'mixing water', 'خلط الماء', 'سعة حرارية'], [
    num('hotMass', 'Hot water mass', 'كتلة الماء الساخن', 0.05, 1, 0.05, 0.2, 'kg'),
    num('hotTemp', 'Hot water temperature', 'حرارة الماء الساخن', 40, 100, 1, 80, '°C'),
    num('coldMass', 'Cold water mass', 'كتلة الماء البارد', 0.05, 1, 0.05, 0.3, 'kg'),
    num('coldTemp', 'Cold water temperature', 'حرارة الماء البارد', 0, 40, 1, 20, '°C'),
    num('cupHeat', 'Cup heat capacity', 'السعة الحرارية للكوب', 0, 1000, 10, 200, 'J/K'),
  ]),
  sim('thermalExpansion', ['Thermal expansion', 'التمدد الحراري'], ['Expansion of a rod when heated. Compare materials.', 'تمدد قضيب عند التسخين. قارن بين المواد.'], ['thermal expansion', 'التمدد الحراري', 'تمدد'], [
    num('material', 'Material (0 steel, 1 aluminium, 2 glass)', 'المادة (0 حديد، 1 ألومنيوم، 2 زجاج)', 0, 2, 1, 0),
    num('length', 'Original length', 'الطول الأصلي', 0.5, 2, 0.1, 1, 'm'),
    num('deltaT', 'Temperature change', 'تغير الحرارة', 0, 200, 5, 50, '°C'),
  ]),
  sim('kineticGas', ['Kinetic theory of gases', 'النظرية الحركية للغازات'], ['Gas molecules in a box. Temperature sets their speed.', 'جزيئات غاز في وعاء. الحرارة تحدد سرعتها.'], ['kinetic', 'gas', 'molecules', 'حركية', 'غاز', 'جزيئات'], [
    num('count', 'Number of molecules', 'عدد الجزيئات', 10, 150, 5, 60),
    num('temp', 'Temperature', 'درجة الحرارة', 100, 600, 10, 300, 'K'),
  ]),
  sim('brownian', ['Brownian motion', 'الحركة البراونية'], ['Random walk of tiny particles and diffusion.', 'مشي عشوائي لجسيمات دقيقة والانتشار.'], ['brownian', 'diffusion', 'براونية', 'انتشار'], [
    num('count', 'Number of particles', 'عدد الجسيمات', 5, 80, 5, 30),
    num('temp', 'Temperature', 'درجة الحرارة', 100, 600, 10, 300, 'K'),
  ]),
  sim('carnotPV', ['Carnot cycle on a PV diagram', 'دورة كارنو على مخطط PV'], ['Carnot cycle: efficiency depends on the two temperatures.', 'دورة كارنو: الكفاءة تعتمد على الحرارتين.'], ['carnot', 'pv', 'heat engine', 'كارنو', 'محرك حراري', 'كفاءة'], [
    num('hotTemp', 'Hot reservoir temperature', 'حرارة المصدر الساخن', 300, 900, 10, 600, 'K'),
    num('coldTemp', 'Cold reservoir temperature', 'حرارة المصدر البارد', 200, 850, 10, 300, 'K'),
  ]),
];
