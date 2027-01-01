import { useEffect, useRef, useState } from "react";
import { projects } from "~/data/projects";
import { LAST_STOP, PLACE_STOPS, placeAt } from "~/world/path";
import { spring } from "~/world/spring";

const PLACES = [
  "Start",
  "Skills",
  ...projects.map(({ title }) => title),
  "Contact",
].map((name, i) => ({ name, stop: PLACE_STOPS[i] as number }));

export function goTo(stop: number) {
  window.dispatchEvent(new CustomEvent("goto", { detail: stop }));
}

// How firmly the list keeps up (see spring.ts): with the hand, with the hand coming
// and going, with the walk, and on its way to somewhere else
const HAND = 30;
const LENS = 16;
const WALK = 20;
const LEAP = 9;

// What moves in the list, once a frame and all together, as --at, --hand and --lens.
// Nothing in the CSS may ease these again: two things easing the same one is a stutter.
function follow(nav: HTMLElement) {
  const still = window.matchMedia("(prefers-reduced-motion: reduce)");
  let raf = 0;
  let last = 0;
  let walk = 0; // where the walk is, in places
  let bound: number | null = null; // where it was sent, until it gets there
  let at = 0; // where the longest mark is
  let atSpeed = 0;
  let hand = 0;
  let handSpeed = 0;
  let reach = 0; // where the hand really is
  let lens = 0; // how much the list minds it
  let lensSpeed = 0;
  let minds = false;
  let giveUp = 0;

  const frame = (now: number) => {
    const ms = last ? Math.min(now - last, 50) : 16;
    last = now;
    const goal = minds ? 1 : 0;
    const to = bound ?? walk;
    if (still.matches) {
      atSpeed = handSpeed = lensSpeed = 0;
      at = to;
      hand = reach;
      lens = goal;
    } else {
      const firm = bound === null ? WALK : LEAP;
      [at, atSpeed] = spring(at, atSpeed, to, firm, ms);
      [hand, handSpeed] = spring(hand, handSpeed, reach, HAND, ms);
      [lens, lensSpeed] = spring(lens, lensSpeed, goal, LENS, ms);
    }
    const near = (a: number, b: number, speed: number) =>
      Math.abs(a - b) < 0.0005 && Math.abs(speed) < 0.005;
    const rest =
      near(at, to, atSpeed) &&
      near(hand, reach, handSpeed) &&
      near(lens, goal, lensSpeed);
    if (rest) {
      atSpeed = handSpeed = lensSpeed = 0;
      at = to;
      hand = reach;
      lens = goal;
    }
    nav.style.setProperty("--at", at.toFixed(4));
    nav.style.setProperty("--hand", hand.toFixed(4));
    nav.style.setProperty("--lens", lens.toFixed(4));
    raf = rest ? 0 : requestAnimationFrame(frame);
    if (rest) last = 0;
  };
  const wake = () => {
    if (!raf) raf = requestAnimationFrame(frame);
  };
  const aim = (to: number | null) => {
    window.clearTimeout(giveUp);
    bound = to;
    if (to !== null) giveUp = window.setTimeout(() => aim(null), 5000);
    wake();
  };

  const onAlong = (event: Event) => {
    const to = (event as CustomEvent<number>).detail;
    if (to === walk) return;
    // After the last comes the first, and those are the same place
    const by = to - walk;
    if (bound === null && Math.abs(by) > PLACES.length - 0.5)
      at += Math.sign(by) * PLACES.length;
    walk = to;
    // There, and the mark as well
    if (bound !== null && Math.abs(bound - walk) + Math.abs(bound - at) < 0.02)
      aim(null);
    wake();
  };
  const onGoto = (event: Event) =>
    aim(placeAt((event as CustomEvent<number>).detail));
  // They went somewhere else instead
  const onElse = (event: Event) => {
    // A trackpad goes on for a while after the fingers have left it
    if (event instanceof WheelEvent && Math.abs(event.deltaY) < 4) return;
    if (event instanceof KeyboardEvent && event.key === "Tab") return;
    if (bound !== null) aim(null);
  };
  const ways = ["wheel", "scrub", "keydown", "touchmove"];
  window.addEventListener("along", onAlong);
  window.addEventListener("goto", onGoto);
  ways.forEach((way) =>
    window.addEventListener(way, onElse, { passive: true })
  );
  return {
    reach(to: number) {
      reach = to;
      // It starts where it comes in, and does not fly there from where it left
      if (lens < 0.02) {
        hand = to;
        handSpeed = 0;
      }
      wake();
    },
    mind(on: boolean) {
      minds = on;
      wake();
    },
    stop() {
      cancelAnimationFrame(raf);
      window.clearTimeout(giveUp);
      window.removeEventListener("along", onAlong);
      window.removeEventListener("goto", onGoto);
      ways.forEach((way) => window.removeEventListener(way, onElse));
    },
  };
}

