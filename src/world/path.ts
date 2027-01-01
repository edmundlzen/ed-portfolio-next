// Where the visitor stands at each stop of the page. Sections opt in with
// data-stop="n"; scrolling between two of them walks between two rows here.
// Somebody walking about on their own (roam.ts) drives the pose instead: the
// world does not know or care that it is being scrolled.

import {
  DIRECTORY,
  CASES,
  GLASS,
  MODEL,
  PLINTH,
  ROOM,
  caseZ,
  focal,
} from "./layout";

export interface Pose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number; // lens shift, not tilt
  // Only for somebody walking about: whether they are outside the building. Round
  // the back of it the numbers alone would say they are in the room.
  out?: boolean;
}

const pose = (
  x: number,
  y: number,
  z: number,
  yaw: number,
  pitch: number
): Pose => ({ x, y, z, yaw, pitch });

// Each case gets two stops, one for arriving and one for leaving, so there is
// time to stand in front of it.
export const FIRST_CASE_STOP = 3;
export const stopOfCase = (i: number) => FIRST_CASE_STOP + i * 2;

function visit(tall: boolean): Pose[] {
  return Array.from({ length: CASES }, (_, i) => {
    const z = caseZ(i);
    if (tall) {
      return [
        pose(-0.12, 2, z - 5.7, 0, -0.17),
        pose(0.12, 2, z - 5.4, 0, -0.17),
      ];
    }
    // Even cases sit on the left of the picture, odd ones on the right
    const side = i % 2 ? -1 : 1;
    return [
      pose(side * 1.75, 1.95, z - 6.1, 0, -0.045),
      pose(side * 1.45, 1.95, z - 5.6, 0, -0.045),
    ];
  }).flat();
}

// The same place, measured in the room that this room is a model in
export const outward = (p: Pose): Pose => ({
  ...p,
  out: undefined,
  x: p.x * MODEL.scale,
  y: MODEL.y + p.y * MODEL.scale,
  z: MODEL.z + (p.z - ROOM.near) * MODEL.scale,
});

// And in the model at the end of this one
export const inward = (p: Pose): Pose => ({
  ...p,
  out: undefined,
  x: p.x / MODEL.scale,
  y: (p.y - MODEL.y) / MODEL.scale,
  z: ROOM.near + (p.z - MODEL.z) / MODEL.scale,
});

// In front of the model, in the model's own metres
const BEFORE_WIDE = pose(0, 50, -262, 0, -0.125);
const BEFORE_TALL = pose(0, 66, -500, 0, -0.147);

const WIDE: Pose[] = [
  BEFORE_WIDE, // 0 the model
  pose(0, 1.9, -62, 0, 0.13), // 1 in the car park
  pose(-0.7, 1.8, 32, 0, 0.1), // 2 inside, at the directory
  ...visit(false),
  pose(0, 1.95, MODEL.z - 24, 0, 0.05), // the model again
  outward(BEFORE_WIDE),
];

const TALL: Pose[] = [
  BEFORE_TALL,
  pose(0, 1.9, -78, 0, 0.17),
  pose(DIRECTORY.x + 0.1, 1.9, 32, 0, 0.04),
  ...visit(true),
  pose(0, 1.95, MODEL.z - 24, 0, 0.05),
  outward(BEFORE_TALL),
];

// The last stop is the first one, seen from one room further out
export const LAST_STOP = WIDE.length - 1;

// 0 looking at a model, 1 standing in it
export const scaleAt = (stop: number) =>
  Math.min(ramp(0, 2, stop), ramp(LAST_STOP, LAST_STOP - 1.4, stop));

