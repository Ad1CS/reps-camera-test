// The rest between two sets. It keeps running while you move around in the app.
import { make } from './dom.js';
import { clock, save, settings } from './settings.js';
import { beep, say } from './voice.js';

const STEP = 15;
let until = 0, timer = 0;

const left = () => Math.ceil((until - Date.now()) / 1000);
const holders = () => document.querySelectorAll('.rest');

function draw() {
  const seconds = left(), on = until > 0;
  for (const holder of holders()) {
    holder.hidden = !on;
    if (!on) continue;
    if (!holder.childElementCount) {
      const button = (text, label, act) => { const node = make('button', { textContent: text }); node.setAttribute('aria-label', label); node.addEventListener('click', act); return node; };
      holder.append(make('i'), make('b'), make('span'), button('−15', '15 seconds less', () => change(-STEP)), button('+15', '15 seconds more', () => change(STEP)));
    }
    holder.querySelector('b').textContent = seconds > 0 ? clock(seconds) : 'Go';
    holder.querySelector('span').textContent = seconds > 0 ? 'Rest' : 'Rest is over';
    holder.querySelector('i').style.transform = `scaleX(${Math.max(0, Math.min(1, (until - Date.now()) / 1000 / settings.rest))})`;
    holder.classList.toggle('over', seconds <= 0);
  }
}

function tick() {
  draw();
  if (left() > 0) return;
  clearInterval(timer);
  timer = 0;
  if (document.hidden) return;
  beep(880, 0.16);
  setTimeout(() => beep(1175, 0.3), 200);
  say('Rest is over');
}

/** Making it longer or shorter also changes how long the next rest will be. */
function change(seconds) {
  const next = Math.max(STEP, Math.min(600, settings.rest + seconds));
  until = Math.max(Date.now(), until) + (next - settings.rest) * 1000;
  save({ rest: next });
  run();
}
function run() {
  clearInterval(timer);
  timer = setInterval(tick, 200);
  draw();
}

export function startRest() { until = Date.now() + settings.rest * 1000; run(); }
export function stopRest() { until = 0; clearInterval(timer); timer = 0; draw(); }
export const resting = () => until > 0;
document.addEventListener('visibilitychange', () => { if (!document.hidden && timer) draw(); });
