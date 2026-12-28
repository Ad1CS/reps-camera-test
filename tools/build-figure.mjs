// Builds figure.bin: the body that performs the exercises. Only needed to change the body itself.
//
//   node tools/build-figure.mjs <folder>
//
// The folder needs these files from github.com/makehumancommunity/makehuman (makehuman/data, CC0):
//   base.obj, default.mhskel, default_weights.mhw, {caucasian,african,asian}-male-young.target,
//   universal-male-young-maxmuscle-averageweight.target, male-young-maxmuscle-averageweight-idealproportions.target
// and outline.tsx: components/SvgMaleWrapper.tsx from github.com/HichamELBSI/react-native-body-highlighter (MIT).
//
// Metres. x to the person's left, y up from the floor, z forward.
import fs from 'node:fs';
import zlib from 'node:zlib';
import { BODY } from '../body-map.js';
const folder = process.argv[2];
const read = name => fs.readFileSync(`${folder}/${name}`, 'utf8');
const lines = name => read(name).split('\n');
const mix = (a, b, t) => a + (b - a) * t, clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (v, a, b) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k), sub = (a, b) => add(a, b, -1);
const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0), norm = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mean = list => [0, 1, 2].map(k => list.reduce((s, p) => s + p[k], 0) / list.length);

// ---------- The person ----------

const V = [], quads = [];
{
  let group = '';
  for (const line of lines('base.obj')) {
    if (line.startsWith('v ')) V.push(line.split(/\s+/).slice(1, 4).map(Number));
    else if (line.startsWith('g ')) group = line.slice(2).trim();
    else if (line.startsWith('f ') && group === 'body') quads.push(line.trim().split(/\s+/).slice(1).map(part => parseInt(part) - 1));
  }
}
function shape(name, amount) {
  for (const line of lines(name)) {
    const parts = line.trim().split(/\s+/);
    if (parts.length === 4 && /^\d+$/.test(parts[0])) for (let k = 0; k < 3; k++) V[parts[0]][k] += amount * parts[k + 1];
  }
}
for (const origin of ['caucasian', 'african', 'asian']) shape(`${origin}-male-young.target`, 1 / 3);
shape('universal-male-young-maxmuscle-averageweight.target', 1.12);
shape('male-young-maxmuscle-averageweight-idealproportions.target', 0.8);
const ground = Math.min(...quads.flat().map(i => V[i][1]));
for (const v of V) { v[1] -= ground; for (let k = 0; k < 3; k++) v[k] /= 10; }

// ---------- A simpler skeleton ----------

