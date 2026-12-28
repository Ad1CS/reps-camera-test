// The weight as you'd see it in the gym: plates on a bar, a dumbbell, a kettlebell or the pin in a weight stack.

/** [weight, colour, height, thickness]: the colours used in competitions, a little calmer. */
const PLATES = {
  kg: [[25, '#c8372f', 100, 23], [20, '#2d5fae', 100, 21], [15, '#d99e1c', 88, 20], [10, '#3a8a5b', 76, 18], [5, '#c9ced8', 56, 16], [2.5, '#c8372f', 44, 12], [1.25, '#9aa1ae', 34, 10]],
  lb: [[45, '#2d5fae', 100, 22], [35, '#d99e1c', 90, 20], [25, '#3a8a5b', 78, 19], [10, '#c9ced8', 58, 16], [5, '#c8372f', 45, 12], [2.5, '#9aa1ae', 35, 10]],
};
export const BARS = { kg: [20, 15, 10], lb: [45, 35, 25] };
const STEEL = '#bcc2cd', IRON = '#343944';

/** Which plates go on each side. `rest` is what can't be made with normal plates, `light` when it's less than the bar. */
export function perSide(weight, unit, bar = BARS[unit][0]) {
  if (weight < bar) return { bar, plates: [], rest: 0, light: true };
  let left = (weight - bar) / 2;
  const plates = [];
  for (const [size] of PLATES[unit]) while (left >= size - 0.001 && plates.length < 12) { plates.push(size); left -= size; }
  return { bar, plates, rest: Math.round(left * 2 * 100) / 100, light: false };
}

const text = value => String(Math.round(value * 100) / 100);
const picture = parts => `<svg class="load" viewBox="0 0 320 120" aria-hidden="true">${parts}</svg>`;
const box = (x, y, w, h, r, fill) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`;

function barbell(weight, unit, bar, before) {
  const { plates } = perSide(weight, unit, bar), kept = before ? perSide(before, unit, bar).plates : [];
  let x = 81, same = true;
  const drawn = plates.map((size, i) => {
    const [, colour, high, wide] = PLATES[unit].find(plate => plate[0] === size), at = x;
    same &&= kept[i] === size;
    x += wide + 1.5;
    // Only the plates that weren't there before slide on.
    return `<g class="${same ? '' : 'slide'}">${box(at, 60 - high / 2, wide, high, 3.5, colour)}${high > 50 ? `<text class="${colour === '#c9ced8' ? 'dark' : ''}" x="${at + wide / 2}" y="60" transform="rotate(-90 ${at + wide / 2} 60)">${text(size)}</text>` : ''}</g>`;
  });
  return picture(box(0, 56.5, 70, 7, 3.5, STEEL) + box(70, 50, 250, 20, 3, STEEL) + box(66, 43, 13, 34, 4, '#a4abb8') + drawn.join('') + (plates.length ? box(x + 0.5, 46, 10, 28, 3, IRON) : ''));
}
function dumbbell(weight, unit) {
  const size = 46 + Math.min(44, weight * (unit === 'lb' ? 0.45 : 1) * 1.1), wide = 34 + size * 0.22;
  const head = (x, outer) => box(outer, 60 - size * 0.36, 12, size * 0.72, 4, '#565c69') + box(x, 60 - size / 2, wide, size, 8, IRON) + (weight ? `<text x="${x + wide / 2}" y="61">${text(weight)}</text>` : '');
  return picture(box(108, 53, 104, 14, 6, STEEL) + head(112 - wide, 103 - wide) + head(208, 205 + wide));
}
function kettlebell(weight) {
  return picture(`<path d="M138 56c-15-54 59-54 44 0" fill="none" stroke="${IRON}" stroke-width="13"/><path d="M126 112a36 36 0 1 1 68 0z" fill="${IRON}"/>${weight ? `<text x="160" y="83">${text(weight)}</text>` : ''}`);
}
/** A stack of weights with the pin in it. Machines differ, so it shows how far down, not which plate. */
function stack(weight, unit) {
  const step = unit === 'lb' ? 20 : 10, rows = 12, high = 9, share = weight / step > rows ? weight / step / rows : 1, pin = weight ? Math.max(1, Math.min(rows, Math.ceil(weight / step / share))) : 0;
  const plates = Array.from({ length: rows }, (_, i) => box(108, 6 + i * high, 104, high - 1.6, 1.5, i < pin ? IRON : '#cdd3de')).join('');
  return picture(box(119, 0, 3, 118, 1, STEEL) + box(198, 0, 3, 118, 1, STEEL) + plates + (pin ? `<g transform="translate(0 ${6 + (pin - 0.58) * high})">${box(160, -1.5, 68, 3, 1.5, '#1463f0')}<circle cx="231" cy="0" r="6.5" fill="#1463f0"/></g>` : ''));
}

const kindOf = item => ({ Barbell: 'barbell', 'Smith machine': 'barbell', Dumbbell: 'dumbbell', Kettlebell: 'kettlebell', Cable: 'stack', Machine: item?.movement === 'legpress' ? 'none' : 'stack' })[item?.gear] ?? (item ? 'none' : 'barbell');

/** The picture for a weight and the sentence under it. `before` is the weight shown until now. */
export function load(item, weight, unit, { bar = BARS[unit][0], before = 0 } = {}) {
  const kind = kindOf(item);
  if (kind === 'none') return { kind, svg: '', words: '' };
  if (kind === 'barbell') {
    const { plates, rest, light } = perSide(weight, unit, bar);
    const words = !weight ? '' : light ? `Less than the ${bar} ${unit} bar` : !plates.length && !rest ? 'Just the bar' : `${plates.map(text).join(' + ') || 'Nothing'} on each side${rest ? `, ${text(rest)} ${unit} left over` : ''}`;
    return { kind, svg: barbell(light ? 0 : weight, unit, bar, before), words };
  }
  if (kind === 'dumbbell') return { kind, svg: dumbbell(weight, unit), words: weight ? 'Weight of one dumbbell' : '' };
  if (kind === 'kettlebell') return { kind, svg: kettlebell(weight), words: '' };
  return { kind, svg: stack(weight, unit), words: '' };
}
