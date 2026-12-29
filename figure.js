// Draws the body and the equipment in 3D, as a flat ink drawing. WebGL 2.
//
// Everything is drawn twice, the second time slightly larger, inside out and in ink. What sticks out around the edges
// becomes the outline. The lamps in the shaders are for a lit version, they're off when light starts with 0.
import { BODY } from './body-map.js';
import { look } from './figure-camera.js';
import { Skeleton, add, norm, sub } from './pose.js';

const BODY_VERTEX = `
layout(location=0) in vec4 place;
layout(location=1) in vec4 normal;
layout(location=2) in uvec4 bone;
layout(location=3) in vec4 weight;
layout(location=4) in vec4 chart;
uniform vec4 bones[114];
uniform mat4 view;
uniform vec2 outline;
out vec4 onChart; out vec3 rest; flat out int kind; out float extra; out float height; out vec3 facing;
void main() {
  vec4 at = vec4(place.xyz * 2.047938, 1.); // 32767 / 16000
  vec3 p = vec3(0.), n = vec3(0.);
  for (int i = 0; i < 4; i++) {
    int b = int(bone[i]) * 3;
    vec4 x = bones[b], y = bones[b + 1], z = bones[b + 2];
    p += weight[i] * vec3(dot(x, at), dot(y, at), dot(z, at));
    n += weight[i] * vec3(dot(x.xyz, normal.xyz), dot(y.xyz, normal.xyz), dot(z.xyz, normal.xyz));
  }
  facing = n;
  gl_Position = view * vec4(p, 1.);
  vec2 push = (view * vec4(n, 0.)).xy;
  gl_Position.xy += normalize(push + 1e-6) * outline * gl_Position.w;
  onChart = chart; rest = normal.xyz; kind = int(round(normal.w * 127.)); extra = place.w * 2.047938; height = at.y;
}`;
const BODY_FRAGMENT = `
in vec4 onChart; in vec3 rest; flat in int kind; in float extra; in float height; in vec3 facing;
uniform vec3 eye; uniform vec4 lamps;
uniform sampler2D chartImage, lineImage;
uniform vec3 ink, paper, cloth, red, pink;
uniform float thick;
out vec4 colour;
void main() {
  // The front of the map is the left half of the picture, the back the right half. Both are always read,
  // or there would be a seam where they meet.
  float front = step(-.04, rest.z);
  vec3 seen = kind < 2 ? mix(texture(chartImage, onChart.zw), texture(chartImage, onChart.xy), front).rgb : vec3(0.);
  float farFront = 1. - texture(lineImage, onChart.xy).r, farBack = 1. - texture(lineImage, onChart.zw).r;
  // How much of the map one pixel covers. 102.4: the picture is 1024 wide and its brightness falls over 10 of those.
  float widthFront = 51.2 * (length(dFdx(onChart.xy)) + length(dFdy(onChart.xy))), widthBack = 51.2 * (length(dFdx(onChart.zw)) + length(dFdy(onChart.zw)));
  vec3 base = kind == 1 ? cloth : paper;
  float strength = kind == 1 ? .8 : 1.;
  base = mix(base, pink, seen.b * strength);
  base = mix(base, red, seen.g * strength);
  // Lines keep the same thickness on the screen, however the surface is stretched or turned.
  float line = 0.;
  if (kind == 0) { float far = mix(farBack, farFront, front), wide = mix(widthBack, widthFront, front); line = (1. - smoothstep(thick * .22, thick * .22 + 1., far / max(wide, 1e-5))) * .7 * (1. - smoothstep(.35, .8, far)); }
  if (kind == 1) line = 1. - smoothstep(thick * .5, thick * .5 + 1., extra / max(fwidth(extra), 1e-6));
  if (kind == 3) line = (1. - smoothstep(thick * .3, thick * .3 + 1., abs(extra - .022) / max(fwidth(extra), 1e-6))) * .9;
  colour = vec4(mix(base, ink, line * lamps.y) * light(normalize(facing), eye, lamps, kind == 0 || kind == 2 ? 1. : .6), 1.);
}`;
const THING_VERTEX = `
layout(location=0) in vec3 place;
layout(location=1) in vec3 normal;
layout(location=2) in vec2 rim;
uniform mat4 view, model;
uniform vec2 outline;
out vec2 edge; out vec3 facing;
void main() {
  gl_Position = view * model * vec4(place, 1.);
  vec3 n = mat3(model) * normal / max(vec3(1e-6), vec3(dot(model[0].xyz, model[0].xyz), dot(model[1].xyz, model[1].xyz), dot(model[2].xyz, model[2].xyz)));
  n = model[0].xyz * normal.x / dot(model[0].xyz, model[0].xyz) + model[1].xyz * normal.y / dot(model[1].xyz, model[1].xyz) + model[2].xyz * normal.z / dot(model[2].xyz, model[2].xyz);
  gl_Position.xy += normalize((view * vec4(n, 0.)).xy + 1e-6) * outline * gl_Position.w;
  edge = rim; facing = normalize(n);
}`;
const THING_FRAGMENT = `
in vec2 edge; in vec3 facing;
uniform vec3 ink, fill, eye; uniform vec4 lamps;
uniform vec3 rings;
uniform float thick;
out vec4 colour;
float line(float value, float at) { return 1. - smoothstep(thick - .5, thick + .5, abs(value - at) / max(fwidth(value), 1e-6)); }
void main() {
  vec2 e = abs(edge);
  float l = max(line(e.x, 1.), line(e.y, 1.));
  if (edge.y == 0.) for (int i = 0; i < 3; i++) if (rings[i] > 0.) l = max(l, line(e.x, rings[i]) * .8);
  colour = vec4(mix(fill, ink, l * lamps.z) * light(normalize(facing), eye, lamps, 1.), 1.);
}`;
/** Studio light: a large lamp above to one side, a weaker one opposite, and a bright rim. */
const LIGHT_CODE = `
vec3 light(vec3 n, vec3 eye, vec4 lamps, float shine) {
  if (lamps.x == 0.) return vec3(1.);
  vec3 side = normalize(vec3(eye.z, 0., -eye.x)), key = normalize(eye * .55 + side * -.75 + vec3(0., .95, 0.)), fillLamp = normalize(eye * .5 + side * .9 + vec3(0., .1, 0.));
  float a = max(dot(n, key), 0.), b = max(dot(n, fillLamp), 0.), rim = pow(1. - max(dot(n, eye), 0.), 3.5);
  float soft = .40 + .20 * (n.y * .5 + .5) + .50 * a + .16 * b;
  float gloss = pow(max(dot(n, normalize(key + eye)), 0.), 26.) * .13 * shine;
  return mix(vec3(1.), vec3(soft + gloss) + rim * lamps.w, lamps.x);
}`;
const INK_FRAGMENT = 'uniform vec3 ink; out vec4 colour; void main() { colour = vec4(ink, 1.); }';

