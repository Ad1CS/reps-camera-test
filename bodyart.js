// What is drawn over the live camera picture: the tracked body, the path of the weight, and a ring for every rep.
import { JOINTS as J } from './body.js';
import { MOVEMENTS } from './movements.js';

const ACCENT = '#3fbf8a', WHITE = '#fff', WRONG = '#ff3b2f', SHADE = 'rgba(0,0,0,.28)', VISIBLE = 0.5;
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
   * movement: id or null, which decides what is blue. wrong: bones to show in red. labels: [point, text] pairs.
   */
  draw(raw, now, { movement = null, wrong = [], labels = [], trail = true } = {}) {
    const { ctx } = this, { width, height } = ctx.canvas, points = this.steady.update(raw, now);
    if (!points) { this.trail = []; return; }
    const at = i => [points[i].x * width, points[i].y * height], seen = i => points[i].visibility >= VISIBLE;
    // Everything is sized by the body, so someone far away doesn't disappear under thick lines.
    const torso = Math.hypot(...[0, 1].map(k => (at(11)[k] + at(12)[k] - at(23)[k] - at(24)[k]) / 2)), unit = Math.max(Math.min(width, height) / 200, Math.min(torso / 22, Math.min(width, height) / 74));
    ctx.lineCap = ctx.lineJoin = 'round';

    const key = movement && MOVEMENTS[movement].signal?.[0]; // nothing moves in a position that's held
    if (trail && key) this.#path(this.#tip(points, LEG_MACHINES.includes(movement) ? 'ankle' : key), now, unit, width, height);

    const working = key ? WORKING[key] ?? ARMS : [], has = (list, [a, b]) => list.some(([c, d]) => a === c && b === d);
    const line = ([a, b], style, thick) => { ctx.strokeStyle = style; ctx.lineWidth = thick; ctx.beginPath(); ctx.moveTo(...at(a)); ctx.lineTo(...at(b)); ctx.stroke(); };
    const limbs = LIMBS.filter(([a, b]) => seen(a) && seen(b)), fill = bone => has(wrong, bone) ? WRONG : has(working, bone) ? ACCENT : WHITE;
    const thick = unit * 1.05;
    const trunk = TRUNK.every(seen);
    const box = () => { ctx.beginPath(); TRUNK.forEach((i, k) => k ? ctx.lineTo(...at(i)) : ctx.moveTo(...at(i))); ctx.closePath(); };
    // A soft dark edge first, so white lines can be seen on a white wall.
    for (const bone of limbs) line(bone, SHADE, thick + unit * 0.7);
    if (trunk) { box(); ctx.strokeStyle = SHADE; ctx.lineWidth = thick + unit * 0.7; ctx.stroke(); }
    if (trunk) {
      const bad = has(wrong, [11, 23]);
      box();
      ctx.strokeStyle = bad ? WRONG : WHITE;
      ctx.lineWidth = thick;
      ctx.stroke();
    }
    for (const bone of limbs) line(bone, fill(bone), thick);
    for (const i of new Set(limbs.flat())) for (const [style, size] of [[SHADE, 1.5], [WHITE, 1.15]]) { ctx.fillStyle = style; ctx.beginPath(); ctx.arc(...at(i), unit * size, 0, Math.PI * 2); ctx.fill(); }

    this.#ring(now, unit, width, height);
    for (const [i, text] of labels) if (seen(i)) this.#label(text, at(i), unit, width);
  }

  /** The way the weight went in the last moments, thin where it's old. A straight line is a good sign. */
  #path(point, now, unit, width, height) {
    const { ctx } = this, { trail } = this;
    if (point) trail.push({ x: point.x, y: point.y, at: now });
    while (trail.length && now - trail[0].at > TRAIL_MS) trail.shift();
    for (const [style, extra] of [[SHADE, 0.55], [ACCENT, 0]]) {
      ctx.strokeStyle = style;
      for (let i = 1; i < trail.length; i++) {
        const [a, b] = [trail[i - 1], trail[i]], fresh = 1 - (now - b.at) / TRAIL_MS;
        if (b.at - a.at > 300) continue;
        ctx.globalAlpha = Math.min(1, fresh * 1.6);
        ctx.lineWidth = unit * (0.2 + 0.75 * fresh + extra);
        ctx.beginPath();
        ctx.moveTo(a.x * width, a.y * height);
        ctx.lineTo(b.x * width, b.y * height);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  /** A ring that opens and fades. */
  #ring(now, unit, width, height) {
    this.bursts = this.bursts.filter(burst => now - burst.at < BURST_MS);
    const end = this.trail.at(-1);
    if (!end) return;
    const { ctx } = this;
    for (const { at, good } of this.bursts) {
      const t = (now - at) / BURST_MS, out = 1 - (1 - t) ** 3;
      ctx.globalAlpha = 1 - t;
      ctx.strokeStyle = good ? ACCENT : WHITE;
      ctx.lineWidth = unit * 1.1 * (1 - t * 0.5);
      ctx.beginPath();
      ctx.arc(end.x * width, end.y * height, unit * (2 + 13 * out), 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  #label(text, [x, y], unit, width) {
    const { ctx } = this, size = Math.max(unit * 4.4, Math.min(width, ctx.canvas.height) / 30);
    ctx.font = `600 ${size}px -apple-system, system-ui, 'Segoe UI', sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const wide = ctx.measureText(text).width + size * 0.8, high = size * 1.45, left = Math.max(4, Math.min(x + unit * 5, width - wide - 4));
    ctx.beginPath();
    ctx.roundRect(left, y - high / 2, wide, high, high / 2);
    ctx.fillStyle = 'rgba(20,20,24,.72)';
    ctx.fill();
    ctx.fillStyle = WHITE;
    ctx.fillText(text, left + size * 0.4, y + size * 0.05);
  }
}
