import * as geometry from "./geometry";
import { LIGHT_VERSION } from "./light";
import {
  DOOR,
  CASES,
  MODEL,
  SCREEN,
  LECTERN,
  ROOM,
  caseZ,
  focal,
  DISPLAYS,
  screenOf,
  seenThrough,
  signSide,
} from "./layout";
import { office } from "./office";
import { inward, outward, scaleAt, type Pose } from "./path";
import { FRAGMENT, KIND, MIST, SKY_VERTEX, VERTEX } from "./shader";

interface Shape {
  vao: WebGLVertexArrayObject;
  vertices: number;
  instances: number;
  parts?: { from: number; count: number }[];
}

interface Target {
  buffer: WebGLFramebuffer;
  width: number;
  height: number;
  dispose: () => void;
}

// The fog of the shader, as the screen shows it
const FOG = [0.865, 0.895, 0.908].map((c) => Math.pow(c, 1 / 2.2)) as [
  number,
  number,
  number
];
const MAX_PIXELS = 5_200_000;
const TURN = 1100; // ms from one picture to the next

// On the way down to the car park
const weatherAt = (stop: number) => {
  const down = Math.min(Math.max((stop - 0.12) / 0.8, 0), 1);
  return down * down * (3 - 2 * down);
};

export class Renderer {
  private gl: WebGL2RenderingContext;
  private scene: WebGLProgram;
  private mist: WebGLProgram;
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
  private picture: Target | null = null;
  private parallel: { COMPLETION_STATUS_KHR: number } | null;
  private isReady = false;
  private scale = 1;
  private pace = 14;
  private slowPace = 0;
  private settling = 0;
  private floor = 0.75;
  private tries = 0;

  private signs: WebGLTexture[] = [];
  private directory: WebGLTexture | null = null;
  private written = new Set<number>();

