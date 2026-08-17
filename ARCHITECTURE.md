# Architecture

## Decision summary

MOVIFEST is a Next.js 16 App Router application deployed to Vercel. Public pages are React Server Components by default; only the navigation drawer, schedule filters, countdown, and visible game clock are client islands. Supabase PostgreSQL is the eventual system of record, while the demo repository remains a first-class local and CI mode.

The public UI depends on `TournamentRepository`, never directly on Supabase. Tournament size, groups, stage sequence, and qualification rules are data—not source-code constants.

## Repository shape

```text
src/
  app/                         routes, global states, route composition
    matches/[id]/              state-aware Match Center
    teams/[slug]/              team record, roster, schedule, results
  components/
    home/                      approved editorial homepage
    live/                      compact homepage broadcast module
    standings/                 responsive semantic standings table
    tournament/                public-page hero, broadcast, clock, match rows
    layout/                    navigation and footer
  lib/
    data/
      tournament-repository.ts infrastructure-independent read contract
      demo-repository.ts       deterministic local data
      supabase-repository.ts   server-only public Supabase adapter
      index.ts                 automatic adapter selection
    domain/
      tournament.ts            strict tournament entities
      rules.ts                 match decisions and standings engine
      selectors.ts             route-independent derived views
supabase/
  migrations/                 production schema and RLS
  seed.sql                     local development content only
```

## Repository adapter behavior

Every public route requests an event-scoped `TournamentSnapshot`. This prevents route components from creating infrastructure-specific request waterfalls and gives demo and Supabase modes the same contract.

Selection order:

1. If `MOVIFEST_DATA_SOURCE=demo`, use `DemoTournamentRepository`.
2. Otherwise, if both `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` exist, use `SupabaseTournamentRepository`.
3. If either Supabase value is absent, fall back to demo data automatically.

The Supabase adapter runs only in the server module graph, uses the anonymous publishable key, selects published rows through RLS, and validates returned values while mapping them into domain entities. No service-role key is accepted by the public adapter.

## Public routes after M1

- `/` — approved command-center homepage
- `/live` — current broadcast surface plus useful next-game fallback
- `/matches` — filterable schedule and results center
- `/matches/[id]` — state-aware live, scheduled, cancelled, or finished Match Center
- `/standings` — computed tables for every configured group
- `/teams` — configurable team directory
- `/teams/[slug]` — roster, record, next match, and results
- `/contests/3pt` — intentionally retained M0.5 shell
- `/one-on-one` — intentionally retained M0.5 shell
- `/predictions` — intentionally retained M0.5 shell
- `/sponsors` — intentionally retained M0.5 shell

## Match timer architecture

The database does not receive one update per second. A clock state transition persists:

- `status`
- `duration_seconds`
- `remaining_seconds`
- `clock_updated_at`
- `started_at`
- `paused_at` when paused
- `overtime_started_at` when regulation ties
- `ended_at` when final

While status is `live`, the browser derives `remaining_seconds - elapsed(clock_updated_at, now)` once per second and clamps at zero. Paused, scheduled, and finished states render their stored value. Overtime renders no regulation countdown and instead communicates first-to-two overtime points.

Starting, pausing, resuming, transitioning to overtime, and finalizing are future trusted server transactions. Supabase Realtime will publish committed state transitions, not timer ticks. A reconnect refetches the authoritative snapshot.

## Competition logic

`src/lib/domain/rules.ts` is the only competition-rule authority used by the public pages and tests.

- Regulation ends at the first valid score of 21 or when the 9:00 clock expires with a leader.
- A regulation tie transitions to overtime.
- Overtime has no regulation clock and ends when one team reaches two overtime points.
- Standings include `finished` matches only.
- Ties sort by wins, tied-cohort head-to-head wins, point differential, points scored, then supplied draw order.

The fallback draw order is deterministic for software behavior, but it does not claim that a sporting draw has occurred. Qualification and bracket progression remain unimplemented until the format is approved.

## Runtime boundaries

```mermaid
flowchart LR
  U["Mobile / Desktop"] --> N["Next.js server routes"]
  N --> R["TournamentRepository"]
  R --> D["Demo adapter"]
  R --> S["Supabase public adapter"]
  S --> P["PostgreSQL + RLS"]
  P --> RT["Realtime state transitions"]
  RT --> C["Small client clock / filters"]
  N --> C
```

Official writes are not part of M1. M2 scoring actions must use authenticated, schema-validated, idempotent server commands and transactions; the browser must never update protected tables directly.

## Reliability, performance, and accessibility

- Useful public HTML renders on the server.
- Client JavaScript is restricted to interaction and derived time.
- Fonts are self-hosted; court texture and geometry are CSS/SVG.
- Data-driven routes include useful empty or next-state fallbacks.
- Interactive controls retain 44px targets, visible focus, and semantic labels.
- Standings keep all required statistics visible at 375px without page-level horizontal scrolling.

## Testing strategy

- Vitest covers regulation, 21-point wins, overtime, standings, all confirmed tiebreaks, and the demo repository contract.
- Next.js type generation/build validates dynamic route parameters and static demo paths.
- Browser QA covers all required widths, schedule filters, dynamic match states, long names, empty-ready fallbacks, tables, and navigation.
- M2 adds database-function tests and authenticated scoring journeys before any operator console is considered complete.
