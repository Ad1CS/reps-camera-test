// The moving figure: plays an exercise or a victory pose, turns when dragged, pauses when tapped. There is only one,
// and it moves from screen to screen, because every WebGL picture costs a phone a lot of memory.
import { colourOf, rgb } from './colours.js';
import { Figure, LIGHT, loadBody } from './figure.js';
import { CHEERS, MOTIONS, fit, frameAt, position } from './motions.js';
import { lowersFirst } from './movements.js';

const PAUSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 5.5v13M15.5 5.5v13"/></svg>';
const PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.5 4.5v15l12-7.5z" fill="currentColor"/></svg>';
const still = matchMedia('(prefers-reduced-motion: reduce)');
const REP_MS = 3700, QUICK_MS = 2000;

/** The weights are painted in a colour that stands out from the ground behind them. */
const WEIGHTS = { yellow: '#2f7df6', blue: '#ffc414', green: '#ffc414', orange: '#2f7df6', pink: '#ffc414', cyan: '#ffc414' };
export const paint = colour => ({ ...LIGHT, ink: [0.067, 0.067, 0.075], cloth: [0.2, 0.2, 0.225], metal: [0.9, 0.9, 0.92], pad: [0.24, 0.24, 0.27], plate: rgb(WEIGHTS[colour]), kettlebell: rgb(WEIGHTS[colour]), dumbbell: [0.27, 0.27, 0.3], red: [0.93, 0.2, 0.15], pink: [0.98, 0.69, 0.65] });

class Player {
  constructor() {
    this.playing = !still.matches;
    this.slow = false;
    this.canvas = document.createElement('canvas');
    this.canvas.setAttribute('role', 'img');
    this.button = document.createElement('button');
    this.button.className = 'playing';
    this.button.addEventListener('click', () => this.toggle());
    this.pace = document.createElement('button');
    this.pace.className = 'pace';
    this.pace.addEventListener('click', () => { this.slow = !this.slow; this.#showButtons(); });
    this.breath = document.createElement('span');
    this.breath.className = 'breath';
    this.breath.setAttribute('aria-hidden', 'true');
    this.#listen();
  }

  /** Shows an exercise from library.js inside `holder`. `onReady(true)` once it's drawn, `onReady(false)` if it can't be. */
  exercise(holder, exercise, onReady, { controls = true } = {}) {
    const motion = MOTIONS[exercise.id];
    // A deadlift from the floor starts at the bottom, others of its kind at the top.
    const rises = motion && exercise.movement === 'hinge' && motion.body(1).hips[1] > motion.body(0).hips[1] + 0.05;
    return this.#show(holder, { motion, controls, onReady, colour: colourOf(exercise), muscles: [[exercise.muscle], exercise.others], lowers: lowersFirst(exercise.movement) && !rises,
      label: `How to do a ${exercise.name.toLowerCase()}. Use the left and right arrow keys to see it from another side.` });
  }

  /** Celebrates. The muscles that worked are still red. */
  cheer(holder, exercise, onReady, name = 'flex') {
    return this.#show(holder, { motion: CHEERS[name], controls: false, onReady, colour: colourOf(exercise), muscles: exercise ? [[exercise.muscle], exercise.others] : [[], []], cheering: true, label: 'The figure celebrates' });
  }

