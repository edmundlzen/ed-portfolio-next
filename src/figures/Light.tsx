import { useEffect, useRef, useState } from "react";
import { isStill, useShown } from "./parts";

type Wall = [x1: number, y1: number, x2: number, y2: number];

const [W, H] = [160, 72];
const RAYS = 1400;
const BOUNCES = 3;

const box = (x: number, y: number, w: number, h: number): Wall[] => [
  [x, y, x + w, y],
  [x + w, y, x + w, y + h],
  [x + w, y + h, x, y + h],
  [x, y + h, x, y],
];
// A room seen from the side, with an office block in it, a lamp post and somebody
const FLOOR = H - 7;
const BLOCK = [
  ...[0, 1, 2, 3].map((i) => [30, FLOOR - 32 + i * 9.5, 54, 1.4]),
  [30, FLOOR - 32, 1.4, 32],
  [56, FLOOR - 32, 1.4, 32],
  [84, FLOOR - 32, 1.4, 12],
  [84, FLOOR - 12, 1.4, 12],
] as [number, number, number, number][];
const MAN = [
  [111.2, FLOOR - 14, 3.6, 8],
  [111.2, FLOOR - 6, 1.5, 6],
  [113.3, FLOOR - 6, 1.5, 6],
  [111.9, FLOOR - 17.2, 2.2, 2.4],
] as [number, number, number, number][];
const SOLID = [...BLOCK, ...MAN];
const WALLS: Wall[] = [
  ...box(0.5, 0.5, W - 1, FLOOR - 0.5),
  ...SOLID.flatMap((b) => box(...b)),
];

// The same odd numbers every time, or the light would crawl
const odd = (n: number) => {
  const v = Math.sin(n * 127.1) * 43758.5453;
  return v - Math.floor(v);
};

function draw(canvas: HTMLCanvasElement, lamp: { x: number; y: number }) {
  const pen = canvas.getContext("2d");
  if (!pen) return;
  const width = Math.round(
    canvas.clientWidth * Math.min(window.devicePixelRatio, 2)
  );
  const scale = width / W;
  if (canvas.width !== width) {
    canvas.width = width;
    canvas.height = Math.round(H * scale);
  }
  pen.setTransform(scale, 0, 0, scale, 0, 0);
  pen.globalCompositeOperation = "source-over";
  pen.fillStyle = "#14181c";
  pen.fillRect(0, 0, W, H);
  pen.globalCompositeOperation = "lighter";
  pen.lineWidth = 0.2;
  // Each ray on its own, so that where they cross it gets brighter
  for (let i = 0; i < RAYS; i++) {
    let [x, y] = [lamp.x, lamp.y];
    let turn = ((i + 0.5) / RAYS) * Math.PI * 2;
    for (let bounce = 0; bounce <= BOUNCES; bounce++) {
      const [dx, dy] = [Math.cos(turn), Math.sin(turn)];
      let [near, hit] = [1e9, null as Wall | null];
      for (const wall of WALLS) {
        const [x1, y1, x2, y2] = wall;
        const [ex, ey] = [x2 - x1, y2 - y1];
        const cross = dx * ey - dy * ex;
        if (Math.abs(cross) < 1e-9) continue;
        const t = ((x1 - x) * ey - (y1 - y) * ex) / cross;
        const u = ((x1 - x) * dy - (y1 - y) * dx) / cross;
        if (t > 1e-4 && t < near && u >= 0 && u <= 1) [near, hit] = [t, wall];
      }
      if (!hit) break;
      const [nx, ny] = [x + dx * near, y + dy * near];
      pen.strokeStyle = `rgba(246,248,249,${0.13 * 0.55 ** bounce})`;
      pen.beginPath();
      pen.moveTo(x, y);
      pen.lineTo(nx, ny);
      pen.stroke();
      // Plaster sends it back any which way, on the side it came from
      const face = Math.atan2(hit[3] - hit[1], hit[2] - hit[0]);
      const side = Math.sin(turn - face) > 0 ? -1 : 1;
      const lean = Math.asin(2 * odd(i * 7.3 + bounce * 31.7) - 1);
      turn = face + side * (Math.PI / 2) + lean;
      [x, y] = [nx - dx * 0.002, ny - dy * 0.002];
    }
  }
  pen.globalCompositeOperation = "source-over";
  pen.fillStyle = "#1b2126";
  pen.fillRect(0, FLOOR, W, H - FLOOR);
  pen.fillStyle = "#f6f8f9";
  BLOCK.forEach((b) => pen.fillRect(...b));
  // The same person as on the signs, from the front
  const [mx, my] = [113, FLOOR];
  const limb = (x: number, y: number, w: number, h: number) => {
    pen.beginPath();
    pen.rect(mx + x, my + y, w, h);
    pen.fill();
  };
  limb(-1.7, -13, 1.55, 13);
  limb(0.15, -13, 1.55, 13);
  limb(-1.7, -13.6, 3.4, 7.6);
  limb(-3.1, -13.6, 1.1, 7.4);
  limb(2, -13.6, 1.1, 7.4);
  pen.fillRect(mx - 2.4, my - 13.6, 4.8, 1.3);
  pen.beginPath();
  pen.arc(mx, my - 15.8, 1.55, 0, 7);
  pen.fill();
  pen.beginPath();
  pen.arc(lamp.x, lamp.y, 1.8, 0, 7);
  pen.fill();
}

