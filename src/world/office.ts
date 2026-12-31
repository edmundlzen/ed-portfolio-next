import {
  BUILDING,
  CANOPY,
  CAR,
  DOORWAY,
  LAMPS,
  LOT,
  MODEL,
  ROOM,
} from "./layout";
import { type V3 } from "./mesh";
import { Place } from "./scenes";
import { sedan } from "./sedan";

// The building, as somebody would make it: white card, a knife and a lot of
// evenings. Everything here is a piece that was cut out and glued in, down to the
// chairs. It is as symmetrical as a thing can be, and nobody is there.
//
// Written in the building's own metres, and made at MODEL.scale. The light on it
// is worked out beforehand: `npm run bake -- office` after any change.

const S = MODEL.scale;
const at = (x: number, y: number, z: number): V3 => [
  x * S,
  y * S,
  (z - ROOM.near) * S,
];

export interface Lamp {
  at: V3;
  power: number;
}
export const lamps: Lamp[] = [];

const p = new Place([0, -9, 0], false);
const box = (
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number
) => p.box(at(x0, y0, z0), at(x1, y1, z1));
const lamp = (x: number, y: number, z: number, power: number) =>
  lamps.push({ at: at(x, y, z), power });

// The same every time
let seed = 7;
const roll = () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
const between = (a: number, b: number) => a + (b - a) * roll();

const { w, storey, floors, bay, face, front, rooms, back } = BUILDING;
const TOP = storey * floors;
const THICK = 0.35; // half a floor

// ---- furniture, for a floor at y ---------------------------------------------

function chair(x: number, y: number, z: number, away = 1) {
  p.ink(() => {
    box(x - 0.24, y + 0.42, z - 0.24, x + 0.24, y + 0.5, z + 0.24);
    box(x - 0.24, y + 0.5, z + 0.2 * away, x + 0.24, y + 1, z + 0.27 * away);
    box(x - 0.05, y, z - 0.05, x + 0.05, y + 0.42, z + 0.05);
  });
}
function desk(x: number, y: number, z: number, wide = 1.7) {
  box(x - wide / 2, y + 0.7, z - 0.4, x + wide / 2, y + 0.78, z + 0.4);
  for (const s of [-1, 1])
    box(
      x + s * (wide / 2 - 0.08) - 0.05,
      y,
      z - 0.36,
      x + s * (wide / 2 - 0.08) + 0.05,
      y + 0.7,
      z + 0.36
    );
}
function computer(x: number, y: number, z: number) {
  box(x - 0.28, y + 0.84, z - 0.18, x + 0.28, y + 1.3, z + 0.2);
  box(x - 0.16, y + 0.78, z - 0.12, x + 0.16, y + 0.84, z + 0.14);
}
function plant(x: number, y: number, z: number, size = 1) {
  p.tube(
    at(x, y, z),
    at(x, y + 0.45 * size, z),
    0.2 * size * S,
    0.27 * size * S,
    8
  );
  for (let k = 0; k < 7; k++) {
    const a = k * 2.4;
    const out = (0.25 + 0.45 * roll()) * size;
    const up = y + (1.1 + 0.6 * roll()) * size;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    p.ink(() =>
      p.sheet(
        at(x, y + 0.4 * size, z),
        at(
          x + c * out * 0.6 - s * 0.13 * size,
          up - 0.25,
          z + s * out * 0.6 + c * 0.13 * size
        ),
        at(x + c * out, up, z + s * out),
        at(
          x + c * out * 0.6 + s * 0.13 * size,
          up - 0.25,
          z + s * out * 0.6 - c * 0.13 * size
        )
      )
    );
  }
}
function shelves(x0: number, x1: number, y: number) {
  const z = rooms;
  const count = Math.max(1, Math.round((x1 - x0) / 1.2));
  for (let k = 0; k <= count; k++) {
    const x = x0 + ((x1 - x0) * k) / count;
    box(x - 0.04, y, z - 0.45, x + 0.04, y + 2.9, z);
  }
  for (let j = 0; j <= 5; j++)
    box(x0, y + 0.1 + j * 0.56, z - 0.42, x1, y + 0.16 + j * 0.56, z);
  // Books are cut in runs, not one by one
  for (let j = 0; j < 5; j++)
    for (let k = 0; k < count; k++) {
      if (roll() < 0.15) continue;
      const a = x0 + ((x1 - x0) * k) / count + 0.08;
      const b = a + between(0.35, (x1 - x0) / count - 0.16);
      const make = () =>
        box(
          a,
          y + 0.16 + j * 0.56,
          z - 0.4,
          b,
          y + between(0.48, 0.62) + j * 0.56,
          z - 0.06
        );
      if (roll() < 0.4) p.ink(make);
      else make();
    }
}
function sofa(x: number, y: number, z: number, wide = 2.4) {
  box(x - wide / 2, y + 0.12, z - 0.42, x + wide / 2, y + 0.45, z + 0.42);
  box(x - wide / 2, y + 0.45, z + 0.16, x + wide / 2, y + 0.9, z + 0.42);
  for (const s of [-1, 1])
    box(
      x + s * (wide / 2) - 0.12,
      y + 0.12,
      z - 0.42,
      x + s * (wide / 2) + 0.12,
      y + 0.65,
      z + 0.42
    );
}

