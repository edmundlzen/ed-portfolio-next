import { useEffect, useRef, useState } from "react";
import { projects } from "~/data/projects";
import { LAST_STOP, PLACE_STOPS } from "~/world/path";

const PLACES = [
  "Start",
  "Skills",
  ...projects.map(({ title }) => title),
  "Contact",
].map((name, i) => ({ name, stop: PLACE_STOPS[i] as number }));

export function goTo(stop: number) {
  window.dispatchEvent(new CustomEvent("goto", { detail: stop }));
}

// A mark at the edge of the page for each thing along the walk, longest where you
// are: World keeps --at up to date. Their names come out when a mouse, a finger or
// the keyboard gets there, and all of it can be taken hold of and pulled.
const ProjectIndex = () => {
  const [open, setOpen] = useState(false);
  const [here, setHere] = useState(0);
  const ref = useRef<HTMLElement>(null);
  const list = useRef<HTMLOListElement>(null);
  const leaving = useRef(0);
  // Taken hold of: where, and whether it has been pulled yet
  const held = useRef<{ y: number; pulled: boolean } | null>(null);
  const pulled = useRef(false);
  useEffect(() => () => window.clearTimeout(leaving.current), []);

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
      onPointerEnter={({ pointerType }) => {
        window.clearTimeout(leaving.current);
        if (pointerType === "mouse") setOpen(true);
      }}
      onPointerDown={({ clientY, button }) => {
        if (!button) held.current = { y: clientY, pulled: false };
      }}
      onPointerMove={({ clientY, pointerId, currentTarget }) => {
        const k = along(clientY);
        currentTarget.style.setProperty("--hand", k.toFixed(3));
        const hold = held.current;
        if (!hold) return;
        if (!hold.pulled) {
          if (Math.abs(clientY - hold.y) < 5) return;
          hold.pulled = true;
          currentTarget.setPointerCapture(pointerId);
          currentTarget.setAttribute("data-held", "");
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
      onPointerLeave={({ pointerType }) => {
        // A mouse may cut a corner
        if (pointerType !== "mouse" || held.current?.pulled) return;
        held.current = null;
        window.clearTimeout(leaving.current);
        leaving.current = window.setTimeout(() => setOpen(false), 180);
      }}
      onFocus={({ target }) => {
        if (target.matches(":focus-visible")) setOpen(true);
      }}
      onBlur={({ currentTarget, relatedTarget }) => {
        if (!currentTarget.contains(relatedTarget)) setOpen(false);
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
                {name}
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
