import { type NextPage } from "next";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import { useEffect, useState } from "react";
import { ProjectCard, ProjectIndex } from "~/components";
import Footprints from "~/components/Footprints";
import Hint from "~/components/Hint";
import { goTo } from "~/components/ProjectIndex";
import { FLAT, SEND_ON, pick } from "~/components/view";
import {
  EMAIL,
  GITHUB_URL,
  LINKEDIN_URL,
  OPEN_TO,
  RESUME_URL,
  SKILLS,
  WHO,
} from "~/data/about";
import { projects } from "~/data/projects";
import { LAST_STOP, stopOfCase } from "~/world/path";
import World from "~/world/World";

const QUIET = "py-2 hover:underline hover:underline-offset-4";

interface OutLinkProps {
  href: string;
  nth?: number;
  children: string;
}

function OutLink({ href, nth, children }: OutLinkProps) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className={QUIET}>
      {children}
      {nth && <Hint nth={nth} />}
    </a>
  );
}

function Nav({ again }: { again?: boolean }) {
  return (
    <nav
      ref={(nav) => {
        // The copy at the end of the page is only there to be seen
        if (nav && again) nav.inert = true;
      }}
      data-words={again ? LAST_STOP : 0}
      className="absolute inset-x-0 top-0 z-10 flex justify-between px-6 py-5 text-lg text-graphite md:justify-end md:gap-10 md:px-10 md:py-7"
    >
      <a
        href="#projects"
        onClick={(event) => {
          // No #hash in the URL: a reload would go back to it
          event.preventDefault();
          goTo(stopOfCase(0));
        }}
        className={QUIET}
      >
        Projects
      </a>
      <OutLink href={RESUME_URL}>Résumé</OutLink>
      <OutLink href={GITHUB_URL}>GitHub</OutLink>
      <a
        href="#contact"
        onClick={(event) => {
          event.preventDefault();
          goTo(LAST_STOP - 1);
        }}
        className={QUIET}
      >
        Contact
      </a>
      <Link
        href={FLAT}
        prefetch={false}
        onClick={() => pick("2d")}
        aria-label="2D version"
        className={QUIET}
      >
        2D<span className="max-md:hidden"> version</span>
      </Link>
    </nav>
  );
}

// Hangs from the top of the page, on a phone between two of the links there. One pull and the only lights left are the
// ones somebody forgot in the cases.
function LightCord() {
  const [on, setOn] = useState(true);
  return (
    <button
      aria-label={on ? "Turn the lights off" : "Turn the lights on"}
      title={on ? "Lights off" : "Lights on"}
      data-off={on ? undefined : ""}
      onClick={() => {
        setOn(!on);
        window.dispatchEvent(new CustomEvent("lights", { detail: !on }));
      }}
      className="cord group fixed left-[calc(37.5%+28px)] top-14 z-20 flex h-14 w-11 -translate-x-1/2 justify-center md:left-0 md:translate-x-0"
    >
      <span className="absolute -top-20 flex h-[7.5rem] flex-col items-center transition-transform duration-300 ease-out group-hover:translate-y-1 group-active:translate-y-3 group-active:duration-75">
        <span className="w-px flex-1 bg-graphite" />
        <span className="h-3 w-1.5 rounded-full bg-graphite" />
      </span>
    </button>
  );
}

// The room takes a moment. A line in the fog says so, and how much of it is here:
// World.tsx knows, and until that has arrived itself there is only the start of it.
function Arriving() {
  return (
    <>
      <div role="status" className="arriving">
        <div>
          <span className="sr-only">Loading</span>
          <i />
        </div>
      </div>
      <noscript>
        <style>{".arriving{display:none}"}</style>
      </noscript>
    </>
  );
}

function Hero({ again }: { again?: boolean }) {
  return (
    <section
      id={again ? undefined : "top"}
      data-stop={again ? LAST_STOP : 0}
      aria-hidden={again}
      className="relative h-screen [height:100svh]"
    >
      {again && <Nav again />}
      <div
        data-words={again ? LAST_STOP : 0}
        className="absolute inset-x-0 top-0 flex h-screen flex-col justify-end gap-x-10 gap-y-2 px-6 pb-8 [height:100svh] md:flex-row md:items-end md:justify-between md:px-10 md:pb-10"
      >
        <h1 className="font-carved text-5xl leading-none text-graphite md:text-7xl">
          Edmund Lim
        </h1>
        <p className="max-w-md text-xl leading-snug text-graphite [text-wrap:balance] md:text-right">
          {WHO}
        </p>
      </div>
    </section>
  );
}

