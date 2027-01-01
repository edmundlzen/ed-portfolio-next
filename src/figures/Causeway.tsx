import { useEffect, useState } from "react";
import { INK, Thing, isStill, useShown } from "./parts";

// 25 dates, both ways. A real ticket from the channel lasted this long.
const PAGES = 50;
const SOLD = 18.91;
const FASTER = 3; // than it really was

const first = { ticket: -1, start: 0, slow: 0, quick: 0 };

function Pages({
  ticket,
  looking,
  found,
}: {
  ticket: number;
  looking: number | "all";
  found: boolean;
}) {
  return (
    <svg viewBox="0 0 500 40" aria-hidden className="w-full">
      {Array.from({ length: PAGES }, (_, i) => {
        const open = looking === "all" || looking === i;
        return (
          <rect
            key={i}
            x={(i % 25) * 20 + 1.5}
            y={Math.floor(i / 25) * 20 + 1.5}
            width="15"
            height="15"
            fill={i === ticket ? INK : "none"}
            fillOpacity={i === ticket && !found ? 0.35 : 1}
            stroke={INK}
            strokeWidth={open ? 2 : 1}
            strokeOpacity={open ? 1 : 0.28}
          />
        );
      })}
    </svg>
  );
}

// One person looking through the dates in turn, and a worker on every one of them
export default function Causeway() {
  const [ref, shown] = useShown<HTMLDivElement>();
  const [race, setRace] = useState(first);
  const [time, setTime] = useState(0);
  const [round, setRound] = useState(0);

  // One ticket after another, for as long as somebody is looking
  useEffect(() => {
    if (!shown) return;
    const ticket = Math.floor(Math.random() * PAGES);
    const start = Math.floor(Math.random() * PAGES);
    const slow = ((ticket - start + PAGES) % PAGES) + 1;
    const end = Math.max(SOLD, slow);
    setRace({ ticket, start, slow, quick: 0.2 + Math.random() * 0.8 });
    let raf = 0;
    let from = 0;
    let timer = 0;
    const rest = () => {
      timer = window.setTimeout(() => setRound((n) => n + 1), 3500);
    };
    const tick = (now: number) => {
      from ||= now;
      const t = Math.min(((now - from) / 1000) * FASTER, end);
      setTime(t);
      if (t < end) raf = requestAnimationFrame(tick);
      else rest();
    };
    if (isStill()) {
      setTime(end);
      rest();
    } else raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
    };
  }, [shown, round]);

  const going = race.ticket >= 0;
  const lanes = [
    { name: "At first: one page at a time", at: race.slow },
    { name: "With parallel threads: all 50 at once", at: race.quick },
  ];

  return (
    <div ref={ref}>
      {lanes.map(({ name, at }, i) => {
        const found = going && time >= at;
        const got = found && at < SOLD;
        const missed = going && time >= SOLD && !got;
        const looking = i
          ? "all"
          : (race.start + Math.floor(Math.min(time, at - 0.001))) % PAGES;
        return (
          <div
            key={name}
            className="flex items-center gap-4 border-t border-graphite/20 py-6 md:gap-12"
          >
            <div className="min-w-0 flex-1">
              <p className="mb-3 flex justify-between text-lg">
                <span>{name}</span>
                <span className="tabular-nums text-ash">
                  {found
                    ? `Found in ${at.toFixed(1)}s`
                    : missed
                    ? "Too late"
                    : ""}
                </span>
              </p>
              <Pages
                ticket={going && (time < SOLD || found) ? race.ticket : -1}
                looking={going ? looking : i ? "all" : 0}
                found={found}
              />
            </div>
            <Thing
              name={got ? "glad" : "person"}
              className={
                "h-20 w-14 shrink-0 transition-opacity duration-500 md:h-32 md:w-28 " +
                (missed ? "opacity-25" : "")
              }
            />
          </div>
        );
      })}
      <div className="border-t border-graphite/20 pt-5">
        <p className="text-lg tabular-nums">
          {time < SOLD
            ? `Ticket has been up for ${time.toFixed(1)} seconds`
            : `Sold after ${SOLD} seconds`}
        </p>
        <p className="mt-1 text-lg text-ash">
          Each square is a page, and the filled one has the ticket. {SOLD}{" "}
          seconds is how long a real ticket lasted. I assumed a page takes a
          second to load, and sped this up 3 times.
        </p>
      </div>
    </div>
  );
}
