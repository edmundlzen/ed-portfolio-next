// The building and the scenes in the cases, ready to be drawn. There are a million
// triangles in them, so they are made in a worker of their own.

import { MODEL, ROOM, STUFF } from "./layout";
import { OUTSIDE, STEPS, sizeOf, type Model, type Part } from "./lod";
import { office, posts } from "./office";
import { scenes } from "./scenes";

// A third less to send, and to read on every frame
function packed(data: Float32Array) {
  const many = data.length / 6;
  const out = new Float32Array(many * 4);
  const bytes = new Int8Array(out.buffer);
  for (let i = 0; i < many; i++) {
    out.set(data.subarray(i * 6, i * 6 + 3), i * 4);
    const [x = 0, y = 0, z = 0] = data.subarray(i * 6 + 3, i * 6 + 6);
    const stuff = Math.hypot(x, y, z) || 1;
    bytes.set(
      [x / stuff, y / stuff, z / stuff, stuff / STUFF.ground].map((v) =>
        Math.round(Math.min(Math.max(v, -1), 1) * 127)
      ),
      i * 16 + 12
    );
  }
  return out;
}

function sorted(
  from: { data: number[]; index: number[] },
  parts: { from: number; count: number }[],
  // Cuts a part up by where the middle of each piece is, and how large it is
  cell: (x: number, z: number, size: number) => number = () => 0
): Model {
  const data = Float32Array.from(from.data);
  const index = Uint32Array.from(from.index);
  const many = data.length / 6;
  // Corners that share a triangle are of one piece
  const root = new Uint32Array(many).map((_, i) => i);
  const find = (i: number) => {
    while (root[i] !== i) i = root[i] = root[root[i] as number] as number;
    return i;
  };
  for (let i = 0; i < index.length; i += 3) {
    const a = find(index[i] as number);
    root[find(index[i + 1] as number)] = a;
    root[find(index[i + 2] as number)] = a;
  }
  const low = new Float32Array(many * 3).fill(Infinity);
  const high = new Float32Array(many * 3).fill(-Infinity);
  for (let i = 0; i < many; i++) {
    const r = find(i) * 3;
    for (let c = 0; c < 3; c++) {
      const v = data[i * 6 + c] as number;
      if (v < (low[r + c] as number)) low[r + c] = v;
      if (v > (high[r + c] as number)) high[r + c] = v;
    }
  }
  const across = (r: number, c: number) =>
    (high[r + c] as number) - (low[r + c] as number);
  const sizeAt = (r: number) =>
    Math.hypot(across(r, 0), across(r, 1), across(r, 2));
  // The first step at which a piece is there
  const step = (size: number) => {
    let k = Math.max(Math.ceil(3 * Math.log2(8 / Math.max(size, 1e-6))), 0);
    while (k < STEPS - 1 && sizeOf(k) > size) k++;
    return Math.min(k, STEPS - 1);
  };
  const out = new Uint32Array(index.length);
  return {
    data: packed(data),
    index: out,
    parts: parts.flatMap(({ from, count }) => {
      const cells = new Map<number, number[]>(); // their triangles
      for (let t = from; t < from + count; t += 3) {
        const r = find(index[t] as number) * 3;
        const middle = (c: number) => (low[r + c] as number) + across(r, c) / 2;
        const which = cell(middle(0), middle(2), sizeAt(r));
        const all = cells.get(which);
        if (all) all.push(t);
        else cells.set(which, [t]);
      }
      let start = from;
      return Array.from(cells.keys())
        .sort((a, b) => a - b)
        .map((which) => {
          const all = cells.get(which) as number[];
          const steps = new Uint32Array(STEPS);
          const [least, most] = [Array(3), Array(3)] as [number[], number[]];
          least.fill(Infinity);
          most.fill(-Infinity);
          const ks = all.map((t) => {
            const r = find(index[t] as number) * 3;
            for (let c = 0; c < 3; c++) {
              least[c] = Math.min(least[c] as number, low[r + c] as number);
              most[c] = Math.max(most[c] as number, high[r + c] as number);
            }
            const k = step(sizeAt(r));
            steps[k] += 3;
            return k;
          });
          const next = new Uint32Array(STEPS);
          for (let k = 1; k < STEPS; k++) {
            next[k] = steps[k - 1] as number;
            steps[k] += steps[k - 1] as number;
          }
          all.forEach((t, i) => {
            const k = ks[i] as number;
            out.set(index.subarray(t, t + 3), start + (next[k] as number));
            next[k] += 3;
          });
          const [x, y, z] = least.map(
            (v, c) => (v + (most[c] as number)) / 2
          ) as [number, number, number];
          const r =
            Math.hypot(...least.map((v, c) => (most[c] as number) - v)) / 2;
          const part: Part = { from: start, steps, which, ball: [x, y, z, r] };
          start += all.length * 3;
          return part;
        });
    }),
  };
}

// The building in blocks: what stands outside it first, then the rest. What is
// larger than a block is always drawn.
const BLOCK = 20; // metres
export const building = (): Model => {
  const model = sorted(
    office,
    [{ from: 0, count: office.index.length }],
    (x, z, size) => {
      const [mx, mz] = [x / MODEL.scale, z / MODEL.scale + ROOM.near];
      const big = size / MODEL.scale > BLOCK * 2.5;
      // The way in belongs to what is seen through the door as well
      const way = Math.abs(mx) < 3.6 && mz < 14.5;
      const outside = mz < 11 || way || size / MODEL.scale > 200;
      const block = big
        ? 0
        : 1 +
          Math.floor((mx + 100) / BLOCK) +
          12 * Math.floor((Math.min(mz, 60) + 100) / BLOCK);
      return (outside ? 0 : OUTSIDE) + block;
    }
  );
  return { ...model, posts };
};
export function inCases() {
  const all = scenes();
  return sorted(all, all.parts);
}
