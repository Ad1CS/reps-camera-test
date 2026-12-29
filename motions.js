// How every exercise is done, for the animated figure. No browser code.
//
// A motion describes the body at any moment `t` of a rep, from 0 (start) to 1 (hardest point):
//   body(t)          hips position, and how the pelvis, chest and head lean
//   hands(t, T), feet(t, T)   where they are. T gives points on the moving chest and hips (Skeleton.torso)
//   things(p, pose, t, T)     the equipment. p are the finished joint and grip positions
//   view             [degrees around the person, degrees above]; 0 is the front, 90 their left side, 180 the back
import { add, clamp, cross, dot, length, lerp, mix, norm, sub } from './pose.js';
import { look } from './figure-camera.js';
import * as G from './gear.js';

const sin = d => Math.sin(d * Math.PI / 180), cos = d => Math.cos(d * Math.PI / 180);
/** The same for both sides: s is 1 on the left, -1 on the right. */
const sides = make => ({ L: make(1), R: make(-1) });
const ANKLE = 0.072, TALL = 0.925, ARM = 0.592;

// ---------- Tempo ----------

const ease = v => (1 - Math.cos(v * Math.PI)) / 2;
/** Lifting starts with a push and slows down towards the end. */
const drive = v => { const x = ease(v ** 0.82); return x + (1 - (1 - x) ** 2 - x) * 0.35; };

/**
 * Where in the movement a rep is at `phase` (0 to 1), from 0 at the start to 1 at the hardest point, and what
 * happens there. The weight is let down slowly and lifted faster, and it settles after the lift.
 */
export function position(phase, { lowers = true, quick = false } = {}) {
  if (quick) return phase < 0.45 ? { t: ease(phase / 0.45), doing: lowers ? 'lower' : 'lift' } : { t: ease(1 - (phase - 0.45) / 0.55), doing: lowers ? 'lift' : 'lower' };
  const [down, up, turn] = [0.44, 0.27, 0.07], bounce = far => 0.02 * Math.exp(-far * 26) * Math.abs(Math.sin(far * 42));
  if (lowers) {
    if (phase < down) return { t: ease(phase / down), doing: 'lower' };
    if (phase < down + turn) return { t: 1, doing: 'lower' };
    if (phase < down + turn + up) return { t: 1 - drive((phase - down - turn) / up), doing: 'lift' };
    return { t: bounce(phase - down - turn - up), doing: 'rest' };
  }
  if (phase < up) return { t: drive(phase / up), doing: 'lift' };
  if (phase < up + turn * 1.6) return { t: 1 - bounce(phase - up), doing: 'hold' };
  if (phase < up + turn * 1.6 + down) return { t: ease(1 - (phase - up - turn * 1.6) / down), doing: 'lower' };
  return { t: 0, doing: 'rest' };
}

// ---------- Common positions ----------

const standing = (wide = 0.13, out = 0.2, z = 0) => () => sides(s => ({ at: [s * wide, ANKLE, z], toe: [s * out, 0, 1], knee: [s * out, 0, 1] }));
const onFloor = (wide = 0.22, z = 0.42, y = ANKLE) => () => sides(s => ({ at: [s * wide, y, z], toe: [s * 0.25, 0, 1], knee: [s * 0.3, 1, 0.5] }));
const upright = { hips: [0, TALL, 0], pelvis: { lean: 0 } };
/** Sitting or lying against a back rest that leans back `lean` degrees. `at` is where it meets the seat. */
function leaning(at, lean) {
  const along = [0, cos(lean), -sin(lean)], front = [0, sin(lean), cos(lean)];
  return { hips: add(add(at, along, 0.1), front, 0.128), pelvis: { lean: -lean } };
}
/** Arms hanging straight down to a point at `x`, `z`. */
function hang(T, s, x, z, lift = 0) {
  const S = T.chest(s * 0.203, lift, 0);
  return [x, S[1] - Math.sqrt(Math.max(ARM ** 2 - (x - S[0]) ** 2 - (z - S[2]) ** 2, 0.01)), z];
}
/** Straight arms in direction `way` from the shoulders, with the hands at `x`. */
function reachTo(T, s, x, way, part = 1) {
  const S = T.chest(s * 0.203, 0, 0), w = norm(way), far = Math.sqrt(Math.max((ARM * part) ** 2 - (x - S[0]) ** 2, 0.01));
  return [x, S[1] + w[1] * far, S[2] + w[2] * far];
}
const over = s => [-s, 0, 0], under = s => [s, 0, 0], forward = () => [0, 0, 1], upward = () => [0, 1, 0];
/** Palms facing each other with the arms up. */
const backward = () => [0, 0, -1];
const resting = (T, s) => ({ at: T.hips(s * 0.2, 0.13, 0.05), thumb: [0, 0.3, -1], elbow: [s, 0, -0.6], hand: [-s, -0.6, 0.2], open: true, empty: true });
const HALF = { load: 0.17 };

// ---------- Chest ----------

function press({ incline = 0, gear = 'barbell', grip = 0.38, neutral = false, one = false, touch = -0.13, view = [48, 16], hold = over, floor = false }) {
  const lean = 90 - incline, seat = [0, floor ? 0 : incline < 0 ? 0.52 : 0.42, 0.1], free = gear === 'dumbbell';
  return {
    view,
    body: () => ({ ...leaning(seat, lean), head: { lean: -lean + 12 } }),
    feet: incline < 0 ? () => sides(s => ({ at: [s * 0.12, 0.42, 0.66], toe: [s * 0.1, 0.1, 1], up: [0, 1, 0], knee: [s * 0.1, 1, 0.3] })) : onFloor(0.25, 0.5),
    hands: (t, T) => sides(s => {
      if (one && s < 0) return resting(T, s);
      const top = reachTo(T, s, s * (free ? 0.19 : grip), [0, 1, 0]), low = floor ? T.chest(s * (free ? 0.4 : grip), -0.13, 0.25) : free ? T.chest(s * 0.4, touch + 0.02, 0.1) : T.chest(s * grip, touch, 0.142);
      return { at: lerp(top, low, t), thumb: neutral ? T.chestWay([0, 1, 0]) : hold(s), elbow: T.chestWay([s, grip < 0.3 || neutral || hold === under ? -1.4 : -0.6, -0.7]) };
    }),
    things: (p, pose) => [
      ...(floor ? [] : incline ? G.chair(seat, lean, { seat: incline < 0 ? 0.42 : 0.34, back: 0.82 }) : G.flatBench(-0.86, 0.3)),
      ...(incline < 0 ? G.rod([-0.2, 0.5, 0.64], [0.2, 0.5, 0.64], 0.045, { fill: 'pad' }) : []),
      ...(incline < 0 ? G.rod([0, 0.45, 0.5], [0, 0.5, 0.64], 0.022) : []),
      ...(gear === 'barbell' ? G.barbell(p) : gear === 'smith' ? G.smith(p) : G.dumbbells(p, pose)),
    ],
  };
}

function benchFly({ incline = 0, gear = 'dumbbell' }) {
  const base = press({ incline, gear: 'dumbbell' });
  return {
    ...base,
    view: [28, 20],
    hands: (t, T) => sides(s => {
      const a = mix(-9, 82, t), far = mix(0.565, 0.55, t);
      return { at: T.chest(s * (0.203 + sin(a) * far), -0.04, cos(a) * far + 0.01), thumb: T.chestWay([0, 1, 0]), elbow: T.chestWay([s * 0.6, -0.5, -1]) };
    }),
    things: (p, pose) => [...base.things(p, pose).filter(item => gear === 'dumbbell' || item.shape !== 'none'), ...[]].slice(0, gear === 'dumbbell' ? undefined : -6)
      .concat(gear === 'cable' ? ['L', 'R'].flatMap((side, i) => { const at = [i ? -1.05 : 1.05, 0.16, p['shoulder' + side][2]]; return [...G.cable(p['grip' + side], at), ...G.pulley(at, { top: 1.5 }), ...G.handle(p['grip' + side], pose.hands[side].thumb)]; }) : []),
  };
}

function machinePress({ tilt = 0, seat = 0.46, pivot = [0.44, 0.35, -0.3] }) {
  const at = [0, seat, -0.12];
  return {
    view: [52, 12],
    body: () => leaning(at, 12),
    feet: onFloor(0.2, 0.42),
    hands: (t, T) => sides(s => {
      const low = T.chest(s * 0.33, -0.11 + tilt * 0.1, 0.12), way = norm([0, sin(tilt * 38), cos(tilt * 38)]);
      return { at: lerp(low, reachTo(T, s, s * 0.24, way), t), thumb: over(s), elbow: [s, -0.5, -0.6] };
    }),
    things: p => [...G.chair(at, 12, { back: 0.82 }), ...['L', 'R'].flatMap((side, i) => {
      const s = i ? -1 : 1, g = p['grip' + side], out = [s * 0.44, g[1], g[2]];
      return [...G.rod([g[0] - s * 0.07, g[1], g[2]], out, 0.017), ...G.rod(out, [s * pivot[0], pivot[1], pivot[2]], 0.024), ...G.disc([s * pivot[0], pivot[1], pivot[2]], [1, 0, 0], 0.05, 0.06)];
    }), ...G.rod([-0.44, pivot[1], pivot[2]], [0.44, pivot[1], pivot[2]], 0.022), ...G.rod([0, 0.022, pivot[2]], [0, Math.max(pivot[1], 0.4), pivot[2]], 0.03)],
  };
}

function fly({ gear = 'cable', from = [4, -6], to = [104, -34], lean = 14, high = 2.0 }) {
  const seat = [0, 0.46, -0.12], sitting = gear === 'machine';
  return {
    view: sitting ? [24, 14] : [20, 10],
    body: t => sitting ? leaning(seat, 4) : { hips: [0, TALL - 0.012, -0.05], pelvis: { lean: lean * 0.6 }, chest: { lean: lean + 5 * t } },
    feet: sitting ? onFloor(0.2, 0.4) : () => ({ L: { at: [0.12, ANKLE, 0.2], toe: [0.1, 0, 1], knee: [0.1, 0, 1] }, R: { at: [-0.14, ANKLE + 0.03, -0.26], toe: [-0.25, -0.12, 1], up: [0, 1, 0.12], knee: [-0.2, 0, 1] } }),
    hands: (t, T) => sides(s => {
      const a = mix(from[0], to[0], t), e = mix(from[1], to[1], t), S = T.chest(s * 0.203, 0, 0), far = 0.55;
      return { at: add(S, [s * cos(a) * cos(e), sin(e), sin(a) * cos(e)], far), thumb: [0, 1, 0.15], elbow: [s * 0.7, -0.35, -0.8] };
    }),
    things: (p, pose) => ['L', 'R'].flatMap((side, i) => {
      const s = i ? -1 : 1, g = p['grip' + side];
      if (gear === 'machine') return [...(i ? [] : G.chair(seat, 4, { back: 0.85 })), ...G.rod(add(g, [0, -0.1, 0]), [g[0], 1.72, g[2]], 0.018), ...G.rod([g[0], 1.72, g[2]], [s * 0.2, 1.72, -0.05], 0.022), ...G.disc([s * 0.2, 1.72, -0.05], [0, 1, 0], 0.045, 0.06), ...G.rod([s * 0.2, 1.72, -0.05], [s * 0.1, 1.72, -0.36], 0.022), ...(i ? [] : G.rod([0, 0, -0.42], [0, 1.76, -0.4], 0.035))];
      if (gear === 'band') return [...G.band(g, [s * 0.28, 1.28, -0.95]), ...G.handle(g, pose.hands[side].thumb), ...(i ? [] : [...G.rod([-0.28, 1.28, -0.95], [0.28, 1.28, -0.95], 0.02), ...G.rod([0, 0, -0.95], [0, 2, -0.95], 0.035)])];
      const at = [s * 1.12, high, -0.3];
      return [...G.cable(g, at), ...G.pulley(at), ...G.handle(g, pose.hands[side].thumb)];
    }),
  };
}

/** A straight body between the feet and the shoulders, face down. `rise`: height of the ankles. */
function plank({ wide = 0.27, rise = 0.17, low = 0.21, high = 0.555, tuck = 1, bench = false, base = 0 }) {
  const back = -1.2, line = t => Math.asin((mix(high, low, t) - rise) / 1.31) * 180 / Math.PI;
  return {
    view: [62, 12],
    body: t => { const a = line(t); return { hips: [0, rise + 0.86 * sin(a), back + 0.86 * cos(a)], pelvis: { lean: 90 - a }, head: { lean: 72 - a } }; },
    feet: () => sides(s => ({ at: [s * 0.08, rise, back], toe: [0, -1, 0.1], up: [0, 0.1, 1], knee: [s * 0.05, -1, 0.1], bend: 62 })),
    hands: (t, T) => { const z = back + 1.31 * cos(line(0)) - 0.03; return sides(s => ({ at: [s * wide, base + 0.022, z], thumb: over(s), hand: [s * 0.1, 0, 1], elbow: [s * 0.9 * tuck, 0.3, -1], open: true })); },
    things: () => base ? (z => [...G.pad([0, base - 0.035, z + 0.03], [0.95, 0.3, 0.07]), ...G.legs([-0.36, base - 0.07, z + 0.03], [0.36, base - 0.07, z + 0.03])])(back + 1.31 * cos(line(0))) : bench ? [...G.pad([0, rise - 0.175, back + 0.02], [0.75, 0.3, 0.07]), ...G.legs([-0.3, rise - 0.2, back], [0.3, rise - 0.2, back])] : [],
  };
}

function dip({ lean = [10, 30], bars = true, load = false }) {
  return {
    view: [38, 8],
    body: t => { const l = mix(...lean, t), y = 1.12 + mix(0.585, 0.29, t); return { hips: [0, y - 0.451 * cos(l), -0.451 * sin(l) + 0.03 + 0.06 * t], pelvis: { lean: l }, head: { lean: l * 0.4 } }; },
    feet: (t, T) => sides(s => { const h = T.hips(s * 0.108, 0, 0); return { at: [s * 0.09, h[1] - 0.62, h[2] - 0.4], toe: [0, -0.8, 0.3], up: [0, 0.3, 0.8], knee: [s * 0.1, 0, 1] }; }),
    hands: () => sides(s => ({ at: [s * 0.29, 1.12, 0], thumb: forward(), elbow: [s * 0.35, 0, -1] })),
    things: p => bars ? (load ? [...G.plate(add(p.hips, [0, -0.36, 0.1]), [0, 0.15, 1], 0.15), ...G.cable(add(p.hips, [0, -0.02, 0.12]), add(p.hips, [0, -0.24, 0.12]))] : []).concat([1, -1].flatMap(s => [...G.rod([s * 0.29, 1.12, -0.42], [s * 0.29, 1.12, 0.3], 0.019), ...G.rod([s * 0.29, 0, -0.42], [s * 0.29, 1.12, -0.42], 0.024), ...G.rod([s * 0.29, 0.02, -0.7], [s * 0.29, 0.02, 0.1], 0.024)])) : [],
  };
}

function pullover({ gear }) {
  const base = press({}), x = gear === 'barbell' ? 0.17 : 0.045;
  return {
    ...base,
    view: [62, 14],
    hands: (t, T) => sides(s => { const a = mix(6, 98, t); return { at: reachTo(T, s, s * x, [0, cos(a), -sin(a)], 0.95), thumb: gear === 'barbell' ? over(s) : [-s, 0, 0], elbow: [s, 0.2, -0.3] }; }),
    things: (p, pose, t, T) => {
      const middle = lerp(p.gripL, p.gripR, 0.5), away = norm(sub(middle, T.chest(0, 0, 0)));
      return [...G.flatBench(-0.86, 0.3), ...(gear === 'barbell' ? G.barbell(p, HALF) : G.dumbbell(add(middle, away, 0.055), away))];
    },
  };
}

// ---------- Back ----------

function pulldown({ grip = 0.43, hold = over, low = 0.06, one = false }) {
  return {
    view: [146, 10],
    body: t => ({ hips: [0, 0.585, 0], pelvis: { lean: -4 }, chest: { lean: mix(-6, -17, t) }, head: { lean: mix(-14, -8, t) } }),
    feet: onFloor(0.17, 0.4),
    hands: (t, T) => sides(s => one && s < 0 ? resting(T, s) : { at: lerp(reachTo(T, s, s * grip, [0, 1, 0.16]), T.chest(s * grip, low, 0.17), t), thumb: hold(s), elbow: [s * (grip > 0.3 ? 1 : 0.5), -0.8, grip > 0.3 ? 0 : 0.4] }),
    things: (p, pose) => {
      const middle = lerp(p.gripL, p.gripR, 0.5), top = [0, 2.18, 0.22];
      return [...G.pad([0, 0.45, 0.06], [0.32, 0.4, 0.07]), ...G.legs([0, 0.42, 0.06]), ...G.rod([-0.26, 0.735, 0.26], [0.26, 0.735, 0.26], 0.055, { fill: 'pad' }), ...G.rod([0, 0.735, 0.26], [0, 0.735, 0.62], 0.022), ...G.rod([0, 0, 0.64], [0, 2.22, 0.64], 0.035), ...G.rod([0, 2.22, 0.66], [0, 2.22, 0.18], 0.025), ...G.disc(top, [1, 0, 0], 0.05, 0.03),
        ...(one ? [...G.handle(p.gripL, [0, 0, 1]), ...G.cable(p.gripL, top)] : hold === backward ? [...G.handle(p.gripL, [0, 0, 1]), ...G.handle(p.gripR, [0, 0, 1]), ...G.cable(add(middle, [0, 0.09, 0]), top), ...G.rod(p.gripL, add(middle, [0, 0.09, 0]), 0.012), ...G.rod(p.gripR, add(middle, [0, 0.09, 0]), 0.012)] : [...G.straightBar(p, grip + 0.12), ...G.cable(middle, top)])];
    },
  };
}

function pullup({ grip = 0.36, hold = over, help = false, load = false }) {
  const bar = 2.24;
  return {
    view: [150, 4],
    body: t => { const far = Math.sqrt(ARM ** 2 - (grip - 0.203) ** 2), l = mix(-2, -10, t); return { hips: [0, bar - mix(far, 0.2, t) - 0.451 * cos(l), mix(0, 0.02, t) + 0.451 * sin(l) - 0.026 - 0.1 * t], pelvis: { lean: l }, head: { lean: mix(-8, -16, t) } }; },
    feet: (t, T) => sides(s => { const h = T.hips(s * 0.108, 0, 0); return help ? { at: [s * 0.1, h[1] - 0.44, h[2] - 0.42], toe: [0, -0.7, -0.6], up: [0, 0.6, -0.7], knee: [0, -0.2, 1] } : { at: [s * 0.05, h[1] - 0.63 , h[2] - 0.4], toe: [0, -0.85, 0], up: [0, 0, 0.8], knee: [s * 0.15, 0, 1] }; }),
    hands: () => sides(s => ({ at: [s * grip, bar, 0], thumb: hold(s), elbow: [s, -0.5, grip > 0.25 ? -0.1 : 0.4] })),
    things: (p, pose) => {
      const y = p.kneeL[1] - 0.095, z = p.kneeL[2] - 0.1;
      return [...(hold === backward ? [1, -1].flatMap(s => G.rod([s * grip, bar, -0.16], [s * grip, bar, 0.3], 0.017)).concat(G.rod([-0.62, bar, 0.3], [0.62, bar, 0.3], 0.019)) : G.rod([-0.72, bar, 0], [0.72, bar, 0], 0.017)), ...[1, -1].flatMap(s => G.rod([s * (hold === backward ? 0.62 : 0.72), 0, hold === backward ? 0.3 : 0], [s * (hold === backward ? 0.62 : 0.72), bar + 0.04, hold === backward ? 0.3 : 0], 0.03)),
        ...(load ? [...G.plate(add(p.hips, [0, -0.38, 0.12]), [0, 0.15, 1], 0.15), ...G.cable(add(p.hips, [0, -0.02, 0.12]), add(p.hips, [0, -0.25, 0.13]))] : []),
        ...(help ? [...G.pad([0, y, z], [0.4, 0.38, 0.08]), ...G.rod([0, y - 0.05, z + 0.05], [0, y - 0.18, 0.62], 0.028), ...G.rod([0, 0, 0.64], [0, 1.9, 0.64], 0.035)] : [])];
    },
  };
}

const cableRow = {
  view: [118, 12],
  body: t => ({ hips: [0, 0.43, -0.05], pelvis: { lean: mix(4, -3, t) }, chest: { lean: mix(14, -6, t) }, head: { lean: 2 } }),
  feet: () => sides(s => ({ at: [s * 0.13, 0.36, 0.72], toe: [s * 0.08, 0.86, 0.5], up: [0, 0.5, -0.86], knee: [s * 0.15, 1, 0.2] })),
  hands: (t, T) => sides(s => ({ at: lerp(reachTo(T, s, s * 0.045, [0, -0.2, 1]), T.chest(s * 0.045, -0.3, 0.17), t), thumb: [0, 1, 0.1], elbow: [s * 0.25, -0.6, -1] })),
  things: p => { const m = lerp(p.gripL, p.gripR, 0.5), top = [0, 0.62, 1.3], join = add(m, [0, 0, 0.09]); return [...G.pad([0, 0.295, -0.05], [0.34, 0.5, 0.07]), ...G.legs([0, 0.26, -0.05]), ...[1, -1].flatMap(s => G.pad([s * 0.13, 0.4, 0.835], [0.14, 0.32, 0.03], [0, 0.45, -0.9], [0, 0.9, 0.45])), ...G.handle(p.gripL, [0, 1, 0.1]), ...G.handle(p.gripR, [0, 1, 0.1]), ...G.rod(p.gripL, join, 0.012), ...G.rod(p.gripR, join, 0.012), ...G.cable(join, top), ...G.pulley(top, { top: 1.5 }), ...G.rod([0, 0.05, -0.2], [0, 0.05, 1.36], 0.03)]; },
};
const machineRow = {
  view: [126, 12],
  body: t => ({ hips: [0, 0.62, 0], pelvis: { lean: 6 }, chest: { lean: mix(8, 4, t) }, head: { lean: 0 } }),
  feet: onFloor(0.24, 0.36),
  hands: (t, T) => sides(s => ({ at: lerp(reachTo(T, s, s * 0.2, [0, -0.08, 1]), T.chest(s * 0.27, -0.17, 0.07), t), thumb: [0, 1, 0.1], elbow: [s * 0.45, -0.4, -1] })),
  things: (p, pose, t, T) => { const chest = [0, 1.0, 0.27]; return [...G.pad([0, 0.485, 0], [0.34, 0.38, 0.07]), ...G.legs([0, 0.45, 0]), ...G.pad(chest, [0.27, 0.36, 0.07], [0, 0.08, -1], [0, 1, 0.08]), ...G.rod([0, 0.95, 0.3], [0, 0.95, 0.75], 0.025), ...G.rod([0, 0, 0.78], [0, 1.75, 0.78], 0.035), ...['L', 'R'].flatMap((side, i) => { const s = i ? -1 : 1, g = p['grip' + side], up = [s * 0.34, 1.7, 0.62]; return [...G.handle(g, [0, 1, 0.1]), ...G.rod(add(g, [0, 0.065, 0.007]), up, 0.02), ...G.disc(up, [1, 0, 0], 0.045, 0.05)]; }), ...G.rod([-0.34, 1.7, 0.62], [0.34, 1.7, 0.62], 0.022), ...G.rod([0, 1.7, 0.62], [0, 1.7, 0.78], 0.025)]; },
};
const invertedRow = (() => {
  const bar = [0, 0.98, -0.2], foot = 1.02, line = t => Math.asin((mix(0.42, 0.80, t) - 0.09) / 1.31) * 180 / Math.PI;
  return {
    view: [58, 10],
    body: t => { const a = line(t); return { hips: [0, 0.09 + 0.86 * sin(a), foot - 0.86 * cos(a)], pelvis: { lean: a - 90 }, head: { lean: a - 84 } }; },
    feet: () => sides(s => ({ at: [s * 0.09, 0.09, foot], toe: [s * 0.15, 1, 0.15], up: [0, 0.15, -1], knee: [0, 1, 0] })),
    hands: () => sides(s => ({ at: [s * 0.34, bar[1], bar[2]], thumb: over(s), elbow: [s, -0.6, 0.5] })),
    things: () => [...G.rod([-0.75, bar[1], bar[2]], [0.75, bar[1], bar[2]], 0.017), ...[1, -1].flatMap(s => [...G.rod([s * 0.75, 0, bar[2]], [s * 0.75, 1.25, bar[2]], 0.028), ...G.rod([s * 0.75, 0.025, bar[2] - 0.3], [s * 0.75, 0.025, bar[2] + 0.3], 0.025)])],
  };
})();

const bent = (lean, hips = [0, 0.84, -0.21]) => t => ({ hips, pelvis: { lean: lean - 4 }, chest: { lean }, head: { lean: lean - 34 } });
function bentRow({ gear = 'barbell', hold = over, grip = 0.32, view = [58, 10], lean = 62, hips }) {
  return {
    view,
    body: bent(lean, hips),
    feet: standing(0.15, 0.2),
    hands: (t, T) => sides(s => ({ at: lerp(hang(T, s, s * grip, gear === 'dumbbell' ? T.chest(0, 0, 0)[2] - 0.05 : 0.17), T.chest(s * grip, -0.3, gear === 'dumbbell' ? 0.1 : 0.155), t), thumb: hold(s), elbow: [s * (hold === under ? 0.3 : 0.7), 1, -0.7] })),
    things: (p, pose) => gear === 'smith' ? G.smith(p) : gear === 'dumbbell' ? G.dumbbells(p, pose) : G.barbell(p),
  };
}
const tBarRow = {
  view: [56, 12],
  body: bent(55, [0, 0.80, -0.24]),
  feet: standing(0.24, 0.3, 0),
  hands: (t, T) => sides(s => ({ at: lerp(hang(T, s, s * 0.07, 0.16), T.chest(s * 0.07, -0.27, 0.17), t), thumb: [0, 0.25, 1], elbow: [s * 0.4, 0.8, -1] })),
  things: p => { const m = add(lerp(p.gripL, p.gripR, 0.5), [0, -0.05, 0]), far = [0, 0.06, -1.25], way = norm(sub(m, far)), end = add(m, way, 0.3); return [...G.rod(far, end, 0.017), ...G.disc(add(m, way, 0.2), way, 0.19, 0.05, { rings: [0.2, 0.8, 0], fill: 'plate' }), ...G.handle(p.gripL, [0, 0.25, 1]), ...G.handle(p.gripR, [0, 0.25, 1]), ...G.rod(p.gripL, p.gripR, 0.012), ...G.pad([0, 0.03, -1.27], [0.22, 0.22, 0.06])]; },
};
const oneArmRow = {
  view: [-62, 12],
  body: t => ({ hips: [0.03, 0.885, -0.2], pelvis: { lean: 78 }, chest: { lean: 80, turn: mix(-3, 6, t) }, head: { lean: 58 } }),
  feet: () => ({ L: { at: [0.16, 0.53, -0.62], toe: [0, -0.35, -1], up: [0, 1, -0.35], knee: [0, -1, 0.35] }, R: { at: [-0.22, ANKLE, -0.24], toe: [-0.2, 0, 1], knee: [-0.15, 0, 1] } }),
  hands: (t, T) => ({ L: { at: [0.19, 0.475, 0.28], thumb: [-1, 0, 0], hand: [0.1, 0, 1], elbow: [1, 0, -0.5], open: true, empty: true }, R: { at: lerp(hang(T, -1, -0.24, 0.26), T.chest(-0.26, -0.3, 0.05), t), thumb: forward(), elbow: [-0.3, 1, -0.4] } }),
  things: (p, pose) => [...G.dumbbells(p, pose), ...G.pad([0.17, 0.42, -0.12], [0.29, 1.15, 0.07]), ...G.legs([0.17, 0.39, -0.55], [0.17, 0.39, 0.32]), ...G.rod([-0.02, 0.022, -0.55], [0.36, 0.022, -0.55], 0.022), ...G.rod([-0.02, 0.022, 0.32], [0.36, 0.022, 0.32], 0.022)],
};
const straightArm = {
  view: [112, 8],
  body: t => ({ hips: [0, 0.905, -0.1], pelvis: { lean: 12 }, chest: { lean: mix(26, 16, t) }, head: { lean: 8 } }),
  feet: standing(0.13, 0.15),
  hands: (t, T) => sides(s => { const a = mix(118, 14, t); return { at: reachTo(T, s, s * 0.2, [0, -cos(a), sin(a)], 0.985), thumb: over(s), elbow: [s, 0.3, -0.4] }; }),
  things: p => { const top = [0, 2.05, 0.92]; return [...G.straightBar(p, 0.3), ...G.cable(lerp(p.gripL, p.gripR, 0.5), top), ...G.pulley(top)]; },
};

