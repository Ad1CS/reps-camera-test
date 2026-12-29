// Who is signed in on this phone, and the one way to talk to the friends server. Without an account nothing is sent.
import { SERVER } from './server.js';

const KEYS = { account: 'reps-account', shared: 'reps-shared', feed: 'reps-feed', invite: 'reps-invite' };
const read = key => { try { return JSON.parse(localStorage.getItem(KEYS[key])); } catch { return null; } };
const write = (key, value) => { try { if (value === null) localStorage.removeItem(KEYS[key]); else localStorage.setItem(KEYS[key], JSON.stringify(value)); } catch { /* keeps working for this visit */ } };

let account = read('account'), shared = read('shared') ?? {};

/** { id, name } or null */
export const me = () => account?.me ?? null;
export function signIn({ token, me }) {
  forget();
  account = { token, me };
  write('account', account);
}
export function rename(person) { account = { ...account, me: person }; write('account', account); }
/** Forgets the account on this phone. Workouts and videos stay. */
export function forget() {
  account = null;
  shared = {};
  for (const key of Object.keys(KEYS)) write(key, null);
}

/** Things worth keeping between visits: the first page of the 'feed', and the 'invite' that is still open. */
export const kept = key => read(key);
export const keep = (key, value) => write(key, value);

/** How many sets of a workout were shared, or 0. Keys are made in friends-data.js. */
export const sharedSets = key => shared[key] ?? 0;
export const sharedKeys = () => Object.keys(shared);
export function markShared(key, sets) {
  if (sets) shared[key] = sets; else delete shared[key];
  write('shared', shared);
}

/** One request. Throws an error whose message can be shown. */
export async function ask(method, path, body) {
  const token = account?.token;
  let response;
  try {
    response = await fetch(SERVER + path, {
      method, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout?.(15_000),
      headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(body ? { 'content-type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  } catch {
    throw new Error(navigator.onLine === false ? 'You’re offline. Friends need an internet connection, everything else works without.' : 'Can’t reach the server. Check your connection and try again.');
  }
  const data = await response.json().catch(() => ({}));
  // Signed out from another phone.
  if (response.status === 401 && token && token === account?.token) forget();
  if (!response.ok) throw Object.assign(new Error(data.error ?? 'Something went wrong. Please try again.'), { status: response.status });
  return data;
}