// The places there are names for at the edge of the page, and how far along them
// a stop is: 2.5 is half way from the third to the fourth
export const PLACE_STOPS = [
  0,
  2,
  ...Array.from({ length: CASES - 1 }, (_, i) => stopOfCase(i)),
  LAST_STOP - 1,
];
export function placeAt(stop: number) {
  const next = PLACE_STOPS.findIndex((each) => each > stop);
  if (next < 0)
    return PLACE_STOPS.length - 1 + Math.max(stop - LAST_STOP + 1, 0);
  const i = next - 1;
  // There are two stops at a case
  const from = (PLACE_STOPS[i] as number) + (i > 1 ? 1 : 0);
  const to = PLACE_STOPS[next] as number;
  return i + Math.max((stop - from) / (to - from), 0);
}

const ramp = (from: number, to: number, k: number) => {
  const t = Math.min(Math.max((k - from) / (to - from), 0), 1);
  return t * t * (3 - 2 * t);
};

// The same, but gentler still at both ends
const settle = (from: number, to: number, k: number) => {
  const t = Math.min(Math.max((k - from) / (to - from), 0), 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
};

// How many screens of page there are between one stop and the next
const PACES = [
  1,
  1,
  1,
  ...Array.from({ length: CASES - 1 }, () => [0.45, 1]).flat(),
  0.3,
  2.1,
  1,
];

// A walk has no corners in it. Through every stop the speed is the same on the
// way in as on the way out, and never backwards (a monotone cubic).
type Track = (i: number, k: number) => number;
function track(values: number[], first = 0, last = 0): Track {
  const pace = (i: number) => PACES[i] as number;
  const slope = (i: number) =>
    ((values[i + 1] as number) - (values[i] as number)) / pace(i);
  const speeds = values.map((_, i) => {
    if (i === 0) return 0;
    if (i === 1) return first;
    if (i === values.length - 1) return last;
    const [d0, d1] = [slope(i - 1), slope(i)];
    if (d0 * d1 <= 0) return 0;
    const [w0, w1] = [2 * pace(i) + pace(i - 1), pace(i) + 2 * pace(i - 1)];
    return (w0 + w1) / (w0 / d0 + w1 / d1);
  });
  return (i, k) => {
    const [a, b] = [values[i] as number, values[i + 1] as number];
    const m = (speeds[i] as number) * pace(i);
    const n = (speeds[i + 1] as number) * pace(i);
    const [k2, k3] = [k * k, k * k * k];
    return (
      a * (2 * k3 - 3 * k2 + 1) +
      m * (k3 - 2 * k2 + k) +
      b * (3 * k2 - 2 * k3) +
      n * (k3 - k2)
    );
  };
}

function walk(path: Pose[]) {
  const [start, landed] = [path[0] as Pose, path[1] as Pose];
  const [far, close] = [ROOM.near - start.z, ROOM.near - landed.z];
  const fall = Math.log(far / close);
  return {
    path,
    // Falling ends at the speed walking begins at, and the end of the page
    // moves at the speed of its beginning, seen from one room further out
    z: track(
      path.map((p) => p.z),
      close * fall,
      far * fall * MODEL.scale
    ),
    y: track(path.map((p) => p.y)),
    pitch: track(path.map((p) => p.pitch)),
  };
}
const WALKS = { wide: walk(WIDE), tall: walk(TALL) };

// Walking on from a case means walking round it first: out past the lectern,
// then across to where the next one is seen from. In metres walked.
const CLEAR = 2.75;
function aside(from: number, to: number, gone: number, all: number) {
  const out = Math.sign(from) * CLEAR;
  return (
    from +
    (out - from) * settle(0, 4.4, gone) +
    (to - out) * settle(7, all - 1.5, gone)
  );
}

export function poseAt(stop: number, tall: boolean): Pose {
  const { path, z: along, y: up, pitch } = tall ? WALKS.tall : WALKS.wide;
  const s = Math.min(Math.max(stop, 0), LAST_STOP);
  const i = Math.min(Math.floor(s), LAST_STOP - 1);
  const a = path[i] as Pose;
  const b = path[i + 1] as Pose;
  const k = s - i;
  if (i === 0) {
    // Falling into the model: every step covers the same share of what is left
    const fall = (m: number, n: number) => m * Math.pow(n / m, k);
    return pose(
      a.x + (b.x - a.x) * k,
      fall(a.y, b.y),
      ROOM.near - fall(ROOM.near - a.z, ROOM.near - b.z),
      0,
      pitch(i, k)
    );
  }
  const z = along(i, k);
  const leaving =
    i > FIRST_CASE_STOP && i < LAST_STOP - 1 && (i - FIRST_CASE_STOP) % 2 === 1;
  let x = a.x + (b.x - a.x) * ramp(0, 1, k);
  let yaw = 0;
  // In through the middle of the door, and round the directory, not through it
  if (i === 1) x = a.x + (b.x - a.x) * settle(16.5, b.z, z);
  if (i === 2) x = a.x + (b.x - a.x) * settle(a.z, DIRECTORY.z - 0.5, z);
  if (leaving) {
    const [gone, all] = [z - a.z, b.z - a.z];
    x = aside(a.x, b.x, gone, all);
    // The head turns a little before the feet do
    const ahead = aside(a.x, b.x, gone + 7, all) - x;
    yaw =
      Math.atan(ahead / 7) *
      0.4 *
      settle(0.5, 7, gone) *
      (1 - settle(all - 8, all, gone));
  }
  return pose(x, up(i, k), z, yaw, pitch(i, k));
}

// The stretch of it where anyone may leave the path: from the car park on
export const AFOOT = { from: 1, to: LAST_STOP - 1 };

// Up against the glass of case i, still leaving room for its label
export const closeTo = (i: number, tall: boolean): Pose =>
  tall
    ? pose(0, 2, caseZ(i) - 4, 0, -0.19)
    : pose((i % 2 ? -1 : 1) * 0.72, 1.85, caseZ(i) - 3.25, 0, -0.05);

// Leaning to one side or over the top of case i, still looking at it.
// x and y go from -1 to 1.
export function lean(from: Pose, i: number, x: number, y: number): Pose {
  const away = caseZ(i) - from.z;
  const [dx, dy] = [x * 0.75, y * 0.42];
  return pose(
    from.x + dx,
    from.y + dy,
    from.z,
    from.yaw - Math.atan(dx / away),
    Math.atan(Math.tan(from.pitch) - dy / away)
  );
}

export function between(a: Pose, b: Pose, k: number): Pose {
  const t = k * k * (3 - 2 * k);
  const mix = (m: number, n: number) => m + (n - m) * t;
  return {
    x: mix(a.x, b.x),
    y: mix(a.y, b.y),
    z: mix(a.z, b.z),
    yaw: mix(a.yaw, b.yaw),
    pitch: mix(a.pitch, b.pitch),
    out: a.out,
  };
}

// Where the glass over case i falls on the screen, in CSS pixels
export function projectCase(i: number, from: Pose) {
  const { innerWidth: vw, innerHeight: vh } = window;
  const [sin, cos] = [Math.sin(from.yaw), Math.cos(from.yaw)];
  const f = focal(vh > vw);
  const z = caseZ(i) - from.z;
  if (z < 1.5 || z > 14) return null;
  let [left, right, top, bottom] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const x of [-GLASS.x, GLASS.x])
    for (const y of [PLINTH, PLINTH + 2 * GLASS.y])
      for (const deep of [-GLASS.z, GLASS.z]) {
        const [aside, away] = [x - from.x, z + deep];
        const scale = (f / Math.max(away * cos + aside * sin, 0.4)) * vh;
        const across = vw / 2 + (aside * cos - away * sin) * scale;
        const down =
          vh / 2 - (y - from.y) * scale + f * Math.tan(from.pitch) * vh;
        left = Math.min(left, across);
        right = Math.max(right, across);
        top = Math.min(top, down);
        bottom = Math.max(bottom, down);
      }
  return { left, top, width: right - left, height: bottom - top };
}

