/**
 * Atmosféra mapy: animované efekty položené na mapu (runa, portál, magický kruh, oheň, mlha, záře, vlastní obrázek),
 * den a noc podle herního času (tma s průhledy světel žetonů a efektů), zvukové zóny.
 * Kreslí se v souřadnicích obrazovky (CSS px × dpr), geometrie je v pixelech podkladu.
 */
import type { EfektNaMape, Mapa, Mrizka, Token, ZonaZvuku } from '../types';
import type { Kamera } from './kamera';
import { obrazek } from './obrazky';
import { bodVPolygonu, stopyNaPx } from './vyhled';

export type VestavenyEfekt = NonNullable<EfektNaMape['vestaveny']>;
export type AnimaceEfektu = EfektNaMape['animace'];

export const VESTAVENE_EFEKTY: { klic: VestavenyEfekt; nazev: string; barva: string; animace: AnimaceEfektu; velikost: number }[] = [
  { klic: 'runa', nazev: 'Runa', barva: '#7dd3fc', animace: 'pulz', velikost: 2 },
  { klic: 'portal', nazev: 'Portál', barva: '#a855f7', animace: 'rotace', velikost: 2 },
  { klic: 'kruh', nazev: 'Magický kruh', barva: '#f0cf7e', animace: 'rotace', velikost: 3 },
  { klic: 'ohen', nazev: 'Oheň', barva: '#f97316', animace: 'plamen', velikost: 1 },
  { klic: 'mlha', nazev: 'Mlha', barva: '#cbd5e1', animace: 'pulz', velikost: 3 },
  { klic: 'zare', nazev: 'Záře', barva: '#fde68a', animace: 'pulz', velikost: 2 },
];

export const NAZVY_ANIMACI: Record<AnimaceEfektu, string> = { pulz: 'Pulz', rotace: 'Rotace', plamen: 'Plamen', zadna: 'Žádná' };
export const BARVY_EFEKTU = ['#7dd3fc', '#a855f7', '#f0cf7e', '#f97316', '#ef4444', '#22c55e', '#cbd5e1', '#fde68a'];

/** Barva zvukových zón v pohledu PJ. */
export const BARVA_ZONY = '#2dd4bf';

const cislo = (v: unknown, z: number) => (typeof v === 'number' && Number.isFinite(v) ? v : z);

export function nazevEfektu(e: Pick<EfektNaMape, 'vestaveny' | 'nazev' | 'obrazek'>) {
  if (e.nazev.trim()) return e.nazev.trim();
  if (e.vestaveny) return VESTAVENE_EFEKTY.find((x) => x.klic === e.vestaveny)?.nazev ?? 'Efekt';
  return 'Obrázek';
}

export function normalizovatEfekt(e: Partial<EfektNaMape> | null | undefined): EfektNaMape | null {
  if (!e || typeof e !== 'object') return null;
  const vestaveny = VESTAVENE_EFEKTY.some((x) => x.klic === e.vestaveny) ? (e.vestaveny as VestavenyEfekt) : null;
  const obr = typeof e.obrazek === 'string' && e.obrazek.trim() ? e.obrazek.trim() : null;
  const animace: AnimaceEfektu = e.animace === 'rotace' || e.animace === 'plamen' || e.animace === 'zadna' ? e.animace : 'pulz';
  return {
    id: String(e.id ?? Math.random().toString(36).slice(2)),
    nazev: typeof e.nazev === 'string' ? e.nazev.slice(0, 80) : '',
    x: cislo(e.x, 0),
    y: cislo(e.y, 0),
    velikost: Math.max(0.25, Math.min(40, cislo(e.velikost, 2))),
    obrazek: vestaveny ? null : obr,
    vestaveny: vestaveny ?? (obr ? null : 'runa'),
    animace,
    barva: typeof e.barva === 'string' && /^#[0-9a-f]{3,8}$/i.test(e.barva) ? e.barva : '#7dd3fc',
    verejny: e.verejny !== false,
  };
}

export function normalizovatZonu(z: Partial<ZonaZvuku> | null | undefined): ZonaZvuku | null {
  if (!z || typeof z !== 'object' || !Array.isArray(z.body)) return null;
  const body = z.body.filter((v) => typeof v === 'number' && Number.isFinite(v));
  if (body.length < 6 || body.length % 2) return null;
  return {
    id: String(z.id ?? Math.random().toString(36).slice(2)),
    nazev: typeof z.nazev === 'string' ? z.nazev.slice(0, 80) : '',
    body,
    zdroj: typeof z.zdroj === 'string' ? z.zdroj.trim() : '',
    hlasitost: Math.max(0, Math.min(100, Math.round(cislo(z.hlasitost, 60)))),
  };
}

/* ------------------------------------------------------------------ zvukové zóny */

/** Žetony hráčů, které se počítají do zón (viditelné, živé). */
const jeHracVZone = (t: Token) => t.kategorie === 'hrac' && !t.skryty && !t.mrtvy;

