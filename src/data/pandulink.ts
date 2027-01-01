// The long version of the first case. Everything here was checked against the
// code. It says how the system is put together, and leaves out limits, key
// details and anything else that would only help someone get round it.

import { type Chapter } from "./studies";

export const chapters: Chapter[] = [
  {
    title: "How it works",
    cast: {
      buyer: { thing: "reader", name: "You", x: 0, y: 0 },
      server: { thing: "server", name: "My server", x: 2, y: 0 },
      me: { thing: "person", name: "Me", x: 4, y: 0 },
      iphone: { thing: "phone", name: "Your iPhone", x: 0, y: 2 },
      spare: { thing: "phone", name: "Spare Android", x: 2, y: 2 },
      car: { thing: "dashboard", name: "Car screen", x: 4, y: 2 },
    },
    slides: [
      {
        text: "Your iPhone connects to an old Android phone over Wi-Fi, and that phone plugs into your car. Now you have wireless CarPlay.",
        moves: [
          { sends: "dashboard", path: ["iphone", "spare"] },
          { sends: "dashboard", path: ["spare", "car"] },
        ],
      },
      {
        text: "The Android phone gets its licence from my server once. After that it works without internet.",
        moves: [
          { sends: "message", path: ["spare", "server"] },
          { sends: "verdict", path: ["server", "spare"] },
        ],
      },
      {
        text: "When I make a new version, I upload it to the server and the phone updates itself from there.",
        moves: [
          { sends: "blocks", path: ["me", "server"] },
          { sends: "blocks", path: ["server", "spare"] },
        ],
      },
      {
        text: "If something's not working, you message on WhatsApp. A bot answers first, and gets me if it can't help.",
        moves: [
          { sends: "message", path: ["buyer", "server"] },
          { sends: "message", path: ["server", "buyer"] },
          { sends: "message", path: ["server", "me"] },
        ],
      },
    ],
  },
  {
    title: "Moving to a new phone",
    lead: "One licence works on one phone. If you change phones, the licence moves with you.",
    figure: "licence",
  },
  {
    title: "Sending out an update",
    lead: "The apps aren't on the Play Store, so I had to build my own way of updating them.",
    cast: {
      laptop: { thing: "computer", name: "My laptop", x: 0, y: 0 },
      github: { thing: "blocks", name: "GitHub", x: 0, y: 2 },
      server: { thing: "server", name: "My server", x: 2, y: 0 },
      few: { thing: "phone", name: "A few phones", x: 2, y: 2 },
      rest: { thing: "phone", name: "Everyone else", x: 4, y: 0 },
    },
    slides: [
      {
        text: "I finish a new version and GitHub builds the app from it.",
        moves: [
          { sends: "page", path: ["laptop", "github"] },
          { sends: "blocks", path: ["github", "laptop"] },
        ],
      },
      {
        text: "I sign the app on my own laptop and upload it. The signature proves it came from me.",
        moves: [{ sends: "verdict", path: ["laptop", "server"] }],
      },
      {
        text: "A few phones get it first. If nothing breaks, everyone else gets it too.",
        moves: [
          { sends: "verdict", path: ["server", "few"] },
          { sends: "verdict", path: ["server", "rest"] },
        ],
      },
      {
        text: "Every phone checks for my signature. Anything without it gets turned away.",
        moves: [
          { sends: "page", path: ["server", "few"] },
          { sends: "page", path: ["few", "server"] },
        ],
      },
    ],
  },
  {
    title: "Answering customers",
    lead: "Customers message on WhatsApp in English, Malay or Chinese, and a bot replies first.",
    cast: {
      customer: { thing: "reader", name: "Customer", x: 0, y: 0 },
      bot: { thing: "server", name: "Bot", x: 2, y: 0 },
      help: { thing: "page", name: "Help pages", x: 4, y: 0 },
      me: { thing: "person", name: "Me", x: 2, y: 2 },
    },
    slides: [
      {
        text: "A customer asks a question, or sends a photo of their car screen.",
        moves: [{ sends: "message", path: ["customer", "bot"] }],
      },
      {
        text: "The bot looks it up in my help pages and replies.",
        moves: [
          { sends: "page", path: ["help", "bot"] },
          { sends: "message", path: ["bot", "customer"] },
        ],
      },
      {
        text: "If it's about an order, the bot emails them a code first to check it's really them.",
        moves: [
          { sends: "page", path: ["bot", "customer"] },
          { sends: "verdict", path: ["customer", "bot"] },
        ],
      },
      {
        text: "If it's a refund, or the bot doesn't know, it messages me and I take over.",
        moves: [
          { sends: "message", path: ["customer", "bot"] },
          { sends: "message", path: ["bot", "me"] },
        ],
      },
    ],
  },
  {
    title: "Keeping it running",
    lead: "I run this alone, so I automated as much as I could.",
    cast: {
      laptop: { thing: "computer", name: "My laptop", x: 0, y: 0 },
      tests: { thing: "verdict", name: "Tests", x: 2, y: 0 },
      server: { thing: "server", name: "My server", x: 4, y: 0 },
      phone: { thing: "phone", name: "My phone", x: 4, y: -2 },
      db: { thing: "database", name: "Database", x: 4, y: 2 },
      backup: { thing: "database", name: "Backup", x: 2, y: 2 },
      copy: { thing: "database", name: "Test copy", x: 0, y: 2 },
    },
    slides: [
      {
        text: "Around 1,000 tests run before any change goes live.",
        moves: [
          { sends: "page", path: ["laptop", "tests"] },
          { sends: "verdict", path: ["tests", "server"] },
        ],
      },
      {
        text: "If a bad change still gets through, I can undo it from my phone.",
        moves: [{ sends: "message", path: ["phone", "server"] }],
      },
      {
        text: "The database gets backed up every night. The backup is then restored somewhere else, to check that it works.",
        moves: [
          { sends: "page", path: ["db", "backup"] },
          { sends: "page", path: ["backup", "copy"] },
        ],
      },
    ],
  },
];

// The car and CarPlay links stand on other people's work

export const stack =
  "Kotlin, TypeScript, Next.js, Cloudflare Workers and R2, Supabase, Stripe, Resend";
