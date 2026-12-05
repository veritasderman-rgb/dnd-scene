import { api } from '../api';
import { prepnoutStav } from '../mapa/stavy';
import type { Mapa, Odpocet, Token } from '../types';

/** Z žetonů odebere stavy navázané na vypršelé odpočty. Vrátí nové pole, nebo null, když se nic nemění. */
export function odebratStavyVyprselych(tokeny: Token[], vyprsele: Odpocet[]): Token[] | null {
  let zmena = false;
  let out = tokeny;
  for (const o of vyprsele) {
    const klic = o.stav;
    if (!o.tokenId || !klic) continue;
    out = out.map((t) => {
      if (t.id !== o.tokenId || !(t.stavy ?? []).includes(klic)) return t;
      zmena = true;
      return prepnoutStav(t, klic, false);
    });
  }
  return zmena ? out : null;
}

/** Přidá stav na žeton (pro odpočet s navázaným stavem). Vrátí null, když tam už je. */
export function pridatStavNaZeton(tokeny: Token[], tokenId: string, klic: string): Token[] | null {
  let zmena = false;
  const out = tokeny.map((t) => {
    if (t.id !== tokenId || (t.stavy ?? []).includes(klic)) return t;
    zmena = true;
    return prepnoutStav(t, klic, true);
  });
  return zmena ? out : null;
}

export interface KontextVyprselych {
  info: (text: string) => void;
  chyba: (text: string, e?: unknown) => void;
  /** id mapy na TV (stav.mapa); odpočty se vážou na žetony této mapy */
  mapaId: number | null;
  /** už načtená aktuální data mapy s tímto id (aktivní mapa stolu, nebo mapa otevřená v editoru) */
  mapa?: Mapa | null;
  /** editor: zapíše žetony přes vlastní ukládač (pak se nevolá api.zmenitMapu) */
  zapsat?: (tokeny: Token[]) => void;
}

/**
 * Společné zpracování vypršených odpočtů (ovladač i mapový editor): hláška „Vypršelo: …“ a odebrání
 * navázaného stavu z žetonu na mapě (celé pole tokeny).
 */
export async function zpracovatVyprsele(vyprsele: Odpocet[], k: KontextVyprselych): Promise<void> {
  if (!vyprsele.length) return;
  for (const o of vyprsele) k.info(`Vypršelo: ${o.nazev}`);
  const cil = vyprsele.filter((o) => o.tokenId && o.stav);
  if (!cil.length || k.mapaId == null) return;
  try {
    const mapa = k.mapa && k.mapa.id === k.mapaId ? k.mapa : await api.mapa(k.mapaId);
    const tokeny = odebratStavyVyprselych(mapa.tokeny, cil);
    if (!tokeny) return;
    if (k.zapsat && k.mapa && k.mapa.id === k.mapaId) k.zapsat(tokeny);
    else await api.zmenitMapu(k.mapaId, { tokeny });
  } catch (e) {
    k.chyba('Nepodařilo se odebrat stav z žetonu', e);
  }
}

export function kolaText(n: number) {
  if (n === 1) return '1 kolo';
  if (n >= 2 && n <= 4) return `${n} kola`;
  return `${n} kol`;
}