/** Zóny, ve kterých stojí aspoň jeden viditelný hráčský žeton (střed žetonu v mnohoúhelníku). */
export function aktivniZony(mapa: Pick<Mapa, 'tokeny' | 'doplnky'> | null): ZonaZvuku[] {
  const zony = mapa?.doplnky?.zony ?? [];
  if (!zony.length) return [];
  const hraci = mapa!.tokeny.filter(jeHracVZone);
  if (!hraci.length) return [];
  return zony.filter((z) => z.zdroj && hraci.some((t) => bodVPolygonu(t.x, t.y, z.body)));
}

export function stredZony(body: number[]): [number, number] {
  // těžiště mnohoúhelníku (pro nekonvexní tvary aspoň průměr, když plocha vyjde nulová)
  let a = 0;
  let cx = 0;
  let cy = 0;
  const n = body.length / 2;
  for (let i = 0; i < n; i++) {
    const x0 = body[i * 2];
    const y0 = body[i * 2 + 1];
    const x1 = body[((i + 1) % n) * 2];
    const y1 = body[((i + 1) % n) * 2 + 1];
    const f = x0 * y1 - x1 * y0;
    a += f;
    cx += (x0 + x1) * f;
    cy += (y0 + y1) * f;
  }
  if (Math.abs(a) < 1e-6) {
    let sx = 0;
    let sy = 0;
    for (let i = 0; i < n; i++) {
      sx += body[i * 2];
      sy += body[i * 2 + 1];
    }
    return [sx / n, sy / n];
  }
  return [cx / (3 * a), cy / (3 * a)];
}

/* ------------------------------------------------------------------ šum a mihotání */

export function hashText(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10000) / 10000;
}

const hladke = (t: number) => t * t * (3 - 2 * t);
function hodnota(i: number, seed: number) {
  const x = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453;
  return (x - Math.floor(x)) * 2 - 1;
}
/** Hladký 1D šum v rozsahu −1…1 (dvě oktávy). */
export function sum(t: number, seed = 0): number {
  const o = (u: number, s: number) => {
    const i = Math.floor(u);
    const f = u - i;
    return hodnota(i, s) + (hodnota(i + 1, s) - hodnota(i, s)) * hladke(f);
  };
  return o(t, seed) * 0.7 + o(t * 2.3 + 17, seed + 3.1) * 0.3;
}

/** Činitel mihotání 1 ± 6 % (čas v ms). */
export function mihot(cas: number, seed: number, sila = 0.06) {
  return 1 + sum(cas / 1000 * 2.2, seed * 97) * sila;
}

/* ------------------------------------------------------------------ barvy */

function rgb(hex: string): [number, number, number] {
  let h = hex.replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h.slice(0, 6), 16);
  if (!Number.isFinite(n)) return [200, 200, 200];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function ztmavit(hex: string, f: number) {
  if (f <= 0) return hex;
  const [r, g, b] = rgb(hex);
  const m = (v: number) => Math.round(v * (1 - Math.min(1, f))).toString(16).padStart(2, '0');
  return `#${m(r)}${m(g)}${m(b)}`;
}
function c(hex: string, a: number, svetleji = 0) {
  const [r, g, b] = rgb(hex);
  const m = (v: number) => Math.round(v + (255 - v) * svetleji);
  return `rgba(${m(r)},${m(g)},${m(b)},${Math.max(0, Math.min(1, a))})`;
}

/* ------------------------------------------------------------------ kreslení efektů */

export interface ZakladEfektu {
  kamera: Kamera;
  dpr: number;
  mrizka: Mrizka;
  cas: number;
  /** mihotání plamenů (DoplnkyMapy.mihotani) */
  mihotani: boolean;
  /** síla tmy 0–1 (den a noc) – mlha se v noci ztmaví, ať nesvítí */
  tma?: number;
}

