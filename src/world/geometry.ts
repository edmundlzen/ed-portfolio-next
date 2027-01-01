import {
  DIRECTORY,
  DISPLAYS,
  BAY,
  BUILDING,
  CASES,
  COLUMN,
  COLUMNS,
  DOOR,
  DOORWAY,
  FLOOR,
  GLASS,
  LAST_OPENING,
  LECTERN,
  LOT,
  MODEL,
  OPENING,
  PLINTH,
  ROOM,
  SCREEN,
  SIGN,
  THRESHOLD,
  VITRINE,
  caseZ,
  signSide,
} from "./layout";
import { Mesh, type V3 } from "./mesh";

export function plinths() {
  const mesh = new Mesh();
  for (let i = 0; i < CASES; i++) {
    const z = caseZ(i);
    mesh.box([-1.28, FLOOR, z - 0.64], [1.28, PLINTH, z + 0.64], 0.018);
  }
  return mesh;
}

// Walls, roof and floor, with nothing at the near end
export function shell() {
  const { w, h, near, far, wall } = ROOM;
  const [low, high] = [FLOOR - wall, h + wall + 0.3];
  const mesh = new Mesh()
    .box([-w - wall, low, near], [w + wall, FLOOR, far + wall])
    .box([-w, h + 0.3, near], [w, high, far]);
  for (const k of [-1, 1]) {
    const side = (z0: number, z1: number, y0: number) =>
      mesh.box(
        [k > 0 ? w : -w - wall, y0, z0],
        [k > 0 ? w + wall : -w, high, z1]
      );
    let from = near;
    for (let i = 0; i < BAY.count; i++) {
      const z = BAY.first + BAY.z * i;
      side(from, z - OPENING.half, FLOOR);
      side(z - OPENING.half, z + OPENING.half, OPENING.h);
      from = z + OPENING.half;
    }
    side(from, far + wall, FLOOR);
    const { half } = LAST_OPENING;
    mesh.box(
      [k > 0 ? half : -w, FLOOR, far],
      [k > 0 ? w : -half, high, far + wall]
    );
  }
  const { half, h: top } = LAST_OPENING;
  return mesh.box([-half, top, far], [half, high, far + wall]);
}

// As high as the ceiling of the way in, or there is a slot to look through
const HEAD = BUILDING.storey - 0.34;
// Where the room is seen from outside: nothing but a hole in the front
export const doorway = () => {
  const { half } = DOORWAY;
  const z = THRESHOLD;
  return new Mesh().quad(
    [-half - 0.08, 0, z],
    [half + 0.08, 0, z],
    [half + 0.08, HEAD, z],
    [-half - 0.08, HEAD, z],
    [0, 0, -1]
  );
};

// The wall the door is in, for somebody in the room who turns round
export function front() {
  const { w, h, near, wall } = ROOM;
  const half = DOORWAY.half + 0.08;
  const [z0, z1] = [THRESHOLD - 0.6, near + 0.05];
  const top = h + 0.5;
  return new Mesh()
    .box([-w, FLOOR, z0], [-half, top, z1])
    .box([half, FLOOR, z0], [w, top, z1])
    .box([-half, DOORWAY.h + 0.03, z0], [half, top, z1])
    .box([-half, FLOOR - wall, z0], [half, FLOOR, near]);
}

// One of the two doors, from its hinge at 0 to where they meet. It is a sheet of
// glass: all the metal there is holds it top and bottom, or is to hold on to.
const RAIL = 0.09;
export function leaf() {
  const { hinge, h } = DOOR;
  const mesh = new Mesh()
    .box([0.01, 0.015, -0.022], [hinge - 0.01, RAIL, 0.022])
    .box([0.01, h - RAIL, -0.022], [hinge - 0.01, h, 0.022]);
  const x = hinge - 0.15;
  for (const side of [-1, 1]) {
    const z = side * 0.085;
    mesh.box([x - 0.019, 0.62, z - 0.019], [x + 0.019, 2.62, z + 0.019], 0.012);
    for (const y of [0.92, 2.32])
      mesh.box(
        [x - 0.01, y - 0.01, Math.min(z, 0)],
        [x + 0.01, y + 0.01, Math.max(z, 0)]
      );
  }
  return mesh;
}
export const leafGlass = () =>
  new Mesh().quad(
    [0.01, RAIL, 0],
    [DOOR.hinge - 0.01, RAIL, 0],
    [DOOR.hinge - 0.01, DOOR.h - RAIL, 0],
    [0.01, DOOR.h - RAIL, 0],
    [0, 0, -1]
  );
