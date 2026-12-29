// A copy of everything except the videos, as a file the user keeps, and back again.
import * as store from './store.js';
import * as workouts from './workouts.js';
import { settings } from './settings.js';

const KIND = 'reps-backup';

/** Turns saved sets into plain data. Pictures and videos are far too big for this. */
export const pack = (sets, more = {}) => JSON.stringify({ kind: KIND, version: 1, made: new Date().toISOString(), sets: sets.map(({ thumb, ...set }) => set), ...more });
/** Checks a file and returns what's in it. */
export function unpack(text) {
  let data;
  try { data = JSON.parse(text); } catch { throw new Error('This isn’t a Reps backup.'); }
  if (data?.kind !== KIND || !Array.isArray(data.sets)) throw new Error('This isn’t a Reps backup.');
  const good = data.sets.filter(set => typeof set?.id === 'string' && Number.isFinite(set.createdAt) && Array.isArray(set.reps) && Number.isFinite(set.weight));
  return { ...data, sets: good.map(set => ({ ...set, thumb: null, video: false })) };
}

export async function makeBackup() {
  const text = pack(await store.all(), { own: workouts.own(), past: workouts.past(), unit: settings.unit });
  const day = new Date(), name = `reps-backup-${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}.json`;
  return new File([text], name, { type: 'application/json' });
}
/** Adds what's missing. Sets that are already here stay as they are, with their videos. @returns how many were added */
export async function readBackup(file) {
  const { sets, own, past } = unpack(await file.text()), here = new Set((await store.all()).map(set => set.id));
  const missing = sets.filter(set => !here.has(set.id));
  for (const set of missing) await store.add(set, null);
  workouts.restore({ own: Array.isArray(own) ? own : [], past: Array.isArray(past) ? past : [] });
  return missing.length;
}
