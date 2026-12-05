/**
 * Rozpočet XP podle pravidel D&D 2024 (DMG 2024, „XP Budget per Character“) a rozdělení
 * střetnutí do místností dungeonu.
 */
import { crText, xpZaCr, velikostZetonu } from '../bestiar';
import type { BestiePrehled, Nepritel } from '../types';
import { odvoditSeed, vytvoritRng } from './prng';
import type { Rng } from './prng';
import { seHodiDoStylu } from './styly';
import type { ProstrediNepratel, StylDungeonu } from './styly';
import { nazevRodiny, rodinyTvora } from './rodiny';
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
  /** tematické rodiny (rodiny.ts) – skupina střetnutí se skládá z jedné rodiny */
  rodiny: string[];
  /** klíč zdrojového dokumentu (srd-2024, tob2…), název zdroje a licence */
  zdrojKlic: string | null;
  zdrojNazev: string | null;
  licence: string | null;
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

export type ProstrediVolba = 'styl' | 'sever' | 'podtemno' | 'vse';

export const NAZVY_PROSTREDI: Record<ProstrediVolba, string> = { styl: 'Podle stylu', sever: 'Sever', podtemno: 'Podtemno', vse: 'Vše' };

export interface ParametryStretnuti {
  /** prostředí nepřátel ze značek bestiáře; chybí = podle stylu */
  prostredi?: ProstrediVolba;
  zapnuto: boolean;
  pocetPostav: number;
  uroven: number;
  zdrojDobrodruzstvi: boolean;
  zdrojSrd: boolean;
  mix: MixObtiznosti;
  /** 0–1 podíl místností (bez vstupu) se střetnutím */
  obsazenost: number;
}

/** Hodí se tvor z bestiáře do vybraného prostředí a stylu? */
export function seHodiDoPlanu(styl: StylDungeonu, volba: ProstrediVolba, b: BestiePrehled): boolean {
  const tagy = b.prostredi ?? [];
  if (volba === 'vse') return true;
  if (volba === 'sever' || volba === 'podtemno') return tagy.includes(volba);
  if (styl.prostredi) return tagy.includes(styl.prostredi as ProstrediNepratel);
  if (seHodiDoStylu(styl, b.typ, b.nazev)) return true;
  return (styl.dodatky ?? []).some((d) => tagy.includes(d.prostredi) && (!d.jmena || d.jmena.test(b.nazev)) && (d.maxCr == null || (b.cr ?? 99) <= d.maxCr));
}

export function sestavitKandidaty(styl: StylDungeonu, par: ParametryStretnuti, bestiar: BestiePrehled[], nepratele: Nepritel[]): KandidatNepritele[] {
  const out: KandidatNepritele[] = [];
  const maxXp = rozpocet(par.uroven, par.pocetPostav, 'vysoka');
  const volba = par.prostredi ?? 'styl';
  if (par.zdrojDobrodruzstvi) {
    for (const n of nepratele) {
      if (n.kategorie !== 'nepritel') continue;
      const cr = n.staty?.cr ?? 0;
      const xp = n.staty?.xp || xpZaCr(cr);
      if (xp <= 0 || xp > maxXp * 1.2) continue;
      out.push({
        klic: n.zaklad,
        nepritelId: n.id,
        nazev: n.nazev,
        cr,
        xp,
        velikost: velikostZetonu(n.staty?.velikost),
        zdroj: 'dobrodruzstvi',
        rodiny: rodinyTvora(n.zaklad ?? n.nazev, n.staty?.typ ?? null),
        zdrojKlic: null,
        zdrojNazev: null,
        licence: null,
      });
    }
  }
  if (par.zdrojSrd) {
    const maxCr = par.uroven + 4;
    for (const b of bestiar) {
      if (b.cr == null || b.cr > maxCr) continue;
      /* drobné tvory (CR 0) vynech – kazí střetnutí */
      if (b.cr === 0) continue;
      if (!seHodiDoPlanu(styl, volba, b)) continue;
      const xp = xpZaCr(b.cr);
      if (xp > maxXp) continue;
      if (out.some((k) => k.zdroj === 'dobrodruzstvi' && k.klic === b.klic)) continue;
      out.push({
        klic: b.klic,
        nepritelId: null,
        nazev: b.nazevCz || b.nazev,
        cr: b.cr,
        xp,
        velikost: velikostZetonu(b.velikost),
        zdroj: 'srd',
        rodiny: rodinyTvora(b.nazev, b.typ),
        zdrojKlic: b.zdrojKlic,
        zdrojNazev: b.zdroj,
        licence: b.licence,
      });
    }
  }
  return out.sort((a, b) => a.xp - b.xp || a.nazev.localeCompare(b.nazev, 'cs'));
}

