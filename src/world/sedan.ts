// The one car there is: a low sedan, driven from its right, which is +z. In real
// metres, nose toward +x. In the car park nobody can look inside, and its windows
// are dark; anywhere else it is hollow, so that a light left on inside gets out.
// The body is one skin and the cabin another, and the windows are cut out of the
// cabin along its own lines, so no two surfaces ever share a place.

import type { V3 } from "./mesh";
import type { Place } from "./scenes";

type Point = [number, number];

const clamp = (n: number) => Math.min(Math.max(n, 0), 1);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const swell = (x: number, at: number, wide: number) =>
  Math.exp(-(((x - at) / wide) ** 2));

// A smooth line through some points, which are in order
function through(points: Point[]) {
  const n = points.length;
  const slope = points.map((_, i) => {
    const [a, b] = [
      points[Math.max(i - 1, 0)] as Point,
      points[Math.min(i + 1, n - 1)] as Point,
    ];
    return (b[1] - a[1]) / (b[0] - a[0]);
  });
  return (x: number) => {
    let i = 0;
    while (i < n - 2 && x > (points[i + 1] as Point)[0]) i++;
    const [p, q] = [points[i] as Point, points[i + 1] as Point];
    const long = q[0] - p[0];
    const t = clamp((x - p[0]) / long);
    const [m0, m1] = [
      (slope[i] as number) * long,
      (slope[i + 1] as number) * long,
    ];
    const [t2, t3] = [t * t, t * t * t];
    return (
      (2 * t3 - 3 * t2 + 1) * p[1] +
      (t3 - 2 * t2 + t) * m0 +
      (3 * t2 - 2 * t3) * q[1] +
      (t3 - t2) * m1
    );
  };
}

const WHEELS = [1.42, -1.33];
const TYRE = 0.33;
const ARCH = 0.385;
const LONG = 2.3; // from the middle to either end

// The edge of the bonnet, the doors and the boot, from the tail to the nose
const shoulder = through([
  [-2.32, 1.0],
  [-2.1, 1.005],
  [-1.6, 0.97],
  [-0.8, 0.935],
  [0.2, 0.915],
  [1.0, 0.895],
  [1.5, 0.845],
  [2.0, 0.755],
  [2.32, 0.655],
]);
const roofline = through([
  [-2.02, 0.985],
  [-1.75, 1.085],
  [-1.4, 1.22],
  [-1.0, 1.335],
  [-0.55, 1.4],
  [-0.1, 1.415],
  [0.25, 1.37],
  [0.6, 1.235],
  [0.95, 1.055],
  [1.25, 0.88],
]);
const wide = through([
  [0, 0.83],
  [0.12, 0.865],
  [0.4, 0.872],
  [0.62, 0.884],
  [0.77, 0.906],
  [0.86, 0.89],
  [0.95, 0.85],
  [1, 0.8],
]);
const nose = through([
  [0, 2.18],
  [0.2, 2.3],
  [0.55, 2.31],
  [0.8, 2.27],
  [1, 2.17],
]);
const tail = through([
  [0, 2.14],
  [0.25, 2.28],
  [0.6, 2.29],
  [0.85, 2.25],
  [0.94, 2.29],
  [1, 2.28],
]);

const sill = (x: number) =>
  0.19 + 0.05 * clamp((Math.abs(x) - 1.85) / 0.45) ** 2;
const low = (x: number) => {
  let y = sill(x);
  for (const at of WHEELS) {
    const d = Math.abs(x - at);
    if (d < ARCH) y = Math.max(y, TYRE + Math.sqrt(ARCH * ARCH - d * d) - 0.01);
  }
  return y;
};

