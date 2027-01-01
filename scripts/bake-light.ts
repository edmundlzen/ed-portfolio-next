// Works out the light on the models in the glass cases, by following rays from
// every corner of them, and writes it to public/world. Run it after changing
// src/world/scenes.ts or office.ts:
//
//   npm run bake            about fifteen minutes
//   npm run bake -- office  only the building, about six
//   npm run bake -- cases   only what is in the cases
//   npm run bake -- pack    only writes what is there again
//   npm run bake -- draft   quicker, blotchier
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { Worker } from "node:worker_threads";
import sharp from "sharp";
import { terminal } from "../src/world/geometry";
import {
  BOARD,
  BUILDING,
  DISPLAYS,
  LIT,
  LOT,
  LOT_LIT,
  MODEL,
  PLINTH,
  ROOM,
  SCREEN,
} from "../src/world/layout";
import { lamps, office } from "../src/world/office";
import { LIGHTS, places, type Lamp } from "../src/world/scenes";

const draft = process.argv.includes("draft");
const quality = draft
  ? { sky: 64, sun: 12, lamp: 24, glow: 32, bounces: 1 }
  : { sky: 384, sun: 48, lamp: 96, glow: 128, bounces: 2 };

// Half the width of the computer behind each that has one
const WIDE: Record<number, number> = { 2: 0.69, 7: 0.82 };

const jobs = places.map((place, i) => {
  // The terminal, as triangles after those of the model
  const wide = WIDE[i] ?? SCREEN.x;
  const back = DISPLAYS[i] ? [] : terminal().data;
  const behind = new Float32Array((back.length / 6) * 3);
  for (let k = 0; k < back.length / 6; k++) {
    const x = back[k * 6] ?? 0;
    behind[k * 3] =
      Math.abs(x) > 0.6
        ? x + Math.sign(x) * (wide - SCREEN.x)
        : (x * wide) / SCREEN.x;
    behind[k * 3 + 1] = (back[k * 6 + 1] ?? 0) - PLINTH - BOARD;
    behind[k * 3 + 2] = back[k * 6 + 2] ?? 0;
  }
  return {
    i,
    data: Float32Array.from(place.data),
    index: Uint32Array.from(place.index),
    behind,
    lamps: [{ at: place.light, power: 1, size: 0.02 } as Lamp, ...place.lamps],
    raised: place.raised,
    quality,
    flat: false,
    lit: LIT as { x: number; z0: number; z1: number; w: number; h: number },
    board: BOARD,
  };
});

const { near } = ROOM;
const building: (typeof jobs)[number] = {
  i: jobs.length,
  data: Float32Array.from(office.data),
  index: Uint32Array.from(office.index),
  behind: new Float32Array(0),
  lamps,
  raised: [],
  quality: {
    ...quality,
    sky: draft ? 48 : 128,
    sun: draft ? 12 : 40,
    lamp: draft ? 2 : 6,
  },
  flat: true,
  lit: {
    ...LIT,
    ...LOT_LIT,
    x: (BUILDING.w + LOT.side) * MODEL.scale,
    z0: -LOT.deep * MODEL.scale,
    z1: (LOT.back - near) * MODEL.scale,
  },
  board: 0,
};

const started = Date.now();
type Baked = { corners: Uint8Array; top: Uint8Array };
const crew = Math.max(availableParallelism() - 1, 1);

// Everybody works on the same model, each on their own share of its corners
async function bake(job: (typeof jobs)[number]) {
  const all = job.data.length / 6 + job.lit.w * job.lit.h;
  const shared = {
    direct: new SharedArrayBuffer(all * 8),
    from: new SharedArrayBuffer(all * 8),
    next: new SharedArrayBuffer(all * 8),
    buried: new SharedArrayBuffer(all),
    gate: new SharedArrayBuffer(8),
  };
  const [first] = await Promise.all(
    Array.from(
      { length: crew },
      (_, part) =>
        new Promise<Baked | null>((resolve, reject) => {
          new Worker(new URL("./bake-worker.mjs", import.meta.url), {
            workerData: { ...job, shared, part, crew },
          })
            .on("message", resolve)
            .on("error", reject);
        })
    )
  );
  console.log(`${job.i + 1}: ${Math.round((Date.now() - started) / 1000)}s`);
  return first as Baked;
}

// The corners have to be exact, but by day every other shade of them is enough, and
// smaller. In the dark every one counts. The tops are a picture like any other.
async function save(
  name: string,
  raw: Buffer,
  width: number,
  height: number,
  channels: 1 | 3
) {
  if (channels === 3)
    for (let i = 0; i < raw.length; i += 3) raw[i] = (raw[i] ?? 0) & 254;
  await sharp(raw, { raw: { width, height, channels } })
    .webp(
      channels === 3
        ? { lossless: true, effort: 6 }
        : { quality: 95, effort: 6 }
    )
    .toFile(`public/world/${name}.webp`);
}

mkdirSync("public/world", { recursive: true });
async function write(
  names: [string, string],
  lit: { w: number; h: number },
  baked: Baked[]
) {
  const total = baked.reduce((sum, b) => sum + b.corners.length / 2, 0);
  const across = 1024;
  const down = Math.ceil(total / across);
  const corners = Buffer.alloc(across * down * 3);
  let at = 0;
  for (const b of baked)
    for (let k = 0; k < b.corners.length; k += 2, at += 3) {
      corners[at] = b.corners[k] ?? 0;
      corners[at + 1] = b.corners[k + 1] ?? 0;
    }
  // The day's light on every top on the left, the lamps' beside it
  const size = lit.w * lit.h;
  const tops = Buffer.alloc(size * baked.length * 2);
  baked.forEach((b, i) => {
    for (let k = 0; k < size; k++) {
      const at = (size * i + Math.floor(k / lit.w) * lit.w) * 2 + (k % lit.w);
      tops[at] = b.top[k * 2] ?? 0;
      tops[at + lit.w] = b.top[k * 2 + 1] ?? 0;
    }
  });
  await save(names[0], corners, across, down, 3);
  await save(names[1], tops, lit.w * 2, lit.h * baked.length, 1);
  for (const name of names)
    console.log(name, statSync(`public/world/${name}.webp`).size >> 10, "KB");
  console.log(total, "corners");
}

const pack = process.argv.includes("pack");
if (pack)
  for (const name of ["corners", "tops", "office", "lot"]) {
    const exact = name === "corners" || name === "office";
    const read = sharp(readFileSync(`public/world/${name}.webp`)).removeAlpha();
    const { data, info } = await (exact ? read : read.extractChannel(0))
      .raw()
      .toBuffer({ resolveWithObject: true });
    await save(name, data, info.width, info.height, exact ? 3 : 1);
  }
if (!pack && !process.argv.includes("office")) {
  const baked: Baked[] = [];
  for (const job of jobs) baked.push(await bake(job));
  await write(["corners", "tops"], LIT, baked);
}
if (!pack && !process.argv.includes("cases"))
  await write(["office", "lot"], LOT_LIT, [await bake(building)]);

const version = createHash("sha1");
for (const name of ["corners", "tops", "office", "lot"])
  version.update(readFileSync(`public/world/${name}.webp`));
writeFileSync(
  "src/world/light.ts",
  `// Written by scripts/bake-light.ts\nexport const LIGHT_VERSION = "${version
    .digest("hex")
    .slice(0, 8)}";
// Where the light in each case is, from the middle of its board
export const LIGHTS = ${JSON.stringify(LIGHTS)};\n`
);
console.log(Math.round((Date.now() - started) / 1000), "s");