// What stays where it is: a channel in the floor, one overhead, and the glass
export function doorFrame() {
  const { half } = DOORWAY;
  return new Mesh()
    .box([-half - 0.08, DOOR.h + 0.015, -0.04], [half + 0.08, HEAD, 0.04])
    .box([-half, 0, -0.03], [-DOOR.hinge, 0.05, 0.03])
    .box([DOOR.hinge, 0, -0.03], [half, 0.05, 0.03]);
}
export function doorGlass() {
  const mesh = new Mesh();
  const { half } = DOORWAY;
  for (const [x0, x1] of [
    [-half, -DOOR.hinge],
    [DOOR.hinge, half],
  ] as const)
    mesh.quad(
      [x0, 0.05, 0],
      [x1, 0.05, 0],
      [x1, DOOR.h + 0.015, 0],
      [x0, DOOR.h + 0.015, 0],
      [0, 0, -1]
    );
  return mesh;
}

// What is behind the openings
export function light() {
  const { w, near, far, wall } = ROOM;
  const at = wall - 0.05;
  const mesh = new Mesh();
  for (const k of [-1, 1]) {
    const x = k * (w + at);
    mesh.quad(
      [x, FLOOR, near + 1],
      [x, FLOOR, far],
      [x, OPENING.h + 0.5, far],
      [x, OPENING.h + 0.5, near + 1],
      [-k, 0, 0]
    );
  }
  const { half, h } = LAST_OPENING;
  return mesh.quad(
    [-half - 0.5, FLOOR, far + at],
    [half + 0.5, FLOOR, far + at],
    [half + 0.5, h + 0.5, far + at],
    [-half - 0.5, h + 0.5, far + at],
    [0, 0, -1]
  );
}

export const column = () =>
  new Mesh().box([-COLUMN, FLOOR, -COLUMN], [COLUMN, ROOM.h, COLUMN], 0.05);

export const columnPlaces = () =>
  Array.from({ length: COLUMNS * 2 }, (_, i) => [
    (i % 2 ? 0.5 : -0.5) * BAY.x,
    0,
    BAY.first + BAY.z * ((i >> 1) + 0.5),
  ]).flat();

// One bay of ceiling, with a light panel set just above it
export function ceiling() {
  const mesh = new Mesh();
  const [cx, cz] = [BAY.x / 2, BAY.z / 2];
  const [w, d] = [3.6, 1.5];
  const y = ROOM.h;
  const top = y + 0.28;
  const down: V3 = [0, -1, 0];
  mesh.quad([-cx, y, -cz], [cx, y, -cz], [cx, y, -d], [-cx, y, -d], down);
  mesh.quad([-cx, y, d], [cx, y, d], [cx, y, cz], [-cx, y, cz], down);
  mesh.quad([-cx, y, -d], [-w, y, -d], [-w, y, d], [-cx, y, d], down);
  mesh.quad([w, y, -d], [cx, y, -d], [cx, y, d], [w, y, d], down);
  mesh.quad([-w, top, -d], [w, top, -d], [w, top, d], [-w, top, d], down);
  for (const k of [-1, 1]) {
    mesh.quad(
      [w * k, y, -d],
      [w * k, y, d],
      [w * k, top, d],
      [w * k, top, -d],
      [-k, 0, 0]
    );
    mesh.quad(
      [-w, y, d * k],
      [w, y, d * k],
      [w, top, d * k],
      [-w, top, d * k],
      [0, 0, -k]
    );
  }
  return mesh;
}

export const ceilingPlaces = () =>
  Array.from({ length: BAY.count * 3 }, (_, i) => [
    ((i % 3) - 1) * BAY.x,
    0,
    BAY.first + BAY.z * Math.floor(i / 3),
  ]).flat();

