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
      "Wireless CarPlay and Android Auto for Malaysian cars that shipped with neither. On sale now.",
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
      "Instant alerts for scarce cross-border bus tickets. Grew to 7,000+ users with zero marketing.",
    tech: ["Python", "Telegram"],
    media: [
      {
        src: "/projects/causeway_vtl/messages_view.webp",
        alt: "One of the messages of a successfully scraped ticket",
      },
    ],
  },
  {
    slug: "stratviz",
    title: "StratViz",
    kind: "Web app",
    summary:
      "Snap blocks together into a trading strategy. Two years of backtest rerun on every edit.",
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
  },
  {
    slug: "woodshed",
    title: "Woodshed",
    kind: "Mac app",
    summary:
      "Teaches piano pieces over MIDI. It listens, waits, and shows where each finger goes.",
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
  },
  {
    slug: "trading-research",
    title: "Trading Research",
    kind: "Research",
    summary:
      "Over 400 studies looking for an edge in Nasdaq futures. Most had their rules fixed before the results.",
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
  },
  {
    slug: "uthm-ride",
    title: "UTHM Ride",
    kind: "Telegram Mini App",
    summary:
      "Students post a ride, drivers bid for it live. Runs entirely inside Telegram.",
    tech: ["Next.js", "Supabase", "Leaflet"],
    media: [
      {
        src: "/projects/uthm_ride/bids.webp",
        alt: "A ride request with three drivers bidding, in the app's demo",
      },
    ],
    links: [
      { label: "Source", href: "https://github.com/edmundlzen/uthm-ride" },
    ],
  },
  {
    slug: "ai-finance-app",
    title: "AI Finance App",
    kind: "Web app",
    summary:
      "Personal investment advice from evolutionary algorithms. Sole developer, contract, 2024.",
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
    summary:
      "Shoppers scan items in store, then check out with one QR code. Freelance, 2022.",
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
      "Several internal web apps, still in daily use. Part-time developer, 2023.",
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
    summary:
      "Patients track their health and book nutritionists. Freelance, 2022.",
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
    summary:
      "Streams your own music from Google Drive. Built with @BenjaminThio & @Tiffceet.",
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
    summary:
      "Students ask and answer homework questions. Typed from database to browser.",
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
