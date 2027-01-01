// The drawings on the signs: objects as an assembly manual shows them. One view for
// all of them, from above one corner, with no vanishing point. One thickness of line.
// What faces the left is card, what faces the right is solid ink, and whatever is
// printed on a face lies flat on it. Nothing is drawn by eye: each object is modelled
// here in x (down to the right), y (down to the left) and z (up), then projected and
// fitted to the same square.

type Flat = [number, number];
type Solid = [x: number, y: number, z: number];
type Face = { at: Solid[]; ink?: boolean; printed?: boolean };
export type Pictogram = Face[];

export const SQUARE = 96;
const LINE = 2.4;
const SLOPE = Math.cos(Math.PI / 6);

// ---- solids, each listed back to front ------------------------------------------

// An outline seen from the left, given depth
function prism(outline: Flat[], y: number, deep: number): Pictogram {
  const next = (i: number) => outline[(i + 1) % outline.length] as Flat;
  const area = outline.reduce((sum, [x, z], i) => {
    const [x2, z2] = next(i);
    return sum + x * z2 - x2 * z;
  }, 0);
  const sides = outline.flatMap(([x, z], i): (Face & { near: number })[] => {
    const [x2, z2] = next(i);
    const [nx, nz] = [(z2 - z) * Math.sign(area), (x - x2) * Math.sign(area)];
    if (nx + nz <= 0.001) return [];
    const at: Solid[] = [
      [x, y, z],
      [x2, y, z2],
      [x2, y + deep, z2],
      [x, y + deep, z],
    ];
    return [{ at, ink: nx > nz, near: x + x2 + z + z2 }];
  });
  sides.sort((a, b) => a.near - b.near);
  const front = outline.map(([x, z]): Solid => [x, y + deep, z]);
  return [...sides, { at: front }];
}
const plate = (x: number, z: number, w: number, h: number): Flat[] => [
  [x, z],
  [x + w, z],
  [x + w, z + h],
  [x, z + h],
];
const block = (
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  h: number
) => prism(plate(x, z, w, h), y, d);
const round = (x: number, y: number, r: number, from = 0, to = 2): Flat[] =>
  Array.from({ length: 49 }, (_, i) => {
    const a = Math.PI * (from + ((to - from) * i) / 48);
    return [x + r * Math.cos(a), y + r * Math.sin(a)];
  });
// A disc lying down. Its side is all ink
const coin = (x: number, y: number, z: number, r: number, h: number) => {
  const rim = (at: number, from: number, to: number) =>
    round(x, y, r, from, to).map(([u, v]): Solid => [u, v, at]);
  return [
    { at: [...rim(z, -0.25, 0.75), ...rim(z + h, 0.75, -0.25)], ink: true },
    { at: rim(z + h, 0, 2) },
  ];
};

// A block with a stud on top, to snap another onto
const brick = (x: number, z: number) => [
  ...block(x, 0, z, 28, 28, 18),
  ...coin(x + 14, 14, z + 18, 7, 4),
];

// ---- print ----------------------------------------------------------------------

const onLeft = (y: number, shape: Flat[], ink = true): Face => ({
  at: shape.map(([x, z]) => [x, y, z]),
  ink,
  printed: true,
});
const onRight = (x: number, shape: Flat[], ink = false): Face => ({
  at: shape.map(([y, z]) => [x, y, z]),
  ink,
  printed: true,
});
const onTop = (z: number, shape: Flat[], ink = true): Face => ({
  at: shape.map(([x, y]) => [x, y, z]),
  ink,
  printed: true,
});
const wheel = (x: number, y: number, z: number, r: number) => [
  onLeft(y, round(x, z, r)),
  onLeft(y, round(x, z, r * 0.42), false),
];
// A screen standing up: where it is, how big, and what is showing
const screen = (
  [x, y, z]: Solid,
  [w, d, h]: Solid,
  rim: number,
  showing: Flat[][] = []
) => [
  ...block(x, y, z, w, d, h),
  onLeft(y + d, plate(x + rim, z + rim, w - 2 * rim, h - 2 * rim)),
  ...showing.map((shape) => onLeft(y + d, shape, false)),
];

// ---- the skills -------------------------------------------------------------------

const phone = screen([0, 0, 0], [34, 7, 62], 5);