// ---------- Lower back and traps ----------

/** Lifting something from the floor (`floor`) or lowering it from standing. */
function hinge({ gear = 'barbell', grip = 0.3, floor = true, low, view = [62, 8], hold = over, wide = 0.14, out = 0.2, pins = false }) {
  const down = low ?? (floor ? { hips: [0, 0.6, -0.33], lean: 60 } : { hips: [0, 0.87, -0.3], lean: 74 });
  return {
    view,
    body: t => {
      const d = floor ? 1 - t : t;
      return { hips: lerp([0, TALL - (wide > 0.2 ? wide * wide * 0.55 : 0), 0], down.hips, d), pelvis: { lean: mix(0, down.lean - 6, d) }, chest: { lean: mix(0, down.lean, d) }, head: { lean: mix(0, down.lean - 30, d) } };
    },
    feet: standing(wide, out),
    hands: (t, T) => { const d = floor ? 1 - t : t; return sides(s => ({ at: hang(T, s, s * grip, gear === 'trap' ? 0.02 : gear === 'kettlebell' ? mix(0.13, 0.05, d) : mix(gear === 'dumbbell' ? 0.13 : 0.145, floor ? 0.09 : 0.11, d)), thumb: hold(s), elbow: [s * 0.6, 0, -1] })); },
    things: (p, pose) => gear === 'dumbbell' ? G.dumbbells(p, pose) : gear === 'smith' ? G.smith(p) : gear === 'trap' ? G.trapBar(p) : gear === 'kettlebell' ? G.kettlebell(lerp(p.gripL, p.gripR, 0.5), [1, 0, 0], [0, -1, 0])
      : [...G.barbell(p), ...(pins ? [1, -1].flatMap(s => [...G.rod([s * 0.55, 0.60, -0.25], [s * 0.55, 0.60, 0.5], 0.026), ...G.rod([s * 0.55, 0, -0.25], [s * 0.55, 1.7, -0.25], 0.028, { frame: true }), ...G.rod([s * 0.55, 0, 0.5], [s * 0.55, 1.7, 0.5], 0.028, { frame: true })]) : [])],
  };
}
/** The bar rests on the upper back. */
const onBack = (T, s, grip = 0.42) => ({ at: T.chest(s * grip, 0.045, -0.145), thumb: over(s), elbow: T.chestWay([s * 0.5, -1, -0.45]) });
const goodMorning = {
  view: [66, 8],
  body: t => ({ hips: lerp([0, TALL, 0], [0, 0.875, -0.3], t), pelvis: { lean: mix(2, 66, t) }, chest: { lean: mix(5, 72, t) }, head: { lean: mix(0, 44, t) } }),
  feet: standing(0.15, 0.2),
  hands: (t, T) => sides(s => onBack(T, s)),
  things: p => G.barbell(p, HALF),
};
const backExtension = {
  view: [74, 8],
  body: t => ({ hips: [0, 0.96, 0.02], pelvis: { lean: mix(42, 82, t) }, chest: { lean: mix(44, 118, t) }, head: { lean: mix(36, 112, t) } }),
  feet: () => sides(s => ({ at: [s * 0.09, 0.34, -0.565], toe: [s * 0.1, -0.35, 1], up: [0, 1, 0.35], knee: [0, -0.3, 1] })),
  hands: (t, T) => sides(s => ({ at: T.chest(-s * 0.1, -0.1 - (s > 0 ? 0.05 : 0), 0.17), thumb: T.chestWay([-s * 0.3, 1, 0]), hand: T.chestWay([-s, 0.3, 0]), elbow: T.chestWay([s, -0.8, 0.3]), open: true })),
  things: () => [...[1, -1].flatMap(s => G.pad([s * 0.1, 0.83, 0.1], [0.17, 0.26, 0.07], [0, 0.62, -0.78], [0, 0.78, 0.62])), ...G.rod([-0.2, 0.42, -0.66], [0.2, 0.42, -0.66], 0.045, { fill: 'pad' }), ...G.rod([0, 0.8, 0.13], [0, 0.03, 0.34], 0.028), ...G.rod([0, 0.42, -0.66], [0, 0.45, 0.23], 0.024), ...G.rod([-0.25, 0.03, 0.34], [0.25, 0.03, 0.34], 0.024), ...G.rod([0, 0.44, -0.4], [0, 0.03, -0.62], 0.024), ...G.rod([-0.25, 0.03, -0.62], [0.25, 0.03, -0.62], 0.024)],
};
function shrug({ gear, grip = 0.27, z = 0.13, hold = over }) {
  return {
    view: [24, 6], quick: true,
    body: t => ({ ...upright, head: { lean: mix(2, -2, t) }, shrug: 0.068 * t }),
    feet: standing(0.13, 0.2),
    hands: (t, T) => sides(s => ({ at: add(hang(T, s, s * grip, z), [0, 0.068 * t, 0]), thumb: hold(s), elbow: [s * 0.5, 0, -1] })),
    things: (p, pose) => gear === 'dumbbell' ? G.dumbbells(p, pose) : gear === 'trap' ? G.trapBar(p) : gear === 'smith' ? G.smith(p) : gear === 'cable' ? [...G.straightBar(p, 0.3), ...G.cable(lerp(p.gripL, p.gripR, 0.5), [0, 0.1, 0.5]), ...G.pulley([0, 0.1, 0.5], { top: 1.3 })] : G.barbell(p),
  };
}

// ---------- Shoulders ----------

const shoulderSeat = [0, 0.46, -0.12];
function overhead({ gear = 'barbell', grip = 0.3, seated = false, one = false, twist = false, neutral = false, push = false }) {
  const free = ['dumbbell', 'kettlebell', 'band'].includes(gear), dip = t => push ? 0.13 * sin(180 * clamp(t / 0.34)) : 0;
  return {
    view: [30, 8],
    body: t => seated ? { ...leaning(shoulderSeat, 6), head: { lean: 0 } } : { hips: [0, TALL - dip(t), -dip(t) * 0.25], pelvis: { lean: dip(t) * 60 }, chest: { lean: mix(-3, -5, t) }, head: { lean: gear === 'barbell' ? -8 * sin(180 * t) : 0 } },
    feet: seated ? onFloor(0.22, 0.4) : standing(0.15, 0.2),
    hands: (t, T) => sides(s => {
      if (one && s < 0) return resting(T, s);
      const S = T.chest(s * 0.203, 0, 0), top = reachTo(T, s, s * (free ? 0.17 : grip), [0, 1, 0.02]);
      const low = twist ? T.chest(s * 0.13, 0.0, 0.24) : free ? T.chest(s * 0.4, 0.08, 0.02) : gear === 'machine' ? T.chest(s * 0.37, 0.05, 0.06) : T.chest(s * grip, 0.0, 0.165);
      const u = push ? clamp((t - 0.24) / 0.76) : t, at = lerp(low, top, u);
      // The bar goes up in front of the face and only then back over the head.
      if (gear === 'smith') at[2] = low[2] - 0.01;
      if (gear === 'barbell') at[2] = mix(low[2], top[2], clamp((t - 0.45) / 0.55) ** 1.3);
      const turn = twist ? clamp(t / 0.6) * 180 : 180;
      return { at, thumb: twist ? [s * cos(turn), 0, -sin(turn)] : neutral ? backward() : over(s), elbow: twist ? [s * mix(0.2, 1, clamp(t * 2)), -1, mix(1, 0, clamp(t * 2))] : neutral ? [s * 0.3, -1, 0.5] : [s, -0.8, gear === 'barbell' ? 0.35 : 0] };
    }),
    things: (p, pose) => [
      ...(seated ? G.chair(shoulderSeat, 6, { back: 0.8 }) : []),
      ...(gear === 'kettlebell' ? G.kettlebell(p.gripL, pose.hands.L.thumb, [0, -0.35, -1]) : gear === 'band' ? ['L', 'R'].flatMap((side, i) => [...G.band(p['grip' + side], [i ? -0.15 : 0.15, 0.015, 0.02]), ...G.handle(p['grip' + side], pose.hands[side].thumb)]) : gear === 'smith' ? G.smith(p) : free ? G.dumbbells(p, pose) : gear === 'barbell' ? G.barbell(p, seated ? HALF : {}) : ['L', 'R'].flatMap((side, i) => { const s = i ? -1 : 1, g = p['grip' + side], back = [s * 0.46, 1.32, -0.62]; return [...G.rod([g[0] - s * 0.08, g[1], g[2]], [s * 0.46, g[1], g[2]], 0.017), ...G.rod([s * 0.46, g[1], g[2]], back, 0.024), ...G.disc(back, [1, 0, 0], 0.05, 0.06), ...(i ? [] : [...G.rod([-0.46, 1.32, -0.62], [0.46, 1.32, -0.62], 0.024), ...G.rod([0, 0, -0.62], [0, 1.6, -0.62], 0.035)])]; })),
    ],
  };
}

function lateralRaise({ gear = 'dumbbell', seated = false }) {
  const one = gear === 'cable';
  return {
    view: [14, 6],
    body: () => seated ? { hips: [0, 0.575, 0], pelvis: { lean: 0 }, chest: { lean: 5 } } : { ...upright, chest: { lean: 5 } },
    feet: seated ? onFloor(0.12, 0.4) : standing(0.12, 0.2),
    hands: (t, T) => sides(s => {
      if (one && s < 0) return resting(T, s);
      const a = mix(one ? -6 : 9, 86, t), S = T.chest(s * 0.203, 0, 0);
      return { at: add(S, norm([s * sin(a), -cos(a), 0.2]), 0.58), thumb: forward(), elbow: [0, 0.25, -1] };
    }),
    things: (p, pose) => one ? [...G.cable(p.gripL, [-0.62, 0.12, 0.18]), ...G.handle(p.gripL, forward()), ...G.pulley([-0.62, 0.12, 0.18], { top: 1.5 })] : gear === 'band' ? ['L', 'R'].flatMap((side, i) => [...G.band(p['grip' + side], [i ? -0.12 : 0.12, 0.015, 0.05]), ...G.handle(p['grip' + side], pose.hands[side].thumb)]) : [...(seated ? G.flatBench(-0.42, 0.24, 0.46) : []), ...G.dumbbells(p, pose)],
  };
}
function frontRaise({ gear, grip = 0.2, one = false }) {
  return {
    view: [58, 6],
    body: t => ({ ...upright, chest: { lean: mix(2, -3, t) } }),
    feet: standing(0.13, 0.2),
    hands: (t, T) => sides(s => { const a = mix(13, 90, one && s < 0 ? 0 : t); return { at: reachTo(T, s, s * grip, [0, -cos(a), sin(a)], 0.985), thumb: gear === 'plate' ? [0, sin(a), cos(a)] : over(s), elbow: [s, 0.4, -0.5] }; }),
    things: (p, pose) => gear === 'dumbbell' ? G.dumbbells(p, pose) : gear === 'plate' ? G.plate(lerp(p.gripL, p.gripR, 0.5), norm(cross([1, 0, 0], sub(lerp(p.gripL, p.gripR, 0.5), lerp(p.shoulderL, p.shoulderR, 0.5))))) : gear === 'cable' ? [...G.straightBar(p, 0.22), ...G.cable(lerp(p.gripL, p.gripR, 0.5), [0, 0.1, -0.62]), ...G.pulley([0, 0.1, -0.62], { top: 1.4 })] : G.barbell(p, HALF),
  };
}
function uprightRow({ gear }) {
  const free = gear === 'dumbbell', grip = free ? 0.17 : 0.19;
  return {
    view: [22, 6],
    body: () => upright,
    feet: standing(0.13, 0.2),
    hands: (t, T) => sides(s => ({ at: lerp(hang(T, s, s * grip, 0.15), T.chest(s * grip, -0.07, 0.17), t), thumb: over(s), elbow: [s, 0.75, 0.1] })),
    things: (p, pose) => free ? G.dumbbells(p, pose) : gear === 'cable' ? [...G.straightBar(p, 0.28), ...G.cable(lerp(p.gripL, p.gripR, 0.5), [0, 0.1, 0.42]), ...G.pulley([0, 0.1, 0.42], { top: 1.1 })] : gear === 'smith' ? G.smith(p) : G.barbell(p, HALF),
  };
}
function bentFly({ support = false, cable = false }) {
  const lean = 76, seat = [0, 0.44, -0.02];
  return {
    view: [26, 14],
    body: cable ? () => ({ hips: [0, 0.545, -0.05], pelvis: { lean: 52 }, chest: { lean: 66 }, head: { lean: 44 } }) : t => bent(lean, [0, 0.86, -0.26])(t),
    feet: cable ? () => sides(s => ({ at: [s * 0.13, ANKLE, 0.34], toe: [s * 0.1, 0, 1], knee: [s * 0.1, 1, 0.6] })) : standing(0.15, 0.2),
    hands: (t, T) => sides(s => { const a = mix(cable ? -14 : -10, 82, t), far = 0.55; return { at: T.chest(s * (0.203 + sin(a) * far), -0.02, cos(a) * far), thumb: T.chestWay([0, 1, 0]), elbow: T.chestWay([s * 0.5, -0.4, -1]) }; }),
    things: (p, pose, t, T) => [
      ...(cable ? ['L', 'R'].flatMap((side, i) => { const s = i ? -1 : 1, g = p['grip' + side], at = [-s * 1.0, 0.12, 0.3]; return [...G.cable(g, at), ...G.pulley(at, { top: 1.3 }), ...G.handle(g, pose.hands[side].thumb)]; }).concat(G.pad([0, 0.4, -0.05], [0.4, 0.34, 0.07]), G.legs([0, 0.37, -0.05])) : G.dumbbells(p, pose)),
      ...(support ? (() => { const h = add(p.head, [0, 0.06, 0.09]); return [...G.pad([0, h[1] - 0.22, h[2] + 0.1], [0.3, 0.5, 0.07], [0, 0.55, -0.83], [0, 0.83, 0.55]), ...G.rod([0, h[1] - 0.2, h[2] + 0.13], [0, 0.03, h[2] + 0.32], 0.025), ...G.rod([-0.22, 0.025, h[2] + 0.32], [0.22, 0.025, h[2] + 0.32], 0.024)]; })() : []),
    ],
  };
}
const reversePecDeck = {
  view: [150, 14],
  body: () => ({ hips: [0, 0.57, -0.02], pelvis: { lean: 5 }, head: { lean: 0 } }),
  feet: onFloor(0.24, 0.3),
  hands: (t, T) => sides(s => { const a = mix(98, -2, t), S = T.chest(s * 0.203, 0, 0); return { at: add(S, [s * cos(a), -0.06, sin(a)], 0.57), thumb: upward(), elbow: [s * 0.4, -0.5, -0.8] }; }),
  things: p => [...G.pad([0, 0.435, -0.02], [0.34, 0.36, 0.07]), ...G.legs([0, 0.4, -0.02]), ...G.pad([0, 0.98, 0.2], [0.27, 0.52, 0.07], [0, 0.06, -1], [0, 1, 0.06]), ...G.rod([0, 0.9, 0.23], [0, 0.9, 0.42], 0.028), ...G.rod([0, 0, 0.44], [0, 1.78, 0.44], 0.035), ...['L', 'R'].flatMap((side, i) => { const s = i ? -1 : 1, g = p['grip' + side], pivot = [s * 0.14, 1.75, 0.1]; return [...G.rod(add(g, [0, -0.09, 0]), [g[0], 1.75, g[2]], 0.018), ...G.rod([g[0], 1.75, g[2]], pivot, 0.022), ...G.disc(pivot, [0, 1, 0], 0.045, 0.06), ...G.rod(pivot, [0, 1.75, 0.44], 0.022)]; })],
};
const facePull = {
  view: [118, 10],
  body: t => ({ hips: [0, TALL - 0.015, -0.04], pelvis: { lean: mix(2, -4, t) }, chest: { lean: mix(4, -7, t) }, head: { lean: 0 } }),
  feet: () => ({ L: { at: [0.13, ANKLE, 0.12], toe: [0.15, 0, 1], knee: [0.1, 0, 1] }, R: { at: [-0.14, ANKLE, -0.2], toe: [-0.25, 0, 1], knee: [-0.2, 0, 1] } }),
  hands: (t, T) => sides(s => ({ at: lerp(reachTo(T, s, s * 0.05, [0, 0.14, 1]), T.chest(s * 0.24, 0.17, 0.15), t), thumb: lerp([s * 0.1, 1, -0.2], [s * 0.25, 0.7, -0.9], t), elbow: [s, 0.12, -0.1] })),
  things: p => { const top = [0, 1.62, 1.1], knot = lerp(lerp(p.gripL, p.gripR, 0.5), top, 0.22); return [...G.rod(add(p.gripL, sub(p.gripL, knot), 0.25), knot, 0.013), ...G.rod(add(p.gripR, sub(p.gripR, knot), 0.25), knot, 0.013), ...G.ball(knot, 0.025), ...G.cable(knot, top), ...G.pulley(top)]; },
};
const pullApart = {
  view: [30, 8],
  body: () => upright,
  feet: standing(0.13, 0.2),
  hands: (t, T) => sides(s => { const a = mix(96, 8, t), S = T.chest(s * 0.203, 0, 0); return { at: add(S, [s * cos(a), 0, sin(a)], 0.57), thumb: upward(), elbow: [s * 0.4, -0.5, -0.8] }; }),
  things: p => G.band(p.gripL, p.gripR),
};

// ---------- Arms ----------

/** Forearm of an arm whose elbow stays still. `arm` and `bend`: degrees forward from hanging, in the chest's own direction or the world's. */
function forearm(T, s, { out = 0.02, arm = 6, bend, inward = 0, own = false }) {
  const way = v => own ? T.chestWay(v) : v, S = T.chest(s * 0.203, 0, 0), elbow = add(S, way(norm([s * out / 0.255, -cos(arm), sin(arm)])), 0.255);
  const f = way(norm([-s * inward, -cos(bend), sin(bend)]));
  return { at: add(elbow, f, 0.355), elbow: add(way([0, -cos(arm - 90), sin(arm - 90)]), way([s * 0.12, 0, 0])), way: f };
}
/** Thumb up the forearm's plane, as when holding a hammer. */
const hammer = bend => [0, sin(bend), cos(bend)];

function curl({ gear = 'dumbbell', hold = under, one = false, seat = null, lean = 0, x = 0, bend = [12, 142], arm = 6, cross: over2 = false, drag = false, turnOver = false, view = [40, 6] }) {
  const sitting = seat === 'bench', reclined = seat === 'incline', at = [0, 0.46, -0.05];
  return {
    view,
    body: () => sitting ? { hips: [0, 0.575, 0], pelvis: { lean: 0 }, chest: { lean: 2 } } : reclined ? leaning(at, 38) : { ...upright, chest: { lean } },
    feet: sitting || reclined ? onFloor(0.19, 0.42) : standing(0.13, 0.2),
    hands: (t, T, phase = 0) => sides(s => {
      const moving = one && s < 0 ? 0 : t, b = mix(...bend, moving), a = arm + (over2 ? 10 * moving : 6 * moving);
      const wide = x ? (x - 0.203) * s : 0, f = forearm(T, s, { out: 0.03 + Math.abs(wide) * 0.4, arm: reclined ? 0 : a, bend: b, inward: over2 ? 0.75 * moving : x ? (0.203 - x) * 1.6 : gear === 'dumbbell' || gear === 'one' ? 0 : 0.0 });
      if (drag) return { at: lerp(hang(T, s, s * 0.21, 0.13), T.chest(s * 0.21, -0.2, 0.155), t), thumb: under(s), elbow: [s * 0.2, -0.1, -1] };
      // A Zottman curl goes up with the palms up and comes down with the palms down.
      const flip = turnOver ? clamp((phase - 0.42) / 0.12) - clamp((phase - 0.88) / 0.1) : 0;
      const thumb = flip ? add(add([0, 0, 0], under(s), cos(180 * flip)), hammer(b), sin(180 * flip)) : hold === hammer ? hammer(b) : hold(s);
      return { ...f, thumb, ...(one && s < 0 && gear !== 'dumbbell' ? resting(T, s) : {}) };
    }),
    things: (p, pose, t) => {
      const things = [];
      if (sitting) things.push(...G.flatBench(-0.42, 0.24, 0.46));
      if (reclined) things.push(...G.chair(at, 38, { back: 0.82, seat: 0.34 }));
      const low = [0, 0.1, 0.42], middle = lerp(p.gripL, p.gripR, 0.5);
      if (gear === 'dumbbell') things.push(...G.dumbbells(p, pose));
      if (gear === 'kettlebell') things.push(...['L', 'R'].flatMap(side => G.kettlebell(p['grip' + side], pose.hands[side].thumb, [0, -1, 0])));
      if (gear === 'plate') things.push(...G.plate(middle, norm(cross([1, 0, 0], sub(middle, lerp(p.elbowL, p.elbowR, 0.5))))));
      if (gear === 'barbell') things.push(...G.barbell(p));
      if (gear === 'ez') things.push(...G.ezBar(p));
      if (gear === 'cable') things.push(...G.straightBar(p, 0.27), ...G.cable(middle, low), ...G.pulley(low, { top: 1.2 }));
      if (gear === 'rope') { const knot = lerp(middle, low, 0.16); things.push(...['L', 'R'].flatMap(side => G.rod(add(p['grip' + side], sub(p['grip' + side], knot), 0.4), knot, 0.013)), ...G.cable(knot, low), ...G.pulley(low, { top: 1.2 })); }
      if (gear === 'one') things.push(...G.handle(p.gripL, pose.hands.L.thumb), ...G.cable(p.gripL, [0.24, 0.1, 0.42]), ...G.pulley([0.24, 0.1, 0.42], { top: 1.2 }));
      if (gear === 'band') things.push(...['L', 'R'].flatMap((side, i) => [...G.band(p['grip' + side], [i ? -0.13 : 0.13, 0.015, 0.05]), ...G.handle(p['grip' + side], pose.hands[side].thumb)]), ...G.band([-0.13, 0.015, 0.05], [0.13, 0.015, 0.05]));
      return things;
    },
  };
}

function preacher({ gear = 'ez', hold = under, one = false, x = 0.17, view = [44, 10] }) {
  const slope = 48, start = 60, end = 166;
  return {
    view,
    body: () => ({ hips: [0, 0.6, -0.08], pelvis: { lean: 10 }, chest: { lean: 16 }, head: { lean: 8 } }),
    feet: onFloor(0.24, 0.26),
    hands: (t, T) => sides(s => {
      if (one && s < 0) return { at: T.chest(-0.2, -0.36, 0.2), thumb: [1, 0, 0.2], elbow: [-1, 0, -0.5], hand: [0.2, -0.35, 1], open: true, empty: true };
      const b = mix(start, end, t), f = forearm(T, s, { out: -0.01, arm: slope, bend: b, inward: (0.19 - x) * 1.2 });
      return { ...f, elbow: [s * 0.1, -0.7, 0.75], thumb: hold === hammer ? hammer(b) : hold(s) };
    }),
    things: (p, pose, t, T) => {
      const e = lerp(p.elbowL, one ? add(p.elbowL, [-0.4, 0, 0]) : p.elbowR, 0.5), way = [0, -cos(slope), sin(slope)], up = [0, sin(slope), cos(slope)];
      const middle = add(add([0, e[1], e[2]], way, -0.06), up, -0.085), g = lerp(p.gripL, p.gripR, 0.5), low = [0, 0.1, 0.85];
      const things = [...G.pad(middle, [0.5, 0.3, 0.07], up, way), ...G.rod(add(middle, up, -0.03), [0, 0.04, 0.34], 0.03), ...G.rod([-0.24, 0.025, 0.36], [0.24, 0.025, 0.36], 0.025), ...G.rod([0, 0.025, 0.36], [0, 0.025, -0.32], 0.025), ...G.pad([0, 0.465, -0.08], [0.32, 0.28, 0.07]), ...G.legs([0, 0.43, -0.08])];
      if (gear === 'ez') things.push(...G.ezBar(p));
      if (gear === 'dumbbell') things.push(...G.dumbbells(p, pose));
      if (gear === 'cable') things.push(...G.straightBar(p, 0.25), ...G.cable(g, low), ...G.pulley(low, { top: 1.1 }));
      if (gear === 'machine') { const pivot = [0, e[1] - 0.02, e[2]]; things.push(...G.straightBar(p, 0.3), ...[1, -1].flatMap(s => [...G.rod([s * 0.3, g[1], g[2]], [s * 0.3, pivot[1], pivot[2]], 0.02), ...G.disc([s * 0.3, pivot[1], pivot[2]], [1, 0, 0], 0.05, 0.05)])); }
      return things;
    },
  };
}
const spiderCurl = {
  view: [64, 8],
  body: () => ({ hips: [0, 0.93, -0.3], pelvis: { lean: 40 }, chest: { lean: 48 }, head: { lean: 34 } }),
  feet: () => sides(s => ({ at: [s * 0.13, ANKLE + 0.05, -0.42], toe: [s * 0.1, -0.35, 1], up: [0, 1, 0.35], knee: [0, -0.2, 1], bend: 20 })),
  hands: (t, T) => sides(s => ({ ...forearm(T, s, { out: 0, arm: 4, bend: mix(12, 138, t) }), thumb: under(s) })),
  things: (p, pose, t, T) => { const c = T.chest(0, -0.2, 0.175), up = T.chestWay([0, 0, -1]), along = T.chestWay([0, 1, 0]); return [...G.barbell(p, { load: 0.15, reach: 0.72 }), ...G.pad(c, [0.28, 0.62, 0.07], up, along), ...G.rod(add(c, up, -0.03), [0, 0.03, c[2] + 0.12], 0.028), ...G.rod([-0.24, 0.025, c[2] + 0.12], [0.24, 0.025, c[2] + 0.12], 0.025), ...G.rod([0, 0.025, c[2] + 0.12], [0, 0.025, c[2] - 0.55], 0.025)]; },
};
const concentrationCurl = {
  view: [22, 10],
  body: () => ({ hips: [0, 0.575, -0.05], pelvis: { lean: 26 }, chest: { lean: 44 }, head: { lean: 36 } }),
  feet: () => sides(s => ({ at: [s * 0.3, ANKLE, 0.34], toe: [s * 0.4, 0, 1], knee: [s * 0.9, 1, 0.7] })),
  hands: (t, T) => ({ L: { ...forearm(T, 1, { out: -0.02, arm: 4, bend: mix(10, 132, t), inward: 0.5 * t }), elbow: [0.4, 0, -1], thumb: under(1) }, R: { at: [-0.27, 0.62, 0.2], thumb: [1, 0, 0.3], hand: [0.2, -0.5, 1], elbow: [-1, 0, -0.4], open: true, empty: true } }),
  things: (p, pose) => [...G.dumbbells(p, pose), ...G.flatBench(-0.5, 0.14, 0.46)],
};