const rig = JSON.parse(read('default.mhskel'));
const joint = name => mean(rig.joints[name].map(i => V[i]));
const head = bone => joint(rig.bones[bone].head), tail = bone => joint(rig.bones[bone].tail);
const LIMBS = ['clav', 'delt', 'armA', 'armB', 'foreA', 'foreB', 'hand', 'fin1', 'fin2', 'fin3', 'thu1', 'thu2', 'thigh', 'shin', 'foot', 'toes'];
const BONES = ['pelvis', 'spineA', 'spineB', 'chest', 'neck', 'head', ...LIMBS.map(b => b + 'L'), ...LIMBS.map(b => b + 'R')];
function simpler(bone) {
  const side = bone.endsWith('.L') ? 'L' : 'R', name = bone.replace(/\.[LR]$/, '');
  const table = [[/^(root|pelvis)/, 'pelvis', 0], [/^spine0[54]/, 'spineA', 0], [/^spine03/, 'spineB', 0], [/^(spine0[12]|breast)/, 'chest', 0], [/^neck/, 'neck', 0], [/^clavicle/, 'clav'], [/^shoulder01/, 'delt'],
    [/^upperarm01/, 'armA'], [/^upperarm02/, 'armB'], [/^lowerarm01/, 'foreA'], [/^lowerarm02/, 'foreB'], [/^(wrist|metacarpal)/, 'hand'], [/^finger1-1/, 'thu1'], [/^finger1/, 'thu2'], [/^finger.-1/, 'fin1'], [/^finger.-2/, 'fin2'], [/^finger.-3/, 'fin3'],
    [/^upperleg/, 'thigh'], [/^lowerleg/, 'shin'], [/^foot/, 'foot'], [/^toe/, 'toes']];
  const found = table.find(([pattern]) => pattern.test(name));
  return found ? found[1] + (found[2] === 0 ? '' : side) : 'head';
}
const joints = { pelvis: head('root'), spineA: head('spine05'), spineB: head('spine03'), chest: head('spine02'), neck: head('neck01'), head: head('head'), top: tail('head') };
for (const s of ['L', 'R']) {
  const fingers = (n, get = head) => mean([2, 3, 4, 5].map(f => get(`finger${f}-${n}.${s}`)));
  Object.assign(joints, Object.fromEntries(Object.entries({
    clav: head('clavicle.' + s), shoulder: head('upperarm01.' + s), armB: head('upperarm02.' + s), elbow: head('lowerarm01.' + s), foreB: head('lowerarm02.' + s), wrist: head('wrist.' + s),
    fin1: fingers(1), fin2: fingers(2), fin3: fingers(3), tip: fingers(3, tail), index: head('finger2-1.' + s), pinky: head('finger5-1.' + s), thu1: head('finger1-1.' + s), thu2: head('finger1-2.' + s), thu3: tail('finger1-3.' + s),
    hip: head('upperleg01.' + s), knee: head('lowerleg01.' + s), ankle: head('foot.' + s), ball: mean([1, 2, 3, 4, 5].map(f => head(`toe${f}-1.${s}`))), toe: tail('toe2-3.' + s),
  }).map(([name, at]) => [name + s, at])));
}

/** Vertices carry everything that has to be blended when a triangle is cut. */
const verts = new Map();
for (const i of new Set(quads.flat())) verts.set(i, { p: V[i], w: new Float64Array(BONES.length) });
for (const [bone, list] of Object.entries(JSON.parse(read('default_weights.mhw')).weights)) {
  const k = BONES.indexOf(simpler(bone));
  for (const [i, w] of list) if (verts.has(i)) verts.get(i).w[k] += w;
}
for (const v of verts.values()) { const sum = v.w.reduce((a, b) => a + b, 0) || 1; v.w = v.w.map(w => w / sum); }
const B = Object.fromEntries(BONES.map((name, i) => [name, i]));
let triangles = quads.flatMap(q => (q.length === 4 ? [[q[0], q[1], q[2]], [q[0], q[2], q[3]]] : [q]).map(t => t.map(i => verts.get(i))));

function normals(list) {
  const all = new Set(list.flat());
  for (const v of all) v.n = [0, 0, 0];
  for (const [a, b, c] of list) { const n = cross(sub(b.p, a.p), sub(c.p, a.p)); for (const v of [a, b, c]) v.n = add(v.n, n); }
  for (const v of all) v.n = norm(v.n);
}
normals(triangles);

// ---------- The muscle map, fitted onto the body ----------

/** Turns an SVG path (absolute commands) into a list of points. */
function flatten(d) {
  const tokens = d.match(/[A-Za-z]|-?[\d.]+/g), points = [];
  let i = 0, command = '', at = [0, 0];
  const number = () => Number(tokens[i++]);
  while (i < tokens.length) {
    if (/[A-Za-z]/.test(tokens[i])) command = tokens[i++];
    if (command === 'Q' || command === 'C') {
      const c = [at, ...Array.from({ length: command === 'Q' ? 2 : 3 }, () => [number(), number()])];
      for (let s = 1; s <= 6; s++) { let level = c; while (level.length > 1) level = level.slice(1).map((p, k) => [mix(level[k][0], p[0], s / 6), mix(level[k][1], p[1], s / 6)]); points.push(level[0]); }
      at = c.at(-1);
    } else { if (command === 'A') i += 5; at = [number(), number()]; points.push(at); }
  }
  return points;
}
const outlines = [...read('outline.tsx').matchAll(/ d="([^"]+)"/g)].map(match => flatten(match[1]));

