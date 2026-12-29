// "Raise one hand": starts and stops filming from across the room. No browser code.
import { JOINTS as J } from './body.js';

const HOLD_MS = 900;
/** Hands go above the head by themselves in these, so a raised hand can't mean "stop". */
const HANDS_UP = new Set(['pulldown', 'pullup', 'hang', 'legraise', 'straightarm', 'overhead', 'overheadtriceps', 'raise', 'frontraise', 'uprightrow', 'rearfly', 'cablecrunch', 'jack', 'lift', 'thruster', 'slam', 'burpee', 'twist', 'press', 'benchfly', 'pullover', 'skullcrusher', 'quadruped', 'crunch', 'stillhold', 'preacher']);
export const canStopByHand = movement => !HANDS_UP.has(movement);

export class RaisedHand {
  constructor() { this.since = null; this.used = false; }

  /** Lowered hands get it ready again. @returns 0 to 1 while the hand is up, and 1 only once */
  update(points, time) {
    if (!this.#raised(points)) {
      this.since = null;
      this.used = false;
      return 0;
    }
    this.since ??= time;
    if (this.used) return 0;
    const part = Math.min(1, (time - this.since) / HOLD_MS);
    if (part === 1) this.used = true;
    return part;
  }

  #raised(points) {
    if (!points) return false;
    const seen = i => points[i].visibility >= 0.5, high = Math.min(points[J.earL].y, points[J.earR].y);
    if (!seen(J.shoulderL) && !seen(J.shoulderR)) return false;
    const size = Math.abs((points[J.shoulderL].y + points[J.shoulderR].y - points[J.hipL].y - points[J.hipR].y) / 2);
    // Only while standing or sitting up, and only one hand: both up is stretching.
    if (size < 0.06) return false;
    const up = side => seen(J['wrist' + side]) && points[J['wrist' + side]].y < high - size * 0.18 && points[J['elbow' + side]].y < points[J['shoulder' + side]].y + size * 0.15;
    const down = side => !seen(J['wrist' + side]) || points[J['wrist' + side]].y > points[J['shoulder' + side]].y;
    return (up('L') && down('R')) || (up('R') && down('L'));
  }
}
