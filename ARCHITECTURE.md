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
      admin-data.ts              authenticated audit/admin read DTOs
      prediction-admin-data.ts   validated Director prediction DTOs
      index.ts                   adapter selection
    domain/                      tournament entities, rules, selectors
    supabase/
      database.types.ts          generated from linked staging
      mappers.ts                 validated database-to-domain boundary
      server.ts / client.ts      cookie-aware SSR and browser clients
      realtime.ts                scoped committed-state notifications
    auth/                        verified-claims and membership boundary
    scoring/                     command transport contracts
    realtime/                    revision/recovery policy
    predictions/                 identity/session, validated feeds, repositories, rules
    shooting/                    configurable 3PT domain, ranking, parsing, repositories, recovery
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
- `/predictions` — complete public Pick’em board, player access, personal history, and leaderboard
- `/contests/3pt` — complete 3PT broadcast, round leaderboard, ties, qualification line, participants, program, and winner state
- `/one-on-one`, `/sponsors` — approved shells; not M4 implementations

## Time and clock architecture

PostgreSQL stores `timestamptz`; event rendering uses the IANA zone `Europe/Rome` through `src/lib/config/event.ts`. No UTC+1/UTC+2 constant is permitted.

The database never receives timer ticks. It persists match status, duration, remaining seconds, `clock_updated_at`, and transition timestamps. While live, the browser derives the visible countdown from the latest committed state and clamps it at zero. Reconnect behavior must refetch the authoritative snapshot.

## Realtime boundary

The Realtime publication contains `matches`, `match_participants`, and `announcements`; match tables use full replica identity. Public homepage, Live, Match Center, scorekeeper, and Pick’em subscriptions are filtered to the relevant match or tournament. Pick’em never subscribes to private prediction rows: a committed match change is only an invalidation signal, followed by an authoritative player/public feed refetch. All surfaces also refetch after successful resubscription, browser visibility return, online recovery, or revision gap. Effects always remove their channel and listeners. The clock still derives locally between committed anchors.

The 3PT tables remain private. Public Realtime subscribes only to `shooting_public_updates`, a narrow published-contest signal containing contest/tournament IDs, revision, and timestamp. A signal, channel resubscription, browser visibility return, or online recovery triggers `get_shooting_public_feed`; the payload is never patched from Realtime rows. Hidden scoring configuration, staff actors, audit events, and command receipts cannot enter the spectator channel.

Public Realtime uses a dedicated non-persistent publishable-key client so a staff login in the same browser cannot silently turn the spectator feed into an authenticated subscription. The operator client remains cookie-aware. Operator recovery refetches match state and the authorized audit DTO together; a conflict response returns the same coupled snapshot.

On the public Match Center, every state-dependent label belongs to the same client recovery boundary: hero signal/copy, score surface, connection badge, and winner update from one authoritative match snapshot. Static server framing cannot continue to say `READY` after the score surface has reached `FINAL`.

## Authorization boundary

RLS and explicit grants—not frontend routes—authorize access.

- Anonymous users read only published/active public tournament data.
- Authenticated users without a membership receive no administrative rows or writes.
- Directors own structural content writes outside the match scoring state.
- Content editors may manage team/player/roster content plus sponsors and announcements.
- Scorekeepers and directors have no direct `matches` or `match_participants` mutation grant. The authenticated Route Handler rechecks a verified session and tournament membership, validates untrusted JSON, and calls `execute_match_command` with the user's own Supabase session.
- The `SECURITY DEFINER` RPC repeats authorization, locks the match, checks `expected_revision`, deduplicates by UUID command key, applies one transition, advances one revision, appends audit/receipt rows, and commits or rolls back as a unit.
- Expected revision mismatches raise PostgREST application code `PT409` with the `REVISION_CONFLICT` marker. They must not use PostgreSQL serialization code `40001`, because hosted infrastructure may retry that SQLSTATE instead of returning the conflict promptly.
- Directors use the same boundary for reasoned score, foul, and state corrections. Actor identity always comes from `auth.uid()`; the request has no actor field.

## Admin routes

- `/admin/login` — password sign-in for pre-created staff accounts; no public registration
- `/admin` — assignment/operational overview
- `/admin/matches` — published match queue with status and revision
- `/admin/matches/[id]` — mobile-first scorekeeper, connection/conflict states, director tools, and recent append-only audit
- `/admin/predictions` — Director-only settings, player-code provisioning, leaderboard/inspection, match eligibility, audited recovery
- `/admin/contests/3pt` — Scorekeeper run entry plus Director format, participants, rounds, ties, qualification, recovery, and winner controls

