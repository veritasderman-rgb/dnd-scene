/**
 * Stavy žetonů (podmínky). Uložené jsou v Token.stavy jako klíče ze STAVY_ZETONU; navíc:
 *  - „Zraněný“ / „Vážně zraněný“ se dopočítají z HP automaticky (neukládají se),
 *  - ruční vypnutí automatického stavu se uloží jako „-klic“ (např. „-zraneny“) – ostatní části aplikace
 *    neznámé klíče ignorují.
 */
import { STAVY_ZETONU } from '../types';
import type { Iniciativa, PolozkaIniciativy, Token } from '../types';

export type DefiniceStavu = (typeof STAVY_ZETONU)[number];

export const MAPA_STAVU = new Map<string, DefiniceStavu>(STAVY_ZETONU.map((s) => [s.klic, s]));
const PORADI = new Map(STAVY_ZETONU.map((s, i) => [s.klic, i]));
const AUTO = ['zraneny', 'vazneZraneny'];

/** Automatický stav podle HP (bez ohledu na ruční nastavení). */
export function stavPodleHp(t: Pick<Token, 'hp' | 'hpMax' | 'mrtvy'>): 'zraneny' | 'vazneZraneny' | null {
  if (t.mrtvy || t.hp == null || t.hpMax == null || t.hpMax <= 0) return null;
  const p = t.hp / t.hpMax;
  if (p <= 0.25) return 'vazneZraneny';
  if (p <= 0.5) return 'zraneny';
  return null;
}

/** Automatický stav, pokud ho PJ ručně nepřebil. */
export function autoStav(t: Token): string | null {
  const s = t.stavy ?? [];
  if (s.includes('zraneny') || s.includes('vazneZraneny')) return null;
  const a = stavPodleHp(t);
  if (!a || s.includes(`-${a}`)) return null;
  return a;
}

export interface EfektivniStav {
  def: DefiniceStavu;
  auto: boolean;
}

/** Stavy k vykreslení (ruční + automatický), seřazené podle STAVY_ZETONU. */
export function efektivniStavy(t: Token): EfektivniStav[] {
  const out: EfektivniStav[] = [];
  for (const k of t.stavy ?? []) {
    const def = MAPA_STAVU.get(k);
    if (def) out.push({ def, auto: false });
  }
  const a = autoStav(t);
  if (a && !out.some((x) => x.def.klic === a)) out.push({ def: MAPA_STAVU.get(a)!, auto: true });
  return out.sort((x, y) => (PORADI.get(x.def.klic) ?? 0) - (PORADI.get(y.def.klic) ?? 0));
}

/** Je stav na žetonu aktivní? ('rucni' | 'auto' | null) */
export function stavZetonu(t: Token, klic: string): 'rucni' | 'auto' | null {
  if ((t.stavy ?? []).includes(klic)) return 'rucni';
  if (autoStav(t) === klic) return 'auto';
  return null;
}

/** Přepne stav na žetonu (vypnutí automatického stavu uloží potlačení „-klic“). */
export function prepnoutStav(t: Token, klic: string, zapnout?: boolean): Token {
  const s = new Set(t.stavy ?? []);
  const ted = stavZetonu(t, klic);
  const cil = zapnout ?? !ted;
  if (cil) {
    if (ted) return t;
    s.delete(`-${klic}`);
    s.add(klic);
  } else {
    if (!ted) return t;
    s.delete(klic);
    if (AUTO.includes(klic) && stavPodleHp(t) === klic) s.add(`-${klic}`);
  }
  return { ...t, stavy: [...s] };
}

/** Po změně HP zahodí ruční potlačení automatických stavů (ať se zase ukazují). */
export function vycistitPotlaceni(t: Token): Token {
  if (!(t.stavy ?? []).some((k) => k.startsWith('-'))) return t;
  return { ...t, stavy: (t.stavy ?? []).filter((k) => !k.startsWith('-')) };
}

/* ------------------------------------------------------------------ iniciativa */

/** Položky iniciativy seřazené podle hodnoty (sestupně, stabilně). */
export function serazenaIniciativa(i: Iniciativa | null | undefined): PolozkaIniciativy[] {
  const p = Array.isArray(i?.polozky) ? i!.polozky : [];
  return p
    .map((x, idx) => ({ x, idx }))
    .sort((a, b) => b.x.hodnota - a.x.hodnota || a.idx - b.idx)
    .map((a) => a.x);
}

/** Položka, která je právě na tahu (nebo null). */
export function polozkaNaTahu(i: Iniciativa | null | undefined): PolozkaIniciativy | null {
  if (!i?.zapnuta) return null;
  const s = serazenaIniciativa(i);
  if (!s.length) return null;
  const n = ((Math.floor(i.naTahu) % s.length) + s.length) % s.length;
  return s[n] ?? null;
}

/** Id žetonu na tahu (nebo null). */
export function tokenNaTahu(i: Iniciativa | null | undefined): string | null {
  return polozkaNaTahu(i)?.tokenId ?? null;
}
