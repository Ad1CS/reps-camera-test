// Draws the demo figure as SVG.
import { figure, jointAngle, EXERCISES } from './form.js';

const SCALE = 200;
const X = x => x * SCALE;
const Y = y => -y * SCALE;
const dot = (p, r, cls) => `<circle class="${cls}" cx="${X(p.x)}" cy="${Y(p.y)}" r="${r * SCALE}"/>`;

/** A limb that tapers from one joint to the next, with round ends. */
function limb(a, b, ra, rb, cls) {
  const d = Math.hypot(b.x - a.x, b.y - a.y) || 1e-3;
  const turn = Math.acos(Math.max(-1, Math.min(1, (ra - rb) / d)));
  const base = Math.atan2(b.y - a.y, b.x - a.x);
  const edge = (p, r, side) => `${X(p.x + Math.cos(base + side * turn) * r)} ${Y(p.y + Math.sin(base + side * turn) * r)}`;
  const arc = (r, big) => `A${r * SCALE} ${r * SCALE} 0 ${big} 1`;
  return `<path class="${cls}" d="M${edge(a, ra, 1)}L${edge(b, rb, 1)}${arc(rb, ra < rb ? 1 : 0)} ${edge(b, rb, -1)}L${edge(a, ra, -1)}${arc(ra, ra >= rb ? 1 : 0)} ${edge(a, ra, 1)}Z"/>`;
}

const along = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

function shoe(ankle, onToes, cls) {
  const tip = onToes ? { x: ankle.x + 0.1, y: 0.03 } : { x: ankle.x + 0.17, y: 0.03 };
  const heel = onToes ? { x: ankle.x - 0.03, y: ankle.y - 0.02 } : { x: ankle.x - 0.04, y: 0.035 };
  return limb(heel, tip, 0.045, 0.03, cls);
}

function leg(hip, knee, ankle, onToes, far) {
  const f = far ? ' far' : '';
  return limb(knee, ankle, 0.062, 0.04, 'skin' + f) + shoe(ankle, onToes, 'shoe' + f)
    + limb(hip, knee, 0.098, 0.064, 'skin' + f) + limb(hip, along(hip, knee, 0.62), 0.106, 0.088, 'shorts' + f);
}

function arm(p, far) {
  const f = far ? ' far' : '';
  return limb(p.elbow, p.wrist, 0.042, 0.032, 'skin' + f) + limb(p.shoulder, p.elbow, 0.058, 0.043, 'skin' + f)
    + dot(p.wrist, 0.042, 'skin' + f) + limb(p.shoulder, along(p.shoulder, p.elbow, 0.45), 0.066, 0.058, 'shirt' + f);
}

function weight(p) {
  const at = p.load ?? p.wrist;
  if (p.loadType === 'plate') return dot(at, 0.215, 'plate') + dot(at, 0.15, 'plate-ring') + dot(at, 0.045, 'plate-hub');
  if (p.loadType === 'dumbbell') return dot(at, 0.075, 'plate') + dot(at, 0.025, 'plate-hub');
  return '';
}

function torso(p) {
  if (!p.round) return limb(p.hip, p.shoulder, 0.1, 0.112, 'shirt');
  // A rounded back: the spine bows away from the line between hip and shoulder.
  const middle = along(p.hip, p.shoulder, 0.55);
  const dx = p.shoulder.x - p.hip.x, dy = p.shoulder.y - p.hip.y, d = Math.hypot(dx, dy);
  const bow = 0.13 * p.round;
  const spine = { x: middle.x - dy / d * bow, y: middle.y + dx / d * bow };
  return limb(p.hip, spine, 0.1, 0.112, 'shirt') + limb(spine, p.shoulder, 0.112, 0.105, 'shirt');
}

function head(p) {
  const dx = p.shoulder.x - p.hip.x, dy = p.shoulder.y - p.hip.y, d = Math.hypot(dx, dy);
  // The neck follows the body but the face stays closer to looking ahead.
  const base = Math.atan2(dx, dy) * 0.8 + (p.round ?? 0) * 0.35;
  const neck = { x: p.shoulder.x + dx / d * 0.05, y: p.shoulder.y + dy / d * 0.05 };
  const at = { x: neck.x + Math.sin(base) * 0.17, y: neck.y + Math.cos(base) * 0.17 };
  const hair = { x: at.x - Math.cos(base) * 0.022 + Math.sin(base) * 0.03, y: at.y + Math.sin(base) * 0.022 + Math.cos(base) * 0.03 };
  return limb(p.shoulder, at, 0.055, 0.05, 'skin') + dot(hair, 0.103, 'hair') + limb(at, { x: at.x + Math.cos(base) * 0.02, y: at.y - Math.sin(base) * 0.02 - 0.012 }, 0.09, 0.082, 'skin');
}

const POINTS = { knee: ['hip', 'knee', 'ankle'], elbow: ['shoulder', 'elbow', 'wrist'], hip: ['shoulder', 'hip', 'knee'] };

/** The angle this exercise is judged by, drawn on the joint. */
function angleMark(id, p) {
  // A straight limb has no angle worth pointing at, and a rounded back isn't about the hip angle.
  if (p.round) return '';
  const [a, b, c] = POINTS[EXERCISES[id].target.joint].map(name => p[name]);
  if (jointAngle({ ...a, z: 0 }, { ...b, z: 0 }, { ...c, z: 0 }) > 150) return '';
  const r = 0.17;
  const ray = q => { const d = Math.hypot(q.x - b.x, q.y - b.y); return { x: b.x + (q.x - b.x) / d * r, y: b.y + (q.y - b.y) / d * r }; };
  const from = ray(a), to = ray(c);
  const cross = (a.x - b.x) * (c.y - b.y) - (a.y - b.y) * (c.x - b.x);
  return `<path class="angle" d="M${X(b.x)} ${Y(b.y)}L${X(from.x)} ${Y(from.y)}A${r * SCALE} ${r * SCALE} 0 0 ${cross > 0 ? 0 : 1} ${X(to.x)} ${Y(to.y)}Z"/>` + dot(b, 0.022, 'joint');
}

export function targetAngle(id, down, fault) {
  const p = figure(id, down, fault);
  const [a, b, c] = POINTS[EXERCISES[id].target.joint].map(name => ({ ...p[name], z: 0 }));
  return Math.round(jointAngle(a, b, c));
}

/** The box each exercise needs, in metres: left, right, top. */
const FRAME = {
  squat: [-0.75, 0.65, 1.85], pushup: [-0.3, 1.75, 0.95], curl: [-0.6, 0.6, 1.85],
  press: [-0.6, 0.6, 2.3], lunge: [-1.1, 0.5, 1.85], deadlift: [-0.75, 0.65, 1.85],
};

export function viewBox(id) {
  const [left, right, top] = FRAME[id];
  return `${X(left)} ${Y(top)} ${X(right - left)} ${X(top + 0.06)}`;
}

export function drawFigure(id, down, { fault = null, angle = true } = {}) {
  const p = figure(id, down, fault);
  const held = p.loadType === 'plate';
  return `<path class="floor" d="M-2000 0H2000"/>`
    + arm(p, true)
    + leg(p.hip, p.backKnee ?? p.knee, p.backAnkle ?? p.ankle, p.backToes ?? p.toes, true)
    + (p.load ? weight(p) : '')
    + leg(p.hip, p.knee, p.ankle, p.toes, false)
    + torso(p) + head(p)
    + (held && !p.load ? weight(p) : '')
    + (angle ? angleMark(id, p) : '')
    + arm(p, false)
    + (!held ? weight(p) : '');
}
