import { CENY_ZVLASTNICH, KATALOG, VELIKOSTI, ZAKLAD, mistNaPostavu, polozka } from './katalog.js';
import type { PolozkaKatalogu, Velikost } from './katalog.js';

/** Sídlo družiny. Celé se ukládá jako jeden dokument, mění se jen přes `provest`. */
export interface Sidlo {
  nazev: string;
  popis: string;
  /** false = ruina, o kterou se teprve bojuje */
  dobyto: boolean;
  /** úroveň družiny – kolik zvláštních místností na postavu a které */
  uroven: number;
  /** 'domaci' = zvláštní místnosti stojí peníze a dny; 'kniha' = zdarma a hned s úrovní */
  pravidla: 'domaci' | 'kniha';
  /** násobek dnů stavby (1, 0.5, 0.33) podle toho, kolik herního času mezi hrami uteče */
  tempo: number;
  povest: number;
  pokladna: number;
  pohyby: PohybPokladny[];
  mistnosti: Mistnost[];
  obyvatele: Obyvatel[];
}

export interface PohybPokladny {
  id: string;
  castka: number;
  popis: string;
  kdo: string;
  /** herní datum */
  datum: string;
  /** skutečný čas zápisu */
  kdy: string;
}

export interface Mistnost {
  id: string;
  klic: string;
  nazev: string;
  velikost: Velikost | null;
  stav: 'poskozeno' | 'stavba' | 'hotovo';
  /** id hráče, kterému místnost patří (dává jí příkazy) */
  majitel: number | null;
  /** pořadí herního dne, kdy stavba začala */
  zacatek: number | null;
  /** dny stavby bez úprav (tempo, úkol) */
  dnu: number;
  cena: number;
  ukol: string;
  ukolHotov: boolean;
  poznamka: string;
}

export interface Obyvatel {
  id: string;
  jmeno: string;
  role: string;
  /** id místnosti, o kterou se stará */
  mistnost: string | null;
  poznamka: string;
}

export type AkceSidla =
  | { co: 'upravit'; nazev?: string; popis?: string; uroven?: number; pravidla?: Sidlo['pravidla']; tempo?: number; povest?: number }
  | { co: 'dobyto'; hodnota: boolean }
  | { co: 'pohyb'; castka: number; popis: string; kdo: string }
  | { co: 'stavet'; klic: string; nazev?: string; velikost?: Velikost; majitel?: number | null; ukol?: string; cena?: number; dnu?: number }
  | { co: 'mistnost'; id: string; nazev?: string; majitel?: number | null; ukol?: string; poznamka?: string }
  | { co: 'ukol'; id: string; hotov: boolean }
  | { co: 'dokoncit'; id: string }
  | { co: 'poskodit'; id: string }
  | { co: 'opravit'; id: string; cena?: number; dnu?: number }
  | { co: 'zrusit'; id: string }
  | { co: 'obyvatel'; id?: string; jmeno: string; role?: string; mistnost?: string | null; poznamka?: string }
  | { co: 'obyvatelPryc'; id: string }
  /** označí dostavěné místnosti podle herního data (volá stránka po načtení) */
  | { co: 'srovnat' };

export interface OkolnostiSidla {
  /** pořadí herního dne */
  den: number;
  datum: string;
  kdy: string;
  noveId: () => string;
}

export type VysledekSidla = { ok: true; sidlo: Sidlo; zapisy: string[] } | { ok: false; chyba: string };

const MAX_POHYBU = 300;
const MAX_MISTNOSTI = 80;
const MAX_OBYVATEL = 80;
export const DNU_OPRAVY = 10;
export const TEMPA: { hodnota: number; nazev: string }[] = [
  { hodnota: 1, nazev: 'Podle knihy (celé dny)' },
  { hodnota: 0.5, nazev: 'Poloviční doba' },
  { hodnota: 0.33, nazev: 'Třetinová doba' },
];

const text = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max);
const cislo = (v: unknown, min: number, max: number, vychozi: number) => {
  const n = typeof v === 'number' ? v : Number.NaN;
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : vychozi;
};
/** zlaté na dvě desetinná místa (měďák = 0,01 zl) */
const zlate = (n: number) => Math.round(n * 100) / 100;

export function formatZl(n: number): string {
  return `${zlate(n).toLocaleString('cs-CZ', { maximumFractionDigits: 2 })} zl`;
}

