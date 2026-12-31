import { BOARD, CASES, DISPLAYS, PLINTH, caseZ, type Screen } from "./layout";
import { type V3 } from "./mesh";

// In front of each terminal, a small white model of a place that someone has
// only just left. One thing in it is still lit.
// Metres, from the middle of the board it is built on. +x is right, -z is toward
// whoever is looking. There is room from x -1.1 to 1.1 and z -0.48 to -0.09,
// and about 0.24 of height before the screen is in the way.
//
// The light on these is worked out beforehand, for every corner of every
// surface: run `npm run bake` after changing anything here.

// The length of a normal says what a thing is made of
export const STUFF = { ink: 0.3, plaster: 1, glow: 3, ground: 6 } as const;

// No surface goes further than this without a corner to keep its light in
const GRAIN = 0.016;

type Point = [number, number];

export class Place {
  // x, y, z, and a normal, for each corner; and three corners for each triangle
  data: number[] = [];
  index: number[] = [];
  private stuff: number = STUFF.plaster;
  grain = GRAIN;

  constructor(readonly light: V3, board = true) {
    if (!board) return;
    // The board it is all glued to
    this.grain = 9;
    this.box([-1.13, -BOARD, -0.5], [1.13, -0.0004, -0.045], 0.002);
    this.as(STUFF.ground, () => {
      this.quad(
        [-1.128, 0, -0.498],
        [1.128, 0, -0.498],
        [1.128, 0, -0.047],
        [-1.128, 0, -0.047],
        [0, 1, 0]
      );
    });
    this.grain = GRAIN;
  }

  private as(stuff: number, make: () => void) {
    const before = this.stuff;
    this.stuff = stuff;
    make();
    this.stuff = before;
    return this;
  }
  ink = (make: () => void) => this.as(STUFF.ink, make);
  glow = (make: () => void) => this.as(STUFF.glow, make);

  // Ground whose light is kept in a picture instead
  flat([x0, y, z0]: V3, [x1, , z1]: V3) {
    return this.as(STUFF.ground, () => {
      const { grain } = this;
      this.grain = 9;
      this.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], [0, 1, 0]);
      this.grain = grain;
    });
  }

  // For large plain things, which need fewer corners
  plain(make: () => void) {
    const { grain } = this;
    this.grain = grain * 2.4;
    make();
    this.grain = grain;
    return this;
  }

  // A surface that can bend. Its corners come from f, and it faces away from
  // `inside`. Cells can be left out, for doors and windows.
  patch(
    nu: number,
    nv: number,
    f: (u: number, v: number) => V3,
    inside: V3,
    skip?: (i: number, j: number) => boolean
  ) {
    const from = this.data.length / 6;
    const e = 1e-3;
    for (let j = 0; j <= nv; j++) {
      for (let i = 0; i <= nu; i++) {
        const [u, v] = [i / nu, j / nv];
        const at = f(u, v);
        const du = minus(f(Math.min(u + e, 1), v), f(Math.max(u - e, 0), v));
        const dv = minus(f(u, Math.min(v + e, 1)), f(u, Math.max(v - e, 0)));
        const c = cross(du, dv);
        // Where a surface closes to a point it has no direction of its own
        let n = unit(Math.hypot(...c) > 1e-12 ? c : minus(at, inside));
        if (dot(n, minus(at, inside)) < 0) n = times(n, -1);
        this.data.push(...at, ...times(n, this.stuff));
      }
    }
    for (let j = 0; j < nv; j++) {
      for (let i = 0; i < nu; i++) {
        if (skip?.(i, j)) continue;
        const a = from + j * (nu + 1) + i;
        this.index.push(a, a + 1, a + nu + 2, a, a + nu + 2, a + nu + 1);
      }
    }
    return this;
  }

  quad(a: V3, b: V3, c: V3, d: V3, n: V3 | [V3, V3, V3, V3]) {
    const [na, nb, nc, nd] = (typeof n[0] === "number" ? [n, n, n, n] : n) as [
      V3,
      V3,
      V3,
      V3
    ];
    const many = (one: number, other: number) =>
      Math.max(1, Math.ceil(Math.max(one, other) / this.grain - 1e-3));
    if (a === d && Math.max(far(a, b), far(a, c), far(b, c)) < this.grain) {
      const k = this.data.length / 6;
      for (const [at, by] of [
        [a, na],
        [b, nb],
        [c, nc],
      ] as const)
        this.data.push(...at, ...times(by, this.stuff));
      this.index.push(k, k + 1, k + 2);
      return this;
    }
    const nu = many(far(a, b), far(d, c));
    const nv = many(far(a, d), far(b, c));
    const from = this.data.length / 6;
    const mix = (p: V3, q: V3, r: V3, s: V3, u: number, v: number) =>
      plus(
        times(plus(times(p, 1 - u), times(q, u)), 1 - v),
        times(plus(times(s, 1 - u), times(r, u)), v)
      );
    for (let j = 0; j <= nv; j++) {
      for (let i = 0; i <= nu; i++) {
        const [u, v] = [i / nu, j / nv];
        this.data.push(
          ...mix(a, b, c, d, u, v),
          ...times(unit(mix(na, nb, nc, nd, u, v)), this.stuff)
        );
      }
    }
    for (let j = 0; j < nv; j++) {
      for (let i = 0; i < nu; i++) {
        const k = from + j * (nu + 1) + i;
        this.index.push(k, k + 1, k + nu + 2, k, k + nu + 2, k + nu + 1);
      }
    }
    return this;
  }

  // Every edge is a little round, because a knife and glue made it
  box(min: V3, max: V3, bevel?: number) {
    const mid = times(plus(min, max), 0.5);
    const half = times(minus(max, min), 0.5);
    const thin = Math.min(...half);
    const wide = Math.min(this.grain / GRAIN, 9); // how large a unit is here
    const r = Math.min(
      Math.max(bevel ?? 0, thin > 0.0035 * wide ? 0.0016 * wide : 0),
      thin * 0.9
    );
    const at = (axis: number, p: V3): V3 => {
      const out: V3 = [0, 0, 0];
      for (let i = 0; i < 3; i++) out[(axis + i) % 3] = p[i] as number;
      return out;
    };
    for (let axis = 0; axis < 3; axis++) {
      const h = half[axis] as number;
      const u = (half[(axis + 1) % 3] as number) - r;
      const v = (half[(axis + 2) % 3] as number) - r;
      for (const s of [-1, 1]) {
        const on = (x: number, y: number, z: number) =>
          plus(at(axis, [x, y, z]), mid);
        this.quad(
          on(h * s, -u, -v),
          on(h * s, u, -v),
          on(h * s, u, v),
          on(h * s, -u, v),
          at(axis, [s, 0, 0])
        );
        if (!r) continue;
        for (const t of [-1, 1]) {
          const [n, m] = [at(axis, [s, 0, 0]), at(axis, [0, t, 0])];
          const half_ = unit(plus(n, m));
          const k = r * (1 - Math.SQRT1_2);
          const [e, g] = [(h - k) * s, (u + r - k) * t];
          this.quad(
            on(h * s, u * t, -v),
            on(h * s, u * t, v),
            on(e, g, v),
            on(e, g, -v),
            [n, n, half_, half_]
          );
          this.quad(
            on(e, g, -v),
            on(e, g, v),
            on((h - r) * s, (u + r) * t, v),
            on((h - r) * s, (u + r) * t, -v),
            [half_, half_, m, m]
          );
          if (axis) continue;
          for (const w of [-1, 1]) {
            const o = at(axis, [0, 0, w]);
            const [x, y, z] = [
              on(h * s, u * t, v * w),
              on((h - r) * s, (u + r) * t, v * w),
              on((h - r) * s, u * t, (v + r) * w),
            ];
            this.quad(x, y, z, x, [n, m, o, n]);
          }
        }
      }
    }
    return this;
  }

  // Four corners, in order. Thin things are seen from both sides alike.
  sheet(a: V3, b: V3, c: V3, d: V3) {
    const n = unit(cross(minus(c, a), minus(d, b)));
    return this.quad(a, b, c, d, n[1] < -0.01 || n[2] > 0.5 ? times(n, -1) : n);
  }

  // Round, from one point to another, as thick at each end as you like
  tube(a: V3, b: V3, r: number, end = r, sides = 10, open = false) {
    const along = unit(minus(b, a));
    const u = unit(
      cross(along, Math.abs(along[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])
    );
    const v = cross(along, u);
    const round =
      Math.max(r, end) * (GRAIN / this.grain) > 0.012
        ? Math.max(sides, 28)
        : sides;
    const out = (k: number): V3 => {
      const t = (k / round) * Math.PI * 2;
      return plus(times(u, Math.cos(t)), times(v, Math.sin(t)));
    };
    for (let k = 0; k < round; k++) {
      const [m, n] = [out(k), out(k + 1)];
      const [a0, a1] = [plus(a, times(m, r)), plus(a, times(n, r))];
      const [b0, b1] = [plus(b, times(m, end)), plus(b, times(n, end))];
      this.quad(a0, a1, b1, b0, [m, n, n, m]);
      if (r > 0) this.quad(a, a0, a1, a, times(along, -1));
      if (end > 0 && !open) this.quad(b, b0, b1, b, along);
    }
    return this;
  }

  // Turned on a lathe, around the z axis: how far out and how far along
  lathe(at: V3, profile: Point[], sides = 40) {
    for (let j = 0; j + 1 < profile.length; j++) {
      const [p, q] = [profile[j] as Point, profile[j + 1] as Point];
      const n: Point = [p[1] - q[1], q[0] - p[0]];
      const long = Math.hypot(...n) || 1;
      for (let k = 0; k < sides; k++) {
        const on = (r: Point, i: number): V3 => {
          const t = (i / sides) * Math.PI * 2;
          return plus(at, [r[0] * Math.cos(t), r[0] * Math.sin(t), r[1]]);
        };
        const face = (i: number): V3 => {
          const t = (i / sides) * Math.PI * 2;
          return [
            (n[0] * Math.cos(t)) / long,
            (n[0] * Math.sin(t)) / long,
            n[1] / long,
          ];
        };
        this.quad(on(p, k), on(p, k + 1), on(q, k + 1), on(q, k), [
          face(k),
          face(k + 1),
          face(k + 1),
          face(k),
        ]);
      }
    }
    return this;
  }

  ball(at: V3, r: V3) {
    return this.patch(
      20,
      12,
      (u, v) => {
        const [a, b] = [u * Math.PI * 2, (0.002 + v * 0.996) * Math.PI];
        return plus(at, [
          r[0] * Math.cos(a) * Math.sin(b),
          r[1] * Math.cos(b),
          r[2] * Math.sin(a) * Math.sin(b),
        ]);
      },
      at
    );
  }

  // A shape seen from above, given a thickness
  slab(points: Point[], y0: number, y1: number) {
    const hub: Point = [
      points.reduce((sum, p) => sum + p[0], 0) / points.length,
      points.reduce((sum, p) => sum + p[1], 0) / points.length,
    ];
    const count = points.length;
    const outward = (k: number): V3 => {
      const [p, q] = [
        points[(k + count) % count] as Point,
        points[(k + 1) % count] as Point,
      ];
      const n = unit([q[1] - p[1], 0, p[0] - q[0]]);
      const mid = [(p[0] + q[0]) / 2 - hub[0], (p[1] + q[1]) / 2 - hub[1]];
      return n[0] * (mid[0] ?? 0) + n[2] * (mid[1] ?? 0) < 0 ? times(n, -1) : n;
    };
    points.forEach((p, k) => {
      const q = points[(k + 1) % count] as Point;
      const n = outward(k);
      // Round where it curves, sharp where it turns a corner
      const meet = (other: V3) =>
        dot(n, other) > 0.8 ? unit(plus(n, other)) : n;
      const [np, nq] = [meet(outward(k - 1)), meet(outward(k + 1))];
      this.quad(
        [p[0], y0, p[1]],
        [q[0], y0, q[1]],
        [q[0], y1, q[1]],
        [p[0], y1, p[1]],
        [np, nq, nq, np]
      );
      for (const [y, up] of [
        [y1, 1],
        [y0, -1],
      ] as const) {
        const c: V3 = [hub[0], y, hub[1]];
        this.quad(c, [p[0], y, p[1]], [q[0], y, q[1]], c, [0, up, 0]);
      }
    });
    return this;
  }

  // Everything made inside is moved to here, then turned: yaw, then a tip
  // backward or forward, then a lean to one side
  at(to: V3, yaw: number, make: () => void, tip = 0, lean = 0, size = 1) {
    const { data } = this;
    const from = data.length;
    const grain = this.grain;
    this.grain = grain / size;
    make();
    this.grain = grain;
    const turn = (x: number, y: number, z: number): V3 => {
      let [a, b] = [
        x * Math.cos(lean) - y * Math.sin(lean),
        x * Math.sin(lean) + y * Math.cos(lean),
      ];
      [x, y] = [a, b];
      [a, b] = [
        y * Math.cos(tip) - z * Math.sin(tip),
        y * Math.sin(tip) + z * Math.cos(tip),
      ];
      [y, z] = [a, b];
      return [
        x * Math.cos(yaw) + z * Math.sin(yaw),
        y,
        -x * Math.sin(yaw) + z * Math.cos(yaw),
      ];
    };
    const v = (i: number) => data[i] ?? 0;
    for (let i = from; i < data.length; i += 6) {
      const p = plus(turn(v(i) * size, v(i + 1) * size, v(i + 2) * size), to);
      const n = turn(v(i + 3), v(i + 4), v(i + 5));
      for (let k = 0; k < 3; k++) {
        data[i + k] = p[k] as number;
        data[i + 3 + k] = n[k] as number;
      }
    }
    return this;
  }
}