The authorized match command Route Handler supports a no-store `GET` for coupled score/revision/audit recovery and `POST` for one validated command. The public match endpoint never returns audit data.

`src/proxy.ts` refreshes Auth cookies for admin requests, but it is not an authorization boundary. Every page data loader and command Route Handler independently verifies claims and active membership.

## Player prediction identity decision (M3)

Pick'em players do not share the staff Auth or `tournament_memberships` boundary. A player receives a random, non-sequential MOVIFEST access code tied to one existing tournament `player`. The database stores a SHA-256 lookup digest plus a bcrypt verifier, never the raw code. A trusted claim RPC verifies the code and returns a one-time 256-bit session token; the Next.js claim Route Handler stores only that token in an `HttpOnly`, `SameSite=Lax` cookie and discards the submitted code.

Prediction requests never accept a player ID. Their Route Handlers read the opaque cookie and pass it to narrow `SECURITY DEFINER` RPCs; the database hashes the token, resolves the active player session, locks the authoritative match row, and performs the allowed mutation. Session rows and credential rows have no Data API read policy. Regenerating a code deactivates the old credential and every outstanding player session.

This custom event credential is preferable to email registration for M3 because it preserves the one-step court-side flow, adds no personal contact data, and remains completely separate from staff privileges. Code entropy, bcrypt verification, single-active-credential rules, short event-bounded sessions, same-origin mutation checks, and non-public credential tables provide the security boundary. A future account-linking feature can attach a player to a stronger identity without changing prediction ownership.

`submit_player_prediction` locks the same match row used by official scoring. `scheduled` and `ready` are open; `live`, `paused`, `overtime`, and `finished` are locked; cancellation is explicit and neutral. The match-row lock serializes a pick racing the start command, so exactly one authoritative state wins without trusting the browser clock. A match-finalization trigger derives correctness and points from `winner_team_id`; reprocessing updates the same unique prediction and cannot duplicate points.

The public leaderboard is derived from non-invalidated, non-cancelled predictions. Ordering is score, correct count, participation count, case-insensitive player display name, then stable player UUID. Public payloads contain only display name, team, rank, counts, score, and streak. Prize wording is configuration; redemption and age/commerce policy are deliberately outside scoring.

## Shooting contest authority (M4)

The shooting contest does not reuse match commands. `execute_shooting_command` owns one contest revision, authenticated actor, UUID idempotency key, exact payload, command receipt, and immutable audit event per successful operation. It locks the contest, rejects stale revisions with `PT409`, validates the configured round scoring mode, calculates detailed totals in PostgreSQL, and commits the state change plus public revision signal atomically. `reorder_shooting_participant` is a narrower Director-only transaction that swaps occupied positions safely under the same revision, receipt, audit, and tournament-membership rules.

Scorekeepers may only select a current run and submit its normal score. Directors create/configure contests and rounds, manage the unlocked start list, create shoot-offs, correct scores with reasons, complete/reopen rounds, resolve ties, confirm qualifiers, and finalize/correct the winner. Direct table mutations are unavailable to both roles. Registered entrants reference existing players and approved roster teams; guest entrants have no player, Pick’em, Auth, or membership identity.

Ranking remains a domain projection over official completed runs. Equal primary scores stay tied unless every tied entry has a completed shoot-off or a reasoned Director resolution order. Qualification proposals never use names to break sporting ties and never mutate advancement; only `confirm_qualifiers` creates next-round entries.

## Reliability and testing

- Server-rendered public HTML remains the critical path.
- Loading, empty, no-live, no-roster, not-found, slow, and error states are explicit.
- Vitest covers domain rules, environment selection, repository behavior, and mapping validation.
- `pnpm test:staging` exercises 77 hosted checks across public reads, scoring, predictions, 3PT privacy, simple/detailed runs, atomic start-list ordering, idempotency, Director/Scorekeeper separation, audit immutability, and cross-tournament denial.
- pgTAP suites cover authenticated roles, transactional match scoring, prediction identity/locking/scoring/ranking/privacy, 3PT creation/configuration/scoring/ties/progression/winner behavior, idempotency, audit immutability, finalization/standings, and integrity inside rolled-back transactions. The CLI runner requires Docker Desktop and is a documented pre-production gate.
- Production builds query the configured staging repository and generate every public match/team path.
- `pnpm test:rehearsal` uses two independent named Auth clients plus an anonymous Realtime client to validate hosted roles, conflicts, retries, recovery, corrections, audit, overtime, finalization, and standings without a secret/service-role key.
