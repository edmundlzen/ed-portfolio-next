// @ts-check

/**
 * Run `build` or `dev` with `SKIP_ENV_VALIDATION` to skip env validation.
 * This is especially useful for Docker builds.
 */
!process.env.SKIP_ENV_VALIDATION && (await import("./src/env.mjs"));

/** @type {import("next").NextConfig} */
const config = {
  reactStrictMode: true,

  /**
   * If you have the "experimental: { appDir: true }" setting enabled, then you
   * must comment the below `i18n` config out.
   *
   * @see https://github.com/vercel/next.js/issues/41980
   */
  i18n: {
    locales: ["en"],
    defaultLocale: "en",
  },
  // The résumé is a PDF. /resume used to be a page, and resume.edmundlzen.dev
  // points at this same deployment, so route that one by Host header.
  async redirects() {
    return [
      {
        source: "/",
        has: [{ type: "host", value: "resume.edmundlzen.dev" }],
        destination: "https://edmundlzen.dev/resume/Edmund_Resume_Simple.pdf",
        permanent: false,
      },
      {
        source: "/resume",
        destination: "/resume/Edmund_Resume_Simple.pdf",
        permanent: false,
      },
    ];
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "icon-library.com",
        port: "",
        pathname: "/images/**",
      },
      {
        protocol: "https",
        hostname: "avatars.githubusercontent.com",
        port: "",
        pathname: "/**",
      },
    ],
  },
};
export default config;
