// Walking about the room on your own two feet, and out of it, for whoever finds
// out that they can.
// World.tsx hands over the pose, and takes it back when they have had enough.

import {
  BAY,
  BUILDING,
  CANOPY,
  CAR,
  CASES,
  COLUMN,
  COLUMNS,
  DIRECTORY,
  DOOR,
  GLASS,
  LAMPS,
  LECTERN,
  LOT,
  MODEL,
  PLINTH,
  ROOM,
  THRESHOLD,
  VITRINE,
  ZOOM,
  caseZ,
  lensFor,
  type Screen,
  signSide,
  tiltOf,
} from "./layout";
import { type Post } from "./lod";
import { type Pose } from "./path";

const EYE = 1.75;
const BODY = 0.44; // how near anything they can get
const PACE = 5.5; // metres a second
const HURRY = 12;
const TURN = 1.9; // radians a second, with the arrow keys
const MOUSE = 0.0021; // radians a pixel, when the mouse is the head
const UP = 1.25; // as far up or down as a head goes
const LEAP = 4.2; // metres a second, off the floor
const FALL = 13;
const SET_OFF = 0.6; // the first step comes sooner than the rest
const REACH = 26; // the furthest one click can send them

// What there is to bump into: middle and half size on the floor, and how high.
// Some of it is worth walking up to, and is looked at from a spot of its own.
interface Thing extends Post {
  kind?: "case" | "sign";
}
const slab = (
  x0: number,
  x1: number,
  z0: number,
  z1: number,
  h: number
): Thing => ({
  x: (x0 + x1) / 2,
  z: (z0 + z1) / 2,
  w: (x1 - x0) / 2,
  d: (z1 - z0) / 2,
  h,
});
const both = (thing: Thing) => [thing, { ...thing, x: -thing.x }];
// The glass beside the doors, and the doors themselves, standing open
const GAP = DOOR.hinge + 0.06;
const LEAVES = both(slab(GAP, GAP + 0.06, DOOR.z, DOOR.z + DOOR.hinge, DOOR.h));
const INDOORS: Thing[] = [
  ...LEAVES,
  ...both(slab(GAP, ROOM.w + 1, THRESHOLD, ROOM.near + 0.05, ROOM.h)),
  ...Array.from({ length: CASES }, (_, i) => ({
    x: 0,
    z: caseZ(i),
    w: 1.28,
    d: 0.64,
    h: PLINTH + 2 * GLASS.y,
    kind: "case" as const,
  })),
  ...Array.from({ length: CASES - 1 }, (_, i) => ({
    x: LECTERN.x * signSide(i),
    z: caseZ(i) + LECTERN.z,
    w: LECTERN.w,
    d: 0.25,
    h: LECTERN.back[0],
    kind: "sign" as const,
  })),
  ...Array.from({ length: COLUMNS * 2 }, (_, i) => ({
    x: (i % 2 ? 0.5 : -0.5) * BAY.x,
    z: BAY.first + BAY.z * ((i >> 1) + 0.5),
    w: COLUMN,
    d: COLUMN,
    h: ROOM.h,
  })),
  {
    x: DIRECTORY.x,
    z: DIRECTORY.z,
    w: DIRECTORY.w,
    d: DIRECTORY.deep,
    h: DIRECTORY.h,
  },
  {
    x: VITRINE.at[0],
    z: VITRINE.at[2],
    w: VITRINE.half[0] + 0.04,
    d: VITRINE.half[2] + 0.04,
    h: VITRINE.at[1] + VITRINE.half[1],
  },
];
const ROOF = BUILDING.storey * BUILDING.floors;
const OUTDOORS: Thing[] = [
  ...LEAVES,
  ...both(slab(GAP, BUILDING.w, BUILDING.front - 0.1, BUILDING.back, ROOF)),
  // The room is in there somewhere
  slab(-GAP, GAP, 20, BUILDING.back, ROOF),
  ...both(
    slab(BUILDING.w - 0.35, BUILDING.w + 0.35, 11.2, BUILDING.back, ROOF)
  ),
  ...both(
    slab(
      CANOPY.x - CANOPY.wall,
      CANOPY.x,
      BUILDING.front - CANOPY.deep,
      BUILDING.front,
      CANOPY.top
    )
  ),
  // The columns in front of the ground floor
  ...Array.from({ length: 9 }, (_, i) =>
    both(
      slab(
        BUILDING.bay * 2 * (i + 1) - 0.3,
        BUILDING.bay * 2 * (i + 1) + 0.3,
        BUILDING.face + 0.2,
        BUILDING.face + 0.8,
        BUILDING.storey
      )
    )
  ).flat(),
  ...LAMPS.map(([x, z]) => ({ x, z, w: 0.2, d: 0.2, h: 9 })),
  { x: CAR.x, z: CAR.z, w: 1, d: 2.35, h: 1.5 },
];

