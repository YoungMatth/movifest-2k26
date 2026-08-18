"use client";

import { useActionState, useId, useMemo, useState, type ReactNode } from "react";
import { createShootingContestAction, executeShootingAction } from "@/app/admin/contests/3pt/actions";
import { getActiveRound, getRoundLeaderboard } from "@/lib/shooting/rules";
import type {
  DetailedScoringConfig,
  ShootingActionState,
  ShootingAdminDashboard,
  ShootingContestFeed,
  ShootingRoundConfiguration,
} from "@/lib/shooting/types";
import styles from "./shooting-admin-console.module.css";

const initialState: ShootingActionState = { ok: false, message: "" };

function CommandForm({ feed, command, children, label, className, disabled = false }: {
  feed: ShootingContestFeed; command: string; children?: ReactNode; label: string; className?: string; disabled?: boolean;
}) {
  const [state, action, pending] = useActionState(executeShootingAction, initialState);
  const reactId = useId();
  const idempotencySuffix = Array.from(reactId)
    .map((character) => character.charCodeAt(0).toString(16).padStart(4, "0"))
    .join("")
    .padEnd(12, "0")
    .slice(0, 12);
  return (
    <form action={action} className={className}>
      <input name="command" type="hidden" value={command} />
      <input name="contestId" type="hidden" value={feed.contest.id} />
      <input name="expectedRevision" type="hidden" value={feed.contest.version} />
      <input name="idempotencyKey" type="hidden" value={`00000000-0000-4000-8000-${idempotencySuffix}`} />
      {children}
      <button disabled={disabled || pending} type="submit">{pending ? "Saving…" : label}</button>
      {state.message ? <p className={state.ok ? styles.success : styles.failure} role="status">{state.message}</p> : null}
    </form>
  );
}

function EmptyContest({ role }: { role: ShootingAdminDashboard["role"] }) {
  const [state, action, pending] = useActionState(createShootingContestAction, initialState);
  return <section className={styles.empty}><span>3PT OPERATIONS</span><h1>No contest configured.</h1><p>{role === "director" ? "Create the official event shell, then add shooters and configure each round." : "A Director must configure the contest before score entry can begin."}</p>{role === "director" ? <form action={action} className={styles.panelForm}><label>Contest name<input defaultValue="MOVIFEST 3PT CONTEST" name="name" required /></label><label>URL slug<input defaultValue="movifest-3pt-open" name="slug" pattern="[a-z0-9]+(?:-[a-z0-9]+)*" required /></label><label>Scheduled time<input name="scheduledAt" type="datetime-local" required /></label><label className={styles.check}><input defaultChecked name="isPublished" type="checkbox" /> Publish public state</label><label>Creation reason<input minLength={8} name="reason" required /></label><button disabled={pending} type="submit">{pending ? "Creating…" : "Create contest"}</button>{state.message ? <p className={state.ok ? styles.success : styles.failure} role="status">{state.message}</p> : null}</form> : null}</section>;
}

