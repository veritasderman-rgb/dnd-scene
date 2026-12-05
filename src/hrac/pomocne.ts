import type { Iniciativa, Mapa, PolozkaIniciativy, Token } from '../types';
import { seraditIniciativu } from '../odpocty';

export interface Ja {
  id: number;
  stulId: string;
  jmeno: string;
  postava: string;
  barva: string;
  portret?: string | null;
  /** kulatý hráčský žeton (použije se jako portrét, když chybí vizitka) */
  zeton?: string | null;
  citat?: string;
  popis?: string;
  /** bonusy pro tajné hody a iniciativu (bonusy.iniciativa) */
  bonusy?: Record<string, number>;
  /** klíče kouzel ze SRD, která postava zná */
  kouzla?: string[];
}

export type Vyhoda = 'normal' | 'vyhoda' | 'nevyhoda';

export const KOSTKY = [4, 6, 8, 10, 12, 20, 100] as const;

export interface HodHrace {
  id: number;
  cas: number;
  vzorec: string;
  vysledky: number[];
  /** u výhody/nevýhody oba hozené d20 */
  oba?: number[];
  strany: number;
  modifikator: number;
  soucet: number;
  popis: string;
  /** poslán na TV */
  verejny: boolean;
  /** odeslání selhalo */
  chyba?: string;
}

export function hodKostkou(strany: number) {
  try {
    const a = new Uint32Array(1);
    crypto.getRandomValues(a);
    return (a[0] % strany) + 1;
  } catch {
    return Math.floor(Math.random() * strany) + 1;
  }
}

export function vzorecText(pocet: number, strany: number, mod: number, vyhoda: Vyhoda) {
  const v = `${pocet}d${strany}${mod > 0 ? `+${mod}` : mod < 0 ? `${mod}` : ''}`;
  return vyhoda === 'vyhoda' ? `${v} (výhoda)` : vyhoda === 'nevyhoda' ? `${v} (nevýhoda)` : v;
}

export function hodit(pocet: number, strany: number, mod: number, vyhoda: Vyhoda) {
  if (strany === 20 && pocet === 1 && vyhoda !== 'normal') {
    const oba = [hodKostkou(20), hodKostkou(20)];
    const v = vyhoda === 'vyhoda' ? Math.max(...oba) : Math.min(...oba);
    return { vzorec: vzorecText(1, 20, mod, vyhoda), vysledky: [v], oba, modifikator: mod, soucet: v + mod };
  }
  const vysledky = Array.from({ length: pocet }, () => hodKostkou(strany));
  return { vzorec: vzorecText(pocet, strany, mod, 'normal'), vysledky, oba: undefined, modifikator: mod, soucet: vysledky.reduce((a, b) => a + b, 0) + mod };
}

/** 1 kolo, 2–4 kola, 5+ kol */
export function kolText(n: number) {
  if (n === 1) return '1 kolo';
  if (n >= 2 && n <= 4) return `${n} kola`;
  return `${n} kol`;
}

/** 1 pole, 2–4 pole, 5+ polí */
export function poliText(n: number) {
  if (n === 0 || n >= 5) return `${n} polí`;
  return `${n} pole`;
}

export function normalizovat(s: string | null | undefined) {
  return (s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .toLowerCase();
}

export function mojeTokeny(mapa: Mapa | null | undefined, ja: Ja | null): Token[] {
  if (!mapa || !ja || !Array.isArray(mapa.tokeny)) return [];
  const id = String(ja.id);
  return mapa.tokeny.filter((t) => t && String(t.hrac ?? '') === id);
}

/** Položka iniciativy patří mně: přes žeton, nebo shodou jména postavy. */
export function jeMojePolozka(p: PolozkaIniciativy, ja: Ja | null, mojeIds: ReadonlySet<string>) {
  if (!ja) return false;
  if (p.tokenId && mojeIds.has(p.tokenId)) return true;
  const n = normalizovat(p.nazev);
  if (!n) return false;
  if (ja.postava && n === normalizovat(ja.postava)) return true;
  return false;
}

/** Seřazené položky a index položky na tahu (stejně jako TV: index se ořízne do rozsahu). */
export function stavIniciativy(ini: Iniciativa | null | undefined) {
  const serazene = seraditIniciativu(Array.isArray(ini?.polozky) ? ini!.polozky : []);
  const naTahu = serazene.length ? Math.min(Math.max(0, Math.floor(ini?.naTahu ?? 0)), serazene.length - 1) : -1;
  return { serazene, naTahu, aktualni: naTahu >= 0 ? serazene[naTahu] : null };
}

export function zpravaChyby(e: unknown) {
  if (e instanceof Error && e.message) return e.message;
  return 'Něco se nepovedlo';
}

export function ulozitLokalne(klic: string, hodnota: unknown) {
  try {
    localStorage.setItem(klic, JSON.stringify(hodnota));
  } catch {
    /* soukromý režim */
  }
}

export function nacistLokalne<T>(klic: string, vychozi: T): T {
  try {
    const v = localStorage.getItem(klic);
    return v == null ? vychozi : (JSON.parse(v) as T);
  } catch {
    return vychozi;
  }
}
