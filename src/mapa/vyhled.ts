/**
 * Dynamická mlha: výhled hráčských žetonů přes zdi a dveře, světla, vidění ve tmě a paměť prozkoumaných míst.
 *
 * Výhled = klasický ray casting: paprsky k (±ε) koncovým bodům všech blokujících úseček, seřazené podle úhlu,
 * oříznuté hranicí mapy. Výsledkem je hvězdicový mnohoúhelník kolem pozorovatele.
 */
import type { Dynamika, Mrizka, Stena, Token } from '../types';

export interface Usecka {
  ax: number;
  ay: number;
  bx: number;
  by: number;
}

/** Blokuje stěna výhled? (zdi a zavřené dveře ano; okna a otevřené dveře ne) */
export const blokujeVyhled = (s: Stena) => s.typ === 'zed' || (s.typ === 'dvere' && !s.otevreno);

/** Blokující úsečky + hranice mapy. */
export function blokujiciUsecky(steny: Stena[], sirka: number, vyska: number): Usecka[] {
  const out: Usecka[] = [];
  for (const s of steny) {
    if (!blokujeVyhled(s)) continue;
    const [ax, ay, bx, by] = s.body;
    if (Math.abs(ax - bx) < 0.01 && Math.abs(ay - by) < 0.01) continue;
    out.push({ ax, ay, bx, by });
  }
  out.push({ ax: 0, ay: 0, bx: sirka, by: 0 }, { ax: sirka, ay: 0, bx: sirka, by: vyska }, { ax: sirka, ay: vyska, bx: 0, by: vyska }, { ax: 0, ay: vyska, bx: 0, by: 0 });
  return out;
}

const EPS = 1e-4;

/**
 * Mnohoúhelník výhledu z bodu (x, y) jako ploché pole [x1, y1, x2, y2, …].
 * maxR omezí dosah (a doplní body po obvodu, ať je okraj kruhový); rovnomerne = přidané úhly navíc.
 */
export function polygonVyhledu(x: number, y: number, usecky: Usecka[], maxR = Infinity, rovnomerne = 0): number[] {
  const uhly: number[] = [];
  const videne = new Set<string>();
  const pridatBod = (px: number, py: number) => {
    const k = `${Math.round(px * 4)},${Math.round(py * 4)}`;
    if (videne.has(k)) return;
    videne.add(k);
    const a = Math.atan2(py - y, px - x);
    uhly.push(a - EPS, a, a + EPS);
  };
  for (const u of usecky) {
    pridatBod(u.ax, u.ay);
    pridatBod(u.bx, u.by);
  }
  const n = Number.isFinite(maxR) ? Math.max(rovnomerne, 48) : rovnomerne;
  for (let i = 0; i < n; i++) uhly.push(-Math.PI + (i / n) * Math.PI * 2);
  uhly.sort((a, b) => a - b);

  const body: number[] = [];
  for (const a of uhly) {
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    let nej = maxR;
    for (const u of usecky) {
      const sx = u.bx - u.ax;
      const sy = u.by - u.ay;
      const jm = dx * sy - dy * sx;
      if (Math.abs(jm) < 1e-12) continue;
      const qx = u.ax - x;
      const qy = u.ay - y;
      const t = (qx * sy - qy * sx) / jm;
      if (t < 0 || t >= nej) continue;
      const s = (qx * dy - qy * dx) / jm;
      if (s < -1e-9 || s > 1 + 1e-9) continue;
      nej = t;
    }
    if (!Number.isFinite(nej)) continue;
    body.push(x + dx * nej, y + dy * nej);
  }
  return body;
}

/** Bod v mnohoúhelníku (sudý–lichý). */
export function bodVPolygonu(x: number, y: number, p: number[]): boolean {
  let uvnitr = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    const xi = p[i];
    const yi = p[i + 1];
    const xj = p[j];
    const yj = p[j + 1];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-12) + xi) uvnitr = !uvnitr;
  }
  return uvnitr;
}

/* ------------------------------------------------------------------ výhled všech hráčů */

export interface Pozorovatel {
  id: string;
  x: number;
  y: number;
  poly: number[];
  /** vidění ve tmě v pixelech (0 = žádné) */
  temno: number;
}

export interface ZdrojSvetla {
  id: string;
  x: number;
  y: number;
  poly: number[];
  /** jasné / celkové (jasné + šeré) světlo v pixelech */
  jasne: number;
  celkem: number;
}