// What the model stands on
export function stand() {
  const x = (BUILDING.w + LOT.side) * MODEL.scale + 0.1;
  const length = (LOT.back - ROOM.near) * MODEL.scale;
  return new Mesh().box(
    [-x, FLOOR, MODEL.z - LOT.deep * MODEL.scale - 0.1],
    [x, MODEL.y - 1.2 * MODEL.scale, MODEL.z + length + 0.1],
    0.012
  );
}

export const plate = () => new Mesh().box([-1, -1, -1], [1, 1, 1]);

function caseOf(x: number, y0: number, y1: number, z: number, at = 0) {
  const mesh = new Mesh();
  // Far faces first, so blending goes back to front
  mesh.quad([-x, y0, z], [x, y0, z], [x, y1, z], [-x, y1, z], [0, 0, 1]);
  mesh.quad([-x, y0, -z], [-x, y1, -z], [-x, y1, z], [-x, y0, z], [-1, 0, 0]);
  mesh.quad([x, y0, -z], [x, y1, -z], [x, y1, z], [x, y0, z], [1, 0, 0]);
  mesh.quad([-x, y1, -z], [x, y1, -z], [x, y1, z], [-x, y1, z], [0, 1, 0]);
  mesh.quad([-x, y0, -z], [x, y0, -z], [x, y1, -z], [-x, y1, -z], [0, 0, -1]);
  for (let i = 2; i < mesh.data.length; i += 6) mesh.data[i] += at;
  return mesh;
}

export const glass = () =>
  caseOf(GLASS.x, PLINTH, PLINTH + 2 * GLASS.y, GLASS.z);

// The large one, over the model
export function vitrine() {
  const [, y, at] = VITRINE.at;
  const [w, h, d] = VITRINE.half;
  return caseOf(w, y - h, y + h, d, at);
}

// ---- what is in the cases ---------------------------------------------------