// ---- what a room can be. x0 and x1 are its walls, y its floor ----------------

type Room = (x0: number, x1: number, y: number) => void;
const Z = 14.2;

// Four desks, in the middle of far too much floor
const four: Room = (x0, x1, y) => {
  const x = (x0 + x1) / 2;
  for (const s of [-1, 1])
    for (const t of [-1, 1]) {
      desk(x + s * 0.95, y, Z + t * 0.45, 1.75);
      computer(x + s * 0.95, y, Z + t * 0.42);
      chair(x + s * 0.95, y, Z + t * 1.35, t);
    }
  // and the screens between them, so that nobody has to be looked at
  box(x - 1.85, y + 0.6, Z - 0.05, x + 1.85, y + 1.5, Z + 0.05);
  box(x - 0.05, y + 0.6, Z - 0.9, x + 0.05, y + 1.5, Z + 0.9);
};
const rows: Room = (x0, x1, y) => {
  const count = Math.floor((x1 - x0 - 1) / 2.6);
  for (const z of [13.4, 15.9])
    for (let k = 0; k < count; k++) {
      const x = (x0 + x1) / 2 + (k - (count - 1) / 2) * 2.6;
      desk(x, y, z);
      if (roll() < 0.85) computer(x + between(-0.3, 0.3), y, z + 0.05);
      chair(x + between(-0.25, 0.25), y, z + 0.85);
    }
};
const meeting: Room = (x0, x1, y) => {
  const [x, half] = [(x0 + x1) / 2, (x1 - x0) / 2 - 1.3];
  box(x - half, y + 0.7, Z - 0.6, x + half, y + 0.8, Z + 0.6);
  for (const s of [-1, 1])
    box(
      x + s * half * 0.6 - 0.1,
      y,
      Z - 0.35,
      x + s * half * 0.6 + 0.1,
      y + 0.7,
      Z + 0.35
    );
  const count = Math.floor((half * 2) / 0.95);
  for (let k = 0; k < count; k++)
    for (const s of [-1, 1])
      chair(
        x + (k - (count - 1) / 2) * 0.95,
        y,
        Z + s * (0.95 + 0.25 * roll() * roll()),
        s
      );
  p.ink(() => box(x - 1.3, y + 1.2, rooms - 0.12, x + 1.3, y + 2.5, rooms));
};
const library: Room = (x0, x1, y) => {
  shelves(x0 + 0.3, x1 - 0.3, y);
  sofa((x0 + x1) / 2 - 0.8, y, 15, 1.1);
  plant(x1 - 1, y, 13, 1.1);
};
const one: Room = (x0, x1, y) => {
  const x = (x0 + x1) / 2;
  desk(x, y, 14.4, 2);
  computer(x - 0.4, y, 14.4);
  chair(x, y, 15.4);
  chair(x - 0.6, y, 13.2, -1);
  plant(x0 + 0.9, y, 13, 1.2);
  p.ink(() => box(x + 0.6, y + 1.4, rooms - 0.08, x + 1.9, y + 2.4, rooms));
};
const files: Room = (x0, x1, y) => {
  for (let x = x0 + 0.5; x + 0.7 < x1 - 0.3; x += 0.78) {
    const h = roll() < 0.2 ? 1.3 : 2;
    box(x, y, 16.6, x + 0.7, y + h, 17.4);
    p.ink(() => {
      for (let j = 0.42; j < h; j += 0.5)
        box(x + 0.22, y + j, 16.54, x + 0.48, y + j + 0.07, 16.6);
    });
  }
};
const waiting: Room = (x0, x1, y) => {
  sofa(x0 + (x1 - x0) * 0.35, y, 16.2);
  box(
    x0 + (x1 - x0) * 0.35 - 0.7,
    y + 0.3,
    14.5,
    x0 + (x1 - x0) * 0.35 + 0.7,
    y + 0.38,
    15.1
  );
  box(
    x0 + (x1 - x0) * 0.35 - 0.1,
    y,
    14.7,
    x0 + (x1 - x0) * 0.35 + 0.1,
    y + 0.3,
    14.9
  );
  plant(x1 - 1.3, y, 14.6, 1.5);
  plant(x1 - 2.2, y, 15.6, 1.1);
};
const nothing: Room = (x0, x1, y) => {
  // One chair, facing the wall
  if (roll() < 0.6) chair((x0 + x1) / 2, y, 15.4, -1);
  else {
    for (const [dx, up] of [
      [0, 0],
      [0.72, 0],
      [0.3, 0.55],
    ] as const)
      box(x0 + 1 + dx, y + up, 15, x0 + 1.65 + dx, y + up + 0.5, 15.6);
  }
};
const KINDS = [rows, meeting, library, one, files, waiting, nothing];

