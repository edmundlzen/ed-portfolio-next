import { useEffect, useState } from "react";
import { LAST_STOP } from "~/world/path";

// The way off the path. W, A, S and D do the same.
export default function Footprints() {
  const [loose, setLoose] = useState(false);
  const [locked, setLocked] = useState(false); // the mouse is the head
  const [zoomed, setZoomed] = useState(false);
  const [hushed, setHushed] = useState(false);
  const [known, setKnown] = useState(false); // how it works

  useEffect(() => {
    let timer = 0;
    const onLoose = (event: Event) => {
      window.clearTimeout(timer);
      timer = 0;
      setLoose((event as CustomEvent<boolean>).detail);
      setKnown(false);
      setZoomed(false);
    };
    const onZoomed = (event: Event) =>
      setZoomed((event as CustomEvent<boolean>).detail);
    const onHushed = (event: Event) =>
      setHushed((event as CustomEvent<boolean>).detail);
    const onLocked = (event: Event) =>
      setLocked((event as CustomEvent<boolean>).detail);
    // Time to read the rest of it while walking
    const onMoved = () => {
      timer ||= window.setTimeout(() => setKnown(true), 3500);
    };
    window.addEventListener("loose", onLoose);
    window.addEventListener("locked", onLocked);
    window.addEventListener("zoomed", onZoomed);
    window.addEventListener("hushed", onHushed);
    window.addEventListener("moved", onMoved);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("loose", onLoose);
      window.removeEventListener("locked", onLocked);
      window.removeEventListener("zoomed", onZoomed);
      window.removeEventListener("hushed", onHushed);
      window.removeEventListener("moved", onMoved);
    };
  }, []);

  const name = !loose ? "Walk around" : locked ? "Esc to go back" : "Back";
  return (
    <>
      <div
        data-words={`1 ${LAST_STOP - 1}`}
        className="footprints bottom-3 right-1 z-20 md:bottom-6 md:right-4"
      >
        <button
          onClick={(event) => {
            if (event.detail) event.currentTarget.blur();
            window.dispatchEvent(new Event("roam"));
          }}
          className="flex h-11 items-center gap-2.5 px-2.5 text-lg leading-none text-graphite underline-offset-4 hover:underline"
        >
          {name}
          <svg viewBox="0 0 20 24" aria-hidden className="h-6 w-5 fill-current">
            <path d="M5 8.2c2 0 3.1 1.7 3 4-.1 1.7-.7 2.6-.9 4.1H3.3c-.2-1.5-1.100-2.400-1.200-4.100C2 9.900 3.100 8.200 5 8.200ZM3.400 17.800h3.600c.2 2.300-.5 3.700-1.800 3.700s-2-1.400-1.800-3.700Z" />
            <path d="M15 1.700c1.900 0 3 1.700 2.900 4-.1 1.700-1 2.600-1.200 4.100h-3.800c-.2-1.500-.8-2.400-.9-4.100-.1-2.300 1-4 3-4ZM13 11.300h3.600c.2 2.300-.5 3.700-1.800 3.700s-2-1.400-1.800-3.700Z" />
          </svg>
        </button>
      </div>
      {/* Anything with a mouse has keys for these */}
      {loose && (
        <div className="fixed bottom-3 left-3 z-20 flex gap-2 text-lg leading-none text-graphite [@media(hover:hover)]:hidden">
          <button
            className="h-11 px-2.5"
            onClick={() => window.dispatchEvent(new Event("zoom"))}
          >
            {zoomed ? "Zoom out" : "Zoom in"}
          </button>
          <button
            className="h-11 px-2.5"
            onClick={() => window.dispatchEvent(new Event("hush"))}
          >
            {hushed ? "Sound on" : "Sound off"}
          </button>
        </div>
      )}
      <p
        role="status"
        className={
          "pointer-events-none fixed inset-x-10 bottom-20 z-10 text-center text-lg leading-snug text-graphite transition-opacity duration-700 md:bottom-9 md:text-xl " +
          (loose && !known ? "" : "opacity-0")
        }
      >
        {loose && (
          <>
            <span className="[@media(hover:none)]:hidden">
              WASD to walk, Shift to run, Space to jump, E to open, Z to zoom, M
              for {hushed ? "sound" : "silence"}.{!locked && " Drag to look."}
            </span>
            <span className="[@media(hover:hover)]:hidden">
              Tap where you want to go. Drag to look.
            </span>
          </>
        )}
      </p>
    </>
  );
}
