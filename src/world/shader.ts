import * as L from "./layout";
import { LIGHTS, STUFF } from "./scenes";

const f = (n: number) => n.toFixed(4);
const v = (a: readonly number[]) => `vec3(${a.map(f).join(", ")})`;

export const KIND = {
  column: 1,
  ceiling: 2,
  shell: 3,
  stand: 4,
  plinth: 5,
  plate: 6,
  glass: 7,
  light: 8,
  building: 9,
  vitrine: 12,
  terminal: 13,
  scene: 14,
  sign: 15,
  words: 16,
  frame: 17,
  pane: 18,
  directory: 19,
} as const;

export const VERTEX = `#version 300 es
precision highp float;
precision highp int;
layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec3 aOffset;
uniform sampler2D uLit;  // the light on every corner of the scenes
uniform vec3 uPos;
uniform vec3 uLook;      // sin yaw, cos yaw, lens shift
uniform vec2 uLens;      // focal length, aspect
uniform vec2 uClip;      // near, far
uniform vec3 uCentre;    // for things drawn one at a time
uniform vec3 uScale;
uniform int uKind;
uniform float uSwing;    // how far a door is open
uniform float uWide[${L.CASES}];  // half the width of each screen
// Centroid: never worked out beyond the edge of a shape, where light runs wild
// and leaves bright specks along everything thin
centroid out vec3 vPosition;
centroid out vec3 vNormal;
centroid out vec3 vLocal;
centroid out vec2 vLit;
flat out float vStuff;

void main() {
  vLit = vec2(0.0);
  if (uKind == ${KIND.scene} || uKind == ${KIND.building}) {
    int wide = textureSize(uLit, 0).x;
    vLit = texelFetch(uLit, ivec2(gl_VertexID % wide, gl_VertexID / wide), 0).rg;
    vLit *= vLit * ${f(L.LIT.most)};
  }
  vLocal = aPosition;
  vNormal = aNormal;
  vStuff = length(aNormal);
  vec3 at = aPosition;
  if (uKind == ${KIND.terminal}) {
    // Widened in the middle, so its edges keep their thickness
    float w = uWide[gl_InstanceID];
    at.x = abs(at.x) > 0.6 ? at.x + sign(at.x) * (w - ${f(
      L.SCREEN.x
    )}) : at.x * w / ${f(L.SCREEN.x)};
  }
  if (uSwing != 0.0) {
    float s = sin(uSwing), c = cos(uSwing);
    at = vec3(at.x * c - at.z * s, at.y, at.x * s + at.z * c);
    vNormal = vec3((aNormal.x * c - aNormal.z * s) * uScale.x, aNormal.y, aNormal.x * s + aNormal.z * c);
  }
  vPosition = at * uScale + uCentre + aOffset;
  vec3 d = vPosition - uPos;
  float x = d.x * uLook.y - d.z * uLook.x;
  float z = d.x * uLook.x + d.z * uLook.y;
  // The lens shifts instead of tilting, the way architecture is photographed:
  // every vertical in the place stays vertical
  gl_Position = vec4(2.0 * uLens.x * x / uLens.y, 2.0 * uLens.x * (d.y - uLook.z * z),
    (z * (uClip.y + uClip.x) - 2.0 * uClip.y * uClip.x) / (uClip.y - uClip.x), z);
}`;

const COMMON = `
uniform vec3 uPos;
uniform vec2 uLens;
out vec4 outColor;

// The fog is one colour everywhere, so nothing in it has an edge
const vec3 FOG = vec3(0.865, 0.895, 0.908);

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
`;

export const FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
centroid in vec3 vPosition;
centroid in vec3 vNormal;
centroid in vec3 vLocal;
centroid in vec2 vLit;
flat in float vStuff;
uniform float uHeight;
uniform vec3 uCentre;
uniform vec3 uScale;
uniform int uKind;
uniform float uSeen;     // how much the air outside this room lets through
uniform float uWild;     // how foggy it is outside the building
uniform float uDusk;     // 0 day, 1 only what is lit in the cases
uniform float uOut;      // 1 out in the car park, 0 in any room
uniform float uMurk;     // 0 clear air in this room, 1 fog
uniform sampler2D uWork;
uniform sampler2D uPast;  // the picture before this one
uniform float uTurn;      // 0 still the one before, 1 this one
uniform vec3 uAspects;    // this picture, the one before, and the screen
uniform highp sampler3D uNoise;
uniform sampler2D uTop;   // the light on the tops of the stands, one above another
${COMMON}
const vec2 BAY = vec2(${f(L.BAY.x)}, ${f(L.BAY.z)});
const float CEILING = ${f(L.ROOM.h)};
const float NEAR = ${f(L.ROOM.near)};
const vec3 LIGHT = normalize(vec3(-0.62, 0.60, -0.50));

// Baked once into a small tiling volume: one read instead of eight hashes
float noise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  return textureLod(uNoise, (i + f * f * (3.0 - 2.0 * f) + 0.5) / 32.0, 0.0).r;
}
float fbm(vec3 p) { return 0.62 * noise(p) + 0.38 * noise(p * 2.3); }

float line(float d, float w, float px) {
  return clamp((w - d) / px + 0.5, 0.0, 1.0) * min(1.0, 2.0 * w / px);
}


