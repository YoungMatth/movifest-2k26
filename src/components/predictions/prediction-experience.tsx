"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { ArrowRightIcon, ArrowUpRightIcon, BallIcon } from "@/components/ui/icons";
import type { Group, Match, Team } from "@/lib/domain/tournament";
import { findTeam, formatMatchTime, getParticipant } from "@/lib/domain/tournament";
import type { PlayerPredictionFeed, PredictionPublicFeed } from "@/lib/predictions/types";
import { isPlayerPredictionFeed } from "@/lib/predictions/types";
import { createPublicSupabaseBrowserClient, subscribeToTournamentMatchState } from "@/lib/supabase/realtime";
import styles from "./prediction-experience.module.css";

type ConnectionState = "connected" | "reconnecting" | "offline" | "static";

interface PredictionExperienceProps {
  initialFeed: PredictionPublicFeed | PlayerPredictionFeed;
  matches: Match[];
  teams: Team[];
  groups: Group[];
  tournamentId: string;
  demoAccessCode?: string;
  realtimeEnabled: boolean;
}

interface ApiError { error?: string; code?: string }

function matchContext(match: Match, groups: Group[]): string {
  return groups.find((group) => group.id === match.groupId)?.name ?? match.roundLabel;
}

function statusLabel(status: string): string {
  return ({ open: "OPEN", locked: "PICK LOCKED", correct: "CORRECT", wrong: "WRONG", cancelled: "CANCELLED" } as Record<string, string>)[status] ?? status;
}

function teamForPick(match: Match, teams: Team[], selectedTeamId: string) {
  const homeId = getParticipant(match, "home").teamId;
  const awayId = getParticipant(match, "away").teamId;
  const selected = findTeam(teams, selectedTeamId);
  const opponent = findTeam(teams, selectedTeamId === homeId ? awayId : homeId);
  return { selected, opponent };
}

function AccessPanel({ busy, demoAccessCode, error, onClaim }: {
  busy: boolean;
  demoAccessCode?: string;
  error?: string;
  onClaim: (code: string) => Promise<void>;
}) {
  const [code, setCode] = useState("");
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void onClaim(code);
  };
  return (
    <section className={styles.accessPanel} id="player-access" aria-labelledby="access-title">
      <div className={styles.accessNumber} aria-hidden="true">07</div>
      <div className={styles.accessCopy}>
        <span>PLAYER ACCESS / ONE TIME</span>
        <h2 id="access-title">Hai la crew.<br /><em>Ora fai il pick.</em></h2>
        <p>Inserisci il codice consegnato al check-in. Ti riconosciamo senza email e resti collegato su questo dispositivo.</p>
      </div>
      <form className={styles.accessForm} onSubmit={submit}>
        <label htmlFor="player-code">MOVIFEST player code</label>
        <div className={styles.codeControl}>
          <input
            id="player-code"
            value={code}
            onChange={(event) => setCode(event.target.value.toUpperCase())}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            inputMode="text"
            maxLength={40}
            placeholder="M26-••••-••••-••••"
            aria-describedby={error ? "access-error" : demoAccessCode ? "demo-code" : undefined}
          />
          <button disabled={busy || code.trim().length === 0} type="submit">
            {busy ? "Verifica…" : "Entra"}<ArrowRightIcon />
          </button>
        </div>
        {error ? <p className={styles.formError} id="access-error" role="alert">{error}</p> : null}
        {demoAccessCode ? <p className={styles.demoHint} id="demo-code">Demo locale: <button type="button" onClick={() => setCode(demoAccessCode)}>{demoAccessCode}</button></p> : null}
        <small>Il codice non viene salvato nel browser dopo la verifica.</small>
      </form>
    </section>
  );
}

