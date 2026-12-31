// Prints model metadata (ids, Arabic and English labels, parts, clips, camera pitch) as JSON for the bake driver.
import { MODELS } from '../../services/ai/teacherAgent/model3d/models';

process.stdout.write(
  JSON.stringify(MODELS.map((m) => ({ id: m.id, ar: m.ar, en: m.en, parts: m.parts, clips: m.clips, pitch: m.pitch }))),
);
