import { useSyncExternalStore } from 'react';
import { nahodnyHod } from '../nahoda';

export type Vyhoda = 'normal' | 'vyhoda' | 'nevyhoda';

export interface Hod {
  id: number;
  cas: number;
  vzorec: string;
  /** hozené hodnoty, které se počítají do součtu */
  vysledky: number[];
  /** u výhody/nevýhody oba hozené d20 */
  oba?: number[];
  modifikator: number;
  soucet: number;
  popis: string;
  kdo: string;
  verejny: boolean;
}

export const KOSTKY = [4, 6, 8, 10, 12, 20, 100] as const;

export const hodKostkou = (strany: number) => nahodnyHod(strany);

export function vzorecText(pocet: number, strany: number, mod: number, vyhoda: Vyhoda) {
  const v = `${pocet}d${strany}${mod > 0 ? `+${mod}` : mod < 0 ? `${mod}` : ''}`;
  return vyhoda === 'vyhoda' ? `${v} (výhoda)` : vyhoda === 'nevyhoda' ? `${v} (nevýhoda)` : v;
}

export function spocitat(pocet: number, strany: number, mod: number, vyhoda: Vyhoda): Omit<Hod, 'id' | 'cas' | 'popis' | 'kdo' | 'verejny'> {
  if (strany === 20 && pocet === 1 && vyhoda !== 'normal') {
    const oba = [hodKostkou(20), hodKostkou(20)];
    const v = vyhoda === 'vyhoda' ? Math.max(...oba) : Math.min(...oba);
    return { vzorec: vzorecText(pocet, strany, mod, vyhoda), vysledky: [v], oba, modifikator: mod, soucet: v + mod };
  }
  const vysledky = Array.from({ length: pocet }, () => hodKostkou(strany));
  return { vzorec: vzorecText(pocet, strany, mod, 'normal'), vysledky, modifikator: mod, soucet: vysledky.reduce((a, b) => a + b, 0) + mod };
}

/* ---- malé sdílené úložiště historie hodů (panel v tabu Boj i plovoucí okno) ---- */
let historie: Hod[] = [];
let cislo = 0;
const posluchaci = new Set<() => void>();

export function pridatHod(h: Omit<Hod, 'id' | 'cas'>): Hod {
  const novy = { ...h, id: ++cislo, cas: Date.now() };
  historie = [novy, ...historie].slice(0, 20);
  posluchaci.forEach((f) => f());
  return novy;
}
export function vycistitHistorii() {
  historie = [];
  posluchaci.forEach((f) => f());
}
export function useHistorieHodu() {
  return useSyncExternalStore(
    (f) => {
      posluchaci.add(f);
      return () => posluchaci.delete(f);
    },
    () => historie,
  );
}

const KLIC_KDO = 'dnd-scene-kdo-hazi';
export function nacistKdo() {
  try {
    return localStorage.getItem(KLIC_KDO) || '';
  } catch {
    // localStorage může být nedostupný (soukromý režim), použije se výchozí hodnota
    return '';
  }
}
export function ulozitKdo(k: string) {
  try {
    localStorage.setItem(KLIC_KDO, k);
  } catch {
    /* localStorage může být plný nebo zakázaný, volba se jen nezapamatuje */
  }
}
