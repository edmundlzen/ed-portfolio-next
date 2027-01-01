import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { type Project } from "~/data/projects";
import { stopOfCase } from "~/world/path";

// Collaborators are credited by @handle, and the handles are real
function withHandles(text: string) {
  return text.split(/(@\w+)/).map((part, i) =>
    part.startsWith("@") ? (
      <a
        key={i}
        href={`https://github.com/${part.slice(1)}`}
        target="_blank"
        rel="noreferrer"
        className="plain-link"
      >
        {part}
      </a>
    ) : (
      part
    )
  );
}

const PICTURE_TIME = 5000; // ms each picture stays, while someone is there

interface ProjectCardProps {
  project: Project;
  index: number;
}

// Room to stand in front of a glass case. The case itself is part of the
// world; this holds the label still while the visitor is there.
const ProjectCard = ({ project, index }: ProjectCardProps) => {
  const [mediaIndex, setMediaIndex] = useState(0);
  const media = project.media[mediaIndex] ?? project.media[0];
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const justSwiped = useRef(false);
  const flipped = index % 2 === 1;

  const count = project.media.length;
  const articleRef = useRef<HTMLElement>(null);
  const plateRef = useRef<HTMLButtonElement>(null);
  const [here, setHere] = useState(false);
  // Until someone picks a picture themselves, they take turns
  const [chosen, setChosen] = useState(false);
  const turning = here && !chosen && count > 1;

  useEffect(() => {
    const article = articleRef.current;
    if (!article || count < 2) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const observer = new IntersectionObserver(
      ([entry]) => setHere(entry?.isIntersecting ?? false),
      { rootMargin: "-50% 0px -50% 0px" }
    );
    observer.observe(article);
    return () => observer.disconnect();
  }, [count]);

  useEffect(() => {
    if (!turning) return;
    // Have the next one ready, so it never arrives late
    const next = project.media[(mediaIndex + 1) % count];
    if (next) new window.Image().src = next.src.replace(/webm$/, "webp");
    const timer = window.setInterval(() => {
      const plate = plateRef.current;
      const film = plate?.querySelector("video");
      // Not while it is being looked at closely, or a film is still running
      if (plate?.getAttribute("aria-pressed") === "true") return;
      if (document.hidden || (film && !film.paused)) return;
      setMediaIndex((i) => (i + 1) % count);
    }, PICTURE_TIME);
    return () => window.clearInterval(timer);
  }, [turning, mediaIndex, count, project.media]);

  const stepMedia = (direction: number) => {
    setChosen(true);
    setMediaIndex((i) => (i + direction + count) % count);
  };

  const onTouchStart = (event: React.TouchEvent) => {
    const touch = event.touches[0];
    if (touch) touchStart.current = { x: touch.clientX, y: touch.clientY };
  };

  const onTouchEnd = (event: React.TouchEvent) => {
    const start = touchStart.current;
    touchStart.current = null;
    if (!start || project.media.length < 2) return;
    const touch = event.changedTouches[0];
    if (!touch) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      justSwiped.current = true;
      stepMedia(dx < 0 ? 1 : -1);
    }
  };

  return (
    <article
      ref={articleRef}
      data-kind={project.kind}
      data-stop={stopOfCase(index)}
      className="relative h-[145vh]"
    >
      <div data-stop={stopOfCase(index) + 1} className="absolute top-[45vh]" />
      <div className="stand sticky top-0 mx-auto grid h-screen max-w-7xl grid-rows-[62%_1fr] gap-x-12 px-6 [height:100svh] md:grid-cols-12 md:grid-rows-1 md:items-center md:px-10">
        <div
          className={
            "h-full py-16 md:col-span-8 md:h-1/2 md:py-0 " +
            (flipped ? "md:order-2" : "")
          }
        >
          {media && (
            <button
              ref={plateRef}
              data-case={index}
              className="plate cursor-zoom-in touch-pan-y aria-pressed:cursor-zoom-out"
              aria-label={`Look closer: ${media.alt}`}
              onTouchStart={onTouchStart}
              onTouchEnd={onTouchEnd}
              onClick={() => {
                if (justSwiped.current) {
                  justSwiped.current = false;
                  return;
                }
                // Walk up to it, or step back
                window.dispatchEvent(
                  new CustomEvent("inspect", { detail: index })
                );
              }}
            >
              {media.src.endsWith(".webm") ? (
                <video
                  key={media.src}
                  src={media.src}
                  poster={media.src.replace(/webm$/, "webp")}
                  loop={!turning}
                  onEnded={() => {
                    if (turning) setMediaIndex((i) => (i + 1) % count);
                  }}
                  muted
                  playsInline
                  preload="none"
                />
              ) : (
                <Image
                  key={media.src}
                  src={media.src}
                  alt={media.alt}
                  width={1080}
                  height={720}
                  loading="eager"
                  // Already the right size, and not to be compressed twice
                  unoptimized
                />
              )}
            </button>
          )}
        </div>
        {/* Above the glass, or its links could not be reached on a phone */}
        <div
          data-words={`${stopOfCase(index)} ${stopOfCase(index) + 1}`}
          className={
            "pointer-events-none relative z-10 md:col-span-4 [&_:is(a,button)]:pointer-events-auto " +
            (flipped ? "md:order-1" : "")
          }
        >
          <h3 className="font-carved text-3xl leading-tight text-graphite md:text-4xl">
            {project.title}
          </h3>
          <p className="mt-2 max-w-xs text-lg leading-snug text-graphite md:mt-3">
            {project.summary}
          </p>
          <p className="mt-2 text-ash md:mt-3">
            {withHandles(project.role)}
            {project.tech.length > 0 && (
              <span className="block max-md:[@media(max-height:720px)]:hidden">
                {project.tech.join(", ")}
              </span>
            )}
          </p>
          {project.links && (
            <div className="mt-2 flex items-center gap-x-6 text-lg text-graphite md:mt-4">
              {project.links.map(({ label, href }) =>
                href.startsWith("/") ? (
                  <Link key={href} href={href} scroll={false} className="key">
                    {label}
                  </Link>
                ) : (
                  <a
                    key={href}
                    href={href}
                    target="_blank"
                    rel="noreferrer"
                    className="plain-link py-2"
                  >
                    {label}
                  </a>
                )
              )}
            </div>
          )}
          {project.media.length > 1 && (
            <div className="-ml-1.5 mt-1 flex md:mt-3">
              {project.media.map((m, i) => (
                <button
                  key={m.src}
                  aria-label={`Show ${i + 1} of ${project.media.length}: ${
                    m.alt
                  }`}
                  aria-pressed={i === mediaIndex}
                  onClick={() => {
                    setChosen(true);
                    setMediaIndex(i);
                  }}
                  className="group/dot flex h-11 items-center px-1.5"
                >
                  <span
                    className={
                      "block h-0.5 w-8 " +
                      (i === mediaIndex
                        ? "bg-graphite"
                        : "bg-graphite/30 group-hover/dot:bg-graphite/60")
                    }
                  />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </article>
  );
};

export default ProjectCard;
