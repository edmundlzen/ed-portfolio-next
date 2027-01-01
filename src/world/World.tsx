import { useEffect, useRef } from "react";
import {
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
  stopOfCase,
  wordsAt,
  type Pose,
} from "./path";
import { Renderer } from "./renderer";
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

// Stepping up to a case, and the lights going down for it, both ease in and out
const STEP_IN = 8;
const DIM = 5;

// The place behind the page. It only draws while something is changing: at rest
// nothing runs at all.
export default function World() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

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
      return { element, from, to, opacity: -1 };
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
      if (Math.abs(way) < window.innerHeight * 2.5) return walk();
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

    // A new picture arrives with a movement. Another frame of the same one, or
    // its film after its still, does not.
    function show(
      i: number,
      media: HTMLImageElement | HTMLVideoElement,
      title: string
    ) {
      const turn = !still && !!titles[i] && titles[i] !== title;
      renderer?.setWork(i, media, turn);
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

    function speak(stop: number) {
      for (const line of words) {
        const { opacity, scale } = wordsAt(stop, line.from, line.to);
        if (opacity === line.opacity) continue;
        line.opacity = opacity;
        const { element } = line;
        const moving = opacity > 0 && opacity < 1;
        element.style.opacity = String(opacity);
        element.style.transform = moving ? `scale(${scale})` : "";
        element.style.willChange = moving ? "transform, opacity" : "";
        element.toggleAttribute("data-away", opacity < 0.5);
      }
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
        if (renderer && !renderer.ready()) return wake();
      } catch (error) {
        fail(error);
      }
      const elapsed = last ? now - last : 0;
      last = now;

      const step = Math.min(elapsed || 16, 50);
      const end = pageEnd();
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
      } else if (window.scrollY >= end - 1 && renderer) {
        jump(0);
        at -= LAST_STOP;
      }

      // With reduced motion the walk becomes a series of cuts
      const goal = stopAt(glide ? glide.from : window.scrollY);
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
      if (still) at = Math.round(goal);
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
      const pose = near
        ? between(
            path,
            lean(closeTo(lookedAt, isTall()), lookedAt, leaning.x, leaning.y),
            near
          )
        : path;

      const playing = tend(now, pose);
      const turning = renderer?.turn(step) ?? false;
      if (turning) dirty = true;
      const resting =
        (at === goal &&
          !gliding &&
          near === nearGoal &&
          dusk === nightfall &&
          !swaying) ||
        still;
      if (dirty && renderer) {
        renderer.draw(pose, stop, resting && !turning ? null : elapsed, dusk);
        canvas?.setAttribute("data-ready", "");
        if (!place?.hasAttribute("data-world")) {
          place?.setAttribute("data-world", "");
          centre();
        }
        speak(stop);
        dirty = false;
      }
      // The list at the side follows along
      rail?.style.setProperty("--at", placeAt(stop).toFixed(3));
      if (!resting || playing || turning) wake();
      else last = 0;
    }

    // Something is being read on top of the room
    const covered = () => !!canvas.closest("[inert]");
    function wake() {
      if (!raf && !covered()) raf = requestAnimationFrame(frame);
    }

    function onWheel(event: WheelEvent) {
      if (covered()) return;
      if (!renderer || still || !event.cancelable || event.ctrlKey) return;
      if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
      event.preventDefault();
      const unit = [1, 32, window.innerHeight][event.deltaMode] ?? 1;
      if (event.deltaY) shove(event.deltaY * unit, event.timeStamp);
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
      dirty = true;
      wake();
    }

    // The CSS fog behind the canvas is a fine place to be too
    function fail(error: unknown) {
      console.warn("the place could not be drawn:", error);
      renderer = null;
    }

    function start() {
      try {
        renderer = new Renderer(canvas as HTMLCanvasElement);
      } catch (error) {
        fail(error);
      }
      renderer?.setMore(() => {
        dirty = true;
        wake();
      });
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
    window.addEventListener("resume", wake);
    window.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("resize", onResize);
    window.addEventListener("inspect", onInspect);
    window.addEventListener("lights", onLights);
    window.addEventListener("goto", onGoto);
    window.addEventListener("scrub", onScrub);
    window.addEventListener("keydown", onKey);
    place?.addEventListener("focusin", onFocus);
    // Media events do not bubble, but they can be caught on the way down
    place?.addEventListener("load", wake, true);
    place?.addEventListener("loadeddata", wake, true);
    canvas.addEventListener("webglcontextlost", onLost);
    canvas.addEventListener("webglcontextrestored", start);

    return () => {
      window.clearTimeout(boot);
      cancelAnimationFrame(raf);
      observer.disconnect();
      window.removeEventListener("scroll", wake);
      window.removeEventListener("resume", wake);
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("inspect", onInspect);
      window.removeEventListener("lights", onLights);
      window.removeEventListener("goto", onGoto);
      window.removeEventListener("scrub", onScrub);
      window.clearTimeout(cut);
      window.removeEventListener("keydown", onKey);
      place?.removeEventListener("focusin", onFocus);
      place?.removeEventListener("load", wake, true);
      place?.removeEventListener("loadeddata", wake, true);
      place?.removeAttribute("data-world");
      place?.removeAttribute("data-dusk");
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", start);
      renderer?.dispose();
    };
  }, []);

  return <canvas ref={canvasRef} aria-hidden className="world" />;
}
