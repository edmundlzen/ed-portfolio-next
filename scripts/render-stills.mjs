// Takes the pictures of the cases for the 2D version of the site (/2d), in the real
// room, and writes them to public/flat. Run it after changing what is in the cases:
//
//   npm run stills
//
// or one of them alone, by its name: npm run stills building
//
// Needs Google Chrome; set CHROME if it lives somewhere else.
import { execFileSync, spawn } from "node:child_process";
import { createReadStream, existsSync, mkdirSync, mkdtempSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const here = path.dirname(fileURLToPath(import.meta.url));
const site = path.join(here, "../public");
const out = path.join(site, "flat");
const temp = mkdtempSync(path.join(tmpdir(), "stills-"));
const chrome =
  process.env.CHROME ??
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

mkdirSync(out, { recursive: true });
execFileSync("npx", [
  "--yes",
  "esbuild",
  path.join(here, "stills.ts"),
  "--bundle",
  "--format=iife",
  '--define:import.meta.url="here"',
  `--outfile=${path.join(temp, "stills.js")}`,
  "--log-level=error",
]);

/** @type {[string, number][]} */
const SIZES = [
  ["", 1440],
  ["-small", 720],
];
// This one fills the top of the page, on any screen
/** @type {[string, number][]} */
const WIDE = [...SIZES, ["-large", 2560], ["-huge", 3840]];
// One name after the script's, to take only that picture
const only = process.argv[2] ?? "";
/** @type {import("node:child_process").ChildProcess | undefined} */
let browser;
/** @param {number} code */
const stop = (code) => {
  browser?.kill();
  server.close();
  process.exit(code);
};
const server = createServer((request, response) => {
  const url = new URL(request.url ?? "/", "http://here");
  const name = path.basename(url.pathname);
  if (request.method === "POST") {
    /** @type {Buffer[]} */
    const parts = [];
    request.on("data", (part) => parts.push(part));
    request.on("end", async () => {
      const body = Buffer.concat(parts);
      if (name === "failed") {
        console.error(body.toString());
        return stop(1);
      }
      if (name === "done") return stop(0);
      for (const [suffix, width] of name === "building" ? WIDE : SIZES)
        await sharp(body)
          .resize(width)
          .webp({ quality: 82, effort: 6, smartSubsample: true })
          .toFile(path.join(out, `${name}${suffix}.webp`));
      console.log(name);
      response.end();
    });
    return;
  }
  if (!name) {
    response.setHeader("Content-Type", "text/html");
    return response.end('<body><script src="/stills.js"></script>');
  }
  const file =
    name === "stills.js"
      ? path.join(temp, name)
      : path.join(site, path.normalize(url.pathname));
  if (!file.startsWith(temp) && !file.startsWith(site)) return response.end();
  if (!existsSync(file)) {
    response.statusCode = 404;
    return response.end();
  }
  createReadStream(file).pipe(response);
});
server.listen(0, "127.0.0.1", () => {
  const at = server.address();
  if (!at || typeof at === "string") return stop(1);
  browser = spawn(
    chrome,
    [
      "--headless=new",
      `--user-data-dir=${path.join(temp, "chrome")}`,
      "--use-mock-keychain",
      "--ignore-gpu-blocklist",
      "--force-device-scale-factor=2",
      `http://127.0.0.1:${at.port}/?only=${only}`,
    ],
    { stdio: "ignore" }
  );
});
setTimeout(() => {
  console.error("It took too long");
  stop(1);
}, 120_000).unref();
