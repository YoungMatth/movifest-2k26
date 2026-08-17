# Architecture

## Decision summary

MOVIFEST is a Next.js 16 App Router application deployed to Vercel. Public pages are React Server Components by default; navigation, filters, countdown, and visible game clocks remain small client islands. Supabase PostgreSQL is the staging system of record, while the deterministic demo repository remains a supported local and CI mode.

The UI depends on `TournamentRepository`, never on Supabase rows. Tournament size, groups, stage sequence, and qualification rules remain data rather than source-code constants.

## Runtime shape

```text
src/
  app/                           routes and loading/error/not-found states
  components/                    approved MOVIFEST public presentation
  lib/
    config/
      environment.ts             strict data-source selection
      event.ts                   Europe/Rome formatting
    data/
      tournament-repository.ts   infrastructure-independent read contract
      demo-repository.ts         deterministic fallback when intentionally selected
      supabase-repository.ts     typed server-only public adapter
      index.ts                   adapter selection
    domain/                      tournament entities, rules, selectors
    supabase/
      database.types.ts          generated from linked staging
      mappers.ts                 validated database-to-domain boundary
      realtime.ts                typed match-state subscription preparation
supabase/
  migrations/                   immutable schema/RLS history
  seed.sql                       deterministic development tournament
  seeds/                         ordered staging seed corrections
  tests/database/               rollback-only pgTAP security/integrity tests
```

## Data-source behavior

`resolveTournamentDataConfiguration` is the single environment boundary:

1. `MOVIFEST_DATA_SOURCE=demo` explicitly selects demo.
2. `MOVIFEST_DATA_SOURCE=supabase` requires `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
3. With no override, both public variables select Supabase; neither selects demo.
4. Partial or invalid configuration throws.
5. After Supabase is selected, transport, validation, missing-slug, or relationship failures propagate to the route error boundary. Official data is never silently replaced with demo scores.

The public adapter accepts no service-role or secret key. Its `SupabaseClient<Database>` is generated-schema typed. Mapper functions validate constrained text, JSON configuration, required relationships, participant completeness, and the event timezone before producing domain entities.

## Public routes

- `/` — event command center
- `/live` — live broadcast plus next-game fallback
- `/matches` and `/matches/[id]` — schedule, results, and Match Center
- `/standings` — computed tables for every configured group
- `/teams` and `/teams/[slug]` — directory, records, roster, and match history
- `/contests/3pt`, `/one-on-one`, `/predictions`, `/sponsors` — approved shells; not M2A implementations

## Time and clock architecture

PostgreSQL stores `timestamptz`; event rendering uses the IANA zone `Europe/Rome` through `src/lib/config/event.ts`. No UTC+1/UTC+2 constant is permitted.

The database never receives timer ticks. It persists match status, duration, remaining seconds, `clock_updated_at`, and transition timestamps. While live, the browser derives the visible countdown from the latest committed state and clamps it at zero. Reconnect behavior must refetch the authoritative snapshot.

## Realtime boundary

The Realtime publication contains `matches`, `match_participants`, and `announcements`; match tables use full replica identity. `subscribeToTournamentMatchState` listens only to updates for one tournament and emits generated-type match or participant rows. Future M2B UI must map/refetch authoritative state after notifications. No scoring controls or writes exist in M2A.

## Authorization boundary

RLS and explicit grants—not frontend routes—authorize access.

- Anonymous users read only published/active public tournament data.
- Authenticated users without a membership receive no administrative rows or writes.
- Directors own structural and match-preparation writes.
- Content editors may manage team/player/roster content plus sponsors and announcements.
- Scorekeepers deliberately have no broad match-table mutation policy. M2B scoring must use narrow transactional server commands with audit, idempotency, version checks, and safe undo.

## Reliability and testing

- Server-rendered public HTML remains the critical path.
- Loading, empty, no-live, no-roster, not-found, slow, and error states are explicit.
- Vitest covers domain rules, environment selection, repository behavior, and mapping validation.
- `pnpm test:staging` exercises hosted public reads and anonymous RLS denials.
- pgTAP suites cover authenticated roles and integrity inside rolled-back transactions; the CLI runner requires Docker Desktop.
- Production builds query the configured staging repository and generate every public match/team path.
