// What sound.ts plays, as plain numbers. It takes a moment to work out, so it is
// done out of the way, in a worker of its own.

export type Tread = "walk" | "run" | "land" | "snow";

// The same noise every time
export function dice(seed: number) {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A leather heel on a stone floor: one clean knock with a little body under it, and
// then the ball of the foot, quieter and softer. Bright enough to be clear, with the
// very top taken off so that it never stings; the hall does the rest.
function footfall(rate: number, seed: number, kind: Tread) {
  const roll = dice(seed);
  const about = (n: number, by: number) => n * (1 + (roll() * 2 - 1) * by);
  const out = new Float32Array(Math.ceil(rate * 0.45));
  const soften = (pitch: number) => 1 - Math.exp((-2 * Math.PI * pitch) / rate);
  const hit = (from: number, loud: number, hard: number, low: number) => {
    const start = Math.floor(from * rate);
    // What rings in the sole and the stone: pitch, how long, how loud
    const rings = (
      [
        [about(low, 0.05), 0.024, 0.5],
        [about(low * 2.15, 0.07), 0.017, 0.42],
        [about(low * 4.3, 0.1), 0.01, 0.26 * hard],
        [about(1180, 0.14), 0.0055, 0.15 * hard],
        [about(2150, 0.16), 0.003, 0.07 * hard],
      ] as const
    ).map(([pitch, long, much]) => ({ pitch, long, much }));
    const [high, deep] = [soften(3400), soften(700)];
    let [a, b, c] = [0, 0, 0];
    for (let i = 0; start + i < out.length; i++) {
      const t = i / rate;
      let sum = 0;
      for (const { pitch, long, much } of rings)
        sum += Math.sin(2 * Math.PI * pitch * t) * much * Math.exp(-t / long);
      // The leather itself: a touch as it lands, and the faintest rub after
      a += (roll() * 2 - 1 - a) * high;
      b += (a - b) * high;
      c += (b - c) * deep;
      sum +=
        (b - c) *
        (1.5 * hard * Math.exp(-t / 0.004) + 0.1 * Math.exp(-t / 0.03));
      // Not quite at once, or it would tick
      sum *= 1 - Math.exp(-t / 0.0011);
      out[start + i] = (out[start + i] as number) + sum * loud;
    }
  };
  // Snow gives way in a great many small places, and is then pressed flat
  const crunch = (from: number, loud: number, long: number) => {
    const grains = 46;
    for (let k = 0; k < grains; k++) {
      // Most of them in the middle of it
      const at = from + ((roll() + roll() + roll()) / 3) * long;
      const start = Math.floor(at * rate);
      const body = soften(about(1500, 0.5));
      const size = about(0.0045, 0.5);
      const much = loud * (0.25 + 0.75 * roll() * roll());
      let [a, b] = [0, 0];
      for (let i = 0; i < size * 7 * rate && start + i < out.length; i++) {
        const t = i / rate;
        a += (roll() * 2 - 1 - a) * body;
        b += (a - b) * body;
        out[start + i] =
          (out[start + i] as number) +
          b * much * (1 - Math.exp(-t / 0.0012)) * Math.exp(-t / size);
      }
    }
  };
  if (kind === "walk") {
    hit(0, 1, 1, 148);
    hit(about(0.098, 0.08), 0.3, 0.5, 196);
  } else if (kind === "run") {
    hit(0, 1, 0.85, 128);
    hit(about(0.042, 0.12), 0.42, 0.55, 172);
  } else if (kind === "land") {
    hit(0, 1, 0.7, 104);
    hit(about(0.024, 0.15), 0.7, 0.65, 126);
  } else {
    hit(0, 0.16, 0, 96);
    crunch(0, 1, 0.1);
    crunch(about(0.1, 0.1), 0.6, 0.09);
  }
  // All as loud as each other, however they happen to fall
  const sum = out.reduce((all, v) => all + v * v, 0);
  const level = 0.1 / Math.sqrt(sum / (rate * 0.12));
  const end = rate * 0.06;
  return out.map((v, i) => v * level * Math.min((out.length - 1 - i) / end, 1));
}

// The hall itself: long, high and hard. No wall of it
// answers by itself: it only opens up, and goes, losing its top first.
function hall(rate: number) {
  return [0, 1].map((side) => {
    const out = new Float32Array(Math.ceil(rate * 4.4));
    const roll = dice(11 + side * 97);
    let [a, b, low] = [0, 0, 0];
    for (let i = 0; i < out.length; i++) {
      const t = i / rate;
      const white = roll() * 2 - 1;
      // Stone keeps the low notes longest and the air eats the high ones
      const open = 0.05 + 0.6 * Math.exp(-t * 2.1);
      a += (white - a) * open;
      b += (a - b) * open;
      low += (b - low) * 0.012;
      const grown = 1 - Math.exp(-t / 0.028);
      const gone = Math.min((out.length - i) / (rate * 0.4), 1);
      out[i] =
        ((b - low * 0.8) / Math.sqrt(open)) *
        grown *
        Math.exp(-t * 1.75) *
        gone *
        0.34;
    }
    return out;
  });
}

// Air, going round without a seam
function breath(rate: number) {
  const long = Math.floor(rate * 9);
  const over = Math.floor(rate * 1.5);
  return [0, 1].map((side) => {
    const roll = dice(401 + side);
    const raw = new Float32Array(long + over);
    let brown = 0;
    for (let i = 0; i < raw.length; i++) {
      const white = roll() * 2 - 1;
      brown = (brown + white * 0.02) / 1.008;
      raw[i] = brown * 2.2 + white * 0.045;
    }
    const out = new Float32Array(long);
    for (let i = 0; i < long; i++) {
      const k = Math.min(i / over, 1);
      const turn = (k * Math.PI) / 2;
      out[i] =
        (raw[i] as number) * Math.sin(turn) +
        (k < 1 ? (raw[long + i] as number) * Math.cos(turn) : 0);
    }
    return out;
  });
}

const several = (rate: number, kind: Tread, many: number, seed: number) =>
  Array.from({ length: many }, (_, k) => footfall(rate, seed + k * 31, kind));

export const noises = (rate: number) => ({
  steps: {
    walk: several(rate, "walk", 8, 1000),
    run: several(rate, "run", 8, 2000),
    land: several(rate, "land", 2, 3000),
    snow: several(rate, "snow", 8, 4000),
  } as Record<Tread, Float32Array[]>,
  hall: hall(rate),
  breath: breath(rate),
});
export type Noises = ReturnType<typeof noises>;
