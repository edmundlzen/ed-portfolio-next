// The long version of a case: how it was built, and what was hard about it.
// Everything here was checked against the code, and can be asked about.
import { type Thing } from "~/world/pictograms";
import * as pandulink from "./pandulink";

// What is on the floor, and where. Something without a drawing is only a corner
// for a line to go round.
export type Cast = Record<
  string,
  { thing?: Thing; name: string; x: number; y: number }
>;

// One sentence, and what gets sent where while it is read
export interface Slide {
  text: string;
  moves: { sends: Thing; path: string[] }[];
}

export interface Chapter {
  title: string;
  lead?: string;
  figure?: string; // its own drawing, from src/figures
  cast?: Cast;
  slides?: Slide[];
}

export interface Study {
  slug: string;
  title: string;
  description: string; // for search engines and link previews
  lead: string;
  link?: { label: string; href: string };
  image: { src: string; alt: string; width: number; height: number };
  chapters: Chapter[];
  stack: string;
}

export const studies: Study[] = [
  {
    slug: "pandulink",
    title: "PanduLink",
    description:
      "How PanduLink works: offline licences, signed updates and WhatsApp support behind wireless CarPlay for Malaysian cars.",
    lead: "Adds wireless CarPlay and Android Auto to Malaysian cars using a spare Android phone. I built the apps, website, server and WhatsApp bot.",
    link: { label: "pandulink.my", href: "https://pandulink.my" },
    image: {
      src: "/projects/pandulink/carplay.webp",
      alt: "CarPlay on a Smart Link head unit, as shown on pandulink.my",
      width: 1440,
      height: 810,
    },
    chapters: pandulink.chapters,
    stack: pandulink.stack,
  },
  {
    slug: "causeway-vtl",
    title: "Causeway VTL Ticket Info",
    description:
      "A Python bot that told 7,000+ people about bus tickets home before they sold out.",
    lead: "Checks the bus site for tickets between Singapore and Malaysia and sends them to a Telegram channel. Made during the 2022 travel ban, when scalper bots were buying most of them.",
    image: {
      src: "/projects/causeway_vtl/messages_view.webp",
      alt: "Two alerts in the Telegram channel, sold in 18.91 and 20.65 seconds",
      width: 1208,
      height: 1118,
    },
    chapters: [
      {
        title: "How it worked",
        cast: {
          site: { thing: "computer", name: "Bus website", x: 0, y: 0 },
          bot: { thing: "server", name: "My bot", x: 2, y: 0 },
          channel: { thing: "phone", name: "Telegram", x: 4, y: 0 },
          people: { thing: "glad", name: "7,000+ people", x: 4, y: -2 },
        },
        slides: [
          {
            text: "The bot kept checking the bus company's website for new tickets.",
            moves: [
              { sends: "message", path: ["bot", "site"] },
              { sends: "page", path: ["site", "bot"] },
            ],
          },
          {
            text: "When it found one, it posted it in a Telegram channel.",
            moves: [
              { sends: "page", path: ["site", "bot"] },
              { sends: "message", path: ["bot", "channel"] },
            ],
          },
          {
            text: "Over 7,000 people got a notification and could go and buy it.",
            moves: [{ sends: "message", path: ["channel", "people"] }],
          },
          {
            text: "Once the ticket was gone, the bot edited the message to say SOLD and how long it lasted.",
            moves: [
              { sends: "page", path: ["site", "bot"] },
              { sends: "verdict", path: ["bot", "channel"] },
            ],
          },
        ],
      },
      {
        title: "Checking every page at once",
        lead: "Tickets sold out in about 20 seconds. At first my scraper checked the 50 pages one by one, which was too slow. So I switched to parallel threads, where each page gets its own worker and they all load at the same time.",
        figure: "causeway",
      },
    ],
    stack: "Python, Beautiful Soup, the Telegram Bot API and Heroku",
  },
  {
    slug: "stratviz",
    title: "StratViz",
    description:
      "How StratViz turns snap-together blocks into a backtest, in the browser.",
    lead: "Build a trading strategy with blocks and backtest it in the browser. No coding needed.",
    image: {
      src: "/projects/stratviz/builder.webp",
      alt: "A strategy built from blocks, beside its backtest",
      width: 2520,
      height: 1500,
    },
    chapters: [
      {
        title: "How it works",
        cast: {
          you: { thing: "reader", name: "You", x: 0, y: 0 },
          blocks: { thing: "blocks", name: "Blocks", x: 2, y: 0 },
          rules: { thing: "page", name: "Rules", x: 2, y: 2 },
          results: { thing: "chart", name: "Results", x: 0, y: 2 },
          prices: { thing: "database", name: "Old prices", x: 4, y: 2 },
        },
        slides: [
          {
            text: "You build a strategy by snapping blocks together. They say when to buy and when to sell.",
            moves: [{ sends: "blocks", path: ["you", "blocks"] }],
          },
          {
            text: "The app turns your blocks into a list of rules.",
            moves: [{ sends: "page", path: ["blocks", "rules"] }],
          },
          {
            text: "It runs those rules on old prices, as if you had been trading back then.",
            moves: [
              { sends: "page", path: ["prices", "rules"] },
              { sends: "chart", path: ["rules", "results"] },
            ],
          },
          {
            text: "You see how much you would have made or lost. Change a block and it runs again.",
            moves: [
              { sends: "chart", path: ["results", "you"] },
              { sends: "blocks", path: ["you", "blocks"] },
            ],
          },
        ],
      },
      {
        title: "Catching indicators that cheat",
        lead: "An indicator is a line that helps you decide when to trade. Some of them use future prices by mistake, so they look great in a test but can't work in real life. I check for this by hiding the future.",
        figure: "stratviz",
      },
    ],
    stack: "TypeScript, Next.js, Blockly, DuckDB, Zod and Vitest",
  },
  {
    slug: "woodshed",
    title: "Woodshed",
    description:
      "How Woodshed, a Mac app, teaches piano pieces over MIDI and works out where every finger goes.",
    lead: "A Mac app for learning piano pieces. Plug in a digital piano and it shows you which keys and fingers to use, then waits for you to play them.",
    image: {
      src: "/projects/woodshed/both_hands.webp",
      alt: "Two hands on the keyboard showing the fingering",
      width: 1216,
      height: 800,
    },
    chapters: [
      {
        title: "How it works",
        cast: {
          sheet: { thing: "score", name: "Sheet music", x: -2, y: 0 },
          app: { thing: "computer", name: "Woodshed", x: 0, y: 0 },
          you: { thing: "person", name: "You", x: 2, y: 0 },
          piano: { thing: "piano", name: "Your piano", x: 2, y: 2 },
          corner: { name: "", x: 0, y: 2 },
        },
        slides: [
          {
            text: "You add a piece as sheet music.",
            moves: [{ sends: "score", path: ["sheet", "app"] }],
          },
          {
            text: "The app works out which finger should play each note, and shows you.",
            moves: [{ sends: "page", path: ["app", "you"] }],
          },
          {
            text: "You plug in your piano and start playing. The app hears every note.",
            moves: [
              { sends: "message", path: ["you", "piano"] },
              { sends: "message", path: ["piano", "corner", "app"] },
            ],
          },
          {
            text: "It waits until you play the right note before moving on.",
            moves: [
              { sends: "message", path: ["you", "piano"] },
              { sends: "message", path: ["piano", "corner", "app"] },
              { sends: "verdict", path: ["app", "you"] },
            ],
          },
        ],
      },
      {
        title: "Choosing the fingers",
        lead: "Most sheet music doesn't tell you which fingers to use, so the app works it out. Here it is playing a C major scale, with the hand from the app.",
        figure: "woodshed",
      },
      {
        title: "Learning a piece",
        lead: "You learn two bars at a time, with less help each time.",
        cast: {
          lights: { thing: "lamp", name: "Keys that light up", x: 0, y: 0 },
          score: { thing: "score", name: "Sheet music", x: 2, y: -2 },
          you: { thing: "person", name: "You", x: 2, y: 0 },
          app: { thing: "computer", name: "Woodshed", x: 4, y: 0 },
          piano: { thing: "piano", name: "Your piano", x: 2, y: 2 },
        },
        slides: [
          {
            text: "First, the keys light up on screen and you follow along.",
            moves: [
              { sends: "lamp", path: ["lights", "you"] },
              { sends: "score", path: ["score", "you"] },
              { sends: "message", path: ["you", "piano"] },
            ],
          },
          {
            text: "Then the lights go off, and you read from the sheet music.",
            moves: [
              { sends: "score", path: ["score", "you"] },
              { sends: "message", path: ["you", "piano"] },
            ],
          },
          {
            text: "Then the sheet music goes away too, and you play from memory.",
            moves: [{ sends: "message", path: ["you", "piano"] }],
          },
          {
            text: "The app brings it back after 1, 3, 7 and 17 days so you don't forget it.",
            moves: [
              { sends: "message", path: ["app", "you"] },
              { sends: "message", path: ["you", "piano"] },
            ],
          },
        ],
      },
    ],
    stack: "Swift, SwiftUI, Metal, Core MIDI and Verovio",
  },
  {
    slug: "trading-research",
    title: "Trading Research",
    description:
      "Over 400 studies of futures markets, and how I check results for luck.",
    lead: "I've been testing whether a computer can predict the Nasdaq, the US tech stock index, well enough to make money after fees. Over 400 studies so far, and most ideas don't work.",
    image: {
      src: "/projects/trading_research/studies.webp",
      alt: "Every study as a dot, on the day it was written up",
      width: 1280,
      height: 853,
    },
    chapters: [
      {
        title: "How I test an idea",
        cast: {
          prices: { thing: "database", name: "Old prices", x: 0, y: 0 },
          model: { thing: "computer", name: "Model", x: 2, y: 0 },
          new: { thing: "database", name: "New days", x: 2, y: -2 },
          result: { thing: "chart", name: "Profit", x: 4, y: 0 },
          fees: { thing: "coins", name: "Trading fees", x: 4, y: -2 },
          mixed: { thing: "blocks", name: "Shuffled data", x: 2, y: 2 },
        },
        slides: [
          {
            text: "I train a model on old market prices, so it can learn what usually happens next.",
            moves: [{ sends: "page", path: ["prices", "model"] }],
          },
          {
            text: "Then I test it on days it has never seen, like it would be in real life.",
            moves: [
              { sends: "page", path: ["new", "model"] },
              { sends: "chart", path: ["model", "result"] },
            ],
          },
          {
            text: "I take away the cost of every trade. A lot of ideas stop making money here.",
            moves: [{ sends: "coins", path: ["result", "fees"] }],
          },
          {
            text: "I shuffle the data and try again, 200 times. If shuffled data does just as well, my result was only luck.",
            moves: [
              { sends: "blocks", path: ["mixed", "model"] },
              { sends: "chart", path: ["model", "result"] },
            ],
          },
        ],
      },
      {
        title: "Why I check for luck",
        lead: "If you test enough ideas, one will look good by accident. My best rule out of 1,440 looked good too, but it didn't beat luck, so I dropped it. Here's the same thing with people.",
        figure: "trading",
      },
      {
        title: "If my code crashes",
        lead: "Python decides when to trade. A separate program inside NinjaTrader, the trading platform, places the orders. If Python stops, that program cleans up.",
        cast: {
          python: { thing: "server", name: "Python", x: 0, y: 0 },
          ninja: { thing: "computer", name: "NinjaTrader", x: 2, y: 0 },
          waiting: { thing: "page", name: "Waiting orders", x: 4, y: 0 },
          open: { thing: "chart", name: "Open trades", x: 2, y: 2 },
        },
        slides: [
          {
            text: "Python decides to buy or sell, and NinjaTrader places the order.",
            moves: [
              { sends: "message", path: ["python", "ninja"] },
              { sends: "page", path: ["ninja", "waiting"] },
            ],
          },
          {
            text: "If Python goes quiet for 10 seconds, any orders still waiting get cancelled.",
            moves: [{ sends: "page", path: ["waiting", "ninja"] }],
          },
          {
            text: "If it's still quiet after 3 minutes, anything still open gets closed.",
            moves: [{ sends: "chart", path: ["open", "ninja"] }],
          },
        ],
      },
    ],
    stack: "Python, Polars, DuckDB, LightGBM, FastAPI and C#",
  },
  {
    slug: "uthm-ride",
    title: "UTHM Ride",
    description:
      "How UTHM Ride runs live ride bidding for students inside Telegram.",
    lead: "Ride bidding for students at my university. You post a ride and drivers bid for it, all inside Telegram. Built in under a week.",
    link: {
      label: "Source",
      href: "https://github.com/edmundlzen/uthm-ride",
    },
    image: {
      src: "/projects/uthm_ride/bids.webp",
      alt: "A ride request with three drivers bidding, in the app's demo",
      width: 740,
      height: 1334,
    },
    chapters: [
      {
        title: "Getting a ride",
        lead: "When you pick a driver, the other offers are rejected in the same step. Two drivers can't end up with the same ride.",
        figure: "ride",
      },
    ],
    stack: "Next.js, TypeScript, Supabase, Leaflet and Sentry",
  },
  {
    slug: "this-site",
    title: "This site",
    description:
      "How edmundlzen.dev was made: a room in WebGL2 with no 3D library, modelled in code.",
    lead: "Built with WebGL2 and no 3D library. All the models are made in code.",
    link: {
      label: "Source",
      href: "https://github.com/edmundlzen/ed-portfolio-next",
    },
    image: {
      src: "/preview.jpg",
      alt: "The office block in the snow, where the site begins",
      width: 1200,
      height: 630,
    },
    chapters: [
      {
        title: "How it works",
        cast: {
          code: { thing: "computer", name: "Code", x: 0, y: 0 },
          model: { thing: "model", name: "Model", x: 2, y: 0 },
          lamp: { thing: "lamp", name: "Lamp", x: 2, y: -2 },
          device: { thing: "phone", name: "Your device", x: 4, y: 0 },
          you: { thing: "reader", name: "You", x: 4, y: 2 },
        },
        slides: [
          {
            text: "I write every model in code, like the office and the cars.",
            moves: [{ sends: "page", path: ["code", "model"] }],
          },
          {
            text: "My laptop works out how light bounces around each one, for day and night.",
            moves: [{ sends: "lamp", path: ["lamp", "model"] }],
          },
          {
            text: "The light is saved with the model, so your device doesn't have to work it out.",
            moves: [{ sends: "model", path: ["model", "device"] }],
          },
          {
            text: "When you scroll, you're moving a camera through the room.",
            moves: [{ sends: "camera", path: ["you", "device"] }],
          },
        ],
      },
      {
        title: "How the light works",
        lead: "Light bounces off the walls and floor before it reaches you, which is why shadows aren't fully black. Drag the lamp to move it.",
        figure: "light",
      },
    ],
    stack:
      "TypeScript, WebGL2, GLSL, Next.js and Tailwind CSS, with Claude Code",
  },
];