export interface Vyhled {
  pozorovatele: Pozorovatel[];
  svetla: ZdrojSvetla[];
  /** okolní světlo ≥ 0,5: vše v dohledu je vidět */
  jasno: boolean;
  sirka: number;
  vyska: number;
}

export interface VstupVyhledu {
  sirka: number;
  vyska: number;
  mrizka: Mrizka;
  tokeny: Token[];
  steny: Stena[];
  dynamika: Dynamika;
}

export const stopyNaPx = (stopy: number, m: Mrizka) => (stopy / Math.max(0.1, m.stopy || 5)) * m.velikost;

/** Hráčský žeton, který se počítá do výhledu. */
export const jePozorovatel = (t: Token) => t.kategorie === 'hrac' && !t.skryty && !t.mrtvy;

export function spocitatVyhled(v: VstupVyhledu): Vyhled {
  const usecky = blokujiciUsecky(v.steny, v.sirka, v.vyska);
  const jasno = v.dynamika.okolniSvetlo >= 0.5;
  const pozorovatele: Pozorovatel[] = v.tokeny.filter(jePozorovatel).map((t) => ({
    id: t.id,
    x: t.x,
    y: t.y,
    poly: polygonVyhledu(t.x, t.y, usecky),
    temno: t.videniVeTme ? stopyNaPx(t.videniVeTme, v.mrizka) : 0,
  }));
  const svetla: ZdrojSvetla[] = [];
  if (!jasno) {
    for (const t of v.tokeny) {
      if (t.skryty || !t.svetlo) continue;
      const jasne = stopyNaPx(t.svetlo.jasne, v.mrizka);
      const celkem = stopyNaPx(t.svetlo.jasne + t.svetlo.sere, v.mrizka);
      if (celkem <= 0) continue;
      svetla.push({ id: t.id, x: t.x, y: t.y, poly: polygonVyhledu(t.x, t.y, usecky, celkem * 1.02), jasne, celkem });
    }
  }
  return { pozorovatele, svetla, jasno, sirka: v.sirka, vyska: v.vyska };
}

/** Je bod (x, y) pro hráče právě vidět? */
export function jeBodVidet(v: Vyhled, x: number, y: number): boolean {
  for (const p of v.pozorovatele) {
    if (!bodVPolygonu(x, y, p.poly)) continue;
    if (v.jasno) return true;
    if (p.temno > 0 && (x - p.x) ** 2 + (y - p.y) ** 2 <= p.temno * p.temno) return true;
    for (const s of v.svetla) {
      if ((x - s.x) ** 2 + (y - s.y) ** 2 <= s.celkem * s.celkem && bodVPolygonu(x, y, s.poly)) return true;
    }
  }
  return false;
}

/** Je žeton pro hráče vidět? Testuje střed a čtyři body po obvodu (částečně viditelný = viditelný). */
export function jeZetonVidet(v: Vyhled, t: Token, mrizka: Mrizka): boolean {
  if (jeBodVidet(v, t.x, t.y)) return true;
  const r = (t.velikost * mrizka.velikost) / 2 * 0.7;
  return jeBodVidet(v, t.x + r, t.y) || jeBodVidet(v, t.x - r, t.y) || jeBodVidet(v, t.x, t.y + r) || jeBodVidet(v, t.x, t.y - r);
}

/* ------------------------------------------------------------------ maska (offscreen plátno) */

const KLIC_PRAZDNY = '';

/**
 * Maska dynamické mlhy: černá = nevidět, 35 % světla = prozkoumáno, průhledné = vidět.
 * Přepočítává se jen při změně klíče (pozice hráčů, světla, zdi, nastavení).
 */
export class MaskaVyhledu {
  private platno: HTMLCanvasElement | null = null;
  private rozmazane: HTMLCanvasElement | null = null;
  private klic = KLIC_PRAZDNY;
  private stenyRef: Stena[] | null = null;
  private prozkoumanoRef: number[][] | null = null;
  vyhled: Vyhled | null = null;
  meritko = 1;
  okraj = 0;

  constructor(private maxRozmer: number) {}

