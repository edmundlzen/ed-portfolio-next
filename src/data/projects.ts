export interface ProjectMedia {
  src: string;
  alt: string;
}

export interface ProjectLink {
  label: string;
  href: string;
}

export interface Project {
  slug: string;
  title: string;
  kind: string;
  summary: string;
  role: string; // what I was, and when
  tech: string[];
  media: ProjectMedia[];
  links?: ProjectLink[];
}

// In the same order as the scenes in world/geometry.ts
export const projects: Project[] = [
  {
    slug: "pandulink",
    title: "PanduLink",
    kind: "Android apps",
    summary:
      "Adds wireless CarPlay and Android Auto to Malaysian cars using a spare Android phone.",
    role: "Founder and sole developer, 2026",
    tech: ["Kotlin", "Next.js", "Cloudflare", "Postgres"],
    media: [
      {
        src: "/projects/pandulink/carplay.webp",
        alt: "CarPlay on a Smart Link head unit, as shown on pandulink.my",
      },
      {
        src: "/projects/pandulink/gauges.webp",
        alt: "Live engine gauges in the Circuit theme",
      },
    ],
    links: [
      { label: "How it works", href: "/pandulink" },
      { label: "pandulink.my", href: "https://pandulink.my" },
    ],
  },
  {
    slug: "causeway-vtl",
    title: "Causeway VTL Ticket Info",
    kind: "Telegram bot",
    summary:
      "Posts new bus tickets between Singapore and Malaysia on Telegram before they sell out. Had over 7,000 users.",
    role: "Founder and sole developer, 2022",
    tech: ["Python", "Telegram"],
    media: [
      {
        src: "/projects/causeway_vtl/messages_view.webp",
        alt: "One of the messages of a successfully scraped ticket",
      },
    ],
    links: [{ label: "How it works", href: "/causeway-vtl" }],
  },
  {
    slug: "stratviz",
    title: "StratViz",
    kind: "Web app",
    summary:
      "Build a trading strategy with blocks and backtest it in the browser.",
    role: "Sole developer, 2026",
    tech: ["TypeScript", "Next.js", "DuckDB"],
    media: [
      {
        src: "/projects/stratviz/builder.webp",
        alt: "A strategy built from blocks, beside its backtest",
      },
      {
        src: "/projects/stratviz/chart.webp",
        alt: "Price chart with every entry and exit marked",
      },
      {
        src: "/projects/stratviz/calendar.webp",
        alt: "Calendar of daily profit and loss",
      },
    ],
    links: [
      { label: "How it works", href: "/stratviz" },
      { label: "Source", href: "https://github.com/edmundlzen/stratviz" },
    ],
  },
  {
    slug: "woodshed",
    title: "Woodshed",
    kind: "Mac app",
    summary:
      "Teaches you piano pieces on your own piano and shows which fingers to use.",
    role: "Sole developer, 2026",
    tech: ["Swift", "SwiftUI", "Metal"],
    media: [
      {
        src: "/projects/woodshed/both_hands.webp",
        alt: "Two hands on the keyboard showing the fingering",
      },
      {
        src: "/projects/woodshed/chords.webp",
        alt: "The chords of a passage, named above the score",
      },
    ],
    links: [
      { label: "How it works", href: "/woodshed" },
      { label: "Source", href: "https://github.com/edmundlzen/woodshed" },
    ],
  },
  {
    slug: "trading-research",
    title: "Trading Research",
    kind: "Research",
    summary: "Over 400 studies on whether Nasdaq futures can be predicted.",
    role: "Sole researcher, 2026 and ongoing",
    tech: ["Python", "Polars", "LightGBM"],
    media: [
      {
        src: "/projects/trading_research/studies.webp",
        alt: "Every study as a dot, on the day it was written up",
      },
      {
        src: "/projects/trading_research/rejected.webp",
        alt: "A rule that looked good, and the check that rejected it",
      },
      {
        src: "/projects/trading_research/rotation.webp",
        alt: "A study of trading whatever worked recently: it lost $5,938 and did no better than picking at random",
      },
      {
        src: "/projects/trading_research/settings.webp",
        alt: "The same study with twelve different settings, only two of which made money",
      },
      {
        src: "/projects/trading_research/luck.webp",
        alt: "The best rule scored 2.55, where luck typically scores 2.28 and 3.00 was needed",
      },
      {
        src: "/projects/trading_research/order_flow.webp",
        alt: "Order flow predicts at most 0.2 points per trade, and a trade costs about 1",
      },
    ],
    links: [{ label: "How it works", href: "/trading-research" }],
  },
  {
    slug: "uthm-ride",
    title: "UTHM Ride",
    kind: "Telegram Mini App",
    summary:
      "Students post a ride and drivers bid for it, all inside Telegram.",
    role: "Sole developer, 2026",
    tech: ["Next.js", "Supabase", "Leaflet"],
    media: [
      {
        src: "/projects/uthm_ride/bids.webp",
        alt: "A ride request with three drivers bidding, in the app's demo",
      },
    ],
    links: [
      { label: "How it works", href: "/uthm-ride" },
      { label: "Source", href: "https://github.com/edmundlzen/uthm-ride" },
    ],
  },
  {
    slug: "ai-finance-app",
    title: "AI Finance App",
    kind: "Web app",
    summary: "Gives personal investment advice using evolutionary algorithms.",
    role: "Sole developer, contract, 2024",
    tech: ["React", "Node.js", "Express"],
    media: [
      {
        src: "/projects/ai_finance_app/drawing.webp",
        alt: "Drawing of many possible paths, one of them chosen",
      },
    ],
  },
  {
    slug: "scan-and-go",
    title: "Scan & Go",
    kind: "Mobile app",
    summary: "Shoppers scan items in store, then check out with one QR code.",
    role: "Freelance, 2022",
    tech: ["React Native", "Firebase"],
    media: [
      {
        src: "/projects/scan_and_go/scanner_demo.webm",
        alt: "QR Code Scanner Demo",
      },
      {
        src: "/projects/scan_and_go/auto_locate_demo.webm",
        alt: "Auto Locate closest store Demo",
      },
      {
        src: "/projects/scan_and_go/fast_checkout_demo.webm",
        alt: "Fast checkout via QR Code Demo",
      },
      {
        src: "/projects/scan_and_go/design.webp",
        alt: "UI Design created in Lunacy",
      },
    ],
  },
  {
    slug: "asiapactalents",
    title: "AsiaPacTalents",
    kind: "Web apps",
    summary:
      "Internal form builder that saves answers to Google Sheets. Still used daily.",
    role: "Part-time developer, 2023",
    tech: [],
    media: [
      {
        src: "/projects/asiapactalents/drawing.webp",
        alt: "Rows of identical white figures fading into fog, one of them dark",
      },
    ],
  },
  {
    slug: "healthcare-system",
    title: "Healthcare System",
    kind: "Android app",
    summary: "Patients track their health and book nutritionists.",
    role: "Freelance, 2022",
    tech: ["Kotlin", "Android SDK", "Firebase"],
    media: [
      {
        src: "/projects/healthcare_system/home.webp",
        alt: "Home",
      },
    ],
  },
  {
    slug: "pinkfredor-music-player",
    title: "Pinkfredor Music Player",
    kind: "Web app",
    summary: "Streams your own music from Google Drive.",
    role: "With @BenjaminThio & @Tiffceet, 2021",
    tech: ["React", "Firebase"],
    media: [
      {
        src: "/projects/pinkfredor_music_player/home.webp",
        alt: "Home page",
      },
      {
        src: "/projects/pinkfredor_music_player/music_player.webp",
        alt: "Music player interface",
      },
    ],
  },
  {
    slug: "jawab-my",
    title: "Jawab.my",
    kind: "Web app",
    summary: "A forum where students ask and answer homework questions.",
    role: "Personal project, 2022",
    tech: ["Next.js", "tRPC", "Prisma"],
    media: [
      {
        src: "/projects/jawab_my/home.webp",
        alt: "Home",
      },
      {
        src: "/projects/jawab_my/question_view.webp",
        alt: "Question View",
      },
    ],
  },
];