// ---------- Shapes for the equipment ----------

/** A cylinder along y from -1 to 1, radius 1. */
function cylinder(sides = 28) {
  const p = [], n = [], e = [], t = [];
  const put = (place, normal, rim) => { p.push(...place); n.push(...normal); e.push(...rim); return p.length / 3 - 1; };
  const round = i => { const a = i / sides * Math.PI * 2; return [Math.cos(a), Math.sin(a)]; };
  for (let i = 0; i <= sides; i++) for (const y of [-1, 1]) { const [x, z] = round(i); put([x, y, z], [x, y, z], [0, y]); }
  for (let i = 0; i < sides; i++) t.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2);
  for (const y of [-1, 1]) {
    const middle = put([0, y, 0], [0, y, 0], [0, 0]), first = middle + 1;
    for (let i = 0; i <= sides; i++) { const [x, z] = round(i); put([x, y, z], [x, y, z], [1, 0]); }
    for (let i = 0; i < sides; i++) t.push(middle, ...(y > 0 ? [first + i + 1, first + i] : [first + i, first + i + 1]));
  }
  return { p, n, e, t };
}
/** A box with rounded edges, `size` in metres. */
function pad([w, h, d], r) {
  const p = [], n = [], e = [], t = [], N = 9;
  const half = [w / 2, h / 2, d / 2], core = half.map(v => Math.max(v - r, 0.0001));
  for (const [axis, sign] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]]) {
    const u = (axis + 1) % 3, v = (axis + 2) % 3, start = p.length / 3;
    // Points gather near the edges, where the surface bends.
    const place = i => { const x = i / (N - 1) * 2 - 1; return Math.sign(x) * (1 - (1 - Math.abs(x)) ** 1.8); };
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const q = [0, 0, 0];
      q[axis] = sign * half[axis]; q[u] = place(i) * half[u]; q[v] = place(j) * half[v];
      const inner = q.map((x, k) => Math.max(-core[k], Math.min(core[k], x))), out = norm(sub(q, inner));
      p.push(...add(inner, out, r)); n.push(...out); e.push(0.5, 0.5);
    }
    for (let i = 0; i + 1 < N; i++) for (let j = 0; j + 1 < N; j++) {
      const a = start + i * N + j, b = a + 1, c = a + N, f = c + 1;
      t.push(...(sign > 0 ? [a, c, f, a, f, b] : [a, f, c, a, b, f]));
    }
  }
  return { p, n, e, t };
}
function ball(rows = 14, sides = 22) {
  const p = [], n = [], e = [], t = [];
  for (let r = 0; r <= rows; r++) for (let i = 0; i <= sides; i++) {
    const a = Math.PI * r / rows, b = i / sides * Math.PI * 2, v = [Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)];
    p.push(...v); n.push(...v); e.push(0.5, 0.5);
  }
  for (let r = 0; r < rows; r++) for (let i = 0; i < sides; i++) { const a = r * (sides + 1) + i, b = a + sides + 1; t.push(a, a + 1, b + 1, a, b + 1, b); }
  return { p, n, e, t };
}
/** A ring in the x-y plane, `part` of a full circle, thickness `r` of its radius. */
function hoop(r, part = 1, steps = 26, sides = 10) {
  const p = [], n = [], e = [], t = [];
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps - 0.5) * part * Math.PI * 2 + Math.PI / 2, c = [Math.cos(a), Math.sin(a), 0];
    for (let j = 0; j <= sides; j++) {
      const b = j / sides * Math.PI * 2, v = [c[0] * Math.cos(b), c[1] * Math.cos(b), Math.sin(b)];
      p.push(...add(c, v, r)); n.push(...v); e.push(0.5, 0.5);
    }
  }
  for (let i = 0; i < steps; i++) for (let j = 0; j < sides; j++) { const a = i * (sides + 1) + j, b = a + sides + 1; t.push(a, b, b + 1, a, b + 1, a + 1); }
  return { p, n, e, t };
}

