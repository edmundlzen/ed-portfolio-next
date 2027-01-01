// What the room sounds like to somebody walking in it. Nothing is recorded: the
// steps, the hall they ring in and the air of it are all worked out here. World.tsx
// only asks for this once somebody sets off.

import { BAY, OPENING, ROOM } from "./layout";
import { dice, type Noises, type Tread } from "./noise";

const LEVEL = 0.9; // all of it: something to notice only when it stops
// How much of a step is heard at their feet, and how much comes back from around
// them: in the hall, and out in the snow, where nothing rings
const HALL = { near: 0.2, back: 0.1 };
const SNOW = { near: 0.29, back: 0.032 };
const within = (n: number, low: number, high: number) =>
  Math.min(Math.max(n, low), high);

// A chord that never goes anywhere: D, A, D and a little E, a long way down
const CHORD: [pitch: number, loud: number, side: number][] = [
  [73.42, 0.3, 0],
  [110, 0.2, -0.45],
  [146.83, 0.13, 0.4],
  [164.81, 0.04, -0.7],
];

export class Sound {
  private out: GainNode;
  private dry: GainNode;
  private hall: GainNode;
  private echo: BiquadFilterNode; // steps, without the boom
  private tone: BiquadFilterNode; // the lid on everything that hums
  private window: GainNode;
  private beside: StereoPannerNode;
  private steps: Record<Tread, AudioBuffer[]>;
  private last = -1;
  private left = false;
  private roll = dice(7);
  private was = { x: NaN, z: 0, yaw: 0, dusk: 0, out: false };

  constructor(private audio: BaseAudioContext, made: Noises) {
    const { destination, sampleRate } = audio;
    const play = (sides: Float32Array[]) => {
      const long = sides[0]?.length ?? 1;
      const buffer = audio.createBuffer(sides.length, long, sampleRate);
      sides.forEach((side, i) => buffer.copyToChannel(side, i));
      return buffer;
    };
    const gain = (value: number, to: AudioNode) => {
      const node = audio.createGain();
      node.gain.value = value;
      node.connect(to);
      return node;
    };
    const pan = (value: number, to: AudioNode) => {
      const node = audio.createStereoPanner();
      node.pan.value = value;
      node.connect(to);
      return node;
    };
    const filter = (type: BiquadFilterType, at: number, to: AudioNode) => {
      const node = audio.createBiquadFilter();
      node.type = type;
      node.frequency.value = at;
      node.Q.value = 0.5;
      node.connect(to);
      return node;
    };
    // Slowly up and down, each in its own time
    const drift = (to: AudioParam, by: number, seconds: number) => {
      const wave = audio.createOscillator();
      wave.frequency.value = 1 / seconds;
      const much = audio.createGain();
      much.gain.value = by;
      wave.connect(much).connect(to);
      wave.start();
    };

    // Nothing is ever allowed to jump out
    const guard = audio.createDynamicsCompressor();
    guard.threshold.value = -9;
    guard.ratio.value = 6;
    guard.attack.value = 0.002;
    guard.release.value = 0.16;
    guard.connect(destination);
    this.out = gain(0, guard);
    this.dry = gain(1, this.out);
    const room = audio.createConvolver();
    room.buffer = play(made.hall);
    room.connect(this.out);
    this.hall = gain(1, room);
    this.echo = filter("highpass", 240, this.hall);

    // The chord, mostly as the hall gives it back
    this.tone = audio.createBiquadFilter();
    this.tone.type = "lowpass";
    this.tone.frequency.value = 420;
    this.tone.Q.value = 0.3;
    this.tone.connect(gain(0.0045, this.out));
    this.tone.connect(gain(0.0075, this.hall));
    CHORD.forEach(([pitch, loud, side], i) => {
      const voice = gain(loud * 0.6, pan(side, this.tone));
      drift(voice.gain, loud * 0.15, 41 + i * 13.7);
      for (const off of [-1, 1]) {
        const wave = audio.createOscillator();
        wave.frequency.value = pitch;
        wave.detune.value = off * 0.8;
        wave.connect(voice);
        wave.start();
      }
    });

    // The air of the room, and what comes in with the light
    const air = audio.createBufferSource();
    air.buffer = play(made.breath);
    air.loop = true;
    const low = gain(0.004, this.out);
    drift(low.gain, 0.001, 47);
    air.connect(filter("lowpass", 260, low));
    this.beside = pan(0, this.out);
    this.window = gain(0, this.beside);
    air.connect(filter("bandpass", 1500, this.window));
    air.start();

    const each = (kind: Tread) => made.steps[kind].map((one) => play([one]));
    this.steps = {
      walk: each("walk"),
      run: each("run"),
      land: each("land"),
      snow: each("snow"),
    };
  }