function pushdown({ gear = 'bar', hold = over, grip = 0.17, one = false }) {
  return {
    view: [48, 6],
    body: () => ({ hips: [0, TALL - 0.01, -0.04], pelvis: { lean: 5 }, chest: { lean: 11 }, head: { lean: 4 } }),
    feet: standing(0.13, 0.15),
    hands: (t, T) => sides(s => {
      if (one && s < 0) return resting(T, s);
      const b = mix(112, 14, t), f = forearm(T, s, { out: 0.02, arm: 6, bend: b, inward: gear === 'rope' ? mix(0.42, 0.05, t) : (0.2 - grip) * 2.6 });
      return { ...f, elbow: [s * 0.25, 0, -1], thumb: hold === hammer ? [0, sin(b), cos(b)].map((v, i) => i ? v : -s * 0.15) : hold(s) };
    }),
    things: (p, pose) => {
      const top = [one ? 0.2 : 0, 2.05, 0.5], m = lerp(p.gripL, p.gripR, 0.5);
      if (one) return [...G.handle(p.gripL, pose.hands.L.thumb), ...G.cable(p.gripL, top), ...G.pulley(top)];
      if (gear === 'band') return [...G.band(p.gripL, top), ...G.band(p.gripR, top), ...G.rod([-0.4, 2.05, 0.5], [0.4, 2.05, 0.5], 0.02), ...G.rod([0, 0, 0.55], [0, 2.1, 0.55], 0.035, { frame: true })];
      if (gear === 'rope') { const knot = lerp(m, top, 0.2); return [...['L', 'R'].flatMap(side => G.rod(add(p['grip' + side], sub(p['grip' + side], knot), 0.3), knot, 0.013)), ...G.ball(knot, 0.025), ...G.cable(knot, top), ...G.pulley(top)]; }
      if (gear === 'v') { const join = lerp(m, top, 0.07); return [...G.rod(p.gripL, join, 0.015), ...G.rod(p.gripR, join, 0.015), ...G.cable(join, top), ...G.pulley(top)]; }
      return [...G.straightBar(p, 0.26), ...G.cable(m, top), ...G.pulley(top)];
    },
  };
}
const machineDip = {
  view: [46, 10],
  body: () => leaning([0, 0.46, -0.12], 4),
  feet: onFloor(0.2, 0.4),
  hands: (t, T) => sides(s => ({ at: lerp(T.chest(s * 0.3, -0.27, 0.12), T.chest(s * 0.3, -0.545, 0.17), t), thumb: forward(), elbow: [s * 0.35, 0.1, -1] })),
  things: p => [...G.chair([0, 0.46, -0.12], 4, { back: 0.8 }), ...['L', 'R'].flatMap((side, i) => { const s = i ? -1 : 1, g = p['grip' + side], back = [s * 0.3, 0.62, -0.62]; return [...G.rod(add(g, [0, 0, 0.1]), back, 0.022), ...G.disc(back, [1, 0, 0], 0.05, 0.06), ...(i ? [] : [...G.rod([-0.3, 0.62, -0.62], [0.3, 0.62, -0.62], 0.024), ...G.rod([0, 0, -0.62], [0, 0.9, -0.62], 0.035)])]; })],
};
const machineExtension = {
  view: [58, 10],
  body: () => ({ ...leaning([0, 0.46, -0.12], 2), chest: { lean: 4 } }),
  feet: onFloor(0.2, 0.4),
  hands: (t, T) => sides(s => { const b = mix(172, 74, t); return { ...forearm(T, s, { out: -0.02, arm: 64, bend: b, inward: 0.12 }), elbow: [s * 0.15, -1, 0.3], thumb: [-s * 0.2, sin(b), cos(b)] }; }),
  things: (p, pose) => { const e = lerp(p.elbowL, p.elbowR, 0.5); return [...G.chair([0, 0.46, -0.12], 2, { back: 0.8 }), ...G.pad([0, e[1] - 0.085, e[2] - 0.06], [0.5, 0.26, 0.07], [0, 0.95, 0.3], [0, -0.3, 0.95]), ...G.rod([0, e[1] - 0.1, e[2]], [0, 0.03, e[2] + 0.1], 0.03), ...['L', 'R'].flatMap((side, i) => { const s = i ? -1 : 1, g = p['grip' + side]; return [...G.handle(g, pose.hands[side].thumb), ...G.rod([g[0] + s * 0.02, g[1], g[2]], [s * 0.3, e[1], e[2]], 0.02), ...G.disc([s * 0.3, e[1], e[2]], [1, 0, 0], 0.05, 0.05)]; })]; },
};
function overheadTriceps({ gear = 'dumbbell', seated = false, one = false, grip = 0.045 }) {
  return {
    view: gear === 'cable' ? [70, 6] : [48, 6],
    body: () => seated ? { hips: [0, 0.575, 0], pelvis: { lean: 0 }, chest: { lean: 0 } } : { ...upright, chest: { lean: gear === 'cable' ? 6 : 0 } },
    feet: seated ? onFloor(0.2, 0.4) : standing(0.14, 0.2),
    hands: (t, T) => sides(s => {
      if (one && s < 0) return resting(T, s);
      const b = mix(184, one ? 300 : 290, t), f = forearm(T, s, { out: one ? 0.03 : -0.05, arm: 172, bend: b, inward: one ? mix(0, 0.22, t) : (0.16 - grip) * mix(1.6, 1.9, t) });
      return { ...f, elbow: [s * 0.45, 0.4, 1], thumb: one ? [-s * 0.15, sin(b), cos(b)] : gear === 'dumbbell' ? [-s, 0, 0] : over(s) };
    }),
    things: (p, pose, t, T) => {
      const m = lerp(p.gripL, p.gripR, 0.5), away = norm(sub(m, lerp(p.elbowL, p.elbowR, 0.5))), low = [0.16, 0.1, -0.6];
      return [...(seated ? G.flatBench(-0.42, 0.24, 0.46) : []), ...(one ? gear === 'cable' ? [...G.handle(p.gripL, pose.hands.L.thumb), ...G.cable(p.gripL, low), ...G.pulley(low, { top: 1.3 })] : G.dumbbell(p.gripL, pose.hands.L.thumb) : gear === 'barbell' ? G.barbell(p, { load: 0.15, reach: 0.8 }) : G.dumbbell(add(m, away, 0.06), away, 1.1))];
    },
  };
}
function skullCrusher({ gear = 'barbell', incline = 0, grip = 0.15 }) {
  const base = press({ incline });
  return {
    ...base,
    view: [66, 14],
    hands: (t, T) => sides(s => {
      // Upper arms point up and stay there; only the forearms fold towards the head.
      const S = T.chest(s * 0.203, 0, 0), e = add(S, norm([-s * 0.12, cos(10), -sin(10)]), 0.255), b = mix(4, 98, t), f = norm([gear === 'dumbbell' ? 0 : s * (grip - 0.17) * 3, cos(b), -sin(b)]);
      return { at: add(e, f, 0.355), thumb: gear === 'dumbbell' ? [0, sin(b), cos(b)].map(v => -v) : over(s), elbow: [s * 0.15, 0.5, 1] };
    }),
    things: (p, pose) => { const low = [0, 0.14, -1.45]; return [...(incline ? G.chair([0, 0.42, 0.1], 90 - incline, { seat: 0.34, back: 0.82 }) : G.flatBench(-0.86, 0.3)), ...(gear === 'dumbbell' ? G.dumbbells(p, pose) : gear === 'cable' ? [...G.straightBar(p, 0.25), ...G.cable(lerp(p.gripL, p.gripR, 0.5), low), ...G.pulley(low, { top: 1.2 })] : G.barbell(p, { load: 0.17, reach: 0.8 }))]; },
  };
}
const tricepsKickback = {
  ...oneArmRow,
  body: () => ({ hips: [0.03, 0.885, -0.2], pelvis: { lean: 74 }, chest: { lean: 76 }, head: { lean: 56 } }),
  hands: (t, T) => ({ L: oneArmRow.hands(0, T).L, R: (() => { const S = T.chest(-0.203, 0, 0), e = add(S, norm(add(T.chestWay([0, -1, 0]), [0, 0.12, 0])), 0.255), b = mix(4, 82, t); return { at: add(e, [0, -cos(b), -sin(b)], 0.355), thumb: [0, -sin(b), cos(b)], elbow: [-0.1, 0.4, -1] }; })() }),
};
const benchDip = {
  view: [60, 8],
  body: t => { const y = mix(0.955, 0.75, t), l = mix(-4, -2, t); return { hips: [0, y - 0.45, 0.17], pelvis: { lean: l }, head: { lean: 0 } }; },
  feet: () => sides(s => ({ at: [s * 0.1, 0.075, 0.93], toe: [s * 0.15, 0.95, 0.25], up: [0, 0.25, -0.95], knee: [0, 1, 0.2] })),
  hands: () => sides(s => ({ at: [s * 0.24, 0.475, -0.02], thumb: [-s, 0, 0.1], hand: [0, 0.05, 1], elbow: [s * 0.25, 0, -1], open: true })),
  things: () => [...G.pad([0, 0.415, -0.17], [0.95, 0.3, 0.07]), ...G.legs([-0.36, 0.38, -0.17], [0.36, 0.38, -0.17])],
};

// ---------- Legs ----------

function squat({ load = 'back', wide = 0.17, out = 0.35, low = [0, 0.475, -0.27], lean = [4, 37], z = 0, view = [38, 8], box = false, gear = 'barbell', heels = 0 }) {
  return {
    view,
    body: t => ({ hips: add(lerp([0, TALL - wide * wide * 0.6, z ? -0.02 : 0], low, t), [0, heels * 0.7, 0]), pelvis: { lean: mix(lean[0], lean[1] + 4, t) }, chest: { lean: mix(lean[0], lean[1], t) }, head: { lean: mix(0, lean[1] * 0.3, t) } }),
    feet: heels ? () => sides(s => ({ at: [s * wide, ANKLE + heels, z], toe: [s * out, -0.3, 1], up: [0, 1, 0.3], knee: [s * out, 0, 1] })) : standing(wide, out, z),
    hands: (t, T) => sides(s => {
      if (load === 'back') return onBack(T, s);
      if (load === 'zercher') return { at: T.chest(s * 0.13, -0.05, 0.3), thumb: T.chestWay([s * 0.4, 0.3, -1]), elbow: T.chestWay([s * 0.45, -1, 0.1]) };
      if (load === 'rack') return { at: T.chest(s * 0.1, -0.06, 0.17), thumb: T.chestWay([0, 0.2, 1]), elbow: T.chestWay([s * 0.5, -1, 0.35]) };
      if (load === 'landmine') return { at: T.chest(s * 0.045, -0.08, 0.2), thumb: T.chestWay([0, 1, -0.4]), elbow: T.chestWay([s * 0.6, -1, 0]) };
      if (load === 'belt') return { at: [s * 0.24, mix(1.06, 0.86, t), 0.5], thumb: over(s), elbow: [s * 0.6, -0.6, -0.4] };
      if (load === 'front') return { at: T.chest(s * 0.24, 0.035, 0.15), thumb: over(s), elbow: T.chestWay([s * 0.75, -0.7, 0.6]), hand: T.chestWay([0, 0.8, -0.6]) };
      if (load === 'sides') return { at: hang(T, s, s * 0.31, T.chest(0, 0, 0)[2] + 0.02), thumb: forward(), elbow: [s * 0.5, 0, -1] };
      if (load === 'goblet') return { at: T.chest(s * 0.05, -0.1, 0.24), thumb: T.chestWay([-s, 0.2, 0]), hand: T.chestWay([0, 1, 0.1]), elbow: T.chestWay([s * 0.4, -1, 0]) };
      if (load === 'between') return { at: hang(T, s, s * 0.045, T.chest(0, 0, 0)[2] + 0.05), thumb: over(s), elbow: [s, 0, -0.6] };
      if (load === 'overhead') return { at: reachTo(T, s, s * 0.5, [0, 1, -0.06]), thumb: over(s), elbow: [s, -0.2, -0.4] };
      return { at: lerp(add(hang(T, s, s * 0.24, 0.06), [0, 0.05, 0]), reachTo(T, s, s * 0.17, [0, -0.02, 1], 0.93), clamp(t * 1.6)), thumb: lerp([0, 0, 1], [-s * 0.2, 1, 0], clamp(t * 1.6)), elbow: [s, -0.4, -0.5], open: true };
    }),
    things: (p, pose, t, T) => [
      ...(load === 'zercher' ? G.barbell(p, { between: [add(p.elbowL, T.chestWay([0, 0.045, 0.05])), add(p.elbowR, T.chestWay([0, 0.045, 0.05]))] }) : load === 'rack' ? ['L', 'R'].flatMap((side, i) => G.kettlebell(p['grip' + side], T.chestWay([0, 0.2, 1]), T.chestWay([i ? -1 : 1, -0.5, 0]))) : load === 'landmine' ? G.landmine(lerp(p.gripL, p.gripR, 0.5), [0, 0.04, 1.5]) : load === 'belt' ? [...G.plate(add(p.hips, [0, -0.33, 0.12]), [0, 1, 0], 0.17), ...G.cable(add(p.hips, [0, 0, 0.1]), add(p.hips, [0, -0.33, 0.12])), ...G.rod([-0.4, mix(1.06, 0.86, t), 0.5], [0.4, mix(1.06, 0.86, t), 0.5], 0.018)] : gear === 'smith' ? G.smith(p) : load === 'sides' ? G.dumbbells(p, pose) : load === 'goblet' ? G.dumbbell(add(lerp(p.gripL, p.gripR, 0.5), T.chestWay([0, -1, 0]), 0.055), T.chestWay([0, 1, 0]), 1.15) : load === 'between' ? G.dumbbell(add(lerp(p.gripL, p.gripR, 0.5), [0, -1, 0], 0.06), [0, 1, 0], 1.15) : load === 'none' ? [] : G.barbell(p, load === 'overhead' ? HALF : {})),
      ...(heels ? G.pad([0, heels / 2, z - 0.05], [0.7, 0.18, heels]) : []),
      ...(box ? [...G.pad([0, 0.325, -0.42], [0.5, 0.36, 0.07]), ...G.legs([-0.18, 0.29, -0.42], [0.18, 0.29, -0.42])] : []),
    ],
  };
}
const hackSquat = (() => {
  const tilt = 34, up = [0, cos(tilt), -sin(tilt)], front = [0, sin(tilt), cos(tilt)], feet = [0, 0.36, 0.40], top = [0, 1.1, 0.02];
  return {
    view: [58, 10],
    body: t => ({ hips: add(top, up, -0.43 * t), pelvis: { lean: -tilt }, head: { lean: -tilt + 6 } }),
    feet: () => sides(s => ({ at: [s * 0.16, feet[1], feet[2]], toe: [s * 0.2, 0.45, 0.88], up: [0, 0.88, -0.45], knee: [s * 0.3, 0.6, 1] })),
    hands: (t, T) => sides(s => ({ at: T.chest(s * 0.26, 0.1, 0.13), thumb: T.chestWay([0, -1, -0.2]), elbow: T.chestWay([s, -1, 0.3]) })),
    things: (p, pose, t, T) => [...G.pad(T.chest(0, -0.2, -0.165), [0.36, 0.86, 0.07], front, up), ...[1, -1].flatMap(s => [...G.pad(T.chest(s * 0.15, 0.11, 0.0), [0.1, 0.22, 0.07], up, front), ...G.handle(T.chest(s * 0.26, 0.1, 0.13), T.chestWay([0, 1, 0.2])), ...G.rod(add(T.chest(s * 0.24, -0.7, -0.22), up, -0.0), T.chest(s * 0.24, 0.2, -0.22), 0.02), ...G.disc(T.chest(s * 0.36, -0.1, -0.24), [1, 0, 0], 0.2, 0.045, { rings: [0.2, 0.8, 0], fill: 'plate' })]), ...[1, -1].flatMap(s => G.rod(add(top, [s * 0.24, -0.66, 0.24]), add(top, [s * 0.24, 0.72, -0.72]), 0.022)), ...G.pad([0, feet[1] - 0.1, feet[2] + 0.1], [0.62, 0.42, 0.04], [0, 0.88, -0.45], [0, 0.45, 0.88]), ...G.rod([0, 0.05, 0.58], [0, feet[1] - 0.1, feet[2] + 0.12], 0.03), ...[1, -1].flatMap(s => G.rod([s * 0.24, 0.03, 0.62], [s * 0.24, 0.03, -0.75], 0.025)), ...[1, -1].flatMap(s => G.rod([s * 0.24, 0.03, -0.72], add(top, [s * 0.24, 0.72, -0.72]), 0.025))],
  };
})();
function legPress({ wide = 0.17, high = 0, one = false, calf = false }) {
  const rail = [0, sin(45), cos(45)], hips = [0, 0.47, -0.1];
  return {
    view: [66, 10],
    body: () => ({ hips, pelvis: { lean: -40 }, chest: { lean: -46 }, head: { lean: -30 } }),
    feet: t => sides(s => one && s < 0 ? { at: [-0.2, ANKLE + 0.02, 0.62], toe: [-0.2, 0, 1], knee: [-0.3, 1, 0.4] } : ({ at: add([s * wide, hips[1] + 0.06 + high, hips[2] - high], rail, calf ? mix(0.77, 0.815, t) : mix(0.83 - high * 0.4 - Math.max(0, wide - 0.2) * 0.45, 0.5, t)), bend: calf ? mix(-14, 22, t) : 0, toe: [s * 0.12, 0.7, -0.7], up: [0, -0.7, -0.7], knee: [s * mix(0.2, 0.5, t), 1, -0.6] })),
    hands: (t, T) => sides(s => ({ at: T.hips(s * 0.27, 0.02, 0.05), thumb: [0, 0.3, 1], elbow: [s, 0, -0.7] })),
    things: (p, pose, t) => { const m = add(one ? [0, p.ankleL[1], p.ankleL[2]] : lerp(p.ankleL, p.ankleR, 0.5), rail, calf ? mix(0.09, 0.115, t) : 0.1), plate = add(m, [0, 0.7, -0.7], 0.07); return [...G.pad([0, 0.335, 0.0], [0.42, 0.34, 0.08], [0, 0.96, -0.28], [0, 0.28, 0.96]), ...G.pad([0, 0.66, -0.47], [0.42, 0.86, 0.08], [0, 0.69, 0.72], [0, 0.72, -0.69]), ...G.pad(plate, [0.66, 0.5, 0.045], rail, [0, 0.7, -0.7]), ...[1, -1].flatMap(s => [...G.rod([s * 0.36, 0.2, 0.05], [s * 0.36, 1.35, 1.2], 0.024, { frame: true }), ...G.disc(add(plate, [s * 0.44, -0.02, 0.07]), [1, 0, 0], 0.2, 0.09, { rings: [0.2, 0.8, 0], fill: 'plate' }), ...G.rod([s * 0.36, 0.03, 1.2], [s * 0.36, 1.35, 1.2], 0.024, { frame: true }), ...G.rod([s * 0.36, 0.03, -0.75], [s * 0.36, 0.03, 1.2], 0.024, { frame: true }), ...G.handle(p[s > 0 ? 'gripL' : 'gripR'], [0, 0.3, 1])]), ...G.rod([-0.36, 0.03, 1.2], [0.36, 0.03, 1.2], 0.024, { frame: true }), ...G.rod([0, 0.03, -0.72], [0, 0.6, -0.55], 0.028)]; },
  };
}
const legSeat = [0, 0.56, -0.12];
/** Sitting on a machine that turns around the knees. `from`, `to`: degrees of the shins, 0 is straight down. */
function kneeMachine({ from, to, thighPad = false, one = false }) {
  return {
    view: [52, 10],
    body: () => leaning(legSeat, 14),
    feet: (t, T) => sides(s => { const a = mix(from, to, one && s < 0 ? 0 : t), h = T.hips(s * 0.108, 0, 0), knee = add(h, [s * 0.02, 0.0, 0.42]), at = add(knee, [0, -cos(a), sin(a)], 0.444); return { at, toe: [s * 0.1, sin(a) * 0.98, cos(a) + 0.12], up: [0, cos(a), -sin(a)], knee: [0, 1, 0.8] }; }),
    hands: (t, T) => sides(s => ({ at: T.hips(s * 0.25, -0.04, 0.1), thumb: forward(), elbow: [s * 0.6, 0, -1] })),
    things: (p, pose, t) => { const k = lerp(p.kneeL, p.kneeR, 0.5), a = one ? [0, p.ankleL[1], p.ankleL[2]] : lerp(p.ankleL, p.ankleR, 0.5), way = norm(sub(a, k)), out = [0, way[2], -way[1]], low = add(a, way, -0.05), side = thighPad ? -1 : 1; return [...G.chair(legSeat, 14, { back: 0.82, seat: 0.42 }), ...G.rod(add(low, [-0.2, 0, 0].map((v, i) => v + out[i] * -0.1 * -side)), add(low, [0.2, 0, 0].map((v, i) => v + out[i] * 0.1 * side)), 0.05, { fill: 'pad' }), ...G.rod([0.3, k[1], k[2]], add(add(low, out, 0.1 * side), [0.3, 0, 0]), 0.024), ...G.rod(add(add(low, out, 0.1 * side), [0.3, 0, 0]), add(add(low, out, 0.1 * side), [0.18, 0, 0]), 0.02), ...G.disc([0.3, k[1], k[2]], [1, 0, 0], 0.06, 0.06), ...G.rod([0.3, k[1], k[2]], [0.18, 0.5, 0.0], 0.024), ...G.handle(p.gripL, forward()), ...G.handle(p.gripR, forward()), ...(thighPad ? [...G.rod([-0.24, k[1] + 0.13, k[2] - 0.07], [0.24, k[1] + 0.13, k[2] - 0.07], 0.05, { fill: 'pad' })] : [])]; },
  };
}
const lyingLegCurl = {
  view: [72, 12],
  body: () => ({ hips: [0, 0.665, -0.05], pelvis: { lean: 84 }, chest: { lean: 94 }, head: { lean: 84 } }),
  feet: (t, T) => sides(s => { const a = mix(6, 112, t), h = T.hips(s * 0.108, 0, 0), knee = [h[0], 0.66, h[2] - 0.42], at = add(knee, [0, sin(a), -cos(a)], 0.44); return { at, toe: [0, -cos(a) * 0.8 - sin(a) * 0.0, -sin(a) - 0.4], up: [0, -sin(a), cos(a)].map((v, i) => i ? v * 1 : 0), knee: [0, -1, -0.02] }; }),
  hands: (t, T) => sides(s => ({ at: [s * 0.24, 0.5, 0.62], thumb: [0, 0.2, 1], hand: [0, -1, 0.1], elbow: [s, 0.1, 0.4] })),
  things: p => { const k = lerp(p.kneeL, p.kneeR, 0.5), a = lerp(p.ankleL, p.ankleR, 0.5), way = norm(sub(a, k)), out = [0, way[2], -way[1]].map(v => -v), roll = add(add(a, way, -0.03), out, 0.105); return [...G.pad([0, 0.505, 0.3], [0.36, 0.72, 0.08], [0, 1, 0.1], [0, -0.1, 1]), ...G.pad([0, 0.51, -0.24], [0.36, 0.4, 0.08], [0, 1, -0.06], [0, 0.06, 1]), ...G.rod(add(roll, [-0.2, 0, 0]), add(roll, [0.2, 0, 0]), 0.05, { fill: 'pad' }), ...G.rod(add(roll, [0.27, 0, 0]), [0.27, k[1] - 0.02, k[2]], 0.024), ...G.rod(add(roll, [0.27, 0, 0]), add(roll, [0.18, 0, 0]), 0.02), ...G.disc([0.27, k[1] - 0.02, k[2]], [1, 0, 0], 0.055, 0.05), ...G.legs([0, 0.47, 0.5], [0, 0.47, -0.3]), ...G.rod([0, 0.025, 0.6], [0, 0.025, -0.65], 0.025), ...[0.5, -0.3].flatMap(z => G.rod([-0.25, 0.025, z], [0.25, 0.025, z], 0.025)), ...G.handle(p.gripL, forward()), ...G.handle(p.gripR, forward()), ...G.rod([-0.24, 0.5, 0.56], [0.24, 0.5, 0.56], 0.018)]; },
};
const standingLegCurl = {
  view: [72, 8],
  body: () => ({ hips: [0, TALL - 0.005, -0.03], pelvis: { lean: 8 }, chest: { lean: 14 }, head: { lean: 6 } }),
  feet: (t, T) => ({ R: { at: [-0.11, ANKLE, 0], toe: [-0.1, 0, 1], knee: [0, 0, 1] }, L: (() => { const a = mix(18, 108, t), h = T.hips(0.108, 0, 0), knee = add(h, [0, -0.42, 0.02]); return { at: add(knee, [0, -cos(a), -sin(a)], 0.44), ...(() => { const p = Math.max(0, a - 24); return { toe: [0, -sin(p), cos(p)], up: [0, cos(p), sin(p)] }; })(), knee: [0, 0.05, 1] }; })() }),
  hands: () => sides(s => ({ at: [s * 0.2, 1.12, 0.42], thumb: [0, 1, 0.2], elbow: [s * 0.8, -1, -0.4] })),
  things: p => { const way = norm(sub(p.ankleL, p.kneeL)), out = [0, way[2], -way[1]], roll = add(add(p.ankleL, way, -0.04), out, -0.1); return [...G.pad([0, 0.72, 0.17], [0.34, 0.34, 0.07], [0, 0, -1], [0, 1, 0]), ...G.rod([0, 0, 0.46], [0, 1.6, 0.46], 0.035), ...G.rod([0, 0.72, 0.2], [0, 0.72, 0.46], 0.028), ...[1, -1].flatMap(s => [...G.rod([s * 0.2, 1.05, 0.42], [s * 0.2, 1.2, 0.43], 0.016), ...G.rod([s * 0.2, 1.05, 0.42], [0, 1.05, 0.46], 0.016)]), ...G.rod(add(roll, [-0.1, 0, 0]), add(roll, [0.1, 0, 0]), 0.045, { fill: 'pad' }), ...G.rod(add(roll, [0.12, 0, 0]), [0.24, p.kneeL[1], p.kneeL[2] + 0.02], 0.022), ...G.disc([0.24, p.kneeL[1], p.kneeL[2] + 0.02], [1, 0, 0], 0.05, 0.05), ...G.rod([0.24, p.kneeL[1], p.kneeL[2] + 0.02], [0, 0.6, 0.46], 0.022), ...G.pad([0, 0.012, 0.1], [0.6, 0.9, 0.024])]; },
};