// t goes from the tail, -1, to the nose, 1, and v from the sill to the shoulder
// v is measured as if there were no wheels, unless this is the skin that is cut
// away over them
function body(t: number, v: number, side: number, out = 0, cut = false): V3 {
  const front = t > 0;
  const far = Math.abs(t);
  const y1 = shoulder(t * LONG);
  const y0 = sill(t * LONG);
  if (cut) v = lerp((low(t * LONG) - y0) / (y1 - y0), 1, v);
  const end = (front ? nose : tail)(v);
  const x = Math.sign(t) * (far * LONG + (end - LONG) * far ** 6);
  const round = front ? 3.4 : 4.6;
  const plan = (1 - far ** round) ** (1 / round);
  const flare =
    0.018 *
    (swell(x, WHEELS[0] as number, 0.42) +
      swell(x, WHEELS[1] as number, 0.46)) *
    swell(v, 0.45, 0.45);

  const z = (wide(v) + flare) * plan;
  // Outward, seen from above
  const lean = Math.atan2(plan ** (round - 1), far ** (round - 1));
  return [
    x + out * Math.cos(lean) * Math.sign(t),
    lerp(y0, y1, v),
    side * (z + out * Math.sin(lean)),
  ];
}

const belt = (x: number) => shoulder(x) - 0.012;
// f goes from the bottom of one side, -2, over the top, -1 to 1, and down to 2
function cabin(at: number, f: number): V3 {
  // The back window leans the way it is going
  const x =
    at + 0.3 * swell(at, -1.5, 0.52) * Math.min(2 - Math.abs(f), 1) * 0.95;
  const [y0, y1] = [belt(x), roofline(x)];
  const high = Math.max(y1 - y0, 0);
  const foot = 0.79 - 0.1 * clamp((-x - 0.7) / 1.3) ** 2 - 0.06 * clamp(x) ** 2;
  const edge = high * 0.86;
  const inward = (h: number) => foot - 0.42 * h - 0.28 * h * h;
  const over = Math.abs(f);
  let [y, z] = [y0, 0];
  if (over > 1) {
    const h = edge * (2 - over);
    y = y0 + h;
    z = inward(h);
  } else {
    // Rounded off at the edge of the roof, and nearly flat across it
    y = y0 + edge + (high - edge) * (1 - over ** 2.6);
    z = inward(edge) * Math.sin((over * Math.PI) / 2) ** 0.94;
  }
  const across = Math.min(z / foot, 1);
  const bow = (1 - across * across) * lerp(-0.13, 0.15, clamp((x + 1.6) / 2.6));
  return [x + bow, y, Math.sign(f) * z];
}

// The driver's door, from the one end to the other and from its foot up
const DOOR = { from: -0.045, to: 0.4, foot: 0.12 };
const THICK = 0.065;

