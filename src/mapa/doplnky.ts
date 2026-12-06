/**
 * Doplňky mapy: šablony dosahu (AoE), mapa světa s trasou a cestovní tempo.
 * Geometrie je v pixelech podkladu; velikosti šablon ve stopách (přepočet přes mřížku).
 */
import { vychoziDoplnky } from '../types';
import type { DoplnkyMapy, EfektNaMape, Mrizka, SablonaDosahu, Stena, Token, TrasaMapy, ZonaZvuku } from '../types';
import { blokujiciUsecky, type Usecka } from './vyhled';
import { normalizovatEfekt, normalizovatZonu } from './efekty';

export type TvarSablony = SablonaDosahu['tvar'];

export const NAZVY_TVARU: Record<TvarSablony, string> = {
  kruh: 'Kruh / koule',
  kuzel: 'Kužel',
  cara: 'Čára',
  ctverec: 'Krychle / čtverec',
};

export const BARVY_SABLON = ['#ef4444', '#f97316', '#facc15', '#22c55e', '#38bdf8', '#a855f7', '#e5e7eb'];

export interface PresetSablony {
  nazev: string;
  tvar: TvarSablony;
  velikost: number;
  sirka?: number;
  barva: string;
}

export const PRESETY_SABLON: PresetSablony[] = [
  { nazev: 'Ohnivá koule 20 ft', tvar: 'kruh', velikost: 20, barva: '#f97316' },
  { nazev: 'Hromová vlna 15 ft krychle', tvar: 'ctverec', velikost: 15, barva: '#38bdf8' },
  { nazev: 'Paprsek 60×5', tvar: 'cara', velikost: 60, sirka: 5, barva: '#facc15' },
  { nazev: 'Dech draka 30 ft kužel', tvar: 'kuzel', velikost: 30, barva: '#ef4444' },
  { nazev: 'Kužel chladu 60 ft', tvar: 'kuzel', velikost: 60, barva: '#7dd3fc' },
  { nazev: 'Mrak smrti 20 ft', tvar: 'kruh', velikost: 20, barva: '#84cc16' },
];

/** Pravidlo zásahu (D&D 2024: tvor je zasažen, když je v oblasti kterákoli část políčka, které zabírá). */
export const PRAVIDLO_ZASAHU =
  'Žeton je zasažen, když je v oblasti aspoň jedno jeho políčko: počítá se, když v ní leží střed políčka nebo aspoň polovina jeho plochy. ' +
  'Vychází z pravidla D&D 2024 „zasažen je tvor, jehož políčko oblast zasahuje“ – jen tečné dotyky rohů se nepočítají, ať se šablona neroztahuje přes půl mapy.';

/** Polovina vrcholového úhlu kužele D&D: šířka v libovolné vzdálenosti = vzdálenost → atan(1/2) ≈ 26,57° (celkem ≈ 53°). */
export const POLOUHEL_KUZELE = Math.atan(0.5);

const cislo = (v: unknown, z: number) => (typeof v === 'number' && Number.isFinite(v) ? v : z);

/* ------------------------------------------------------------------ normalizace */

export function normalizovatSablonu(s: Partial<SablonaDosahu> | null | undefined): SablonaDosahu | null {
  if (!s || typeof s !== 'object') return null;
  const tvar: TvarSablony = s.tvar === 'kuzel' || s.tvar === 'cara' || s.tvar === 'ctverec' ? s.tvar : 'kruh';
  return {
    id: String(s.id ?? Math.random().toString(36).slice(2)),
    tvar,
    x: cislo(s.x, 0),
    y: cislo(s.y, 0),
    velikost: Math.max(1, Math.min(2000, cislo(s.velikost, 20))),
    ...(tvar === 'cara' ? { sirka: Math.max(1, Math.min(500, cislo(s.sirka, 5))) } : {}),
    uhel: cislo(s.uhel, 0),
    barva: typeof s.barva === 'string' && s.barva ? s.barva : '#ef4444',
    nazev: typeof s.nazev === 'string' ? s.nazev : '',
    verejna: s.verejna !== false,
  };
}