const LUNGE_ARMS = {
  barbell: { hands: (t, T) => sides(s => onBack(T, s)), things: p => G.barbell(p, HALF) },
  none: { hands: (t, T) => sides(s => ({ at: T.hips(s * 0.19, 0.12, 0.03), thumb: [0, 0.3, -1], hand: [-s, -0.6, 0.2], elbow: [s, 0, -0.6], open: true })), things: () => [] },
  smith: { hands: (t, T) => sides(s => onBack(T, s)), things: p => G.smith(p) },
  dumbbell: { hands: (t, T) => sides(s => ({ at: hang(T, s, s * 0.27, T.chest(0, 0, 0)[2] + 0.01), thumb: forward(), elbow: [s * 0.5, 0, -1] })), things: (p, pose) => G.dumbbells(p, pose) },
};
/** A foot that rolls up onto its toes. `ball`: where the ball of the foot is, `lift`: degrees of the heel. */
function onToes(ball, lift, side = 0) {
  const ahead = [side, -sin(lift), cos(lift)], up = [0, cos(lift), sin(lift)];
  return { at: add(add(ball, ahead, -0.137), up, 0.044), toe: ahead, up, bend: Math.max(0, lift) };
}
/** `step`: how far the moving leg goes, forward (left leg) or back (right leg). */
function lunge({ gear = 'dumbbell', step = 0.74, back = false }) {
  const arms = LUNGE_ARMS[gear];
  return {
    view: [60, 6],
    body: t => { const go = clamp(t / 0.6), down = clamp((t - 0.35) / 0.65); return { hips: [0, mix(TALL, 0.5, down ** 0.9), (back ? -1 : 1) * step * 0.5 * go], pelvis: { lean: mix(0, 6, t) } }; },
    feet: t => {
      const go = clamp(t / 0.6), lift = sin(180 * go) * 0.09, z = step * go;
      return back ? { L: { at: [0.11, ANKLE, 0], toe: [0.1, 0, 1], knee: [0.08, 0, 1] }, R: { ...onToes([-0.11, 0.028 + lift, 0.137 - z], mix(0, 52, go)), knee: [-0.02, -0.3, 1] } }
        : { L: { at: [0.11, ANKLE + lift, z], toe: [0.1, 0, 1], knee: [0.08, 0, 1] }, R: { ...onToes([-0.11, 0.028, 0.137], mix(0, 58, clamp((t - 0.2) / 0.6))), knee: [-0.02, -0.3, 1] } };
    },
    ...arms,
  };
}
const splitSquat = ({ gear = 'barbell', bench = true }) => ({
  view: [60, 6],
  body: t => ({ hips: [0, mix(0.86, 0.55, t), mix(0.06, -0.02, t)], pelvis: { lean: mix(4, 14, t) }, chest: { lean: mix(6, 18, t) }, head: { lean: 2 } }),
  feet: () => ({ L: { at: [0.11, ANKLE, 0.28], toe: [0.1, 0, 1], knee: [0.08, 0, 1] }, R: bench ? { at: [-0.11, 0.53, -0.66], toe: [0, -0.5, -0.9], up: [0, -0.9, 0.5], knee: [-0.05, -0.8, 0.8] } : { ...onToes([-0.11, 0.028, -0.42], 56), knee: [-0.02, -0.3, 1] } }),
  hands: LUNGE_ARMS[gear].hands,
  things: (p, pose) => [...LUNGE_ARMS[gear].things(p, pose), ...(bench ? [...G.pad([0, 0.425, -0.74], [0.8, 0.28, 0.07]), ...G.legs([-0.3, 0.39, -0.74], [0.3, 0.39, -0.74])] : [])],
});
const sideLunge = {
  view: [8, 6],
  body: t => ({ hips: [mix(0, 0.27, t), mix(0.78, 0.52, t), mix(-0.02, -0.2, t)], pelvis: { lean: mix(6, 30, t) }, chest: { lean: mix(5, 28, t) }, head: { lean: 4 } }),
  feet: () => sides(s => ({ at: [s * 0.5, ANKLE, 0], toe: [s * 0.35, 0, 1], knee: [s * 0.6, 0, 1] })),
  hands: LUNGE_ARMS.barbell.hands,
  things: LUNGE_ARMS.barbell.things,
};
function stepUp({ gear }) {
  const top = 0.42, arms = LUNGE_ARMS[gear];
  return {
    view: [56, 8],
    body: t => ({ hips: [mix(0.02, 0.05, t), mix(0.905, TALL + top, t), mix(-0.12, 0.27, clamp(t * 1.25))], pelvis: { lean: 22 * sin(180 * clamp(t * 1.1)) + 4 }, head: { lean: 0 } }),
    feet: t => ({ L: { at: [0.11, ANKLE + top, 0.27], toe: [0.08, 0, 1], knee: [0.08, 0, 1] }, R: { ...onToes([-0.11, 0.028 + mix(0, top + 0.02, clamp((t - 0.1) / 0.9)), mix(-0.03, 0.37, clamp((t - 0.3) / 0.7))], mix(8, 0, 1) + 38 * sin(180 * clamp((t - 0.05) / 0.9))), knee: [-0.06, 0, 1] } }),
    hands: arms.hands,
    things: (p, pose) => [...arms.things(p, pose), ...G.pad([0, top - 0.035, 0.33], [0.85, 0.34, 0.07]), ...G.legs([-0.32, top - 0.07, 0.33], [0.32, top - 0.07, 0.33])],
  };
}

function thrust({ bench = false, one = false, gear = 'barbell', frog = false, load = false }) {
  const S = [0, bench ? 0.545 : 0.125, -0.42], low = bench ? 0.27 : 0.125, high = bench ? 0.55 : 0.37;
  const line = t => Math.asin((mix(low, high, t) - S[1]) / 0.452) * 180 / Math.PI;
  return {
    view: [70, 10],
    body: t => { const a = line(t); return { hips: [0, S[1] + 0.452 * sin(a), S[2] + 0.452 * cos(a)], pelvis: { lean: -90 - a }, chest: { lean: -90 - a * (bench ? 1 : 0.92) }, head: { lean: bench ? mix(-40, -72, t) : -88 } }; },
    feet: (t, T) => sides(s => { if (one && s > 0) { const h = T.hips(0.108, 0, 0), a = mix(24, 6, t); return { at: add(h, [0, sin(a), cos(a)], 0.84), toe: [0, 0.8, 0.5], up: [0, 0.5, -0.8], knee: [0, 1, -0.2] }; } return frog ? { at: [s * 0.07, ANKLE + 0.03, 0.33], toe: [s * 0.9, 0.05, 0.5], up: [-s * 0.5, 0.8, 0], knee: [s, 0.6, 0] } : { at: [s * (one ? 0.1 : 0.15), ANKLE, bench ? 0.45 : 0.4], toe: [s * 0.2, 0, 1], knee: [s * 0.25, 1, 0.2] }; }),
    hands: (t, T) => sides(s => bench && gear === 'none' ? { at: T.chest(s * 0.42, -0.02, -0.02), thumb: T.chestWay([0, 1, 0]), hand: T.chestWay([s, 0, -0.1]), elbow: T.chestWay([s * 0.4, -1, 0]), open: true } : bench || load ? { at: T.hips(s * 0.36, 0.05, 0.155), thumb: over(s), elbow: [s, -0.2, -0.6] } : { at: [s * 0.3, 0.03, 0.05], thumb: [-s, 0, 0], hand: [s * 0.1, 0, 1], elbow: [s, 0, -0.5], open: true }),
    things: p => load ? [...G.barbell(p, HALF), ...G.rod(lerp(p.gripL, p.gripR, 0.28), lerp(p.gripL, p.gripR, 0.72), 0.042, { fill: 'pad' })] : bench ? [...(gear === 'none' ? [] : gear === 'smith' ? G.smith(p) : G.barbell(p)), ...G.pad([0, 0.385, -0.5], [0.95, 0.3, 0.07]), ...G.legs([-0.36, 0.35, -0.5], [0.36, 0.35, -0.5]), ...(gear === 'none' ? [] : G.rod(lerp(p.gripL, p.gripR, 0.28), lerp(p.gripL, p.gripR, 0.72), 0.042, { fill: 'pad' }))] : [],
  };
}
const gluteKickback = {
  view: [76, 8],
  body: t => ({ hips: [-0.02, TALL - 0.008, 0], pelvis: { lean: mix(8, 20, t) }, chest: { lean: mix(12, 26, t) }, head: { lean: mix(6, 14, t) } }),
  feet: (t, T) => ({ R: { at: [-0.11, ANKLE, 0], toe: [-0.1, 0, 1], knee: [0, 0, 1] }, L: (() => { const a = mix(-8, 42, t), h = T.hips(0.108, 0, 0); return { at: add(h, [0, -cos(a), -sin(a)], 0.845), toe: [0.05, -sin(a) * 0.8, cos(a)], up: [0, cos(a), sin(a) * 0.8], knee: [0.05, 0, 1] }; })() }),
  hands: () => sides(s => ({ at: [s * 0.16, 1.18, 0.56], thumb: [0, 1, 0], elbow: [s * 0.7, -1, 0] })),
  things: p => { const low = [0.1, 0.1, 0.62]; return [...G.cable(add(p.ankleL, [0, 0.02, 0.05]), low), ...G.pulley(low, { top: 1.7 }), ...G.disc(add(p.ankleL, norm(sub(p.kneeL, p.ankleL)), 0.05), norm(sub(p.kneeL, p.ankleL)), 0.062, 0.05), ...G.rod([-0.3, 1.18, 0.56], [0.3, 1.18, 0.56], 0.017), ...G.rod([0, 1.18, 0.56], [0.1, 1.18, 0.7], 0.017)]; },
};
function hipMachine({ from, to, inside }) {
  const seat = [0, 0.5, -0.12];
  return {
    view: [14, 18],
    body: () => leaning(seat, 18),
    feet: (t, T) => sides(s => { const a = mix(from, to, t), h = T.hips(s * 0.108, 0, 0), knee = add(h, [s * sin(a), 0.02, cos(a)], 0.42); return { at: add(knee, [s * 0.03, -0.43, 0.09]), toe: [s * sin(a), 0, cos(a)], knee: [s * sin(a) * 1.5, 1, cos(a)] }; }),
    hands: (t, T) => sides(s => ({ at: T.hips(s * 0.25, -0.03, 0.06), thumb: forward(), elbow: [s * 0.6, 0, -1] })),
    things: (p, pose, t) => [...G.chair(seat, 18, { back: 0.82, seat: 0.34 }), ...['L', 'R'].flatMap((side, i) => { const s = i ? -1 : 1, a = mix(from, to, t), k = p['knee' + side], out = [s * cos(a), 0, -sin(a)], c = add(add(k, out, inside ? -0.1 : 0.1), [0, 0.0, -0.03]), foot = add(p['ankle' + side], [0, -0.09, 0.05]); return [...G.pad(c, [0.2, 0.2, 0.06], out, [s * sin(a), 0, cos(a)]), ...G.rod(add(c, [0, -0.08, 0]), [s * 0.1, 0.36, 0.12], 0.022), ...G.pad(foot, [0.11, 0.2, 0.03], [0, 1, 0], [s * sin(a), 0, cos(a)]), ...G.rod(foot, [s * 0.1, 0.36, 0.12], 0.018), ...G.handle(p['grip' + side], forward())]; }), ...G.disc([0, 0.36, 0.12], [0, 1, 0], 0.12, 0.06)],
  };
}
const kettlebellSwing = {
  view: [66, 6],
  body: t => ({ hips: lerp([0, 0.8, -0.32], [0, TALL, 0.02], t), pelvis: { lean: mix(56, -2, t) }, chest: { lean: mix(60, -4, t) }, head: { lean: mix(30, 0, t) } }),
  feet: standing(0.21, 0.3),
  hands: (t, T) => sides(s => { const a = mix(-22, 88, t); return { at: reachTo(T, s, s * 0.045, [0, -cos(a), sin(a)], 0.985), thumb: over(s), elbow: [s, 0.2, -0.3] }; }),
  things: (p, pose, t, T) => { const m = lerp(p.gripL, p.gripR, 0.5); return G.kettlebell(m, [1, 0, 0], norm(sub(m, T.chest(0, 0, 0)))); },
};

// ---------- Calves ----------

const HEEL = [-20, 34];
function calfRaise({ gear = 'machine', one = false }) {
  const step = 0.14, donkey = gear === 'donkey', foot = t => onToes([0, step + 0.028, 0.12], mix(...HEEL, t));
  const hold = { machine: (t, T) => sides(s => ({ at: T.chest(s * 0.3, 0.02, 0.2), thumb: [0, -0.2, -1], elbow: [s * 0.6, -1, 0] })), barbell: (t, T) => sides(s => onBack(T, s)), smith: (t, T) => sides(s => onBack(T, s)), dumbbell: LUNGE_ARMS.dumbbell.hands, none: () => sides(s => ({ at: [s * 0.18, 1.2, 0.5], thumb: over(s), elbow: [s, -0.6, 0] })), donkey: () => sides(s => ({ at: [s * 0.16, 0.98, 0.62], thumb: over(s), elbow: [s, -0.4, 0] })) }[gear];
  return {
    view: [70, 6], quick: true,
    body: t => { const y = foot(t).at[1] + 0.85, z = foot(t).at[2]; return donkey ? { hips: [0, y - 0.01, z - 0.06], pelvis: { lean: 74 }, chest: { lean: 78 }, head: { lean: 62 } } : { hips: [0, y, z], pelvis: { lean: 2 } }; },
    feet: t => sides(s => one && s > 0 ? { at: add(foot(t).at, [0.08, 0.2, -0.3]), toe: [0, -0.8, 0.5], up: [0, 0.5, 0.8], knee: [0.05, 0, 1] } : { ...foot(t), at: add(foot(t).at, [s * (one ? 0.04 : 0.1), 0, 0]), knee: [s * 0.05, 0, 1] }),
    hands: hold,
    things: (p, pose, t, T) => [...G.pad([0, step / 2, 0.2], [0.6, 0.26, step]), ...(gear === 'barbell' ? G.barbell(p, HALF) : gear === 'smith' ? G.smith(p) : gear === 'dumbbell' ? G.dumbbells(p, pose) : gear === 'none' ? [...G.rod([-0.35, 1.2, 0.5], [0.35, 1.2, 0.5], 0.018), ...[1, -1].flatMap(s => G.rod([s * 0.35, 0, 0.5], [s * 0.35, 1.2, 0.5], 0.022))] : donkey ? [...G.rod([-0.4, 0.98, 0.62], [0.4, 0.98, 0.62], 0.02), ...[1, -1].flatMap(s => G.rod([s * 0.4, 0, 0.62], [s * 0.4, 0.98, 0.62], 0.024))] : [1, -1].flatMap(s => { const c = T.chest(s * 0.17, 0.115, 0.02), post = [s * 0.17, 0, 0.72]; return [...G.pad(c, [0.13, 0.26, 0.08]), ...G.rod(add(c, [0, 0.03, 0.1]), [post[0], c[1] + 0.03, post[2]], 0.024), ...G.rod(T.chest(s * 0.3, 0.02, 0.12), T.chest(s * 0.3, 0.02, 0.28), 0.016), ...G.rod(T.chest(s * 0.3, 0.02, 0.28), add(c, [0, 0.03, 0.26]), 0.014), ...G.rod(post, [post[0], 1.85, post[2]], 0.03)]; }))],
  };
}
function seatedCalf({ gear }) {
  const step = 0.1, foot = t => onToes([0, step + 0.028, 0.5], mix(-16, 30, t));
  return {
    view: [68, 8], quick: true,
    body: () => ({ hips: [0, 0.61, 0], pelvis: { lean: 4 }, chest: { lean: 10 }, head: { lean: 4 } }),
    feet: t => sides(s => ({ ...foot(t), at: add(foot(t).at, [s * 0.11, 0, 0]), knee: [0, 1, 0.5] })),
    hands: (t, T) => sides(s => { const k = foot(t).at; return gear === 'barbell' ? { at: [s * 0.3, k[1] + 0.535, k[2] - 0.12], thumb: over(s), elbow: [s, -0.5, -0.4] } : { at: [s * 0.14, k[1] + 0.61, k[2] + 0.06], thumb: over(s), elbow: [s, -0.6, 0] }; }),
    things: (p, pose, t) => { const k = lerp(p.kneeL, p.kneeR, 0.5); return [...G.pad([0, 0.475, -0.02], [0.36, 0.36, 0.07]), ...G.legs([0, 0.44, -0.02]), ...G.rod([0, 0.025, -0.1], [0, 0.025, 0.6], 0.025), ...G.pad([0, step / 2, 0.56], [0.5, 0.2, step]), ...(gear === 'barbell' ? G.barbell(p, HALF) : [...G.rod([-0.24, k[1] + 0.11, k[2] - 0.05], [0.24, k[1] + 0.11, k[2] - 0.05], 0.05, { fill: 'pad' }), ...G.rod(p.gripL, p.gripR, 0.016), ...G.rod([0, k[1] + 0.12, k[2] - 0.03], [0, 0.42, 0.98], 0.026), ...G.rod(lerp(p.gripL, p.gripR, 0.5), [0, k[1] + 0.12, k[2] - 0.03], 0.018), ...G.disc([0, k[1] - 0.03, k[2] + 0.28], [1, 0, 0], 0.17, 0.1, { rings: [0.2, 0.8, 0], fill: 'plate' }), ...G.rod([0, 0.025, 0.98], [0, 0.42, 0.98], 0.028)])]; },
  };
}

// ---------- Core ----------

const temples = (T, s) => ({ at: T.chest(s * 0.12, 0.235, 0.0), thumb: T.chestWay([0, -1, -0.2]), hand: T.chestWay([-s * 0.5, 0.75, -0.3]), elbow: T.chestWay([s, 0.3, 0.45]), open: true });
function crunch({ kind = 'floor' }) {
  const ball = kind === 'ball', decline = kind === 'decline', cross2 = kind === 'cross', tilt = decline ? 24 : 0;
  const hips = ball ? [0, 0.6, 0.12] : decline ? [0, 0.62, 0.12] : [0, 0.125, 0];
  return {
    view: [68, 12],
    body: t => ({ hips, pelvis: { lean: ball ? mix(-84, -78, t) : decline ? mix(-112, -92, t) : -88 }, chest: { lean: ball ? mix(-108, -58, t) : decline ? mix(-116, -52, t) : mix(-88, -44, t), turn: cross2 ? 26 * t : 0 }, head: { lean: ball ? mix(-100, -46, t) : decline ? mix(-106, -36, t) : mix(-78, -26, t) } }),
    feet: decline ? () => sides(s => ({ at: [s * 0.12, 0.5, 0.78], toe: [s * 0.1, 0.5, 0.85], up: [0, 0.85, -0.5], knee: [0, 1, 0.3] })) : ball ? onFloor(0.2, 0.6) : cross2 ? () => ({ L: { at: [0.13, ANKLE, 0.42], toe: [0.1, 0, 1], knee: [0.1, 1, 0.2] }, R: { at: [0.13, 0.5, 0.28], toe: [0.5, 0.5, 0.6], up: [0, 0.6, -0.8], knee: [-1, 0.7, 0.6] } }) : onFloor(0.13, 0.42),
    hands: (t, T) => sides(s => temples(T, s)),
    things: () => ball ? G.ball([0, 0.3, -0.12], 0.3, { fill: 'metal' }) : decline ? [...G.pad([0, 0.275, -0.32], [0.32, 1.15, 0.07], [0, cos(tilt), -sin(tilt)], [0, sin(tilt), cos(tilt)]), ...G.rod([0, 0.42, 0.1], [0, 0.03, 0.1], 0.026), ...G.rod([-0.2, 0.6, 0.72], [0.2, 0.6, 0.72], 0.045, { fill: 'pad' }), ...G.rod([-0.2, 0.52, 0.5], [0.2, 0.52, 0.5], 0.05, { fill: 'pad' }), ...G.rod([0, 0.6, 0.74], [0, 0.03, 0.62], 0.026), ...G.rod([-0.25, 0.025, 0.62], [0.25, 0.025, 0.62], 0.025), ...G.rod([-0.25, 0.025, 0.1], [0.25, 0.025, 0.1], 0.025), ...G.rod([0, 0.025, 0.62], [0, 0.025, 0.1], 0.025)] : [],
  };
}
const kneeling = s => ({ at: [s * 0.11, 0.08, -0.42], toe: [0, -0.25, -1], up: [0, -1, 0.25], knee: [s * 0.05, -0.3, 1] });
const cableCrunch = {
  view: [76, 8],
  body: t => ({ hips: [0, 0.5, -0.05 - 0.05 * t], pelvis: { lean: mix(10, 34, t) }, chest: { lean: mix(14, 82, t) }, head: { lean: mix(18, 98, t) } }),
  feet: () => sides(kneeling),
  hands: (t, T) => sides(s => ({ at: T.chest(s * 0.09, 0.24, 0.17), thumb: T.chestWay([0, 0.4, 1]), hand: T.chestWay([0, 1, -0.3]), elbow: T.chestWay([s * 0.5, -1, 0.7]) })),
  things: p => { const top = [0, 1.95, 0.62], knot = lerp(lerp(p.gripL, p.gripR, 0.5), top, 0.12); return [...G.rod(p.gripL, knot, 0.013), ...G.rod(p.gripR, knot, 0.013), ...G.ball(knot, 0.024), ...G.cable(knot, top), ...G.pulley(top)]; },
};
const hangingLegRaise = {
  view: [66, 4],
  body: t => ({ hips: [0, 1.22 + 0.02 * t, 0.0 - 0.05 * t], pelvis: { lean: mix(0, -22, t) }, chest: { lean: mix(0, -5, t) }, head: { lean: 0 } }),
  feet: (t, T) => sides(s => { const a = mix(2, 96, t), h = T.hips(s * 0.108, 0, 0); return { at: add(h, [0, -cos(a), sin(a)], 0.855), toe: [0, sin(a) * 0.5 - cos(a) * 0.6, cos(a) * 0.6 + sin(a) * 0.6], up: [0, cos(a) * 0.6, -sin(a) * 0.6].map((v, i) => i ? v : 0), knee: [0, sin(a), cos(a)] }; }),
  hands: (t, T) => sides(s => ({ at: [s * 0.3, 2.265, 0.02], thumb: over(s), elbow: [s, 0, -0.3] })),
  things: () => [...G.rod([-0.72, 2.265, 0.02], [0.72, 2.265, 0.02], 0.017), ...[1, -1].flatMap(s => G.rod([s * 0.72, 0, 0.02], [s * 0.72, 2.3, 0.02], 0.03))],
};
const lyingLegRaise = {
  view: [72, 10],
  body: t => ({ hips: [0, 0.545, -0.1], pelvis: { lean: mix(-90, -97, t) }, chest: { lean: -90 }, head: { lean: -84 } }),
  feet: (t, T) => sides(s => { const a = mix(2, 84, t), h = T.hips(s * 0.108, 0, 0); return { at: add(h, [0, sin(a), cos(a)], 0.855), toe: [0, cos(a) * 0.6 + sin(a) * 0.75, sin(a) * -0.6 + cos(a) * 0.75], up: [0, cos(a), -sin(a)], knee: [0, cos(a), -sin(a)] }; }),
  hands: () => sides(s => ({ at: [s * 0.19, 0.43, -0.18], thumb: [0, 0.2, -1], hand: [-s * 0.5, -0.7, 0.4], elbow: [s, -0.1, -0.3] })),
  things: () => G.flatBench(-1.0, 0.12),
};
const reverseCrunch = {
  view: [70, 12],
  body: t => ({ hips: [0, mix(0.125, 0.27, t), mix(0, -0.08, t)], pelvis: { lean: mix(-90, -142, t) }, chest: { lean: mix(-90, -100, t) }, head: { lean: -86 } }),
  feet: (t, T) => sides(s => { const h = T.hips(s * 0.108, 0, 0); return { at: lerp([s * 0.1, ANKLE + 0.02, 0.43], add(h, [0, 0.58, -0.02]), t), toe: lerp([0, 0, 1], [0, 0.9, -0.1], t), up: lerp([0, 1, 0], [0, -0.1, -0.9], t), knee: [0, 1, mix(0.2, -0.6, t)] }; }),
  hands: () => sides(s => ({ at: [s * 0.3, 0.03, 0.05], thumb: [-s, 0, 0], hand: [0, 0, 1], elbow: [s, 0, -0.4], open: true })),
  things: () => [],
};
const rollout = {
  view: [74, 8],
  body: t => ({ hips: lerp([0, 0.52, 0.0], [0, 0.36, 0.3], t), pelvis: { lean: mix(56, 78, t) }, chest: { lean: mix(66, 86, t) }, head: { lean: mix(60, 76, t) } }),
  feet: () => sides(s => ({ ...kneeling(s), at: [s * 0.11, 0.08, -0.42] })),
  hands: (t, T) => sides(s => { const S = T.chest(s * 0.203, 0, 0), y = 0.215; return { at: [s * 0.24, y, S[2] + Math.sqrt(Math.max(0.585 ** 2 - (S[1] - y) ** 2, 0.0004))], thumb: over(s), elbow: [s, 0.4, 0] }; }),
  things: p => G.barbell(p, { reach: 0.72 }),
};
const sideBend = {
  view: [10, 6],
  body: t => ({ hips: [mix(-0.01, -0.05, t), TALL - 0.004, 0], pelvis: { side: mix(0, 4, t) }, chest: { side: mix(-4, 27, t) }, head: { side: mix(-2, 18, t) } }),
  feet: standing(0.14, 0.2),
  hands: (t, T) => ({ L: { at: hang(T, 1, T.chest(0.24, 0, 0)[0] + 0.02, 0.02), thumb: forward(), elbow: [0.5, 0, -1] }, R: { at: T.chest(-0.13, 0.22, -0.03), thumb: [0, -1, -0.3], hand: T.chestWay([0.6, 0.6, -0.3]), elbow: T.chestWay([-1, 0.4, 0.1]), open: true, empty: true } }),
  things: (p, pose) => G.dumbbells(p, pose),
};

// ---------- Cables, bands and machines, continued ----------