// ---- the building ------------------------------------------------------------

p.plain(() => {
  box(-w, 0, rooms, w, TOP, back);
  // Snow on the roof, inside its edge
  box(-w + 0.6, TOP, face + 0.6, w - 0.6, TOP + 0.55, back - 0.6);
});
for (const s of [-1, 1]) {
  const x = s * w;
  box(x - 0.35, 0, face - 0.2, x + 0.35, TOP + 1.1, back);
}
box(-w, TOP + 0.3, back - 0.5, w, TOP + 1.1, back);
for (let i = 1; i <= floors; i++) {
  const y = storey * i;
  const more = i === floors ? 0.75 : 0;
  box(-w, y - THICK, face, w, y + THICK + more, rooms);
}
// Fins, all the way up, and columns where they come down
const across = Math.round((2 * w) / bay);
for (let k = 1; k < across; k++) {
  const x = -w + k * bay;
  box(
    x - 0.14,
    storey - THICK - 0.15,
    face - 0.75,
    x + 0.14,
    TOP + 0.6,
    face + 0.1
  );
}
for (let x = bay * 2; x < w - 1; x += bay * 2)
  for (const s of [-1, 1])
    box(s * x - 0.3, 0, face + 0.2, s * x + 0.3, storey - THICK, face + 0.8);

// Machinery on the roof
box(-26, TOP, 30, 26, TOP + 4.2, 54);
for (const s of [-1, 1]) {
  box(s * 44 - 5, TOP, 34, s * 44 + 5, TOP + 2.4, 46);
  p.tube(at(s * 34, TOP, 38), at(s * 34, TOP + 3, 38), 1.5 * S, 1.5 * S, 16);
}

