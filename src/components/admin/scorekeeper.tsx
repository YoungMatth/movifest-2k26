"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { MatchClock } from "@/components/tournament/match-clock";
import type { StaffRole } from "@/lib/auth/staff";
import type { Court, Match, MatchStatus, Team } from "@/lib/domain/tournament";
import { findTeam, getParticipant } from "@/lib/domain/tournament";
import { matchStatusLabel } from "@/lib/domain/rules";
import type { AuditEventDto, MatchCommandInput, MatchCommandResponse, MatchCommandType } from "@/lib/scoring/commands";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { subscribeToTournamentMatchState } from "@/lib/supabase/realtime";
import styles from "@/app/admin/admin.module.css";

type ConnectionState = "connected" | "reconnecting" | "offline" | "conflict";
type CommandDraft = Omit<MatchCommandInput, "expectedRevision" | "idempotencyKey">;
type RetryCommand = MatchCommandInput;

const auditLabels: Record<string, string> = {
  start: "Match avviato", add_points: "Punti", add_foul: "Fallo +1", remove_foul: "Fallo −1",
  pause: "Clock fermato", resume: "Clock ripreso", enter_overtime: "Overtime", finalize: "Finale ufficiale",
  undo: "Azione annullata", director_score_correction: "Score corretto", director_foul_correction: "Falli corretti",
  director_state_correction: "Stato corretto",
};

function eventTime(value: string): string {
  return new Intl.DateTimeFormat("it-IT", { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "Europe/Rome" }).format(new Date(value));
}

