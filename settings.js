// Preferences and number formats. Kept in this browser only.
const KEY = 'reps-settings';
const COUNTDOWNS = [3, 5, 10];

const defaults = () => ({
  unit: /^en-(US|LR)/.test(globalThis.navigator?.language ?? '') ? 'lb' : 'kg',
  weight: 0, exercise: '', voice: true, sound: false, countdown: 5, clank: true, bar: 0, rest: 120, byHand: true, facing: 'environment', model: 'Fast',
});

function load() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { /* first visit or private browsing */ }
  return { ...defaults(), ...saved };
}

export const settings = load();

export function save(changes) {
  Object.assign(settings, changes);
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* keeps working for this visit */ }
}

export const nextCountdown = () => save({ countdown: COUNTDOWNS[(COUNTDOWNS.indexOf(settings.countdown) + 1) % COUNTDOWNS.length] });

export const STEP = { kg: 2.5, lb: 5 };
const KG_PER_LB = 0.45359237;

/** Accepts "82.5" and "82,5". Empty means bodyweight. Anything else is null. */
export function parseWeight(text) {
  const clean = String(text).trim().replace(',', '.');
  if (clean === '') return 0;
  if (!/^\d+(\.\d+)?$/.test(clean)) return null;
  const value = Math.round(Number(clean) * 100) / 100;
  return value <= 999 ? value : null;
}
export const stepWeight = (weight, steps, unit) => Math.min(999, Math.max(0, weight + steps * STEP[unit]));
export const formatNumber = value => value.toLocaleString(undefined, { maximumFractionDigits: 2, useGrouping: value >= 10_000 });
export const formatWeight = (weight, unit) => weight ? `${formatNumber(weight)} ${unit}` : 'Bodyweight';
export const convert = (weight, from, to) => from === to ? weight : from === 'lb' ? weight * KG_PER_LB : weight / KG_PER_LB;

export function clock(seconds) {
  const total = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}
export const count = (n, one, many = one + 's') => `${formatNumber(n)} ${n === 1 ? one : many}`;
