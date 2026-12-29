// A picture of a finished workout to share: its shape, the numbers and the exercises.
import { exerciseName, setsText } from './friends-data.js';
import { paint } from './shape.js';

const WIDE = 1080, HIGH = 1350, SIDE = 72, GREEN = '#0c5a3d', RED = '#e0482f', TEXT = '#14201b', SOFT = '#5b6a63', LINE = '#dfe3e0';
const FONT = '-apple-system, system-ui, "Segoe UI", sans-serif', HEAD = '"DIN Alternate", Bahnschrift, -apple-system, system-ui, sans-serif';

export async function makeCard({ name, day, stats, groups, unit }) {
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d'), room = WIDE - 2 * SIDE;
  canvas.width = WIDE;
  canvas.height = HIGH;
  const text = (value, x, y, size, { fill = TEXT, align = 'left', head = false, most = Infinity } = {}) => {
    const font = head ? HEAD : FONT, weight = head ? 700 : 400;
    ctx.font = `${weight} ${size}px ${font}`;
    const wide = ctx.measureText(value).width;
    if (wide > most) ctx.font = `${weight} ${size * most / wide}px ${font}`;
    ctx.fillStyle = fill;
    ctx.textAlign = align;
    ctx.fillText(value, x, y);
  };
  const rule = y => { ctx.fillStyle = LINE; ctx.fillRect(SIDE, y, room, 2); };
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, WIDE, HIGH);
  text(day, SIDE, 116, 36, { fill: SOFT });
  text(name, SIDE, 200, 88, { head: true, most: room });
  paint(ctx, groups, { x: SIDE, y: 262, wide: room, high: 330, font: `400 30px ${FONT}`, colours: { plain: GREEN, best: RED, next: LINE, label: SOFT } });
  stats.forEach(([label, value], i) => {
    const x = SIDE + [0, 0.44, 0.66][i] * room;
    text(label, x, 736, 32, { fill: SOFT });
    text(String(value), x, 794, 54, { head: true, most: [0.42, 0.2, 0.34][i] * room });
  });
  const lines = groups.slice(0, groups.length > 6 ? 5 : 6);
  lines.forEach(({ exercise, sets }, i) => {
    const y = 902 + i * 58, right = setsText(sets, unit), best = sets.some(set => set.best);
    rule(y - 40);
    text(right, WIDE - SIDE, y, 32, { fill: best ? RED : SOFT, align: 'right' });
    text(exerciseName(exercise), SIDE, y, 32, { most: room - ctx.measureText(right).width - 40 });
  });
  if (groups.length > lines.length) { const y = 902 + lines.length * 58; rule(y - 40); text(`and ${groups.length - lines.length} more`, SIDE, y, 32, { fill: SOFT }); }
  text('Reps', SIDE, HIGH - 48, 44, { head: true, fill: GREEN });
  const bests = groups.reduce((sum, { sets }) => sum + sets.filter(set => set.best).length, 0);
  if (bests) text(bests === 1 ? '1 new best' : `${bests} new bests`, WIDE - SIDE, HIGH - 48, 36, { fill: RED, align: 'right' });
  return new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
}

/** Opens the share menu of the phone, or downloads the file where there isn't one. */
export async function shareFile(file) {
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; } catch (error) { if (error.name === 'AbortError') return; }
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}
export async function shareCard(workout) {
  const blob = await makeCard(workout);
  await shareFile(new File([blob], `${workout.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`, { type: 'image/png' }));
}
