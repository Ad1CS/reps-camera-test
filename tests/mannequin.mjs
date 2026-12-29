// A posable 3D person, for tests only. It performs every kind of movement so the measuring, counting and
// detection can be checked from any camera angle, and it can be drawn so the real tracking library can watch it.
// Metres. x is forward, y is up, z is to the person's left. `d` goes from 0 (start) to 1 (hardest point).
import { JOINTS as J } from '../body.js';

const rad = degrees => degrees * Math.PI / 180;
const mix = (a, b, t) => a + (b - a) * t;
const add = (p, v, k) => [p[0] + v[0] * k, p[1] + v[1] * k, p[2] + v[2] * k];
const L = { torso: 0.5, upper: 0.29, fore: 0.27, thigh: 0.43, shin: 0.43 };

/**
 * lean: 0 upright, 90 face down, -90 on the back. side: bend to the left.
 * upper, fore: [forward, out] angles of the arm from hanging along the body. fore may be 'up' or 'down' (gravity).
 * thigh, shin: [forward, out] from straight down. foot: 0 flat, positive with the heel raised.
 * Anything may be given as { l, r } to differ between sides.
 */
export function build(pose) { return pose.point ? pose : assemble(pose); }
function assemble({ pelvis = [0, 0.94, 0], lean = 0, side = 0, upper = [5, 5], fore = upper, thigh = [0, 4], shin = [0, 2], foot = 0, shrug = 0 }) {
  const a = rad(lean), b = rad(side);
  const up = [Math.sin(a) * Math.cos(b), Math.cos(a) * Math.cos(b), Math.sin(b)], ahead = [Math.cos(a), -Math.sin(a), 0];
  const out = [0, -Math.sin(b), Math.cos(b)];
  const point = {};
  const of = (value, s) => value && typeof value === 'object' && !Array.isArray(value) ? value[s === 1 ? 'l' : 'r'] : value;
  const chest = add(pelvis, up, L.torso + shrug);
  for (const s of [1, -1]) {
    const S = s === 1 ? 'L' : 'R';
    const arm = value => {
      if (value === 'up') return [0, 1, 0];
      if (value === 'down') return [0, -1, 0];
      const [f, o] = value.map(rad);
      return [0, 1, 2].map(i => (-up[i] * Math.cos(f) + ahead[i] * Math.sin(f)) * Math.cos(o) + out[i] * s * Math.sin(o));
    };
    const leg = value => { const [f, o] = value.map(rad); return [Math.sin(f) * Math.cos(o), -Math.cos(f) * Math.cos(o), s * Math.sin(o)]; };
    const shoulder = point['shoulder' + S] = add(chest, out, s * 0.18);
    const elbow = point['elbow' + S] = add(shoulder, arm(of(upper, s)), L.upper);
    point['wrist' + S] = add(elbow, arm(of(fore, s)), L.fore);
    const hip = point['hip' + S] = add(pelvis, [0, 0, 1], s * 0.1);
    const knee = point['knee' + S] = add(hip, leg(of(thigh, s)), L.thigh);
    const down = leg(of(shin, s));
    const ankle = point['ankle' + S] = add(knee, down, L.shin);
    // The foot points forward, at a right angle to the shin when flat.
    const ahead2 = [-down[1], down[0], 0], tilt = rad(of(foot, s));
    const sole = [0, 1, 2].map(i => ahead2[i] * Math.cos(tilt) + down[i] * Math.sin(tilt));
    point['toe' + S] = add(add(ankle, sole, 0.16), down, 0.05);
    point['heel' + S] = add(add(ankle, sole, -0.05), down, 0.05);
    point['ear' + S] = add(add(add(pelvis, up, L.torso + 0.21), out, s * 0.075), ahead, 0.02);
  }
  point.head = add(add(pelvis, up, L.torso + 0.22), ahead, 0.03);
  point.nose = add(point.head, ahead, 0.11);
  return { point, up, ahead, out };
}

