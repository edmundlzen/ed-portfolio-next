import { type NextPage } from "next";
import Head from "next/head";
import Image from "next/image";
import Link from "next/link";
import {
  chapters,
  credits,
  stack,
  system,
  type Chapter,
} from "~/data/pandulink";

const SITE = "https://pandulink.my";
const COLUMN = "mx-auto max-w-7xl px-6 md:px-10";

// Things in a row, joined by a line that says how one reaches the next. On a
// phone the row stands on its end.
function Row({ name, stops }: (typeof system)[number]) {
  return (
    <div className="grid gap-y-4 border-t border-graphite/20 py-7 md:grid-cols-12 md:items-center md:gap-x-12 md:py-9">
      <h3 className="text-lg text-ash md:col-span-3">{name}</h3>
      <ol className="flex flex-col md:col-span-9 md:flex-row md:items-center">
        {stops.map(({ name: stop, by }) => (
          <li
            key={stop}
            className={
              "flex flex-col md:flex-row md:items-center " +
              (by ? "md:flex-1" : "")
            }
          >
            <span className="font-carved text-2xl leading-tight md:whitespace-nowrap">
              {stop}
            </span>
            {by && (
              <span className="my-1.5 ml-1 border-l border-graphite/40 py-1.5 pl-4 text-ash md:mx-4 md:my-0 md:flex-1 md:-translate-y-3 md:border-b md:border-l-0 md:px-0 md:pb-1 md:pt-0 md:text-center">
                {by}
              </span>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}

function Part({ title, lead, steps, notes }: Chapter) {
  return (
    <section className={`${COLUMN} pt-24 md:pt-40`}>
      <h2 className="font-carved text-4xl leading-tight md:text-6xl">
        {title}
      </h2>
      <p className="mt-4 max-w-2xl text-xl leading-snug md:mt-6 md:text-2xl md:leading-snug">
        {lead}
      </p>
      {steps.length > 0 && (
        <ol className="mt-10 grid gap-x-10 gap-y-8 md:mt-16 md:grid-cols-4">
          {steps.map(({ name, text }, i) => (
            <li key={name} className="border-t border-graphite pt-4">
              <h3 className="flex gap-3 font-carved text-2xl">
                <span aria-hidden className="text-ash">
                  {i + 1}
                </span>
                {name}
              </h3>
              <p className="mt-2 text-lg leading-snug">{text}</p>
            </li>
          ))}
        </ol>
      )}
      <dl className="mt-12 grid gap-x-10 gap-y-7 md:mt-16 md:grid-cols-3 md:gap-y-10">
        {notes.map(({ name, text }) => (
          <div key={name}>
            <dt className="text-lg font-medium">{name}</dt>
            <dd className="mt-1 text-lg leading-snug text-ash">{text}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

const PanduLink: NextPage = () => (
  <>
    <Head>
      <title>PanduLink, by Edmund Lim</title>
      <meta
        name="description"
        content="How PanduLink works: offline licensing, signed updates and WhatsApp support behind wireless CarPlay for Malaysian cars."
      />
      <meta name="theme-color" content="#F6F8F9" />
    </Head>
    <main className="place relative pb-16 font-body text-graphite">
      <nav className={`${COLUMN} flex justify-between py-5 text-lg md:py-7`}>
        <Link
          href="/"
          className="py-2 hover:underline hover:underline-offset-4"
        >
          Edmund Lim
        </Link>
        <a
          href={SITE}
          target="_blank"
          rel="noreferrer"
          className="py-2 hover:underline hover:underline-offset-4"
        >
          pandulink.my
        </a>
      </nav>

      <header
        className={`${COLUMN} grid gap-x-12 gap-y-8 pt-10 md:grid-cols-12 md:items-end md:pt-20`}
      >
        <div className="md:col-span-5">
          <h1 className="font-carved text-5xl leading-none md:text-7xl">
            PanduLink
          </h1>
          <p className="mt-5 max-w-md text-xl leading-snug md:mt-7 md:text-2xl md:leading-snug">
            Many Malaysian cars have a screen that can only mirror a phone.
            PanduLink puts CarPlay and Android Auto on it, with an app instead
            of a box.
          </p>
          <p className="mt-4 max-w-md text-lg leading-snug text-ash">
            I built the apps, the shop, the licence server and the support desk.
          </p>
        </div>
        <Image
          src="/projects/pandulink/carplay.webp"
          alt="CarPlay on a Smart Link head unit, as shown on pandulink.my"
          width={1440}
          height={810}
          priority
          unoptimized
          className="h-auto w-full md:col-span-7"
        />
      </header>

      <section className={`${COLUMN} pt-20 md:pt-32`}>
        <h2 className="sr-only">The system</h2>
        {system.map((row) => (
          <Row key={row.name} {...row} />
        ))}
      </section>

      {chapters.map((chapter) => (
        <Part key={chapter.title} {...chapter} />
      ))}

      <footer className={`${COLUMN} pt-24 md:pt-40`}>
        <div className="grid gap-x-12 gap-y-6 border-t border-graphite/20 pt-7 text-lg leading-snug md:grid-cols-2">
          <p>
            <span className="text-ash">Made with</span> {stack}.
          </p>
          <p>
            <span className="text-ash">
              The car and CarPlay connections build on open-source work:
            </span>{" "}
            {credits.map(({ name, href }, i) => (
              <span key={name}>
                {i > 0 && ", "}
                <a
                  href={href}
                  target="_blank"
                  rel="noreferrer"
                  className="plain-link"
                >
                  {name}
                </a>
              </span>
            ))}
            .
          </p>
        </div>
        <Link
          href="/"
          className="mt-14 inline-block py-2 font-carved text-3xl hover:underline hover:decoration-1 hover:underline-offset-8"
        >
          Back to the room
        </Link>
      </footer>
    </main>
  </>
);

export default PanduLink;
