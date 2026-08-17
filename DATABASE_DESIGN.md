# Supabase Database Design — M2A

## Executable schema

- `supabase/migrations/202608170001_m1_public_tournament_core.sql` creates the normalized tournament model, constraints, RLS, grants, and Realtime publication.
- `supabase/migrations/202608170002_m2a_explicit_grants.sql` removes inherited Data API privileges and re-grants only the capabilities used by each role.
- `supabase/seed.sql` and `supabase/seeds/` contain development/staging content only. They are never production migrations.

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

`standings` is the future official snapshot target; current public tables are calculated by the tested TypeScript engine from finalized matches. `sponsors` and `announcements` contain time-bounded public content.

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

Basketball decisions such as first-to-21, overtime, and tie-break ordering remain in the TypeScript domain engine. SQL protects data shape and authorization rather than duplicating the competition engine.

## RLS and grants

RLS is enabled on all 15 exposed tables. Explicit grants first revoke inherited privileges from `anon` and `authenticated`.

Anonymous/public users can select only a published tournament and its intentionally public active/published relationships. They cannot access membership rows or insert/update/delete any tournament data.

Authenticated write policies are tournament-scoped through `is_tournament_staff`, a `SECURITY DEFINER` function with an empty `search_path` and explicit role arguments:

- directors: tournament updates, structure, group membership, matches, participants, standings, sponsors, announcements;
- content editors: teams, players, rosters, sponsors, announcements;
- scorekeepers: membership exists for M2B, but no broad direct scoring write is granted;
- directors alone manage membership assignments.

M2B must introduce narrow transactional scoring commands. A service-role key is not required by M2A and must remain server-only if later introduced.

## Realtime

`matches`, `match_participants`, and `announcements` are in `supabase_realtime`. Match tables use `REPLICA IDENTITY FULL`. Realtime transports committed state changes; clients still refetch authoritative state after reconnect and never write timer ticks.

## Staging data and validation

The deterministic seed includes two groups, eight teams, 24 approved players, long names, 11 matches across live/ready/scheduled/finished states, 22 participants, eight standings rows, head-to-head and point-difference tie scenarios, four sponsors, and an announcement.

Validation surfaces:

- `scripts/validate-staging.mjs` uses only the public URL/publishable key and verifies hosted public reads plus anonymous denials.
- `supabase/tests/database/rls.test.sql` covers all RLS flags, anonymous reads/writes, authenticated non-admin denial, director success, membership protection, and private rows.
- `supabase/tests/database/integrity.test.sql` exercises score/foul/duration, self-play, duplicate membership, side, cross-tournament, winner, and participant-count constraints.

The pgTAP files roll back all test identities and mutations. Supabase CLI currently requires Docker Desktop to execute them, including with `--linked`.