// Fills the screen with a picture, whatever shape either of them is
vec2 cover(vec2 uv, float picture) {
  float k = picture / uAspects.z;
  return (uv - 0.5) * (k > 1.0 ? vec2(1.0 / k, 1.0) : vec2(1.0, k)) + 0.5;
}
vec3 picture(vec2 uv) {
  vec3 now = texture(uWork, cover(uv, uAspects.x), -0.6).rgb;
  if (uTurn >= 1.0) return now;
  // The next one slides in under a soft edge while the last one gives way
  float t = uTurn * uTurn * uTurn * (uTurn * (uTurn * 6.0 - 15.0) + 10.0);
  vec2 in_ = uv + vec2(0.10 * (t - 1.0), 0.0), out_ = uv + vec2(0.10 * t, 0.0);
  now = textureLod(uWork, cover(in_, uAspects.x), 0.6).rgb;
  vec3 before = textureLod(uPast, cover(out_, uAspects.y), 0.6).rgb * (1.0 - 0.35 * t);
  float edge = mix(1.22, -0.22, t);
  return mix(before, now, smoothstep(edge - 0.22, edge + 0.22, uv.x));
}

vec3 lighting(vec3 n) {
  // Bright from above and the left, never dark, no shadow with an edge
  float d = dot(n, LIGHT) * 0.5 + 0.5;
  return mix(vec3(0.36, 0.415, 0.465), vec3(0.90, 0.905, 0.905), d * d * 0.55 + d * 0.45);
}

// The one light still on in each case. The last has none.
const vec3 LIGHTS[${L.CASES}] = vec3[${L.CASES}](
  ${[...LIGHTS, [0, -9, 0]]
    .map(([x = 0, y = 0, z = 0], i) => v([x, L.PLINTH + y, L.caseZ(i) + z]))
    .join(",\n  ")}
);
vec3 lamplight(vec3 p, vec3 n) {
  int c = clamp(int(floor((p.z - ${f(L.CASE_FIRST)}) / ${f(
  L.CASE_GAP
)} + 0.5)), 0, ${L.CASES - 1});
  vec3 to = LIGHTS[c] - p;
  float d = length(to);
  return vec3(1.0, 0.965, 0.90) * (0.12 + 0.88 * max(dot(n, to / d), 0.0)) / (1.0 + d * d * 20.0);
}
vec3 own = vec3(0.0); // light that a thing gives off itself, after dark
const vec3 AMBER = vec3(1.0, 0.56, 0.22);
float late = 0.0; // 1 at the far end, where the window lets a little moon in
float open_ = 0.0; // 1 outdoors
// From day to night as the eye sees it. Mixed as plain light, white things would
// stay white almost to the end and then drop.
vec3 fade(vec3 day, vec3 dark) {
  return pow(mix(pow(day, vec3(1.0 / 2.2)), pow(dark, vec3(1.0 / 2.2)), uDusk), vec3(2.2));
}
// What is left of the room's own light
vec3 night() {
  vec3 dark = mix(vec3(0.0030, 0.0034, 0.0042), vec3(0.0060, 0.0098, 0.0200), late);
  return fade(vec3(1.0), mix(dark, vec3(0.016, 0.030, 0.066), open_));
}
// After dark each stand has one light of its own. It finds the stand and the floor
// around it, and nothing else.
float standAt(float z) {
  return ${f(L.CASE_FIRST)} + ${f(L.CASE_GAP)} * clamp(floor((z - ${f(
  L.CASE_FIRST
)}) / ${f(L.CASE_GAP)} + 0.5), 0.0, ${f(L.CASES - 1)});
}
const float AHEAD = 6.0;
// A small lamp up in the dark, turned toward something: brightest where it points,
// fainter further from it, and only as strong as the angle it arrives at.
float lampAt(vec3 p, vec3 n, vec3 from, vec3 toward, float wide) {
  vec3 l = from - p, axis = toward - from;
  float d = dot(l, l), far = dot(axis, axis);
  vec3 u = l * inversesqrt(d);
  float off = dot(-u, axis * inversesqrt(far));
  return smoothstep(wide, mix(wide, 1.0, 0.85), off) * max(dot(n, u), 0.0) * far / d;
}
// Every sign has one, above it and to one side
vec3 signLight(vec3 p, vec3 n) {
  const vec3 SLAB = vec3(${f(L.DIRECTORY.x)}, ${f(L.DIRECTORY.h)}, ${f(
  L.DIRECTORY.z
)});
  vec3 from = SLAB + vec3(-2.3, 2.4, -3.2);
  float lit = lampAt(p, n, from, SLAB + vec3(-0.15, -1.45, 0.0), 0.80);
  // What the slab keeps from the floor behind it
  if (p.z > SLAB.z + ${f(L.DIRECTORY.deep - 0.01)}) {
    vec3 at = mix(from, p, (SLAB.z - from.z) / (p.z - from.z));
    vec2 gap = vec2(abs(at.x - SLAB.x) - ${f(L.DIRECTORY.w)}, at.y - SLAB.y);
    lit *= smoothstep(-0.10, 0.10, max(gap.x, gap.y));
  }
  float i = clamp(floor((p.z + 1.0 - ${f(L.CASE_FIRST + L.LECTERN.z)}) / ${f(
  L.CASE_GAP
)} + 0.5), 0.0, ${f(L.CASES - 2)});
  float side = mod(i, 2.0) > 0.5 ? -1.0 : 1.0;
  vec3 face = vec3(${f(L.LECTERN.x)} * side, ${f(
  (L.LECTERN.lip[0] + L.LECTERN.back[0]) / 2
)}, ${f(L.CASE_FIRST + L.LECTERN.z)} + i * ${f(L.CASE_GAP)});
  lit += 0.62 * lampAt(p, n, face + vec3(0.75 * side, 1.7, -0.75), face, 0.93);
  return vec3(1.0, 0.93, 0.83) * 0.46 * lit;
}
// It is cool and perfectly even, a clean rectangle on the floor, as if one office
// panel had been left on. The only warm light in the room is under the glass.
vec3 spill(vec3 p, vec3 n) {
  vec2 q = abs(vec2(p.x, p.z - standAt(p.z))) - vec2(3.3, 2.5);
  float pool = smoothstep(0.12, -0.12, max(q.x, q.y)) * step(p.y, 1.3);
  float up = max(n.y, 0.0), front = max(-n.z, 0.0);
  // The rounded edge along the top catches the most
  float edge = uKind == ${
    KIND.plinth
  } ? smoothstep(0.2, 0.6, up) * smoothstep(1.0, 0.9, up) : 0.0;
  return signLight(p, n) + vec3(0.84, 0.92, 1.0) * pool * (0.012 + 0.030 * up + 0.040 * front + 0.14 * edge);
}
// The same for what stands on it, whose shadows are known already
vec3 shown() { return fade(vec3(1.0), vec3(0.017, 0.019, 0.024)); }
// White card: x is how much of the room reaches it, y how much of the lamp
vec3 card(vec2 lit, vec3 p) {
  vec3 day = mix(vec3(0.80, 0.91, 1.0), vec3(0.965, 0.985, 0.99), clamp(lit.x * 1.1, 0.0, 1.0));
  // However close to the lamp, it never burns out to white
  float near = 6.0 * lit.y / (1.0 + 3.0 * lit.y);
  vec3 lamp = mix(vec3(1.0, 0.94, 0.85) * 0.5 * lit.y, vec3(1.0, 0.72, 0.42) * near, uDusk);
  return (day * lit.x * 0.66 * shown() + lamp) * (0.975 + 0.05 * noise(p * 420.0));
}
vec3 standTop(vec3 p) {
  vec3 c = lighting(vec3(0.0, 1.0, 0.0)) * 0.78 * (0.985 + 0.03 * fbm(p * 0.9)) * shown();
  float k = floor((p.z - ${f(L.CASE_FIRST)}) / ${f(L.CASE_GAP)} + 0.5);
  float z = p.z - ${f(L.CASE_FIRST)} - k * ${f(L.CASE_GAP)};
  // The last case has nothing standing in it
  if (k < ${f(L.CASES - 1.5)}) {
    vec2 uv = vec2(p.x / ${f(2 * L.LIT.x)} + 0.5, (z - ${f(L.LIT.z0)}) / ${f(
  L.LIT.z1 - L.LIT.z0
)});
    vec2 in_ = min(uv, 1.0 - uv) * vec2(${f(2 * L.LIT.x)}, ${f(
  L.LIT.z1 - L.LIT.z0
)});
    uv = clamp(uv, vec2(${f(0.5 / L.LIT.w)}, ${f(0.5 / L.LIT.h)}), vec2(${f(
  1 - 0.5 / L.LIT.w
)}, ${f(1 - 0.5 / L.LIT.h)}));
    uv.y = (k + uv.y) / ${f(L.CASES - 1)};
    // The room's light on the left half, the lamps' on the right
    float day = textureLod(uTop, vec2(uv.x * 0.5, uv.y), 0.0).r, lamp = textureLod(uTop, vec2(uv.x * 0.5 + 0.5, uv.y), 0.0).r;
    c = mix(c, card(vec2(day * day, lamp * lamp) * ${f(
      L.LIT.most
    )}, p), smoothstep(0.0, 0.03, min(in_.x, in_.y)));
  }
  return c;
}

