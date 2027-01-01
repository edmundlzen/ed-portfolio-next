// How much of a model is drawn from how far away

export interface Model {
  // Four numbers a corner: where it is, and its normal and what it is made of in
  // the bytes of the last one
  data: Float32Array;
  index: Uint32Array;
  // The largest pieces come first. Of those at least sizeOf(k) across there are
  // steps[k] corners, so from afar the rest is simply not drawn.
  parts: Part[];
  posts?: Post[];
}
export interface Part {
  from: number;
  steps: Uint32Array;
  which: number;
  // A ball around it, so that what is out of view is not drawn either
  ball: [x: number, y: number, z: number, r: number];
}
// Something standing on the ground: middle, half size and how high
export interface Post {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
}
// Parts of the building numbered from here on are the building itself, and those
// before it what there is to see from its door
export const OUTSIDE = 1000;
export const STEPS = 48;
export const stepFor = (metres: number) =>
  Math.min(Math.max(Math.ceil(3 * Math.log2(8 / metres)), 0), STEPS - 1);
export const sizeOf = (k: number) => 8 * Math.pow(2, -k / 3);
