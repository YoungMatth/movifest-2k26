# MOVIFEST 2K26 — Event-day scoring runbook

This is the court-side operating procedure for September 3, 2026. The public score is official only after the server confirms a command. Never edit `matches`, `match_participants`, audit rows, or standings directly.

## Roles and onboarding

- **Operator** (`scorekeeper` in PostgreSQL): normal match scoring, clock transitions, fouls, finalization, and safe undo of their own latest reversible action.
- **Director**: all operator actions plus reasoned score/foul/state correction, reopening, and undo of the latest reversible action from another operator.
- One active tournament membership is the M2B match assignment boundary. Use one named account per person; never share credentials.

Before issuing an account, a director creates the user in Supabase Authentication, copies the user UUID, then inserts the membership from the SQL editor:

```sql
insert into public.tournament_memberships (tournament_id, profile_id, role)
select id, '<AUTH_USER_UUID>'::uuid, 'scorekeeper'
from public.tournaments
where slug = 'movifest-2k26-3v3-open';
```

Use `director` only for the smallest necessary group. To revoke access immediately, set every matching membership `is_active = false`, then sign the user out or revoke their Auth session.

## Pre-opening checklist

1. Confirm the staging rehearsal is complete and the production deployment points at the production Supabase project.
2. On every scoring phone, open `/admin`, sign in, and confirm the displayed email and role.
3. Confirm court, matchup, scheduled time, score `0–0`, clock `09:00`, and revision before starting.
4. Keep one primary device per court. A second signed-in device may be ready as a recovery device, but must not tap while the primary is active.
5. Test public `/`, `/live`, and the exact Match Center on a separate phone. They should show `Live · connesso` after subscription.
6. Keep devices charged, disable battery-saving network suspension, and keep the browser tab visible during play.

## Normal scoring flow

1. Tap **Avvia match** only after verbal court confirmation.
2. Use `+1` for inside-arc/free-throw scoring and `+2` for behind-arc scoring. Wait for “Azione confermata e registrata” before the next tap.
3. Team fouls use the compact `+`/`−` controls. Values can never become negative.
4. **Ferma clock** materializes the elapsed continuous clock on the server. **Riprendi clock** creates a new server time anchor. There are no per-second writes.
5. At `21` with a leader, or at `00:00` with a leader, verbally verify the table and tap **Finalizza risultato**. Finalization stores the winner, final state, audit event, and refreshed group standings in one database transaction.
6. At `00:00` with a tie, confirm **Entra in overtime**. Overtime is untimed and ends when one team has recorded 2 overtime points; then finalize.

## Mistakes and corrections

- **Immediate point/foul mistake:** use **Annulla ultima** only when enabled. It reverses only the latest reversible action and appends a new audit event; history is never deleted.
- **Older mistake or wrong final state:** stop normal scoring and call the director. Director Corrections require a written reason of at least 8 characters plus an explicit confirmation.
- **Reopen/repair:** the director selects a corrected state, identifies a winner when correcting to `finished`, writes the reason, and confirms. Check the public Match Center after correction.
- Never “balance” a mistake with a fake opposite event. Use undo or a director correction so the audit remains intelligible.

## Connection and conflict protocol

- **Offline:** controls are blocked. Do not keep tapping and do not record commands in an unbounded browser queue. Record the play on paper and wait for connectivity or move to the recovery device.
- **Riconnessione:** wait. The console refetches after reconnect, tab visibility return, and Realtime resubscription.
- **No confirmation received:** use **Riprova stesso comando**. It reuses the idempotency key, so an already-committed action cannot score twice.
- **Conflitto:** another device committed a newer revision. The console reloads official state. Both operators must stop, compare the paper table, agree which device is primary, and only then continue with a new command.
- If the public screen misses events, bring the tab to the foreground or reload. Realtime is a notification channel; the subsequent refetch is authoritative.

## Recovery drill

1. Score `+1` on device A and verify the same revision appears on device B and the public Match Center.
2. Put device B offline, score twice on A, restore B, and verify B detects/reconciles the revision gap.
3. Submit from A and B from the same revision. Verify one succeeds, one shows **Conflitto**, and the score changes once.
4. Interrupt a request after tapping, then use **Riprova stesso comando** and verify the score changes once.
5. Exercise pause/resume, safe undo, a director correction with reason, regulation finalization, overtime +2 finalization, and public standings refresh.

## PRE-PRODUCTION gates

These are release blockers even though Docker is intentionally unavailable on the current machine:

- Run `pnpm exec supabase test db --linked supabase/tests/database` from Docker-enabled CI or a Docker-capable workstation. All rollback-only pgTAP suites must pass, including the 48-case match-scoring suite, 30-case M3 prediction suite, and 42-case M4 shooting-contest creation/ordering/scoring/ties/progression/privacy suite.
- Print/provision event-day player-code slips from the Director console, then destroy any superseded slips; verify regeneration revokes the old code on a spare player fixture.
- Repeat the documented recovery drill on the actual staff phones and venue network. The combined automated hosted validation passed 77/77 checks on August 18, 2026; physical-device behavior remains a launch gate.
- Take and verify a database backup; rehearse restoration; confirm Vercel and Supabase observability/alert contacts.
- Freeze production migrations and operator membership changes after the final rehearsal unless the event director approves them.

The complete non-developer staging procedure, expected result after every action, safe reset, concurrency drill, and recovery checklist live in `docs/STAGING_REHEARSAL.md`.
