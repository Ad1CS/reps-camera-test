// The graphics burned into the shared video. A pure function of time, used for both the preview and the export,
// so what you see is what you get.
import { EXERCISES } from './form.js';
import { clock, formatWeight } from './settings.js';

const YELLOW = '#f7c600', INK = '#17191c';
const POP = 0.45; // seconds the number takes to land

const clamp = (value, low = 0, high = 1) => Math.max(low, Math.min(high, value));
const settle = t => 1 - Math.pow(1 - clamp(t), 3);
/** Overshoots slightly, then lands: 0 to 1. */
const spring = t => t >= 1 ? 1 : 1 - Math.exp(-6 * t) * Math.cos(9 * t);

export const title = set => EXERCISES[set.exercise]?.name ?? 'Set';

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
  const bottom = height - (tall ? height * 0.19 : unit * 7);
  const box = unit * 27, top = bottom - box;
  const enter = settle((time - set.trim.start) / 0.5);

  ctx.save();
  ctx.textBaseline = 'alphabetic';
  ctx.lineJoin = 'round';

  const shade = ctx.createLinearGradient(0, top - unit * 12, 0, height);
  shade.addColorStop(0, 'rgba(23,25,28,0)');
  shade.addColorStop(0.4, 'rgba(23,25,28,.45)');
  shade.addColorStop(1, 'rgba(23,25,28,.6)');
  ctx.globalAlpha = enter;
  ctx.fillStyle = shade;
  ctx.fillRect(-width, top - unit * 12, width * 3, height - top + unit * 12);
  ctx.translate(-unit * 8 * (1 - enter), 0);

  // The count: a yellow plate that jumps each time a rep is finished.
  const landing = clamp(sinceRep / POP);
  const jump = 1 + 0.16 * (1 - settle(landing));
  ctx.save();
  ctx.translate(left + box / 2, top + box / 2);
  ctx.scale(jump, jump);
  ctx.fillStyle = YELLOW;
  ctx.beginPath();
  ctx.roundRect(-box / 2, -box / 2, box, box, unit * 2.4);
  ctx.fill();
  ctx.clip();
  ctx.fillStyle = INK;
  ctx.textAlign = 'center';
  const digits = value => {
    const text = String(value);
    let size = unit * 22;
    ctx.font = `850 ${size}px Archivo, system-ui, sans-serif`;
    const wide = ctx.measureText(text).width;
    if (wide > box * 0.82) size *= box * 0.82 / wide;
    ctx.font = `850 ${size}px Archivo, system-ui, sans-serif`;
    return [text, size * 0.35];
  };
  const roll = landing < 1 ? spring(landing) : 1;
  if (count > 0 && roll < 1) {
    const [text, middle] = digits(count - 1);
    ctx.fillText(text, 0, middle - box * roll);
  }
  const [text, middle] = digits(count);
  ctx.fillText(text, 0, middle + box * (count > 0 ? 1 - roll : 0));
  ctx.restore();

  // Name, weight and time.
  const textLeft = left + box + unit * 4.5;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#fff';
  let nameSize = unit * 9.4;
  ctx.font = `780 ${nameSize}px Archivo, system-ui, sans-serif`;
  const nameWidth = ctx.measureText(title(set)).width;
  if (nameWidth > right - textLeft) nameSize *= (right - textLeft) / nameWidth;
  ctx.font = `780 ${nameSize}px Archivo, system-ui, sans-serif`;
  ctx.fillText(title(set), textLeft, top + unit * 9);

  ctx.font = `650 ${unit * 6}px Archivo, system-ui, sans-serif`;
  const weight = formatWeight(set.weight, set.unit);
  ctx.fillText(weight, textLeft, top + unit * 17.2);
  ctx.textAlign = 'right';
  ctx.fillText(clock(elapsed), right, top + unit * 17.2);

  // One block per rep. The current one fills up as the rep is done.
  const total = set.reps.length;
  if (total) {
    const gap = Math.min(unit * 1.2, (right - textLeft) / total / 4), high = unit * 3.2, y = bottom - high;
    const each = (right - textLeft - gap * (total - 1)) / total;
    for (let i = 0; i < total; i++) {
      const x = textLeft + i * (each + gap);
      ctx.fillStyle = 'rgba(255,255,255,.32)';
      ctx.fillRect(x, y, each, high);
      const filled = i < count ? 1 : i === count ? progress : 0;
      if (filled) {
        ctx.fillStyle = YELLOW;
        ctx.fillRect(x, y, each * filled, high);
      }
    }
  }
  ctx.restore();
}
