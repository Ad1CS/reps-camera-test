// A picture of a finished workout to share: the trained muscles, the numbers and the exercises.
import { STUDIO, Figure, loadBody } from './figure.js';
import { POSES, fit, frameAt } from './motions.js';
import { setText } from './setlog.js';

const WIDE = 1080, HIGH = 1350, SIDE = 72, BLUE = '#1463f0', TEXT = '#0b0d12', SOFT = '#626875', TINT = '#eff3fa';
const FONT = '-apple-system, system-ui, "Segoe UI", sans-serif';

/** The body from the front and from the back. */
async function bodies(main, others, width, height) {
  const body = await loadBody(), canvas = document.createElement('canvas'), pictures = [];
  canvas.width = width;
  canvas.height = height;
  const figure = new Figure(canvas, body);
  try {
    figure.setMuscles(main, others);
    for (const turn of [0, 180]) {
      const motion = { ...POSES.stand, view: [turn, 4] }, frame = frameAt(motion, 0, body.skeleton), copy = document.createElement('canvas');
      figure.draw(frame, [], fit(motion, body.skeleton, width / height), STUDIO, 4);
      copy.width = width;
      copy.height = height;
      copy.getContext('2d').drawImage(canvas, 0, 0);
      pictures.push(copy);
    }
  } finally {
    figure.dispose();
  }
  return pictures;
}

export async function makeCard({ name, day, stats, groups, best, main, others }) {
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
  canvas.width = WIDE;
  canvas.height = HIGH;
  const text = (value, x, y, size, { weight = 400, fill = TEXT, align = 'left', room = Infinity } = {}) => {
    ctx.font = `${weight} ${size}px ${FONT}`;
    const wide = ctx.measureText(value).width;
    if (wide > room) ctx.font = `${weight} ${size * room / wide}px ${FONT}`;
    ctx.fillStyle = fill;
    ctx.textAlign = align;
    ctx.fillText(value, x, y);
  };
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, WIDE, HIGH);
  ctx.fillStyle = TINT;
  ctx.fillRect(0, 0, WIDE, 790);
  text(name, SIDE, 142, 78, { weight: 700, room: WIDE - 2 * SIDE });
  text(day, SIDE, 196, 34, { fill: SOFT });
  try {
    const [front, back] = await bodies(main, others, 440, 540);
    ctx.drawImage(front, 84, 226);
    ctx.drawImage(back, WIDE - 84 - 440, 226);
  } catch (error) { console.warn('The card has no body', error); }

  stats.forEach(([number, label], i) => {
    const x = SIDE + i * (WIDE - 2 * SIDE) / 3;
    text(String(number), x, 900, 80, { weight: 650, room: 280 });
    text(label, x, 948, 32, { fill: SOFT });
  });
  const lines = groups.slice(0, groups.length > 5 ? 4 : 5);
  lines.forEach(({ item, sets }, i) => {
    const y = 1034 + i * 54, right = `${sets.length === 1 ? '' : `${sets.length} sets, best `}${setText(sets.reduce((top, set) => (set.weight || 0) > (top.weight || 0) ? set : top))}`;
    text(right, WIDE - SIDE, y, 32, { fill: SOFT, align: 'right' });
    text(item.name, SIDE, y, 32, { weight: 600, room: WIDE - 2 * SIDE - ctx.measureText(right).width - 40 });
  });
  if (groups.length > lines.length) text(`and ${groups.length - lines.length} more`, SIDE, 1034 + lines.length * 54, 32, { fill: SOFT });
  ctx.fillStyle = BLUE;
  ctx.beginPath();
  ctx.arc(SIDE + 15, HIGH - 48, 15, 0, Math.PI * 2);
  ctx.fill();
  text('Reps', SIDE + 44, HIGH - 36, 34, { weight: 700 });
  if (best.length) text(best.length === 1 ? '1 personal best' : `${best.length} personal bests`, WIDE - SIDE, HIGH - 36, 34, { weight: 600, fill: BLUE, align: 'right' });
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