// The rooms. The two halves are not quite the same: people work there.
const LIT = new Set(["1:3", "2:7", "3:1", "4:4", "5:6"]);
for (let level = 1; level < floors; level++) {
  const y = storey * level + THICK;
  const high = storey - 2 * THICK;
  const walls: number[] = [0];
  const middle = level === 2 ? 8 : 0;
  while ((walls[walls.length - 1] as number) < across) {
    const from = walls[walls.length - 1] as number;
    if (middle && from === (across - middle) / 2) {
      walls.push(from + middle);
      continue;
    }
    let wide = 2 + Math.floor(roll() * 3);
    if (middle && from < across / 2)
      wide = Math.min(wide, (across - middle) / 2 - from);
    wide = Math.min(wide, across - from);
    if (across - from - wide === 1) wide++;
    walls.push(from + wide);
  }
  let before = -1;
  for (let k = 0; k + 1 < walls.length; k++) {
    const [a, b] = [walls[k] as number, walls[k + 1] as number];
    const [x0, x1] = [-w + a * bay, -w + b * bay];
    if (k) {
      // Shadows of the fins fall on these, and need the corners to be drawn with
      const { grain } = p;
      p.grain = 0.006;
      box(x0 - 0.1, y, face + 0.5, x0 + 0.1, y + high, rooms);
      p.grain = grain;
    }
    const main = middle > 0 && b - a === middle;
    let kind = Math.floor(roll() * KINDS.length);
    if (kind === before) kind = (kind + 3) % KINDS.length;
    before = kind;
    (main ? four : (KINDS[kind] as Room))(x0 + 0.1, x1 - 0.1, y);
    // A door at the back
    if (!main && kind !== 2 && kind !== 4)
      box(x1 - 1.9, y, rooms - 0.07, x1 - 0.9, y + 2.2, rooms);
    // Ceiling lights: card, but for the few that are on
    const on = main || LIT.has(`${level}:${k}`);
    const lights = () => {
      for (let x = x0 + bay / 2; x < x1; x += bay)
        box(x - 1.1, y + high - 0.42, 13.7, x + 1.1, y + high - 0.34, 14.4);
    };
    if (on) {
      p.glow(lights);
      const count = Math.max(1, Math.round((b - a) / 3));
      for (let j = 0; j < count; j++)
        lamp(x0 + ((x1 - x0) * (j + 0.5)) / count, y + high - 1, 14, 0.22);
    } else lights();
    // Blinds, let down by whoever sat there
    if (!main)
      for (let j = a; j < b; j++) {
        if (roll() > 0.2) continue;
        const drop = between(0.8, 3);
        const x = -w + j * bay;
        box(
          x + 0.2,
          y + high - drop,
          face + 0.2,
          x + bay - 0.2,
          y + high,
          face + 0.27
        );
      }
  }
}

// ---- the ground floor, set back behind its columns ---------------------------

const clear = CANOPY.x; // up to the way in
const SILL = 0.3;
for (const s of [-1, 1]) {
  const run = (
    from: number,
    to: number,
    y0: number,
    y1: number,
    z0: number,
    z1: number
  ) =>
    box(Math.min(s * from, s * to), y0, z0, Math.max(s * from, s * to), y1, z1);
  run(clear, w, 0, SILL, front - 0.1, front + 0.1);
  run(clear, w, 3.2, 3.32, front - 0.06, front + 0.06);
  for (let x = bay * 2; x < w; x += bay)
    run(x - 0.07, x + 0.07, 0, storey - THICK, front - 0.09, front + 0.09);
  // The wall beside the way in
  run(DOORWAY.half + 0.08, clear, 0, storey - THICK, front - 0.02, rooms);
  for (const x of [22.75, 43.75])
    run(x - 0.1, x + 0.1, 0, storey - THICK, front, rooms);
  // Round lamps in a row
  for (let x = 6; x < 42; x += 3.5) {
    p.glow(() => p.ball(at(s * x, 3.5, 15.6), [0.24 * S, 0.24 * S, 0.24 * S]));
    p.tube(
      at(s * x, 3.7, 15.6),
      at(s * x, storey - THICK, 15.6),
      0.03 * S,
      0.03 * S,
      4
    );
  }
  for (const x of [8, 15, 22, 30, 38]) lamp(s * x, 2.9, 15.3, 0.26);
}
// A desk to one side, a sofa to the other
box(8.5, 0, 16, 14.5, 1.05, 16.5);
box(8.3, 1.05, 15.8, 14.7, 1.15, 16.6);
computer(12.6, 0.38, 16.1);
chair(11.4, 0, 17);
sofa(-10.5, 0, 16.6, 3.2);
sofa(-15.5, 0, 16.6, 2.4);
for (const x of [-7.6, 17.6, -19, 27, -30, 36]) plant(x, 0, 16.2, 1.7);
for (const x of [25, 33, -26, -35]) sofa(x, 0, 16.6, 2.6);

// The way in: a deep dark surround
p.ink(() => {
  const { x, wall, y, top, deep } = CANOPY;
  const z0 = front - deep;
  box(-x, 0, z0, wall - x, y, front);
  box(x - wall, 0, z0, x, y, front);
  box(-x, y, z0, x, top, front);
});
p.glow(() => box(-2.6, CANOPY.y - 0.05, 12.2, 2.6, CANOPY.y + 0.01, 12.32));
lamp(-1.4, 3.3, 12.4, 0.2);
lamp(1.4, 3.3, 12.4, 0.2);

