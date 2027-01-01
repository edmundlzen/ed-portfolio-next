// @ts-nocheck
// The light in one glass case. See bake-light.ts.
import { parentPort, workerData } from "node:worker_threads";

const { data, index, behind, lamps, quality, lit, board, flat, raised } =
  workerData;
const { shared, part, crew } = workerData;
const vertices = data.length / 6;
const own = index.length / 3;
const count = own + behind.length / 9;

// ---- triangles, and a tree of boxes to find them by --------------------------

const T = new Float32Array(count * 9); // a corner, and two edges from it
const stuff = new Uint8Array(count); // 0 plaster, 1 ink, 2 glow, 3 ground, 4 terminal
for (let t = 0; t < count; t++) {
  const p = [0, 1, 2].map((k) =>
    t < own
      ? data.subarray(index[t * 3 + k] * 6, index[t * 3 + k] * 6 + 3)
      : behind.subarray((t - own) * 9 + k * 3, (t - own) * 9 + k * 3 + 3)
  );
  for (let a = 0; a < 3; a++) {
    T[t * 9 + a] = p[0][a];
    T[t * 9 + 3 + a] = p[1][a] - p[0][a];
    T[t * 9 + 6 + a] = p[2][a] - p[0][a];
  }
  if (t >= own) stuff[t] = 4;
  else {
    const v = index[t * 3] * 6;
    const n = Math.hypot(data[v + 3], data[v + 4], data[v + 5]);
    stuff[t] = n > 4.5 ? 3 : n > 2 ? 2 : n < 0.6 ? 1 : 0;
  }
}
const ALBEDO = [0.82, 0.34, 0, 0.82, 0.78];

const order = Uint32Array.from({ length: count }, (_, i) => i);
const low = new Float32Array(count * 3);
const high = new Float32Array(count * 3);
for (let t = 0; t < count; t++)
  for (let a = 0; a < 3; a++) {
    const [p, u, v] = [T[t * 9 + a], T[t * 9 + 3 + a], T[t * 9 + 6 + a]];
    low[t * 3 + a] = p + Math.min(0, u, v);
    high[t * 3 + a] = p + Math.max(0, u, v);
  }
const boxes = new Float32Array(count * 12);
const nodes = new Int32Array(count * 6); // leaf: first, many. else: -, 0, second child
let made = 0;
(function grow(from, to) {
  const n = made++;
  const box = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
  const mid = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
  for (let i = from; i < to; i++)
    for (let a = 0; a < 3; a++) {
      const [l, h] = [low[order[i] * 3 + a], high[order[i] * 3 + a]];
      box[a] = Math.min(box[a], l);
      box[a + 3] = Math.max(box[a + 3], h);
      mid[a] = Math.min(mid[a], l + h);
      mid[a + 3] = Math.max(mid[a + 3], l + h);
    }
  boxes.set(box, n * 6);
  const size = [0, 1, 2].map((a) => mid[a + 3] - mid[a]);
  const axis = size.indexOf(Math.max(...size));
  if (to - from <= 4 || size[axis] < 1e-9) {
    nodes[n * 3] = from;
    nodes[n * 3 + 1] = to - from;
    return n;
  }
  const half = (mid[axis] + mid[axis + 3]) / 2;
  let i = from;
  for (let j = from; j < to; j++) {
    const t = order[j];
    if (low[t * 3 + axis] + high[t * 3 + axis] < half) {
      order[j] = order[i];
      order[i++] = t;
    }
  }
  if (i === from || i === to) i = (from + to) >> 1;
  grow(from, i);
  nodes[n * 3 + 2] = grow(i, to);
  return n;
})(0, count);

