/**
 * Model bojové obrazovky: bojovníci (položka iniciativy + žeton + statblok), rychlost, životy a stavy,
 * překryv tahu pro mapu (sdílí obrazovka PJ i televize). Bez Reactu.
 */
import type { HracVerejny, Iniciativa, Mapa, Nepritel, Odpocet, PolozkaIniciativy, StavBoje, Token } from '../types';
import { efektivniStavy, prepnoutStav, serazenaIniciativa, type EfektivniStav } from '../mapa/stavy';
import { BARVY_KATEGORII } from '../mapa/tokeny';
import { aplikovatZraneni, type CilZraneni } from '../zraneni';
import { indexPrekroceni, spocitatDosah, type VysledekDosahu } from './dosah';
import type { PrekryvBoje } from './kresleniBoje';
import { NAZVY_KRYTU, viditelnostCile, type Kryt } from './pravidla';
import { maxPohyb, rychlostZTextu, VYCHOZI_RYCHLOST, vzdalenostZetonu } from './vzdalenost';

export interface Bojovnik {
  p: PolozkaIniciativy;
  t: Token | null;
  n: Nepritel | null;
  hrac: boolean;
  nazev: string;
  hp: number | null;
  hpMax: number | null;
  ac: number | null;
  /** rychlost chůze ve stopách */
  rychlost: number;
  obrazek: string | null;
  barva: string;
  /** nepřítel padl / hráč zemřel */
  mrtvy: boolean;
  /** hráč na 0 HP, ještě naživu */
  bezvedomi: boolean;
  skryty: boolean;
  stavy: EfektivniStav[];
  smrt: { uspechy: number; neuspechy: number } | null;
  /** stav, kvůli kterému má rychlost 0 (Paralyzovaný, Uchopený…), jinak null */
  znehybnen: string | null;
}

/** Stavy s rychlostí 0 (pravidla 2024). */
export const STAVY_BEZ_POHYBU = ['paralyzovany', 'zkameneny', 'uchopeny', 'zadrzeny', 'bezvedomi', 'omraceny', 'neschopny'];

export function rychlostNepritele(n: Nepritel | null | undefined): number | null {
  return n ? rychlostZTextu(n.staty?.rychlost) : null;
}

export function rychlostHrace(hraci: HracVerejny[], hracId: string | null | undefined): number | null {
  if (!hracId) return null;
  const h = hraci.find((x) => String(x.id) === String(hracId));
  const r = h?.bonusy?.rychlost;
  return typeof r === 'number' && r > 0 ? r : null;
}

export function rychlostZetonuBoj(t: Token | null, n: Nepritel | null, hraci: HracVerejny[]): number {
  if (t?.rychlost) return t.rychlost;
  return rychlostNepritele(n) ?? rychlostHrace(hraci, t?.hrac) ?? VYCHOZI_RYCHLOST;
}

export function sestavitBojovniky(ini: Iniciativa, mapa: Mapa | null, nepratele: Nepritel[], hraci: HracVerejny[]): Bojovnik[] {
  const tokeny = mapa?.tokeny ?? [];
  return serazenaIniciativa(ini).map((p): Bojovnik => {
    const t = (p.tokenId && tokeny.find((x) => x.id === p.tokenId)) || null;
    const n = (p.nepritelId != null ? nepratele.find((x) => x.id === p.nepritelId) : null) ?? (t?.nepritelId != null ? nepratele.find((x) => x.id === t.nepritelId) : null) ?? null;
    let hp: number | null;
    let hpMax: number | null;
    if (t) {
      hpMax = t.hpMax ?? null;
      hp = t.hp ?? hpMax;
    } else {
      hpMax = p.hpMax ?? (n?.staty?.hp ?? null);
      hp = p.hp ?? hpMax;
    }
    const hrac = p.hrac || t?.kategorie === 'hrac';
    const smrt = p.smrt ?? null;
    const mrtvyHrac = hrac && ((smrt?.neuspechy ?? 0) >= 3 || Boolean(t?.mrtvy));
    const kat = t?.kategorie ?? (hrac ? 'hrac' : 'nepritel');
    const stavy = t && !t.mrtvy ? efektivniStavy(t) : [];
    const blok = stavy.find((s) => STAVY_BEZ_POHYBU.includes(s.def.klic));
    return {
      p,
      t,
      n,
      hrac,
      nazev: p.nazev || t?.nazev || 'Bez jména',
      hp,
      hpMax,
      ac: t?.ac ?? n?.staty?.ac ?? null,
      rychlost: blok ? 0 : rychlostZetonuBoj(t, n, hraci),
      obrazek: t?.obrazek ?? n?.obrazek ?? null,
      barva: t?.barva ?? BARVY_KATEGORII[kat],
      mrtvy: hrac ? mrtvyHrac : Boolean(t?.mrtvy) || (hp != null && hp <= 0),
      bezvedomi: hrac && !mrtvyHrac && hp != null && hp <= 0,
      skryty: p.skryta || Boolean(t?.skryty),
      stavy,
      smrt,
      znehybnen: blok ? blok.def.nazev : null,
    };
  });
}

