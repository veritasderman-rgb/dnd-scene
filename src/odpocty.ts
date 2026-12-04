import type { Iniciativa, Odpocet, PolozkaIniciativy, Stav } from './types';

/** Položky iniciativy seřazené podle hodnoty sestupně; stejné hodnoty drží pořadí přidání. */
export function seraditIniciativu(polozky: PolozkaIniciativy[]): PolozkaIniciativy[] {
  return polozky.map((p, i) => ({ p, i })).sort((a, b) => b.p.hodnota - a.p.hodnota || a.i - b.i).map((x) => x.p);
}

export interface VysledekTahu {
  iniciativa: Iniciativa;
  odpocty: Odpocet[];
  /** odpočty, které právě vypršely (k odebrání stavu z žetonu a oznámení PJ) */
  vyprsele: Odpocet[];
  /** začalo nové kolo */
  noveKolo: boolean;
}

/**
 * Posune iniciativu o tah dopředu (smer 1) nebo zpět (smer -1).
 * Při přechodu do nového kola sníží všechny odpočty o 1; ty, které dosáhnou 0, vrátí ve `vyprsele` a odebere je.
 * Volající pošle `{ iniciativa, odpocty }` přes api.zmenitStav a u vypršelých odpočtů se stavem odebere stav z žetonu na mapě.
 */
export function posunoutTah(stav: Pick<Stav, 'iniciativa' | 'odpocty'>, smer: 1 | -1 = 1): VysledekTahu {
  const ini = stav.iniciativa;
  const pocet = ini.polozky.length;
  if (!pocet) return { iniciativa: ini, odpocty: stav.odpocty, vyprsele: [], noveKolo: false };
  let naTahu = ini.naTahu + smer;
  let kolo = ini.kolo;
  let noveKolo = false;
  if (naTahu >= pocet) {
    naTahu = 0;
    kolo += 1;
    noveKolo = true;
  } else if (naTahu < 0) {
    naTahu = pocet - 1;
    kolo = Math.max(1, kolo - 1);
  }
  let odpocty = stav.odpocty;
  let vyprsele: Odpocet[] = [];
  if (noveKolo) {
    const snizene = stav.odpocty.map((o) => ({ ...o, zbyva: o.zbyva - 1 }));
    vyprsele = snizene.filter((o) => o.zbyva <= 0);
    odpocty = snizene.filter((o) => o.zbyva > 0);
  }
  return { iniciativa: { ...ini, naTahu, kolo }, odpocty, vyprsele, noveKolo };
}

export function novyOdpocet(nazev: string, kola: number, volby: Partial<Pick<Odpocet, 'tokenId' | 'stav' | 'verejny'>> = {}): Odpocet {
  return {
    id: crypto.randomUUID(),
    nazev,
    zbyva: Math.max(1, Math.round(kola)),
    tokenId: volby.tokenId ?? null,
    stav: volby.stav ?? null,
    verejny: volby.verejny ?? true,
  };
}
