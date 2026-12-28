// Poses the 3D body: turns "hands here, feet there, back at this angle" into a position for every bone.
// No browser code. Metres and degrees; x to the person's left, y up, z forward, floor at 0.

export const rad = degrees => degrees * Math.PI / 180;
export const mix = (a, b, t) => a + (b - a) * t;
export const clamp = (v, low = 0, high = 1) => Math.max(low, Math.min(high, v));
export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const length = a => Math.hypot(a[0], a[1], a[2]);
export const norm = a => { const l = length(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const lerp = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const smooth = (v, a, b) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
/** What's left of `a` at a right angle to the unit vector `b`. */
const square = (a, b) => norm(add(a, b, -dot(a, b)));

// Rotations are three columns: where x, y and z end up.
export const turn = (R, v) => [0, 1, 2].map(i => R[0][i] * v[0] + R[1][i] * v[1] + R[2][i] * v[2]);
const times = (A, B) => B.map(column => turn(A, column));
const inverse = R => [0, 1, 2].map(i => [R[0][i], R[1][i], R[2][i]]);
export function around(axis, degrees) {
  const a = norm(axis), c = Math.cos(rad(degrees)), s = Math.sin(rad(degrees));
  return [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map(v => add(add(v.map(x => x * c), cross(a, v), s), a, dot(a, v) * (1 - c)));
}
const frame = (first, second) => { const x = norm(first), z = square(second, x); return [x, cross(z, x), z]; };
/** The rotation that takes one pair of directions to another. */
const between = (from1, from2, to1, to2) => times(frame(to1, to2), inverse(frame(from1, from2)));

function toQuaternion(R) {
  const [[a, b, c], [d, e, f], [g, h, i]] = R, t = a + e + i;
  let q;
  if (t > 0) q = [t + 1, f - h, g - c, b - d];
  else if (a > e && a > i) q = [f - h, 1 + a - e - i, d + b, g + c];
  else if (e > i) q = [g - c, d + b, 1 + e - a - i, h + f];
  else q = [b - d, g + c, h + f, 1 + i - a - e];
  const l = Math.hypot(...q);
  return q.map(v => v / l);
}
const fromQuaternion = ([w, x, y, z]) => {
  const l = Math.hypot(x, y, z);
  return l < 1e-9 ? around([1, 0, 0], 0) : around([x, y, z], 2 * Math.atan2(l, w) * 180 / Math.PI);
};
function halfway(A, B, t) {
  const a = toQuaternion(A);
  let b = toQuaternion(B);
  if (a.reduce((s, v, i) => s + v * b[i], 0) < 0) b = b.map(v => -v);
  return fromQuaternion(a.map((v, i) => mix(v, b[i], t)));
}
/** How far a rotation turns around an axis, in degrees. */
function twist(R, axis) {
  const [w, x, y, z] = toQuaternion(R), angle = 2 * Math.atan2(dot([x, y, z], axis), w) * 180 / Math.PI;
  return angle > 180 ? angle - 360 : angle < -180 ? angle + 360 : angle;
}

/** Bends a two-part limb so its end reaches `goal`, with the middle joint pushed towards `pole`. */
function bend(start, goal, first, second, pole) {
  const line = sub(goal, start), far = length(line), reach = first + second - 0.002;
  const d = clamp(far, Math.abs(first - second) + 0.02, reach), way = norm(line), q = square(pole, way);
  const along = (first ** 2 - second ** 2 + d ** 2) / (2 * d), out = Math.sqrt(Math.max(first ** 2 - along ** 2, 0));
  return { middle: add(add(start, way, along), q, out), end: add(start, way, d), hinge: norm(cross(q, way)), short: Math.max(0, far - reach) };
}

/** Turns of the body: lean forward, then sideways to the left, then turn to the left. */
export const facing = ({ lean = 0, side = 0, turn: yaw = 0 } = {}) => times(around([0, 1, 0], yaw), times(around([0, 0, 1], -side), around([1, 0, 0], lean)));

export class Skeleton {
  constructor({ bones, joints }) {
    this.bones = bones;
    this.rest = joints;
    this.index = Object.fromEntries(bones.map((name, i) => [name, i]));
    const J = joints, far = (a, b) => length(sub(J[a], J[b]));
    this.size = { upper: far('shoulderL', 'elbowL'), fore: far('elbowL', 'wristL'), thigh: far('hipL', 'kneeL'), shin: far('kneeL', 'ankleL'), torso: far('pelvis', 'neck') };
    this.middle = lerp(J.hipL, J.hipR, 0.5);
    this.side = Object.fromEntries(['L', 'R'].map(s => {
      const sign = s === 'L' ? 1 : -1;
      const upper = norm(sub(J['elbow' + s], J['shoulder' + s])), fore = norm(sub(J['wrist' + s], J['elbow' + s])), hand = norm(sub(J['fin1' + s], J['wrist' + s]));
      const thumb = square(sub(J['index' + s], J['pinky' + s]), hand), palm = cross(hand, thumb).map(v => v * sign);
      const thigh = norm(sub(J['knee' + s], J['hip' + s])), shin = norm(sub(J['ankle' + s], J['knee' + s])), foot = sub(J['toe' + s], J['ankle' + s]);
      return [s, { sign, upper, fore, hinge: norm(cross(upper, fore)), hand, thumb, palm, thigh, shin, knee: norm(cross([0, 0, 1], thigh)), foot: norm([foot[0], 0, foot[2]]) }];
    }));
  }

  /** Where points of the chest and the hips end up. Coordinates start between the shoulders, or between the hip joints. */
  torso(pose) {
    const J = this.rest, pelvis = facing(pose.pelvis), chest = facing({ ...pose.pelvis, ...pose.chest });
    const from = (R, pivot, at) => p => add(at, turn(R, sub(p, pivot)));
    const onPelvis = from(pelvis, this.middle, pose.hips), onSpineA = from(halfway(pelvis, chest, 0.33), J.spineA, onPelvis(J.spineA)), onSpineB = from(halfway(pelvis, chest, 0.7), J.spineB, onSpineA(J.spineB));
    const onChest = from(chest, J.chest, onSpineB(J.chest)), shoulders = lerp(J.shoulderL, J.shoulderR, 0.5);
    return { chest: (x, y, z) => onChest(add(shoulders, [x, y, z])), hips: (x, y, z) => onPelvis(add(this.middle, [x, y, z])), chestWay: v => turn(chest, v), hipsWay: v => turn(pelvis, v) };
  }

  /**
   * pose: {
   *   hips: [x, y, z],                 middle between the hip joints
   *   pelvis, chest, head: { lean, side, turn }   chest and head default to the part below
   *   shrug: metres,
   *   hands: { L, R }: { at: grip centre, thumb: direction, elbow: direction it points, hand: direction (optional), open }
   *   feet:  { L, R }: { at: ankle, toe: direction, up: sole normal, knee: direction it points, bend: toes }
   * }
   * Returns { matrices, points, short }: 12 numbers per bone, joint positions, and how far any hand or foot missed its goal.
   */
  solve(pose) {
    const { rest: J, size, index } = this, points = {}, matrices = new Float32Array(this.bones.length * 12);
    let short = 0;
    const set = (bone, R, pivot, at) => {
      const move = sub(at, turn(R, pivot)), i = index[bone] * 12;
      for (let r = 0; r < 3; r++) matrices.set([R[0][r], R[1][r], R[2][r], move[r]], i + r * 4);
      return p => add(turn(R, p), move);
    };
    const pelvis = facing(pose.pelvis), chest = facing({ ...pose.pelvis, ...pose.chest }), head = facing({ ...pose.pelvis, ...pose.chest, ...pose.head });

    const onPelvis = set('pelvis', pelvis, this.middle, pose.hips);
    const onSpineA = set('spineA', halfway(pelvis, chest, 0.33), J.spineA, onPelvis(J.spineA));
    const onSpineB = set('spineB', halfway(pelvis, chest, 0.7), J.spineB, onSpineA(J.spineB));
    const onChest = set('chest', chest, J.chest, onSpineB(J.chest));
    const onNeck = set('neck', halfway(chest, head, 0.5), J.neck, onChest(J.neck));
    const onHead = set('head', head, J.head, onNeck(J.head));
    Object.assign(points, { hips: pose.hips, chest: onChest(J.chest), neck: onChest(J.neck), head: onHead(J.head), top: onHead(J.top), breast: onChest([0, 1.3, 0.13]), back: onChest([0, 1.3, -0.12]), belly: onPelvis([0, 1.0, 0.11]), seat: onPelvis([0, 0.84, -0.1]), upperBack: onChest([0, 1.42, -0.1]) });

    for (const s of ['L', 'R']) {
      const R = this.side[s], { sign } = R;

      // ---------- Arm ----------
      const goal = pose.hands[s], thumb = norm(goal.thumb), pole = goal.elbow;
      let lift = 0, ahead = 0, arm, wrist = goal.at, hand, clav, shoulder;
      for (let round = 0; round < 5; round++) {
        // The shoulder blade follows the arm: up when it's raised, forward when it reaches.
        clav = times(chest, times(around([0, 0, 1], sign * lift), around([0, 1, 0], -sign * ahead)));
        const pivot = onChest(J['clav' + s]);
        shoulder = add(add(pivot, turn(clav, sub(J['shoulder' + s], J['clav' + s]))), turn(chest, [0, 1, 0]), pose.shrug ?? 0);
        arm = bend(shoulder, wrist, size.upper, size.fore, pole);
        const fore = norm(sub(arm.end, arm.middle)), upper = norm(sub(arm.middle, shoulder));
        hand = goal.hand ? square(goal.hand, thumb) : square(fore, thumb);
        // The wrist only bends so far.
        const stray = Math.acos(clamp(dot(hand, fore), -1, 1)) * 180 / Math.PI;
        const most = goal.open ? 88 : 65;
        if (stray > most) hand = norm(lerp(fore, hand, most / stray));
        const palm = cross(hand, thumb).map(v => v * sign);
        wrist = goal.open ? add(goal.at, hand, -0.05) : add(add(goal.at, hand, -0.088), palm, -0.03);
        const local = turn(inverse(chest), upper), raise = Math.acos(clamp(-local[1], -1, 1)) * 180 / Math.PI;
        lift = 30 * smooth(raise, 55, 175);
        ahead = 16 * clamp(local[2], -0.6, 1) * Math.sin(rad(raise));
      }
      short = Math.max(short, arm.short);
      const upper = norm(sub(arm.middle, shoulder)), fore = norm(sub(arm.end, arm.middle));
      const upperTurn = between(R.upper, R.hinge, upper, arm.hinge), foreTurn = between(R.fore, R.hinge, fore, arm.hinge), handTurn = between(R.hand, R.thumb, hand, thumb);
      // Arms can turn further one way than the other. 150 degrees is a turn nobody makes, so that's where the count starts over.
      const wrap = angle => angle * sign > 150 ? angle - 360 * sign : angle;
      const roll = wrap(twist(times(inverse(chest), upperTurn), R.upper)), spin = wrap(twist(times(inverse(foreTurn), handTurn), R.fore));
      const shift = p => add(p, turn(chest, [0, 1, 0]), pose.shrug ?? 0);
      set('clav' + s, clav, J['clav' + s], add(onChest(J['clav' + s]), turn(chest, [0, 1, 0]), (pose.shrug ?? 0) * 0.6));
      const loose = times(around(upper, -roll * 0.75), upperTurn);
      set('delt' + s, halfway(clav, loose, 0.55), J['shoulder' + s], shoulder);
      set('armA' + s, times(around(upper, -roll * 0.45), upperTurn), J['shoulder' + s], shoulder);
      const onArm = set('armB' + s, upperTurn, J['shoulder' + s], shoulder);
      const elbow = onArm(J['elbow' + s]);
      set('foreA' + s, times(around(fore, spin * 0.2), foreTurn), J['elbow' + s], elbow);
      const onFore = set('foreB' + s, times(around(fore, spin * 0.65), foreTurn), J['elbow' + s], elbow);
      const onHand = set('hand' + s, handTurn, J['wrist' + s], onFore(J['wrist' + s]));
      const curl = goal.open ? [8, 10, 6] : [52, 78, 48], axis = cross(hand, cross(hand, thumb).map(v => v * sign));
      let total = 0, on = onHand;
      for (let f = 0; f < 3; f++) on = set(`fin${f + 1}${s}`, times(around(axis, total += curl[f]), handTurn), J[`fin${f + 1}${s}`], on(J[`fin${f + 1}${s}`]));
      const across = goal.open ? 0 : sign * -34, onThumb = set('thu1' + s, times(around(hand, across), handTurn), J['thu1' + s], onHand(J['thu1' + s]));
      set('thu2' + s, times(around(axis, goal.open ? 0 : 42), times(around(hand, across * 1.5), handTurn)), J['thu2' + s], onThumb(J['thu2' + s]));
      Object.assign(points, { ['shoulder' + s]: shift(shoulder), ['elbow' + s]: elbow, ['wrist' + s]: onHand(J['wrist' + s]), ['grip' + s]: add(add(onHand(J['wrist' + s]), hand, 0.088), cross(hand, thumb).map(v => v * sign), 0.03), ['hand' + s]: hand });

      // ---------- Leg ----------
      const step = pose.feet[s], hip = onPelvis(J['hip' + s]), leg = bend(hip, step.at, size.thigh, size.shin, step.knee ?? [sign * 0.12, 0, 1]);
      short = Math.max(short, leg.short);
      const thighTurn = between(R.thigh, R.knee, sub(leg.middle, hip), leg.hinge), shinTurn = between(R.shin, R.knee, sub(leg.end, leg.middle), leg.hinge);
      const onThigh = set('thigh' + s, thighTurn, J['hip' + s], hip), onShin = set('shin' + s, shinTurn, J['knee' + s], onThigh(J['knee' + s]));
      const up = step.up ?? [0, 1, 0], ankle = onShin(J['ankle' + s]), footTurn = between([0, 1, 0], R.foot, up, step.toe ?? [sign * 0.15, 0, 1]);
      const onFoot = set('foot' + s, footTurn, J['ankle' + s], ankle), lateral = turn(footTurn, cross([0, 1, 0], R.foot));
      set('toes' + s, times(around(lateral, -(step.bend ?? 0)), footTurn), J['ball' + s], onFoot(J['ball' + s]));
      Object.assign(points, { ['hip' + s]: hip, ['knee' + s]: onThigh(J['knee' + s]), ['ankle' + s]: ankle, ['ball' + s]: onFoot(J['ball' + s]), ['toe' + s]: onFoot(J['toe' + s]), ['heel' + s]: onFoot(add(J['ankle' + s], [0, -0.05, -0.07])) });
    }
    return { matrices, points, short };
  }
}
