import { useEffect, useRef, useState } from "react";
import { THINGS, flatten, stand } from "~/world/pictograms";
import { type Cast, type Slide } from "~/data/studies";
import { Faces, INK, isStill, small, useShown } from "./parts";

// Long enough to read the sentence and then look at the drawing
const timeFor = (text: string) => Math.max(4500, 2200 + text.length * 48);

// Goes round by itself while it is on the screen, until somebody picks a slide
export function useSlides(texts: string[], times = texts.map(timeFor)) {
  const [ref, shown] = useShown<HTMLDivElement>();
  const [{ step, run }, setAt] = useState({ step: 0, run: 0 });
  const [held, setHeld] = useState(false);
  const time = times[step] as number;
  const count = texts.length;

  const go = (next: number, hold = false) => {
    setAt((at) => ({ step: next, run: at.run + 1 }));
    setHeld(hold);
  };
  useEffect(() => {
    if (!shown || held || isStill()) return;
    const timer = window.setTimeout(
      () => setAt((at) => ({ step: (at.step + 1) % count, run: at.run + 1 })),
      time
    );
    return () => window.clearTimeout(timer);
  }, [shown, held, run, time, count]);

  return { ref, texts, step, run, go, time, shown, playing: shown && !held };
}

// The sentences, beside what the current one is about
export function Slides({
  slides,
  children,
}: {
  slides: ReturnType<typeof useSlides>;
  children: React.ReactNode;
}) {
  const { ref, texts, step, run, go, time, playing } = slides;
  return (
    <div
      ref={ref}
      className="grid gap-x-16 gap-y-8 md:grid-cols-12 md:items-center"
    >
      <ol className="md:col-span-5">
        {texts.map((text, i) => (
          <li key={text} className="relative">
            <span className="absolute inset-x-0 top-0 h-px bg-graphite/20" />
            {i === step && (
              <span
                key={run}
                className={
                  "absolute inset-x-0 top-0 h-0.5 origin-left bg-graphite " +
                  (playing ? "slide-time" : "")
                }
                style={{ animationDuration: `${time}ms` }}
              />
            )}
            <button
              type="button"
              aria-current={i === step ? "step" : undefined}
              onClick={() => go(i, true)}
              className={
                "flex w-full gap-5 py-4 text-left text-xl leading-snug transition-colors duration-500 md:py-5 " +
                (i === step ? "" : "text-ash hover:text-graphite")
              }
            >
              <span aria-hidden className="w-4 shrink-0 font-carved">
                {i + 1}
              </span>
              {text}
            </button>
          </li>
        ))}
      </ol>
      <div className="min-w-0 max-md:order-first md:col-span-7">{children}</div>
    </div>
  );
}

// ---- everything on one floor, and what each step sends across it ------------------------

const STEP = 88; // one square of the floor
const LEG = 1150; // ms, for one thing to get where it is going
const REST = 900; // before it all goes again
type Spot = readonly [number, number];

