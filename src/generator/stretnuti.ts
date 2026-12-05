/**
 * Rozpočet XP podle pravidel D&D 2024 (DMG 2024, „XP Budget per Character“) a rozdělení
 * střetnutí do místností dungeonu.
 */
import { crText, xpZaCr, velikostZetonu } from '../bestiar';
import type { BestiePrehled, Nepritel } from '../types';
import { odvoditSeed, vytvoritRng } from './prng';
import type { Rng } from './prng';
import { seHodiDoStylu } from './styly';
import type { StylDungeonu } from './styly';
import { PODLAHA } from './dungeon';
import type { Dungeon } from './dungeon';

export type Obtiznost = 'nizka' | 'stredni' | 'vysoka';

export const NAZVY_OBTIZNOSTI: Record<Obtiznost, string> = { nizka: 'nízká', stredni: 'střední', vysoka: 'vysoká' };
export const ANGLICKY_OBTIZNOSTI: Record<Obtiznost, string> = { nizka: 'Low', stredni: 'Moderate', vysoka: 'High' };

/** XP Budget per Character (DMG 2024): úroveň → [Low, Moderate, High]. */
export const ROZPOCET_XP: Record<number, [number, number, number]> = {
  1: [50, 75, 100],
  2: [100, 150, 200],
  3: [150, 225, 400],
  4: [250, 375, 500],
  5: [500, 750, 1100],
  6: [600, 1000, 1400],
  7: [750, 1300, 1700],
  8: [1000, 1700, 2100],
  9: [1300, 2000, 2600],
  10: [1600, 2300, 3100],
  11: [1900, 2900, 4100],
  12: [2200, 3700, 4700],
  13: [2600, 4200, 5400],
  14: [2900, 4900, 6200],
  15: [3300, 5400, 7800],
  16: [3800, 6100, 9800],
  17: [4500, 7200, 11700],
  18: [5000, 8700, 14200],
  19: [5500, 10700, 17200],
  20: [6400, 13200, 22000],
};

export function rozpocet(uroven: number, pocetPostav: number, o: Obtiznost): number {
  const r = ROZPOCET_XP[Math.max(1, Math.min(20, Math.round(uroven)))];
  return r[o === 'nizka' ? 0 : o === 'stredni' ? 1 : 2] * Math.max(1, pocetPostav);
}

export type MixObtiznosti = 'snadny' | 'vyvazeny' | 'narocny';

export const MIXY: Record<MixObtiznosti, { nazev: string; vahy: [number, number, number]; boss: Obtiznost }> = {
  snadny: { nazev: 'Snadný', vahy: [70, 30, 0], boss: 'stredni' },
  vyvazeny: { nazev: 'Vyvážený', vahy: [35, 45, 20], boss: 'vysoka' },
  narocny: { nazev: 'Náročný', vahy: [10, 50, 40], boss: 'vysoka' },
};

export interface KandidatNepritele {
  /** klíč SRD (u nepřátel dobrodružství jejich `zaklad`, může být null) */
  klic: string | null;
  /** id nepřítele dobrodružství, pokud už existuje */
  nepritelId: number | null;
  nazev: string;
  cr: number;
  xp: number;
  velikost: number;
  zdroj: 'srd' | 'dobrodruzstvi';
}

export interface SkupinaNepratel {
  kandidat: KandidatNepritele;
  pocet: number;
}

export interface UmisteniNepritele {
  skupina: number;
  /** levý horní roh v políčkách (u velkých tvorů celý blok) */
  x: number;
  y: number;
}

export interface Stretnuti {
  mistnost: number;
  obtiznost: Obtiznost;
  rozpocet: number;
  xp: number;
  skupiny: SkupinaNepratel[];
  umisteni: UmisteniNepritele[];
}

export interface ParametryStretnuti {
  zapnuto: boolean;
  pocetPostav: number;
  uroven: number;
  zdrojDobrodruzstvi: boolean;
  zdrojSrd: boolean;
  mix: MixObtiznosti;
  /** 0–1 podíl místností (bez vstupu) se střetnutím */
  obsazenost: number;
}

