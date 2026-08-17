# Product Roadmap

## M0 — Foundation and art-direction prototype (complete)

- Product/architecture/database contracts
- Next.js strict TypeScript scaffold and quality scripts
- Global MOVIFEST design system and responsive navigation
- Production-quality homepage with countdown, live-game module, schedule, standings, rules, and sponsor treatment
- Typed demo repository with realistic teams, players, and matches
- Loading, empty, error, and not-found states
- Mobile/desktop visual QA, lint, typecheck, and production build

Exit: the team can judge the visual direction and the code is a credible production foundation.

## M0.5 — Readability and information architecture refinement (complete)

- Raised operational labels and metadata to a legible mobile floor with stronger supporting-text contrast
- Added immediate live-game and next-game status at the top of the homepage
- Reworked mobile standings to fit the viewport without horizontal scrolling
- Expanded the route-ready navigation to Live, Matches, Standings, Teams, 3PT Contest, 1V1, Predictions, and Sponsors
- Added a homepage tournament directory and lightweight route shells without implementing M1 features
- Made match, team, schedule, and match-center affordances explicit and keyboard accessible
- Revalidated the required mobile, tablet, and desktop breakpoints

Exit: the product reads clearly under event-day conditions and communicates its future multipage structure without changing the MOVIFEST identity.

## M1 — Supabase foundation and public tournament data (complete)

- Created normalized migrations, separate development seed data, documented RLS, and the demo/Supabase repository adapters
- Encoded confirmed regulation, overtime, foul, shot-clock, and standings tiebreak rules without fixing tournament size
- Implemented Live, Matches, Match Center, Standings, Teams, and Team Profile routes
- Added public announcement data and the publication/RLS foundation; admin publishing UI remains out of scope
- Added deterministic competition-rule and demo repository contract tests

Exit: staff can populate staging data; all core public pages run from Supabase.

## M2 — Live scoring operations

- Auth and event roles
- Mobile-first scorekeeper console with safe undo and match finalization
- Transactional match events, continuous clock synchronization, audit trail, and idempotency
- Realtime public match updates, reconnect/degraded behavior, and operational monitoring
- Full event rehearsal with concurrent devices

Exit: a complete test tournament can be scored and recovered without direct database edits.

## M3 — Tournament automation

- Confirmed tie-break engine and automatic group standings
- Knockout seeding/bracket progression with director override and audit
- 1v1 bracket and 3-point contest operations/leaderboards
- Dispute, forfeit, delay, and reschedule workflows

Exit: all official competition formats progress reliably from scored results.

## M4 — Player engagement and broadcast surfaces

- Player registration linkage and Pick’em lock/scoring/leaderboard
- Arena Mode for 16:9 displays with rotation, live clock, sponsor inventory, and offline fallback
- Server-rendered social result graphics
- Sponsor manager, impression-safe carousel behavior, and campaign scheduling

Exit: engagement and venue surfaces use the same authoritative tournament state.

## M5 — Launch hardening

- Accessibility audit, device/browser matrix, visual regression, load tests, and poor-network drills
- Backup/restore rehearsal, operator runbook, incident contacts, and credential rotation
- Analytics/observability dashboards and alert thresholds
- Content freeze, production data validation, DNS/deployment, and staff training

Exit: launch checklist signed off before September 3, 2026.

## Immediate next milestone recommendation

Proceed with **M2** only after a Supabase staging project is linked and the migration/RLS policies have been exercised against real authenticated roles. M2 should implement transactional score events, pause/resume/finalization commands, operator auth, safe undo, realtime reconnect behavior, and audit history before presenting an admin console as event-ready.