/** Where a line through `at` along `dir` leaves the shape, going outwards from inside. */
function leaves(polygon, at, dir) {
  let best = Infinity;
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i], b = polygon[(i + 1) % polygon.length], ex = b[0] - a[0], ey = b[1] - a[1], det = dir[0] * ey - dir[1] * ex;
    if (Math.abs(det) < 1e-9) continue;
    const t = ((a[0] - at[0]) * ey - (a[1] - at[1]) * ex) / det, u = ((a[0] - at[0]) * dir[1] - (a[1] - at[1]) * dir[0]) / det;
    if (t > 0 && u >= 0 && u <= 1) best = Math.min(best, t);
  }
  return best;
}
/** The same for the body, seen from the front: the last point along the line that is still covered by a triangle. */
const flat = triangles.map(t => t.map(v => [v.p[0], v.p[1]]));
const covered = ([x, y]) => flat.some(([a, b, c]) => {
  const s = (p, q) => (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0]);
  const [i, j, k] = [s(a, b), s(b, c), s(c, a)];
  return (i >= 0 && j >= 0 && k >= 0) || (i <= 0 && j <= 0 && k <= 0);
});
function edge(at, dir) { let t = 0; while (t < 0.4 && covered([at[0] + dir[0] * (t + 0.004), at[1] + dir[1] * (t + 0.004)])) t += 0.004; return t; }

