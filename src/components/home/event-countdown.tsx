"use client";

import { useEffect, useState } from "react";
import styles from "./event-countdown.module.css";

interface TimeLeft {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  isPast: boolean;
}

function calculateTimeLeft(target: string): TimeLeft {
  const difference = new Date(target).getTime() - Date.now();
  const safeDifference = Math.max(difference, 0);

  return {
    days: Math.floor(safeDifference / 86_400_000),
    hours: Math.floor((safeDifference / 3_600_000) % 24),
    minutes: Math.floor((safeDifference / 60_000) % 60),
    seconds: Math.floor((safeDifference / 1_000) % 60),
    isPast: difference <= 0,
  };
}

export function EventCountdown({ target }: { target: string }) {
  const [timeLeft, setTimeLeft] = useState<TimeLeft | null>(null);

  useEffect(() => {
    const update = () => setTimeLeft(calculateTimeLeft(target));
    const kickoff = window.setTimeout(update, 0);
    const interval = window.setInterval(update, 1_000);

    return () => {
      window.clearTimeout(kickoff);
      window.clearInterval(interval);
    };
  }, [target]);

  const values = timeLeft
    ? [timeLeft.days, timeLeft.hours, timeLeft.minutes, timeLeft.seconds]
    : [null, null, null, null];
  const labels = ["giorni", "ore", "min", "sec"];

  return (
    <div className={styles.countdown} aria-label={timeLeft?.isPast ? "L'evento è iniziato" : "Conto alla rovescia per l'evento"}>
      <div className={styles.eyebrow}>
        <span className={styles.dot} />
        {timeLeft?.isPast ? "Event mode" : "Tip-off tra"}
      </div>
      <div className={styles.units} aria-live="off">
        {values.map((value, index) => (
          <div className={styles.unit} key={labels[index]}>
            <span className={styles.value}>{value === null ? "--" : String(value).padStart(2, "0")}</span>
            <span className={styles.label}>{labels[index]}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