export function sestavitKandidaty(styl: StylDungeonu, par: ParametryStretnuti, bestiar: BestiePrehled[], nepratele: Nepritel[]): KandidatNepritele[] {
  const out: KandidatNepritele[] = [];
  const maxXp = rozpocet(par.uroven, par.pocetPostav, 'vysoka');
  if (par.zdrojDobrodruzstvi) {
    for (const n of nepratele) {
      if (n.kategorie !== 'nepritel') continue;
      const cr = n.staty?.cr ?? 0;
      const xp = n.staty?.xp || xpZaCr(cr);
      if (xp <= 0 || xp > maxXp * 1.2) continue;
      out.push({ klic: n.zaklad, nepritelId: n.id, nazev: n.nazev, cr, xp, velikost: velikostZetonu(n.staty?.velikost), zdroj: 'dobrodruzstvi' });
    }
  }
  if (par.zdrojSrd) {
    const maxCr = par.uroven + 4;
    for (const b of bestiar) {
      if (b.cr == null || b.cr > maxCr) continue;
      /* drobné tvory (CR 0) vynech – kazí střetnutí */
      if (b.cr === 0) continue;
      if (!seHodiDoStylu(styl, b.typ, b.nazev)) continue;
      const xp = xpZaCr(b.cr);
      if (xp > maxXp) continue;
      if (out.some((k) => k.zdroj === 'dobrodruzstvi' && k.klic === b.klic)) continue;
      out.push({ klic: b.klic, nepritelId: null, nazev: b.nazevCz || b.nazev, cr: b.cr, xp, velikost: velikostZetonu(b.velikost), zdroj: 'srd' });
    }
  }
  return out.sort((a, b) => a.xp - b.xp || a.nazev.localeCompare(b.nazev, 'cs'));
}

/** Složení jednoho střetnutí: 1–2 druhy tvorů, součet XP co nejblíž rozpočtu (nepřekročit o víc než 5 %). */
function slozit(rozp: number, pool: KandidatNepritele[], rng: Rng, kapacita: number, oblibene: KandidatNepritele | null): SkupinaNepratel[] {
  const maxPocet = Math.max(1, Math.min(8, kapacita));
  let nej: SkupinaNepratel[] = [];
  let nejSkore = -Infinity;
  const vhodni = pool.filter((k) => k.xp <= rozp * 1.05);
  if (!vhodni.length) {
    const nejslabsi = pool[0];
    return nejslabsi && nejslabsi.xp <= rozp * 1.6 ? [{ kandidat: nejslabsi, pocet: 1 }] : [];
  }
  for (let pokus = 0; pokus < 40; pokus++) {
    /* hlavní tvor: preferuj ty, ze kterých vyjde 1–6 kusů */
    const cilPocet = Math.min(maxPocet, rng.pick([1, 2, 2, 3, 3, 4, 4, 5, 6]));
    const idealni = rozp / cilPocet;
    const serazeni = [...vhodni].sort((a, b) => Math.abs(Math.log(a.xp / idealni)) - Math.abs(Math.log(b.xp / idealni)));
    const hlavni = oblibene && pokus < 6 && oblibene.xp <= rozp * 1.05 ? oblibene : serazeni[Math.min(serazeni.length - 1, Math.floor(rng() * rng() * 5))];
    const maxN = Math.max(1, Math.min(maxPocet, Math.floor((rozp * 1.05) / hlavni.xp)));
    const n1 = pokus % 3 === 0 ? maxN : rng.int(Math.max(1, Math.ceil(maxN / 3)), maxN);
    const skupiny: SkupinaNepratel[] = [{ kandidat: hlavni, pocet: n1 }];
    let zbyva = rozp * 1.05 - n1 * hlavni.xp;
    let pocet = n1;
    if (zbyva > 0 && pocet < maxPocet && rng.chance(0.6)) {
      const druhy = vhodni.filter((k) => k !== hlavni && k.xp <= zbyva);
      if (druhy.length) {
        const k = rng.pick(druhy);
        const n2 = Math.max(1, Math.min(maxPocet - pocet, Math.floor(zbyva / k.xp)));
        skupiny.push({ kandidat: k, pocet: n2 });
        zbyva -= n2 * k.xp;
        pocet += n2;
      }
    }
    const xp = skupiny.reduce((s, g) => s + g.kandidat.xp * g.pocet, 0);
    const pomer = xp / rozp;
    let skore = pomer <= 1.05 ? pomer : 1.05 - (pomer - 1.05) * 4;
    if (pocet > 6) skore -= (pocet - 6) * 0.04;
    if (pocet === 1 && rozp > hlavni.xp * 2) skore -= 0.1;
    if (skupiny.length === 1) skore += 0.03;
    if (skore > nejSkore) {
      nejSkore = skore;
      nej = skupiny;
    }
  }
  return nej;
}

