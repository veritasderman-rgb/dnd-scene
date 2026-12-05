/**
 * Pomocné funkce bojového režimu na telefonu: kdo je na tahu, rychlost žetonu, zápis nového tahu.
 * Čisté funkce bez Reactu, ať je sdílí všechny části ovladače (a jde na nich stavět i jinde).
 */
import { seraditIniciativu } from '../odpocty';
import { novyTah, rychlostZetonu, rychlostZTextu } from '../boj/pravidla';
import type { Iniciativa, Mapa, PolozkaIniciativy, Stav, Stul, TahBoje, Token } from '../types';

/** Položka na tahu (index se ořízne do rozsahu, stejně jako na TV a u hráče). */
export function polozkaNaTahu(ini: Iniciativa): PolozkaIniciativy | null {
  const s = seraditIniciativu(ini.polozky);
  if (!ini.zapnuta || !s.length) return null;
  return s[Math.min(Math.max(0, Math.floor(ini.naTahu)), s.length - 1)] ?? null;
}

/** Žeton položky iniciativy na dané mapě (podle tokenId). */
export function tokenPolozky(p: PolozkaIniciativy | null, mapa: Mapa | null | undefined): Token | null {
  if (!p || !mapa) return null;
  return (p.tokenId && mapa.tokeny.find((t) => t.id === p.tokenId)) || null;
}

/**
 * Tah, který odpovídá iniciativě: když je na tahu pořád ta samá položka, zůstává stávající tah;
 * jinak (nová položka, začátek boje) vznikne nový tah ze žetonu, a když boj neběží, žádný.
 */
export function tahPodleIniciativy(stary: TahBoje | null, ini: Iniciativa, mapa: Mapa | null | undefined): TahBoje | null {
  const p = polozkaNaTahu(ini);
  if (!p) return null;
  if (stary && stary.polozkaId === p.id) return stary;
  return novyTah(p.id, tokenPolozky(p, mapa));
}

/** Doplní do změny stavu `boj.tah`, kdykoli se mění iniciativa (jen když by se tah lišil). */
export function sladitTah(stav: Stav, mapa: Mapa | null | undefined, zmena: Partial<Stav>): Partial<Stav> {
  if (!zmena.iniciativa || zmena.boj) return zmena;
  const stary = stav.boj.tah;
  const tah = tahPodleIniciativy(stary, zmena.iniciativa, mapa);
  if (tah === stary) return zmena;
  return { ...zmena, boj: { ...stav.boj, tah } };
}

/** Rychlost žetonu ve stopách: vlastní > statblok nepřítele > bonus hráče > 30. */
export function rychlostTokenu(t: Token, stul: Stul): number {
  return rychlostZetonu(t, {
    rychlostNepritele: (id) => rychlostZTextu(stul.nepratele.find((n) => n.id === id)?.staty?.rychlost),
    rychlostHrace: (id) => {
      const r = stul.hraci.find((h) => String(h.id) === id)?.bonusy?.rychlost;
      return typeof r === 'number' && r > 0 ? r : null;
    },
  });
}

export const poliText = (n: number) => (n === 1 ? '1 pole' : n >= 2 && n <= 4 ? `${n} pole` : `${n} polí`);