// ---- the room, lit only by its panels ----------------------------------------

float pool(vec2 p) { // under a panel
  vec2 q = p - vec2(0.0, ${f(L.BAY.first)});
  q = abs(q - BAY * floor(q / BAY + 0.5));
  float d = length(max(q - vec2(3.0, 1.0), 0.0));
  return exp(-d * d * 0.045);
}
float fromColumn(vec2 p) {
  vec2 q = vec2(abs(p.x) - 0.5 * BAY.x, p.y - ${f(L.BAY.first)} - 0.5 * BAY.y);
  q.y -= BAY.y * clamp(floor(q.y / BAY.y + 0.5), 0.0, ${f(L.COLUMNS - 1)});
  return length(max(abs(q) - ${f(L.COLUMN)}, 0.0));
}
const vec3 cool = vec3(0.46, 0.525, 0.555), warm = vec3(0.86, 0.885, 0.89);
const vec3 BEYOND = vec3(1.0, 1.0, 0.99);
const vec3 WALL = vec3(0.56, 0.61, 0.635);

// Everything is lit from the side, through openings onto nothing
float alongBay(float z) {
  float q = z - ${f(L.BAY.first)};
  return abs(q - BAY.y * clamp(floor(q / BAY.y + 0.5), 0.0, ${f(
    L.BAY.count - 1
  )}));
}
float spill(vec2 p) { // on the floor
  float d = ${f(L.ROOM.w)} - abs(p.x), z = alongBay(p.y);
  float near = smoothstep(${f(L.OPENING.half)} + 0.4 + d * 0.62, ${f(
  L.OPENING.half
)} - 0.3 - d * 0.16, z) * exp(-d * 0.055);
  float e = ${f(L.ROOM.far)} - p.y;
  float end = smoothstep(${f(L.LAST_OPENING.half)} + 0.5 + e * 0.35, ${f(
  L.LAST_OPENING.half
)} - 1.0 - e * 0.05, abs(p.x)) * exp(-e * 0.03);
  return max(near, end);
}
// One of the panels has gone out
float lit(vec2 p) {
  vec2 cell = floor((p - vec2(0.0, ${f(L.BAY.first)})) / BAY + 0.5);
  return cell == vec2(1.0, 4.0) ? 0.42 : 1.0;
}

float fromBox(vec2 p, vec2 h) { return length(max(abs(p) - h, 0.0)); }
float fromCases(vec2 p) {
  float c = clamp(floor((p.y - ${f(L.CASE_FIRST)}) / ${f(
  L.CASE_GAP
)} + 0.5), 0.0, ${f(L.CASES - 1)});
  return fromBox(p - vec2(0.0, ${f(L.CASE_FIRST)} + c * ${f(
  L.CASE_GAP
)}), vec2(1.28, 0.64));
}