export function normalizovatTrasu(t: Partial<TrasaMapy> | null | undefined): TrasaMapy | null {
  if (!t || typeof t !== 'object' || !Array.isArray(t.body)) return null;
  const body = t.body
    .filter((b) => b && Number.isFinite(b.x) && Number.isFinite(b.y))
    .map((b) => ({ x: b.x, y: b.y, popis: typeof b.popis === 'string' ? b.popis : '', ...(typeof b.den === 'string' && b.den ? { den: b.den } : {}) }));
  return { body, barva: typeof t.barva === 'string' && t.barva ? t.barva : BARVA_TRASY, verejna: t.verejna !== false };
}

export function normalizovatPatro(p: unknown): NonNullable<DoplnkyMapy['patro']> | null {
  if (!p || typeof p !== 'object') return null;
  const x = p as Partial<NonNullable<DoplnkyMapy['patro']>>;
  const skupina = typeof x.skupina === 'string' ? x.skupina.trim().slice(0, 80) : '';
  if (!skupina) return null;
  return { skupina, nazev: typeof x.nazev === 'string' ? x.nazev.trim().slice(0, 60) : '', poradi: cislo(x.poradi, 0) };
}

export function normalizovatDoplnky(d: Partial<DoplnkyMapy> | null | undefined): DoplnkyMapy {
  const z = { ...vychoziDoplnky, ...(d ?? {}) };
  return {
    svet: Boolean(z.svet),
    sablony: (Array.isArray(z.sablony) ? z.sablony : []).map((s) => normalizovatSablonu(s)).filter((s): s is SablonaDosahu => !!s),
    trasa: normalizovatTrasu(z.trasa),
    milNaPole: typeof z.milNaPole === 'number' && z.milNaPole > 0 ? z.milNaPole : null,
    patro: normalizovatPatro(z.patro),
    zony: (Array.isArray(z.zony) ? z.zony : []).map((x) => normalizovatZonu(x)).filter((x): x is ZonaZvuku => !!x),
    efekty: (Array.isArray(z.efekty) ? z.efekty : []).map((x) => normalizovatEfekt(x)).filter((x): x is EfektNaMape => !!x),
    svetloDne: Boolean(z.svetloDne),
    mihotani: z.mihotani !== false,
  };
}

export const BARVA_TRASY = '#e8c06a';

/* ------------------------------------------------------------------ geometrie šablon */

/** Stopy → pixely podkladu. */
export function stopyNaPx(ft: number, m: Mrizka) {
  return (ft / (m.stopy || 5)) * m.velikost;
}
export function pxNaStopy(px: number, m: Mrizka) {
  return (px / m.velikost) * (m.stopy || 5);
}

/** Délka šablony v px (poloměr kruhu, délka kužele / čáry, strana čtverce). */
export function delkaPx(s: SablonaDosahu, m: Mrizka) {
  return stopyNaPx(s.velikost, m);
}

/** Leží bod (px podkladu) v šabloně? */
export function bodVSablone(s: SablonaDosahu, m: Mrizka, px: number, py: number, rezerva = 0): boolean {
  const L = delkaPx(s, m);
  const dx = px - s.x;
  const dy = py - s.y;
  if (s.tvar === 'kruh') return dx * dx + dy * dy <= (L + rezerva) * (L + rezerva);
  const c = Math.cos(s.uhel);
  const sn = Math.sin(s.uhel);
  const u = dx * c + dy * sn; // podél směru
  const v = -dx * sn + dy * c; // napříč
  if (s.tvar === 'kuzel') return u >= -rezerva && u <= L + rezerva && Math.abs(v) <= u * Math.tan(POLOUHEL_KUZELE) + rezerva;
  const pul = s.tvar === 'cara' ? stopyNaPx(s.sirka ?? 5, m) / 2 : L / 2;
  return u >= -rezerva && u <= L + rezerva && Math.abs(v) <= pul + rezerva;
}

