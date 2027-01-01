// Measurements shared by the geometry, the shaders, the camera and the page.
// Metres. +z is the way in, +y is up.
//
// There is one room. It is open at the near end, z = 15, and runs to z = 455.
//
//   z   37   the first pair of columns, then a pair every 22 m
//   z   48   the first glass case, then one every 22 m, on the axis
//   z  312   the last case, empty, and then nothing for a long time
//   z  410   on a pedestal in the middle of the floor: a model of the building
//            this room is in
//
// The model is not a copy. Behind its door is the same room, at 1:60, with a model
// in it too. The page begins in front of one and ends in front of the next.
//
// The air inside is clear. Outside is fog.

export const ROOM = { w: 21, h: 22, near: 15, far: 455, wall: 1.2 }; // w is half
export const FLOOR = 0;
export const BAY = { x: 14, z: 22, first: 26, count: 20 };
// The building the room is in: long, low, and the same on both sides. It is a card
// model (office.ts), and the room does not fit in it. Nobody can tell: from
// outside, the room is only ever seen through the door.
export const BUILDING = {
  w: 70, // half
  storey: 4.7,
  floors: 6,
  bay: 3.5,
  face: 11.4, // of the floors above, which stand out over the door
  front: 14.5, // of the ground floor
  rooms: 17.6, // the back of the rooms you can see into
  back: 72,
};
export const DOORWAY = { half: 3, h: 3.9 };
// Two doors in it, all glass and as high as it is, with glass on either side
export const DOOR = { hinge: 1.5, h: 3.82, z: 14.7 };
// Where outside ends and the room begins
export const THRESHOLD = BUILDING.front + 0.05;
// What is built around it: half the width outside, how thick, and the height
// inside and out
export const CANOPY = { x: 3.42, wall: 0.38, y: 3.93, top: 4.36, deep: 2.4 };
// The board it all stands on, and the car park: rows of cars, seen from the door
// out, and the lamps between them
export const LOT = { deep: 99, side: 9, back: 84 };
export const ROWS = [-6, -11.6, -27, -32.6, -48, -53.6, -69, -74.6];
export const STALL = { first: 9.5, wide: 3, many: 20 };
export const CAR = { x: 9.5, z: -27 }; // the only one
// The directory in the lobby: what goes on in this building. Half a width
export const DIRECTORY = {
  x: -3.45,
  z: 40.5,
  w: 1.4,
  h: 4.5,
  deep: 0.17,
  edge: 0.04, // where the words stop short of the rounded edge
};
export const LAMPS = [-19.3, -40.3, -61.3].flatMap((z) =>
  [-60, -34, -7, 7, 34, 60].map((x) => [x, z] as const)
);
export const COLUMN = 1.1; // half
export const COLUMNS = 16; // pairs. They stop short of the model.
// Tall openings in both side walls, one beside every case, and one at the far
// end. There is nothing behind them but light.
export const OPENING = { half: 2.5, h: 17 };
export const LAST_OPENING = { half: 6.5, h: 17.5 };

export const CASES = 13; // the last one is empty
export const CASE_FIRST = 48;
export const CASE_GAP = 22;
export const PLINTH = 0.95;
export const BOARD = 0.014; // what each model is built on
export const GLASS = { x: 1.17, y: 0.8, z: 0.53 }; // half sizes

export const MODEL = { scale: 1 / 60, y: 0.962, z: 410 };

// The glass case over it: centre and half size, a little inside the pedestal
const TOP = MODEL.y - 1.2 * MODEL.scale;
const FRONT = MODEL.z - LOT.deep * MODEL.scale - 0.06;
const BACK = MODEL.z + (LOT.back - ROOM.near) * MODEL.scale + 0.06;
export const VITRINE = {
  at: [0, TOP + 0.43, (FRONT + BACK) / 2],
  half: [
    (BUILDING.w + LOT.side) * MODEL.scale + 0.06,
    0.43,
    (BACK - FRONT) / 2,
  ],
} as const;

export const caseZ = (i: number) => CASE_FIRST + CASE_GAP * i;

// In each case stands a white terminal, with the project on its screen and a
// small white place at its foot. The screen, relative to its case:
export const SCREEN = { x: 0.8, y: 1.74, h: 0.46, z: -0.02 }; // x, h are half
// Beside each case, on the side people stand: a lectern, cut from one piece,
// with a dark panel let into its face. The face runs from its lip up to its back.
export const LECTERN = {
  x: 1.86,
  z: -0.7,
  w: 0.44, // half, at the face
  foot: 0.2, // half, at the floor
  lip: [0.9, -0.25], // y, z
  back: [1.24, 0.23],
} as const;
export const SIGN = { w: 0.385, h: 0.235 }; // the panel, half sizes
export const signSide = (i: number) => (i % 2 ? -1 : 1);

