import { useEffect, useRef, useState } from "react";
import { projects } from "~/data/projects";
import { LAST_STOP, stopOfCase } from "~/world/path";

const PLACES = [
  { name: "Start", stop: 0 },
  ...projects.map(({ title }, i) => ({ name: title, stop: stopOfCase(i) })),
  { name: "Contact", stop: LAST_STOP - 1 },
];

export function goTo(stop: number) {
  window.dispatchEvent(new CustomEvent("goto", { detail: stop }));
}

// A mark at the edge of the page for each thing along the walk. Their names come
// out when a mouse, a finger or the keyboard gets there.
const ProjectIndex = () => {
  const [open, setOpen] = useState(false);
  const [here, setHere] = useState(0);
  const ref = useRef<HTMLElement>(null);
  const leaving = useRef(0);
  useEffect(() => () => window.clearTimeout(leaving.current), []);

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
    // The way in, and the end, which is the beginning
    [1, 2, LAST_STOP].forEach((stop) =>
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
      onPointerLeave={({ pointerType }) => {
        // A mouse may cut a corner
        if (pointerType !== "mouse") return;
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
      <ol className="relative">
        {PLACES.map(({ name, stop }, i) => (
          <li
            key={name}
            style={{ "--far": Math.abs(i - here) } as React.CSSProperties}
          >
            <button
              aria-label={name}
              aria-current={here === i ? "true" : undefined}
              onClick={(event) => {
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