/** Obrys šablony jako mnohoúhelník (u kruhu null – kreslí se obloukem). */
export function obrysSablony(s: SablonaDosahu, m: Mrizka): [number, number][] | null {
  if (s.tvar === 'kruh') return null;
  const L = delkaPx(s, m);
  const c = Math.cos(s.uhel);
  const sn = Math.sin(s.uhel);
  const bod = (u: number, v: number): [number, number] => [s.x + u * c - v * sn, s.y + u * sn + v * c];
  if (s.tvar === 'kuzel') {
    const w = L * Math.tan(POLOUHEL_KUZELE);
    return [bod(0, 0), bod(L, -w), bod(L, w)];
  }
  const pul = s.tvar === 'cara' ? stopyNaPx(s.sirka ?? 5, m) / 2 : L / 2;
  return [bod(0, -pul), bod(L, -pul), bod(L, pul), bod(0, pul)];
}

/** Úchyt pro otočení / změnu velikosti: konec šablony ve směru (u kruhu bod na obvodu). */
export function uchytKonce(s: SablonaDosahu, m: Mrizka): [number, number] {
  const L = delkaPx(s, m);
  return [s.x + Math.cos(s.uhel) * L, s.y + Math.sin(s.uhel) * L];
}

/** Hranice šablony (pro rychlé vyřazení žetonů). */
function obalSablony(s: SablonaDosahu, m: Mrizka) {
  const o = obrysSablony(s, m);
  if (!o) {
    const L = delkaPx(s, m);
    return { x0: s.x - L, y0: s.y - L, x1: s.x + L, y1: s.y + L };
  }
  return {
    x0: Math.min(...o.map((b) => b[0])),
    y0: Math.min(...o.map((b) => b[1])),
    x1: Math.max(...o.map((b) => b[0])),
    y1: Math.max(...o.map((b) => b[1])),
  };
}

const VZORKU = 6;

/** Zdi mapy pro plošná kouzla: kdo má od počátku šablony úplný kryt (zeď, zavřené dveře), zasažen není. */
export interface PrekazkySablony { steny: Stena[]; sirka: number; vyska: number }

function protina(ax: number, ay: number, bx: number, by: number, u: Usecka): boolean {
  const d = (bx - ax) * (u.by - u.ay) - (by - ay) * (u.bx - u.ax);
  if (Math.abs(d) < 1e-9) return false;
  const t = ((u.ax - ax) * (u.by - u.ay) - (u.ay - ay) * (u.bx - u.ax)) / d;
  const q = ((u.ax - ax) * (by - ay) - (u.ay - ay) * (bx - ax)) / d;
  return t > 1e-3 && t < 1 - 1e-3 && q >= 0 && q <= 1;
}

/** Je žeton od počátku šablony úplně za zdí? (čáry z počátku do středu a 4 rohů žetonu – všechny zablokované) */
function zaZdi(s: SablonaDosahu, t: Token, m: Mrizka, usecky: Usecka[]): boolean {
  const pul = (Math.max(1, t.velikost) * Math.max(1, m.velikost)) / 2 - 1;
  const body: [number, number][] = [[t.x, t.y], [t.x - pul, t.y - pul], [t.x + pul, t.y - pul], [t.x - pul, t.y + pul], [t.x + pul, t.y + pul]];
  return body.every(([bx, by]) => usecky.some((u) => protina(s.x, s.y, bx, by, u)));
}

/**
 * Žetony zasažené šablonou. Každý žeton zabírá velikost × velikost políček (Drobný ½ = jedno menší políčko);
 * políčko se počítá, když v oblasti leží jeho střed nebo aspoň 50 % plochy (vzorkováno mřížkou 6 × 6 bodů).
 * Mrtvé žetony se vynechávají.
 */
