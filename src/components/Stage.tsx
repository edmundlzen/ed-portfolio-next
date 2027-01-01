import { type NextComponentType, type NextPageContext } from "next";
import { useRouter } from "next/router";
import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { FLAT } from "~/components/view";

type Page = NextComponentType<NextPageContext, unknown, object>;
type Sheet = { Page: Page; props: object; path: string };

const AWAY = 240; // ms, the same as .sheet[data-leaving]

const Over = createContext<string | null>(null);
// The homepage this page is lying over, if it is not a page of its own
export const useOver = () => useContext(Over);

const useBeforePaint =
  typeof window === "undefined" ? useEffect : useLayoutEffect;

const HOMES = ["/", FLAT];

// The room, or the 2D page, stays where it is while something is read on top of it,
// so going back is only a matter of taking the page away. Opened from a link
// somewhere else, a page is just a page.
export default function Stage({
  Component,
  pageProps,
}: {
  Component: Page;
  pageProps: object;
}) {
  const router = useRouter();
  const { pathname, asPath } = router;
  const room = useRef<Page | null>(null);
  const sheet = useRef<Sheet | null>(null);
  const [, redraw] = useState(0);

  const home = HOMES.includes(pathname);
  const from = useRef("/");
  if (home) {
    room.current = Component;
    from.current = pathname;
  } else if (pathname !== "/[slug]") room.current = null;
  if (!home) {
    sheet.current = room.current
      ? { Page: Component, props: pageProps, path: asPath }
      : null;
  }
  const Room = room.current;
  const over = !!Room && !home;

  const roomRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);

  useBeforePaint(() => {
    if (roomRef.current) roomRef.current.inert = over;
    if (over) {
      // So that the arrow keys scroll the page and not the room
      sheetRef.current?.focus({ preventScroll: true });
      return;
    }
    window.dispatchEvent(new Event("resume"));
  }, [over, asPath]);

  useEffect(() => {
    if (!over) return;
    // One scroll bar at a time, once the room is out of sight
    const root = document.documentElement;
    const timer = window.setTimeout(
      () => root.setAttribute("data-sheet", ""),
      400
    );
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        void router.push(from.current, from.current, { scroll: false });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(timer);
      root.removeAttribute("data-sheet");
      window.removeEventListener("keydown", onKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [over]);

  useEffect(() => {
    if (!home || !sheet.current) return;
    const timer = window.setTimeout(() => {
      sheet.current = null;
      redraw((n) => n + 1);
    }, AWAY);
    return () => window.clearTimeout(timer);
  }, [home]);

  // The browser's own back button would send the room to its beginning
  useEffect(() => {
    router.beforePopState(({ url, as, options }) => {
      const between = /^\/([\w-]*)([?#].*)?$/.test(as);
      if (!room.current || !between || options.scroll === false) return true;
      // From one homepage to the other is a way like any other
      const path = as.replace(/[?#].*$/, "");
      if (HOMES.includes(path) && path !== from.current) return true;
      void router.replace(url, as, { ...options, scroll: false });
      return false;
    });
    return () => router.beforePopState(() => true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!Room) return <Component {...pageProps} />;
  const { Page: Top, props, path } = sheet.current ?? {};
  return (
    <>
      <div key="room" ref={roomRef}>
        <Room />
      </div>
      {Top && (
        <div
          key={path}
          ref={sheetRef}
          tabIndex={-1}
          className="sheet"
          data-leaving={home ? "" : undefined}
        >
          <Over.Provider value={from.current}>
            <Top {...props} />
          </Over.Provider>
        </div>
      )}
    </>
  );
}