/** Potřebuje efekt animaci (překreslování každý snímek)? */
export function efektAnimuje(e: EfektNaMape, mihotani = true) {
  if (e.obrazek && /\.gif(\?|#|$)/i.test(e.obrazek)) return true;
  if (e.animace !== 'zadna') return true;
  // oheň a mlha se hýbou i bez zvolené animace (jemně)
  return (e.vestaveny === 'ohen' && mihotani) || e.vestaveny === 'mlha' || e.vestaveny === 'portal';
}

/**
 * Nakreslí efekty (už vyfiltrované podle režimu). Průhlednost podle id (soukromé v pohledu PJ 0,5).
 */
export function kreslitEfekty(
  ctx: CanvasRenderingContext2D,
  efekty: EfektNaMape[],
  z: ZakladEfektu,
  o: { pruhlednost?: (e: EfektNaMape) => number; vybrany?: string | null; sirka: number; vyska: number },
) {
  const { kamera: k, dpr } = z;
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  for (const e of efekty) {
    const cx = e.x * k.zoom + k.x;
    const cy = e.y * k.zoom + k.y;
    const r = (e.velikost * z.mrizka.velikost * k.zoom) / 2;
    if (r < 0.5 || cx + r * 1.4 < 0 || cy + r * 1.6 < 0 || cx - r * 1.4 > o.sirka || cy - r * 1.4 > o.vyska) continue;
    const a = o.pruhlednost ? o.pruhlednost(e) : 1;
    if (a <= 0) continue;
    ctx.save();
    ctx.globalAlpha = a;
    kreslitEfekt(ctx, e, cx, cy, r, z);
    ctx.restore();
    if (o.vybrany === e.id) {
      ctx.save();
      ctx.setLineDash([6, 4]);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.beginPath();
      ctx.arc(cx, cy, r + 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#f0cf7e';
      ctx.beginPath();
      ctx.arc(cx, cy, r + 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(cx, cy, 4, 0, Math.PI * 2);
      ctx.fillStyle = '#f0cf7e';
      ctx.fill();
      ctx.restore();
    }
  }
  ctx.restore();
}

function kreslitEfekt(ctx: CanvasRenderingContext2D, e: EfektNaMape, cx: number, cy: number, r: number, z: ZakladEfektu) {
  const t = z.cas / 1000;
  const seed = hashText(e.id);
  const rot = e.animace === 'rotace' ? t * (e.vestaveny === 'portal' ? 1.1 : 0.35) : 0;
  const puls = e.animace === 'pulz' ? 0.8 + 0.2 * Math.sin(t * Math.PI * 1.2 + seed * 6.28) : 1;
  const plamen = e.animace === 'plamen' ? 1 + 0.07 * sum(t * 3, seed * 50) : 1;

  if (!e.vestaveny) {
    const img = jeGif(e.obrazek) ? gifSnimek(e.obrazek!, z.cas) : obrazek(e.obrazek);
    if (!img) {
      // obrázek se ještě načítá – jemný zástupný kroužek
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.strokeStyle = c(e.barva, 0.5);
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.setLineDash([]);
      return;
    }
    const m = Math.max(img.w, img.h);
    const w = ((img.w / m) * 2 * r) * (e.animace === 'pulz' ? 0.94 + 0.06 * puls : 1);
    const h = ((img.h / m) * 2 * r) * plamen;
    ctx.translate(cx, cy);
    if (rot) ctx.rotate(rot);
    if (e.animace === 'pulz') ctx.globalAlpha *= 0.75 + 0.25 * puls;
    ctx.drawImage(img.zdroj, -w / 2, -h / 2 - (h - (img.h / m) * 2 * r) / 2, w, h);
    return;
  }

  switch (e.vestaveny) {
    case 'runa':
      return kreslitRunu(ctx, cx, cy, r, e.barva, rot, puls, plamen);
    case 'portal':
      return kreslitPortal(ctx, cx, cy, r, e.barva, e.animace === 'zadna' ? 0 : rot || t * 0.9, puls, plamen, t, seed);
    case 'kruh':
      return kreslitKruh(ctx, cx, cy, r, e.barva, rot, puls);
    case 'ohen':
      return kreslitOhen(ctx, cx, cy, r, e.barva, t, seed, e.animace === 'zadna' ? (z.mihotani ? 0.35 : 0) : z.mihotani || e.animace === 'plamen' ? 1 : 0.35, puls);
    case 'mlha':
      return kreslitMlhu(ctx, cx, cy, r, ztmavit(e.barva, (z.tma ?? 0) * 0.8), t, seed, puls, rot);
    case 'zare':
      return kreslitZari(ctx, cx, cy, r, e.barva, puls * plamen);
  }
}

/* ------------------------------------------------------------------ animované GIFy */

const jeGif = (url: string | null | undefined) => !!url && /\.gif(\?|#|$)/i.test(url);

/**
 * Plátno kreslí z animovaného GIFu vždy jen první snímek (tak to chce specifikace HTML). Snímky proto
 * dekódujeme přes WebCodecs ImageDecoder (Chrome, Edge) a kreslíme ten, který odpovídá času. Jde to jen
 * u obrázků, jejichž server povolí CORS (Giphy, Imgur, Wikimedia…); jinak zůstane první snímek.
 */
interface ZaznamGifu {
  stav: 'nacita' | 'ok' | 'chyba';
  snimky: { bmp: ImageBitmap; konec: number }[];
  delka: number;
  w: number;
  h: number;
}
const gify = new Map<string, ZaznamGifu>();
const MAX_SNIMKU = 300;

interface DekoderObrazku {
  tracks: { ready: Promise<void>; selectedTrack: { frameCount: number } | null };
  completed: Promise<void>;
  decode(o: { frameIndex: number }): Promise<{ image: CanvasImageSource & { duration: number | null; close(): void; displayWidth: number; displayHeight: number } }>;
  close(): void;
}

async function nacistGif(url: string, z: ZaznamGifu) {
  try {
    const Dekoder = (window as unknown as { ImageDecoder?: new (o: { data: ArrayBuffer; type: string }) => DekoderObrazku }).ImageDecoder;
    if (!Dekoder) throw new Error('ImageDecoder není k dispozici');
    const r = await fetch(url, { mode: 'cors' });
    if (!r.ok) throw new Error(String(r.status));
    const data = await r.arrayBuffer();
    const dek = new Dekoder({ data, type: 'image/gif' });
    await dek.tracks.ready;
    await dek.completed;
    const n = Math.min(MAX_SNIMKU, dek.tracks.selectedTrack?.frameCount ?? 1);
    let cas = 0;
    for (let i = 0; i < n; i++) {
      const { image } = await dek.decode({ frameIndex: i });
      const bmp = await createImageBitmap(image);
      // prohlížeče berou příliš krátké snímky jako 100 ms
      const trvani = image.duration && image.duration >= 20000 ? image.duration / 1000 : 100;
      cas += trvani;
      z.snimky.push({ bmp, konec: cas });
      z.w = image.displayWidth;
      z.h = image.displayHeight;
      image.close();
    }
    dek.close();
    z.delka = cas;
    z.stav = z.snimky.length ? 'ok' : 'chyba';
  } catch (err) {
    console.warn('Snímky animovaného obrázku se nepodařilo dekódovat', err);
    z.stav = 'chyba';
  }
}

function gifSnimek(url: string, casMs: number): { zdroj: CanvasImageSource; w: number; h: number } | null {
  let z = gify.get(url);
  if (!z) {
    z = { stav: 'nacita', snimky: [], delka: 0, w: 0, h: 0 };
    gify.set(url, z);
    void nacistGif(url, z);
  }
  if (z.stav !== 'ok' || z.delka <= 0) return obrazek(url); // zatím / jinak první snímek
  const t = casMs % z.delka;
  let lo = 0;
  let hi = z.snimky.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (z.snimky[mid].konec <= t) lo = mid + 1;
    else hi = mid;
  }
  return { zdroj: z.snimky[lo].bmp, w: z.w, h: z.h };
}

function zare(ctx: CanvasRenderingContext2D, cx: number, cy: number, r0: number, r1: number, barva: string, a: number) {
  const g = ctx.createRadialGradient(cx, cy, Math.max(0, r0), cx, cy, Math.max(r0 + 0.1, r1));
  g.addColorStop(0, c(barva, a));
  g.addColorStop(1, c(barva, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, r1, 0, Math.PI * 2);
  ctx.fill();
}

/** Tahy run (znaky v kruhu): úsečky v jednotkovém čtverci −1…1. */
const ZNAKY: number[][] = [
  [0, -1, 0, 1, 0, -0.2, 0.7, -0.8],
  [-0.6, -1, -0.6, 1, -0.6, -0.3, 0.6, 0.4],
  [0, -1, 0, 1, -0.7, -0.4, 0.7, 0.4],
  [-0.6, 1, 0, -1, 0, -1, 0.6, 1, -0.3, 0.2, 0.3, 0.2],
  [-0.5, -1, -0.5, 1, -0.5, -1, 0.5, -0.3, 0.5, -0.3, -0.5, 0.4],
  [0, -1, 0, 1, -0.6, -0.6, 0.6, -0.6, -0.6, 0.3, 0.6, 0.3],
  [-0.6, -1, 0.6, 1, 0.6, -1, -0.6, 1],
  [0, -1, -0.6, 0, -0.6, 0, 0, 1, 0, 1, 0.6, 0, 0.6, 0, 0, -1],
];

function kreslitRunu(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, barva: string, rot: number, puls: number, plamen: number) {
  r *= plamen;
  ctx.globalCompositeOperation = 'lighter';
  zare(ctx, cx, cy, r * 0.5, r * 1.15, barva, 0.28 * puls);
  ctx.globalCompositeOperation = 'source-over';
  ctx.shadowColor = c(barva, 0.95);
  ctx.shadowBlur = Math.max(4, r * 0.18) * puls;
  ctx.strokeStyle = c(barva, 0.9, 0.35);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(1, r * 0.045);
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.93, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = Math.max(0.8, r * 0.025);
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.7, 0, Math.PI * 2);
  ctx.stroke();
  // znaky mezi kruhy
  const n = 10;
  const rr = r * 0.815;
  const s = r * 0.075;
  ctx.lineWidth = Math.max(0.8, r * 0.028);
  for (let i = 0; i < n; i++) {
    const u = rot + (i / n) * Math.PI * 2;
    const x = cx + Math.cos(u) * rr;
    const y = cy + Math.sin(u) * rr;
    const z = ZNAKY[i % ZNAKY.length];
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(u + Math.PI / 2);
    ctx.beginPath();
    for (let j = 0; j + 3 < z.length; j += 4) {
      ctx.moveTo(z[j] * s, z[j + 1] * s);
      ctx.lineTo(z[j + 2] * s, z[j + 3] * s);
    }
    ctx.stroke();
    ctx.restore();
  }
  // šesticípá hvězda uvnitř
  ctx.lineWidth = Math.max(0.8, r * 0.03);
  for (const posun of [0, Math.PI]) {
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      const u = -rot * 0.6 + posun - Math.PI / 2 + (i / 3) * Math.PI * 2;
      const x = cx + Math.cos(u) * r * 0.62;
      const y = cy + Math.sin(u) * r * 0.62;
      if (i) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();
  }
  ctx.shadowBlur = 0;
  ctx.globalCompositeOperation = 'lighter';
  zare(ctx, cx, cy, 0, r * 0.28, barva, 0.55 * puls);
}

function kreslitPortal(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, barva: string, rot: number, puls: number, plamen: number, t: number, seed: number) {
  r *= plamen;
  // temné jádro s barevným lemem
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
  g.addColorStop(0, 'rgba(4,2,10,0.95)');
  g.addColorStop(0.45, c(barva, 0.55));
  g.addColorStop(0.8, c(barva, 0.35, 0.2));
  g.addColorStop(1, c(barva, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  // spirálová ramena
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  const ramen = 6;
  for (let a = 0; a < ramen; a++) {
    const a0 = rot + (a / ramen) * Math.PI * 2;
    ctx.beginPath();
    const kroku = 26;
    for (let i = 0; i <= kroku; i++) {
      const rho = 0.1 + (i / kroku) * 0.86;
      const u = a0 + (1 - rho) * 3.4 + Math.sin(t * 1.5 + a + seed * 9) * 0.08;
      const x = cx + Math.cos(u) * rho * r;
      const y = cy + Math.sin(u) * rho * r * 0.96;
      if (i) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    }
    ctx.lineWidth = Math.max(1, r * (a % 2 ? 0.035 : 0.055));
    ctx.strokeStyle = c(barva, (a % 2 ? 0.35 : 0.55) * puls, 0.45);
    ctx.stroke();
  }
  // jiskry padající do středu
  for (let i = 0; i < 14; i++) {
    const f = (t * 0.35 + i / 14 + seed) % 1;
    const u = rot * 1.4 + i * 2.39996 + f * 2.5;
    const rho = (1 - f) * 0.95;
    zare(ctx, cx + Math.cos(u) * rho * r, cy + Math.sin(u) * rho * r, 0, Math.max(1.5, r * 0.06), barva, 0.8 * (1 - f) * puls);
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.lineWidth = Math.max(1, r * 0.04);
  ctx.strokeStyle = c(barva, 0.85 * puls, 0.5);
  ctx.shadowColor = c(barva, 1);
  ctx.shadowBlur = Math.max(4, r * 0.25);
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.92, 0, Math.PI * 2);
  ctx.stroke();
  ctx.shadowBlur = 0;
}

function kreslitKruh(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, barva: string, rot: number, puls: number) {
  ctx.globalCompositeOperation = 'lighter';
  zare(ctx, cx, cy, r * 0.75, r * 1.08, barva, 0.22 * puls);
  ctx.globalCompositeOperation = 'source-over';
  ctx.shadowColor = c(barva, 0.9);
  ctx.shadowBlur = Math.max(3, r * 0.12) * puls;
  ctx.strokeStyle = c(barva, 0.92, 0.3);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(1, r * 0.035);
  for (const rr of [0.96, 0.84, 0.3]) {
    ctx.beginPath();
    ctx.arc(cx, cy, r * rr, 0, Math.PI * 2);
    ctx.stroke();
  }
  // ryskování mezi vnějšími kruhy
  ctx.lineWidth = Math.max(0.7, r * 0.02);
  ctx.beginPath();
  for (let i = 0; i < 36; i++) {
    const u = -rot * 0.5 + (i / 36) * Math.PI * 2;
    const d = i % 3 === 0 ? 0.86 : 0.9;
    ctx.moveTo(cx + Math.cos(u) * r * d, cy + Math.sin(u) * r * d);
    ctx.lineTo(cx + Math.cos(u) * r * 0.94, cy + Math.sin(u) * r * 0.94);
  }
  ctx.stroke();
  // pentagram
  const body: [number, number][] = [];
  for (let i = 0; i < 5; i++) {
    const u = rot - Math.PI / 2 + (i / 5) * Math.PI * 2;
    body.push([cx + Math.cos(u) * r * 0.84, cy + Math.sin(u) * r * 0.84]);
  }
  ctx.lineWidth = Math.max(1, r * 0.03);
  ctx.beginPath();
  for (let i = 0; i <= 5; i++) {
    const [x, y] = body[(i * 2) % 5];
    if (i) ctx.lineTo(x, y);
    else ctx.moveTo(x, y);
  }
  ctx.stroke();
  for (const [x, y] of body) {
    ctx.beginPath();
    ctx.arc(x, y, r * 0.075, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(10,8,6,0.55)';
    ctx.fill();
    ctx.stroke();
  }
  ctx.shadowBlur = 0;
}

function kreslitOhen(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, barva: string, t: number, seed: number, pohyb: number, puls: number) {
  const zakladY = cy + r * 0.5;
  // záře pod ohněm
  ctx.globalCompositeOperation = 'lighter';
  zare(ctx, cx, cy + r * 0.15, 0, r * 1.25, barva, (0.32 + 0.06 * sum(t * 4, seed) * pohyb) * puls);
  ctx.globalCompositeOperation = 'source-over';
  // uhlíky
  ctx.fillStyle = 'rgba(30,14,6,0.85)';
  ctx.beginPath();
  ctx.ellipse(cx, zakladY, r * 0.62, r * 0.16, 0, 0, Math.PI * 2);
  ctx.fill();
  const vrstvy: { sv: number; a: number; vys: number; sir: number; n: number }[] = [
    { sv: 0, a: 0.85, vys: 1.0, sir: 0.6, n: 5 },
    { sv: 0.45, a: 0.9, vys: 0.72, sir: 0.42, n: 4 },
    { sv: 0.85, a: 0.95, vys: 0.42, sir: 0.24, n: 3 },
  ];
  vrstvy.forEach((v, vi) => {
    for (let i = 0; i < v.n; i++) {
      const s = seed * 13 + vi * 7 + i * 3.7;
      const posun = v.n === 1 ? 0 : (i / (v.n - 1) - 0.5) * 2 * v.sir * r * 0.75;
      const fl = 1 + 0.22 * sum(t * 3.2 + s, s) * pohyb;
      const vyska = r * v.vys * (i === Math.floor(v.n / 2) ? 1.12 : 0.82 + 0.12 * ((i * 7) % 3)) * fl;
      const sirka = r * v.sir * (v.n > 1 ? 0.55 : 1);
      const kyv = sum(t * 2.1 + s * 2, s + 1) * r * 0.12 * pohyb;
      const bx = cx + posun;
      const tipX = bx + kyv;
      const tipY = zakladY - vyska;
      const g = ctx.createLinearGradient(bx, zakladY, tipX, tipY);
      g.addColorStop(0, c(barva, v.a, v.sv * 0.6 + 0.1));
      g.addColorStop(0.55, c(barva, v.a * 0.85, v.sv));
      g.addColorStop(1, c(barva, 0, Math.min(1, v.sv + 0.4)));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(bx - sirka, zakladY);
      ctx.bezierCurveTo(bx - sirka, zakladY - vyska * 0.45, tipX - sirka * 0.25, tipY + vyska * 0.25, tipX, tipY);
      ctx.bezierCurveTo(tipX + sirka * 0.25, tipY + vyska * 0.25, bx + sirka, zakladY - vyska * 0.45, bx + sirka, zakladY);
      ctx.closePath();
      ctx.fill();
    }
  });
  // jiskry
  if (pohyb > 0) {
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 6; i++) {
      const f = (t * 0.6 + i / 6 + seed) % 1;
      const x = cx + sum(i * 3.3 + t * 0.8, seed + i) * r * 0.5;
      const y = zakladY - r * 0.3 - f * r * 1.4;
      zare(ctx, x, y, 0, Math.max(1.2, r * 0.05), '#fde68a', 0.9 * (1 - f));
    }
    ctx.globalCompositeOperation = 'source-over';
  }
}

function kreslitMlhu(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, barva: string, t: number, seed: number, puls: number, rot: number) {
  const n = 7;
  for (let i = 0; i < n; i++) {
    const s = seed * 31 + i * 5.1;
    const u = (i / n) * Math.PI * 2 + rot * 0.6 + t * 0.07;
    const d = r * (0.22 + 0.32 * ((i * 37) % 10) / 10);
    const x = cx + Math.cos(u) * d + sum(t * 0.18 + s, s) * r * 0.12;
    const y = cy + Math.sin(u) * d * 0.8 + sum(t * 0.15 + s + 9, s) * r * 0.1;
    const rr = r * (0.48 + 0.18 * (((i * 53) % 10) / 10));
    zare(ctx, x, y, 0, rr, barva, 0.34 * puls);
  }
  zare(ctx, cx, cy, 0, r * 0.8, barva, 0.28 * puls);
}

function kreslitZari(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, barva: string, puls: number) {
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
  g.addColorStop(0, c(barva, 0.6 * puls, 0.4));
  g.addColorStop(0.35, c(barva, 0.32 * puls));
  g.addColorStop(1, c(barva, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
}

/* ------------------------------------------------------------------ den a noc */

export interface Svetlo {
  x: number;
  y: number;
  /** jasné světlo (px podkladu) */
  jasne: number;
  /** celkový dosah včetně šerého (px podkladu) */
  dosah: number;
  barva: string;
  seed: number;
  /** mihotá se (pochodeň, oheň) */
  mihota: boolean;
  /** síla teplé záře 0–1 */
  sila: number;
}

const BARVA_POCHODNE = '#ffb366';

/** Zdroje světla: žetony se světlem a svítící efekty. */
export function zdrojeSvetla(tokeny: Token[], efekty: EfektNaMape[], m: Mrizka, tv: boolean): Svetlo[] {
  const out: Svetlo[] = [];
  for (const t of tokeny) {
    if (!t.svetlo || (tv && t.skryty)) continue;
    const jasne = stopyNaPx(t.svetlo.jasne, m);
    const dosah = jasne + stopyNaPx(t.svetlo.sere, m);
    if (dosah <= 0) continue;
    out.push({ x: t.x, y: t.y, jasne, dosah, barva: BARVA_POCHODNE, seed: hashText(t.id), mihota: true, sila: 1 });
  }
  for (const e of efekty) {
    if (tv && !e.verejny) continue;
    const r = (e.velikost * m.velikost) / 2;
    if (e.vestaveny === 'ohen') out.push({ x: e.x, y: e.y, jasne: r * 2.2, dosah: r * 4.5, barva: e.barva, seed: hashText(e.id), mihota: true, sila: 1 });
    else if (e.vestaveny === 'zare') out.push({ x: e.x, y: e.y, jasne: r * 0.7, dosah: r * 1.6, barva: e.barva, seed: hashText(e.id), mihota: false, sila: 0.8 });
    else if (e.vestaveny === 'portal' || e.vestaveny === 'runa' || e.vestaveny === 'kruh') out.push({ x: e.x, y: e.y, jasne: r * 0.6, dosah: r * 1.5, barva: e.barva, seed: hashText(e.id), mihota: false, sila: 0.5 });
  }
  return out;
}

/** Plátno pro tmu se kreslí v poloviční velikosti (měkké přechody, šetří výkon). */
const MERITKO_TMY = 0.5;

export class VrstvaTmy {
  private c: HTMLCanvasElement | null = null;

  /**
   * Ztmaví mapu (síla 0–1) a vyřízne do tmy průhledy světel; pak přidá teplou záři (aditivně).
   * Volat v souřadnicích obrazovky. Mapa mimo podklad se neztmavuje (je černá / šachovnice).
   */
  kreslit(
    ctx: CanvasRenderingContext2D,
    o: { sirka: number; vyska: number; dpr: number; kamera: Kamera; sila: number; svetla: Svetlo[]; cas: number; mihotani: boolean; podklad: { sirka: number; vyska: number } },
  ) {
    if (o.sila <= 0.001) return;
    const { kamera: k } = o;
    const w = Math.max(1, Math.ceil(o.sirka * MERITKO_TMY));
    const h = Math.max(1, Math.ceil(o.vyska * MERITKO_TMY));
    if (!this.c) this.c = document.createElement('canvas');
    const c0 = this.c;
    if (c0.width !== w || c0.height !== h) {
      c0.width = w;
      c0.height = h;
    }
    const t = c0.getContext('2d');
    if (!t) return;
    const s = MERITKO_TMY;
    t.setTransform(1, 0, 0, 1, 0, 0);
    t.globalCompositeOperation = 'source-over';
    t.clearRect(0, 0, w, h);
    t.fillStyle = `rgba(3,5,16,${Math.min(0.92, o.sila)})`;
    // jen plocha podkladu
    const px = k.x * s;
    const py = k.y * s;
    const pw = o.podklad.sirka * k.zoom * s;
    const ph = o.podklad.vyska * k.zoom * s;
    t.fillRect(Math.floor(px), Math.floor(py), Math.ceil(pw) + 1, Math.ceil(ph) + 1);
    t.globalCompositeOperation = 'destination-out';
    const mih = (sv: Svetlo) => (o.mihotani && sv.mihota ? mihot(o.cas, sv.seed) : 1);
    for (const sv of o.svetla) {
      const m = mih(sv);
      const x = (sv.x * k.zoom + k.x) * s;
      const y = (sv.y * k.zoom + k.y) * s;
      const R = sv.dosah * k.zoom * s * m;
      if (R < 0.5 || x + R < 0 || y + R < 0 || x - R > w || y - R > h) continue;
      const j = Math.min(0.98, (sv.jasne / sv.dosah) || 0);
      const g = t.createRadialGradient(x, y, 0, x, y, R);
      const intenzita = Math.min(1, (0.92 + 0.08 * (m - 1) / 0.06) * sv.sila + (1 - sv.sila) * 0.5);
      g.addColorStop(0, `rgba(0,0,0,${intenzita})`);
      g.addColorStop(Math.max(0.01, j * 0.85), `rgba(0,0,0,${intenzita * 0.97})`);
      g.addColorStop(Math.min(0.99, j + (1 - j) * 0.45), `rgba(0,0,0,${intenzita * 0.55})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      t.fillStyle = g;
      t.beginPath();
      t.arc(x, y, R, 0, Math.PI * 2);
      t.fill();
    }
    ctx.save();
    ctx.setTransform(o.dpr, 0, 0, o.dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'medium';
    ctx.drawImage(c0, 0, 0, w / s, h / s);
    // teplá záře světel (aditivně) – silnější, čím je tma hlubší
    ctx.globalCompositeOperation = 'lighter';
    for (const sv of o.svetla) {
      const m = mih(sv);
      const x = sv.x * k.zoom + k.x;
      const y = sv.y * k.zoom + k.y;
      const R = sv.dosah * k.zoom * m * 0.85;
      if (R < 1 || x + R < 0 || y + R < 0 || x - R > o.sirka || y - R > o.vyska) continue;
      const a = Math.min(0.32, 0.36 * o.sila) * sv.sila * (0.9 + 0.1 * (m - 1) / 0.06);
      const g = ctx.createRadialGradient(x, y, 0, x, y, R);
      g.addColorStop(0, c(sv.barva, a));
      g.addColorStop(0.45, c(sv.barva, a * 0.45));
      g.addColorStop(1, c(sv.barva, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, R, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

/* ------------------------------------------------------------------ zóny v pohledu PJ */

export function kreslitZony(
  ctx: CanvasRenderingContext2D,
  zony: ZonaZvuku[],
  o: { kamera: Kamera; dpr: number; vybrana?: string | null; aktivni?: ReadonlySet<string> },
) {
  const { kamera: k, dpr } = o;
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.lineJoin = 'round';
  for (const z of zony) {
    if (z.body.length < 6) continue;
    const vybrana = o.vybrana === z.id;
    const aktivni = o.aktivni?.has(z.id);
    ctx.beginPath();
    for (let i = 0; i + 1 < z.body.length; i += 2) {
      const x = z.body[i] * k.zoom + k.x;
      const y = z.body[i + 1] * k.zoom + k.y;
      if (i) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = c(BARVA_ZONY, vybrana ? 0.16 : aktivni ? 0.12 : 0.06);
    ctx.fill();
    ctx.setLineDash([]);
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.stroke();
    ctx.setLineDash([9, 6]);
    ctx.lineWidth = vybrana ? 2.5 : 1.8;
    ctx.strokeStyle = vybrana ? '#99f6e4' : BARVA_ZONY;
    ctx.stroke();
    ctx.setLineDash([]);
    if (vybrana) {
      for (let i = 0; i + 1 < z.body.length; i += 2) {
        const x = z.body[i] * k.zoom + k.x;
        const y = z.body[i + 1] * k.zoom + k.y;
        ctx.beginPath();
        ctx.arc(x, y, 5, 0, Math.PI * 2);
        ctx.fillStyle = '#ccfbf1';
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = 'rgba(0,0,0,0.8)';
        ctx.stroke();
      }
    }
    // reproduktor + název v levém horním rohu zóny (střed bývá zakrytý žetony)
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    for (let i = 0; i + 1 < z.body.length; i += 2) {
      minX = Math.min(minX, z.body[i]);
      maxX = Math.max(maxX, z.body[i]);
      minY = Math.min(minY, z.body[i + 1]);
    }
    const text = z.nazev || 'Zvuková zóna';
    ctx.font = '600 12px Inter, system-ui, sans-serif';
    const tw = ctx.measureText(text).width;
    const w = tw + 34;
    const h = 22;
    const sirkaZony = (maxX - minX) * k.zoom;
    const x0 = sirkaZony > w + 16 ? minX * k.zoom + k.x + 8 : ((minX + maxX) / 2) * k.zoom + k.x - w / 2;
    const y0 = minY * k.zoom + k.y + 8;
    const sy = y0 + h / 2;
    const rr = h / 2;
    ctx.beginPath();
    ctx.moveTo(x0 + rr, y0);
    ctx.arcTo(x0 + w, y0, x0 + w, y0 + h, rr);
    ctx.arcTo(x0 + w, y0 + h, x0, y0 + h, rr);
    ctx.arcTo(x0, y0 + h, x0, y0, rr);
    ctx.arcTo(x0, y0, x0 + w, y0, rr);
    ctx.closePath();
    ctx.fillStyle = 'rgba(6,24,22,0.88)';
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = aktivni ? '#99f6e4' : BARVA_ZONY;
    ctx.stroke();
    kreslitReproduktor(ctx, x0 + 13, sy, aktivni ? '#99f6e4' : BARVA_ZONY, !z.zdroj);
    ctx.fillStyle = '#ccfbf1';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x0 + 25, sy + 0.5);
  }
  ctx.restore();
}

function kreslitReproduktor(ctx: CanvasRenderingContext2D, x: number, y: number, barva: string, bezZvuku: boolean) {
  ctx.save();
  ctx.fillStyle = barva;
  ctx.strokeStyle = barva;
  ctx.lineWidth = 1.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - 5, y - 2.2);
  ctx.lineTo(x - 2.5, y - 2.2);
  ctx.lineTo(x + 1, y - 5);
  ctx.lineTo(x + 1, y + 5);
  ctx.lineTo(x - 2.5, y + 2.2);
  ctx.lineTo(x - 5, y + 2.2);
  ctx.closePath();
  ctx.fill();
  if (bezZvuku) {
    ctx.beginPath();
    ctx.moveTo(x + 3, y - 3);
    ctx.lineTo(x + 7, y + 3);
    ctx.moveTo(x + 7, y - 3);
    ctx.lineTo(x + 3, y + 3);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(x + 1.5, y, 3.2, -0.9, 0.9);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + 1.5, y, 6, -0.9, 0.9);
    ctx.stroke();
  }
  ctx.restore();
}