// What a satin floor gives back. Worked out rather than drawn again: the
// panels, the walls, and the fronts of the next few columns and stands.
vec3 mirrored(vec3 p, vec3 r) {
  float s = CEILING / r.y;
  float on = lit(p.xz + r.xz * s);
  vec2 q = p.xz + r.xz * s - vec2(0.0, ${f(L.BAY.first)});
  q = abs(q - BAY * floor(q / BAY + 0.5)) - vec2(3.6, 1.5);
  float blur = 0.12 + s * 0.012;
  vec3 c = mix(cool, vec3(1.1) * on, smoothstep(blur, -blur, max(q.x, q.y)));

  float ahead = r.z > 0.0 ? 1.0 : -1.0;
  float rz = max(abs(r.z), 1e-3);
  float side = (${f(L.ROOM.w)} - p.x * sign(r.x)) / max(abs(r.x), 1e-3);
  float end = (ahead > 0.0 ? ${f(L.ROOM.far)} - p.z : p.z - NEAR) / rz;
  // The openings, as long soft streaks
  float z0 = alongBay(p.z + r.z * side), y0 = r.y * side, b0 = 0.10 + side * 0.022;
  float open = smoothstep(b0, -b0, z0 - ${f(
    L.OPENING.half
  )}) * smoothstep(b0, -b0, y0 - ${f(L.OPENING.h)});
  c = mix(c, mix(WALL, vec3(1.15), open), smoothstep(-0.04, 0.04, 1.0 - side / s));
  float x1 = abs(p.x + r.x * end), y1 = r.y * end, b1 = 0.10 + end * 0.018;
  open = smoothstep(b1, -b1, x1 - ${f(
    L.LAST_OPENING.half
  )}) * smoothstep(b1, -b1, y1 - ${f(L.LAST_OPENING.h)});
  c = mix(c, ahead > 0.0 ? mix(WALL * 0.95, vec3(1.2), open) : FOG, smoothstep(-0.04, 0.04, 1.0 - end / min(s, side)));

  // The model, in front of the last opening
  float m = (${f(L.MODEL.z)} - p.z) / rz;
  if (ahead > 0.0 && m > 0.0) {
    float b = 0.05 + m * 0.02;
    c = mix(c, vec3(0.60, 0.64, 0.66), smoothstep(b, -b, abs(p.x + r.x * m) - ${f(
      L.BUILDING.w * L.MODEL.scale
    )})
      * smoothstep(b, -b, r.y * m - ${f(
        L.MODEL.y + L.BUILDING.storey * L.BUILDING.floors * L.MODEL.scale
      )}));
  }

  float left = 1.0;
  vec3 sum = vec3(0.0);
  for (int k = 0; k < 3; k++) {
    // A stand, then a column, every 22 m, 11 m apart
    float z = ${f(L.CASE_FIRST)} + ${f(L.CASE_GAP)}
      * (floor((p.z - ${f(L.CASE_FIRST)}) / ${f(
  L.CASE_GAP
)}) + (ahead > 0.0 ? 1.0 : 0.0) + ahead * float(k));
    float d = (abs(z - p.z) - 0.64) / rz;
    if (d > 0.0 && z > 47.0 && z < ${f(
      L.CASE_FIRST + L.CASE_GAP * (L.CASES - 1) + 1
    )}) {
      float b = 0.03 + d * 0.02;
      float hit = left * smoothstep(b, -b, abs(p.x + r.x * d) - 1.28) * smoothstep(b, -b, r.y * d - ${f(
        L.PLINTH
      )});
      sum += hit * vec3(0.60, 0.63, 0.65); left -= hit;
    }
    float g = ${f(L.BAY.first + L.BAY.z / 2)};
    z = g + BAY.y * (floor((p.z - g) / BAY.y) + (ahead > 0.0 ? 1.0 : 0.0) + ahead * float(k));
    d = (abs(z - p.z) - ${f(L.COLUMN)}) / rz;
    if (d > 0.0 && d < s && z > g - 1.0 && z < g + BAY.y * ${f(
      L.COLUMNS - 1
    )} + 1.0) {
      float b = 0.05 + d * 0.02;
      float hit = left * smoothstep(b, -b, abs(abs(p.x + r.x * d) - 0.5 * BAY.x) - ${f(
        L.COLUMN
      )});
      sum += hit * vec3(0.46, 0.515, 0.54); left -= hit;
    }
  }
  return sum + c * left;
}

vec3 ground(vec3 p, vec3 rd) {
  float near = fromColumn(p.xz);
  float stand = fromBox(p.xz - vec2(0.0, ${f(
    L.MODEL.z + ((L.LOT.back - L.ROOM.near - L.LOT.deep) / 2) * L.MODEL.scale
  )}), vec2(${f((L.BUILDING.w + L.LOT.side) * L.MODEL.scale + 0.1)}, ${f(
  ((L.LOT.back - L.ROOM.near + L.LOT.deep) / 2) * L.MODEL.scale + 0.1
)}));
  float slab = fromBox(p.xz - vec2(${f(L.DIRECTORY.x)}, ${f(
  L.DIRECTORY.z
)}), vec2(${f(L.DIRECTORY.w)}, ${f(L.DIRECTORY.deep)}));
  float side = min(${f(L.ROOM.w)} - abs(p.x), ${f(L.ROOM.far)} - p.z);
  vec3 c = mix(vec3(0.43, 0.475, 0.50), vec3(0.93, 0.94, 0.935), clamp(spill(p.xz) + 0.14 * pool(p.xz), 0.0, 1.0));
  float k = 0.10 + 0.62 * pow(1.0 - clamp(-rd.y, 0.0, 1.0), 3.0);
  c = mix(c, mirrored(p, vec3(rd.x, max(-rd.y, 1e-3), rd.z)), k);
  return c * (1.0 - 0.30 * exp(-near * 1.3)) * (1.0 - 0.34 * exp(-fromCases(p.xz) * 2.2))
    * (1.0 - 0.32 * exp(-stand * 1.5)) * (1.0 - 0.38 * exp(-slab * 2.0)) * (1.0 - 0.18 * exp(-side * 0.6));
}