// ---------- The renderer ----------

let loading = null;
/** The body, downloaded once: { skeleton, header, points, corners, lines }. */
export function loadBody(folder = '') {
  return loading ??= (async () => {
    const lines = new Image();
    lines.src = `${folder}muscles.png`;
    const [response] = await Promise.all([fetch(`${folder}figure.bin`), lines.decode()]);
    if (!response.ok) throw new Error(`figure ${response.status}`);
    return { ...readBody(await response.arrayBuffer()), lines };
  })().catch(error => { loading = null; throw error; });
}
export function readBody(data) {
  const size = new DataView(data).getUint32(0, true), header = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, size)));
  const start = 4 + size;
  return { header, skeleton: new Skeleton(header), points: new Uint8Array(data, start, header.points * 28), corners: new Uint8Array(data, start + header.points * 28, header.corners * 2) };
}

/**
 * Ink on white, with the working muscles in green: `red` is the main one and `pink` the others, as the shaders call them.
 * light: how strong the lamps are, how dark the lines between the muscles and on the equipment, and the bright rim.
 * outline: thickness of the ink outline, 1 for normal.
 */
export const INK = {
  ink: [0.08, 0.125, 0.106], paper: [1, 1, 1], cloth: [0.87, 0.895, 0.88], metal: [1, 1, 1], pad: [0.95, 0.96, 0.955],
  plate: [1, 1, 1], dumbbell: [1, 1, 1], kettlebell: [1, 1, 1],
  red: [0.27, 0.62, 0.47], pink: [0.76, 0.89, 0.83], light: [0, 0.9, 1, 0], outline: 1,
};

