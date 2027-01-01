// The page that scripts/render-stills.mjs opens: it draws the room as the site
// does, and sends back one picture after another.
import { projects } from "../src/data/projects";
import { CASES, caseZ } from "../src/world/layout";
import { LAST_STOP, poseAt, stopOfCase, type Pose } from "../src/world/path";
import { Renderer } from "../src/world/renderer";

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
const size = (w: number, h: number) => {
  Object.defineProperty(window, "innerWidth", { value: w, configurable: true });
  Object.defineProperty(window, "innerHeight", {
    value: h,
    configurable: true,
  });
};
const picture = (src: string) =>
  new Promise<HTMLImageElement>((done, fail) => {
    const image = new Image();
    image.onload = () => done(image);
    image.onerror = fail;
    image.src = src;
  });

const only = new URLSearchParams(location.search).get("only");

async function main() {
  size(720, 720);
  const canvas = document.createElement("canvas");
  document.body.append(canvas);
  const room = new Renderer(canvas);
  for (let i = 0; i < 600 && !room.ready(true); i++) await wait(50);
  for (const [i, { media }] of projects.entries()) {
    // A film begins with nothing on it
    const still = media.find(({ src }) => !src.endsWith("webm"));
    if (still) room.setWork(i, await picture(still.src));
  }
  let more = 0;
  room.setMore(() => more++);
  await wait(800);
  // The words are on the page already
  room.hide(["sign"]);

  const take = async (name: string, pose: Pose, stop: number) => {
    if (only && only !== name) return;
    room.draw(pose, stop, null, 0);
    while (room.polish()) await wait(0);
    room.draw(pose, stop, null, 0);
    // All of it within one turn, or the browser takes the picture away
    while (room.polish());
    const blob = await new Promise<Blob | null>((done) =>
      canvas.toBlob(done, "image/png")
    );
    await fetch(`/${name}`, { method: "POST", body: blob });
  };
  for (let i = 0; i < CASES; i++) {
    const side = i % 2 ? 1 : -1;
    const pose = { x: 1.5 * side, y: 1.95, z: caseZ(i) - 4.9, pitch: -0.1 };
    const yaw = Math.atan2(-pose.x, 5);
    await take(
      projects[i]?.slug ?? "empty",
      { ...pose, yaw },
      stopOfCase(i) + 0.5
    );
  }
  // As large as it is ever shown, which is more than the site itself would draw
  size(1920, 960);
  room.resize(3840 * 1920);
  await take("building", poseAt(0, false), 0);
  await fetch("/done", { method: "POST", body: String(LAST_STOP + more) });
}
main().catch((error) =>
  fetch("/failed", { method: "POST", body: String(error) })
);