export function sedan(p: Place, hollow?: { open?: boolean; beams?: number }) {
  const middle: V3 = [0, 0.5, 0];
  const open = hollow?.open ?? false;

  // Where to cut the body: closer together at the ends and around the wheels
  const cuts: number[] = [];
  for (const s of [-1, 1]) {
    const round = s > 0 ? 3.4 : 4.6;
    for (let k = 0; k <= 16; k++)
      cuts.push(s * (1 - (0.88 * (k / 16)) ** round) ** (1 / round));
  }
  const [from, to] = [
    -((1 - 0.88 ** 4.6) ** (1 / 4.6)),
    (1 - 0.88 ** 3.4) ** (1 / 3.4),
  ];
  for (let t = from + 0.03; t < to - 0.02; t += 0.035) cuts.push(t);
  for (const at of WHEELS)
    for (let k = 0; k <= 22; k++) {
      const x = at - Math.cos((k / 22) * Math.PI) * ARCH;
      cuts.push((k === 0 ? x - 0.001 : k === 22 ? x + 0.001 : x) / LONG);
    }
  if (hollow) cuts.push(DOOR.from, DOOR.to);
  cuts.sort((a, b) => a - b);
  const between = (list: number[], i: number) =>
    ((list[i] as number) + (list[i + 1] as number)) / 2;
  const inDoor = (t: number) => open && t > DOOR.from && t < DOOR.to;
  const pick = (list: number[], t: number) => {
    const k = Math.min(
      Math.floor(t * (list.length - 1) + 1e-9),
      list.length - 2
    );
    return lerp(
      list[k] as number,
      list[k + 1] as number,
      t * (list.length - 1) - k
    );
  };
  const rows = [
    0, 0.05, 0.12, 0.2, 0.3, 0.4, 0.5, 0.6, 0.68, 0.74, 0.79, 0.84, 0.88, 0.92,
    0.95, 0.975, 1,
  ];
  for (const side of [-1, 1]) {
    p.patch(
      cuts.length - 1,
      rows.length - 1,
      (u, v) => body(pick(cuts, u), pick(rows, v), side, 0, true),
      middle,
      (i, j) =>
        side > 0 && inDoor(between(cuts, i)) && between(rows, j) > DOOR.foot,
      false,
      // Round the wheels the cut is so steep that it has no direction
      (u, v, u0 = u, v0 = v) => {
        const t = pick(cuts, u0);
        const [y0, y1] = [sill(t * LONG), shoulder(t * LONG)];
        const up = lerp((low(t * LONG) - y0) / (y1 - y0), 1, pick(rows, v0));
        return body(t + (u - u0) * 0.2, up + (v - v0) * 0.2, side);
      }
    );
    // The bonnet and the boot, with a little rise to them
    p.patch(
      cuts.length - 1,
      8,
      (u, v) => {
        const [x, y, z] = body(pick(cuts, u), 1, side);
        const k = 1 - v;
        return [
          x,
          y + 0.045 * (1 - k ** 2.4) * clamp((LONG - Math.abs(x)) / 0.5),
          z * k,
        ];
      },
      middle,
      // Open under the cabin, but for a ledge along the windows
      (i, j) => {
        const x = between(cuts, i) * LONG;
        if (side > 0 && inDoor(x / LONG)) return true;
        return !!hollow && x > -1.5 && x < 0.84 && j > 0;
      }
    );
  }

  // The cabin. Its windows are the cells between these lines
  const along: number[] = [];
  const line = (a: number, b: number, many: number) => {
    for (let k = 0; k < many; k++) along.push(lerp(a, b, k / many));
  };
  line(-2.02, -1.9, 3);
  line(-1.9, -1.42, 9);
  line(-1.42, -0.86, 11);
  line(-0.86, -0.13, 12);
  line(-0.13, -0.07, 1);
  line(-0.07, 0.2, 5);
  line(0.2, 0.92, 15);
  line(0.92, 0.98, 1);
  line(0.98, 1.25, 5);
  along.push(1.25);
  const half = [2, 1.93, 1.7, 1.5, 1.3, 1.13, 1.0, 0.93, 0.86, 0.7, 0.5, 0.25];
  const over = [...half.map((f) => -f), 0, ...half.slice().reverse()];
  const glass = (i: number, j: number) => {
    const x = ((along[i] as number) + (along[i + 1] as number)) / 2;
    const side = ((over[j] as number) + (over[j + 1] as number)) / 2;
    const f = Math.abs(side);
    // The door takes the foot of its window with it
    if (open && side > 1.93 && x > -0.07 && x < 0.92) return true;
    if (f > 1.13)
      return f < 1.93 && x > -1.42 && x < 0.98 && !(x > -0.13 && x < -0.07);
    if (f > 0.86) return false;
    return x > 0.2 || (x < -0.86 && x > -1.9);
  };
  const skin = (dark: boolean, deep = 0) =>
    p.patch(
      along.length - 1,
      over.length - 1,
      (u, v) => under(cabin(pick(along, u), pick(over, v)), deep),
      [0, 0.9, 0],
      (i, j) => glass(i, j) !== dark,
      deep > 0
    );
  // The same, a little further in
  const under = ([x, y, z]: V3, deep: number): V3 => {
    if (!deep) return [x, y, z];
    const up = clamp((y - 0.95) / 0.4);
    return [
      x - deep * 0.5 * Math.sign(x),
      y - deep * up,
      z * (1 - deep * 1.15),
    ];
  };
  skin(false);
  if (!hollow) p.ink(() => skin(true));
  else {
    const lining = 0.045;
    skin(false, lining);
    // How thick it is, all the way round each window
    const rim = (a: V3, b: V3, into: V3) => {
      const [c, d] = [under(b, lining), under(a, lining)];
      p.patch(
        1,
        1,
        (u, v) => {
          const mix = (m: V3, n: V3, t: number): V3 => [
            lerp(m[0], n[0], t),
            lerp(m[1], n[1], t),
            lerp(m[2], n[2], t),
          ];
          return mix(mix(a, b, u), mix(d, c, u), v);
        },
        into,
        undefined,
        true
      );
    };
    const at = (i: number, j: number) =>
      cabin(along[i] as number, over[j] as number);
    for (let i = 1; i < along.length - 1; i++)
      for (let j = 0; j < over.length - 1; j++) {
        if (!glass(i, j)) continue;
        const into = cabin(between(along, i), between(over, j));
        if (!glass(i - 1, j)) rim(at(i, j), at(i, j + 1), into);
        if (!glass(i + 1, j)) rim(at(i + 1, j), at(i + 1, j + 1), into);
        if (j > 0 && !glass(i, j - 1)) rim(at(i, j), at(i + 1, j), into);
        if (j + 2 < over.length && !glass(i, j + 1))
          rim(at(i, j + 1), at(i + 1, j + 1), into);
      }
    inside(p, open);
  }

  // Things laid on the skin of the body, a little proud of it
  const laid = (
    a: number,
    b: number,
    v0: number,
    v1: (u: number) => number,
    side: number,
    out = 0.007,
    many = 14
  ) =>
    p.patch(
      many,
      12,
      (u, v) => body(lerp(a, b, u), lerp(v0, v1(u), v), side, out),
      middle
    );
  // How far round an end something is, from how far out it is there
  const round = (z: number, front: boolean) => {
    const n = front ? 3.4 : 4.6;
    return (front ? 1 : -1) * (1 - z ** n) ** (1 / n);
  };
  const bent = (
    z0: number,
    z1: number,
    v0: number,
    v1: (u: number) => number,
    side: number,
    front: boolean,
    out = 0.007
  ) =>
    p.patch(
      18,
      3,
      (u, v) =>
        body(round(lerp(z0, z1, u), front), lerp(v0, v1(u), v), side, out),
      middle
    );
  for (const side of [-1, 1]) {
    // Slim lamps, round the corners
    p.glow(() => {
      bent(0.36, 0.93, 0.775, (u) => 0.8 + 0.05 * u, side, false);
      bent(0.46, 0.83, 0.77, (u) => 0.81 + 0.05 * u, side, true);
    });
    p.ink(() => {
      // Under the tail, the mouth, and the line of each door
      bent(0, 0.86, 0.02, () => 0.17, side, false);
      bent(0, 0.7, 0.1, (u) => 0.42 - 0.12 * u * u, side, true, 0.016);
      bent(0, 0.46, 0.79, () => 0.835, side, true);
      bent(0, 0.27, 0.4, () => 0.56, side, false);
      for (const t of [0.4, -0.045, -0.4]) {
        if (open && side > 0 && t > -0.1) continue;
        laid(t, t + 0.0045, 0.1, () => 0.93, side, 0.006, 1);
      }
    });
    for (const t of [-0.02, -0.375])
      if (!(open && side > 0 && t > -0.1)) handle(p, t, side);
    if (!(open && side > 0)) mirror(p, side);
  }
  if (open) door(p);

  // Underneath, and the wheels
  p.ink(() => {
    if (!hollow) return p.box([-1.95, 0.2, -0.6], [1.9, 0.62, 0.6], 0);
    p.box([-1.95, 0.2, -0.6], [1.9, 0.3, 0.6], 0);
    p.box([1.04, 0.2, -0.6], [1.9, 0.62, 0.6], 0);
    p.box([1.004, 0.2, -0.82], [1.03, 0.8, 0.82], 0);
    p.box([-1.95, 0.2, -0.6], [-0.95, 0.42, 0.6], 0);
    p.box([-1.95, 0.42, -0.6], [-1.5, 0.62, 0.6], 0);
  });
  if (hollow?.beams)
    for (const side of [-1, 1])
      p.lamps.push({
        at: [2.36, 0.66, side * 0.62],
        power: hollow.beams,
        size: 0.006,
        toward: [1, -0.1, side * 0.04],
        spread: 0.5,
      });
  for (const x of WHEELS)
    for (const s of [-1, 1])
      p.at([x, TYRE, s * 0.865], s > 0 ? 0 : Math.PI, () => {
        p.ink(() => {
          p.lathe(
            [0, 0, 0],
            [
              [0.262, -0.012],
              [0.27, 0],
              [0.3, 0.002],
              [0.322, -0.014],
              [TYRE, -0.04],
              [TYRE, -0.24],
            ]
          );
          p.lathe(
            [0, 0, 0],
            [
              [0, -0.075],
              [0.262, -0.075],
            ]
          );
        });
        p.lathe(
          [0, 0, 0],
          [
            [0.238, -0.07],
            [0.242, -0.006],
            [0.262, -0.006],
          ]
        );
        p.lathe(
          [0, 0, 0],
          [
            [0, -0.012],
            [0.045, -0.016],
            [0.055, -0.05],
          ]
        );
        for (let k = 0; k < 10; k++) {
          const t = (Math.floor(k / 2) / 5) * Math.PI * 2 + 0.3;
          const a = t + (k % 2 ? 0.17 : -0.17);
          p.tube(
            [Math.cos(t) * 0.04, Math.sin(t) * 0.04, -0.03],
            [Math.cos(a) * 0.245, Math.sin(a) * 0.245, -0.022],
            0.017,
            0.013,
            6
          );
        }
      });
}

