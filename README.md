# MOVIFEST 2K26 — 3v3 OPEN

Official mobile-first tournament platform for September 3, 2026.

M1 includes the real public Live, Matches, Match Center, Standings, Teams, and Team Profile experiences, a configurable 3v3 rules engine, a demo/Supabase repository boundary, and the first production database migration.

## Local development

```bash
pnpm install
pnpm dev
```

Open `http://localhost:3000`. Supabase credentials are not required: if either public Supabase variable is missing, the application automatically uses `DemoTournamentRepository`.

## Data source configuration

Copy `.env.example` to `.env.local` only when a remote Supabase project is ready.

```bash
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-publishable-key
MOVIFEST_TOURNAMENT_SLUG=movifest-2k26-3v3-open
```

`MOVIFEST_DATA_SOURCE=demo` is an optional server-side override. The service-role key is not used by the public repository and must never be exposed through a `NEXT_PUBLIC_` variable.

## Supabase workflow

The core schema is in `supabase/migrations/202608170001_m1_public_tournament_core.sql`. Realistic local-only content is in `supabase/seed.sql`.

With the Supabase CLI configured:

```bash
supabase start
supabase db reset
```

For an already linked staging project, review the migration and then run `supabase db push`. Do not run `supabase/seed.sql` against production.

After changing the schema, refresh generated project types from the linked project before adding writes:

```bash
supabase gen types typescript --linked > src/lib/data/supabase/database.types.ts
```

The M1 adapter validates public query payloads at its boundary. M2 scoring commands must use freshly generated database types and trusted server-only mutations.

## Competition rules

Pure functions in `src/lib/domain/rules.ts` implement regulation expiry, first-to-21, overtime first-to-two, and group standings. Standings use finalized matches only and apply:

1. wins
2. head-to-head results inside the tied cohort
3. point differential
4. points scored
5. deterministic draw order supplied by tournament configuration

Qualification places and bracket size are intentionally not assumed.

## Quality checks

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

Product and technical decisions live in `PROJECT_BRIEF.md`, `ARCHITECTURE.md`, `DATABASE_DESIGN.md`, and `ROADMAP.md`.
