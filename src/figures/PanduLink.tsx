import { useEffect, useRef, useState } from "react";
import { THINGS, flatten, stand, type Pictogram } from "~/world/pictograms";
import { Slides, useSlides } from "./Slides";
import { Faces, INK, isStill, small } from "./parts";

// ---- moving a licence ----------------------------------------------------------------

// The licence is the tick on a phone's screen. Only the last face of this is it.
const LICENSED: Pictogram = [
  ...THINGS.phone,
  {
    at: (
      [
        [8, 31],
        [11.5, 34.5],
        [15.5, 30.5],
        [23.5, 41],
        [27, 37.5],
        [15.5, 23],
      ] as const
    ).map(([x, z]) => [x, 7, z]),
    printed: true,
  },
];

const GAP = 155; // from a phone to the server, along the floor
const ROOM = { x: -62, y: -78, w: 393, h: 271 };
const LEG = 1100; // ms
// Where the phones stop and the server starts
const [OLD, LEFT, RIGHT, NEW] = [42, GAP - 62, GAP + 56, 2 * GAP - 42];
const MOVE = [
  {
    text: "You ask to move. The server tells the old phone to delete its licence.",
    thing: small(THINGS.message, 0.42),
    says: "Delete it",
    from: LEFT,
    to: OLD,
  },
  {
    text: "The old phone deletes it and sends back proof.",
    thing: small(THINGS.page, 0.46),
    says: "Deleted",
    from: OLD,
    to: LEFT,
  },
  {
    text: "Only then does the server give the new phone a licence.",
    thing: small(THINGS.verdict, 0.5),
    says: "New licence",
    from: RIGHT,
    to: NEW,
  },
];
const MOVE_TEXTS = MOVE.map(({ text }) => text);

export function LicenceMove() {
  const slides = useSlides(MOVE_TEXTS);
  const { step, run, shown } = slides;
  const [done, setDone] = useState(-1); // the last run to be delivered
  const there = done === run;
  const parcel = useRef<SVGGElement>(null);
  const label = useRef<HTMLSpanElement>(null);
  const carried = MOVE[step] as (typeof MOVE)[number];
  const last = step === MOVE.length - 1;

  useEffect(() => {
    const { from, to } = carried;
    const put = (x: number) => {
      const [u, v] = flatten([x, 0, 0]);
      parcel.current?.setAttribute("transform", `translate(${u} ${v})`);
      if (!label.current) return;
      label.current.style.left = `${((u - ROOM.x) / ROOM.w) * 100}%`;
      label.current.style.top = `${((v - 42 - ROOM.y) / ROOM.h) * 100}%`;
    };
    if (there || isStill()) {
      put(to);
      return setDone(run);
    }
    put(from);
    if (!shown) return;
    let raf = 0;
    let start = 0;
    const move = (now: number) => {
      start ||= now;
      // A moment to start reading before it goes
      const t = Math.min(Math.max((now - start - 700) / LEG, 0), 1);
      put(from + (to - from) * t * t * (3 - 2 * t));
      if (t < 1) raf = requestAnimationFrame(move);
      else setDone(run);
    };
    raf = requestAnimationFrame(move);
    return () => cancelAnimationFrame(raf);
  }, [carried, there, run, shown]);

  const arrived = last && there;
  const has = [step < 1, arrived];
  const moving = !arrived && (
    <g ref={parcel}>
      <Faces of={stand(carried.thing, 0, 0)} line={1.5} />
    </g>
  );
  const phoneAt = (i: number) => {
    const faces = stand(LICENSED, i * 2 * GAP, 0);
    return (
      <>
        <Faces of={faces.slice(0, -1)} line={1.6} />
        <g className="transition-opacity duration-300" opacity={has[i] ? 1 : 0}>
          <Faces of={faces.slice(-1)} />
        </g>
      </>
    );
  };
  const [x2, y2] = flatten([2 * GAP, 0, 0]);
  const names = ["Old phone", "My server", "New phone"];

  return (
    <Slides slides={slides}>
      <div
        className="relative"
        style={{ aspectRatio: `${ROOM.w} / ${ROOM.h}` }}
      >
        <svg
          viewBox={`${ROOM.x} ${ROOM.y} ${ROOM.w} ${ROOM.h}`}
          aria-hidden
          className="absolute inset-0 h-full w-full"
        >
          <line {...{ x2, y2 }} stroke={INK} strokeWidth="1.2" />
          {phoneAt(0)}
          {!last && moving}
          <Faces of={stand(THINGS.server, GAP, 0)} line={1.6} />
          {last && moving}
          {phoneAt(1)}
        </svg>
        {names.map((name, i) => {
          const [u, v] = flatten([i * GAP, 0, 0]);
          return (
            <span
              key={name}
              className="absolute -translate-x-1/2 whitespace-nowrap text-sm leading-tight md:text-lg md:leading-tight"
              style={{
                left: `${((u - ROOM.x) / ROOM.w) * 100}%`,
                top: `${((v + 25 - ROOM.y) / ROOM.h) * 100}%`,
              }}
            >
              {name}
            </span>
          );
        })}
        {!arrived && (
          <span
            ref={label}
            aria-hidden
            className="absolute -translate-y-full whitespace-nowrap text-sm md:text-lg"
          >
            {carried.says}
          </span>
        )}
      </div>
    </Slides>
  );
}
