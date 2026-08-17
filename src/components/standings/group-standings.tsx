import { findTeam, type Standing, type Team } from "@/lib/domain/tournament";
import styles from "./group-standings.module.css";

interface GroupStandingsProps {
  groupName: string;
  rows: Standing[];
  teams: Team[];
}

export function GroupStandings({ groupName, rows, teams }: GroupStandingsProps) {
  if (rows.length === 0) {
    return (
      <div className={styles.empty} role="status">
        <span>00</span>
        <p><strong>Nessuna classifica.</strong> Comparirà dopo il primo risultato ufficiale.</p>
      </div>
    );
  }

  return (
    <div className={styles.wrap}>
      <div className={styles.labelRow}>
        <span>Standings / live</span>
        <strong>{groupName}</strong>
        <span>Aggiornamento auto</span>
      </div>
      <div className={styles.scroll}>
        <table>
          <caption className="sr-only">Classifica {groupName}</caption>
          <thead>
            <tr>
              <th className={styles.rankColumn} scope="col">#</th>
              <th className={styles.teamColumn} scope="col">Squadra</th>
              <th className={styles.statColumn} scope="col"><abbr title="Partite giocate">PG</abbr></th>
              <th className={styles.statColumn} scope="col"><abbr title="Vittorie">V</abbr></th>
              <th className={styles.statColumn} scope="col"><abbr title="Sconfitte">S</abbr></th>
              <th className={styles.statColumn} scope="col"><abbr title="Punti fatti">PF</abbr></th>
              <th className={styles.statColumn} scope="col"><abbr title="Punti subiti">PS</abbr></th>
              <th className={styles.differenceColumn} scope="col"><abbr title="Differenza punti">+/-</abbr></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const team = findTeam(teams, row.teamId);
              const difference = row.pointsFor - row.pointsAgainst;

              return (
                <tr key={row.teamId}>
                  <td className={styles.rank}>{String(row.rank).padStart(2, "0")}</td>
                  <th scope="row">
                    <span className={styles.teamMark} style={{ "--team-color": team.primaryColor } as React.CSSProperties}>{team.mark}</span>
                    <span><strong>{team.name}</strong><small>{team.city}</small></span>
                  </th>
                  <td>{row.played}</td>
                  <td>{row.wins}</td>
                  <td>{row.losses}</td>
                  <td>{row.pointsFor}</td>
                  <td>{row.pointsAgainst}</td>
                  <td className={difference > 0 ? styles.positive : undefined}>{difference > 0 ? `+${difference}` : difference}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className={styles.note}>Ordine: vittorie · scontro diretto · differenza punti · punti fatti · sorteggio ufficiale</p>
    </div>
  );
}
