// The equipment in the animations, built from simple shapes. No browser code.
// Every function returns a list of things for figure.js: { shape, model, ... }.
import { add, cross, dot, length, lerp, norm, sub } from './pose.js';

/** A 4x4 matrix from three axes (with their lengths) and a position. */
const model = (x, y, z, at) => new Float32Array([...x, 0, ...y, 0, ...z, 0, ...at, 1]);
const across = axis => { const a = Math.abs(axis[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], x = norm(cross(a, axis)); return [x, cross(axis, x)]; };
const scale = (v, k) => [v[0] * k, v[1] * k, v[2] * k];

/** A round bar from a to b. */
export function rod(a, b, r = 0.014, more = {}) {
  const y = norm(sub(b, a)), [x, z] = across(y);
  return [{ shape: 'cylinder', model: model(scale(x, r), scale(y, length(sub(b, a)) / 2), scale(z, -r), lerp(a, b, 0.5)), ...more }];
}
/** A flat round thing, like a weight plate. */
export const disc = (at, axis, r, thick, more = {}) => rod(add(at, axis, -thick / 2), add(at, axis, thick / 2), r, more);
export const ball = (at, r, more = {}) => [{ shape: 'ball', model: model([r, 0, 0], [0, r, 0], [0, 0, r], at), ...more }];
/** A cushion. `up` is its normal, `along` the direction of its length (the second size). */
export function pad(at, size, up = [0, 1, 0], along = [0, 0, 1], more = {}) {
  const y = norm(up), z = norm(add(along, y, -dot(along, y))), x = cross(y, z);
  return [{ shape: 'pad', size: [size[0], size[2], size[1]], round: Math.min(0.022, size[2] * 0.45), model: model(x, y, z, at), fill: 'pad', ...more }];
}
export const chain = (...points) => points.slice(1).flatMap((p, i) => rod(points[i], p, 0.022));

export const cable = (a, b) => rod(a, b, 0.0035, { fill: 'ink', thin: 0.35 });
export const band = (a, b) => rod(a, b, 0.011, { fill: 'metal', thin: 0.8 });
/** The column a cable comes from, with its wheel at `at`. */
export function pulley(at, { top = 2.25 } = {}) {
  const out = norm([at[0], 0, at[2]]), foot = add([at[0], 0, at[2]], out, 0.09);
  return [...rod(foot, [foot[0], top, foot[2]], 0.035, { frame: true }), ...disc(at, cross(out, [0, 1, 0]), 0.045, 0.03)];
}

const PLATE = { rings: [0.2, 0.8, 0], fill: 'plate' };
/** A barbell through both hands. */
export function barbell(p, { load = 0.215, reach = 0.98, between = null } = {}) {
  const [a, b] = between ?? [p.gripL, p.gripR], axis = norm(sub(a, b)), middle = lerp(a, b, 0.5), at = k => add(middle, axis, k);
  const things = rod(at(-reach), at(reach), 0.014);
  for (const s of [1, -1]) {
    things.push(...disc(at(s * (reach - 0.17)), axis, load, 0.045, PLATE), ...disc(at(s * (reach - 0.215)), axis, 0.032, 0.03));
  }
  return things;
}
export const ezBar = p => barbell(p, { load: 0.15, reach: 0.62 });
export function dumbbell(at, axis, size = 1) {
  const a = norm(axis), things = rod(add(at, a, -0.09), add(at, a, 0.09), 0.015);
  for (const s of [1, -1]) things.push(...disc(add(at, a, s * 0.108 * size), a, 0.062 * size, 0.06 * size, { rings: [0.35, 0, 0], fill: 'dumbbell' }));
  return things;
}
export const dumbbells = (p, pose) => ['L', 'R'].filter(s => !pose.hands[s].open && !pose.hands[s].empty).flatMap(s => dumbbell(p['grip' + s], pose.hands[s].thumb));
/** Hangs from its handle, which points along `axis`. `down` is where the weight is. */
export function kettlebell(at, axis, down) {
  const y = scale(norm(down), -1), x = norm(axis), z = cross(x, y);
  return [{ shape: 'hoop', size: 0.2, part: 0.72, model: model(scale(x, 0.072), scale(y, 0.085), scale(z, 0.072), add(at, y, -0.082)), fill: 'kettlebell' }, ...ball(add(at, y, -0.225), 0.1, { fill: 'kettlebell' })];
}
/** The straight, V-shaped or rope handles of a cable machine. */
export const straightBar = (p, half = 0.3) => { const axis = norm(sub(p.gripL, p.gripR)), middle = lerp(p.gripL, p.gripR, 0.5); return rod(add(middle, axis, -half), add(middle, axis, half), 0.014); };
export const handle = (at, axis) => rod(add(at, norm(axis), -0.065), add(at, norm(axis), 0.065), 0.016);

/** A weight plate held in the hands. */
export const plate = (at, axis, r = 0.19) => disc(at, axis, r, 0.045, PLATE);
/** A bar you stand inside, with the handles at your sides. */
export function trapBar(p) {
  const y = (p.gripL[1] + p.gripR[1]) / 2, z = (p.gripL[2] + p.gripR[2]) / 2, ring = [[0.6, 0], [0.32, 0.34], [-0.32, 0.34], [-0.6, 0], [-0.32, -0.34], [0.32, -0.34]].map(([a, b]) => [a, y, z + b]);
  return [...ring.flatMap((a, i) => rod(a, ring[(i + 1) % 6], 0.016)), ...[1, -1].flatMap(s => [...rod([s * 0.32, y, z - 0.34], [s * 0.32, y, z + 0.34], 0.017), ...rod([s * 0.6, y, z], [s * 0.96, y, z], 0.022), ...disc([s * 0.76, y, z], [1, 0, 0], 0.215, 0.045, PLATE)])];
}
/** A bar with one end in a joint on the floor. `hand`: where it's held, `far`: the joint. */
export function landmine(hand, far) {
  const way = norm(sub(hand, far));
  return [...rod(far, add(hand, way, 0.1), 0.017), ...disc(add(hand, way, -0.2), way, 0.17, 0.045, PLATE), ...pad([far[0], 0.03, far[2]], [0.24, 0.24, 0.06])];
}
export const wheel = p => { const m = lerp(p.gripL, p.gripR, 0.5); return [...rod(add(m, [-0.15, 0, 0]), add(m, [0.15, 0, 0]), 0.016), ...disc(m, [1, 0, 0], 0.1, 0.05, { fill: 'dumbbell' })]; };
/** Something soft that hangs or waves, through all points. */
export const rope = (points, r = 0.012, more = {}) => points.slice(1).flatMap((point, i) => rod(points[i], point, r, { fill: 'dumbbell', ...more }));

// ---------- Furniture ----------

export const legs = (...feet) => feet.flatMap(([x, y, z]) => rod([x, 0, z], [x, y, z], 0.022));
/** A flat bench, long in the z direction. */
export const flatBench = (z0 = -0.72, z1 = 0.42, top = 0.42) => [...pad([0, top - 0.035, (z0 + z1) / 2], [0.29, z1 - z0, 0.07]), ...legs([0, top - 0.07, z0 + 0.14], [0, top - 0.07, z1 - 0.14]), ...rod([-0.2, 0.022, z0 + 0.14], [0.2, 0.022, z0 + 0.14], 0.022), ...rod([-0.2, 0.022, z1 - 0.14], [0.2, 0.022, z1 - 0.14], 0.022)];
/** A seat with a back rest that leans back by `lean` degrees. `at`: where the two meet. */
export function chair(at, lean, { back = 0.78, seat = 0.36, wide = 0.31, base = true } = {}) {
  const a = lean * Math.PI / 180, along = [0, Math.cos(a), -Math.sin(a)], front = [0, Math.sin(a), Math.cos(a)];
  const things = [...pad(add(add(at, [0, -0.035, 0]), [0, 0, seat / 2]), [wide, seat, 0.07]), ...pad(add(add(at, along, back / 2 + 0.01), front, -0.035), [wide, back, 0.07], front, along)];
  if (base) things.push(...legs([at[0], at[1] - 0.07, at[2] + seat * 0.55]), ...rod(add(at, along, back * 0.55).map((v, i) => i === 2 ? v - 0.06 : v), [at[0], 0.022, at[2] - 0.28 - back * Math.sin(a) * 0.5], 0.022), ...rod([at[0], 0.022, at[2] - 0.36 - back * Math.sin(a) * 0.5], [at[0], 0.022, at[2] + seat], 0.022), ...rod([at[0] - 0.22, 0.022, at[2] + seat], [at[0] + 0.22, 0.022, at[2] + seat], 0.022));
  return things;
}
/** The two rails of a Smith machine, with the bar between them. */
export function smith(p) {
  const y = (p.gripL[1] + p.gripR[1]) / 2, z = (p.gripL[2] + p.gripR[2]) / 2;
  return [...barbell(p, { reach: 1.0 }), ...[1, -1].flatMap(s => [...rod([s * 0.66, 0, z], [s * 0.66, 2.2, z], 0.02, { frame: true }), ...disc([s * 0.66, y, z], [0, 1, 0], 0.036, 0.07)])];
}
