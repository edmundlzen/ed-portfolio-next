import { useEffect, useRef } from "react";
import poses from "./hand.json";
import { isStill } from "./parts";

// The hand out of Woodshed: real bones, and a shader that melts round limbs into clay.
// hand.json has the app's own poses for the scale of C, before and on every note. Lengths
// are in white keys: x from the C it starts on, y from the front edge of the keys, z up.

const PALM = 3;
const FINGER = 19;
const DOWN = 39;
const THICK = [
  [0.52, 0.46, 0.42, 0.37],
  [0.43, 0.39, 0.355, 0.325],
  [0.44, 0.4, 0.36, 0.33],
  [0.42, 0.38, 0.345, 0.315],
  [0.38, 0.335, 0.305, 0.28],
];

const VERTEX = `#version 300 es
uniform vec4 u[41];
out vec2 at;
void main() {
  vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  at = vec2(p.x, 1.0 - p.y) * u[1].xy;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
uniform vec4 u[41];
in vec2 at;
out vec4 color;
#define saturate(x) clamp(x, 0.0, 1.0)
const int PALM = ${PALM}, LIMBS = 8, FINGER = ${FINGER}, DOWN = ${DOWN};
int palms = 0, fingers = 0;

vec2 limb(vec3 p, vec4 a, vec4 b) {
  vec3 pa = p - a.xyz, ba = b.xyz - a.xyz;
  float h = saturate(dot(pa, ba) / dot(ba, ba));
  return vec2(length(pa - ba * h) - mix(a.w, b.w, h), h);
}
float melt(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.0) / k;
  return min(a, b) - h * h * h * k / 6.0;
}
float body(vec3 p) {
  float palm = 1e3;
  for (int i = 0; i < LIMBS; i++)
    if ((palms >> i & 1) == 1)
      palm = melt(palm, limb(p, u[PALM + 2 * i], u[PALM + 1 + 2 * i]).x, 0.75);
  float all = palm;
  for (int f = 0; f < 5; f++) {
    if ((fingers >> f & 1) == 0) continue;
    int j = FINGER + 4 * f;
    float d = melt(melt(limb(p, u[j], u[j + 1]).x, limb(p, u[j + 1], u[j + 2]).x, 0.1),
      limb(p, u[j + 2], u[j + 3]).x, 0.1);
    all = min(all, melt(palm, d, f == 0 ? 0.6 : 0.45));
  }
  return all;
}
// Seen from above, a limb is never nearer than its outline
float outline(vec2 p, vec4 a, vec4 b) {
  vec2 pa = p - a.xy, ba = b.xy - a.xy;
  float h = saturate(dot(pa, ba) / max(dot(ba, ba), 1e-6));
  return length(pa - ba * h) - max(a.w, b.w);
}
float top(vec2 p, vec4 a, vec4 b) {
  vec3 ba = b.xyz - a.xyz;
  vec2 pa = p - a.xy;
  float h = saturate(dot(pa, ba.xy) / max(dot(ba.xy, ba.xy), 1e-6));
  float r = max(a.w, b.w), d = length(pa - ba.xy * h);
  float level = max(length(ba.xy) / max(length(ba), 1e-6), 0.35);
  return min(max(a.z + a.w, b.z + b.w),
    a.z + ba.z * h + sqrt(max(r * r - d * d, 0.0)) / level + 0.1);
}
float lit(vec3 p, vec3 sun, vec4 a, vec4 b) {
  vec3 pa = p - a.xyz, ba = b.xyz - a.xyz;
  pa -= sun * dot(pa, sun);
  vec3 side = ba - sun * dot(ba, sun);
  float h = saturate(dot(pa, side) / max(dot(side, side), 1e-6));
  float away = max(dot(a.xyz + ba * h - p, sun), 0.0);
  return 0.5 + 0.5 * (length(pa - side * h) - mix(a.w, b.w, h)) / (0.16 * away + 0.03);
}
void main() {
  vec3 sun = normalize(vec3(-0.45, -0.6, 0.9));
  float light = 1.0, edge = 1e3, z = 0.0, under = 1e3;
  for (int i = 0; i < LIMBS; i++) {
    vec4 a = u[PALM + 2 * i], b = u[PALM + 1 + 2 * i];
    float d = outline(at, a, b);
    edge = min(edge, d);
    if (d < 0.8) palms |= 1 << i;
    if (d < 0.2) { z = max(z, top(at, a, b)); under = min(under, min(a.z - a.w, b.z - b.w)); }
    light = min(light, lit(vec3(at, 0.0), sun, a, b));
  }
  for (int f = 0; f < 5; f++) {
    float d = 1e3;
    for (int k = 0; k < 3; k++) {
      vec4 a = u[FINGER + 4 * f + k], b = u[FINGER + 4 * f + k + 1];
      float e = outline(at, a, b);
      d = min(d, e);
      if (e < 0.2) { z = max(z, top(at, a, b)); under = min(under, min(a.z - a.w, b.z - b.w)); }
      light = min(light, lit(vec3(at, 0.0), sun, a, b));
    }
    edge = min(edge, d);
    if (d < 0.62) fingers |= 1 << f;
  }
  float near = 1e3, close = 0.0;
  bool hit = false;
  z += 0.12;
  if (edge < 0.13) for (int i = 0; i < 48; i++) {
    if (z <= max(under, 0.0)) break;
    float d = body(vec3(at, z));
    if (d < near) { near = d; close = z; }
    if (d < 0.006) { hit = true; break; }
    z -= max(d * 0.95, 0.012);
  }
  vec4 shade = vec4(0.0, 0.0, 0.0, 0.22 * (1.0 - smoothstep(0.0, 1.0, saturate(light))));
  float cover = hit ? 1.0 : saturate(1.0 - near / (u[1].z * 1.4));
  if (cover <= 0.0) { color = shade; return; }

  vec3 p = vec3(at, close);
  vec2 e = vec2(1.0, -1.0) * 0.015;
  vec3 n = normalize(e.xyy * body(p + e.xyy) + e.yyx * body(p + e.yyx)
    + e.yxy * body(p + e.yxy) + e.xxx * body(p + e.xxx));
  float hollow = 0.0;
  for (int i = 1; i <= 3; i++) {
    float s = 0.14 * float(i);
    hollow += (s - body(p + n * s)) / s;
  }
  hollow = saturate(1.0 - 0.4 * hollow);

  vec3 clay = vec3(0.93, 0.94, 0.95);
  for (int f = 0; f < 5; f++) {
    if ((fingers >> f & 1) == 0) continue;
    int j = FINGER + 4 * f;
    vec2 last = limb(p, u[j + 2], u[j + 3]), middle = limb(p, u[j + 1], u[j + 2]);
    float along = last.x < middle.x ? 1.0 + last.y : middle.y, start = f == 0 ? 1.05 : 0.5;
    float cap = smoothstep(start - 0.03, start + 0.03, along) * step(min(last.x, middle.x), 0.04);
    clay = mix(clay, u[2].rgb, cap * u[DOWN + f / 4][f % 4]);
  }
  float direct = saturate(dot(n, sun)), sky = 0.5 + 0.5 * n.z, rim = pow(1.0 - saturate(n.z), 2.5);
  vec3 c = clay * (0.36 + 0.30 * sky + 0.46 * direct) * mix(0.62, 1.0, hollow) * (1.0 - 0.35 * rim);
  c += 0.06 * pow(saturate(dot(n, normalize(sun + vec3(0.0, 0.0, 1.0)))), 24.0);
  color = vec4(saturate(c), 1.0) * cover + shade * (1.0 - cover);
}`;