interface Spot {
  x: number;
  z: number;
}
// The room ends at its walls. Outside it all stands on a board, a step above the
// pedestal, and that ends at the glass over the model this is.
const own = (z: number) => ROOM.near + (z - MODEL.z) / MODEL.scale;
const [, , GLASS_AT] = VITRINE.at;
const [GLASS_X, , GLASS_Z] = VITRINE.half;
const EDGES = {
  in: {
    x: ROOM.w - BODY,
    near: ROOM.near + 0.05 + BODY,
    far: ROOM.far - BODY,
  },
  out: {
    x: GLASS_X / MODEL.scale - BODY,
    near: own(GLASS_AT - GLASS_Z) + BODY,
    far: own(GLASS_AT + GLASS_Z) - BODY,
  },
};
const edgeOf = (out: boolean) => EDGES[out ? "out" : "in"];
const STEP = 1.2;
const groundAt = (x: number, z: number, out: boolean) =>
  out &&
  (Math.abs(x) > BUILDING.w + LOT.side ||
    z < ROOM.near - LOT.deep ||
    z > LOT.back)
    ? -STEP
    : 0;
const within = (n: number, low: number, high: number) =>
  Math.min(Math.max(n, low), high);

const over = (thing: Thing, x: number, z: number) =>
  Math.abs(x - thing.x) < thing.w + BODY &&
  Math.abs(z - thing.z) < thing.d + BODY;
// In the way in there is no edge to the room: that is where it goes on
const taken = (x: number, z: number, out: boolean, things: Thing[]) => {
  const edge = edgeOf(out);
  return (
    Math.abs(x) > edge.x ||
    z > edge.far ||
    (z < edge.near && (out || Math.abs(x) > GAP)) ||
    things.some((thing) => over(thing, x, z))
  );
};

// The nearest place beside it, for a spot that something is standing on
function beside(spot: Spot, out: boolean, things: Thing[]): Spot {
  const edge = edgeOf(out);
  let x = within(spot.x, -edge.x, edge.x);
  let z = within(spot.z, edge.near, edge.far);
  for (let i = 0; i < 4; i++) {
    const thing = things.find((each) => over(each, x, z));
    if (!thing) break;
    const [dx, dz] = [x - thing.x, z - thing.z];
    const [w, d] = [thing.w + BODY + 0.02, thing.d + BODY + 0.02];
    if (w - Math.abs(dx) < d - Math.abs(dz)) x = thing.x + (dx < 0 ? -w : w);
    else z = thing.z + (dz < 0 ? -d : d);
  }
  return { x, z };
}

// Whether a straight line on the floor goes through any of them
function crosses(a: Spot, b: Spot, things: Thing[]) {
  return things.some((thing) => {
    let [from, to] = [0, 1];
    for (const [start, way, half] of [
      [a.x - thing.x, b.x - a.x, thing.w + BODY],
      [a.z - thing.z, b.z - a.z, thing.d + BODY],
    ] as const) {
      if (Math.abs(way) < 1e-6) {
        if (Math.abs(start) >= half) return false;
        continue;
      }
      const [k0, k1] = [(-half - start) / way, (half - start) / way];
      from = Math.max(from, Math.min(k0, k1));
      to = Math.min(to, Math.max(k0, k1));
    }
    return to - from > 1e-4;
  });
}
// The path itself is indoors, or too far off to walk back to
export const inTheWay = (a: Pose, b: Spot) =>
  !!a.out || b.z < ROOM.near || crosses(a, b, INDOORS);

const between = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);