export function noveSidlo(noveId: () => string, nazev = 'Maják na útesu'): Sidlo {
  return {
    nazev,
    popis: '',
    dobyto: false,
    uroven: 5,
    pravidla: 'domaci',
    tempo: 1,
    povest: 0,
    pokladna: 0,
    pohyby: [],
    mistnosti: ZAKLAD.map((klic) => ({
      id: noveId(), klic, nazev: polozka(klic)!.nazev, velikost: null, stav: 'poskozeno', majitel: null, zacatek: null,
      dnu: DNU_OPRAVY, cena: 0, ukol: '', ukolHotov: false, poznamka: '',
    })),
    obyvatele: [],
  };
}

/** Cena a doba stavby podle zvolených pravidel (bez tempa a úkolu). */
export function cenaStavby(k: PolozkaKatalogu, velikost: Velikost | undefined, pravidla: Sidlo['pravidla']): { cena: number; dnu: number } {
  if (k.druh === 'zakladni') {
    const v = VELIKOSTI[velikost ?? 'mala'];
    return { cena: v.cena, dnu: v.dnu };
  }
  if (k.druh === 'zvlastni') {
    if (pravidla === 'kniha') return { cena: 0, dnu: 0 };
    const c = CENY_ZVLASTNICH[k.uroven ?? 5];
    return { cena: k.cena ?? c.cena, dnu: k.dnu ?? c.dnu };
  }
  return { cena: k.cena ?? 0, dnu: k.dnu ?? 0 };
}

/** Skutečná doba stavby: tempo hry a splněný úkol (polovina). */
export function dobaStavby(m: Pick<Mistnost, 'dnu' | 'ukolHotov'>, tempo: number): number {
  return Math.ceil(zlate(m.dnu * tempo * (m.ukolHotov ? 0.5 : 1)));
}

export interface PrubehStavby { celkem: number; uplynulo: number; zbyva: number; podil: number }

export function prubeh(m: Mistnost, den: number, tempo: number): PrubehStavby {
  const celkem = dobaStavby(m, tempo);
  const uplynulo = Math.min(celkem, Math.max(0, den - (m.zacatek ?? den)));
  return { celkem, uplynulo, zbyva: celkem - uplynulo, podil: celkem ? uplynulo / celkem : 1 };
}

export function jeDostaveno(m: Mistnost, den: number, tempo: number): boolean {
  return m.stav === 'stavba' && prubeh(m, den, tempo).zbyva === 0;
}

/** Kolik zvláštních místností družina má a kolik jich podle úrovně mít může. Stáje ze začátku se nepočítají. */
export function obsazeni(s: Sidlo, postav: number) {
  const ma = s.mistnosti.filter((m) => polozka(m.klic)?.druh === 'zvlastni' && !ZAKLAD.includes(m.klic)).length;
  return { ma, smi: mistNaPostavu(s.uroven) * postav };
}

/** Stupeň sídla 1–5 (který obrázek a mapa sedí): ruina, základ, domov, sídlo, pevnost. */
export function stupen(s: Sidlo): 1 | 2 | 3 | 4 | 5 {
  if (!s.dobyto) return 1;
  const hotovo = new Set(s.mistnosti.filter((m) => m.stav === 'hotovo').map((m) => m.klic));
  const navic = [...hotovo].filter((k) => !ZAKLAD.includes(k) && polozka(k)?.druh !== 'zakladni').length;
  if (hotovo.has('hradby') && navic >= 10) return 5;
  if (navic >= 7 || (hotovo.has('svetlo') && navic >= 4)) return 4;
  return navic >= 3 ? 3 : 2;
}
export const NAZVY_STUPNU = ['', 'Ruina', 'Základ', 'Domov', 'Sídlo', 'Pevnost'];

/** Proč místnost zatím nejde postavit (null = jde). */
export function prekazka(s: Sidlo, k: PolozkaKatalogu): string | null {
  if (!s.dobyto) return 'Nejdřív je potřeba sídlo dobýt';
  if (!k.vickrat && s.mistnosti.some((m) => m.klic === k.klic)) return 'Už v sídle je';
  if (k.uroven && s.uroven < k.uroven) return `Od ${k.uroven}. úrovně`;
  const chybi = (k.potrebuje ?? []).filter((p) => !s.mistnosti.some((m) => m.klic === p && m.stav === 'hotovo'));
  if (chybi.length) return `Nejdřív ${chybi.map((p) => polozka(p)?.nazev ?? p).join(', ')}`;
  return null;
}