function MatchPickCard({
  availability,
  busy,
  groups,
  match,
  onPick,
  pick,
  playerActive,
  teams,
}: {
  availability: "open" | "locked" | "cancelled";
  busy: boolean;
  groups: Group[];
  match: Match;
  onPick: (matchId: string, teamId: string, teamName: string) => Promise<void>;
  pick?: PlayerPredictionFeed["picks"][number];
  playerActive: boolean;
  teams: Team[];
}) {
  const home = findTeam(teams, getParticipant(match, "home").teamId);
  const away = findTeam(teams, getParticipant(match, "away").teamId);
  const effectiveStatus = pick?.status ?? availability;
  const selected = pick?.selectedTeamId;
  const open = availability === "open";
  return (
    <article className={styles.pickCard} data-status={effectiveStatus}>
      <header className={styles.pickMeta}>
        <span>{matchContext(match, groups)} / {formatMatchTime(match.scheduledAt)}</span>
        <strong data-status={effectiveStatus}>{statusLabel(effectiveStatus)}</strong>
      </header>
      <div className={styles.versus} aria-label={`${home.name} contro ${away.name}`}>
        {[home, away].map((team) => {
          const isSelected = selected === team.id;
          const choice = (
            <>
              <span className={styles.teamMark} style={{ "--pick-team": team.primaryColor } as React.CSSProperties}>{team.mark}</span>
              <span
                className={styles.teamName}
                data-long={team.name.length > 14 || undefined}
                data-xlong={team.name.length > 24 || undefined}
              >{team.name}</span>
              <small>{isSelected ? "YOUR PICK ✓" : open ? "CHOOSE" : team.shortName}</small>
            </>
          );
          return playerActive && open ? (
            <button
              className={styles.teamChoice}
              data-selected={isSelected || undefined}
              disabled={busy}
              key={team.id}
              onClick={() => void onPick(match.id, team.id, team.name)}
              type="button"
              aria-pressed={isSelected}
              aria-label={`Scegli ${team.name} per ${home.name} contro ${away.name}`}
            >{choice}</button>
          ) : (
            <div className={styles.teamChoice} data-selected={isSelected || undefined} key={team.id}>{choice}</div>
          );
        })}
        <i className={styles.vsBadge} aria-hidden="true">VS</i>
      </div>
      <footer className={styles.pickFoot}>
        {availability === "cancelled" ? <p>Pronostico annullato. Non conta in classifica.</p>
          : open && !playerActive ? <a href="#player-access">Inserisci il player code per scegliere <ArrowRightIcon /></a>
            : open && selected ? <p>Pick salvato. Puoi cambiarlo finché il match non parte.</p>
              : open ? <p>Un tap. Una scelta. Nessuna quota: è un gioco gratuito.</p>
                : selected ? <p>La tua scelta è bloccata dal via ufficiale.</p>
                  : <p>Il match è già iniziato: finestra chiusa.</p>}
        <Link href={`/matches/${match.id}`} aria-label={`Apri il match ${home.name} contro ${away.name}`}><ArrowUpRightIcon /></Link>
      </footer>
    </article>
  );
}