// ---- outside -----------------------------------------------------------------

const wide = w + LOT.side;
const [z0, z1] = [ROOM.near - LOT.deep, LOT.back];
p.plain(() => box(-wide, -1.2, z0, wide, -0.03, z1));
p.flat(at(-wide, 0, z0), at(wide, 0, z1));

// Everyone has gone home but one: nose to the building, its lights left on
{
  const { x, z } = CAR;
  p.at(at(x, 0, z), 0.05 - Math.PI / 2, () => sedan(p), 0, 0, S);
  for (const s of [-1, 1]) {
    lamp(x + s * 0.6, 0.72, z + 2.6, 0.12);
    lamp(x + s * 0.65, 0.78, z - 2.5, 0.035);
  }
}

for (const [x, z] of LAMPS) {
  p.tube(at(x, 0, z), at(x, 9, z), 0.1 * S, 0.08 * S, 8);
  box(x - 0.2, 0, z - 0.2, x + 0.2, 0.35, z + 0.2);
  box(x - 1, 9, z - 0.17, x + 1, 9.14, z + 0.17);
  p.glow(() => box(x - 0.9, 8.94, z - 0.12, x + 0.9, 9, z + 0.12));
  lamp(x, 8.5, z, 0.2);
}
// What the plough left at the ends of the rows
for (const s of [-1, 1])
  for (const [x, z, r] of [
    [73, -16, 3.2],
    [72, -37, 2.4],
    [74, -58, 3],
    [73, 0, 2.2],
  ] as const)
    p.ball(at(s * (x + between(-1, 1)), 0, z), [
      r * S,
      r * 0.42 * S,
      r * 1.5 * S,
    ]);

// Bare trees, twisted out of wire
function tree(x: number, z: number, high: number) {
  const branch = (from: V3, way: V3, long: number, r: number, left: number) => {
    // Never quite straight
    let on = from;
    let to = way;
    for (const part of left > 2 ? [0.5, 0.5] : [1]) {
      const next = on.map((c, i) => c + (to[i] as number) * long * part) as V3;
      p.tube(
        at(...on),
        at(...next),
        r * S,
        r * 0.8 * S,
        left > 2 ? 8 : 4,
        true
      );
      on = next;
      to = [to[0] + between(-0.12, 0.12), to[1], to[2] + between(-0.12, 0.12)];
    }
    if (!left) return;
    const turn = roll() * 6.3;
    for (let k = 0; k < 3; k++) {
      const a = turn + (k / 3) * 6.28 + between(-0.5, 0.5);
      const lean = k ? between(0.35, 0.6) : between(0.05, 0.2);
      const [c, s] = [Math.cos(a) * lean, Math.sin(a) * lean];
      const up = way[1] * 0.95 + 0.06;
      const n = Math.hypot(way[0] + c, up, way[2] + s);
      branch(
        on,
        [(way[0] + c) / n, up / n, (way[2] + s) / n],
        long * between(0.62, 0.84),
        Math.max(r * 0.6, 0.014),
        left - 1
      );
    }
  };
  branch([x, -0.05, z], [0, 1, 0], high * 0.27, 0.13, 4);
}
for (const s of [-1, 1])
  for (const [x, z, high] of [
    [22, -19.3, 6.4],
    [47, -19.3, 7],
    [21, -40.3, 7.2],
    [47, -40.3, 6.2],
    [22, -61.3, 6.6],
    [73, 6, 8],
    [74, -28, 7.4],
    [74, -48, 8],
  ] as const)
    tree(s * x + between(-1, 1), z + between(-0.5, 0.5), high);

// The water tower
{
  const [x, z, legs] = [56, 77, 24];
  for (let k = 0; k < 3; k++) {
    const a = (k * 2 * Math.PI) / 3 + Math.PI / 2;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    p.tube(
      at(x + c * 5, 0, z + s * 4),
      at(x + c * 2.2, legs + 6, z + s * 2.2),
      0.42 * S,
      0.34 * S,
      10
    );
  }
  p.tube(at(x, 0, z), at(x, legs + 8, z), 0.6 * S, 0.6 * S, 12);
  p.ball(at(x, legs + 11.5, z), [7 * S, 4.6 * S, 4.6 * S]);
}

export const office = p;
