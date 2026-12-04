export type Atmosfera = 'nic' | 'snih' | 'vanice' | 'dest' | 'bourka' | 'jiskry' | 'mlha' | 'magie' | 'popel';
export type Nadech = 'nic' | 'krev' | 'mraz' | 'jed' | 'zlato' | 'noc';
export type StylTextu = 'kapitola' | 'misto' | 'rec';

export interface Stav {
  scena: number | null;
  prizpusobeni: 'cely' | 'vyplnit';
  kenBurns: boolean;
  prezentace: { zapnuto: boolean; interval: number };
  atmosfera: Atmosfera;
  intenzita: number;
  tma: number;
  nadech: Nadech;
  text: { titulek: string; podtitulek: string; styl: StylTextu; viditelny: boolean };
  hudba: { zdroj: string; prehravat: boolean; hlasitost: number; nahodne: boolean };
  hlasitostEfektu: number;
  info: { skladba?: string; tvAktivni?: string };
}

export const vychoziStav: Stav = {
  scena: null,
  prizpusobeni: 'cely',
  kenBurns: true,
  prezentace: { zapnuto: false, interval: 20 },
  atmosfera: 'nic',
  intenzita: 1,
  tma: 0,
  nadech: 'nic',
  text: { titulek: '', podtitulek: '', styl: 'kapitola', viditelny: false },
  hudba: { zdroj: '', prehravat: false, hlasitost: 60, nahodne: false },
  hlasitostEfektu: 80,
  info: {},
};

export function sloucitStav(s: Partial<Stav> | null | undefined): Stav {
  const z = s ?? {};
  return {
    ...vychoziStav,
    ...z,
    prezentace: { ...vychoziStav.prezentace, ...(z.prezentace ?? {}) },
    text: { ...vychoziStav.text, ...(z.text ?? {}) },
    hudba: { ...vychoziStav.hudba, ...(z.hudba ?? {}) },
    info: { ...(z.info ?? {}) },
  };
}

export interface Scena {
  id: number;
  url: string;
  nazev: string;
  poradi: number;
  sirka: number | null;
  vyska: number | null;
}

export interface Zvuk {
  id: number;
  url: string;
  nazev: string;
}

export interface StulPrehled {
  id: string;
  nazev: string;
  vytvoreno: string;
  pocetScen: number;
}

export interface Stul {
  id: string;
  nazev: string;
  verze: number;
  stav: Stav;
  sceny: Scena[];
  zvuky: Zvuk[];
}

export type SynthZvuk = 'hrom' | 'vybuch' | 'mec' | 'kouzlo' | 'leceni' | 'srdce' | 'gong' | 'vitr' | 'buben' | 'zvon';

export type Udalost =
  | { typ: 'blesk' }
  | { typ: 'otres' }
  | { typ: 'zasah' }
  | { typ: 'vybuch' }
  | { typ: 'kouzlo' }
  | { typ: 'leceni' }
  | { typ: 'zvuk'; synth?: SynthZvuk; zvukId?: number }
  | { typ: 'hudba'; prikaz: 'dalsi' | 'predchozi' | 'znovu' };

export interface UdalostZaznam {
  id: number;
  typ: Udalost['typ'];
  data: Record<string, unknown>;
}

export interface PollOdpoved {
  verze: number;
  stul?: Stul;
  udalosti: UdalostZaznam[];
  posledni: number;
}