export function zasazeneTokeny(s: SablonaDosahu, tokeny: Token[], m: Mrizka, prekazky?: PrekazkySablony | null): Token[] {
  const obal = obalSablony(s, m);
  const usecky = prekazky?.steny.length ? blokujiciUsecky(prekazky.steny, prekazky.sirka, prekazky.vyska).slice(0, -4) : null;
  const out: Token[] = [];
  for (const t of tokeny) {
    if (t.mrtvy) continue;
    if (usecky && zaZdi(s, t, m, usecky)) continue;
    const vel = t.velikost * m.velikost; // strana obsazeného čtverce v px
    const x0 = t.x - vel / 2;
    const y0 = t.y - vel / 2;
    if (x0 > obal.x1 || y0 > obal.y1 || x0 + vel < obal.x0 || y0 + vel < obal.y0) continue;
    const n = Math.max(1, Math.round(t.velikost));
    const bunka = vel / n;
    let zasazen = false;
    for (let i = 0; i < n && !zasazen; i++) {
      for (let j = 0; j < n && !zasazen; j++) {
        const bx = x0 + i * bunka;
        const by = y0 + j * bunka;
        if (bodVSablone(s, m, bx + bunka / 2, by + bunka / 2, 0.01)) {
          zasazen = true;
          break;
        }
        let uvnitr = 0;
        for (let a = 0; a < VZORKU; a++) {
          for (let b = 0; b < VZORKU; b++) {
            if (bodVSablone(s, m, bx + ((a + 0.5) / VZORKU) * bunka, by + ((b + 0.5) / VZORKU) * bunka, 0.01)) uvnitr++;
          }
        }
        if (uvnitr * 2 >= VZORKU * VZORKU) zasazen = true;
      }
    }
    if (zasazen) out.push(t);
  }
  return out;
}

/** Popisek velikosti šablony („20 ft“, „60 × 5 ft“). */
export function popisVelikosti(s: Pick<SablonaDosahu, 'tvar' | 'velikost' | 'sirka'>) {
  const f = (v: number) => v.toLocaleString('cs-CZ', { maximumFractionDigits: 1 });
  if (s.tvar === 'cara') return `${f(s.velikost)} × ${f(s.sirka ?? 5)} ft`;
  if (s.tvar === 'kruh') return `r ${f(s.velikost)} ft`;
  return `${f(s.velikost)} ft`;
}

/* ------------------------------------------------------------------ mapa světa a cestování */

/** Cestovní tempo D&D 2024 (míle za den). */
export const TEMPA = [
  { klic: 'pomale', nazev: 'Pomalé', mil: 18 },
  { klic: 'normalni', nazev: 'Normální', mil: 24 },
  { klic: 'rychle', nazev: 'Rychlé', mil: 30 },
] as const;

export const VYCHOZI_MIL_NA_POLE = 6;

export function milNaPole(d: DoplnkyMapy) {
  return d.milNaPole && d.milNaPole > 0 ? d.milNaPole : VYCHOZI_MIL_NA_POLE;
}

/** Vzdálenost v mílích (mapa světa měří vzdušnou čarou). */
export function vzdalenostMil(dx: number, dy: number, m: Mrizka, d: DoplnkyMapy) {
  return (Math.hypot(dx, dy) / m.velikost) * milNaPole(d);
}

export function delkaTrasyPx(t: TrasaMapy | null) {
  if (!t) return 0;
  let s = 0;
  for (let i = 1; i < t.body.length; i++) s += Math.hypot(t.body[i].x - t.body[i - 1].x, t.body[i].y - t.body[i - 1].y);
  return s;
}

const cz = (v: number, des = 1) => v.toLocaleString('cs-CZ', { maximumFractionDigits: des });

export function textMil(mil: number) {
  const v = mil >= 100 ? Math.round(mil) : Math.round(mil * 10) / 10;
  const n = Math.abs(v);
  const slovo = !Number.isInteger(v) ? 'míle' : n === 1 ? 'míle' : n >= 2 && n <= 4 ? 'míle' : 'mil';
  return `${cz(v)} ${slovo}`;
}

/** „1 den“, „2 dny“, „2,5 dne“, „5 dní“ */
export function textDni(dni: number) {
  if (dni < 0.05) return 'méně než den';
  const v = dni >= 10 ? Math.round(dni) : Math.round(dni * 10) / 10;
  if (!Number.isInteger(v)) return `${cz(v)} dne`;
  if (v === 1) return '1 den';
  if (v >= 2 && v <= 4) return `${v} dny`;
  return `${v} dní`;
}

/** „≈ 2,5 dne normálním tempem“ */
export function textCesty(mil: number) {
  return `≈ ${textDni(mil / 24)} normálním tempem`;
}