// Something on the skin of the body, measured out from it
const on = (t: number, v: number, side: number, out: number) =>
  body(t, v, side, out);

function handle(p: Place, t: number, side: number) {
  const [a, b] = [on(t, 0.815, side, 0.004), on(t + 0.07, 0.815, side, 0.004)];
  p.pad(
    [(a[0] + b[0]) / 2, a[1], (a[2] + b[2]) / 2],
    [0.085, 0.013, 0.016],
    0.5
  );
}

function mirror(p: Place, side: number) {
  p.at([0.71, 1.0, side * 0.965], side * 0.16, () => {
    p.pad([0, 0, 0], [0.062, 0.062, 0.105], 0.62);
    p.ink(() => p.pad([-0.056, 0.002, 0], [0.01, 0.046, 0.086], 0.5));
  });
  p.tube(
    [0.72, 0.915, side * 0.82],
    [0.715, 0.965, side * 0.91],
    0.022,
    0.016,
    10
  );
}

// Open, on its hinge at the front
function door(p: Place) {
  const { from, to, foot } = DOOR;
  const hinge: V3 = [to * LONG, 0, 0.86];
  const skin = (u: number, v: number, deep: number): V3 => {
    const [x, y, z] = body(lerp(from, to, u), lerp(foot, 1, v), 1, -deep);
    return [x - hinge[0], y, z - hinge[2]];
  };
  const edges = [
    (t: number): Point => [0, t],
    (t: number): Point => [1, t],
    (t: number): Point => [t, 0],
    (t: number): Point => [t, 1],
  ];
  const middle: V3 = [-0.5, 0.6, -THICK / 2];
  // What it leaves: the edge of the hole
  for (const edge of edges.slice(0, 3))
    p.patch(
      14,
      2,
      (u, v) => {
        const [x, y, z] = skin(...edge(u), THICK * 1.6 * v);
        return [x + hinge[0], y, z + hinge[2]];
      },
      [middle[0] + hinge[0], 0.6, 0.84],
      undefined,
      true
    );
  p.at(hinge, 1.02, () => {
    p.patch(18, 18, (u, v) => skin(u, v, 0), middle);
    p.patch(18, 18, (u, v) => skin(u, v, THICK), [-0.5, 0.6, 9], undefined);
    for (const edge of edges)
      p.patch(14, 2, (u, v) => skin(...edge(u), THICK * v), middle);
    // To pull it shut by
    p.pad([-0.5, 0.66, -0.115], [0.3, 0.035, 0.045], 0.5);
    p.pad([-0.42, 0.36, -0.1], [0.3, 0.07, 0.03], 0.45);
    p.at([-hinge[0], 0, -hinge[2]], 0, () => {
      handle(p, -0.02, 1);
      mirror(p, 1);
    });
  });
}