/* ------------------------------------------------------------------ životy */

export interface ZalohaZivotu {
  tokeny: { id: string; hp: number | null; stavy: string[] | undefined; mrtvy: boolean }[];
  polozky: { id: string; hp: number | null | undefined; hpMax: number | null | undefined; smrt: PolozkaIniciativy['smrt'] }[];
}

export interface VysledekZivotu {
  tokeny: Token[] | null;
  iniciativa: Iniciativa | null;
  zapisy: string[];
  /** krátké hlášky pro PJ (padl, v bezvědomí, −8 HP…) */
  hlasky: string[];
  padliNepratele: number;
  zaloha: ZalohaZivotu;
}

/** Zranění (záporná změna) nebo léčení (kladná) více cílů najednou, s polovinou u každého zvlášť. */
export function zmenitZivoty(mapa: Mapa | null, ini: Iniciativa, cile: { b: Bojovnik; polovina: boolean }[], zmena: number, kdo: string | null): VysledekZivotu | null {
  let m = mapa;
  let nova = ini;
  const zaloha: ZalohaZivotu = { tokeny: [], polozky: [] };
  const zapisy: string[] = [];
  const hlasky: string[] = [];
  let zmenaMapy = false;
  let zmenaIni = false;
  let padli = 0;
  for (const { b, polovina } of cile) {
    let cil: CilZraneni;
    if (b.t && m?.tokeny.some((x) => x.id === b.t!.id)) {
      const t = m.tokeny.find((x) => x.id === b.t!.id)!;
      zaloha.tokeny.push({ id: t.id, hp: t.hp, stavy: t.stavy, mrtvy: t.mrtvy });
      // žeton bez uložených HP, ale se statblokem → doplň HP ze statbloku
      if (t.hp == null && t.hpMax == null && b.hpMax != null) {
        m = { ...m, tokeny: m.tokeny.map((x) => (x.id === t.id ? { ...x, hp: b.hp, hpMax: b.hpMax } : x)) };
      }
      cil = { druh: 'token', tokenId: t.id };
    } else {
      const p = nova.polozky.find((x) => x.id === b.p.id);
      if (!p) continue;
      zaloha.polozky.push({ id: p.id, hp: p.hp, hpMax: p.hpMax, smrt: p.smrt ?? null });
      if (p.hp == null && p.hpMax == null && b.hpMax != null) nova = { ...nova, polozky: nova.polozky.map((x) => (x.id === p.id ? { ...x, hp: b.hp, hpMax: b.hpMax } : x)) };
      cil = { druh: 'iniciativa', polozkaId: p.id };
    }
    const r = aplikovatZraneni(m, nova, cil, { zmena, polovina, kdo });
    if (!r) continue;
    if (r.tokeny && m) {
      m = { ...m, tokeny: r.tokeny };
      zmenaMapy = true;
      // hráč se žetonem: záchrany proti smrti drží položka iniciativy
      if (r.hrac) {
        const hp = r.nove.hp ?? 0;
        const pol = nova.polozky.find((x) => x.id === b.p.id);
        if (pol && !zaloha.polozky.some((x) => x.id === pol.id)) zaloha.polozky.push({ id: pol.id, hp: pol.hp, hpMax: pol.hpMax, smrt: pol.smrt ?? null });
        nova = { ...nova, polozky: nova.polozky.map((x) => (x.id === b.p.id ? { ...x, smrt: hp <= 0 ? x.smrt ?? { uspechy: 0, neuspechy: 0 } : null } : x)) };
        zmenaIni = true;
      }
    }
    if (r.iniciativa) {
      nova = r.iniciativa;
      zmenaIni = true;
    }
    zapisy.push(r.zapis);
    if (r.padl && !r.hrac) {
      padli += 1;
      hlasky.push(`${b.nazev} padl`);
    } else if (r.padl && r.hrac) hlasky.push(`${b.nazev} je v bezvědomí`);
    else {
      const z = r.nove.hp != null && r.predtim.hp != null ? r.nove.hp - r.predtim.hp : zmena;
      hlasky.push(`${b.nazev}: ${z < 0 ? `−${Math.abs(z)}` : `+${z}`} HP${r.nove.hp != null ? ` (${r.nove.hp}${r.nove.hpMax != null ? `/${r.nove.hpMax}` : ''})` : ''}`);
    }
  }
  if (!zapisy.length) return null;
  return { tokeny: zmenaMapy && m ? m.tokeny : null, iniciativa: zmenaIni ? nova : null, zapisy, hlasky, padliNepratele: padli, zaloha };
}

