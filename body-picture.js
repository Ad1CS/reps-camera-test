// Still pictures of the lit body with the trained muscles in red, from the front and the back. For lists, where a
// moving figure for every row would be far too much for a phone.
import { STUDIO, Figure, loadBody } from './figure.js';
import { POSES, fit, frameAt } from './motions.js';

/** Draws both sides with a WebGL canvas of its own, and gives them as two plain canvases. */
export async function bodySides(main, others, width, height) {
  const { figure, body, canvas } = await open(width, height);
  try { return draw(figure, body, canvas, main, others); } finally { figure.dispose(); }
}
async function open(width, height) {
  const body = await loadBody(), canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return { figure: new Figure(canvas, body), body, canvas };
}
function draw(figure, body, canvas, main, others) {
  const { width, height } = canvas;
  figure.setMuscles(main, others);
  return [0, 180].map(turn => {
    const motion = { ...POSES.stand, view: [turn, 4] }, copy = document.createElement('canvas');
    figure.draw(frameAt(motion, 0, body.skeleton), [], fit(motion, body.skeleton, width / height), STUDIO, 4);
    copy.width = width;
    copy.height = height;
    copy.getContext('2d').drawImage(canvas, 0, 0);
    return copy;
  });
}

const WIDE = 260, HIGH = 420, made = new Map();
let studio = null, closing = 0, queue = Promise.resolve();

/** The address of a picture with both sides. The same muscles are only drawn once. Null if this phone can't draw it. */
export function bodyPicture(main, others) {
  const key = `${[...main].sort()}|${[...others].sort()}`;
  if (!made.has(key)) made.set(key, queue = queue.then(() => paint(main, others)).catch(error => { console.warn('No body picture', error); return null; }));
  return made.get(key);
}
async function paint(main, others) {
  clearTimeout(closing);
  studio ??= await open(WIDE, HIGH);
  const [front, back] = draw(studio.figure, studio.body, studio.canvas, main, others), sheet = document.createElement('canvas');
  sheet.width = 2 * WIDE;
  sheet.height = HIGH;
  const ctx = sheet.getContext('2d');
  ctx.drawImage(front, 0, 0);
  ctx.drawImage(back, WIDE, 0);
  // Phones allow only a few of these at a time, so it goes away when it isn't needed.
  closing = setTimeout(() => { studio?.figure.dispose(); studio = null; }, 3000);
  return URL.createObjectURL(await new Promise(resolve => sheet.toBlob(resolve, 'image/png')));
}