const MAP = {
  front: { middle: 364, sign: 1, outline: outlines[0] },
  back: { middle: 1083, sign: -1, outline: outlines[1] },
};
/** On the person's left, relative to the middle of the map. */
const SPOTS = { shoulder: [140, 345], elbow: [184, 505], wrist: [239, 690], hip: [65, 725], knee: [75, 980], ankle: [80, 1277] };
function pairs({ middle, sign, outline }) {
  const list = [];
  const put = (from, to) => { list.push([from, to]); if (Math.abs(from[0]) > 1e-6) list.push([[-from[0], from[1]], [2 * middle - to[0], to[1]]]); };
  const flat2 = p => [p[0], p[1]], onMap = ([x, y]) => [middle + sign * x, y];
  // Limbs: the same fraction along the bone, then out to both edges.
  for (const [a, b, steps] of [['shoulder', 'elbow', [0.45, 0.7, 1]], ['elbow', 'wrist', [0.25, 0.5, 0.75, 1]], ['hip', 'knee', [0.35, 0.6, 0.85, 1]], ['knee', 'ankle', [0.2, 0.4, 0.7, 1]]]) {
    const [p, q] = [flat2(joints[a + 'L']), flat2(joints[b + 'L'])], [r, s] = [SPOTS[a], SPOTS[b]].map(onMap);
    const along = norm(sub(q, p)), alongMap = norm(sub(s, r));
    for (const t of steps) {
      const at = [mix(p[0], q[0], t), mix(p[1], q[1], t)], to = [mix(r[0], s[0], t), mix(r[1], s[1], t)];
      put(at, to);
      for (const turn of [1, -1]) {
        const dir = [-along[1] * turn, along[0] * turn];
        // y points down on the map, and the back view is mirrored.
        const dirMap = [alongMap[1] * turn * sign, -alongMap[0] * turn * sign];
        const far = edge(at, dir), farMap = leaves(outline, to, dirMap);
        // Near the armpit and the hip the line runs into the rest of the body, which says nothing.
        if (far < 0.12 && farMap < 85) put(add(at, dir, far), add(to, dirMap, farMap));
      }
    }
  }
  // Torso: rows from the hips to the armpits, then the shoulders and the neck.
  const row = y => y > 582 ? 1.06 - (y - 582) / 646 : 1.06 + (582 - y) / 707;
  for (const y of [470, 520, 582, 640, 690]) {
    const h = row(y);
    put([0, h], [middle, y]);
    put([edge([0, h], [1, 0]), h], [middle + sign * leaves(outline, [middle, y], [sign, 0]), y]);
  }
  for (const y of [320, 380, 433]) put([0, row(y)], [middle, y]);
  put(flat2(joints.shoulderL), onMap(SPOTS.shoulder));
  put([joints.shoulderL[0], joints.shoulderL[1] + edge(flat2(joints.shoulderL), [0, 1])], [middle + sign * 140, 302]);
  put([0.2, 1.29], onMap([118, 450]));
  put([0.1, row(355)], onMap([66, 355]));
  put([0.1, 1.38 + edge([0.1, 1.38], [0, 1])], onMap([75, 296]));
  put([0.055, 1.5], onMap([37, 255]));
  put([0.09, row(433)], onMap([57, 433]));
  return list;
}
/** Thin plate spline: bends the plane as little as possible while matching every pair. */
function spline(list) {
  const n = list.length, kernel = (a, b) => { const r = (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2; return r < 1e-12 ? 0 : r * Math.log(r); };
  const M = Array.from({ length: n + 3 }, () => new Float64Array(n + 5));
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) M[i][j] = kernel(list[i][0], list[j][0]);
    M[i][i] += 1e-5;
    [1, ...list[i][0]].forEach((v, k) => { M[i][n + k] = v; M[n + k][i] = v; });
    M[i][n + 3] = list[i][1][0]; M[i][n + 4] = list[i][1][1];
  }
  for (let c = 0; c < n + 3; c++) {
    let pivot = c;
    for (let r = c + 1; r < n + 3; r++) if (Math.abs(M[r][c]) > Math.abs(M[pivot][c])) pivot = r;
    [M[c], M[pivot]] = [M[pivot], M[c]];
    for (let r = 0; r < n + 3; r++) if (r !== c) { const f = M[r][c] / M[c][c]; if (f) for (let k = c; k < n + 5; k++) M[r][k] -= f * M[c][k]; }
  }
  const x = M.map((row, i) => [row[n + 3] / row[i], row[n + 4] / row[i]]);
  return p => [0, 1].map(k => list.reduce((s, [q], i) => s + x[i][k] * kernel(p, q), 0) + x[n][k] + x[n + 1][k] * p[0] + x[n + 2][k] * p[1]);
}
const onFront = spline(pairs(MAP.front)), onBack = spline(pairs(MAP.back));
for (const v of verts.values()) { v.f = onFront(v.p); v.b = onBack(v.p); v.z = clamp(0.5 + v.n[2] * 0.9); v.x = 0; }

// ---------- Cutting and dressing ----------

const blend = (a, b, t) => ({
  p: a.p.map((v, k) => mix(v, b.p[k], t)), w: a.w.map((v, k) => mix(v, b.w[k], t)), n: norm(a.n.map((v, k) => mix(v, b.n[k], t))),
  f: a.f.map((v, k) => mix(v, b.f[k], t)), b: a.b.map((v, k) => mix(v, b.b[k], t)), z: mix(a.z, b.z, t), x: mix(a.x, b.x, t),
});
/** The part of the surface where `inside` is positive, cut cleanly along its edge. */
function cut(list, inside) {
  const value = new Map(), made = new Map(), id = new Map();
  const get = v => { if (!value.has(v)) { value.set(v, inside(v)); id.set(v, id.size); } return value.get(v); };
  const between = (a, b) => {
    const key = get(a) > 0 ? `${id.get(a)},${(get(b), id.get(b))}` : `${(get(b), id.get(b))},${id.get(a)}`;
    if (!made.has(key)) { const [i, o] = get(a) > 0 ? [a, b] : [b, a]; made.set(key, blend(i, o, get(i) / (get(i) - get(o)))); }
    return made.get(key);
  };
  return list.flatMap(t => {
    const keep = t.filter(v => get(v) > 0).length;
    if (keep === 3) return [t];
    if (!keep) return [];
    const polygon = t.flatMap((v, i) => { const next = t[(i + 1) % 3]; return [...(get(v) > 0 ? [v] : []), ...((get(v) > 0) !== (get(next) > 0) ? [between(v, next)] : [])]; });
    return polygon.length === 3 ? [polygon] : [[polygon[0], polygon[1], polygon[2]], [polygon[0], polygon[2], polygon[3]]];
  });
}
const share = (v, ...names) => names.reduce((s, name) => s + v.w[B[name]], 0);
const parts = [];

