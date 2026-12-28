// What is drawn over the live camera picture: the tracked body in ink, the path of the weight, and a burst for every rep.
import { JOINTS as J } from './body.js';
import { MOVEMENTS } from './movements.js';

const INK = '#111', PAPER = '#fff', WRONG = '#ff3b2f', VISIBLE = 0.5;
const LIMBS = [[23, 25], [24, 26], [25, 27], [26, 28], [11, 13], [12, 14], [13, 15], [14, 16]];
const TRUNK = [11, 12, 24, 23];
/** The parts that do the work, by the measurement a movement is counted with. */
const WORKING = { knee: [[23, 25], [24, 26], [25, 27], [26, 28]], hip: [[23, 25], [24, 26]], hipRise: [[25, 27], [26, 28]], kneeRise: [[25, 27], [26, 28]], knees: [[23, 25], [24, 26]], split: [[23, 25], [24, 26]], lean: [] };
const ARMS = [[11, 13], [12, 14], [13, 15], [14, 16]];
const TRAIL_MS = 2600, BURST_MS = 520;

/** Takes the shaking out of the drawn points without making them lag: still parts are held, fast ones are followed. */
export class Steady {
  constructor({ still = 1.2, follow = 9 } = {}) { Object.assign(this, { still, follow, was: null, time: 0 }); }

  update(points, time) {
    if (!points) { this.was = null; return null; }
    const seconds = (time - this.time) / 1000;
    this.time = time;
    if (!this.was || seconds > 0.6 || seconds <= 0) {
      this.was = points.map(({ x, y, visibility }) => ({ x, y, visibility, speed: 0 }));
      return this.was;
    }
    const size = Math.max(0.05, Math.hypot(points[11].x - points[23].x, points[11].y - points[23].y));
    const weight = cutoff => { const step = 2 * Math.PI * cutoff * seconds; return step / (step + 1); };
    this.was = points.map((point, i) => {
      const old = this.was[i], jump = Math.hypot(point.x - old.x, point.y - old.y) / size / seconds;
      const speed = old.speed + (jump - old.speed) * weight(2), k = weight(this.still + this.follow * speed);
      return { x: old.x + (point.x - old.x) * k, y: old.y + (point.y - old.y) * k, visibility: old.visibility + (point.visibility - old.visibility) * weight(5), speed };
    });
    return this.was;
  }
}

/** Which two points could leave the trail: the hands with the weight, or what moves if there is none. */
function pairFor(key) {
  return key === 'lean' ? ['shoulderL', 'shoulderR'] : ['knees', 'kneeRise'].includes(key) ? ['kneeL', 'kneeR'] : key === 'split' || key === 'ankle' ? ['ankleL', 'ankleR'] : ['wristL', 'wristR'];
}
const LEG_MACHINES = ['legcurl', 'seatedcurl', 'legextension', 'legpress'];

export class BodyArt {
  constructor(ctx) {
    this.ctx = ctx;
    this.reset();
  }

  reset() {
    this.steady = new Steady();
    this.trail = [];
    this.bursts = [];
    this.leader = null;
  }

