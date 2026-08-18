# Supabase Database Design — M4

## Executable schema

- `supabase/migrations/202608170001_m1_public_tournament_core.sql` creates the normalized tournament model, constraints, RLS, grants, and Realtime publication.
- `supabase/migrations/202608170002_m2a_explicit_grants.sql` removes inherited Data API privileges and re-grants only the capabilities used by each role.
- `supabase/migrations/202608170003_m2b_live_scoring.sql` adds command receipts, immutable audit events, scoring RLS, and the authoritative command RPC.
- `supabase/migrations/202608170004_m2b_transactional_standings.sql` refreshes persisted group standings in the same transaction as official final/correction changes.
- `supabase/migrations/202608170005_m2b_standings_grant_hardening.sql` removes direct standings writes so snapshots can change only through trusted database logic.
- `supabase/migrations/202608170006_m2b_standings_tiebreak_alignment.sql` aligns persisted ranks with the domain tie-break order.
- `supabase/migrations/202608180001_m2c_non_retryable_revision_conflicts.sql` changes expected stale revisions from retryable database SQLSTATE `40001` to the explicit PostgREST application conflict `PT409`.
- `supabase/migrations/202608180002_m3_prediction_core.sql` adds private credentials/sessions, match eligibility, unique picks, settings, and append-only Director audit.
- `supabase/migrations/202608180003_m3_prediction_operations.sql` adds narrow public/player/Director RPCs, authoritative locks, automatic scoring, and deterministic leaderboard derivation.
- `supabase/migrations/202608180004_m3_public_leaderboard_boolean.sql` hardens the anonymous JSON contract so current-player state is always an explicit boolean.
- `supabase/migrations/202608180005_m4_shooting_contest_core.sql` adds shooting contests, rounds, roster-linked/guest participants, round entries, versioned runs, receipts, immutable audit, and a narrow public revision signal.
- `supabase/migrations/202608180006_m4_shooting_contest_operations.sql` adds configurable score validation/calculation, privacy-safe public/admin feeds, and the transactional shooting command engine.
- `supabase/migrations/202608180007_m4_shooting_creation_and_recovery.sql` adds Director contest creation and tournament-scoped operator recovery state.
- `supabase/migrations/202608180008_m4_public_realtime_policy.sql` permits anonymous reads of published revision signals without granting access to private contest tables.
- `supabase/migrations/202608180009_m4_atomic_shooter_reordering.sql` adds swap-safe, revisioned, idempotent Director start-list ordering without weakening the unique-order constraint.
- `supabase/migrations/202608180010_m4_staff_state_participants.sql` adds the tournament-scoped start list to the staff recovery payload so ordering can be verified after reconnection.
- `supabase/migrations/202608180011_m4_function_lint_cleanup.sql` removes two dead procedural locals from the deployed admin/command functions without changing their signatures, grants, or behavior.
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

## Prediction model

`prediction_settings` stores the tournament enable switch, correct-pick value (one in M3), and mutable prize wording. Redemption is intentionally separate.

`player_access_credentials` links exactly one active random code credential to an existing roster player. The raw formatted code is returned only by the Director provision RPC; storage contains a SHA-256 lookup digest, bcrypt verifier, four-character hint, and generation. `player_prediction_sessions` contains SHA-256 hashes of 256-bit opaque session tokens, event-bounded expiry, last-seen time, and revocation. Neither table has Data API read grants.

`prediction_matches` opts published matches into Pick’em and records an explicit prediction-only cancellation. `predictions` has a composite unique constraint on tournament/player/match, requires the selected team to be a participant, stores the single mutable pre-lock selection, and holds derived resolution/points plus optional audited Director invalidation. Invalidated and cancelled rows are neutral.

`prediction_admin_audit_events` is append-only and records settings changes, provision/regeneration, match eligibility/cancellation, and exceptional invalidation with actor from `auth.uid()`, reason, scoped references, and metadata.

Player RPCs execute only as `anon` bearer-session operations. A claim verifies code shape, digest, bcrypt hash, published player, and approved roster; it revokes prior sessions and returns one raw opaque session token. A pick resolves that token and locks `matches` plus `prediction_matches` before accepting only `scheduled`/`ready`. Official start uses the same match-row lock, which safely serializes races. Final/correction changes trigger idempotent resolution from authoritative `winner_team_id` and configured points.

Leaderboard order is score descending, correct picks descending, participation descending, case-insensitive display name, then stable player UUID. Public RPC output deliberately omits player UUIDs, Auth identifiers, email, credentials, sessions, audit actors, and raw prediction ownership.

## 3PT shooting contest model

`shooting_contests` owns schedule, publication, lifecycle, active round/current run, winner, and optimistic revision. `shooting_rounds` provides any ordered round count with its own `simple` or `detailed` mode, advancing count, and private JSON scoring configuration. Simple configuration defines a permitted total range. Detailed configuration contains an arbitrary list of named units/stations with attempts, normal value, optional bonus attempts, and bonus value; no rack, shot, round, or qualifier count is hard-coded.

`shooting_participants` references either one existing tournament player or an isolated guest name/team. Registered entrants resolve their public team through the approved roster and never duplicate player records. A guest has no `player_id`, Auth identity, prediction credential/session, or tournament membership. Partial uniqueness prevents the same player entering one contest twice.

