// Counts repetitions in any back-and-forth measurement. No browser code.
//
// It has no fixed angles: it learns where you start and how far you go, so it works for a deep squat, a short
// machine movement and every body type. A rep is: leave the starting position, reach the far end, come back.

const SMOOTH_MS = 90;
const REST_WINDOW_MS = 2500;
const LOST_MS = 1200;
const SHORTEST_MS = 350;
const LONGEST_MS = 15_000;
const HOLD_MS = 400;

export class Counter {
  /**
   * @param rest 'high' if the measurement is largest in the starting position, 'low' if smallest
   * @param swing the smallest change that can be a rep
   * @param startsFar the set can begin at the far end, like a deadlift from the floor
   */
  constructor({ rest = 'high', swing, startsFar = false }) {
    Object.assign(this, { sign: rest === 'high' ? 1 : -1, swing, startsFar });
    this.reps = [];
    this.reset();
  }

  reset() {
    this.phase = 'rest';
    this.recent = [];
    this.value = null;
    this.seenAt = null;
    this.rep = null;
    this.low = null;
    this.first = this.startsFar && !this.reps.length;
  }

  /** The usual size of a rep in this set. */
  get usual() {
    if (!this.reps.length) return 0;
    const ranges = this.reps.map(rep => rep.range).sort((a, b) => a - b);
    return ranges[ranges.length >> 1];
  }

  /** How far into the movement we are, 0 at rest to 1 at the usual far end. */
  get progress() {
    if (this.value === null || !this.recent.length && !this.rep) return 0;
    const top = this.rep?.top ?? this.#top().value;
    return Math.max(0, Math.min(1, (top - this.value) / (this.usual || this.swing * 1.5)));
  }

  #top() { return this.recent.reduce((best, item) => item.value > best.value ? item : best); }

  /** @returns the rep that was just finished, or null */
  update(raw, time, ready = true) {
    if (raw === null || raw === undefined || !Number.isFinite(raw)) {
      // A short gap is normal. After a long one the person has left, so an unfinished rep doesn't count.
      if (this.seenAt !== null && time - this.seenAt > LOST_MS) this.reset();
      return null;
    }
    const signed = raw * this.sign;
    const before = this.value;
    this.value = before === null ? signed : before + (signed - before) * (1 - Math.exp(-(time - this.seenAt) / SMOOTH_MS));
    this.seenAt = time;
    const { value } = this;

    if (this.phase === 'rest') {
      this.recent.push({ value, time, ready });
      while (time - this.recent[0].time > REST_WINDOW_MS) this.recent.shift();
      if (this.first) {
        const pulled = this.#firstPull(time);
        if (pulled) return pulled;
      }
      const last = this.reps.at(-1);
      const top = this.#top();
      // The last rep really ends when the starting position is reached, slightly after it was counted.
      if (last && time - last.counted < 700 && value > last.endValue) Object.assign(last, { end: time, endValue: value });
      if (top.value - value > Math.max(this.swing * 0.45, this.usual * 0.3)) {
        // It began when the measurement was last near the top.
        const near = [...this.recent].reverse().find(item => top.value - item.value < this.swing * 0.15) ?? top;
        this.phase = 'moving';
        this.rep = { start: near.time, hard: time, top: top.value, low: value };
        this.recent = [];
        this.first = false;
      }
      return null;
    }

    const { rep } = this;
    if (value < rep.low) Object.assign(rep, { low: value, hard: time });
    const range = rep.top - rep.low;
    if (time - rep.start > LONGEST_MS) {
      // Not a rep: a new position, like sitting down between sets.
      this.phase = 'rest';
      this.rep = null;
      this.recent = [{ value, time }];
      return null;
    }
    if (value < rep.low + range * 0.7 || value - rep.low < this.swing * 0.4) return null;
    this.phase = 'rest';
    this.rep = null;
    this.recent = [{ value, time }];
    if (range < Math.max(this.swing, this.usual * 0.45) || time - rep.start < SHORTEST_MS) return null;
    return this.#finish({ start: rep.start, hard: rep.hard, end: time, range, endValue: value, counted: time });
  }

  /** The first pull of a set that starts at the far end: up from the floor until it stops rising. */
  #firstPull(time) {
    const low = this.recent.reduce((best, item) => item.value < best.value ? item : best);
    const range = this.value - low.value;
    const settled = this.recent.filter(item => time - item.time < 260);
    const moving = this.value - settled[0].value > this.swing * 0.12;
    // It has to be a position that was held, not one passed through while getting ready.
    const held = this.recent.filter(item => item.ready && item.value - low.value < this.swing * 0.4);
    if (held.length < 3 || held.at(-1).time - held[0].time < HOLD_MS) return null;
    if (range < this.swing || moving || this.recent.at(-1).time - low.time < SHORTEST_MS) return null;
    this.first = false;
    this.recent = [{ value: this.value, time }];
    return this.#finish({ start: held.at(-1).time, hard: held.at(-1).time, end: time, range, endValue: this.value, counted: time });
  }

  #finish(rep) {
    this.reps.push(rep);
    return rep;
  }
}