function ScoreControl({ dashboard, configuration }: { dashboard: ShootingAdminDashboard; configuration?: ShootingRoundConfiguration }) {
  const feed = dashboard.feed!;
  const currentRun = feed.runs.find((run) => run.id === feed.contest.currentRunId);
  const current = currentRun ? feed.participants.find((participant) => participant.id === currentRun.participantId) : undefined;
  const [score, setScore] = useState(currentRun?.score ?? 0);
  const config = configuration?.scoringConfig;
  const detailed = config && "units" in config ? config as DetailedScoringConfig : undefined;
  const [unitScores, setUnitScores] = useState<Record<string, { made: number; bonus: number }>>(() => Object.fromEntries(detailed?.units.map((unit) => [unit.id, { made: 0, bonus: 0 }]) ?? []));
  const detailedTotal = detailed?.units.reduce((total, unit) => {
    const unitScore = unitScores[unit.id] ?? { made: 0, bonus: 0 };
    return total + unitScore.made * unit.pointValue + unitScore.bonus * unit.bonusPointValue;
  }, 0) ?? 0;

  if (!currentRun || !current) {
    return <div className={styles.noShooter}><span>COURT INPUT</span><strong>No shooter selected</strong><p>Select a queued participant below. The public feed will update after the authoritative save.</p></div>;
  }

  return (
    <div className={styles.scoreControl}>
      <div className={styles.scoreIdentity}><span>NOW SHOOTING</span><h2>{current.displayName}</h2><p>{current.teamName ?? "Guest entry"} · {currentRun.runType === "tie_break" ? "SHOOT-OFF" : "OFFICIAL RUN"}</p></div>
      {detailed ? (
        <CommandForm command="submit_run" feed={feed} label="Save detailed run" className={styles.scoreForm}>
          <input name="runId" type="hidden" value={currentRun.id} />
          <div className={styles.totalScore}><span>Calculated</span><strong>{detailedTotal}</strong></div>
          <div className={styles.stationList}>
            {detailed.units.map((unit) => {
              const values = unitScores[unit.id] ?? { made: 0, bonus: 0 };
              const normalMax = unit.attempts - unit.bonusAttempts;
              return (
                <fieldset key={unit.id}>
                  <legend>{unit.label}<small>{unit.attempts} shots</small></legend>
                  <div><span>Normal</span><button onClick={() => setUnitScores((currentScores) => ({ ...currentScores, [unit.id]: { ...values, made: Math.max(values.made - 1, 0) } }))} type="button">−</button><strong>{values.made}</strong><button onClick={() => setUnitScores((currentScores) => ({ ...currentScores, [unit.id]: { ...values, made: Math.min(values.made + 1, normalMax) } }))} type="button">+</button></div>
                  {unit.bonusAttempts > 0 ? <div><span>Bonus</span><button onClick={() => setUnitScores((currentScores) => ({ ...currentScores, [unit.id]: { ...values, bonus: Math.max(values.bonus - 1, 0) } }))} type="button">−</button><strong>{values.bonus}</strong><button onClick={() => setUnitScores((currentScores) => ({ ...currentScores, [unit.id]: { ...values, bonus: Math.min(values.bonus + 1, unit.bonusAttempts) } }))} type="button">+</button></div> : null}
                  <input name={`unit.${unit.id}.made`} type="hidden" value={values.made} />
                  <input name={`unit.${unit.id}.bonus`} type="hidden" value={values.bonus} />
                </fieldset>
              );
            })}
          </div>
        </CommandForm>
      ) : (
        <CommandForm command="submit_run" feed={feed} label="Save run" className={styles.scoreForm}>
          <input name="runId" type="hidden" value={currentRun.id} />
          <div className={styles.simpleScore}>
            <button aria-label="Subtract one point" onClick={() => setScore((value) => Math.max(value - 1, 0))} type="button">−</button>
            <label><span>Official score</span><input inputMode="numeric" min="0" name="score" onChange={(event) => setScore(Number.parseInt(event.target.value || "0", 10))} type="number" value={score} /></label>
            <button aria-label="Add one point" onClick={() => setScore((value) => value + 1)} type="button">+</button>
          </div>
        </CommandForm>
      )}
    </div>
  );
}

function ParticipantControls({ dashboard }: { dashboard: ShootingAdminDashboard }) {
  const feed = dashboard.feed!;
  const available = dashboard.candidatePlayers.filter((player) => !player.alreadyParticipant);
  const canEdit = dashboard.role === "director" && !feed.contest.startedAt;
  return (
    <section className={styles.participants} aria-labelledby="participants-control-title">
      <div className={styles.sectionIntro}><span>START LIST</span><h2 id="participants-control-title">Shooters.</h2><p>Roster players stay linked to their MOVIFEST identity. Guests remain contest-only identities.</p></div>
      <ol className={styles.participantList}>{feed.participants.map((participant) => (
        <li key={participant.id}>
          <b>{String(participant.sortOrder).padStart(2, "0")}</b>
          <div><strong>{participant.displayName}</strong><small>{participant.teamName ?? "Guest"}</small></div>
          <span>{participant.isGuest ? "GUEST" : "ROSTER"}</span>
          {canEdit ? <div className={styles.participantActions}>
            <CommandForm command="reorder_participant" feed={feed} label="Move" className={styles.orderForm}>
              <input name="participantId" type="hidden" value={participant.id} />
              <label><span>Start order</span><input defaultValue={participant.sortOrder} inputMode="numeric" max={feed.participants.length} min="1" name="sortOrder" type="number" /></label>
            </CommandForm>
            <CommandForm command="remove_participant" feed={feed} label="Remove" className={styles.removeForm}>
              <input name="participantId" type="hidden" value={participant.id} />
              <input name="reason" type="hidden" value="Director removed participant before contest start" />
            </CommandForm>
          </div> : null}
        </li>
      ))}</ol>
      {canEdit ? <div className={styles.addGrid}>
        <CommandForm command="add_registered_participant" feed={feed} label="Add roster player" className={styles.panelForm}>
          <label>Registered player<select defaultValue="" name="playerId" required><option disabled value="">Choose eligible player</option>{available.map((player) => <option key={player.playerId} value={player.playerId}>{player.displayName} · {player.teamShortName}</option>)}</select></label>
        </CommandForm>
        <CommandForm command="add_guest_participant" feed={feed} label="Add guest" className={styles.panelForm}>
          <label>Guest name<input maxLength={100} name="guestName" required /></label><label>Guest crew / optional<input maxLength={100} name="guestTeamName" /></label>
        </CommandForm>
      </div> : null}
    </section>
  );
}