// Shorts: from the waist to the middle of the thigh, a little wider than the body.
const HEM = 0.47, WAIST = 0.985;
const legSide = v => v.p[0] > 0 ? 'L' : 'R';
const down = v => { const s = legSide(v), a = joints['hip' + s], b = joints['knee' + s], d = sub(b, a); return dot(sub(v.p, a), d) / dot(d, d); };
const isArm = v => LIMBS.slice(1, 12).some(name => v.w[B[name + 'L']] + v.w[B[name + 'R']] > 0.3);
const inShorts = v => isArm(v) ? -1 : Math.min((HEM - down(v)) * 0.4, WAIST - v.p[1]);
{
  const cloth = cut(triangles, inShorts), copies = new Map();
  const copy = v => {
    if (!copies.has(v)) {
      const loose = 0.007 + 0.017 * smooth(down(v), 0.05, HEM);
      copies.set(v, { ...v, p: add(v.p, norm([v.n[0], v.n[1] * 0.3, v.n[2]]), loose), x: Math.max(0, inShorts(v)) });
    }
    return copies.get(v);
  };
  parts.push(['shorts', cloth.map(t => t.map(copy))]);
}
// Skin: without what's hidden by the shorts, the head and the shoes.
const NECK = 1.525, CUFF = 0.098;
parts.unshift(['skin', cut(cut(cut(triangles, v => 0.03 - inShorts(v)), v => v.p[1] < CUFF - 0.02 && !isArm(v) ? -1 : 1), v => share(v, 'head') > 0.5 ? NECK + 0.012 - v.p[1] + (v.p[2] < 0 ? 0.03 : 0) : 1)]);

// The top of the neck goes inside the head.
for (const v of new Set(parts[0][1].flat())) if (share(v, 'neck', 'head') > 0.5 && v.p[1] > 1.47) {
  const t = smooth(v.p[1], 1.47, 1.53) * 0.3;
  v.p = [mix(v.p[0], 0, t), v.p[1], mix(v.p[2], 0.035, t)];
}

/** A closed tube through rings of points. */
function loft(rings, weights, extra = () => 0) {
  const grid = rings.map((ring, r) => ring.map(p => ({ p, w: weights(p, r), f: [0, 0], b: [0, 0], z: 1, x: extra(p, r) }))), list = [];
  for (let r = 0; r + 1 < grid.length; r++) for (let i = 0; i < grid[r].length; i++) {
    const j = (i + 1) % grid[r].length;
    list.push([grid[r][i], grid[r][j], grid[r + 1][j]], [grid[r][i], grid[r + 1][j], grid[r + 1][i]]);
  }
  for (const [r, flip] of [[0, true], [grid.length - 1, false]]) {
    const middle = { p: mean(grid[r].map(v => v.p)), w: grid[r][0].w, f: [0, 0], b: [0, 0], z: 1, x: grid[r][0].x };
    grid[r].forEach((v, i) => { const next = grid[r][(i + 1) % grid[r].length]; list.push(flip ? [next, v, middle] : [v, next, middle]); });
  }
  return list;
}
const only = (...pairs) => { const w = new Float64Array(BONES.length); for (const [name, value] of pairs) w[B[name]] = value; return w; };

