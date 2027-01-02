/**
 * Human heart, front view, as a teaching picture: four chambers, the aorta, the pulmonary
 * artery, the vena cava and the pulmonary veins. Red is oxygen-rich blood, blue is
 * oxygen-poor blood. Shapes are close to real, not exact.
 */
import { SceneBuilder, Vec3, rotZ } from '../geom';
import { EduModel, ball, ellipsoid, eduModel, stick } from './kit';

const OXY = '#dc2626'; // oxygen-rich blood: left heart, aorta, pulmonary veins
const DEOXY = '#2563eb'; // oxygen-poor blood: right heart, pulmonary artery, vena cava
const TILT = rotZ(-0.45); // apex points down and to the viewer's left

/** A vessel through the given points, with round joints. */
function tube(b: SceneBuilder, part: string, color: string, pts: Vec3[], r: number): void {
  pts.forEach((p) => ball(b, part, color, p, r, true));
  for (let i = 0; i + 1 < pts.length; i++) stick(b, part, color, pts[i] as Vec3, pts[i + 1] as Vec3, r);
}

function heart(): SceneBuilder {
  const b = new SceneBuilder();
  // Ventricles (thick muscle) and atria (thin-walled chambers above them). The patient's left is on the viewer's right.
  ellipsoid(b, 'left_ventricle', OXY, [0.3, -0.35, 0], [0.5, 0.7, 0.45], TILT);
  ellipsoid(b, 'right_ventricle', DEOXY, [-0.28, -0.3, 0.1], [0.42, 0.6, 0.4], TILT);
  ellipsoid(b, 'left_atrium', OXY, [0.35, 0.58, -0.15], [0.35, 0.28, 0.3]);
  ellipsoid(b, 'right_atrium', DEOXY, [-0.38, 0.55, 0.05], [0.33, 0.28, 0.3]);
  // Aorta: up out of the left ventricle, over the arch, and down behind the heart.
  tube(b, 'aorta', OXY, [[0.25, 0.4, 0.05], [0.3, 1.0, 0], [0.05, 1.3, -0.15], [-0.3, 1.05, -0.25], [-0.35, 0.6, -0.3]], 0.12);
  // Pulmonary artery: out of the right ventricle, splitting towards the two lungs.
  tube(b, 'pulmonary_artery', DEOXY, [[-0.12, 0.38, 0.2], [-0.05, 0.75, 0.25], [0.55, 1.0, -0.05]], 0.1);
  tube(b, 'pulmonary_artery', DEOXY, [[-0.05, 0.75, 0.25], [-0.55, 1.0, -0.2]], 0.1);
  // Vena cava: the large veins bringing oxygen-poor blood into the right atrium.
  tube(b, 'vena_cava', DEOXY, [[-0.4, 0.82, 0], [-0.45, 1.35, -0.05]], 0.12);
  tube(b, 'vena_cava', DEOXY, [[-0.38, 0.27, 0.05], [-0.42, -0.45, -0.1]], 0.13);
  // Pulmonary veins: two from each lung, bringing oxygen-rich blood back to the left atrium.
  tube(b, 'pulmonary_veins', OXY, [[0.6, 0.62, -0.2], [0.9, 0.9, -0.35]], 0.09);
  tube(b, 'pulmonary_veins', OXY, [[0.62, 0.3, -0.25], [0.95, 0.12, -0.4]], 0.09);
  return b;
}

const PARTS = [
  { id: 'left_ventricle', ar: 'البطين الأيسر (دم مؤكسج، أحمر)', en: 'left ventricle (oxygen-rich, red)' },
  { id: 'right_ventricle', ar: 'البطين الأيمن (دم غير مؤكسج، أزرق)', en: 'right ventricle (oxygen-poor, blue)' },
  { id: 'left_atrium', ar: 'الأذين الأيسر', en: 'left atrium' },
  { id: 'right_atrium', ar: 'الأذين الأيمن', en: 'right atrium' },
  { id: 'aorta', ar: 'الأبهر (الشريان الأورطي)', en: 'aorta' },
  { id: 'pulmonary_artery', ar: 'الشريان الرئوي', en: 'pulmonary artery' },
  { id: 'vena_cava', ar: 'الوريد الأجوف', en: 'vena cava' },
  { id: 'pulmonary_veins', ar: 'الأوردة الرئوية', en: 'pulmonary veins' },
];

export const HEART_MODEL: EduModel = eduModel({
  id: 'heart.human',
  ar: 'القلب (الحجرات الأربع)',
  en: 'human heart (four chambers)',
  group: 'biology',
  kw: {
    en: ['heart', 'cardiac', 'four chambers', 'heart chambers', 'ventricle', 'atrium', 'aorta', 'pulmonary artery', 'vena cava', 'pulmonary veins'],
    ar: ['قلب', 'القلب', 'قلبي', 'عضلة القلب', 'الحجرات الأربع', 'البطين', 'الأذين', 'الأبهر', 'الشريان الأورطي', 'الشريان الرئوي', 'الوريد الأجوف', 'الأوردة الرئوية'],
  },
  parts: PARTS,
  clips: [],
  pitch: 0.2,
  shadow: false,
  radius: 1,
  ground: -1,
  build: () => heart(),
});
