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

## M2B — Live scoring operations (next)

- Supabase Auth session handling and operator onboarding
- Narrow transactional commands for start, pause, resume, score/foul events, overtime, and finalization
- Append-only scoring audit trail, idempotency keys, optimistic version checks, safe undo, and director override
- Mobile-first scorekeeper console with explicit offline/degraded/reconnect behavior
- Realtime public refetch after committed transitions; never per-second database writes
- Concurrent-device rehearsal, recovery drills, authenticated pgTAP execution, and operator runbook

Exit: a complete staging tournament can be scored, audited, corrected, and recovered without direct table editing.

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

Proceed only with **M2B** as defined above. Do not combine it with predictions, 3PT Contest, 1v1, bracket automation, or Arena Mode. Before M2B exit, run the authenticated pgTAP suites from a Docker-enabled workstation and prove concurrent scoring recovery on staging.