vec3 room(vec3 p, vec3 n) {
  float side = ${f(L.ROOM.w)} - abs(p.x);
  if (n.y < -0.5) {
    if (p.y > CEILING + 0.05) return vec3(1.0, 1.0, 0.99) * lit(p.xz);
    vec2 tile = abs(fract((p.xz - vec2(0.0, ${f(
      L.BAY.first
    )})) / vec2(3.5, 2.75) + 0.5) - 0.5) * vec2(3.5, 2.75);
    float seam = 1.0 - 0.13 * smoothstep(0.03, 0.0, min(1.75 - tile.x, 1.375 - tile.y))
      * exp(-length(p - uPos) / 34.0);
    return mix(cool * 0.94, cool * 1.17, pool(p.xz) * 0.75) * seam
      * (1.0 - 0.28 * exp(-fromColumn(p.xz) * 0.65)) * (1.0 - 0.25 * exp(-side * 0.45));
  }
  if (p.y > CEILING) return vec3(0.95, 0.98, 0.97); // the rim of a panel
  float h = p.y / CEILING;
  float glow = 0.35 * pool(p.xz + n.xz * 5.0) + 0.9 * spill(p.xz + n.xz * 1.5) * (1.0 - 0.6 * h);
  float turn = abs(n.z) > abs(n.x) ? 0.88 : (n.x * p.x > 0.0 ? 1.28 : 1.0);
  return mix(cool, warm, 0.18 + 0.42 * glow * (1.0 - 0.5 * h)) * turn
    * mix(1.0, 0.82, smoothstep(0.74, 1.0, h)) * (0.985 + 0.05 * fbm(p * vec3(0.6, 0.3, 0.6)));
}

// ---- outside -----------------------------------------------------------------

// The model of the building is card as well, under another sky
vec3 paper(vec2 lit, vec3 p) {
  vec3 day = mix(vec3(0.76, 0.89, 1.0), vec3(0.965, 0.985, 0.99), clamp(lit.x * 1.1, 0.0, 1.0));
  vec3 moon = fade(vec3(1.0), vec3(0.028, 0.056, 0.128));
  vec3 lamp = mix(vec3(1.0, 0.94, 0.85) * 0.35, vec3(1.0, 0.66, 0.36) * 1.35, uDusk);
  return (day * lit.x * 0.70 * moon + lamp * lit.y) * (0.97 + 0.06 * noise(p * 7.0));
}
// Snow, over the lines of a car park
vec3 snow(vec3 p, float into, float px) {
  const vec2 LOW = vec2(${f(-L.BUILDING.w - L.LOT.side)}, ${f(
  L.ROOM.near - L.LOT.deep
)}), HIGH = vec2(${f(L.BUILDING.w + L.LOT.side)}, ${f(L.LOT.back)});
  vec2 uv = clamp((p.xz - LOW) / (HIGH - LOW), ${f(0.6 / L.LOT_LIT.w)}, ${f(
  1 - 0.6 / L.LOT_LIT.w
)});
  float day = textureLod(uTop, vec2(uv.x * 0.5, uv.y), 0.0).r, lamp = textureLod(uTop, vec2(uv.x * 0.5 + 0.5, uv.y), 0.0).r;
  vec3 c = paper(vec2(day * day, lamp * lamp) * ${f(L.LIT.most)}, p) * 0.84;
  float deep = px / max(into, 0.03); // how much ground a pixel covers, front to back
  float x = abs(p.x) - ${f(L.STALL.first - L.STALL.wide / 2)};
  float stall = (0.5 - abs(fract(x / ${f(L.STALL.wide)}) - 0.5)) * ${f(
  L.STALL.wide
)};
  float row = 99.0;
  ${L.ROWS.filter((_, i) => i % 2 === 0)
    .map(
      (z, i) =>
        `row = min(row, abs(p.z - ${f(
          (z + (L.ROWS[i * 2 + 1] as number)) / 2
        )}));`
    )
    .join("\n  ")}
  float lines = max(line(stall, 0.07, px) * step(row, 5.4), line(row, 0.07, deep));
  lines *= step(-0.1, x) * step(x, ${f(
    L.STALL.wide * L.STALL.many + 0.1
  )}) * smoothstep(0.35, 0.6, fbm(vec3(p.x, 0.0, p.z) * 0.35));
  c *= 1.0 - 0.20 * lines * (1.0 - smoothstep(0.1, 0.5, px));
  // Swept as far as the door, and then snowed on again
  c *= 1.0 - 0.055 * smoothstep(0.15, -0.15, abs(p.x) - 3.4) * step(p.z, ${f(
    L.BUILDING.front
  )});
  // It drove in from the street, and pressed the snow down
  float path = mix(6.6, ${f(L.CAR.x)}, smoothstep(-74.0, -42.0, p.z));
  float rut = abs(abs(p.x - path) - 0.72);
  float here = step(p.z, ${f(L.CAR.z + 1)});
  c *= 1.0 - here * 0.17 * smoothstep(0.17 + px, 0.10 - px, rut) * min(1.0, 0.3 / px);
  c *= 1.0 + here * 0.05 * smoothstep(0.12 + px, 0.0, abs(rut - 0.24)) * min(1.0, 0.2 / px);
  // One person has walked from it to the door
  vec2 from = vec2(${f(L.CAR.x - 1.25)}, ${f(
  L.CAR.z + 0.4
)}), turn = vec2(1.8, -18.4), to = vec2(0.6, 11.0);
  vec2 q = p.z < turn.y ? p.xz - from : p.xz - turn, way = p.z < turn.y ? turn - from : to - turn;
  float long_ = length(way);
  way /= long_;
  float gone = dot(q, way), off = dot(q, vec2(-way.y, way.x));
  float k = floor(gone / 0.75);
  vec2 print = vec2((gone - (k + 0.5) * 0.75) * 0.75, off - (mod(k, 2.0) - 0.5) * 0.34);
  c *= 1.0 - 0.30 * clamp((0.115 - length(print)) / max(px, 0.03) + 0.5, 0.0, 1.0) * step(0.0, gone) * step(gone, long_) * min(1.0, 0.16 / px);
  return c;
}

