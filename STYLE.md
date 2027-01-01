# edmundlzen.dev — Style Guide

Two looks live here. The **homepage** is the room (section 0). The dark
**refined terminal** language (sections 1 onward) belongs to `/resume`.

---

## 0. The room

A long white office block behind an empty, snowed-in car park. Inside is one vast room. In
the middle of its floor, on a pedestal under glass, is a model of that office block. Walk
up to it, fall in, and you are back at the start.

- **A company, not a palace.** Wide, low, symmetrical. Every upper floor is
  the same strip of windows, standing out over a glass lobby.
- **Heavenly and wrong at once.** Light comes in from tall openings with
  nothing behind them. Every bay is the same. One ceiling panel is out.
- **Alone.** No people. One car is left, with its light on. After the last case there is a long stretch of nothing. Leave it empty.
- **Dim walls, bright light.** If the walls go white the dread goes.
- **Clear inside, fog outside.** The room you stand in is clear. Whatever is
  around a model you are looking at is fog.
- **A real floor**, at height 0, so the room can be walked.
- **Nothing pops in.** Anything new must already be there, small or in fog.
- **The only colour is the work.** The rest is `pale`, `graphite` or `ash`.
- **Projects sit in glass cases** on plain white stands. The last is empty. In each: a
  white terminal, moulded in one piece and built to the shape of its picture (never bars
  around it), and a small white scene of what the project is about. The scenes in
  `scenes.ts` are in the same order as `projects.ts`.
- **A lectern stands by each case**: one tapering form, with the name and one line cut
  into its face. The words come from the page.
- **Signs are ink on white card** (`src/world/sign.ts`): a pictogram, a name in
  Marcellus, a line in Alegreya Sans, in the middle of the card from top to bottom. No panel, no rules, and much of it left empty.
  After dark a lamp above and to one side rakes across each one; words never glow.
  The skills are the directory in the lobby, written from the list in `home.tsx`.
- **Pictograms** (`src/world/pictograms.ts`) are objects drawn as an assembly manual
  draws them: one view for all, no vanishing point, one thickness of line, left faces
  card and right faces solid ink. They are modelled in the file, never drawn by eye.
  One for each skill and each project, in the order of the cases, and no people on the signs.
- **Clicking a case walks you up to it.** Nothing pops up. Click, Escape or scroll to leave.
  Then the room goes dark, the light left on in the case takes over, the words turn pale,
  and a mouse leans you around it.
- **Not everything is a computer.** Pictures are on something that belongs in the scene: a
  billboard, a music stand, a clipboard. They are in `DISPLAYS` (`layout.ts`) and built in
  `scenes.ts`. A terminal is what a case gets when nothing better fits.
- **White is never blank.** Close up, everything is made of something: poured concrete
  with its joints, tie holes and pits, a worn polished floor, paper with a tooth, drifted
  snow, glass that holds a faint reflection. It is worked out in `shader.ts`, fades before
  it gets finer than a pixel, and is never strong enough to notice from across the room.
- **Glow is a trace, not a bloom**, and nothing thinner than a pixel is drawn.
- **Text is short and factual.** Facts come from the résumé, minus what Edmund has asked to leave out.
- **A project with more to say gets its own page** (`src/pages/[slug].tsx`, written in
  `src/data/studies.ts`), opened from a solid "How it works" button. It fades in over the
  room, or over the 2D page (`Stage.tsx`), and Back finds either exactly where it was.
- **Show it, then say it.** Each page has something to try (`src/figures`) that really does
  what the project does, and its diagrams are the drawings from the signs. Here people are
  allowed: one plain figure, standing, reading or glad. Things move when someone asks.
- **Explain, don't label**: a diagram is one picture that stays whole on screen, beside a few
  full sentences that say who does what. Each step lights up its part and sends something
  across it; no step stands still (`src/figures/Slides.tsx`). Steps play by themselves, and
  picking one holds it. No unexplained terms, and avoid buttons.
- **Write like Edmund**: short, plain, a bit casual. Name the thing and say what it does.
  No slogans, no "X, not Y", no clever headings: "Updates", not a tagline. "Back" is enough. Every line is checked
  against the code, and nothing helps someone break it.