function Floor({
  cast,
  slides,
  step,
  run,
  shown,
}: {
  cast: Cast;
  slides: Slide[];
  step: number;
  run: number;
  shown: boolean;
}) {
  const sent = useRef<(SVGGElement | null)[]>([]);
  const { moves } = slides[step] as Slide;
  const at = (id: string): Spot => {
    const { x, y } = cast[id] as Cast[string];
    return [x * STEP, y * STEP];
  };
  const pair = (a: string, b: string) => [a, b].sort().join(" ");
  const pairs = (all: Slide["moves"]) =>
    all.flatMap(({ path }) =>
      path.slice(1).map((id, i) => pair(path[i] as string, id))
    );
  const lines = [...new Set(pairs(slides.flatMap((slide) => slide.moves)))];
  const used = new Set(pairs(moves));
  const busy = new Set(moves.flatMap(({ path }) => path));
  const things = Object.entries(cast).sort(
    ([, a], [, b]) => a.x + a.y - b.x - b.y
  );
  const spots = things.map(([id]) => flatten([...at(id), 0]));
  const [us, vs] = [spots.map(([u]) => u), spots.map(([, v]) => v)];
  const box = { x: Math.min(...us) - 66, y: Math.min(...vs) - 72, w: 0, h: 0 };
  box.w = Math.max(...us) + 66 - box.x;
  box.h = Math.max(...vs) + 54 - box.y;

  useEffect(() => {
    const roads = moves.map(({ path }) => path.map(at));
    // Where something is, that far along its road
    const along = (road: Spot[], t: number) => {
      const long = road
        .slice(1)
        .map(([x, y], i) =>
          Math.hypot(x - (road[i] as Spot)[0], y - (road[i] as Spot)[1])
        );
      let left = t * long.reduce((a, b) => a + b, 0);
      let i = 0;
      while (i < long.length - 1 && left > (long[i] as number))
        left -= long[i++] as number;
      const [a, b] = [road[i] as Spot, road[i + 1] as Spot];
      const k = left / (long[i] as number);
      return flatten([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, 0]);
    };
    const put = (i: number, t: number, seen: number) => {
      const thing = sent.current[i];
      if (!thing) return;
      thing.setAttribute(
        "transform",
        `translate(${along(roads[i] as Spot[], t).join()})`
      );
      thing.style.opacity = String(seen);
    };
    if (isStill()) return roads.forEach((_, i) => put(i, 0.5, 1));
    roads.forEach((_, i) => put(i, 0, 0));
    if (!shown) return;
    const times = roads.map((road) => LEG * (1 + (road.length - 2) * 0.6));
    const all = times.reduce((a, b) => a + b, 0) + REST;
    let raf = 0;
    let from = 0;
    const move = (now: number) => {
      from ||= now + 350;
      let t = Math.max(now - from, 0) % all;
      times.forEach((time, i) => {
        const k = Math.min(Math.max(t / time, 0), 1);
        const ease = k < 0.5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2;
        // It leaves one thing and goes into the other
        put(i, 0.14 + ease * 0.72, Math.min(1, k * 7, (1 - k) * 7));
        t -= time;
      });
      raf = requestAnimationFrame(move);
    };
    raf = requestAnimationFrame(move);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run, shown]);

  return (
    <div
      className="relative mx-auto"
      style={{ aspectRatio: `${box.w} / ${box.h}`, maxWidth: box.w * 1.5 }}
    >
      <svg
        viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`}
        aria-hidden
        className="absolute inset-0 h-full w-full"
      >
        {lines.map((line) => {
          const [a, b] = line.split(" ") as [string, string];
          const [x1, y1] = flatten([...at(a), 0]);
          const [x2, y2] = flatten([...at(b), 0]);
          return (
            <line
              key={line}
              {...{ x1, y1, x2, y2 }}
              stroke={INK}
              strokeWidth={used.has(line) ? 2 : 1}
              className="transition-opacity duration-500"
              opacity={used.has(line) ? 1 : 0.28}
            />
          );
        })}
        {things.map(([id, { thing }]) => {
          if (!thing) return null;
          const faces = stand(THINGS[thing], ...at(id));
          return (
            <g key={id}>
              <Faces of={faces} line={1.6} blank />
              <g
                className="transition-opacity duration-500"
                opacity={busy.has(id) ? 1 : 0.25}
              >
                <Faces of={faces} line={1.6} />
              </g>
            </g>
          );
        })}
        {moves.map(({ sends }, i) => (
          <g
            key={`${run} ${i}`}
            ref={(thing) => void (sent.current[i] = thing)}
            opacity="0"
          >
            <Faces of={stand(small(THINGS[sends], 0.44), 0, 0)} line={1.5} />
          </g>
        ))}
      </svg>
      {things.map(([id, { thing, name }], i) => {
        if (!thing) return null;
        const [u, v] = spots[i] as [number, number];
        return (
          <span
            key={id}
            className={
              "absolute -translate-x-1/2 whitespace-nowrap bg-[#eff3f4] px-1 text-sm leading-tight transition-colors duration-500 md:text-lg md:leading-tight " +
              (busy.has(id) ? "" : "text-ash/70")
            }
            style={{
              left: `${((u - box.x) / box.w) * 100}%`,
              top: `${((v + 29 - box.y) / box.h) * 100}%`,
            }}
          >
            {name}
          </span>
        );
      })}
    </div>
  );
}

export default function Story({
  cast,
  slides,
}: {
  cast: Cast;
  slides: Slide[];
}) {
  const slide = useSlides(
    slides.map(({ text }) => text),
    // Each step gets to play at least once
    slides.map(({ text, moves }) =>
      Math.max(timeFor(text), 1400 + moves.length * LEG * 1.3)
    )
  );
  return (
    <Slides slides={slide}>
      <Floor
        cast={cast}
        slides={slides}
        step={slide.step}
        run={slide.run}
        shown={slide.shown}
      />
    </Slides>
  );
}