function DetailedCorrectionForm({ config, feed, participantName, runId }: {
  config: DetailedScoringConfig;
  feed: ShootingContestFeed;
  participantName: string;
  runId: string;
}) {
  const [unitScores, setUnitScores] = useState<Record<string, { made: number; bonus: number }>>(
    () => Object.fromEntries(config.units.map((unit) => [unit.id, { made: 0, bonus: 0 }])),
  );
  const total = config.units.reduce((sum, unit) => {
    const values = unitScores[unit.id] ?? { made: 0, bonus: 0 };
    return sum + values.made * unit.pointValue + values.bonus * unit.bonusPointValue;
  }, 0);

  return (
    <CommandForm command="correct_run" feed={feed} label={`Save ${participantName}`} className={styles.detailedCorrection}>
      <input name="runId" type="hidden" value={runId} />
      <div className={styles.correctionHeading}><strong>{participantName}</strong><span>Re-enter every station · total {total}</span></div>
      <div className={styles.correctionUnits}>{config.units.map((unit) => {
        const values = unitScores[unit.id] ?? { made: 0, bonus: 0 };
        const normalMax = unit.attempts - unit.bonusAttempts;
        return <fieldset key={unit.id}>
          <legend>{unit.label}</legend>
          <label>Normal<input max={normalMax} min="0" name={`unit.${unit.id}.made`} onChange={(event) => setUnitScores((current) => ({ ...current, [unit.id]: { ...values, made: Number.parseInt(event.target.value || "0", 10) } }))} type="number" value={values.made} /></label>
          {unit.bonusAttempts ? <label>Bonus<input max={unit.bonusAttempts} min="0" name={`unit.${unit.id}.bonus`} onChange={(event) => setUnitScores((current) => ({ ...current, [unit.id]: { ...values, bonus: Number.parseInt(event.target.value || "0", 10) } }))} type="number" value={values.bonus} /></label> : <input name={`unit.${unit.id}.bonus`} type="hidden" value="0" />}
        </fieldset>;
      })}</div>
      <input minLength={8} name="reason" placeholder="Specific correction reason" required />
    </CommandForm>
  );
}

function RoundConfigurationForm({ feed }: { feed: ShootingContestFeed }) {
  const [mode, setMode] = useState<"simple" | "detailed">("simple");
  return (
    <CommandForm command="create_round" feed={feed} label="Create round" className={styles.panelForm}>
      <label>Round name<input name="name" placeholder="Semifinal" required /></label>
      <label>Broadcast label<input name="label" placeholder="SEMIFINAL" required /></label>
      <label>Number advancing<input inputMode="numeric" min="1" name="advancingCount" type="number" /></label>
      <label>Scoring mode<select name="scoringMode" onChange={(event) => setMode(event.target.value as "simple" | "detailed")} value={mode}><option value="simple">Simple total</option><option value="detailed">Station detail</option></select></label>
      {mode === "simple" ? <div className={styles.inlineFields}><label>Minimum<input defaultValue="0" min="0" name="minScore" type="number" /></label><label>Maximum<input defaultValue="99" min="1" name="maxScore" type="number" /></label></div> : <div className={styles.configMatrix}>
        <label>Stations<input defaultValue="5" min="1" max="30" name="stationCount" type="number" /></label><label>Shots / station<input defaultValue="5" min="1" max="50" name="attemptsPerStation" type="number" /></label><label>Normal value<input defaultValue="1" min="0" max="10" name="pointValue" type="number" /></label><label>Bonus shots<input defaultValue="1" min="0" name="bonusAttempts" type="number" /></label><label>Bonus value<input defaultValue="2" min="0" max="20" name="bonusPointValue" type="number" /></label>
      </div>}
    </CommandForm>
  );
}

