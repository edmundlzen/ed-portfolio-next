import { useEffect, useRef } from "react";
import {
  AFOOT,
  LAST_STOP,
  PLACE_STOPS,
  between,
  closeTo,
  lean,
  measureRests,
  measureStops,
  placeAt,
  poseAt,
  projectCase,
  restFrom,
  scrollFor,
  stopOfCase,
  wordsAt,
  type Pose,
} from "./path";
import { Renderer } from "./renderer";
import {
  CASES,
  CASE_FIRST,
  CASE_GAP,
  DISPLAYS,
  MODEL,
  SCREEN,
  screenOf,
} from "./layout";
import { Roamer, facing, inTheWay, setsOff } from "./roam";
import { type Sound } from "./sound";
import { giveUp, picked } from "~/components/view";
import { projects } from "~/data/projects";
import { write, writeDirectory } from "./sign";

// How firmly the page follows: fingers on a trackpad, a mouse wheel turned in
// steps, and nobody, when it finds its own place to rest
const FINGERS = 22;
const NOTCH = 12;
const DRIFT = 4;
const GLIDE = 9; // to a case that was clicked
// How firmly the eye follows the page: closely when the page is already gliding,
// or everything would be smoothed twice and feel loose
const FOLLOW = 18;
const TOGETHER = 60;
const VIDEO_FRAME = 40; // ms between video frames sent to the GPU

const isTall = () => window.innerHeight > window.innerWidth;
const pageEnd = () =>
  document.documentElement.scrollHeight - window.innerHeight;
const jump = (top: number) =>
  window.scrollTo({ top, behavior: "instant" as ScrollBehavior });

// Moves like something with weight: it gathers speed, and comes to rest without
// overshooting. Returns where it is and how fast it is going after this step.
function spring(
  at: number,
  speed: number,
  goal: number,
  firmness: number,
  ms: number
): [number, number] {
  const dt = ms / 1000;
  const off = at - goal;
  const pull = (speed + firmness * off) * dt;
  const fade = Math.exp(-firmness * dt);
  return [goal + (off + pull) * fade, (speed - firmness * pull) * fade];
}

// Whether there is nothing at all in a picture
function isEmpty(picture: ImageBitmap) {
  const small = document.createElement("canvas");
  small.width = small.height = 24;
  const ink = small.getContext("2d");
  if (!ink) return false;
  ink.drawImage(picture, 0, 0, 24, 24);
  return ink
    .getImageData(0, 0, 24, 24)
    .data.every((value, i) => i % 4 === 3 || value < 3);
}

// On foot, the words about a case come to whoever keeps looking at it
const LINGER = 1500; // ms
const SPEAK = 450; // ms for them to come, or go
// The model of the building, past the last of the cases: contact is there
const MODELLED = CASES;
const stopOf = (i: number) => (i === MODELLED ? LAST_STOP - 1 : stopOfCase(i));
function caseSeen({ x, z, yaw, pitch, out }: Pose, now: number | null) {
  if (out || Math.abs(pitch) > 0.7) return null;
  const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
  let [found, nearest] = [null as number | null, 10];
  for (let i = 0; i <= MODELLED; i++) {
    if (i === CASES - 1) continue; // nothing in it
    const dz = (i === MODELLED ? MODEL.z : CASE_FIRST + CASE_GAP * i) - z;
    const ahead = dz * cos - x * sin;
    const aside = Math.abs(dz * sin + x * cos);
    // Once they are there it takes more than a glance away
    if (ahead < 0.5 || ahead > nearest || aside > (i === now ? 2.4 : 1.7))
      continue;
    [found, nearest] = [i, ahead];
  }
  return found;
}

// Stepping up to a case, and the lights going down for it, both ease in and out
const STEP_IN = 8;
const DIM = 5;
const soften = (k: number) => k * k * (3 - 2 * k);
const LIFTED = 260; // ms for a page over the room to go, as .sheet[data-leaving]
const RETURN = 1000; // ms to step back onto the path

// How far the words themselves go, and what there is to press, and not the boxes
// they are in
function reachOf(element: HTMLElement) {
  const range = document.createRange();
  const reach = { left: 1e9, top: 1e9, right: 0, bottom: 0 };
  const add = ({ left, top, right, bottom, width }: DOMRect) => {
    if (!width) return;
    reach.left = Math.min(reach.left, left);
    reach.top = Math.min(reach.top, top);
    reach.right = Math.max(reach.right, right);
    reach.bottom = Math.max(reach.bottom, bottom);
  };
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    range.selectNodeContents(walker.currentNode);
    add(range.getBoundingClientRect());
  }
  element
    .querySelectorAll("button")
    .forEach((button) => add(button.getBoundingClientRect()));
  return reach;
}

// How light a picture is, all of it together
function brightness(picture: CanvasImageSource) {
  const size = 8;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const pen = canvas.getContext("2d", { willReadFrequently: true });
  if (!pen) return 0;
  pen.drawImage(picture, 0, 0, size, size);
  const { data } = pen.getImageData(0, 0, size, size);
  let sum = 0;
  for (let i = 0; i < data.length; i += 4)
    sum +=
      0.3 * (data[i] ?? 0) +
      0.59 * (data[i + 1] ?? 0) +
      0.11 * (data[i + 2] ?? 0);
  return sum / (255 * size * size);
}

