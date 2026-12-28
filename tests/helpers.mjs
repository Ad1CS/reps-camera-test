import { JOINTS } from '../form.js';

/** Turns the demo figure into the body points the tracking library would report, seen from `angle` degrees. */
export function body(pose, { angle, noise = 0, hideFar = false, kneesIn = 0, feet = 0.14 }) {
  const world = [], visibility = [];
  const put = (name, point, side) => {
    const far = side < 0;
    const width = { shoulder: 0.18, elbow: 0.2, wrist: 0.2, hip: 0.1, knee: 0.14 - kneesIn, ankle: feet }[name];
    const z = side * width, a = angle * Math.PI / 180, jitter = () => (Math.random() - 0.5) * 2 * noise;
    const index = JOINTS[name + (far ? 'R' : 'L')];
    world[index] = { x: point.x * Math.sin(a) + z * Math.cos(a) + jitter(), y: -point.y + jitter(), z: point.x * Math.cos(a) - z * Math.sin(a) + jitter() };
    visibility[index] = hideFar && far ? 0.1 : 0.95;
  };
  for (const side of [1, -1]) {
    for (const name of ['shoulder', 'elbow', 'wrist', 'hip']) put(name, pose[name], side);
    put('knee', side < 0 && pose.backKnee || pose.knee, side);
    put('ankle', side < 0 && pose.backAnkle || pose.ankle, side);
  }
  return [world, visibility];
}