// The shortest way there, round the corners of whatever is in between
function route(from: Spot, to: Spot, out: boolean, things: Thing[]): Spot[] {
  if (!crosses(from, to, things)) return [to];
  const [low, high] = [Math.min(from.z, to.z) - 5, Math.max(from.z, to.z) + 5];
  const spots: Spot[] = [from, to];
  for (const { x, z, w, d } of things) {
    if (z + d < low || z - d > high) continue;
    for (const k of [-1, 1])
      for (const j of [-1, 1]) {
        const spot = {
          x: x + k * (w + BODY + 0.05),
          z: z + j * (d + BODY + 0.05),
        };
        if (!taken(spot.x, spot.z, out, things)) spots.push(spot);
      }
  }
  const far = spots.map((_, i) => (i ? Infinity : 0));
  const before = spots.map(() => -1);
  const left = new Set(spots.keys());
  while (left.size) {
    let i = -1;
    left.forEach((k) => {
      if (i < 0 || (far[k] as number) < (far[i] as number)) i = k;
    });
    if (i === 1 || far[i] === Infinity) break;
    left.delete(i);
    left.forEach((k) => {
      const [a, b] = [spots[i] as Spot, spots[k] as Spot];
      const long = (far[i] as number) + between(a, b);
      if (long < (far[k] as number) && !crosses(a, b, things)) {
        far[k] = long;
        before[k] = i;
      }
    });
  }
  if (far[1] === Infinity) return [];
  const way: Spot[] = [];
  for (let i = 1; i > 0; i = before[i] as number) way.unshift(spots[i] as Spot);
  return way;
}

// The short way round
export const facing = (yaw: number) => Math.atan2(Math.sin(yaw), Math.cos(yaw));

const KEYS: Record<string, [ahead: number, aside: number, turn: number]> = {
  KeyW: [1, 0, 0],
  KeyS: [-1, 0, 0],
  KeyA: [0, -1, 0],
  KeyD: [0, 1, 0],
  ArrowUp: [1, 0, 0],
  ArrowDown: [-1, 0, 0],
  ArrowLeft: [0, 0, -1],
  ArrowRight: [0, 0, 1],
};
// Arrows already move the page, so only these set somebody off
export const setsOff = (code: string) => /^Key[WASD]$/.test(code);

// Somewhere to go, and where to look once there
interface Goal extends Spot {
  out: boolean;
  yaw?: number;
  pitch?: number;
}

export class Roamer {
  pose: Pose;
  foot = 0; // how far they have left the path: World keeps this up to date
  zoom = 0; // 1 all the way in
  zooming = false;
  private held = new Set<string>();
  private hurry = false;
  private speed = { x: 0, z: 0, turn: 0 };
  private way: Spot[] = [];
  private goal: Goal | null = null;
  private cruise = PACE;
  private looking = false; // for themselves, so nothing else turns their head
  // Called as a foot comes down, with how hard, up to 1
  onTread: ((kind: "walk" | "run" | "land", force: number) => void) | null =
    null;
  private stride = SET_OFF; // steps taken, and how far into the next
  private air = { y: 0, up: 0 }; // off the floor, and how fast

  private outdoors: Thing[];

  constructor(from: Pose, posts: Post[] = []) {
    this.outdoors = [...OUTDOORS, ...posts];
    const out = from.out ?? from.z < THRESHOLD;
    this.pose = { ...from, yaw: facing(from.yaw), out };
  }
  private things(out = this.out) {
    return out ? this.outdoors : INDOORS;
  }
  get out() {
    return !!this.pose.out;
  }
  // Whether going straight there from here is going through the door
  private through({ x, z }: Spot) {
    const { pose, out } = this;
    if (out ? pose.z > THRESHOLD || z <= THRESHOLD : z >= THRESHOLD)
      return false;
    const k = (THRESHOLD - pose.z) / (z - pose.z || 1);
    return Math.abs(pose.x + (x - pose.x) * k) < GAP;
  }

  // What the eye sees: lowest as each foot comes down
  get seen(): Pose {
    const { x, z } = this.speed;
    const lift = Math.min(Math.hypot(x, z) / PACE, 1) * 0.018;
    const { pose } = this;
    return {
      ...pose,
      y:
        pose.y +
        this.air.y +
        (0.5 - Math.cos(this.stride * 2 * Math.PI)) * lift,
    };
  }