- **The résumé is `scripts/resume.html`.** Print it with `npm run resume`. One page.
- **Adding a case** means a scene in `scenes.ts`, `CASES` in `layout.ts`, and as many
  more bays, columns and metres of room (22 a case), so the long stretch stays long.
- **The cord turns the lights off.** The room is bright unless someone pulls the
  thin cord at the top of the page, and bright again on the next visit. In the
  dark the room is black, its tall openings too. Each stand is plain and cool in a
  rectangle of light that softens at its edge, never tinted; the only warm light is the one under the glass. Outdoors the night is blue, and what was left on is amber: lamps, a
  few offices, one car, the lobby.
- **The building is a card model.** Everything in it is a modelled piece (`office.ts`):
  floors, fins, rooms, chairs, the car. Nothing is painted on. It is severe
  and symmetrical, and a little wrong: one huge room with four desks in it, one line of footprints from the one car to the door. The room inside is longer than
  the building; it is only ever seen through the doorway, so nobody can tell.
- **Every scene tells a small story.** Someone was just here, and one light is still
  on. No people, and no two scenes built from the same idea.
- **They look made by hand.** Simple shapes in white card on a board, with a little grey,
  every edge slightly round, and openings you can see into. Their light is followed
  ray by ray beforehand: run `npm run bake` after any change to `scenes.ts`, with
  `-- cases` after it for those alone, or `-- office` after one to `office.ts`.
- **No idle animation.** Drawing stops when the visitor does, after a few more looks at the
  same view are laid over each other to smooth every edge (`polish` in `renderer.ts`). The exceptions are project
  videos and pictures, which take turns every 5 seconds until the visitor picks one.
  Neither moves by itself with reduced motion on.
- **The walk never jerks.** Speed carries through each stop, set by `PACES` in `path.ts`.
- **You always come to rest in front of something.** Let go between two cases and the
  walk carries on to the next (`restFrom` in `path.ts`). The long empty stretch is the
  one place to stop anywhere.
- **The whole glass case is the button** that brings you closer.
- **Waiting is shown.** Until the room can be drawn, a thin line in the fog fills with how
  much of it is here (`Arriving` in `home.tsx`). It waits a third of a second first, so a
  quick start never flashes it, and the room fades in over it.
- **The doors open in their own time.** Coming within 11 metres only sets them off, and
  leaving past 13 closes them; the swing is the same at any pace, short of a run (`swing` in
  `renderer.ts`). Nothing in the room is tied to distance like a puppet.
- **You can leave the path.** Indoors, "Walk around" and a pair of footprints stand in the
  bottom corner, and W, A, S and D work too. On a computer it is a first-person game: the
  mouse is the head, Shift runs, Space jumps, Z (or the right button) zooms, and clicking
  is kept for things to come. On a phone a
  finger pulls the room around, and a tap walks there, or up to a case. They can go out of the door as well: across the car
  park, round the building, and up to the glass it all stands under, where the hall
  it is a model in comes out of the fog. On foot the lens is
  wider and really tilts, and the marks at the edge are put away. Escape or Back returns.
  Whoever keeps looking at a case for a second and a half is told about it, in the same
  words as on the path (`regard` in `World.tsx`), and about contact at the model. E opens
  the first link there and the numbers the rest, with the key shown beside each
  (`Hint.tsx`). These words are all black or all white, whichever suits most of what is
  behind them, over a softened patch of the room (`.patch`).
  It is the only part with sound, which M turns off and the browser remembers. The sound
  is quiet and clean: soft soles, low and rounded, that the hall barely carries, a soft crunch in the
  snow, and one chord so low and still that it is only noticed when it stops.
- **The marks at the right edge** are the walk in short, and open into names. A long way
  is a cut, and then the last few steps (`goto` in `World.tsx`). The marks are never cut:
  the longest one glides to where you are going. Everything that follows the walk or the
  hand there is moved by `follow` in `ProjectIndex.tsx`, and never by a CSS transition too.
