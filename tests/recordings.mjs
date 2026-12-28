import fs from 'node:fs';
/** Recordings of the real tracking library watching the test person: { movement, fault, angle, frames }. */
export function clips(model = 'lite') {
  const { keys, clips } = JSON.parse(fs.readFileSync(new URL(`./fixtures/tracker-${model}.json`, import.meta.url)));
  return clips.map(([movement, fault, angle, frames]) => ({
    movement, fault, angle,
    frames: frames.map(row => row && Object.fromEntries(keys.map((key, i) => [key, row[i]]))),
  }));
}
