"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import {
  invalidatePrediction,
  provisionPredictionCode,
  updatePredictionMatch,
  updatePredictionSettings,
} from "@/app/admin/predictions/actions";
import type { PredictionAdminActionState, PredictionAdminDashboard } from "@/lib/predictions/types";
import styles from "./prediction-admin-console.module.css";

const initialState: PredictionAdminActionState = { ok: false, message: "" };

function ActionNotice({ state }: { state: PredictionAdminActionState }) {
  return state.message ? <p className={styles.actionNotice} data-ok={state.ok || undefined} role="status">{state.message}</p> : null;
}

function InvalidationForm({ predictionId }: { predictionId: string }) {
  const [state, action, pending] = useActionState(invalidatePrediction, initialState);
  return (
    <form action={action} className={styles.inlineRecovery}>
      <input name="predictionId" type="hidden" value={predictionId} />
      <label>Recovery reason<input minLength={8} name="reason" placeholder="Why this pick is invalid" required /></label>
      <button disabled={pending} type="submit">{pending ? "Saving…" : "Invalidate"}</button>
      <ActionNotice state={state} />
    </form>
  );
}

function MatchControl({ match }: { match: PredictionAdminDashboard["matches"][number] }) {
  const [state, action, pending] = useActionState(updatePredictionMatch, initialState);
  return (
    <details className={styles.matchControl}>
      <summary><span>{match.matchStatus}</span><strong>{match.roundLabel}</strong><b>{match.predictionCount} picks</b></summary>
      <form action={action}>
        <input name="matchId" type="hidden" value={match.matchId} />
        <label className={styles.check}><input defaultChecked={match.isEnabled} name="enabled" type="checkbox" /> Enabled</label>
        <label className={styles.check}><input defaultChecked={match.isCancelled} name="cancelled" type="checkbox" /> Cancelled for Pick’em</label>
        <label className={styles.reason}>Audit reason<input minLength={8} name="reason" placeholder="Operational reason" required /></label>
        <button disabled={pending} type="submit">{pending ? "Saving…" : "Apply match state"}</button>
        <ActionNotice state={state} />
      </form>
    </details>
  );
}

