/**
 * Čisté funkce pro bestiář: kostky, CR, variace statbloků (slabší / silnější), rozbor akcí pro rychlé hody.
 * Bez závislosti na DOM – testovatelné přes `npx tsx`.
 */
import type { PolozkaStatbloku, Statblok } from './types';

/* ------------------------------------------------------------------ CR a XP */

/** Žebříček CR podle pravidel 5e. */
export const CR_ZEBRICEK: number[] = [0, 0.125, 0.25, 0.5, ...Array.from({ length: 30 }, (_, i) => i + 1)];

const XP_PODLE_CR: Record<string, number> = {
  '0': 10, '0.125': 25, '0.25': 50, '0.5': 100, '1': 200, '2': 450, '3': 700, '4': 1100, '5': 1800, '6': 2300, '7': 2900, '8': 3900,
  '9': 5000, '10': 5900, '11': 7200, '12': 8400, '13': 10000, '14': 11500, '15': 13000, '16': 15000, '17': 18000, '18': 20000,
  '19': 22000, '20': 25000, '21': 33000, '22': 41000, '23': 50000, '24': 62000, '25': 75000, '26': 90000, '27': 105000,
  '28': 120000, '29': 135000, '30': 155000,
};

/** Index nejbližšího CR v žebříčku. */
function indexCr(cr: number): number {
  let nej = 0;
  for (let i = 0; i < CR_ZEBRICEK.length; i++) if (Math.abs(CR_ZEBRICEK[i] - cr) < Math.abs(CR_ZEBRICEK[nej] - cr)) nej = i;
  return nej;
}

export function xpZaCr(cr: number): number {
  return XP_PODLE_CR[String(CR_ZEBRICEK[indexCr(cr)])] ?? 0;
}

/** Posun CR po žebříčku o `kroky` (záporné = dolů). */
export function posunoutCr(cr: number, kroky: number): number {
  const i = Math.max(0, Math.min(CR_ZEBRICEK.length - 1, indexCr(cr) + kroky));
  return CR_ZEBRICEK[i];
}

/** CR jako text: 1/8, 1/4, 1/2, 3 … */
export function crText(cr: number | null | undefined): string {
  if (cr == null || !Number.isFinite(cr)) return '—';
  if (Math.abs(cr - 0.125) < 1e-6) return '1/8';
  if (Math.abs(cr - 0.25) < 1e-6) return '1/4';
  if (Math.abs(cr - 0.5) < 1e-6) return '1/2';
  return String(Math.round(cr * 100) / 100);
}

/** Bonus zdatnosti podle CR. */
export function bonusZdatnosti(cr: number): number {
  if (cr < 5) return 2;
  return Math.min(9, 2 + Math.floor((cr - 1) / 4));
}

/* ------------------------------------------------------------------ vlastnosti */

export function modifikator(skore: number): number {
  return Math.floor((skore - 10) / 2);
}

/** +2, −1, +0 (se znaménkem minus U+2212 pro hezčí sazbu) */
export function textModifikatoru(n: number): string {
  return n < 0 ? `−${Math.abs(n)}` : `+${n}`;
}

/* ------------------------------------------------------------------ kostky */

interface CastVzorce {
  pocet: number;
  stran: number;
  znamenko: 1 | -1;
}

/** Rozloží vzorec „2d6 + 1d4 − 1“ na kostky a pevný modifikátor. Vrací null, když vzorec nedává smysl. */
export function rozlozitVzorec(vzorec: string): { kostky: CastVzorce[]; modifikator: number } | null {
  const s = String(vzorec || '')
    .toLowerCase()
    .replace(/[−–]/g, '-')
    .replace(/\s+/g, '');
  if (!s) return null;
  const re = /([+-]?)(\d*)d(\d+)|([+-]?)(\d+)/gy;
  const kostky: CastVzorce[] = [];
  let mod = 0;
  let pozice = 0;
  let m: RegExpExecArray | null;
  while (pozice < s.length) {
    re.lastIndex = pozice;
    m = re.exec(s);
    if (!m || m.index !== pozice) return null;
    if (m[3] != null) {
      const pocet = m[2] === '' ? 1 : Number(m[2]);
      const stran = Number(m[3]);
      if (!stran || pocet > 1000) return null;
      kostky.push({ pocet, stran, znamenko: m[1] === '-' ? -1 : 1 });
    } else {
      mod += (m[4] === '-' ? -1 : 1) * Number(m[5]);
    }
    pozice = re.lastIndex;
  }
  if (!kostky.length && !/\d/.test(s)) return null;
  return { kostky, modifikator: mod };
}