const stack = new Int32Array(96);
let [hitT, hitU, hitV] = [0, 0, 0];
// The first thing a ray meets, or -1. With `any`, whether it meets something
// that is not itself a light.
function trace(ox, oy, oz, dx, dy, dz, reach, any) {
  const [ix, iy, iz] = [1 / dx, 1 / dy, 1 / dz];
  let best = reach;
  let found = -1;
  let top = 0;
  stack[top++] = 0;
  while (top) {
    const n = stack[--top];
    const b = n * 6;
    const x0 = (boxes[b] - ox) * ix,
      x1 = (boxes[b + 3] - ox) * ix;
    const y0 = (boxes[b + 1] - oy) * iy,
      y1 = (boxes[b + 4] - oy) * iy;
    const z0 = (boxes[b + 2] - oz) * iz,
      z1 = (boxes[b + 5] - oz) * iz;
    const enter = Math.max(
      x0 < x1 ? x0 : x1,
      y0 < y1 ? y0 : y1,
      z0 < z1 ? z0 : z1,
      0
    );
    const leave = Math.min(
      x0 > x1 ? x0 : x1,
      y0 > y1 ? y0 : y1,
      z0 > z1 ? z0 : z1,
      best
    );
    if (enter > leave + 1e-6) continue;
    const many = nodes[n * 3 + 1];
    if (!many) {
      stack[top++] = nodes[n * 3 + 2];
      stack[top++] = n + 1;
      continue;
    }
    const first = nodes[n * 3];
    for (let i = first; i < first + many; i++) {
      const t = order[i];
      if (any && stuff[t] === 2) continue;
      const k = t * 9;
      const ux = T[k + 3],
        uy = T[k + 4],
        uz = T[k + 5];
      const vx = T[k + 6],
        vy = T[k + 7],
        vz = T[k + 8];
      const px = dy * vz - dz * vy,
        py = dz * vx - dx * vz,
        pz = dx * vy - dy * vx;
      const det = ux * px + uy * py + uz * pz;
      if (det > -1e-14 && det < 1e-14) continue;
      const inv = 1 / det;
      const sx = ox - T[k],
        sy = oy - T[k + 1],
        sz = oz - T[k + 2];
      const u = (sx * px + sy * py + sz * pz) * inv;
      if (u < 0 || u > 1) continue;
      const qx = sy * uz - sz * uy,
        qy = sz * ux - sx * uz,
        qz = sx * uy - sy * ux;
      const v = (dx * qx + dy * qy + dz * qz) * inv;
      if (v < 0 || u + v > 1) continue;
      const at = (vx * qx + vy * qy + vz * qz) * inv;
      if (at < 1e-6 || at >= best) continue;
      if (any) return t;
      best = at;
      found = t;
      hitU = u;
      hitV = v;
    }
  }
  hitT = best;
  return found;
}

// ---- the light ---------------------------------------------------------------

// A broad soft light from high on the left, on this side, and pale air all around
const SUN = [-0.56, 0.62, -0.55];
const SUN_SIZE = 0.13;
const SUN_POWER = 1.12;
const air = (y, z) =>
  (y > 0 ? 0.34 + 0.27 * y : 0.24) + (z < 0 ? -0.08 * z : 0);

const golden = Math.PI * (3 - Math.sqrt(5));
function frame(n) {
  const s = n[2] < 0 ? -1 : 1;
  const a = -1 / (s + n[2]);
  const b = n[0] * n[1] * a;
  return [
    [1 + s * n[0] * n[0] * a, s * b, -s * n[0]],
    [b, s + n[1] * n[1] * a, -n[1]],
  ];
}
const unit = (a) => a.map((v) => v / Math.hypot(...a));
const suns = (() => {
  const n = unit(SUN);
  const [u, v] = frame(n);
  return Array.from({ length: quality.sun }, (_, k) => {
    const r = Math.sqrt((k + 0.5) / quality.sun) * SUN_SIZE;
    const t = k * golden;
    return unit(
      n.map((c, a) => c + u[a] * r * Math.cos(t) + v[a] * r * Math.sin(t))
    );
  });
})();
const bulbs = lamps.map(({ at, power, size = 0.012, toward, spread }) => ({
  at,
  power,
  toward: toward && unit(toward),
  spread: Math.cos(spread ?? 0),
  from: Array.from({ length: quality.lamp }, (_, k) => {
    const y = 1 - (2 * (k + 0.5)) / quality.lamp;
    const r = Math.sqrt(1 - y * y);
    return [Math.cos(k * golden) * r, y, Math.sin(k * golden) * r].map(
      (c, a) => at[a] + c * size
    );
  }),
}));
// The same directions for everybody, so that what error there is is smooth
const spray = (many) =>
  Array.from({ length: many }, (_, k) => {
    const r = Math.sqrt((k + 0.5) / many);
    return [
      Math.cos(k * golden) * r,
      Math.sin(k * golden) * r,
      Math.sqrt(1 - r * r),
    ];
  });
const around = spray(quality.sky);
// What is only on its way somewhere else can be rougher
const rough = spray(Math.min(quality.sky, 128));

const texels = lit.w * lit.h;
const all = vertices + texels;
const P = new Float32Array(all * 3);
const N = new Float32Array(all * 3);
for (let i = 0; i < vertices; i++) {
  const n = unit([data[i * 6 + 3], data[i * 6 + 4], data[i * 6 + 5]]);
  for (let a = 0; a < 3; a++) {
    P[i * 3 + a] = data[i * 6 + a];
    N[i * 3 + a] = n[a];
  }
}
const deep = lit.z1 - lit.z0;
for (let k = 0; k < texels; k++) {
  const x = (((k % lit.w) + 0.5) / lit.w - 0.5) * 2 * lit.x;
  const z = lit.z0 + ((Math.floor(k / lit.w) + 0.5) / lit.h) * deep;
  const on = flat || (Math.abs(x) < 1.13 && z > -0.5 && z < -0.045);
  const up = raised.find(
    ({ from, to }) => x > from[0] && x < to[0] && z > from[2] && z < to[2]
  );
  P.set([x, up ? up.from[1] : on ? 0 : -board, z], (vertices + k) * 3);
  N.set([0, 1, 0], (vertices + k) * 3);
}