// Every line is a ray of light, off at most three things
export default function Light() {
  const [ref, shown] = useShown<HTMLCanvasElement>();
  const [theirs, setTheirs] = useState(false); // somebody has hold of it
  const lamp = useRef({ x: 118, y: 24 });

  const put = (x: number, y: number) => {
    setTheirs(true);
    lamp.current = {
      x: Math.min(Math.max(x, 2.5), W - 2.5),
      y: Math.min(Math.max(y, 2.5), FLOOR - 2),
    };
    if (ref.current) draw(ref.current, lamp.current);
  };
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const observer = new ResizeObserver(() => draw(canvas, lamp.current));
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [ref]);

  // The lamp drifts about until somebody takes it
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !shown || theirs || isStill()) return;
    let raf = 0;
    let last = 0;
    let t = 0;
    const move = (now: number) => {
      raf = requestAnimationFrame(move);
      if (last && now - last < 30) return;
      t += last ? Math.min(now - last, 60) / 1000 : 0;
      last = now;
      lamp.current = {
        x: 80 + 38 * Math.cos(t * 0.32),
        y: 20 + 9 * Math.sin(t * 0.64),
      };
      draw(canvas, lamp.current);
    };
    raf = requestAnimationFrame(move);
    return () => cancelAnimationFrame(raf);
  }, [ref, shown, theirs]);
  const follow = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const r = event.currentTarget.getBoundingClientRect();
    put(
      ((event.clientX - r.left) / r.width) * W,
      ((event.clientY - r.top) / r.height) * H
    );
  };

  return (
    <canvas
      ref={ref}
      tabIndex={0}
      role="application"
      aria-label="A lamp in a room. Move it with the arrow keys."
      className="block w-full cursor-grab touch-pan-y active:cursor-grabbing"
      style={{ aspectRatio: `${W} / ${H}` }}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        follow(event);
      }}
      onPointerMove={(event) => {
        if (event.buttons) follow(event);
      }}
      onKeyDown={(event) => {
        const by = {
          ArrowLeft: [-3, 0],
          ArrowRight: [3, 0],
          ArrowUp: [0, -3],
          ArrowDown: [0, 3],
        }[event.key];
        if (!by) return;
        event.preventDefault();
        put(lamp.current.x + (by[0] ?? 0), lamp.current.y + (by[1] ?? 0));
      }}
    />
  );
}