// ---- the signs ---------------------------------------------------------------

vec3 whiteCard(vec3 p, vec3 n) {
  vec3 c = lighting(n) * 1.06 * (1.0 - 0.20 * exp(-p.y * 3.0));
  if (p.y < 0.034) c *= 0.45; // the shadow it stands in
  return n.z < -0.3 && n.y < -0.05 ? c * 0.94 : c;
}
// The same card with words on it
vec3 printed(vec3 p, vec3 n, vec2 uv) {
  return mix(vec3(0.011, 0.015, 0.019), whiteCard(p, n), texture(uWork, uv, -0.6).r);
}

// ---- one point on something --------------------------------------------------

void main() {
  vec3 p = vPosition, n = normalize(vNormal);
  vec3 to = p - uPos;
  float t = length(to);
  vec3 rd = to / t;
  float px = t / (uHeight * uLens.x);

  // From outside, the air of this room begins at its front
  float air = p.z > NEAR + 0.01 ? t - max(NEAR - uPos.z, 0.0) / max(rd.z, 1e-3) : 0.0;
  float clear = exp(-pow(max(air, 0.0) * mix(${L.AIR.clear.toFixed(
    7
  )}, ${L.AIR.fog.toFixed(7)}, uMurk), 1.3)) * uSeen;

  float outside = uSeen * exp(-pow(t / 190.0 * uWild, 1.3));

  late = uKind == ${KIND.building} ? 1.0 : smoothstep(${f(
  L.caseZ(L.CASES - 1) + 6
)}, ${f(L.MODEL.z - 15)}, p.z);

  open_ = uKind == ${KIND.building} ? 1.0 : 0.0;

  vec3 col;
  if (uKind == ${KIND.plate}) {
    // Lit evenly, so the work looks the way it was made
    vec2 uv = vLocal.xy * vec2(0.5, -0.5) + 0.5;
    col = vLocal.z < -0.99 ? picture(uv) : vec3(0.20, 0.22, 0.24);
    col *= mix(1.0, 0.80, uDusk); // eyes used to the dark need less
  } else if (uKind == ${KIND.glass} || uKind == ${KIND.vitrine}) {
    bool large = uKind == ${KIND.vitrine};
    vec3 middle = large ? ${v(L.VITRINE.at)} : vec3(0.0, ${f(
  L.PLINTH + L.GLASS.y
)}, uCentre.z);
    vec3 extent = large ? ${v(L.VITRINE.half)} : ${v([
  L.GLASS.x,
  L.GLASS.y,
  L.GLASS.z,
])};
    vec3 gap = extent - abs(p - middle) + abs(n) * 9.0;
    float edge = min(gap.x, min(gap.y, gap.z));
    float alpha = 0.012 + 0.9 * pow(1.0 - abs(dot(rd, n)), 5.0);
    col = pow(FOG, vec3(1.0 / 2.2)) * alpha;
    float outer = line(edge, 0.010, px), bright = line(abs(edge - 0.016), 0.004, px);
    vec3 rim = mix(vec3(0.50, 0.62, 0.62), vec3(0.72, 0.82, 0.82), 0.5 + 0.5 * n.x);
    col = mix(col, rim, outer * 0.85) + bright * 0.35;
    alpha = mix(alpha, 1.0, outer * 0.85);
    col *= mix(vec3(1.0), mix(vec3(0.32), vec3(0.20, 0.27, 0.38), late), uDusk);
    outColor = vec4(min(col, 1.0) * clear, alpha * clear);
    return;
  } else if (uKind == ${KIND.building}) {
    clear = outside;
    if (vStuff > ${f(
      (STUFF.glow + STUFF.ground) / 2
    )}) col = snow(p, abs(rd.y), px);
    else if (vStuff > ${f(
      (STUFF.plaster + 0.7 * STUFF.glow) / 2
    )}) col = mix(vec3(0.97), vec3(1.0, 0.76, 0.46), uDusk);
    else col = paper(clamp(vLit, 0.0, ${f(L.LIT.most)}), p) * (vStuff < ${f(
  (STUFF.ink + 0.7 * STUFF.plaster) / 2
)} ? vec3(0.36, 0.385, 0.40) : vec3(1.0));
  } else if (uKind == ${KIND.frame}) {
    clear = outside;
    col = lighting(n) * vec3(0.115, 0.128, 0.138);
    own = AMBER * 0.035;
  } else if (uKind == ${KIND.pane}) {
    // Hardly there: you see the edges of it, and the sky when you stand aside
    float alpha = 0.035 + 0.55 * pow(1.0 - abs(dot(rd, n)), 4.0) + 0.05 * smoothstep(0.5, 3.6, p.y);
    float edge = min(abs(abs(vLocal.x) - ${f(
      L.DOOR.hinge
    )}), uScale.x < 0.0 || uCentre.x != 0.0 ? abs(vLocal.x) : 9.0);
    alpha = mix(alpha, 0.55, line(edge, 0.016, px)) * outside;
    outColor = vec4(mix(vec3(0.86, 0.91, 0.91), vec3(0.40, 0.33, 0.27), uDusk) * alpha, alpha);
    return;
  } else if (uKind == ${KIND.light}) {
    // The sky, and after dark a moon somewhere. All the way there it is a little
    // brighter than the wall around it
    col = fade(BEYOND, vec3(0.003) + vec3(0.012, 0.031, 0.078) * late);
    // Light comes through haze better than walls do, but not through weather: on
    // the way down to the car park it has to be gone before the hall is
    clear = max(clear, uSeen * 0.8 * exp(-pow(max(uMurk - 1.0, 0.0) / 60.0, 1.5)));
  } else if (uKind == ${KIND.plinth}) {
    if (n.y > 0.9) col = standTop(p);
    else col = lighting(n) * 1.07 * (0.985 + 0.03 * fbm(p * 0.9)) * (1.0 - 0.22 * exp(-p.y * 5.0));
  } else if (uKind == ${KIND.terminal}) {
    vec3 q = vLocal;
    col = lighting(n) * 1.06;
    col *= 1.0 - 0.30 * smoothstep(0.35, -0.05, q.y - ${f(L.PLINTH)});
    if (q.y < 1.4) col += 0.16 * lamplight(p, n);
    vec2 in2 = abs(q.xy - vec2(0.0, ${f(L.SCREEN.y)})) - vec2(${f(
  L.SCREEN.x
)}, ${f(L.SCREEN.h)});
    // The glass of a screen that is off
    if (q.z > 0.01 && q.z < 0.03 && n.z < -0.9 && max(in2.x, in2.y) < 0.0) col = vec3(0.035, 0.045, 0.05);
    else if (q.z > -0.099 && q.z < -0.044 && max(in2.x, in2.y) < 0.036) col *= mix(0.72, 0.98, smoothstep(-0.044, -0.10, q.z)); // down in the lip
    else if (q.z > 0.071 && q.z < 0.083 && q.y > ${f(
      L.PLINTH + 0.05
    )}) col *= 0.62; // the seam
    else if (n.z < -0.9 && q.z < -0.09) {
      // On the chin: a slot for a disk, and a light that says it is on
      vec2 chin = q.xy - vec2(0.0, ${f(L.SCREEN.y - L.SCREEN.h - 0.106)});
      col *= 1.0 - 0.62 * line(max(abs(chin.x - 0.705) - 0.075, abs(chin.y)), 0.0045, px);
      col = mix(col, vec3(0.42, 0.78, 0.74), line(length(chin + vec2(0.775, 0.0)), 0.008, px));
    }
  } else if (uKind == ${KIND.scene}) {
    float stuff = vStuff;
    if (stuff > ${f((STUFF.glow + STUFF.ground) / 2)}) col = standTop(p);
    // Lit from behind, like paper
    else if (stuff > ${f(
      (STUFF.plaster + 0.7 * STUFF.glow) / 2
    )}) col = fade(vec3(1.0, 0.975, 0.92), vec3(0.92, 0.70, 0.42)) * (0.93 + 0.12 * abs(dot(n, rd)));
    else col = card(clamp(vLit, 0.0, ${f(L.LIT.most)}), p) * (stuff < ${f(
  (STUFF.ink + 0.7 * STUFF.plaster) / 2
)} ? vec3(0.56, 0.575, 0.59) : vec3(1.0));
  } else if (uKind == ${KIND.sign}) {
    col = whiteCard(p, n);
  } else if (uKind == ${KIND.directory}) {
    vec2 uv = vec2(vLocal.x - ${f(
      L.DIRECTORY.x - L.DIRECTORY.w + L.DIRECTORY.edge
    )}, ${f(L.DIRECTORY.h - L.DIRECTORY.edge)} - vLocal.y)
      / vec2(${f(2 * (L.DIRECTORY.w - L.DIRECTORY.edge))}, ${f(
  L.DIRECTORY.h - 2 * L.DIRECTORY.edge - 0.12
)});
    col = printed(p, n, uv);
  } else if (uKind == ${KIND.words}) {
    vec2 uv = vec2(vLocal.x / ${f(L.SIGN.w)}, (${f(
  (L.LECTERN.lip[0] + L.LECTERN.back[0]) / 2
)} - vLocal.y) / ${f(
  (L.SIGN.h * (L.LECTERN.back[0] - L.LECTERN.lip[0])) /
    Math.hypot(
      L.LECTERN.back[0] - L.LECTERN.lip[0],
      L.LECTERN.back[1] - L.LECTERN.lip[1]
    )
)}) * 0.5 + 0.5;
    col = printed(p, n, uv);
  } else if (uKind == ${KIND.stand}) {
    col = lighting(n) * 1.05;
    col *= 1.0 - 0.22 * exp(-p.y * 3.0);
  } else if (uKind == ${KIND.shell} && (p.z < NEAR + 0.01 || p.z > ${f(
  L.ROOM.far + L.ROOM.wall - 0.01
)} || abs(p.x) > ${f(L.ROOM.w + L.ROOM.wall - 0.01)}
      || p.y > ${f(L.ROOM.h + 0.31)} || p.y < -0.01)) {
    // The outside, which is only ever seen when the room is a model
    col = lighting(n) * (p.z < NEAR + 0.01 ? 1.18 : 0.98);
  } else if (uKind == ${KIND.shell} && n.y > 0.5) {
    col = ground(p, rd);
  } else {
    col = room(p, n);
    if (uKind == ${KIND.shell}) {
      col = mix(WALL, col, 0.45);
      // Panels, floor to ceiling
      vec2 joint = vec2(abs(n.x) > 0.5 ? p.z - 4.0 : p.x, p.y) / vec2(5.5, 4.7);
      joint = (0.5 - abs(fract(joint) - 0.5)) * vec2(5.5, 4.7);
      col *= 1.0 - 0.15 * line(min(joint.x, joint.y), 0.03, px);
      // The thickness of the wall catches the light
      float deep = max(abs(p.x) - ${f(L.ROOM.w)}, p.z - ${f(L.ROOM.far)});
      col = mix(col, BEYOND, 0.86 * smoothstep(-0.02, 0.5, deep));
    }
    if (uKind != ${KIND.ceiling}) {
      // Meeting the floor
      col *= 1.0 - 0.16 * exp(-p.y * 0.9);
      if (uKind == ${KIND.shell}) col *= 1.0 - 0.30 * line(p.y, 0.14, px);
    }
  }
  // Models are lit already, pictures light themselves, and words must be read
  if (uKind != ${KIND.light} && uKind != ${KIND.plate} && uKind != ${
  KIND.scene
} && uKind != ${KIND.building} && !(uKind == ${KIND.plinth} && n.y > 0.9)) {
    bool inside = open_ < 0.5 && p.z > NEAR - 0.01;
    // The lobby shines a little way in, and then there is nothing
    if (inside) own += col * vec3(1.0, 0.66, 0.36) * 0.09 * exp(-(p.z - NEAR) / 5.0);
    if (uKind == ${
      KIND.ceiling
    } && n.y < -0.5) own += vec3(1.0, 0.90, 0.74) * line(length(vec2(p.x, p.z - standAt(p.z + AHEAD) + AHEAD)), 0.2, px);
    col = col * (night() + (inside && uKind != ${
      KIND.terminal
    } ? spill(p, n) * uDusk : vec3(0.0))) + own * pow(uDusk, 2.2);
    if (uKind == ${
      KIND.terminal
    }) col += uDusk * 0.45 * vec3(1.0, 0.86, 0.68) * lamplight(p, n);
  }
  col = pow(clamp(mix(mix(FOG * night(), vec3(0.010, 0.021, 0.050), uOut * uDusk), col, clear), 0.0, 1.0), vec3(1.0 / 2.2));
  // White on white bands badly without a little noise. What people came to look
  // at is marked in the alpha, so that the haze leaves it alone.
  bool work = uKind == ${KIND.plate};
  // What stands in the cases is half way: never out of focus.
  bool model = uKind == ${KIND.scene} || uKind == ${
  KIND.terminal
} || uKind == ${KIND.plinth} || uKind == ${KIND.sign}
    || uKind == ${KIND.words} || uKind == ${KIND.directory};
  outColor = vec4(col + (hash(gl_FragCoord.xy) - 0.5) / 255.0, work ? 0.0 : model ? 0.5 : 1.0);
}`;

export const SKY_VERTEX = `#version 300 es
out vec2 vUv;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  vUv = p - 0.5;
  gl_Position = vec4(p * 2.0 - 1.0, 1.0, 1.0);
}`;

// A diffusion filter over a sharp picture: light things bleed a little into
// their surroundings, and only a band of the picture is in focus, which is
// what makes a large thing look like a small one
export const MIST = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uImage;
uniform vec2 uSize;
uniform float uTilt;     // how much this looks like a model
uniform float uFocus;    // the height that stays sharp
out vec4 outColor;
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
vec3 blurred(vec2 uv, float lod) {
  vec2 o = exp2(lod) / vec2(textureSize(uImage, 0));
  vec3 c = textureLod(uImage, uv, lod).rgb * 4.0;
  for (float x = -1.0; x < 2.0; x += 2.0) {
    c += textureLod(uImage, uv + o * vec2(x, 0.0), lod).rgb * 2.0;
    c += textureLod(uImage, uv + o * vec2(0.0, x), lod).rgb * 2.0;
    c += textureLod(uImage, uv + o * vec2(x, x), lod).rgb;
    c += textureLod(uImage, uv + o * vec2(x, -x), lod).rgb;
  }
  return c / 16.0;
}
void main() {
  vec2 uv = gl_FragCoord.xy / uSize;
  vec2 c = (uv - 0.5) * vec2(min(uSize.x / uSize.y, 1.6), 1.0);
  vec4 here = textureLod(uImage, uv, 0.0);
  vec3 sharp = here.rgb;
  float work = 1.0 - here.a;
  float still = clamp(work * 2.2, 0.0, 1.0);
  if (work > 0.75) {
    // Pictures and words are kept crisp instead
    vec2 o = 1.0 / uSize;
    vec3 a = textureLod(uImage, uv + vec2(o.x, 0.0), 0.0).rgb, b = textureLod(uImage, uv - vec2(o.x, 0.0), 0.0).rgb;
    vec3 d = textureLod(uImage, uv + vec2(0.0, o.y), 0.0).rgb, e = textureLod(uImage, uv - vec2(0.0, o.y), 0.0).rgb;
    vec3 low = min(sharp, min(min(a, b), min(d, e))), high = max(sharp, max(max(a, b), max(d, e)));
    sharp = clamp(sharp + (sharp - (a + b + d + e) * 0.25) * 0.6, low, high);
  }
  float edge = smoothstep(0.5, 0.95, length(c)) * 0.6;
  float band = smoothstep(0.17, 0.52, abs(uv.y - uFocus));
  float lost = max(edge, band * uTilt) * (1.0 - still);
  float unit = log2(uSize.y / 900.0);
  if (lost > 0.01) sharp = mix(sharp, blurred(uv, max(unit + 0.4 + 1.9 * lost, 0.0)), min(lost * 2.5, 1.0));
  vec3 glow = blurred(uv, 4.3 + unit);
  vec3 col = mix(sharp, max(sharp, glow), 0.18 * (1.0 - still * 0.7) * (1.0 - work));
  col = mix(col, glow, 0.03 * (1.0 - work));
  outColor = vec4(col + (hash(gl_FragCoord.xy) - 0.5) / 255.0, 1.0);
}`;