// Head: smooth and without a face, like the drawings.
{
  const skull = [...verts.values()].filter(v => share(v, 'head') > 0.6 && v.p[1] > 1.5 && !(Math.abs(v.p[0]) > 0.07 && v.p[1] < 1.69 && v.p[1] > 1.58 && v.p[2] < 0.06));
  const centre = [0, 1.635, 0.045], rays = skull.map(v => { const d = sub(v.p, centre), r = Math.hypot(...d); return [d.map(x => x / r), r]; }).filter(([, r]) => r > 0.06);
  const radius = dir => { let s = 0, t = 0; for (const [d, r] of rays) { const k = Math.exp(38 * (dot(d, dir) - 1)); s += k * r; t += k; } return s / t; };
  const rings = [];
  for (let r = 1; r < 14; r++) {
    const tilt = -Math.PI / 2 + Math.PI * r / 14;
    rings.push(Array.from({ length: 24 }, (_, i) => { const a = i / 24 * Math.PI * 2, dir = [Math.cos(tilt) * Math.sin(a), Math.sin(tilt), Math.cos(tilt) * Math.cos(a)]; return add(centre, dir, radius(dir)); }));
  }
  parts.push(['head', loft(rings, p => only(['head', 1]))]);
}
// Shoes.
for (const s of ['L', 'R']) {
  const ankle = joints['ankle' + s], toe = joints['toe' + s], ahead = norm([toe[0] - ankle[0], 0, toe[2] - ankle[2]]), out = [ahead[2], 0, -ahead[0]];
  const local = [...verts.values()].filter(v => share(v, 'foot' + s, 'toes' + s) > 0.5).map(v => { const d = sub(v.p, ankle); return [dot(d, ahead), dot(d, out), v.p[1]]; });
  const back = Math.min(...local.map(p => p[0])) - 0.008, front = Math.max(...local.map(p => p[0])) + 0.012, N = 12, rings = [];
  for (let r = 0; r <= N; r++) {
    const t = (1 - Math.cos(r / N * Math.PI)) / 2, at = mix(back, front, t), near = local.filter(p => Math.abs(p[0] - at) < 0.03);
    const [low, high] = [Math.min(...near.map(p => p[1])), Math.max(...near.map(p => p[1]))];
    const round = Math.sqrt(clamp(1 - ((t - 0.5) * 2) ** 8)), half = ((high - low) / 2 + 0.006) * mix(0.35, 1, round), middle = (high + low) / 2;
    const tall = mix(CUFF, 0.052, smooth(at, 0.02, 0.15)) * mix(0.55, 1, round);
    rings.push(Array.from({ length: 16 }, (_, i) => {
      const a = i / 16 * Math.PI * 2, c = Math.cos(a), q = Math.sin(a), side = Math.sign(c) * Math.abs(c) ** 0.75 * half, y = q > 0 ? 0.03 + (tall - 0.03) * q ** 0.8 : 0.03 - 0.03 * Math.min(1, -q * 1.5) ** 0.6;
      return add(add([ankle[0], y, ankle[2]], ahead, at), out, middle + side);
    }));
  }
  const ball = dot(sub(joints['ball' + s], ankle), ahead);
  parts.push(['shoe', loft(rings, p => { const t = smooth(dot(sub(p, ankle), ahead), ball - 0.025, ball + 0.025); return only(['foot' + s, 1 - t], ['toes' + s, t]); }, p => p[1])]);
}

// ---------- Writing it down ----------

