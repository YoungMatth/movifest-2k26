# MOVIFEST 2K26 — Product Brief

## Mission

Build the official digital court-side companion for MOVIFEST 2K26 — 3v3 OPEN on September 3, 2026. It should let a spectator understand what is happening in seconds, help a player find the next game under pressure, and give organizers reliable control over tournament state.

## Experience principles

1. **Score first.** Live status, score, clock, court, and next game outrank promotional content.
2. **Glanceable in a crowd.** Essential information works one-handed, outdoors, at 375 px, and on average mobile connectivity.
3. **One visual world.** The public site, scoring console, share graphics, and Arena Mode use the same unmistakable MOVIFEST language.
4. **Official state is explicit.** Live, final, delayed, provisional, and offline states are never communicated by color alone.
5. **Progressive depth.** A casual visitor gets the result immediately; players can drill into rosters, standings, brackets, and match detail.

## Audiences and core jobs

- **Spectators:** see live scores, follow the schedule, understand standings, share results.
- **Players:** find court and call time, see roster/team state, submit Pick’em predictions, track progression.
- **Scorekeepers:** update points, clock, possession/event log, and finalize a game safely.
- **Tournament directors:** manage schedule, teams, disputes, brackets, announcements, sponsors, and operator access.
- **Venue audience:** follow a legible, automatically rotating Arena display from a distance.

## Current release in this repository

M0–M2C now establish the public event platform, trusted live-scoring path, and hosted staging rehearsal. Public routes use the hosted Supabase staging repository when configured, retain deterministic demo mode, and recover live match state through scoped Realtime notifications followed by authoritative refetches. Named operators and directors sign in at `/admin`; all score, foul, clock, overtime, finalization, undo, and correction actions cross a versioned/idempotent PostgreSQL command boundary with immutable audit history. The named-role rehearsal passed 52/52 hosted checks through regulation and overtime finalization. Predictions, 3PT operations, 1v1 brackets, bracket automation, and Arena Mode remain intentionally outside M2C.

## Functional scope over time

- Public homepage, schedule, live match center, standings, teams, and rosters
- Authenticated admin scoring and tournament operations
- Automatic standings and bracket progression
- 3-point contest and 1v1 bracket
- Registered-player Pick’em and prediction leaderboard
- Sponsors, announcements, Arena Mode, and shareable result graphics

## Tournament rules encoded as product constraints

- Regulation games use a 9:00 continuous clock.
- A game ends immediately when a team reaches 21, subject to tournament-official confirmation.
- Rules such as overtime, possession, fouls, forfeits, tie-breakers, and seeding remain configurable rather than hidden in UI code.

## Success measures

- A visitor can locate the live score and next game within five seconds.
- Event-day public pages remain useful under slow or temporarily disconnected conditions.
- A trained scorekeeper can record common scoring actions with one tap and safely undo mistakes.
- No official tournament state requires manual duplication across surfaces.
- Core Web Vitals and accessibility remain healthy on representative mobile hardware.

## Assumptions to validate with organizers

Venue name/address, number of courts, team capacity, exact competition format, tie-break policy, game clock controls, overtime rule, foul/free-throw rules, eligibility, operator roles, sponsor tiers, language requirements, and privacy/consent copy are intentionally configurable or left out of public copy until confirmed.
