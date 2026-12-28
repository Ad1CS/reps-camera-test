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

function press({ incline = 0, gear = 'barbell', grip = 0.38, neutral = false, one = false, touch = -0.13, view = [48, 16] }) {
  const lean = 90 - incline, seat = [0, incline < 0 ? 0.52 : 0.42, 0.1], free = gear === 'dumbbell';
  return {
    view,
    body: () => ({ ...leaning(seat, lean), head: { lean: -lean + 12 } }),
    feet: incline < 0 ? () => sides(s => ({ at: [s * 0.12, 0.42, 0.66], toe: [s * 0.1, 0.1, 1], up: [0, 1, 0], knee: [s * 0.1, 1, 0.3] })) : onFloor(0.25, 0.5),
    hands: (t, T) => sides(s => {
      if (one && s < 0) return resting(T, s);
      const top = reachTo(T, s, s * (free ? 0.19 : grip), [0, 1, 0]), low = free ? T.chest(s * 0.4, touch + 0.02, 0.1) : T.chest(s * grip, touch, 0.142);
      return { at: lerp(top, low, t), thumb: neutral ? T.chestWay([0, 1, 0]) : over(s), elbow: T.chestWay([s, grip < 0.3 || neutral ? -1.4 : -0.6, -0.7]) };
    }),
    things: (p, pose) => [
      ...(incline ? G.chair(seat, lean, { seat: incline < 0 ? 0.42 : 0.34, back: 0.82 }) : G.flatBench(-0.86, 0.3)),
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

function fly({ gear = 'cable', from = [4, -6], to = [104, -34], lean = 14 }) {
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
      const at = [s * 1.12, 2.0, -0.3];
      return [...G.cable(g, at), ...G.pulley(at), ...G.handle(g, pose.hands[side].thumb)];
    }),
  };
}

/** A straight body between the feet and the shoulders, face down. `rise`: height of the ankles. */
function plank({ wide = 0.27, rise = 0.17, low = 0.21, high = 0.555, tuck = 1, bench = false }) {
  const back = -1.2, line = t => Math.asin((mix(high, low, t) - rise) / 1.31) * 180 / Math.PI;
  return {
    view: [62, 12],
    body: t => { const a = line(t); return { hips: [0, rise + 0.86 * sin(a), back + 0.86 * cos(a)], pelvis: { lean: 90 - a }, head: { lean: 72 - a } }; },
    feet: () => sides(s => ({ at: [s * 0.08, rise, back], toe: [0, -1, 0.1], up: [0, 0.1, 1], knee: [s * 0.05, -1, 0.1], bend: 62 })),
    hands: (t, T) => { const z = back + 1.31 * cos(line(0)) - 0.03; return sides(s => ({ at: [s * wide, 0.022, z], thumb: over(s), hand: [s * 0.1, 0, 1], elbow: [s * 0.9 * tuck, 0.3, -1], open: true })); },
    things: () => bench ? [...G.pad([0, rise - 0.175, back + 0.02], [0.75, 0.3, 0.07]), ...G.legs([-0.3, rise - 0.2, back], [0.3, rise - 0.2, back])] : [],
  };
}

