# MOVIFEST 2K26 — Staging live rehearsal

This guide validates the live-scoring system without touching a real event result. It is written for the event owner and court staff.

## Safety boundary

- Supabase project: **MOVIFEST 2K26 STAGING** (`oqenjtazhnmcmkoubdfw`).
- Tournament: `movifest-2k26-3v3-open`.
- Rehearsal match: `00000000-0000-4000-8000-000000007006`.
- The matchup label must read **STAGING REHEARSAL · NOT A REAL RESULT** before anyone starts.
- Never run the reset SQL in production. Ordinary operators never receive a reset button or direct database write access.
- Use one named account per person. Never share passwords or place them in this document.

## 1. Sign in

Open `/admin/login` and use the named account supplied by the project owner.

- **Scorekeeper:** normal score, foul, clock, overtime, finalization, and own-latest-action undo.
- **Director:** the same normal commands plus reasoned score, foul, and state corrections.

The header must show the expected email and role. If it does not, sign out and stop the rehearsal.

## 2. Open the rehearsal surfaces

For local testing, use `http://localhost:3000`. On a deployed staging build, replace that origin with its staging URL.

- Device A — scorekeeper: `/admin/matches/00000000-0000-4000-8000-000000007006`
- Device B — anonymous spectator: `/matches/00000000-0000-4000-8000-000000007006`
- Optional public overview: `/live`
- Session C — director/concurrency: open `/admin/matches/00000000-0000-4000-8000-000000007006` in a separate browser profile or device.

Keep Device B signed out. Its connection badge should settle on **Feed · connesso** before the first command.

## 3. Device setup

1. Put Device A and Device B side by side on stable Wi-Fi.
2. Confirm both show the same teams, `READY`, score `0–0`, clock `09:00`, and revision `1`.
3. Confirm every score button is comfortably tappable and no control overlaps the browser chrome.
4. Keep a paper record during the drill. The database remains authoritative; paper is the recovery reference.

## 4. Exact normal-flow rehearsal

Wait for the confirmation message after every tap.

| Step | Device A action | Expected authoritative result |
| --- | --- | --- |
| 1 | **Avvia match** | `LIVE`, revision advances once, clock begins from a server anchor. |
| 2 | Home **+1** | Home score increases once; Device B follows automatically. |
| 3 | Home **+2** | Home total becomes `3`; one audit row is added. |
| 4 | Away foul **+** | Away team fouls increase to `1`. |
| 5 | **Ferma clock** | Status becomes `PAUSED`; the remaining time freezes. |
| 6 | Wait, then **Riprendi clock** | Status becomes `LIVE`; countdown resumes from the frozen value. |
| 7 | Away **+2** | Away score increases by two. |
| 8 | **Annulla ultima** | Away score returns to its previous value; the original audit row remains and an undo row links to it. |

Device B should normally update without refresh. A Realtime notification causes an authoritative refetch; the notification payload itself is never treated as the official score.

## 5. Idempotency retry

The automated hosted rehearsal submits the same logical `+2` command twice with one idempotency key. It must produce:

- one score change;
- one command receipt;
- one audit event;
- a safe replay response on the retry.

On the court UI, use **Riprova stesso comando** only after a request loses its confirmation. Never replace it with a fresh tap.

## 6. Concurrent-session conflict

Use the automated hosted rehearsal for a deterministic stale-revision test. It makes both authenticated clients read revision `N`, commits Session A, then submits Session B with stale revision `N`.

Expected result:

1. Session A advances to `N+1`.
2. Session B receives **Conflitto**.
3. The newer score is not overwritten.
4. Session B reloads official score, revision, and audit together.
5. Session B can continue with a new command after checking the paper record.

For the manual drill, load the same revision on two separate authenticated profiles and coordinate one simultaneous action. Stop both devices immediately if the conflict banner appears.

## 7. Offline and recovery drill

### Public viewer

1. Disconnect Device B from the network.
2. Record two actions on Device A.
3. Reconnect Device B and return the tab to the foreground.
4. Expect **Feed · riconnessione**, then a current authoritative score. A missed revision gap is reported as recovered.
5. Reload the page. Score, status, and the visible clock must reconstruct from server timing fields.

### Operator

1. Disconnect Device A.
2. Confirm every mutation control is disabled and the message says no command was sent.
3. Reconnect and return the tab to the foreground.
4. Wait for the official score, revision, and audit to reload before tapping.
5. Open the same match on a newly signed-in recovery device; it must join the running match at the current revision.

No offline command queue is allowed. The visible countdown is derived locally, but browser clock state is never authoritative.

## 8. Director correction drill

Use Session C with the named Director account.

