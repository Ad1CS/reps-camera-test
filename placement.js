// Tells people how to stand so the camera can see what it needs.
import { JOINTS as J } from './body.js';
import { MOVEMENTS } from './movements.js';

/** What's wrong with where the person is, or null. Without a movement, the whole body is needed. */
export function placement(points, measured, movement = null) {
  const info = movement ? MOVEMENTS[movement] : null;
  if (!points) return 'Step into the picture';
  const seen = i => points[i].visibility >= 0.5;
  const either = name => seen(J[name + 'L']) || seen(J[name + 'R']);
  if (!either('shoulder') || !either('hip')) return 'Step into the picture';
  const missing = (info?.needs ?? ['ankle', 'knee', 'elbow', 'wrist']).find(name => !either(name));
  if (missing) return ['ankle', 'knee'].includes(missing) ? 'Step back, I can’t see your feet' : 'Step back, I can’t see your arms';
  // Only when it's badly off: most movements can still be counted from a poor angle.
  if (info && info.film[0] >= 75 && measured.facing > 0.85 && measured.lean < 50) return 'Turn sideways to the phone';
  if (info && info.film[0] <= 20 && measured.facing < 0.3) return 'Turn to face the phone';
  return null;
}
