// The graphics burned into the shared video. A pure function of time, used for both the preview and the export,
// so what you see is what you get.
import { exercise } from './library.js';
import { clock, formatWeight } from './settings.js';

const ACCENT = '#3fbf8a';
const FONT = '-apple-system, system-ui, "Segoe UI", sans-serif';
const ROLL = 0.38; // seconds for one number to replace the other

const clamp = (value, low = 0, high = 1) => Math.max(low, Math.min(high, value));
const settle = t => 1 - Math.pow(1 - clamp(t), 3);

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
  const unit = Math.min(width, height) / 100;
  const tall = height > width;
  const left = unit * 6, right = width - unit * 6;
  // On an upright video, Instagram and TikTok cover the bottom fifth with their own buttons.
  const bottom = height - (tall ? height * 0.185 : unit * 7);
  const appear = settle((time - set.trim.start) / 0.6);
  const text = (size, weight, value, x, y, align = 'left') => {
    ctx.font = `${weight} ${unit * size}px ${FONT}`;
    ctx.textAlign = align;
    ctx.fillText(value, x, y);
    return ctx.measureText(value).width;
  };

  ctx.save();
  ctx.globalAlpha = appear;
  ctx.textBaseline = 'alphabetic';
  const top = bottom - unit * 46;
  const shade = ctx.createLinearGradient(0, top, 0, height);
  shade.addColorStop(0, 'rgba(0,0,0,0)');
  shade.addColorStop(0.55, 'rgba(0,0,0,.42)');
  shade.addColorStop(1, 'rgba(0,0,0,.55)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, top, width, height - top);
  ctx.fillStyle = '#fff';
  ctx.shadowColor = 'rgba(0,0,0,.35)';
  ctx.shadowBlur = unit * 1.6;

  // Reps: the old number rolls up and out while the new one comes in from below.
  const line = bottom - unit * 7, tallNumber = unit * 24;
  const roll = settle(sinceRep / ROLL);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, line - unit * 21.5, width, unit * 24);
  ctx.clip();
  const number = (value, shift, alpha) => {
    ctx.globalAlpha = appear * alpha;
    ctx.font = `700 ${tallNumber}px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(value, left - unit * 1.2, line + shift);
  };
  // A position that was held shows its time instead of a count.
  const { hold } = set, held = hold ? clamp(time - hold.start, 0, hold.end - hold.start) : 0, main = hold ? clock(held) : String(count);
  if (hold) number(main, 0, 1);
  else if (roll < 1) number(String(count - 1), -unit * 22 * roll, 1 - roll);
  if (!hold) number(main, roll < 1 ? unit * 22 * (1 - roll) : 0, roll);
  ctx.restore();
  ctx.font = `700 ${tallNumber}px ${FONT}`;
  // Room for the final count, so nothing moves when it reaches two digits.
  const beside = left + Math.max(ctx.measureText('0'.repeat(String(set.reps.length).length)).width, ctx.measureText(main).width) + unit * 2.4;

  const name = title(set);
  let size = 6.4;
  ctx.font = `600 ${unit * size}px ${FONT}`;
  size *= Math.min(1, (right - beside) / ctx.measureText(name).width);
  text(size, 600, name, beside, line - unit * 9.6);
  text(6.4, 400, formatWeight(set.weight, set.unit), beside, line - unit * 0.9);
  if (!hold) text(6.4, 400, clock(elapsed), right, line - unit * 0.9, 'right');

  // One segment per rep. The current one fills up as the rep is done.
  const total = hold ? 1 : set.reps.length;
  if (total) {
    ctx.shadowColor = 'transparent';
    const gap = Math.min(unit * 0.9, (right - left) / total / 5), high = unit * 1.1, y = bottom - high;
    const each = (right - left - gap * (total - 1)) / total;
    for (let i = 0; i < total; i++) {
      const x = left + i * (each + gap), filled = hold ? held / Math.max(hold.end - hold.start, 0.1) : i < count ? 1 : i === count ? progress : 0;
      ctx.fillStyle = 'rgba(255,255,255,.34)';
      ctx.fillRect(x, y, each, high);
      // Blue for a good rep, white for one to work on.
      ctx.fillStyle = !hold && set.reps[i].good === false && i < count ? '#fff' : ACCENT;
      if (filled) ctx.fillRect(x, y, each * filled, high);
    }
  }
  ctx.restore();
}
