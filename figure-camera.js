import { add, cross, norm } from './pose.js';

/** The camera as a matrix: turn 0 sees the person from the front, 90 from their left. */
export function look({ turn, tilt = 8, at, distance = 6, zoom = 1 }, shape) {
  const a = turn * Math.PI / 180, b = tilt * Math.PI / 180;
  const back = [Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)], eye = add(at, back, distance);
  const right = norm(cross([0, 1, 0], back)), up = cross(back, right), near = 0.5, far = 20, f = zoom * distance;
  const row = (axis, k) => [axis[0] * k, axis[1] * k, axis[2] * k, -(axis[0] * eye[0] + axis[1] * eye[1] + axis[2] * eye[2]) * k];
  const x = row(right, f / shape), y = row(up, f), w = row(back, -1), z = row(back, -(far + near) / (far - near));
  z[3] -= 2 * far * near / (far - near);
  return new Float32Array([0, 1, 2, 3].flatMap(c => [x[c], y[c], z[c], w[c]]));
}