  // Throws when the browser can't do it; the page's own sky stays visible
  constructor(private canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl2", {
      alpha: false,
      antialias: false,
      depth: false,
      powerPreference: "high-performance",
    });
    if (!gl) throw new Error("no WebGL2");
    this.gl = gl;
    this.parallel = gl.getExtension("KHR_parallel_shader_compile") as {
      COMPLETION_STATUS_KHR: number;
    } | null;
    this.bakeNoise();
    this.scene = this.link(VERTEX, FRAGMENT);
    this.mist = this.link(SKY_VERTEX, MIST);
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
      building: {
        ...this.shape(office, undefined, office.index),
        parts: [{ from: 0, count: office.index.length }],
      },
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
      scenes: this.model(),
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
    this.resize();
  }

  // The light on the models, from `npm run bake`
  private waiting = 4;
  private lit = {} as Record<
    "corners" | "tops" | "office" | "lot",
    WebGLTexture
  >;
  private model(): Shape {
    const { data, index, parts } = geometry.scenes();
    const load = (name: string) => {
      const { gl } = this;
      const texture = gl.createTexture() as WebGLTexture;
      const image = new Image();
      const done = () => {
        this.waiting--;
      };
      image.onload = () => {
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        // Numbers, not a picture: they must arrive as they were written
        gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGBA8,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          image
        );
        gl.pixelStorei(
          gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,
          gl.BROWSER_DEFAULT_WEBGL
        );
        this.filter(gl.LINEAR);
        done();
      };
      image.onerror = done;
      image.src = `/world/${name}.webp?${LIGHT_VERSION}`;
      return texture;
    };
    this.lit = {
      corners: load("corners"),
      tops: load("tops"),
      office: load("office"),
      lot: load("lot"),
    };
    return { ...this.shape({ data }, undefined, index), parts };
  }

  // True once everything has compiled. Throws if it can't.
  ready() {
    if (this.isReady) return true;
    if (this.waiting) return false;
    const { gl } = this;
    const programs = [this.scene, this.mist];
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
    this.allocate(this.scale);
  }

  // Puts a picture, or the current frame of a video, into case i. With turn, it
  // comes in over the one before it.
  setWork(
    i: number,
    source: HTMLImageElement | HTMLVideoElement,
    turn = false
  ) {
    const isVideo = source instanceof HTMLVideoElement;
    const width = isVideo ? source.videoWidth : source.naturalWidth;
    const height = isVideo ? source.videoHeight : source.naturalHeight;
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
  draw(pose: Pose, stop: number, dt: number | null, dusk = 0) {
    const { gl } = this;
    const want = dt === null ? 1 : this.adapt(dt);
    if (this.picture?.width !== Math.round(this.canvas.width * want)) {
      this.allocate(want);
    }
    const picture = this.picture as Target;
    this.scenery(picture, pose, stop, dusk);

    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, picture.buffer);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.resolved);
    const { width, height } = picture;
    gl.blitFramebuffer(
      0,
      0,
      width,
      height,
      0,
      0,
      width,
      height,
      gl.COLOR_BUFFER_BIT,
      gl.NEAREST
    );
    gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [
      gl.COLOR_ATTACHMENT0,
      gl.DEPTH_STENCIL_ATTACHMENT,
    ]);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
    gl.useProgram(this.mist);
    gl.bindTexture(gl.TEXTURE_2D, this.sharp);
    gl.generateMipmap(gl.TEXTURE_2D);
    const u = (name: string) => this.uniform(this.mist, name);
    const large = scaleAt(stop);
    const tall = height > width;
    gl.uniform1i(u("uImage"), 0);
    gl.uniform2f(u("uSize"), this.canvas.width, this.canvas.height);
    gl.uniform1f(u("uTilt"), 1 - 0.75 * large);
    gl.uniform1f(u("uFocus"), 0.5 + (tall ? 0.12 : 0.03) * large);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  dispose() {
    const { gl } = this;
    this.picture?.dispose();
    [
      ...this.work,
      ...this.past,
      ...this.signs,
      ...Object.values(this.lit),
      ...this.more.flat().map(({ texture }) => texture),
    ].forEach((texture) => gl.deleteTexture(texture));
    gl.deleteTexture(this.directory);
    gl.deleteProgram(this.scene);
    gl.deleteProgram(this.mist);
  }

  private resolved: WebGLFramebuffer | null = null;
  private sharp: WebGLTexture | null = null;

  private scenery(target: Target, pose: Pose, stop: number, dusk: number) {
    const { gl, shapes, scene } = this;
    const { width, height } = target;
    const u = (name: string) => this.uniform(scene, name);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.buffer);
    gl.viewport(0, 0, width, height);
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    const [r, g, b] = FOG;
    // How far this is from indoors, where the night is another colour
    const out =
      stop < 2
        ? weatherAt(stop) * Math.min(Math.max(ROOM.near - pose.z, 0) / 70, 1)
        : 0;
    const dim = (day: number, sky: number) =>
      day + (day * 0.08 + (sky - day * 0.08) * out - day) * dusk;
    gl.clearColor(dim(r, 0.123), dim(g, 0.173), dim(b, 0.256), 1);
    gl.stencilMask(0xff);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);

    gl.useProgram(scene);
    gl.uniform3f(
      u("uLook"),
      Math.sin(pose.yaw),
      Math.cos(pose.yaw),
      Math.tan(pose.pitch)
    );
    gl.uniform2f(u("uLens"), focal(height > width), width / height);
    gl.uniform1f(u("uHeight"), height);
    gl.uniform1f(u("uDusk"), dusk);
    gl.uniform1f(u("uOut"), out);
    gl.uniform1fv(u("uWide[0]"), this.wide);
    gl.uniform1i(u("uWork"), 0);
    gl.uniform1i(u("uNoise"), 1);
    gl.uniform1i(u("uPast"), 2);
    gl.uniform1i(u("uLit"), 3);
    gl.uniform1i(u("uTop"), 4);
    const light = (corners: WebGLTexture, tops: WebGLTexture) => {
      gl.activeTexture(gl.TEXTURE3);
      gl.bindTexture(gl.TEXTURE_2D, corners);
      gl.activeTexture(gl.TEXTURE4);
      gl.bindTexture(gl.TEXTURE_2D, tops);
      gl.activeTexture(gl.TEXTURE0);
    };
    light(this.lit.corners, this.lit.tops);

    const outside = Math.max(ROOM.near - pose.z, 0);
    const near = 0.25 + outside * 0.03;
    const far = outside ? 40000 : 480; // past the last opening

    // Every room keeps its own metres; only the eye moves between them
    interface Level {
      from: Pose;
      scale: number;
      murk: number;
      wild: number;
      seen: number;
      inside: number; // how many doors it is seen through
    }
    // In front of the door, not yet in it
    const without = (from: Pose) => from.z < DOOR.z - 0.8;
    const enter = ({ from, scale, murk, wild, seen }: Level) => {
      gl.uniform3f(u("uPos"), from.x, from.y, from.z);
      gl.uniform2f(u("uClip"), near / scale, far / scale);
      gl.uniform1f(u("uMurk"), murk);
      gl.uniform1f(u("uWild"), wild);
      gl.uniform1f(u("uSeen"), seen);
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
      gl.uniform1i(u("uKind"), kind);
      gl.uniform3f(u("uCentre"), ...centre);
      gl.uniform3f(u("uScale"), ...scale);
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
    // They open inward as you walk up to them
    const doors = (from: Pose, leaf: string, rest: string, kind: number) => {
      if (from.z > ROOM.near + 2.5) return;
      const k = Math.min(Math.max((DOOR.z - 5 - from.z) / 17, 0), 1);
      const open = 1.5 * (1 - k * k * (3 - 2 * k));
      draw(rest, kind, [0, 0, DOOR.z]);
      gl.uniform1f(u("uSwing"), open);
      for (const side of [-1, 1])
        draw(leaf, kind, [side * DOOR.hinge, 0, DOOR.z], [-side, 1, 1]);
      gl.uniform1f(u("uSwing"), 0);
    };
    // Roughly front to back, so that little is shaded twice
    const room = ({ from, inside }: Level) => {
      gl.stencilFunc(gl.EQUAL, inside, 0xff);
      if (without(from)) {
        // The building, and then the hole in it. What was drawn there is
        // forgotten, and the room is only drawn where the hole can be seen.
        gl.stencilFunc(gl.EQUAL, inside - 1, 0xff);
        light(this.lit.office, this.lit.lot);
        gl.uniform1i(u("uKind"), KIND.building);
        gl.uniform3f(u("uCentre"), 0, 0, ROOM.near);
        const size = 1 / MODEL.scale;
        gl.uniform3f(u("uScale"), size, size, size);
        gl.bindVertexArray(shapes.building?.vao ?? null);
        const count = shapes.building?.parts?.[0]?.count ?? 0;
        gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, 0);
        light(this.lit.corners, this.lit.tops);
        gl.colorMask(false, false, false, false);
        gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR);
        draw("doorway", KIND.light);
        gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP);
        gl.stencilFunc(gl.EQUAL, inside, 0xff);
        gl.depthFunc(gl.ALWAYS);
        gl.depthRange(1, 1);
        draw("doorway", KIND.light);
        gl.depthRange(0, 1);
        gl.depthFunc(gl.LESS);
        gl.colorMask(true, true, true, true);
      }
      doors(from, "leaf", "doorFrame", KIND.frame);
      draw("plinths", KIND.plinth);
      for (let i = 0; i < CASES; i++) {
        const [w, h] = [this.sizes[i * 2] ?? 0, this.sizes[i * 2 + 1] ?? 0];
        if (!w || caseZ(i) < from.z) continue;
        const turned = this.turned[i] as number;
        const screen = screenOf(i, 1);
        if (turned < 1) {
          gl.activeTexture(gl.TEXTURE2);
          gl.bindTexture(gl.TEXTURE_2D, this.past[i] as WebGLTexture);
          gl.activeTexture(gl.TEXTURE0);
        }
        gl.uniform1f(u("uTurn"), turned);
        gl.uniform3f(
          u("uAspects"),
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
          gl.uniform1f(u("uTurn"), 1);
          gl.uniform3f(u("uAspects"), aspect, 1, w / h);
          gl.bindTexture(gl.TEXTURE_2D, texture);
          draw("plate", KIND.plate, [x, y, caseZ(i) + SCREEN.z], [w, h, 0.022]);
        }
      }
      draw("terminal", KIND.terminal);
      // Too far away to see, they are not worth drawing
      shapes.scenes?.parts?.forEach(({ from: first, count }, i) => {
        const away = caseZ(i) - from.z;
        if (away < 0 || away > 90) return;
        gl.uniform1i(u("uKind"), KIND.scene);
        gl.uniform3f(u("uCentre"), 0, 0, 0);
        gl.uniform3f(u("uScale"), 1, 1, 1);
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
        if (caseZ(i) < from.z) continue;
        gl.bindTexture(gl.TEXTURE_2D, this.signs[i] as WebGLTexture);
        draw("words", KIND.words, [
          LECTERN.x * signSide(i),
          0,
          caseZ(i) + LECTERN.z,
        ]);
      }
      draw("column", KIND.column);
      draw("stand", KIND.stand);
      draw("ceiling", KIND.ceiling);
      draw("shell", KIND.shell);
      draw("light", KIND.light);
    };
    // The room you stand in is clear, and the one around a model you look at is
    // hazy. On the way down to the car park that haze closes in, until the hall
    // the building stood in is just the weather.
    const fog = 1 - scaleAt(stop);
    const arriving = stop < 2;
    const weather = arriving ? weatherAt(stop) : 0;
    const parent = arriving && outside > 0 && weather < 1; // then it is all fog
    let level: Level = parent
      ? {
          from: outward(pose),
          scale: 1 / MODEL.scale,
          murk: fog + 260 * weather,
          wild: 0,
          seen: 1,
          inside: 0,
        }
      : {
          from: pose,
          scale: 1,
          murk: arriving ? 0 : fog,
          wild: weather,
          seen: 1,
          inside: without(pose) ? 1 : 0,
        };
    const levels: Level[] = [];
    // As deep as there is anything to see
    for (let i = 0; i < 4; i++) {
      levels.push(level);
      const distance = MODEL.z - level.from.z;
      const pixels = ((3 * focal(height > width)) / distance) * height;
      if (distance > 0 && pixels < 2) break;
      level = modelIn(level, parent && i === 0 ? weather : 0);
    }
    // The room around the model is behind it
    const order = parent ? [...levels.slice(1), ...levels.slice(0, 1)] : levels;
    gl.enable(gl.STENCIL_TEST);
    gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP);
    order.forEach((each) => {
      enter(each);
      room(each);
    });

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    levels.reverse().forEach((each) => {
      enter(each);
      gl.stencilFunc(gl.LEQUAL, each.inside, 0xff);
      doors(each.from, "leafGlass", "doorGlass", KIND.pane);
      draw("vitrine", KIND.vitrine);
      for (let i = CASES - 1; i >= 0; i--) {
        if (caseZ(i) > each.from.z) draw("glass", KIND.glass, [0, 0, caseZ(i)]);
      }
    });
    gl.depthMask(true);
    gl.disable(gl.STENCIL_TEST);
    gl.bindVertexArray(null);
  }

  private adapt(dt: number) {
    if (dt <= 0 || dt > 200) return this.scale;
    // One long frame is a hiccup, not a slow machine
    this.pace += (Math.min(dt, 34) - this.pace) * 0.06;
    if (++this.settling < 45) return this.scale;
    if (this.slowPace) {
      // Fewer pixels, same pace: the display is slow, not the GPU. Undo it,
      // and never ask again.
      if (this.pace > this.slowPace * 0.93) {
        this.scale = 1;
        this.floor = 1;
      }
      this.slowPace = 0;
      this.settling = 0;
    } else if (this.pace > 19.5 && this.scale > this.floor) {
      this.slowPace = this.pace;
      this.scale = Math.max(this.scale * 0.86, this.floor);
      this.settling = 0;
    } else if (
      this.scale < 1 &&
      this.pace < 17.5 &&
      this.settling > 120 &&
      this.tries < 3
    ) {
      // Whatever else the machine was busy with is over
      this.scale = Math.min(this.scale / 0.86, 1);
      this.tries++;
      this.settling = 0;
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
    mesh: { data: number[] },
    places?: number[],
    index?: number[]
  ): Shape {
    const { gl } = this;
    const vao = gl.createVertexArray() as WebGLVertexArrayObject;
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh.data), gl.STATIC_DRAW);
    for (const i of [0, 1]) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, i * 12);
    }
    if (places) {
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(places), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(2);
      gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 12, 0);
      gl.vertexAttribDivisor(2, 1);
    }
    if (index) {
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(
        gl.ELEMENT_ARRAY_BUFFER,
        new Uint32Array(index),
        gl.STATIC_DRAW
      );
    }
    gl.bindVertexArray(null);
    return {
      vao,
      vertices: mesh.data.length / 6,
      instances: places ? places.length / 3 : 0,
    };
  }

  private allocate(scale: number) {
    const { gl, canvas } = this;
    this.picture?.dispose();
    const width = Math.round(canvas.width * scale);
    const height = Math.round(canvas.height * scale);
    const samples = Math.min(gl.getParameter(gl.MAX_SAMPLES) as number, 4);

    const attach = (
      format: number,
      slot: number,
      w: number,
      h: number,
      n: number
    ) => {
      const store = gl.createRenderbuffer() as WebGLRenderbuffer;
      gl.bindRenderbuffer(gl.RENDERBUFFER, store);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, format, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, slot, gl.RENDERBUFFER, store);
      return store;
    };

    const buffer = gl.createFramebuffer() as WebGLFramebuffer;
    gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
    const stores = [
      attach(gl.RGBA8, gl.COLOR_ATTACHMENT0, width, height, samples),
      attach(
        gl.DEPTH24_STENCIL8,
        gl.DEPTH_STENCIL_ATTACHMENT,
        width,
        height,
        samples
      ),
    ];
    const resolved = gl.createFramebuffer() as WebGLFramebuffer;
    gl.bindFramebuffer(gl.FRAMEBUFFER, resolved);
    const sharp = gl.createTexture() as WebGLTexture;
    gl.bindTexture(gl.TEXTURE_2D, sharp);
    gl.texStorage2D(gl.TEXTURE_2D, 7, gl.RGBA8, width, height);
    this.filter(gl.LINEAR_MIPMAP_LINEAR);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      sharp,
      0
    );
    this.sharp = sharp;
    this.resolved = resolved;
    this.picture = {
      buffer,
      width,
      height,
      dispose: () => {
        stores.forEach((store) => gl.deleteRenderbuffer(store));
        gl.deleteFramebuffer(buffer);
        gl.deleteFramebuffer(resolved);
        gl.deleteTexture(sharp);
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
