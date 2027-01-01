import * as geometry from "./geometry";
import { LIGHT_VERSION } from "./light";
import {
  BUILDING,
  DOOR,
  LOT,
  CASES,
  MODEL,
  SCREEN,
  LECTERN,
  ROOM,
  THRESHOLD,
  caseZ,
  lensFor,
  tiltOf,
  DISPLAYS,
  screenOf,
  seenThrough,
  signSide,
} from "./layout";
import { OUTSIDE, stepFor, type Model, type Post } from "./lod";
import { inward, outward, scaleAt, type Pose } from "./path";
import {
  AGAIN,
  FRAGMENT,
  GLOW,
  KIND,
  MIST,
  PAINTS,
  SKY_VERTEX,
  VERTEX,
  only,
} from "./shader";

interface Shape {
  vao: WebGLVertexArrayObject;
  vertices: number;
  instances: number;
  parts?: Model["parts"];
}

// Everything a picture of one size needs
interface Picture {
  buffer: WebGLFramebuffer;
  resolved: WebGLFramebuffer;
  sharp: WebGLTexture;
  into: WebGLFramebuffer; // what bleeds
  softly: WebGLTexture;
  low: number;
  samples: number;
  width: number;
  height: number;
  dispose: () => void;
}

// A program, and what it has been told so far
interface Paint {
  program: WebGLProgram;
  told: number;
  wants: { value: Value; tell: (data: Float32Array) => void }[] | null;
}
interface Value {
  data: Float32Array;
  since: number;
}

// The fog of the shader, as the screen shows it
const FOG = [0.865, 0.895, 0.908].map((c) => Math.pow(c, 1 / 2.2)) as [
  number,
  number,
  number
];
const MAX_PIXELS = 5_200_000;
const FINE = 4; // looks at every pixel, for smooth edges
// Better to begin gently than with a stutter; it goes up again if it can
const SMALL_MACHINE =
  typeof navigator !== "undefined" &&
  (((navigator as { deviceMemory?: number }).deviceMemory ?? 8) <= 4 ||
    (navigator.hardwareConcurrency || 8) <= 4);
// Most phones are glad to hear that nobody will read a thing again. Apple's cards
// take longer over the message than over the work it saves.
const APPLE =
  typeof navigator !== "undefined" &&
  /Mac|iPhone|iPad/.test(navigator.userAgent);
const BACK = 0x80; // in the stencil: outside, seen from in here
const SMALL = 0.6; // pixels: what is smaller is not worth drawing
const SLOW = 18.2; // ms: more than that and some pictures are late
const LOW = 96; // pixels, for what bleeds
const TURN = 1100; // ms from one picture to the next
const COMING = 11; // metres from the doors, which then open
const LEAVING = 13; // and close
const SWING = 5.5; // how firmly: about a second and a quarter
// Standing still there is time to look again, each time a part of a pixel further
// along, until every edge and every fine line is exactly as wide as it should be
const LOOKS = 12;
const part = (i: number, base: number) => {
  let [k, step, sum] = [i, 1, 0];
  while (k > 0) {
    step /= base;
    sum += step * (k % base);
    k = Math.floor(k / base);
  }
  return sum;
};

// On the way down to the car park
const weatherAt = (stop: number) => {
  const down = Math.min(Math.max((stop - 0.12) / 0.8, 0), 1);
  return down * down * (3 - 2 * down);
};

const needed = (further: boolean) => [
  ...["building", "office", "lot"],
  ...(further ? ["scenes", "corners", "tops"] : []),
];

export class Renderer {
  private gl: WebGL2RenderingContext;
  private paints: (Paint | undefined)[] = []; // for each kind of thing
  private programs: WebGLProgram[];
  private mist: WebGLProgram;
  private glow: WebGLProgram;
  private again: WebGLProgram;
  private at = new Map<
    WebGLProgram,
    Map<string, WebGLUniformLocation | null>
  >();
  private shapes: Record<string, Shape>;
  private work: WebGLTexture[];
  private sizes = new Float32Array(CASES * 2);
  private wide = new Float32Array(CASES).fill(SCREEN.x);
  // What each screen showed before, and how far it is into the next picture
  private past: WebGLTexture[] = [];
  private aspects = new Float32Array(CASES * 2); // now, before
  private turned = new Float32Array(CASES).fill(1);
  private anisotropy: {
    ext: EXT_texture_filter_anisotropic;
    max: number;
  } | null;
  private pictures: Picture[] = [];
  private parallel: { COMPLETION_STATUS_KHR: number } | null;
  private isReady = false;
  private scale = SMALL_MACHINE ? 0.8 : 1;
  private pace = 14;
  private slowPace = 0;
  private settling = 0;
  private frames = 0;
  private samples = SMALL_MACHINE ? 2 : FINE;
  // Never so few that it shows: on a fine screen that is later
  private floor = Math.min(Math.max(0.5, 0.72 / (devicePixelRatio || 1)), 1);
  private tries = 0;

  private signs: WebGLTexture[] = [];
  private directory: WebGLTexture | null = null;
  private written = new Set<number>();