/** Průměr vzorce (nezaokrouhlený): „1d6 + 2“ → 5,5. */
export function prumerKostek(vzorec: string): number {
  const r = rozlozitVzorec(vzorec);
  if (!r) return 0;
  return r.kostky.reduce((s, k) => s + k.znamenko * k.pocet * ((k.stran + 1) / 2), 0) + r.modifikator;
}

export interface VysledekHodu {
  vzorec: string;
  /** jednotlivé kostky (u záporných kostek záporně) */
  vysledky: number[];
  modifikator: number;
  soucet: number;
}

/** Hod podle vzorce; `nahoda` lze podstrčit kvůli testům. `kritickyZasah` zdvojí počet kostek. */
export function hodKostkou(vzorec: string, nahoda: () => number = Math.random, kritickyZasah = false): VysledekHodu {
  const r = rozlozitVzorec(vzorec) ?? { kostky: [], modifikator: 0 };
  const vysledky: number[] = [];
  for (const k of r.kostky) {
    const pocet = k.pocet * (kritickyZasah ? 2 : 1);
    for (let i = 0; i < pocet; i++) vysledky.push(k.znamenko * (1 + Math.floor(nahoda() * k.stran)));
  }
  const soucet = vysledky.reduce((a, b) => a + b, 0) + r.modifikator;
  return { vzorec: normalizovatVzorec(vzorec), vysledky, modifikator: r.modifikator, soucet };
}

/** „1d6+2“ → „1d6 + 2“ */
export function normalizovatVzorec(vzorec: string): string {
  const r = rozlozitVzorec(vzorec);
  if (!r) return String(vzorec || '').trim();
  const casti: string[] = [];
  r.kostky.forEach((k, i) => casti.push(`${i === 0 ? (k.znamenko < 0 ? '-' : '') : k.znamenko < 0 ? '- ' : '+ '}${k.pocet}d${k.stran}`));
  if (r.modifikator) casti.push(`${casti.length ? (r.modifikator < 0 ? '- ' : '+ ') : r.modifikator < 0 ? '-' : ''}${Math.abs(r.modifikator)}`);
  return casti.join(' ') || '0';
}

/** Sestaví vzorec XdY ± Z. */
export function sestavitVzorec(pocet: number, stran: number, bonus: number): string {
  return `${pocet}d${stran}${bonus ? (bonus > 0 ? ` + ${bonus}` : ` - ${Math.abs(bonus)}`) : ''}`;
}

/* ------------------------------------------------------------------ rozbor akcí */

export interface ZraneniAkce {
  prumer: number;
  vzorec: string;
  /** typ poškození, pokud následuje (Slashing, Fire …) */
  typ: string;
}

export interface RozborAkce {
  /** útočný bonus (Attack Roll: +4 / +4 to hit) */
  utok: number | null;
  /** DC záchrany */
  dc: number | null;
  /** vlastnost záchrany (Dexterity …) */
  zachrana: string | null;
  zraneni: ZraneniAkce[];
}

const RE_UTOK = /Attack Roll:\s*([+\-−]\s*\d+)|([+\-−]\s*\d+)\s+to hit/gi;
const RE_ZRANENI = /(\d+)\s*\((\d+)d(\d+)(?:\s*([+\-−])\s*(\d+))?\)(?:\s+([A-Z][a-z]+))?/g;
const RE_DC = /\bDC\s*(\d+)/g;

const cisloZnamenka = (s: string) => Number(s.replace(/\s+/g, '').replace('−', '-'));

export function rozebratAkci(popis: string): RozborAkce {
  const text = String(popis || '');
  let utok: number | null = null;
  for (const m of text.matchAll(RE_UTOK)) {
    utok = cisloZnamenka(m[1] ?? m[2]);
    break;
  }
  let dc: number | null = null;
  for (const m of text.matchAll(RE_DC)) {
    dc = Number(m[1]);
    break;
  }
  const z = /(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) Saving Throw/i.exec(text);
  const zraneni: ZraneniAkce[] = [];
  for (const m of text.matchAll(RE_ZRANENI)) {
    const bonus = m[4] ? (m[4] === '+' ? 1 : -1) * Number(m[5]) : 0;
    zraneni.push({ prumer: Number(m[1]), vzorec: sestavitVzorec(Number(m[2]), Number(m[3]), bonus), typ: m[6] && m[6] !== 'Hit' ? m[6] : '' });
  }
  return { utok, dc, zachrana: z ? z[1] : null, zraneni };
}