const direct = new Float32Array(shared.direct);
let from = new Float32Array(shared.from);
let next = new Float32Array(shared.next);
const buried = new Uint8Array(shared.buried);
const OFF = 0.0007;

// What glows is small, and rays sent everywhere hit it by luck, which shows as
// stains. So some are sent straight at it instead.
const shades = [];
if (!flat) {
  const glowing = [];
  let area = 0;
  for (let t = 0; t < own; t++) {
    if (stuff[t] !== 2) continue;
    const [u, v] = [
      T.subarray(t * 9 + 3, t * 9 + 6),
      T.subarray(t * 9 + 6, t * 9 + 9),
    ];
    area +=
      Math.hypot(
        u[1] * v[2] - u[2] * v[1],
        u[2] * v[0] - u[0] * v[2],
        u[0] * v[1] - u[1] * v[0]
      ) / 2;
    glowing.push([area, t]);
  }
  for (let k = 0; k < (area ? quality.glow : 0); k++) {
    const t = glowing.find(
      ([to]) => to >= ((k + 0.5) / quality.glow) * area
    )[1];
    let [a, b] = [(k * 0.7548777) % 1, (k * 0.5698403) % 1];
    if (a + b > 1) [a, b] = [1 - a, 1 - b];
    const m = index[t * 3] * 6;
    shades.push({
      at: [0, 1, 2].map(
        (c) => T[t * 9 + c] + T[t * 9 + 3 + c] * a + T[t * 9 + 6 + c] * b
      ),
      n: unit([data[m + 3], data[m + 4], data[m + 5]]),
      size: area / quality.glow,
    });
  }
}
function glow(x, y, z, nx, ny, nz) {
  let sum = 0;
  for (const { at, n, size } of shades) {
    const [dx, dy, dz] = [at[0] - x, at[1] - y, at[2] - z];
    const far = Math.hypot(dx, dy, dz);
    const c = (nx * dx + ny * dy + nz * dz) / far;
    const d = -(n[0] * dx + n[1] * dy + n[2] * dz) / far;
    if (c <= 0 || d <= 0) continue;
    if (trace(x, y, z, dx / far, dy / far, dz / far, far - 1e-4, false) < 0)
      sum += (c * d * size) / (Math.PI * far * far + size);
  }
  return Math.min(sum, 1) * 0.9;
}

function straight(i) {
  const [nx, ny, nz] = N.subarray(i * 3, i * 3 + 3);
  const x = P[i * 3] + nx * OFF,
    y = P[i * 3 + 1] + ny * OFF,
    z = P[i * 3 + 2] + nz * OFF;
  let day = 0;
  for (const d of suns) {
    const c = nx * d[0] + ny * d[1] + nz * d[2];
    if (c > 0 && trace(x, y, z, d[0], d[1], d[2], 9, true) < 0) day += c;
  }
  let night = 0;
  for (const { at, power, from, toward, spread } of bulbs) {
    // Too far to matter
    const gone = Math.hypot(at[0] - x, at[1] - y, at[2] - z);
    if (flat && gone > 0.55) continue;
    // Nor in the way of a beam
    let beam = 1;
    if (toward) {
      const along =
        ((x - at[0]) * toward[0] +
          (y - at[1]) * toward[1] +
          (z - at[2]) * toward[2]) /
        gone;
      beam = Math.min(Math.max((along - spread) / (1 - spread) / 0.8, 0), 1);
      beam *= beam * (3 - 2 * beam);
      if (!beam) continue;
    }
    let sum = 0;
    for (const l of from) {
      const dx = l[0] - x,
        dy = l[1] - y,
        dz = l[2] - z;
      const far = Math.hypot(dx, dy, dz);
      const c = (nx * dx + ny * dy + nz * dz) / far;
      if (c > 0 && trace(x, y, z, dx / far, dy / far, dz / far, far, true) < 0)
        sum += (c * 0.02) / (far * far + 0.004);
    }
    night += (sum * power * beam) / from.length;
  }
  direct[i * 2] = (day / suns.length) * SUN_POWER;
  direct[i * 2 + 1] = night + glow(x, y, z, nx, ny, nz);
}

