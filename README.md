# MOVIFEST 2K26 — 3v3 OPEN

Official mobile-first tournament platform for September 3, 2026. M2A connects the approved public experience to the real MOVIFEST Supabase staging project without implementing admin scoring.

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

This verifies published reads, expected staging counts, live timing state, unpublished-data filtering, and denial of anonymous match, score, team, player, sponsor, and membership access.

Rollback-only pgTAP suites live in `supabase/tests/database/`:

```bash
pnpm exec supabase test db --linked supabase/tests/database
```

The CLI pgTAP runner requires Docker Desktop even with `--linked`. It covers authenticated non-admin denial, authorized director success, all table RLS flags, and database integrity constraints. Tests create no persistent identities because every file ends with `rollback`.

## Time and Realtime

Database timestamps use `timestamptz`/UTC semantics. Public event formatting is centralized in `src/lib/config/event.ts` and always uses `Europe/Rome`; no fixed UTC offset is used.

`matches`, `match_participants`, and `announcements` are in the Realtime publication. `src/lib/supabase/realtime.ts` provides a typed, tournament-scoped subscription for match state and participant score/foul changes. It transports committed transitions only—never per-second timer writes.

## Quality checks

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm test:staging
pnpm build
```

Product and technical decisions live in `PROJECT_BRIEF.md`, `ARCHITECTURE.md`, `DATABASE_DESIGN.md`, and `ROADMAP.md`.