  /** Klíč vstupu – jen to, co ovlivní výsledek. */
  private spocitatKlic(v: VstupVyhledu, rozmazat: number) {
    const t = v.tokeny
      .filter((x) => jePozorovatel(x) || (x.svetlo && !x.skryty))
      .map((x) => `${x.id}:${Math.round(x.x)},${Math.round(x.y)},${x.kategorie[0]}${x.skryty ? 1 : 0}${x.mrtvy ? 1 : 0},${x.videniVeTme ?? 0},${x.svetlo ? `${x.svetlo.jasne}/${x.svetlo.sere}` : ''}`)
      .join('|');
    const d = v.dynamika;
    return `${v.sirka}x${v.vyska}|${v.mrizka.velikost}/${v.mrizka.stopy}|${d.okolniSvetlo >= 0.5 ? 1 : 0}${d.pamatovat ? 1 : 0}|${rozmazat.toFixed(1)}|${t}`;
  }

  /** Vrátí plátno masky (rozmazané) nebo null. Spočítaný výhled je v `this.vyhled`. */
  pripravit(v: VstupVyhledu, rozmazat: number): HTMLCanvasElement | null {
    if (typeof document === 'undefined' || v.sirka <= 0 || v.vyska <= 0) return null;
    const klic = this.spocitatKlic(v, rozmazat);
    if (klic === this.klic && v.steny === this.stenyRef && v.dynamika.prozkoumano === this.prozkoumanoRef && this.rozmazane) return this.rozmazane;
    this.klic = klic;
    this.stenyRef = v.steny;
    this.prozkoumanoRef = v.dynamika.prozkoumano;

    const vyhled = spocitatVyhled(v);
    this.vyhled = vyhled;
    const meritko = Math.min(1, this.maxRozmer / Math.max(v.sirka, v.vyska));
    const okraj = Math.ceil(Math.max(6, rozmazat * meritko * 3));
    this.meritko = meritko;
    this.okraj = okraj;
    const w = Math.ceil(v.sirka * meritko) + okraj * 2;
    const h = Math.ceil(v.vyska * meritko) + okraj * 2;
    const c = this.platno ?? document.createElement('canvas');
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    }
    this.platno = c;
    const ctx = c.getContext('2d');
    if (!ctx) return null;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
    ctx.setTransform(meritko, 0, 0, meritko, okraj, okraj);
    ctx.globalCompositeOperation = 'destination-out';

    // paměť: prozkoumaná místa na 35 % jasu
    if (v.dynamika.pamatovat && v.dynamika.prozkoumano.length) {
      ctx.globalAlpha = 0.35;
      ctx.beginPath();
      for (const p of v.dynamika.prozkoumano) cesta(ctx, p);
      ctx.fillStyle = '#fff';
      ctx.fill('nonzero');
      ctx.globalAlpha = 1;
    }

    kreslitViditelne(ctx, vyhled);
    ctx.globalCompositeOperation = 'source-over';
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    // měkké okraje
    const r = rozmazat * meritko;
    const cil = this.rozmazane ?? document.createElement('canvas');
    if (cil.width !== w || cil.height !== h) {
      cil.width = w;
      cil.height = h;
    }
    const g = cil.getContext('2d');
    if (g) {
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalCompositeOperation = 'copy';
      g.filter = r > 0.3 ? `blur(${r.toFixed(1)}px)` : 'none';
      g.drawImage(c, 0, 0);
      g.filter = 'none';
      g.globalCompositeOperation = 'source-over';
    }
    this.rozmazane = cil;
    return cil;
  }

  /** Vynutí přepočet při příštím kreslení. */
  zneplatnit() {
    this.klic = KLIC_PRAZDNY;
  }
}

function cesta(ctx: CanvasRenderingContext2D, p: number[]) {
  if (p.length < 6) return;
  ctx.moveTo(p[0], p[1]);
  for (let i = 2; i + 1 < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]);
  ctx.closePath();
}