  // True if that key does something here
  press(code: string, down: boolean, shift: boolean) {
    this.hurry = shift;
    if (code === "KeyZ") {
      this.zooming = down;
      return true;
    }
    if (code === "Space") {
      if (down && !this.air.y) this.air.up = LEAP;
      return true;
    }
    if (!KEYS[code]) return false;
    if (down) {
      this.held.add(code);
      this.stop();
    } else this.held.delete(code);
    return true;
  }
  letGo() {
    this.held.clear();
    this.zooming = false;
    this.hurry = false;
  }
  private stop() {
    this.goal = null;
    this.way = [];
  }

  private turn(by: number, up: number) {
    const { pose } = this;
    this.looking = true;
    pose.yaw = facing(pose.yaw + by);
    pose.pitch = within(pose.pitch + up, -UP, UP);
  }
  private get size() {
    const { innerWidth: w, innerHeight: h } = window;
    return lensFor(h > w, this.foot, this.zoom) * h;
  }
  // The mouse is the head
  look(dx: number, dy: number) {
    // Closer in, a steadier hand
    const by = MOUSE / Math.pow(ZOOM, this.zoom);
    this.turn(within(dx, -200, 200) * by, -within(dy, -200, 200) * by);
  }
  // Taken hold of, and pulled this many pixels: what is under it stays under it
  drag(dx: number, dy: number) {
    this.turn(-dx / this.size, dy / this.size);
  }

  // The wheel: some way ahead, or back
  push(pixels: number) {
    const { x, z, yaw } = this.pose;
    const from = this.goal ?? { x, z };
    const by = pixels / 70;
    const to = {
      x: from.x + Math.sin(yaw) * by,
      z: from.z + Math.cos(yaw) * by,
    };
    this.go({ ...to, out: this.through(to) !== this.out });
  }

  // What is under this point of the screen: a bit of floor, or something to
  // stand in front of
  aim(px: number, py: number): Goal {
    const { innerWidth: w, innerHeight: h } = window;
    const { x, y, z, yaw, pitch } = this.pose;
    const tilt = tiltOf(pitch, this.foot);
    const aside = (px - w / 2) / this.size;
    const above = (h / 2 - py) / this.size + tilt.shift;
    const up = above * tilt.cos + tilt.sin;
    const ahead = tilt.cos - above * tilt.sin;
    const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
    const [dx, dz] = [sin * ahead + cos * aside, cos * ahead - sin * aside];
    const long = Math.max(Math.hypot(ahead, aside), 1e-3);

    // The first thing in the way, if any
    let reach = REACH / long;
    const floor = up < 0 ? y / -up : Infinity;
    let hit: { thing: Thing; side: boolean } | null = null;
    for (const thing of this.things()) {
      let [from, to, side] = [0, Math.min(reach, floor), false];
      for (const [start, way, half, across] of [
        [x - thing.x, dx, thing.w, true],
        [z - thing.z, dz, thing.d, false],
        [y - thing.h / 2, up, thing.h / 2, false],
      ] as const) {
        const by = Math.abs(way) < 1e-6 ? 1e-6 : way;
        const [k0, k1] = [(-half - start) / by, (half - start) / by];
        const near = Math.min(k0, k1);
        if (near > from) [from, side] = [near, across];
        to = Math.min(to, Math.max(k0, k1));
      }
      if (from < to) {
        reach = from;
        hit = { thing, side };
      }
    }
    if (hit?.thing.kind) {
      const { thing, side } = hit;
      if (thing.kind === "sign" && z < thing.z)
        return {
          x: thing.x,
          z: thing.z - 1.35,
          yaw: 0,
          pitch: -0.42,
          out: false,
        };
      if (thing.kind === "case") {
        const back = side ? Math.sign(x - thing.x) : Math.sign(z - thing.z);
        return side
          ? {
              x: thing.x + back * (thing.w + 1.9),
              z: thing.z,
              yaw: (-back * Math.PI) / 2,
              pitch: -0.1,
              out: false,
            }
          : {
              x: thing.x,
              z: thing.z + back * (thing.d + 1.9),
              yaw: back < 0 ? 0 : Math.PI,
              pitch: -0.1,
              out: false,
            };
      }
    }
    // Pointing at the sky, or at a wall, is pointing that way
    const far = Math.min(reach, floor);
    const to = { x: x + dx * far, z: z + dz * far };
    const out = this.through(to) !== this.out;
    return { ...beside(to, out, this.things(out)), out };
  }
  point(px: number, py: number) {
    this.go(this.aim(px, py));
  }