// Two seats, a bench, and somewhere to hold on
function inside(p: Place, open: boolean) {
  // Floor, the tunnel along it, and both ends
  p.box([-1.5, 0.28, -0.74], [1.0, 0.33, 0.74], 0.01);
  p.pad([-0.1, 0.36, 0], [0.95, 0.14, 0.11], 0.3);
  p.box([0.96, 0.3, -0.74], [1.0, 0.9, 0.74], 0.01);
  p.box([-1.52, 0.3, -0.74], [-1.46, 0.96, 0.74], 0.01);
  // What the back wheels take up
  for (const s of [-1, 1]) {
    p.box(
      [-0.935, 0.3, s > 0 ? 0.6 : -0.845],
      [-0.915, 0.8, s > 0 ? 0.845 : -0.6],
      0.004
    );
    p.box(
      [-1.5, 0.3, s > 0 ? 0.56 : -0.72],
      [-0.93, 0.78, s > 0 ? 0.72 : -0.56],
      0.03
    );
  }
  // The dash
  p.pad([0.9, 0.84, 0], [0.19, 0.1, 0.76], 0.4);
  p.ink(() => p.pad([0.715, 0.91, 0.04], [0.012, 0.075, 0.17], 0.25));
  // The insides of the doors
  for (const side of [-1, 1])
    for (const [a, b, foot] of [
      [DOOR.from, DOOR.to, 0.1],
      [-0.4, DOOR.from, 0.1],
      [-0.62, -0.4, 0.72],
    ] as const) {
      if (open && side > 0 && a === DOOR.from) continue;
      p.patch(
        16,
        12,
        (u, v) => body(lerp(a, b, u), lerp(foot, 0.99, v), side, -THICK),
        [0, 0.6, 0],
        undefined,
        true
      );
      if (foot > 0.5) continue;
      const x = ((a + b) / 2) * LONG;
      p.pad([x, 0.64, side * 0.755], [0.28, 0.035, 0.05], 0.5);
    }
  const seat = (x: number, z: number, wide: number, heads: number[]) => {
    p.pad([x, 0.46, z], [0.27, 0.085, wide], 0.42);
    p.pad([x - 0.02, 0.36, z], [0.2, 0.06, wide * 0.8], 0.3);
    p.at(
      [x - 0.25, 0.46, z],
      0,
      () => {
        p.pad([0, 0.3, 0], [0.075, 0.34, wide], 0.42);
        for (const head of heads) {
          p.pad([-0.005, 0.735, head], [0.045, 0.085, 0.125], 0.5);
          for (const s of [-0.05, 0.05])
            p.tube([-0.005, 0.6, head + s], [-0.005, 0.7, head + s], 0.008);
        }
      },
      0,
      0.24
    );
  };
  for (const side of [-1, 1]) seat(0.24, side * 0.37, 0.25, [0]);
  seat(-0.82, 0, 0.64, [-0.36, 0.36]);
  // The wheel, tipped toward whoever sits there
  p.at(
    [0.6, 0.86, 0.37],
    Math.PI / 2,
    () => {
      p.lathe(
        [0, 0, 0],
        Array.from({ length: 13 }, (_, k): Point => {
          const t = (-k / 12) * Math.PI * 2;
          return [0.175 + 0.014 * Math.cos(t), 0.014 * Math.sin(t)];
        })
      );
      p.pad([0, 0, 0.012], [0.055, 0.045, 0.02], 0.6);
      for (const a of [0, Math.PI, -Math.PI / 2])
        p.tube(
          [0, 0, 0.01],
          [0.17 * Math.cos(a), 0.17 * Math.sin(a), 0],
          0.016,
          0.01,
          8
        );
      p.tube([0, 0, 0.01], [0, -0.02, 0.2], 0.03);
    },
    -0.42
  );
}
