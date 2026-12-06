import { useEffect, useState } from 'react';

/**
 * Jediný zdroj pravdy o tom, zda je otevřená TV stránka (nebo okno „TV na kabelu“).
 * TV posílá tep `stav.info.tvAktivni` každých 8 s; připojená = tep se změnil (nebo je čerstvý) v posledních ~12 s.
 */
const VYPRSENI_MS = 12000;

let posledniTep: string | undefined;
let zmenaTepu = 0;

/** Čistá kontrola (použitelná i mimo React, např. při odesílání zvuku). */
export function tvPripojena(tvAktivni: string | undefined): boolean {
  if (!tvAktivni) return false;
  const ted = Date.now();
  if (tvAktivni !== posledniTep) {
    if (posledniTep !== undefined) zmenaTepu = ted;
    posledniTep = tvAktivni;
  }
  if (zmenaTepu && ted - zmenaTepu < VYPRSENI_MS) return true;
  const t = new Date(tvAktivni).getTime();
  return Number.isFinite(t) && Math.abs(ted - t) < VYPRSENI_MS;
}

/** Hook: přepočítává se každé 2 s, aby se odpojení TV ukázalo i bez další změny stavu. */
export function useTvPripojena(tvAktivni: string | undefined): boolean {
  const [, setTik] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTik((x) => x + 1), 2000);
    return () => clearInterval(t);
  }, []);
  return tvPripojena(tvAktivni);
}