- **Type:** `font-carved` (Marcellus) for headings, `font-body` (Alegreya
  Sans) for the rest.
- **Words:** as few as possible. They never scroll: they hold still on the screen, come
  up out of the distance as you arrive, and pass you by as you leave (`wordsAt` in
  `path.ts`).

`src/world/`, no 3D library:

| File | What it is |
| ---- | ---------- |
| `layout.ts` | Every measurement. |
| `geometry.ts` | The meshes. |
| `scenes.ts` | The small story in each case, and where its light is. |
| `office.ts` | The building, its rooms and the car park. |
| `sedan.ts` | The one car there is. Outside its windows are dark; in the cases it is hollow, and a door of it opens. |
| `light.ts` | Which bake of the light is in `public/world`, and where the lights are. Written by `npm run bake`. |
| `models.ts` | Gets the models ready in a worker, largest pieces first. |
| `lod.ts` | How many of those pieces are worth drawing from how far. |
| `shader.ts` | Light, fog, and the soft dreamlike finish. |
| `path.ts` | Where the camera stands at each `data-stop`, wide and tall. |
| `renderer.ts` | Draws the room, the model in it, and the room around it. |
| `roam.ts` | Walking about freely, and what there is to bump into. |
| `sound.ts` | The steps, the hall they ring in, and its air. |
| `noise.ts` | What those are made of. Worked out in a worker, not recorded. |
| `spring.ts` | How anything with weight moves. |
| `World.tsx` | Scroll to camera, and the loop. |

**Fast on anything.** Each material has its own small program, cut from the one source in
`shader.ts` (`only`), so nothing pays for what it isn't. The renderer times itself and
gives up sharpness before smoothness.

**The 2D version** (`src/pages/2d.tsx`) is the same walk as a plain page: still pictures of
the same stands, the same words (`src/data/about.ts`, `projects.ts`), and no 3D code. Anyone
can switch, and the browser remembers. Visitors are sent there by themselves only if WebGL2
is missing, the device is very weak, or the room stays slow after all its savings, and
picking 3D always wins (`src/components/view.ts`). Its pictures are in `public/flat`: run
`npm run stills` after any change to how a case looks.

---

The terminal language: **a refined terminal**. Dark editor
atmosphere, editorial serif headlines, one signature green, and small
interactive jokes for people who poke around. Calm by default, playful when
touched.

Use this guide when adding pages, components, or content so everything keeps
feeling like one hand made it.

---

## 1. Philosophy

1. **Terminal voice, editorial body.** Structure and labels speak like a
   shell (`~/projects/`, `## contact`, `$`, `git:(main)`); headlines speak
   like a magazine (large serif, italics for emphasis).
2. **One accent.** Green is the only color with an opinion. Everything else
   is a neutral. If two things are accent-colored and adjacent, one of them
   is wrong.
3. **Atmosphere is cheap, motion is earned.** Depth comes from static
   layers (grid, glows, grain) that paint once. Animation is reserved for
   entrances, hovers, and typing — never continuous loops that fight for
   attention (exception: the marquee and blink cursor, which are slow and
   small).
4. **Personality is opt-in.** Easter eggs reward curiosity (clicking,
   keyboard, dev tools) but never interrupt someone who just wants to read.
5. **Performance is part of the aesthetic.** No animation may cause React
   re-renders on pointer/scroll events. Write to the DOM directly behind
   `requestAnimationFrame` if you must track the pointer.

---

## 2. Color

Defined in `tailwind.config.cjs`. Dark only.

| Token     | Value                     | Role |
| --------- | ------------------------- | ---- |
| `ink`     | `#0B0D0C`                 | Page background. Near-black with a green undertone. |
| `surface` | `#111413`                 | Cards, panels. One step up from ink. |
| `raised`  | `#171B19`                 | Window chrome, title bars. Two steps up. |
| `line`    | `rgba(228,233,228,0.09)`  | Every border. Hairlines only — 1px, low contrast. |
| `fg`      | `#E4E9E4`                 | Primary text. |
| `muted`   | `#96A09A`                 | Secondary text, descriptions. |
| `faint`   | `#5C6660`                 | Tertiary: line numbers, punctuation, hints, ghost text. |
| `accent`  | `#6EE7A0`                 | The green. Links on hover, status, prompts, highlights. |