function RoundOperations({ dashboard }: { dashboard: ShootingAdminDashboard }) {
  const feed = dashboard.feed!;
  const activeRound = getActiveRound(feed);
  const rows = activeRound ? getRoundLeaderboard(feed, activeRound.id) : [];
  const queued = rows.filter((row) => row.runStatus === "waiting");
  const completed = rows.filter((row) => row.runStatus === "complete");
  const proposed = rows.filter((row) => row.proposedState === "proposed");
  const tied = rows.filter((row) => row.isTied);
  return (
    <section className={styles.operations} aria-labelledby="round-operations-title">
      <div className={styles.sectionIntro}><span>ROUND CONTROL</span><h2 id="round-operations-title">Progression.</h2><p>Ranking is proposed from official scores. Qualification and every tie resolution remain Director-confirmed.</p></div>
      <div className={styles.roundStrip}>{feed.rounds.map((round) => <article data-status={round.status} key={round.id}><span>{String(round.sequence).padStart(2, "0")}</span><strong>{round.label}</strong><small>{round.status} · {round.scoringMode}</small>{dashboard.role === "director" && ["draft", "upcoming"].includes(round.status) ? <CommandForm command="open_round" feed={feed} label="Open round"><input name="roundId" type="hidden" value={round.id} /></CommandForm> : null}</article>)}</div>
      {activeRound?.status === "active" ? <>
        <div className={styles.shooterQueue}><h3>Call the next shooter</h3>{queued.length ? queued.map((row) => <CommandForm command="select_current_run" feed={feed} key={row.entry.id} label={`Call ${row.participant.displayName}`}><input name="roundEntryId" type="hidden" value={row.entry.id} /></CommandForm>) : <p>Every primary run has a saved score.</p>}</div>
        {dashboard.role === "director" ? <CommandForm command="complete_round" feed={feed} label="Complete round" className={styles.reasonForm} disabled={queued.length > 0 || Boolean(feed.contest.currentRunId)}><input name="roundId" type="hidden" value={activeRound.id} /></CommandForm> : null}
      </> : null}
      {activeRound?.status === "review" && dashboard.role === "director" ? <div className={styles.reviewGrid}>
        {activeRound.advancingCount ? <CommandForm command="confirm_qualifiers" feed={feed} label="Confirm qualifiers" className={styles.reviewForm}>
          <input name="roundId" type="hidden" value={activeRound.id} />
          <fieldset><legend>Qualification proposal / select {activeRound.advancingCount}</legend>{rows.map((row) => <label key={row.entry.id}><input defaultChecked={proposed.some((candidate) => candidate.entry.id === row.entry.id)} name="participantIds" type="checkbox" value={row.participant.id} /><span>{row.rank ? (row.isTied ? `T${row.rank}` : row.rank) : "—"}</span><strong>{row.participant.displayName}</strong><em>{row.primaryScore ?? "—"}</em></label>)}</fieldset>
          <label>Confirmation / override reason<textarea minLength={8} name="reason" required /></label>
        </CommandForm> : null}
        {tied.length ? <CommandForm command="resolve_tie" feed={feed} label="Confirm tie order" className={styles.reviewForm}>
          <input name="roundId" type="hidden" value={activeRound.id} />
          <fieldset><legend>Tie order / checked order is authoritative</legend>{tied.map((row) => <label key={row.entry.id}><input defaultChecked name="participantIds" type="checkbox" value={row.participant.id} /><strong>{row.participant.displayName}</strong><em>{row.primaryScore}</em></label>)}</fieldset>
          <label>Resolution reason<textarea minLength={8} name="reason" required /></label>
        </CommandForm> : null}
        <div className={styles.tieBreaks}><h3>Optional shoot-off</h3>{tied.map((row) => <CommandForm command="create_tiebreak_run" feed={feed} key={row.entry.id} label={`Shoot-off · ${row.participant.displayName}`}><input name="roundEntryId" type="hidden" value={row.entry.id} /><input name="reason" type="hidden" value="Director ordered an official tie-break run" /></CommandForm>)}</div>
      </div> : null}
      {dashboard.role === "director" && completed.length && activeRound?.status !== "active" ? <div className={styles.corrections}><h3>Director recovery</h3>{completed.map((row) => {
        const run = feed.runs.find((candidate) => candidate.roundEntryId === row.entry.id && candidate.runType === "primary" && candidate.status === "complete");
        const configuration = dashboard.roundConfigurations.find((candidate) => candidate.roundId === row.entry.roundId)?.scoringConfig;
        if (!run) return null;
        return configuration && "units" in configuration
          ? <DetailedCorrectionForm config={configuration} feed={feed} key={run.id} participantName={row.participant.displayName} runId={run.id} />
          : <CommandForm command="correct_run" feed={feed} key={run.id} label={`Correct ${row.participant.displayName}`} className={styles.correctionForm}><input name="runId" type="hidden" value={run.id} /><input defaultValue={run.score} min="0" name="score" type="number" /><input minLength={8} name="reason" placeholder="Correction reason" required /></CommandForm>;
      })}</div> : null}
      {dashboard.role === "director" && activeRound?.status === "review" ? <CommandForm command="reopen_round" feed={feed} label="Reopen completed round" className={styles.reasonForm}><input name="roundId" type="hidden" value={activeRound.id} /><label>Recovery reason<input minLength={8} name="reason" required /></label></CommandForm> : null}
    </section>
  );
}

