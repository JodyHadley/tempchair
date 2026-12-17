"use client";

import { useEffect, useState } from "react";

/**
 * Counts down from `startSeconds` once per `token`.
 * The number is for visible text only. Do not put it in an aria-live region.
 * `token` must change each time a new countdown starts. Use 0 when idle.
 */
export function useCountdown(startSeconds: number | null, token: number) {
  const [remaining, setRemaining] = useState(0);
  const [seen, setSeen] = useState(0);
  let shown = remaining;

  if (token !== seen) {
    const next = startSeconds && startSeconds > 0 ? startSeconds : 0;
    setSeen(token);
    setRemaining(next);
    shown = next;
  }

  useEffect(() => {
    if (token === 0 || !startSeconds || startSeconds <= 0) return;
    const id = window.setInterval(() => {
      setRemaining((value) => (value <= 1 ? 0 : value - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [token, startSeconds]);

  return shown;
}