const odhadPoctu = (rozp: number, xp: number, max: number) => Math.max(1, Math.min(max, Math.floor((rozp * 1.05) / xp)));

/**
 * Složení jednoho střetnutí z jedné rodiny tvorů: horda jednoho druhu, vůdce s přisluhovači, nebo dva druhy.
 * Součet XP co nejblíž rozpočtu (nepřekročit o víc než 5 %); vůdčí tvor musí unést aspoň ~55 % rozpočtu
 * v rámci maximální velikosti skupiny, ať ve vyšších úrovních nevznikají hordy slabochů.
 */
function slozit(rozp: number, pool: KandidatNepritele[], rng: Rng, kapacita: number, rodinaPrednost: string | null, volnych = 999): SkupinaNepratel[] {
  const maxPocet = Math.max(1, Math.min(8, kapacita));
  const vhodni = pool.filter((k) => k.xp <= rozp * 1.05);
  if (!vhodni.length) {
    const nejslabsi = pool[0];
    return nejslabsi && nejslabsi.xp <= rozp * 1.6 ? [{ kandidat: nejslabsi, pocet: 1 }] : [];
  }
  /* rodiny, ve kterých je aspoň jeden použitelný vůdce */
  const jeVudce = (k: KandidatNepritele) => k.xp * maxPocet >= rozp * 0.55;
  const rodinyVse = new Map<string, KandidatNepritele[]>();
  for (const k of vhodni) for (const r of k.rodiny) rodinyVse.set(r, [...(rodinyVse.get(r) ?? []), k]);
  let rodiny = [...rodinyVse.entries()].filter(([, c]) => c.some(jeVudce));
  /* žádná rodina nemá dost silného vůdce → vezmi nejsilnější dostupné tvory */
  const relax = !rodiny.length;
  if (relax) rodiny = [...rodinyVse.entries()];
  const vahy = rodiny.map(([id, c]) => Math.sqrt(c.length) * (id === rodinaPrednost ? 4 : 1));

  let nej: SkupinaNepratel[] = [];
  let nejSkore = -Infinity;
  for (let pokus = 0; pokus < 60; pokus++) {
    const [, clenove] = rodiny[rng.vaha(vahy)];
    let vudci = relax ? [...clenove].sort((a, b) => b.xp - a.xp).slice(0, 3) : clenove.filter(jeVudce);
    if (!vudci.length) vudci = clenove;
    const hlavni = rng.pick(vudci);
    const maxN = odhadPoctu(rozp, hlavni.xp, maxPocet);
    const strategie = rng.vaha([hlavni.xp > rozp * 0.45 ? 1 : 3, 3, 2]); // 0 horda, 1 vůdce + přisluhovači, 2 dva druhy
    const skupiny: SkupinaNepratel[] = [];
    let pocet = 0;
    let xp = 0;
    if (strategie === 1 && hlavni.xp >= rozp * 0.2 && maxPocet > 1) {
      /* vůdce (1×) + nejlépe jeden druh přisluhovačů, kteří jsou aspoň 2,5× slabší */
      skupiny.push({ kandidat: hlavni, pocet: 1 });
      pocet = 1;
      xp = hlavni.xp;
      const zbyva = rozp * 1.05 - xp;
      const sluzebnici = clenove.filter((k) => k !== hlavni && k.xp <= zbyva && k.xp * 2.5 <= hlavni.xp);
      if (sluzebnici.length) {
        const k = rng.pick(sluzebnici);
        const n = Math.max(1, Math.min(maxPocet - 1, Math.floor(zbyva / k.xp)));
        skupiny.push({ kandidat: k, pocet: n });
        pocet += n;
        xp += n * k.xp;
      }
    } else {
      const n1 = strategie === 0 ? maxN : rng.int(Math.max(1, Math.ceil(maxN / 2)), maxN);
      skupiny.push({ kandidat: hlavni, pocet: n1 });
      pocet = n1;
      xp = n1 * hlavni.xp;
      const zbyva = rozp * 1.05 - xp;
      if (strategie === 2 && zbyva > 0 && pocet < maxPocet) {
        const druhy = clenove.filter((k) => k !== hlavni && k.xp <= zbyva);
        if (druhy.length) {
          const k = rng.pick(druhy);
          const n2 = Math.max(1, Math.min(maxPocet - pocet, Math.floor(zbyva / k.xp)));
          skupiny.push({ kandidat: k, pocet: n2 });
          pocet += n2;
          xp += n2 * k.xp;
        }
      }
    }
    /* tvorové musí zabrat míst v místnosti; ořež počty, ať se vejdou */
    const plocha = () => skupiny.reduce((a, g) => a + g.pocet * Math.ceil(g.kandidat.velikost) ** 2, 0);
    while (plocha() > volnych * 0.7 && pocet > 1) {
      const g = [...skupiny].sort((a, b) => b.pocet * Math.ceil(b.kandidat.velikost) ** 2 - a.pocet * Math.ceil(a.kandidat.velikost) ** 2)[0];
      if (g.pocet > 1) g.pocet--;
      else if (skupiny.length > 1) skupiny.splice(skupiny.indexOf(g), 1);
      else break;
      pocet = skupiny.reduce((a, q) => a + q.pocet, 0);
    }
    xp = skupiny.reduce((a, g) => a + g.kandidat.xp * g.pocet, 0);
    const pomer = xp / rozp;
    let skore = pomer <= 1.05 ? pomer : 1.05 - (pomer - 1.05) * 4;
    if (pocet > 6) skore -= (pocet - 6) * 0.04;
    if (pocet === 1 && rozp > hlavni.xp * 2) skore -= 0.1;
    /* varianta s vůdcem je tematicky nejzajímavější */
    if (skupiny.length === 2) skore += 0.03;
    /* slabí tvorové ve velkém rozpočtu: čím nižší nejsilnější tvor, tím větší penále */
    const nejsilnejsi = Math.max(...skupiny.map((g) => g.kandidat.xp));
    if (nejsilnejsi * maxPocet < rozp * 0.55) skore -= 0.25;
    skore += rng() * 0.04;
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
  /* „frakce“ dungeonu: nejčastější použitelná rodina tvorů, ať se dungeon opakuje tematicky */
  const pocetPodleRodiny = new Map<string, number>();
  const maxStred = rozpocet(par.uroven, par.pocetPostav, 'stredni') * 1.05;
  for (const k of pool) if (k.xp <= maxStred) for (const r of k.rodiny) pocetPodleRodiny.set(r, (pocetPodleRodiny.get(r) ?? 0) + 1);
  const rodiny = [...pocetPodleRodiny.entries()].filter(([, n]) => n >= 2);
  const hlavniRodina = rodiny.length ? rodiny[rng.vaha(rodiny.map(([, n]) => Math.sqrt(n)))][0] : null;
  const out: Stretnuti[] = [];
  const obsazeno = new Uint8Array(d.mapa.length);
  for (let k = 0; k < vybrane.length; k++) {
    const { m, i } = vybrane[k];
    const o: Obtiznost = k === 0 ? mix.boss : (['nizka', 'stredni', 'vysoka'] as const)[rng.vaha(mix.vahy)];
    const rozp = rozpocet(par.uroven, par.pocetPostav, o);
    const volne = volneBunky(d, i, obsazeno);
    const kapacita = Math.floor(volne.length / 2);
    if (kapacita < 1) continue;
    const strana = nejvetsiCtverec(d, i, obsazeno);
    const poolMista = pool.filter((k) => Math.ceil(k.velikost) <= strana);
    if (!poolMista.length) continue;
    const skupiny = slozit(rozp, poolMista, rng, kapacita, rng.chance(0.65) ? hlavniRodina : null, volne.length);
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

/** Strana největšího volného čtverce v místnosti (aby se vešli velcí tvorové). */
function nejvetsiCtverec(d: Dungeon, mi: number, obsazeno: Uint8Array): number {
  const W = d.sirka;
  const volna = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < d.vyska && d.mistnostIdx[y * W + x] === mi && d.mapa[y * W + x] === PODLAHA && !d.blokovano[y * W + x] && !obsazeno[y * W + x];
  let nej = 1;
  for (const c of d.mistnosti[mi].bunky) {
    const x = c % W;
    const y = (c - x) / W;
    for (let s = nej + 1; s <= 6; s++) {
      let ok = true;
      for (let yy = y; yy < y + s && ok; yy++) for (let xx = x; xx < x + s; xx++) if (!volna(xx, yy)) { ok = false; break; }
      if (ok) nej = s;
      else break;
    }
  }
  return nej;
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

/** Rodina, ze které se střetnutí skládá (první rodina společná všem skupinám). */
export function rodinaStretnuti(s: Stretnuti): string | null {
  const spolecne = s.skupiny[0]?.kandidat.rodiny.filter((r) => s.skupiny.every((g) => g.kandidat.rodiny.includes(r))) ?? [];
  return spolecne.length ? nazevRodiny(spolecne[0]) : null;
}

export function popisStretnuti(s: Stretnuti): string {
  return s.skupiny.map((g) => `${g.pocet}× ${g.kandidat.nazev} (CR ${crText(g.kandidat.cr)})`).join(', ');
}
