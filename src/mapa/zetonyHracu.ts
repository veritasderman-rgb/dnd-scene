import { api } from '../api';
import type { Mapa, MapaPrehled, Token } from '../types';
import { noveId } from './soubory';
import { normalizovatToken, prichytit } from './tokeny';

/** Minimum, které o hráči potřebuje žeton na mapě (Ucastnik i HracVerejny to splňují). */
export interface HracZeton {
  id: number;
  jmeno: string;
  postava: string;
  barva: string;
  zeton?: string | null;
  portret?: string | null;
}

export const nazevZetonuHrace = (h: HracZeton) => h.postava || h.jmeno || 'Hráč';

/** Obrázek na mapě: kulatý žeton postavy, jinak portrét; bez obojího kreslí mapa barevný kruh s iniciálami. */
export const obrazekZetonuHrace = (h: HracZeton) => h.zeton || h.portret || null;

/** Pole žetonu hráče bez id a pozice (pro položení z palety i z panelu Hráči). */
export function zakladZetonuHrace(h: HracZeton): Omit<Token, 'id' | 'x' | 'y'> {
  return {
    nazev: nazevZetonuHrace(h),
    obrazek: obrazekZetonuHrace(h),
    barva: h.barva || '#3b82f6',
    kategorie: 'hrac',
    velikost: 1,
    skryty: false,
    mrtvy: false,
    hp: null,
    hpMax: null,
    hpVerejne: true,
    hrac: String(h.id),
    stavy: [],
    nepritelId: null,
    ac: null,
    svetlo: null,
    videniVeTme: null,
  };
}

/**
 * Najde volný střed pro žeton nejblíž kotvě; řádek (vodorovně) se upřednostňuje před sloupcem,
 * takže se hráči řadí vedle sebe. `obsazeno` se průběžně doplňuje o nově zabraná místa.
 */
export function volneMisto(mapa: Mapa, obsazeno: { x: number; y: number }[], kotvaX: number, kotvaY: number, velikost = 1): [number, number] {
  const m = mapa.mrizka;
  const bunka = Math.max(8, m.velikost);
  const [sx, sy] = prichytit(kotvaX, kotvaY, velikost, m);
  const kandidati: { x: number; y: number; d: number }[] = [];
  const R = 14;
  for (let dy = -R; dy <= R; dy++) {
    for (let dx = -R; dx <= R; dx++) {
      const x = sx + dx * bunka;
      const y = sy + dy * bunka;
      if (x < 0 || y < 0 || x > mapa.podklad.sirka || y > mapa.podklad.vyska) continue;
      kandidati.push({ x, y, d: Math.hypot(dx + 0.01 * Math.sign(dx || 1), dy * 1.7) });
    }
  }
  kandidati.sort((a, b) => a.d - b.d);
  const volne = kandidati.find((k) => !obsazeno.some((o) => Math.hypot(o.x - k.x, o.y - k.y) < bunka * 0.9));
  return volne ? [volne.x, volne.y] : [sx, sy];
}

export interface VysledekUmisteni {
  tokeny: Token[];
  pridano: number;
  aktualizovano: number;
}

/**
 * Položí hráče na mapu: kdo tam žeton (token.hrac) už má, tomu se jen obnoví obrázek, název a barva;
 * ostatním vznikne nový žeton u středu mapy (nebo vedle hráčských žetonů), bez překryvu.
 */
export function umistitHrace(mapa: Mapa, hraci: HracZeton[]): VysledekUmisteni {
  let tokeny = mapa.tokeny.map((t) => ({ ...t }));
  let pridano = 0;
  let aktualizovano = 0;
  for (const h of hraci) {
    const klic = String(h.id);
    const i = tokeny.findIndex((t) => String(t.hrac ?? '') === klic);
    if (i >= 0) {
      tokeny[i] = { ...tokeny[i], obrazek: obrazekZetonuHrace(h), nazev: nazevZetonuHrace(h), barva: h.barva || tokeny[i].barva };
      aktualizovano++;
      continue;
    }
    const hracske = tokeny.filter((t) => t.kategorie === 'hrac' && !t.skryty);
    const kx = hracske.length ? hracske.reduce((s, t) => s + t.x, 0) / hracske.length : mapa.podklad.sirka / 2;
    const ky = hracske.length ? hracske.reduce((s, t) => s + t.y, 0) / hracske.length : mapa.podklad.vyska / 2;
    const [x, y] = volneMisto({ ...mapa, tokeny }, tokeny, kx, ky, 1);
    tokeny = [...tokeny, normalizovatToken({ ...zakladZetonuHrace(h), id: noveId(), x, y })];
    pridano++;
  }
  return { tokeny, pridano, aktualizovano };
}

/** Načte mapu, položí/aktualizuje hráče a uloží (vždy z čerstvých dat, aby se nepřepsal pohyb žetonů). */
export async function polozitNaMapu(mapaId: number, hraci: HracZeton[]): Promise<VysledekUmisteni> {
  const cerstva = await api.mapa(mapaId);
  const v = umistitHrace({ ...cerstva, tokeny: cerstva.tokeny.map((t) => normalizovatToken(t)) }, hraci);
  await api.zmenitMapu(mapaId, { tokeny: v.tokeny });
  return v;
}

/** Mapy, na kterých už má hráč žeton (pro nabídku „aktualizovat všude“). */
export async function mapySeZetonem(mapy: MapaPrehled[], hracId: number): Promise<number[]> {
  const out: number[] = [];
  for (const m of mapy) {
    try {
      const x = await api.mapa(m.id);
      if (x.tokeny.some((t) => String(t.hrac ?? '') === String(hracId))) out.push(m.id);
    } catch (err) {
      console.warn('Mapu se nepodařilo načíst, přeskakuji ji', err);
      /* mapa se nenačetla – přeskočit */
    }
  }
  return out;
}

/** Přepíše obrázek, název a barvu žetonů hráče na zadaných mapách. Vrací počet upravených map. */
export async function obnovitZetonHrace(mapaIds: number[], h: HracZeton): Promise<number> {
  let n = 0;
  for (const id of mapaIds) {
    const x = await api.mapa(id);
    let zmeneno = false;
    const tokeny = x.tokeny.map((t) => {
      if (String(t.hrac ?? '') !== String(h.id)) return t;
      zmeneno = true;
      return { ...t, obrazek: obrazekZetonuHrace(h), nazev: nazevZetonuHrace(h), barva: h.barva || t.barva };
    });
    if (zmeneno) {
      await api.zmenitMapu(id, { tokeny });
      n++;
    }
  }
  return n;
}
