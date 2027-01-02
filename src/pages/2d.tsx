import { type NextPage } from "next";
import Head from "next/head";
import Link from "next/link";
import { useEffect, useState } from "react";
import withHandles from "~/components/handles";
import { pick, picked, why, type Why } from "~/components/view";
import {
  EMAIL,
  GITHUB_URL,
  LINKEDIN_URL,
  OPEN_TO,
  RESUME_URL,
  SKILLS,
  WHO,
} from "~/data/about";
import { projects, type Project } from "~/data/projects";

const COLUMN = "mx-auto max-w-6xl px-6 md:px-10";
const QUIET = "py-2 hover:underline hover:underline-offset-4";

const SORRY: Record<Why, string> = {
  none: "This browser can't show the 3D version, so here it is in 2D.",
  slow: "The 3D version was running slowly here, so this is the 2D one.",
  weak: "This is the 2D version, which is lighter to load.",
};

// On a large screen the building fills the header, whatever is cut off at the sides, so
// it is twice as wide as that is tall
const ACROSS = "(min-width: 768px) max(100vw, min(200vh, 112rem)), 100vw";

// Pictures of the room (npm run stills)
function Still({
  name,
  alt,
  wide,
  first,
}: {
  name: string;
  alt: string;
  wide?: boolean;
  first?: boolean;
}) {
  return (
    // Already small, in the sizes there are
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/flat/${name}-small.webp`}
      srcSet={
        `/flat/${name}-small.webp 720w, /flat/${name}.webp 1440w` +
        (wide
          ? `, /flat/${name}-large.webp 2560w, /flat/${name}-huge.webp 3840w`
          : "")
      }
      sizes={wide ? ACROSS : "(min-width: 768px) 32rem, 100vw"}
      width={wide ? 1440 : 720}
      height={720}
      alt={alt}
      loading={first ? "eager" : "lazy"}
      decoding="async"
      {...(first ? { fetchpriority: "high" } : {})}
      className="h-auto w-full"
    />
  );
}

function ToRoom({ className, short }: { className: string; short?: boolean }) {
  return (
    // A page of its own, so that nothing of it is loaded from here
    // eslint-disable-next-line @next/next/no-html-link-for-pages
    <a
      href="/"
      onClick={() => pick("3d")}
      aria-label="3D version"
      className={className}
    >
      3D<span className={short ? "max-md:hidden" : ""}> version</span>
    </a>
  );
}

function Case({ project, flipped }: { project: Project; flipped: boolean }) {
  const { slug, title, summary, role, tech, media, links } = project;
  const shown = media.find(({ src }) => !src.endsWith("webm")) ?? media[0];
  return (
    <article
      id={slug}
      className="grid items-center gap-x-16 gap-y-6 md:grid-cols-2"
    >
      <div className={flipped ? "md:order-2" : ""}>
        <Still
          name={slug}
          alt={`${title} in its glass case. ${shown?.alt ?? ""}`}
        />
      </div>
      <div className="px-6 md:px-0">
        <h3 className="font-carved text-3xl leading-tight md:text-5xl">
          {title}
        </h3>
        <p className="mt-3 max-w-md text-xl leading-snug">{summary}</p>
        <p className="mt-3 text-lg leading-snug text-ash">
          {withHandles(role)}
          {tech.length > 0 && <span className="block">{tech.join(", ")}</span>}
        </p>
        {links && (
          <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-lg">
            {links.map(({ label, href }) =>
              href.startsWith("/") ? (
                <Link
                  key={href}
                  href={href}
                  prefetch={false}
                  scroll={false}
                  className="key"
                >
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
      </div>
    </article>
  );
}

const Flat: NextPage = () => {
  const [reason, setReason] = useState<Why | null>(null);
  useEffect(() => {
    const given = why();
    if (given && !picked()) setReason(given);
  }, []);

  return (
    <>
      <Head>
        <title>Edmund Lim</title>
        <meta
          name="description"
          content="Edmund Lim, full-stack developer in Johor, Malaysia. Shipping web, mobile and backend since 2020, usually as the only developer."
        />
        <meta name="theme-color" content="#F6F8F9" />
        <link rel="canonical" href="https://edmundlzen.dev/" />
      </Head>
      <main className="place relative font-body text-graphite">
        <nav className="inset-x-0 top-0 z-10 flex justify-between px-6 py-5 text-lg md:absolute md:justify-end md:gap-x-10 md:px-10 md:py-7">
          <a href="#projects" className={QUIET}>
            Projects
          </a>
          <a
            href={RESUME_URL}
            target="_blank"
            rel="noreferrer"
            className={QUIET}
          >
            Résumé
          </a>
          <a
            href={GITHUB_URL}
            target="_blank"
            rel="noreferrer"
            className={QUIET}
          >
            GitHub
          </a>
          <a href="#contact" className={QUIET}>
            Contact
          </a>
          <ToRoom className={QUIET} short />
        </nav>
        {reason && (
          <p
            role="status"
            className="inset-x-0 top-20 z-10 px-6 pb-5 text-lg md:absolute md:px-10 md:text-right"
          >
            {SORRY[reason]}
          </p>
        )}

        {/* On a large screen the words are on the picture, as they are in the room */}
        <header className="relative md:[&_img]:h-screen md:[&_img]:max-h-[56rem] md:[&_img]:object-cover">
          <Still
            name="building"
            alt="A white model of an office block under glass, in a long white room"
            wide
            first
          />
          <div className="flex flex-col justify-between gap-x-10 gap-y-3 px-6 pt-7 md:absolute md:inset-x-0 md:bottom-0 md:flex-row md:items-end md:px-10 md:pb-10">
            <h1 className="font-carved text-5xl leading-none md:text-7xl">
              Edmund Lim
            </h1>
            <p className="max-w-md text-xl leading-snug md:text-right">{WHO}</p>
          </div>
        </header>

        <section className={`${COLUMN} pt-24 md:pt-40`}>
          <h2 className="font-carved text-4xl leading-none md:text-6xl">
            What I build
          </h2>
          <dl className="mt-8 grid gap-x-16 gap-y-6 md:mt-12 md:grid-cols-2">
            {SKILLS.map(([name, made]) => (
              <div key={name}>
                <dt className="font-carved text-3xl leading-tight">{name}</dt>
                <dd className="text-xl">{made}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section id="projects" className="pt-24 md:pt-40">
          <h2 className="sr-only">Projects</h2>
          <div className="mx-auto max-w-6xl space-y-20 md:space-y-28 md:px-10">
            {projects.map((project, i) => (
              <Case
                key={project.slug}
                project={project}
                flipped={i % 2 === 1}
              />
            ))}
          </div>
        </section>

        <section id="contact" className="pb-16 pt-20 md:pt-28">
          <div className="mx-auto grid max-w-6xl items-center gap-x-16 gap-y-6 md:grid-cols-2 md:px-10">
            <Still name="empty" alt="The last glass case, which is empty" />
            <div className="px-6 md:px-0">
              <h2 className="sr-only">Contact</h2>
              <a
                href={`mailto:${EMAIL}`}
                className="inline-block py-2 font-carved text-3xl leading-none hover:underline hover:decoration-1 hover:underline-offset-8"
              >
                {EMAIL}
              </a>
              <p className="mt-2 max-w-md text-xl leading-snug">{OPEN_TO}</p>
              <p className="mt-2 flex flex-wrap gap-x-6 text-xl">
                <a
                  href={RESUME_URL}
                  target="_blank"
                  rel="noreferrer"
                  className={QUIET}
                >
                  Résumé
                </a>
                <a
                  href={GITHUB_URL}
                  target="_blank"
                  rel="noreferrer"
                  className={QUIET}
                >
                  GitHub
                </a>
                <a
                  href={LINKEDIN_URL}
                  target="_blank"
                  rel="noreferrer"
                  className={QUIET}
                >
                  LinkedIn
                </a>
                <ToRoom className={QUIET} />
              </p>
            </div>
          </div>
        </section>
      </main>
    </>
  );
};

export default Flat;