  async #show(holder, scene) {
    const visit = this.visit = (this.visit ?? 0) + 1;
    Object.assign(this, { scene: null, holder, swing: 0, spin: 0, phase: 0, last: null, camera: null, entered: 0 });
    // Each screen starts playing, unless the phone is set to less motion.
    this.playing = !still.matches;
    holder.replaceChildren(this.canvas, ...(scene.controls ? [this.breath, this.pace, this.button] : []));
    this.canvas.tabIndex = scene.controls ? 0 : -1;
    this.canvas.setAttribute('aria-label', scene.label);
    this.#showButtons();
    try {
      if (!scene.motion) throw new Error('No motion');
      const body = await loadBody();
      if (visit !== this.visit) return;
      this.figure ??= new Figure(this.canvas, body);
      this.body = body;
      this.figure.setMuscles(...scene.muscles);
      this.paint = paint(scene.colour);
      this.scene = scene;
      this.#resize();
      this.#draw();
      scene.onReady(true);
      this.#run();
    } catch (error) {
      console.warn('The animation can’t be shown', error);
      if (visit === this.visit) scene.onReady(false);
    }
  }

  stop() {
    this.visit = (this.visit ?? 0) + 1;
    this.scene = null;
    cancelAnimationFrame(this.loop);
    this.loop = 0;
  }

  toggle() {
    this.playing = !this.playing;
    this.#showButtons();
    this.#run();
  }

  #showButtons() {
    this.button.innerHTML = this.playing ? PAUSE : PLAY;
    this.button.setAttribute('aria-label', this.playing ? 'Pause' : 'Play');
    this.pace.textContent = this.slow ? '½×' : '1×';
    this.pace.setAttribute('aria-label', 'Slow motion');
    this.pace.setAttribute('aria-pressed', this.slow);
    this.breath.textContent = '';
  }

  #listen() {
    const { canvas } = this;
    let from = null, moved = false, before = null;
    canvas.addEventListener('pointerdown', event => { from = { x: event.clientX, swing: this.swing }; before = { x: event.clientX, time: event.timeStamp }; moved = false; this.spin = 0; canvas.setPointerCapture(event.pointerId); });
    canvas.addEventListener('pointermove', event => {
      if (!from) return;
      const far = event.clientX - from.x;
      if (Math.abs(far) > 6) moved = true;
      if (!moved) return;
      this.#look(from.swing - far * 0.6);
      // Remembered so that a flick keeps turning after the finger has left.
      const seconds = (event.timeStamp - before.time) / 1000;
      if (seconds > 0.01) { this.spin = this.spin * 0.4 - (event.clientX - before.x) * 0.6 / seconds * 0.6; before = { x: event.clientX, time: event.timeStamp }; }
    });
    canvas.addEventListener('pointerup', event => {
      if (from && !moved && this.scene?.controls) this.toggle();
      if (event.timeStamp - (before?.time ?? 0) > 90 || still.matches) this.spin = 0;
      this.spin = Math.max(-700, Math.min(700, this.spin));
      from = null;
      if (this.spin) this.#run();
    });
    // The page scrolled instead.
    canvas.addEventListener('pointercancel', () => { from = null; this.spin = 0; });
    canvas.addEventListener('keydown', event => {
      if (event.key === ' ' || event.key === 'Enter') this.toggle();
      else if (event.key === 'ArrowLeft') this.#look(this.swing + 15);
      else if (event.key === 'ArrowRight') this.#look(this.swing - 15);
      else return;
      event.preventDefault();
    });
    canvas.addEventListener('webglcontextlost', event => { event.preventDefault(); this.figure = null; this.scene?.onReady(false); });
    canvas.addEventListener('webglcontextrestored', () => { if (this.scene) this.#show(this.holder, this.scene); });
    new ResizeObserver(() => { if (this.scene && this.#resize()) this.#draw(); }).observe(canvas);
    this.visible = true;
    new IntersectionObserver(([entry]) => { this.visible = entry.isIntersecting; this.#run(); }).observe(canvas);
    document.addEventListener('visibilitychange', () => this.#run());
  }

  #look(swing) {
    this.swing = swing;
    this.entered = 1;
    this.holder.dispatchEvent(new CustomEvent('turned'));
    if (this.scene && !this.loop) this.#draw();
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
    const { body, canvas } = this, { motion, lowers, cheering } = this.scene, [turn, tilt] = motion.view;
    // It turns into place once when the page opens.
    const arrive = still.matches || cheering ? 0 : (1 - this.entered) ** 3 * 50, view = turn + this.swing + arrive;
    if (this.camera?.turn !== view) this.camera = fit({ ...motion, view: [view, tilt] }, body.skeleton, canvas.width / canvas.height);
    const { t, doing } = cheering ? { t: this.phase, doing: 'cheer' } : position(this.phase, { lowers, quick: motion.quick });
    this.#tell(doing);
    // Working muscles glow while they lift.
    this.glow = (this.glow ?? 0) + ((doing === 'lift' || doing === 'hold' ? 1 : 0) - (this.glow ?? 0)) * 0.12;
    const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k), colours = { ...this.paint, red: mix(this.paint.red, [1, 0.3, 0.12], this.glow), pink: mix(this.paint.pink, [1, 0.5, 0.42], this.glow) };
    const frame = frameAt(motion, t, body.skeleton, this.phase, doing === 'lower' ? 1 : 0);
    this.figure.draw(frame, frame.things, this.camera, colours, (this.sharp ?? 1) * 1.55);
  }

  /** When to breathe: in on the way down, out on the way up. */
  #tell(doing) {
    const text = !this.playing || this.scene.motion.quick ? '' : { lower: 'Breathe in', lift: 'Breathe out' }[doing];
    if (text !== undefined && this.breath.textContent !== text) this.breath.textContent = text;
  }

  #run() {
    cancelAnimationFrame(this.loop);
    this.loop = 0;
    this.last = null;
    if (!this.scene || !(this.playing || this.spin) || !this.visible || document.hidden) return;
    const tick = now => {
      const passed = this.last === null ? 0 : Math.min(now - this.last, 100);
      this.last = now;
      if (this.playing) this.phase = (this.phase + passed / (this.scene.motion.lasts ?? (this.scene.motion.quick ? QUICK_MS : REP_MS)) * (this.slow ? 0.5 : 1)) % 1;
      this.entered = Math.min(1, this.entered + passed / 900);
      this.swing += this.spin * passed / 1000;
      this.spin *= Math.exp(-passed / 380);
      if (Math.abs(this.spin) < 4) this.spin = 0;
      this.#draw();
      this.loop = this.playing || this.spin ? requestAnimationFrame(tick) : 0;
    };
    this.loop = requestAnimationFrame(tick);
  }
}

let player = null;
export const figure = () => player ??= new Player();
export const stopFigure = () => player?.stop();