export function Scorekeeper({
  initialMatch, teams, court, role, audits: initialAudits,
}: {
  initialMatch: Match;
  teams: Team[];
  court: Court;
  role: StaffRole;
  audits: AuditEventDto[];
}) {
  const [match, setMatch] = useState(initialMatch);
  const [audits, setAudits] = useState(initialAudits);
  const [connection, setConnection] = useState<ConnectionState>("connected");
  const [pending, setPending] = useState<MatchCommandType | null>(null);
  const [message, setMessage] = useState("Stato autorevole caricato.");
  const [retry, setRetry] = useState<RetryCommand | null>(null);
  const [reason, setReason] = useState("");
  const [correctedScore, setCorrectedScore] = useState(0);
  const [correctedFouls, setCorrectedFouls] = useState(0);
  const [correctedTeam, setCorrectedTeam] = useState(getParticipant(initialMatch, "home").teamId);
  const [correctedStatus, setCorrectedStatus] = useState<Exclude<MatchStatus, "cancelled">>("paused");
  const pendingRef = useRef(false);

  const homeParticipant = getParticipant(match, "home");
  const awayParticipant = getParticipant(match, "away");
  const home = findTeam(teams, homeParticipant.teamId);
  const away = findTeam(teams, awayParticipant.teamId);

  const refresh = useCallback(async (announce = false) => {
    try {
      const response = await fetch(`/api/admin/matches/${match.id}/commands`, { cache: "no-store" });
      if (!response.ok) throw new Error("refresh failed");
      const payload = await response.json() as { match: Match; audits: AuditEventDto[] };
      setMatch((current) => {
        if (payload.match.version > current.version + 1) setMessage("Aggiornamenti intermedi recuperati dalla fonte ufficiale.");
        return payload.match;
      });
      setAudits(payload.audits);
      setConnection("connected");
      if (announce) setMessage("Stato sincronizzato.");
    } catch {
      queueMicrotask(() => setConnection(navigator.onLine ? "reconnecting" : "offline"));
    }
  }, [match.id]);

  useEffect(() => {
    const online = () => { setConnection("reconnecting"); void refresh(true); };
    const offline = () => { setConnection("offline"); setMessage("Connessione assente. I comandi sono bloccati."); };
    const visible = () => { if (document.visibilityState === "visible") void refresh(); };
    window.addEventListener("online", online);
    window.addEventListener("offline", offline);
    document.addEventListener("visibilitychange", visible);
    if (!navigator.onLine) offline();

    let unsubscribe: (() => unknown) | undefined;
    try {
      const subscription = subscribeToTournamentMatchState({
        client: getSupabaseBrowserClient(),
        tournamentId: match.tournamentId,
        matchId: match.id,
        onChange: () => { if (!pendingRef.current) void refresh(); },
        onStatus: (status) => {
          if (status === "SUBSCRIBED") { setConnection("connected"); void refresh(); }
          if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") setConnection("reconnecting");
        },
      });
      unsubscribe = subscription.unsubscribe;
    } catch {
      queueMicrotask(() => setConnection(navigator.onLine ? "reconnecting" : "offline"));
    }

    return () => {
      window.removeEventListener("online", online);
      window.removeEventListener("offline", offline);
      document.removeEventListener("visibilitychange", visible);
      void unsubscribe?.();
    };
  }, [match.id, match.tournamentId, refresh]);

  const send = useCallback(async (draft: CommandDraft, retryInput?: RetryCommand) => {
    if (pendingRef.current) return;
    if (!navigator.onLine) {
      setConnection("offline");
      setMessage("Offline: nessun comando è stato inviato.");
      return;
    }

    const input: MatchCommandInput = retryInput ?? {
      ...draft,
      expectedRevision: match.version,
      idempotencyKey: crypto.randomUUID(),
    };
    pendingRef.current = true;
    setPending(input.command);
    setRetry(null);
    setMessage("Invio al server autorevole…");

    try {
      const response = await fetch(`/api/admin/matches/${match.id}/commands`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      const payload = await response.json() as Partial<MatchCommandResponse> & { error?: string; match?: Match; audits?: AuditEventDto[] };
      if (response.status === 409) {
        if (payload.match) setMatch(payload.match);
        if (payload.audits) setAudits(payload.audits);
        setConnection("conflict");
        setMessage("Conflitto: un altro dispositivo ha aggiornato il match. Score, revisione e audit ufficiali sono stati ricaricati; verifica prima di continuare.");
        return;
      }
      if (!response.ok || !payload.match || !payload.audits) {
        setMessage(payload.error ?? "Comando rifiutato dal server.");
        if (response.status >= 500) setRetry(input);
        return;
      }
      setMatch(payload.match);
      setAudits(payload.audits);
      setConnection("connected");
      setMessage(payload.replayed ? "Comando già ricevuto: risultato idempotente recuperato." : "Azione confermata e registrata.");
    } catch {
      setRetry(input);
      setConnection(navigator.onLine ? "reconnecting" : "offline");
      setMessage("Conferma non ricevuta. Riprova con lo stesso comando: non verrà applicato due volte.");
    } finally {
      pendingRef.current = false;
      setPending(null);
    }
  }, [match.id, match.version]);

  const command = (draft: CommandDraft, confirmation?: string) => {
    if (confirmation && !window.confirm(confirmation)) return;
    void send(draft);
  };
  const blocked = pending !== null || connection === "offline" || connection === "reconnecting";

  const directorCorrection = (commandType: "director_score_correction" | "director_foul_correction" | "director_state_correction") => {
    if (reason.trim().length < 8) { setMessage("La correzione richiede una motivazione di almeno 8 caratteri."); return; }
    if (!window.confirm("Confermi la correzione direttore? Verrà registrata in modo permanente nell’audit.")) return;
    if (commandType === "director_state_correction") {
      command({ command: commandType, targetStatus: correctedStatus, teamId: correctedStatus === "finished" ? correctedTeam : undefined, reason: reason.trim() });
    } else {
      command({ command: commandType, teamId: correctedTeam, amount: commandType === "director_score_correction" ? correctedScore : correctedFouls, reason: reason.trim() });
    }
  };

  return (
    <section className={styles.scorekeeper} aria-labelledby="scorekeeper-title">
      <div className={styles.scorekeeperMeta}>
        <div><Link href="/admin/matches">← Queue</Link><span>{court.name}</span><span>REV {match.version}</span></div>
        <div className={styles.connection} data-state={connection} role="status"><i />{connection === "connected" ? "Connesso" : connection === "reconnecting" ? "Riconnessione" : connection === "offline" ? "Offline" : "Conflitto"}</div>
      </div>

      <div className={styles.scorekeeperTitle}>
        <span>{match.roundLabel}</span>
        <h1 id="scorekeeper-title">{home.shortName} <i>vs</i> {away.shortName}</h1>
        <strong data-status={match.status}>{matchStatusLabel(match.status)}</strong>
      </div>

      <div className={styles.operatorClock}>
        <span>GAME CLOCK</span><MatchClock match={match} /><small>{match.status === "overtime" ? "FIRST TO +2" : "CONTINUOUS / 09:00"}</small>
      </div>

      <div className={styles.scoreSides}>
        {([{ team: home, participant: homeParticipant }, { team: away, participant: awayParticipant }] as const).map(({ team, participant }) => (
          <section className={styles.scoreSide} key={team.id} style={{ "--side-color": team.primaryColor } as React.CSSProperties}>
            <div className={styles.sideName}><span>{participant.side}</span><h2>{team.name}</h2></div>
            <strong className={styles.operatorScore}>{participant.score}</strong>
            <div className={styles.pointButtons}>
              <button disabled={blocked || !["live", "overtime"].includes(match.status)} onClick={() => command({ command: "add_points", teamId: team.id, amount: 1 })} type="button"><span>+</span>1<small>punto</small></button>
              <button disabled={blocked || !["live", "overtime"].includes(match.status)} onClick={() => command({ command: "add_points", teamId: team.id, amount: 2 })} type="button"><span>+</span>2<small>arco</small></button>
            </div>
            <div className={styles.foulControl}>
              <span>Falli squadra</span><strong>{participant.teamFouls}</strong>
              <button aria-label={`Rimuovi fallo ${team.name}`} disabled={blocked || participant.teamFouls === 0} onClick={() => command({ command: "remove_foul", teamId: team.id })} type="button">−</button>
              <button aria-label={`Aggiungi fallo ${team.name}`} disabled={blocked || !["live", "paused", "overtime"].includes(match.status)} onClick={() => command({ command: "add_foul", teamId: team.id })} type="button">+</button>
            </div>
          </section>
        ))}
      </div>

      <div className={styles.matchControls} aria-label="Controlli partita">
        {(["scheduled", "ready"].includes(match.status)) ? <button className={styles.startButton} disabled={blocked} onClick={() => command({ command: "start" }, `Avvia ${home.shortName} vs ${away.shortName} su ${court.name}?`)} type="button">Avvia match</button> : null}
        {match.status === "live" ? <button disabled={blocked} onClick={() => command({ command: "pause" })} type="button">Ferma clock</button> : null}
        {match.status === "paused" && match.timing.remainingSeconds > 0 ? <button disabled={blocked} onClick={() => command({ command: "resume" })} type="button">Riprendi clock</button> : null}
        {(["live", "paused"].includes(match.status) && match.timing.remainingSeconds === 0 && homeParticipant.score === awayParticipant.score) ? <button disabled={blocked} onClick={() => command({ command: "enter_overtime" }, "Confermi overtime: punteggio pari e regolamentari terminati?")} type="button">Entra in overtime</button> : null}
        {(["live", "paused", "overtime"].includes(match.status)) ? <button className={styles.finalButton} disabled={blocked} onClick={() => command({ command: "finalize" }, `Rendi ufficiale ${homeParticipant.score}–${awayParticipant.score}?`)} type="button">Finalizza risultato</button> : null}
        <button disabled={blocked || audits.length === 0 || !audits[0]?.reversible} onClick={() => command({ command: "undo" }, "Annullare l’ultima azione reversibile? Lo storico resterà visibile.")} type="button">↶ Annulla ultima</button>
      </div>

      <div className={styles.commandStatus} aria-live="polite"><span>{pending ? `PENDING / ${pending}` : `STATE / ${connection}`}</span><p>{message}</p>{retry ? <button disabled={pending !== null} onClick={() => void send(retry, retry)} type="button">Riprova stesso comando</button> : null}</div>

      {role === "director" ? (
        <details className={styles.directorPanel}>
          <summary>Director corrections <span>motivazione + conferma richieste</span></summary>
          <div className={styles.correctionGrid}>
            <label>Squadra<select onChange={(event) => setCorrectedTeam(event.target.value)} value={correctedTeam}><option value={home.id}>{home.name}</option><option value={away.id}>{away.name}</option></select></label>
            <label>Score corretto<input min="0" onChange={(event) => setCorrectedScore(event.target.valueAsNumber || 0)} type="number" value={correctedScore} /></label>
            <label>Falli corretti<input min="0" onChange={(event) => setCorrectedFouls(event.target.valueAsNumber || 0)} type="number" value={correctedFouls} /></label>
            <label>Stato<select onChange={(event) => setCorrectedStatus(event.target.value as Exclude<MatchStatus, "cancelled">)} value={correctedStatus}><option value="scheduled">Scheduled</option><option value="ready">Ready</option><option value="live">Live</option><option value="paused">Paused</option><option value="overtime">Overtime</option><option value="finished">Finished</option></select></label>
            <label className={styles.reasonField}>Motivazione<textarea minLength={8} onChange={(event) => setReason(event.target.value)} placeholder="Es. referto tavolo verificato" value={reason} /></label>
            <div className={styles.correctionActions}><button disabled={blocked} onClick={() => directorCorrection("director_score_correction")} type="button">Correggi score</button><button disabled={blocked} onClick={() => directorCorrection("director_foul_correction")} type="button">Correggi falli</button><button disabled={blocked} onClick={() => directorCorrection("director_state_correction")} type="button">Correggi stato</button></div>
          </div>
        </details>
      ) : null}

      <section className={styles.auditPanel} aria-labelledby="audit-title">
        <div><span>AUDIT / APPEND ONLY</span><h2 id="audit-title">Court tape.</h2></div>
        {audits.length ? <ol>{audits.map((event) => {
          const scoreChanged = event.before && event.after && (event.before.homeScore !== event.after.homeScore || event.before.awayScore !== event.after.awayScore);
          const foulsChanged = event.before && event.after && (event.before.homeFouls !== event.after.homeFouls || event.before.awayFouls !== event.after.awayFouls);
          const statusChanged = event.before && event.after && event.before.status !== event.after.status;
          return <li key={event.id}>
            <b>R{event.revision}</b><strong>{auditLabels[event.action] ?? event.action}</strong><time>{eventTime(event.createdAt)}</time>
            <small>actor · {event.actorId.slice(0, 8)}{event.reversesEventId ? ` · undo ${event.reversesEventId.slice(0, 8)}` : ""}</small>
            {scoreChanged ? <p><b>Score</b> {event.before?.homeScore}–{event.before?.awayScore} → {event.after?.homeScore}–{event.after?.awayScore}</p> : null}
            {foulsChanged ? <p><b>Falli</b> {event.before?.homeFouls}–{event.before?.awayFouls} → {event.after?.homeFouls}–{event.after?.awayFouls}</p> : null}
            {statusChanged ? <p><b>Stato</b> {event.before?.status} → {event.after?.status}</p> : null}
            {event.reason ? <p><b>Nota</b> {event.reason}</p> : null}
          </li>;
        })}</ol> : <p className={styles.auditEmpty}>Nessuna azione ancora registrata per questo match.</p>}
      </section>
    </section>
  );
}