// A mark at the edge of the page for each thing along the walk, longest where you
// are. Their names come out when a mouse, a finger or the keyboard gets there, and all
// of it can be taken hold of and pulled.
const ProjectIndex = () => {
  const [open, setOpen] = useState(false);
  const [here, setHere] = useState(0);
  const ref = useRef<HTMLElement>(null);
  const list = useRef<HTMLOListElement>(null);
  const leaving = useRef(0);
  const moves = useRef<ReturnType<typeof follow> | null>(null);
  const inside = useRef(false); // the mouse
  // Taken hold of: where, and whether it has been pulled yet
  const held = useRef<{ y: number; pulled: boolean } | null>(null);
  const pulled = useRef(false);
  useEffect(() => () => window.clearTimeout(leaving.current), []);
  useEffect(() => {
    if (!ref.current) return;
    const moving = (moves.current = follow(ref.current));
    return () => moving.stop();
  }, []);

  // How far along the list that is: 2.5 is half way between two names
  const along = (y: number) => {
    const box = list.current?.getBoundingClientRect();
    if (!box) return 0;
    const k = ((y - box.top) / box.height) * PLACES.length - 0.5;
    return Math.min(Math.max(k, 0), PLACES.length - 1);
  };
  const letGo = (y: number) => {
    if (held.current?.pulled) {
      goTo(PLACE_STOPS[Math.round(along(y))] as number);
      ref.current?.removeAttribute("data-held");
      // The click that comes with letting go is not one
      pulled.current = true;
      window.setTimeout(() => (pulled.current = false), 0);
    }
    held.current = null;
    moves.current?.mind(inside.current);
  };

  // Whichever of them is across the middle of the window
  useEffect(() => {
    const seen = new IntersectionObserver(
      (entries) =>
        entries.forEach(({ isIntersecting, target }) => {
          if (isIntersecting) {
            setHere(Number((target as HTMLElement).dataset.place));
          }
        }),
      { rootMargin: "-50% 0px -50% 0px" }
    );
    const mark = (element: Element | null | undefined, i: number) => {
      if (!(element instanceof HTMLElement)) return;
      element.dataset.place = String(i);
      seen.observe(element);
    };
    PLACES.forEach(({ stop }, i) => {
      const at = document.querySelector(`[data-stop="${stop}"]`);
      mark(at?.closest("article") ?? at, i);
    });
    // The car park, and the end, which is the beginning
    [1, LAST_STOP].forEach((stop) =>
      mark(document.querySelector(`[data-stop="${stop}"]`), 0)
    );
    return () => seen.disconnect();
  }, []);

  useEffect(() => {
    if (!open) return;
    const away = (event: Event) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  return (
    <nav
      ref={ref}
      aria-label="Along the walk"
      data-open={open ? "" : undefined}
      onPointerEnter={({ pointerType, clientY }) => {
        window.clearTimeout(leaving.current);
        if (pointerType !== "mouse") return;
        inside.current = true;
        moves.current?.reach(along(clientY));
        moves.current?.mind(true);
        setOpen(true);
      }}
      onPointerDown={({ clientY, button }) => {
        if (!button) held.current = { y: clientY, pulled: false };
      }}
      onPointerMove={({ clientY, pointerId, currentTarget }) => {
        const k = along(clientY);
        moves.current?.reach(k);
        const hold = held.current;
        if (!hold) return;
        if (!hold.pulled) {
          if (Math.abs(clientY - hold.y) < 5) return;
          hold.pulled = true;
          currentTarget.setPointerCapture(pointerId);
          currentTarget.setAttribute("data-held", "");
          moves.current?.mind(true);
          setOpen(true);
        }
        window.dispatchEvent(new CustomEvent("scrub", { detail: k }));
      }}
      onPointerUp={({ clientY, pointerType }) => {
        const was = held.current?.pulled;
        letGo(clientY);
        if (was && pointerType !== "mouse") setOpen(false);
      }}
      onPointerCancel={({ clientY }) => letGo(clientY)}
      onPointerLeave={({ pointerType, clientX, clientY, currentTarget }) => {
        if (pointerType !== "mouse") return;
        inside.current = false;
        if (held.current?.pulled) return;
        held.current = null;
        // The page's scroll bar comes up over the marks while the walk is moving, and
        // takes a mouse that never went anywhere
        const box = currentTarget.getBoundingClientRect();
        const under =
          clientX > box.left &&
          clientX < window.innerWidth - 1 &&
          clientY > box.top &&
          clientY < box.bottom;
        if (!under) moves.current?.mind(false);
        window.clearTimeout(leaving.current);
        leaving.current = window.setTimeout(
          () => {
            moves.current?.mind(false);
            setOpen(false);
          },
          // A mouse may cut a corner
          under ? 2500 : 180
        );
      }}
      onFocus={({ target }) => {
        if (!target.matches(":focus-visible")) return;
        const { top, height } = target.getBoundingClientRect();
        moves.current?.reach(along(top + height / 2));
        moves.current?.mind(true);
        setOpen(true);
      }}
      onBlur={({ currentTarget, relatedTarget }) => {
        // Picking one with the mouse leaves the list open under it
        if (currentTarget.contains(relatedTarget) || inside.current) return;
        moves.current?.mind(false);
        setOpen(false);
      }}
      className="index fixed right-0 top-1/2 z-20 -translate-y-1/2"
    >
      <ol ref={list} className="relative">
        {PLACES.map(({ name, stop }, i) => (
          <li
            key={name}
            style={
              {
                "--far": Math.abs(i - here),
                "--i": i,
                // After the last comes the first
                "--again": i ? -99 : PLACES.length,
              } as React.CSSProperties
            }
          >
            <button
              aria-label={name}
              aria-current={here === i ? "true" : undefined}
              onClick={(event) => {
                if (pulled.current) return;
                // A finger opens the list first
                if (!open) return setOpen(true);
                goTo(stop);
                if (event.detail) event.currentTarget.blur();
                if (!window.matchMedia("(hover: hover)").matches) {
                  setOpen(false);
                }
              }}
              className="relative flex w-full items-center justify-end pl-3 pr-1.5 text-graphite md:pr-4"
            >
              <span className="index-name absolute right-full whitespace-nowrap text-lg leading-none">
                <span className="index-word block">{name}</span>
              </span>
              <span className="index-mark block bg-graphite" />
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
};

export default ProjectIndex;