const plus = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const minus = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const times = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const far = (a: V3, b: V3) => Math.hypot(...minus(a, b));
const unit = (a: V3): V3 => times(a, 1 / (Math.hypot(...a) || 1));
const chance = (n: number) =>
  Math.abs(Math.sin(n * 12.9898 + 4.1) * 43758.5) % 1;

// ---- things more than one of them left behind --------------------------------

// Facing -z, 0.12 to the top of its back
function chair(p: Place) {
  p.box([-0.026, 0.056, -0.026], [0.026, 0.063, 0.026], 0.002);
  p.box([-0.026, 0.082, 0.021], [0.026, 0.122, 0.026], 0.002);
  for (const x of [-0.023, 0.023]) {
    p.box([x - 0.003, 0, -0.025], [x + 0.003, 0.056, -0.019]);
    p.box([x - 0.003, 0, 0.02], [x + 0.003, 0.09, 0.026]);
  }
}
function desk(p: Place, wide = 0.075) {
  p.box([-wide, 0.082, -0.042], [wide, 0.09, 0.042], 0.002);
  for (const x of [-wide + 0.006, wide - 0.006]) {
    for (const z of [-0.036, 0.036]) {
      p.box([x - 0.003, 0, z - 0.003], [x + 0.003, 0.082, z + 0.003]);
    }
  }
}
function paper(p: Place, x: number, z: number, yaw: number, y = 0.003) {
  p.at([x, y, z], yaw, () => {
    p.sheet(
      [-0.017, 0, -0.024],
      [0.017, 0.001, -0.024],
      [0.017, 0, 0.024],
      [-0.017, 0.004, 0.024]
    );
  });
}
function floorLamp(p: Place, x: number, z: number, tall = 0.23) {
  p.tube([x, 0, z], [x, 0.005, z], 0.022);
  p.tube([x, 0, z], [x, tall - 0.03, z], 0.0028, 0.0028, 6);
  p.glow(() => p.tube([x, tall - 0.045, z], [x, tall, z], 0.03, 0.018, 14));
}
function streetLamp(
  p: Place,
  x: number,
  z: number,
  tall: number,
  over: number
) {
  p.tube([x, 0, z], [x, tall, z], 0.005, 0.0035, 8);
  p.box(
    [x - 0.003, tall - 0.003, Math.min(z, z + over)],
    [x + 0.003, tall + 0.003, Math.max(z, z + over)]
  );
}
// Its nose to the left, its door open on this side. Hollow, with the light on.
function bus(p: Place) {
  const [x0, x1, z0, z1] = [0.42, 1.09, -0.36, -0.18];
  const [floor, sill, head, top] = [0.026, 0.106, 0.178, 0.212];
  const wheels = [0.6, 0.945];
  const ARCH = 0.036;
  const middle: V3 = [0.75, 0.11, -0.27];
  const mix = (a: number, b: number, t: number) => a + (b - a) * t;
  const door = { from: 0.45, to: 0.534 };

  // The sides, up to the windows, cut away over the wheels
  const under = (x: number) =>
    wheels.reduce((y, at) => {
      const d = Math.abs(x - at);
      return d < ARCH ? Math.max(y, 0.03 + Math.sqrt(ARCH * ARCH - d * d)) : y;
    }, floor);
  const side = (z: number, from: number, inside: V3) =>
    p.patch(
      Math.round((x1 - from) / 0.004),
      5,
      (u, v) => {
        const x = mix(from, x1, u);
        return [x, mix(under(x), sill, v), z];
      },
      inside
    );
  for (const [z, into, from] of [
    [z0, 1, door.to],
    [z1, -1, x0],
  ] as const) {
    side(z, from, middle);
    side(z + into * 0.005, from, [0.75, 0.11, z - into]);
    // A line along it, and the ledge under the windows
    p.box(
      [from, sill - 0.004, z - (into > 0 ? 0.0015 : 0.004)],
      [x1, sill + 0.002, z + (into > 0 ? 0.006 : 0.0015)]
    );
    // What is between the windows
    const posts = 5;
    for (let k = 0; k <= posts; k++) {
      const x = mix(from, x1 - 0.008, k / posts);
      p.box(
        [x, sill, Math.min(z, z + into * 0.005)],
        [x + 0.008, head, Math.max(z, z + into * 0.005)]
      );
    }
    for (const x of wheels) {
      const out = z - into * 0.001;
      p.tube([x, 0.03, out], [x, 0.03, out + into * 0.024], 0.029, 0.029, 32);
      p.ink(() =>
        p.tube([x, 0.03, out - into * 0.0006], [x, 0.03, out], 0.021, 0.021, 28)
      );
      p.tube([x, 0.03, out - into * 0.0025], [x, 0.03, out], 0.009, 0.016, 24);
    }
  }
  // Beside the door
  p.box([x0, floor, z0], [door.from, head, z0 + 0.005]);

  // The roof, round where it turns down
  const R = 0.026;
  const outline = (v: number): Point => {
    const flat = z1 - z0 - 2 * R;
    const up = top - R - head;
    const arc = (R * Math.PI) / 2;
    let d = v * (2 * up + 2 * arc + flat);
    if (d < up) return [head + d, z0];
    d -= up;
    if (d < arc)
      return [top - R + R * Math.sin(d / R), z0 + R - R * Math.cos(d / R)];
    d -= arc;
    if (d < flat) return [top, z0 + R + d];
    d -= flat;
    if (d < arc)
      return [top - R + R * Math.cos(d / R), z1 - R + R * Math.sin(d / R)];
    return [top - R - (d - arc), z1];
  };
  const roof = (sink: number, inside: V3) =>
    p.patch(
      42,
      40,
      (u, v) => {
        const [y, z] = outline(v);
        return [mix(x0, x1, u), y - sink, mix(z, middle[2], sink * 6)];
      },
      inside
    );
  roof(0, middle);
  roof(0.005, [0.75, 9, -0.27]);
  p.box([0.74, top - 0.002, -0.32], [0.93, top + 0.012, -0.22], 0.005);
  for (const x of [x0, x1])
    p.patch(
      24,
      5,
      (u, v) => {
        const [y, z] = outline(u);
        return [x, mix(head, y, v), z];
      },
      middle
    );

  // The front: a wide window, two lamps, and where it is going
  p.box([x0 - 0.004, floor, z0], [x0 + 0.004, 0.094, z1], 0.003);
  p.box(
    [x0 - 0.007, floor - 0.003, z0 + 0.002],
    [x0, floor + 0.014, z1 - 0.002]
  );
  for (const z of [z0, z1 - 0.007])
    p.box([x0 - 0.002, 0.09, z], [x0 + 0.005, head + 0.002, z + 0.007]);
  p.box([x0 - 0.001, 0.09, -0.2715], [x0 + 0.003, head, -0.2685]);
  p.ink(() =>
    p.box([x0 - 0.003, head + 0.001, -0.335], [x0, head + 0.021, -0.205])
  );
  p.glow(() => {
    for (const z of [z0 + 0.024, z1 - 0.024])
      p.tube([x0 - 0.003, 0.054, z], [x0 - 0.006, 0.054, z], 0.009, 0.008, 24);
    // Along the ceiling
    p.box([0.47, top - 0.012, -0.276], [1.06, top - 0.009, -0.264]);
  });
  for (const z of [z0, z1]) {
    const out = z === z0 ? -1 : 1;
    p.tube(
      [x0 + 0.004, 0.172, z],
      [x0 - 0.014, 0.166, z + out * 0.012],
      0.0014
    );
    p.box(
      [x0 - 0.017, 0.136, z + out * 0.012 - 0.006],
      [x0 - 0.013, 0.166, z + out * 0.012 + 0.006],
      0.002
    );
  }
  p.box([x1 - 0.005, floor, z0], [x1, head, z1], 0.002);

  // Inside: a floor, a step, seats in pairs, and something to hold
  p.box([x0, 0.034, z0 + 0.005], [x1 - 0.004, 0.039, z1 - 0.005]);
  p.box([door.from, 0.02, z0 - 0.002], [door.to, 0.025, z0 + 0.03]);
  const seat = (x: number, z: number, wide: number) => {
    p.box([x - 0.014, 0.058, z - wide], [x + 0.014, 0.066, z + wide], 0.003);
    p.box([x + 0.01, 0.06, z - wide], [x + 0.017, 0.118, z + wide], 0.003);
    p.box([x - 0.004, 0.038, z - 0.004], [x + 0.004, 0.06, z + 0.004]);
  };
  for (let k = 0; k < 7; k++) {
    const x = 0.6 + k * 0.066;
    seat(x, -0.215, 0.027);
    seat(x, -0.323, 0.025);
    if (k % 2 === 0)
      p.tube(
        [x + 0.012, 0.118, -0.293],
        [x + 0.012, top - 0.006, -0.293],
        0.0014
      );
  }
  seat(0.488, -0.222, 0.018);
  p.box([0.426, 0.038, z1 - 0.09], [0.444, 0.092, z1 - 0.006], 0.004);
  p.tube([0.444, 0.088, -0.222], [0.456, 0.099, -0.222], 0.002);
  for (let k = 0; k < 14; k++) {
    const on = (i: number): V3 => {
      const t = (i / 14) * Math.PI * 2;
      return [
        0.456 - 0.008 * Math.sin(t),
        0.099 + 0.011 * Math.sin(t),
        -0.222 + 0.014 * Math.cos(t),
      ];
    };
    p.tube(on(k), on(k + 1), 0.0014, 0.0014, 6);
  }
  p.tube([0.54, 0.038, -0.345], [0.54, top - 0.006, -0.345], 0.0016);

  // The door, folded back against each side of the way in
  for (const [x, turn] of [
    [door.from, 0.22],
    [door.to, -0.22],
  ] as const)
    p.at([x, 0, z0], turn, () => {
      p.box([-0.0015, 0.03, -0.038], [0.0015, 0.074, -0.001]);
      p.box([-0.0015, 0.168, -0.038], [0.0015, 0.175, -0.001]);
      for (const z of [-0.038, -0.006])
        p.box([-0.0015, 0.07, z], [0.0015, 0.17, z + 0.005]);
    });
}
// In real metres, nose toward +x: give it a size. A small hatchback, driven from
// its right, which is +z. Hollow, so that a light left on inside gets out.
function car(p: Place, open: boolean) {
  const wheels = [1.24, -1.28];
  const ARCH = 0.4;
  const clamp = (n: number) => Math.min(Math.max(n, 0), 1);
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  const middle: V3 = [-0.1, 0.65, 0];

  // The body: a section, all the way along
  const half = (x: number) =>
    0.85 * (1 - 0.3 * clamp((Math.abs(x) - 1.15) / 0.8) ** 3);
  const top = (x: number) =>
    x > 1
      ? 1 - 0.17 * ((x - 1) / 0.95) ** 2 - 0.12 * ((x - 1) / 0.95) ** 10
      : 1 + 0.022 * (1 - x) - 0.1 * clamp((-1.62 - x) / 0.33) ** 3;
  const low = (x: number) => {
    let y = 0.23 + 0.1 * clamp((Math.abs(x) - 1.7) / 0.25) ** 2;
    for (const at of wheels) {
      const d = Math.abs(x - at);
      if (d < ARCH) y = Math.max(y, 0.32 + Math.sqrt(ARCH * ARCH - d * d));
    }
    return y;
  };
  const body = (x: number, s: number, side: number): V3 => {
    const [y0, y1, w] = [low(x), top(x), half(x)];
    const y = Math.min(s / 0.6, 1) * (y1 - 0.07 - y0) + y0;
    const h = (y - 0.23) / (y1 - 0.23);
    const z = w * (1 - 0.07 * Math.abs(h - 0.55) ** 1.6 * 4);
    if (s <= 0.6) return [x, y, side * z];
    const turn = (clamp((s - 0.6) / 0.16) * Math.PI) / 2;
    const edge = z - 0.07 * (1 - Math.cos(turn));
    if (s <= 0.76) return [x, y1 - 0.07 + 0.07 * Math.sin(turn), side * edge];
    const left = 1 - (s - 0.76) / 0.24;
    return [x, y1 + 0.035 * (1 - left * left), side * edge * left];
  };
  // Where to cut it: closer together around the wheels and at the ends
  const cuts = [
    -1.95, -1.93, -1.89, -1.83, -1.76, 0.92, 1, 1.72, 1.8, 1.87, 1.92, 1.95,
  ];
  for (let x = -0.8; x < 0.75; x += 0.08) cuts.push(x);
  for (const at of wheels)
    for (let k = 0; k <= 16; k++) {
      const x = at - Math.cos((k / 16) * Math.PI) * ARCH;
      cuts.push(k === 0 ? x - 0.001 : k === 16 ? x + 0.001 : x);
    }
  cuts.push(0);
  cuts.sort((a, b) => a - b);
  const rows = [
    0, 0.05, 0.12, 0.2, 0.28, 0.36, 0.44, 0.52, 0.6, 0.632, 0.664, 0.696, 0.728,
    0.76, 0.82, 0.88, 0.94, 1,
  ];
  const many = cuts.length - 1;
  const at = (list: number[], t: number) => {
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
  const door = (x: number, s: number) =>
    x > 0 && x < 0.92 && s > 0.05 && s < 0.77;
  for (const side of [-1, 1]) {
    p.patch(
      many,
      rows.length - 1,
      (u, v) => body(at(cuts, u), at(rows, v), side),
      middle,
      (i, j) => {
        const x = ((cuts[i] as number) + (cuts[i + 1] as number)) / 2;
        const s = ((rows[j] as number) + (rows[j + 1] as number)) / 2;
        if (s > 0.76 && x < 1 && x > -1.76) return true; // the cabin
        return open && side > 0 && door(x, s);
      }
    );
    // The thickness of its lower edge
    p.patch(
      many,
      1,
      (u, v) => {
        const b = body(at(cuts, u), 0, side);
        return [b[0], b[1], b[2] - side * 0.09 * v];
      },
      [0, 5, 0]
    );
  }
  for (const end of [-1, 1]) {
    p.patch(
      16,
      12,
      (u, v) => {
        const f = 2 * u - 1;
        const b = body(end * 1.95, 0.76 * v, 1);
        return [
          end * (1.95 + 0.05 * (1 - f * f)),
          b[1] + 0.035 * (1 - f * f) * v ** 4,
          b[2] * f,
        ];
      },
      middle
    );
  }

  // The cabin, out of strips, with the windows left out
  const sills = [1.02, 0.87, 0.02, -0.07, -0.95, -1.79];
  const rails = [0.3, 0.2, 0.0, -0.08, -0.9, -1.46];
  const roof = (x: number) => 1.45 + 0.05 * (1 - ((x + 0.58) / 0.88) ** 2);
  const wall = (a: number, v: number, side: number): V3 => {
    const [x0, x1] = [at(sills, a / 5), at(rails, a / 5)];
    return [
      lerp(x0, x1, v),
      lerp(top(x0) - 0.005, roof(x1), v),
      side * (lerp(0.765, 0.6, v) + 0.03 * Math.sin(v * Math.PI)),
    ];
  };
  const bands = [0, 0.05, 0.9, 1];
  const strip = (f: (u: number, v: number) => V3, depth: V3 | null) => {
    p.patch(5, 5, f, middle);
    // Seen in the opening beside it, how thick it is
    if (!depth) return;
    for (const edge of [
      (t: number) => f(0, t),
      (t: number) => f(1, t),
      (t: number) => f(t, 0),
      (t: number) => f(t, 1),
    ])
      p.patch(5, 1, (u, v) => plus(edge(u), times(depth, v)), [0, 9, 0]);
  };
  const frame = (
    f: (a: number, v: number) => V3,
    across: number[],
    holes: number[],
    depth: V3
  ) => {
    for (let i = 0; i + 1 < across.length; i++)
      for (let j = 0; j < 3; j++) {
        if (j === 1 && holes.includes(i)) continue;
        strip(
          (u, v) =>
            f(
              lerp(across[i] as number, across[i + 1] as number, u),
              lerp(bands[j] as number, bands[j + 1] as number, v)
            ),
          depth
        );
      }
  };
  for (const side of [-1, 1]) {
    frame(
      (a, v) => wall(a, v, side),
      [0, 1, 2, 3, 4, 5],
      [1, 3],
      [0, 0, -side * 0.045]
    );
    // Rounded where the pieces meet
    for (let k = 0; k < 10; k++)
      p.tube(wall(k / 2, 1, side), wall((k + 1) / 2, 1, side), 0.028);
    p.tube(wall(0, 0, side), wall(0, 1, side), 0.026);
    p.tube(wall(5, 0, side), wall(5, 1, side), 0.026);
    p.ball([0.83, 1.09, side * 0.92], [0.06, 0.07, 0.1]);
  }
  for (const [a, bow] of [
    [0, 0.07],
    [5, -0.05],
  ] as const) {
    frame(
      (f, v) => {
        const b = wall(a, v, 1);
        return [b[0] + bow * (1 - f * f), b[1] + 0.035 * (1 - f * f), b[2] * f];
      },
      [-1, -0.9, 0.9, 1],
      [1],
      [a ? 0.04 : -0.04, 0, 0]
    );
  }
  p.patch(
    18,
    14,
    (u, v) => {
      const [x, f] = [lerp(0.3, -1.46, u), 2 * v - 1];
      const bow = lerp(0.07, -0.05, u) * (1 - f * f);
      return [x + bow, roof(x) + 0.035 * (1 - f * f) + 0.004, 0.61 * f];
    },
    middle
  );

  // Inside
  p.box([-1.76, 0.27, -0.6], [1.0, 0.33, 0.72]);
  p.box([-1.76, 0.2, -0.56], [1.8, 0.27, 0.56]);
  p.box([1.0, 0.27, -0.58], [1.75, 0.8, 0.58]);
  p.box([0.7, 0.72, -0.72], [1.02, 0.98, 0.72], 0.05);
  p.box([-1.76, 0.33, -0.62], [-1.5, 0.98, 0.62]);
  const seat = (x: number, z: number, wide: number) => {
    p.box([x - 0.26, 0.33, z - wide], [x + 0.24, 0.6, z + wide], 0.06);
    p.at(
      [x - 0.24, 0.52, z],
      0,
      () => {
        p.box([-0.07, 0, -wide], [0.07, 0.6, wide], 0.055);
        p.box([-0.045, 0.62, -0.13], [0.045, 0.8, 0.13], 0.04);
      },
      0,
      0.2
    );
  };
  seat(0.28, 0.36, 0.23);
  seat(0.28, -0.36, 0.23);
  seat(-0.72, 0, 0.56);
  for (let k = 0; k < 18; k++) {
    const on = (i: number): V3 => {
      const t = (i / 18) * Math.PI * 2;
      return [
        0.62 + 0.05 * Math.sin(t),
        0.92 + 0.17 * Math.sin(t),
        0.36 + 0.17 * Math.cos(t),
      ];
    };
    p.tube(on(k), on(k + 1), 0.016, 0.016, 8);
  }
  p.tube([0.62, 0.92, 0.36], [0.75, 0.86, 0.36], 0.035);
  for (const side of [-1, 1]) {
    const [a, b] = [side * 0.7, side * 0.735].sort((m, n) => m - n) as Point;
    if (!(open && side > 0)) p.box([0, 0.33, a], [0.95, 0.99, b]);
    p.box([-0.86, 0.33, a], [-0.02, 0.99, b]);
  }

  if (open) {
    // The driver's door, on its hinge
    const skin = (u: number, v: number, deep: number): V3 => {
      const b = body(lerp(0.01, 0.91, u), lerp(0.055, 0.68, v), 1);
      return [b[0] - 0.92, b[1], b[2] - deep - 0.82];
    };
    p.at([0.92, 0, 0.82], 1.0, () => {
      p.patch(12, 10, (u, v) => skin(u, v, 0), [-0.46, 0.6, -0.05]);
      p.patch(
        12,
        10,
        (u, v) => [skin(u, v, 0)[0], skin(u, v, 0)[1], -0.08],
        [-0.46, 0.6, 0]
      );
      for (const edge of [
        (t: number): Point => [0, t],
        (t: number): Point => [1, t],
        (t: number): Point => [t, 0],
        (t: number): Point => [t, 1],
      ])
        p.patch(
          10,
          1,
          (u, v) => {
            const on = skin(...edge(u), 0);
            return [on[0], on[1], lerp(on[2], -0.08, v)];
          },
          [-0.46, 0.65, -0.04]
        );
      const rim = [
        wall(2, 0, 1),
        wall(2, 0.95, 1),
        wall(1, 0.95, 1),
        wall(1, 0, 1),
      ].map((b): V3 => [b[0] - 0.92, b[1], b[2] - 0.82]);
      rim.slice(1).forEach((b, k) => p.tube(rim[k] as V3, b, 0.024));
      p.box([-0.84, 0.8, 0.0], [-0.68, 0.835, 0.045], 0.012);
    });
  }
  // The lines of its other doors, and their handles
  const line = (x: number, side: number, s0: number, s1: number) =>
    p.ink(() =>
      p.patch(
        1,
        10,
        (u, v) =>
          plus(body(x + 0.011 * u, lerp(s0, s1, v), side), [
            0,
            0,
            side * 0.006,
          ]),
        middle
      )
    );
  for (const side of [-1, 1]) {
    line(-0.035, side, 0.05, 0.62);
    if (!open || side < 0) line(0.92, side, 0.05, 0.62);
    for (const x of open && side > 0 ? [-0.24] : [-0.24, 0.7]) {
      const [a, b] = [side * 0.83, side * 0.87].sort((m, n) => m - n) as Point;
      p.box([x - 0.08, 0.81, a], [x + 0.08, 0.84, b], 0.012);
    }
  }

  for (const x of wheels) {
    for (const s of [-1, 1]) {
      p.at([x, 0.32, s * 0.84], s > 0 ? 0 : Math.PI, () => {
        p.ink(() =>
          p.lathe(
            [0, 0, 0],
            [
              [0.215, -0.01],
              [0.225, 0.005],
              [0.28, 0.008],
              [0.31, -0.01],
              [0.32, -0.04],
              [0.32, -0.21],
            ]
          )
        );
        p.lathe(
          [0, 0, 0],
          [
            [0, 0],
            [0.05, -0.004],
            [0.055, -0.05],
            [0.19, -0.06],
            [0.2, -0.004],
            [0.215, -0.004],
          ]
        );
        for (let k = 0; k < 5; k++) {
          const t = (k / 5) * Math.PI * 2 + 0.3;
          p.tube(
            [Math.cos(t) * 0.04, Math.sin(t) * 0.04, -0.03],
            [Math.cos(t) * 0.2, Math.sin(t) * 0.2, -0.025],
            0.028,
            0.02,
            8
          );
        }
      });
    }
  }
  p.ink(() => p.box([1.9, 0.4, -0.36], [2.006, 0.5, 0.36], 0.02));
  p.glow(() => {
    for (const s of [-1, 1]) p.ball([1.9, 0.64, s * 0.49], [0.13, 0.05, 0.13]);
  });
}

// ---- what the pictures are on -----------------------------------------------
// They stand behind the places, on the top of the stand itself. Pictures are
// drawn at z -0.042.

const FOOT = -BOARD;
const FACE = -0.03;

function display(i: number): Screen {
  const { x, y, w, h } = DISPLAYS[i]?.main as Screen;
  return { x, y: y - PLINTH - BOARD, w, h };
}

// Something flat with a rim around a picture
function panel(p: Place, { x, y, w, h }: Screen, rim: number, deep: number) {
  const [l, r, b, t] = [x - w - rim, x + w + rim, y - h - rim, y + h + rim];
  p.box([l, b, FACE], [r, t, FACE + deep], 0.006);
  const out = FACE - 0.03;
  const lip = 0.004; // the picture goes a little way under it
  p.box([l, b, out], [r, y - h + lip, FACE + 0.01], 0.006);
  p.box([l, y + h - lip, out], [r, t, FACE + 0.01], 0.006);
  p.box([l, b, out], [x - w + lip, t, FACE + 0.01], 0.006);
  p.box([x + w - lip, b, out], [r, t, FACE + 0.01], 0.006);
}

const billboard = (p: Place) =>
  p.plain(() => {
    const d = display(0);
    panel(p, d, 0.035, 0.035);
    const low = d.y - d.h - 0.035;
    for (const x of [-0.56, 0.56]) {
      p.box([x - 0.028, FOOT, 0.04], [x + 0.028, d.y + d.h - 0.06, 0.09]);
      p.box([x - 0.075, FOOT, 0.0], [x + 0.075, FOOT + 0.02, 0.13]);
      p.tube([x, FOOT + 0.02, 0.4], [x, d.y + 0.1, 0.07], 0.012);
    }
    for (const [a, b] of [
      [-0.55, 0.55],
      [0.55, -0.55],
    ] as const)
      p.tube([a, 0.05, 0.075], [b, d.y + d.h - 0.12, 0.075], 0.009);
    // The walkway under it, for whoever changes the picture
    p.box([-0.84, low - 0.028, -0.085], [0.84, low - 0.016, 0.02]);
  });

const gantry = (p: Place) =>
  p.plain(() => {
    const d = display(1);
    panel(p, d, 0.04, 0.07);
    const top = 1.45;
    for (const x of [-0.98, 0.98]) {
      p.box([x - 0.03, FOOT, 0.0], [x + 0.03, top, 0.06]);
      p.box([x - 0.08, FOOT, -0.03], [x + 0.08, FOOT + 0.022, 0.1]);
    }
    p.box([-1.01, top, -0.005], [1.01, top + 0.055, 0.065]);
    for (const x of [-0.36, 0.36])
      p.tube([x, d.y + d.h, 0.01], [x, top, 0.01], 0.009);
  });

const musicStand = (p: Place) =>
  p.plain(() => {
    const d = display(3);
    panel(p, d, 0.02, 0.018);
    const low = d.y - d.h - 0.02;
    // The ledge the page rests on, and a clip at each side
    p.box([-0.77, low - 0.022, -0.13], [0.77, low, 0.0]);
    p.box([-0.77, low - 0.022, -0.136], [0.77, low + 0.026, -0.126]);
    p.tube([0, low + 0.2, 0.03], [0, 0.12, 0.17], 0.02, 0.02, 20);
    p.tube([0, 0.3, 0.133], [0, FOOT + 0.05, 0.18], 0.028, 0.028, 20);
    for (const a of [0.35, 2.45, 4.55])
      p.tube(
        [0, 0.12, 0.17],
        [Math.sin(a) * 0.36, FOOT + 0.012, 0.2 + Math.cos(a) * 0.32],
        0.014
      );
  });

const monitors = (p: Place) =>
  p.plain(() => {
    const down = PLINTH + BOARD;
    const all = [
      display(4),
      ...(DISPLAYS[4]?.more ?? []).map((d) => ({ ...d, y: d.y - down })),
    ];
    for (const d of all) {
      panel(p, d, d.x ? 0.016 : 0.024, 0.026);
      p.box(
        [d.x - d.w * 0.6, d.y - d.h * 0.6, 0],
        [d.x + d.w * 0.6, d.y + d.h * 0.6, 0.03],
        0.012
      );
      // Its arm
      p.tube([d.x, d.y, 0.02], [d.x, d.y, 0.14], 0.016);
    }
    for (const x of [-0.8, 0.8]) p.tube([x, 0.5, 0.14], [x, 1.06, 0.14], 0.016);
    p.tube([-0.8, 0.79, 0.14], [0.8, 0.79, 0.14], 0.018);
    p.tube([0, FOOT + 0.02, 0.14], [0, 0.86, 0.14], 0.03);
    p.box([-0.34, FOOT, 0.0], [0.34, FOOT + 0.022, 0.34], 0.008);
  });

const phone = (p: Place) =>
  p.plain(() => {
    const d = display(5);
    const [w, h] = [d.w + 0.02, d.h + 0.02];
    // One piece, with round corners
    const outline: Point[] = [];
    for (let corner = 0; corner < 4; corner++)
      for (let k = 0; k <= 8; k++) {
        const a = ((corner + k / 8) * Math.PI) / 2;
        const [sx, sy] = [
          corner === 0 || corner === 3 ? 1 : -1,
          corner < 2 ? 1 : -1,
        ];
        outline.push([
          sx * (w - 0.05) + Math.cos(a) * 0.05,
          sy * (h - 0.05) + Math.sin(a) * 0.05,
        ]);
      }
    p.at([0, d.y, FACE], 0, () => p.slab(outline, -0.05, 0.004), -Math.PI / 2);
    p.box(
      [w - 0.002, d.y + 0.16, FACE + 0.012],
      [w + 0.007, d.y + 0.26, FACE + 0.034]
    );
    // What holds it up
    p.box([-0.2, FOOT, -0.02], [0.2, FOOT + 0.025, 0.3], 0.01);
    p.box([-0.09, FOOT, 0.03], [0.09, d.y - 0.1, 0.075], 0.012);
    p.box([-0.14, d.y - h - 0.03, FACE - 0.045], [0.14, d.y - h, 0.075], 0.01);
  });

const projector = (p: Place) =>
  p.plain(() => {
    const d = display(6);
    const [top, low] = [d.y + d.h, d.y - d.h];
    p.box(
      [-d.w - 0.03, low - 0.03, FACE],
      [d.w + 0.03, top + 0.05, FACE + 0.005]
    );
    // Rolled up in here when nobody needs it
    p.tube(
      [-d.w - 0.07, top + 0.07, 0],
      [d.w + 0.07, top + 0.07, 0],
      0.04,
      0.04,
      28
    );
    p.tube(
      [-d.w - 0.05, low - 0.035, FACE],
      [d.w + 0.05, low - 0.035, FACE],
      0.014
    );
    p.tube([0, FOOT + 0.16, 0.08], [0, top + 0.09, 0.03], 0.014);
    for (const a of [0.2, 2.3, 4.4])
      p.tube(
        [0, 0.26, 0.08],
        [Math.sin(a) * 0.4, FOOT + 0.01, 0.16 + Math.cos(a) * 0.32],
        0.012
      );
  });

const clipboard = (p: Place) =>
  p.plain(() => {
    const d = display(9);
    const [w, top, low] = [d.w + 0.045, d.y + d.h + 0.075, d.y - d.h - 0.035];
    p.box([-w, low, FACE + 0.004], [w, top, FACE + 0.026], 0.01);
    // A few more pages under this one
    p.box(
      [-d.w - 0.004, d.y - d.h - 0.006, FACE - 0.004],
      [d.w + 0.006, d.y + d.h, FACE + 0.004]
    );
    p.box(
      [-0.12, d.y + d.h - 0.012, FACE - 0.034],
      [0.12, d.y + d.h + 0.045, FACE + 0.004],
      0.012
    );
    p.tube(
      [-0.05, d.y + d.h + 0.05, FACE - 0.012],
      [0.05, d.y + d.h + 0.05, FACE - 0.012],
      0.024,
      0.024,
      20
    );
    p.tube(
      [-0.13, d.y + d.h + 0.012, FACE - 0.034],
      [0.13, d.y + d.h + 0.012, FACE - 0.034],
      0.009
    );
    // Leaning on a small easel
    for (const s of [-1, 1])
      p.tube([s * 0.19, FOOT, 0.03], [s * 0.05, top - 0.12, 0.012], 0.012);
    p.tube([0, FOOT, 0.4], [0, top - 0.14, 0.02], 0.012);
    p.box([-0.24, low - 0.024, -0.05], [0.24, low, 0.03]);
  });

const television = (p: Place) =>
  p.plain(() => {
    const d = display(10);
    const [w, low, top] = [d.w + 0.07, d.y - d.h - 0.15, d.y + d.h + 0.07];
    p.box([-w, low, FACE + 0.012], [w, top, 0.3], 0.035);
    p.box([-w + 0.12, low + 0.06, 0.29], [w - 0.12, top - 0.08, 0.4], 0.04);
    panel(p, d, 0.03, 0.05);
    // Two knobs and what the sound comes out of
    const y = low + 0.058;
    for (const x of [0.52, 0.65]) {
      p.tube([x, y, FACE + 0.014], [x, y, FACE - 0.022], 0.032, 0.028, 28);
      p.box(
        [x - 0.004, y - 0.024, FACE - 0.03],
        [x + 0.004, y + 0.024, FACE - 0.02]
      );
    }
    p.ink(() => {
      for (let k = 0; k < 5; k++)
        p.box(
          [-0.68, y - 0.026 + k * 0.013, FACE + 0.006],
          [-0.2, y - 0.021 + k * 0.013, FACE + 0.014]
        );
    });
    for (const x of [-1, 1])
      for (const [z, out] of [
        [0.04, -0.02],
        [0.26, 0.05],
      ] as const)
        p.tube(
          [x * 0.6, low + 0.01, z],
          [x * 0.7, FOOT, z + out],
          0.022,
          0.011,
          16
        );
    p.ball([0, top, 0.14], [0.06, 0.035, 0.06]);
    p.tube([0, top + 0.02, 0.14], [-0.3, top + 0.24, 0.16], 0.005);
    p.tube([0, top + 0.02, 0.14], [0.24, top + 0.25, 0.12], 0.005);
    p.ball([-0.3, top + 0.24, 0.16], [0.011, 0.011, 0.011]);
    p.ball([0.24, top + 0.25, 0.12], [0.011, 0.011, 0.011]);
  });

const blackboard = (p: Place) =>
  p.plain(() => {
    const d = display(11);
    panel(p, d, 0.04, 0.03);
    const low = d.y - d.h - 0.04;
    p.box([-d.w, low - 0.012, -0.12], [d.w, low, -0.02]);
    p.box([-0.3, low, -0.1], [-0.23, low + 0.01, -0.09]);
    p.box([-0.2, low, -0.105], [-0.14, low + 0.01, -0.095]);
    p.box([0.42, low, -0.115], [0.56, low + 0.026, -0.075], 0.006);
    for (const s of [-1, 1]) {
      const x = s * (d.w + 0.075);
      p.box([x - 0.018, FOOT + 0.05, 0.05], [x + 0.018, d.y + 0.3, 0.09]);
      p.box([x - 0.018, FOOT + 0.05, -0.1], [x + 0.018, FOOT + 0.085, 0.36]);
      // It turns over, around here
      p.tube([s * (d.w + 0.03), d.y, 0.0], [x, d.y, 0.05], 0.014);
      for (const z of [-0.07, 0.33])
        p.tube(
          [x - 0.012, FOOT + 0.027, z],
          [x + 0.012, FOOT + 0.027, z],
          0.027,
          0.027,
          28
        );
    }
    p.box([-d.w - 0.07, 0.1, 0.055], [d.w + 0.07, 0.13, 0.085]);
  });

const office = (p: Place) => {
  const d = display(8);
  p.plain(() => {
    p.box([-1.12, 0.185, -0.12], [1.12, 1.42, -0.105]);
    p.box([-1.12, 1.42, -0.128], [1.12, 1.45, -0.1]);
    for (const x of [-0.9, 0.9])
      p.box([x - 0.02, FOOT, -0.105], [x + 0.02, 1.2, 0.2]);
  });
  p.at([0, 0, -0.09], 0, () => p.plain(() => panel(p, d, 0.045, 0.02)));
};

// ---- the places --------------------------------------------------------------
// In the same order as data/projects.ts

const PLACES: (() => Place)[] = [
  // PanduLink. Pulled over at the side of a long road. The door is open and
  // the light is on inside.
  () => {
    const p = new Place([-0.03, 0.222, -0.27]);
    billboard(p);
    // The verge, and the rail along it
    p.box([-1.12, 0, -0.125], [1.12, 0.009, -0.05], 0.003);
    p.box([-1.1, 0.045, -0.094], [1.1, 0.066, -0.089], 0.002);
    for (let k = 0; k < 9; k++)
      p.box([-1.0 + k * 0.25, 0.008, -0.089], [-0.99 + k * 0.25, 0.062, -0.08]);
    for (let k = 0; k < 6; k++)
      p.box([-1.02 + k * 0.37, 0, -0.474], [-0.83 + k * 0.37, 0.0014, -0.464]);
    p.at([0.02, 0, -0.27], Math.PI + 0.1, () => car(p, true), 0, 0, 0.17);
    return p;
  },
  // Causeway VTL. A queue of luggage, and one bus. Its door is open.
  () => {
    const p = new Place([0.7, 0.165, -0.27]);
    gantry(p);
    p.box([-1.1, 0, -0.45], [0.36, 0.008, -0.2], 0.002);
    const bag = (
      x: number,
      z: number,
      w: number,
      h: number,
      yaw: number,
      fallen = false
    ) =>
      p.at(
        [x, fallen ? 0.026 : 0.012, z],
        yaw,
        () => {
          const make = () => {
            p.box([-w / 2, 0.004, -0.016], [w / 2, h, 0.016], 0.005);
            for (const s of [-1, 1])
              p.box(
                [s * w * 0.28 - 0.002, h, 0.008],
                [s * w * 0.28 + 0.002, h + 0.03, 0.011]
              );
            p.box([-w * 0.3, h + 0.028, 0.008], [w * 0.3, h + 0.032, 0.011]);
          };
          make();
        },
        fallen ? -Math.PI / 2 : 0
      );
    for (let k = 0; k < 15; k++) {
      const x = 0.27 - k * 0.088 - (k > 9 ? 0.02 : 0);
      const make = () =>
        bag(
          x,
          -0.33 + Math.sin(k * 0.55) * 0.055,
          0.036 + chance(k) * 0.024,
          0.05 + chance(k + 40) * 0.045,
          (chance(k + 9) - 0.5) * 0.9,
          k === 8
        );
      if (k % 5 === 2) p.ink(make);
      else make();
    }
    bus(p);
    return p;
  },
  // StratViz. The price climbed all night. At the very top somebody put a
  // chair, and a lamp, and the next bar is a long way down.
  () => {
    const p = new Place([0.3, 0.268, -0.3]);
    const steps = [
      0.022, 0.034, 0.028, 0.044, 0.056, 0.048, 0.06, 0.052, 0.066, 0.082,
      0.074, 0.09, 0.086, 0.1, 0.116, 0.108, 0.122, 0.134, 0.13, 0.142, 0.142,
      0.058, 0.026, 0.034, 0.014, 0.02, 0.01,
    ];
    steps.forEach((high, k) => {
      const x = -1.05 + k * 0.066;
      const before = steps[k - 1] ?? 0.012;
      const make = () => {
        p.box([x, 0, -0.38], [x + 0.06, high, -0.21], 0.002);
        if (k !== 20 && k !== 19)
          p.box(
            [x + 0.028, high, -0.297],
            [x + 0.032, high + 0.012 + chance(k) * 0.02, -0.293]
          );
      };
      if (high < before) p.ink(make);
      else make();
    });
    p.at([0.234, 0.142, -0.3], -1.15, () => chair(p), 0, 0, 0.72);
    p.at([0.3, 0.142, -0.3], 0, () => floorLamp(p, 0, 0, 0.142));
    // What fell
    p.at([0.86, 0.003, -0.4], 0.5, () =>
      p.tube([0, 0.008, 0], [0.03, 0.008, 0], 0.008)
    );
    for (const [x, z, a] of [
      [0.62, -0.42, 0.4],
      [0.74, -0.44, 1.9],
      [0.98, -0.3, 0.9],
    ] as const)
      paper(p, x, z, a);
    return p;
  },
  // Woodshed. Middle of a piece. The stool has been pushed back and the pages
  // have come off the stand.
  () => {
    const p = new Place([-0.42, 0.215, -0.33]);
    musicStand(p);
    p.ink(() => {
      const top: Point[] = [
        [-0.26, -0.12],
        [-0.26, 0.17],
        [0.33, 0.17],
        [0.38, 0.13],
        [0.385, 0.08],
        [0.34, 0.02],
        [0.25, -0.02],
        [0.17, -0.06],
        [0.1, -0.105],
        [0.02, -0.12],
      ];
      p.at([0, 0, -0.29], 0, () => {
        p.slab(top, 0.078, 0.12);
        p.box([-0.33, 0.078, -0.12], [-0.26, 0.094, 0.17], 0.003);
        for (const [x, z] of [
          [-0.24, -0.08],
          [-0.24, 0.13],
          [0.3, 0.1],
        ] as const)
          p.tube([x, 0.078, z], [x, 0, z], 0.011, 0.006, 8);
        // The lid, up on its stick
        p.at(
          [0, 0.122, 0.17],
          0,
          () =>
            p.slab(
              top.map(([x, z]) => [x, z - 0.17]),
              0,
              0.006
            ),
          0.42
        );
        p.tube([0.05, 0.12, -0.09], [0.06, 0.215, -0.07], 0.002, 0.002, 6);
        p.box([-0.2, 0.12, -0.04], [-0.195, 0.165, 0.1]);
      });
    });
    // Keys
    p.box([-0.325, 0.094, -0.402], [-0.272, 0.1, -0.128]);
    p.ink(() => {
      for (let k = 0; k < 26; k++)
        if (k % 7 !== 1 && k % 7 !== 4)
          p.box(
            [-0.3, 0.1, -0.397 + k * 0.0103],
            [-0.272, 0.104, -0.393 + k * 0.0103]
          );
    });
    p.at([-0.6, 0, -0.35], 0.5, () => {
      p.box([-0.035, 0.05, -0.05], [0.035, 0.062, 0.05], 0.005);
      for (const x of [-0.028, 0.028])
        for (const z of [-0.042, 0.042])
          p.box([x - 0.003, 0, z - 0.003], [x + 0.003, 0.05, z + 0.003]);
    });
    floorLamp(p, -0.42, -0.2, 0.24);
    const pages = [
      [-0.78, -0.42, 0.3],
      [-0.7, -0.22, 1.2],
      [-0.9, -0.3, 2.1],
      [-0.36, -0.45, 0.9],
      [0.5, -0.44, 1.7],
      [-1.0, -0.42, 0.7],
      [0.16, -0.455, 1.45],
    ] as const;
    pages.forEach(([x, z, a]) => paper(p, x, z, a));
    for (const [k, y] of [0.12, 0.122, 0.124].entries())
      paper(p, -0.12 + k * 0.012, -0.34, 1.5 + k * 0.2, y);
    // A metronome, stopped at the end of a beat
    p.at([0.78, 0, -0.28], 0.3, () => {
      p.at([0, 0, 0], Math.PI / 4, () =>
        p.tube([0, 0, 0], [0, 0.1, 0], 0.045, 0.018, 4)
      );
      p.ink(() =>
        p.tube([0, 0.015, -0.033], [0.034, 0.11, -0.02], 0.002, 0.002, 6)
      );
    });
    return p;
  },
  // Trading research. One candle for every idea. One of them has not gone out.
  () => {
    const p = new Place([0.31, 0.15, -0.33]);
    monitors(p);
    let left = 415;
    for (let k = 0; left > 0; k++) {
      const [col, row] = [k % 52, Math.floor(k / 52)];
      const x =
        -1.07 + col * 0.0417 + (row % 2) * 0.02 + (chance(k) - 0.5) * 0.016;
      const z = -0.455 + row * 0.041 + (chance(k + 700) - 0.5) * 0.016;
      left--;
      // The others keep a little away from it
      const [dx, dz] = [x - 0.31, z + 0.33];
      const apart = Math.hypot(dx, dz);
      const push =
        apart < 0.2 ? (0.13 + apart * 0.35) / Math.max(apart, 0.01) : 1;
      const [cx, cz] = [0.31 + dx * push, -0.33 + dz * push];
      const tall = 0.008 + Math.pow(chance(k + 90), 2.2) * 0.036;
      const r = 0.0085 + chance(k + 300) * 0.004;
      p.tube([cx, 0, cz], [cx, tall, cz], r * 1.12, r, 7);
      p.ink(() =>
        p.tube(
          [cx, tall, cz],
          [cx + (chance(k + 5) - 0.5) * 0.008, tall + 0.008, cz],
          0.0013,
          0.0009,
          4
        )
      );
    }
    p.tube([0.31, 0, -0.33], [0.31, 0.112, -0.33], 0.018, 0.016, 16);
    p.glow(() => {
      p.tube([0.31, 0.118, -0.33], [0.31, 0.134, -0.33], 0.004, 0.0105, 12);
      p.tube([0.31, 0.134, -0.33], [0.313, 0.176, -0.33], 0.0105, 0, 12);
    });
    return p;
  },
  // UTHM Ride. The last bus went. Someone's bag is on the bench, and a pair of
  // headlights is coming.
  () => {
    const p = new Place([-0.52, 0.19, -0.27]);
    phone(p);
    p.box([-0.82, 0, -0.34], [-0.22, 0.01, -0.12], 0.003);
    p.at([-0.52, 0.01, -0.24], 0, () => {
      p.box([-0.23, 0.2, -0.1], [0.23, 0.209, 0.1], 0.003);
      for (const x of [-0.21, 0.21])
        p.box([x - 0.005, 0, 0.075], [x + 0.005, 0.2, 0.085]);
      p.box([-0.21, 0.03, 0.079], [0.09, 0.185, 0.082]);
      p.glow(() => {
        p.box([0.11, 0.03, 0.073], [0.2, 0.185, 0.081]);
        p.box([-0.15, 0.196, -0.012], [0.15, 0.2, 0.012]);
      });
      p.box([-0.17, 0.05, 0.02], [0.06, 0.057, 0.065], 0.002);
      for (const x of [-0.14, 0.03])
        p.box([x - 0.004, 0, 0.03], [x + 0.004, 0.05, 0.055]);
      p.ink(() => {
        p.at(
          [-0.09, 0.057, 0.04],
          0.25,
          () => {
            p.box([-0.02, 0, -0.012], [0.02, 0.048, 0.014], 0.007);
            p.box([-0.014, 0.004, -0.02], [0.014, 0.026, -0.011], 0.004);
          },
          0,
          0.1
        );
      });
    });
    p.tube([-0.93, 0, -0.3], [-0.93, 0.17, -0.3], 0.003, 0.003, 6);
    p.tube([-0.93, 0.165, -0.306], [-0.93, 0.165, -0.301], 0.022, 0.022, 16);
    for (let k = 0; k < 9; k++)
      p.box([-1.06 + k * 0.25, 0, -0.412], [-0.95 + k * 0.25, 0.002, -0.406]);
    p.at([0.84, 0, -0.36], Math.PI + 0.06, () => car(p, false), 0, 0, 0.095);
    streetLamp(p, 0.32, -0.16, 0.2, -0.07);
    return p;
  },
  // AI Finance App. Every way up but one stops in the air.
  () => {
    const p = new Place([0.645, 0.2, -0.36]);
    projector(p);
    const flight = (
      x: number,
      z: number,
      yaw: number,
      steps: number,
      ends = false
    ) =>
      p.at([x, 0, z], yaw, () => {
        for (let k = 0; k < steps; k++) {
          const [a, y] = [k * 0.021, (k + 1) * 0.0125];
          p.box([a, y - 0.012, -0.034], [a + 0.026, y, 0.034], 0.001);
        }
        const [a, y] = [steps * 0.021, steps * 0.0125];
        if (ends) {
          p.box([a, y - 0.012, -0.05], [a + 0.115, y, 0.05], 0.002);
          for (const s of [-0.03, 0.03])
            p.tube(
              [a + 0.095, 0, s],
              [a + 0.095, y - 0.012, s],
              0.003,
              0.003,
              6
            );
        } else if (steps > 4) {
          p.tube(
            [a * 0.72, 0, 0],
            [a * 0.72, y * 0.72 - 0.01, 0],
            0.003,
            0.003,
            6
          );
        }
      });
    flight(-1.02, -0.36, 0.12, 9);
    flight(-0.7, -0.2, -0.35, 6);
    flight(-0.52, -0.4, 0.3, 12);
    flight(-0.08, -0.22, 2.75, 4);
    flight(-0.12, -0.42, 0.06, 7);
    flight(0.98, -0.2, 2.9, 5);
    flight(1.05, -0.43, 2.95, 3);
    flight(0.4, -0.3, 0, 11, true);
    // The door at the top of it
    p.at([0.715, 0.1375, -0.3], -0.8, () => {
      p.box([-0.004, 0, -0.036], [0.004, 0.094, -0.031]);
      p.box([-0.004, 0, 0.031], [0.004, 0.094, 0.036]);
      p.box([-0.004, 0.09, -0.036], [0.004, 0.096, 0.036]);
      p.glow(() =>
        p.sheet(
          [0, 0, -0.031],
          [0, 0, 0.031],
          [0, 0.09, 0.031],
          [0, 0.09, -0.031]
        )
      );
      p.at([-0.004, 0, 0.031], -0.95, () =>
        p.box([-0.004, 0.001, -0.06], [0, 0.089, 0], 0.001)
      );
    });
    // Some of the steps came down
    for (const [x, z, a] of [
      [-0.3, -0.33, 0.7],
      [-0.23, -0.29, 1.9],
      [0.2, -0.45, 0.3],
    ] as const) {
      p.at(
        [x, 0.001, z],
        a,
        () => p.box([-0.013, 0, -0.034], [0.013, 0.012, 0.034], 0.001),
        0,
        0.12
      );
    }
    return p;
  },
  // Scan & Go. A trolley left in the middle of the shop, and what rolled away.
  () => {
    const p = new Place([-0.8, 0.13, -0.4]);
    // The fridge, still humming
    p.box([-1.0, 0, -0.32], [-0.62, 0.225, -0.13], 0.004);
    p.glow(() => {
      p.sheet(
        [-0.985, 0.03, -0.3215],
        [-0.815, 0.03, -0.3215],
        [-0.815, 0.205, -0.3215],
        [-0.985, 0.205, -0.3215]
      );
      p.sheet(
        [-0.805, 0.03, -0.3215],
        [-0.635, 0.03, -0.3215],
        [-0.635, 0.205, -0.3215],
        [-0.805, 0.205, -0.3215]
      );
    });
    p.ink(() => {
      for (const y of [0.078, 0.128, 0.17]) {
        p.box([-0.985, y, -0.326], [-0.635, y + 0.003, -0.323]);
        for (let k = 0; k < 9; k++) {
          if (chance(k + y * 90) < 0.45) continue;
          p.box(
            [-0.975 + k * 0.038, y + 0.003, -0.3255],
            [-0.955 + k * 0.038, y + 0.03, -0.3225]
          );
        }
      }
    });
    // The trolley
    p.at([-0.05, 0, -0.32], 0.55, () => {
      const bar = (a: V3, b: V3) => p.tube(a, b, 0.0022, 0.0022, 5);
      for (const s of [-1, 1]) {
        for (let k = 0; k <= 5; k++) {
          const y = 0.075 + k * 0.014;
          bar(
            [-0.09 + k * 0.001, y, s * (0.035 + k * 0.003)],
            [0.1 + k * 0.006, y + 0.004, s * (0.028 + k * 0.003)]
          );
        }
        for (let k = 0; k < 8; k++)
          bar(
            [-0.088 + k * 0.027, 0.075, s * (0.035 - k * 0.001)],
            [-0.085 + k * 0.03, 0.147, s * (0.05 - k * 0.001)]
          );
        bar([-0.09, 0.075, s * 0.035], [-0.115, 0.17, s * 0.05]);
        bar([-0.08, 0.02, s * 0.04], [0.1, 0.022, s * 0.028]);
        bar([-0.08, 0.02, s * 0.04], [-0.09, 0.075, s * 0.035]);
        p.ink(() => {
          for (const x of [-0.078, 0.095])
            p.tube(
              [x, 0.011, s * 0.036 - 0.003],
              [x, 0.011, s * 0.036 + 0.003],
              0.011,
              0.011,
              12
            );
        });
      }
      for (let k = 0; k < 6; k++) {
        bar(
          [0.1 + k * 0.006, 0.079 + k * 0.014, -0.03],
          [0.1 + k * 0.006, 0.079 + k * 0.014, 0.03]
        );
        bar(
          [-0.088, 0.075, -0.033 + k * 0.013],
          [0.1, 0.079, -0.028 + k * 0.011]
        );
      }
      p.ink(() =>
        p.tube([-0.115, 0.17, -0.055], [-0.115, 0.17, 0.055], 0.005, 0.005, 8)
      );
      p.box([-0.06, 0.08, -0.025], [-0.01, 0.15, 0.01], 0.003);
      p.tube([0.03, 0.08, 0.005], [0.03, 0.125, 0.005], 0.014);
    });
    // Tins
    for (const [x, z, a] of [
      [0.24, -0.4, 0.4],
      [0.36, -0.3, 1.3],
      [0.55, -0.42, 2.2],
      [0.8, -0.34, 0.2],
    ] as const) {
      p.at([x, 0.015, z], a, () =>
        p.tube([-0.017, 0, 0], [0.017, 0, 0], 0.014, 0.014, 14)
      );
    }
    // Shelves with nothing much on them
    for (const y of [0.004, 0.066, 0.128, 0.19])
      p.box([0.42, y, -0.21], [1.08, y + 0.006, -0.12]);
    p.box([0.42, 0, -0.122], [1.08, 0.2, -0.116]);
    for (const x of [0.42, 0.747, 1.074])
      p.box([x, 0, -0.21], [x + 0.006, 0.2, -0.12]);
    p.box([0.62, 0.072, -0.19], [0.65, 0.108, -0.16], 0.002);
    p.ink(() => p.tube([0.93, 0.134, -0.17], [0.93, 0.166, -0.17], 0.012));
    return p;
  },
  // AsiaPacTalents. A row of chairs outside a door. The last one waiting has
  // been called in, and left a case behind.
  () => {
    const p = new Place([0.7, 0.13, -0.24]);
    office(p);
    const wall = (a: number, b: number, y = 0) =>
      p.box([a, y, -0.12], [b, 0.186, -0.105]);
    wall(-1.12, 0.63);
    wall(0.77, 1.12);
    p.box([-1.08, 0, -0.126], [0.63, 0.014, -0.12]);
    p.glow(() =>
      p.sheet(
        [0.63, 0, -0.112],
        [0.77, 0, -0.112],
        [0.77, 0.185, -0.112],
        [0.63, 0.185, -0.112]
      )
    );
    p.at([0.63, 0, -0.12], 0.85, () => {
      p.box([0, 0.002, -0.008], [0.138, 0.183, 0], 0.001);
      p.ink(() =>
        p.tube([0.122, 0.09, -0.016], [0.122, 0.09, 0.006], 0.004, 0.004, 8)
      );
    });
    for (let k = 0; k < 7; k++) {
      p.at(
        [-0.92 + k * 0.19, 0, -0.17],
        k === 5 ? -0.5 : 0,
        () => chair(p),
        0,
        0,
        1.12
      );
    }
    p.ink(() => {
      // Its case, on the floor, and a coat over the back
      p.at([0.11, 0, -0.21], 0.35, () => {
        p.box([-0.034, 0, -0.01], [0.034, 0.046, 0.01], 0.004);
        p.box([-0.01, 0.046, -0.002], [0.01, 0.054, 0.002]);
      });
      p.at(
        [0.03, 0.068, -0.145],
        -0.5,
        () => p.box([-0.033, 0, -0.004], [0.033, 0.074, 0.006], 0.004),
        0.08
      );
      // A clock
      p.box([-0.332, 0.185, -0.1285], [-0.328, 0.2, -0.1265]);
      p.box([-0.332, 0.183, -0.1285], [-0.318, 0.187, -0.1265]);
    });
    p.tube([-0.33, 0.185, -0.1262], [-0.33, 0.185, -0.12], 0.024, 0.024, 20);
    paper(p, 0.38, -0.36, 0.7);
    paper(p, 0.45, -0.32, 2.0);
    return p;
  },
  // Healthcare System. The covers are thrown back. The slippers are gone from
  // one side, and the chair beside the bed is still pulled close.
  () => {
    const p = new Place([0.2, 0.165, -0.24]);
    clipboard(p);
    p.at([-0.16, 0, -0.27], 0.1, () => {
      p.box([-0.25, 0.05, -0.085], [0.25, 0.06, 0.085], 0.003);
      p.box([-0.245, 0.06, -0.08], [0.245, 0.085, 0.08], 0.01);
      p.box([0.13, 0.085, -0.055], [0.225, 0.105, 0.055], 0.01);
      p.box([0.25, 0, -0.088], [0.257, 0.15, 0.088], 0.002);
      p.box([-0.257, 0, -0.088], [-0.25, 0.11, 0.088], 0.002);
      for (const x of [-0.22, 0.22])
        for (const z of [-0.075, 0.075]) p.tube([x, 0, z], [x, 0.05, z], 0.005);
      // The blanket, pushed down and over the side
      p.box([-0.24, 0.086, -0.083], [-0.06, 0.096, 0.083], 0.005);
      p.at(
        [-0.06, 0.094, 0],
        0.12,
        () => p.box([-0.05, 0, -0.08], [0.03, 0.02, 0.075], 0.009),
        0.05,
        0.08
      );
      p.at(
        [-0.09, 0.092, -0.083],
        0,
        () => p.box([-0.09, -0.062, -0.008], [0.05, 0.002, 0.001], 0.003),
        0.1,
        0.06
      );
    });
    p.box([0.15, 0, -0.29], [0.24, 0.085, -0.2], 0.004);
    p.tube([0.2, 0.085, -0.24], [0.2, 0.125, -0.24], 0.004);
    p.glow(() =>
      p.tube([0.2, 0.12, -0.24], [0.2, 0.16, -0.24], 0.03, 0.017, 14)
    );
    p.at([-0.24, 0, -0.42], 2.75, () => chair(p), 0, 0, 1.12);
    // A drip, with nobody on the end of it
    p.tube([0.36, 0, -0.17], [0.36, 0.245, -0.17], 0.003, 0.003, 6);
    p.box([0.33, 0.24, -0.172], [0.39, 0.244, -0.168]);
    p.box([0.33, 0.19, -0.176], [0.35, 0.232, -0.164], 0.004);
    for (const a of [0, 2.1, 4.2])
      p.tube(
        [0.36, 0.006, -0.17],
        [0.36 + Math.cos(a) * 0.035, 0.004, -0.17 + Math.sin(a) * 0.035],
        0.003,
        0.003,
        5
      );
    // Going, one after the other
    p.ink(() => {
      for (const [x, z, a] of [
        [0.06, -0.44, 1.45],
        [0.5, -0.4, 1.3],
      ] as const) {
        p.at([x, 0, z], a, () =>
          p.box([-0.009, 0, -0.022], [0.009, 0.009, 0.022], 0.004)
        );
      }
    });
    // The curtain around it, half drawn
    for (let k = 0; k < 30; k++) {
      const x = -1.02 + k * 0.018;
      const fold = (n: number) => -0.13 + (n % 2 ? 0.012 : -0.012);
      p.sheet(
        [x, 0.02, fold(k)],
        [x + 0.018, 0.02, fold(k + 1)],
        [x + 0.018, 0.235, fold(k + 1)],
        [x, 0.235, fold(k)]
      );
    }
    p.tube([-1.06, 0.238, -0.13], [1.06, 0.238, -0.13], 0.0025, 0.0025, 6);
    for (const x of [-1.06, 1.06])
      p.tube([x, 0, -0.13], [x, 0.238, -0.13], 0.003, 0.003, 6);
    return p;
  },
  // Pinkfredor. Three friends, one record. It has reached the end.
  () => {
    const p = new Place([0.42, 0.2, -0.2]);
    television(p);
    p.at([0, 0, -0.27], 0, () => {
      p.box([-0.075, 0, -0.065], [0.075, 0.07, 0.065], 0.004);
      p.box([-0.055, 0.07, -0.052], [0.055, 0.098, 0.052], 0.004);
      p.ink(() => {
        p.tube([0, 0.099, 0], [0, 0.103, 0], 0.046, 0.046, 24);
        p.tube([0.05, 0.1, 0.035], [0.06, 0.15, 0.04], 0.005, 0.008, 10);
        // The horn, open toward whoever is listening
        const mouth: V3 = [-0.045, 0.205, -0.055];
        p.tube([0.06, 0.15, 0.04], [0.02, 0.18, 0.0], 0.008, 0.024, 16);
        p.tube([0.02, 0.18, 0.0], mouth, 0.024, 0.07, 20, true);
      });
      p.tube([0, 0.103, 0], [0, 0.1045, 0], 0.014, 0.014, 14);
    });
    p.at([-0.36, 0, -0.35], -1.95, () => chair(p), 0, 0, 1.15);
    p.at([0.27, 0, -0.41], 2.5, () => chair(p), 0, 0, 1.15);
    // The third one went over
    p.at([-0.66, 0.03, -0.27], 0.7, () => chair(p), -Math.PI / 2, 0, 1.15);
    floorLamp(p, 0.42, -0.2, 0.235);
    // Their records
    p.box([0.62, 0, -0.3], [0.76, 0.006, -0.18]);
    for (let k = 0; k < 11; k++) {
      const make = () =>
        p.at(
          [0.632 + k * 0.011, 0.006, -0.24],
          0,
          () => p.box([0, 0, -0.05], [0.004, 0.1, 0.05]),
          0,
          -0.13
        );
      if (k % 3 === 1) p.ink(make);
      else make();
    }
    p.at([0.55, 0.002, -0.43], 0.4, () =>
      p.box([-0.045, 0, -0.045], [0.045, 0.004, 0.045])
    );
    p.ink(() => {
      p.tube([0.64, 0.002, -0.415], [0.64, 0.005, -0.415], 0.042, 0.042, 24);
      p.tube([-0.2, 0, -0.44], [-0.2, 0.02, -0.44], 0.008, 0.01);
    });
    p.tube([0.64, 0.005, -0.415], [0.64, 0.0062, -0.415], 0.013, 0.013, 14);
    p.tube([-0.5, 0, -0.42], [-0.5, 0.02, -0.42], 0.008, 0.01);
    return p;
  },
  // Jawab.my. Somebody asked. Somebody, at the other side of the room, kept
  // sending answers over.
  () => {
    const p = new Place([-0.72, 0.15, -0.27]);
    blackboard(p);
    p.at([-0.76, 0, -0.27], 0.12, () => {
      desk(p, 0.09);
      p.box([-0.07, 0.09, -0.02], [-0.02, 0.1, 0.03], 0.002);
      p.at([-0.045, 0.1, 0.005], 0.3, () =>
        p.box([-0.022, 0, -0.024], [0.022, 0.008, 0.024], 0.002)
      );
    });
    p.tube([-0.72, 0.09, -0.25], [-0.72, 0.13, -0.25], 0.003);
    p.glow(() =>
      p.tube([-0.72, 0.125, -0.25], [-0.72, 0.16, -0.25], 0.026, 0.013, 14)
    );
    p.at([-0.8, 0, -0.41], 2.8, () => chair(p), 0, 0, 1.05);
    p.at([0.8, 0, -0.26], -0.2, () => desk(p, 0.09));
    p.at([0.86, 0, -0.4], 2.5, () => chair(p), 0, 0, 1.05);
    // Paper planes
    const planes = [
      [-0.58, -0.42, 0.2],
      [-0.44, -0.33, -0.3],
      [-0.5, -0.2, 0.5],
      [-0.3, -0.44, 0.1],
      [-0.18, -0.3, -0.2],
      [0.02, -0.4, 0.35],
      [0.26, -0.28, -0.1],
      [0.42, -0.43, 0.15],
      [-0.93, -0.45, 0.7],
      [-0.63, -0.33, 1.1],
    ] as const;
    const plane = (x: number, y: number, z: number, yaw: number, tip = 0) =>
      p.at(
        [x, y, z],
        yaw,
        () => {
          const [nose, keel]: V3[] = [
            [-0.036, 0.012, 0],
            [0.026, 0, 0],
          ];
          for (const s of [-1, 1]) {
            p.sheet(
              nose as V3,
              [0.026, 0.014, s * 0.003],
              [0.026, 0.017, s * 0.024],
              nose as V3
            );
            p.sheet(
              nose as V3,
              keel as V3,
              [0.026, 0.014, s * 0.003],
              nose as V3
            );
          }
        },
        0,
        tip,
        1.15
      );
    planes.forEach(([x, z, a], k) =>
      plane(x, 0.002, z, a, (chance(k) - 0.5) * 0.3)
    );
    plane(-0.8, 0.091, -0.29, 0.4);
    // The next one, folded and not thrown
    plane(0.78, 0.091, -0.27, -0.2);
    return p;
  },
];

export const places = PLACES.map((make) => make());
if (places.length !== CASES - 1) {
  throw new Error("every case but the last needs a place in it");
}

export const LIGHTS: readonly V3[] = places.map(({ light: [x, y, z] }) => [
  x,
  y + BOARD,
  z,
]);

// All of them, where they stand, and which triangles are whose
export function scenes() {
  const data: number[] = [];
  const index: number[] = [];
  const parts: { from: number; count: number }[] = [];
  places.forEach((place, i) => {
    const first = data.length / 6;
    parts.push({ from: index.length, count: place.index.length });
    for (let k = 0; k < place.data.length; k++) {
      const by = [0, PLINTH + BOARD, caseZ(i)][k % 6] ?? 0;
      data.push((place.data[k] as number) + by);
    }
    for (const k of place.index) index.push(first + k);
  });
  return { data, index, parts };
}