export class Figure {
  /** @throws if the browser can't draw it */
  constructor(canvas, body) {
    const gl = this.gl = canvas.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: false });
    if (!gl) throw new Error('No WebGL 2');
    this.canvas = canvas;
    this.body = body;
    this.shapes = new Map();
    this.programs = { body: this.#program(BODY_VERTEX, BODY_FRAGMENT), bodyInk: this.#program(BODY_VERTEX, INK_FRAGMENT), thing: this.#program(THING_VERTEX, THING_FRAGMENT), thingInk: this.#program(THING_VERTEX, INK_FRAGMENT) };
    this.#loadPoints();
    this.chart = gl.createTexture();
    this.lines = gl.createTexture();
    this.#picture(this.lines, body.lines);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
  }

  #program(vertex, fragment) {
    const { gl } = this, program = gl.createProgram();
    for (const [type, code] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, `#version 300 es\nprecision highp float; precision highp int;\n${type === gl.FRAGMENT_SHADER ? LIGHT_CODE : ''}${code}`);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    const places = {};
    return { program, at: name => name in places ? places[name] : (places[name] = gl.getUniformLocation(program, name)) };
  }

  #loadPoints() {
    const { gl, body } = this;
    this.bodyArray = gl.createVertexArray();
    gl.bindVertexArray(this.bodyArray);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, body.points, gl.STATIC_DRAW);
    [[4, gl.SHORT, true, 0], [4, gl.BYTE, true, 8], [4, gl.UNSIGNED_BYTE, null, 12], [4, gl.UNSIGNED_BYTE, true, 16], [4, gl.UNSIGNED_SHORT, true, 20]].forEach(([count, type, unit, at], i) => {
      gl.enableVertexAttribArray(i);
      if (unit === null) gl.vertexAttribIPointer(i, count, type, 28, at);
      else gl.vertexAttribPointer(i, count, type, unit, 28, at);
    });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, body.corners, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
  }

  /** Which muscles are red: the main ones in green on the map, the others in blue. */
  setMuscles(main, others = []) {
    const { gl } = this, size = Math.min(2048, gl.getParameter(gl.MAX_TEXTURE_SIZE)), canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const pen = canvas.getContext('2d');
    pen.fillStyle = '#000';
    pen.fillRect(0, 0, size, size);
    pen.scale(size / 1448, size / 1448);
    pen.lineJoin = 'round';
    const paint = (d, colour, width) => { const path = new Path2D(d); pen.fillStyle = pen.strokeStyle = colour; pen.lineWidth = width; pen.fill(path); pen.stroke(path); };
    for (const side of ['front', 'back']) for (const [muscle, d] of Object.entries(BODY[side])) {
      const colour = main.includes(muscle) ? '#0f0' : others.includes(muscle) ? '#00f' : null;
      if (colour) paint(d, colour, 22);
    }
    // They reach to the edge of the body, but not into their neighbours.
    for (const side of ['front', 'back']) for (const [muscle, d] of Object.entries(BODY[side])) if (!main.includes(muscle) && !others.includes(muscle)) paint(d, '#000', 9);
    for (const side of ['front', 'back']) for (const muscle of main) if (BODY[side][muscle]) paint(BODY[side][muscle], '#0f0', 9);
    this.#picture(this.chart, canvas);
    canvas.width = canvas.height = 0;
  }

  #picture(texture, source) {
    const { gl } = this;
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const sharp = gl.getExtension('EXT_texture_filter_anisotropic');
    if (sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  }

  #shape(key, make) {
    if (this.shapes.has(key)) return this.shapes.get(key);
    const { gl } = this, { p, n, e, t } = make(), array = gl.createVertexArray();
    gl.bindVertexArray(array);
    [[p, 3], [n, 3], [e, 2]].forEach(([values, count], i) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(values), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, count, gl.FLOAT, false, 0, 0);
    });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(t), gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    const shape = { array, corners: t.length };
    this.shapes.set(key, shape);
    return shape;
  }

  /**
   * camera: { turn, tilt (degrees), at: [x, y, z], distance, zoom }
   * things: equipment from gear.js. line: outline thickness in pixels of the canvas.
   */
  draw({ matrices }, things, camera, colours, line = 2.5) {
    const { gl, canvas, programs } = this;
    if (gl.isContextLost()) return;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const view = look(camera, canvas.width / canvas.height), outline = [line * 2 / canvas.width, line * 2 / canvas.height];
    const a = camera.turn * Math.PI / 180, b = camera.tilt * Math.PI / 180, eye = [Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)], how = colours.light ?? [0, 1, 1, 0];
    const colour = (program, names) => names.forEach(name => gl.uniform3fv(program.at(name), colours[name]));

    for (const inked of line * (colours.outline ?? 1) > 0.05 ? [false, true] : [false]) {
      // The inside of the shorts can be seen, so the fill has two sides. The ink stays behind it.
      if (inked) { gl.enable(gl.CULL_FACE); gl.cullFace(gl.FRONT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 6); } else { gl.disable(gl.CULL_FACE); gl.disable(gl.POLYGON_OFFSET_FILL); }
      const body = inked ? programs.bodyInk : programs.body;
      gl.useProgram(body.program);
      gl.uniformMatrix4fv(body.at('view'), false, view);
      gl.uniform4fv(body.at('bones'), matrices);
      gl.uniform2fv(body.at('outline'), inked ? outline.map(v => v * (colours.outline ?? 1)) : [0, 0]);
      if (!inked) { gl.uniform3fv(body.at('eye'), eye); gl.uniform4fv(body.at('lamps'), how); }
      colour(body, inked ? ['ink'] : ['ink', 'paper', 'cloth', 'red', 'pink']);
      if (!inked) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.chart); gl.uniform1i(body.at('chartImage'), 0); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.lines); gl.uniform1i(body.at('lineImage'), 1); gl.activeTexture(gl.TEXTURE0); gl.uniform1f(body.at('thick'), line); }
      gl.bindVertexArray(this.bodyArray);
      gl.drawElements(gl.TRIANGLES, this.body.header.corners, gl.UNSIGNED_SHORT, 0);

      const thing = inked ? programs.thingInk : programs.thing;
      gl.useProgram(thing.program);
      gl.uniformMatrix4fv(thing.at('view'), false, view);
      gl.uniform3fv(thing.at('ink'), colours.ink);
      gl.uniform1f(thing.at('thick'), line * 0.8);
      for (const item of things) {
        const shape = this.#shapeOf(item), thin = item.thin ?? 1;
        gl.uniformMatrix4fv(thing.at('model'), false, item.model);
        gl.uniform2fv(thing.at('outline'), inked ? outline.map(v => v * thin * (colours.outline ?? 1)) : [0, 0]);
        if (!inked) { gl.uniform3fv(thing.at('eye'), eye); gl.uniform4fv(thing.at('lamps'), how); gl.uniform3fv(thing.at('fill'), colours[item.fill ?? 'metal']); gl.uniform3fv(thing.at('rings'), item.rings ?? [0, 0, 0]); }
        gl.bindVertexArray(shape.array);
        gl.drawElements(gl.TRIANGLES, shape.corners, gl.UNSIGNED_SHORT, 0);
      }
    }
    gl.bindVertexArray(null);
  }

  #shapeOf({ shape, size, round = 0.02, part = 1 }) {
    if (shape === 'pad') return this.#shape(`pad ${size.map(v => v.toFixed(3))} ${round}`, () => pad(size, round));
    if (shape === 'hoop') return this.#shape(`hoop ${size} ${part}`, () => hoop(size, part));
    return this.#shape(shape, shape === 'ball' ? ball : cylinder);
  }

  dispose() { this.gl.getExtension('WEBGL_lose_context')?.loseContext(); }
}