/** Akce, na které má smysl nabídnout rychlý hod (útok nebo poškození). */
export function akceKHodu(staty: Statblok): { akce: PolozkaStatbloku; rozbor: RozborAkce; sekce: string }[] {
  const out: { akce: PolozkaStatbloku; rozbor: RozborAkce; sekce: string }[] = [];
  const sekce: [keyof Statblok, string][] = [
    ['akce', 'Akce'],
    ['bonusoveAkce', 'Bonusová akce'],
    ['reakce', 'Reakce'],
    ['legendarniAkce', 'Legendární akce'],
  ];
  for (const [k, nazev] of sekce) {
    for (const a of (staty[k] as PolozkaStatbloku[]) ?? []) {
      const r = rozebratAkci(a.popis);
      if (r.utok != null || r.zraneni.length) out.push({ akce: a, rozbor: r, sekce: nazev });
    }
  }
  return out;
}

/* ------------------------------------------------------------------ variace */

export type SmerVariace = 'slabsi' | 'silnejsi';

const PRIPONY = /\s\((?:výrazně |mnohem )?(?:slabší|silnější)\)$/;

/** Faktory úprav pro směr a sílu. */
export function faktoryVariace(uprava: SmerVariace, sila: 1 | 2 = 1) {
  const slabsi = uprava === 'slabsi';
  return {
    hp: slabsi ? (sila === 2 ? 0.4 : 0.6) : sila === 2 ? 2 : 1.5,
    ac: (slabsi ? -1 : 1) * sila,
    utok: slabsi ? -sila : sila === 2 ? 3 : 2,
    zraneni: slabsi ? (sila === 2 ? 0.55 : 0.75) : sila === 2 ? 1.7 : 1.35,
    dc: (slabsi ? -1 : 1) * sila,
    cr: (slabsi ? -1 : 1) * sila,
  };
}

/** Nový vzorec životů (zachová kostku i bonus za kostku, upraví počet kostek) a průměr. */
export function upravitHp(hp: number, hpVzorec: string, faktor: number): { hp: number; hpVzorec: string } {
  const cil = Math.max(1, Math.round(hp * faktor));
  const r = rozlozitVzorec(hpVzorec);
  const k = r?.kostky[0];
  if (!r || !k || r.kostky.length !== 1 || k.znamenko < 0) return { hp: cil, hpVzorec: hpVzorec || '' };
  const stredKostky = (k.stran + 1) / 2;
  const naKostku = r.modifikator / k.pocet; // bonus Odolnosti za kostku
  const pocet = Math.max(1, Math.round(cil / Math.max(0.5, stredKostky + naKostku)));
  const bonus = Math.round(naKostku * pocet);
  const novy = sestavitVzorec(pocet, k.stran, bonus);
  return { hp: Math.max(1, Math.floor(pocet * stredKostky + bonus)), hpVzorec: novy };
}

/** Upraví „průměr (XdY + Z)“ na cílový průměr; drží typ kostky a pokud možno i pevný bonus. */
export function upravitZraneni(prumer: number, pocet: number, stran: number, bonus: number, faktor: number): { prumer: number; vzorec: string } {
  const stredKostky = (stran + 1) / 2;
  const cil = Math.max(1, (prumer || pocet * stredKostky + bonus) * faktor);
  let novyPocet: number;
  let novyBonus: number;
  if (bonus === 0) {
    novyPocet = Math.max(1, Math.round(cil / stredKostky));
    novyBonus = 0;
  } else {
    novyPocet = Math.max(1, Math.round((cil - bonus) / stredKostky));
    novyBonus = Math.round(cil - novyPocet * stredKostky);
  }
  const novyPrumer = Math.max(1, Math.floor(novyPocet * stredKostky + novyBonus));
  return { prumer: novyPrumer, vzorec: sestavitVzorec(novyPocet, stran, novyBonus) };
}