const seated = { pelvis: [0, 0.5, 0], thigh: [88, 8], shin: [0, 4] };
const onBack = { pelvis: [0, 0.45, 0], lean: -90, thigh: [75, 12], shin: [-5, 8] };
const standLegs = (d, knee, shin) => ({ thigh: [knee * d, 8], shin: [-shin * d, 6] });
const standOn = (thigh, shin) => 0.08 + Math.cos(rad(thigh)) * 0.43 + Math.cos(rad(shin)) * 0.43;

/** One pose function per movement; names match movements.js. `fault` performs a typical mistake. */
export const POSES = {
  squat: (d, fault) => { const k = fault === 'depth' ? 0.5 : 1; return { pelvis: [0, standOn(76 * d * k, 26 * d * k), 0], lean: mix(4, fault === 'chest' ? 66 : 36, d), upper: [-15, 35], fore: [150, 20], ...standLegs(d * k, 76, 26) }; },
  legpress: (d, fault) => { const k = fault === 'depth' ? 0.4 : 1; return { pelvis: [0, 0.35, 0], lean: -52, upper: [15, 12], thigh: [mix(128, 166, d * k), 8], shin: [mix(124, 76, d * k), 6], foot: 0 }; },
  lunge: d => ({ pelvis: [0, mix(0.86, 0.5, d), 0], lean: mix(2, 6, d), upper: [0, 6], fore: [5, 5], thigh: { l: [mix(22, 86, d), 3], r: [mix(-18, 4, d), 3] }, shin: { l: [mix(12, -4, d), 2], r: [mix(-28, -84, d), 2] }, foot: { l: 0, r: 45 } }),
  hinge: (d, fault) => { const s = fault === 'squat'; return { pelvis: [0, standOn(mix(0, s ? 74 : 40, d), mix(0, s ? 30 : 8, d)), 0], lean: mix(0, s ? 42 : 74, d), upper: 'down', fore: 'down', thigh: [mix(0, s ? 74 : 40, d), 6], shin: [mix(0, s ? -30 : -8, d), 4] }; },
  thrust: d => ({ pelvis: [0, mix(0.2, 0.42, d), 0], lean: mix(-48, -88, d), upper: [20, 15], fore: [30, 10], thigh: [mix(128, 92, d), 10], shin: [mix(-18, 2, d), 6] }),
  legcurl: d => ({ pelvis: [0, 0.6, 0], lean: 88, upper: [120, 20], fore: [60, 0], thigh: [-88, 5], shin: [mix(-90, -205, d), 5] }),
  seatedcurl: d => ({ ...seated, lean: -12, upper: [15, 12], fore: [40, 5], shin: [mix(82, -12, d), 5] }),
  legextension: d => ({ ...seated, lean: -12, upper: [5, 15], fore: [20, 8], shin: [mix(-8, 82, d), 5] }),
  calf: d => ({ pelvis: [0, 0.94 + 0.09 * d, 0], upper: [15, 20], fore: [120, 10], foot: mix(-14, 34, d) }),
  abduction: d => ({ ...seated, lean: -14, upper: [5, 15], fore: [30, 5], thigh: [84, mix(4, 42, d)], shin: [0, mix(4, 20, d)] }),
  kickback: d => ({ lean: mix(10, 22, d), upper: [70, 8], fore: [80, 5], thigh: { l: [0, 3], r: [mix(5, -42, d), 3] }, shin: { l: [0, 2], r: [mix(0, -50, d), 2] } }),
  press: (d, fault) => ({ ...onBack, upper: mixDir([90, 4], [12, 66], fault === 'depth' ? d * 0.45 : d), fore: 'up' }),
  adduction: d => POSES.abduction(1 - d),
  seatedcalf: d => ({ ...seated, thigh: [90 + 9 * d, 6], shin: [0, 4], foot: mix(-10, 28, d), lean: 6, upper: [35, 8], fore: [70, 5] }),
  chestpress: d => ({ ...seated, lean: -8, upper: [mix(-6, 82, d), mix(48, 8, d)], fore: [mix(84, 86, d), 0] }),
  machineextension: d => ({ ...seated, lean: 4, upper: [62, 6], fore: [mix(176, 74, d), 3] }),
  pullup: d => ({ pelvis: [0, mix(1.0, 1.3, d), 0], lean: mix(-2, -10, d), upper: mixDir([170, 22], [16, 46], d), fore: mixDir([174, 14], [160, 16], d), thigh: [8, 4], shin: [-55, 3] }),
  bentrow: (d, fault) => ({ pelvis: [-0.1, 0.84, 0], lean: fault === 'swing' ? mix(72, 34, d) : 62, thigh: [26, 6], shin: [-12, 4], upper: [mix(64, -26, d), 14], fore: 'down' }),
  reversefly: d => ({ ...seated, lean: 6, upper: mixDir([86, 4], [84, 84], d), fore: mixDir([88, 0], [86, 76], d) }),
  trikickback: d => ({ pelvis: [-0.1, 0.84, 0], lean: 64, thigh: [26, 6], shin: [-12, 4], upper: [-8, 6], fore: [mix(74, -4, d), 3] }),
  cablecrunch: d => ({ pelvis: [0, 0.5, 0], lean: mix(14, 74, d), upper: [130, 22], fore: [215, -20], thigh: [6, 6], shin: [-88, 3] }),
  rollout: d => ({ pelvis: [mix(0, 0.28, d), mix(0.52, 0.36, d), 0], lean: mix(58, 80, d), upper: [mix(62, 150, d), 5], fore: [mix(62, 150, d), 4], thigh: [mix(-4, -38, d), 5], shin: [-88, 3] }),
  pushup: (d, fault) => ({ pelvis: [0, mix(0.42, 0.24, fault === 'depth' ? d * 0.4 : d) - (fault === 'line' ? 0.14 : 0), 0], lean: mix(70, 84, d) + (fault === 'line' ? -16 : 0), upper: mixDir([78, 8], [4, 52], fault === 'depth' ? d * 0.4 : d), fore: 'down', thigh: [mix(-70, -84, d) - (fault === 'line' ? 14 : 0), 3], shin: [mix(-70, -84, d) - (fault === 'line' ? 14 : 0), 2], foot: 50 }),
  dip: d => ({ lean: mix(8, 24, d), pelvis: [0, mix(1.15, 0.9, d), 0], upper: [mix(-4, -62, d), 12], fore: 'down', thigh: [10, 5], shin: [-60, 3] }),
  overhead: (d, fault) => ({ lean: fault === 'lean' ? mix(0, -24, d) : -2, upper: mixDir([40, 45], [170, 12], fault === 'lockout' ? d * 0.6 : d), fore: 'up' }),
  pulldown: d => ({ ...seated, lean: mix(-4, -14, d), upper: mixDir([168, 18], [14, 42], d), fore: mixDir([172, 14], [150, 22], d) }),
  row: (d, fault) => ({ ...seated, thigh: [80, 8], shin: [55, 5], lean: fault === 'swing' ? mix(28, -28, d) : mix(6, -6, d), upper: [mix(80, -34, d), 14], fore: [mix(82, 72, d), 4] }),
  fly: d => ({ lean: 14, upper: mixDir([40, 78], [62, 2], d), fore: mixDir([68, 66], [78, -14], d) }),
  benchfly: d => ({ ...onBack, upper: mixDir([88, 6], [70, 80], d), fore: mixDir([92, 0], [92, 62], d) }),
  rearfly: d => ({ lean: 70, pelvis: [-0.1, 0.86, 0], thigh: [24, 6], shin: [-14, 4], upper: mixDir([72, 6], [84, 78], d), fore: mixDir([80, 0], [88, 70], d) }),
  raise: (d, fault) => ({ lean: fault === 'swing' ? mix(12, -16, d) : 0, upper: [12, mix(8, 88, d)], fore: [20, mix(8, 84, d)] }),
  frontraise: d => ({ upper: [mix(4, 92, d), 6], fore: [mix(10, 96, d), 2] }),
  uprightrow: d => ({ upper: [mix(8, 26, d), mix(6, 86, d)], fore: mixDir([14, -8], [40, -48], d) }),
  shrug: d => ({ upper: [2, 9], fore: [6, 6], shrug: 0.075 * d }),
  curl: (d, fault) => ({ lean: fault === 'lean' ? mix(0, -24, d) : 1, upper: [fault === 'elbow' ? mix(3, 60, d) : 4, 6], fore: [mix(10, 142, d) + (fault === 'elbow' ? 45 * d : 0), 4] }),
  preacher: d => ({ ...seated, lean: 14, upper: [58, 5], fore: [mix(66, 178, d), 3] }),
  pushdown: (d, fault) => ({ lean: 8, upper: [fault === 'elbow' ? mix(45, 5, d) : 8, 6], fore: [mix(112, 12, d), 3] }),
  overheadtriceps: d => ({ upper: [172, 10], fore: [mix(176, 292, d), 5] }),
  skullcrusher: d => ({ ...onBack, upper: [96, 6], fore: [mix(96, 206, d), 4] }),
  pullover: d => ({ ...onBack, upper: [mix(92, 172, d), 5], fore: [mix(96, 178, d), 3] }),
  straightarm: d => ({ lean: 16, upper: [mix(140, 12, d), 6], fore: [mix(142, 16, d), 4] }),
  crunch: d => ({ pelvis: [0, 0.1, 0], lean: mix(-88, -44, d), upper: [140, 40], fore: [230, -20], thigh: [130, 6], shin: [-35, 4] }),
  legraise: d => ({ pelvis: [0, 1.1, 0], upper: [176, 10], fore: 'up', thigh: [mix(2, 92, d), 4], shin: [mix(0, 78, d), 3] }),
  sidebend: d => ({ side: mix(-2, 32, d), upper: [2, 8], fore: [4, 5] }),
  twist: d => { const z = mix(38, -38, d); return { ...seated, lean: -26, upper: { l: [48, z], r: [48, -z] }, fore: { l: [70, z], r: [70, -z] } }; },
  quadruped: d => ({ pelvis: [0, 0.5, 0], lean: 86, upper: [84, 4], fore: 'down', thigh: { l: [mix(0, -88, d), 3], r: [0, 3] }, shin: { l: [mix(-88, -90, d), 2], r: [-88, 2] } }),
  tip: d => ({ pelvis: [0.42 * Math.sin(rad(56 * d)), 0.1 + 0.42 * Math.cos(rad(56 * d)), 0], lean: 56 * d, upper: [40, 10], fore: [110, 0], thigh: [-56 * d, 4], shin: [-88, 2] }),
  hyper: d => ({ pelvis: [0, 0.95, 0], lean: 88, upper: [60, 12], fore: [80, 0], thigh: [mix(4, -90, d), 5], shin: [mix(4, -90, d), 4] }),
  legside: d => ({ thigh: { l: [0, mix(3, 40, d)], r: [0, 3] }, shin: { l: [0, mix(2, 40, d)], r: [0, 2] }, upper: [20, 25], fore: [80, -10] }),
  climb: d => ({ pelvis: [0, 0.42, 0], lean: 72, upper: [76, 5], fore: 'down', thigh: { l: [mix(-72, 44, d), 3], r: [-72, 3] }, shin: { l: [mix(-72, -76, d), 2], r: [-72, 2] } }),
  jack: d => ({ thigh: [0, mix(3, 22, d)], shin: [0, mix(2, 22, d)], upper: [6, mix(8, 160, d)], fore: [8, mix(8, 166, d)] }),
  burpee: d => ({ pelvis: [0, mix(0.94, 0.3, d), 0], lean: mix(0, 82, d), upper: [mix(160, 78, d), 8], fore: [mix(168, 80, d), 4], thigh: [mix(0, -80, d), 4], shin: [mix(0, -82, d), 3] }),
  lift: d => ({ pelvis: [0, mix(0.6, 0.94, d), 0], lean: mix(56, 0, d), thigh: [mix(66, 0, d), 6], shin: [mix(-26, 0, d), 4], upper: mixDir([56, 8], [52, 12], d), fore: d < 0.5 ? mixDir([56, 4], [90, 4], d * 2) : mixDir([90, 4], [168, 6], d * 2 - 1) }),
  thruster: d => ({ pelvis: [0, standOn(76 * (1 - d), 26 * (1 - d)), 0], lean: mix(20, 0, d), ...standLegs(1 - d, 76, 26), upper: mixDir([62, 10], [172, 10], d), fore: mixDir([172, 6], [176, 6], d) }),
  slam: d => ({ pelvis: [0, mix(0.98, 0.62, d), 0], lean: mix(-4, 62, d), thigh: [mix(0, 62, d), 6], shin: [mix(0, -20, d), 4], upper: [mix(172, 58, d), 8], fore: [mix(176, 60, d), 2] }),
};

