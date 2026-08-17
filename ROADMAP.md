# Product Roadmap

## M0 — Foundation and art direction (complete)

- Product, architecture, database, Next.js, design system, homepage, demo data, and base states
- Mobile/desktop visual QA and production quality gates

## M0.5 — Readability and information architecture (complete)

- Event-day legibility, navigation across eight product areas, route shells, touch targets, and responsive standings

## M1 — Public tournament model and routes (complete)

- Configurable domain model, repository contract, tested rules, normalized schema, development seed
- Live, Matches, Match Center, Standings, Teams, and Team Profile routes

## M2A — Supabase staging integration and security validation (complete)

- Project-local Supabase CLI and verified link to MOVIFEST staging
- Current publishable-key convention; legacy anon-key variable removed
- Strict demo/Supabase selection with no silent fallback after real-data failure
- Reviewed/applied core and explicit-grant migrations; staging seed loaded
- Generated linked-schema TypeScript types and validated database-to-domain mappers
- Hosted public-read/anonymous-write RLS validation plus rollback-only authenticated-role pgTAP suites
- Europe/Rome time formatting and typed Realtime match-state subscription preparation
- Supabase-backed production build and public-route regression QA

Exit: the real staging database is the validated public source; M2B can add trusted scoring operations without changing public component contracts.

## M2B — Live scoring operations (complete; pre-production gates remain)

- Supabase SSR Auth session handling, operator/director membership checks, and onboarding runbook
- Narrow transactional commands for start, pause, resume, score/foul events, overtime, and finalization
- Append-only scoring audit trail, idempotency keys, optimistic version checks, safe undo, and director override
- Mobile-first scorekeeper console with explicit offline/degraded/reconnect behavior
- Realtime public refetch after committed transitions; never per-second database writes
- Automated concurrent-revision/recovery coverage and event-day operator runbook

Implemented exit: staging schema, hosted anonymous security checks, public Realtime recovery, scorekeeper UI, and 45 local tests are complete. Before production, execute the preserved 48-case authenticated pgTAP scoring suite from Docker-enabled CI/workstation and complete the named-account two-device rehearsal in `docs/EVENT_DAY_RUNBOOK.md`.

## M2C — Live rehearsal and hardening (complete; pre-production gates remain)

- Named Director and Scorekeeper staging onboarding through the existing Auth + tournament-membership boundary
- Hosted two-session scoring, conflict, idempotency, recovery, correction, audit, overtime, finalization, and standings rehearsal
- Anonymous public Realtime isolation, coupled operator score/audit recovery, terminal-state wording, guarded rehearsal reset, and non-developer guide
- Non-retryable `PT409` revision conflicts after hosted infrastructure exposed SQLSTATE `40001` retry timeouts
- Realtime-owned Match Center framing so hero state, final score, connection badge, and winner never disagree

Exit: 52/52 hosted rehearsal checks passed through final revision 19; responsive public QA passed at every target width. Evidence and the manual physical-device drill are recorded in `docs/STAGING_REHEARSAL.md`. Docker-only pgTAP, physical staff-device rehearsal, and backup/restore remain explicit pre-production gates.

## M3 — Tournament automation

- Confirmed qualification policy, official standing snapshots, bracket seeding/progression, override audit
- 1v1 bracket and 3-point contest operations/leaderboards
- Dispute, forfeit, delay, and reschedule workflows

## M4 — Player engagement and broadcast surfaces

- Player registration linkage, Pick’em locks/scoring/leaderboard
- Arena Mode, social result graphics, sponsor management and campaign behavior

## M5 — Launch hardening

- Accessibility/device/browser/load/poor-network audits
- Backup/restore rehearsal, observability, credential rotation, deployment and staff training

## Immediate recommendation

Complete the remaining pre-production gates in Docker-enabled CI and on physical staff devices, then plan **M3 tournament automation** as a separate milestone. Do not begin predictions, 3PT Contest, 1v1, bracket automation, or Arena Mode until the Docker/CI pgTAP suite is green.