/** Přepočítá útoky, poškození a DC v textu akce. */
export function upravitTextAkce(popis: string, f: ReturnType<typeof faktoryVariace>): string {
  return String(popis || '')
    .replace(/(Attack Roll:\s*)([+\-−])\s*(\d+)/g, (_c, pred: string, zn: string, n: string) => {
      const v = (zn === '+' ? 1 : -1) * Number(n) + f.utok;
      return `${pred}${v < 0 ? '-' : '+'}${Math.abs(v)}`;
    })
    .replace(/([+\-−])(\d+)(\s+to hit)/g, (_c, zn: string, n: string, po: string) => {
      const v = (zn === '+' ? 1 : -1) * Number(n) + f.utok;
      return `${v < 0 ? '-' : '+'}${Math.abs(v)}${po}`;
    })
    .replace(/(\d+)\s*\((\d+)d(\d+)(?:\s*([+\-−])\s*(\d+))?\)/g, (_c, prum: string, poc: string, str: string, zn?: string, b?: string) => {
      const bonus = zn ? (zn === '+' ? 1 : -1) * Number(b) : 0;
      const n = upravitZraneni(Number(prum), Number(poc), Number(str), bonus, f.zraneni);
      return `${n.prumer} (${n.vzorec})`;
    })
    .replace(/\bDC\s*(\d+)/g, (_c, n: string) => `DC ${Math.max(5, Number(n) + f.dc)}`);
}

/** Slabší / silnější varianta statbloku (nový objekt, původní se nemění). */
export function vytvoritVariaci(staty: Statblok, uprava: SmerVariace, sila: 1 | 2 = 1): Statblok {
  const f = faktoryVariace(uprava, sila);
  const hp = upravitHp(staty.hp, staty.hpVzorec, f.hp);
  const cr = posunoutCr(staty.cr, f.cr);
  const akce = (seznam: PolozkaStatbloku[] | undefined) => (seznam ?? []).map((a) => ({ ...a, popis: upravitTextAkce(a.popis, f) }));
  const zaklad = String(staty.nazev || '').replace(PRIPONY, '');
  const pripona = uprava === 'slabsi' ? (sila === 2 ? ' (výrazně slabší)' : ' (slabší)') : sila === 2 ? ' (výrazně silnější)' : ' (silnější)';
  return {
    ...staty,
    nazev: zaklad + pripona,
    ac: Math.max(5, staty.ac + f.ac),
    hp: hp.hp,
    hpVzorec: hp.hpVzorec,
    cr,
    xp: xpZaCr(cr),
    vlastnosti: { ...staty.vlastnosti },
    rysy: akce(staty.rysy),
    akce: akce(staty.akce),
    bonusoveAkce: akce(staty.bonusoveAkce),
    reakce: akce(staty.reakce),
    legendarniAkce: akce(staty.legendarniAkce),
  };
}

export interface RozdilStatbloku {
  popis: string;
  stare: string;
  nove: string;
}

/** Přehled změn pro náhled před uložením: HP, AC, CR, útoky, poškození, DC. */
export function porovnatStatbloky(a: Statblok, b: Statblok): RozdilStatbloku[] {
  const out: RozdilStatbloku[] = [];
  const pridat = (popis: string, stare: string, nove: string) => {
    if (stare !== nove) out.push({ popis, stare, nove });
  };
  pridat('Životy', `${a.hp} (${a.hpVzorec})`, `${b.hp} (${b.hpVzorec})`);
  pridat('Obranné číslo', String(a.ac), String(b.ac));
  pridat('Nebezpečnost', `${crText(a.cr)} (${a.xp.toLocaleString('cs-CZ')} XP)`, `${crText(b.cr)} (${b.xp.toLocaleString('cs-CZ')} XP)`);
  const sekce: (keyof Statblok)[] = ['rysy', 'akce', 'bonusoveAkce', 'reakce', 'legendarniAkce'];
  for (const k of sekce) {
    const sa = (a[k] as PolozkaStatbloku[]) ?? [];
    const sb = (b[k] as PolozkaStatbloku[]) ?? [];
    sa.forEach((x, i) => {
      const y = sb[i];
      if (!y) return;
      const ra = rozebratAkci(x.popis);
      const rb = rozebratAkci(y.popis);
      if (ra.utok != null && rb.utok != null) pridat(`${x.nazev} – útok`, textModifikatoru(ra.utok), textModifikatoru(rb.utok));
      ra.zraneni.forEach((z, j) => {
        const w = rb.zraneni[j];
        if (w) pridat(`${x.nazev} – poškození${ra.zraneni.length > 1 ? ` ${j + 1}` : ''}`, `${z.prumer} (${z.vzorec})`, `${w.prumer} (${w.vzorec})`);
      });
      if (ra.dc != null && rb.dc != null) pridat(`${x.nazev} – DC`, String(ra.dc), String(rb.dc));
    });
  }
  return out;
}