Supporting cast (used sparingly, mostly in "window chrome" contexts):
- `red-400` — close buttons, errors, the `false` that appears when someone
  clicks `open_to_work`.
- `amber-300` — minimize dots, JSON booleans.

Rules:
- Backgrounds go `ink → surface → raised`; never invent a fourth step.
- Accent at full strength only on small elements (dots, prompts, labels).
  On large areas use it at low opacity: glows are `bg-accent/[0.06–0.10]`,
  borders `accent/40–70`.
- Text hierarchy is `fg → muted → faint`. Don't use pure white or gray-500s.
- Selection is inverted: `::selection { background: accent; color: ink }`.

---

## 3. Typography

Three families, loaded via `next/font` in `_app.tsx`, exposed as CSS
variables:

| Family | Tailwind class | Use for |
| ------ | -------------- | ------- |
| **Fraunces** (`--font-serif`) | `font-serif` | Headlines, project titles, big statements. Italic + accent for the emphasized word: *"I'm **Edmund**."*, *"Let's build **something**."* |
| **Sora** (`--font-sans`) | `font-sans` | Body copy, descriptions. Default on `<body>`. |
| **Cascadia Code** (`--font-mono`, self-hosted in `public/fonts`) | `font-mono` | Everything terminal: labels, prompts, nav, tags, buttons, footers, code. |

Scale and treatments:
- Hero name: `text-6xl md:text-8xl` serif, `leading-none`.
- Section titles: `text-5xl` serif (`md:text-7xl` for the contact closer).
- Card titles: `text-2xl` serif.
- Body: `text-lg` (hero intro) or `text-sm`/`text-base` muted elsewhere.
- Mono labels: `text-xs` or `text-[11px]`, `uppercase tracking-widest` when
  they are section markers (`## selected work`) or kinds (`MOBILE APP`).
- Mono inline code/paths stay lowercase: `~/projects/scan-and-go`.
- Serif periods/punctuation after a name are `text-faint` — the sentence
  ends quietly.

Section headers always stack: mono accent label (`## contact`) above the
serif headline, optional muted one-liner below.

---

## 4. Space & Layout

- Content column: `max-w-6xl mx-auto px-5`.
- Sections breathe: `py-24`. The hero is `md:min-h-screen`.
- Cards: `rounded-lg border border-line bg-surface`, inner padding `p-5`.
- Grids: `grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5`.
- Full-bleed strips (marquee, footer) run edge to edge with `border-y
  border-line`; everything else stays in the column.
- Oversized outlined numerals (`01`, `02` — `.ghost-number`, `text-[11rem]`
  serif, stroked, transparent fill) anchor each section's top-right on
  desktop, hidden on mobile.
- One deliberate imperfection per composition: the info.json card is tilted
  `-rotate-2` and straightens on hover. Don't add a second tilted thing to
  the same view.

---

## 5. Atmosphere (backgrounds)

Layered, all static, all `pointer-events-none`:

1. **Grid** — 44px blueprint lines at 5% opacity (`.bg-grid`), masked with a
   radial gradient so it's strongest at the top and dissolves before the
   content gets dense.
2. **Glows** — 26–30rem radial blobs of `accent/[0.06–0.10]` with
   `blur-[120–140px]`, placed asymmetrically (top-right, mid-left, and one
   under the contact section).
3. **Grain** — fixed SVG noise overlay at 3.5% opacity (`.grain::before`),
   above everything, gives the dark surfaces tooth.
4. **Spotlight** — a 34rem radial glow that follows the cursor
   (`rgba(110,231,160,0.05)`), written directly to `element.style` inside
   `requestAnimationFrame`; disabled on touch devices.

Windows (info.json, terminal) get a gradient hairline across their top edge:
`h-px bg-gradient-to-r from-transparent via-accent/60 to-transparent`.

---

## 6. Motion

Framer Motion for entrances, CSS for everything continuous.

