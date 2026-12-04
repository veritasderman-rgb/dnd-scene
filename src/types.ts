export type Atmosfera = 'nic' | 'snih' | 'vanice' | 'dest' | 'bourka' | 'jiskry' | 'mlha' | 'magie' | 'popel';
export type Nadech = 'nic' | 'krev' | 'mraz' | 'jed' | 'zlato' | 'noc';
export type StylTextu = 'kapitola' | 'misto' | 'rec';

export interface Stav {
  /** Co televize ukazuje: scénu (obrázek / animovanou scénu z YouTube), nebo mapu se žetony a mlhou. */
  rezim: 'scena' | 'mapa';
  scena: number | null;
  mapa: number | null;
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
  rezim: 'scena',
  scena: null,
  mapa: null,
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
  /** 'obrazek' = nahraný obrázek; 'youtube' = animovaná scéna (video běží ztlumené ve smyčce), url = náhled. */
  typ: 'obrazek' | 'youtube';
  youtubeId: string | null;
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
  mapy: MapaPrehled[];
  zetony: Zeton[];
  /** Celá mapa, kterou má televize ukázat (stav.rezim === 'mapa' && stav.mapa), jinak null. */
  aktivniMapa: Mapa | null;
}

/* ------------------------------------------------------------------ mapy */

/** Podklad mapy. Souřadnice všeho na mapě (mřížka, mlha, žetony, pohled) jsou v pixelech podkladu. */
export interface Podklad {
  typ: 'obrazek' | 'youtube';
  /** obrázek mapy, u YouTube náhled */
  url: string;
  youtubeId?: string | null;
  sirka: number;
  vyska: number;
}

export interface Mrizka {
  zapnuta: boolean;
  /** velikost políčka v pixelech podkladu */
  velikost: number;
  posunX: number;
  posunY: number;
  barva: string;
  /** neprůhlednost čar 0–1 */
  sila: number;
  /** kolik stop má jedno políčko (pro měření) */
  stopy: number;
}

export const vychoziMrizka: Mrizka = { zapnuta: true, velikost: 70, posunX: 0, posunY: 0, barva: '#000000', sila: 0.35, stopy: 5 };

export interface MlhaTah {
  typ: 'odkryt' | 'zakryt';
  tvar: 'obdelnik' | 'stetec' | 'mnohouhelnik';
  /** ploché pole souřadnic [x1, y1, x2, y2, …]; obdélník = dva rohy; štětec = body tahu */
  body: number[];
  /** poloměr štětce v pixelech podkladu */
  polomer?: number;
}

export interface Mlha {
  zapnuta: boolean;
  tahy: MlhaTah[];
}

export type KategorieZetonu = 'hrac' | 'nepritel' | 'npc' | 'objekt';

export interface Token {
  id: string;
  nazev: string;
  /** URL obrázku žetonu (nahraný, z knihovny, nebo ikona /zetony/….svg) */
  obrazek: string | null;
  barva: string;
  kategorie: KategorieZetonu;
  /** střed žetonu v pixelech podkladu */
  x: number;
  y: number;
  /** velikost v políčkách (1 = Medium, 2 = Large, 3 = Huge, 4 = Gargantuan, 0.5 = Tiny) */
  velikost: number;
  skryty: boolean;
  mrtvy: boolean;
  hp: number | null;
  hpMax: number | null;
  /** hráči vidí HP lištu? */
  hpVerejne: boolean;
}

/** Výřez mapy pro televizi v pixelech podkladu; null = celá mapa. */
export interface Pohled {
  x: number;
  y: number;
  sirka: number;
  vyska: number;
}

export interface MapaPrehled {
  id: number;
  nazev: string;
  podklad: Podklad;
}

export interface Mapa extends MapaPrehled {
  mrizka: Mrizka;
  mlha: Mlha;
  tokeny: Token[];
  pohled: Pohled | null;
  verze: number;
}

/** Žeton uložený u dobrodružství (paleta, ze které se přetahuje na mapu). */
export interface Zeton {
  id: number;
  nazev: string;
  url: string;
  kategorie: KategorieZetonu;
}

export type DruhKnihovny = 'mapa' | 'zeton' | 'animovana';

export interface PolozkaKnihovny {
  id: number;
  druh: DruhKnihovny;
  nazev: string;
  url: string;
  nahled: string | null;
  zdroj: string | null;
  autor: string | null;
  licence: string | null;
  stitky: string[];
  mrizka: number | null;
  data: Record<string, unknown>;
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