export function PredictionAdminConsole({ dashboard }: { dashboard: PredictionAdminDashboard }) {
  const [settingsState, settingsAction, settingsPending] = useActionState(updatePredictionSettings, initialState);
  const [codeState, codeAction, codePending] = useActionState(provisionPredictionCode, initialState);
  const [copied, setCopied] = useState(false);

  async function copyCode() {
    if (!codeState.provisioned) return;
    await navigator.clipboard.writeText(codeState.provisioned.accessCode);
    setCopied(true);
  }

  return (
    <>
      <section className={styles.hero}>
        <div><span>CONTROL ROOM / 07</span><h1>Pick’em<br /><em>control.</em></h1></div>
        <div className={styles.pulse}><span>PARTICIPANTS</span><strong>{dashboard.participantCount}</strong><small>{dashboard.settings.isEnabled ? "GAME ENABLED" : "GAME PAUSED"}</small></div>
      </section>

      <section className={styles.settings} aria-labelledby="settings-title">
        <div><span>GLOBAL SWITCH</span><h2 id="settings-title">Rules + prize.</h2><p>Changes take effect immediately and are written to the Director audit trail.</p></div>
        <form action={settingsAction}>
          <label className={styles.toggle}><input defaultChecked={dashboard.settings.isEnabled} name="enabled" type="checkbox" /><span>Predictions enabled</span></label>
          <label>Prize wording<textarea defaultValue={dashboard.settings.prizeCopy} maxLength={240} name="prizeCopy" required /></label>
          <label>Audit reason<input minLength={8} name="reason" placeholder="Reason for this configuration change" required /></label>
          <button disabled={settingsPending} type="submit">{settingsPending ? "Saving…" : "Update global settings"}</button>
          <ActionNotice state={settingsState} />
        </form>
      </section>

      <section className={styles.codes} aria-labelledby="codes-title">
        <div className={styles.sectionIntro}><span>PLAYER IDENTITY</span><h2 id="codes-title">Issue once.<br />Show once.</h2><p>Regenerating a code revokes the previous credential and every active player session.</p></div>
        <form action={codeAction} className={styles.codeForm}>
          <label>Player<select defaultValue="" name="playerId" required><option disabled value="">Choose roster player</option>{dashboard.players.map((player) => <option key={player.playerId} value={player.playerId}>{player.displayName} · {player.teamShortName} · {player.credentialStatus === "active" ? `active •${player.codeHint}` : "no code"}</option>)}</select></label>
          <label>Provision / regeneration reason<input minLength={8} name="reason" placeholder="Check-in issue, compromised code…" required /></label>
          <button disabled={codePending} type="submit">{codePending ? "Generating…" : "Generate secure code"}</button>
          <ActionNotice state={codeState} />
        </form>
        {codeState.provisioned ? (
          <aside className={styles.codeReceipt} aria-label="New one-time player access code">
            <span>ONE-TIME OUTPUT / COPY NOW</span><h3>{codeState.provisioned.displayName}</h3><p>{codeState.provisioned.teamName} · generation {codeState.provisioned.generation}</p>
            <strong>{codeState.provisioned.accessCode}</strong>
            <div><button onClick={() => void copyCode()} type="button">{copied ? "Copied" : "Copy code"}</button><button onClick={() => window.print()} type="button">Print slip</button></div>
          </aside>
        ) : null}
        <div className={styles.playerDirectory}>
          {dashboard.players.map((player) => (
            <Link href={`/admin/predictions?player=${player.playerId}#inspection`} key={player.playerId}>
              <span>{player.credentialStatus === "active" ? `ACTIVE / •${player.codeHint}` : "NOT PROVISIONED"}</span><strong>{player.displayName}</strong><small>{player.teamName} · {player.predictionCount} picks · {player.score} pts</small>
            </Link>
          ))}
        </div>
      </section>

      <section className={styles.board} aria-labelledby="admin-board-title">
        <div className={styles.sectionIntro}><span>PUBLIC ORDER</span><h2 id="admin-board-title">Leaderboard.</h2></div>
        <ol>{dashboard.leaderboard.map((row) => <li key={`${row.rank}-${row.displayName}`}><b>{String(row.rank).padStart(2, "0")}</b><div><strong>{row.displayName}</strong><small>{row.teamShortName} · {row.correctPredictions}/{row.totalPredictions}</small></div><em>{row.score}</em></li>)}</ol>
      </section>

      <section className={styles.inspection} id="inspection" aria-labelledby="inspection-title">
        <div className={styles.sectionIntro}><span>RECOVERY ONLY</span><h2 id="inspection-title">Player picks.</h2><p>Select a player above. Invalidation is exceptional, irreversible, and audited.</p></div>
        {dashboard.inspection ? <><h3>{dashboard.inspection.displayName}</h3>{dashboard.inspection.picks.length ? <div className={styles.inspectionList}>{dashboard.inspection.picks.map((pick) => <article key={pick.predictionId} data-status={pick.status}><header><span>{pick.roundLabel}</span><strong>{pick.status}</strong></header><p>Team ID / {pick.selectedTeamId}</p>{pick.status === "cancelled" ? <small>{pick.invalidationReason ?? "Cancelled"}</small> : <InvalidationForm predictionId={pick.predictionId} />}</article>)}</div> : <p className={styles.empty}>This player has no predictions.</p>}</> : <p className={styles.empty}>No player selected.</p>}
      </section>

      <section className={styles.matchSettings} aria-labelledby="match-settings-title">
        <div className={styles.sectionIntro}><span>ELIGIBILITY</span><h2 id="match-settings-title">Match windows.</h2><p>Normal locks follow official match state. These switches are for event configuration or cancellation only.</p></div>
        <div>{dashboard.matches.map((match) => <MatchControl key={match.matchId} match={match} />)}</div>
      </section>

      <section className={styles.audit} aria-labelledby="prediction-audit-title">
        <div className={styles.sectionIntro}><span>APPEND ONLY</span><h2 id="prediction-audit-title">Director audit.</h2></div>
        {dashboard.audit.length ? <ol>{dashboard.audit.map((event) => <li key={event.id}><time>{new Intl.DateTimeFormat("it-IT", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(event.createdAt))}</time><strong>{event.action.replaceAll("_", " ")}</strong><p>{event.reason}</p></li>)}</ol> : <p className={styles.empty}>No Director prediction actions yet.</p>}
      </section>
    </>
  );
}
