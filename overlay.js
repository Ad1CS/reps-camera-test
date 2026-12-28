// The graphics burned into the shared video. A pure function of time, used for both the preview and the export,
// so what you see is what you get.
import { hexOf } from './colours.js';
import { exercise } from './library.js';
import { clock, formatWeight } from './settings.js';

const FONT = 'ui-rounded, "SF Pro Rounded", -apple-system, system-ui, "Segoe UI", sans-serif';
const POP = 0.42, SLIDE = 0.34; // seconds
const INK = '#111', PAPER = '#fff';

const clamp = (value, low = 0, high = 1) => Math.max(low, Math.min(high, value));
const settle = t => 1 - Math.pow(1 - clamp(t), 3);
/** Goes slightly too far and comes back. */
const spring = t => { const x = clamp(t) - 1; return 1 + 2.6 * x ** 3 + 1.6 * x ** 2; };

export const title = set => exercise(set.exercise)?.name ?? 'Set';

/** Set time runs from the start of the first rep to the end of the last. */
export function duration(set) {
  return set.reps.length ? set.reps.at(-1).end - set.reps[0].start : 0;
}

/** Everything that changes over time, separated from drawing so it can be tested. */
export function stateAt(set, time) {
  const done = set.reps.filter(rep => rep.end <= time);
  const next = set.reps[done.length];
  const first = set.reps[0];
  return {
    count: done.length,
    sinceRep: done.length ? time - done.at(-1).end : Infinity,
    /** How far through the current rep we are, 0 to 1. */
    progress: next ? clamp((time - next.start) / Math.max(next.end - next.start, 0.1)) : 0,
    elapsed: first ? clamp(time - first.start, 0, duration(set)) : 0,
  };
}

/** Draws at `time` seconds of the original recording onto a `width` x `height` picture. */
export function drawOverlay(ctx, width, height, set, time) {
  const { count, sinceRep, progress, elapsed } = stateAt(set, time);
  const unit = Math.min(width, height) / 100, tall = height > width, colour = hexOf(exercise(set.exercise));
  const left = unit * 6, right = width - unit * 6;
  // On an upright video, Instagram and TikTok cover the bottom fifth with their own buttons.
  const bottom = height - (tall ? height * 0.185 : unit * 6);
  const appear = settle((time - set.trim.start) / 0.6);
  /** White letters with an ink outline can be read on any picture. */
  const text = (value, x, y, size, { weight = 800, align = 'left', fill = PAPER, line = 1.5 } = {}) => {
    ctx.font = `${weight} ${unit * size}px ${FONT}`;
    ctx.textAlign = align;
    ctx.strokeStyle = INK;
    ctx.lineWidth = unit * line;
    ctx.strokeText(value, x, y);
    ctx.fillStyle = fill;
    ctx.fillText(value, x, y);
  };
  const box = (x, y, w, h, r, fill) => {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = unit * 0.7;
    ctx.stroke();
  };

  ctx.save();
  ctx.globalAlpha = appear;
  ctx.textBaseline = 'alphabetic';
  ctx.lineJoin = 'round';

  // The bar. Every rep slides a plate onto it, and the next plate is on its way while the rep is being done.
  const high = unit * 12, middle = bottom - high / 2, total = set.reps.length, first = left + unit * 6;
  const each = Math.min(unit * 5, (right - first) / Math.max(total, 1)), plate = each * 0.86;
  box(-unit * 2, middle - unit * 0.9, left + unit * 4, unit * 1.8, 0, PAPER);
  box(left + unit * 1.6, middle - unit * 1.8, width, unit * 3.6, 0, PAPER);
  box(left, middle - unit * 4.4, unit * 2.7, unit * 8.8, unit * 1.2, PAPER);
  for (let i = 0; i < total; i++) {
    if (i > count || (i === count && !progress)) break;
    const good = set.reps[i].good !== false, size = good ? high : high * 0.66, goal = first + i * each;
    const waiting = goal + (right - goal) * (1 - settle(progress)) * 0.5 + unit * 3;
    const at = i < count - 1 || (i === count - 1 && sinceRep >= SLIDE) ? goal : i === count ? waiting : goal + unit * 3 * (1 - spring(sinceRep / SLIDE));
    ctx.globalAlpha = appear * (i === count ? 0.35 + 0.35 * progress : 1);
    box(at, middle - size / 2, plate, size, Math.min(unit * 1.3, plate / 3), i === count ? PAPER : good ? colour : PAPER);
  }
  ctx.globalAlpha = appear;

  // The count pops when it changes.
  const line = middle - high / 2 - unit * 4.6, pop = sinceRep < POP ? spring(sinceRep / POP) : 1, digits = String(count);
  ctx.font = `900 ${unit * 25}px ${FONT}`;
  // Room for the final count, so nothing moves when it reaches two digits.
  const room = Math.max(ctx.measureText('0'.repeat(String(total).length)).width, ctx.measureText(digits).width);
  ctx.save();
  ctx.translate(left + ctx.measureText(digits).width / 2, line - unit * 9);
  const scale = 1 + (1 - pop) * 0.45;
  ctx.scale(scale, scale);
  ctx.rotate((1 - pop) * -0.12);
  text(digits, 0, unit * 9, 25, { weight: 900, align: 'center', line: 2.6, fill: sinceRep < POP * 0.6 ? colour : PAPER });
  ctx.restore();

  const beside = left + room + unit * 3.2, name = title(set);
  let size = 7;
  ctx.font = `800 ${unit * size}px ${FONT}`;
  size *= Math.min(1, (right - beside) / ctx.measureText(name).width);
  text(name, beside, line - unit * 9.6, size);
  text(formatWeight(set.weight, set.unit), beside, line - unit * 0.6, 6.4, { weight: 700, line: 1.4 });
  text(clock(elapsed), right, line - unit * 0.6, 6.4, { weight: 700, line: 1.4, align: 'right' });
  ctx.restore();
}
