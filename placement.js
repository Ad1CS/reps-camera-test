// Tells people how to stand so the camera can see what it needs.
import { JOINTS as J } from './form.js';

/** What's wrong with where the person is standing, or null. Without an exercise, the whole body is needed. */
export function placement(points, measured, exercise = null) {
  if (!points) return 'Step into the picture';
  const seen = i => points[i].visibility >= 0.5;
  const either = name => seen(J[name + 'L']) || seen(J[name + 'R']);
  if (!either('shoulder') || !either('hip')) return 'Step into the picture';
  const missing = (exercise?.needs ?? ['ankle', 'knee', 'elbow', 'wrist']).find(name => !either(name));
  if (missing) return ['ankle', 'knee'].includes(missing) ? 'Step back, I can’t see your feet' : 'Step back, I can’t see your arms';
  if (exercise?.camera.angle === 90 && measured.facing > 0.75) return 'Turn side-on to the phone';
  return null;
}
