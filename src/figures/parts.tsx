import { useCallback, useEffect, useRef, useState } from "react";
import {
  THINGS,
  isPerson,
  project,
  type Pictogram,
  type Thing as Name,
} from "~/world/pictograms";

export const INK = "#1b2126";
export const CARD = "#f6f8f9";
const PAPER = "#eff3f4";

type Drawn = { at: [number, number][]; ink: boolean; printed: boolean }[];

// The faces of an object, back to front. `blank` leaves only the paper they cover
export function Faces({
  of,
  line = 2.4,
  blank,
}: {
  of: Drawn;
  line?: number;
  blank?: boolean;
}) {
  return (
    <g strokeLinejoin="round" strokeWidth={line}>
      {of.map(({ at, ink, printed }, i) => (
        <polygon
          key={i}
          points={at.map((p) => p.map((v) => v.toFixed(2)).join()).join(" ")}
          fill={blank ? PAPER : ink ? INK : CARD}
          stroke={printed ? "none" : blank ? PAPER : INK}
        />
      ))}
    </g>
  );
}

const drawn = new Map<Name, Drawn>();
function fitted(name: Name) {
  let faces = drawn.get(name);
  if (!faces) drawn.set(name, (faces = project(THINGS[name])));
  return faces;
}

// One object from the signs, in a square
export function Thing({ name, className }: { name: Name; className?: string }) {
  const faces = fitted(name);
  let edge = 0;
  if (isPerson(THINGS[name])) {
    // The head comes first, and is over the middle of the body
    const head = faces[0]?.at.map(([x]) => x) ?? [];
    edge = (Math.min(...head) + Math.max(...head)) / 2 - 48;
  }
  return (
    <svg
      viewBox={`${edge.toFixed(2)} 0 96 96`}
      aria-hidden
      className={className}
    >
      <Faces of={faces} />
    </svg>
  );
}

// True whenever it is on the screen
export function useShown<T extends Element>() {
  const ref = useRef<T>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!ref.current) return;
    const observer = new IntersectionObserver(
      ([entry]) => setShown(!!entry?.isIntersecting),
      { threshold: 0.35 }
    );
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return [ref, shown] as const;
}

// A small copy of something, to be carried
export const small = (drawing: Pictogram, by: number): Pictogram =>
  drawing.map((face) => ({
    ...face,
    at: face.at.map(([x, y, z]) => [x * by, y * by, z * by]),
  }));

export const isStill = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Timers that go when the page does
export function useLater() {
  const timers = useRef<number[]>([]);
  const clear = useCallback(() => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
  }, []);
  const later = useCallback((ms: number, run: () => void) => {
    timers.current.push(window.setTimeout(run, ms));
  }, []);
  useEffect(() => clear, [clear]);
  return { later, clear };
}

// What just happened, in a line that is always there
export function Said({ children }: { children: React.ReactNode }) {
  return (
    <p
      aria-live="polite"
      className="min-h-[3.25rem] max-w-xl text-lg leading-snug"
    >
      {children}
    </p>
  );
}
