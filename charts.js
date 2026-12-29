// Two small charts: a line over time and bars per week. One colour, few lines, and the numbers on touch.
import { make } from './dom.js';

const HIGH = 190, TOP = 14, BOTTOM = 26, SIDE = 40;
const svg = (tag, attributes = {}, text) => { const node = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const key in attributes) node.setAttribute(key, attributes[key]); if (text !== undefined) node.textContent = text; return node; };

/** Three or four round numbers that cover the values. */
export function ticks(low, high) {
  const span = Math.max(high - low, high * 0.1, 1), rough = span / 3, power = 10 ** Math.floor(Math.log10(rough)), step = [1, 2, 2.5, 5, 10].map(n => n * power).find(n => n >= rough);
  const from = Math.max(0, Math.floor(low / step) * step), list = [];
  for (let at = from; list.length < 2 || at < high + step * 0.999; at += step) list.push(Math.round(at * 1000) / 1000);
  return list;
}

/** The shared frame: grid, labels, the line that says what is touched, and the same numbers as a table. */
function frame(holder, points, { format, axis = format, unit, words, scale }) {
  const wide = Math.max(260, holder.clientWidth), chart = svg('svg', { viewBox: `0 0 ${wide} ${HIGH}`, width: wide, height: HIGH, role: 'img', 'aria-label': words });
  const y = value => HIGH - BOTTOM - (value - scale[0]) / (scale.at(-1) - scale[0]) * (HIGH - BOTTOM - TOP);
  for (const value of scale) chart.append(svg('line', { x1: SIDE, x2: wide, y1: y(value), y2: y(value), class: value === scale[0] ? 'base' : 'grid' }), svg('text', { x: SIDE - 8, y: y(value), class: 'left' }, axis(value)));
  const reading = make('p', { className: 'reading' }), show = i => { const point = points[i]; reading.replaceChildren(make('b', { textContent: format(point.value) }), ` ${unit}`, make('span', { textContent: point.label })); };
  const table = make('details', {}, make('summary', { textContent: 'Show as table' }), make('table', {}, ...[...points].reverse().map(point => make('tr', {}, make('td', { textContent: point.label }), make('td', { textContent: `${format(point.value)} ${unit}` })))));
  holder.replaceChildren(reading, chart, table);
  return { wide, chart, y, show };
}
/** Calls `pick(index)` with the point nearest to the finger. */
function touch(chart, places, pick) {
  const at = event => { const box = chart.getBoundingClientRect(), x = (event.clientX - box.left) * chart.viewBox.baseVal.width / box.width; pick(places.reduce((best, place, i) => Math.abs(place - x) < Math.abs(places[best] - x) ? i : best, 0)); };
  chart.addEventListener('pointerdown', at);
  chart.addEventListener('pointermove', at);
}

/** points: [{ at: time, value, label, short }], oldest first */
export function lineChart(holder, points, options) {
  const values = points.map(({ value }) => value), scale = ticks(Math.min(...values), Math.max(...values)), { wide, chart, y, show } = frame(holder, points, { ...options, scale });
  const first = points[0].at, span = Math.max(points.at(-1).at - first, 1), left = SIDE + 10, x = at => points.length === 1 ? (left + wide) / 2 : left + (at - first) / span * (wide - left - 10);
  const places = points.map(({ at }) => x(at));
  const guide = svg('line', { y1: TOP, y2: HIGH - BOTTOM, class: 'guide' }), dot = svg('circle', { r: 5, class: 'dot' });
  chart.append(guide);
  if (points.length > 1) chart.append(svg('path', { d: `M${points.map((point, i) => `${places[i].toFixed(1)} ${y(point.value).toFixed(1)}`).join('L')}`, class: 'line' }));
  // A dot for every day only while they don't run into each other.
  if (points.length < 16) for (const [i, point] of points.entries()) chart.append(svg('circle', { cx: places[i], cy: y(point.value), r: 3, class: 'small' }));
  chart.append(dot, svg('text', { x: places[0], y: HIGH - 6, class: points.length > 1 ? 'start' : 'middle' }, points[0].short));
  if (points.length > 1) chart.append(svg('text', { x: places.at(-1), y: HIGH - 6, class: 'end' }, points.at(-1).short));
  const pick = i => { for (const key of ['x1', 'x2']) guide.setAttribute(key, places[i]); dot.setAttribute('cx', places[i]); dot.setAttribute('cy', y(points[i].value)); show(i); };
  touch(chart, places, pick);
  pick(points.length - 1);
}

/** points: [{ value, label, short }] */
export function barChart(holder, points, options) {
  const scale = ticks(0, Math.max(...points.map(({ value }) => value), 3)).map(value => Math.round(value)), { wide, chart, y, show } = frame(holder, points, { ...options, scale: [...new Set(scale)] });
  const each = (wide - SIDE) / points.length, bar = Math.min(26, each - 8), places = points.map((_, i) => SIDE + each * (i + 0.5));
  const bars = points.map((point, i) => {
    const left = places[i] - bar / 2, top = y(point.value), base = HIGH - BOTTOM, r = Math.min(4, base - top);
    const node = svg('path', { d: point.value ? `M${left} ${base}V${top + r}q0 ${-r} ${r} ${-r}H${left + bar - r}q${r} 0 ${r} ${r}V${base}z` : '', class: 'bar' });
    chart.append(node, ...(i % 2 === points.length % 2 ? [] : [svg('text', { x: places[i], y: HIGH - 6, class: 'middle' }, point.short)]));
    return node;
  });
  const pick = i => { bars.forEach((node, k) => node.classList.toggle('on', k === i)); show(i); };
  touch(chart, places, pick);
  pick(points.length - 1);
}
