/**
 * Vzdálenosti a pohyb na mřížce (D&D 2024) – čisté funkce bez dalších závislostí,
 * aby je mohl použít i server (api/mapa.ts) při kontrole pohybu hráčů.
 */
import type { Mrizka, PravidlaBoje, TahBoje, Token } from '../types.js';

export const VYCHOZI_RYCHLOST = 30; // stop = 9 m = 6 políček

/** Stopy na metry (D&D v češtině: 5 stop = 1,5 m). */
export const stopyNaMetry = (stopy: number) => Math.round(stopy * 0.3 * 10) / 10;
export const metryText = (stopy: number) => `${String(stopyNaMetry(stopy)).replace('.', ',')} m`;

/** Jiný způsob pohybu než chůze (anglické i české názvy ze statbloků). */
const JINY_POHYB = /(^|[\s.])(fly|swim|climb|burrow|hover|let(?!\p{L})|létá|lét|plav|šplh|hrab|vznáš)/u;

/** První rychlost v úseku textu převedená na stopy (přednost mají stopy, pak metry, pak holé číslo). */
function stopyZUseku(t: string): number | null {
  const ft = t.match(/(\d+)\s*(ft|stop)/);
  if (ft) return Number(ft[1]);
  const m = t.match(/(\d+(?:[.,]\d+)?)\s*m\b/);
  if (m) return Math.round(Number(m[1].replace(',', '.')) / 0.3 / 5) * 5;
  const n = t.match(/(\d+)/);
  return n ? Number(n[1]) : null;
}

/**
 * Rychlost chůze ze statbloku: „30 ft., fly 60 ft.“ → 30; „fly 60 ft., 30 ft.“ → 30; „9 m“ → 30.
 * Tvor bez chůze (jen „fly 60 ft.“) dostane první uvedenou rychlost – je to jediný pohyb, který má.
 */
export function rychlostZTextu(text: string | null | undefined): number | null {
  if (!text) return null;
  // oddělovače pohybů: středník, závorka a čárka, která není desetinná („7,5 m“)
  const useky = text.toLowerCase().split(/[;(]|,(?!\d)/);
  let jina: number | null = null;
  for (const u of useky) {
    const stopy = stopyZUseku(u);
    if (!stopy) continue; // bez čísla, nebo chůze 0
    if (!JINY_POHYB.test(u)) return stopy;
    jina ??= stopy;
  }
  return jina;
}

export type ZpusobMereni = PravidlaBoje['diagonaly'];

/** Názvy způsobů měření (výběr v pravidlech boje a v nastavení mapy). */
export const NAZVY_MERENI: Record<ZpusobMereni, string> = {
  '5': 'Úhlopříčka = 1 pole (pravidla 2024)',
  '5-10-5': 'Střídavě 1–2–1 (5/10/5)',
  euklid: 'Skutečná vzdálenost',
  manhattan: 'Bez úhlopříček',
};
export const KRATKE_NAZVY_MERENI: Record<ZpusobMereni, string> = {
  '5': '1 pole',
  '5-10-5': '1–2–1',
  euklid: 'skutečná',
  manhattan: 'bez úhlopř.',
};
export const ZPUSOBY_MERENI: ZpusobMereni[] = ['5', '5-10-5', 'euklid', 'manhattan'];

/** Vzdálenost v políčkách z posunu o dx × dy celých políček podle způsobu měření. */
export function polickaZPosunu(dx: number, dy: number, diag: ZpusobMereni): number {
  const ax = Math.abs(dx), ay = Math.abs(dy);
  const max = Math.max(ax, ay), min = Math.min(ax, ay);
  if (diag === '5-10-5') return max + Math.floor(min / 2);
  if (diag === 'manhattan') return ax + ay;
  if (diag === 'euklid') return Math.round(Math.hypot(ax, ay));
  return max;
}

/** Vzdálenost dvou bodů v políčkách podle pravidla úhlopříček (zaokrouhleno na celá políčka). */
export function policka(ax: number, ay: number, bx: number, by: number, m: Mrizka, diag: ZpusobMereni): number {
  const v = Math.max(1, m.velikost);
  return polickaZPosunu(Math.round(Math.abs(ax - bx) / v), Math.round(Math.abs(ay - by) / v), diag);
}

/**
 * Vzdálenost mezi dvěma žetony v políčkách: od nejbližšího obsazeného pole k nejbližšímu (D&D 5e).
 * Sousedící tvorové jakékoli velikosti = 1 pole (5 stop), překrývající se = 0.
 */
export function vzdalenostZetonu(a: Token, b: Token, m: Mrizka, diag: ZpusobMereni): number {
  const v = Math.max(1, m.velikost);
  const pa = (Math.max(1, a.velikost) - 1) / 2, pb = (Math.max(1, b.velikost) - 1) / 2;
  // Žeton sudé velikosti mimo mřížku (volné umístění, změna velikosti) dává posun x,5. Půlka se zaokrouhluje dolů,
  // jinak by Math.round odečet okrajů zrušil. U přichycených žetonů je posun celé číslo.
  const osa = (px: number) => Math.max(0, Math.ceil(px / v - pa - pb - 0.5 - 1e-9));
  const dx = osa(Math.abs(a.x - b.x));
  const dy = osa(Math.abs(a.y - b.y));
  return polickaZPosunu(dx, dy, diag);
}

/** „1 pole“, „3 pole“, „5 polí“. */
export function poleText(n: number): string {
  const a = Math.abs(n);
  return `${n} ${a === 1 || (a >= 2 && a <= 4) ? 'pole' : 'polí'}`;
}

/** Délka trasy (seznam bodů) v políčkách. */
export function delkaTrasy(body: [number, number][], m: Mrizka, diag: ZpusobMereni): number {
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
export function pridatPohyb(tah: TahBoje, x: number, y: number, m: Mrizka, diag: ZpusobMereni): TahBoje {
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


/**
 * Posouzení přesunu po trase s více body (body trasy za posledním bodem tahu, poslední = cíl).
 * Každý úsek se počítá jako u pridatPohyb – klient i server tak dojdou ke stejnému součtu.
 * První bod se přeskočí, když leží na posledním bodu tahu (klient může poslat i start).
 */
export function posouditTrasu(
  pravidla: PravidlaBoje,
  rychlostStop: number,
  m: Mrizka,
  tah: TahBoje,
  body: [number, number][],
): { povoleno: boolean; prekroceno: number; nove: TahBoje } {
  let nove = tah;
  const posl = tah.trasa[tah.trasa.length - 1] ?? (tah.start ? [tah.start.x, tah.start.y] : null);
  body.forEach(([x, y], i) => {
    if (i === 0 && posl && Math.abs(posl[0] - x) < 0.5 && Math.abs(posl[1] - y) < 0.5) return;
    nove = pridatPohyb(nove, x, y, m, pravidla.diagonaly);
  });
  const prekroceno = Math.max(0, nove.ujito - maxPohyb(rychlostStop, m, nove));
  const povoleno = !(pravidla.hlidatPohyb === 'blokovat' && prekroceno > 0);
  return { povoleno, prekroceno, nove };
}

/** Kontrola trasy poslané klientem: konečná čísla, nejvýš `max` bodů. Vrací null, když je neplatná. */
export function overitTrasu(t: unknown, max = 40): [number, number][] | null {
  if (!Array.isArray(t) || t.length < 1 || t.length > max) return null;
  const out: [number, number][] = [];
  for (const b of t) {
    if (!Array.isArray(b) || b.length !== 2) return null;
    const x = Number(b[0]), y = Number(b[1]);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    out.push([x, y]);
  }
  return out;
}