  private go(goal: Goal) {
    const { pose, out } = this;
    const things = this.things(goal.out);
    const to = { ...goal, ...beside(goal, goal.out, things) };
    if (goal.out === out) this.way = route(pose, to, out, things);
    else {
      // Up to the door, through the middle of it, and on from there
      const [front, hall] = [
        { x: 0, z: THRESHOLD - 2.6 },
        { x: 0, z: THRESHOLD + 2.6 },
      ];
      const [near, far] = out ? [front, hall] : [hall, front];
      this.way = [
        ...route(pose, near, out, this.things()),
        far,
        ...route(far, to, goal.out, things),
      ];
    }
    if (!this.way.length) return this.stop();
    this.goal = to;
    this.looking = false;
    let long = 0;
    let from: Spot = pose;
    for (const spot of this.way) {
      long += between(from, spot);
      from = spot;
    }
    // Anywhere takes about as long: nobody wants to wait for a far corner
    this.cruise = within(long / 1.5, PACE * 0.8, HURRY);
  }

  // A ring on the floor where they are going
  ring() {
    const spot = this.goal;
    if (!spot) return null;
    const { innerWidth: w, innerHeight: h } = window;
    const { x, y, z, yaw, pitch } = this.pose;
    const tilt = tiltOf(pitch, this.foot);
    const [dx, dz] = [spot.x - x, spot.z - z];
    const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
    const away = dx * sin + dz * cos;
    // Where a bit of floor that far ahead is on the screen, and how large
    const floor = (ahead: number) => {
      const deep = ahead * tilt.cos - y * tilt.sin;
      const scale = this.size / Math.max(deep, 0.01);
      const up = -y * tilt.cos - ahead * tilt.sin - tilt.shift * deep;
      return { deep, scale, y: h / 2 - up * scale };
    };
    const [middle, near, far] = [
      floor(away),
      floor(away - 0.28),
      floor(away + 0.28),
    ];
    if (near.deep < 0.3) return null;
    return {
      x: w / 2 + (dx * cos - dz * sin) * middle.scale,
      y: (near.y + far.y) / 2,
      w: 0.56 * middle.scale,
      h: Math.max(near.y - far.y, 3),
    };
  }

  // Where something flat that faces them down the hall is on the screen
  frame({ x, y, w, h }: Screen, z: number) {
    const { innerWidth: wide, innerHeight: high } = window;
    const { pose } = this;
    const tilt = tiltOf(pose.pitch, this.foot);
    const [sin, cos] = [Math.sin(pose.yaw), Math.cos(pose.yaw)];
    const at = { left: 1e9, top: 1e9, right: -1e9, bottom: -1e9 };
    for (const across of [x - w, x + w])
      for (const tall of [y - h, y + h]) {
        const [dx, dy, dz] = [across - pose.x, tall - pose.y, z - pose.z];
        const ahead = dx * sin + dz * cos;
        const deep = ahead * tilt.cos + dy * tilt.sin;
        const scale = this.size / Math.max(deep, 0.2);
        const up = dy * tilt.cos - ahead * tilt.sin - tilt.shift * deep;
        const [sx, sy] = [
          wide / 2 + (dx * cos - dz * sin) * scale,
          high / 2 - up * scale,
        ];
        at.left = Math.min(at.left, sx);
        at.right = Math.max(at.right, sx);
        at.top = Math.min(at.top, sy);
        at.bottom = Math.max(at.bottom, sy);
      }
    return at;
  }

  // Longer steps the faster they go, and a few more of them: two a second at a
  // walk, three at a run
  private walk(metres: number, dt: number) {
    const pace = metres / dt;
    if (this.air.y || this.air.up) return;
    if (pace < 0.5) {
      // Standing still, both feet are down
      if (this.stride % 1 > SET_OFF + 0.05) this.onTread?.("walk", 0.22);
      this.stride = SET_OFF;
      return;
    }
    const before = Math.floor(this.stride);
    this.stride += metres / (1.2 + 0.235 * pace);
    if (Math.floor(this.stride) > before)
      this.onTread?.(
        pace > (PACE + HURRY) / 2 ? "run" : "walk",
        within(0.5 + pace * 0.025, 0.5, 0.8)
      );
  }