/** Vrátí životy podle zálohy. */
export function vratitZivoty(mapa: Mapa | null, ini: Iniciativa, z: ZalohaZivotu): { tokeny: Token[] | null; iniciativa: Iniciativa | null } {
  const tokeny = mapa && z.tokeny.length
    ? mapa.tokeny.map((t) => {
        const o = z.tokeny.find((x) => x.id === t.id);
        return o ? { ...t, hp: o.hp, stavy: o.stavy, mrtvy: o.mrtvy } : t;
      })
    : null;
  const iniciativa = z.polozky.length
    ? {
        ...ini,
        polozky: ini.polozky.map((p) => {
          const o = z.polozky.find((x) => x.id === p.id);
          return o ? { ...p, hp: o.hp, hpMax: o.hpMax, smrt: o.smrt } : p;
        }),
      }
    : null;
  return { tokeny, iniciativa };
}

/* ------------------------------------------------------------------ stavy a odpočty */

export function pridatStavy(tokeny: Token[], tokenId: string, klice: string[]): Token[] {
  return tokeny.map((t) => (t.id === tokenId ? klice.reduce((x, k) => prepnoutStav(x, k, true), t) : t));
}

export function odebratStav(tokeny: Token[], tokenId: string, klic: string): Token[] {
  return tokeny.map((t) => (t.id === tokenId ? prepnoutStav(t, klic, false) : t));
}

/** Odpočty navázané na žeton a stav (např. koncentrace) – při ručním sundání stavu se zruší i odpočet. */
export function odpoctyBezStavu(odpocty: Odpocet[], tokenId: string, klic: string): Odpocet[] {
  return odpocty.filter((o) => !(o.tokenId === tokenId && o.stav === klic));
}

/** Konec koncentrace: najde kouzla, na která se sesílající soustředil (odpočty „Koncentrace – X“), a jejich účinky („X – cíl“). */
export function ukoncitKoncentraci(odpocty: Odpocet[], tokenId: string): { odpocty: Odpocet[]; zrusene: Odpocet[] } {
  const vlastni = odpocty.filter((o) => o.tokenId === tokenId && o.stav === 'koncentrace');
  const kouzla = vlastni.map((o) => o.nazev.replace(/^Koncentrace – /, '')).filter(Boolean);
  const zrusene = odpocty.filter((o) => vlastni.includes(o) || kouzla.some((k) => o.nazev.startsWith(`${k} – `)));
  return { odpocty: odpocty.filter((o) => !zrusene.includes(o)), zrusene };
}