function Skills() {
  return (
    <section data-stop="2" className="relative h-screen">
      <div
        data-words="2"
        className="absolute inset-x-0 top-0 flex h-screen flex-col justify-center px-6 [height:100svh] md:px-10"
      >
        {/* Written on the directory in the lobby, when there is a lobby */}
        <div className="directory">
          <h2 className="mb-6 font-carved text-5xl leading-none text-graphite md:text-6xl">
            What I build
          </h2>
          <dl className="space-y-4">
            {SKILLS.map(([name, made]) => (
              <div key={name}>
                <dt className="font-carved text-3xl leading-tight text-graphite md:text-4xl">
                  {name}
                </dt>
                <dd className="text-xl text-graphite">{made}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}

function Projects() {
  return (
    <section>
      <h2 className="sr-only">Projects</h2>
      <div id="projects">
        {projects.map((project, i) => (
          <ProjectCard key={project.slug} project={project} index={i} />
        ))}
      </div>
      {/* The last case is empty */}
      <div
        data-stop={stopOfCase(projects.length)}
        className="relative h-[130vh]"
      >
        <div
          data-stop={stopOfCase(projects.length) + 1}
          className="absolute top-[30vh]"
        />
      </div>
    </section>
  );
}

function Contact() {
  return (
    // A long way with nothing in it first
    <section
      id="contact"
      data-stop={LAST_STOP - 1}
      className="relative mt-[110vh] h-screen [height:100svh]"
    >
      <h2 className="sr-only">Contact</h2>
      <div
        data-words={LAST_STOP - 1}
        className="absolute inset-x-0 top-0 flex h-screen flex-col justify-end px-6 pb-8 [height:100svh] md:px-10 md:pb-10"
      >
        <a
          href={`mailto:${EMAIL}`}
          className="self-start py-2 font-carved text-3xl leading-none text-graphite hover:underline hover:decoration-1 hover:underline-offset-8 md:text-5xl"
        >
          {EMAIL}
          <Hint nth={0} />
        </a>
        <p className="mt-1 max-w-xl text-xl leading-snug text-graphite">
          {OPEN_TO}
        </p>
        <p className="mt-1 flex flex-wrap gap-x-6 text-xl text-graphite">
          <OutLink href={RESUME_URL} nth={1}>
            Résumé
          </OutLink>
          <OutLink href={GITHUB_URL} nth={2}>
            GitHub
          </OutLink>
          <OutLink href={LINKEDIN_URL} nth={3}>
            LinkedIn
          </OutLink>
          <Link href="/this-site" scroll={false} className={QUIET}>
            How this was made
            <Hint nth={4} />
          </Link>
        </p>
      </div>
    </section>
  );
}

const Home: NextPage = () => {
  // Drop any section hash left in the URL so reloads start at the top
  const router = useRouter();
  useEffect(() => {
    if (window.location.hash) {
      void router.replace(window.location.pathname, undefined, {
        shallow: true,
        scroll: false,
      });
    }
  }, [router]);

  return (
    <>
      <Head>
        <title>Edmund Lim</title>
        <meta
          name="description"
          content="Edmund Lim, full-stack developer in Johor, Malaysia. Shipping web, mobile and backend since 2020, usually as the only developer."
        />
        <meta name="theme-color" content="#F6F8F9" />
        <script dangerouslySetInnerHTML={{ __html: SEND_ON }} />
      </Head>
      <main className="place relative font-body">
        <World />
        <Arriving />
        <Nav />
        <LightCord />
        <ProjectIndex />
        <Footprints />
        <Hero />
        {/* Nothing to read here: the car park, and the walk in */}
        <div data-stop="1" className="h-screen" />
        <Skills />
        <Projects />
        <Contact />
        {/* The beginning, again */}
        <Hero again />
      </main>
    </>
  );
};

export default Home;