  /** Follows one hand only, and stays with it. Changing back and forth between two would draw a zigzag. */
  #tip(points, key) {
    const pair = pairFor(key).map(name => J[name]), best = points[pair[0]].visibility >= points[pair[1]].visibility ? pair[0] : pair[1];
    if (!pair.includes(this.leader) || (points[this.leader].visibility < 0.3 && points[best].visibility > 0.6)) { this.leader = best; this.trail = []; }
    return points[this.leader].visibility >= 0.3 ? points[this.leader] : null;
  }

  /** Call when a rep was counted. */
  burst(now, good) { this.bursts.push({ at: now, good }); }

  /**
   * colour: of the exercise. movement: id or null. wrong: bones to show in red. labels: [point, text] pairs.
   */
  draw(raw, now, { colour = '#ffc414', movement = null, wrong = [], labels = [], trail = true } = {}) {
    const { ctx } = this, { width, height } = ctx.canvas, points = this.steady.update(raw, now);
    if (!points) { this.trail = []; return; }
    const at = i => [points[i].x * width, points[i].y * height], seen = i => points[i].visibility >= VISIBLE;
    // Everything is sized by the body, so someone far away doesn't disappear under thick lines.
    const torso = Math.hypot(...[0, 1].map(k => (at(11)[k] + at(12)[k] - at(23)[k] - at(24)[k]) / 2)), unit = Math.max(Math.min(width, height) / 200, Math.min(torso / 22, Math.min(width, height) / 74));
    ctx.lineCap = ctx.lineJoin = 'round';

    const key = movement && MOVEMENTS[movement].signal[0];
    if (trail && key) this.#path(this.#tip(points, LEG_MACHINES.includes(movement) ? 'ankle' : key), now, colour, unit, width, height);

    const working = key ? WORKING[key] ?? ARMS : [], has = (list, [a, b]) => list.some(([c, d]) => a === c && b === d);
    const line = ([a, b], style, thick) => { ctx.strokeStyle = style; ctx.lineWidth = thick; ctx.beginPath(); ctx.moveTo(...at(a)); ctx.lineTo(...at(b)); ctx.stroke(); };
    const limbs = LIMBS.filter(([a, b]) => seen(a) && seen(b)), fill = bone => has(wrong, bone) ? WRONG : has(working, bone) ? colour : PAPER;
    const thick = ([a]) => unit * (a > 22 ? a > 24 ? 1.9 : 2.2 : a > 12 ? 1.6 : 1.8);
    const trunk = TRUNK.every(seen);
    const box = () => { ctx.beginPath(); TRUNK.forEach((i, k) => k ? ctx.lineTo(...at(i)) : ctx.moveTo(...at(i))); ctx.closePath(); };
    // Ink first, slightly larger, then the colour on top: the same outline as in the drawings.
    for (const bone of limbs) line(bone, INK, thick(bone) + unit * 1.1);
    if (trunk) { box(); ctx.strokeStyle = INK; ctx.lineWidth = unit * 2.5; ctx.stroke(); }
    if (trunk) {
      const bad = has(wrong, [11, 23]);
      box();
      ctx.fillStyle = ctx.strokeStyle = bad ? WRONG : PAPER;
      ctx.lineWidth = unit * 1.4;
      ctx.stroke();
      ctx.globalAlpha = bad ? 0.4 : 0.14;
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    for (const bone of limbs) line(bone, fill(bone), thick(bone));
    for (const i of new Set(limbs.flat())) { ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(...at(i), unit * 1.5, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = PAPER; ctx.beginPath(); ctx.arc(...at(i), unit * 0.9, 0, Math.PI * 2); ctx.fill(); }

    this.#burst(now, colour, unit, width, height);
    for (const [i, text] of labels) if (seen(i)) this.#label(text, at(i), unit, width);
  }

  /** The way the weight went in the last moments, thin where it's old. A straight line is a good sign. */
  #path(point, now, colour, unit, width, height) {
    const { ctx } = this, { trail } = this;
    if (point) trail.push({ x: point.x, y: point.y, at: now });
    while (trail.length && now - trail[0].at > TRAIL_MS) trail.shift();
    for (const [style, extra] of [[INK, 1.1], [colour, 0]]) {
      ctx.strokeStyle = style;
      for (let i = 1; i < trail.length; i++) {
        const [a, b] = [trail[i - 1], trail[i]], fresh = 1 - (now - b.at) / TRAIL_MS;
        if (b.at - a.at > 300) continue;
        ctx.globalAlpha = Math.min(1, fresh * 1.6);
        ctx.lineWidth = unit * (0.35 + 1.1 * fresh + extra * 0.8);
        ctx.beginPath();
        ctx.moveTo(a.x * width, a.y * height);
        ctx.lineTo(b.x * width, b.y * height);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  /** Lines shooting out from the weight, like in a comic. */
  #burst(now, colour, unit, width, height) {
    this.bursts = this.bursts.filter(burst => now - burst.at < BURST_MS);
    const end = this.trail.at(-1);
    if (!end) return;
    const { ctx } = this;
    for (const { at, good } of this.bursts) {
      const t = (now - at) / BURST_MS, out = 1 - (1 - t) ** 3, rays = good ? 12 : 7;
      for (const [style, extra] of [[INK, 1.3], [good ? colour : PAPER, 0]]) {
        ctx.strokeStyle = style;
        ctx.lineWidth = unit * (1.2 * (1 - t) + 0.25 + extra * 0.8 * (1 - t));
        ctx.beginPath();
        for (let i = 0; i < rays; i++) {
          const angle = i / rays * Math.PI * 2 + 0.2, long = i % 2 ? 0.75 : 1, from = unit * (5 + 9 * out), to = from + unit * 7.5 * long * (1 - t) ** 0.6;
          ctx.moveTo(end.x * width + Math.cos(angle) * from, end.y * height + Math.sin(angle) * from);
          ctx.lineTo(end.x * width + Math.cos(angle) * to, end.y * height + Math.sin(angle) * to);
        }
        ctx.stroke();
      }
    }
  }

  #label(text, [x, y], unit, width) {
    const { ctx } = this, size = Math.max(unit * 5.2, Math.min(width, ctx.canvas.height) / 24);
    ctx.font = `700 ${size}px ui-rounded, -apple-system, system-ui, 'Segoe UI', sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const wide = ctx.measureText(text).width + size * 0.8, high = size * 1.45, left = Math.max(4, Math.min(x + unit * 5, width - wide - 4));
    ctx.beginPath();
    ctx.roundRect(left, y - high / 2, wide, high, high / 2);
    ctx.fillStyle = PAPER;
    ctx.fill();
    ctx.lineWidth = unit * 0.7;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.fillText(text, left + size * 0.4, y + size * 0.05);
  }
}
