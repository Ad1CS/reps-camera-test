// The weight as you'd see it in the gym: plates on a bar, a dumbbell, a kettlebell or the pin in a weight stack.

/** [weight, colour, height, thickness]: the colours used in competitions, so they mean the same everywhere. */
const PLATES = {
  kg: [[25, '#e5352b', 100, 17], [20, '#2f7df6', 100, 15], [15, '#ffc414', 88, 14], [10, '#23b566', 76, 13], [5, '#fff', 56, 11], [2.5, '#e5352b', 44, 9], [1.25, '#c9c9ce', 34, 8]],
  lb: [[45, '#2f7df6', 100, 16], [35, '#ffc414', 90, 14], [25, '#23b566', 78, 13], [10, '#fff', 58, 11], [5, '#e5352b', 45, 9], [2.5, '#c9c9ce', 35, 8]],
};
export const BARS = { kg: [20, 15, 10], lb: [45, 35, 25] };
const KETTLEBELLS = [[8, '#ff86b3'], [12, '#3a92ff'], [16, '#ffc414'], [20, '#8a5bd6'], [24, '#27c46d'], [28, '#ff8126'], [32, '#e5352b']];

/** Which plates go on each side. `rest` is what can't be made with normal plates, `light` when it's less than the bar. */
export function perSide(weight, unit, bar = BARS[unit][0]) {
  if (weight < bar) return { bar, plates: [], rest: 0, light: true };
  let left = (weight - bar) / 2;
  const plates = [];
  for (const [size] of PLATES[unit]) while (left >= size - 0.001 && plates.length < 12) { plates.push(size); left -= size; }
  return { bar, plates, rest: Math.round(left * 2 * 100) / 100, light: false };
}

const text = value => String(Math.round(value * 100) / 100);
const INK = 'stroke="#111" stroke-width="2.6" stroke-linejoin="round"';

function barbell(weight, unit, bar, before) {
  const { plates } = perSide(weight, unit, bar), kept = before ? perSide(before, unit, bar).plates : [];
  let x = 84, same = true;
  const drawn = plates.map((size, i) => {
    const [, colour, high, thick] = PLATES[unit].find(plate => plate[0] === size), at = x;
    same &&= kept[i] === size;
    x += thick * 1.55 + 1.5;
    const wide = thick * 1.55;
    // Only the plates that weren't there before slide on.
    return `<g class="${same ? '' : 'slide'}"><rect x="${at}" y="${60 - high / 2}" width="${wide}" height="${high}" rx="5" fill="${colour}" ${INK}/>${high > 50 ? `<text x="${at + wide / 2}" y="60" transform="rotate(-90 ${at + wide / 2} 60)" fill="#111">${text(size)}</text>` : ''}</g>`;
  });
  return `<svg class="load" viewBox="0 0 320 120" aria-hidden="true"><path d="M-10 60h76" stroke="#111" stroke-width="12"/><path d="M-10 60h76" stroke="#e4e4e9" stroke-width="7"/>
    <rect x="66" y="50" width="250" height="20" rx="4" fill="#e4e4e9" ${INK}/><rect x="66" y="42" width="14" height="36" rx="4" fill="#fff" ${INK}/>${drawn.join('')}
    ${plates.length ? `<g class="clip"><rect x="${x + 1}" y="45" width="11" height="30" rx="3" fill="#111"/></g>` : ''}</svg>`;
}
function dumbbell(weight, unit) {
  const size = 46 + Math.min(44, weight * (unit === 'lb' ? 0.45 : 1) * 1.1), wide = 34 + size * 0.22;
  const head = (x, flip) => `<rect x="${x}" y="${60 - size / 2}" width="${wide}" height="${size}" rx="9" fill="#33333a" ${INK}/><rect x="${flip ? x + wide - 3 : x - 10}" y="${60 - size * 0.36}" width="13" height="${size * 0.72}" rx="5" fill="#55555e" ${INK}/>`;
  return `<svg class="load" viewBox="0 0 320 120" aria-hidden="true"><rect x="112" y="52" width="96" height="16" rx="7" fill="#e4e4e9" ${INK}/>${head(112 - wide, false)}${head(208, true)}
    <g fill="#fff">${weight ? `<text x="${112 - wide / 2}" y="61">${text(weight)}</text><text x="${208 + wide / 2}" y="61">${text(weight)}</text>` : ''}</g></svg>`;
}
function kettlebell(weight, unit) {
  const kilos = unit === 'lb' ? weight * 0.4536 : weight, colour = [...KETTLEBELLS].reverse().find(([size]) => kilos >= size - 1)?.[1] ?? '#33333a';
  return `<svg class="load" viewBox="0 0 320 120" aria-hidden="true"><path d="M138 54c-14-52 58-52 44 0" fill="none" stroke="#111" stroke-width="17"/><path d="M138 54c-14-52 58-52 44 0" fill="none" stroke="${colour}" stroke-width="11.5"/>
    <path d="M126 112a36 36 0 1 1 68 0z" fill="${colour}" ${INK}/><circle cx="160" cy="82" r="17" fill="#fff" ${INK}/><text x="160" y="83" fill="#111">${weight ? text(weight) : ''}</text></svg>`;
}
/** A stack of weights with the pin in it. Machines differ, so it shows how far down, not which plate. */
function stack(weight, unit) {
  const step = unit === 'lb' ? 20 : 10, rows = 12, high = 8.4, pin = weight ? Math.max(1, Math.min(rows, Math.ceil(weight / step / (weight > step * rows ? weight / step / rows : 1)))) : 0;
  const plate = i => `<rect x="104" y="${8 + i * high}" width="112" height="${high - 1.4}" rx="1.5" fill="${i < pin ? '#33333a' : '#fff'}" stroke="#111" stroke-width="1.6"/>`;
  return `<svg class="load" viewBox="0 0 320 120" aria-hidden="true"><path d="M118 0v116M202 0v116" stroke="#111" stroke-width="3"/>${Array.from({ length: rows }, (_, i) => plate(i)).join('')}
    ${pin ? `<g class="pin" transform="translate(0 ${8 + (pin - 0.58) * high})"><path d="M160 0h72" stroke="#111" stroke-width="6"/><path d="M160 0h72" stroke="#ffc414" stroke-width="2.5"/><circle cx="240" cy="0" r="9" fill="#e5352b" ${INK}/></g>` : ''}</svg>`;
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
  if (kind === 'kettlebell') return { kind, svg: kettlebell(weight, unit), words: '' };
  return { kind, svg: stack(weight, unit), words: '' };
}