- **Entrances:** fade + rise. `initial={{ opacity: 0, y: 16–24 }}` →
  `{ opacity: 1, y: 0 }`, `duration: 0.5, ease: "easeOut"`. Hero elements
  stagger by `delay: 0.1` steps. Scroll sections use `whileInView` with
  `viewport={{ once: true }}`. Never rotate/spring-scale into view.
- **Hovers:** small and physical — cards `whileHover={{ y: -6 }}` with a
  deepened shadow; icons nudge `translate-x-0.5`; traffic lights
  `scale-110`. 200–300ms transitions.
- **Typing:** the typewriter (greetings, tab title) types at ~90ms/char,
  holds ~1.8s, deletes at ~45ms/char. Block cursor `▮` blinks with a
  `step-end` keyframe at 1.1s.
- **Marquee:** 40s linear loop, duplicated content translating `-50%`, with
  `from-ink` gradient fades at both edges.
- **Scroll progress:** 2px accent bar, `scaleX` bound to `useScroll`.
- Media changes cross-fade via the `.media-fade` keyframe (0.35 → 1 opacity,
  300ms) — used for card media, easter egg text swaps.

Hard rule: nothing re-renders React on `pointermove`/`scroll`. The old site
died on this hill.

---

## 7. Voice & Copy

- Lowercase mono for anything the "system" says: `// the good stuff is
  below ↓`, `git:(main)`, `built with next.js, tailwind & stubbornness`.
- Comments (`//`, `#`) are how the site whispers. Hints and jokes are
  formatted as code comments in `faint`.
- Human sentences (serif/sans) use normal capitalization.
- Humor is dry and brief: "permission denied (nice try)", "no. we've all
  been hurt enough.", "ETA: soon™". One joke per moment; never explain it.
- JSON is a first-class copy format: facts about Edmund are presented as
  syntax-highlighted key/values (`"open_to_work": true`).

---

## 8. Component Recipes

**Window chrome** (info.json card, terminal): traffic-light dots
(`red-400/70`, `amber-300/70`, `accent/70`, `h-2.5 w-2.5`), mono filename
in `muted`, `bg-raised` title bar, `border-b border-line`, gradient hairline
on top. If the dots are interactive, reveal ×/−/+ glyphs on row hover.

**Terminal-path label** (card headers): accent prefix + faint path —
`<span class="text-accent/70">~/projects/</span><span class="text-faint">slug</span>`,
with the item's kind uppercase mono `muted` on the opposite side.

**Tag**: `rounded border border-line px-1.5 py-0.5 font-mono text-[11px]
text-muted`.

**Mono link**: `font-mono text-sm text-muted hover:text-accent` with a `↗`
arrow that nudges up-right on hover; underline only via `border-b` on hover.

**Presence/status dot**: `h-1.5 w-1.5 rounded-full bg-accent` with an
`animate-ping` twin behind it, inside a `border-line` pill.

**Dashed = placeholder**: not-yet-real things (mystery card) use
`border-dashed border-line` and `faint` text.

---

## 9. Easter Egg Ethos

Hidden things follow a chain — each reward hints at the next:

dev-tools console → backtick terminal → `sudo hire_me` / `spin` → Konami
code → `/spin`.

Rules: discoverable by curiosity (click, keyboard, console), never required,
never block reading, always in-voice (fake build logs, permission errors,
`soon™`). Interactive lies must self-correct: `open_to_work` flips to
`false` for 1.6s, then snaps back with `// nice try`.

---

## 10. Performance Checklist (before shipping any new element)

- [ ] No React re-render on pointermove/scroll (direct DOM writes + rAF).
- [ ] Continuous animation is CSS-only, slow, and small.
- [ ] Backgrounds are static layers; blurs/glows don't animate.
- [ ] Images through `next/image` with `sizes`; videos `muted playsInline
      preload="metadata"`.
- [ ] Decorative absolute elements can't widen the page (`overflow-x: clip`
      guards it, but don't rely on it).
- [ ] New fonts/deps: think twice — the whole personality layer costs ~6 kB.