/** Vyřízne (destination-out) aktuálně viditelné oblasti. Kontext musí být v souřadnicích mapy. */
function kreslitViditelne(ctx: CanvasRenderingContext2D, v: Vyhled) {
  ctx.fillStyle = '#fff';
  for (const p of v.pozorovatele) {
    if (p.poly.length < 6) continue;
    ctx.save();
    ctx.beginPath();
    cesta(ctx, p.poly);
    if (v.jasno) {
      ctx.fill();
      ctx.restore();
      continue;
    }
    ctx.clip();
    // vidění ve tmě (vidí šero jako jasno – jen mírně ztlumené na okraji)
    if (p.temno > 0) {
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.temno);
      g.addColorStop(0, 'rgba(255,255,255,0.92)');
      g.addColorStop(0.85, 'rgba(255,255,255,0.85)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.temno, 0, Math.PI * 2);
      ctx.fill();
    }
    // světla v dohledu (každé ve vlastním výhledu)
    for (const s of v.svetla) {
      if (s.poly.length < 6) continue;
      ctx.save();
      ctx.beginPath();
      cesta(ctx, s.poly);
      ctx.clip();
      const g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, s.celkem);
      const j = Math.max(0, Math.min(0.98, s.jasne / s.celkem));
      g.addColorStop(0, 'rgba(255,255,255,1)');
      if (j > 0.02) g.addColorStop(j, 'rgba(255,255,255,1)');
      g.addColorStop(Math.min(0.99, j + 0.02), 'rgba(255,255,255,0.72)');
      g.addColorStop(0.9, 'rgba(255,255,255,0.62)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.celkem, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }
}

/* ------------------------------------------------------------------ paměť prozkoumaných míst */

/** Zjednodušení lomené čáry (Douglas–Peucker) na uzavřeném mnohoúhelníku + zaokrouhlení na celé px. */
export function zjednodusit(p: number[], tolerance: number): number[] {
  const n = p.length / 2;
  if (n <= 4) return p.map((v) => Math.round(v));
  const drz = new Uint8Array(n);
  // kotvy: první bod a nejvzdálenější od něj
  let nej = 0;
  let nejD = -1;
  for (let i = 1; i < n; i++) {
    const d = (p[i * 2] - p[0]) ** 2 + (p[i * 2 + 1] - p[1]) ** 2;
    if (d > nejD) {
      nejD = d;
      nej = i;
    }
  }
  drz[0] = 1;
  drz[nej] = 1;
  const t2 = tolerance * tolerance;
  const zasobnik: [number, number][] = [
    [0, nej],
    [nej, n],
  ];
  while (zasobnik.length) {
    const [a, b] = zasobnik.pop()!;
    const bi = b % n;
    const ax = p[a * 2];
    const ay = p[a * 2 + 1];
    const bx = p[bi * 2];
    const by = p[bi * 2 + 1];
    const dx = bx - ax;
    const dy = by - ay;
    const dd = dx * dx + dy * dy || 1e-9;
    let maxD = -1;
    let maxI = -1;
    for (let i = a + 1; i < b; i++) {
      const px = p[i * 2];
      const py = p[i * 2 + 1];
      const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / dd));
      const d = (ax + t * dx - px) ** 2 + (ay + t * dy - py) ** 2;
      if (d > maxD) {
        maxD = d;
        maxI = i;
      }
    }
    if (maxI >= 0 && maxD > t2) {
      drz[maxI] = 1;
      zasobnik.push([a, maxI], [maxI, b]);
    }
  }
  const out: number[] = [];
  for (let i = 0; i < n; i++) if (drz[i]) out.push(Math.round(p[i * 2]), Math.round(p[i * 2 + 1]));
  return out;
}

/** Plocha mnohoúhelníku (se znaménkem). */
export function plocha(p: number[]): number {
  let s = 0;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) s += p[j] * p[i + 1] - p[i] * p[j + 1];
  return s / 2;
}

/**
 * Mnohoúhelníky právě viditelné oblasti (pro paměť). Ve tmě se výhled ořízne na dosah vidění ve tmě / vlastního
 * světla; světla v dohledu přidají svou osvětlenou oblast.
 */
export function viditelnePolygony(vstup: VstupVyhledu, vyhled?: Vyhled): number[][] {
  const v = vyhled ?? spocitatVyhled(vstup);
  const usecky = blokujiciUsecky(vstup.steny, vstup.sirka, vstup.vyska);
  const tol = Math.max(2, vstup.mrizka.velikost * 0.12);
  const out: number[][] = [];
  for (const p of v.pozorovatele) {
    if (v.jasno) {
      out.push(zjednodusit(p.poly, tol));
      continue;
    }
    const vlastni = vstup.tokeny.find((t) => t.id === p.id);
    const r = Math.max(p.temno, vlastni?.svetlo ? stopyNaPx(vlastni.svetlo.jasne + vlastni.svetlo.sere, vstup.mrizka) : 0);
    if (r > 0) out.push(zjednodusit(polygonVyhledu(p.x, p.y, usecky, r, 72), tol));
    for (const s of v.svetla) {
      if (s.id === p.id) continue;
      if (bodVPolygonu(s.x, s.y, p.poly)) out.push(zjednodusit(s.poly, tol));
    }
  }
  return out.filter((p) => p.length >= 6 && Math.abs(plocha(p)) > 4);
}

