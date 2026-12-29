// Turns the tracking library's body points into the few numbers that describe a movement. No browser code.

export const JOINTS = {
  earL: 7, earR: 8, shoulderL: 11, shoulderR: 12, elbowL: 13, elbowR: 14, wristL: 15, wristR: 16,
  hipL: 23, hipR: 24, kneeL: 25, kneeR: 26, ankleL: 27, ankleR: 28, heelL: 29, heelR: 30, toeL: 31, toeR: 32,
};
const J = JOINTS;
const SEEN = 0.5;

const sub = (a, b) => [a.x - b.x, a.y - b.y, a.z - b.z];
const size = v => Math.hypot(v[0], v[1], v[2]);
const between = (u, v) => {
  const cos = (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / (size(u) * size(v) || 1);
  return Math.acos(Math.max(-1, Math.min(1, cos))) * 180 / Math.PI;
};

/** Takes the jitter out of a stream of measurements. */
export class Smoother {
  constructor(ms = 90) { this.ms = ms; this.values = null; this.time = null; }

  update(raw, time) {
    if (!raw) {
      if (this.time !== null && time - this.time > 1200) this.values = null;
      return null;
    }
    const weight = this.values ? 1 - Math.exp(-(time - this.time) / this.ms) : 1;
    const next = {};
    for (const key in raw) {
      const value = raw[key], before = this.values?.[key];
      next[key] = value === null || before === null || before === undefined ? value : before + (value - before) * weight;
    }
    this.time = time;
    return (this.values = next);
  }
}

const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 });
export const jointAngle = (a, b, c) => between(sub(a, b), sub(c, b));

/**
 * `world`: 33 body points in metres, y pointing down, from the tracking library. `visibility`: 0 to 1 for each.
 * `picture`: the same points in the picture (0 to 1), and `shape` its width divided by its height.
 * Angles are in degrees, distances in metres. Anything that can't be seen is null.
 */
export function measure(world, visibility, picture = null, shape = 1) {
  const at = (name, side) => world[J[name + side]];
  const seen = (name, side) => visibility[J[name + side]] >= SEEN;
  const angle = (side, a, b, c) => seen(a, side) && seen(b, side) && seen(c, side) ? jointAngle(at(a, side), at(b, side), at(c, side)) : null;
  const result = {};
  /** Both sides on their own, and their average over the sides that can be seen. */
  const both = (key, get) => {
    const left = get('L'), right = get('R');
    result[key + 'L'] = left;
    result[key + 'R'] = right;
    result[key] = left === null ? right : right === null ? left : (left + right) / 2;
  };
  both('elbow', side => angle(side, 'shoulder', 'elbow', 'wrist'));
  both('knee', side => angle(side, 'hip', 'knee', 'ankle'));
  both('hip', side => angle(side, 'shoulder', 'hip', 'knee'));
  /** How far the upper arm is lifted away from the body: 0 hanging, 90 level, 180 overhead. */
  both('arm', side => angle(side, 'hip', 'shoulder', 'elbow'));
  both('ankle', side => angle(side, 'knee', 'ankle', 'toe'));
  both('line', side => angle(side, 'shoulder', 'hip', 'ankle'));
  /** How far the wrists are above the shoulders. */
  both('reach', side => seen('wrist', side) && seen('shoulder', side) ? at('shoulder', side).y - at('wrist', side).y : null);
  /** Ear to shoulder: shorter when the shoulders are pulled up. */
  both('neck', side => seen('ear', side) && seen('shoulder', side) ? at('shoulder', side).y - at('ear', side).y : null);

  const pair = name => seen(name, 'L') && seen(name, 'R') ? size(sub(at(name, 'L'), at(name, 'R'))) : null;
  result.hands = pair('wrist');
  result.knees = pair('knee');
  const feet = pair('ankle');
  result.cave = feet !== null && result.knees !== null ? result.knees / Math.max(feet, 0.05) : null;

  const across = sub(at('hip', 'L'), at('hip', 'R')), step = sub(at('ankle', 'L'), at('ankle', 'R'));
  /** How far one foot is in front of the other. Feet simply being wide apart don't count. */
  result.split = feet === null ? null : Math.abs(step[0] * across[2] - step[2] * across[0]) / (Math.hypot(across[0], across[2]) || 1);

  /** How far the hands are to one side of the hips: positive to the left. */
  const wide = Math.hypot(across[0], across[2]) || 1, hands = mid(at('wrist', 'L'), at('wrist', 'R')), centre = mid(at('hip', 'L'), at('hip', 'R'));
  result.cross = result.hands === null ? null : ((hands.x - centre.x) * across[0] + (hands.z - centre.z) * across[2]) / wide;

  const shoulders = mid(at('shoulder', 'L'), at('shoulder', 'R')), hips = mid(at('hip', 'L'), at('hip', 'R'));
  /** 0 standing tall, 90 lying flat. The library makes up points it can't see, so half a body isn't enough. */
  const either = name => seen(name, 'L') || seen(name, 'R');
  result.lean = either('shoulder') && either('hip') ? between(sub(shoulders, hips), [0, -1, 0]) : null;
  // Small movements like calf raises and shrugs hardly change any angle, but the body visibly rises in the picture.
  // These are heights in the picture; `torso` is the scale to judge them by (see Follower).
  result.torso = result.hipX = result.hipY = result.kneeY = result.wristY = result.wristYL = result.wristYR = null;
  if (picture) {
    const spot = name => {
      const sides = ['L', 'R'].filter(side => seen(name, side)).map(side => picture[J[name + side]]);
      return sides.length ? { x: sides.reduce((sum, p) => sum + p.x, 0) / sides.length, y: sides.reduce((sum, p) => sum + p.y, 0) / sides.length } : null;
    };
    const shoulder = spot('shoulder'), hip = spot('hip');
    if (shoulder && hip) result.torso = Math.hypot((shoulder.x - hip.x) * shape, shoulder.y - hip.y);
    result.hipX = hip ? hip.x * shape : null;
    result.hipY = hip?.y ?? null;
    result.kneeY = spot('knee')?.y ?? null;
    both('wristY', side => seen('wrist', side) ? picture[J['wrist' + side]].y : null);
  }
  const chest = sub(at('shoulder', 'L'), at('shoulder', 'R'));
  /** 1 facing the camera, 0 side-on. */
  result.facing = Math.abs(chest[0]) / (Math.hypot(chest[0], chest[2]) || 1);
  return result;
}