/** Pushing forward while standing, against cables or a band from behind. */
function standingPress({ gear = 'cable' }) {
  return {
    view: [40, 8],
    body: () => ({ hips: [0, TALL - 0.015, -0.03], pelvis: { lean: 6 }, chest: { lean: 9 } }),
    feet: () => ({ L: { at: [0.12, ANKLE, 0.2], toe: [0.1, 0, 1], knee: [0.1, 0, 1] }, R: { at: [-0.14, ANKLE + 0.03, -0.26], toe: [-0.25, -0.12, 1], up: [0, 1, 0.12], knee: [-0.2, 0, 1] } }),
    hands: (t, T) => sides(s => ({ at: lerp(T.chest(s * 0.33, -0.09, 0.08), reachTo(T, s, s * 0.15, [0, 0.02, 1]), t), thumb: over(s), elbow: [s, -0.35, -0.7] })),
    things: (p, pose) => ['L', 'R'].flatMap((side, i) => { const s = i ? -1 : 1, g = p['grip' + side], at = gear === 'band' ? [s * 0.1, 1.3, -0.95] : [s * 0.75, 1.35, -0.95]; return [...G.handle(g, pose.hands[side].thumb), ...(gear === 'band' ? [...G.band(g, at), ...(i ? [] : G.rod([0, 0, -0.98], [0, 2, -0.98], 0.035, { frame: true }))] : [...G.cable(g, at), ...G.pulley(at)])]; }),
  };
}
/** Sitting at the low cable. `grip`: half the distance between the hands. */
const seatedRow = ({ grip = 0.36, one = false }) => ({
  ...cableRow,
  hands: (t, T) => sides(s => one && s < 0 ? { at: T.hips(-0.17, 0.14, 0.26), thumb: [0.4, 0, 1], hand: [0, -0.2, 1], elbow: [-1, 0, -0.5], open: true, empty: true }
    : { at: lerp(reachTo(T, s, s * grip, [0, -0.2, 1]), T.chest(s * grip, -0.28, one ? 0.1 : 0.17), t), thumb: one ? [0, 1, 0.1] : over(s), elbow: [s * (one ? 0.25 : 0.7), -0.5, -1] }),
  things: p => { const m = one ? p.gripL : lerp(p.gripL, p.gripR, 0.5), top = [0, 0.62, 1.3]; return [...cableRow.things(p).filter((_, i) => i < 2 || (i > 1 && i < 4)), ...(one ? G.handle(m, [0, 1, 0.1]) : G.straightBar(p, grip + 0.1)), ...G.cable(m, top), ...G.pulley(top, { top: 1.5 }), ...G.rod([0, 0.05, -0.2], [0, 0.05, 1.36], 0.03)]; },
});
const bandRow = {
  view: [112, 8],
  body: t => ({ hips: [0, TALL - 0.03, -0.05], pelvis: { lean: mix(4, -2, t) }, chest: { lean: mix(6, -5, t) } }),
  feet: standing(0.14, 0.15),
  hands: (t, T) => sides(s => ({ at: lerp(reachTo(T, s, s * 0.14, [0, -0.08, 1]), T.chest(s * 0.2, -0.26, 0.1), t), thumb: [0, 1, 0.1], elbow: [s * 0.3, -0.5, -1] })),
  things: p => ['L', 'R'].flatMap((side, i) => [...G.band(p['grip' + side], [i ? -0.05 : 0.05, 1.2, 1.15]), ...G.handle(p['grip' + side], [0, 1, 0.1])]).concat(G.rod([0, 0, 1.18], [0, 1.9, 1.18], 0.035, { frame: true })),
};
const ropeStraightArm = {
  ...straightArm,
  hands: (t, T) => sides(s => { const a = mix(118, 6, t); return { at: reachTo(T, s, s * mix(0.07, 0.24, t), [0, -cos(a), sin(a)], 0.985), thumb: [0, sin(a), cos(a)], elbow: [s, 0.3, -0.4] }; }),
  things: p => { const top = [0, 2.05, 0.92], m = lerp(p.gripL, p.gripR, 0.5), knot = lerp(m, top, 0.18); return [...['L', 'R'].flatMap(side => G.rod(add(p['grip' + side], sub(p['grip' + side], knot), 0.25), knot, 0.013)), ...G.ball(knot, 0.025), ...G.cable(knot, top), ...G.pulley(top)]; },
};
/** Face down on a bench that leans back. */
function prone({ hands, view = [118, 12] }) {
  return {
    view,
    body: () => ({ hips: [0, 0.68, -0.28], pelvis: { lean: 48 }, chest: { lean: 54 }, head: { lean: 36 } }),
    feet: () => sides(s => ({ ...onToes([s * 0.17, 0.028, -0.72], 34), knee: [s * 0.15, -0.3, 1] })),
    hands,
    things: (p, pose, t, T) => { const c = T.chest(0, -0.24, 0.175), up = T.chestWay([0, 0, -1]), along = T.chestWay([0, 1, 0]), foot = [0, 0.03, c[2] + 0.2]; return [...G.dumbbells(p, pose), ...G.pad(c, [0.28, 0.78, 0.07], up, along), ...G.rod(add(c, up, -0.03), foot, 0.028), ...G.rod(add(foot, [-0.24, 0, 0]), add(foot, [0.24, 0, 0]), 0.025), ...G.rod(foot, [0, 0.03, -0.35], 0.025)]; },
  };
}
const supportedRow = prone({ hands: (t, T) => sides(s => ({ at: lerp(hang(T, s, s * 0.24, T.chest(0, 0, 0)[2] + 0.02), T.chest(s * 0.33, -0.27, 0.06), t), thumb: [0, 0.1, 1], elbow: [s * 0.6, 1, -0.6] })) });
const inclineRearFly = prone({ hands: (t, T) => sides(s => { const a = mix(-6, 84, t), S = T.chest(s * 0.203, -0.02, 0); return { at: add(S, [s * sin(a), -cos(a), 0.12], 0.56), thumb: forward(), elbow: [s * 0.4, 0.3, -1] }; }) });
const yRaise = prone({ hands: (t, T) => sides(s => { const a = mix(4, 128, t), S = T.chest(s * 0.203, 0, 0), w = norm([s * 0.42 * t, -cos(a), sin(a) + 0.02]); return { at: add(S, w, 0.575), thumb: norm([0, sin(a), cos(a)]), elbow: [s, 0.2, -0.4] }; }) });

/** One hand rows, the other holds on. Both start on the floor. */
const gorillaRow = {
  view: [52, 10],
  body: t => ({ hips: [0, 0.7, -0.3], pelvis: { lean: 62 }, chest: { lean: 66, turn: 5 * t }, head: { lean: 34 } }),
  feet: standing(0.3, 0.45),
  hands: (t, T) => sides(s => { const low = hang(T, s, s * 0.13, 0.14); return { at: s > 0 ? lerp(low, T.chest(0.22, -0.3, 0.1), t) : low, thumb: forward(), elbow: [s * 0.5, 1, -0.7] }; }),
  things: p => ['L', 'R'].flatMap(side => G.kettlebell(p['grip' + side], [0, 0, 1], [0, -1, 0])),
};
const renegadeRow = (() => {
  const base = plank({ high: 0.62, low: 0.62 });
  return {
    ...base,
    view: [56, 12],
    feet: () => sides(s => ({ at: [s * 0.2, 0.17, -1.2], toe: [0, -1, 0.1], up: [0, 0.1, 1], knee: [s * 0.05, -1, 0.1], bend: 62 })),
    hands: (t, T) => sides(s => { const at = [s * 0.2, 0.085, -1.2 + 1.31 * cos(Math.asin((0.62 - 0.17) / 1.31) * 180 / Math.PI)]; return { at: s > 0 ? lerp(at, T.chest(0.24, -0.34, 0.04), t) : at, thumb: forward(), elbow: [s * 0.4, 0.5, -1] }; }),
    things: (p, pose) => G.dumbbells(p, pose),
  };
})();
const singleLegDeadlift = {
  view: [66, 8],
  body: t => ({ hips: [mix(0, -0.03, t), mix(TALL, 0.885, t), -0.13 * t], pelvis: { lean: mix(0, 76, t) }, chest: { lean: mix(0, 80, t) }, head: { lean: mix(0, 52, t) } }),
  feet: (t, T) => ({ R: { at: [-0.09, ANKLE, 0], toe: [-0.08, 0, 1], knee: [-0.02, 0, 1] }, L: (() => { const a = mix(0, 80, t), h = T.hips(0.108, 0, 0); return { at: add(h, [-0.01, -cos(a), -sin(a)], 0.852), toe: [0.05, -sin(a), cos(a)], up: [0, cos(a), sin(a)], knee: [0.05, -0.1 * t, 1] }; })() }),
  hands: (t, T) => sides(s => ({ at: hang(T, s, s * 0.22, mix(0.1, T.chest(0, 0, 0)[2], t)), thumb: lerp([0, 0, 1], over(s), t), elbow: [s * 0.6, 0, -1] })),
  things: (p, pose) => G.dumbbells(p, pose),
};
const pullThrough = {
  view: [68, 8],
  body: t => ({ hips: lerp([0, TALL - 0.05, 0.02], [0, 0.82, -0.26], t), pelvis: { lean: mix(-2, 62, t) }, chest: { lean: mix(-3, 68, t) }, head: { lean: mix(0, 38, t) } }),
  feet: standing(0.24, 0.35),
  hands: (t, T) => sides(s => { const a = mix(12, -14, t); return { at: reachTo(T, s, s * 0.045, [0, -cos(a), sin(a)], 0.94), thumb: lerp([-s * 0.1, 1, 0.1], [0, 0.3, 1], t), elbow: [s, 0.2, -0.3] }; }),
  things: p => { const m = lerp(p.gripL, p.gripR, 0.5), low = [0, 0.32, -1.15]; return [...G.handle(p.gripL, [0, 1, 0.2]), ...G.handle(p.gripR, [0, 1, 0.2]), ...G.cable(m, low), ...G.pulley(low, { top: 1.6 })]; },
};
const reverseHyper = {
  view: [74, 10],
  body: () => ({ hips: [0, 0.97, -0.1], pelvis: { lean: 88 }, chest: { lean: 92 }, head: { lean: 82 } }),
  feet: (t, T) => sides(s => { const a = mix(-4, 94, t), h = T.hips(s * 0.108, 0, 0); return { at: add(h, [0, -cos(a), -sin(a)], 0.848), toe: [0.02 * s, -sin(a) * 0.9 - 0.2, cos(a)], up: [0, cos(a), sin(a)], knee: [0, -sin(a) * 0.3, 1] }; }),
  hands: () => sides(s => ({ at: [s * 0.23, 0.72, 0.56], thumb: [0, 0.2, 1], hand: [0, -1, 0.1], elbow: [s, 0.1, 0.4] })),
  things: () => [...G.pad([0, 0.8, 0.28], [0.36, 0.78, 0.08]), ...[1, -1].flatMap(s => [...G.rod([s * 0.2, 0.76, -0.05], [s * 0.26, 0.02, -0.12], 0.026), ...G.rod([s * 0.2, 0.76, 0.6], [s * 0.26, 0.02, 0.66], 0.026), ...G.rod([s * 0.23, 0.62, 0.56], [s * 0.23, 0.78, 0.56], 0.016)])],
};
/** Kneeling with the ankles held, the whole body tips over. */
function kneelTip({ to, back = false }) {
  return {
    view: [74, 8],
    body: t => { const a = mix(0, to, t); return { hips: [0, 0.095 + 0.42 * cos(a), 0.42 * sin(a)], pelvis: { lean: a }, chest: { lean: a }, head: { lean: a * 0.85 } }; },
    feet: () => sides(s => ({ at: [s * 0.11, 0.085, -0.438], toe: [0, -0.25, -1], up: [0, -1, 0.25], knee: [s * 0.05, -0.4, 1] })),
    hands: (t, T) => sides(s => ({ at: back ? T.chest(-s * 0.1, -0.1 - (s > 0 ? 0.05 : 0), 0.17) : T.chest(s * 0.24, -0.12, 0.25), thumb: back ? T.chestWay([-s * 0.3, 1, 0]) : T.chestWay([-s, 0.2, 0]), hand: back ? T.chestWay([-s, 0.3, 0]) : T.chestWay([0, 0.7, 0.6]), elbow: T.chestWay([s, -0.8, 0.1]), open: true })),
    things: () => back ? G.pad([0, 0.02, -0.1], [0.5, 0.9, 0.03]) : [...G.pad([0, 0.02, -0.05], [0.5, 0.4, 0.04]), ...G.rod([-0.24, 0.17, -0.42], [0.24, 0.17, -0.42], 0.05, { fill: 'pad' }), ...[1, -1].flatMap(s => G.rod([s * 0.26, 0, -0.42], [s * 0.26, 0.2, -0.42], 0.022))],
  };
}
const sissySquat = {
  view: [68, 8],
  body: t => ({ hips: [0, mix(TALL + 0.02, 0.66, t), mix(0.03, 0.14, t)], pelvis: { lean: mix(0, -40, t) }, chest: { lean: mix(0, -40, t) }, head: { lean: mix(0, -20, t) } }),
  feet: t => sides(s => ({ ...onToes([s * 0.1, 0.028, 0.137], mix(12, 46, t)), knee: [s * 0.08, 0, 1] })),
  hands: (t, T) => ({ L: { at: [0.36, 1.12, 0.3], thumb: upward(), elbow: [1, -0.6, -0.3] }, R: { at: T.chest(0.06, -0.12, 0.17), thumb: T.chestWay([0.3, 1, 0]), hand: T.chestWay([1, 0.3, 0]), elbow: T.chestWay([-1, -0.8, 0.3]), open: true, empty: true } }),
  things: () => G.rod([0.36, 0, 0.3], [0.36, 1.7, 0.3], 0.028),
};
const pistolSquat = {
  view: [58, 8],
  body: t => ({ hips: [mix(0, -0.05, t), mix(TALL - 0.005, 0.44, t), mix(0, -0.27, t)], pelvis: { lean: mix(2, 42, t) }, chest: { lean: mix(2, 36, t) }, head: { lean: 4 } }),
  feet: (t, T) => ({ R: { at: [-0.09, ANKLE, 0], toe: [-0.12, 0, 1], knee: [-0.12, 0, 1] }, L: (() => { const a = mix(14, 86, t), h = T.hips(0.108, 0, 0); return { at: add(h, [0, -cos(a), sin(a)], 0.845), toe: [0, sin(a) * 0.9 - 0.1, cos(a) + 0.3], up: [0, cos(a) + 0.2, -sin(a)], knee: [0, sin(a), cos(a) + 0.1] }; })() }),
  hands: (t, T) => sides(s => ({ at: lerp(add(hang(T, s, s * 0.24, 0.06), [0, 0.05, 0]), reachTo(T, s, s * 0.17, [0, 0.05, 1], 0.93), clamp(t * 1.6)), thumb: lerp([0, 0, 1], [-s * 0.2, 1, 0], clamp(t * 1.6)), elbow: [s, -0.4, -0.5], open: true })),
  things: () => [],
};
const cossackSquat = { ...sideLunge, hands: (t, T) => sides(s => ({ at: T.chest(s * 0.05, -0.12, 0.24), thumb: T.chestWay([0, 1, 0]), hand: T.chestWay([-s * 0.4, 1, 0.2]), elbow: T.chestWay([s, -1, 0]), open: true })), things: () => [] };
const curtsyLunge = {
  view: [24, 6],
  body: t => ({ hips: [mix(0, 0.03, t), mix(TALL, 0.56, t ** 0.9), mix(0, -0.13, t)], pelvis: { lean: mix(0, 14, t), turn: mix(0, -8, t) }, chest: { lean: mix(0, 14, t) }, head: { lean: 2 } }),
  feet: t => { const go = clamp(t / 0.6), lift = sin(180 * go) * 0.07; return { L: { at: [0.11, ANKLE, 0], toe: [0.15, 0, 1], knee: [0.1, 0, 1] }, R: { ...onToes([mix(-0.11, 0.3, go), 0.028 + lift, 0.137 - 0.62 * go], mix(0, 52, go)), knee: [-0.35, -0.2, 1] } }; },
  hands: LUNGE_ARMS.dumbbell.hands,
  things: LUNGE_ARMS.dumbbell.things,
};
/** Standing on one leg, the other swings out to the side against a cable. */
const cableAbduction = {
  view: [10, 8],
  body: t => ({ hips: [-0.03, TALL - 0.004, 0], pelvis: { side: -3 * t }, chest: { side: -4 * t } }),
  feet: (t, T) => ({ R: { at: [-0.1, ANKLE, 0], toe: [-0.1, 0, 1], knee: [0, 0, 1] }, L: (() => { const a = mix(-7, 38, t), h = T.hips(0.108, 0, 0); return { at: add(h, [sin(a), -cos(a), 0.04], 0.845), toe: [0.1, -0.05, 1], up: [-sin(a) * 0.8, cos(a), 0], knee: [0, 0, 1] }; })() }),
  hands: (t, T) => ({ L: resting(T, 1), R: { at: [-0.62, 1.12, 0.12], thumb: upward(), elbow: [-0.3, -1, -0.3] } }),
  things: p => { const low = [-0.72, 0.1, 0.05]; return [...G.cable(p.ankleL, low), ...G.pulley(low, { top: 1.8 }), ...G.disc(add(p.ankleL, norm(sub(p.kneeL, p.ankleL)), 0.05), norm(sub(p.kneeL, p.ankleL)), 0.062, 0.05), ...G.rod([-0.62, 0.95, 0.12], [-0.62, 1.3, 0.12], 0.018), ...G.rod([-0.62, 1.12, 0.12], [-0.8, 1.12, 0.05], 0.018)]; },
};

// ---------- On all fours, on the side, on the back ----------

const fours = {
  body: () => ({ hips: [0, 0.5, -0.16], pelvis: { lean: 86 }, chest: { lean: 88 }, head: { lean: 66 } }),
  hand: s => ({ at: [s * 0.2, 0.022, 0.32], thumb: over(s), hand: [0, 0, 1], elbow: [s * 0.5, 0, -1], open: true }),
  foot: s => ({ at: [s * 0.108, 0.08, -0.6], toe: [0, -0.25, -1], up: [0, -1, 0.25], knee: [0, -1, 0.3] }),
};
function quadruped(kind) {
  return {
    view: kind === 'hydrant' ? [152, 14] : [66, 10],
    body: fours.body,
    hands: (t, T) => sides(s => {
      if (kind !== 'dog' || s > 0) return fours.hand(s);
      const S = T.chest(-0.203, 0, 0), a = mix(0, 88, t), far = mix(0.56, 0.575, t);
      return { at: add(S, norm([-0.02, -cos(a), sin(a)]), far), thumb: lerp([1, 0, 0], [0.3, 1, 0], t), hand: lerp([0, -0.3, 1], [0, 0, 1], t), elbow: [-0.6, -0.3, -1], open: true };
    }),
    feet: (t, T) => sides(s => {
      if (s < 0) return fours.foot(s);
      const h = T.hips(0.108, 0, 0);
      if (kind === 'dog') { const a = mix(0, 86, t), b = mix(88, 90, t), knee = add(h, [0, -cos(a), -sin(a)], 0.42); return { at: add(knee, [0, -cos(b) * 0 + mix(-0.03, 0.0, t), -1], 0.436), toe: lerp([0, -0.25, -1], [0, -1, -0.2], t), up: lerp([0, -1, 0.25], [0, 0.1, -1].map(v => -v), t), knee: [0, -1, mix(0.3, -0.2, t)] }; }
      if (kind === 'hydrant') { const a = mix(0, 62, t), knee = add(h, [sin(a), -cos(a), 0], 0.42); return { at: add(knee, [0, 0.02 * t, -1], 0.436), toe: [0, -0.25, -1], up: [sin(a), -cos(a), 0.25], knee: [sin(a) * 1.2, -cos(a), 0.2] }; }
      const a = mix(0, 96, t), knee = add(h, [0, -cos(a), -sin(a)], 0.42), b = mix(90, 172, t); return { at: add(knee, [0, -cos(b), -sin(b)], 0.436), toe: [0, -0.25 * (1 - t), -1], up: [0, -1, 0.25 * (1 - t)], knee: lerp([0, -1, 0.3], [0, -0.4, -1], t) };
    }),
    things: () => G.pad([0, 0.006, -0.1], [0.75, 1.5, 0.012]),
  };
}
const deadBug = {
  view: [66, 14],
  body: () => ({ hips: [0, 0.125, -0.05], pelvis: { lean: -90 }, chest: { lean: -90 }, head: { lean: -86 } }),
  hands: (t, T) => sides(s => { const a = mix(0, s < 0 ? 78 : 0, t); return { at: reachTo(T, s, s * 0.19, [0, cos(a), -sin(a)], 0.96), thumb: [-s * 0.3, sin(a), cos(a)], elbow: [s, 0, 0.3], open: true }; }),
  feet: (t, T) => sides(s => { const k = s > 0 ? t : 0, h = T.hips(s * 0.108, 0, 0), a = mix(92, 14, k), knee = add(h, [0, sin(a), cos(a)], 0.42), b = mix(2, 12, k); return { at: add(knee, [0, sin(b), cos(b)], 0.436), toe: [0, 0.8, 0.5], up: [0, 0.5, -0.8], knee: [0, 1, 0.1] }; }),
  things: () => G.pad([0, 0.006, 0], [0.75, 1.7, 0.012]),
};
/** Lying or resting on the left side. `line`: degrees the body rises from the feet to the shoulders. */
const sideways = (rise, line, z = 0) => ({ hips: [-0.02 + 0.0 * z, rise + 0.86 * sin(line), 0], pelvis: { side: 90 - line } });
const sideFeet = (body, line, lift = 0) => { const x = body.hips[0] - 0.855 * cos(line), low = { at: [x, body.hips[1] - 0.855 * sin(line) - 0.07, 0.02], toe: [0.1, 0, 1], up: [cos(line), sin(line), 0], knee: [0, 0, 1] }; const a = line - lift; return { L: low, R: { at: [body.hips[0] - 0.85 * cos(a), body.hips[1] + 0.04 - 0.85 * sin(a), -0.02], toe: [0.1, 0, 1], up: [cos(a), sin(a), 0], knee: [0, 0, 1] } }; };
const sideLegRaise = {
  view: [2, 14],
  body: () => ({ hips: [0, 0.17, 0], pelvis: { side: 90 }, chest: { side: 86 }, head: { side: 64 } }),
  hands: (t, T) => ({ L: { at: T.chest(0.05, 0.33, 0.02), thumb: [0, 0.3, 1], hand: [-0.5, 0.8, 0], elbow: [1, -0.5, 0.2], open: true }, R: { at: [0.28, 0.03, 0.36], thumb: [0, 0.2, -1], hand: [-1, 0, 0.2], elbow: [0.6, 1, 0.3], open: true } }),
  feet: t => { const a = mix(2, 38, t); return { L: { at: [-0.85, 0.06, 0.02], toe: [0, 0, 1], up: [1, 0, 0], knee: [0, 0, 1] }, R: { at: [-0.85 * cos(a), 0.26 + 0.85 * sin(a), -0.01], toe: [0, 0, 1], up: [cos(a), -sin(a), 0], knee: [0, 0, 1] } }; },
  things: () => G.pad([0, 0.006, 0.05], [1.9, 0.75, 0.012]),
};

// ---------- More core ----------

const MAT = () => G.pad([0, 0.006, -0.1], [0.75, 1.8, 0.012]);
const sitUp = {
  view: [68, 12],
  body: t => ({ hips: [0, 0.125, 0], pelvis: { lean: mix(-88, -10, t) }, chest: { lean: mix(-88, 14, t) }, head: { lean: mix(-80, 18, t) } }),
  feet: onFloor(0.13, 0.42),
  hands: (t, T) => sides(s => temples(T, s)),
  things: MAT,
};
const plateCrunch = { ...crunch({}), hands: (t, T) => sides(s => ({ at: T.chest(s * 0.15, -0.1, 0.19), thumb: T.chestWay([0, 1, 0]), hand: T.chestWay([-s, 0.2, 0.1]), elbow: T.chestWay([s, -0.7, 0]) })), things: (p, pose, t, T) => [...MAT(), ...G.plate(T.chest(0, -0.1, 0.2), T.chestWay([0, 0, 1]), 0.16)] };
/** Hands and feet meet above the hips. `legs`: angle of the legs at the start. */
function vUp({ legs = 3, arms = true }) {
  return {
    view: [72, 12],
    body: t => ({ hips: [0, 0.125, 0], pelvis: { lean: mix(-90, legs > 45 ? -88 : -58, t) }, chest: { lean: mix(-90, legs > 45 ? -56 : -34, t) }, head: { lean: mix(-88, -20, t) } }),
    feet: (t, T) => sides(s => { const a = mix(legs, legs > 45 ? 90 : 58, t), h = T.hips(s * 0.108, 0, 0); return { at: add(h, [-s * 0.03, sin(a), cos(a)], 0.85), toe: [0, 0.75 * sin(a) + 0.4 * cos(a), cos(a) * 0.9], up: [0, cos(a), -sin(a)], knee: [0, cos(a), -sin(a)] }; }),
    hands: (t, T) => sides(s => { const a = mix(arms ? -84 : 0, legs > 45 ? 14 : 40, t); return { at: reachTo(T, s, s * 0.14, [0, cos(a), sin(a)], 0.97), thumb: [-s * 0.3, -sin(a), cos(a)], elbow: [s, 0, -0.3], open: true }; }),
    things: MAT,
  };
}
/** Leaning back with the feet up, turning from one side to the other. */
const russianTwist = {
  view: [28, 14],
  body: t => ({ hips: [0, 0.13, 0], pelvis: { lean: -34 }, chest: { lean: -26, turn: mix(34, -34, t) }, head: { lean: -8, turn: mix(12, -12, t) } }),
  feet: () => sides(s => ({ at: [s * 0.08, 0.3, 0.6], toe: [0, 0.4, 1], up: [0, 1, -0.4], knee: [0, 1, 0.2] })),
  hands: (t, T) => sides(s => ({ at: T.chest(s * 0.085, -0.3, 0.34), thumb: T.chestWay([0, 1, 0]), elbow: T.chestWay([s, -0.6, -0.2]) })),
  things: (p, pose, t, T) => [...MAT(), ...G.plate(lerp(p.gripL, p.gripR, 0.5), T.chestWay([0, 0, 1]), 0.12)],
};
/** Pulling a cable across the body. `down`: from high to low, otherwise from low to high. */
function woodchop({ down = true }) {
  const from = down ? [0.36, 0.3, 0.32] : [0.3, -0.46, 0.26], to = down ? [-0.3, -0.46, 0.26] : [-0.36, 0.3, 0.32];
  return {
    view: [12, 8],
    body: t => { const k = down ? t : 1 - t; return { hips: [mix(0.02, -0.04, t), TALL - 0.03 - 0.05 * k, -0.02 - 0.04 * k], pelvis: { lean: 4 + 8 * k, turn: mix(16, -16, t) }, chest: { lean: 4 + 12 * k, turn: mix(34, -34, t) }, head: { turn: mix(20, -20, t) } }; },
    feet: standing(0.24, 0.3),
    hands: (t, T) => { const S = [0, 1.36, 0], a = lerp(from, to, t), arc = add(a, [0, 0, 1], 0.2 * sin(180 * t)); return sides(s => ({ at: add(add(S, arc), T.chestWay([s * 0.045, s * 0.02, 0])), thumb: T.chestWay([-s * 0.1, 1, 0]), elbow: T.chestWay([s, -0.5, -0.4]) })); },
    things: p => { const m = lerp(p.gripL, p.gripR, 0.5), at = [1.15, down ? 2.0 : 0.15, 0.12]; return [...G.rod(p.gripL, p.gripR, 0.02), ...G.cable(m, at), ...G.pulley(at)]; },
  };
}
const pallof = {
  view: [48, 10],
  body: () => ({ ...upright, hips: [0, TALL - 0.03, -0.02], pelvis: { lean: 3 } }),
  feet: standing(0.2, 0.3),
  hands: (t, T) => sides(s => ({ at: lerp(T.chest(s * 0.045, -0.12, 0.2), reachTo(T, s, s * 0.045, [0, -0.1, 1], 0.96), t), thumb: [0, 1, 0], elbow: [s, -0.6, -0.2] })),
  things: p => { const m = lerp(p.gripL, p.gripR, 0.5), at = [1.2, 1.24, 0.2]; return [...G.rod(p.gripL, p.gripR, 0.02), ...G.cable(m, at), ...G.pulley(at)]; },
};
const landmineTwist = {
  view: [16, 8],
  body: t => ({ hips: [0, TALL - 0.03, -0.04], pelvis: { turn: mix(14, -14, t) }, chest: { lean: 4, turn: mix(30, -30, t) }, head: { turn: mix(14, -14, t) } }),
  feet: standing(0.24, 0.3),
  hands: (t, T) => { const a = mix(-62, 62, t), m = [-sin(a) * 0.5, 0.96 + 0.5 * cos(a), 0.4]; return sides(s => ({ at: add(m, [s * 0.05, 0.02 * s, 0]), thumb: norm([-s * 0.3, 0.9, -0.5]), elbow: [s, -0.6, -0.4] })); },
  things: p => G.landmine(lerp(p.gripL, p.gripR, 0.5), [0, 0.04, 1.7]),
};
const machineCrunch = {
  view: [64, 10],
  body: t => ({ ...leaning([0, 0.46, -0.12], 4), chest: { lean: mix(-4, 46, t) }, head: { lean: mix(0, 54, t) } }),
  feet: onFloor(0.16, 0.42),
  hands: (t, T) => sides(s => ({ at: T.chest(s * 0.21, 0.13, 0.12), thumb: T.chestWay([0, 1, 0]), elbow: T.chestWay([s * 0.4, -1, 0.7]) })),
  things: (p, pose, t, T) => [...G.chair([0, 0.46, -0.12], 4, { back: 0.5 }), ...[1, -1].flatMap(s => [...G.pad(T.chest(s * 0.15, 0.1, 0.02), [0.1, 0.24, 0.07], T.chestWay([0, 1, 0]), T.chestWay([0, 0, 1])), ...G.rod(T.chest(s * 0.28, 0.14, -0.02), [s * 0.28, 0.72, -0.3], 0.02), ...G.disc([s * 0.28, 0.72, -0.3], [1, 0, 0], 0.05, 0.05)]), ...G.rod([-0.28, 0.72, -0.3], [0.28, 0.72, -0.3], 0.022)],
};
function hangingKnees({ chair = false, bar = false }) {
  const base = hangingLegRaise;
  return {
    ...base,
    body: t => ({ hips: bar ? [0, mix(1.22, 1.375, t), mix(0, 0.28, t)] : [0, (chair ? 1.02 : 1.22) + 0.02 * t, -0.05 * t], pelvis: { lean: mix(0, bar ? -74 : -26, t) }, chest: { lean: mix(0, bar ? -46 : -6, t) }, head: { lean: bar ? mix(0, -20, t) : 0 } }),
    ...(chair ? { hands: (t, T) => sides(s => ({ at: [s * 0.26, 1.24, 0.33], thumb: upward(), hand: [0, 0.1, 1], elbow: [s * 0.3, -1, -0.5] })) } : {}),
    feet: bar ? (t, T) => sides(s => { const a = mix(2, 158, t), h = T.hips(s * 0.108, 0, 0); return { at: add(h, [0, -cos(a), sin(a)], 0.85), toe: [0, sin(a) * 0.5 - cos(a) * 0.6, cos(a) * 0.6 + sin(a) * 0.6], up: [0, cos(a) * 0.6, -sin(a) * 0.6], knee: [0, sin(a), cos(a)] }; })
      : (t, T) => sides(s => { const a = mix(4, 108, t), b = mix(2, 6, t), h = T.hips(s * 0.108, 0, 0), knee = add(h, [0, -cos(a), sin(a)], 0.42); return { at: add(knee, [0, -cos(b), -sin(b) * 0.4], 0.436), toe: [0, -0.5, 0.8], up: [0, 0.8, 0.5], knee: [0, sin(a), cos(a) + 0.4] }; }),
    things: chair ? () => [...G.pad([0, 1.35, -0.19], [0.32, 0.62, 0.07], [0, 0, 1], [0, 1, 0]), ...[1, -1].flatMap(s => [...G.pad([s * 0.27, 1.15, 0.12], [0.12, 0.42, 0.06]), ...G.rod([s * 0.26, 1.13, 0.33], [s * 0.26, 1.33, 0.33], 0.016), ...G.rod([s * 0.3, 0, -0.28], [s * 0.3, 1.15, -0.2], 0.028), ...G.rod([s * 0.3, 0.02, -0.4], [s * 0.3, 0.02, 0.45], 0.026), ...G.rod([s * 0.3, 1.11, -0.2], [s * 0.3, 1.11, 0.3], 0.02)])] : base.things,
  };
}
const wheelRollout = { ...rollout, hands: (t, T) => sides(s => { const S = T.chest(s * 0.203, 0, 0), y = 0.1; return { at: [s * 0.13, y, S[2] + Math.sqrt(Math.max(0.585 ** 2 - (S[1] - y) ** 2 - 0.005, 0.0004))], thumb: over(s), elbow: [s, 0.4, 0] }; }), body: t => ({ hips: lerp([0, 0.52, 0.0], [0, 0.34, 0.3], t), pelvis: { lean: mix(66, 82, t) }, chest: { lean: mix(76, 90, t) }, head: { lean: mix(66, 78, t) } }), things: p => [...G.wheel(p), ...G.pad([0, 0.006, -0.05], [0.7, 0.8, 0.012])] };
const cableSideBend = { ...sideBend, things: p => { const low = [1.0, 0.1, 0.02]; return [...G.handle(p.gripL, forward()), ...G.cable(p.gripL, low), ...G.pulley(low, { top: 1.5 })]; } };

