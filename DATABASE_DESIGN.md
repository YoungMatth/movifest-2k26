# Supabase Database Design — M2C

## Executable schema

- `supabase/migrations/202608170001_m1_public_tournament_core.sql` creates the normalized tournament model, constraints, RLS, grants, and Realtime publication.
- `supabase/migrations/202608170002_m2a_explicit_grants.sql` removes inherited Data API privileges and re-grants only the capabilities used by each role.
- `supabase/migrations/202608170003_m2b_live_scoring.sql` adds command receipts, immutable audit events, scoring RLS, and the authoritative command RPC.
- `supabase/migrations/202608170004_m2b_transactional_standings.sql` refreshes persisted group standings in the same transaction as official final/correction changes.
- `supabase/migrations/202608170005_m2b_standings_grant_hardening.sql` removes direct standings writes so snapshots can change only through trusted database logic.
- `supabase/migrations/202608170006_m2b_standings_tiebreak_alignment.sql` aligns persisted ranks with the domain tie-break order.
- `supabase/migrations/202608180001_m2c_non_retryable_revision_conflicts.sql` changes expected stale revisions from retryable database SQLSTATE `40001` to the explicit PostgREST application conflict `PT409`.
- `supabase/seed.sql` and `supabase/seeds/` contain development/staging content only. They are never production migrations.

The dedicated hosted rehearsal fixture is match `00000000-0000-4000-8000-000000007006`, labeled `STAGING REHEARSAL · NOT A REAL RESULT`. Its guarded reset seed verifies the expected tournament before deleting only that match's audit/receipt rows and restoring its score, clock, state, and revision.

## Conventions

- UUID primary keys use `gen_random_uuid()`.
- Event-owned rows carry `tournament_id` and composite foreign keys prevent cross-tournament relationships.
- Mutable rows have `created_at`, `updated_at`, and update triggers.
- Timestamps use `timestamptz`; the tournament timezone is `Europe/Rome`.
- Slugs are scoped and validated; JSONB is limited to rules/settings/tie-break configuration.
- The schema fixes no team count, group count, qualifier count, or bracket shape.

## Core model

`tournaments` owns publication, rules, event timing, venue, and public settings. `tournament_memberships` links `auth.users` to `director`, `scorekeeper`, or `content_editor` roles.

`venues`/`courts`, `stages`/`groups`, `teams`/`players`/`team_roster_entries`, and `group_memberships` provide the normalized competition structure. Approved roster and published entity requirements are enforced again in public RLS policies so relationship IDs cannot leak unpublished content.

`matches` stores schedule, state, target, continuous-clock anchors, possession, winner, publication, and optimistic `version`. `match_participants` stores exactly one home and one away team, score, fouls, timeouts, and overtime points. There are no per-second timer rows.

`standings` is the persisted public snapshot and is transactionally refreshed from finalized group matches using wins, tied-cohort head-to-head wins, point difference, points scored, then seed/draw order. The tested TypeScript selector remains the presentation/domain cross-check of the same policy. `sponsors` and `announcements` contain time-bounded public content.

`match_command_receipts` stores the UUID idempotency key, authenticated actor, exact command input, expected/result revisions, and returned JSON. It is server-internal: neither anonymous nor authenticated Data API clients can select or mutate it.

`match_audit_events` stores one immutable event per successful revision with before/after snapshots, a compact reversible delta, optional correction reason, actor from `auth.uid()`, and optional link to the event reversed by undo. Active operators/directors can read their tournament's trail; nobody has direct insert/update/delete grants.

## Authoritative scoring command

`execute_match_command` is a `SECURITY DEFINER` function with `search_path = ''` and execute granted only to `authenticated`. It:

