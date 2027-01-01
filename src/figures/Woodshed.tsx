import { useEffect, useRef, useState } from "react";
import Hand from "./Hand";
import { Said, useLater, useShown } from "./parts";

const NAMES = ["B", "C", "D", "E", "F", "G", "A", "B", "C", "D"];
const WHITE = [59, 60, 62, 64, 65, 67, 69, 71, 72, 74];
const WIDE = WHITE.length;
// In white keys: how long the keys are, and the whole view with the hand in it
const TALL = 4.5;
const HIGH = 7;
const BLACK = [
  [61, 2],
  [63, 3],
  [66, 5],
  [68, 6],
  [70, 7],
  [73, 9],
] as const;
// The scale of C up and down, and the fingers Woodshed gives it
const KEYS = [1, 2, 3, 4, 5, 6, 7, 8, 7, 6, 5, 4, 3, 2, 1];
const FINGERS = [1, 2, 3, 1, 2, 3, 4, 5, 4, 3, 2, 1, 3, 2, 1];

// The app in small: it marks a key, and waits for it
export default function Woodshed() {
  const [step, setStep] = useState(0);
  const [wrong, setWrong] = useState<number | null>(null);
  const [down, setDown] = useState<number | null>(null);
  const [held, setHeld] = useState(false); // the last note, by the hand
  const [theirs, setTheirs] = useState(false); // somebody has sat down to play
  const [ref, shown] = useShown<HTMLDivElement>();
  const { later } = useLater();
  const sound = useRef<AudioContext | null>(null);
  useEffect(
    () => () => {
      void sound.current?.close();
    },
    []
  );

  const ring = (midi: number) => {
    const audio = (sound.current ??= new AudioContext());
    void audio.resume();
    const now = audio.currentTime;
    const loud = audio.createGain();
    loud.gain.setValueAtTime(0, now);
    loud.gain.linearRampToValueAtTime(0.16, now + 0.008);
    loud.gain.exponentialRampToValueAtTime(0.0001, now + 1.6);
    loud.connect(audio.destination);
    [1, 2, 3].forEach((n) => {
      const tone = audio.createOscillator();
      const part = audio.createGain();
      tone.frequency.value = 440 * 2 ** ((midi - 69) / 12) * n;
      part.gain.value = 1 / n ** 2.2;
      tone.connect(part).connect(loud);
      tone.start(now);
      tone.stop(now + 1.7);
    });
  };
  const over = step >= KEYS.length;
  const play = (midi: number) => {
    ring(midi);
    setDown(midi);
    later(220, () => setDown(null));
    setTheirs(true);
    if (over) return;
    if (midi === WHITE[KEYS[step] as number]) {
      setWrong(null);
      setStep(step + 1);
      setHeld(true);
      later(240, () => setHeld(false));
    } else setWrong(midi);
  };

  // It plays by itself, without sound, until somebody presses a key
  useEffect(() => {
    if (!shown || (theirs && !over)) return;
    const timer = window.setTimeout(
      () => {
        if (over) return setStep(0);
        setDown(WHITE[KEYS[step] as number] as number);
        setHeld(true);
        later(430, () => {
          setDown(null);
          setHeld(false);
        });
        setStep(step + 1);
      },
      over ? 2500 : step ? 850 : 1500
    );
    return () => window.clearTimeout(timer);
  }, [shown, theirs, over, step, later]);

  // The hand is over the key it plays next, or the last one
  const at = Math.min(step, KEYS.length - 1);
  const finger = FINGERS[at] as number;
  const key = KEYS[at] as number;
  const hand = key - (finger - 1);
  const under =
    step > 0 &&
    !over &&
    Math.abs(
      hand - ((KEYS[at - 1] as number) - ((FINGERS[at - 1] as number) - 1))
    ) > 1;

  return (
    <div ref={ref}>
      <div
        className="relative mx-auto max-w-2xl overflow-hidden"
        style={{ aspectRatio: `${WIDE} / ${HIGH}` }}
      >
        {WHITE.map((midi, i) => (
          <button
            key={midi}
            type="button"
            aria-label={`Play ${NAMES[i] as string}`}
            onPointerDown={() => play(midi)}
            onKeyDown={(event) => {
              if (event.key !== "Enter" && event.key !== " ") return;
              event.preventDefault();
              if (!event.repeat) play(midi);
            }}
            className={
              "absolute top-0 border-2 border-l-0 border-graphite transition-colors duration-150 " +
              (i ? "" : "!border-l-2 ") +
              (down === midi
                ? "bg-graphite/40"
                : !over && !held && key === i
                ? "bg-graphite/20"
                : "bg-pale")
            }
            style={{
              left: `${(i / WIDE) * 100}%`,
              width: `${100 / WIDE}%`,
              height: `${(TALL / HIGH) * 100}%`,
            }}
          >
            {wrong === midi && (
              <span className="absolute inset-x-0 top-[61%] text-center text-xl leading-none">
                ×
              </span>
            )}
          </button>
        ))}
        {BLACK.map(([midi, i]) => (
          <button
            key={midi}
            type="button"
            tabIndex={-1}
            aria-label="Play a black key"
            onPointerDown={() => play(midi)}
            className={
              "absolute top-0 -translate-x-1/2 transition-colors duration-150 " +
              (down === midi ? "bg-ash" : "bg-graphite")
            }
            style={{
              left: `${(i / WIDE) * 100}%`,
              width: `${58 / WIDE}%`,
              height: `${((TALL - 1.75) / HIGH) * 100}%`,
            }}
          />
        ))}
        <Hand
          note={held ? step - 1 : at}
          held={held}
          finger={held ? (FINGERS[step - 1] as number) : over ? 0 : finger}
          wide={WIDE}
          tall={TALL}
          high={HIGH}
        />
      </div>
      <div className="mx-auto mt-6 max-w-2xl">
        <Said>
          {wrong !== null
            ? "Not that one. The app waits until you find it."
            : under
            ? step < 8
              ? "No fingers left, so the thumb goes under."
              : "Now the middle finger goes over the thumb."
            : "Press a key to play it yourself."}
        </Said>
      </div>
    </div>
  );
}
