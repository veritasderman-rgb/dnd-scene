/**
 * Vzdálenosti a pohyb na mřížce (D&D 2024) – čisté funkce bez dalších závislostí,
 * aby je mohl použít i server (api/mapa.ts) při kontrole pohybu hráčů.
 */
import type { Mrizka, PravidlaBoje, TahBoje, Token } from '../types.js';

export const VYCHOZI_RYCHLOST = 30; // stop = 9 m = 6 políček

/** Stopy na metry (D&D v češtině: 5 stop = 1,5 m). */
export const stopyNaMetry = (stopy: number) => Math.round(stopy * 0.3 * 10) / 10;
export const metryText = (stopy: number) => `${String(stopyNaMetry(stopy)).replace('.', ',')} m`;

/** Rychlost chůze ze statbloku: „30 ft., fly 60 ft.“ → 30; „9 m“ → 30. */
export function rychlostZTextu(text: string | null | undefined): number | null {
  if (!text) return null;
  const t = text.toLowerCase();
  const ft = t.match(/(\d+)\s*(ft|stop)/);
  if (ft) return Number(ft[1]);
  const m = t.match(/(\d+(?:[.,]\d+)?)\s*m\b/);
  if (m) return Math.round(Number(m[1].replace(',', '.')) / 0.3 / 5) * 5;
  const n = t.match(/(\d+)/);
  return n ? Number(n[1]) : null;
}

/** Vzdálenost dvou bodů v políčkách podle pravidla úhlopříček (zaokrouhleno na celá políčka). */
export function policka(ax: number, ay: number, bx: number, by: number, m: Mrizka, diag: PravidlaBoje['diagonaly']): number {
  const v = Math.max(1, m.velikost);
  const dx = Math.round(Math.abs(ax - bx) / v);
  const dy = Math.round(Math.abs(ay - by) / v);
  const max = Math.max(dx, dy), min = Math.min(dx, dy);
  return diag === '5-10-5' ? max + Math.floor(min / 2) : max;
}

/** Vzdálenost mezi dvěma žetony (od okraje k okraji – velcí tvorové zabírají víc políček). */
export function vzdalenostZetonu(a: Token, b: Token, m: Mrizka, diag: PravidlaBoje['diagonaly']): number {
  const v = Math.max(1, m.velikost);
  const pa = (Math.max(1, a.velikost) - 1) / 2, pb = (Math.max(1, b.velikost) - 1) / 2;
  const dx = Math.max(0, Math.round(Math.abs(a.x - b.x) / v - pa - pb));
  const dy = Math.max(0, Math.round(Math.abs(a.y - b.y) / v - pa - pb));
  const max = Math.max(dx, dy), min = Math.min(dx, dy);
  return diag === '5-10-5' ? max + Math.floor(min / 2) : max;
}

/** Délka trasy (seznam bodů) v políčkách. */
export function delkaTrasy(body: [number, number][], m: Mrizka, diag: PravidlaBoje['diagonaly']): number {
  let s = 0;
  for (let i = 1; i < body.length; i++) s += policka(body[i - 1][0], body[i - 1][1], body[i][0], body[i][1], m, diag);
  return s;
}

/** Kolik políček smí tvor v tahu ujít. */
export function maxPohyb(rychlostStop: number, m: Mrizka, tah: Pick<TahBoje, 'sprint' | 'obtiznyTeren'> | null): number {
  const naPole = Math.max(1, m.stopy || 5);
  let p = Math.floor(rychlostStop / naPole);
  if (tah?.sprint) p *= 2;
  if (tah?.obtiznyTeren) p = Math.floor(p / 2);
  return p;
}

/** Zbývající pohyb v políčkách (může být záporný = překročeno). */
export function zbyvaPohybu(rychlostStop: number, m: Mrizka, tah: TahBoje | null): number {
  return maxPohyb(rychlostStop, m, tah) - (tah?.ujito ?? 0);
}

/** Nový tah pro položku iniciativy (při posunu tahu). */
export function novyTah(polozkaId: string, token: Token | null): TahBoje {
  return {
    polozkaId,
    tokenId: token?.id ?? null,
    start: token ? { x: token.x, y: token.y } : null,
    ujito: 0,
    trasa: token ? [[token.x, token.y]] : [],
    sprint: false,
    obtiznyTeren: false,
    akce: false,
    bonusova: false,
    reakce: false,
    cil: null,
  };
}

/** Zaznamená přesun žetonu na tahu: přidá úsek trasy a přičte políčka. */
export function pridatPohyb(tah: TahBoje, x: number, y: number, m: Mrizka, diag: PravidlaBoje['diagonaly']): TahBoje {
  const posl = tah.trasa[tah.trasa.length - 1] ?? (tah.start ? [tah.start.x, tah.start.y] : [x, y]);
  const usek = policka(posl[0], posl[1], x, y, m, diag);
  return { ...tah, ujito: tah.ujito + usek, trasa: [...tah.trasa, [x, y]] };
}

/** Rozhodnutí o pohybu podle pravidel: povoleno? překročeno o kolik? */
export function posouditPohyb(
  pravidla: PravidlaBoje,
  rychlostStop: number,
  m: Mrizka,
  tah: TahBoje,
  x: number,
  y: number,
): { povoleno: boolean; prekroceno: number; nove: TahBoje } {
  const nove = pridatPohyb(tah, x, y, m, pravidla.diagonaly);
  const prekroceno = Math.max(0, nove.ujito - maxPohyb(rychlostStop, m, nove));
  const povoleno = !(pravidla.hlidatPohyb === 'blokovat' && prekroceno > 0);
  return { povoleno, prekroceno, nove };
}