  // Comes up as they set off, and goes as they leave
  swell(on: boolean, seconds: number) {
    const { audio, out } = this;
    const { gain } = out;
    gain.cancelScheduledValues(audio.currentTime);
    gain.setTargetAtTime(on ? LEVEL : 0, audio.currentTime, seconds / 4);
  }
  // Where they are and which way they face, and how dark it is
  place(x: number, z: number, yaw: number, dusk: number, out: boolean) {
    const { was, audio } = this;
    if (
      out === was.out &&
      Math.abs(x - was.x) +
        Math.abs(z - was.z) +
        Math.abs(yaw - was.yaw) * 4 +
        Math.abs(dusk - was.dusk) * 9 <
        0.15
    )
      return;
    this.was = { x, z, yaw, dusk, out };
    const now = audio.currentTime;
    const off = z - BAY.first;
    const bay = BAY.z * within(Math.round(off / BAY.z), 0, BAY.count - 1);
    const aside = Math.max(Math.abs(off - bay) - OPENING.half, 0);
    const far = Math.hypot(ROOM.w - Math.abs(x), aside);
    this.window.gain.setTargetAtTime(
      (out ? 0.003 : 0.001 + 0.007 * Math.exp(-far / 5)) * (1 - 0.6 * dusk),
      now,
      0.2
    );
    this.beside.pan.setTargetAtTime(
      out ? 0 : Math.cos(yaw) * within(x / 12, -1, 1) * 0.8,
      now,
      0.1
    );
    // In the dark it is closer, and further down
    this.tone.frequency.setTargetAtTime(420 - 180 * dusk, now, 0.6);
  }

  step(kind: Tread, force: number, at = this.audio.currentTime) {
    const { audio } = this;
    const { out } = this.was;
    const heard = out ? SNOW : HALL;
    const all = this.steps[out ? "snow" : kind];
    let k = Math.floor(this.roll() * all.length);
    if (k === this.last) k = (k + 1) % all.length;
    this.last = k;
    this.left = !this.left;
    const source = audio.createBufferSource();
    source.buffer = all[k] ?? null;
    source.playbackRate.value = 0.97 + this.roll() * 0.06;
    const loud = audio.createGain();
    loud.gain.value = force * (0.95 + this.roll() * 0.1);
    source.connect(loud);
    // A little of it at their feet, and the rest from all around
    const side = audio.createStereoPanner();
    side.pan.value = this.left ? -0.1 : 0.1;
    const near = audio.createGain();
    near.gain.value = heard.near;
    loud.connect(side).connect(near).connect(this.dry);
    const back = audio.createGain();
    back.gain.value = heard.back;
    loud.connect(back).connect(this.echo);
    source.start(at);
  }
}

// Made ready without holding anything up
export const listen = (audio: AudioContext) =>
  new Promise<Sound>((resolve, reject) => {
    const worker = new Worker(new URL("./noise.worker.ts", import.meta.url));
    worker.onmessage = ({ data }: MessageEvent<Noises>) => {
      worker.terminate();
      resolve(new Sound(audio, data));
    };
    worker.onerror = reject;
    worker.postMessage(audio.sampleRate);
  });