/** Somewhere between two poses, for walking up to a machine and getting into position. */
export function between(from, to, t) {
  const a = from.point ? from : build(from), b = to.point ? to : build(to);
  const blend = (p, q) => p.map((v, i) => mix(v, q[i], t));
  const unit = v => { const n = Math.hypot(...v) || 1; return v.map(x => x / n); };
  return { point: Object.fromEntries(Object.keys(a.point).map(key => [key, blend(a.point[key], b.point[key])])), up: unit(blend(a.up, b.up)), ahead: unit(blend(a.ahead, b.ahead)), out: unit(blend(a.out, b.out)) };
}

/** Moves an arm along the shortest path between two [forward, out] directions. */
function mixDir(from, to, t) { return [mix(from[0], to[0], t), mix(from[1], to[1], t)]; }

/** What the tracking library would report if it were perfect. `angle`: 0 seen from the front, 90 from the side. */
export function points(pose, { angle = 45, noise = 0, hideFar = false } = {}) {
  const { point } = build(pose), a = rad(angle), picture = Array(33).fill({ x: 0.5, y: 0.5 });
  const world = Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0 })), visibility = Array(33).fill(0.95);
  const jitter = () => (Math.random() - 0.5) * 2 * noise;
  const centre = [0, 1, 2].map(i => (point.hipL[i] + point.hipR[i]) / 2);
  for (const [name, index] of Object.entries(J)) {
    const [x, y, z] = point[name].map((v, i) => v - centre[i]);
    world[index] = { x: z * Math.cos(a) - x * Math.sin(a) + jitter(), y: -y + jitter(), z: -(x * Math.cos(a) + z * Math.sin(a)) + jitter() };
    picture[index] = { x: 0.5 + (point[name][2] * Math.cos(a) - point[name][0] * Math.sin(a) + jitter()) / 3, y: 0.95 - (point[name][1] + jitter()) / 2.6 };
    if (hideFar && name.endsWith('R')) visibility[index] = 0.1;
  }
  return [world, visibility, picture, 3 / 2.6];
}