  // Throws when the browser can't do it; the page's own sky stays visible
  constructor(private canvas: HTMLCanvasElement, regardless = true) {
    const gl = canvas.getContext("webgl2", {
      alpha: false,
      antialias: false,
      depth: false,
      powerPreference: "high-performance",
      // Not one that only pretends to have a graphics card, unless asked
      failIfMajorPerformanceCaveat: !regardless,
    });
    if (!gl) throw new Error("no WebGL2");
    this.gl = gl;
    this.parallel = gl.getExtension("KHR_parallel_shader_compile") as {
      COMPLETION_STATUS_KHR: number;
    } | null;
    this.bakeNoise();
    const programs = PAINTS.map((kinds) => {
      const program = this.link(only(VERTEX, kinds), only(FRAGMENT, kinds));
      const paint: Paint = { program, told: 0, wants: null };
      kinds.forEach((kind) => (this.paints[kind] = paint));
      return program;
    });
    this.mist = this.link(SKY_VERTEX, MIST);
    this.glow = this.link(SKY_VERTEX, GLOW);
    this.again = this.link(SKY_VERTEX, AGAIN);
    this.programs = [...programs, this.mist, this.glow, this.again];
    this.fine = !!gl.getExtension("EXT_color_buffer_float");
    const ext = gl.getExtension("EXT_texture_filter_anisotropic");
    this.anisotropy = ext && {
      ext,
      max: Math.min(
        gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT) as number,
        8
      ),
    };
    this.shapes = {
      shell: this.shape(geometry.shell()),
      light: this.shape(geometry.light()),
      doorway: this.shape(geometry.doorway()),
      front: this.shape(geometry.front()),
      leaf: this.shape(geometry.leaf()),
      leafGlass: this.shape(geometry.leafGlass()),
      doorFrame: this.shape(geometry.doorFrame()),
      doorGlass: this.shape(geometry.doorGlass()),
      vitrine: this.shape(geometry.vitrine()),
      column: this.shape(geometry.column(), geometry.columnPlaces()),
      ceiling: this.shape(geometry.ceiling(), geometry.ceilingPlaces()),
      stand: this.shape(geometry.stand()),
      plinths: this.shape(geometry.plinths()),
      plate: this.shape(geometry.plate()),
      glass: this.shape(geometry.glass()),
      terminal: this.shape(geometry.terminal(), geometry.terminalPlaces()),
      sign: this.shape(geometry.lectern(), geometry.signPlaces()),
      words: this.shape(geometry.words()),
      directory: this.shape(geometry.directory()),
      slab: this.shape(geometry.slab()),
    };
    this.work = Array.from(
      { length: CASES },
      () => gl.createTexture() as WebGLTexture
    );
    this.past = Array.from(
      { length: CASES },
      () => gl.createTexture() as WebGLTexture
    );
    this.signs = Array.from(
      { length: CASES },
      () => gl.createTexture() as WebGLTexture
    );
    this.collect();
    this.resize();
  }

  // The light on the models, from `npm run bake`
  private arrived = new Set<string>();
  private lit = {} as Record<
    "corners" | "tops" | "office" | "lot",
    WebGLTexture
  >;
  posts: Post[] = []; // what there is to bump into outside
  // Called whenever there is more to see than before
  onArrive: (() => void) | null = null;
  private gone = false;
  private came(name: string) {
    this.arrived.add(name);
    this.onArrive?.();
  }

  private collect() {
    const { gl } = this;
    const load = (name: string, first: boolean) => {
      const texture = gl.createTexture() as WebGLTexture;
      gl.bindTexture(gl.TEXTURE_2D, texture);
      const put = (source: TexImageSource | null) => {
        const level = [gl.TEXTURE_2D, 0, gl.RGBA8] as const;
        const as = [gl.RGBA, gl.UNSIGNED_BYTE] as const;
        if (source) gl.texImage2D(...level, ...as, source);
        // Something even, until it is here
        else {
          const grey = new Uint8Array([170, 170, 170, 255]);
          gl.texImage2D(...level, 1, 1, 0, ...as, grey);
        }
        this.filter(gl.LINEAR);
      };
      put(null);
      // Numbers, not a picture: they must arrive as they were written. They are
      // unpacked out of the way, too.
      fetch(`/world/${name}.webp?${LIGHT_VERSION}`, {
        priority: first ? "high" : "auto",
      } as RequestInit)
        .then((answer) => answer.blob())
        .then((blob) =>
          createImageBitmap(blob, {
            colorSpaceConversion: "none",
            premultiplyAlpha: "none",
          })
        )
        .then((image) => {
          if (this.gone) return;
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, texture);
          put(image);
          image.close();
        })
        .catch((error) => console.warn("no light:", error))
        .finally(() => this.came(name));
      return texture;
    };
    this.lit = {
      office: load("office", true),
      lot: load("lot", true),
      corners: load("corners", false),
      tops: load("tops", false),
    };

    const take = (name: string, { data, index, parts, posts }: Model) => {
      if (this.gone) return;
      if (posts) this.posts = posts;
      this.shapes[name] = { ...this.shape({ data }, undefined, index), parts };
      this.came(name);
    };
    const here = () =>
      void import("./models").then(({ building, inCases }) => {
        take("building", building());
        take("scenes", inCases());
      });
    try {
      const worker = new Worker(new URL("./models.worker.ts", import.meta.url));
      worker.onmessage = ({
        data: { name, model },
      }: MessageEvent<{ name: string; model: Model }>) => {
        take(name, model);
        if (name === "scenes") worker.terminate();
      };
      worker.onerror = () => {
        worker.terminate();
        here();
      };
    } catch {
      here();
    }
  }

  // True once there is something to show: in front of the building that is the
  // building, and further in everything. Throws if it can't.
  // How much of what it takes to begin is here, for whoever is waiting: 0 to 1
  progress(further: boolean) {
    const needs = needed(further);
    const here = needs.filter((name) => this.arrived.has(name)).length;
    const { gl, programs, parallel } = this;
    const made = parallel
      ? programs.filter((program) =>
          gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)
        ).length
      : 0;
    // The downloads are what takes long
    return (0.8 * here) / needs.length + (0.2 * made) / programs.length;
  }
  ready(further: boolean) {
    if (this.isReady) return true;
    if (!needed(further).every((name) => this.arrived.has(name))) return false;
    const { gl } = this;
    const { programs } = this;
    if (
      this.parallel &&
      !programs.every((program) =>
        gl.getProgramParameter(
          program,
          this.parallel?.COMPLETION_STATUS_KHR ?? 0
        )
      )
    ) {
      return false;
    }
    for (const program of programs) {
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        const logs = gl
          .getAttachedShaders(program)
          ?.map((shader) => gl.getShaderInfoLog(shader));
        throw new Error(
          [gl.getProgramInfoLog(program), ...(logs ?? [])].join("\n")
        );
      }
    }
    return (this.isReady = true);
  }

  resize() {
    const { innerWidth: w, innerHeight: h, devicePixelRatio } = window;
    const dpr = Math.min(
      devicePixelRatio || 1,
      2,
      Math.sqrt(MAX_PIXELS / (w * h))
    );
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.forget();
  }

  // Puts a picture, or the current frame of a video, into case i. With turn, it
  // comes in over the one before it.
  setWork(
    i: number,
    source: HTMLImageElement | HTMLVideoElement | ImageBitmap,
    turn = false
  ) {
    const [width, height] =
      source instanceof HTMLVideoElement
        ? [source.videoWidth, source.videoHeight]
        : source instanceof HTMLImageElement
        ? [source.naturalWidth, source.naturalHeight]
        : [source.width, source.height];
    if (!width || !height) return;
    if (turn && this.aspects[i * 2]) {
      const before = this.past[i] as WebGLTexture;
      this.past[i] = this.work[i] as WebGLTexture;
      this.work[i] = before;
      this.aspects[i * 2 + 1] = this.aspects[i * 2] as number;
      this.turned[i] = 0;
    }
    this.aspects[i * 2] = width / height;
    this.fit(i);
    this.upload(this.work[i] as WebGLTexture, source);
  }

  // The terminal is always the shape of its picture, on the way between two
  // of them as well
  private fit(i: number) {
    const now = screenOf(i, this.aspects[i * 2] as number);
    const before = screenOf(i, this.aspects[i * 2 + 1] || 1);
    const t = this.turned[i] as number;
    const k = t * t * t * (t * (t * 6 - 15) + 10);
    const w = before.w + (now.w - before.w) * k;
    this.sizes.set([w, before.h + (now.h - before.h) * k], i * 2);
    this.wide[i] = w;
  }

  // Moves every picture that is changing on by this many ms. True while any is.
  turn(ms: number) {
    let turning = false;
    this.turned.forEach((t, i) => {
      if (t >= 1) return;
      this.turned[i] = Math.min(t + ms / TURN, 1);
      this.fit(i);
      turning = true;
    });
    return turning;
  }

  // The doors swing in their own time: somebody coming near only sets them off.
  // They gather speed, slow down long before they stop, and can change their mind
  // half way. True while they move.
  private door = { open: 0, lead: 0, speed: 0, goal: 0, firm: SWING, off: NaN };
  swing({ x, z }: Pose, ms: number, still: boolean) {
    const { door } = this;
    const off = Math.hypot(x, z - DOOR.z);
    const nearer = door.off - off;
    door.off = off;
    const goal = off < (door.goal ? LEAVING : COMING) ? 1 : 0;
    // Here all at once, and not on foot
    if (still || !(Math.abs(nearer) < 6)) {
      const moved = door.open !== goal;
      Object.assign(door, { open: goal, lead: goal, speed: 0, goal });
      return moved;
    }
    if (goal !== door.goal) {
      door.goal = goal;
      // For somebody in a real hurry, just fast enough to be out of their way
      const hurry = goal ? ((nearer / Math.max(ms, 1)) * 7000) / (off - 2) : 0;
      door.firm = Math.min(Math.max(SWING, hurry), 40);
    }
    if (door.open === goal && door.lead === goal) return false;
    const dt = ms / 1000;
    const fade = Math.exp(-door.firm * dt);
    door.lead = goal + (door.lead - goal) * fade;
    const gap = door.open - door.lead;
    const pull = (door.speed + door.firm * gap) * dt;
    door.open = door.lead + (gap + pull) * fade;
    door.speed = (door.speed - door.firm * pull) * fade;
    if (Math.abs(goal - door.open) < 0.0005 && Math.abs(door.speed) < 0.005)
      Object.assign(door, { open: goal, lead: goal, speed: 0 });
    return true;
  }

  // Screens that always show the same thing
  private more = DISPLAYS.map((display) =>
    (display?.more ?? []).map((screen) => ({
      ...screen,
      texture: null as WebGLTexture | null,
      aspect: 0,
    }))
  );
  setMore(changed: () => void) {
    this.more.flat().forEach((screen) => {
      const image = new Image();
      image.onload = () => {
        screen.texture = this.gl.createTexture();
        this.upload(screen.texture as WebGLTexture, image);
        screen.aspect = image.naturalWidth / image.naturalHeight;
        changed();
      };
      image.src = screen.src;
    });
  }

  // For pictures of the room with something left out (scripts/stills.ts)
  hide(names: string[]) {
    names.forEach((name) => delete this.shapes[name]);
  }

  // The plaque beside case i
  setSign(i: number, source: HTMLCanvasElement) {
    this.upload(this.signs[i] as WebGLTexture, source);
    this.written.add(i);
  }

  setDirectory(source: HTMLCanvasElement) {
    this.directory ??= this.gl.createTexture();
    if (this.directory) this.upload(this.directory, source);
  }

  private upload(texture: WebGLTexture, source: TexImageSource) {
    const { gl } = this;
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.SRGB8_ALPHA8,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      source
    );
    gl.generateMipmap(gl.TEXTURE_2D);
    this.filter(gl.LINEAR_MIPMAP_LINEAR);
    if (this.anisotropy) {
      gl.texParameterf(
        gl.TEXTURE_2D,
        this.anisotropy.ext.TEXTURE_MAX_ANISOTROPY_EXT,
        this.anisotropy.max
      );
    }
  }

  // One call is one finished picture. Pass dt while moving, so slow machines
  // can trade pixels for pace. Anything standing still is drawn in full: fewer
  // pixels, stretched, look like steps along every edge.
  private foot = 0;
  private zoom = 0;
  private brisk = false;
  draw(
    pose: Pose,
    stop: number,
    dt: number | null,
    dusk: number,
    foot = 0,
    zoom = 0
  ) {
    const { gl } = this;
    this.foot = foot;
    this.zoom = zoom;
    const want = dt === null ? 1 : this.adapt(dt);
    this.brisk = dt !== null && this.coarse;
    const picture = this.sized(want);
    this.jitter = [0, 0];
    this.scenery(picture, pose, stop, dusk);
    this.looks = 0;
    this.last = dt === null ? { pose: { ...pose }, stop, dusk } : null;
    this.resolve(picture);

    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, picture.sharp);
    gl.generateMipmap(gl.TEXTURE_2D);
    // What bleeds is so soft that a handful of pixels hold all of it
    gl.useProgram(this.glow);
    gl.bindFramebuffer(gl.FRAMEBUFFER, picture.into);
    gl.viewport(0, 0, picture.low, LOW);
    gl.uniform1i(this.uniform(this.glow, "uImage"), 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.finish(picture, stop);
  }

  // One more look at what was drawn last, if nobody has moved since. True while
  // there is more to be had from it.
  polish() {
    const { gl, last } = this;
    const picture = this.pictures[0];
    if (!last || !picture || !this.fine || gl.isContextLost()) return false;
    if (!this.looks) {
      this.better ??= this.thorough(picture);
      if (!this.better) return (this.fine = false);
      this.add(picture);
    }
    const k = this.looks;
    this.jitter = [
      ((part(k, 2) - 0.5) * 2) / picture.width,
      ((part(k, 3) - 0.5) * 2) / picture.height,
    ];
    this.brisk = false;
    this.scenery(picture, last.pose, last.stop, last.dusk);
    this.resolve(picture);
    this.add(picture);
    this.finish(picture, last.stop);
    return this.looks < LOOKS;
  }

  private jitter: [number, number] = [0, 0];
  private looks = 0;
  private fine = false; // whether it can add up pictures
  private last: { pose: Pose; stop: number; dusk: number } | null = null;
  private better: { buffer: WebGLFramebuffer; texture: WebGLTexture } | null =
    null;
  private thorough({ width, height }: Picture) {
    const { gl } = this;
    const texture = gl.createTexture() as WebGLTexture;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, width, height);
    this.filter(gl.LINEAR);
    const buffer = this.onto(texture);
    const whole =
      gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    return whole ? { buffer, texture } : null;
  }

  // Every look counts as much as the others
  private add(picture: Picture) {
    const { gl } = this;
    if (!this.better) return;
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendColor(0, 0, 0, 1 / ++this.looks);
    gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA);
    gl.bindVertexArray(null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.better.buffer);
    gl.viewport(0, 0, picture.width, picture.height);
    gl.useProgram(this.again);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, picture.sharp);
    gl.uniform1i(this.uniform(this.again, "uImage"), 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disable(gl.BLEND);
  }

  private resolve({ buffer, resolved, width, height }: Picture) {
    const { gl } = this;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, buffer);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, resolved);
    const done = (slot: number) =>
      APPLE || gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [slot]);
    done(gl.DEPTH_STENCIL_ATTACHMENT);
    const all = [0, 0, width, height] as const;
    gl.blitFramebuffer(...all, ...all, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    done(gl.COLOR_ATTACHMENT0);
  }

  // Onto the page, with the haze over it
  private finish({ sharp, softly, width, height }: Picture, stop: number) {
    const { gl, mist } = this;
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.useProgram(mist);
    const finer = this.looks ? this.better : null;
    gl.activeTexture(gl.TEXTURE5);
    gl.bindTexture(gl.TEXTURE_2D, finer?.texture ?? null);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, softly);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, sharp);
    const u = (name: string) => this.uniform(mist, name);
    const large = Math.max(scaleAt(stop), this.foot);
    const tall = height > width;
    gl.uniform1i(u("uImage"), 0);
    gl.uniform1i(u("uGlow"), 2);
    gl.uniform1i(u("uFine"), 5);
    gl.uniform1f(u("uFiner"), finer ? 1 : 0);
    gl.uniform2f(u("uSize"), this.canvas.width, this.canvas.height);
    gl.uniform1f(u("uTilt"), 1 - 0.75 * large);
    gl.uniform1f(u("uFocus"), 0.5 + (tall ? 0.12 : 0.03) * large);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  dispose() {
    const { gl } = this;
    this.gone = true;
    this.forget();
    [
      ...this.work,
      ...this.past,
      ...this.signs,
      ...Object.values(this.lit),
      ...this.more.flat().map(({ texture }) => texture),
    ].forEach((texture) => gl.deleteTexture(texture));
    gl.deleteTexture(this.directory);
    this.programs.forEach((program) => gl.deleteProgram(program));
  }

  // What the programs are to know. Each is only told what is new to it, and only
  // when something is drawn with it.
  private values = new Map<string, Value>();
  private news = 1;
  private value(name: string) {
    let value = this.values.get(name);
    if (!value) {
      value = { data: new Float32Array(CASES), since: 0 };
      this.values.set(name, value);
    }
    return value;
  }
  private set(name: string, ...to: number[]) {
    const value = this.value(name);
    let same = value.since > 0;
    for (let i = 0; i < to.length; i++) {
      const n = Math.fround(to[i] as number);
      if (value.data[i] !== n) same = false;
      value.data[i] = n;
    }
    if (!same) value.since = ++this.news;
  }
  private using: Paint | null = null;
  private paint(kind: number) {
    const { gl } = this;
    const paint = this.paints[kind] as Paint;
    if (this.using !== paint) gl.useProgram(paint.program);
    this.using = paint;
    this.set("uKind", kind);
    paint.wants ??= this.wishes(paint.program);
    for (const { value, tell } of paint.wants)
      if (value.since > paint.told) tell(value.data);
    paint.told = this.news;
  }
  private wishes(program: WebGLProgram) {
    const { gl } = this;
    const many = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) as number;
    return Array.from({ length: many }, (_, i) => {
      const { name, type, size } = gl.getActiveUniform(
        program,
        i
      ) as WebGLActiveInfo;
      const at = gl.getUniformLocation(program, name);
      const plain = name.replace("[0]", "");
      const tell = (data: Float32Array) => {
        const [x = 0, y = 0, z = 0] = data;
        if (type === gl.FLOAT && size > 1) gl.uniform1fv(at, data, 0, size);
        else if (type === gl.FLOAT) gl.uniform1f(at, x);
        else if (type === gl.FLOAT_VEC2) gl.uniform2f(at, x, y);
        else if (type === gl.FLOAT_VEC3) gl.uniform3f(at, x, y, z);
        else gl.uniform1i(at, x); // a number of something, or a picture
      };
      return { value: this.value(plain), tell };
    });
  }

  private scenery(target: Picture, pose: Pose, stop: number, dusk: number) {
    const { gl, shapes } = this;
    const { width, height } = target;
    this.using = null;
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.buffer);
    gl.viewport(0, 0, width, height);
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    const [r, g, b] = FOG;
    // How far this is from indoors, where the night is another colour
    const loose = this.foot > 0; // somebody is walking about
    const abroad = loose && (pose.out ?? false);
    const out = loose
      ? 1
      : stop < 2
      ? weatherAt(stop) * Math.min(Math.max(ROOM.near - pose.z, 0) / 70, 1)
      : 0;
    const dim = (day: number, sky: number) =>
      day + (day * 0.08 + (sky - day * 0.08) * out - day) * dusk;
    gl.clearColor(dim(r, 0.123), dim(g, 0.173), dim(b, 0.256), 1);
    gl.stencilMask(0xff);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);

    const lens = lensFor(height > width, this.foot, this.zoom);
    const tilt = tiltOf(pose.pitch, this.foot);
    this.set("uLook", Math.sin(pose.yaw), Math.cos(pose.yaw), tilt.shift);
    this.set("uTilt", tilt.sin, tilt.cos);
    this.set("uJitter", ...this.jitter);
    this.set("uLens", lens, width / height);
    this.set("uHeight", height);
    this.set("uDusk", dusk);
    this.set("uOut", loose ? 0 : out);
    this.set("uWide", ...this.wide);
    this.set("uWork", 0);
    this.set("uNoise", 1);
    this.set("uPast", 2);
    this.set("uLit", 3);
    this.set("uTop", 4);
    const light = (corners: WebGLTexture, tops: WebGLTexture) => {
      gl.activeTexture(gl.TEXTURE3);
      gl.bindTexture(gl.TEXTURE_2D, corners);
      gl.activeTexture(gl.TEXTURE4);
      gl.bindTexture(gl.TEXTURE_2D, tops);
      gl.activeTexture(gl.TEXTURE0);
    };
    light(this.lit.corners, this.lit.tops);

    const outside = loose ? 0 : Math.max(ROOM.near - pose.z, 0);
    const near = abroad ? 0.12 : 0.25 + outside * 0.03;
    const far = abroad ? 3000 : outside ? 40000 : 480; // past the last opening

    // Every room keeps its own metres; only the eye moves between them
    interface Level {
      from: Pose;
      scale: number;
      murk: number;
      wild: number;
      seen: number;
      inside: number; // how many doors it is seen through
      here?: boolean; // the one they are in
    }
    // In front of the door, not yet in it, or anywhere else around the building
    const without = ({ x, y, z, out }: Pose) =>
      out ??
      (z < DOOR.z - 0.8 || z > ROOM.far || y > ROOM.h || Math.abs(x) > ROOM.w);
    // How far in front of the eye case i is, whichever way that looks
    const [sin, cos] = [Math.sin(pose.yaw), Math.cos(pose.yaw)];
    const ahead = (i: number, from: Pose) =>
      (caseZ(i) - from.z) * cos - from.x * sin;
    const BESIDE = -3; // its sign and its corners may still be in view
    const half = width / height / (2 * lens); // of the view, a metre away
    const seen = (i: number, from: Pose) => {
      const z = ahead(i, from);
      const x = (caseZ(i) - from.z) * sin + from.x * cos;
      return z > BESIDE && Math.abs(x) < Math.max(z, 0) * half + 3.5;
    };
    // How many pixels a metre is, that far away
    // Whether any of a ball is in the picture, whichever way the head is held
    const ahead3 = [sin * tilt.cos, tilt.sin, cos * tilt.cos] as const;
    const corner = Math.atan(
      Math.hypot(half, 1 / (2 * lens) + Math.abs(tilt.shift))
    );
    const inView = (x: number, y: number, z: number, r: number) => {
      const off = Math.hypot(x, y, z);
      if (off <= r) return true;
      const along = (x * ahead3[0] + y * ahead3[1] + z * ahead3[2]) / off;
      return Math.acos(Math.min(along, 1)) < corner + Math.asin(r / off);
    };
    const metre = (away: number) => (lens * height) / Math.max(away, 0.05);
    const nearest = (from: Pose) =>
      Math.hypot(
        from.z - Math.min(Math.max(from.z, caseZ(0)), caseZ(CASES - 1)),
        from.x,
        from.y - 1.5
      );
    // Out in the car park, the hall around it is so much further off that it has
    // a part of the depth to itself
    const span = { beyond: false, from: 0, to: 1 };
    const spread = (beyond: boolean) => {
      if (!abroad) return;
      Object.assign(
        span,
        beyond ? { beyond, from: 0.9, to: 1 } : { beyond, from: 0, to: 0.9 }
      );
      gl.depthRange(span.from, span.to);
    };
    const enter = ({ from, scale, murk, wild, seen }: Level) => {
      this.set("uPos", from.x, from.y, from.z);
      const [n, f] = span.beyond ? [20, 40000] : [near, far];
      this.set("uClip", n / scale, f / scale);
      this.set("uMurk", murk);
      this.set("uWild", wild);
      this.set("uSeen", seen);
    };
    // The room a room is a model in, and the model at the end of a room
    const modelIn = (room: Level, wild: number): Level => ({
      from: inward(room.from),
      scale: room.scale * MODEL.scale,
      murk: 0,
      wild,
      seen:
        room.seen * seenThrough(MODEL.z - room.from.z, Math.min(room.murk, 1)),
      inside: room.inside + (without(inward(room.from)) ? 1 : 0),
    });
    const draw = (
      name: string,
      kind: number,
      centre: [number, number, number] = [0, 0, 0],
      scale: [number, number, number] = [1, 1, 1]
    ) => {
      const shape = shapes[name];
      if (!shape) return;
      this.set("uCentre", ...centre);
      this.set("uScale", ...scale);
      this.paint(kind);
      gl.bindVertexArray(shape.vao);
      if (shape.instances) {
        gl.drawArraysInstanced(
          gl.TRIANGLES,
          0,
          shape.vertices,
          shape.instances
        );
      } else gl.drawArrays(gl.TRIANGLES, 0, shape.vertices);
    };
    // They open inward, and only for whoever is really there
    const doors = (
      { from, here }: Level,
      leaf: string,
      rest: string,
      kind: number
    ) => {
      const mine = loose && from.out !== undefined;
      if (!mine && from.z > ROOM.near + 2.5) return;
      const open = here ? 1.5 * this.door.open : 0;
      draw(rest, kind, [0, 0, DOOR.z]);
      this.set("uSwing", open);
      for (const side of [-1, 1])
        draw(leaf, kind, [side * DOOR.hinge, 0, DOOR.z], [-side, 1, 1]);
      this.set("uSwing", 0);
    };
    // The building and all around it, in the building's own light. Only the blocks
    // of it that are in view, and of those only the pieces large enough to see.
    const SIZE = 1 / MODEL.scale;
    // A slow machine leaves out a little more while it is moving
    const small = this.brisk ? SMALL * 2 : SMALL;
    const grounds = (from: Pose, all: boolean) => {
      light(this.lit.office, this.lit.lot);
      this.set("uCentre", 0, 0, ROOM.near);
      this.set("uScale", SIZE, SIZE, SIZE);
      this.paint(KIND.building);
      gl.bindVertexArray(shapes.building?.vao ?? null);
      (shapes.building?.parts ?? [])
        .filter(({ which }) => all || which < OUTSIDE)
        .map(({ from: first, steps, ball }) => {
          const x = ball[0] * SIZE - from.x;
          const y = ball[1] * SIZE - from.y;
          const z = ball[2] * SIZE + ROOM.near - from.z;
          const r = ball[3] * SIZE;
          const away = inView(x, y, z, r)
            ? Math.max(Math.hypot(x, y, z) - r, 0)
            : Infinity;
          return { first, steps, away };
        })
        .filter(({ away }) => away < Infinity)
        .sort((a, b) => a.away - b.away)
        .forEach(({ first, steps, away }) => {
          const count = steps[stepFor(small / metre(away) / SIZE)] ?? 0;
          if (count)
            gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, first * 4);
        });
      light(this.lit.corners, this.lit.tops);
    };
    // The hole between outside and in. Somebody standing in it is not to see
    // past its edge, so then it stays a little ahead of them.
    const LEDGE = 0.45;
    const hole = (from: Pose) =>
      draw("doorway", KIND.light, [
        0,
        0,
        !loose || from.out === undefined
          ? 0
          : from.out
          ? Math.max(from.z + LEDGE - THRESHOLD, 0)
          : Math.min(from.z - LEDGE - THRESHOLD, 0),
      ]);
    // Marks it in the stencil, and forgets what was drawn there
    const open = (from: Pose, mark: () => void, then: () => void) => {
      gl.colorMask(false, false, false, false);
      mark();
      hole(from);
      gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP);
      then();
      gl.depthFunc(gl.ALWAYS);
      gl.depthRange(span.to, span.to);
      hole(from);
      gl.depthRange(span.from, span.to);
      gl.depthFunc(gl.LESS);
      gl.colorMask(true, true, true, true);
    };
    const doorSeen = (from: Pose) =>
      inView(-from.x, 2 - from.y, THRESHOLD - from.z, 4.5);
    // Whether the room can be seen at all: not from round the back
    const shut = (from: Pose) =>
      loose && !!from.out && (from.z > THRESHOLD || !doorSeen(from));
    // Roughly front to back, so that little is shaded twice
    const room = (level: Level) => {
      const { from, inside } = level;
      gl.stencilFunc(gl.EQUAL, inside, 0xff);
      if (without(from)) {
        // The building, and then the hole in it. The room is only drawn where
        // the hole can be seen.
        gl.stencilFunc(gl.EQUAL, inside - 1, 0xff);
        if (from.out) this.set("uOut", 1);
        grounds(from, true);
        if (from.out) this.set("uOut", 0);
        if (shut(from)) return;
        open(
          from,
          () => gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR),
          () => gl.stencilFunc(gl.EQUAL, inside, 0xff)
        );
      }
      doors(level, "leaf", "doorFrame", KIND.frame);
      draw("plinths", KIND.plinth);
      const close = metre(nearest(from)) > 1;
      for (let i = 0; close && i < CASES; i++) {
        const [w, h] = [this.sizes[i * 2] ?? 0, this.sizes[i * 2 + 1] ?? 0];
        if (!w || !seen(i, from)) continue;
        const turned = this.turned[i] as number;
        const screen = screenOf(i, 1);
        if (turned < 1) {
          gl.activeTexture(gl.TEXTURE2);
          gl.bindTexture(gl.TEXTURE_2D, this.past[i] as WebGLTexture);
          gl.activeTexture(gl.TEXTURE0);
        }
        this.set("uTurn", turned);
        this.set(
          "uAspects",
          this.aspects[i * 2] as number,
          this.aspects[i * 2 + 1] || 1,
          w / h
        );
        gl.bindTexture(gl.TEXTURE_2D, this.work[i] as WebGLTexture);
        draw(
          "plate",
          KIND.plate,
          [screen.x, screen.y, caseZ(i) + SCREEN.z + (screen.z ?? 0)],
          [w, h, 0.022]
        );
        for (const { x, y, w, h, texture, aspect } of this.more[i] ?? []) {
          if (!aspect) continue;
          this.set("uTurn", 1);
          this.set("uAspects", aspect, 1, w / h);
          gl.bindTexture(gl.TEXTURE_2D, texture);
          draw("plate", KIND.plate, [x, y, caseZ(i) + SCREEN.z], [w, h, 0.022]);
        }
      }
      if (close) draw("terminal", KIND.terminal);
      // Too far away to see, they are not worth drawing
      const lit = this.arrived.has("corners") && this.arrived.has("tops");
      shapes.scenes?.parts?.forEach(({ from: first, steps }, i) => {
        if (!lit || !seen(i, from) || ahead(i, from) > 90) return;
        const away = Math.hypot(caseZ(i) - from.z, from.x, from.y - 1.2) - 1.2;
        const count = steps[stepFor(small / metre(away))] ?? 0;
        if (!count) return;
        this.set("uCentre", 0, 0, 0);
        this.set("uScale", 1, 1, 1);
        this.paint(KIND.scene);
        gl.bindVertexArray(shapes.scenes?.vao ?? null);
        gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, first * 4);
      });
      draw("sign", KIND.sign);
      draw("slab", KIND.sign);
      if (this.directory) {
        gl.bindTexture(gl.TEXTURE_2D, this.directory);
        draw("directory", KIND.directory);
      }
      for (const i of this.written) {
        if (!close || !seen(i, from)) continue;
        gl.bindTexture(gl.TEXTURE_2D, this.signs[i] as WebGLTexture);
        draw("words", KIND.words, [
          LECTERN.x * signSide(i),
          0,
          caseZ(i) + LECTERN.z,
        ]);
      }
      draw("column", KIND.column);
      if (!span.beyond) draw("stand", KIND.stand);
      draw("ceiling", KIND.ceiling);
      draw("shell", KIND.shell);
      draw("light", KIND.light);
      // And the other way: out of the door, for somebody who looks back
      if (!loose || from.out !== false) return;
      draw("front", KIND.shell);
      if (!doorSeen(from)) return;
      open(
        from,
        () => {
          gl.stencilFunc(gl.EQUAL, BACK, BACK - 1);
          gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE);
        },
        () => gl.stencilFunc(gl.EQUAL, BACK, 0xff)
      );
      this.set("uOut", 1);
      grounds(from, false);
      this.set("uOut", 0);
    };
    // The room you stand in is clear, and the one around a model you look at is
    // hazy. On the way down to the car park that haze closes in, until the hall
    // the building stood in is just the weather.
    const fog = 1 - scaleAt(stop);
    const arriving = stop < 2;
    // On foot it comes out of the fog from about the middle of the car park on
    const edge = Math.min(
      BUILDING.w + LOT.side - Math.abs(pose.x),
      pose.z - ROOM.near + LOT.deep,
      LOT.back - pose.z
    );
    const off = Math.min(Math.max((edge - 25) / 70, 0), 1);
    const lost = 1 + (off * off * (3 - 2 * off) - 1) * this.foot;
    // Fog thins by halves: from nothing to be seen, to a little haze
    const haze = 0.8 * Math.pow(320, lost);
    const weather = loose || !arriving ? 0 : weatherAt(stop);
    // Before that it is all fog
    const parent = loose
      ? abroad && haze < 70
      : arriving && outside > 0 && weather < 1;
    let level: Level = parent
      ? {
          from: outward(pose),
          scale: 1 / MODEL.scale,
          murk: loose ? haze : fog + 260 * weather,
          wild: 0,
          seen: 1,
          inside: 0,
        }
      : {
          from: pose,
          scale: 1,
          murk: arriving || loose ? 0 : fog,
          wild: loose ? 1 : weather,
          seen: 1,
          inside: without(pose) ? 1 : 0,
          here: true,
        };
    const levels: Level[] = [];
    // As deep as there is anything to see
    for (let i = 0; i < 4; i++) {
      levels.push(level);
      const distance = Math.abs(MODEL.z - level.from.z);
      const pixels = ((3 * lens) / distance) * height;
      if (distance > 0 && pixels < 2) break;
      if (shut(level.from)) break;
      level = modelIn(level, parent && i === 0 ? (loose ? 1 : weather) : 0);
      // That is where they are, and they know whether it is outside
      if (parent && loose && i === 0)
        level = { ...level, from: pose, seen: 1, inside: 1 };
      if (parent && i === 0) level.here = true;
    }
    // The room around the model is behind it
    const order = parent ? [...levels.slice(1), ...levels.slice(0, 1)] : levels;
    gl.enable(gl.STENCIL_TEST);
    gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP);
    order.forEach((each) => {
      const beyond = parent && each === levels[0];
      if (beyond && abroad) {
        // What is at their feet out there is as near as anything
        spread(false);
        enter(each);
        gl.stencilFunc(gl.EQUAL, 0, 0xff);
        draw("stand", KIND.stand);
      }
      spread(beyond);
      enter(each);
      room(each);
    });

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    levels.reverse().forEach((each) => {
      spread(false);
      enter(each);
      gl.stencilFunc(gl.LEQUAL, each.inside, 0xff);
      if (shut(each.from)) return;
      doors(each, "leafGlass", "doorGlass", KIND.pane);
      draw("vitrine", KIND.vitrine);
      spread(parent && each === order[order.length - 1]);
      enter(each);
      // The furthest first
      if (metre(nearest(each.from)) < 1) return;
      for (let k = 0; k < CASES; k++) {
        const i = cos > 0 ? CASES - 1 - k : k;
        if (seen(i, each.from)) draw("glass", KIND.glass, [0, 0, caseZ(i)]);
      }
    });
    gl.depthRange(0, 1);
    gl.depthMask(true);
    gl.disable(gl.STENCIL_TEST);
    gl.bindVertexArray(null);
  }

  // Whether it is drawing fewer pixels than there are
  get coarse() {
    return this.scale < 1 || this.samples < FINE;
  }
  // Whether this machine has no hope of drawing it
  private late = 0;
  get struggling() {
    return this.late > 2500;
  }
  private adapt(dt: number) {
    if (dt <= 0 || dt > 700) return this.scale;
    // As little as it can be, and still less than twenty pictures a second
    const least = this.samples < FINE && this.scale <= this.floor;
    this.late = least && this.pace > 50 ? this.late + dt : 0;
    // One long frame is a hiccup, not a slow machine
    const most = this.pace > 45 ? 400 : 70;
    this.pace += (Math.min(dt, most) - this.pace) * 0.1;
    this.settling += dt;
    // Sixteen pictures, or on a very slow machine as many as there are in a second
    const few = ++this.frames < 16 && this.settling < 1000;
    if (few || this.settling < 450) return this.scale;
    const again = () => {
      this.settling = this.frames = 0;
    };
    if (this.slowPace) {
      // Fewer pixels, same pace: the display is slow, not the GPU. Undo it,
      // and never ask again. No display is slower than this.
      if (this.pace > this.slowPace * 0.97 && this.pace < 45) {
        this.scale = this.floor = 1;
        this.samples = FINE;
      }
      this.slowPace = 0;
      again();
    } else if (this.pace > SLOW && this.floor < 1 && this.samples === FINE) {
      // Edges a little less smooth cost a lot less, and nobody sees it moving
      this.slowPace = this.pace;
      this.samples = 2;
      if (this.pace > 26) this.scale = Math.max(0.8, this.floor);
      again();
    } else if (this.pace > SLOW && this.scale > this.floor) {
      // As many pixels as it has time for, at once
      this.slowPace = this.pace;
      const by = Math.sqrt(16 / this.pace);
      const to = this.scale * Math.min(Math.max(by, 0.6), 0.88);
      this.scale = Math.max(to, this.floor);
      again();
    } else if (
      this.scale < 1 &&
      this.pace < 17.5 &&
      this.settling > 2000 &&
      this.tries < 2
    ) {
      // Whatever else the machine was busy with is over
      this.scale = Math.min(this.scale / 0.86, 1);
      this.tries++;
      again();
    }
    return this.scale;
  }

  private uniform(program: WebGLProgram, name: string) {
    let known = this.at.get(program);
    if (!known)
      this.at.set(
        program,
        (known = new Map<string, WebGLUniformLocation | null>())
      );
    if (!known.has(name)) {
      known.set(name, this.gl.getUniformLocation(program, name));
    }
    return known.get(name) ?? null;
  }

  private filter(min: number) {
    const { gl } = this;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, min);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  private shape(
    mesh: { data: number[] | Float32Array },
    places?: number[],
    index?: Uint32Array
  ): Shape {
    const { gl } = this;
    const vao = gl.createVertexArray() as WebGLVertexArrayObject;
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    const data =
      mesh.data instanceof Float32Array
        ? mesh.data
        : new Float32Array(mesh.data);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    // The large models come packed
    gl.enableVertexAttribArray(0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, index ? 16 : 24, 0);
    if (index) gl.vertexAttribPointer(1, 4, gl.BYTE, true, 16, 12);
    else gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
    if (places) {
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(places), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(2);
      gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 12, 0);
      gl.vertexAttribDivisor(2, 1);
    }
    if (index) {
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
    }
    gl.bindVertexArray(null);
    return {
      vao,
      vertices: mesh.data.length / (index ? 4 : 6),
      instances: places ? places.length / 3 : 0,
    };
  }

  // One for standing still and one for moving, if that is smaller. Both are kept:
  // making them anew at every step and every stop is what makes a walk stutter.
  private sized(scale: number) {
    const { canvas, samples } = this;
    const width = Math.round(canvas.width * scale);
    const height = Math.round(canvas.height * scale);
    const at = scale === 1 ? 0 : 1;
    const had = this.pictures[at];
    if (
      had?.width === width &&
      had.height === height &&
      had.samples === samples
    )
      return had;
    had?.dispose();
    if (at === 0) this.unpolish();
    return (this.pictures[at] = this.allocate(width, height, samples));
  }
  private forget() {
    this.pictures.forEach((picture) => picture.dispose());
    this.pictures = [];
    this.last = null;
    this.unpolish();
  }
  private unpolish() {
    this.gl.deleteFramebuffer(this.better?.buffer ?? null);
    this.gl.deleteTexture(this.better?.texture ?? null);
    this.better = null;
    this.looks = 0;
  }

  private onto(texture: WebGLTexture) {
    const { gl } = this;
    const buffer = gl.createFramebuffer() as WebGLFramebuffer;
    gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      texture,
      0
    );
    return buffer;
  }

  private allocate(width: number, height: number, smooth: number): Picture {
    const { gl } = this;
    const samples = Math.min(gl.getParameter(gl.MAX_SAMPLES) as number, smooth);
    const buffer = gl.createFramebuffer() as WebGLFramebuffer;
    gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
    const stores = (
      [
        [gl.RGBA8, gl.COLOR_ATTACHMENT0],
        [gl.DEPTH24_STENCIL8, gl.DEPTH_STENCIL_ATTACHMENT],
      ] as const
    ).map(([format, slot]) => {
      const store = gl.createRenderbuffer() as WebGLRenderbuffer;
      const kind = gl.RENDERBUFFER;
      gl.bindRenderbuffer(kind, store);
      gl.renderbufferStorageMultisample(kind, samples, format, width, height);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, slot, kind, store);
      return store;
    });
    const texture = (levels: number, w: number, h: number, min: number) => {
      const made = gl.createTexture() as WebGLTexture;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, made);
      gl.texStorage2D(gl.TEXTURE_2D, levels, gl.RGBA8, w, h);
      this.filter(min);
      return made;
    };
    const sharp = texture(7, width, height, gl.LINEAR_MIPMAP_LINEAR);
    const resolved = this.onto(sharp);
    const low = Math.round((LOW * width) / height);
    const softly = texture(1, low, LOW, gl.LINEAR);
    const into = this.onto(softly);
    return {
      buffer,
      resolved,
      sharp,
      into,
      softly,
      low,
      samples: smooth,
      width,
      height,
      dispose: () => {
        stores.forEach((store) => gl.deleteRenderbuffer(store));
        [buffer, resolved, into].forEach((each) => gl.deleteFramebuffer(each));
        [sharp, softly].forEach((each) => gl.deleteTexture(each));
      },
    };
  }

  // Compiling starts here and is only checked in ready(), so the driver can
  // work on it without holding up the page
  private link(vertex: string, fragment: string) {
    const { gl } = this;
    const program = gl.createProgram() as WebGLProgram;
    for (const [type, source] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
      const shader = gl.createShader(type) as WebGLShader;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    return program;
  }

  private bakeNoise() {
    const { gl } = this;
    const size = 32;
    const data = new Uint8Array(size ** 3);
    let seed = 7;
    for (let i = 0; i < data.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
      data[i] = seed >>> 24;
    }
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_3D, gl.createTexture());
    gl.texImage3D(
      gl.TEXTURE_3D,
      0,
      gl.R8,
      size,
      size,
      size,
      0,
      gl.RED,
      gl.UNSIGNED_BYTE,
      data
    );
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.activeTexture(gl.TEXTURE0);
  }
}
