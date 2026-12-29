// Times a position that is held, like a plank. No browser code.
import { MOVEMENTS } from './movements.js';
import { Smoother } from './body.js';

const SETTLE_MS = 500; // the position has to be there this long before the clock starts
const SLIP_MS = 1500; // and gone this long before it stops: a short wobble doesn't end a plank

export class HoldTracker {
  constructor(movement) {
    this.rules = MOVEMENTS[movement].hold ?? [];
    this.smoother = new Smoother(140);
    this.best = null; // { start, end } of the longest hold
    this.now = null;
    this.goodSince = this.badSince = null;
    this.raw = [];
  }

  /** True while the body is in position. Angles that can't be seen are given the benefit of the doubt. */
  #inPosition(m) {
    if (!m) return false;
    let known = !this.rules.length;
    for (const [key, low, high] of this.rules) {
      const value = m[key];
      if (value === null || value === undefined) continue;
      known = true;
      if (value < low || value > high) return false;
    }
    return known;
  }

  update(measured, time) {
    this.raw.push([time, measured]);
    if (this.#inPosition(this.smoother.update(measured, time))) {
      this.badSince = null;
      this.goodSince ??= time;
      if (!this.now && time - this.goodSince >= SETTLE_MS) this.now = { start: this.goodSince, end: time };
      if (this.now) this.now.end = time;
    } else {
      this.badSince ??= time;
      if (!this.now) this.goodSince = null;
      else if (time - this.badSince >= SLIP_MS) this.#stop();
    }
    if (this.now && (!this.best || this.now.end - this.now.start > this.best.end - this.best.start)) this.best = { ...this.now };
    return { holding: !!this.now, seconds: this.now ? (this.now.end - this.now.start) / 1000 : 0 };
  }

  #stop() { this.now = this.goodSince = null; }
  get seconds() { return this.best ? (this.best.end - this.best.start) / 1000 : 0; }
}
