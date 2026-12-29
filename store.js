// Saved sets, in this browser's own database. Videos sit in a separate table so the list loads quickly.
let opening;

function open() {
  return opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('reps', 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('sets', { keyPath: 'id' });
      request.result.createObjectStore('videos', { keyPath: 'id' });
    };
    request.onsuccess = () => {
      // Lets a newer version of the app in another tab upgrade the database.
      request.result.onversionchange = () => { request.result.close(); opening = null; };
      resolve(request.result);
    };
    request.onerror = () => { opening = null; reject(request.error); };
  });
}

async function run(tables, mode, work) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const action = db.transaction(tables, mode);
    const request = work(...tables.map(table => action.objectStore(table)));
    action.oncomplete = () => resolve(request?.result);
    action.onabort = action.onerror = event => reject(friendly(action.error ?? event.target?.error));
  });
}

const friendly = error => error?.name === 'QuotaExceededError'
  ? new Error('Your phone is out of space for this page. Delete old sets, then try again.')
  : error ?? new Error('The set couldn’t be saved on this phone.');

// Safari can't store files in private browsing, only plain data. These two convert between them.
const pack = async value => value instanceof Blob ? { packed: await value.arrayBuffer(), type: value.type } : value;
const unpack = value => value?.packed ? new Blob([value.packed], { type: value.type }) : value;

/**
 * `set` is everything about a set; `video` is { blob, frames }: the recording and the body measurements, or null for
 * a set that was only written down.
 */
export async function add(set, video) {
  if (!video) return void await run(['sets'], 'readwrite', sets => sets.put({ ...set, video: false }));
  // The video goes first and on its own. When Safari refuses a file (in a private tab), a step that also stores
  // something else never ends, and everything after it waits forever.
  const write = blob => run(['videos'], 'readwrite', videos => videos.put({ id: set.id, ...video, blob }));
  let { thumb } = set;
  try {
    await write(video.blob);
  } catch (error) {
    if (/out of space/.test(error.message)) throw error;
    await write(await pack(video.blob));
    thumb = await pack(thumb);
  }
  try {
    await run(['sets'], 'readwrite', sets => sets.put({ ...set, thumb }));
  } catch (error) {
    await run(['videos'], 'readwrite', videos => videos.delete(set.id)).catch(() => {});
    throw error;
  }
}
export async function update(set) {
  try {
    await run(['sets'], 'readwrite', sets => sets.put(set));
  } catch {
    const thumb = await pack(set.thumb);
    await run(['sets'], 'readwrite', sets => sets.put({ ...set, thumb }));
  }
}
const revive = set => set && { ...set, thumb: unpack(set.thumb) };
export const get = async id => revive(await run(['sets'], 'readonly', sets => sets.get(id)));
export async function video(id) {
  const found = await run(['videos'], 'readonly', videos => videos.get(id));
  return found && { ...found, blob: unpack(found.blob) };
}
export const all = async () => (await run(['sets'], 'readonly', sets => sets.getAll())).map(revive).sort((a, b) => b.createdAt - a.createdAt);
export const remove = id => run(['sets', 'videos'], 'readwrite', (sets, videos) => { sets.delete(id); videos.delete(id); });
export const removeAll = () => run(['sets', 'videos'], 'readwrite', (sets, videos) => { sets.clear(); videos.clear(); });

/** Asks the browser not to clear the videos when space runs low. */
export async function protect() {
  try { return await navigator.storage?.persist?.() ?? false; } catch { return false; }
}
