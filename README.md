# MOVIFEST 2K26 — 3v3 OPEN

Official mobile-first tournament platform for September 3, 2026. M4 adds the configurable 3PT Contest—simple/detailed scoring, rounds, ties, controlled qualification, Realtime public presentation, and audited court-side operations—to the trusted live tournament and Pick’em foundation.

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
- `202608180001_m2c_non_retryable_revision_conflicts.sql` — stable application conflicts for stale scorekeeper revisions.
- `202608180002_m3_prediction_core.sql` — private player credentials/sessions, match windows, picks, settings, and audit.
- `202608180003_m3_prediction_operations.sql` — claim/pick/feed/Director RPCs, match locks, scoring, and leaderboard.
- `202608180004_m3_public_leaderboard_boolean.sql` — explicit anonymous current-player boolean contract.
- `202608180005_m4_shooting_contest_core.sql` — private contest/round/participant/run model, receipts, audit, and public revision signal.
- `202608180006_m4_shooting_contest_operations.sql` — configurable scoring, privacy-safe feeds, and transactional contest commands.
- `202608180007_m4_shooting_creation_and_recovery.sql` — Director contest creation and scoped operator recovery state.
- `202608180008_m4_public_realtime_policy.sql` — published-only anonymous Realtime signal policy.
- `202608180009_m4_atomic_shooter_reordering.sql` — swap-safe Director start-list ordering with receipts and audit.
- `202608180010_m4_staff_state_participants.sql` — participant-aware scoped recovery payload.
- `202608180011_m4_function_lint_cleanup.sql` — behavior-preserving procedural lint cleanup.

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

This verifies 77 hosted M2/M3/M4 behaviors: public reads, live timing, scoring isolation, prediction identity/privacy, 3PT private storage, public tie state, simple/detailed score submission, atomic shooter ordering, idempotency, Director correction, Scorekeeper limits, audit immutability, Realtime signals, and tournament scope.

Rollback-only pgTAP suites live in `supabase/tests/database/`:

```bash
pnpm exec supabase test db --linked supabase/tests/database
```

The CLI pgTAP runner requires Docker Desktop even with `--linked`. The preserved suites cover authenticated roles, all table RLS flags, database integrity, match scoring, concurrent-device revisions, 30 Pick’em assertions, and 42 3PT creation/configuration/ordering/scoring/ties/progression/privacy assertions. Tests create no persistent identities because every file ends with `rollback`.

Docker cannot run on the current virtualization-disabled machine, so this suite is intentionally deferred—not removed or bypassed. It is a **PRE-PRODUCTION requirement** and must pass in Docker-enabled CI or on a capable workstation. Do not troubleshoot BIOS virtualization as part of M2B.

## Operator access and event operations

Staff accounts are pre-created in Supabase Auth; there is no public signup. An active `tournament_memberships` row grants `scorekeeper` (shown as Operator) or `director`. Cookie sessions use `@supabase/ssr`; every protected loader/command verifies claims and active membership again.

- `/admin/login` — staff sign-in
- `/admin` — operational overview
- `/admin/matches` — match queue
- `/admin/matches/[id]` — scorekeeper and director correction surface
- `/admin/predictions` — Director-only Pick’em settings, access codes, inspection, and audited recovery
- `/admin/contests/3pt` — Scorekeeper run entry and Director contest/round/tie/progression/winner controls

Use [the event-day runbook](docs/EVENT_DAY_RUNBOOK.md) for onboarding, normal scoring, offline/conflict handling, recovery drills, and launch gates. The staging-only rehearsal reset is `supabase/seeds/20260817_m2b_scorekeeper_match.sql`; never run it in production.

## Time and Realtime

Database timestamps use `timestamptz`/UTC semantics. Public event formatting is centralized in `src/lib/config/event.ts` and always uses `Europe/Rome`; no fixed UTC offset is used.

`matches`, `match_participants`, and `announcements` are in the Realtime publication. Homepage Live, `/live`, Match Center, scorekeeper, and Pick’em use match-scoped/tournament-scoped subscriptions. Pick’em never subscribes to private prediction rows. Notifications trigger an authoritative refetch; reconnect, restored visibility, and missed revision gaps do the same. The clock is derived from server anchors between transitions—never per-second database writes.

## Quality checks

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm test:staging
pnpm build
```

Product and technical decisions live in `PROJECT_BRIEF.md`, `ARCHITECTURE.md`, `DATABASE_DESIGN.md`, and `ROADMAP.md`.
