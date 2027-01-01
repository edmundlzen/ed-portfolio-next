import { useEffect, useState } from "react";
import { Said, Thing, useShown } from "./parts";

const PEOPLE = 100;
const everyone = () => Array.from({ length: PEOPLE }, () => true);

// A hundred people with no idea, and the one who looks like a genius
export default function Trading() {
  const [ref, shown] = useShown<HTMLDivElement>();
  const [right, setRight] = useState(everyone);
  const [day, setDay] = useState(0);
  const left = right.filter(Boolean).length;
  const over = left <= 1;

  // A day goes by, and everyone who guessed wrong is out
  useEffect(() => {
    if (!shown) return;
    const timer = window.setTimeout(
      () => {
        if (over) {
          setRight(everyone());
          return setDay(0);
        }
        let after = right.map((on) => on && Math.random() < 0.5);
        // Somebody always wins: it takes another go if nobody did
        while (!after.some(Boolean)) {
          after = right.map((on) => on && Math.random() < 0.5);
        }
        setRight(after);
        setDay(day + 1);
      },
      over ? 6000 : day === 0 ? 3500 : 2200
    );
    return () => window.clearTimeout(timer);
  }, [shown, over, right, day]);

  return (
    <div ref={ref}>
      <div className="grid grid-cols-[repeat(20,minmax(0,1fr))] gap-y-3 max-md:grid-cols-10 md:gap-y-5">
        {right.map((on, i) => (
          <Thing
            key={i}
            name={over && on ? "glad" : "person"}
            className={
              "h-10 w-full transition-opacity duration-500 md:h-14 " +
              (on ? "" : "opacity-[0.13]")
            }
          />
        ))}
      </div>
      <div className="mt-8">
        <Said>
          {day === 0
            ? "100 people guess if the market will go up or down tomorrow."
            : over
            ? `After ${day} days, one person has been right every time. They were still just guessing.`
            : `Day ${day}: ${left} ${
                left === 1 ? "person has" : "people have"
              } guessed right every time.`}
        </Said>
      </div>
    </div>
  );
}