type P = readonly [number, number, number];
const mix = (a: P, b: P, t: number): P => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

// The bones with their flesh on, as the shader wants them
function flesh(joints: P[], u: Float32Array) {
  const wrist = joints[20] as P;
  const root = (f: number) => joints[f * 4] as P;
  const long = Math.hypot(root(2)[0] - wrist[0], root(2)[1] - wrist[1]) || 1;
  const ax = (root(2)[0] - wrist[0]) / long;
  const ay = (root(2)[1] - wrist[1]) / long;
  // From the wrist: towards the little finger, towards the fingers, and down
  const from = (p: P, out: number, ahead: number, low: number): P => [
    p[0] - ay * out + ax * ahead,
    p[1] + ax * out + ay * ahead,
    p[2] - low,
  ];
  let i = PALM * 4;
  const put = (p: P, r: number) => {
    u.set(p, i);
    u[i + 3] = r;
    i += 4;
  };
  for (let f = 1; f < 5; f++) {
    put(from(root(f), 0, 0, 0.12), (THICK[f]?.[0] as number) + 0.04);
    put(from(wrist, (f - 2.45) * 0.44, 0.4, 0.12), 0.56);
  }
  put(root(0), 0.52); // the ball of the thumb
  put(from(mix(wrist, root(1), 0.62), 0, 0, 0.24), 0.46);
  put(from(mix(root(0), joints[1] as P, 0.7), 0, 0, 0.12), 0.3); // the web beside it
  put(from(mix(wrist, root(1), 0.82), 0, 0, 0.3), 0.32);
  for (const s of [-0.42, 0.42]) {
    put(from(wrist, s, 0, 0.15), 0.8);
    put(from(wrist, 0.7 + s * 1.5, -6, 0.15), 1.05);
  }
  for (let j = 0; j < 20; j++)
    put(joints[j] as P, THICK[j >> 2]?.[j % 4] as number);
}

