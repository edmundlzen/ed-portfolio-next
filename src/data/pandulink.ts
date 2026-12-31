// The long version of the first case. Everything here was checked against the
// code. It says how the system is put together, and leaves out limits, key
// details and anything else that would only help someone get round it.

export interface Step {
  name: string;
  text: string;
}

export interface Chapter {
  title: string;
  lead: string;
  steps: Step[];
  notes: Step[];
}

// What talks to what. Each row reads left to right, and `by` is how one thing
// reaches the next.
export const system: {
  name: string;
  stops: { name: string; by?: string }[];
}[] = [
  {
    name: "In the car",
    stops: [
      { name: "iPhone", by: "Wi-Fi" },
      { name: "Spare Android phone", by: "USB" },
      { name: "Car screen" },
    ],
  },
  {
    name: "Behind it",
    stops: [
      { name: "PanduLink app", by: "Signed replies" },
      { name: "Cloudflare Worker", by: "Row-level security" },
      { name: "Postgres" },
    ],
  },
  {
    name: "When someone asks",
    stops: [
      { name: "WhatsApp", by: "Webhook" },
      { name: "Support bot", by: "Hand-off" },
      { name: "Me" },
    ],
  },
];

export const chapters: Chapter[] = [
  {
    title: "Licensing",
    lead: "A car park has no signal, so a licence has to work offline. Moving one to a new phone is the hard part: the old phone has to prove it let go.",
    steps: [
      {
        name: "Ask",
        text: "The buyer picks the new phone on the website. The move waits.",
      },
      {
        name: "Release",
        text: "The old phone checks in and gets a signed instruction to give up its licence.",
      },
      {
        name: "Prove",
        text: "It deletes the licence, then signs a receipt with a key that can't leave its hardware-backed keystore.",
      },
      {
        name: "Issue",
        text: "The server checks the receipt, retires the old licence and issues the new one in a single transaction.",
      },
    ],
    notes: [
      {
        name: "Signed, not trusted",
        text: "Licences and server replies are signed with Ed25519. Each kind of message has its own label, so one can't pass for another.",
      },
      {
        name: "Try before buying",
        text: "Fifteen free drives, counted on the phone and the server, so the real car is the compatibility test.",
      },
      {
        name: "One contract, two languages",
        text: "The Kotlin app and the TypeScript server are tested against the same signing vectors, byte for byte.",
      },
    ],
  },
  {
    title: "Updates",
    lead: "The apps update themselves from my server, not a store. So the server is never trusted with the key that signs a release.",
    steps: [
      {
        name: "Tag",
        text: "A version tag builds both apps, signs them and uploads them as drafts.",
      },
      {
        name: "Check",
        text: "The server reads each APK, hashes it and refuses any certificate but ours.",
      },
      {
        name: "Sign",
        text: "The release manifest is signed on my own machine, with a separate key.",
      },
      {
        name: "Roll out",
        text: "A percentage of phones get it first. Each phone checks the signature, hash and certificate before installing.",
      },
    ],
    notes: [
      {
        name: "Two keys, two jobs",
        text: "The server's key signs licences. It can't sign an update, so breaking into the server can't push code to a car.",
      },
      {
        name: "A way back",
        text: "Features can be switched off remotely, inside the same signed manifest. Nothing updates while driving.",
      },
    ],
  },
  {
    title: "WhatsApp support",
    lead: "Buyers here expect to message a person. A bot on Meta's official API answers first, in English, Malay or Chinese, and knows when to stop.",
    steps: [
      {
        name: "Listen",
        text: "The webhook's signature is checked and answered at once. The bot waits a moment, so three quick messages get one reply.",
      },
      {
        name: "Answer",
        text: "A language model replies from the site's own help pages, with live prices and car list. It can read photos of the screen.",
      },
      {
        name: "Verify",
        text: "For orders and licences, the customer first proves their email with a code.",
      },
      {
        name: "Hand over",
        text: "Refunds, upset customers and anything it can't settle come to me on Telegram. I reply from the admin inbox and the bot goes quiet.",
      },
    ],
    notes: [
      {
        name: "Never out of date",
        text: "Its knowledge is generated from the website. If the help pages change and it isn't rebuilt, the tests fail.",
      },
      {
        name: "Says nothing it shouldn't",
        text: "An unknown email gets the same answer as a real one, so nobody can find out who bought. Chats are deleted after 30 days.",
      },
    ],
  },
  {
    title: "Keeping it running",
    lead: "One person runs all of it, so most of the work is making mistakes cheap.",
    steps: [],
    notes: [
      {
        name: "About 1,000 tests",
        text: "They run on every change to the server, with separate SQL tests for the database.",
      },
      {
        name: "Deploys",
        text: "Merging to main ships it, but only after the tests pass. A bad release is rolled back in seconds, from a phone if need be.",
      },
      {
        name: "Backups",
        text: "The database is dumped every night, and every dump is restored into an empty one to prove it works.",
      },
      {
        name: "Dev can't touch live",
        text: "Any copy that isn't the real site refuses the live database and live payment keys.",
      },
      {
        name: "Agents as staff",
        text: "An MCP server gives AI agents the admin tools, with separate credentials for reading, support and releases.",
      },
      {
        name: "Payments",
        text: "Stripe takes cards and FPX. Orders, licences, refunds and referral commissions follow from its webhooks.",
      },
    ],
  },
];

// The car and CarPlay links stand on other people's work
export const credits = [
  { name: "HeadLink", href: "https://github.com/adyra/HeadLink" },
  { name: "AA Bridge", href: "https://github.com/alimorgaan/AA-Bridge" },
  { name: "CarAALink", href: "https://github.com/JObersi10/CarAALink" },
  { name: "DiPlay", href: "https://github.com/shihabal3amri/DiPlay" },
];

export const stack =
  "Kotlin, TypeScript, Next.js, Cloudflare Workers and R2, Supabase, Stripe, Resend";