export function ShootingAdminConsole({ dashboard }: { dashboard: ShootingAdminDashboard }) {
  const feed = dashboard.feed;
  const activeRound = feed ? getActiveRound(feed) : undefined;
  const activeConfiguration = dashboard.roundConfigurations.find((configuration) => configuration.roundId === activeRound?.id);
  const finalRows = useMemo(() => feed && activeRound ? getRoundLeaderboard(feed, activeRound.id) : [], [feed, activeRound]);
  if (!feed) return <EmptyContest role={dashboard.role} />;
  return (
    <>
      <section className={styles.hero}>
        <div><span>COURT SYSTEM / M4</span><h1>3PT<br /><i>control.</i></h1></div>
        <dl><div><dt>State</dt><dd>{feed.contest.status}</dd></div><div><dt>Round</dt><dd>{activeRound?.label ?? "—"}</dd></div><div><dt>Revision</dt><dd>{String(feed.contest.version).padStart(3, "0")}</dd></div><div><dt>Authority</dt><dd>{dashboard.role}</dd></div></dl>
      </section>
      <ScoreControl configuration={activeConfiguration} dashboard={dashboard} />
      <RoundOperations dashboard={dashboard} />
      {dashboard.role === "director" ? <section className={styles.configuration} aria-labelledby="contest-config-title">
        <div className={styles.sectionIntro}><span>DIRECTOR ONLY</span><h2 id="contest-config-title">Build the format.</h2><p>The format is data: any round count, simple totals, or configurable station scoring.</p></div>
        {!feed.contest.startedAt ? <CommandForm command="update_contest" feed={feed} label="Save contest" className={styles.panelForm}><label>Contest name<input defaultValue={feed.contest.name} name="name" required /></label><label>Scheduled time<input defaultValue={feed.contest.scheduledAt.slice(0, 16)} name="scheduledAt" type="datetime-local" required /></label><label className={styles.check}><input defaultChecked name="isPublished" type="checkbox" /> Publish public state</label><label>Change reason<input minLength={8} name="reason" required /></label></CommandForm> : null}
        <RoundConfigurationForm feed={feed} />
      </section> : null}
      <ParticipantControls dashboard={dashboard} />
      {dashboard.role === "director" && !activeRound?.advancingCount && (activeRound?.status === "review" || feed.contest.status === "complete") ? <section className={styles.winnerControl}><div className={styles.sectionIntro}><span>FINAL AUTHORITY</span><h2>{feed.contest.status === "complete" ? "Champion correction." : "Declare champion."}</h2></div><CommandForm command={feed.contest.status === "complete" ? "correct_winner" : "finalize_contest"} feed={feed} label={feed.contest.status === "complete" ? "Correct winner" : "Finalize contest"} className={styles.panelForm}><label>Winner<select defaultValue={feed.contest.winnerParticipantId ?? ""} name="participantId" required>{finalRows.filter((row) => row.primaryScore !== undefined).map((row) => <option key={row.participant.id} value={row.participant.id}>{row.participant.displayName} · {row.primaryScore}</option>)}</select></label><label>Finalization reason<input minLength={8} name="reason" required /></label></CommandForm></section> : null}
      <section className={styles.audit}><div className={styles.sectionIntro}><span>APPEND ONLY</span><h2>Contest audit.</h2></div>{dashboard.audit.length ? <ol>{dashboard.audit.map((event) => <li key={event.id}><time>{new Intl.DateTimeFormat("it-IT", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(event.createdAt))}</time><strong>{event.action.replaceAll("_", " ")}</strong><span>{event.actorRole}</span><p>{event.reason ?? "Normal court-side operation"}</p></li>)}</ol> : <p className={styles.auditEmpty}>No operator commands recorded after the deterministic staging seed.</p>}</section>
    </>
  );
}
