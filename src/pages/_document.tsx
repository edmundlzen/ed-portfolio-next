import { Html, Head, Main, NextScript } from "next/document";

export default function Document() {
  return (
    <Html lang="en" className="bg-ink">
      <Head>
        {/* The office block as a capital E
            (regenerate with scripts/make-favicon.mjs) */}
        {["16", "32", "192"].map((px) => (
          <link
            key={px}
            rel="icon"
            type="image/png"
            sizes={`${px}x${px}`}
            href={`/favicon-${px}.png`}
          />
        ))}
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <meta property="og:title" content="Edmund Lim, full-stack developer" />
        <meta
          property="og:description"
          content="Shipping web, mobile and backend since 2020, usually as the only developer. Open to part-time and contract work."
        />
        <meta property="og:type" content="website" />
        <meta property="og:url" content="https://edmundlzen.dev" />
        <meta
          property="og:image"
          content="https://edmundlzen.dev/preview.jpg"
        />
        <meta name="twitter:card" content="summary_large_image" />
        <meta
          name="twitter:image"
          content="https://edmundlzen.dev/preview.jpg"
        />
      </Head>
      <body>
        <Main />
        <NextScript />
      </body>
    </Html>
  );
}