const KINDS = ['skin', 'shorts', 'head', 'shoe'];
const all = [], index = [];
for (const [kind, list] of parts) {
  normals(list);
  const known = new Map();
  for (const t of list) for (const v of t) { if (!known.has(v)) { known.set(v, all.length); all.push({ ...v, kind: KINDS.indexOf(kind) }); } index.push(known.get(v)); }
  console.log(kind, known.size, 'points', list.length, 'triangles');
}
const n = all.length, size = 28, data = Buffer.alloc(n * size), used = new Float64Array(BONES.length);
all.forEach((v, i) => {
  let at = i * size;
  for (const x of v.p) at = data.writeInt16LE(Math.round(x * 16000), at);
  at = data.writeInt16LE(Math.round(clamp(v.x, -1, 2) * 16000), at);
  for (const x of v.n) at = data.writeInt8(Math.round(x * 127), at);
  at = data.writeInt8(v.kind, at);
  const top = [...v.w].map((w, k) => [w, k]).sort((a, b) => b[0] - a[0]).slice(0, 4), sum = top.reduce((s, [w]) => s + w, 0);
  const bytes = top.map(([w]) => Math.round(w / sum * 255));
  bytes[0] += 255 - bytes.reduce((a, b) => a + b, 0);
  for (const [w, k] of top) { at = data.writeUInt8(k, at); used[k] += w; }
  for (const b of bytes) at = data.writeUInt8(b, at);
  // Map positions: x and y on the front, x on the back (its y is the same fit), and which side faces out.
  at = data.writeUInt16LE(Math.round(clamp(v.f[0] / 1448) * 65535), at);
  at = data.writeUInt16LE(Math.round(clamp(v.f[1] / 1448) * 65535), at);
  at = data.writeUInt16LE(Math.round(clamp(v.b[0] / 1448) * 65535), at);
  data.writeUInt16LE(Math.round(clamp(v.b[1] / 1448) * 32767) * 2 + (v.z > 0.5 ? 1 : 0), at);
});
const header = Buffer.from(JSON.stringify({ bones: BONES, points: n, corners: index.length, joints: Object.fromEntries(Object.entries(joints).map(([k, v]) => [k, v.map(x => +x.toFixed(4))])) }).padEnd(4096 - 4));
const start = Buffer.alloc(4); start.writeUInt32LE(header.length);
fs.writeFileSync(new URL('../figure.bin', import.meta.url), Buffer.concat([start, header, data, Buffer.from(new Uint16Array(index).buffer)]));
console.log(n, 'points,', index.length / 3, 'triangles,', Math.round((4096 + n * size + index.length * 2) / 1024), 'KB');

// ---------- The muscle lines ----------
// The map draws every muscle as a shape with a thin gap around it. An artist would draw one stroke between two muscles,
// so muscles.png holds the distance to the middle of the nearest gap: white on the line, darker further away.