function gather(i, last, around) {
  const n = [N[i * 3], N[i * 3 + 1], N[i * 3 + 2]];
  const [u, v] = frame(n);
  const x = P[i * 3] + n[0] * OFF,
    y = P[i * 3 + 1] + n[1] * OFF,
    z = P[i * 3 + 2] + n[2] * OFF;
  let [day, night, within] = [0, 0, 0];
  for (const [a, b, c] of around) {
    const dx = u[0] * a + v[0] * b + n[0] * c;
    const dy = u[1] * a + v[1] * b + n[1] * c;
    const dz = u[2] * a + v[2] * b + n[2] * c;
    const t = trace(x, y, z, dx, dy, dz, 9, false);
    if (t >= 0 && t < own) {
      // Met from behind: this corner is inside something
      const m = index[t * 3] * 6;
      if (dx * data[m + 3] + dy * data[m + 4] + dz * data[m + 5] > 0) within++;
    }
    if (t < 0) day += air(dy, dz);
    else if (stuff[t] === 2) night += flat ? 0.9 : 0;
    else if (stuff[t] === 4) day += ALBEDO[4] * 0.62;
    else {
      let e0, e1;
      if (stuff[t] === 3) {
        const col = Math.min(
          Math.max(
            Math.floor(((x + dx * hitT) / (2 * lit.x) + 0.5) * lit.w),
            0
          ),
          lit.w - 1
        );
        const row = Math.min(
          Math.max(Math.floor(((z + dz * hitT - lit.z0) / deep) * lit.h), 0),
          lit.h - 1
        );
        const k = (vertices + row * lit.w + col) * 2;
        e0 = last[k];
        e1 = last[k + 1];
      } else {
        const [p, q, r] = index.subarray(t * 3, t * 3 + 3);
        const w = 1 - hitU - hitV;
        e0 = last[p * 2] * w + last[q * 2] * hitU + last[r * 2] * hitV;
        e1 =
          last[p * 2 + 1] * w + last[q * 2 + 1] * hitU + last[r * 2 + 1] * hitV;
      }
      day += ALBEDO[stuff[t]] * e0;
      night += ALBEDO[stuff[t]] * e1;
    }
  }
  buried[i] = within > around.length * 0.3 ? 1 : 0;
  next[i * 2] = direct[i * 2] + day / around.length;
  next[i * 2 + 1] = direct[i * 2 + 1] + night / around.length;
}

// Nobody goes on until everybody is done
const gate = new Int32Array(shared.gate);
function meet() {
  const round = Atomics.load(gate, 1);
  if (Atomics.add(gate, 0, 1) === crew - 1) {
    Atomics.store(gate, 0, 0);
    Atomics.add(gate, 1, 1);
    Atomics.notify(gate, 1);
  } else Atomics.wait(gate, 1, round);
}

for (let i = part; i < all; i += crew) straight(i);
meet();
for (let k = 0; k <= quality.bounces; k++) {
  for (let i = part; i < all; i += crew)
    gather(i, from, k < quality.bounces ? rough : around);
  meet();
  [from, next] = [next, from];
}

// Where one piece is glued onto another, the corners underneath are pitch dark, and
// would darken what shows beside them. They take after their neighbours instead.
if (flat && !part) {
  const hidden = Uint8Array.from(buried);
  for (let round = 0; round < 6; round++) {
    const sum = new Float32Array(vertices * 2);
    const many = new Uint16Array(vertices);
    for (let k = 0; k < index.length; k++) {
      const a = index[k];
      if (!hidden[a]) continue;
      const t = k - (k % 3);
      for (let j = t; j < t + 3; j++) {
        const b = index[j];
        if (hidden[b]) continue;
        sum[a * 2] += from[b * 2];
        sum[a * 2 + 1] += from[b * 2 + 1];
        many[a]++;
      }
    }
    for (let a = 0; a < vertices; a++) {
      if (!hidden[a] || !many[a]) continue;
      from[a * 2] = sum[a * 2] / many[a];
      from[a * 2 + 1] = sum[a * 2 + 1] / many[a];
      hidden[a] = 0;
    }
  }
}

// One bad number would spread as black stains with every bounce
if (!part && from.some((e) => !Number.isFinite(e)))
  throw new Error("Some corner has no light: is there a normal of no length?");

const write = (at, many) => {
  const out = new Uint8Array(many * 2);
  // The day as its square root, and the lamps, which are mostly dark, as their cube
  // root: that leaves more shades for the faint ones
  for (let k = 0; k < out.length; k++) {
    const e = Math.min(from[at * 2 + k] / lit.most, 1);
    out[k] = Math.round((k % 2 ? Math.cbrt(e) : Math.sqrt(e)) * 255);
  }
  return out;
};
parentPort.postMessage(
  part ? null : { corners: write(0, vertices), top: write(vertices, texels) }
);