// The stretches of page where there is something to stand in front of
export interface Rest {
  from: number;
  to: number;
}
export function measureRests(): Rest[] {
  const end = document.documentElement.scrollHeight - window.innerHeight;
  const y = new Map<number, number>();
  document.querySelectorAll<HTMLElement>("[data-stop]").forEach((mark) => {
    const top = mark.getBoundingClientRect().top + window.scrollY;
    y.set(Number(mark.dataset.stop), Math.min(top, end));
  });
  // Each case has two stops, and is there to be looked at between them
  const lastCase = stopOfCase(CASES - 1);
  return Array.from(y.entries())
    .sort(([a], [b]) => a - b)
    .filter(
      ([stop]) =>
        stop < FIRST_CASE_STOP ||
        stop > lastCase + 1 ||
        (stop - FIRST_CASE_STOP) % 2 === 0
    )
    .map(([stop, from]) => ({
      from,
      to:
        stop < FIRST_CASE_STOP || stop > lastCase
          ? from
          : y.get(stop + 1) ?? from,
    }));
}

// Where to come to rest, having let go at y while going that way. Nobody is left
// standing between two things: a small step out of a place is a step to the next.
// Only the long empty stretch is long enough to stop in.
export function restFrom(
  rests: Rest[],
  y: number,
  way: number,
  screen: number
) {
  let before = -Infinity;
  let after = Infinity;
  for (const { from, to } of rests) {
    if (y >= from && y <= to) return y;
    if (to < y) before = to;
    else if (from < after) after = from;
  }
  const [behind, ahead] = way > 0 ? [before, after] : [after, before];
  const [gone, left] = [Math.abs(y - behind), Math.abs(ahead - y)];
  if (gone < screen * 0.08) return behind;
  if (after - before < screen * 1.25 || left < screen * 0.35)
    return Number.isFinite(ahead) ? ahead : y;
  return y;
}