/** Všechny změny sídla. Nemění vstup; vrací nový dokument a texty do deníku kampaně. */
export function provest(vstup: Sidlo, a: AkceSidla, o: OkolnostiSidla): VysledekSidla {
  const s: Sidlo = structuredClone(vstup);
  const zapisy: string[] = [];
  const chyba = (t: string): VysledekSidla => ({ ok: false, chyba: t });
  const hotovo = (): VysledekSidla => {
    // dostavět může místnost posun data, splněný úkol i změna tempa, proto se srovnává po každé změně
    for (const m of s.mistnosti) {
      if (!jeDostaveno(m, o.den, s.tempo)) continue;
      m.stav = 'hotovo';
      zapisy.push(`${s.nazev}: dokončeno – ${m.nazev}`);
    }
    return { ok: true, sidlo: s, zapisy };
  };
  const najit = (id: string) => s.mistnosti.find((m) => m.id === id);
  const pohyb = (castka: number, popis: string, kdo = '') => {
    s.pokladna = zlate(s.pokladna + castka);
    s.pohyby = [{ id: o.noveId(), castka: zlate(castka), popis, kdo, datum: o.datum, kdy: o.kdy }, ...s.pohyby].slice(0, MAX_POHYBU);
  };

  switch (a.co) {
    case 'upravit': {
      if (a.nazev !== undefined) s.nazev = text(a.nazev, 120) || s.nazev;
      if (a.popis !== undefined) s.popis = text(a.popis, 4000);
      if (a.uroven !== undefined) s.uroven = Math.round(cislo(a.uroven, 1, 20, s.uroven));
      if (a.pravidla === 'domaci' || a.pravidla === 'kniha') s.pravidla = a.pravidla;
      if (a.tempo !== undefined) s.tempo = cislo(a.tempo, 0.1, 2, s.tempo);
      if (a.povest !== undefined) {
        const nova = Math.round(cislo(a.povest, 0, 5, s.povest));
        if (nova !== s.povest) zapisy.push(`${s.nazev}: pověst ${s.povest} → ${nova}`);
        s.povest = nova;
      }
      return hotovo();
    }
    case 'dobyto': {
      if (a.hodnota === s.dobyto) return hotovo();
      s.dobyto = Boolean(a.hodnota);
      if (s.dobyto) {
        for (const m of s.mistnosti) if (ZAKLAD.includes(m.klic) && m.stav === 'poskozeno') Object.assign(m, { stav: 'stavba', zacatek: o.den, dnu: DNU_OPRAVY, cena: 0 });
        zapisy.push(`${s.nazev} patří družině`);
      }
      return hotovo();
    }
    case 'pohyb': {
      const castka = zlate(cislo(a.castka, -1e7, 1e7, 0));
      if (!castka) return chyba('Zadej částku');
      if (s.pokladna + castka < 0) return chyba(`V pokladně je jen ${formatZl(s.pokladna)}`);
      pohyb(castka, text(a.popis, 200) || (castka > 0 ? 'Vklad' : 'Výdaj'), text(a.kdo, 80));
      return hotovo();
    }
    case 'stavet': {
      const k = polozka(String(a.klic));
      if (!k) return chyba('Takovou místnost neznám');
      if (s.mistnosti.length >= MAX_MISTNOSTI) return chyba('V sídle už není místo');
      const p = prekazka(s, k);
      if (p) return chyba(`${k.nazev}: ${p}`);
      const velikost = k.druh === 'zakladni' ? (a.velikost && a.velikost in VELIKOSTI ? a.velikost : 'mala') : null;
      const z = cenaStavby(k, velikost ?? undefined, s.pravidla);
      const cena = zlate(cislo(a.cena, 0, 1e7, z.cena));
      const dnu = Math.round(cislo(a.dnu, 0, 3650, z.dnu));
      if (cena > s.pokladna) return chyba(`V pokladně chybí ${formatZl(cena - s.pokladna)}`);
      const nazev = text(a.nazev, 80) || k.nazev;
      const m: Mistnost = {
        id: o.noveId(), klic: k.klic, nazev, velikost, stav: 'stavba', majitel: typeof a.majitel === 'number' ? a.majitel : null, zacatek: o.den,
        dnu, cena, ukol: text(a.ukol, 500), ukolHotov: false, poznamka: '',
      };
      if (cena) pohyb(-cena, `Stavba: ${nazev}`);
      s.mistnosti.push(m);
      if (dobaStavby(m, s.tempo) === 0) {
        m.stav = 'hotovo';
        zapisy.push(`${s.nazev}: přibyla ${nazev}`);
      } else zapisy.push(`${s.nazev}: začala stavba – ${nazev}`);
      return hotovo();
    }
    case 'mistnost': {
      const m = najit(a.id);
      if (!m) return chyba('Místnost neexistuje');
      if (a.nazev !== undefined) m.nazev = text(a.nazev, 80) || m.nazev;
      if (a.majitel !== undefined) m.majitel = typeof a.majitel === 'number' ? a.majitel : null;
      if (a.ukol !== undefined) m.ukol = text(a.ukol, 500);
      if (a.poznamka !== undefined) m.poznamka = text(a.poznamka, 2000);
      return hotovo();
    }
    case 'ukol': {
      const m = najit(a.id);
      if (!m) return chyba('Místnost neexistuje');
      if (m.stav !== 'stavba') return chyba('Úkol zkracuje jen rozestavěnou místnost');
      m.ukolHotov = Boolean(a.hotov);
      if (m.ukolHotov) zapisy.push(`${s.nazev}: splněný úkol pro stavbu – ${m.nazev}`);
      return hotovo();
    }
    case 'dokoncit': {
      const m = najit(a.id);
      if (!m) return chyba('Místnost neexistuje');
      if (m.stav !== 'stavba') return chyba('Místnost se zrovna nestaví');
      m.stav = 'hotovo';
      zapisy.push(`${s.nazev}: dokončeno – ${m.nazev}`);
      return hotovo();
    }
    case 'poskodit': {
      const m = najit(a.id);
      if (!m) return chyba('Místnost neexistuje');
      if (m.stav !== 'hotovo') return chyba('Poškodit jde jen hotovou místnost');
      m.stav = 'poskozeno';
      zapisy.push(`${s.nazev}: poškozeno – ${m.nazev}`);
      return hotovo();
    }
    case 'opravit': {
      const m = najit(a.id);
      if (!m) return chyba('Místnost neexistuje');
      if (!s.dobyto) return chyba('Nejdřív je potřeba sídlo dobýt');
      if (m.stav !== 'poskozeno') return chyba('Místnost není poškozená');
      const cena = zlate(cislo(a.cena, 0, 1e7, 0));
      if (cena > s.pokladna) return chyba(`V pokladně chybí ${formatZl(cena - s.pokladna)}`);
      if (cena) pohyb(-cena, `Oprava: ${m.nazev}`);
      Object.assign(m, { stav: 'stavba', zacatek: o.den, dnu: Math.round(cislo(a.dnu, 0, 3650, DNU_OPRAVY)), cena, ukolHotov: false });
      zapisy.push(`${s.nazev}: začala oprava – ${m.nazev}`);
      return hotovo();
    }
    case 'zrusit': {
      const m = najit(a.id);
      if (!m) return chyba('Místnost neexistuje');
      const opira = s.mistnosti.find((x) => x.id !== m.id && polozka(x.klic)?.potrebuje?.includes(m.klic));
      if (opira) return chyba(`Stojí na ní ${opira.nazev}`);
      if (m.stav === 'stavba' && m.cena) pohyb(m.cena, `Zrušená stavba: ${m.nazev}`);
      s.mistnosti = s.mistnosti.filter((x) => x.id !== m.id);
      for (const ob of s.obyvatele) if (ob.mistnost === m.id) ob.mistnost = null;
      return hotovo();
    }
    case 'obyvatel': {
      const jmeno = text(a.jmeno, 80);
      if (!jmeno) return chyba('Zadej jméno');
      const mistnost = a.mistnost && najit(a.mistnost) ? a.mistnost : null;
      const uprava = { jmeno, role: text(a.role, 80), mistnost, poznamka: text(a.poznamka, 1000) };
      if (a.id) {
        const ob = s.obyvatele.find((x) => x.id === a.id);
        if (!ob) return chyba('Obyvatel neexistuje');
        Object.assign(ob, uprava);
      } else {
        if (s.obyvatele.length >= MAX_OBYVATEL) return chyba('Víc obyvatel se sem nevejde');
        s.obyvatele.push({ id: o.noveId(), ...uprava });
        zapisy.push(`${s.nazev}: nastěhoval se nový obyvatel – ${jmeno}`);
      }
      return hotovo();
    }
    case 'obyvatelPryc':
      s.obyvatele = s.obyvatele.filter((x) => x.id !== a.id);
      return hotovo();
    case 'srovnat':
      return hotovo();
    default:
      return chyba('Neznámá akce');
  }
}

/** Za kolik dní bude hotová nejbližší stavba (null = nic se nestaví). */
export function nejblizsi(s: Sidlo, den: number): { nazev: string; zbyva: number } | null {
  const st = s.mistnosti.filter((m) => m.stav === 'stavba').map((m) => ({ nazev: m.nazev, zbyva: prubeh(m, den, s.tempo).zbyva }));
  return st.sort((a, b) => a.zbyva - b.zbyva)[0] ?? null;
}

export { KATALOG, polozka };