// ---------- Drawing ----------

const SKIN = '#c78f6b', SHIRT = '#eceae4', SHORTS = '#27324a', SHOE = '#fafafa', HAIR = '#2b1b13';

/** Draws the person as an SVG picture, `width` x `height` pixels, standing in a plain room. */
/** `fit`: poses that all have to stay in the picture, so the camera doesn't move during a rep. */
export function draw(pose, { angle = 45, width = 960, height = 720, fit = [pose] } = {}) {
  const { point, ahead, out } = build(pose), a = rad(angle);
  const view = p => [p[2] * Math.cos(a) - p[0] * Math.sin(a), p[1], p[0] * Math.cos(a) + p[2] * Math.sin(a)];
  const all = fit.flatMap(p => Object.values(build(p).point)).map(view);
  const lowX = Math.min(...all.map(p => p[0])), highX = Math.max(...all.map(p => p[0]));
  const highY = Math.max(...all.map(p => p[1])), lowY = Math.min(...all.map(p => p[1]), 0.02);
  const scale = Math.min(width * 0.78 / Math.max(highX - lowX + 0.3, 0.8), height * 0.82 / Math.max(highY - lowY + 0.25, 1));
  const X = p => width / 2 + (p[0] - (lowX + highX) / 2) * scale, Y = p => height * 0.92 - (p[1] - lowY + 0.05) * scale;
  const shapes = [];
  const capsule = (p, q, r1, r2, color, bias = 0) => {
    const [u, v] = [view(p), view(q)], x1 = X(u), y1 = Y(u), x2 = X(v), y2 = Y(v), R1 = r1 * scale, R2 = r2 * scale, depth = (u[2] + v[2]) / 2 + bias;
    const shade = Math.max(0.72, Math.min(1, 0.92 + depth * 0.45)), dist = Math.hypot(x2 - x1, y2 - y1);
    let body = `<circle cx="${x1}" cy="${y1}" r="${R1}"/><circle cx="${x2}" cy="${y2}" r="${R2}"/>`;
    if (dist > Math.abs(R1 - R2)) {
      const base = Math.atan2(y2 - y1, x2 - x1), turn = Math.acos((R1 - R2) / dist), e = (x, y, r, s) => `${x + Math.cos(base + s * turn) * r},${y + Math.sin(base + s * turn) * r}`;
      body += `<polygon points="${e(x1, y1, R1, 1)} ${e(x2, y2, R2, 1)} ${e(x2, y2, R2, -1)} ${e(x1, y1, R1, -1)}"/>`;
    }
    shapes.push([depth, `<g fill="${color}" style="filter:brightness(${shade})">${body}</g>`]);
  };
  const part = (p, q, t) => p.map((v, i) => mix(v, q[i], t));
  for (const S of ['L', 'R']) {
    const g = name => point[name + S];
    capsule(g('hip'), g('knee'), 0.092, 0.06, SKIN); capsule(g('hip'), part(g('hip'), g('knee'), 0.6), 0.1, 0.085, SHORTS, 0.01);
    capsule(g('knee'), g('ankle'), 0.058, 0.038, SKIN); capsule(g('heel'), g('toe'), 0.045, 0.032, SHOE, 0.005);
    capsule(g('shoulder'), g('elbow'), 0.055, 0.042, SKIN, 0.01); capsule(g('shoulder'), part(g('shoulder'), g('elbow'), 0.45), 0.064, 0.056, SHIRT, 0.015);
    capsule(g('elbow'), g('wrist'), 0.041, 0.03, SKIN, 0.012); capsule(g('wrist'), add(g('wrist'), g('wrist').map((v, i) => v - g('elbow')[i]), 0.28), 0.034, 0.032, SKIN, 0.014);
    capsule(g('shoulder'), g('hip'), 0.085, 0.085, SHIRT);
  }
  const waist = part(point.hipL, point.hipR, 0.5), neck = part(point.shoulderL, point.shoulderR, 0.5);
  capsule(waist, neck, 0.115, 0.12, SHIRT, 0.012); capsule(waist, waist, 0.115, 0.115, SHORTS, 0.013); capsule(neck, point.head, 0.055, 0.055, SKIN);
  const face = (f, s, u) => add(add(add(point.head, ahead, f), out, s), out.map((_, i) => [ahead[1] * out[2] - ahead[2] * out[1], ahead[2] * out[0] - ahead[0] * out[2], ahead[0] * out[1] - ahead[1] * out[0]][i]), -u);
  capsule(add(point.head, ahead, -0.025), add(point.head, ahead, -0.02), 0.1, 0.1, HAIR, -0.02); capsule(point.head, face(0.02, 0, -0.05), 0.092, 0.08, SKIN, 0.02);
  capsule(face(0.085, 0, 0.0), face(0.1, 0, -0.025), 0.012, 0.018, '#b87d5a', 0.08); for (const s of [1, -1]) { capsule(face(0.078, s * 0.034, 0.015), face(0.078, s * 0.034, 0.015), 0.011, 0.011, '#1d1512', 0.06); capsule(face(0.07, s * 0.05, 0.036), face(0.08, s * 0.022, 0.038), 0.006, 0.006, HAIR, 0.06); }
  capsule(face(0.078, 0.02, -0.055), face(0.078, -0.02, -0.055), 0.007, 0.007, '#8e4a3c', 0.06);
  shapes.sort((p, q) => p[0] - q[0]);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="#a9b6bf"/><rect y="${height * 0.86}" width="100%" height="14%" fill="#7d7a74"/>${shapes.map(s => s[1]).join('')}</svg>`;
}