1. Open **Director corrections**.
2. Correct the away foul total to `2`.
3. Enter a specific reason of at least eight characters, such as `Referto staging verificato`.
4. Accept the confirmation.
5. Correct the home score to `21` with another specific reason.
6. Verify the scorekeeper session receives the new score, revision, and audit.
7. Attempt the same correction from the Scorekeeper account. It must be rejected; no revision may advance.

## 9. Regulation and overtime finalization

### Regulation

After the Director sets a `21–0` rehearsal score, the Scorekeeper taps **Finalizza risultato**. Expect `FINAL`, the home winner, a public result, and refreshed standings.

### Overtime path

The Director then performs a controlled recovery sequence in the correction panel:

1. Correct state to `OVERTIME` with a staging reason. This materializes a zero regulation clock.
2. Correct state to `PAUSED` with a reason.
3. Correct both scores to `5` with separate reasons.
4. The Scorekeeper taps **Entra in overtime**.
5. Record away **+2**.
6. Finalize. Expect a `5–7` away win with `2` overtime points.

The final public Match Center must say **Finale · sincronizzato**, not live. The persisted standings source revision must match the final match revision.

## 10. Audit review

The Director and Scorekeeper may read the append-only court tape. Confirm it shows:

- actor identifier and timestamp;
- action and revision;
- score, foul, or state before → after;
- undo linkage;
- correction reason.

Neither role can insert, edit, or delete audit history. Command receipts remain inaccessible to both roles.

## 11. Successful finalization checklist

- [ ] Named Director authenticated with `director` membership.
- [ ] Named Scorekeeper authenticated with `scorekeeper` membership.
- [ ] Scorekeeper correction attempt denied.
- [ ] Public session followed commands without normal manual refresh.
- [ ] Stale concurrent command conflicted without overwrite.
- [ ] Same-key retry changed the score once.
- [ ] Offline/reconnect and foreground recovery refetched official state.
- [ ] Timer reconstructed from server anchors.
- [ ] Undo and reasoned corrections appear in audit.
- [ ] Final winner and `5–7` score are correct.
- [ ] Standings and team records reflect the final result.
- [ ] Finished match is not presented as live.

## 12. Reset the rehearsal safely

Only a Supabase project owner may reset this fixture.

1. Open **MOVIFEST 2K26 STAGING** in Supabase.
2. Open **SQL Editor → New query**.
3. Open the repository file `supabase/seeds/20260817_m2b_scorekeeper_match.sql` and copy its complete contents.
4. Confirm the project header says **MOVIFEST 2K26 STAGING**, then run it once.
5. Reopen the Match Center and verify the staging label, `READY`, `0–0`, `09:00`, revision `1`, and empty audit.

The guarded script refuses to operate if the expected staging tournament fixture is absent. It targets only match `00000000-0000-4000-8000-000000007006`.

## Automated hosted rehearsal

The event owner may add these values to ignored `.env.local`:

```text
MOVIFEST_REHEARSAL_DIRECTOR_EMAIL=
MOVIFEST_REHEARSAL_DIRECTOR_PASSWORD=
MOVIFEST_REHEARSAL_SCOREKEEPER_EMAIL=
MOVIFEST_REHEARSAL_SCOREKEEPER_PASSWORD=
```

Then run `pnpm test:rehearsal`. The runner uses two independent ordinary Auth sessions and the anonymous publishable-key client. It never uses or requests a Supabase secret/service-role key and never prints passwords.

### Recorded M2C result — August 18, 2026

- **52/52 hosted checks passed** through final revision `19`.
- Named Director and Scorekeeper each saw exactly one active membership, scoped only to this tournament.
- The stale-session command returned `PT409 / REVISION_CONFLICT` immediately and left revision `5` unchanged.
- The same-key retry stayed at score `3` and revision `4`, with one audit event.
- Public authoritative refetches completed in `56–130 ms`; observed Realtime notifications arrived in `56–437 ms` during the run.
- Disconnect/reconnect recovery closed a missed `7 → 9` revision gap; the restored operator kept the same named identity.
- The final public result was `5–7`, revision `19`, with 18 immutable audit events and standings sourced from revision `19`.
- Responsive public Match Center QA passed at 375, 390, 430, 768, and 1440 px with no horizontal overflow. Its hero, result, connection state, and winner all reconciled to the same final snapshot.

The rehearsal uncovered and fixed one hosted-only contract defect: SQLSTATE `40001` caused infrastructure retries for an expected stale revision. M2C migration `202608180001_m2c_non_retryable_revision_conflicts.sql` now uses PostgREST's non-retryable `PT409` application conflict while retaining the `REVISION_CONFLICT` marker.

## Deferred pre-production requirement

Docker is intentionally unavailable on this machine. Before production, run `pnpm exec supabase test db --linked supabase/tests/database` from Docker-enabled CI or a capable workstation. The preserved pgTAP suite remains a release gate, not an M2C blocker. A final physical-device staff drill and backup/restore rehearsal also remain launch gates.
