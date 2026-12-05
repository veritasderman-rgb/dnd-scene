/**
 * Pravidla boje na mřížce (D&D 2024): vzdálenosti v políčkách, pohyb na tahu, dosah, viditelnost a kryt.
 * Čisté funkce bez Reactu – používá bojová obrazovka, ovladač, mapa hráče i server (api/mapa.ts).
 */
import type { Mrizka, Stena, Token } from '../types';
import { blokujiciUsecky, type Usecka } from '../mapa/vyhled';
import { VYCHOZI_RYCHLOST } from './vzdalenost';
export * from './vzdalenost';

/* ---------------------------------------------------------------- viditelnost a kryt */

function protinaji(ax: number, ay: number, bx: number, by: number, u: Usecka): boolean {
  const d = (bx - ax) * (u.by - u.ay) - (by - ay) * (u.bx - u.ax);
  if (Math.abs(d) < 1e-9) return false;
  const t = ((u.ax - ax) * (u.by - u.ay) - (u.ay - ay) * (u.bx - u.ax)) / d;
  const s = ((u.ax - ax) * (by - ay) - (u.ay - ay) * (bx - ax)) / d;
  return t > 1e-3 && t < 1 - 1e-3 && s >= 0 && s <= 1;
}

export type Kryt = 'zadny' | 'polovicni' | 'triCtvrtiny' | 'uplny';
export const NAZVY_KRYTU: Record<Kryt, string> = {
  zadny: 'bez krytu',
  polovicni: 'poloviční kryt (+2 OČ)',
  triCtvrtiny: 'tříčtvrtinový kryt (+5 OČ)',
  uplny: 'mimo výhled',
};

/**
 * Viditelnost cíle z pozice útočníka přes zdi a zavřené dveře (ne přes tmu – světlo řeší dynamická mlha).
 * Zjednodušené pravidlo krytu: čáry ze středu útočníka do středu a 4 rohů cíle; podle počtu zablokovaných čar.
 */
export function viditelnostCile(utocnik: Token, cil: Token, steny: Stena[], m: Mrizka, sirka: number, vyska: number): { viditelny: boolean; kryt: Kryt } {
  const usecky = blokujiciUsecky(steny, sirka, vyska).slice(0, -4); // bez okrajů mapy
  const pul = (Math.max(1, cil.velikost) * Math.max(1, m.velikost)) / 2 - 1;
  const body: [number, number][] = [
    [cil.x, cil.y], [cil.x - pul, cil.y - pul], [cil.x + pul, cil.y - pul], [cil.x - pul, cil.y + pul], [cil.x + pul, cil.y + pul],
  ];
  let blokovano = 0;
  for (const [bx, by] of body) if (usecky.some((u) => protinaji(utocnik.x, utocnik.y, bx, by, u))) blokovano += 1;
  if (blokovano >= 5) return { viditelny: false, kryt: 'uplny' };
  if (blokovano >= 3) return { viditelny: true, kryt: 'triCtvrtiny' };
  if (blokovano >= 1) return { viditelny: true, kryt: 'polovicni' };
  return { viditelny: true, kryt: 'zadny' };
}

/** Rychlost žetonu: vlastní > nepřítel ze statbloku > hráčův bonus > 30 stop. */
export function rychlostZetonu(t: Token, z: { rychlostNepritele?: (nepritelId: number) => number | null; rychlostHrace?: (hracId: string) => number | null }): number {
  if (t.rychlost) return t.rychlost;
  if (t.nepritelId && z.rychlostNepritele) {
    const r = z.rychlostNepritele(t.nepritelId);
    if (r) return r;
  }
  if (t.hrac && z.rychlostHrace) {
    const r = z.rychlostHrace(t.hrac);
    if (r) return r;
  }
  return VYCHOZI_RYCHLOST;
}