// An office terminal, relative to its case
// One moulded shell: a soft lip sloping down to the screen, a deep chin, a seam
// where the halves meet, and a back that narrows to the tube
export function terminal() {
  const { x, y, h } = SCREEN;
  // Out from the edge of the screen: at the sides, at the bottom, how round, z
  const rings: [number, number, number, number][] = [
    [-0.006, -0.006, 0.03, -0.044],
    [0.034, 0.034, 0.055, -0.1],
    [0.042, 0.042, 0.06, -0.106],
    [0.082, 0.17, 0.085, -0.106],
    [0.098, 0.186, 0.1, -0.099],
    [0.106, 0.194, 0.108, -0.082],
    [0.106, 0.194, 0.108, 0.07],
    [0.096, 0.184, 0.1, 0.073],
    [0.096, 0.184, 0.1, 0.081],
    [0.106, 0.194, 0.108, 0.084],
    [0.1, 0.18, 0.11, 0.17],
    [0.04, 0.09, 0.12, 0.3],
    [-0.05, -0.03, 0.1, 0.42],
    [-0.07, -0.05, 0.08, 0.44],
  ];
  const round = 7;
  const loops = rings.map(([side, chin, r, z]) => {
    const points: V3[] = [];
    const [w, top, low] = [x + side, y + h + side, y - h - chin];
    for (let corner = 0; corner < 4; corner++) {
      const right = corner === 0 || corner === 3 ? 1 : -1;
      const up = corner < 2 ? 1 : -1;
      for (let k = 0; k <= round; k++) {
        const angle = ((corner + k / round) * Math.PI) / 2;
        points.push([
          right * (w - r) + Math.cos(angle) * r,
          (up > 0 ? top - r : low + r) + Math.sin(angle) * r,
          z,
        ]);
      }
    }
    return points;
  });
  const mesh = new Mesh();
  const last = loops.length - 1;
  const faces: { at: [V3, V3, V3, V3]; n: V3 }[][] = [];
  for (let i = 0; i < last; i++) {
    const row: (typeof faces)[number] = [];
    faces.push(row);
    const [near, next] = [loops[i] as V3[], loops[i + 1] as V3[]];
    near.forEach((a, k) => {
      const b = near[(k + 1) % near.length] as V3;
      const c = next[(k + 1) % next.length] as V3;
      const d = next[k] as V3;
      const [u, v] = [
        [c[0] - a[0], c[1] - a[1], c[2] - a[2]] as V3,
        [d[0] - b[0], d[1] - b[1], d[2] - b[2]] as V3,
      ];
      const n: V3 = [
        u[1] * v[2] - u[2] * v[1],
        u[2] * v[0] - u[0] * v[2],
        u[0] * v[1] - u[1] * v[0],
      ];
      const long = Math.hypot(...n) || 1;
      // The lip and the face look at you, everything after them looks outward
      const out = i < 5 ? -n[2] : n[0] * a[0] + n[1] * (a[1] - y);
      const s = (out < 0 ? -1 : 1) / long;
      row.push({ at: [a, b, c, d], n: [n[0] * s, n[1] * s, n[2] * s] });
    });
  }
  // Round where it bends gently, and an edge where it does not
  faces.forEach((row, i) =>
    row.forEach(({ at, n }, k) => {
      const many = row.length;
      const corner = (di: number, dk: number) => {
        const sum: V3 = [0, 0, 0];
        for (const y of [i, i + di])
          for (const x of [k, (k + dk + many) % many]) {
            const m = faces[y]?.[x]?.n;
            if (!m || m[0] * n[0] + m[1] * n[1] + m[2] * n[2] < 0.72) continue;
            for (const a of [0, 1, 2] as const) sum[a] += m[a];
          }
        const long = Math.hypot(...sum) || 1;
        return sum.map((v) => v / long) as V3;
      };
      mesh.quad(...at, [
        corner(-1, -1),
        corner(-1, 1),
        corner(1, 1),
        corner(1, -1),
      ]);
    })
  );
  const end = loops[last] as V3[];
  for (let k = 0; k < end.length / 2 - 1; k++) {
    const at = (n: number) => end[n] as V3;
    mesh.quad(
      at(k),
      at(k + 1),
      at(end.length - 2 - k),
      at(end.length - 1 - k),
      [0, 0, 1]
    );
  }
  // The glass of the screen, behind whatever is on it
  mesh.quad(
    [-x, y - h, 0.02],
    [x, y - h, 0.02],
    [x, y + h, 0.02],
    [-x, y + h, 0.02],
    [0, 0, -1]
  );
  return mesh
    .box([-0.24, PLINTH + 0.02, 0.06], [0.24, y - h - 0.15, 0.28], 0.03)
    .box([-0.42, PLINTH, -0.03], [0.42, PLINTH + 0.035, 0.38], 0.012);
}

// One in every case but the last
const EACH = Array.from({ length: CASES - 1 }, (_, i) => i);

// Only where there is a computer. The rest are left far under the floor, so that
// each keeps its number.
export const terminalPlaces = () =>
  EACH.flatMap((i) => [0, DISPLAYS[i] ? -900 : 0, caseZ(i)]);

// ---- the stands beside the cases --------------------------------------------

const FACE = Math.atan2(
  LECTERN.back[1] - LECTERN.lip[1],
  LECTERN.back[0] - LECTERN.lip[0]
);

// From lying in the plane of the picture to lying on the face of a lectern
function onFace(mesh: Mesh) {
  const [c, s] = [Math.cos(FACE), Math.sin(FACE)];
  const y0 = (LECTERN.lip[0] + LECTERN.back[0]) / 2;
  const z0 = (LECTERN.lip[1] + LECTERN.back[1]) / 2;
  for (let i = 0; i < mesh.data.length; i += 3) {
    const [y, z] = [mesh.data[i + 1] as number, mesh.data[i + 2] as number];
    const point = i % 6 === 0;
    mesh.data[i + 1] = y * c - z * s + (point ? y0 : 0);
    mesh.data[i + 2] = y * s + z * c + (point ? z0 : 0);
  }
  return mesh;
}

