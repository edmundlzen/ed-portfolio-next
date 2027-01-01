import { type AppType } from "next/dist/shared/lib/utils";
import { Analytics } from "@vercel/analytics/react";
import localFont from "next/font/local";
import { Alegreya_Sans, Fraunces, Marcellus, Sora } from "next/font/google";

import Stage from "~/components/Stage";
import "~/styles/globals.css";

const mono = localFont({
  src: "../../public/fonts/Cascadia/CascadiaCode.ttf",
  variable: "--font-mono",
  weight: "200 700",
  display: "swap",
  preload: false,
});

const serif = Fraunces({
  style: ["normal", "italic"],
  subsets: ["latin"],
  variable: "--font-serif",
  display: "swap",
  preload: false,
});

const sans = Sora({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
  preload: false,
});

// The homepage: capitals cut in stone, and a body face drawn by hand
const carved = Marcellus({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-carved",
  display: "swap",
});

const body = Alegreya_Sans({
  weight: ["400", "500"],
  subsets: ["latin"],
  variable: "--font-body",
  display: "swap",
});

const MyApp: AppType = ({ Component, pageProps }) => {
  return (
    <div
      className={`${mono.variable} ${serif.variable} ${sans.variable} ${carved.variable} ${body.variable} font-sans`}
    >
      <Stage Component={Component} pageProps={pageProps as object} />
      <Analytics />
    </div>
  );
};

export default MyApp;