function PlayerHistory({ feed, matches, teams }: { feed: PlayerPredictionFeed; matches: Match[]; teams: Team[] }) {
  return (
    <section className={styles.historySection} id="my-picks" aria-labelledby="history-title">
      <div className={styles.sectionHeader}>
        <span>02 / PLAYER LOG</span>
        <h2 id="history-title">My picks.</h2>
        <p>Scelte aperte, verdetti e serie corrente. I risultati arrivano solo dal finale ufficiale.</p>
      </div>
      <div className={styles.statTape} aria-label="Statistiche personali Pick'em">
        <div><span>Correct</span><strong>{feed.stats.correct}</strong></div>
        <div><span>Total</span><strong>{feed.stats.total}</strong></div>
        <div><span>Score</span><strong>{feed.stats.score}</strong></div>
        <div><span>Streak</span><strong>{feed.stats.currentStreak}</strong></div>
      </div>
      {feed.picks.length === 0 ? (
        <div className={styles.emptyState}><BallIcon /><strong>Ancora zero pick.</strong><p>Scegli una crew nel prossimo match aperto: la tua run parte da lì.</p><a href="#open-picks">Vai agli open picks</a></div>
      ) : (
        <ol className={styles.historyList}>
          {feed.picks.map((pick, index) => {
            const match = matches.find((candidate) => candidate.id === pick.matchId);
            if (!match) return null;
            const { selected, opponent } = teamForPick(match, teams, pick.selectedTeamId);
            return (
              <li data-status={pick.status} key={pick.matchId}>
                <span>{String(index + 1).padStart(2, "0")}</span>
                <div><small>YOUR PICK</small><strong>{selected.name}</strong><p>vs {opponent.name}</p></div>
                <b>{statusLabel(pick.status)}</b>
                <em>{pick.points > 0 ? `+${pick.points}` : "—"}</em>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

function Leaderboard({ feed }: { feed: PredictionPublicFeed | PlayerPredictionFeed }) {
  return (
    <section className={styles.leaderboardSection} id="leaderboard" aria-labelledby="leaderboard-title">
      <div className={styles.leaderIntro}>
        <span>03 / GLOBAL TABLE</span>
        <h2 id="leaderboard-title">Read the game.<br /><em>Lead the street.</em></h2>
        <p>{feed.settings.prizeCopy}</p>
      </div>
      {feed.leaderboard.length === 0 ? (
        <div className={styles.emptyBoard}><strong>Classifica in attesa.</strong><p>Il primo pick valido accenderà la board.</p></div>
      ) : (
        <div className={styles.tableWrap}>
          <table>
            <thead><tr><th>RK</th><th>Player / crew</th><th>PTS</th><th>COR</th><th>PICKS</th><th>STK</th></tr></thead>
            <tbody>
              {feed.leaderboard.map((row) => (
                <tr data-current={row.isCurrentPlayer || undefined} key={`${row.rank}-${row.displayName}`}>
                  <td>{String(row.rank).padStart(2, "0")}</td>
                  <th scope="row"><strong>{row.displayName}</strong><small>{row.teamName}</small></th>
                  <td><b>{row.score}</b></td><td>{row.correctPredictions}</td><td>{row.totalPredictions}</td><td>{row.currentStreak || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className={styles.tieRule}>Tie rule / points → correct → participation → player name → stable event ID.</p>
    </section>
  );
}

export function PredictionExperience({ initialFeed, matches, teams, groups, tournamentId, demoAccessCode, realtimeEnabled }: PredictionExperienceProps) {
  const [feed, setFeed] = useState(initialFeed);
  const [busyKey, setBusyKey] = useState<string>();
  const [accessError, setAccessError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [connection, setConnection] = useState<ConnectionState>(
    realtimeEnabled ? "reconnecting" : "static",
  );
  const playerFeed = isPlayerPredictionFeed(feed) ? feed : undefined;

  const predictionMatches = useMemo(() => feed.matches
    .map((state) => ({ state, match: matches.find((match) => match.id === state.matchId) }))
    .filter((entry): entry is { state: typeof entry.state; match: Match } => Boolean(entry.match))
    .sort((first, second) => {
      const openOrder = Number(second.state.availability === "open") - Number(first.state.availability === "open");
      return openOrder || new Date(first.match.scheduledAt).getTime() - new Date(second.match.scheduledAt).getTime();
    }), [feed.matches, matches]);
  const openCount = predictionMatches.filter(({ state }) => state.availability === "open").length;

  const refresh = useCallback(async () => {
    try {
      const response = await fetch("/api/predictions/feed", { cache: "no-store" });
      const payload = await response.json() as { feed?: PredictionPublicFeed | PlayerPredictionFeed; sessionExpired?: boolean } & ApiError;
      if (!response.ok || !payload.feed) throw new Error(payload.error ?? "Feed unavailable");
      setFeed(payload.feed);
      if (payload.sessionExpired) setNotice("Sessione scaduta. Inserisci di nuovo il player code.");
      setConnection("connected");
    } catch {
      setConnection(navigator.onLine ? "reconnecting" : "offline");
    }
  }, []);

  useEffect(() => {
    if (!realtimeEnabled) return;
    const online = () => { setConnection("reconnecting"); void refresh(); };
    const offline = () => setConnection("offline");
    const visible = () => { if (document.visibilityState === "visible") void refresh(); };
    window.addEventListener("online", online);
    window.addEventListener("offline", offline);
    document.addEventListener("visibilitychange", visible);
    const subscription = subscribeToTournamentMatchState({
      client: createPublicSupabaseBrowserClient(),
      tournamentId,
      onChange: () => void refresh(),
      onStatus: (status) => {
        if (status === "SUBSCRIBED") { setConnection("connected"); void refresh(); }
        if (["CHANNEL_ERROR", "TIMED_OUT", "CLOSED"].includes(status)) setConnection("reconnecting");
      },
    });
    return () => {
      window.removeEventListener("online", online);
      window.removeEventListener("offline", offline);
      document.removeEventListener("visibilitychange", visible);
      void subscription.unsubscribe();
    };
  }, [realtimeEnabled, refresh, tournamentId]);

  async function claim(code: string) {
    setBusyKey("claim"); setAccessError(undefined); setNotice(undefined);
    try {
      const response = await fetch("/api/predictions/access", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code }) });
      const payload = await response.json() as ApiError;
      if (!response.ok) throw new Error(payload.error ?? "Codice non valido.");
      await refresh();
      setNotice("Player riconosciuto. La board è tua.");
    } catch (error) {
      setAccessError(error instanceof Error ? error.message : "Accesso non disponibile.");
    } finally { setBusyKey(undefined); }
  }

  async function submitPick(matchId: string, teamId: string, teamName: string) {
    setBusyKey(matchId); setNotice(undefined);
    try {
      const response = await fetch("/api/predictions/picks", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ matchId, teamId }) });
      const payload = await response.json() as ApiError;
      if (!response.ok) throw new Error(payload.error ?? "Pick non salvato.");
      await refresh();
      setNotice(`YOUR PICK · ${teamName}. Salvato e aperto fino al via.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Pick non salvato.");
      await refresh();
    } finally { setBusyKey(undefined); }
  }

  async function signOut() {
    setBusyKey("logout");
    await fetch("/api/predictions/session", { method: "DELETE" });
    await refresh();
    setNotice("Player identity rimossa da questo dispositivo.");
    setBusyKey(undefined);
  }

  return (
    <main className={styles.page} id="main-content">
      <section className={styles.hero} aria-labelledby="prediction-title">
        <div className={styles.heroRule}><span>FREE GAME / NO WAGERS</span><span>03.09.26</span><span>+1 CORRECT</span></div>
        <div className={styles.heroCopy}>
          <span className={styles.kicker}>PREDICTIONS / PICK’EM</span>
          <h1 id="prediction-title">Who takes<br />the <em>next game?</em></h1>
          <p>Leggi il playground. Scegli la crew. Scala la classifica giocatore dopo giocatore.</p>
        </div>
        <div className={styles.heroScore} aria-label={`${openCount} pronostici aperti`}><span>OPEN NOW</span><strong>{String(openCount).padStart(2, "0")}</strong><small>picks waiting</small></div>
        <div className={styles.heroBall} aria-hidden="true"><BallIcon /><span>×</span></div>
      </section>

      <nav className={styles.localNav} aria-label="Sezioni Pick'em">
        <a href="#open-picks"><span>01</span>Open picks</a>
        <a href="#my-picks"><span>02</span>My picks</a>
        <a href="#leaderboard"><span>03</span>Leaderboard</a>
        <div data-state={connection}><i />{connection === "offline" ? "Offline · last data" : connection === "reconnecting" ? "Reconnecting" : connection === "connected" ? "Live sync" : "Demo data"}</div>
      </nav>

      {playerFeed ? (
        <section className={styles.playerStrip} aria-label="Player identity">
          <div><span>WELCOME,</span><strong>{playerFeed.player.displayName}</strong><small>{playerFeed.player.teamName}</small></div>
          <div><span>CURRENT SCORE</span><b>{playerFeed.stats.score}</b><small>PTS</small></div>
          <button disabled={busyKey === "logout"} onClick={() => void signOut()} type="button">Non sei tu? <span>Reset</span></button>
        </section>
      ) : <AccessPanel busy={busyKey === "claim"} demoAccessCode={demoAccessCode} error={accessError} onClaim={claim} />}

      <p className={styles.notice} aria-live="polite">{notice ?? " "}</p>

      <section className={styles.openSection} id="open-picks" aria-labelledby="open-title">
        <div className={styles.sectionHeader}>
          <span>01 / MATCH BOARD</span><h2 id="open-title">Open picks.</h2>
          <p>Prima gli incontri ancora scegliibili. Il via ufficiale chiude la finestra, non l’orologio del tuo telefono.</p>
        </div>
        {predictionMatches.length === 0 ? (
          <div className={styles.emptyState}><BallIcon /><strong>Nessun match disponibile.</strong><p>La board si riaccende quando il Director abilita il prossimo incontro.</p><Link href="/matches">Apri il programma</Link></div>
        ) : (
          <div className={styles.matchBoard}>
            {predictionMatches.map(({ state, match }) => (
              <MatchPickCard
                availability={state.availability}
                busy={busyKey === match.id}
                groups={groups}
                key={match.id}
                match={match}
                onPick={submitPick}
                pick={playerFeed?.picks.find((pick) => pick.matchId === match.id)}
                playerActive={Boolean(playerFeed)}
                teams={teams}
              />
            ))}
          </div>
        )}
      </section>

      {playerFeed ? <PlayerHistory feed={playerFeed} matches={matches} teams={teams} /> : (
        <section className={styles.guestHistory} id="my-picks"><span>02 / YOUR RUN</span><h2>My picks start<br />with one code.</h2><p>Entra come giocatore per vedere scelte, risultati e serie personale.</p><a href="#player-access">Player access <ArrowRightIcon /></a></section>
      )}
      <Leaderboard feed={feed} />
    </main>
  );
}