// By the names on the directory. Each has something on it that says what it is
export const SKILL_SIGNS: Record<string, Pictogram> = {
  // A web page, open on a monitor
  "Web apps": [
    ...block(16, 0, 0, 30, 24, 4),
    ...screen([0, 9, 10], [62, 7, 46], 4, [
      ...[8, 13, 18].map((x) => round(x, 47.5, 1.5)),
      plate(6.5, 16.5, 49, 27),
    ]),
    ...[
      plate(11, 35, 18, 4),
      plate(11, 29, 15, 2),
      plate(11, 25, 15, 2),
      plate(11, 21, 15, 2),
      plate(33, 21, 18, 18),
    ].map((shape) => onLeft(16, shape)),
  ],
  // A picture, two lines and a button
  "Mobile apps": [
    ...phone,
    ...[
      plate(8, 37, 18, 16),
      plate(8, 29.5, 18, 3),
      plate(8, 23.5, 12, 3),
      plate(8, 9, 18, 8),
    ].map((shape) => onLeft(7, shape, false)),
  ],
  // Three in a rack, with their vents and lights
  Servers: [0, 18, 36].flatMap((z) => [
    ...block(0, 0, z, 48, 40, 12),
    ...[6, 11, 16, 21].map((x) => onLeft(40, plate(x, z + 3, 2.2, 6))),
    onLeft(40, round(40, z + 6, 2.2)),
  ]),
  // Points, and the line through them
  "Machine learning": [
    ...block(0, 0, 0, 62, 6, 52),
    onLeft(6, plate(8, 8, 46, 2)),
    onLeft(6, plate(8, 8, 2, 37)),
    onLeft(6, [
      [14, 13],
      [52, 39],
      [52, 42],
      [14, 16],
    ]),
    ...[
      [17, 22],
      [25, 15],
      [29, 31],
      [37, 23],
      [41, 41],
      [49, 31],
    ].map(([x = 0, z = 0]) => onLeft(6, round(x, z, 2.4))),
  ],
};

// ---- the projects, in the order of the cases ---------------------------------------

export const PROJECT_SIGNS: Pictogram[] = [
  // PanduLink: the screen in a dashboard
  screen([0, 0, 0], [78, 9, 46], 5, [
    ...[12, 28, 44, 60].flatMap((x) => [
      plate(x, 26, 9, 9),
      plate(x, 11, 9, 9),
    ]),
  ]),
  // Causeway: the bus
  [
    ...block(0, 0, 8, 84, 24, 32),
    ...[6, 21, 36, 51].map((x) => onLeft(24, plate(x, 24, 11, 11))),
    onLeft(24, plate(67, 11, 11, 24)),
    onRight(84, plate(3, 20, 18, 16)),
    ...wheel(18, 24, 8, 8),
    ...wheel(56, 24, 8, 8),
  ],
  // StratViz: blocks, and the one about to snap on
  [...brick(0, 0), ...brick(28, 0), ...brick(28, 31)],
  // Woodshed: the piano
  [
    ...block(0, 0, 0, 66, 15, 50),
    ...block(0, 15, 0, 5, 15, 18),
    ...block(61, 15, 0, 5, 15, 18),
    ...block(0, 15, 18, 66, 15, 7),
    ...[6, 14, 26, 34, 42, 54].map((x) => onTop(25, plate(x, 15, 4, 9))),
    onLeft(15, plate(20, 33, 26, 11)),
  ],
  // Trading research: a price, bar by bar
  screen(
    [0, 0, 0],
    [68, 7, 52],
    4.5,
    [
      [10, 12, 10],
      [20, 17, 13],
      [30, 14, 9],
      [40, 21, 14],
      [50, 27, 12],
    ].flatMap(([x = 0, z = 0, h = 0]) => [
      plate(x, z, 7, h),
      plate(x + 2.5, z - 4, 2, h + 8),
    ])
  ),
  // UTHM Ride: the car
  [
    ...prism(
      [
        [0, 7],
        [84, 7],
        [84, 20],
        [66, 23],
        [54, 37],
        [24, 37],
        [12, 23],
        [0, 22],
      ],
      0,
      32
    ),
    onLeft(32, [
      [18, 23],
      [37, 23],
      [37, 33],
      [26, 33],
    ]),
    onLeft(32, [
      [41, 23],
      [60, 23],
      [52, 33],
      [41, 33],
    ]),
    ...wheel(17, 32, 7, 8),
    ...wheel(67, 32, 7, 8),
  ],
  // AI Finance: savings, going up
  [
    [0, 1],
    [28, 3],
    [56, 5],
  ].flatMap(([x = 0, many = 0]) =>
    Array.from({ length: many }, (_, i) => coin(x, 0, i * 12, 12, 7)).flat()
  ),
  // Scan & Go: something off the shelf
  [
    ...block(0, 0, 0, 56, 30, 48),
    ...[
      [8, 3],
      [14, 6],
      [23, 3],
      [29, 3],
      [35, 6],
      [44, 3],
    ].map(([x = 0, w = 0]) => onLeft(30, plate(x, 11, w, 26))),
  ],
  // AsiaPacTalents: the filing cabinet
  [
    ...block(0, 0, 0, 34, 36, 62),
    ...[3, 23, 43].flatMap((z) => [
      onLeft(36, plate(3, z, 28, 16)),
      onLeft(36, plate(11, z + 7, 12, 4), false),
    ]),
  ],
  // Healthcare: the first aid box
  [
    ...block(0, 0, 0, 66, 28, 42),
    onLeft(28, plate(28, 8, 10, 26)),
    onLeft(28, plate(20, 16, 26, 10)),
  ],
  // Pinkfredor: the speaker
  [
    ...block(0, 0, 0, 36, 30, 64),
    ...wheel(18, 30, 21, 14),
    ...wheel(18, 30, 49, 8),
  ],
  // Jawab: an answer
  [
    ...prism(
      [
        [0, 16],
        [12, 16],
        [12, 0],
        [30, 16],
        [66, 16],
        [66, 56],
        [0, 56],
      ],
      0,
      12
    ),
    ...[11, 27, 43].map((x) => onLeft(12, plate(x, 31, 10, 10))),
  ],
];

