"use client";

import { useEffect, useState } from "react";
import type { Match } from "@/lib/domain/tournament";
import { formatGameClock } from "@/lib/domain/tournament";
import { deriveVisibleClockSeconds } from "@/lib/domain/rules";

interface MatchClockProps {
  match: Pick<Match, "status" | "timing">;
  className?: string;
}

export function MatchClock({ match, className }: MatchClockProps) {
  const [seconds, setSeconds] = useState(match.timing.remainingSeconds);

  useEffect(() => {
    const update = () => setSeconds(deriveVisibleClockSeconds(match) ?? 0);
    update();

    if (match.status !== "live") return;
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [match]);

  if (match.status === "overtime") return <span className={className}>OT · +2</span>;
  if (match.status === "finished") return <span className={className}>FINAL</span>;
  if (match.status === "cancelled") return <span className={className}>STOP</span>;

  return <time className={className}>{formatGameClock(seconds)}</time>;
}