/** Leží mnohoúhelník celý v některém z existujících? (pak ho nemá smysl ukládat) */
function jeObsazen(p: number[], stare: number[][]): boolean {
  for (const q of stare) {
    let vsechny = true;
    for (let i = 0; i < p.length; i += 2) {
      if (!bodVPolygonu(p[i], p[i + 1], q)) {
        vsechny = false;
        break;
      }
    }
    if (vsechny) return true;
  }
  return false;
}

export const MAX_PROZKOUMANO = 60;

/**
 * Přidá nově viděné oblasti do paměti. Nad limit se vše sloučí rastrem (obrysy bez děr) – drží JSON malý.
 * Vrací null, když se nic nezměnilo.
 */
export function pridatProzkoumano(stare: number[][], nove: number[][], sirka: number, vyska: number, mrizka: Mrizka): number[][] | null {
  const pridat = nove.filter((p) => !jeObsazen(p, stare));
  if (!pridat.length) return null;
  let vse = [...stare, ...pridat];
  if (vse.length > MAX_PROZKOUMANO) vse = sloucitPolygony(vse, sirka, vyska, mrizka);
  return vse;
}

/** Sjednocení mnohoúhelníků přes rastr (buňka ≈ ½ políčka) a obrysy hranic buněk. */
export function sloucitPolygony(polys: number[][], sirka: number, vyska: number, mrizka: Mrizka): number[][] {
  if (typeof document === 'undefined') return polys.slice(-MAX_PROZKOUMANO);
  const bunka = Math.max(mrizka.velikost / 2, Math.max(sirka, vyska) / 360, 4);
  const w = Math.ceil(sirka / bunka) + 2;
  const h = Math.ceil(vyska / bunka) + 2;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) return polys.slice(-MAX_PROZKOUMANO);
  ctx.setTransform(1 / bunka, 0, 0, 1 / bunka, 1, 1);
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  for (const p of polys) cesta(ctx, p);
  ctx.fill('nonzero');
  const data = ctx.getImageData(0, 0, w, h).data;
  const plne = (i: number, j: number) => i >= 0 && j >= 0 && i < w && j < h && data[(j * w + i) * 4 + 3] > 110;

  // orientované hrany hranic buněk (plné vlevo) – vrchol = j * (w + 1) + i
  const W = w + 1;
  const dalsi = new Map<number, number[]>();
  const pridatHranu = (a: number, b: number) => {
    const l = dalsi.get(a);
    if (l) l.push(b);
    else dalsi.set(a, [b]);
  };
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      if (!plne(i, j)) continue;
      if (!plne(i, j - 1)) pridatHranu(j * W + i, j * W + i + 1);
      if (!plne(i + 1, j)) pridatHranu(j * W + i + 1, (j + 1) * W + i + 1);
      if (!plne(i, j + 1)) pridatHranu((j + 1) * W + i + 1, (j + 1) * W + i);
      if (!plne(i - 1, j)) pridatHranu((j + 1) * W + i, j * W + i);
    }
  }
  const smycky: number[][] = [];
  for (const start of [...dalsi.keys()]) {
    let l = dalsi.get(start);
    while (l && l.length) {
      const body: number[] = [];
      let v = start;
      let pojistka = 0;
      do {
        const seznam = dalsi.get(v);
        if (!seznam || !seznam.length) break;
        const n = seznam.pop()!;
        body.push(((v % W) - 1) * bunka, (Math.floor(v / W) - 1) * bunka);
        v = n;
      } while (v !== start && ++pojistka < 1e6);
      if (body.length >= 6) smycky.push(body);
      l = dalsi.get(start);
    }
  }
  // vnější obrysy mají kladnou plochu (díry zápornou) – díry vynecháme
  const tol = Math.max(2, bunka * 0.75);
  const vnejsi = smycky
    .filter((p) => plocha(p) > 0)
    .map((p) => zjednodusit(p, tol))
    .filter((p) => p.length >= 6)
    .sort((a, b) => Math.abs(plocha(b)) - Math.abs(plocha(a)));
  return vnejsi.slice(0, MAX_PROZKOUMANO);
}