// ---- the diagrams on the pages -----------------------------------------------------

// Somebody, cut out flat and stood up. 60 high, and the same person every time
const arm = (x: number): Flat[] => plate(x, 24, 4.6, 20);
const body: Flat[] = [
  [6.2, 0],
  [11.4, 0],
  [11.4, 24],
  [12.6, 24],
  [12.6, 0],
  [17.8, 0],
  [17.8, 40],
  [19.4, 40],
  [19.4, 46],
  [4.6, 46],
  [4.6, 40],
  [6.2, 40],
];
const shoulder = (x: number) => round(x, 41.4, 4.6);
const someone = (x: number, y: number, right: Flat[][]) =>
  [round(12, 54.5, 5.6), body, shoulder(4.6), arm(0), shoulder(19.4), ...right]
    .map((shape) => shape.map(([u, v]): Flat => [u + x, v]))
    .map((shape) => onLeft(y, shape));
const standing = [arm(19.4)];
const reaching: Flat[][] = [
  [
    [19.4, 38],
    [24, 41],
    [34, 60],
    [30, 62],
  ],
];
const reading: Flat[][] = [
  plate(19.4, 29, 4.6, 13),
  plate(19.4, 29, 12, 4.6),
  plate(29, 30, 6, 12),
];

export const THINGS = {
  person: someone(0, 0, standing),
  glad: someone(0, 0, reaching),
  reader: someone(0, 0, reading),
  phone,
  server: SKILL_SIGNS.Servers as Pictogram,
  computer: SKILL_SIGNS["Web apps"] as Pictogram,
  dashboard: PROJECT_SIGNS[0] as Pictogram,
  bus: PROJECT_SIGNS[1] as Pictogram,
  blocks: PROJECT_SIGNS[2] as Pictogram,
  piano: PROJECT_SIGNS[3] as Pictogram,
  chart: PROJECT_SIGNS[4] as Pictogram,
  car: PROJECT_SIGNS[5] as Pictogram,
  coins: PROJECT_SIGNS[6] as Pictogram,
  message: PROJECT_SIGNS[11] as Pictogram,
  database: [0, 17, 34].flatMap((z) => coin(0, 0, z, 25, 11)),
  // A page of writing, a page of music, and a page with a tick on it
  page: [
    ...block(0, 0, 0, 42, 4, 56),
    ...[44, 36, 28, 20, 12].map((z, i) =>
      onLeft(4, plate(7, z, i % 2 ? 20 : 28, 3))
    ),
  ],
  score: [
    ...block(0, 0, 0, 52, 4, 56),
    ...[44, 39, 34, 20, 15, 10].map((z) => onLeft(4, plate(6, z, 40, 1))),
    ...[
      [14, 39],
      [26, 44],
      [37, 34],
      [16, 15],
      [32, 20],
    ].flatMap(([x = 0, z = 0]) => [
      onLeft(4, round(x, z + 0.5, 3.2)),
      onLeft(4, plate(x + 2, z, 1.2, 11)),
    ]),
  ],
  verdict: [
    ...block(0, 0, 0, 46, 4, 56),
    onLeft(4, [
      [9, 28],
      [14, 33],
      [20, 27],
      [34, 41],
      [39, 36],
      [20, 17],
    ]),
  ],
  // A lamp on a stand, and the model it is pointed at
  lamp: [
    ...coin(0, 0, 0, 13, 3),
    ...block(-1.5, -1.5, 3, 3, 3, 44),
    ...prism(
      [
        [-13, 42],
        [13, 42],
        [7, 60],
        [-7, 60],
      ],
      -5,
      10
    ),
  ],
  model: [
    ...block(0, 0, 0, 74, 44, 8),
    ...block(10, 10, 8, 54, 20, 26),
    ...[14, 24, 34, 44, 54].flatMap((x) => [
      onLeft(30, plate(x, 24, 6, 6)),
      onLeft(30, plate(x, 13, 6, 6)),
    ]),
  ],
  camera: [
    ...block(0, 0, 0, 46, 22, 30),
    ...block(8, 4, 30, 14, 14, 7),
    onLeft(22, round(26, 15, 11)),
    onLeft(22, round(26, 15, 5), false),
  ],
} satisfies Record<string, Pictogram>;

