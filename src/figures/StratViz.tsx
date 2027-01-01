import { useEffect, useState } from "react";
import { Slides, useSlides } from "./Slides";
import { CARD, INK, isStill } from "./parts";

const BARS = 110;
const [W, H] = [1100, 360];

// A price that wanders, the same way every time
const price = (() => {
  let seed = 11;
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let [at, drift] = [50, 0];
  return Array.from({ length: BARS }, () => {
    drift = drift * 0.86 + (next() - 0.5) * 3.4;
    return (at += drift + (50 - at) * 0.03);
  });
})();
const [low, high] = [Math.min(...price), Math.max(...price)];
const x = (i: number) => (i / (BARS - 1)) * W;
const y = (v: number) => H - 24 - ((v - low) / (high - low)) * (H - 48);
const line = (values: number[]) =>
  values
    .map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`)
    .join("");

// The average of the bars around each one, out of those it has been given
const average = (bars: number[], before: number, after: number) =>
  bars.map((_, i) => {
    const some = bars.slice(Math.max(0, i - before), i + after + 1);
    return some.reduce((a, b) => a + b) / some.length;
  });
const KINDS = [
  {
    text: "The thick line is the average of the last 13 prices. When I hide the future it stays the same, so it passes.",
    before: 12,
    after: 0,
  },
  {
    text: "This one also uses the next 6 prices. When I hide the future the end of the line moves, so it fails.",
    before: 6,
    after: 6,
  },
];
const TEXTS = KINDS.map(({ text }) => text);
const [START, END] = [BARS - 1, 66];

// The test that every indicator goes through: hide the future, work it out again,
// and see whether the past has changed
export default function StratViz() {
  const slides = useSlides(TEXTS, [8500, 8500]);
  const { step, run, shown } = slides;
  const [cut, setCut] = useState(END);

  // The future gets covered up, from the right
  useEffect(() => {
    if (!shown || isStill()) return setCut(END);
    let raf = 0;
    let from = 0;
    const move = (now: number) => {
      from ||= now;
      const t = Math.min(Math.max((now - from - 1400) / 3600, 0), 1);
      setCut(Math.round(START + (END - START) * t * t * (3 - 2 * t)));
      if (t < 1) raf = requestAnimationFrame(move);
    };
    raf = requestAnimationFrame(move);
    return () => cancelAnimationFrame(raf);
  }, [run, shown]);

  const { before, after } = KINDS[step] as (typeof KINDS)[number];
  const whole = average(price, before, after);
  const now = average(price.slice(0, cut + 1), before, after);
  const wrong = now.flatMap((v, i) =>
    Math.abs(v - (whole[i] ?? 0)) > 1e-6 ? [i] : []
  );

  return (
    <Slides slides={slides}>
      <div className="relative h-64 border-y border-graphite/20 md:h-96">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          aria-hidden
          className="absolute inset-0 h-full w-full [&_*]:[vector-effect:non-scaling-stroke]"
        >
          <path d={line(price)} fill="none" stroke={INK} strokeOpacity="0.28" />
          <path
            d={line(whole)}
            fill="none"
            stroke={INK}
            strokeWidth="1.5"
            strokeDasharray="2 5"
          />
          <rect
            x={x(cut)}
            width={W - x(cut)}
            height={H}
            fill="#eff3f4"
            fillOpacity="0.8"
          />
          <path d={line(now)} fill="none" stroke={INK} strokeWidth="2.5" />
          <line x1={x(cut)} x2={x(cut)} y2={H} stroke={INK} strokeWidth="2" />
        </svg>
        {wrong.map((i) => (
          <span
            key={i}
            className="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 border-2"
            style={{
              left: `${(x(i) / W) * 100}%`,
              top: `${(y(now[i] ?? 0) / H) * 100}%`,
              background: CARD,
              borderColor: INK,
            }}
          />
        ))}
        {cut < BARS - 14 && (
          <span
            className="absolute top-3 -translate-x-1/2 text-base md:text-lg"
            style={{ left: `${((x(cut) + W) / 2 / W) * 100}%` }}
          >
            Future, hidden
          </span>
        )}
      </div>
    </Slides>
  );
}
