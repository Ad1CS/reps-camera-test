// The shape of a workout: one thin line for every rep, side by side in the order they were done. The taller, the closer
// the weight was to the most you've ever lifted in that exercise. Red is a new best.
import { exercise as find } from './library.js';

const LOWEST = 0.1, FROM = 0.6, HOLD_STEP = 5;
/** Weight counts if there is any, then the time, then the reps. */
export const measureOf = sets => sets.some(set => set.kilos) ? 'kilos' : sets.some(set => set.seconds) ? 'seconds' : 'reps';

/**
 * Where every line stands. groups: [{ exercise, top, sets: [{ kilos, reps, seconds, best, next }] }], `top` being the
 * most ever done. `pixels`: how wide it is on the screen, because lines that would run together become one block.
 * `finest`: the narrowest line and its gap that can still be told apart.
 * @returns { bars: [{ x, width, height, kind }], labels: [{ exercise, x, width }] }, everything as a share of 1
 */
export function layout(groups, pixels = 350, finest = 1.7) {
  const lines = set => set.seconds ? Math.max(3, Math.min(24, Math.round(set.seconds / HOLD_STEP))) : Math.max(1, Math.min(30, set.reps));
  const gap = 5 / pixels, space = 16 / pixels, sets = groups.reduce((sum, group) => sum + group.sets.length, 0), all = groups.reduce((sum, group) => sum + group.sets.reduce((part, set) => part + lines(set), 0), 0);
  if (!all) return { bars: [], labels: [] };
  // With very many sets the gaps shrink, so there's always room for the lines.
  const gaps = gap * (sets - groups.length) + space * (groups.length - 1), tight = Math.min(1, 0.45 / Math.max(gaps, 1e-9)), step = Math.min(9 / pixels, (1 - gaps * tight) / all), solid = step * pixels < finest;
  const bars = [], labels = [];
  let x = 0;
  for (const { exercise, label, sets: list, top = 0 } of groups) {
    const measure = measureOf(list), most = Math.max(top, ...list.map(set => set[measure])), start = x;
    for (const set of list) {
      const share = most ? set[measure] / most : 1, height = Math.max(LOWEST, measure === 'kilos' ? (share - FROM) / (1 - FROM) : share), kind = set.next ? 'next' : set.best ? 'best' : '', n = lines(set);
      if (solid) bars.push({ x, width: step * n, height, kind });
      else for (let i = 0; i < n; i++) bars.push({ x: x + i * step, width: step * 0.62, height, kind });
      x += step * n + gap * tight;
    }
    x += (space - gap) * tight;
    labels.push({ exercise, x: start, width: x - start, ...(label ? { label } : {}) });
  }
  return { bars, labels };
}

/** "Barbell squat" and "Incline dumbbell press" without the equipment, for labels with little room. */
export function shortName(id) {
  const name = find(id)?.name ?? `${id[0].toUpperCase()}${id.slice(1).replaceAll('-', ' ')}`, clean = name.replace(/\b(smith machine|barbell|dumbbell|kettlebell|cable|machine|rope|ez[- ]bar)\b\s*/gi, '').trim();
  return clean ? `${clean[0].toUpperCase()}${clean.slice(1)}` : name;
}

/** The shape as an element. `words` describes it for people who can't see it. */
export function shape(groups, { high = 96, words = '', labels: named = true, pixels = 350 } = {}) {
  const { bars, labels } = layout(groups, pixels), holder = document.createElement('div'), W = 1000, n = value => Math.round(value * 100) / 100;
  holder.className = 'shape';
  // One path for each colour: hundreds of separate boxes would be slow in a long list.
  const path = kind => { const d = bars.filter(bar => bar.kind === kind).map(bar => `M${n(bar.x * W)} ${high}V${n(high * (1 - bar.height))}h${n(bar.width * W)}V${high}z`).join(''); return d ? `<path class="${kind}" d="${d}"/>` : ''; };
  holder.innerHTML = `<svg viewBox="0 0 ${W} ${high}" height="${high}" preserveAspectRatio="none" aria-hidden="true">${path('')}${path('best')}${path('next')}</svg>`;
  if (named) {
    const row = document.createElement('div');
    row.setAttribute('aria-hidden', 'true');
    // Too narrow for a word: better none than one letter.
    row.append(...labels.map(({ exercise, label, width }) => Object.assign(document.createElement('span'), { textContent: width * pixels < 34 ? '' : label ?? shortName(exercise) })));
    [...row.children].forEach((span, i) => { span.style.width = `${labels[i].width * 100}%`; });
    holder.append(row);
  }
  if (words) { holder.setAttribute('role', 'img'); holder.setAttribute('aria-label', words); }
  return holder;
}

/** The same on a canvas, for the picture to share. */
export function paint(ctx, groups, { x, y, wide, high, colours, font }) {
  const { bars, labels } = layout(groups, 350, 0.7);
  for (const bar of bars) { ctx.fillStyle = colours[bar.kind || 'plain']; ctx.fillRect(x + bar.x * wide, y + high * (1 - bar.height), bar.width * wide, high * bar.height); }
  ctx.font = font;
  ctx.fillStyle = colours.label;
  ctx.textAlign = 'left';
  for (const { exercise, x: at, width } of labels) {
    let text = shortName(exercise);
    const room = width * wide - 14;
    if (ctx.measureText(text).width > room) { while (text.length > 1 && ctx.measureText(`${text}…`).width > room) text = text.slice(0, -1); text = text.length > 2 ? `${text.trim()}…` : ''; }
    ctx.fillText(text, x + at * wide, y + high + 40);
  }
}