/** Any SVG path as polygons, one for each closed part. */
function polygons(d) {
  const list = [];
  let i = 0, command = '', at = [0, 0], first = [0, 0], control = null, points = [];
  const skip = () => { while (i < d.length && /[\s,]/.test(d[i])) i++; };
  const more = () => { skip(); return i < d.length && !/[a-zA-Z]/.test(d[i]); };
  const number = () => { skip(); const [text] = d.slice(i, i + 24).match(/^-?(\d*\.\d+|\d+\.?)(e-?\d+)?/); i += text.length; return Number(text); };
  // The two switches of an arc are single digits, often written without a space.
  const flag = () => { skip(); i++; };
  const point = relative => { const p = [number(), number()]; return relative ? [p[0] + at[0], p[1] + at[1]] : p; };
  const curve = c => { for (let s = 1; s <= 8; s++) { let level = c; while (level.length > 1) level = level.slice(1).map((p, k) => [mix(level[k][0], p[0], s / 8), mix(level[k][1], p[1], s / 8)]); points.push(level[0]); } at = c.at(-1); };
  const mirrored = () => control ? [2 * at[0] - control[0], 2 * at[1] - control[1]] : at;
  while (skip(), i < d.length) {
    if (!more()) command = d[i++];
    const kind = command.toUpperCase(), relative = command !== kind;
    if (kind === 'Z') { at = first; control = null; continue; }
    if (kind === 'M') { if (points.length > 2) list.push(points); at = first = point(relative); points = [at]; command = relative ? 'l' : 'L'; control = null; continue; }
    if (kind === 'C') { const a = point(relative), b = point(relative), c = point(relative); curve([at, a, b, c]); control = b; continue; }
    if (kind === 'S') { const a = mirrored(), b = point(relative), c = point(relative); curve([at, a, b, c]); control = b; continue; }
    if (kind === 'Q') { const a = point(relative), c = point(relative); curve([at, a, c]); control = a; continue; }
    if (kind === 'T') { const a = mirrored(), c = point(relative); curve([at, a, c]); control = a; continue; }
    if (kind === 'A') { number(); number(); number(); flag(); flag(); }
    if (kind === 'H') at = [number() + (relative ? at[0] : 0), at[1]];
    else if (kind === 'V') at = [at[0], number() + (relative ? at[1] : 0)];
    else at = point(relative);
    points.push(at);
    control = null;
  }
  if (points.length > 2) list.push(points);
  return list;
}
{
  const N = 1024, k = N / 1448, REACH = 14, near = new Float32Array(N * N).fill(99), next = new Float32Array(N * N).fill(99);
  const middle = polygon => mean(polygon.map(([x, y]) => [x, y, 0]));
  for (const side of ['front', 'back']) for (const [muscle, d] of Object.entries(BODY[side])) for (const polygon of polygons(d)) {
    const [, y] = middle(polygon);
    if (muscle === 'rest' && (y < 250 || y > 1190 || (y > 660 && y < 830))) continue; // head, hands and feet have their own shape
    const xs = polygon.map(p => p[0] * k), ys = polygon.map(p => p[1] * k);
    const [x0, x1, y0, y1] = [Math.min(...xs) - REACH, Math.max(...xs) + REACH, Math.min(...ys) - REACH, Math.max(...ys) + REACH].map(v => Math.round(clamp(v, 0, N - 1)));
    for (let py = y0; py <= y1; py++) for (let px = x0; px <= x1; px++) {
      let inside = false, best = Infinity;
      for (let i = 0, j = xs.length - 1; i < xs.length; j = i++) {
        const X = px + 0.5, Y = py + 0.5;
        if ((ys[i] > Y) !== (ys[j] > Y) && X < (xs[j] - xs[i]) * (Y - ys[i]) / (ys[j] - ys[i]) + xs[i]) inside = !inside;
        const ex = xs[j] - xs[i], ey = ys[j] - ys[i], t = clamp(((X - xs[i]) * ex + (Y - ys[i]) * ey) / (ex * ex + ey * ey || 1));
        best = Math.min(best, (X - xs[i] - ex * t) ** 2 + (Y - ys[i] - ey * t) ** 2);
      }
      const far = (inside ? -1 : 1) * Math.sqrt(best), at = py * N + px;
      if (far < near[at]) { next[at] = near[at]; near[at] = far; } else if (far < next[at]) next[at] = far;
    }
  }
  const rows = Buffer.alloc(N * (N + 1));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const a = near[y * N + x], b = next[y * N + x];
    // Strokes fade out where the gap opens up.
    const off = (b - a) / 2 + Math.max(0, (a + b) / 2 - 7) * 0.8;
    rows[y * (N + 1) + 1 + x] = Math.round(255 * (1 - clamp(off / 10)));
  }
  const table = Array.from({ length: 256 }, (_, n) => { for (let i = 0; i < 8; i++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  const chunk = (type, body) => { const data = Buffer.concat([Buffer.from(type), body]), out = Buffer.alloc(data.length + 8); out.writeUInt32BE(body.length); data.copy(out, 4); let c = 0xffffffff; for (const byte of data) c = table[(c ^ byte) & 255] ^ (c >>> 8); out.writeUInt32BE((c ^ 0xffffffff) >>> 0, data.length + 4); return out; };
  const head = Buffer.alloc(13); head.writeUInt32BE(N); head.writeUInt32BE(N, 4); head[8] = 8;
  const file = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(rows, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
  fs.writeFileSync(new URL('../muscles.png', import.meta.url), file);
  console.log('muscles.png', Math.round(file.length / 1024), 'KB');
}