1. requires an authenticated actor and active `scorekeeper`/`director` tournament membership;
2. locks the match row and returns an existing receipt only when the same actor and exact input reuse a key;
3. rejects stale expected revisions before mutation with non-retryable `PT409 / REVISION_CONFLICT` semantics;
4. materializes elapsed continuous-clock time from server timestamps without per-second writes;
5. validates role, participant, state transition, first-to-21/regulation/overtime completion, undo safety, and director reason;
6. updates match/participant state, advances the version once, refreshes standings when official results change, inserts receipt/audit rows, and returns the committed state in one transaction.

Supported commands are `start`, `add_points` (`1`/`2`), `add_foul`, `remove_foul`, `pause`, `resume`, `enter_overtime`, `finalize`, `undo`, and three director correction commands. Safe undo reverses only the latest reversible point/foul event. It never deletes history.

## Integrity

Database checks and foreign keys enforce:

- non-negative scores, team fouls, overtime points, and timeouts;
- regulation duration between 60 and 3,600 seconds, remaining time within duration, shot clock 1–60, and target score 1–100;
- valid match/status timestamps and event ordering;
- unique home/away sides and unique teams per match;
- exactly two distinct match participants at deferred transaction completion;
- winner and possession teams belonging to the match;
- unique group memberships and one active non-coach roster per player;
- stage/group, court/venue, team, player, match, and standings relationships remaining inside one tournament;
- non-negative standing totals, `wins + losses <= played`, and positive source versions.

First-to-21, regulation expiry, overtime first-to-2, non-negative correction/undo constraints, and official winner validation are enforced again in SQL because they protect official state. Broader competition configuration and presentation tie-break behavior remain in the TypeScript domain engine.

## RLS and grants

RLS is enabled on all 17 public tables. Explicit grants first revoke inherited privileges from `anon` and `authenticated`.

Anonymous/public users can select only a published tournament and its intentionally public active/published relationships. They cannot access membership rows or insert/update/delete any tournament data.

Authenticated write policies are tournament-scoped through `is_tournament_staff`, a `SECURITY DEFINER` function with an empty `search_path` and explicit role arguments:

- directors: tournament structure/content, group membership, sponsors, and announcements; match state and derived standings only through trusted database operations;
- content editors: teams, players, rosters, sponsors, announcements;
- scorekeepers: published/staff match reads, audit reads, and the narrow scoring RPC; no raw scoring write;
- directors alone manage membership assignments.

M2B uses no service-role key. Cookie-authenticated users call the RPC under their own verified identity.

## Realtime

`matches`, `match_participants`, and `announcements` are in `supabase_realtime`. Match tables use `REPLICA IDENTITY FULL`. Realtime transports committed state changes; clients still refetch authoritative state after reconnect and never write timer ticks.

## Staging data and validation

The deterministic seed includes two groups, eight teams, 24 approved players, long names, 11 matches across live/ready/scheduled/finished states, 22 participants, eight standings rows, head-to-head and point-difference tie scenarios, four sponsors, and an announcement.

Validation surfaces:

- `scripts/validate-staging.mjs` uses only the public URL/publishable key and verifies hosted public reads plus anonymous scoring/audit/receipt/internal-function denials.
- `supabase/tests/database/rls.test.sql` covers all RLS flags, anonymous reads/writes, authenticated non-admin denial, director success, membership protection, and private rows.
- `supabase/tests/database/integrity.test.sql` exercises score/foul/duration, self-play, duplicate membership, side, cross-tournament, winner, and participant-count constraints.
- `supabase/tests/database/scoring.test.sql` contains 48 rollback-only assertions for Auth roles, start, points, fouls, clock transitions, idempotency, concurrent-device conflicts, undo, director restrictions/reasons, early and overtime finalization, transactional standings, public convergence, and audit immutability.

The pgTAP files roll back all test identities and mutations. Supabase CLI currently requires Docker Desktop to execute them, including with `--linked`. Execution is intentionally deferred on this virtualization-disabled machine and is a **PRE-PRODUCTION requirement** in `docs/EVENT_DAY_RUNBOOK.md`.
