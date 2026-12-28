// The moving figure on an exercise page: plays one rep after another, turns when dragged, pauses when tapped.
import { DARK, Figure, LIGHT, loadBody } from './figure.js';
import { MOTIONS, fit, frameAt } from './motions.js';

const REP_MS = 3300, QUICK_MS = 2300;
const PAUSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 5.5v13M15.5 5.5v13"/></svg>';
const PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.5 4.5v15l12-7.5z" fill="currentColor"/></svg>';
const dark = matchMedia('(prefers-color-scheme: dark)'), still = matchMedia('(prefers-reduced-motion: reduce)');

const ease = v => (1 - Math.cos(v * Math.PI)) / 2;
/** Where in the movement a rep is: there, a short hold, back a little slower, a short rest. */
export function position(phase) {
  if (phase < 0.38) return ease(phase / 0.38);
  if (phase < 0.47) return 1;
  if (phase < 0.9) return ease(1 - (phase - 0.47) / 0.43);
  return 0;
}

export class Player {
  /** `holder` gets a canvas and a button. `onReady(true)` once something is drawn, `onReady(false)` if it can't be. */
  constructor(holder, onReady) {
    this.holder = holder;
    this.onReady = onReady;
    this.playing = !still.matches;
    this.canvas = document.createElement('canvas');
    this.canvas.tabIndex = 0;
    this.canvas.setAttribute('role', 'img');
    this.button = document.createElement('button');
    this.button.addEventListener('click', () => this.toggle());
    holder.replaceChildren(this.canvas, this.button);
    this.#listen();
    this.#showButton();
  }

  /** Shows an exercise from library.js. */
  async show(exercise) {
    const turn = this.turn = (this.turn ?? 0) + 1;
    this.exercise = null;
    this.motion = MOTIONS[exercise.id];
    this.swing = 0;
    this.camera = null;
    this.phase = 0;
    this.last = null;
    this.canvas.setAttribute('aria-label', `How to do a ${exercise.name.toLowerCase()}. Use the left and right arrow keys to see it from another side.`);
    try {
      if (!this.motion) throw new Error(`No motion for ${exercise.id}`);
      const body = await loadBody();
      if (turn !== this.turn) return;
      this.figure ??= new Figure(this.canvas, body);
      this.body = body;
      this.figure.setMuscles([exercise.muscle], exercise.others);
      this.exercise = exercise;
      this.#resize();
      this.#draw();
      this.onReady(true);
      this.#run();
    } catch (error) {
      console.warn('The animation can’t be shown', error);
      if (turn === this.turn) this.onReady(false);
    }
  }

  stop() {
    this.turn = (this.turn ?? 0) + 1;
    this.exercise = null;
    cancelAnimationFrame(this.loop);
    this.loop = 0;
  }

  toggle() {
    this.playing = !this.playing;
    this.#showButton();
    this.#run();
  }

  #showButton() {
    this.button.innerHTML = this.playing ? PAUSE : PLAY;
    this.button.setAttribute('aria-label', this.playing ? 'Pause' : 'Play');
  }

  #listen() {
    const { canvas } = this;
    let from = null, moved = false;
    canvas.addEventListener('pointerdown', event => { from = { x: event.clientX, swing: this.swing }; moved = false; canvas.setPointerCapture(event.pointerId); });
    canvas.addEventListener('pointermove', event => {
      if (!from) return;
      const far = event.clientX - from.x;
      if (Math.abs(far) > 6) moved = true;
      if (moved) this.#look(from.swing - far * 0.6);
    });
    canvas.addEventListener('pointerup', () => { if (from && !moved) this.toggle(); from = null; });
    // The page scrolled instead.
    canvas.addEventListener('pointercancel', () => { from = null; });
    canvas.addEventListener('keydown', event => {
      if (event.key === ' ' || event.key === 'Enter') this.toggle();
      else if (event.key === 'ArrowLeft') this.#look(this.swing + 15);
      else if (event.key === 'ArrowRight') this.#look(this.swing - 15);
      else return;
      event.preventDefault();
    });
    canvas.addEventListener('webglcontextlost', event => { event.preventDefault(); this.figure = null; this.onReady(false); });
    canvas.addEventListener('webglcontextrestored', () => { if (this.exercise) this.show(this.exercise); });
    new ResizeObserver(() => { if (this.exercise && this.#resize()) this.#draw(); }).observe(canvas);
    this.visible = true;
    new IntersectionObserver(([entry]) => { this.visible = entry.isIntersecting; this.#run(); }).observe(canvas);
    document.addEventListener('visibilitychange', () => this.#run());
    dark.addEventListener('change', () => this.exercise && this.#draw());
  }

  #look(swing) {
    this.swing = swing;
    this.camera = null;
    this.holder.dispatchEvent(new CustomEvent('turned'));
    if (this.exercise && !this.loop) this.#draw();
  }

  #resize() {
    const { canvas } = this, sharp = Math.min(devicePixelRatio || 1, 3), width = Math.round(canvas.clientWidth * sharp), height = Math.round(canvas.clientHeight * sharp);
    if (!width || !height || (canvas.width === width && canvas.height === height)) return false;
    canvas.width = width;
    canvas.height = height;
    this.sharp = sharp;
    this.camera = null;
    return true;
  }

  #draw() {
    if (!this.figure || !this.canvas.width) return;
    const { motion, body, canvas } = this, [turn, tilt] = motion.view;
    this.camera ??= fit({ ...motion, view: [turn + this.swing, tilt] }, body.skeleton, canvas.width / canvas.height);
    const frame = frameAt(motion, position(this.phase), body.skeleton, this.phase);
    this.figure.draw(frame, frame.things, this.camera, dark.matches ? DARK : LIGHT, (this.sharp ?? 1) * 1.35);
  }

  #run() {
    cancelAnimationFrame(this.loop);
    this.loop = 0;
    this.last = null;
    if (!this.exercise || !this.playing || !this.visible || document.hidden) return;
    const tick = now => {
      if (this.last !== null) this.phase = (this.phase + Math.min(now - this.last, 100) / (this.motion.quick ? QUICK_MS : REP_MS)) % 1;
      this.last = now;
      this.#draw();
      this.loop = requestAnimationFrame(tick);
    };
    this.loop = requestAnimationFrame(tick);
  }
}
