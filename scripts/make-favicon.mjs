// Regenerates the site favicon: a white cube cut by two dark bands, both a
// capital E and the office block. The scene is scripts/favicon.py and needs
// Blender (made with 5.2).
//
//   node scripts/make-favicon.mjs
//   BLENDER=/path/to/blender node scripts/make-favicon.mjs
//
// Writes public/favicon-16.png, favicon-32.png, favicon-192.png,
// apple-touch-icon.png.
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";

const BLENDER =
  process.env.BLENDER ?? "/Applications/Blender.app/Contents/MacOS/Blender";

const dir = mkdtempSync(join(tmpdir(), "favicon-"));

/** @type {(px: number) => string} */
const render = (px) => {
  const out = join(dir, "favicon.png");
  const args = ["-b", "--factory-startup", "--python-exit-code", "1"];
  args.push("-P", "scripts/favicon.py", "--", String(px), out);
  execFileSync(BLENDER, args, { stdio: ["ignore", "ignore", "inherit"] });
  return out;
};

/** @type {(file: string, px: number) => Promise<Buffer>} */
const rounded = async (file, px) => {
  const mask = `<svg width="${px}" height="${px}"><rect width="${px}" height="${px}" rx="${
    px * 0.23
  }"/></svg>`;
  return sharp(file)
    .ensureAlpha()
    .composite([{ input: Buffer.from(mask), blend: "dest-in" }])
    .png()
    .toBuffer();
};

try {
  const square = render(768);
  const tile = await rounded(square, 768);
  const outputs = [
    { file: "favicon-16.png", px: 16, from: tile },
    { file: "favicon-32.png", px: 32, from: tile },
    { file: "favicon-192.png", px: 192, from: tile },
    // iOS rounds the corners itself, and fills transparent ones with black
    { file: "apple-touch-icon.png", px: 180, from: square },
  ];
  for (const { file, px, from } of outputs) {
    await sharp(from).resize(px, px).png().toFile(`public/${file}`);
    console.log(`wrote public/${file}`);
  }
} finally {
  rmSync(dir, { recursive: true });
}