`shooting_round_entries` is the controlled participation/qualification boundary for a round. It stores shooting order, explicit `waiting`/`tied`/`qualified`/`eliminated`/`winner` state, confirmed rank, and optional reasoned tie order. `shooting_runs` stores one primary run plus optional numbered tie-break runs, score, private detailed breakdown, timestamps, status, and revision. A Director confirmation—not a ranking side effect—creates next-round entries.

`shooting_command_receipts` deduplicates one authenticated actor and UUID command key against the exact input. `shooting_audit_events` records actor/role, action, time, before/after snapshots, meaningful delta, and required correction/override reason. Both histories reject update/delete. `shooting_public_updates` exposes only published contest/tournament IDs, committed revision, and timestamp for Realtime invalidation.

`execute_shooting_command` repeats tournament membership authority, locks the contest, handles stale revision conflicts, validates the command by role/lifecycle, calculates detailed totals from configuration, performs the mutation, advances one contest revision, appends audit/receipt rows, and publishes the revision in one transaction. `reorder_shooting_participant` uses the same boundary and atomically swaps an occupied order rather than risking a unique-key collision. Scorekeepers can select and submit ordinary runs only. Director-only actions include structure/configuration, participant recovery and ordering, shoot-off creation, correction, tie resolution, qualification confirmation, reopening, and winner changes.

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

RLS is enabled on every public table. Explicit grants first revoke inherited privileges from `anon` and `authenticated`.

Anonymous/public users can select only a published tournament and its intentionally public active/published relationships. They cannot access membership rows or insert/update/delete any tournament data.

Authenticated write policies are tournament-scoped through `is_tournament_staff`, a `SECURITY DEFINER` function with an empty `search_path` and explicit role arguments:

- directors: tournament structure/content, group membership, sponsors, and announcements; match state and derived standings only through trusted database operations;
- content editors: teams, players, rosters, sponsors, announcements;
- scorekeepers: published/staff match reads, audit reads, and the narrow scoring RPC; no raw scoring write;
- directors alone manage membership assignments.

M2B uses no service-role key. Cookie-authenticated users call the RPC under their own verified identity.

M3/M4 use no service-role key. Anonymous spectators can execute only privacy-safe public feeds. Player code/session RPCs are available to `anon` but provide no contest authority. Shooting tables, configuration, score breakdowns, receipts, and audit remain unavailable through raw Data API grants; staff use narrow RPCs that repeat tournament membership checks.

## Realtime

`matches`, `match_participants`, `announcements`, and `shooting_public_updates` are in `supabase_realtime`. Match and shooting signal tables use `REPLICA IDENTITY FULL`. Pick’em listens only to tournament match changes; 3PT listens only to its contest signal. Both refetch narrow authoritative feeds. Prediction, credential, shooting run/configuration, receipt, and audit rows are never broadcast publicly.

## Staging data and validation

The deterministic seed includes two groups, eight teams, 24 approved players, long names, 11 matches across live/ready/scheduled/finished states, 22 participants, eight standings rows, head-to-head and point-difference tie scenarios, four sponsors, and an announcement. The separate M3 staging/demo seed adds prediction states. The M4 staging seed adds a public active final with current/waiting/completed shooters, tied leaders, completed qualifying states, a guest and long names, a public upcoming fixture, a reusable winner rehearsal, plus three unpublished repeatable simple/detailed/order command fixtures. Its refresh preserves immutable command history and never deletes a fixture once it has receipts or audit events.

Validation surfaces:

- `scripts/validate-staging.mjs` verifies 77 hosted public, player, Director, Scorekeeper, prediction, 3PT simple/detailed scoring and atomic ordering, idempotency, audit, privacy, Realtime signal, and cross-tournament checks using the publishable key plus ignored named-role rehearsal credentials.
- `supabase/tests/database/rls.test.sql` covers all RLS flags, anonymous reads/writes, authenticated non-admin denial, director success, membership protection, and private rows.
- `supabase/tests/database/integrity.test.sql` exercises score/foul/duration, self-play, duplicate membership, side, cross-tournament, winner, and participant-count constraints.
- `supabase/tests/database/scoring.test.sql` contains 48 rollback-only assertions for Auth roles, start, points, fouls, clock transitions, idempotency, concurrent-device conflicts, undo, director restrictions/reasons, early and overtime finalization, transactional standings, public convergence, and audit immutability.
- `supabase/tests/database/predictions.test.sql` preserves 30 rollback-only assertions for code claim/conflict/regeneration, own-pick enforcement, uniqueness, pre-lock update, start race loss, correct/wrong/idempotent scoring, cancellation, deterministic ties, role separation, privacy, and audit scope.
- `supabase/tests/database/shooting_contest.test.sql` preserves 42 rollback-only assertions for creation, player/guest eligibility, atomic ordering, configurable simple/detailed scoring, duplicate/idempotent commands, ties, qualification confirmation, next-round creation, winner/correction, role separation, audit immutability, privacy, and Realtime convergence.

The pgTAP files roll back all test identities and mutations. Supabase CLI currently requires Docker Desktop to execute them, including with `--linked`. Execution is intentionally deferred on this virtualization-disabled machine and is a **PRE-PRODUCTION requirement** in `docs/EVENT_DAY_RUNBOOK.md`.