// ---------- Forearms and rotator cuff ----------

/** The forearms rest on the thighs and only the hands move. */
function wristCurl({ hold = under, gear = 'barbell' }) {
  const flip = hold === under ? 1 : -1;
  return {
    view: [54, 12],
    body: () => ({ hips: [0, 0.575, -0.05], pelvis: { lean: 26 }, chest: { lean: 40 }, head: { lean: 34 } }),
    feet: onFloor(0.16, 0.38),
    hands: (t, T) => sides(s => { const a = mix(-42, 38, t) , way = [0, sin(a), cos(a)], wrist = [s * 0.14, 0.645, 0.45]; return { at: add(add(wrist, way, 0.085), [0, flip * cos(a), -flip * sin(a)], 0.03), thumb: hold(s), hand: way, elbow: [s * 0.3, -0.4, -1] }; }),
    things: (p, pose) => [...G.flatBench(-0.5, 0.16, 0.46), ...(gear === 'dumbbell' ? G.dumbbells(p, pose) : G.barbell(p, { load: 0.12, reach: 0.72 }))],
  };
}
const behindBackCurl = {
  view: [128, 8],
  body: () => ({ ...upright, chest: { lean: 2 } }),
  feet: standing(0.14, 0.2),
  hands: (t, T) => sides(s => { const a = mix(-4, 46, t); return { at: add(hang(T, s, s * 0.22, -0.2), [0, 0.06 * t + 0.02, -0.03 * t]), thumb: [-s, 0, 0].map(v => -v), hand: [0, -cos(a), -sin(a)], elbow: [s * 0.4, 0, -1] }; }),
  things: p => G.barbell(p, HALF),
};
/** The elbow stays at the side while the forearm swings like a door. */
function rotation({ out = true, gear = 'cable' }) {
  return {
    view: [20, 12],
    body: () => upright,
    feet: standing(0.13, 0.2),
    hands: (t, T) => sides(s => { if (s < 0) return resting(T, s); const a = mix(...(out ? [-52, 58] : [58, -52]), t), S = T.chest(0.203, 0, 0), e = add(S, [0.03, -0.255, 0.02]); return { at: add(e, [sin(a), 0, cos(a)], 0.355), thumb: upward(), elbow: [0.1, -1, -0.4] }; }),
    things: p => { const at = [out ? -1.0 : 1.15, 1.12, 0.32]; return [...G.handle(p.gripL, upward()), ...(gear === 'band' ? [...G.band(p.gripL, at), ...G.rod([at[0], 0, at[2]], [at[0], 1.9, at[2]], 0.035, { frame: true })] : [...G.cable(p.gripL, at), ...G.pulley(at)])]; },
  };
}
const tibialisRaise = {
  view: [72, 6], quick: true,
  body: () => ({ hips: [0, 0.84, -0.17], pelvis: { lean: -4 }, chest: { lean: -4 } }),
  feet: t => sides(s => { const a = mix(0, 28, t); return { at: [s * 0.1, ANKLE + 0.01 * t, 0.06], toe: [s * 0.1, sin(a), cos(a)], up: [0, cos(a), -sin(a)], knee: [0, 0, 1] }; }),
  hands: (t, T) => sides(s => ({ at: add(hang(T, s, s * 0.27, -0.2), [0, 0.03, 0]), thumb: forward(), elbow: [s * 0.4, 0, -1], open: true })),
  things: () => G.pad([0, 1.0, -0.38], [0.95, 2.0, 0.05], [0, 0, 1], [0, 1, 0], { frame: true }),
};

// ---------- Explosive lifts: a row of positions the body moves through ----------

/**
 * frames: [{ t, hips, lean: [pelvis, chest, head], hands(T, s), feet(s) }]. Everything between two frames is blended.
 */
function sequence({ view, frames, things, quick = true, lasts }) {
  const at = t => { let i = 0; while (i < frames.length - 2 && t > frames[i + 1].t) i++; const a = frames[i], b = frames[i + 1], k = clamp((t - a.t) / (b.t - a.t)); return [a, b, k * k * (3 - 2 * k)]; };
  const blend = (a, b, k) => { const all = {}; for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) { const [x, y] = [a[key], b[key]]; all[key] = Array.isArray(x ?? y) ? lerp(x ?? y, y ?? x, k) : typeof (x ?? y) === 'number' ? mix(x ?? 0, y ?? 0, k) : k < 0.5 ? x : y; } return all; };
  return {
    view, quick, lasts,
    body: t => { const [a, b, k] = at(t), lean = lerp(a.lean, b.lean, k); return { hips: lerp(a.hips, b.hips, k), pelvis: { lean: lean[0] }, chest: { lean: lean[1] }, head: { lean: lean[2] }, shrug: mix(a.shrug ?? 0, b.shrug ?? 0, k) }; },
    hands: (t, T) => { const [a, b, k] = at(t); return sides(s => blend(a.hands(T, s), b.hands(T, s), k)); },
    feet: t => { const [a, b, k] = at(t); return sides(s => blend(a.feet(s), b.feet(s), k)); },
    things,
  };
}
const flat = (wide = 0.15, out = 0.25, z = 0, y = 0) => s => ({ at: [s * wide, ANKLE + y, z], toe: [s * out, 0, 1], up: [0, 1, 0], knee: [s * out, 0, 1] });
const tiptoe = (wide = 0.15, lift = 26, y = 0) => s => ({ ...onToes([s * wide, 0.028 + y, 0.137], lift), knee: [s * 0.15, 0, 1] });
const tiptoe2 = (z, lift, y) => s => ({ ...onToes([s * 0.13, 0.028 + y, z + 0.137], lift), knee: [s * 0.15, 0, 1] });
const held = (x, z, up = 0) => (T, s) => ({ at: add(hang(T, s, s * x, z), [0, up, 0]), thumb: over(s), hand: [0, -1, 0.05], elbow: [s * 0.8, 0.1, -0.8] });
const FLOOR_START = { hips: [0, 0.6, -0.33], lean: [54, 60, 32] };
const racked = x => (T, s) => ({ at: T.chest(s * x, 0.035, 0.155), thumb: over(s), hand: T.chestWay([0, 0.8, -0.6]), elbow: T.chestWay([s * 0.75, -0.7, 0.6]) });
/** On the way up past the face, or down in front of it. */
const atFace = x => (T, s) => ({ at: T.chest(s * x, 0.26, 0.23), thumb: over(s), hand: [0, 0.9, -0.35], elbow: [s * 0.7, -0.8, 0.6] });
/** The moment the elbows whip around under the bar. */
const turnover = x => (T, s) => ({ at: T.chest(s * x, -0.03, 0.27), thumb: over(s), hand: [0, 0.2, 1], elbow: [s, -0.25, 0.1] });
const highPull = (x, y) => (T, s) => ({ at: T.chest(s * x, y, 0.19), thumb: over(s), hand: [0, -0.85, 0.5], elbow: [s, 0.7, -0.05] });
const locked = x => (T, s) => ({ at: reachTo(T, s, s * x, [0, 1, 0.01]), thumb: over(s), hand: [0, 0.95, -0.3], elbow: [s, -0.6, 0.35] });
function barbellLift({ grip = 0.27, from = 'floor', to = 'rack' }) {
  const start = from === 'floor' ? { ...FLOOR_START, hands: held(grip, 0.09) } : { hips: [0, 0.85, -0.2], lean: [34, 38, 18], hands: held(grip, 0.13) };
  const wide = grip > 0.35;
  return sequence({
    view: [46, 8],
    frames: [
      { t: 0, ...start, feet: flat() },
      { t: 0.4, hips: [0, TALL + 0.05, 0.03], lean: [-4, -6, 0], shrug: 0.05, hands: held(grip, 0.14, 0.05), feet: tiptoe() },
      { t: 0.54, hips: [0, TALL + 0.03, 0], lean: [0, -2, 0], shrug: 0.04, hands: highPull(grip, wide ? -0.06 : -0.14), feet: tiptoe() },
      { t: 0.65, hips: [0, 0.86, -0.08], lean: [8, 6, 0], shrug: 0.02, hands: turnover(grip), feet: flat(0.17, 0.3) },
      ...(to === 'rack' ? [{ t: 0.8, hips: [0, 0.74, -0.16], lean: [16, 14, 2], hands: racked(grip), feet: flat(0.18, 0.35) }, { t: 1, hips: [0, TALL - 0.005, 0], lean: [0, -2, 0], hands: racked(grip), feet: flat(0.18, 0.35) }]
        : to === 'snatch' ? [{ t: 0.75, hips: [0, 0.78, -0.12], lean: [14, 10, -6], hands: atFace(grip), feet: flat(0.18, 0.35) }, { t: 0.86, hips: [0, 0.72, -0.14], lean: [18, 14, 0], hands: locked(grip), feet: flat(0.19, 0.4) }, { t: 1, hips: [0, TALL - 0.005, 0], lean: [0, 0, 0], hands: locked(grip), feet: flat(0.19, 0.4) }]
          : [{ t: 0.74, hips: [0, 0.82, -0.1], lean: [10, 8, 0], hands: racked(grip), feet: flat() }, { t: 0.82, hips: [0, TALL - 0.01, 0], lean: [0, -2, 0], hands: racked(grip), feet: flat() }, { t: 0.89, hips: [0, TALL - 0.005, 0], lean: [0, -3, -8], hands: atFace(grip), feet: flat() }, { t: 1, hips: [0, TALL, 0], lean: [0, -3, 0], hands: locked(grip), feet: flat() }]),
    ],
    things: p => G.barbell(p), lasts: 3400,
  });
}
/** One dumbbell or kettlebell from between the feet, with the left arm. */
function oneArmLift({ gear = 'kettlebell', to = 'over' }) {
  const idle = (T, s) => ({ at: T.chest(-0.42, -0.32, 0.08), thumb: [0, 0.2, 1], hand: [-0.4, -1, 0.2], elbow: [-1, 0, -0.6], open: true, empty: true });
  const arm = own => (T, s) => s > 0 ? own(T) : idle(T, s);
  const top = to === 'over' ? T => ({ at: reachTo(T, 1, 0.2, [0, 1, 0.01]), thumb: over(1), hand: [0, 1, -0.1], elbow: [1, -0.6, 0] }) : T => ({ at: T.chest(0.12, -0.04, 0.17), thumb: T.chestWay([-1, 0.1, 0.25]), hand: T.chestWay([-0.1, 0.9, 0.35]), elbow: T.chestWay([0.8, -0.9, 0.1]) });
  return sequence({
    view: [42, 8],
    frames: [
      { t: 0, hips: [0, 0.72, -0.34], lean: [54, 58, 26], hands: arm(T => ({ at: reachTo(T, 1, 0.05, [0, -1, -0.12], 0.985), thumb: over(1), hand: [0, -1, 0], elbow: [1, 0.2, -0.4] })), feet: flat(0.23, 0.35) },
      { t: 0.45, hips: [0, TALL - 0.01, 0.02], lean: [-3, -5, 0], hands: arm(T => ({ at: reachTo(T, 1, 0.12, [0, -0.75, 0.6], 0.93), thumb: over(1), hand: [0, -0.5, 1], elbow: [1, 0.3, -0.6] })), feet: flat(0.23, 0.35) },
      { t: 0.68, hips: [0, TALL - 0.02, 0], lean: [0, -3, 0], hands: arm(T => ({ at: T.chest(0.24, to === 'over' ? 0.12 : -0.08, 0.26), thumb: over(1), hand: [0, 0.3, 1], elbow: [1, 0.1, -0.3] })), feet: flat(0.23, 0.35) },
      { t: 1, hips: [0, TALL - 0.015, 0], lean: [0, -2, 0], hands: arm(top), feet: flat(0.23, 0.35) },
    ],
    things: (p, pose, t, T) => gear === 'dumbbell' ? G.dumbbell(p.gripL, pose.hands.L.thumb) : G.kettlebell(p.gripL, pose.hands.L.thumb, norm(sub(p.gripL, lerp(T.chest(0.2, 0, 0), p.elbowL, clamp(t * 1.4)))).map((v, i) => i === 2 ? v - 0.9 * clamp((t - 0.7) / 0.3) : v)), lasts: 2600,
  });
}
/** A front squat that turns into a press. */
function thruster({ gear = 'barbell' }) {
  const free = gear === 'dumbbell', ballish = gear === 'ball', low = free ? (T, s) => ({ at: T.chest(s * 0.25, 0.03, 0.15), thumb: backward(), elbow: T.chestWay([s * 0.3, -1, 0.5]) }) : ballish ? (T, s) => ({ at: T.chest(s * 0.15, -0.02, 0.24), thumb: T.chestWay([0, 1, -0.3]), hand: T.chestWay([-s * 0.4, 0.5, 0.7]), elbow: T.chestWay([s, -1, 0]), open: true }) : racked(0.26);
  const high = free ? (T, s) => ({ at: reachTo(T, s, s * 0.19, [0, 1, 0.02]), thumb: backward(), elbow: [s, -0.6, 0] }) : ballish ? (T, s) => ({ at: reachTo(T, s, s * 0.14, [0, 1, 0.28], 0.98), thumb: [-s, 0.3, -0.3], hand: [-s * 0.2, 1, 0.3], elbow: [s, -0.4, 0], open: true }) : locked(0.26);
  return sequence({
    view: ballish ? [128, 8] : [40, 8], lasts: 2800,
    frames: [
      { t: 0, hips: [0, 0.49, -0.21], lean: [22, 20, 2], hands: low, feet: flat(0.18, 0.35) },
      { t: 0.55, hips: [0, TALL - 0.01, 0], lean: [0, -2, 0], hands: low, feet: flat(0.18, 0.35) },
      ...(free || ballish ? [] : [{ t: 0.76, hips: [0, TALL - 0.005, 0], lean: [0, -3, -8], hands: atFace(0.26), feet: flat(0.18, 0.35) }]),
      { t: 1, hips: [0, TALL + (ballish ? 0.045 : 0), 0], lean: [0, -3, ballish ? -14 : 0], hands: high, feet: ballish ? tiptoe(0.18) : flat(0.18, 0.35) },
    ],
    things: (p, pose, t) => free ? G.dumbbells(p, pose) : ballish ? [...G.ball(add(add(lerp(p.gripL, p.gripR, 0.5), [0, 0.07, 0.05]), [0, 0.5, 0.28], Math.max(0, t - 0.93) * 6), 0.15, { fill: 'kettlebell' }), ...G.pad([0, 1.5, 1.0], [1.4, 3.0, 0.05], [0, 0, -1], [0, 1, 0], { frame: true })] : G.barbell(p),
  });
}
const ballSlam = sequence({
  view: [48, 8], lasts: 2100,
  frames: [
    { t: 0, hips: [0, TALL + 0.05, 0], lean: [-4, -8, -10], hands: (T, s) => ({ at: reachTo(T, s, s * 0.14, [0, 1, -0.05], 0.97), thumb: [-s, 0.2, -0.3], hand: [-s * 0.2, 1, 0], elbow: [s, 0.2, 0.4], open: true }), feet: tiptoe(0.18, 28) },
    { t: 0.55, hips: [0, 0.82, -0.2], lean: [34, 46, 30], hands: (T, s) => ({ at: reachTo(T, s, s * 0.14, [0, -0.35, 1], 0.95), thumb: [-s, 0.5, 0.2], hand: [-s * 0.2, -0.6, 0.8], elbow: [s, 0.2, 0], open: true }), feet: flat(0.18, 0.35) },
    { t: 1, hips: [0, 0.58, -0.3], lean: [58, 70, 46], hands: (T, s) => ({ at: reachTo(T, s, s * 0.14, [0, -1, 0.35], 0.95), thumb: [-s, 0, 0.3], hand: [-s * 0.2, -1, 0.1], elbow: [s, 0.2, -0.3], open: true }), feet: flat(0.18, 0.35) },
  ],
  things: p => G.ball(add(lerp(p.gripL, p.gripR, 0.5), norm(sub(lerp(p.gripL, p.gripR, 0.5), p.neck)), 0.09), 0.13, { fill: 'kettlebell' }),
});
const boxJump = sequence({
  view: [58, 8], lasts: 3000,
  frames: [
    { t: 0, hips: [0, TALL, -0.42], lean: [0, 0, 0], hands: (T, s) => ({ at: add(hang(T, s, s * 0.27, T.chest(0, 0, 0)[2]), [0, 0.04, 0]), thumb: forward(), elbow: [s * 0.4, 0, -1], open: true }), feet: flat(0.13, 0.15, -0.42) },
    { t: 0.28, hips: [0, 0.68, -0.6], lean: [36, 40, 10], hands: (T, s) => ({ at: reachTo(T, s, s * 0.3, [0, -0.6, -0.8], 0.94), thumb: [0, -0.8, 0.6], elbow: [s * 0.4, 0.2, -1], open: true }), feet: flat(0.13, 0.15, -0.42) },
    { t: 0.47, hips: [0, 1.04, -0.34], lean: [18, 16, 0], hands: (T, s) => ({ at: add(hang(T, s, s * 0.28, T.chest(0, 0, 0)[2] + 0.12), [0, 0.03, 0]), thumb: [0, 0.2, 1], elbow: [s * 0.5, -0.1, -1], open: true }), feet: tiptoe2(-0.32, 40, 0.14) },
    { t: 0.68, hips: [0, 1.32, 0.02], lean: [14, 10, 0], hands: (T, s) => ({ at: reachTo(T, s, s * 0.24, [0, 0.25, 1], 0.9), thumb: [0, 1, 0], elbow: [s, -0.4, -0.5], open: true }), feet: flat(0.13, 0.15, 0.2, 0.62) },
    { t: 0.83, hips: [0, 1.12, 0.12], lean: [32, 32, 4], hands: (T, s) => ({ at: reachTo(T, s, s * 0.24, [0, -0.1, 1], 0.88), thumb: [0, 1, 0], elbow: [s, -0.4, -0.5], open: true }), feet: flat(0.13, 0.15, 0.32, 0.5) },
    { t: 1, hips: [0, TALL + 0.5, 0.32], lean: [0, 0, 0], hands: (T, s) => ({ at: add(hang(T, s, s * 0.27, T.chest(0, 0, 0)[2]), [0, 0.04, 0]), thumb: forward(), elbow: [s * 0.4, 0, -1], open: true }), feet: flat(0.13, 0.15, 0.32, 0.5) },
  ],
  things: () => G.pad([0, 0.25, 0.4], [0.75, 0.6, 0.5], [0, 1, 0], [0, 0, 1], { round: 0.02 }),
});
const jumpSquat = sequence({
  view: [40, 8], lasts: 1900,
  frames: [
    { t: 0, hips: [0, 0.55, -0.26], lean: [38, 36, 8], hands: (T, s) => ({ at: T.chest(s * 0.3, -0.38, -0.2), thumb: [0, -0.5, 1], elbow: [s * 0.4, 0.2, -1], open: true }), feet: flat(0.17, 0.3) },
    { t: 0.5, hips: [0, TALL + 0.06, 0], lean: [0, -2, 0], hands: (T, s) => ({ at: T.chest(s * 0.3, -0.3, 0.28), thumb: [0, 0.6, 1], elbow: [s * 0.5, -0.5, -0.8], open: true }), feet: tiptoe(0.17, 34) },
    { t: 1, hips: [0, TALL + 0.32, 0], lean: [-2, -4, 0], hands: (T, s) => ({ at: T.chest(s * 0.3, -0.12, 0.38), thumb: [0, 0.9, 0.4], elbow: [s * 0.6, -0.8, -0.4], open: true }), feet: tiptoe(0.17, 52, 0.22) },
  ],
  things: () => [],
});
const jumpLunge = {
  view: [60, 6], lasts: 1700, quick: true,
  body: t => ({ hips: [0, 0.56 + 0.52 * sin(180 * t) ** 1.2, 0], pelvis: { lean: 8 }, head: { lean: 0 } }),
  feet: t => { const up = 0.24 * sin(180 * t), z = mix(0.36, -0.42, clamp((t - 0.15) / 0.7)), pose = (x, k) => k > 0 ? { at: [x, ANKLE + up, k], toe: [0.05, 0, 1], up: [0, 1, 0], knee: [0.05, 0, 1] } : { ...onToes([x, 0.028 + up, k + 0.06], 56 * clamp(-k / 0.3)), knee: [0, -0.3 * clamp(-k / 0.3), 1] }; return { L: pose(0.11, z), R: pose(-0.11, -z - 0.06) }; },
  hands: (t, T) => sides(s => { const a = mix(s * -34, s * 34, t); return { ...forearm(T, s, { out: 0.05, arm: a, bend: 88 + a * 0.6 }), thumb: hammer(88 + a * 0.6), open: true }; }),
  things: () => [],
};
const burpee = sequence({
  view: [62, 10], lasts: 4000,
  frames: [
    { t: 0, hips: [0, TALL + 0.02, 0], lean: [0, -2, 0], hands: (T, s) => ({ at: reachTo(T, s, s * 0.22, [0, 1, 0.1], 0.97), thumb: backward(), hand: [0, 1, 0], elbow: [s, 0, 0.4], open: true }), feet: flat(0.15, 0.2) },
    { t: 0.2, hips: [0, 0.82, -0.12], lean: [30, 34, 10], hands: (T, s) => ({ at: reachTo(T, s, s * 0.22, [0, 0.05, 1], 0.96), thumb: [-s * 0.8, 0.5, 0], hand: [0, 0, 1], elbow: [s, 0.2, 0], open: true }), feet: tiptoe(0.15, 14) },
    { t: 0.42, hips: [0, 0.5, -0.22], lean: [66, 78, 44], hands: (T, s) => ({ at: [s * 0.22, 0.022, 0.36], thumb: over(s), hand: [s * 0.1, 0, 1], elbow: [s * 0.8, 0.2, -1], open: true }), feet: tiptoe(0.15, 42, 0.03) },
    { t: 0.74, hips: [0, 0.44, -0.47], lean: [74, 74, 56], hands: (T, s) => ({ at: [s * 0.25, 0.022, 0.0], thumb: over(s), hand: [s * 0.1, 0, 1], elbow: [s * 0.9, 0.3, -1], open: true }), feet: s => ({ at: [s * 0.09, 0.17, -1.28], toe: [0, -1, 0.1], up: [0, 0.1, 1], knee: [s * 0.05, -1, 0.1], bend: 62 }) },
    { t: 1, hips: [0, 0.21, -0.45], lean: [87, 87, 72], hands: (T, s) => ({ at: [s * 0.27, 0.022, 0.0], thumb: over(s), hand: [s * 0.1, 0, 1], elbow: [s * 0.9, 0.3, -1], open: true }), feet: s => ({ at: [s * 0.09, 0.17, -1.28], toe: [0, -1, 0.1], up: [0, 0.1, 1], knee: [s * 0.05, -1, 0.1], bend: 62 }) },
  ],
  things: () => [],
});

// ---------- Movements that go round and round ----------