export function naplanovatStretnuti(d: Dungeon, par: ParametryStretnuti, pool: KandidatNepritele[]): Stretnuti[] {
  if (!par.zapnuto || !pool.length) return [];
  const rng = vytvoritRng(odvoditSeed(d.par.seed, 11 + par.uroven * 7 + par.pocetPostav * 131));
  const mix = MIXY[par.mix];
  const mozne = d.mistnosti
    .map((m, i) => ({ m, i }))
    .filter(({ m }) => !m.vstup && m.bunky.length >= 4 && m.hloubka < 9999)
    .sort((a, b) => b.m.hloubka - a.m.hloubka);
  if (!mozne.length) return [];
  const pocet = Math.max(1, Math.round(mozne.length * par.obsazenost));
  /* nejhlubší místnost = „boss“, zbytek náhodně */
  const vybrane = [mozne[0], ...rng.shuffle(mozne.slice(1)).slice(0, pocet - 1)];
  /* „frakce“ stylu: oblíbený tvor, ať se dungeon opakuje tematicky */
  const slabi = pool.filter((k) => k.xp <= rozpocet(par.uroven, par.pocetPostav, 'nizka'));
  const oblibene = slabi.length ? rng.pick(slabi) : pool[0];
  const out: Stretnuti[] = [];
  const obsazeno = new Uint8Array(d.mapa.length);
  for (let k = 0; k < vybrane.length; k++) {
    const { m, i } = vybrane[k];
    const o: Obtiznost = k === 0 ? mix.boss : (['nizka', 'stredni', 'vysoka'] as const)[rng.vaha(mix.vahy)];
    const rozp = rozpocet(par.uroven, par.pocetPostav, o);
    const volne = volneBunky(d, i, obsazeno);
    const kapacita = Math.floor(volne.length / 2);
    if (kapacita < 1) continue;
    const skupiny = slozit(rozp, pool, rng, kapacita, k === 0 ? null : oblibene);
    if (!skupiny.length) continue;
    const umisteni = rozmistit(d, i, skupiny, obsazeno, rng);
    /* když se všichni nevešli, počty odpovídají skutečně rozmístěným */
    if (!umisteni.length) continue;
    const mapa = new Map<number, number>();
    const finalni: SkupinaNepratel[] = [];
    skupiny.forEach((g, gi) => {
      const n = umisteni.filter((u) => u.skupina === gi).length;
      if (!n) return;
      mapa.set(gi, finalni.length);
      finalni.push({ kandidat: g.kandidat, pocet: n });
    });
    for (const u of umisteni) u.skupina = mapa.get(u.skupina)!;
    const xp = finalni.reduce((s, g) => s + g.kandidat.xp * g.pocet, 0);
    out.push({ mistnost: i, obtiznost: o, rozpocet: rozp, xp, skupiny: finalni, umisteni });
  }
  return out.sort((a, b) => d.mistnosti[a.mistnost].cislo - d.mistnosti[b.mistnost].cislo);
}

function volneBunky(d: Dungeon, mi: number, obsazeno: Uint8Array): number[] {
  return d.mistnosti[mi].bunky.filter((c) => d.mapa[c] === PODLAHA && !d.blokovano[c] && !obsazeno[c]);
}

/** Rozmístí tvory po místnosti: velcí první, odstup od dveří, mírně ke středu. */
function rozmistit(d: Dungeon, mi: number, skupiny: SkupinaNepratel[], obsazeno: Uint8Array, rng: Rng): UmisteniNepritele[] {
  const W = d.sirka;
  const m = d.mistnosti[mi];
  const out: UmisteniNepritele[] = [];
  const muze = (x: number, y: number, s: number) => {
    for (let yy = y; yy < y + s; yy++)
      for (let xx = x; xx < x + s; xx++) {
        if (xx < 0 || yy < 0 || xx >= W || yy >= d.vyska) return false;
        const c = yy * W + xx;
        if (d.mistnostIdx[c] !== mi || d.mapa[c] !== PODLAHA || d.blokovano[c] || obsazeno[c]) return false;
      }
    return true;
  };
  const poradi = skupiny.map((g, i) => ({ g, i })).sort((a, b) => b.g.kandidat.velikost - a.g.kandidat.velikost);
  for (const { g, i } of poradi) {
    const s = Math.max(1, Math.ceil(g.kandidat.velikost));
    for (let n = 0; n < g.pocet; n++) {
      let nej: [number, number] | null = null;
      let nejSkore = -Infinity;
      for (const c of m.bunky) {
        const x = c % W;
        const y = (c - x) / W;
        if (!muze(x, y, s)) continue;
        const dst = Math.hypot(x + s / 2 - m.stredX, y + s / 2 - m.stredY);
        /* odstup od ostatních tvorů (rozptýlení) */
        let blizko = 0;
        for (const u of out) if (Math.abs(u.x - x) <= 1 && Math.abs(u.y - y) <= 1) blizko++;
        const skore = -dst * 0.6 + blizko * 0.8 + rng() * 2.2;
        if (skore > nejSkore) {
          nejSkore = skore;
          nej = [x, y];
        }
      }
      if (!nej) break;
      out.push({ skupina: i, x: nej[0], y: nej[1] });
      for (let yy = nej[1]; yy < nej[1] + s; yy++) for (let xx = nej[0]; xx < nej[0] + s; xx++) obsazeno[yy * W + xx] = 1;
    }
  }
  return out;
}

export function popisStretnuti(s: Stretnuti): string {
  return s.skupiny.map((g) => `${g.pocet}× ${g.kandidat.nazev} (CR ${crText(g.kandidat.cr)})`).join(', ');
}
