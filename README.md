# MOVIFEST 2K26 — 3v3 OPEN

Official mobile-first tournament platform for September 3, 2026. M2B adds trusted live scoring, operator authentication, immutable audit history, transactional standings, and public Realtime recovery to the approved public experience.

## Local development

```bash
pnpm install
pnpm dev
```

Open `http://localhost:3000`. No Supabase values are required for demo mode.

## Data-source configuration

Copy `.env.example` to `.env.local` for Supabase mode:

```bash
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
MOVIFEST_TOURNAMENT_SLUG=movifest-2k26-3v3-open
```

Optional `MOVIFEST_DATA_SOURCE` values:

- `demo` always selects `DemoTournamentRepository`.
- `supabase` requires both public Supabase values.
- When omitted, both valid Supabase values select Supabase; neither selects demo.
- A partial configuration is an error. Once Supabase is selected, query or validation failures render the intentional application error state and never fall back to fake scores.

`NEXT_PUBLIC_SUPABASE_ANON_KEY` is not supported. Never expose a Supabase secret key or service-role credential through a `NEXT_PUBLIC_` variable. `.env.local` and `supabase/.temp/` are ignored by Git.

## Project-local Supabase workflow

The CLI is installed as a development dependency:

```bash
pnpm exec supabase login
pnpm exec supabase link --project-ref <staging-project-ref>
pnpm exec supabase db push --linked --dry-run
pnpm exec supabase db push --linked
```

The project reference belongs only to CLI linking metadata; it is never embedded in client code. Verify the project name and environment before every remote push.

Schema migrations:

- `202608170001_m1_public_tournament_core.sql` — normalized tournament schema, integrity, RLS, and Realtime publication.
- `202608170002_m2a_explicit_grants.sql` — defense-in-depth Data API grants.
- `202608170003_m2b_live_scoring.sql` — authoritative scoring RPC, idempotency receipts, audit history, and scoring RLS.
- `202608170004_m2b_transactional_standings.sql` — official standings refresh inside match transactions.
- `202608170005_m2b_standings_grant_hardening.sql` — removes direct standings mutation from Data API roles.
- `202608170006_m2b_standings_tiebreak_alignment.sql` — aligns persisted ranks with wins/head-to-head/difference/points/seed ordering.

Development/staging seed data is separate from migrations:

```bash
pnpm exec supabase db push --linked --include-seed
```

`supabase/seed.sql` owns the fixed development tournament; ordered corrections live under `supabase/seeds/`. Never seed production.

## Generated database types

Refresh types after every linked schema change:

```bash
pnpm exec supabase gen types --linked --schema public --lang typescript > src/lib/supabase/database.types.ts
```

Generated types live at `src/lib/supabase/database.types.ts`. `src/lib/supabase/mappers.ts` is the validated persistence-to-domain boundary; React components never receive database rows.

## Security validation

Hosted public-key validation:

```bash
pnpm test:staging
```

This verifies published reads, expected staging counts, live timing state, unpublished-data filtering, and denial of anonymous match, score, audit, command receipt, scoring RPC, internal helper, team, player, sponsor, and membership access.

Rollback-only pgTAP suites live in `supabase/tests/database/`:

```bash
pnpm exec supabase test db --linked supabase/tests/database
```

The CLI pgTAP runner requires Docker Desktop even with `--linked`. The preserved suites cover authenticated roles, all table RLS flags, database integrity, idempotency, concurrent-device revisions, score/foul/clock actions, overtime, finalization, standings, safe undo, corrections, and audit immutability. Tests create no persistent identities because every file ends with `rollback`.

Docker cannot run on the current virtualization-disabled machine, so this suite is intentionally deferred—not removed or bypassed. It is a **PRE-PRODUCTION requirement** and must pass in Docker-enabled CI or on a capable workstation. Do not troubleshoot BIOS virtualization as part of M2B.

## Operator access and event operations

Staff accounts are pre-created in Supabase Auth; there is no public signup. An active `tournament_memberships` row grants `scorekeeper` (shown as Operator) or `director`. Cookie sessions use `@supabase/ssr`; every protected loader/command verifies claims and active membership again.

- `/admin/login` — staff sign-in
- `/admin` — operational overview
- `/admin/matches` — match queue
- `/admin/matches/[id]` — scorekeeper and director correction surface

Use [the event-day runbook](docs/EVENT_DAY_RUNBOOK.md) for onboarding, normal scoring, offline/conflict handling, recovery drills, and launch gates. The staging-only rehearsal reset is `supabase/seeds/20260817_m2b_scorekeeper_match.sql`; never run it in production.

## Time and Realtime

Database timestamps use `timestamptz`/UTC semantics. Public event formatting is centralized in `src/lib/config/event.ts` and always uses `Europe/Rome`; no fixed UTC offset is used.

`matches`, `match_participants`, and `announcements` are in the Realtime publication. Homepage Live, `/live`, Match Center, and scorekeeper use match-scoped subscriptions. Notifications trigger an authoritative refetch; reconnect, restored visibility, and missed revision gaps do the same. The clock is derived from server anchors between transitions—never per-second database writes.

## Quality checks

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm test:staging
pnpm build
```

Product and technical decisions live in `PROJECT_BRIEF.md`, `ARCHITECTURE.md`, `DATABASE_DESIGN.md`, and `ROADMAP.md`.
