import { type GetStaticPaths, type GetStaticProps, type NextPage } from "next";
import Head from "next/head";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { projects } from "~/data/projects";
import { useOver } from "~/components/Stage";
import { FLAT, isFlat } from "~/components/view";
import { studies, type Chapter, type Study } from "~/data/studies";
import Causeway from "~/figures/Causeway";
import Light from "~/figures/Light";
import { LicenceMove } from "~/figures/PanduLink";
import Ride from "~/figures/Ride";
import StratViz from "~/figures/StratViz";
import Trading from "~/figures/Trading";
import Woodshed from "~/figures/Woodshed";
import Story from "~/figures/Slides";

const COLUMN = "mx-auto max-w-7xl px-6 md:px-10";
const QUIET = "py-2 hover:underline hover:underline-offset-4";

const FIGURES: Record<string, () => JSX.Element> = {
  licence: LicenceMove,
  causeway: Causeway,
  stratviz: StratViz,
  woodshed: Woodshed,
  trading: Trading,
  ride: Ride,
  light: Light,
};
function Figure({ name }: { name: string }) {
  const Drawn = FIGURES[name];
  return Drawn ? <Drawn /> : null;
}

function Part({ title, lead, figure, cast, slides }: Chapter) {
  return (
    <section className={`${COLUMN} pt-24 md:pt-40`}>
      <h2 className="font-carved text-4xl leading-tight md:text-6xl">
        {title}
      </h2>
      {lead && (
        <p className="mt-4 max-w-2xl text-xl leading-snug md:mt-6 md:text-2xl md:leading-snug">
          {lead}
        </p>
      )}
      <div className="mt-10 md:mt-16">
        {figure && <Figure name={figure} />}
        {cast && slides && <Story cast={cast} slides={slides} />}
      </div>
    </section>
  );
}

interface Props {
  study: Study;
  role: string | null;
  next: { slug: string; title: string };
}

const StudyPage: NextPage<Props> = ({ study, role, next }) => {
  const { title, lead, link, image, chapters } = study;
  const over = useOver();
  // Back to whichever homepage they came from
  const [home, setHome] = useState(over ?? "/");
  useEffect(() => {
    if (!over && isFlat()) setHome(`${FLAT}#${study.slug}`);
  }, [over, study.slug]);
  const tall = image.height > image.width;
  const big = "inline-block py-2 font-carved text-3xl hover:underline";
  return (
    <>
      <Head>
        <title>{`${title}, by Edmund Lim`}</title>
        <meta name="description" content={study.description} />
        <meta name="theme-color" content="#F6F8F9" />
      </Head>
      <main className="place relative pb-16 font-body text-graphite">
        <nav className={`${COLUMN} flex justify-between py-5 text-lg md:py-7`}>
          <Link href={home} scroll={!over} className={QUIET}>
            Back
          </Link>
          {link && (
            <a
              href={link.href}
              target="_blank"
              rel="noreferrer"
              className={QUIET}
            >
              {link.label}
            </a>
          )}
        </nav>

        <header
          className={`${COLUMN} grid gap-x-12 gap-y-8 pt-10 md:grid-cols-12 md:pt-20 ${
            tall ? "md:items-start" : "md:items-end"
          }`}
        >
          <div className="md:col-span-5">
            <h1 className="font-carved text-5xl leading-none md:text-7xl">
              {title}
            </h1>
            <p className="mt-5 max-w-md text-xl leading-snug md:mt-7 md:text-2xl md:leading-snug">
              {lead}
            </p>
            {role && <p className="mt-4 text-lg text-ash">{role}</p>}
          </div>
          <Image
            {...image}
            alt={image.alt}
            priority
            unoptimized
            className={
              "h-auto w-full md:col-span-7 " +
              // A phone's screen stands up, and would fill the page
              (tall ? "max-w-sm md:justify-self-end" : "")
            }
          />
        </header>

        {chapters.map((chapter) => (
          <Part key={chapter.title} {...chapter} />
        ))}

        <footer className={`${COLUMN} pt-24 md:pt-40`}>
          <div className="grid gap-x-12 gap-y-6 border-t border-graphite/20 pt-7 text-lg leading-snug md:grid-cols-2">
            <p>
              <span className="text-ash">Made with</span> {study.stack}
            </p>
          </div>
          <div className="mt-14 flex flex-col items-start justify-between gap-x-12 gap-y-2 md:flex-row">
            <Link
              href={home}
              scroll={!over}
              className={`${big} hover:decoration-1 hover:underline-offset-8`}
            >
              Back
            </Link>
            <Link
              href={`/${next.slug}`}
              scroll={!over}
              className={`${big} hover:decoration-1 hover:underline-offset-8`}
            >
              <span className="text-ash">Next:</span> {next.title}
            </Link>
          </div>
        </footer>
      </main>
    </>
  );
};

export const getStaticPaths: GetStaticPaths = () => ({
  paths: studies.map(({ slug }) => ({ params: { slug } })),
  fallback: false,
});

export const getStaticProps: GetStaticProps<Props> = ({ params }) => {
  const i = studies.findIndex(({ slug }) => slug === params?.slug);
  const study = studies[i];
  const next = studies[(i + 1) % studies.length];
  if (!study || !next) return { notFound: true };
  return {
    props: {
      study,
      role: projects.find(({ slug }) => slug === study.slug)?.role ?? null,
      next: { slug: next.slug, title: next.title },
    },
  };
};

export default StudyPage;
