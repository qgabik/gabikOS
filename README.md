<div align="center">

# GabikOS

**A personal operating system for your whole life.**

Tasks · Habits · Focus · Calendar · Notes · Journal · Goals · Health · Money — and anything else you decide to track.

*No account. No server. No tracking. Opens in milliseconds.*

</div>

---

## What this is

GabikOS is a single-page web app with no build step and no dependencies. Open `index.html` and it runs.

**Sign in and your data follows you.** GabikOS stores state in your own Supabase account, so the same
tasks, timetable and habits are there on your phone and your computer. Without an account it still works
— everything simply stays in that browser.

| Copy | Storage | Syncs between devices? |
| --- | --- | --- |
| Any host, signed in | Your Supabase account | **Yes** |
| Any host, signed out | This browser's local storage | No |
| Hosted on claude.ai | Private per-account storage there | **Yes** (no separate sign-in) |

The top bar always says which: *Synced*, *Sign in to sync*, or *This device only*.

## Setting it up

### 1. Supabase — the database and accounts

1. Create a free project at [supabase.com](https://supabase.com).
2. **SQL Editor → New query**, paste [`supabase/schema.sql`](supabase/schema.sql), **Run**. That creates the
   state table, turns on row-level security so each row is readable only by the user who owns it, and
   enables realtime.
   Then run [`supabase/health-inbox.sql`](supabase/health-inbox.sql) the same way, which adds the two
   tables the Apple Health bridge posts into. Skip it and everything else still works; only the
   automatic health route needs it.
3. **Project Settings → API**: copy the *Project URL* and the *publishable (anon)* key into
   [`js/config.js`](js/config.js) — or paste them into the app under *Settings → Data → Use my own project*,
   which keeps them in that browser only.
4. **Authentication → Providers → Email** is on by default. Turn *Confirm email* off while testing if you
   would rather not check an inbox each time.

The publishable key belongs in client code: it names the project and nothing more. Row-level security is
what protects the data, which is why step 2 is not optional.

### 2. Vercel — the hosting

1. [vercel.com](https://vercel.com) → **Add New → Project** → import this repository.
2. Framework preset **Other**, no build command, output directory `.` — it is a static site.
3. Deploy. [`vercel.json`](vercel.json) sets the caching and security headers.

Add your Vercel URL under Supabase **Authentication → URL Configuration → Redirect URLs**, or the
confirmation and password-reset emails will bounce people to the wrong place.

### 3. Sign in

Open the site, **Settings → Data → Sign in or register**. The first device uploads what is already there;
every device after that pulls it down.

## On your phone

Navigation lives in a bottom bar within thumb reach — Dashboard, Money, School and Health by default,
plus *More* — so switching module is one tap instead of hamburger → drawer → tap. Which four are there
is yours to set, under *Settings → Appearance*. The bar marks where you are with a filled pill behind
the icon rather than a hairline along the top edge, which on a phone reads as a rendering artefact.

The top bar carries the two things worth having there — search, and the button that creates something —
and nothing else; sync state and the timer live in the drawer, where they are read rather than watched.

The timetable shows one day at a time with a day picker (swipe left or right to move between days)
rather than a five-column grid you have to scroll sideways. The month calendar marks days with coloured
dots instead of event titles cropped to "10:0…", and the day itself is what you tap to read them.


Open the site and install it to the home screen — it then runs full-screen with its own icon, no
browser bars, exactly like a native app:

- **iPhone (Safari)** — Share → *Add to Home Screen*
- **Android (Chrome)** — ⋮ menu → *Add to Home screen* / *Install app*

A web app manifest and icons ship with the repo, and the layout keeps clear of the notch and the
home indicator when it runs installed.

## The modules

| Module | What it does |
| --- | --- |
| **Dashboard** | Your day in one screen — a completion ring, today's tasks, habits, what's coming up, recent activity |
| **Tasks** | Projects, priorities, due dates, tags. List view and a drag-and-drop board |
| **Habits** | Streaks, 13-week heatmaps, completion rates, per-day targets, rest days |
| **Focus** | Pomodoro timer with a floating HUD that keeps running while you navigate |
| **Calendar** | Month grid and agenda, with task due dates folded in |
| **Notes** | Markdown editor with live preview, folders, tags, pinning, `.md` export |
| **Journal** | Daily entries, mood and energy tracking, gratitude, a consistency heatmap |
| **Goals** | Outcomes with milestones, progress rings and deadlines |
| **Health** | Sleep times, steps, workouts, weight, hydration — with **Apple Health** feeding steps and sleep in from your iPhone |
| **Money** | Income and expenses, budgets, category donut, six-month trend |
| **School** | Timetable with numbered periods, alternating weeks, block lessons, free-period gaps |
| **Builder** | **Create your own trackers** — see below |
| **Settings** | Six themes, accent colour, reading comfort, sync status, export / import |

## Looking at it for hours

Six palettes — Midnight, Carbon, Forest, Plum, Daylight and Paper — plus *Match system*. None of them use
pure black or pure white, and every one holds body text at about **11:1** contrast rather than the ~19:1 of
`#fff` on `#000`. Maximum contrast is not the same as readable; it is what makes a screen feel like a torch
after an hour.

Whatever accent you pick is automatically darkened or lightened until it clears **4.5:1** on the palette
you chose, so no combination can produce unreadable text. Each module also carries its own hue — tasks
blue, habits green, money gold — so the sidebar reads as a set of places rather than a flat list.

Under **Settings → Appearance** there is also a text-size slider (85–130%, scaling the whole interface)
and compact / normal / roomy row spacing.

## The iPhone app

There is a real iOS app in [`ios/`](ios/), and it exists for one reason: **Safari gives a web page no
access to HealthKit, and a native app just asks.** Everything else about it is the website you are
already using — the same screens, the same data, bundled and running with no network at all.

Three things it does that a browser tab cannot: **Health is simply readable**, with one tap instead of
a Shortcut you assemble by hand; **a completed thing is felt**, not just shown, since checking a task
off or closing a streak taps the Taptic Engine; and there is **no browser chrome**, so the app uses the
whole screen and keeps its own header clear of the notch.

**You cannot build it on this machine and neither can I** — an iOS app compiles only on macOS with
Xcode. GitHub's macOS machines do it instead, free, because this repository is public.

### Getting it onto your phone

1. **Download the build** — on the phone itself, from
   **[the latest release](https://github.com/qgabik/gabikOS/releases/latest)**. It is rebuilt from the
   newest commit every time anything changes, and only published if the app actually launched in the
   Simulator first. (The same file is on every green run under **Actions → Artifacts**, if you would
   rather have it from there.)
2. **Install [AltStore](https://altstore.io)** on your computer and pair it with your iPhone, following
   their instructions.
3. **Open `GabikOS.ipa` with AltStore** (the **+** button in AltStore on the phone). It signs the app
   with your own Apple ID as it installs — which is why the build here is left unsigned.

The `.ipa` is unsigned on purpose. Signing needs *your* Apple ID, which only ever lives on your own
machine; AltStore does that part.

### What a free Apple ID costs you

These are Apple's limits on free accounts, not this app's:

| | |
| --- | --- |
| Apps per device | **3** sideloaded at a time |
| How long it lasts | **7 days**, then AltStore has to refresh it |
| Refreshing | Automatic while your phone and AltServer are on the same Wi-Fi |

A paid Apple Developer account ($99/year) lifts the seven days to a year. Not worth it for one app.

### Health

Inside the app the Health screen says **Connect Apple Health**. Tap it once, allow the categories in
Apple's own sheet, and that is the whole setup — no Shortcut, no key, no URL, no tap every morning.
It reads steps, sleep, weight, resting heart rate, active energy and exercise minutes, fourteen days
at a time, and **never writes anything back**.

One honest caveat: a free Apple ID may not be permitted to grant the HealthKit entitlement. I could
not settle that without a phone, so the app is built for the possibility — if iOS will not let it ask,
it says exactly that, points you at the Shortcut route below, and does not record itself as connected.
What it will not do is blame Health's own sharing settings for a permission it was never allowed to
request. All three outcomes — granted, refused, no Health on the device — are covered by
`tools/check-native.mjs`.

### How a build proves itself

Nobody on the building side of this repository owns an iPhone, so the macOS
runner does more than compile. First it checks the built bundle still has the
`Info.plist` from this repository — the project generator will write its own
over the top given the chance, and an app with no `NSHealthShareUsageDescription`
does not fail to read Health, it *crashes* the moment it asks, which is not a
thing to find out on your own phone. Then it installs the app in the Simulator
and:

- **launches it and waits for the app to draw**, then reads back the text that is
  actually on screen — a screenshot only proves that pixels changed;
- **opens it twice** and checks that something written to storage on the first run
  is still there on the second. Everything this app owns lives in `localStorage`,
  and "your tasks are gone every time you reopen it" is not a thing to discover on
  your own phone. (This is why the bundle is served from `gabikos://app` and not
  from `file://` — WebKit gives file URLs an opaque origin and will not reliably
  keep storage for one.)
- **measures where the header sits**, because the app gives the page the entire
  screen, status bar included, and relies on the stylesheet to stay out of the way.
  Those rules were written for a site installed to the home screen, and a web view
  never reports itself as one, so they have to be aimed at the app too. A zero here
  means the header is under the clock;
- **checks the page told the app which theme it is drawing under**, because the
  status bar is drawn on top of the page rather than above it. Two of the six
  themes are light, and a status bar stuck on white text would put the clock
  and the battery on near-white.

The `.ipa` is only published if every one of them passes. The launch screenshot is uploaded
either way, so there is something to look at when it does not. Whatever the page
throws goes to the system log as well, which is the only way to find out why a
screen stayed blank — there is no console to open on a phone.

### Changing the app

```
ios/project.yml                  the Xcode project, as something you can read
ios/GabikOS/Sources/             four Swift files, about 400 lines in total
  GabikOSApp.swift               the shell
  WebHost.swift                  the web view and the bridge the page talks to
  BundleScheme.swift             serves the bundled site from gabikos://app
  HealthBridge.swift             HealthKit, read-only
ios/GabikOS/Resources/bridge.js  what the page sees as window.GabikNative
js/core/native.js                the web side of the same conversation
```

Push a change to `ios/` or to the site and the build runs again. Nothing is committed twice: the
workflow copies the site into the app bundle, so the app's UI and the website are the same files.

## Apple Health

**A website cannot read HealthKit.** Safari gives web pages no access to the Health app at all, and no
amount of code changes that — it takes a native iOS app. What iOS *does* give you is **Shortcuts**, which
can read Health and hand the numbers over. GabikOS meets it there, and *Health → Set up* walks through it
on the phone with your own key and URL already filled in.

Two routes, both built on one Shortcut:

**Automatic** — the Shortcut posts straight to your Supabase project, so the readings land on every device
whether or not GabikOS is open. Needs an account and `supabase/health-inbox.sql`. The Shortcut cannot sign
in, so it carries a long random key instead; the key can add readings to your account and do nothing else —
it cannot read anything back, and it cannot touch any other table. Pair it with a **Time of Day** automation
and you never think about it again.

**Simple link** — the Shortcut opens GabikOS with the numbers in the address
(`#/health?ah=1&date=…&steps=…&bed=…&wake=…`); GabikOS takes them in and tidies the address afterwards. No
account, nothing to install, but the page has to open for the values to land.

For filling in the past there is a third way: Health → your picture → **Export All Health Data**, unzip it,
and hand `export.xml` to the import tab. Step counts are totalled per day and sleep segments are added up
per night, with the *In Bed* records left out so lying awake does not count as sleeping.

**Anything you type yourself wins.** A reading from the phone fills what is empty and updates what it wrote
before, but it never overwrites a number you set by hand — a value's source is remembered per field.

### Sleep is a time, not a number

A night is recorded as **when you went to bed and when you woke up**, and the duration follows from that.
Tap *Going to bed* in the evening and *Just woke up* in the morning and there is nothing else to do; a
bedtime stamped after 18:00 is filed under the following morning, because that is the night it belongs to.
The Sleep tab keeps fourteen nights: hours slept against your goal, your usual bedtime and wake-up
(averaged around the evening, so times either side of midnight do not cancel out), and how far ahead or
behind your goal the last seven nights leave you.

## School timetables

Free periods are shown, not left to be inferred from an empty row. A whole empty period between two
lessons appears in the day as its own block — how long, which periods, what time it runs — and the week
grid hatches those slots. A five-minute changeover is not free time and is not marked as any; only a
genuinely empty period counts. The day also carries a one-line summary: first bell to last, how many
periods, how much of it is free.


Built for how Czech schools actually work: numbered periods with their real times, odd/even week
alternation, subject abbreviations and rooms.

Four ways to fill it:

1. **Photograph it.** Point your camera at the timetable — on paper or on screen — and it gets read and
   filled in for you. Rows it cannot read are dropped rather than guessed, and nothing is saved until you
   have reviewed the list. Needs a host that can reach Claude, so this appears on the claude.ai copy and
   stays hidden elsewhere.
2. **Import an `.ics` calendar export** — the most exact. Block lessons that run across several periods
   (practical training, workshops) come in as one merged cell. If the file's lesson times do not match the
   ones configured, it offers to take the file's — so a school whose periods start at 09:50 rather than
   10:00 works without touching settings. Where an export prints a subject's own abbreviation it is kept
   verbatim, and two subjects can never end up sharing a code. Most school systems (ŠkolaOnline, Bakaláři)
   can publish your timetable as a calendar file. The importer collapses however many weeks the file
   covers into one representative week, works out which lessons run on alternating weeks from how often
   they appear, pulls teachers out of the description, drops all-day entries like holidays, and snaps
   each start time to your nearest period. You review and untick before anything is saved.
3. **Paste it** — copy the timetable off the page; it reads day, period, subject and room as best it can.
4. **Type it** — click any empty square. A full week takes a few minutes.

**There is no live link to ŠkolaOnline, and there cannot be one.** A static site has no server to hold a
login, browsers block one site from reading another's private pages, and there is no public API. An
export is a snapshot — when the timetable changes, export again and tick *Replace my current timetable*.

## The Builder

This is the part that makes it *yours*.

Tasks and habits cover the basics, but your life has things nobody else tracks — your plants, your gear,
your clients, the coffees you want to try. The Builder lets you define one:

1. Name it, pick an icon, a colour, and where it sits in the sidebar.
2. Add fields — text, long text, number, money, date, choice, tags, yes/no, rating, or link.
3. That's it. It becomes a real module with a table view, card view, search, sorting,
   auto-generated summary stats, and CSV export.

Eight ready-made templates get you going: Reading list, Watchlist, Recipes, Wishlist, Contacts,
Places to go, Learning and Projects. Every one is fully editable after you create it.

## Keyboard shortcuts

| Keys | Action |
| --- | --- |
| `Ctrl/⌘ + K` | Command palette — searches every task, note, habit, goal and custom record you own |
| `Ctrl/⌘ + N` | Create anything |
| `Ctrl/⌘ + B` | Collapse the sidebar |
| `Ctrl/⌘ + /` | Toggle dark / light |
| `Ctrl/⌘ + Z` | Undo |
| `G` then `D`/`T`/`H`/`N`/`F`/`C`/`J`/`G`/`M`/`B`/`L`/`S` | Jump straight to a module |
| `?` | Show all shortcuts |

## Your data

Locally, everything lives under the `gabikos:v1` key in your browser's storage. On the claude.ai copy it
*also* lives in per-viewer cloud storage that only you can read — private even from anyone you share the
page with.

**Which copy am I on?** The top bar says *Synced* or *This device only*, and a copy that cannot sync says
so on the dashboard the first time you open it. The two copies keep entirely separate data — the same app,
different storage — so pick one as the daily driver rather than splitting your life across both.

### How sync works

State is split into ten domain slices — tasks, habits, notes, journal, money, and so on — each stored as
its own document. Two reasons, both practical:

- A document is capped at 256 KiB. One ever-growing blob would eventually fail to save.
- Writes are last-writer-wins. Separate slices means editing a task on your phone cannot clobber a note
  you were typing on your computer — only edits to *the same area* can race, and the newer one wins.

Edits are batched (one write per pause, not per keystroke), pushed when the tab is hidden or closed, and
every device subscribes to live updates, so a change on one shows up on the other within a second or two.

Signing in on a device that already held someone else's data wipes it first (after a backup) — otherwise
the new account inherits it, and worse, uploads it. A device that has never synced always takes the
cloud's copy on first connect, whatever its own clock says — otherwise a newly set-up phone, whose starter content is stamped "now", would out-rank the real
data and then overwrite it. Whatever was on the device beforehand is kept under `gabikos:v1:before-sync`
in case it mattered. Starter content never counts as an edit and is never pushed, and it only ever fills
collections that are empty.

**Clearing your browser data still deletes the local copy**, so export a backup now and then regardless.

## How it's built

Plain ES modules, plain CSS, zero dependencies, no build step.

```
index.html              the shell
sw.js                   offline support — network-first for code, cache-first for fonts
fonts/                  Inter, latin and latin-ext, served from here
styles/
  base.css              design tokens, reset, light & dark themes
  shell.css             sidebar, topbar, tab bar, responsive layout
  components.css        buttons, cards, inputs, modals, palette, toasts
  apps.css              per-module styles
js/
  main.js               boot, sidebar, keyboard shortcuts, onboarding
  core/
    store.js            state, persistence, undo history, import/export
    data.js             every figure the screens read — no markup, no module to load
    views.js            the list of screens, and where to fetch each one
    router.js           hash routing, view registry, lazy screens
    rows.js             the pieces of markup more than one screen draws
    ui.js               modal, declarative form engine, toasts, context menus
    palette.js          command palette and universal search
    charts.js           inline SVG charts — sparkline, bars, donut, line, heatmap
    markdown.js         small, escape-first markdown renderer
    icons.js            94 inline SVG icons
    theme.js            six themes + accent colour, with a contrast guard
    sync.js             cloud sync, sharded into domain slices
    supabase.js         lazy loader for the SDK
    health-link.js      the Apple Health transport
    ics.js              iCalendar reader for school timetable exports
    util.js             dates, formatting, fuzzy matching, helpers
  apps/                 one file per module, each registers its own view
eslint.config.mjs       no-undef, mostly — the one check a zero-build app cannot do for itself
tools/
  check-config.mjs      fails the build on a deploy file its host would reject
  check-layout.mjs      every screen at 393px and 320px, and every control under a thumb
  check-forms.mjs       every field of every form, typed in and read back out
  check-native.mjs      what only the iPhone app does: the notch, and the taps
  check-sleep.mjs       a night of Health samples, added up the way the app does
```

Worth running before pushing:

```
node tools/check-config.mjs     # the deploy files, shaped the way their hosts expect
npx eslint .                    # undefined names, dead code — no build step means nothing else looks
node tools/check-layout.mjs     # every screen at 393px and 320px, every control under a thumb
node tools/check-forms.mjs      # every field of every form, typed in and read back out
node tools/check-native.mjs      # the app clears the notch, knows its theme, and a toast is felt
node tools/check-sleep.mjs       # nights add up: naps, stages, two apps recording one night
GABIKOS_NATIVE=1 node tools/check-layout.mjs   # the same screens as the app sees them
```

Adding a module is one file — call `registerView()` with a `render()` that returns HTML and an
optional `onMount()`, then list it in `core/views.js` so it appears in the sidebar, the tab bar and
the command palette.

### It loads one screen, not thirteen

Opening GabikOS used to download every module — the timetable editor, the Health bridge, the tracker
builder — before the dashboard could draw. `core/views.js` describes each screen without any of its
code, so the sidebar, the badges and the search work from a boot that fetched one; the rest arrive
when you open them. Actions behave the same way: *New task* in the command palette fetches the Tasks
module on the tap.

That is why `core/data.js` exists. The dashboard needs today's water and your next lesson, not the
Health screen and the timetable editor, so the figures live apart from the screens that draw them.

### It opens with no signal

The service worker asks the network first for anything that is code, and falls back to its cache only
when the network does not answer. Online you always run the newest build — a cache-first worker is the
most reliable way to leave a phone running a version from last week — and offline the app still opens
with everything already on the device. What it keeps is not a hand-written list: the page reports what
it actually loaded once the first screen is up, so an import that moves cannot quietly break it.

## Notes on privacy

No analytics, no telemetry, and no request to anyone but your own Supabase project. Inter is served
from this repository (`fonts/`), so nothing is fetched from Google or anywhere else — opening GabikOS
tells no third party that you did.