/* ------------------------------------------------------------------ vlastní nepřítel */

export const VELIKOSTI_TVORU = ['Drobná', 'Malá', 'Střední', 'Velká', 'Obrovská', 'Gigantická'];

/** Velikost tvora → velikost žetonu v políčkách. */
export function velikostZetonu(velikost: string | null | undefined): number {
  const v = String(velikost || '').toLowerCase();
  if (v.startsWith('drob') || v.startsWith('tiny')) return 0.5;
  if (v.startsWith('velk') || v.startsWith('large')) return 2;
  if (v.startsWith('obrov') || v.startsWith('huge')) return 3;
  if (v.startsWith('gigant') || v.startsWith('garg')) return 4;
  return 1;
}

/** Vidění ve tmě ze smyslů („vidění ve tmě 60 ft.“ / „Darkvision 60 ft.“) v stopách, jinak null. */
export function videniVeTmeZeSmyslu(smysly: string | null | undefined): number | null {
  const m = /(?:vidění ve tmě|darkvision)\s*(\d+)/i.exec(String(smysly || ''));
  return m ? Number(m[1]) : null;
}

export function prazdnyStatblok(): Statblok {
  return {
    nazev: 'Nový nepřítel',
    velikost: 'Střední',
    typ: 'Humanoid',
    presvedceni: 'neutral',
    ac: 12,
    acPopis: '',
    hp: 11,
    hpVzorec: '2d8 + 2',
    rychlost: '30 ft.',
    vlastnosti: { sil: 10, obr: 12, odl: 12, int: 10, mou: 10, cha: 10 },
    zachrany: '',
    dovednosti: '',
    odolnosti: '',
    smysly: 'pasivní Vnímání 10',
    jazyky: 'Common',
    cr: 0.5,
    xp: 100,
    iniciativa: 1,
    rysy: [],
    akce: [{ nazev: 'Útok', popis: 'Melee Attack Roll: +3, reach 5 ft. 4 (1d6 + 1) Slashing damage.' }],
    bonusoveAkce: [],
    reakce: [],
    legendarniAkce: [],
  };
}

/** Doplní chybějící pole statbloku (data z DB / starší uložení). */
export function normalizovatStatblok(s: Partial<Statblok> | null | undefined): Statblok {
  const z = prazdnyStatblok();
  const x = s ?? {};
  const seznam = (v: unknown) => (Array.isArray(v) ? v.filter((a) => a && typeof a === 'object').map((a) => ({ nazev: String(a.nazev ?? ''), popis: String(a.popis ?? '') })) : []);
  const cislo = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
  const text = (v: unknown, d: string) => (typeof v === 'string' ? v : d);
  return {
    nazev: text(x.nazev, z.nazev),
    velikost: text(x.velikost, z.velikost),
    typ: text(x.typ, z.typ),
    presvedceni: text(x.presvedceni, ''),
    ac: cislo(x.ac, z.ac),
    acPopis: text(x.acPopis, ''),
    hp: cislo(x.hp, z.hp),
    hpVzorec: text(x.hpVzorec, ''),
    rychlost: text(x.rychlost, ''),
    vlastnosti: { ...z.vlastnosti, ...(x.vlastnosti ?? {}) },
    zachrany: text(x.zachrany, ''),
    dovednosti: text(x.dovednosti, ''),
    odolnosti: text(x.odolnosti, ''),
    smysly: text(x.smysly, ''),
    jazyky: text(x.jazyky, ''),
    cr: cislo(x.cr, z.cr),
    xp: cislo(x.xp, xpZaCr(cislo(x.cr, z.cr))),
    iniciativa: cislo(x.iniciativa, modifikator(x.vlastnosti?.obr ?? 10)),
    rysy: seznam(x.rysy),
    akce: seznam(x.akce),
    bonusoveAkce: seznam(x.bonusoveAkce),
    reakce: seznam(x.reakce),
    legendarniAkce: seznam(x.legendarniAkce),
  };
}