export function lectern() {
  const { w, foot, lip, back } = LECTERN;
  const gap = 0.035; // it stands a little off the floor, in its own shadow
  const neck = lip[0] - 0.05;
  // Narrow at the floor, opening out to carry the face
  const wide = (y: number) =>
    foot + (w - foot) * Math.pow(Math.min((y - gap) / (neck - gap), 1), 2.2);
  const mesh = new Mesh();
  const steps = 14;
  // Its front and back, as [y, front z, back z], from the floor up
  const cuts = Array.from({ length: steps + 1 }, (_, i) => {
    const k = i / steps;
    const lean = Math.pow(k, 1.7);
    return [
      gap + (neck - gap) * k,
      -0.03 + (lip[1] + 0.012 + 0.03) * lean,
      0.1 + (back[1] - 0.03 - 0.1) * lean,
    ] as [number, number, number];
  });
  for (let i = 0; i < steps; i++) {
    const [y0, f0, b0] = cuts[i] as [number, number, number];
    const [y1, f1, b1] = cuts[i + 1] as [number, number, number];
    const [w0, w1] = [wide(y0), wide(y1)];
    const slope = (d: number) => {
      const long = Math.hypot(d, y1 - y0);
      return [d / long, (y1 - y0) / long] as const;
    };
    const [fy, fz] = slope(f1 - f0);
    const [by, bz] = slope(b1 - b0);
    const [sy, sx] = slope(w1 - w0);
    mesh
      .quad(
        [-w0, y0, f0],
        [w0, y0, f0],
        [w1, y1, f1],
        [-w1, y1, f1],
        [0, fy, -fz]
      )
      .quad(
        [-w0, y0, b0],
        [w0, y0, b0],
        [w1, y1, b1],
        [-w1, y1, b1],
        [0, -by, bz]
      )
      .quad(
        [w0, y0, f0],
        [w0, y0, b0],
        [w1, y1, b1],
        [w1, y1, f1],
        [sx, -sy, 0]
      )
      .quad(
        [-w0, y0, f0],
        [-w0, y0, b0],
        [-w1, y1, b1],
        [-w1, y1, f1],
        [-sx, -sy, 0]
      );
  }
  // The head
  const [, front, rear] = cuts[steps] as [number, number, number];
  mesh
    .quad(
      [-w, neck, front],
      [w, neck, front],
      [w, lip[0], lip[1]],
      [-w, lip[0], lip[1]],
      [0, 0, -1]
    )
    .quad(
      [-w, lip[0], lip[1]],
      [w, lip[0], lip[1]],
      [w, back[0], back[1]],
      [-w, back[0], back[1]],
      [0, Math.sin(FACE), -Math.cos(FACE)]
    )
    .quad(
      [-w, neck, rear],
      [w, neck, rear],
      [w, back[0], back[1]],
      [-w, back[0], back[1]],
      [0, 0, 1]
    );
  for (const s of [-1, 1]) {
    mesh.quad(
      [s * w, neck, front],
      [s * w, lip[0], lip[1]],
      [s * w, back[0], back[1]],
      [s * w, neck, rear],
      [s, 0, 0]
    );
  }
  mesh.box([-foot + 0.03, 0, 0], [foot - 0.03, gap, 0.07]);
  return mesh;
}

export const signPlaces = () =>
  EACH.flatMap((i) => [LECTERN.x * signSide(i), 0, caseZ(i) + LECTERN.z]);

// The one in the lobby, which stands up straight
export const slab = () => {
  const { x, z, w, h, deep } = DIRECTORY;
  return new Mesh()
    .box(
      [x - w + 0.16, 0, z - deep + 0.1],
      [x + w - 0.16, 0.14, z + deep - 0.1]
    )
    .box([x - w, 0.12, z - deep], [x + w, h, z + deep], 0.018);
};
export const directory = () => {
  const { x, z, w, h, deep, edge } = DIRECTORY;
  const [y0, y1, front] = [0.12 + edge, h - edge, z - deep - 0.004];
  return new Mesh().quad(
    [x - w + edge, y0, front],
    [x + w - edge, y0, front],
    [x + w - edge, y1, front],
    [x - w + edge, y1, front],
    [0, 0, -1]
  );
};

// The panel, with the words on it
export const words = () =>
  onFace(
    new Mesh().quad(
      [-SIGN.w, -SIGN.h, -0.004],
      [SIGN.w, -SIGN.h, -0.004],
      [SIGN.w, SIGN.h, -0.004],
      [-SIGN.w, SIGN.h, -0.004],
      [0, 0, -1]
    )
  );