/** One leg while walking or running. `u`: 0 to 1 through a stride. */
function stride(x, u, { far = 0.3, lift = 0.24, stay = 0.4 }) {
  u = ((u % 1) + 1) % 1;
  if (u < stay) { const k = u / stay; return { at: [x, ANKLE + 0.095 * clamp((k - 0.6) / 0.4), mix(far, -far, k)], toe: [x * 0.3, -0.7 * clamp((k - 0.6) / 0.4), 1], up: [0, 1, 0.7 * clamp((k - 0.6) / 0.4)], knee: [0, 0.1, 1] }; }
  const k = (u - stay) / (1 - stay), e = ease(k), down = 1 - clamp(k * 1.25);
  return { at: [x, ANKLE + 0.095 * (1 - e) + lift * sin(180 * k) ** 1.3, mix(-far, far, e)], toe: [x * 0.3, -0.7 - 1.0 * sin(180 * clamp(k * 1.5)) * down + 0.7 * e, 1 - 0.3 * down], up: [0, 1 - 0.2 * down, 0.7 + 0.8 * sin(180 * clamp(k * 1.5)) * down - 0.7 * e], knee: [0, 0.2, 1] };
}
function gait({ far = 0.3, lift = 0.26, stay = 0.4, bounce = 0.035, lean = 6, arms = 30, bend = 88, lasts = 760, low = 0, things = () => [], hands, view = [62, 8] }) {
  return {
    view, lasts, cycle: true,
    body: t => ({ hips: [0, TALL - 0.055 - low + bounce * sin(720 * t - 60), 0], pelvis: { lean, turn: 5 * sin(360 * t) }, chest: { lean: lean + 2, turn: -9 * sin(360 * t) }, head: { lean: 0 } }),
    feet: t => ({ L: stride(0.085, t, { far, lift, stay }), R: stride(-0.085, t + 0.5, { far, lift, stay }) }),
    hands: hands ?? ((t, T) => sides(s => { const a = 4 - s * arms * cos(360 * (t - 0.05)), b = bend + a * 0.5; return { ...forearm(T, s, { out: 0.05, arm: a, bend: b, inward: 0.12 }), thumb: hammer(b) }; })),
    things,
  };
}
const mill = () => [...G.pad([0, -0.03, 0.05], [0.56, 1.6, 0.06]), ...[1, -1].flatMap(s => [...G.rod([s * 0.33, 0, 0.72], [s * 0.33, 1.15, 0.82], 0.028), ...G.rod([s * 0.33, 1.02, 0.8], [s * 0.33, 0.98, 0.3], 0.02), ...G.rod([s * 0.31, 0.0, -0.72], [s * 0.31, 0.0, 0.85], 0.035)]), ...G.pad([0, 1.2, 0.82], [0.7, 0.24, 0.05], [0, 0.5, -0.86], [0, 0.86, 0.5])];
/** Feet on pedals that turn around `crank`. */
function cycling({ hips = [0, 0.93, -0.16], lean = 34, crank = [0, 0.33, 0.12], r = 0.165, grip = [0.2, 1.1, 0.5], air = false }) {
  const pedal = (s, t) => { const a = 360 * t + (s > 0 ? 0 : 180); return [s * 0.11, crank[1] + r * cos(a), crank[2] + r * sin(a)]; };
  return {
    view: [64, 8], lasts: 1100, cycle: true,
    body: t => ({ hips, pelvis: { lean: lean - 6, side: 1.5 * sin(360 * t) }, chest: { lean }, head: { lean: lean * 0.3 } }),
    feet: t => sides(s => { const p = pedal(s, t), a = 360 * t + (s > 0 ? 0 : 180), tip = 10 - 14 * sin(a); return { at: add(p, [0, 0.105, -0.08]), toe: [0, -sin(tip), cos(tip)], up: [0, cos(tip), sin(tip)], knee: [s * 0.05, 0.4, 1] }; }),
    hands: t => sides(s => { const swing = air ? 0.13 * sin(360 * t) * s : 0; return { at: [s * grip[0], grip[1], grip[2] + swing], thumb: air ? [0, 1, -0.2] : over(s), elbow: [s * 0.6, -1, -0.2] }; }),
    things: (p, pose, t) => [
      ...G.pad([hips[0], hips[1] - 0.13, hips[2] - 0.03], [0.2, 0.26, 0.06]), ...G.rod([0, hips[1] - 0.16, hips[2] - 0.02], [0, 0.3, 0.02], 0.026), ...G.rod([0, 0.3, 0.02], [0, 0.38, 0.62], 0.03), ...G.disc([0, 0.4, 0.66], [1, 0, 0], 0.27, 0.06, { fill: 'dumbbell', rings: [0.2, 0.85, 0] }),
      ...G.rod([0, 0.4, 0.66], [0, grip[1] - 0.04, grip[2] + 0.06], 0.026), ...(air ? ['L', 'R'].flatMap(side => G.rod(add(p['grip' + side], [0, 0.07, 0]), [p['grip' + side][0], 0.42, 0.6], 0.02)) : G.rod([-0.24, grip[1], grip[2]], [0.24, grip[1], grip[2]], 0.018)),
      ...G.rod([-0.28, 0.025, 0.8], [0.28, 0.025, 0.8], 0.03), ...G.rod([-0.28, 0.025, -0.35], [0.28, 0.025, -0.35], 0.03), ...G.rod([0, 0.03, -0.35], [0, 0.03, 0.8], 0.03), ...G.rod([0, 0.03, 0.02], [0, 0.32, 0.02], 0.03),
      ...[1, -1].flatMap(s => { const q = pedal(s, t); return [...G.rod([s * 0.05, crank[1], crank[2]], [s * 0.05, q[1], q[2]], 0.014), ...G.pad(q, [0.1, 0.1, 0.02])]; }), ...G.disc(crank, [1, 0, 0], 0.075, 0.03),
    ],
  };
}
const rowing = {
  view: [68, 10], lasts: 2500, quick: true,
  body: t => { const legs = ease(clamp(t / 0.62)), back = ease(clamp((t - 0.35) / 0.5)); return { hips: [0, 0.4, mix(0.06, -0.4, legs)], pelvis: { lean: mix(24, -14, back) }, chest: { lean: mix(32, -16, back) }, head: { lean: mix(12, -2, back) } }; },
  feet: () => sides(s => ({ at: [s * 0.11, 0.27, 0.42], toe: [0, 0.62, 0.78], up: [0, 0.78, -0.62], knee: [s * 0.15, 1, 0.1] })),
  hands: (t, T) => sides(s => ({ at: lerp(reachTo(T, s, s * 0.2, [0, -0.32, 1]), T.chest(s * 0.2, -0.2, 0.18), ease(clamp((t - 0.55) / 0.45))), thumb: over(s), elbow: [s * 0.4, -0.3, -1] })),
  things: p => { const m = lerp(p.gripL, p.gripR, 0.5); return [...G.straightBar(p, 0.27), ...G.cable(m, [0, 0.62, 0.95]), ...G.disc([0, 0.45, 1.05], [1, 0, 0], 0.27, 0.12, { fill: 'dumbbell', rings: [0.25, 0.85, 0] }), ...G.pad([0, 0.255, p.hips[2]], [0.28, 0.26, 0.05]), ...G.rod([0, 0.2, -0.85], [0, 0.2, 0.95], 0.034), ...G.rod([-0.22, 0.02, -0.8], [0.22, 0.02, -0.8], 0.026), ...G.rod([0, 0.2, -0.8], [0, 0.02, -0.8], 0.026), ...G.rod([-0.26, 0.02, 1.1], [0.26, 0.02, 1.1], 0.03), ...[1, -1].flatMap(s => G.pad([s * 0.11, 0.19, 0.51], [0.1, 0.28, 0.02], [0, 0.78, -0.62], [0, 0.62, 0.78]))]; },
};
const elliptical = {
  view: [60, 8], lasts: 1300, cycle: true,
  body: t => ({ hips: [0, 1.105 + 0.012 * sin(720 * t), -0.02], pelvis: { lean: 3 }, chest: { lean: 6, turn: 6 * sin(360 * t) }, head: { lean: 0 } }),
  feet: t => sides(s => { const a = 360 * t + (s > 0 ? 0 : 180), z = 0.25 * sin(a), y = 0.33 + 0.075 * cos(a), tip = 12 * clamp(-sin(a)); return { at: [s * 0.13, y, z - 0.02], toe: [0, -sin(tip), cos(tip)], up: [0, cos(tip), sin(tip)], knee: [s * 0.05, 0.2, 1] }; }),
  hands: t => sides(s => ({ at: [s * 0.25, 1.5, 0.4 - s * 0.14 * sin(360 * t)], thumb: [0, 1, -0.1], elbow: [s * 0.6, -1, -0.3] })),
  things: p => [...['L', 'R'].flatMap((side, i) => { const s = i ? -1 : 1, foot = p['ankle' + side]; return [...G.pad([s * 0.13, foot[1] - 0.09, foot[2] + 0.06], [0.14, 0.36, 0.04]), ...G.rod([s * 0.13, foot[1] - 0.11, foot[2] - 0.1], [s * 0.13, 0.32, 0.72], 0.02), ...G.rod(add(p['grip' + side], [0, 0.1, 0]), [s * 0.25, 0.75, 0.5], 0.02), ...G.rod([s * 0.25, 0.75, 0.5], [s * 0.13, 0.32, 0.72], 0.02)]; }), ...G.disc([0, 0.34, 0.78], [1, 0, 0], 0.26, 0.09, { fill: 'dumbbell', rings: [0.2, 0.85, 0] }), ...G.rod([0, 0.1, 0.72], [0, 1.45, 0.62], 0.03), ...G.rod([-0.28, 0.025, 0.95], [0.28, 0.025, 0.95], 0.03), ...G.rod([-0.28, 0.025, -0.65], [0.28, 0.025, -0.65], 0.03), ...G.rod([0, 0.03, -0.65], [0, 0.03, 0.95], 0.03)],
};
const stairs = {
  view: [58, 10], lasts: 1500, cycle: true,
  body: t => ({ hips: [0, 1.31 + 0.015 * sin(720 * t), -0.02], pelvis: { lean: 10, side: 2 * sin(360 * t) }, chest: { lean: 14 }, head: { lean: 4 } }),
  feet: t => sides(s => { const u = ((t + (s > 0 ? 0 : 0.5)) % 1), up = u < 0.4; const k = up ? ease(u / 0.4) : 1 - (u - 0.4) / 0.6; return { at: [s * 0.1, ANKLE + 0.4 + mix(0, 0.28, k), mix(-0.12, 0.2, k) + (up ? -0.04 * sin(180 * u / 0.4) : 0)], toe: [0, up ? -0.35 * sin(180 * u / 0.4) : 0, 1], up: [0, 1, up ? 0.35 * sin(180 * u / 0.4) : 0], knee: [s * 0.03, 0.3, 1] }; }),
  hands: () => sides(s => ({ at: [s * 0.34, 1.42, 0.4], thumb: forward(), elbow: [s * 0.4, -0.4, -1] })),
  things: (p, pose, t) => [...Array.from({ length: 4 }, (_, i) => { const k = (i - (t * 2 % 1)) , y = 0.42 + k * 0.28, z = 0.02 + k * 0.32; return G.pad([0, y - 0.02, z], [0.5, 0.3, 0.04]); }).flat(), ...[1, -1].flatMap(s => [...G.rod([s * 0.34, 0.75, -0.35], [s * 0.34, 1.5, 0.6], 0.022), ...G.rod([s * 0.34, 0, -0.5], [s * 0.34, 0.75, -0.35], 0.03), ...G.rod([s * 0.34, 0, 0.9], [s * 0.34, 1.9, 0.75], 0.03), ...G.rod([s * 0.34, 0.03, -0.5], [s * 0.34, 0.03, 0.9], 0.03)]), ...G.pad([0, 1.95, 0.75], [0.6, 0.24, 0.05], [0, 0.4, -0.9], [0, 0.9, 0.4])],
};
const skipping = {
  view: [30, 8], lasts: 560, cycle: true,
  body: t => { const up = 0.055 * sin(180 * clamp((t - 0.15) / 0.7)); return { hips: [0, TALL - 0.005 + up, 0], pelvis: { lean: 1 }, chest: { lean: 2 } }; },
  feet: t => sides(s => ({ ...onToes([s * 0.07, 0.028 + 0.06 * sin(180 * clamp((t - 0.15) / 0.7)), 0.137], 22), knee: [s * 0.05, 0, 1] })),
  hands: (t, T) => sides(s => ({ at: add(T.hips(s * 0.4, 0.12, 0.12), [0, 0.015 * cos(360 * t), 0.02 * sin(360 * t)]), thumb: [s, 0.1, 0.4], elbow: [s * 0.2, -0.6, -1] })),
  things: (p, pose, t) => { const a = 360 * t + 180, [x, y] = [p.gripL, p.gripR], points = Array.from({ length: 15 }, (_, i) => { const u = i / 14, m = lerp(x, y, u), far = (lerp(x, y, 0.5)[1] - 0.015) * sin(180 * u) ** 0.7; return [mix(x[0] + 0.05, y[0] - 0.05, u), m[1] + far * cos(a), m[2] - far * sin(a)]; }); return [...G.rope(points, 0.007, { frame: true }), ...G.handle(x, [1, 0, 0.2]), ...G.handle(y, [-1, 0, 0.2])]; },
};
const jumpingJack = {
  view: [10, 6], lasts: 1200, quick: true,
  body: t => ({ hips: [0, TALL - 0.02 - 0.06 * t + 0.05 * sin(180 * t), 0], pelvis: { lean: 0 }, chest: { lean: 1 } }),
  feet: t => sides(s => ({ ...onToes([s * mix(0.07, 0.36, t), 0.028 + 0.05 * sin(180 * t), 0.137], 12 + 16 * sin(180 * t)), knee: [s * 0.2, 0, 1] })),
  hands: (t, T) => sides(s => { const a = mix(10, 166, t), S = T.chest(s * 0.203, 0, 0); return { at: add(S, [s * sin(a), -cos(a), 0.06], 0.57), thumb: [0, sin(a), cos(a)], hand: [s * sin(a), -cos(a), 0], elbow: [s * -cos(a) * 0.3, -sin(a), -0.6], open: true }; }),
  things: () => [],
};
const climber = {
  ...plank({ high: 0.555, low: 0.555 }),
  view: [64, 10], lasts: 900, cycle: true,
  feet: (t, T) => sides(s => { const k = (1 - cos(360 * (t + (s > 0 ? 0 : 0.5)))) / 2, h = T.hips(s * 0.108, 0, 0); return { at: [s * 0.09, mix(0.17, 0.2, k), mix(-1.2, h[2] - 0.24, k)], toe: [0, -1, 0.1], up: [0, 0.1, 1], knee: [s * 0.05, -1, mix(0.1, 1.2, k)], bend: mix(62, 30, k) }; }),
};
const bicycle = {
  view: [60, 16], lasts: 1900, cycle: true,
  body: t => ({ hips: [0, 0.125, 0], pelvis: { lean: -86 }, chest: { lean: -58, turn: 24 * cos(360 * t) }, head: { lean: -34 } }),
  hands: (t, T) => sides(s => temples(T, s)),
  feet: (t, T) => sides(s => { const k = (1 - s * cos(360 * t)) / 2, h = T.hips(s * 0.108, 0, 0), a = mix(24, 112, k), b = mix(20, 2, k), knee = add(h, [0, sin(a), cos(a)], 0.42); return { at: add(knee, [0, sin(b), cos(b)], 0.436), toe: [0, 0.4, 0.9], up: [0, 0.9, -0.4], knee: [0, 1, 0.1] }; }),
  things: MAT,
};
const flutter = {
  view: [68, 14], lasts: 900, cycle: true,
  body: () => ({ hips: [0, 0.125, 0], pelvis: { lean: -88 }, chest: { lean: -74 }, head: { lean: -54 } }),
  hands: () => sides(s => ({ at: [s * 0.22, 0.03, 0.02], thumb: [-s, 0, 0], hand: [0, 0, 1], elbow: [s, 0, -0.4], open: true })),
  feet: (t, T) => sides(s => { const a = 15 + s * 10 * cos(360 * t), h = T.hips(s * 0.108, 0, 0); return { at: add(h, [0, sin(a), cos(a)], 0.85), toe: [0, 0.4, 0.9], up: [0, cos(a), -sin(a)], knee: [0, 1, 0] }; }),
  things: MAT,
};
const battleRopes = {
  view: [30, 10], lasts: 620, cycle: true,
  body: () => ({ hips: [0, 0.74, -0.2], pelvis: { lean: 26 }, chest: { lean: 26 }, head: { lean: 4 } }),
  feet: standing(0.23, 0.35),
  hands: (t, T) => sides(s => { const k = s * cos(360 * t); return { at: T.chest(s * 0.24, -0.3 + 0.17 * k, 0.32 + 0.03 * k), thumb: [0, 1, 0.3], elbow: [s * 0.5, -0.6, -1] }; }),
  things: (p, pose, t) => ['L', 'R'].flatMap((side, i) => { const s = i ? -1 : 1, g = p['grip' + side], end = [s * 0.08, 0.05, 2.7]; return G.rope(Array.from({ length: 17 }, (_, k) => { const u = k / 16; return [mix(g[0], end[0], u), mix(g[1], end[1], clamp(u * 1.9)) + 0.17 * s * cos(360 * (t - u * 1.6)) * (1 - u) * (u > 0 ? 1 : 0) + 0.03, mix(g[2], end[2], u)]; }), 0.02, { frame: true }); }),
};
const skiErg = {
  view: [58, 8], lasts: 1900, quick: true,
  body: t => ({ hips: lerp([0, TALL + 0.02, -0.02], [0, 0.82, -0.27], t), pelvis: { lean: mix(2, 44, t) }, chest: { lean: mix(-2, 52, t) }, head: { lean: mix(-4, 26, t) } }),
  feet: standing(0.13, 0.15),
  hands: (t, T) => sides(s => { const a = mix(152, -12, t); return { at: reachTo(T, s, s * 0.2, [0, -cos(a), sin(a)], mix(0.95, 0.985, Math.abs(t - 0.5) * 2)), thumb: [0, sin(a), cos(a)], elbow: [s, 0.1, -0.4] }; }),
  things: p => [...['L', 'R'].flatMap((side, i) => [...G.handle(p['grip' + side], [0, 0.5, 1]), ...G.cable(p['grip' + side], [i ? -0.16 : 0.16, 2.12, 0.6])]), ...G.rod([-0.2, 2.12, 0.62], [0.2, 2.12, 0.62], 0.03), ...G.rod([0, 0, 0.7], [0, 2.15, 0.66], 0.045, { frame: true }), ...G.disc([0, 0.7, 0.72], [0, 0, 1], 0.24, 0.12, { fill: 'dumbbell', rings: [0.25, 0.85, 0] })],
};
const sled = gait({
  view: [66, 8], far: 0.36, lift: 0.16, stay: 0.55, bounce: 0.01, lean: 46, low: 0.14, lasts: 1050,
  hands: (t, T) => sides(s => ({ at: [s * 0.24, 1.02, 0.66], thumb: upward(), elbow: [s * 0.8, -0.8, -0.3] })),
  things: () => [...[1, -1].flatMap(s => [...G.rod([s * 0.24, 0.1, 0.74], [s * 0.24, 1.2, 0.64], 0.022), ...G.rod([s * 0.3, 0.05, 0.6], [s * 0.3, 0.05, 1.5], 0.035)]), ...G.pad([0, 0.12, 1.08], [0.6, 0.7, 0.05]), ...G.rod([0, 0.12, 1.1], [0, 0.6, 1.1], 0.024), ...G.disc([0, 0.2, 1.1], [0, 1, 0], 0.22, 0.05, { rings: [0.2, 0.8, 0], fill: 'plate' }), ...G.disc([0, 0.255, 1.1], [0, 1, 0], 0.22, 0.05, { rings: [0.2, 0.8, 0], fill: 'plate' })],
});

// ---------- Holding still ----------

/** A position that is held. The chest still moves a little with the breath. */
const still = ({ body, ...rest }) => ({ ...rest, holds: true, cycle: true, lasts: 4200, body: t => { const b = body(t); return { ...b, shrug: (b.shrug ?? 0) + 0.005 * (1 - cos(360 * t)) / 2 }; } });
const forearmPlank = (() => {
  const line = Math.asin((0.36 - 0.17) / 1.31) * 180 / Math.PI, z = -1.2 + 1.31 * cos(line);
  return still({ view: [64, 10], body: () => ({ hips: [0, 0.17 + 0.86 * sin(line), -1.2 + 0.86 * cos(line)], pelvis: { lean: 90 - line }, head: { lean: 72 } }), feet: () => sides(s => ({ at: [s * 0.08, 0.17, -1.2], toe: [0, -1, 0.1], up: [0, 0.1, 1], knee: [s * 0.05, -1, 0.1], bend: 62 })), hands: () => sides(s => ({ at: [s * 0.13, 0.05, z + 0.33], thumb: upward(), hand: [-s * 0.15, 0, 1], elbow: [s * 0.2, -1, -0.2] })), things: () => G.pad([0, 0.006, -0.35], [0.75, 1.9, 0.012]) });
})();
const sidePlank = (() => {
  const line = 17, body = { hips: [0, 0.15 + 0.86 * sin(line), 0], pelvis: { side: 90 - line }, head: { side: 70 } };
  return still({ view: [4, 10], body: () => body, feet: () => sideFeet(body, line), hands: (t, T) => ({ L: { at: add(T.chest(0.203, 0, 0), [0.06, -0.26, 0.3]), thumb: upward(), hand: [0, 0, 1], elbow: [0.1, -1, -0.3] }, R: { at: T.hips(-0.2, 0.12, 0.03), thumb: [0.4, 0.2, -1], hand: [0.3, -1, 0.2], elbow: [0.2, 1, -0.2], open: true, empty: true } }), things: () => G.pad([-0.1, 0.006, 0.1], [1.9, 0.75, 0.012]) });
})();
const hollowHold = still({ view: [70, 12], body: () => ({ hips: [0, 0.125, 0], pelvis: { lean: -86 }, chest: { lean: -68 }, head: { lean: -52 } }), feet: (t, T) => sides(s => ({ at: add(T.hips(s * 0.07, 0, 0), [0, sin(15), cos(15)], 0.85), toe: [0, 0.3, 1], up: [0, 1, -0.3], knee: [0, 1, 0] })), hands: (t, T) => sides(s => ({ at: reachTo(T, s, s * 0.15, [0, 0.42, -1], 0.96), thumb: [-s * 0.3, 1, 0.3], elbow: [s, 0, 0], open: true })), things: MAT });
const superman = still({ view: [70, 12], body: () => ({ hips: [0, 0.115, -0.1], pelvis: { lean: 88 }, chest: { lean: 68 }, head: { lean: 56 } }), feet: (t, T) => sides(s => ({ at: add(T.hips(s * 0.12, 0, 0), [0, 0.24, -0.97], 0.85), toe: [0, 0.1, -1], up: [0, -1, -0.1], knee: [0, -1, -0.2] })), hands: (t, T) => sides(s => ({ at: reachTo(T, s, s * 0.2, [0, 0.25, 1], 0.96), thumb: [-s * 0.2, 1, 0], elbow: [s, 0, 0], open: true })), things: () => G.pad([0, 0.006, 0], [0.75, 2.0, 0.012]) });
const wallSit = still({ view: [58, 8], body: () => ({ hips: [0, 0.5, -0.32], pelvis: { lean: 0 }, head: { lean: 2 } }), feet: standing(0.14, 0.15, 0.1), hands: (t, T) => sides(s => ({ at: T.hips(s * 0.16, 0.1, 0.3), thumb: [-s * 0.3, 0, 1], hand: [0, -0.1, 1], elbow: [s * 0.6, -0.4, -1], open: true })), things: () => G.pad([0, 1.0, -0.5], [1.1, 2.0, 0.05], [0, 0, 1], [0, 1, 0], { frame: true }) });
const deadHang = still({ ...pullup({ grip: 0.26 }), body: () => pullup({ grip: 0.26 }).body(0), feet: (t, T) => pullup({}).feet(0, T), hands: () => pullup({ grip: 0.26 }).hands(0) });
const lSit = still({ view: [62, 8], body: () => ({ hips: [0, 0.655, -0.03], pelvis: { lean: -4 }, chest: { lean: 2 } }), feet: (t, T) => sides(s => ({ at: add(T.hips(s * 0.108, 0, 0), [-s * 0.03, 0.03, 1], 0.85), toe: [0, 0.35, 1], up: [0, 1, -0.35], knee: [0, 1, 0] })), hands: () => sides(s => ({ at: [s * 0.27, 0.53, 0.02], thumb: forward(), elbow: [s * 0.3, 0, -1] })), things: () => [1, -1].flatMap(s => [...G.rod([s * 0.27, 0.53, -0.2], [s * 0.27, 0.53, 0.24], 0.019), ...G.rod([s * 0.27, 0.53, -0.16], [s * 0.27, 0.02, -0.16], 0.022), ...G.rod([s * 0.27, 0.53, 0.2], [s * 0.27, 0.02, 0.2], 0.022), ...G.rod([s * 0.4, 0.02, -0.16], [s * 0.14, 0.02, -0.16], 0.022), ...G.rod([s * 0.4, 0.02, 0.2], [s * 0.14, 0.02, 0.2], 0.022)]) });
const bridgeHold = still({ ...thrust({}), body: () => thrust({}).body(1), hands: (t, T) => thrust({}).hands(1, T), feet: (t, T) => thrust({}).feet(1, T) });

// ---------- A few more with their own shape ----------

const kneePushUp = (() => {
  const knee = 0.07, z = -0.75, far = 0.872, line = t => Math.asin((mix(0.54, 0.21, t) - knee) / far) * 180 / Math.PI;
  return {
    view: [62, 12],
    body: t => { const a = line(t); return { hips: [0, knee + 0.42 * sin(a), z + 0.42 * cos(a)], pelvis: { lean: 90 - a }, head: { lean: 72 - a } }; },
    feet: () => sides(s => ({ at: [s * 0.07, knee + 0.27, z - 0.345], toe: [0, 0.3, -1], up: [0, -0.9, -0.4], knee: [s * 0.05, -1, 0.1] })),
    hands: () => sides(s => ({ at: [s * 0.27, 0.022, z + far * cos(line(0)) - 0.03], thumb: over(s), hand: [s * 0.1, 0, 1], elbow: [s * 0.9, 0.3, -1], open: true })),
    things: () => G.pad([0, 0.006, -0.35], [0.75, 1.5, 0.012]),
  };
})();
const pikePushUp = {
  view: [66, 10],
  body: t => ({ hips: [0, mix(0.88, 0.7, t), mix(-0.16, -0.08, t)], pelvis: { lean: mix(136, 146, t) }, chest: { lean: mix(138, 148, t) }, head: { lean: mix(128, 132, t) } }),
  feet: () => sides(s => ({ at: [s * 0.09, 0.175, -0.6], toe: [0, -1, 0.2], up: [0, 0.2, 1], knee: [s * 0.05, -0.2, 1], bend: 62 })),
  hands: () => sides(s => ({ at: [s * 0.25, 0.022, 0.36], thumb: over(s), hand: [s * 0.1, 0, 1], elbow: [s * 0.9, 0.4, -0.6], open: true })),
  things: () => [],
};
const landminePress = {
  view: [54, 8],
  body: t => ({ hips: [0, TALL - 0.02, -0.02], pelvis: { lean: mix(6, 12, t) }, chest: { lean: mix(6, 14, t) }, head: { lean: 0 } }),
  feet: () => ({ L: { at: [0.14, ANKLE + 0.03, -0.26], toe: [0.25, -0.12, 1], up: [0, 1, 0.12], knee: [0.2, 0, 1] }, R: { at: [-0.12, ANKLE, 0.18], toe: [-0.1, 0, 1], knee: [-0.1, 0, 1] } }),
  hands: (t, T) => ({ R: resting(T, -1), L: { at: lerp(T.chest(0.24, -0.04, 0.16), reachTo(T, 1, 0.12, [0, 0.72, 0.7]), t), thumb: [-0.6, 0.5, -0.6], elbow: [0.6, -1, -0.1] } }),
  things: p => G.landmine(p.gripL, [0.1, 0.04, 1.75]),
};
const assistedDip = {
  ...dip({ lean: [3, 14] }),
  feet: (t, T) => sides(s => { const h = T.hips(s * 0.108, 0, 0); return { at: [s * 0.1, h[1] - 0.44, h[2] - 0.42], toe: [0, -0.7, -0.6], up: [0, 0.6, -0.7], knee: [0, -0.2, 1] }; }),
  things: p => { const y = p.kneeL[1] - 0.095, z = p.kneeL[2] - 0.1; return [...dip({}).things(p), ...G.pad([0, y, z], [0.4, 0.38, 0.08]), ...G.rod([0, y - 0.05, z + 0.05], [0, Math.max(0.1, y - 0.2), 0.5], 0.028), ...G.rod([0, 0, 0.52], [0, 1.5, 0.52], 0.035)]; },
};
/** Upper arms out to the sides, between two high pulleys. */
const highCurl = {
  view: [8, 8],
  body: () => upright,
  feet: standing(0.14, 0.2),
  hands: (t, T) => sides(s => { const a = mix(8, 128, t), S = T.chest(s * 0.203, 0, 0), e = add(S, norm([s, 0.02, 0.12]), 0.255); return { at: add(e, norm([s * cos(a), sin(a) + 0.04, 0.12]), 0.355), thumb: [0, 0.1, -1], elbow: [0, -0.4, -1] }; }),
  things: (p, pose) => ['L', 'R'].flatMap((side, i) => { const at = [i ? -1.25 : 1.25, 1.85, 0.12]; return [...G.handle(p['grip' + side], pose.hands[side].thumb), ...G.cable(p['grip' + side], at), ...G.pulley(at)]; }),
};
const kettlebellExtension = { ...overheadTriceps({}), things: p => { const m = lerp(p.gripL, p.gripR, 0.5); return G.kettlebell(m, [1, 0, 0], norm(sub(m, lerp(p.elbowL, p.elbowR, 0.5)))); } };