// The place behind the page. It only draws while something is changing: at rest
// nothing runs at all.
export default function World() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const sightRef = useRef<HTMLDivElement>(null);
  const patchRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const place = canvas.closest<HTMLElement>(".place");
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const plates = Array.from(
      document.querySelectorAll<HTMLElement>("[data-case]")
    );
    const words = Array.from(
      document.querySelectorAll<HTMLElement>("[data-words]")
    ).map((element) => {
      const marks = (element.dataset.words ?? "0").split(" ").map(Number);
      const from = marks[0] ?? 0;
      const to = marks[1] ?? from;
      const label = !!element.closest("article, #contact");
      return { element, from, to, label, opacity: -1 };
    });
    const rail = place?.querySelector<HTMLElement>(".index");
    const shown: (Element | null)[] = [];
    const titles: (string | undefined)[] = []; // which picture that is

    let renderer: Renderer | null = null;
    let raf = 0;
    let last = 0;
    let dirty = true;
    let stopAt = measureStops();
    let videoSent = 0;
    // Where the eye is, easing toward where the page is
    let at = stopAt(window.scrollY);
    let speed = 0;
    // A wheel moves the page in steps. While one is turning, the page glides to
    // where it asked to go instead, and the words and the walk stay together.
    let glide: {
      from: number;
      to: number;
      speed: number;
      firm: number;
      loose: boolean; // and is on its way to where it will rest
    } | null = null;
    let rests = measureRests();
    // The last push: when, how hard, which way, and the hardest of this lot
    const push = { at: -1e9, size: 0, way: 1, most: 0 };

    const posters = new Map<string, HTMLImageElement>();
    function poster(src: string) {
      let image = posters.get(src);
      if (!image) {
        posters.set(src, (image = new Image()));
        image.onload = wake;
        image.src = src;
      }
      return image;
    }

    // The case someone has walked up to, where the page was when they did, and
    // how close they are by now
    let closer: { i: number; from: number } | null = null;
    let lookedAt = 0;
    let near = 0;
    let nearing = 0; // how fast
    // Once they are there the room goes dark, and what is lit in the case is all
    // there is. A mouse leans them to one side of it.
    let dusk = 0;
    let dimming = 0;
    // Somebody has pulled the cord
    let off = !!document.querySelector(".cord[data-off]");
    const mouse = { x: 0, y: 0 };
    const leaning = { x: 0, y: 0 };
    let cut = 0;
    // Somebody has left the path, and is walking about on their own. The page
    // keeps up with them. Afterwards: where they left off, and how far back they are
    let roamer: Roamer | null = null;
    let back: { from: Pose; k: number; waiting: boolean } | null = null;
    let eye: Pose | null = null; // the last thing drawn
    let foot = 0; // 0 on the path, 1 off it
    let zoom = 0;
    // With a mouse, the mouse is the head, as long as the browser lets it be.
    // Otherwise the room is pulled around by hand.
    let lockable = false;
    const locked = () => document.pointerLockElement === canvas;
    let away = false; // reading something, and coming back
    const refuse = () => void (lockable = false);
    function lock(again = false) {
      if (!lockable || locked() || !canvas) return;
      try {
        const asked = canvas.requestPointerLock() as unknown;
        // Coming back, a click will do it as well
        if (asked instanceof Promise)
          asked.catch(again ? () => undefined : refuse);
      } catch {
        if (!again) refuse();
      }
    }
    const onLock = () => {
      if (locked()) away = false;
      window.dispatchEvent(new CustomEvent("locked", { detail: locked() }));
      // Escape lets go of the mouse, and is the way back as well. Going to
      // another window is not.
      if (!locked() && roamer && !away && document.hasFocus()) leave();
      wake();
    };
    function mark() {
      sightRef.current?.toggleAttribute("data-on", !!roamer && locked());
      const ring = ringRef.current;
      if (!ring) return;
      const spot = roamer?.ring();
      ring.toggleAttribute("data-on", !!spot);
      if (!spot) return;
      ring.style.width = `${spot.w}px`;
      ring.style.height = `${spot.h}px`;
      ring.style.transform = `translate(${spot.x}px, ${spot.y}px) translate(-50%, -50%)`;
    }

    // What it sounds like. The browser only lets a page be heard from within a
    // click or a key, so it is asked for there, and made when it has arrived.
    let audio: AudioContext | null = null;
    let sound: Sound | null = null;
    let making: Promise<void> | null = null;
    let quiet = 0;
    let calm = 0; // about to be drawn in full
    let calmed = false;
    let polishing = false; // nobody has moved, and it is still getting finer
    let hushed = false;
    try {
      hushed = window.localStorage.getItem("hushed") === "1";
    } catch {
      // Then it is not remembered
    }
    function hear() {
      const on = !!roamer && !hushed && !document.hidden;
      window.clearTimeout(quiet);
      if (on) {
        try {
          audio ??= new AudioContext();
        } catch {
          return;
        }
        void audio.resume().catch(() => undefined);
        if (!sound) {
          const made = audio;
          making ??= import("./sound")
            .then(({ listen }) => listen(made))
            .then((ready) => {
              if (audio !== made) return;
              sound = ready;
              hear();
            })
            .catch((error) => console.warn("it will be silent:", error));
        }
      }
      sound?.swell(on, on ? 2.4 : 1.2);
      // Nobody is listening: it costs nothing
      if (!on)
        quiet = window.setTimeout(
          () => void audio?.suspend().catch(() => undefined),
          1600
        );
    }
    const onHush = () => {
      if (!roamer) return;
      hushed = !hushed;
      try {
        window.localStorage.setItem("hushed", hushed ? "1" : "");
      } catch {
        // Then it is not remembered
      }
      tellHushed();
      hear();
    };
    const tellHushed = () =>
      window.dispatchEvent(new CustomEvent("hushed", { detail: hushed }));

    function setLoose(on: boolean) {
      hear();
      if (on) tellHushed();
      place?.toggleAttribute("data-loose", on);
      window.dispatchEvent(new CustomEvent("loose", { detail: on }));
      dirty = true;
      wake();
    }
    function roam() {
      if (roamer || !renderer || !eye) return;
      if (at < AFOOT.from - 0.05 || at > AFOOT.to + 0.05) return;
      look(null);
      window.clearTimeout(cut);
      place?.removeAttribute("data-cut");
      near = nearing = speed = 0;
      glide = back = null;
      roamer = new Roamer(eye, renderer.posts);
      // Whatever they were reading stays, for as long as they look at it
      const i = caseSeen(eye, null);
      const reading = words.some(
        (line) =>
          line.label &&
          i !== null &&
          line.from === stopOf(i) &&
          line.opacity === 1
      );
      if (reading) Object.assign(gaze, { i, since: -1e9, said: i, k: 1 });
      tellRegard();
      roamer.onTread = (kind, force) => {
        if (!hushed) sound?.step(kind, force);
      };
      setLoose(true);
      lockable = window.matchMedia("(hover: hover)").matches;
      lock();
    }
    // Back to the path: a few steps, or a cut if there is something in the way.
    // Returns whether it was a cut.
    function leave(rest = true) {
      if (!roamer) return false;
      const from = roamer.pose;
      const path = poseAt(at, isTall());
      roamer = null;
      grip = null;
      forget();
      if (locked()) document.exitPointerLock();
      const blocked = inTheWay(from, path) || Math.abs(from.z - path.z) > 12;
      if (!still) back = { from, k: 0, waiting: blocked };
      if (rest) {
        const y = window.scrollY;
        // Standing at a case is being at that case, however close they got
        const i = Math.ceil((from.z - CASE_FIRST) / CASE_GAP);
        const near = !from.out && i >= 0 && i < CASES - 1;
        const mark =
          near && CASE_FIRST + i * CASE_GAP - from.z < 9
            ? document.querySelector(`[data-stop="${stopOfCase(i)}"]`)
            : from.out
            ? document.querySelector('[data-stop="1"]')
            : null;
        const to = mark
          ? mark.getBoundingClientRect().top + y
          : restFrom(rests, y, 1, window.innerHeight);
        if (still) jump(to);
        else if (Math.abs(to - y) > 1)
          glide = { from: y, to, speed: 0, firm: DRIFT, loose: true };
      }
      if (blocked && !still) {
        place?.setAttribute("data-cut", "");
        window.clearTimeout(cut);
        cut = window.setTimeout(() => {
          back = null;
          dirty = true;
          place?.removeAttribute("data-cut");
          wake();
        }, 320);
      }
      setLoose(false);
      return blocked;
    }
    const onRoam = () => void (roamer ? leave() : roam());
    const tellMoved = () => window.dispatchEvent(new Event("moved"));

    // A hand on the room: pulled it turns the head. A finger that only taps
    // points at somewhere to go; a mouse has keys for that.
    let grip: { id: number; x: number; y: number; pulled: boolean } | null =
      null;
    // The right button looks closer for as long as it is held, and the button on a
    // phone until it is pressed again
    function closeUp(on: boolean) {
      if (!roamer) return;
      roamer.zooming = on;
      window.dispatchEvent(new CustomEvent("zoomed", { detail: on }));
      wake();
    }
    const onZoom = () => closeUp(!roamer?.zooming);
    const onMouse = (event: MouseEvent) => {
      if (event.button === 2) closeUp(event.type === "mousedown");
    };
    const onMenu = (event: Event) => {
      if (roamer) event.preventDefault();
    };
    const onDown = (event: PointerEvent) => {
      if (!roamer || grip || event.button || covered()) return;
      const on = event.target as Element | null;
      if (!on?.closest(".place") || on.closest("a, button, nav")) return;
      const { pointerId: id, clientX: x, clientY: y } = event;
      grip = { id, x, y, pulled: false };
      if (event.pointerType === "mouse") lock();
    };
    const onPull = (event: PointerEvent) => {
      if (!roamer) return;
      if (locked()) {
        roamer.look(event.movementX, event.movementY);
        dirty = true;
        return wake();
      }
      if (grip?.id !== event.pointerId) return;
      const [dx, dy] = [event.clientX - grip.x, event.clientY - grip.y];
      if (!grip.pulled && Math.hypot(dx, dy) < 6) return;
      grip = { ...grip, x: event.clientX, y: event.clientY, pulled: true };
      roamer.drag(dx, dy);
      dirty = true;
      wake();
    };
    const onUp = (event: PointerEvent) => {
      if (grip?.id !== event.pointerId) return;
      const tap = event.type === "pointerup" && event.pointerType !== "mouse";
      if (roamer && tap && !grip.pulled) {
        roamer.point(event.clientX, event.clientY);
        tellMoved();
        wake();
      }
      grip = null;
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (roamer?.press(event.code, false, event.shiftKey)) wake();
    };
    const onBlur = () => {
      roamer?.letGo();
      wake();
    };

    function look(i: number | null) {
      closer = i === null ? null : { i, from: window.scrollY };
      if (i !== null) {
        lookedAt = i;
        // Clicked while still arriving: finish the walk as well, or the words
        // are left halfway up the page
        const label = plates[i]?.closest("article");
        if (closer && label && renderer) {
          const top = label.getBoundingClientRect().top + window.scrollY;
          const rest = top + label.offsetHeight - window.innerHeight;
          const to = Math.min(Math.max(window.scrollY, top), rest);
          if (Math.abs(to - window.scrollY) > 1) {
            closer.from = to;
            if (still) jump(to);
            else
              glide = {
                from: window.scrollY,
                to,
                speed: 0,
                firm: GLIDE,
                loose: true,
              };
          }
        }
      }
      plates.forEach((plate, k) =>
        plate.setAttribute("aria-pressed", String(k === i))
      );
      wake();
    }
    const onInspect = (event: Event) => {
      const i = (event as CustomEvent<number>).detail;
      // From one case straight to the next would go through the glass
      look(closer?.i === i || (near > 0 && lookedAt !== i) ? null : i);
    };
    // Somewhere further along. A short way is walked; a long one is cut short, and
    // only the last few steps are walked.
    const onGoto = (event: Event) => {
      const stop = (event as CustomEvent<number>).detail;
      const mark = document.querySelector(`[data-stop="${stop}"]`);
      if (!mark) return;
      const blocked = leave(false);
      const to = Math.min(
        mark.getBoundingClientRect().top + window.scrollY,
        pageEnd() - 2
      );
      if (closer) look(null);
      if (!renderer || still) return jump(to);
      const walk = (speed = 0) => {
        glide = {
          from: window.scrollY,
          to,
          speed,
          firm: DRIFT,
          loose: true,
        };
        wake();
      };
      window.clearTimeout(cut);
      const way = to - window.scrollY;
      if (Math.abs(way) < window.innerHeight * 2.5 && !blocked) return walk();
      // Setting off, and arriving, both already moving
      const ahead = Math.sign(way) * window.innerHeight;
      glide = {
        from: window.scrollY,
        to: Math.min(Math.max(window.scrollY + ahead * 0.5, 0), pageEnd() - 2),
        speed: glide?.speed ?? 0,
        firm: DRIFT,
        loose: true,
      };
      wake();
      place?.setAttribute("data-cut", "");
      cut = window.setTimeout(() => {
        back = null;
        jump(Math.max(to - Math.sign(way) * window.innerHeight * 0.6, 0));
        at = stopAt(window.scrollY);
        speed = near = nearing = 0;
        place?.removeAttribute("data-cut");
        walk(ahead * 0.8);
      }, 320);
    };
    // The list at the side, pulled along: 2.5 is half way between two places
    const onScrub = (event: Event) => {
      const k = (event as CustomEvent<number>).detail;
      leave(false);
      const top = (i: number) => {
        const stop = PLACE_STOPS[Math.min(i, PLACE_STOPS.length - 1)] ?? 0;
        const mark = document.querySelector(`[data-stop="${stop}"]`);
        return (mark?.getBoundingClientRect().top ?? 0) + window.scrollY;
      };
      const i = Math.floor(k);
      const to = top(i) + (top(i + 1) - top(i)) * (k - i);
      if (closer) look(null);
      if (!renderer || still) return jump(to);
      glide = {
        from: glide?.from ?? window.scrollY,
        to,
        speed: glide?.speed ?? 0,
        firm: FINGERS,
        loose: true,
      };
      wake();
    };
    const onLights = (event: Event) => {
      off = !(event as CustomEvent<boolean>).detail;
      wake();
    };
    const onKey = (event: KeyboardEvent) => {
      if (covered()) return;
      const plain = !event.metaKey && !event.ctrlKey && !event.altKey;
      if (plain && !roamer && setsOff(event.code)) roam();
      if (roamer && plain) {
        if (event.key === "Escape") return void leave();
        if (event.code === "KeyM" && !event.repeat) return onHush();
        const nth = "E12345".indexOf(event.code.replace(/^(Key|Digit)/, ""));
        if (nth >= 0 && /^(KeyE|Digit\d)$/.test(event.code)) {
          event.preventDefault();
          // 1 is the same as E
          if (!event.repeat) interact(Math.max(nth - 1, 0));
          return;
        }
        if (roamer.press(event.code, true, event.shiftKey)) tellMoved();
        else if (!/^(PageUp|PageDown|Home|End)$/.test(event.key)) return;
        event.preventDefault();
        return wake();
      }
      if (event.key === "Escape" && closer) return look(null);
      if (!renderer || still || event.defaultPrevented) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const down = { ArrowDown: 1, ArrowUp: -1 }[event.key];
      const next = { PageDown: 1, PageUp: -1, " ": event.shiftKey ? -1 : 1 }[
        event.key
      ];
      const busy = (event.target as Element | null)?.closest?.(
        "a, button, input, textarea, select"
      );
      if (down) shove(down * 110, event.timeStamp);
      else if (next && !(busy && event.key === " ")) {
        if (closer) look(null);
        // To the next place, or the one before
        const y = glide?.to ?? window.scrollY;
        const to =
          next > 0
            ? rests.find(({ from }) => from > y + 2)?.from
            : rests.filter(({ from }) => from < y - 2).pop()?.from;
        if (to === undefined) return;
        glide = {
          from: glide?.from ?? window.scrollY,
          to,
          speed: glide?.speed ?? 0,
          firm: DRIFT,
          loose: true,
        };
        wake();
      } else return;
      event.preventDefault();
    };

    // Unpacking a large picture takes longer than a frame, so it is done out of
    // the way, and only one is hung up at a time
    const unpacking = new WeakMap<
      HTMLImageElement,
      ImageBitmap | "busy" | "plain"
    >();
    let hung = false;
    function unpacked(media: HTMLImageElement) {
      if (typeof createImageBitmap !== "function") return media;
      const ready = unpacking.get(media);
      if (ready === "busy") return null;
      if (ready === "plain") return media;
      if (ready) {
        if (hung) {
          wake();
          return null;
        }
        hung = true;
        unpacking.delete(media);
        return ready;
      }
      unpacking.set(media, "busy");
      // Some browsers say a picture is here before they have unpacked it, and hand
      // over a black one. The one before it stays up until this one is real.
      media
        .decode()
        .then(() => createImageBitmap(media))
        .then((bitmap) => {
          const empty = isEmpty(bitmap);
          if (empty) bitmap.close();
          unpacking.set(media, empty ? "plain" : bitmap);
        })
        .catch(() => unpacking.set(media, "plain"))
        .finally(wake);
      return null;
    }

    // A new picture arrives with a movement. Another frame of the same one, or
    // its film after its still, does not.
    function show(
      i: number,
      media: HTMLImageElement | HTMLVideoElement,
      title: string
    ) {
      let source: typeof media | ImageBitmap | null = media;
      if (media instanceof HTMLImageElement) {
        source = unpacked(media);
        if (!source) return;
      }
      const turn = !still && !!titles[i] && titles[i] !== title;
      renderer?.setWork(i, source, turn);
      if (source !== media) (source as ImageBitmap).close();
      if (renderer) {
        shown[i] = media;
        titles[i] = title;
      }
      dirty = true;
    }

    // Moves whatever each project is showing into its case, and keeps the
    // clickable element over the glass it is under. Returns whether a video is
    // playing.
    function tend(now: number, pose: Pose) {
      const due = now - videoSent > VIDEO_FRAME;
      hung = false;
      let playing = false;
      plates.forEach((plate, i) => {
        const media = plate.querySelector<HTMLImageElement | HTMLVideoElement>(
          "img, video"
        );
        if (media instanceof HTMLVideoElement) {
          // A still until someone comes near enough to need the film
          if (Math.abs(at - stopOfCase(i) - 0.5) < 3) media.preload = "auto";
          if (media.readyState < 2) {
            const still = poster(media.poster);
            if (still.naturalWidth && shown[i] !== still) {
              show(i, still, media.src);
            }
          }
          const close = !still && Math.abs(at - stopOfCase(i) - 0.5) < 1.1;
          if (close && media.paused) media.play().catch(() => undefined);
          else if (!close && !media.paused) media.pause();
          playing ||= close;
          if (
            media.readyState >= 2 &&
            (shown[i] !== media || (due && !media.paused))
          ) {
            show(i, media, media.src);
            videoSent = now;
          }
        } else if (media?.complete && media.naturalWidth) {
          if (shown[i] !== media) {
            show(i, media, media.src);
          }
        }
        const rect = renderer && projectCase(i, pose);
        plate.style.visibility = renderer && !rect ? "hidden" : "";
        if (rect) {
          plate.style.transform = `translate(${rect.left}px, ${rect.top}px)`;
          plate.style.width = `${rect.width}px`;
          plate.style.height = `${rect.height}px`;
        }
      });
      return playing;
    }

    // They grow and shrink about the middle of the screen, wherever they are on it
    function centre() {
      words.forEach(({ element }) => {
        const { offsetLeft, offsetTop, offsetParent } = element;
        const box = offsetParent?.matches(".stand")
          ? (offsetParent as HTMLElement)
          : null;
        const x = window.innerWidth / 2 - offsetLeft - (box?.offsetLeft ?? 0);
        const y = window.innerHeight / 2 - offsetTop - (box?.offsetTop ?? 0);
        element.style.transformOrigin = `${x}px ${y}px`;
      });
    }

    // What they are looking at on foot, since when, and how far its words have come
    const gaze = {
      i: null as number | null,
      since: 0,
      said: null as number | null,
      k: 0,
    };
    let patience = 0;
    let returning = 0;
    // True while words are on their way
    function tellRegard() {
      if (gaze.k === 0) return place?.removeAttribute("data-regard");
      const at = gaze.said === MODELLED ? "contact" : "case";
      if (place && place.dataset.regard !== at) place.dataset.regard = at;
    }
    // E opens what the words are about, and the numbers the rest of what is there.
    // Before there are any words it asks for them.
    function interact(nth: number) {
      if (gaze.k === 0 || gaze.said === null) {
        if (nth || gaze.i === null) return;
        gaze.since = -1e9;
        return wake();
      }
      const link = told?.querySelectorAll("a")[nth];
      if (!link) return;
      roamer?.letGo();
      if (!link.target && link.protocol !== "mailto:") {
        // A page over the room, and a mouse to read it with
        away = true;
        if (locked()) document.exitPointerLock();
      }
      link.click();
    }
    const onResume = () => {
      if (away && roamer) lock(true);
      away = false;
      last = 0;
      // The room is as they left it. Drawing it again can wait until the page over
      // it has gone: both at once is what makes it stutter.
      window.clearTimeout(returning);
      if (canvas.hasAttribute("data-ready"))
        returning = window.setTimeout(wake, LIFTED);
      else wake();
    };
    function regard(pose: Pose, now: number, ms: number) {
      const i = caseSeen(pose, gaze.i);
      if (i !== gaze.i) {
        gaze.i = i;
        gaze.since = now;
        window.clearTimeout(patience);
        // Nobody may move until then, and nothing would be drawn
        if (i !== null) patience = window.setTimeout(wake, LINGER + 20);
      }
      const due = i !== null && now - gaze.since >= LINGER ? i : null;
      if (gaze.k === 0) gaze.said = due;
      const goal = gaze.said !== null && gaze.said === (due ?? i) ? 1 : 0;
      const before = gaze.k;
      const by = still ? 1 : ms / SPEAK;
      gaze.k = goal ? Math.min(gaze.k + by, 1) : Math.max(gaze.k - by, 0);
      tellRegard();
      return gaze.k !== before || (gaze.k === 0 && due !== null);
    }
    // On foot there may be anything behind the words. They are all black or all
    // white, whichever suits most of it, over a patch of the room that is out of
    // focus and leans the other way (.patch in globals.css).
    let told: HTMLElement | null = null;
    let reach = { left: 0, top: 0, right: 0, bottom: 0 };
    let pale = false;
    function copy() {
      const patch = patchRef.current;
      if (!told || !patch) return;
      reach = reachOf(told);
      patch.style.left = `${reach.left}px`;
      patch.style.top = `${reach.top}px`;
      patch.style.width = `${reach.right - reach.left}px`;
      patch.style.height = `${reach.bottom - reach.top}px`;
    }
    const dim = new WeakMap<Element, boolean>();
    function isDim(media: Element) {
      let is = dim.get(media);
      if (is === undefined) {
        const still =
          media instanceof HTMLVideoElement ? poster(media.poster) : media;
        if (!(still instanceof HTMLImageElement) || !still.naturalWidth)
          return true;
        dim.set(media, (is = brightness(still) < 0.5));
      }
      return is;
    }
    // How much of what is behind them is a dark screen: everything else is pale
    function shade(i: number) {
      const media = shown[i];
      if (!roamer || !media || !isDim(media)) return 0;
      const shape =
        media instanceof HTMLVideoElement
          ? media.videoWidth / media.videoHeight
          : media instanceof HTMLImageElement
          ? media.naturalWidth / media.naturalHeight
          : 1.5;
      const main = screenOf(i, shape || 1.5);
      const more = DISPLAYS[i]?.more ?? [];
      const all = (reach.right - reach.left) * (reach.bottom - reach.top);
      return [main, ...more].reduce((sum, screen) => {
        const z = CASE_FIRST + CASE_GAP * i + (screen.z ?? SCREEN.z);
        const at = roamer?.frame(screen, z) ?? reach;
        const w =
          Math.min(at.right, reach.right) - Math.max(at.left, reach.left);
        const h =
          Math.min(at.bottom, reach.bottom) - Math.max(at.top, reach.top);
        return sum + (Math.max(w, 0) * Math.max(h, 0)) / Math.max(all, 1);
      }, 0);
    }
    function tell(element: HTMLElement | null, opacity = 0) {
      const fresh = element !== told;
      if (fresh) {
        told?.removeAttribute("data-pale");
        told = element;
        pale = false;
        copy();
      }
      const patch = patchRef.current;
      if (patch) patch.style.opacity = String(opacity);
      if (!element || gaze.said === null) return;
      // Once it has turned it takes more to turn it back
      const dark = gaze.said === MODELLED ? 0 : shade(gaze.said);
      const now = dark > (pale ? 0.35 : 0.5);
      if (now === pale && !fresh) return;
      pale = now;
      element.toggleAttribute("data-pale", pale);
      patch?.toggleAttribute("data-pale", pale);
    }

    function forget() {
      window.clearTimeout(patience);
      tell(null);
      Object.assign(gaze, { i: null, said: null, k: 0 });
      tellRegard();
    }

    function speak(stop: number) {
      const said = roamer && gaze.k > 0 ? gaze.said : null;
      const about = words.find(
        (line) => said !== null && line.label && line.from === stopOf(said)
      );
      for (const line of words) {
        const { opacity, scale } =
          said !== null && line.label
            ? { opacity: line === about ? soften(gaze.k) : 0, scale: 1 }
            : wordsAt(stop, line.from, line.to);
        if (opacity === line.opacity) continue;
        line.opacity = opacity;
        const { element } = line;
        const moving = opacity > 0 && opacity < 1;
        element.style.opacity = String(opacity);
        element.style.transform = moving ? `scale(${scale})` : "";
        element.style.willChange = moving ? "transform, opacity" : "";
        element.toggleAttribute("data-away", opacity < 0.5);
      }
      tell(about?.element ?? null, soften(gaze.k));
    }

    // The keyboard can get to words that are not there yet: go to them
    const onFocus = (event: FocusEvent) => {
      const at = (event.target as Element | null)?.closest<HTMLElement>(
        "[data-words][data-away]"
      );
      const line = at && words.find(({ element }) => element === at);
      if (line) {
        window.dispatchEvent(new CustomEvent("goto", { detail: line.from }));
      }
    };

    function frame(now: number) {
      raf = 0;
      try {
        const from = Math.max(at, stopAt(window.scrollY));
        if (renderer && !renderer.ready(from > 1.2)) {
          const here = renderer.progress(from > 1.2);
          place?.style.setProperty("--here", here.toFixed(2));
          return wake();
        }
      } catch (error) {
        fail(error);
      }
      const elapsed = last ? now - last : 0;
      last = now;

      const step = Math.min(elapsed || 16, 50);
      const end = pageEnd();
      let walking = false;
      let along: number | null = null;
      if (roamer) {
        roamer.foot = foot;
        walking = roamer.step(step);
        const { x, z, yaw } = roamer.pose;
        sound?.place(x, z, yaw, dusk, roamer.out);
        // The page is wherever they are
        // Out there is the car park, whichever side of the building it is
        along = scrollFor(roamer.out ? Math.min(z, 8) : z, stopAt, isTall());
        if (Math.abs(window.scrollY - along) > 1) jump(along);
        if (walking) dirty = true;
      }
      // Something else moved the page: a key, a link, the scroll bar
      if (glide && Math.abs(window.scrollY - glide.from) > 2) glide = null;
      if (glide && !glide.loose) {
        // Nobody is pushing any more, or it is only the trackpad running out
        const spent = push.most > 20 && push.size < 2.5;
        if (now - push.at > 110 || spent) {
          const lap = Math.floor(glide.to / end) * end;
          const y = glide.to - lap;
          const to = restFrom(rests, y, push.way, window.innerHeight);
          if (to !== y) glide.firm = DRIFT;
          glide.to = to + lap;
          glide.loose = true;
        }
      }
      if (glide) {
        [glide.from, glide.speed] = spring(
          glide.from,
          glide.speed,
          glide.to,
          glide.firm,
          step
        );
        if (
          Math.abs(glide.to - glide.from) < 0.4 &&
          Math.abs(glide.speed) < 12
        ) {
          glide.from = glide.to;
        }
        // The end of the page is its beginning, both ways
        const lap = glide.from >= end ? -1 : glide.from < 0 ? 1 : 0;
        glide.from += lap * end;
        glide.to += lap * end;
        at += lap * LAST_STOP;
        jump(glide.from);
      } else if (!roamer && window.scrollY >= end - 1 && renderer) {
        jump(0);
        at -= LAST_STOP;
      }

      // With reduced motion the walk becomes a series of cuts
      const goal = stopAt(along ?? (glide ? glide.from : window.scrollY));
      const gliding =
        glide !== null && (glide.from !== glide.to || !glide.loose);
      if (!gliding) glide = null;
      const before = at;
      if (closer && !glide && Math.abs(window.scrollY - closer.from) > 60)
        look(null);
      const nearGoal = closer ? 1 : 0;
      if (near !== nearGoal) {
        if (still) near = nearGoal;
        else [near, nearing] = spring(near, nearing, nearGoal, STEP_IN, step);
        if (Math.abs(nearGoal - near) < 0.001 && Math.abs(nearing) < 0.01) {
          near = nearGoal;
          nearing = 0;
        }
        dirty = true;
      }
      const nightfall = off || closer ? 1 : 0;
      if (dusk !== nightfall) {
        if (still) dusk = nightfall;
        else [dusk, dimming] = spring(dusk, dimming, nightfall, DIM, step);
        if (Math.abs(nightfall - dusk) < 0.002 && Math.abs(dimming) < 0.01) {
          dusk = nightfall;
          dimming = 0;
        }
        place?.toggleAttribute("data-dusk", !!renderer && dusk > 0.35);
        dirty = true;
      }
      let swaying = false;
      if (near && !still) {
        const pace = 1 - Math.exp(-step / 160);
        for (const k of ["x", "y"] as const) {
          const off = mouse[k] - leaning[k];
          if (Math.abs(off) < 0.001) continue;
          leaning[k] += off * pace;
          swaying = dirty = true;
        }
      }
      if (roamer) at = goal;
      else if (still) at = Math.round(goal);
      else {
        [at, speed] = spring(
          at,
          speed,
          goal,
          gliding ? TOGETHER : FOLLOW,
          step
        );
        if (Math.abs(goal - at) < 0.0004 && Math.abs(speed) < 0.004) {
          at = goal;
          speed = 0;
        }
      }
      if (at !== before) dirty = true;
      // Still finishing the last lap
      const stop =
        at < 0 ? at + LAST_STOP : at > LAST_STOP ? at - LAST_STOP : at;
      const path = poseAt(stop, isTall());
      if (back && !back.waiting) {
        back.k = Math.min(back.k + step / RETURN, 1);
        if (back.k === 1) back = null;
        dirty = true;
      }
      // Put back gently, wherever they stopped looking closely
      if (roamer) zoom = roamer.zoom;
      else if (zoom) {
        zoom = back && zoom > 0.002 ? zoom * Math.exp(-step / 70) : 0;
        dirty = true;
      }
      const was = foot;
      if (roamer) {
        foot += (1 - foot) * (still ? 1 : 1 - Math.exp(-step / 170));
        if (foot > 0.998) foot = 1;
      } else if (!back) foot = 0;
      else if (!back.waiting) foot = Math.min(foot, 1 - soften(back.k));
      if (foot !== was) dirty = true;
      const pose = roamer
        ? still
          ? { ...roamer.pose }
          : roamer.seen
        : back
        ? between({ ...back.from, yaw: facing(back.from.yaw) }, path, back.k)
        : near
        ? between(
            path,
            lean(closeTo(lookedAt, isTall()), lookedAt, leaning.x, leaning.y),
            near
          )
        : path;

      const telling = !!roamer && regard(pose, now, step);
      if (telling) dirty = true;
      const playing = tend(now, pose);
      const swinging = renderer?.swing(pose, step, still) ?? false;
      const turning = (renderer?.turn(step) ?? false) || swinging;
      if (turning) dirty = true;
      eye = pose;
      const resting =
        (!walking &&
          !telling &&
          !back &&
          foot === (roamer ? 1 : 0) &&
          at === goal &&
          !gliding &&
          near === nearGoal &&
          dusk === nightfall &&
          !swaying) ||
        (still && !walking);
      if (dirty && renderer) {
        // Near the end of the path the air thickens, but not for them
        const air = roamer ? Math.min(stop, LAST_STOP - 1.4) : stop;
        // Standing still it is drawn in full, but not in the middle of a step
        const settled = resting && !turning;
        window.clearTimeout(calm);
        const soon = settled && renderer.coarse && !calmed;
        if (soon)
          calm = window.setTimeout(() => {
            calmed = dirty = true;
            wake();
          }, 180);
        calmed = false;
        renderer.draw(
          pose,
          air,
          soon ? 0 : settled ? null : elapsed,
          dusk,
          foot,
          zoom
        );
        canvas?.setAttribute("data-ready", "");
        if (!place?.hasAttribute("data-world")) {
          place?.setAttribute("data-world", "");
          // The lights may have been off when the graphics were lost
          place?.toggleAttribute("data-dusk", dusk > 0.35);
          centre();
          // The small screens are far away, and can wait
          renderer.setMore(() => {
            dirty = true;
            wake();
          });
        }
        speak(stop);
        dirty = false;
        if (renderer.struggling && !roamer && giveUp("slow", nearby())) return;
        polishing = settled && !soon && !playing;
      } else if (polishing && renderer) polishing = renderer.polish();
      mark();
      // The list at the side follows along
      rail?.style.setProperty("--at", placeAt(stop).toFixed(3));
      if (!resting || playing || turning || polishing) wake();
      else last = 0;
    }

    // Something is being read on top of the room
    const covered = () => !!canvas.closest("[inert]");
    function wake() {
      if (!raf && !covered()) raf = requestAnimationFrame(frame);
    }

    function onWheel(event: WheelEvent) {
      if (covered()) return;
      if (!renderer || (still && !roamer)) return;
      if (!event.cancelable || event.ctrlKey) return;
      if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
      event.preventDefault();
      const unit = [1, 32, window.innerHeight][event.deltaMode] ?? 1;
      if (event.deltaY && roamer) {
        roamer.push(event.deltaY * unit);
        tellMoved();
        wake();
      } else if (event.deltaY) shove(event.deltaY * unit, event.timeStamp);
    }

    function shove(by: number, now: number) {
      const size = Math.abs(by);
      const running = now - push.at < 50;
      push.most = running ? Math.max(push.most, size) : size;
      push.at = now;
      push.size = size;
      // A trackpad goes on for a while after the fingers have left it
      if (glide?.loose && running && push.most > 20 && size < 4) return;
      if (closer) look(null);
      push.way = Math.sign(by);
      if (!glide || glide.loose) {
        const from = glide?.from ?? window.scrollY;
        const speed = glide?.speed ?? 0;
        glide = { from, to: from, speed, firm: NOTCH, loose: false };
      }
      glide.firm = running ? FINGERS : NOTCH;
      glide.to += by;
      wake();
    }

    function onMove(event: PointerEvent) {
      if (event.pointerType !== "mouse") return;
      mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
      mouse.y = 1 - (event.clientY / window.innerHeight) * 2;
      if (near) wake();
    }

    function onResize() {
      stopAt = measureStops();
      rests = measureRests();
      renderer?.resize();
      centre();
      copy();
      dirty = true;
      wake();
    }

    // Where that is on the 2D page
    function nearby() {
      const i = Math.floor((at - stopOfCase(0) + 0.5) / 2);
      const slug = i < 0 ? null : projects[i]?.slug;
      return slug ? `#${slug}` : at > LAST_STOP - 2 ? "#contact" : "";
    }

    // The 2D page is a fine place to be too. For whoever wants the room regardless
    // there is the CSS fog behind the canvas.
    function fail(error: unknown) {
      console.warn("the place could not be drawn:", error);
      renderer = null;
      // Nothing is coming any more
      if (!giveUp("none", nearby())) place?.setAttribute("data-bare", "");
    }

    function start() {
      try {
        renderer = new Renderer(canvas as HTMLCanvasElement, picked() === "3d");
      } catch (error) {
        fail(error);
      }
      if (renderer)
        renderer.onArrive = () => {
          dirty = true;
          wake();
        };
      shown.length = 0;
      titles.length = 0;
      dirty = true;
      wake();
      // The stands say what the labels on the page say, in the same type
      void document.fonts.ready.then(() => {
        plates.forEach((plate, i) => {
          const label = plate.closest("article");
          if (label) renderer?.setSign(i, write(label, i));
        });
        const list = place?.querySelector<HTMLElement>(".directory");
        if (list) {
          renderer?.setDirectory(writeDirectory(list));
          place?.setAttribute("data-directory", "");
        }
        dirty = true;
        wake();
      });
    }

    function onLost(event: Event) {
      event.preventDefault();
      renderer = null;
      roamer = back = null;
      forget();
      setLoose(false);
      place?.removeAttribute("data-world");
      place?.removeAttribute("data-dusk");
      plates.forEach((plate) => plate.removeAttribute("style"));
      words.forEach((line) => {
        line.opacity = -1;
        line.element.removeAttribute("style");
        line.element.removeAttribute("data-away");
      });
    }

    // Let the words paint before the shaders compile
    const boot = window.setTimeout(start, 0);
    const observer = new ResizeObserver(() => {
      stopAt = measureStops();
      rests = measureRests();
      wake();
    });
    observer.observe(document.body);
    window.addEventListener("scroll", wake, { passive: true });
    window.addEventListener("resume", onResume);
    window.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("resize", onResize);
    window.addEventListener("inspect", onInspect);
    window.addEventListener("lights", onLights);
    window.addEventListener("goto", onGoto);
    window.addEventListener("scrub", onScrub);
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    window.addEventListener("roam", onRoam);
    window.addEventListener("zoom", onZoom);
    window.addEventListener("hush", onHush);
    document.addEventListener("visibilitychange", hear);
    window.addEventListener("mousedown", onMouse);
    window.addEventListener("mouseup", onMouse);
    window.addEventListener("contextmenu", onMenu);
    document.addEventListener("pointerlockchange", onLock);
    document.addEventListener("pointerlockerror", refuse);
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onPull);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    place?.addEventListener("focusin", onFocus);
    // Media events do not bubble, but they can be caught on the way down
    place?.addEventListener("load", wake, true);
    place?.addEventListener("loadeddata", wake, true);
    canvas.addEventListener("webglcontextlost", onLost);
    canvas.addEventListener("webglcontextrestored", start);

    return () => {
      window.clearTimeout(boot);
      window.clearTimeout(returning);
      window.clearTimeout(calm);
      forget();
      cancelAnimationFrame(raf);
      observer.disconnect();
      window.removeEventListener("scroll", wake);
      window.removeEventListener("resume", onResume);
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("inspect", onInspect);
      window.removeEventListener("lights", onLights);
      window.removeEventListener("goto", onGoto);
      window.removeEventListener("scrub", onScrub);
      window.clearTimeout(cut);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("roam", onRoam);
      window.removeEventListener("zoom", onZoom);
      window.removeEventListener("hush", onHush);
      document.removeEventListener("visibilitychange", hear);
      window.clearTimeout(quiet);
      sound?.swell(false, 0);
      void audio?.close();
      audio = sound = null;
      window.removeEventListener("mousedown", onMouse);
      window.removeEventListener("mouseup", onMouse);
      window.removeEventListener("contextmenu", onMenu);
      if (locked()) document.exitPointerLock();
      document.removeEventListener("pointerlockchange", onLock);
      document.removeEventListener("pointerlockerror", refuse);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onPull);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      place?.removeEventListener("focusin", onFocus);
      place?.removeEventListener("load", wake, true);
      place?.removeEventListener("loadeddata", wake, true);
      place?.removeAttribute("data-world");
      place?.removeAttribute("data-bare");
      place?.removeAttribute("data-dusk");
      place?.removeAttribute("data-loose");
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", start);
      renderer?.dispose();
    };
  }, []);

  return (
    <>
      <canvas ref={canvasRef} aria-hidden className="world" />
      <div ref={ringRef} aria-hidden className="ring-mark" />
      <div ref={sightRef} aria-hidden className="sight" />
      <div ref={patchRef} aria-hidden className="patch" />
    </>
  );
}