// What the pictures of each project are on. A computer, unless it says otherwise:
// something that belongs in the place in front of it. Middle and half size.
export interface Screen {
  x: number;
  y: number;
  w: number;
  h: number;
  z?: number; // nearer than the others
}
const TRADING = "/projects/trading_research";
export const DISPLAYS: ({
  main: Screen;
  more?: (Screen & { src: string })[];
} | null)[] = [
  { main: { x: 0, y: 1.83, w: 0.8, h: 0.45 } }, // a billboard
  { main: { x: 0, y: 1.8, w: 0.5, h: 0.4627 } }, // a sign, hung over the queue
  null,
  { main: { x: 0, y: 1.8, w: 0.69, h: 0.454 } }, // a music stand
  {
    // A desk's worth of monitors, each with a result on it
    main: { x: 0, y: 1.76, w: 0.5, h: 0.3332 },
    more: [
      {
        x: -0.8,
        y: 1.97,
        w: 0.245,
        h: 0.1633,
        src: `${TRADING}/rotation.webp`,
      },
      { x: -0.8, y: 1.56, w: 0.245, h: 0.1633, src: `${TRADING}/luck.webp` },
      { x: 0.8, y: 1.94, w: 0.245, h: 0.1633, src: `${TRADING}/settings.webp` },
      {
        x: 0.8,
        y: 1.53,
        w: 0.245,
        h: 0.1633,
        src: `${TRADING}/order_flow.webp`,
      },
    ],
  },
  { main: { x: 0, y: 1.77, w: 0.272, h: 0.49 } }, // a phone
  { main: { x: 0, y: 1.79, w: 0.74, h: 0.4625 } }, // a projector screen
  null,
  { main: { x: 0, y: 1.8, w: 0.66, h: 0.4125, z: -0.09 } }, // a picture on the wall
  { main: { x: 0, y: 1.74, w: 0.225, h: 0.49 } }, // a clipboard
  { main: { x: 0, y: 1.76, w: 0.7, h: 0.338 } }, // an old television
  { main: { x: 0, y: 1.78, w: 0.72, h: 0.4227 } }, // a board from a classroom
];

// Where the picture in case i is, given its shape. Every computer is as tall as
// the next and as wide as what is on it; other things keep their own shape, and
// the picture fills them.
export function screenOf(i: number, aspect: number): Screen {
  const main = DISPLAYS[i]?.main;
  if (main) return main;
  const h = Math.min(SCREEN.h, 0.96 / aspect);
  return { x: 0, y: SCREEN.y, w: h * aspect, h };
}

// Focal length, relative to the height of the picture
export const focal = (tall: boolean) => (tall ? 0.95 : 1.35);
// On foot (1) the eye takes in more of the room than on the path (0), and the head
// really tilts, where on the path the lens shifts instead
export const ZOOM = 2.8;
export const lensFor = (tall: boolean, foot: number, zoom = 0) =>
  (focal(tall) + ((tall ? 0.75 : 0.88) - focal(tall)) * foot) *
  Math.pow(ZOOM, zoom);
export const tiltOf = (pitch: number, foot: number) => ({
  sin: Math.sin(pitch * foot),
  cos: Math.cos(pitch * foot),
  shift: Math.tan(pitch * (1 - foot)),
});

// How much is left of something seen through this many metres of air.
// murk: 0 the clear air inside, 1 the fog outside. The shader has the same sum.
export const AIR = { clear: 1 / 560, fog: 1 / 90 };
export const seenThrough = (metres: number, murk: number) =>
  Math.exp(
    -Math.pow(
      Math.max(metres, 0) * (AIR.clear + (AIR.fog - AIR.clear) * murk),
      1.3
    )
  );

// The light on the ground around the model
export const LOT_LIT = { w: 1024, h: 1184 };

// The light on the top of each stand, worked out beforehand: this much of it, in
// this many squares
export const LIT = {
  x: 1.26,
  z0: -0.62,
  z1: 0.62,
  w: 512,
  h: 252,
  most: 1.7,
} as const; // and no brighter than most

// What a thing is made of, in the models: the length of its normals says it
export const STUFF = { ink: 0.3, plaster: 1, glow: 3, ground: 6 } as const;