function dip({ lean = [10, 30], bars = true }) {
  return {
    view: [38, 8],
    body: t => { const l = mix(...lean, t), y = 1.12 + mix(0.585, 0.29, t); return { hips: [0, y - 0.451 * cos(l), -0.451 * sin(l) + 0.03 + 0.06 * t], pelvis: { lean: l }, head: { lean: l * 0.4 } }; },
    feet: (t, T) => sides(s => { const h = T.hips(s * 0.108, 0, 0); return { at: [s * 0.09, h[1] - 0.62, h[2] - 0.4], toe: [0, -0.8, 0.3], up: [0, 0.3, 0.8], knee: [s * 0.1, 0, 1] }; }),
    hands: () => sides(s => ({ at: [s * 0.29, 1.12, 0], thumb: forward(), elbow: [s * 0.35, 0, -1] })),
    things: () => bars ? [1, -1].flatMap(s => [...G.rod([s * 0.29, 1.12, -0.42], [s * 0.29, 1.12, 0.3], 0.019), ...G.rod([s * 0.29, 0, -0.42], [s * 0.29, 1.12, -0.42], 0.024), ...G.rod([s * 0.29, 0.02, -0.7], [s * 0.29, 0.02, 0.1], 0.024)]) : [],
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

function pulldown({ grip = 0.43, hold = over, low = 0.06 }) {
  return {
    view: [146, 10],
    body: t => ({ hips: [0, 0.585, 0], pelvis: { lean: -4 }, chest: { lean: mix(-6, -17, t) }, head: { lean: mix(-14, -8, t) } }),
    feet: onFloor(0.17, 0.4),
    hands: (t, T) => sides(s => ({ at: lerp(reachTo(T, s, s * grip, [0, 1, 0.16]), T.chest(s * grip, low, 0.17), t), thumb: hold(s), elbow: [s * (grip > 0.3 ? 1 : 0.5), -0.8, grip > 0.3 ? 0 : 0.4] })),
    things: (p, pose) => {
      const middle = lerp(p.gripL, p.gripR, 0.5), top = [0, 2.18, 0.22];
      return [...G.pad([0, 0.45, 0.06], [0.32, 0.4, 0.07]), ...G.legs([0, 0.42, 0.06]), ...G.rod([-0.26, 0.735, 0.26], [0.26, 0.735, 0.26], 0.055, { fill: 'pad' }), ...G.rod([0, 0.735, 0.26], [0, 0.735, 0.62], 0.022), ...G.rod([0, 0, 0.64], [0, 2.22, 0.64], 0.035), ...G.rod([0, 2.22, 0.66], [0, 2.22, 0.18], 0.025), ...G.disc(top, [1, 0, 0], 0.05, 0.03),
        ...(hold === backward ? [...G.handle(p.gripL, [0, 0, 1]), ...G.handle(p.gripR, [0, 0, 1]), ...G.cable(add(middle, [0, 0.09, 0]), top), ...G.rod(p.gripL, add(middle, [0, 0.09, 0]), 0.012), ...G.rod(p.gripR, add(middle, [0, 0.09, 0]), 0.012)] : [...G.straightBar(p, grip + 0.12), ...G.cable(middle, top)])];
    },
  };
}

function pullup({ grip = 0.36, hold = over, help = false }) {
  const bar = 2.24;
  return {
    view: [150, 4],
    body: t => { const far = Math.sqrt(ARM ** 2 - (grip - 0.203) ** 2), l = mix(-2, -10, t); return { hips: [0, bar - mix(far, 0.2, t) - 0.451 * cos(l), mix(0, 0.02, t) + 0.451 * sin(l) - 0.026 - 0.1 * t], pelvis: { lean: l }, head: { lean: mix(-8, -16, t) } }; },
    feet: (t, T) => sides(s => { const h = T.hips(s * 0.108, 0, 0); return help ? { at: [s * 0.1, h[1] - 0.44, h[2] - 0.42], toe: [0, -0.7, -0.6], up: [0, 0.6, -0.7], knee: [0, -0.2, 1] } : { at: [s * 0.05, h[1] - 0.63 , h[2] - 0.4], toe: [0, -0.85, 0], up: [0, 0, 0.8], knee: [s * 0.15, 0, 1] }; }),
    hands: () => sides(s => ({ at: [s * grip, bar, 0], thumb: hold(s), elbow: [s, -0.5, grip > 0.25 ? -0.1 : 0.4] })),
    things: (p, pose) => {
      const y = p.kneeL[1] - 0.095, z = p.kneeL[2] - 0.1;
      return [...(hold === backward ? [1, -1].flatMap(s => G.rod([s * grip, bar, -0.16], [s * grip, bar, 0.3], 0.017)).concat(G.rod([-0.62, bar, 0.3], [0.62, bar, 0.3], 0.019)) : G.rod([-0.72, bar, 0], [0.72, bar, 0], 0.017)), ...[1, -1].flatMap(s => G.rod([s * (hold === backward ? 0.62 : 0.72), 0, hold === backward ? 0.3 : 0], [s * (hold === backward ? 0.62 : 0.72), bar + 0.04, hold === backward ? 0.3 : 0], 0.03)),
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
function bentRow({ gear = 'barbell', hold = over, grip = 0.32, view = [58, 10] }) {
  return {
    view,
    body: bent(62),
    feet: standing(0.15, 0.2),
    hands: (t, T) => sides(s => ({ at: lerp(hang(T, s, s * grip, 0.17), T.chest(s * grip, -0.3, 0.155), t), thumb: hold(s), elbow: [s * (hold === under ? 0.3 : 0.7), 1, -0.7] })),
    things: p => gear === 'smith' ? G.smith(p) : G.barbell(p),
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
function hinge({ gear = 'barbell', grip = 0.3, floor = true, low, view = [62, 8], hold = over }) {
  const down = low ?? (floor ? { hips: [0, 0.6, -0.33], lean: 60 } : { hips: [0, 0.87, -0.3], lean: 74 });
  return {
    view,
    body: t => {
      const d = floor ? 1 - t : t;
      return { hips: lerp([0, TALL, 0], down.hips, d), pelvis: { lean: mix(0, down.lean - 6, d) }, chest: { lean: mix(0, down.lean, d) }, head: { lean: mix(0, down.lean - 30, d) } };
    },
    feet: standing(0.14, 0.2),
    hands: (t, T) => { const d = floor ? 1 - t : t; return sides(s => ({ at: hang(T, s, s * grip, mix(gear === 'dumbbell' ? 0.13 : 0.145, floor ? 0.09 : 0.11, d)), thumb: hold(s), elbow: [s * 0.6, 0, -1] })); },
    things: (p, pose) => gear === 'dumbbell' ? G.dumbbells(p, pose) : gear === 'smith' ? G.smith(p) : G.barbell(p),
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
    things: (p, pose) => gear === 'dumbbell' ? G.dumbbells(p, pose) : gear === 'smith' ? G.smith(p) : gear === 'cable' ? [...G.straightBar(p, 0.3), ...G.cable(lerp(p.gripL, p.gripR, 0.5), [0, 0.1, 0.5]), ...G.pulley([0, 0.1, 0.5], { top: 1.3 })] : G.barbell(p),
  };
}

// ---------- Shoulders ----------

const shoulderSeat = [0, 0.46, -0.12];
function overhead({ gear = 'barbell', grip = 0.3, seated = false, one = false, twist = false }) {
  const free = gear === 'dumbbell';
  return {
    view: [30, 8],
    body: t => seated ? { ...leaning(shoulderSeat, 6), head: { lean: 0 } } : { ...upright, chest: { lean: mix(-3, -5, t) }, head: { lean: gear === 'barbell' ? -8 * sin(180 * t) : 0 } },
    feet: seated ? onFloor(0.22, 0.4) : standing(0.15, 0.2),
    hands: (t, T) => sides(s => {
      if (one && s < 0) return resting(T, s);
      const S = T.chest(s * 0.203, 0, 0), top = reachTo(T, s, s * (free ? 0.17 : grip), [0, 1, 0.02]);
      const low = twist ? T.chest(s * 0.13, 0.0, 0.24) : free ? T.chest(s * 0.4, 0.08, 0.02) : gear === 'machine' ? T.chest(s * 0.37, 0.05, 0.06) : T.chest(s * grip, 0.0, 0.165);
      const at = lerp(low, top, t);
      // The bar goes up in front of the face and only then back over the head.
      if (gear === 'barbell') at[2] = mix(low[2], top[2], clamp((t - 0.45) / 0.55) ** 1.3);
      const turn = twist ? clamp(t / 0.6) * 180 : 180;
      return { at, thumb: twist ? [s * cos(turn), 0, -sin(turn)] : over(s), elbow: twist ? [s * mix(0.2, 1, clamp(t * 2)), -1, mix(1, 0, clamp(t * 2))] : [s, -0.8, gear === 'barbell' ? 0.35 : 0] };
    }),
    things: (p, pose) => [
      ...(seated ? G.chair(shoulderSeat, 6, { back: 0.8 }) : []),
      ...(free ? G.dumbbells(p, pose) : gear === 'barbell' ? G.barbell(p, seated ? HALF : {}) : ['L', 'R'].flatMap((side, i) => { const s = i ? -1 : 1, g = p['grip' + side], back = [s * 0.46, 1.32, -0.62]; return [...G.rod([g[0] - s * 0.08, g[1], g[2]], [s * 0.46, g[1], g[2]], 0.017), ...G.rod([s * 0.46, g[1], g[2]], back, 0.024), ...G.disc(back, [1, 0, 0], 0.05, 0.06), ...(i ? [] : [...G.rod([-0.46, 1.32, -0.62], [0.46, 1.32, -0.62], 0.024), ...G.rod([0, 0, -0.62], [0, 1.6, -0.62], 0.035)])]; })),
    ],
  };
}

function lateralRaise({ gear = 'dumbbell' }) {
  const one = gear === 'cable';
  return {
    view: [14, 6],
    body: () => ({ ...upright, chest: { lean: 5 } }),
    feet: standing(0.12, 0.2),
    hands: (t, T) => sides(s => {
      if (one && s < 0) return resting(T, s);
      const a = mix(one ? -6 : 9, 86, t), S = T.chest(s * 0.203, 0, 0);
      return { at: add(S, norm([s * sin(a), -cos(a), 0.2]), 0.58), thumb: forward(), elbow: [0, 0.25, -1] };
    }),
    things: (p, pose) => one ? [...G.cable(p.gripL, [-0.62, 0.12, 0.18]), ...G.handle(p.gripL, forward()), ...G.pulley([-0.62, 0.12, 0.18], { top: 1.5 })] : G.dumbbells(p, pose),
  };
}
function frontRaise({ gear, grip = 0.2, one = false }) {
  return {
    view: [58, 6],
    body: t => ({ ...upright, chest: { lean: mix(2, -3, t) } }),
    feet: standing(0.13, 0.2),
    hands: (t, T) => sides(s => { const a = mix(13, 90, one && s < 0 ? 0 : t); return { at: reachTo(T, s, s * grip, [0, -cos(a), sin(a)], 0.985), thumb: over(s), elbow: [s, 0.4, -0.5] }; }),
    things: (p, pose) => gear === 'dumbbell' ? G.dumbbells(p, pose) : gear === 'cable' ? [...G.straightBar(p, 0.22), ...G.cable(lerp(p.gripL, p.gripR, 0.5), [0, 0.1, -0.62]), ...G.pulley([0, 0.1, -0.62], { top: 1.4 })] : G.barbell(p, HALF),
  };
}
function uprightRow({ gear }) {
  const free = gear === 'dumbbell', grip = free ? 0.17 : 0.19;
  return {
    view: [22, 6],
    body: () => upright,
    feet: standing(0.13, 0.2),
    hands: (t, T) => sides(s => ({ at: lerp(hang(T, s, s * grip, 0.15), T.chest(s * grip, -0.07, 0.17), t), thumb: over(s), elbow: [s, 0.75, 0.1] })),
    things: (p, pose) => free ? G.dumbbells(p, pose) : gear === 'cable' ? [...G.straightBar(p, 0.28), ...G.cable(lerp(p.gripL, p.gripR, 0.5), [0, 0.1, 0.42]), ...G.pulley([0, 0.1, 0.42], { top: 1.1 })] : G.barbell(p, HALF),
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

function squat({ load = 'back', wide = 0.17, out = 0.35, low = [0, 0.475, -0.27], lean = [4, 37], z = 0, view = [38, 8], box = false, gear = 'barbell' }) {
  return {
    view,
    body: t => ({ hips: lerp([0, TALL - wide * wide * 0.6, z ? -0.02 : 0], low, t), pelvis: { lean: mix(lean[0], lean[1] + 4, t) }, chest: { lean: mix(lean[0], lean[1], t) }, head: { lean: mix(0, lean[1] * 0.3, t) } }),
    feet: standing(wide, out, z),
    hands: (t, T) => sides(s => {
      if (load === 'back') return onBack(T, s);
      if (load === 'front') return { at: T.chest(s * 0.24, 0.035, 0.15), thumb: over(s), elbow: T.chestWay([s * 0.25, -0.35, 1]), hand: T.chestWay([0, 0.7, -0.7]) };
      if (load === 'sides') return { at: hang(T, s, s * 0.31, T.chest(0, 0, 0)[2] + 0.02), thumb: forward(), elbow: [s * 0.5, 0, -1] };
      if (load === 'goblet') return { at: T.chest(s * 0.05, -0.1, 0.24), thumb: T.chestWay([-s, 0.2, 0]), hand: T.chestWay([0, 1, 0.1]), elbow: T.chestWay([s * 0.4, -1, 0]) };
      if (load === 'between') return { at: hang(T, s, s * 0.045, T.chest(0, 0, 0)[2] + 0.05), thumb: over(s), elbow: [s, 0, -0.6] };
      if (load === 'overhead') return { at: reachTo(T, s, s * 0.5, [0, 1, -0.06]), thumb: over(s), elbow: [s, -0.2, -0.4] };
      return { at: lerp(add(hang(T, s, s * 0.24, 0.06), [0, 0.05, 0]), reachTo(T, s, s * 0.17, [0, -0.02, 1], 0.93), clamp(t * 1.6)), thumb: lerp([0, 0, 1], [-s * 0.2, 1, 0], clamp(t * 1.6)), elbow: [s, -0.4, -0.5], open: true };
    }),
    things: (p, pose, t, T) => [
      ...(gear === 'smith' ? G.smith(p) : load === 'sides' ? G.dumbbells(p, pose) : load === 'goblet' ? G.dumbbell(add(lerp(p.gripL, p.gripR, 0.5), T.chestWay([0, -1, 0]), 0.055), T.chestWay([0, 1, 0]), 1.15) : load === 'between' ? G.dumbbell(add(lerp(p.gripL, p.gripR, 0.5), [0, -1, 0], 0.06), [0, 1, 0], 1.15) : load === 'none' ? [] : G.barbell(p, load === 'overhead' ? HALF : {})),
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
function legPress({ wide = 0.17 }) {
  const rail = [0, sin(45), cos(45)], hips = [0, 0.47, -0.1];
  return {
    view: [66, 10],
    body: () => ({ hips, pelvis: { lean: -40 }, chest: { lean: -46 }, head: { lean: -30 } }),
    feet: t => sides(s => ({ at: add([s * wide, hips[1] + 0.06, hips[2]], rail, mix(0.83, 0.5, t)), toe: [s * 0.12, 0.7, -0.7], up: [0, -0.7, -0.7], knee: [s * mix(0.2, 0.5, t), 1, -0.6] })),
    hands: (t, T) => sides(s => ({ at: T.hips(s * 0.27, 0.02, 0.05), thumb: [0, 0.3, 1], elbow: [s, 0, -0.7] })),
    things: (p, pose, t) => { const m = add(lerp(p.ankleL, p.ankleR, 0.5), rail, 0.1), plate = add(m, [0, 0.7, -0.7], 0.07); return [...G.pad([0, 0.335, 0.0], [0.42, 0.34, 0.08], [0, 0.96, -0.28], [0, 0.28, 0.96]), ...G.pad([0, 0.66, -0.47], [0.42, 0.86, 0.08], [0, 0.69, 0.72], [0, 0.72, -0.69]), ...G.pad(plate, [0.66, 0.5, 0.045], rail, [0, 0.7, -0.7]), ...[1, -1].flatMap(s => [...G.rod([s * 0.36, 0.2, 0.05], [s * 0.36, 1.35, 1.2], 0.024, { frame: true }), ...G.disc(add(plate, [s * 0.44, -0.02, 0.07]), [1, 0, 0], 0.2, 0.09, { rings: [0.2, 0.8, 0], fill: 'plate' }), ...G.rod([s * 0.36, 0.03, 1.2], [s * 0.36, 1.35, 1.2], 0.024, { frame: true }), ...G.rod([s * 0.36, 0.03, -0.75], [s * 0.36, 0.03, 1.2], 0.024, { frame: true }), ...G.handle(p[s > 0 ? 'gripL' : 'gripR'], [0, 0.3, 1])]), ...G.rod([-0.36, 0.03, 1.2], [0.36, 0.03, 1.2], 0.024, { frame: true }), ...G.rod([0, 0.03, -0.72], [0, 0.6, -0.55], 0.028)]; },
  };
}
const legSeat = [0, 0.56, -0.12];
/** Sitting on a machine that turns around the knees. `from`, `to`: degrees of the shins, 0 is straight down. */
function kneeMachine({ from, to, thighPad = false }) {
  return {
    view: [52, 10],
    body: () => leaning(legSeat, 14),
    feet: (t, T) => sides(s => { const a = mix(from, to, t), h = T.hips(s * 0.108, 0, 0), knee = add(h, [s * 0.02, 0.0, 0.42]), at = add(knee, [0, -cos(a), sin(a)], 0.444); return { at, toe: [s * 0.1, sin(a) * 0.98, cos(a) + 0.12], up: [0, cos(a), -sin(a)], knee: [0, 1, 0.8] }; }),
    hands: (t, T) => sides(s => ({ at: T.hips(s * 0.25, -0.04, 0.1), thumb: forward(), elbow: [s * 0.6, 0, -1] })),
    things: (p, pose, t) => { const k = lerp(p.kneeL, p.kneeR, 0.5), a = lerp(p.ankleL, p.ankleR, 0.5), way = norm(sub(a, k)), out = [0, way[2], -way[1]], low = add(a, way, -0.05), side = thighPad ? -1 : 1; return [...G.chair(legSeat, 14, { back: 0.82, seat: 0.42 }), ...G.rod(add(low, [-0.2, 0, 0].map((v, i) => v + out[i] * -0.1 * -side)), add(low, [0.2, 0, 0].map((v, i) => v + out[i] * 0.1 * side)), 0.05, { fill: 'pad' }), ...G.rod([0.3, k[1], k[2]], add(add(low, out, 0.1 * side), [0.3, 0, 0]), 0.024), ...G.rod(add(add(low, out, 0.1 * side), [0.3, 0, 0]), add(add(low, out, 0.1 * side), [0.18, 0, 0]), 0.02), ...G.disc([0.3, k[1], k[2]], [1, 0, 0], 0.06, 0.06), ...G.rod([0.3, k[1], k[2]], [0.18, 0.5, 0.0], 0.024), ...G.handle(p.gripL, forward()), ...G.handle(p.gripR, forward()), ...(thighPad ? [...G.rod([-0.24, k[1] + 0.13, k[2] - 0.07], [0.24, k[1] + 0.13, k[2] - 0.07], 0.05, { fill: 'pad' })] : [])]; },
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
const splitSquat = {
  view: [60, 6],
  body: t => ({ hips: [0, mix(0.86, 0.55, t), mix(0.06, -0.02, t)], pelvis: { lean: mix(4, 14, t) }, chest: { lean: mix(6, 18, t) }, head: { lean: 2 } }),
  feet: () => ({ L: { at: [0.11, ANKLE, 0.28], toe: [0.1, 0, 1], knee: [0.08, 0, 1] }, R: { at: [-0.11, 0.53, -0.66], toe: [0, -0.5, -0.9], up: [0, -0.9, 0.5], knee: [-0.05, -0.8, 0.8] } }),
  hands: LUNGE_ARMS.barbell.hands,
  things: p => [...G.barbell(p, HALF), ...G.pad([0, 0.425, -0.74], [0.8, 0.28, 0.07]), ...G.legs([-0.3, 0.39, -0.74], [0.3, 0.39, -0.74])],
};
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

function thrust({ bench = false }) {
  const S = [0, bench ? 0.545 : 0.125, -0.42], low = bench ? 0.27 : 0.125, high = bench ? 0.55 : 0.37;
  const line = t => Math.asin((mix(low, high, t) - S[1]) / 0.452) * 180 / Math.PI;
  return {
    view: [70, 10],
    body: t => { const a = line(t); return { hips: [0, S[1] + 0.452 * sin(a), S[2] + 0.452 * cos(a)], pelvis: { lean: -90 - a }, chest: { lean: -90 - a * (bench ? 1 : 0.92) }, head: { lean: bench ? mix(-40, -72, t) : -88 } }; },
    feet: () => sides(s => ({ at: [s * 0.15, ANKLE, bench ? 0.45 : 0.4], toe: [s * 0.2, 0, 1], knee: [s * 0.25, 1, 0.2] })),
    hands: (t, T) => sides(s => bench ? { at: T.hips(s * 0.36, 0.05, 0.155), thumb: over(s), elbow: [s, -0.2, -0.6] } : { at: [s * 0.3, 0.03, 0.05], thumb: [-s, 0, 0], hand: [s * 0.1, 0, 1], elbow: [s, 0, -0.5], open: true }),
    things: p => bench ? [...G.barbell(p), ...G.pad([0, 0.385, -0.5], [0.95, 0.3, 0.07]), ...G.legs([-0.36, 0.35, -0.5], [0.36, 0.35, -0.5]), ...G.rod(lerp(p.gripL, p.gripR, 0.28), lerp(p.gripL, p.gripR, 0.72), 0.042, { fill: 'pad' })] : [],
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
function calfRaise({ gear = 'machine' }) {
  const step = 0.14, donkey = gear === 'donkey', foot = t => onToes([0, step + 0.028, 0.12], mix(...HEEL, t));
  const hold = { machine: (t, T) => sides(s => ({ at: T.chest(s * 0.3, 0.02, 0.2), thumb: [0, -0.2, -1], elbow: [s * 0.6, -1, 0] })), barbell: (t, T) => sides(s => onBack(T, s)), donkey: () => sides(s => ({ at: [s * 0.16, 0.98, 0.62], thumb: over(s), elbow: [s, -0.4, 0] })) }[gear];
  return {
    view: [70, 6], quick: true,
    body: t => { const y = foot(t).at[1] + 0.85, z = foot(t).at[2]; return donkey ? { hips: [0, y - 0.01, z - 0.06], pelvis: { lean: 74 }, chest: { lean: 78 }, head: { lean: 62 } } : { hips: [0, y, z], pelvis: { lean: 2 } }; },
    feet: t => sides(s => ({ ...foot(t), at: add(foot(t).at, [s * 0.1, 0, 0]), knee: [s * 0.05, 0, 1] })),
    hands: hold,
    things: (p, pose, t, T) => [...G.pad([0, step / 2, 0.2], [0.6, 0.26, step]), ...(gear === 'barbell' ? G.barbell(p, HALF) : donkey ? [...G.rod([-0.4, 0.98, 0.62], [0.4, 0.98, 0.62], 0.02), ...[1, -1].flatMap(s => G.rod([s * 0.4, 0, 0.62], [s * 0.4, 0.98, 0.62], 0.024))] : [1, -1].flatMap(s => { const c = T.chest(s * 0.17, 0.115, 0.02), post = [s * 0.17, 0, 0.72]; return [...G.pad(c, [0.13, 0.26, 0.08]), ...G.rod(add(c, [0, 0.03, 0.1]), [post[0], c[1] + 0.03, post[2]], 0.024), ...G.rod(T.chest(s * 0.3, 0.02, 0.12), T.chest(s * 0.3, 0.02, 0.28), 0.016), ...G.rod(T.chest(s * 0.3, 0.02, 0.28), add(c, [0, 0.03, 0.26]), 0.014), ...G.rod(post, [post[0], 1.85, post[2]], 0.03)]; }))],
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
  'bulgarian-split-squat': splitSquat,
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
};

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

// ---------- Celebrating after a set ----------

const beat = (t, n = 1) => (1 - Math.cos(t * n * Math.PI * 2)) / 2;
export const CHEERS = {
  /** Both arms up, biceps out, with a little squeeze. */
  flex: {
    view: [14, 6], lasts: 2600,
    body: t => ({ hips: [0, TALL - 0.02 - 0.025 * beat(t, 2), 0], pelvis: { lean: -2, turn: 9 * sin(t * 360) }, chest: { lean: -6 - 3 * beat(t, 2), side: 5 * sin(t * 360) }, head: { lean: 4, turn: 22 * sin(t * 360) } }),
    feet: () => sides(s => ({ at: [s * 0.2, ANKLE, 0], toe: [s * 0.35, 0, 1], knee: [s * 0.35, 0, 1] })),
    hands: (t, T) => { const k = beat(t, 2); return sides(s => ({ at: T.chest(s * mix(0.4, 0.36, k), mix(0.24, 0.27, k), 0.05), thumb: T.chestWay([-s * 0.35, 0, 1]), elbow: T.chestWay([s, 0.12, 0]) })); },
    things: () => [],
  },
  /** Jumps with both fists in the air. */
  jump: {
    view: [-16, 5], lasts: 1250,
    body: t => { const up = Math.max(0, sin((t - 0.32) / 0.5 * 180)) * (t > 0.32 && t < 0.82 ? 1 : 0), dip = t < 0.32 ? beat(t / 0.32) : t > 0.82 ? beat((t - 0.82) / 0.18) * 0.8 : 0; return { hips: [0, TALL - 0.015 - 0.2 * dip + 0.27 * up, -0.06 * dip], pelvis: { lean: 16 * dip - 5 * up }, chest: { lean: 20 * dip - 9 * up }, head: { lean: -8 * dip } }; },
    feet: (t, T) => { const up = Math.max(0, sin((t - 0.32) / 0.5 * 180)) * (t > 0.32 && t < 0.82 ? 1 : 0); return sides(s => ({ at: [s * (0.14 + 0.06 * up), ANKLE + 0.27 * up + (s > 0 ? 0.13 : 0.02) * up, (s > 0 ? -0.2 : -0.04) * up], toe: [s * 0.2, -0.75 * up, 1], up: [0, 1, 0.75 * up], knee: [s * 0.25, 0, 1] })); },
    hands: (t, T) => { const high = t < 0.3 ? 1 - beat(t / 0.6) : t < 0.46 ? beat((t - 0.3) / 0.32) : 1; return sides(s => ({ at: add(lerp(T.chest(s * 0.3, -0.36, 0.16), T.chest(s * (s > 0 ? 0.3 : 0.36), s > 0 ? 0.6 : 0.52, 0.06), high), [s * 0.16, 0, 0.3], sin(high * 180)), thumb: [-s * 0.25, sin(high * 180), cos(high * 180)], elbow: [s, -0.2 * (1 - high), 0.2 - 0.5 * (1 - high)] })); },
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