// Words stay where they are on the screen. They come up out of the distance as
// you get to what they are about, and pass you by as you leave it.
export function wordsAt(stop: number, from: number, to: number) {
  const ease = (t: number) => t * t * (3 - 2 * t);
  const ahead = Math.min(Math.max(from - stop, 0) / 0.5, 1);
  const behind = Math.min(Math.max(stop - to, 0) / 0.42, 1);
  return {
    opacity: ease(1 - ahead) * ease(1 - behind),
    scale: 1 - 0.07 * ease(ahead) + 0.1 * behind * behind,
  };
}

// Where the page would be for someone this far along
export function scrollFor(
  z: number,
  stopAt: (scrollY: number) => number,
  tall: boolean
) {
  let [low, high] = [
    0,
    document.documentElement.scrollHeight - window.innerHeight,
  ];
  for (let i = 0; i < 26; i++) {
    const y = (low + high) / 2;
    const stop = stopAt(y);
    const short =
      stop < AFOOT.from || (stop < AFOOT.to && poseAt(stop, tall).z < z);
    if (short) low = y;
    else high = y;
  }
  return high;
}

// Reads the sections off the page and returns scroll position → stop
export function measureStops(): (scrollY: number) => number {
  const end = document.documentElement.scrollHeight - window.innerHeight;
  const marks = Array.from(
    document.querySelectorAll<HTMLElement>("[data-stop]")
  )
    .map((element) => ({
      stop: Number(element.dataset.stop),
      y: Math.min(
        element.getBoundingClientRect().top + window.scrollY,
        Math.max(end, 0)
      ),
    }))
    .sort((a, b) => a.y - b.y);

  return (scrollY) => {
    let stop = 0;
    for (let i = 0; i < marks.length; i++) {
      const a = marks[i] as { stop: number; y: number };
      const b = marks[i + 1];
      if (scrollY < a.y) break;
      stop = b
        ? a.stop +
          (b.stop - a.stop) *
            Math.min((scrollY - a.y) / Math.max(b.y - a.y, 1), 1)
        : a.stop;
    }
    return stop;
  };
}