export type Thing = keyof typeof THINGS;
export const isPerson = (drawing: Pictogram) =>
  drawing === THINGS.person ||
  drawing === THINGS.glad ||
  drawing === THINGS.reader;

// ---- on paper ----------------------------------------------------------------------

// Where a point in the room lands on the paper
export const flatten = ([x, y, z]: readonly [number, number, number]): Flat => [
  (x - y) * SLOPE,
  (x + y) / 2 - z,
];

// An object where it stands on a floor: at its true size, about the middle of its foot
export function stand(drawing: Pictogram, x: number, y: number) {
  const all = drawing.flatMap(({ at }) => at);
  const middle = (k: 0 | 1) => {
    const along = all.map((p) => p[k]);
    return (Math.min(...along) + Math.max(...along)) / 2;
  };
  // A person is centred on their body, whatever their arm is doing
  const [u, v] = [(isPerson(drawing) ? 12 : middle(0)) - x, middle(1) - y];
  return drawing.map(({ at, ink, printed }) => ({
    at: at.map((p) => flatten([p[0] - u, p[1] - v, p[2]])),
    ink: !!ink,
    printed: !!printed,
  }));
}

// The faces as outlines in a square of 96, filling it one way and centred the other
export function project(drawing: Pictogram) {
  const flat = drawing.map(({ at, ink, printed }) => ({
    at: at.map(flatten),
    ink: !!ink,
    printed: !!printed,
  }));
  const all = flat.flatMap((face) => face.at);
  const span = (k: 0 | 1): Flat => {
    const along = all.map((p) => p[k]);
    return [Math.min(...along), Math.max(...along)];
  };
  const [[l, r], [t, b]] = [span(0), span(1)];
  const scale = (SQUARE - LINE) / Math.max(r - l, b - t);
  const middle = SQUARE / 2;
  return flat.map((face) => ({
    ...face,
    at: face.at.map(
      ([x, y]): Flat => [
        middle + (x - (l + r) / 2) * scale,
        middle + (y - (t + b) / 2) * scale,
      ]
    ),
  }));
}

export function drawPictogram(
  ink: CanvasRenderingContext2D,
  drawing: Pictogram,
  x: number,
  y: number,
  size: number
) {
  ink.save();
  ink.translate(x, y);
  ink.scale(size / SQUARE, size / SQUARE);
  ink.lineJoin = "round";
  ink.lineWidth = LINE;
  ink.strokeStyle = "#000";
  for (const face of project(drawing)) {
    ink.beginPath();
    for (const [u, v] of face.at) ink.lineTo(u, v);
    ink.closePath();
    ink.fillStyle = face.ink ? "#000" : "#fff";
    ink.fill();
    if (!face.printed) ink.stroke();
  }
  ink.restore();
}