export const MOTIONS = {
  'bench-press': press({}),
  'incline-bench-press': press({ incline: 32, touch: -0.06 }),
  'decline-bench-press': press({ incline: -14, touch: -0.17 }),
  'wide-bench-press': press({ grip: 0.47 }),
  'dumbbell-bench-press': press({ gear: 'dumbbell' }),
  'incline-dumbbell-press': press({ gear: 'dumbbell', incline: 32, touch: -0.06 }),
  'decline-dumbbell-press': press({ gear: 'dumbbell', incline: -14, touch: -0.17 }),
  'neutral-dumbbell-press': press({ gear: 'dumbbell', incline: 32, neutral: true, touch: -0.08 }),
  'one-arm-dumbbell-press': press({ gear: 'dumbbell', one: true }),
  'smith-bench-press': press({ gear: 'smith' }),
  'smith-incline-press': press({ gear: 'smith', incline: 32, touch: -0.06 }),
  'machine-chest-press': machinePress({}),
  'machine-incline-press': machinePress({ tilt: 1, pivot: [0.44, 1.35, -0.42] }),
  'machine-decline-press': machinePress({ tilt: -0.8, seat: 0.5, pivot: [0.44, 1.5, -0.3] }),
  'dumbbell-fly': benchFly({}),
  'incline-dumbbell-fly': benchFly({ incline: 32 }),
  'decline-dumbbell-fly': benchFly({ incline: -14 }),
  'bench-cable-fly': benchFly({ gear: 'cable' }),
  'incline-cable-fly': benchFly({ incline: 32, gear: 'cable' }),
  'cable-crossover': fly({}),
  'pec-deck': fly({ gear: 'machine', from: [-4, -8], to: [106, -8] }),
  'band-crossover': fly({ gear: 'band', from: [6, -4], to: [106, -8], lean: 6 }),
  'push-up': plank({}),
  'decline-push-up': plank({ rise: 0.6, low: 0.23, bench: true }),
  'close-push-up': plank({ wide: 0.08, tuck: 0.55 }),
  'chest-dip': dip({ lean: [16, 38] }),
  'dumbbell-pullover': pullover({ gear: 'dumbbell' }),
  'barbell-pullover': pullover({ gear: 'barbell' }),

  'lat-pulldown': pulldown({}),
  'underhand-pulldown': pulldown({ grip: 0.21, hold: under }),
  'v-bar-pulldown': pulldown({ grip: 0.055, hold: backward, low: 0.0 }),
  'pull-up': pullup({}),
  'wide-pull-up': pullup({ grip: 0.5 }),
  'chin-up': pullup({ grip: 0.21, hold: under }),
  'neutral-pull-up': pullup({ grip: 0.23, hold: backward }),
  'assisted-pull-up': pullup({ grip: 0.4, help: true }),
  'seated-cable-row': cableRow,
  'machine-row': machineRow,
  'inverted-row': invertedRow,
  'barbell-row': bentRow({}),
  'underhand-barbell-row': bentRow({ hold: under, grip: 0.24 }),
  't-bar-row': tBarRow,
  'dumbbell-row': oneArmRow,
  'smith-row': bentRow({ gear: 'smith' }),
  'straight-arm-pulldown': straightArm,

  deadlift: hinge({}),
  'dumbbell-deadlift': hinge({ gear: 'dumbbell', grip: 0.2, floor: false, low: { hips: [0, 0.74, -0.34], lean: 66 } }),
  'smith-deadlift': hinge({ gear: 'smith' }),
  'back-extension': backExtension,
  'good-morning': goodMorning,
  'barbell-shrug': shrug({ gear: 'barbell' }),
  'dumbbell-shrug': shrug({ gear: 'dumbbell', grip: 0.29, z: 0.03, hold: forward }),
  'cable-shrug': shrug({ gear: 'cable', grip: 0.2 }),
  'smith-shrug': shrug({ gear: 'smith' }),

  'overhead-press': overhead({}),
  'seated-barbell-press': overhead({ seated: true, grip: 0.36 }),
  'dumbbell-shoulder-press': overhead({ gear: 'dumbbell', seated: true }),
  'machine-shoulder-press': overhead({ gear: 'machine', seated: true, grip: 0.3 }),
  'arnold-press': overhead({ gear: 'dumbbell', seated: true, twist: true }),
  'one-arm-shoulder-press': overhead({ gear: 'dumbbell', one: true }),
  'lateral-raise': lateralRaise({}),
  'cable-lateral-raise': lateralRaise({ gear: 'cable' }),
  'front-raise': frontRaise({ gear: 'dumbbell', one: true }),
  'barbell-front-raise': frontRaise({ gear: 'barbell' }),
  'cable-front-raise': frontRaise({ gear: 'cable', grip: 0.12 }),
  'upright-row': uprightRow({ gear: 'barbell' }),
  'cable-upright-row': { ...uprightRow({ gear: 'cable' }), view: [58, 6] },
  'dumbbell-upright-row': uprightRow({ gear: 'dumbbell' }),
  'reverse-fly': bentFly({}),
  'head-supported-fly': { ...bentFly({ support: true }), view: [62, 14] },
  'cable-rear-fly': bentFly({ cable: true }),
  'reverse-pec-deck': reversePecDeck,
  'face-pull': facePull,
  'band-pull-apart': pullApart,

  'barbell-curl': curl({ gear: 'barbell' }),
  'ez-bar-curl': curl({ gear: 'ez', x: 0.16 }),
  'wide-barbell-curl': curl({ gear: 'barbell', x: 0.33 }),
  'drag-curl': curl({ gear: 'barbell', drag: true, view: [54, 6] }),
  'dumbbell-curl': curl({}),
  'alternating-curl': curl({ one: true }),
  'hammer-curl': curl({ hold: hammer }),
  'cross-body-curl': curl({ hold: hammer, one: true, cross: true, bend: [10, 128], view: [24, 6] }),
  'incline-curl': curl({ seat: 'incline', view: [52, 8] }),
  'seated-curl': curl({ seat: 'bench' }),
  'zottman-curl': curl({ turnOver: true }),
  'reverse-curl': curl({ hold: over }),
  'cable-curl': curl({ gear: 'cable', view: [52, 6] }),
  'rope-hammer-curl': curl({ gear: 'rope', hold: hammer, x: 0.13, view: [52, 6] }),
  'one-arm-cable-curl': curl({ gear: 'one', one: true, view: [76, 6] }),
  'band-curl': curl({ gear: 'band' }),
  'preacher-curl': preacher({}),
  'dumbbell-preacher-curl': preacher({ gear: 'dumbbell', x: 0.19 }),
  'one-arm-preacher-curl': preacher({ gear: 'dumbbell', one: true, x: 0.19 }),
  'hammer-preacher-curl': preacher({ gear: 'dumbbell', hold: hammer, x: 0.19 }),
  'machine-preacher-curl': preacher({ gear: 'machine' }),
  'cable-preacher-curl': preacher({ gear: 'cable', view: [60, 10] }),
  'machine-curl': preacher({ gear: 'machine', x: 0.2, view: [30, 12] }),
  'spider-curl': spiderCurl,
  'concentration-curl': concentrationCurl,

  'triceps-pushdown': pushdown({}),
  'rope-pushdown': pushdown({ gear: 'rope', hold: hammer }),
  'v-bar-pushdown': pushdown({ gear: 'v', grip: 0.1 }),
  'reverse-pushdown': pushdown({ hold: under }),
  'one-arm-pushdown': pushdown({ one: true, grip: 0.2 }),
  'machine-dip': machineDip,
  'machine-triceps': machineExtension,
  'triceps-dip': dip({ lean: [3, 14] }),
  'bench-dip': benchDip,
  'close-grip-bench': press({ grip: 0.21, touch: -0.16 }),
  'smith-close-grip': press({ grip: 0.21, touch: -0.16, gear: 'smith' }),
  'skull-crusher': skullCrusher({}),
  'dumbbell-skull-crusher': skullCrusher({ gear: 'dumbbell' }),
  'incline-triceps-extension': skullCrusher({ incline: 32 }),
  'lying-cable-extension': skullCrusher({ gear: 'cable' }),
  'overhead-dumbbell-extension': overheadTriceps({ seated: true }),
  'one-arm-overhead-extension': overheadTriceps({ seated: true, one: true }),
  'overhead-barbell-extension': overheadTriceps({ gear: 'barbell', grip: 0.14 }),
  'overhead-cable-extension': overheadTriceps({ gear: 'cable', one: true }),
  'triceps-kickback': tricepsKickback,

  'back-squat': squat({}),
  'front-squat': squat({ load: 'front', lean: [2, 20], low: [0, 0.47, -0.19] }),
  'smith-squat': squat({ gear: 'smith', z: 0.12, lean: [3, 26], low: [0, 0.48, -0.17] }),
  'hack-squat': hackSquat,
  'dumbbell-squat': squat({ load: 'sides', lean: [3, 32], low: [0, 0.5, -0.25] }),
  'goblet-squat': squat({ load: 'goblet', wide: 0.2, out: 0.45, lean: [2, 20], low: [0, 0.44, -0.2] }),
  'sumo-squat': squat({ load: 'between', wide: 0.34, out: 0.8, lean: [2, 14], low: [0, 0.56, -0.14], view: [18, 8] }),
  'box-squat': squat({ box: true, low: [0, 0.48, -0.36], lean: [4, 44] }),
  'wide-squat': squat({ wide: 0.32, out: 0.7, low: [0, 0.5, -0.24], lean: [3, 32], view: [26, 8] }),
  'overhead-squat': squat({ load: 'overhead', lean: [2, 24], low: [0, 0.45, -0.21], wide: 0.2, out: 0.45 }),
  'bodyweight-squat': squat({ load: 'none', lean: [2, 34], low: [0, 0.47, -0.26] }),
  'leg-press': legPress({}),
  'narrow-leg-press': legPress({ wide: 0.09 }),
  'leg-extension': kneeMachine({ from: -8, to: 80 }),
  'barbell-lunge': lunge({ gear: 'barbell' }),
  'dumbbell-lunge': lunge({}),
  'walking-lunge': lunge({ step: 0.8 }),
  'reverse-lunge': lunge({ back: true }),
  'bulgarian-split-squat': splitSquat({}),
  'side-lunge': sideLunge,
  'step-up': stepUp({ gear: 'dumbbell' }),
  'barbell-step-up': stepUp({ gear: 'barbell' }),
  'lying-leg-curl': lyingLegCurl,
  'seated-leg-curl': kneeMachine({ from: 76, to: -24, thighPad: true }),
  'standing-leg-curl': standingLegCurl,
  'romanian-deadlift': hinge({ floor: false, grip: 0.27 }),
  'hip-thrust': thrust({ bench: true }),
  'glute-bridge': thrust({}),
  'cable-kickback': gluteKickback,
  'hip-abduction': hipMachine({ from: 5, to: 40 }),
  'hip-adduction': hipMachine({ from: 40, to: 5, inside: true }),
  'kettlebell-swing': kettlebellSwing,
  'standing-calf-raise': calfRaise({}),
  'barbell-calf-raise': calfRaise({ gear: 'barbell' }),
  'donkey-calf-raise': calfRaise({ gear: 'donkey' }),
  'seated-calf-raise': seatedCalf({ gear: 'machine' }),
  'barbell-seated-calf': seatedCalf({ gear: 'barbell' }),

  crunch: crunch({}),
  'decline-crunch': crunch({ kind: 'decline' }),
  'ball-crunch': crunch({ kind: 'ball' }),
  'cross-crunch': crunch({ kind: 'cross' }),
  'cable-crunch': cableCrunch,
  'hanging-leg-raise': hangingLegRaise,
  'lying-leg-raise': lyingLegRaise,
  'reverse-crunch': reverseCrunch,
  'ab-rollout': rollout,
  'side-bend': sideBend,

  'floor-press': press({ floor: true }),
  'dumbbell-floor-press': press({ gear: 'dumbbell', floor: true }),
  'reverse-grip-bench-press': press({ grip: 0.3, hold: under, touch: -0.18 }),
  'hammer-bench-press': press({ gear: 'dumbbell', neutral: true }),
  'smith-decline-press': press({ gear: 'smith', incline: -14, touch: -0.17 }),
  'cable-chest-press': standingPress({}),
  'band-chest-press': standingPress({ gear: 'band' }),
  'low-cable-fly': fly({ from: [16, -58], to: [100, 16], lean: 6, high: 0.15 }),
  'standing-cable-fly': fly({ from: [4, -2], to: [106, -6], lean: 8, high: 1.35 }),
  'incline-push-up': plank({ base: 0.42, low: 0.63, high: 0.975 }),
  'knee-push-up': kneePushUp,
  'wide-push-up': plank({ wide: 0.4, high: 0.49, low: 0.2 }),
  'diamond-push-up': plank({ wide: 0.07, tuck: 0.7, low: 0.24 }),
  'weighted-dip': dip({ load: true }),

  'wide-lat-pulldown': pulldown({ grip: 0.52 }),
  'one-arm-pulldown': pulldown({ grip: 0.2, one: true, hold: backward, low: 0 }),
  'rope-pulldown': ropeStraightArm,
  'wide-cable-row': seatedRow({}),
  'one-arm-cable-row': seatedRow({ grip: 0.1, one: true }),
  'band-row': bandRow,
  'chest-supported-row': supportedRow,
  'pendlay-row': bentRow({ lean: 80, hips: [0, 0.73, -0.3] }),
  'dumbbell-bent-row': bentRow({ gear: 'dumbbell', hold: () => [0, 0, 1], grip: 0.25 }),
  'gorilla-row': gorillaRow,
  'renegade-row': renegadeRow,
  'weighted-pull-up': pullup({ load: true }),
  'trap-bar-shrug': shrug({ gear: 'trap', grip: 0.32, z: 0.02, hold: forward }),
  'sumo-deadlift': hinge({ wide: 0.36, out: 0.8, grip: 0.2, low: { hips: [0, 0.53, -0.2], lean: 46 }, view: [40, 8] }),
  'trap-bar-deadlift': hinge({ gear: 'trap', grip: 0.32, hold: forward, low: { hips: [0, 0.56, -0.28], lean: 44 }, view: [48, 10] }),
  'rack-pull': hinge({ low: { hips: [0, 0.85, -0.2], lean: 36 }, pins: true }),
  'superman-hold': superman,
  'bird-dog': quadruped('dog'),

  'standing-dumbbell-press': overhead({ gear: 'dumbbell' }),
  'neutral-shoulder-press': overhead({ gear: 'dumbbell', seated: true, neutral: true }),
  'smith-shoulder-press': overhead({ gear: 'smith', seated: true, grip: 0.36 }),
  'push-press': overhead({ push: true }),
  'kettlebell-press': overhead({ gear: 'kettlebell', one: true }),
  'band-shoulder-press': overhead({ gear: 'band' }),
  'pike-push-up': pikePushUp,
  'landmine-press': landminePress,
  'seated-lateral-raise': lateralRaise({ seated: true }),
  'band-lateral-raise': lateralRaise({ gear: 'band' }),
  'plate-front-raise': frontRaise({ gear: 'plate', grip: 0.17 }),
  'smith-upright-row': uprightRow({ gear: 'smith' }),
  'incline-rear-fly': inclineRearFly,
  'incline-y-raise': yRaise,
  'cable-external-rotation': rotation({}),
  'cable-internal-rotation': rotation({ out: false }),
  'band-external-rotation': rotation({ gear: 'band' }),

  'close-grip-barbell-curl': curl({ gear: 'barbell', x: 0.13 }),
  'high-cable-curl': highCurl,
  'kettlebell-curl': curl({ gear: 'kettlebell' }),
  'plate-curl': curl({ gear: 'plate', hold: hammer, x: 0.17 }),
  'incline-hammer-curl': curl({ seat: 'incline', hold: hammer, bend: [6, 134] }),
  'seated-hammer-curl': curl({ seat: 'bench', hold: hammer }),
  'ez-reverse-curl': curl({ gear: 'ez', hold: over, x: 0.19, bend: [12, 134] }),
  'cable-reverse-curl': curl({ gear: 'cable', hold: over, x: 0.19, bend: [12, 134] }),
  'band-pushdown': pushdown({ gear: 'band', hold: hammer }),
  'assisted-dip': assistedDip,
  'kettlebell-overhead-extension': kettlebellExtension,
  'wrist-curl': wristCurl({}),
  'reverse-wrist-curl': wristCurl({ hold: over }),
  'dumbbell-wrist-curl': wristCurl({ gear: 'dumbbell' }),
  'behind-back-wrist-curl': behindBackCurl,
  'dead-hang': deadHang,
  'farmers-walk': gait({ far: 0.24, lift: 0.1, stay: 0.58, bounce: 0.012, lean: 2, lasts: 1050, hands: LUNGE_ARMS.dumbbell.hands, things: (p, pose) => G.dumbbells(p, pose) }),

  'zercher-squat': squat({ load: 'zercher', lean: [4, 28], low: [0, 0.48, -0.23] }),
  'kettlebell-front-squat': squat({ load: 'rack', wide: 0.2, out: 0.45, lean: [2, 22], low: [0, 0.46, -0.21] }),
  'landmine-squat': squat({ load: 'landmine', wide: 0.21, out: 0.45, lean: [8, 26], low: [0, 0.48, -0.24], view: [52, 10] }),
  'belt-squat': squat({ load: 'belt', wide: 0.24, out: 0.5, lean: [3, 20], low: [0, 0.5, -0.2], view: [46, 8] }),
  'heel-elevated-squat': squat({ load: 'goblet', wide: 0.12, out: 0.2, lean: [1, 12], low: [0, 0.43, -0.13], heels: 0.05 }),
  'sissy-squat': sissySquat,
  'pistol-squat': pistolSquat,
  'jump-squat': jumpSquat,
  'box-jump': boxJump,
  'cossack-squat': cossackSquat,
  'curtsy-lunge': curtsyLunge,
  'bodyweight-lunge': lunge({ gear: 'none' }),
  'jump-lunge': jumpLunge,
  'split-squat': splitSquat({ gear: 'dumbbell', bench: false }),
  'dumbbell-bulgarian-split-squat': splitSquat({ gear: 'dumbbell' }),
  'smith-lunge': splitSquat({ gear: 'smith', bench: false }),
  'bodyweight-step-up': stepUp({ gear: 'none' }),
  'high-leg-press': legPress({ high: 0.09 }),
  'wide-leg-press': legPress({ wide: 0.27 }),
  'single-leg-press': legPress({ one: true, wide: 0.1 }),
  'single-leg-extension': kneeMachine({ from: -8, to: 80, one: true }),
  'reverse-nordic': kneelTip({ to: -46, back: true }),
  'wall-sit': wallSit,

  'stiff-leg-deadlift': hinge({ floor: false, grip: 0.27, low: { hips: [0, 0.9, -0.25], lean: 86 } }),
  'dumbbell-romanian-deadlift': hinge({ gear: 'dumbbell', floor: false, grip: 0.2 }),
  'smith-romanian-deadlift': hinge({ gear: 'smith', floor: false, grip: 0.27 }),
  'single-leg-deadlift': singleLegDeadlift,
  'kettlebell-deadlift': hinge({ gear: 'kettlebell', grip: 0.045, wide: 0.22, out: 0.35, low: { hips: [0, 0.68, -0.34], lean: 58 } }),
  'nordic-curl': kneelTip({ to: 58 }),
  'cable-pull-through': pullThrough,
  'reverse-hyper': reverseHyper,
  'barbell-glute-bridge': thrust({ load: true }),
  'smith-hip-thrust': thrust({ bench: true, gear: 'smith' }),
  'single-leg-hip-thrust': thrust({ bench: true, gear: 'none', one: true }),
  'single-leg-glute-bridge': thrust({ one: true }),
  'frog-pump': thrust({ frog: true }),
  'glute-bridge-hold': bridgeHold,
  'donkey-kick': quadruped('kick'),
  'fire-hydrant': quadruped('hydrant'),
  'side-leg-raise': sideLegRaise,
  'cable-hip-abduction': cableAbduction,
  'leg-press-calf-raise': legPress({ calf: true, wide: 0.12, high: -0.06 }),
  'single-leg-calf-raise': calfRaise({ gear: 'none', one: true }),
  'dumbbell-calf-raise': calfRaise({ gear: 'dumbbell' }),
  'smith-calf-raise': calfRaise({ gear: 'smith' }),
  'tibialis-raise': tibialisRaise,

  'sit-up': sitUp,
  'weighted-crunch': plateCrunch,
  'v-up': vUp({}),
  'toe-touch-crunch': vUp({ legs: 88, arms: false }),
  'bicycle-crunch': bicycle,
  'russian-twist': russianTwist,
  'cable-woodchop': woodchop({}),
  'low-cable-woodchop': woodchop({ down: false }),
  'landmine-twist': landmineTwist,
  'pallof-press': pallof,
  'cable-side-bend': cableSideBend,
  'machine-crunch': machineCrunch,
  'hanging-knee-raise': hangingKnees({}),
  'captains-chair': hangingKnees({ chair: true }),
  'toes-to-bar': hangingKnees({ bar: true }),
  'ab-wheel-rollout': wheelRollout,
  'dead-bug': deadBug,
  'mountain-climber': climber,
  'flutter-kick': flutter,
  plank: forearmPlank,
  'high-plank': still({ ...plank({}), body: () => plank({}).body(0), hands: (t, T) => plank({}).hands(0, T) }),
  'side-plank': sidePlank,
  'hollow-hold': hollowHold,
  'l-sit': lSit,

  burpee,
  'jumping-jack': jumpingJack,
  'high-knees': gait({ far: 0.02, lift: 0.46, stay: 0.34, bounce: 0.03, lean: 2, arms: 36, lasts: 640 }),
  'power-clean': barbellLift({}),
  'hang-clean': barbellLift({ from: 'hang' }),
  'power-snatch': barbellLift({ grip: 0.46, to: 'snatch' }),
  'clean-and-press': barbellLift({ to: 'press' }),
  'kettlebell-clean': oneArmLift({ to: 'rack' }),
  'kettlebell-snatch': oneArmLift({}),
  'dumbbell-snatch': oneArmLift({ gear: 'dumbbell' }),
  'barbell-thruster': thruster({}),
  'dumbbell-thruster': thruster({ gear: 'dumbbell' }),
  'wall-ball': thruster({ gear: 'ball' }),
  'ball-slam': ballSlam,

  'battle-ropes': battleRopes,
  treadmill: gait({ things: mill }),
  'exercise-bike': cycling({}),
  'air-bike': cycling({ hips: [0, 0.94, -0.2], lean: 14, grip: [0.24, 1.18, 0.36], air: true }),
  'rowing-machine': rowing,
  elliptical,
  'stair-climber': stairs,
  'ski-erg': skiErg,
  'jump-rope': skipping,
  'sled-push': sled,
};

// ---------- Standing still ----------

const beat = (t, n = 1) => (1 - Math.cos(t * n * Math.PI * 2)) / 2;
export const POSES = {
  /** Shows the front, turns around, shows the back, and turns back again. */
  stand: {
    view: [0, 4], lasts: 11_000,
    turns: phase => phase < 0.36 ? 0 : phase < 0.5 ? 180 * ease((phase - 0.36) / 0.14) : phase < 0.86 ? 180 : 180 + 180 * ease((phase - 0.86) / 0.14),
    body: t => ({ hips: [0, TALL, 0], pelvis: { lean: 0 }, chest: { lean: -1 - 1.2 * beat(t, 3) }, shrug: 0.004 * beat(t, 3) }),
    feet: standing(0.16, 0.28),
    hands: (t, T) => sides(s => ({ at: add(hang(T, s, s * 0.35, 0.05), [0, 0.05, 0]), thumb: [-s * 0.5, 0, 1], elbow: [s * 0.5, 0, -1], open: true })),
    things: () => [],
  },
  /** Both arms up, biceps out, with a little squeeze. */
  flex: {
    view: [14, 6], lasts: 3400,
    body: t => ({ hips: [0, TALL - 0.02 - 0.012 * beat(t, 2), 0], pelvis: { lean: -2, turn: 6 * sin(t * 360) }, chest: { lean: -6 - 2 * beat(t, 2), side: 3 * sin(t * 360) }, head: { lean: 4, turn: 14 * sin(t * 360) } }),
    feet: () => sides(s => ({ at: [s * 0.2, ANKLE, 0], toe: [s * 0.35, 0, 1], knee: [s * 0.35, 0, 1] })),
    hands: (t, T) => { const k = beat(t, 2); return sides(s => ({ at: T.chest(s * mix(0.4, 0.36, k), mix(0.24, 0.27, k), 0.05), thumb: T.chestWay([-s * 0.35, 0, 1]), elbow: T.chestWay([s, 0.12, 0]) })); },
    things: () => [],
  },
};

/** The body and the equipment at one moment of a rep. `breath`: 1 with full lungs. */
export function frameAt(motion, t, skeleton, phase = 0, breath = 0) {
  const body = motion.body(t), T = skeleton.torso(body), pose = { ...body, hands: motion.hands(t, T, phase), feet: motion.feet(t, T) };
  if (breath) pose.shrug = (pose.shrug ?? 0) + breath * 0.006;
  const solved = skeleton.solve(pose);
  return { ...solved, pose, things: motion.things(solved.points, pose, t, T) };
}

/** A camera that keeps the whole movement in a picture `shape` times as wide as it's high. */
export function fit(motion, skeleton, shape) {
  const [turn, tilt] = motion.view, camera = { turn, tilt, at: [0, 0.9, 0], distance: 7, zoom: 1 };
  const points = [];
  for (const t of [0, 0.5, 1]) {
    const { points: p, things } = frameAt(motion, t, skeleton);
    for (const name of ['top', 'heelL', 'heelR', 'toeL', 'toeR', 'elbowL', 'elbowR', 'gripL', 'gripR', 'kneeL', 'kneeR', 'seat', 'upperBack', 'breast']) if (p[name]) for (const d of [-0.05, 0.05]) points.push(add(p[name], [d, d, d]));
    for (const { model: m, shape: kind, size, frame } of things) {
      // Tall posts may run out of the picture, so the person stays large.
      if (frame) continue;
      const half = kind === 'pad' ? size.map(v => v / 2) : [1, 1, 1];
      for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) points.push([0, 1, 2].map(i => m[i] * x * half[0] + m[4 + i] * y * half[1] + m[8 + i] * z * half[2] + m[12 + i]));
    }
  }
  for (let round = 0; round < 4; round++) {
    const view = look(camera, shape), seen = points.map(p => { const w = [0, 1, 2, 3].map(r => view[r] * p[0] + view[4 + r] * p[1] + view[8 + r] * p[2] + view[12 + r]); return [w[0] / w[3], w[1] / w[3]]; });
    const xs = seen.map(p => p[0]), ys = seen.map(p => p[1]), [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const a = turn * Math.PI / 180, b = tilt * Math.PI / 180, right = [Math.cos(a), 0, -Math.sin(a)], up = [-Math.sin(a) * Math.sin(b), Math.cos(b), -Math.cos(a) * Math.sin(b)];
    camera.at = add(add(camera.at, right, (x0 + x1) / 2 * shape / camera.zoom), up, (y0 + y1) / 2 / camera.zoom);
    camera.zoom *= 1.92 / Math.max(x1 - x0, y1 - y0);
  }
  return camera;
}
