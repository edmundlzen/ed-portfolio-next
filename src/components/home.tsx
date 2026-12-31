import { type NextPage } from "next";
import Head from "next/head";
import { useRouter } from "next/router";
import { useEffect, useState } from "react";
import { ProjectCard, ProjectIndex } from "~/components";
import { goTo } from "~/components/ProjectIndex";
import { projects } from "~/data/projects";
import { LAST_STOP, stopOfCase } from "~/world/path";
import World from "~/world/World";

const SKILLS = [
  "TypeScript",
  "Python",
  "Kotlin",
  "C#",
  "React",
  "React Native",
  "Next.js",
  "Node.js",
];

const EMAIL = "edmundlzen@gmail.com";
const GITHUB_URL = "https://github.com/edmundlzen";

// The fancy build (/resume/Edmund_Resume_old.pdf) still exists in public/ but is
// intentionally not linked anywhere for now.
const RESUME_URL = "/resume/Edmund_Resume_Simple.pdf";

function OutLink({ href, children }: { href: string; children: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="py-2 hover:underline hover:underline-offset-4"
    >
      {children}
    </a>
  );
}

function Nav({ again }: { again?: boolean }) {
  const link = "py-2 hover:underline hover:underline-offset-4";

  return (
    <nav
      ref={(nav) => {
        // The copy at the end of the page is only there to be seen
        if (nav && again) nav.inert = true;
      }}
      className="absolute inset-x-0 top-0 z-10 flex justify-between px-6 py-5 text-lg text-graphite md:justify-end md:gap-10 md:px-10 md:py-7"
    >
      <a
        href="#projects"
        onClick={(event) => {
          // No #hash in the URL: a reload would go back to it
          event.preventDefault();
          goTo(stopOfCase(0));
        }}
        className={link}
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
        className={link}
      >
        Contact
      </a>
    </nav>
  );
}

// Hangs from the top of the page. One pull and the only lights left are the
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
      className="cord group fixed left-1/2 top-14 z-20 flex h-14 w-11 -translate-x-1/2 justify-center md:left-0 md:translate-x-0"
    >
      <span className="absolute -top-20 flex h-[7.5rem] flex-col items-center transition-transform duration-300 ease-out group-hover:translate-y-1 group-active:translate-y-3 group-active:duration-75">
        <span className="w-px flex-1 bg-graphite" />
        <span className="h-3 w-1.5 rounded-full bg-graphite" />
      </span>
    </button>
  );
}

function Hero({ again }: { again?: boolean }) {
  return (
    <section
      id={again ? undefined : "top"}
      data-stop={again ? LAST_STOP : 0}
      aria-hidden={again}
      className="relative flex h-screen flex-col justify-end gap-x-10 gap-y-2 px-6 pb-8 [height:100svh] md:flex-row md:items-end md:justify-between md:px-10 md:pb-10"
    >
      {again && <Nav again />}
      <h1 className="font-carved text-5xl leading-none text-graphite md:text-7xl">
        Edmund Lim
      </h1>
      <p className="text-xl text-graphite">
        Full-stack developer. 5+ years in production.
      </p>
    </section>
  );
}

function Skills() {
  return (
    <section
      data-stop="1"
      className="relative flex min-h-screen flex-col justify-center px-6 py-24 md:px-10"
    >
      <h2 className="sr-only">Skills</h2>
      <ul className="over-view relative font-carved text-3xl leading-snug text-graphite md:text-5xl md:leading-snug">
        {SKILLS.map((skill) => (
          <li key={skill}>{skill}</li>
        ))}
      </ul>
    </section>
  );
}

function Projects() {
  return (
    <section>
      <h2 className="sr-only">Projects</h2>
      {/* Nothing to read here: the walk in */}
      <div data-stop="2" className="h-screen" />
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
      className="mt-[110vh] flex h-screen flex-col justify-end px-6 pb-8 [height:100svh] md:px-10 md:pb-10"
    >
      <h2 className="sr-only">Contact</h2>
      <a
        href={`mailto:${EMAIL}`}
        className="self-start py-2 font-carved text-3xl leading-none text-graphite hover:underline hover:decoration-1 hover:underline-offset-8 md:text-5xl"
      >
        {EMAIL}
      </a>
      <p className="mt-1 text-xl text-graphite">Open to work, remote-first.</p>
      <p className="mt-1 flex gap-x-6 text-xl text-graphite">
        <OutLink href={RESUME_URL}>Résumé</OutLink>
        <OutLink href={GITHUB_URL}>GitHub</OutLink>
      </p>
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
          content="Edmund Lim, full-stack developer from Johor, Malaysia. 5+ years in production across web, mobile and backend."
        />
        <meta name="theme-color" content="#F6F8F9" />
      </Head>
      <main className="place relative font-body">
        <World />
        <Nav />
        <LightCord />
        <ProjectIndex />
        <Hero />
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