/* ------------------------------------------------------------------ cíle */

export interface InfoCile {
  b: Bojovnik;
  vzdalenost: number | null;
  viditelny: boolean;
  kryt: Kryt;
  naDosah: boolean;
}

export function popsatCile(aktivni: Bojovnik | null, bojovnici: Bojovnik[], mapa: Mapa | null, diag: StavBoje['pravidla']['diagonaly']): InfoCile[] {
  const out: InfoCile[] = [];
  for (const b of bojovnici) {
    if (aktivni && b.p.id === aktivni.p.id) continue;
    if (aktivni?.t && b.t && mapa) {
      const vz = vzdalenostZetonu(aktivni.t, b.t, mapa.mrizka, diag);
      const v = viditelnostCile(aktivni.t, b.t, mapa.steny, mapa.mrizka, mapa.podklad.sirka, mapa.podklad.vyska);
      out.push({ b, vzdalenost: vz, viditelny: v.viditelny, kryt: v.kryt, naDosah: vz <= 1 });
    } else out.push({ b, vzdalenost: null, viditelny: true, kryt: 'zadny', naDosah: false });
  }
  return out.sort((a, b) => Number(a.b.mrtvy) - Number(b.b.mrtvy) || (a.vzdalenost ?? 999) - (b.vzdalenost ?? 999));
}

export const IKONY_KRYTU: Record<Kryt, string> = { zadny: '👁', polovicni: '🛡', triCtvrtiny: '🛡🛡', uplny: '🚫' };
export const TEXT_KRYTU: Record<Kryt, string> = { zadny: 'viditelný', polovicni: 'poloviční kryt', triCtvrtiny: 'tříčtvrtinový kryt', uplny: 'mimo výhled' };
export const BARVY_KRYTU: Record<Kryt, string> = { zadny: '#86efac', polovicni: '#facc15', triCtvrtiny: '#fb923c', uplny: '#f87171' };
export { NAZVY_KRYTU };

/* ------------------------------------------------------------------ překryv tahu */

/** Dosah pohybu žetonu na tahu (zbývající políčka) – pro PJ i TV. */
export function dosahTahu(mapa: Mapa, boj: StavBoje, t: Token, rychlost: number): { dosah: VysledekDosahu; max: number; zbyva: number } | null {
  const tah = boj.tah;
  if (!tah) return null;
  const max = maxPohyb(rychlost, mapa.mrizka, tah);
  const zbyva = max - tah.ujito;
  const dosah = spocitatDosah(t.x, t.y, t.velikost, Math.max(0, zbyva), mapa.mrizka, mapa.steny, mapa.podklad.sirka, mapa.podklad.vyska, boj.pravidla.diagonaly);
  return { dosah, max, zbyva };
}

export function prekryvTahu(mapa: Mapa, boj: StavBoje, t: Token, rychlost: number, dosah: VysledekDosahu | null, tv: boolean): PrekryvBoje | null {
  const tah = boj.tah;
  if (!tah) return null;
  const max = maxPohyb(rychlost, mapa.mrizka, tah);
  const v = mapa.mrizka.velikost;
  const nad = tah.ujito > max;
  return {
    dosah: dosah && max - tah.ujito > 0 ? { body: [...dosah.policka.values()].map((p) => ({ x: p.x, y: p.y })), pole: v } : null,
    trasa: tah.trasa.length >= 2 ? tah.trasa : null,
    prekrocenoOd: nad ? indexPrekroceni(tah.trasa, max, mapa.mrizka, boj.pravidla.diagonaly) ?? Math.max(0, tah.trasa.length - 2) : null,
    popisTrasy: tah.trasa.length >= 2 ? `${tah.ujito} / ${max} polí` : null,
    odsazeniPopisu: (t.velikost * v) / 2,
    duch: !tv && tah.start && (Math.abs(tah.start.x - t.x) > 1 || Math.abs(tah.start.y - t.y) > 1) ? { x: tah.start.x, y: tah.start.y, r: (t.velikost * v) / 2, barva: t.barva } : null,
    cil: null,
  };
}