// Something on its way to where it should be, slowing down softly
class Glide {
  v = 0;
  to: number;
  constructor(public x: number) {
    this.to = x;
  }
  step(dt: number, w: number) {
    const e = Math.exp(-w * dt);
    const y = this.x - this.to;
    const t = (this.v + y * w) * dt;
    this.x = this.to + (y + t) * e;
    this.v = (this.v - t * w) * e;
    return Math.abs(this.x - this.to) + Math.abs(this.v) * 0.02 > 0.002;
  }
}

function start(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext("webgl2", { antialias: false });
  const program = gl?.createProgram();
  if (!gl || !program) return null;
  for (const [type, text] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, text);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.error(gl.getProgramInfoLog(program));
    return null;
  }
  gl.useProgram(program);
  const u = gl.getUniformLocation(program, "u");
  return (values: Float32Array) => {
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform4fv(u, values);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
}

// It waits over a note, or holds it down. `finger` is the one to play with, or 0.
export default function Hand({
  note,
  held,
  finger,
  wide,
  tall,
  high,
}: {
  note: number;
  held: boolean;
  finger: number;
  wide: number; // how many keys across
  tall: number; // how long the keys are
  high: number; // and the whole view
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const label = useRef<HTMLSpanElement>(null);
  const aim = useRef<(note: number, held: boolean, finger: number) => void>();

  useEffect(() => {
    const view = canvas.current;
    const draw = view && start(view);
    if (!draw) return;
    const bones = (poses.over[0] as number[]).map((x) => new Glide(x / 100));
    const press = [0, 0, 0, 0, 0].map((x) => new Glide(x));
    const u = new Float32Array(41 * 4);
    u.set([0.11, 0.13, 0.15, 1], 8);
    let raf = 0;
    let last = 0;
    let unit = 1;
    const paint = () => {
      // On its way somewhere else a hand comes off the keys a little
      const lift = Math.min(0.45, Math.abs((bones[60] as Glide).v) * 0.025);
      const x = (i: number) => (bones[i] as Glide).x;
      flesh(
        Array.from(
          { length: 21 },
          (_, i): P => [
            x(i * 3) + 1, // there is one key to the left of that C
            x(i * 3 + 1) + tall,
            x(i * 3 + 2) + lift,
          ]
        ),
        u
      );
      u.set([wide, high, wide / view.width, 1], 4);
      press.forEach(({ x }, i) => (u[DOWN * 4 + i] = x));
      draw(u);
      const most = press.reduce(
        (a, b, i) => (b.x > (press[a]?.x ?? 0) ? i : a),
        0
      );
      const tip = (FINGER + most * 4 + 3) * 4;
      const [tx, ty, mx, my] = [u[tip], u[tip + 1], u[tip - 4], u[tip - 3]];
      if (!label.current) return;
      label.current.textContent = String(most + 1);
      label.current.style.opacity = String(press[most]?.x ?? 0);
      label.current.style.transform = `translate(${
        ((tx as number) * 0.88 + (mx as number) * 0.12) * unit
      }px, ${
        ((ty as number) * 0.88 + (my as number) * 0.12) * unit
      }px) translate(-50%, -50%)`;
      label.current.style.fontSize = `${unit * 0.4}px`;
    };
    const tick = (now: number) => {
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
      last = now;
      const moving = [
        ...bones.map((bone) => bone.step(dt, 20)),
        ...press.map((down) => down.step(dt, 30)),
      ].some(Boolean);
      paint();
      raf = moving ? requestAnimationFrame(tick) : 0;
      if (!moving) last = 0;
    };
    aim.current = (note, held, finger) => {
      const pose = (held ? poses.down : poses.over)[note] as number[];
      bones.forEach((bone, i) => (bone.to = (pose[i] as number) / 100));
      press.forEach((down, i) => (down.to = finger === i + 1 ? 1 : 0));
      if (isStill()) {
        [...bones, ...press].forEach((glide) => (glide.x = glide.to));
        paint();
      } else raf ||= requestAnimationFrame(tick);
    };
    const size = new ResizeObserver(() => {
      const scale = Math.min(window.devicePixelRatio, 2);
      unit = view.clientWidth / wide;
      view.width = Math.round(view.clientWidth * scale);
      view.height = Math.round(view.clientHeight * scale);
      paint();
    });
    size.observe(view);
    return () => {
      size.disconnect();
      cancelAnimationFrame(raf);
      aim.current = undefined;
    };
  }, [wide, tall, high]);

  useEffect(() => aim.current?.(note, held, finger), [note, held, finger]);

  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      <canvas
        ref={canvas}
        className="h-full w-full [mask-image:linear-gradient(black_84%,transparent)]"
      />
      <span
        ref={label}
        className="absolute left-0 top-0 leading-none text-pale opacity-0"
      />
    </div>
  );
}