  // True while there is still something moving
  step(ms: number) {
    const dt = ms / 1000;
    const { pose, speed } = this;
    let [ahead, aside, turn] = [0, 0, 0];
    this.held.forEach((code) => {
      const key = KEYS[code];
      if (!key) return;
      ahead += key[0];
      aside += key[1];
      turn += key[2];
    });
    const [sin, cos] = [Math.sin(pose.yaw), Math.cos(pose.yaw)];
    const pace =
      (this.hurry ? HURRY : PACE) / Math.max(Math.hypot(ahead, aside), 1);
    let x = (sin * ahead + cos * aside) * pace;
    let z = (cos * ahead - sin * aside) * pace;

    const { goal } = this;
    if (goal) {
      let left = 0;
      let from: Spot = pose;
      for (const spot of this.way) {
        left += between(from, spot);
        from = spot;
      }
      const next = this.way[0] as Spot;
      const off = between(pose, next);
      if (this.way.length > 1 && off < 0.3) this.way.shift();
      const fast = Math.min(this.cruise, left * 4);
      x = ((next.x - pose.x) / (off || 1)) * fast;
      z = ((next.z - pose.z) / (off || 1)) * fast;
      // Their head turns to what they came for, or the way they are going
      if (!this.looking) {
        const ease = 1 - Math.exp(-dt * 3.2);
        const yaw =
          goal.yaw ??
          (between(pose, goal) > 1.5
            ? Math.atan2(goal.x - pose.x, goal.z - pose.z)
            : pose.yaw);
        // Walking backwards does not turn anybody round
        const by = facing(yaw - pose.yaw);
        if (goal.yaw !== undefined || Math.abs(by) < 1.5) pose.yaw += by * ease;
        if (goal.pitch !== undefined)
          pose.pitch += (goal.pitch - pose.pitch) * ease;
      }
      const turned =
        this.looking ||
        goal.yaw === undefined ||
        Math.abs(facing(goal.yaw - pose.yaw)) < 0.004;
      if (left < 0.02 && turned) this.stop();
    }
    const ease = 1 - Math.exp(-dt * 16);
    speed.x += (x - speed.x) * ease;
    speed.z += (z - speed.z) * ease;
    speed.turn += (turn * TURN - speed.turn) * ease;
    pose.yaw = facing(pose.yaw + speed.turn * dt);

    // One way at a time, so they slide along what they walk into
    const { out } = this;
    const things = this.things();
    const stuck = taken(pose.x, pose.z, out, things);
    const was = { x: pose.x, z: pose.z };
    const [nx, nz] = [pose.x + speed.x * dt, pose.z + speed.z * dt];
    if (stuck || !taken(nx, pose.z, out, things)) pose.x = nx;
    else speed.x = 0;
    if (stuck || !taken(pose.x, nz, out, things)) pose.z = nz;
    else speed.z = 0;
    // Through the door, and only there
    if (out && Math.abs(pose.x) < GAP && pose.z > THRESHOLD && pose.z < 20)
      pose.out = false;
    else if (!out && pose.z < THRESHOLD) pose.out = true;
    const eye = EYE + groundAt(pose.x, pose.z, this.out);
    this.walk(between(was, pose), dt);
    if (this.goal && !speed.x && !speed.z) this.stop();
    const zoom = this.zooming ? 1 : 0;
    this.zoom += (zoom - this.zoom) * (1 - Math.exp(-dt * 14));
    if (Math.abs(zoom - this.zoom) < 0.002) this.zoom = zoom;
    const { air } = this;
    if (air.y || air.up) {
      air.y += air.up * dt;
      air.up -= FALL * dt;
      if (air.y <= 0) {
        this.onTread?.("land", within(-air.up / LEAP, 0.5, 0.9));
        this.stride = 0;
        air.y = air.up = 0;
      }
    }
    pose.y += (eye - pose.y) * (1 - Math.exp(-dt * 7));

    const moving =
      this.held.size > 0 ||
      !!this.goal ||
      air.y > 0 ||
      this.zoom !== zoom ||
      Math.hypot(speed.x, speed.z) > 0.01 ||
      Math.abs(speed.turn) > 0.002 ||
      Math.abs(eye - pose.y) > 0.001;
    if (!moving) speed.x = speed.z = speed.turn = 0;
    return moving;
  }
}
