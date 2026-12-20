# AALOPP (Puzzle Quest)

Adaptive learning and cognitive reasoning practice app built for one learner (Aishik, age 6, working around grade 3+ in math and reading). Live at [aalopp.vercel.app](https://aalopp.vercel.app/) and paired with the native [Puzzle Quest Android app](https://github.com/ghoshs89/AALOPP-app) (`v1.3.3`) via two-way central sync.

## What is inside

- **68 skills and 974 reviewed questions** across Mathematics (`OPERATIONS_ALGEBRA`: 40, `NUMBER_BASE_TEN`: 52, `GEOMETRY_SPATIAL`: 54, `MEASUREMENT_DATA`: 120), Logic & CS (146), Language (98: English reading comprehension and opinion-evidence, Spanish, French, and Bengali), and Humanities/World & Cars (464).
- **Unified dusk UI and focused packs:** Eucalyptus-slate dusk theme matching the Android app, with a direct-to-learner home screen, category filters (`All`, `Math`, `Logic`, `Language`, `World & Cars`), a **Daily Challenge** with bonus points and streaks, and the featured **Race Track Focus Quest** targeting Measurement & Data, Quadrilaterals, Rounding, and Opinion-Evidence.
- **Interactive puzzle player:** Multiple-choice (text and picture choices), numeric keypad, Find-the-Bug with gentle first-mistake nudges, interactive ordering boards, first-time teach cards, hints, scratchpad canvas, optional voice answers (disabled for Bengali), and foreign-language listening controls (`0.85x` default speed, **Slow (`0.65x`)** replay button, Bengali script + English transliteration with pure-script `bn-IN` TTS, and a missing-voice notice when the browser lacks the target voice pack).
- **Two-way central sync:** Browser and Android share one Supabase Postgres history through `POST /api/sync` and `GET /api/sync/state` (cookie auth for web, Supabase Bearer JWT auth for Android), including `DailyChallenge` records and soft-deleted `ParentNote` tombstones.
- **Grown-ups dashboard:** PIN-gated parent area with overview charts, skill mastery progress, prerequisite skill map, recent answers, parent notes, progress report, and JSON practice-history export (`/parent/practice-history`).

## Core principles

- **Process over speed:** no visible timers, no speed bonuses, warm framing of mistakes ("Let's check it together").
- **Soft gates only:** everyday applied-convention skills (time, money, measuring, graphs, calendars) are mixed into every session without locking reasoning content.
- **Event-sourced adaptive engine:** skill mastery and spaced review intervals (1, 3, 7, 14, 30 days) are replayed deterministically from the append-only attempt log in `src/lib/engine/`. Ordinary sessions cap Humanities items at 2, use externally calibrated per-strand starting bands, step down on sustained slumps, nudge untouched non-Humanities `new` skills and `MEASUREMENT_DATA` learning/review-due skills, and apply a 10-minute recent-question cooldown penalty.
- **Verified content:** mathematical and logic answers are computed by deterministic solvers in `scripts/generate/`, validated by Zod schemas (`src/content/schema.ts`), and checked by independent blind solves or primary-source fact checks logged in `content/REVIEW.md`.
- **Privacy first:** Row Level Security is enabled on every table with no public policies, sign-in is restricted by `ALLOWED_EMAILS`, and scratchpad drawings and speech audio are never stored or uploaded to AALOPP's servers (optional voice answers use the device browser's built-in speech recognition service).

## Tech stack

- Next.js 16 (App Router), React 19, TypeScript strict, Tailwind CSS v4
- Supabase Postgres via Prisma 7, Supabase Auth (Google)
- Zod 4 for content and API validation, Vitest for unit and 180-day engine simulation tests
- Hosted on Vercel; Supabase activity maintained by `/api/health` (`KeepAlive` table) via Vercel's daily cron (`vercel.json`) and a 6-hour GitHub Actions ping (`.github/workflows/keep-supabase-alive.yml`)

## Commands

```bash
npm run dev              # Local development server
npm test                 # Unit tests, content validation, and 180-day adaptive simulations (26 files, 155 tests)
npm run content:check    # Validate content/ and print coverage by strand, band, and status
npm run content:generate # Regenerate content/questions/generated-*.json from scripts/generate/
npm run typecheck        # Next typegen + tsc --noEmit
npm run lint             # ESLint
npm run build            # Prisma generate + Next production build
```

## Documentation

- `docs/ROADMAP.md`: living project plan and completed phases
- `docs/DEVLOG.md`: append-only record of architecture and product decisions
- `docs/HANDOFF.md`: latest verified repository state for cold-start handoffs
- `docs/backup-truenas.md`: TrueNAS backup plan
- `content/REVIEW.md`: blind-solve and fact-checking records

## Contributors

- **Soumalya Ghosh** (`@ghoshs89`): Author, parent, product direction, and real-device testing.
- **Google Gemini (Antigravity)**: Codebase and diagnostic reviews, Phase 10 cleanup, Phase 11 data-integrity fixes and IXL/Brain Gym expansion, two-way central sync APIs and dusk UI parity, Bengali language skills, Race Track Focus Quest, slow replay UX, and Supabase keep-alive hardening.
- **Anthropic Claude**: Core application architecture, adaptive engine, parent dashboard, content generators, and phases 0 through 9.
- **OpenAI ChatGPT**: Early curriculum ideation, cognitive-practice brainstorming, peer review, and problem-design input.

See `CONTRIBUTORS.md` for full attribution details.
