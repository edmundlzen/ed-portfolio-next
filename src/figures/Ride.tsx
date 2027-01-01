import { useEffect, useRef, useState } from "react";
import { THINGS, flatten, stand } from "~/world/pictograms";
import { Slides, useSlides } from "./Slides";
import { Faces, INK, isStill, small, useLater } from "./parts";

// Three lanes, and someone waiting beside them. x runs down the road.
const ROOM = { x: -300, y: -106, w: 462, h: 314 };
const LANES = [
  { x: 60, y: 0 },
  { x: 0, y: 80 },
  { x: -60, y: 160 },
];
const WAIT = { x: 130, y: 210 };
const AWAY = 110; // how far on a driver has gone by the end
// What each lane asks for. The middle one is always the cheapest.
const ROUNDS = [
  ["RM5", "RM4", "RM6"],
  ["RM7", "RM5", "RM6"],
  ["RM6", "RM3", "RM5"],
];
const CHEAPEST = 1;
const TEXTS = [
  "You post where you want to go.",
  "Drivers see it right away and send you a price.",
  "You pick one and they take you there. The others get told the ride is gone.",
];

type Stage = "wait" | "picked" | "walk" | "ride";

const CAR = stand(THINGS.car, 0, 0);
const READING = stand(THINGS.reader, 0, 0);
const WALKING = stand(THINGS.person, 0, 0);
const POST = stand(small(THINGS.message, 0.5), 0, 0);

const at = (x: number, y: number) => {
  const [u, v] = flatten([x, y, 0]);
  return `translate(${u.toFixed(1)}px, ${v.toFixed(1)}px)`;
};

// Post a ride, see who bids, pick one, get picked up
export default function Ride() {
  const slides = useSlides(TEXTS, [3500, 5500, 5500]);
  const { step, run, go, shown } = slides;
  const [round, setRound] = useState(0);
  const [here, setHere] = useState<number[]>([]); // who has bid
  const [picked, setPicked] = useState<number | null>(null);
  const [post, setPost] = useState(0); // 1 on its way to the drivers, 2 there
  const [stage, setStage] = useState<Stage>("wait");
  const chosen = useRef<number | null>(null); // by whoever is reading
  const { later, clear } = useLater();
  const prices = ROUNDS[round % ROUNDS.length] as string[];

  useEffect(() => {
    if (!shown) return;
    clear();
    if (step < 2) {
      setHere([]);
      setPicked(null);
      setStage("wait");
      setPost(0);
      if (step === 0) {
        later(700, () => setPost(1));
        later(1900, () => setPost(2));
        return setRound((n) => n + 1);
      }
      [1, 0, 2].forEach((lane, i) =>
        later(400 + i * 800, () => setHere((all) => [...all, lane]))
      );
      return;
    }
    // The cheapest, unless they picked one
    setHere([0, 1, 2]);
    setPicked(chosen.current ?? CHEAPEST);
    chosen.current = null;
    setStage("picked");
    const pace = isStill() ? 0.3 : 1;
    later(900 * pace, () => setStage("walk"));
    later(2100 * pace, () => setStage("ride"));
  }, [step, run, shown, later, clear]);

  const pick = (lane: number) => {
    chosen.current = lane;
    go(2);
  };

  const gone = stage === "ride";
  const lane = picked === null ? null : LANES[picked];
  const walked = lane && stage !== "picked";
  const person = walked ? { x: lane.x + 4, y: lane.y + 36 } : WAIT;

  const car = (i: number) => {
    const { x, y } = LANES[i] as (typeof LANES)[0];
    const bid = here.includes(i);
    const leaves = picked === i && gone;
    const busy = bid && (picked === null || picked === i);
    return (
      <g
        key={i}
        style={{
          transform: at(x + (leaves ? AWAY : 0), y),
          opacity: leaves ? 0 : 1,
          // Back at the start it fades in, and does not drive backwards
          transition: leaves
            ? "transform 1000ms cubic-bezier(0.5, 0, 0.9, 0.6), opacity 450ms ease-in 450ms"
            : "opacity 400ms",
        }}
      >
        <Faces of={CAR} line={1.7} blank />
        <g
          className="transition-opacity duration-500"
          opacity={busy || leaves ? 1 : 0.25}
        >
          <Faces of={CAR} line={1.7} />
        </g>
      </g>
    );
  };

  const place = (x: number, y: number, up: number) => {
    const [u, v] = flatten([x, y, up]);
    return {
      left: `${((u - ROOM.x) / ROOM.w) * 100}%`,
      top: `${((v - ROOM.y) / ROOM.h) * 100}%`,
    };
  };

  return (
    <Slides slides={slides}>
      <div
        className="relative"
        style={{ aspectRatio: `${ROOM.w} / ${ROOM.h}` }}
      >
        <svg
          viewBox={`${ROOM.x} ${ROOM.y} ${ROOM.w} ${ROOM.h}`}
          aria-hidden
          className="ride absolute inset-0 h-full w-full"
        >
          {[-40, 40, 120, 200].map((y, i) => {
            const x = 90 - i * 60;
            const [x1, y1] = flatten([x - 85, y, 0]);
            const [x2, y2] = flatten([x + 85, y, 0]);
            return (
              <line
                key={y}
                {...{ x1, y1, x2, y2 }}
                stroke={INK}
                strokeWidth="1"
                opacity="0.25"
              />
            );
          })}
          {LANES.map((_, i) => car(i))}
          {LANES.map(({ x, y }, i) => (
            <g
              key={i}
              style={{
                transform: post ? at(x, y) : at(WAIT.x, WAIT.y),
                opacity: post === 1 ? 1 : 0,
                transition: post
                  ? "transform 1200ms ease-in-out, opacity 250ms"
                  : "none",
              }}
            >
              <Faces of={POST} line={1.5} />
            </g>
          ))}
          <g
            style={{
              transform: at(person.x, person.y),
              opacity: gone ? 0 : 1,
              transition: gone
                ? "opacity 200ms"
                : walked
                ? "transform 1100ms cubic-bezier(0.4, 0, 0.4, 1)"
                : "opacity 400ms",
            }}
          >
            <Faces of={picked === null ? READING : WALKING} line={1.7} />
          </g>
        </svg>
        {LANES.map(({ x, y }, i) => {
          const price = prices[i] as string;
          const open = here.includes(i) && picked === null;
          return (
            <span
              key={i}
              className={
                "absolute -translate-x-1/2 -translate-y-full transition-opacity duration-300 " +
                (open ? "" : "pointer-events-none opacity-0")
              }
              style={place(x, y, 60)}
            >
              <button
                type="button"
                aria-label={`Accept ${price}`}
                disabled={!open}
                onClick={() => pick(i)}
                className="key !px-3 !py-1.5 !opacity-100 md:!px-5 md:!py-2"
              >
                {price}
              </button>
            </span>
          );
        })}
      </div>
    </Slides>
  );
}
