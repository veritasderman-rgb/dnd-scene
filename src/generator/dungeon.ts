/**
 * Generátor rozložení dungeonu na mřížce: místnosti (obdélníky / organické jeskyně / souměrný chrám),
 * chodby (minimální kostra + pár smyček, hledání cesty A*), dveře, tajné dveře, pasti, poklady a rekvizity.
 * Čisté funkce bez DOM – deterministické podle semínka.
 */
import type { Stena } from '../types';
import { hash2, odvoditSeed, vytvoritRng } from './prng';
import type { Rng } from './prng';
import { STYLY_PODLE_ID, VELIKOSTI } from './styly';
import type { StylDungeonu, StylId, VelikostDungeonu } from './styly';

export const ZED = 0;
export const PODLAHA = 1;
export const VODA = 2;
/** propast / trhlina: nepřekročitelné políčko (mosty jsou PODLAHA) */
export const PROPAST = 3;

export interface ParametryDungeonu {
  styl: StylId;
  velikost: VelikostDungeonu;
  /** velikost políčka v pixelech */
  bunka: number;
  seed: number;
  /** 0–1: kolik smyček navíc ke kostře chodeb */
  hustota: number;
  /** 0 = podle stylu */
  sirkaChodby: 0 | 1 | 2 | 3;
  /** 0–1: podíl průchodů, které dostanou dveře */
  dvere: number;
  tajneDvere: number;
  pasti: number;
  poklady: number;
  rekvizity: boolean;
}

export interface Mistnost {
  /** pořadové číslo pro PJ (1 = vstup) */
  cislo: number;
  x: number;
  y: number;
  w: number;
  h: number;
  bunky: number[];
  /** buňka pro popisek (nejblíž těžišti) */
  stredX: number;
  stredY: number;
  vstup: boolean;
  /** vzdálenost od vstupu v políčkách */
  hloubka: number;
  role: 'bezna' | 'vstup' | 'lod' | 'svatyne';
  tema: string;
  pocetOtvoru: number;
}

export type TypOtvoru = 'otvor' | 'dvere' | 'tajne';

export interface Otvor {
  mistnost: number;
  /** úsečka na hraně mezi místností a chodbou v souřadnicích políček */
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** směr z místnosti ven: 0 = V, 1 = J, 2 = Z, 3 = S */
  smer: number;
  vnitrni: number[];
  vnejsi: number[];
  typ: TypOtvoru;
}

export interface Rekvizita {
  typ: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** 0 = vodorovně, 1 = svisle (u podlouhlých), u nástěnných směr ke zdi 0–3 */
  smer: number;
  blokuje: boolean;
  /** náhodná varianta 0–1 pro kresbu */
  v: number;
}

export interface Bod {
  x: number;
  y: number;
}

export interface Dungeon {
  par: ParametryDungeonu;
  styl: StylDungeonu;
  sirka: number;
  vyska: number;
  bunka: number;
  mapa: Uint8Array;
  /** index místnosti v poli mistnosti, −1 = chodba / skála */
  mistnostIdx: Int16Array;
  mistnosti: Mistnost[];
  otvory: Otvor[];
  /** středové linie chodeb (buňky) – koleje, kanály */
  cesty: number[][];
  pasti: Bod[];
  truhly: Bod[];
  rekvizity: Rekvizita[];
  /** schody ke vstupu (buňky) a směr ke zdi */
  schody: { bunky: number[]; smer: number } | null;
  /** cesta ven z mapy (lesní ruiny) */
  stezkaVen: number[] | null;
  /** buňky obsazené rekvizitami, schody, truhlami (nepřátelé sem nesmí) */
  blokovano: Uint8Array;
  /** organický obrys (jeskyně) v pixelech: uzavřené mnohoúhelníky [x0,y0,x1,y1,…] */
  obrysy: number[][] | null;
  /** obrysy propastí/trhlin včetně mostů a jezer (Podtemno, Ledová jeskyně) */
  propasti: number[][] | null;
  jezera: number[][] | null;
  /** buňky opracovaných kamenných komnat (Podtemno) */
  kamenne: Uint8Array;
  steny: Stena[];
  /** vstupní buňka (pro BFS hloubky a hráče) */
  start: number;
}

const DX = [1, 0, -1, 0];
const DY = [0, 1, 0, -1];

interface Obdelnik {
  x: number;
  y: number;
  w: number;
  h: number;
}

/* ================================================================== hlavní funkce */

export function generovatDungeon(par: ParametryDungeonu): Dungeon {
  const styl = STYLY_PODLE_ID[par.styl];
  const vel = VELIKOSTI[par.velikost];
  const W = vel.sirka;
  const H = vel.vyska;
  const rng = vytvoritRng(odvoditSeed(par.seed, 1));
  const g: Stavba = {
    W,
    H,
    mapa: new Uint8Array(W * H),
    idx: new Int16Array(W * H).fill(-1),
    rect: [],
    role: [],
    cesty: [],
    rng,
    styl,
    sirka: par.sirkaChodby || styl.sirkaChodby,
    kamenne: new Uint8Array(W * H),
  };

  if (styl.tvar === 'jeskyne') rozlozitJeskyne(g, vel.mistnosti, par.hustota);
  else if (styl.tvar === 'symetricky') rozlozitChram(g, vel.mistnosti, par.hustota);
  else rozlozitObdelniky(g, vel.mistnosti, par.hustota);

  if (par.styl === 'kanaly') vodaVKanalech(g);

  /* místnosti */
  const pocet = g.rect.length;
  const bunky: number[][] = Array.from({ length: pocet }, () => []);
  for (let i = 0; i < W * H; i++) if (g.idx[i] >= 0 && g.mapa[i] !== ZED) bunky[g.idx[i]].push(i);
  const vstupIdx = vybratVstup(g, bunky);

  const d: Dungeon = {
    par,
    styl,
    sirka: W,
    vyska: H,
    bunka: par.bunka,
    mapa: g.mapa,
    mistnostIdx: g.idx,
    mistnosti: g.rect.map((r, i) => ({
      cislo: 0,
      ...r,
      bunky: bunky[i],
      stredX: r.x + r.w / 2,
      stredY: r.y + r.h / 2,
      vstup: i === vstupIdx,
      hloubka: 0,
      role: i === vstupIdx ? 'vstup' : g.role[i] ?? 'bezna',
      tema: '',
      pocetOtvoru: 0,
    })),
    otvory: [],
    cesty: g.cesty,
    pasti: [],
    truhly: [],
    rekvizity: [],
    schody: null,
    stezkaVen: null,
    blokovano: new Uint8Array(W * H),
    obrysy: null,
    propasti: null,
    jezera: null,
    kamenne: g.kamenne,
    steny: [],
    start: 0,
  };
  for (const m of d.mistnosti) {
    const s = stredMistnosti(d, m);
    m.stredX = s.x;
    m.stredY = s.y;
  }

  najitOtvory(d);
  urcitDvere(d, rng);
  umistitVstup(d, rng);
  const podzemi = par.styl === 'podtemno' || par.styl === 'ledova';
  if (podzemi) {
    const r = vytvoritRng(odvoditSeed(par.seed, 7));
    pridatPropasti(d, r);
    pridatVodu(d, r);
  }
  spocitatHloubky(d);
  ocislovat(d);
  if (par.rekvizity) umistitRekvizity(d, vytvoritRng(odvoditSeed(par.seed, 3)));
  umistitTruhly(d, vytvoritRng(odvoditSeed(par.seed, 4)));
  umistitPasti(d, vytvoritRng(odvoditSeed(par.seed, 5)));

  if (styl.tvar === 'jeskyne' || par.styl === 'doly') {
    d.obrysy = obrysJeskyne(d, styl.tvar === 'jeskyne' ? 0.34 : 0.3);
    d.steny = stenyZObrysu(d.obrysy);
    if (podzemi) {
      const maPropast = d.mapa.includes(PROPAST);
      const most = new Set<number>();
      for (const r of d.rekvizity)
        if (r.typ === 'most') for (let yy = r.y; yy < r.y + r.h; yy++) for (let xx = r.x; xx < r.x + r.w; xx++) most.add(yy * W + xx);
      if (maPropast) d.propasti = marchingObrys(d, (x, y) => (d.mapa[y * W + x] === PROPAST || most.has(y * W + x) ? 1 : 0), 0.42, odvoditSeed(par.seed, 10), null);
      if (d.mapa.includes(VODA)) d.jezera = marchingObrys(d, (x, y) => (d.mapa[y * W + x] === VODA ? 1 : 0), 0.36, odvoditSeed(par.seed, 12), null);
    }
  } else {
    d.steny = stenyZBunek(d);
  }
  pridatDvere(d);
  return d;
}

/* ================================================================== stavba */

interface Stavba {
  W: number;
  H: number;
  mapa: Uint8Array;
  idx: Int16Array;
  rect: Obdelnik[];
  role: Mistnost['role'][];
  cesty: number[][];
  rng: Rng;
  styl: StylDungeonu;
  sirka: number;
  kamenne: Uint8Array;
}

function protinaSe(a: Obdelnik, b: Obdelnik, mezera: number) {
  return a.x < b.x + b.w + mezera && b.x < a.x + a.w + mezera && a.y < b.y + b.h + mezera && b.y < a.y + a.h + mezera;
}

function umistitObdelniky(g: Stavba, pocet: number, rozsah: [number, number], mezera: number, xMax: number, existujici: Obdelnik[]): Obdelnik[] {
  const { rng, H } = g;
  const nove: Obdelnik[] = [];
  const vsechny = [...existujici];
  let [min, max] = rozsah;
  for (let pokus = 0; pokus < pocet * 120 && nove.length < pocet; pokus++) {
    if (pokus === pocet * 60) {
      max = Math.max(min, max - 1);
      min = Math.max(3, min - 1);
    }
    let w = rng.int(min, max);
    let h = rng.int(min, max);
    if (rng.chance(0.15)) {
      if (rng.chance(0.5)) w = Math.min(max + 3, w + rng.int(2, 4));
      else h = Math.min(max + 3, h + rng.int(2, 4));
    }
    const x = rng.int(2, Math.max(2, xMax - w - 2));
    const y = rng.int(2, Math.max(2, H - h - 2));
    if (x + w > xMax - 1 || y + h > H - 2) continue;
    const r = { x, y, w, h };
    if (vsechny.some((o) => protinaSe(o, r, mezera))) continue;
    vsechny.push(r);
    nove.push(r);
  }
  return nove;
}

function vyplnitObdelnik(g: Stavba, r: Obdelnik, index: number) {
  for (let y = r.y; y < r.y + r.h; y++)
    for (let x = r.x; x < r.x + r.w; x++) {
      g.mapa[y * g.W + x] = PODLAHA;
      g.idx[y * g.W + x] = index;
    }
}

/** Minimální kostra (Prim) + smyčky. Vrací dvojice indexů místností. */
function spojeni(stredy: Bod[], hustota: number, rng: Rng, povinne: [number, number][] = []): [number, number][] {
  const n = stredy.length;
  if (n < 2) return [];
  const dist = (a: number, b: number) => Math.hypot(stredy[a].x - stredy[b].x, (stredy[a].y - stredy[b].y) * 1.1);
  const v = new Set<number>([0]);
  const hrany: [number, number][] = [...povinne];
  const klic = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);
  const mame = new Set(hrany.map(([a, b]) => klic(a, b)));
  for (const [a, b] of povinne) {
    v.add(a);
    v.add(b);
  }
  while (v.size < n) {
    let nej: [number, number] | null = null;
    let nd = Infinity;
    for (const a of v)
      for (let b = 0; b < n; b++) {
        if (v.has(b)) continue;
        const x = dist(a, b);
        if (x < nd) {
          nd = x;
          nej = [a, b];
        }
      }
    if (!nej) break;
    v.add(nej[1]);
    hrany.push(nej);
    mame.add(klic(nej[0], nej[1]));
  }
  /* smyčky: blízké dvojice, které ještě nejsou spojené */
  const kandidati: [number, number, number][] = [];
  for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) if (!mame.has(klic(a, b))) kandidati.push([a, b, dist(a, b)]);
  kandidati.sort((p, q) => p[2] - q[2]);
  const navic = Math.round(n * hustota * 0.55);
  let pridano = 0;
  for (const [a, b] of kandidati.slice(0, Math.max(navic * 3, 4))) {
    if (pridano >= navic) break;
    if (rng.chance(0.7)) {
      hrany.push([a, b]);
      pridano++;
    }
  }
  return hrany;
}

/* ------------------------------------------------------------------ A* */

class Halda {
  private k: number[] = [];
  private p: number[] = [];
  get size() {
    return this.k.length;
  }
  push(klic: number, priorita: number) {
    const k = this.k;
    const p = this.p;
    k.push(klic);
    p.push(priorita);
    let i = k.length - 1;
    while (i > 0) {
      const r = (i - 1) >> 1;
      if (p[r] <= p[i]) break;
      [k[r], k[i]] = [k[i], k[r]];
      [p[r], p[i]] = [p[i], p[r]];
      i = r;
    }
  }
  pop(): number {
    const k = this.k;
    const p = this.p;
    const top = k[0];
    const lk = k.pop()!;
    const lp = p.pop()!;
    if (k.length) {
      k[0] = lk;
      p[0] = lp;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < k.length && p[l] < p[m]) m = l;
        if (r < k.length && p[r] < p[m]) m = r;
        if (m === i) break;
        [k[m], k[i]] = [k[i], k[m]];
        [p[m], p[i]] = [p[i], p[m]];
        i = m;
      }
    }
    return top;
  }
}

interface MoznostiCesty {
  od: number;
  doIdx: number;
  /** nejvyšší povolené x pro buňky cesty (souměrný chrám) */
  xMax: number;
  sirka: number;
  klikatost: number;
  seed: number;
}

function najitCestu(g: Stavba, m: MoznostiCesty): number[] | null {
  const { W, H } = g;
  const cil = g.rect[m.doIdx];
  const zdroj = g.rect[m.od];
  const sx = Math.floor(zdroj.x + zdroj.w / 2);
  const sy = Math.floor(zdroj.y + zdroj.h / 2);
  const start = sy * W + sx;
  const S = 5;
  const best = new Float64Array(W * H * S).fill(Infinity);
  const odkud = new Int32Array(W * H * S).fill(-1);
  const halda = new Halda();
  const heur = (x: number, y: number) => {
    const dx = x < cil.x ? cil.x - x : x >= cil.x + cil.w ? x - cil.x - cil.w + 1 : 0;
    const dy = y < cil.y ? cil.y - y : y >= cil.y + cil.h ? y - cil.y - cil.h + 1 : 0;
    return (dx + dy) * 0.3;
  };
  const okraj = m.sirka >= 3 ? 2 : m.sirka === 2 ? 2 : 1;
  const cena = (i: number, x: number, y: number) => {
    const r = g.idx[i];
    if (r === m.od || r === m.doIdx) return 0.3;
    if (x < okraj || y < okraj || x >= Math.min(W - okraj, m.xMax + 1) || y >= H - okraj) return Infinity;
    if (r >= 0) return 9;
    let c = g.mapa[i] !== ZED ? 0.55 : 1;
    /* nelepit se na cizí místnosti */
    let u = false;
    for (let dy = -1; dy <= m.sirka && !u; dy++)
      for (let dx = -1; dx <= m.sirka && !u; dx++) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const q = g.idx[ny * W + nx];
        if (q >= 0 && q !== m.od && q !== m.doIdx) u = true;
      }
    if (u) c += 4;
    c += m.klikatost * (hash2(x, y, m.seed) + 2.2 * hash2(x >> 2, y >> 2, m.seed + 1) + 1.2 * hash2((x + 2) >> 3, (y + 1) >> 3, m.seed + 2));
    return c;
  };
  const sKlic = start * S + 4;
  best[sKlic] = 0;
  halda.push(sKlic, 0);
  let konec = -1;
  while (halda.size) {
    const k = halda.pop();
    const bunka = Math.floor(k / S);
    const smer = k % S;
    if (g.idx[bunka] === m.doIdx) {
      konec = k;
      break;
    }
    const b = best[k];
    const x = bunka % W;
    const y = (bunka - x) / W;
    for (let s = 0; s < 4; s++) {
      const nx = x + DX[s];
      const ny = y + DY[s];
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const ni = ny * W + nx;
      const c = cena(ni, nx, ny);
      if (!Number.isFinite(c)) continue;
      const otocka = smer !== 4 && smer !== s ? 0.6 + m.klikatost * 0.2 : 0;
      const nb = b + c + otocka;
      const nk = ni * S + s;
      if (nb < best[nk]) {
        best[nk] = nb;
        odkud[nk] = k;
        halda.push(nk, nb + heur(nx, ny));
      }
    }
  }
  if (konec < 0) return null;
  const cesta: number[] = [];
  for (let k = konec; k >= 0; k = odkud[k]) cesta.push(Math.floor(k / S));
  return cesta.reverse();
}

function vykopatCestu(g: Stavba, cesta: number[], sirka: number) {
  const { W, H } = g;
  const stred: number[] = [];
  const o = -Math.floor((sirka - 1) / 2);
  for (const i of cesta) {
    if (g.idx[i] >= 0) continue;
    stred.push(i);
    const x = i % W;
    const y = (i - x) / W;
    for (let dy = 0; dy < sirka; dy++)
      for (let dx = 0; dx < sirka; dx++) {
        const nx = x + o + dx;
        const ny = y + o + dy;
        if (nx < 1 || ny < 1 || nx >= W - 1 || ny >= H - 1) continue;
        const ni = ny * W + nx;
        if (g.mapa[ni] === ZED) g.mapa[ni] = PODLAHA;
      }
  }
  /* středová linie pro kresbu (koleje, kanál) – s konci až k místnostem */
  if (stred.length) {
    const prvni = cesta.indexOf(stred[0]);
    const posledni = cesta.indexOf(stred[stred.length - 1]);
    g.cesty.push(cesta.slice(Math.max(0, prvni - 1), Math.min(cesta.length, posledni + 2)));
  }
}

function propojit(g: Stavba, hrany: [number, number][], sirka: (i: number) => number, xMax: number, klikatost: number) {
  hrany.forEach(([a, b], i) => {
    const s = sirka(i);
    const c = najitCestu(g, { od: a, doIdx: b, xMax: xMax - (s - 1), sirka: s, klikatost, seed: odvoditSeed(i, a * 31 + b) });
    if (c) vykopatCestu(g, c, s);
  });
}

/* ------------------------------------------------------------------ obdélníkové styly */

function rozlozitObdelniky(g: Stavba, pocet: number, hustota: number) {
  const mezera = g.sirka >= 3 ? 4 : g.sirka === 2 ? 3 : 2;
  g.rect = umistitObdelniky(g, pocet, g.styl.mistnost, mezera, g.W, []);
  g.rect.forEach((r, i) => vyplnitObdelnik(g, r, i));
  g.role = g.rect.map(() => 'bezna');
  const hrany = spojeni(g.rect.map(stredObdelniku), hustota, g.rng);
  const sirky = hrany.map(() => g.sirka);
  propojit(g, hrany, (i) => sirky[i], g.W, g.styl.klikatost);
}

function stredObdelniku(r: Obdelnik): Bod {
  return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
}

/* ------------------------------------------------------------------ souměrný chrám */

function rozlozitChram(g: Stavba, pocet: number, hustota: number) {
  const { W, H, rng } = g;
  const mid = W / 2;
  const sudy = (n: number) => Math.max(2, n - (n % 2));
  const lodW = sudy(W >= 50 ? 10 : W >= 40 ? 8 : 6);
  const lodH = Math.max(7, Math.round(H * 0.42));
  const svW = sudy(rng.int(4, 6));
  const svH = rng.int(3, 4);
  const prW = 4;
  const prH = 3;
  /* rozvržení svisle: svatyně – mezera – loď – mezera – předsíň */
  const mezera = 3;
  const celkem = svH + mezera + lodH + mezera + prH;
  const y0 = Math.max(2, Math.floor((H - celkem) / 2));
  const svatyne = { x: mid - svW / 2, y: y0, w: svW, h: svH };
  const lod = { x: mid - lodW / 2, y: y0 + svH + mezera, w: lodW, h: lodH };
  const predsin = { x: mid - prW / 2, y: lod.y + lodH + mezera, w: prW, h: prH };
  const stred = [svatyne, lod, predsin];
  const role: Mistnost['role'][] = ['svatyne', 'lod', 'vstup'];

  const poctBocnich = Math.max(1, Math.round((pocet - 3) / 2));
  const bocni = umistitObdelniky(g, poctBocnich, [3, 6], 3, mid - 1, stred);
  const leve = [...stred, ...bocni];
  g.rect = [...leve];
  g.role = [...role, ...bocni.map(() => 'bezna' as const)];
  leve.forEach((r, i) => vyplnitObdelnik(g, r, i));

  /* osa: svatyně – loď – předsíň rovnou chodbou šíře 2 */
  for (const [a, b] of [
    [svatyne, lod],
    [lod, predsin],
  ] as const) {
    const cesta: number[] = [];
    for (let y = a.y + a.h; y < b.y; y++)
      for (const x of [mid - 1, mid]) {
        g.mapa[y * W + x] = PODLAHA;
        if (x === mid - 1) cesta.push(y * W + x);
      }
    g.cesty.push(cesta);
  }
  /* boční místnosti v levé polovině */
  const stredy = leve.map(stredObdelniku);
  const hrany = spojeni(stredy, hustota * 0.6, rng, [
    [0, 1],
    [1, 2],
  ]).filter(([a, b]) => !(a < 3 && b < 3));
  propojit(g, hrany, () => g.sirka, mid - 1, g.styl.klikatost);

  /* zrcadlení doprava */
  const zrcadlo = new Map<number, number>();
  const pocetLevych = leve.length;
  for (let i = 3; i < pocetLevych; i++) {
    const r = leve[i];
    zrcadlo.set(i, g.rect.length);
    g.rect.push({ x: W - r.x - r.w, y: r.y, w: r.w, h: r.h });
    g.role.push('bezna');
  }
  for (let y = 0; y < H; y++)
    for (let x = mid; x < W; x++) {
      const zdroj = y * W + (W - 1 - x);
      const i = y * W + x;
      g.mapa[i] = g.mapa[zdroj];
      const r = g.idx[zdroj];
      g.idx[i] = r >= 3 ? zrcadlo.get(r)! : r;
    }
  const zrc: number[][] = [];
  for (const c of g.cesty) {
    const z = c.map((i) => {
      const x = i % W;
      const y = (i - x) / W;
      return y * W + (W - 1 - x);
    });
    if (c.some((i) => i % W < mid - 1)) zrc.push(z);
  }
  g.cesty.push(...zrc);
}

/* ------------------------------------------------------------------ jeskyně */

function rozlozitJeskyne(g: Stavba, pocet: number, hustota: number) {
  const { W, H, rng } = g;
  const obdelniky = umistitObdelniky(g, pocet, g.styl.mistnost, 3, W, []);
  g.rect = [];
  g.role = [];
  /* Podtemno: část místností jsou opracované kamenné komnaty (obdélník) */
  const kamenna = new Set<number>();
  if (g.styl.id === 'podtemno') {
    obdelniky.forEach((r, k) => {
      if (r.w >= 4 && r.h >= 4 && rng.chance(0.3)) kamenna.add(k);
    });
    if (!kamenna.size && obdelniky.length >= 5) kamenna.add(2);
  }
  for (const [k, r] of obdelniky.entries()) {
    const blob = kamenna.has(k) ? obdelnikBunek(r.w, r.h) : organickyTvar(r.w, r.h, rng);
    if (blob.length < 8) continue;
    const index = g.rect.length;
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -1;
    let y1 = -1;
    for (const [bx, by] of blob) {
      const x = r.x + bx;
      const y = r.y + by;
      g.mapa[y * W + x] = PODLAHA;
      g.idx[y * W + x] = index;
      if (kamenna.has(k)) g.kamenne[y * W + x] = 1;
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
    }
    g.rect.push({ x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 });
    g.role.push('bezna');
  }
  const hrany = spojeni(g.rect.map(stredObdelniku), hustota, rng);
  const sirky = hrany.map(() => (rng.chance(0.4) ? 2 : 1));
  propojit(g, hrany, (i) => sirky[i], W, g.styl.klikatost);

  /* uhlazení: zdi obklopené podlahou se propadnou, osamocené buňky zmizí */
  for (let pruchod = 0; pruchod < 1; pruchod++) {
    const nova = g.mapa.slice();
    for (let y = 2; y < H - 2; y++)
      for (let x = 2; x < W - 2; x++) {
        const i = y * W + x;
        if (g.mapa[i] !== ZED) continue;
        let n = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && g.mapa[i + dy * W + dx] !== ZED) n++;
        if (n >= 5 || (n >= 4 && hash2(x, y, pruchod + 77) < 0.15)) nova[i] = PODLAHA;
      }
    g.mapa.set(nova);
  }
  for (let y = 1; y < H - 1; y++)
    for (let x = 1; x < W - 1; x++) {
      const i = y * W + x;
      let n4 = 0;
      for (let s = 0; s < 4; s++) if (g.mapa[i + DY[s] * W + DX[s]] !== ZED) n4++;
      if (g.mapa[i] === ZED && n4 === 4) g.mapa[i] = PODLAHA;
      if (g.mapa[i] !== ZED && n4 === 0) {
        g.mapa[i] = ZED;
        g.idx[i] = -1;
      }
    }
  /* úhlopříčné šachovnice: dopadnou nejednoznačně → propojit */
  for (let y = 1; y < H - 2; y++)
    for (let x = 1; x < W - 2; x++) {
      const a = g.mapa[y * W + x] !== ZED;
      const b = g.mapa[y * W + x + 1] !== ZED;
      const c = g.mapa[(y + 1) * W + x] !== ZED;
      const dd = g.mapa[(y + 1) * W + x + 1] !== ZED;
      if (a && dd && !b && !c) g.mapa[y * W + x + 1] = PODLAHA;
      else if (b && c && !a && !dd) g.mapa[y * W + x] = PODLAHA;
    }
}

function obdelnikBunek(w: number, h: number): [number, number][] {
  const out: [number, number][] = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out.push([x, y]);
  return out;
}

/** Celulární automat v elipse; vrací buňky největší souvislé oblasti. */
function organickyTvar(w: number, h: number, rng: Rng): [number, number][] {
  let m = new Uint8Array(w * h);
  const uvnitr = (x: number, y: number) => {
    const dx = (x + 0.5 - w / 2) / (w / 2);
    const dy = (y + 0.5 - h / 2) / (h / 2);
    return dx * dx + dy * dy;
  };
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const d = uvnitr(x, y);
      m[y * w + x] = d < 1 && rng() < 0.5 + 0.45 * (1 - d) ? 1 : 0;
    }
  for (let it = 0; it < 4; it++) {
    const n = new Uint8Array(w * h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        let c = 0;
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            if (!dx && !dy) continue;
            const nx = x + dx;
            const ny = y + dy;
            if (nx >= 0 && ny >= 0 && nx < w && ny < h) c += m[ny * w + nx];
          }
        const v = m[y * w + x];
        n[y * w + x] = uvnitr(x, y) < 1.05 && (c >= 5 || (v && c >= 4)) ? 1 : 0;
      }
    m = n;
  }
  /* největší komponenta */
  const vid = new Uint8Array(w * h);
  let nej: [number, number][] = [];
  for (let i = 0; i < w * h; i++) {
    if (!m[i] || vid[i]) continue;
    const komp: [number, number][] = [];
    const fronta = [i];
    vid[i] = 1;
    while (fronta.length) {
      const j = fronta.pop()!;
      const x = j % w;
      const y = (j - x) / w;
      komp.push([x, y]);
      for (let s = 0; s < 4; s++) {
        const nx = x + DX[s];
        const ny = y + DY[s];
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const k = ny * w + nx;
        if (m[k] && !vid[k]) {
          vid[k] = 1;
          fronta.push(k);
        }
      }
    }
    if (komp.length > nej.length) nej = komp;
  }
  if (nej.length < w * h * 0.25) {
    nej = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (uvnitr(x, y) < 0.85) nej.push([x, y]);
  }
  return nej;
}

/* ------------------------------------------------------------------ kanály: voda uprostřed chodeb, nádrže */

function vodaVKanalech(g: Stavba) {
  const { W, H } = g;
  const uMistnosti = (i: number) => {
    const x = i % W;
    const y = (i - x) / W;
    for (let s = 0; s < 4; s++) {
      const nx = x + DX[s];
      const ny = y + DY[s];
      if (nx >= 0 && ny >= 0 && nx < W && ny < H && g.idx[ny * W + nx] >= 0) return true;
    }
    return false;
  };
  for (const c of g.cesty) for (const i of c) if (g.idx[i] < 0 && g.mapa[i] !== ZED && !uMistnosti(i)) g.mapa[i] = VODA;
  g.rect.forEach((r, ri) => {
    if (r.w >= 6 && r.h >= 6 && g.rng.chance(0.6)) {
      for (let y = r.y + 2; y < r.y + r.h - 2; y++) for (let x = r.x + 2; x < r.x + r.w - 2; x++) if (g.idx[y * W + x] === ri) g.mapa[y * W + x] = VODA;
    }
  });
}

/* ================================================================== otvory a dveře */

function najitOtvory(d: Dungeon) {
  const { sirka: W, vyska: H } = d;
  d.mistnosti.forEach((m, mi) => {
    /* klíč: směr + linie → seznam buněk */
    const skupiny = new Map<string, { smer: number; linie: number; pozice: number[] }>();
    for (const i of m.bunky) {
      const x = i % W;
      const y = (i - x) / W;
      for (let s = 0; s < 4; s++) {
        const nx = x + DX[s];
        const ny = y + DY[s];
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const ni = ny * W + nx;
        if (d.mapa[ni] === ZED || d.mistnostIdx[ni] === mi) continue;
        const linie = s === 0 || s === 2 ? x : y;
        const pozice = s === 0 || s === 2 ? y : x;
        const k = `${s}:${linie}`;
        if (!skupiny.has(k)) skupiny.set(k, { smer: s, linie, pozice: [] });
        skupiny.get(k)!.pozice.push(pozice);
      }
    }
    for (const sk of skupiny.values()) {
      sk.pozice.sort((a, b) => a - b);
      let zac = 0;
      for (let k = 1; k <= sk.pozice.length; k++) {
        if (k < sk.pozice.length && sk.pozice[k] === sk.pozice[k - 1] + 1) continue;
        const run = sk.pozice.slice(zac, k);
        zac = k;
        const s = sk.smer;
        const vnitrni = run.map((p) => (s === 0 || s === 2 ? p * W + sk.linie : sk.linie * W + p));
        const vnejsi = vnitrni.map((i) => i + DY[s] * W + DX[s]);
        let x1: number, y1: number, x2: number, y2: number;
        if (s === 0 || s === 2) {
          x1 = x2 = sk.linie + (s === 0 ? 1 : 0);
          y1 = run[0];
          y2 = run[run.length - 1] + 1;
        } else {
          y1 = y2 = sk.linie + (s === 1 ? 1 : 0);
          x1 = run[0];
          x2 = run[run.length - 1] + 1;
        }
        d.otvory.push({ mistnost: mi, x1, y1, x2, y2, smer: s, vnitrni, vnejsi, typ: 'otvor' });
      }
    }
    m.pocetOtvoru = d.otvory.filter((o) => o.mistnost === mi).length;
  });
}

function urcitDvere(d: Dungeon, rng: Rng) {
  if (d.styl.tvar === 'jeskyne') return;
  const W = d.sirka;
  const maxSire = d.par.styl === 'kanaly' ? 3 : 2;
  const pravdepodobnost = d.par.dvere * (d.par.styl === 'ruiny' ? 0.35 : 1);
  const seed = odvoditSeed(d.par.seed, 2);
  /* kanonická poloha: souměrné otvory v chrámu dostanou stejné rozhodnutí */
  const kanon = (o: Otvor) => {
    const sx = o.x1 + o.x2;
    const cx = d.styl.tvar === 'symetricky' ? Math.min(sx, 2 * W - sx) : sx;
    return hash2(cx * 7 + (o.x1 === o.x2 ? 1 : 0), o.y1 + o.y2, seed);
  };
  const kandidati = d.otvory.filter((o) => o.vnitrni.length <= maxSire);
  for (const o of kandidati) if (kanon(o) < pravdepodobnost) o.typ = 'dvere';
  /* tajné dveře: přednostně do slepých místností (ne vstup) */
  if (d.par.tajneDvere > 0) {
    const mozne = kandidati
      .filter((o) => !d.mistnosti[o.mistnost].vstup && d.mistnosti[o.mistnost].role !== 'lod')
      .map((o) => ({ o, poradi: (d.mistnosti[o.mistnost].pocetOtvoru <= 1 ? 0 : 1) + hash2(Math.round(kanon(o) * 1e6), 3, seed) }))
      .sort((a, b) => a.poradi - b.poradi);
    let n = 0;
    for (const { o } of mozne) {
      if (n >= d.par.tajneDvere) break;
      o.typ = 'tajne';
      n++;
    }
  }
  void rng;
}

/* ================================================================== vstup, hloubky, čísla */

function vybratVstup(g: Stavba, bunky: number[][]): number {
  const i = g.role.indexOf('vstup');
  if (i >= 0) return i;
  let nej = 0;
  let skore = -Infinity;
  g.rect.forEach((r, k) => {
    if (!bunky[k].length) return;
    const s = r.y + r.h - Math.abs(r.x + r.w / 2 - g.W / 2) * 0.15;
    if (s > skore) {
      skore = s;
      nej = k;
    }
  });
  return nej;
}

function stredMistnosti(d: Dungeon, m: Mistnost): Bod {
  const W = d.sirka;
  if (!m.bunky.length) return { x: m.x + m.w / 2, y: m.y + m.h / 2 };
  let sx = 0;
  let sy = 0;
  for (const i of m.bunky) {
    sx += i % W;
    sy += Math.floor(i / W);
  }
  sx /= m.bunky.length;
  sy /= m.bunky.length;
  let nej = m.bunky[0];
  let nd = Infinity;
  for (const i of m.bunky) {
    const dd = (i % W - sx) ** 2 + (Math.floor(i / W) - sy) ** 2;
    if (dd < nd) {
      nd = dd;
      nej = i;
    }
  }
  return { x: (nej % W) + 0.5, y: Math.floor(nej / W) + 0.5 };
}

function umistitVstup(d: Dungeon, rng: Rng) {
  const W = d.sirka;
  const H = d.vyska;
  const mi = d.mistnosti.findIndex((m) => m.vstup);
  const m = d.mistnosti[mi];
  if (!m) return;
  /* buňky u okraje místnosti, kudy nevede otvor */
  const uOtvoru = new Set<number>();
  for (const o of d.otvory) if (o.mistnost === mi) for (const i of o.vnitrni) uOtvoru.add(i);

  if (d.par.styl === 'ruiny') {
    /* stezka ven z mapy – dolů od nejnižší buňky místnosti */
    let nej = m.bunky[0];
    for (const i of m.bunky) {
      const y = Math.floor(i / W);
      const ny = Math.floor(nej / W);
      if (y > ny || (y === ny && Math.abs((i % W) - (m.stredX - 0.5)) < Math.abs((nej % W) - (m.stredX - 0.5)))) nej = i;
    }
    const x0 = nej % W;
    const stezka: number[] = [];
    let x = x0;
    for (let y = Math.floor(nej / W) + 1; y < H; y++) {
      if (rng.chance(0.25)) x = Math.max(2, Math.min(W - 3, x + (rng.chance(0.5) ? 1 : -1)));
      for (const dx of [0, 1]) {
        const i = y * W + x + dx;
        if (d.mapa[i] === ZED) d.mapa[i] = PODLAHA;
      }
      stezka.push(y * W + x);
    }
    d.stezkaVen = stezka;
    d.start = nej;
    return;
  }

  /* schody ke spodní (jinak libovolné) zdi, šíře 2 */
  let nejSkore = -Infinity;
  let volba: { bunky: number[]; smer: number } | null = null;
  for (const i of m.bunky) {
    const x = i % W;
    const y = (i - x) / W;
    for (let s = 0; s < 4; s++) {
      const ven = (y + DY[s]) * W + x + DX[s];
      if (d.mapa[ven] !== ZED) continue;
      /* druhá buňka podél zdi */
      const px = s === 0 || s === 2 ? 0 : 1;
      const py = 1 - px;
      const j = (y + py) * W + x + px;
      const venJ = (y + py + DY[s]) * W + x + px + DX[s];
      if (d.mistnostIdx[j] !== mi || d.mapa[venJ] !== ZED || d.mapa[j] !== PODLAHA || d.mapa[i] !== PODLAHA) continue;
      if (uOtvoru.has(i) || uOtvoru.has(j)) continue;
      const k = (s === 1 ? 10 : s === 3 ? 4 : 6) + hash2(x, y, d.par.seed) - Math.abs(x + 0.5 * px - (m.x + m.w / 2)) * 0.3;
      if (k > nejSkore) {
        nejSkore = k;
        volba = { bunky: [i, j], smer: s };
      }
    }
  }
  d.schody = volba;
  if (volba) {
    for (const i of volba.bunky) d.blokovano[i] = 1;
    /* start = buňka před schody */
    const s = volba.smer;
    d.start = volba.bunky[0] - DY[s] * W - DX[s];
    if (d.mistnostIdx[d.start] !== mi) d.start = volba.bunky[0];
  } else {
    d.start = Math.floor(m.stredY) * W + Math.floor(m.stredX);
  }
}

function spocitatHloubky(d: Dungeon) {
  const W = d.sirka;
  const H = d.vyska;
  const dist = new Int32Array(W * H).fill(-1);
  const fronta = [d.start];
  dist[d.start] = 0;
  for (let k = 0; k < fronta.length; k++) {
    const i = fronta[k];
    const x = i % W;
    const y = (i - x) / W;
    for (let s = 0; s < 4; s++) {
      const nx = x + DX[s];
      const ny = y + DY[s];
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const ni = ny * W + nx;
      if (d.mapa[ni] === ZED || dist[ni] >= 0) continue;
      dist[ni] = dist[i] + 1;
      fronta.push(ni);
    }
  }
  for (const m of d.mistnosti) {
    let min = Infinity;
    for (const i of m.bunky) if (dist[i] >= 0) min = Math.min(min, dist[i]);
    m.hloubka = Number.isFinite(min) ? min : 9999;
  }
}

function ocislovat(d: Dungeon) {
  const poradi = d.mistnosti.map((m, i) => i).sort((a, b) => (d.mistnosti[a].vstup ? -1 : d.mistnosti[b].vstup ? 1 : d.mistnosti[a].hloubka - d.mistnosti[b].hloubka));
  poradi.forEach((mi, k) => (d.mistnosti[mi].cislo = k + 1));
}

/* ================================================================== rekvizity */

interface Polohovac {
  d: Dungeon;
  obsazeno: Uint8Array;
  uDveri: Uint8Array;
}

function pripravitPolohovac(d: Dungeon): Polohovac {
  const W = d.sirka;
  const obsazeno = new Uint8Array(d.mapa.length);
  const uDveri = new Uint8Array(d.mapa.length);
  for (let i = 0; i < d.blokovano.length; i++) if (d.blokovano[i]) obsazeno[i] = 1;
  for (const o of d.otvory) {
    for (const i of [...o.vnitrni, ...o.vnejsi]) {
      const x = i % W;
      const y = (i - x) / W;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx >= 0 && ny >= 0 && nx < W && ny < d.vyska) uDveri[ny * W + nx] = 1;
        }
    }
  }
  if (d.schody) {
    for (const i of d.schody.bunky) {
      const x = i % W;
      const y = (i - x) / W;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) uDveri[(y + dy) * W + x + dx] = 1;
    }
  }
  if (d.start) uDveri[d.start] = 1;
  for (const r of d.rekvizity) {
    if (r.typ !== 'most') continue;
    for (let yy = r.y; yy < r.y + r.h; yy++) for (let xx = r.x; xx < r.x + r.w; xx++) obsazeno[yy * W + xx] = 1;
  }
  return { d, obsazeno, uDveri };
}

function volno(p: Polohovac, mi: number, x: number, y: number, w: number, h: number, voda = false) {
  const { d } = p;
  const W = d.sirka;
  for (let yy = y; yy < y + h; yy++)
    for (let xx = x; xx < x + w; xx++) {
      if (xx < 0 || yy < 0 || xx >= W || yy >= d.vyska) return false;
      const i = yy * W + xx;
      if (mi >= 0 && d.mistnostIdx[i] !== mi) return false;
      if (d.mapa[i] === ZED || d.mapa[i] === PROPAST || (!voda && d.mapa[i] === VODA)) return false;
      if (p.obsazeno[i] || p.uDveri[i]) return false;
    }
  return true;
}

/** Je obdélník přilehlý ke zdi ze strany s (0–3)? */
function uZdi(d: Dungeon, x: number, y: number, w: number, h: number, s: number) {
  const W = d.sirka;
  const cely: number[] = [];
  if (s === 0) for (let yy = y; yy < y + h; yy++) cely.push(yy * W + x + w);
  if (s === 2) for (let yy = y; yy < y + h; yy++) cely.push(yy * W + x - 1);
  if (s === 1) for (let xx = x; xx < x + w; xx++) cely.push((y + h) * W + xx);
  if (s === 3) for (let xx = x; xx < x + w; xx++) cely.push((y - 1) * W + xx);
  return cely.every((i) => i >= 0 && i < d.mapa.length && d.mapa[i] === ZED);
}

function polozit(p: Polohovac, r: Rekvizita) {
  p.d.rekvizity.push(r);
  const W = p.d.sirka;
  const cx = Math.ceil(r.w);
  const cy = Math.ceil(r.h);
  for (let yy = Math.floor(r.y); yy < Math.floor(r.y) + cy; yy++)
    for (let xx = Math.floor(r.x); xx < Math.floor(r.x) + cx; xx++) {
      const i = yy * W + xx;
      if (i < 0 || i >= p.obsazeno.length) continue;
      p.obsazeno[i] = 1;
      if (r.blokuje) p.d.blokovano[i] = 1;
    }
}

/** Zkusí položit rekvizitu na náhodné volné místo v místnosti. */
function zkusit(p: Polohovac, rng: Rng, mi: number, typ: string, w: number, h: number, blokuje: boolean, kZdi = false, pokusu = 30): boolean {
  const m = p.d.mistnosti[mi];
  for (let k = 0; k < pokusu; k++) {
    const ww = kZdi && rng.chance(0.5) ? h : w;
    const hh = ww === w ? h : w;
    const x = rng.int(m.x, m.x + m.w - ww);
    const y = rng.int(m.y, m.y + m.h - hh);
    if (!volno(p, mi, x, y, ww, hh)) continue;
    let smer = ww >= hh ? 0 : 1;
    if (kZdi) {
      const strany = [0, 1, 2, 3].filter((s) => (ww === hh || (ww > hh ? s % 2 === 1 : s % 2 === 0)) && uZdi(p.d, x, y, ww, hh, s));
      if (!strany.length) continue;
      smer = rng.pick(strany);
    }
    polozit(p, { typ, x, y, w: ww, h: hh, smer, blokuje, v: rng() });
    return true;
  }
  return false;
}

/** Drobnosti bez blokování (trosky, kosti, kaluže…) na volná místa celé mapy. */
function rozhazet(p: Polohovac, rng: Rng, typy: string[], pocet: number, jenChodby = false) {
  const { d } = p;
  const W = d.sirka;
  let n = 0;
  for (let k = 0; k < pocet * 8 && n < pocet; k++) {
    const i = rng.int(0, d.mapa.length - 1);
    if (d.mapa[i] !== PODLAHA || p.obsazeno[i] || (jenChodby && d.mistnostIdx[i] >= 0)) continue;
    const x = i % W;
    const y = (i - x) / W;
    polozit(p, { typ: rng.pick(typy), x, y, w: 1, h: 1, smer: rng.int(0, 3), blokuje: false, v: rng() });
    n++;
  }
}

function sloupy(p: Polohovac, mi: number, rng: Rng, typ = 'sloup', krok = 2) {
  const m = p.d.mistnosti[mi];
  if (m.w < 5 || m.h < 5) return;
  const svisle = m.h >= m.w;
  const pozice: [number, number][] = [];
  if (svisle) {
    for (let y = m.y + 1; y < m.y + m.h - 1; y += krok) pozice.push([m.x + 1, y], [m.x + m.w - 2, y]);
  } else {
    for (let x = m.x + 1; x < m.x + m.w - 1; x += krok) pozice.push([x, m.y + 1], [x, m.y + m.h - 2]);
  }
  for (const [x, y] of pozice) if (volno(p, mi, x, y, 1, 1)) polozit(p, { typ, x, y, w: 1, h: 1, smer: 0, blokuje: true, v: rng() });
}

const TEMATA: Record<StylId, string[]> = {
  krypta: ['hrobka', 'hrobka', 'kostnice', 'sloupova', 'svatyne', 'prazdna'],
  jeskyne: ['krapniky', 'doupe', 'houby', 'jezirko', 'balvany'],
  tvrz: ['hodovna', 'kasarna', 'sklad', 'zbrojnice', 'trunni', 'kuchyne'],
  chram: ['kaple', 'cely', 'knihovna', 'sklad', 'kaple'],
  doly: ['ruda', 'sklad', 'tabor', 'zavalena', 'ruda'],
  kanaly: ['nanos', 'doupe', 'sklad', 'nanos'],
  ruiny: ['sloupy', 'tabor', 'socha', 'studna', 'zarostla'],
  podtemno: ['houbovy', 'houbovy', 'houbovy', 'krapniky', 'doupe', 'balvany', 'krystaly'],
  ledova: ['snezna', 'snezna', 'zmrzla', 'krapniky', 'krystaly', 'doupe', 'balvany'],
};

function umistitRekvizity(d: Dungeon, rng: Rng) {
  const p = pripravitPolohovac(d);
  const styl = d.par.styl;
  d.mistnosti.forEach((m, mi) => {
    if (!m.bunky.length) return;
    let tema = rng.pick(TEMATA[styl]);
    if (styl === 'podtemno' && m.bunky.length && m.bunky.filter((i) => d.kamenne[i]).length > m.bunky.length * 0.6) tema = 'kamenna';
    if (m.role === 'lod') tema = 'lod';
    if (m.role === 'svatyne') tema = 'oltar';
    if (m.vstup) tema = styl === 'ruiny' ? 'zarostla' : 'vstup';
    if (d.styl.tvar === 'symetricky' && m.role === 'bezna') {
      /* souměrné boční místnosti: téma podle kanonické polohy */
      const cx = Math.min(m.x, d.sirka - m.x - m.w);
      tema = TEMATA.chram[Math.floor(hash2(cx, m.y, d.par.seed) * TEMATA.chram.length)];
    }
    m.tema = tema;
    const plocha = m.bunky.length;
    const r = (n: number) => Math.max(1, Math.round(n));
    switch (tema) {
      case 'hrobka': {
        const svisle = m.h > m.w;
        for (let k = 0; k < r(plocha / 9); k++) zkusit(p, rng, mi, 'sarkofag', svisle ? 1 : 2, svisle ? 2 : 1, true);
        rozhazetVMistnosti(p, rng, mi, ['kosti', 'trosky', 'svicky'], r(plocha / 10));
        break;
      }
      case 'kostnice':
        for (let k = 0; k < r(plocha / 10); k++) zkusit(p, rng, mi, 'regal', 2, 1, true, true);
        rozhazetVMistnosti(p, rng, mi, ['kosti', 'kosti', 'lebky', 'trosky'], r(plocha / 5));
        break;
      case 'sloupova':
        sloupy(p, mi, rng);
        zkusit(p, rng, mi, 'socha', 1, 1, true);
        rozhazetVMistnosti(p, rng, mi, ['trosky', 'kosti'], r(plocha / 12));
        break;
      case 'svatyne':
      case 'kaple':
        zkusit(p, rng, mi, 'oltar', 2, 1, true, true, 60);
        zkusit(p, rng, mi, 'zaroviste', 1, 1, true);
        zkusit(p, rng, mi, 'zaroviste', 1, 1, true);
        rozhazetVMistnosti(p, rng, mi, ['svicky', 'svicky', 'koberec_maly'], r(plocha / 10));
        break;
      case 'houbovy':
        for (let k = 0; k < r(plocha / 16); k++) zkusit(p, rng, mi, 'houba_velka', 1, 1, true);
        rozhazetVMistnosti(p, rng, mi, ['houby_zari', 'houby_zari', 'houby_zari', 'kaluz'], r(plocha / 3.5));
        zkusit(p, rng, mi, 'krapnik', 1, 1, true);
        break;
      case 'krystaly':
        for (let k = 0; k < r(plocha / 14); k++) zkusit(p, rng, mi, 'krystal', 1, 1, true);
        rozhazetVMistnosti(p, rng, mi, styl === 'ledova' ? ['snih', 'snih', 'trosky'] : ['houby_zari', 'trosky'], r(plocha / 6));
        break;
      case 'kamenna': {
        if (m.w >= 5 && m.h >= 5) sloupy(p, mi, rng, 'sloup_rezany', 2);
        else
          for (const [px, py] of [[m.x + 1, m.y + 1], [m.x + m.w - 2, m.y + m.h - 2]] as [number, number][])
            if (volno(p, mi, px, py, 1, 1)) polozit(p, { typ: 'sloup_rezany', x: px, y: py, w: 1, h: 1, smer: 0, blokuje: true, v: rng() });
        zkusit(p, rng, mi, 'oltar', 2, 1, true, true, 60);
        zkusit(p, rng, mi, 'socha', 1, 1, true, true);
        zkusit(p, rng, mi, 'zaroviste', 1, 1, true);
        rozhazetVMistnosti(p, rng, mi, ['kosti', 'trosky', 'svicky'], r(plocha / 10));
        break;
      }
      case 'snezna':
        for (let k = 0; k < r(plocha / 14); k++) zkusit(p, rng, mi, 'led_blok', 1, 1, true);
        rozhazetVMistnosti(p, rng, mi, ['snih', 'snih', 'snih', 'trosky'], r(plocha / 3.5));
        zkusit(p, rng, mi, 'krapnik', 1, 1, true);
        break;
      case 'zmrzla':
        for (let k = 0; k < r(plocha / 22) + 1; k++) zkusit(p, rng, mi, 'zmrzly', 1, 1, true);
        for (let k = 0; k < r(plocha / 18); k++) zkusit(p, rng, mi, 'led_blok', 1, 1, true);
        rozhazetVMistnosti(p, rng, mi, ['snih', 'snih', 'kosti'], r(plocha / 6));
        break;
      case 'prazdna':
      case 'zavalena':
        for (let k = 0; k < r(plocha / 14); k++) zkusit(p, rng, mi, 'balvan', 1, 1, true);
        rozhazetVMistnosti(p, rng, mi, ['trosky', 'trosky', 'kosti'], r(plocha / 5));
        break;
      case 'krapniky':
        for (let k = 0; k < r(plocha / 10); k++) zkusit(p, rng, mi, 'krapnik', 1, 1, true);
        rozhazetVMistnosti(p, rng, mi, ['trosky', 'kaluz'], r(plocha / 10));
        break;
      case 'doupe':
        zkusit(p, rng, mi, 'pelech', 1, 1, false);
        zkusit(p, rng, mi, 'ohniste', 1, 1, false);
        rozhazetVMistnosti(p, rng, mi, ['kosti', 'kosti', 'lebky', 'trosky'], r(plocha / 6));
        break;
      case 'houby':
        rozhazetVMistnosti(p, rng, mi, ['houby', 'houby', 'houby', 'kaluz'], r(plocha / 5));
        zkusit(p, rng, mi, 'krapnik', 1, 1, true);
        break;
      case 'jezirko':
        zkusit(p, rng, mi, 'jezirko', 2, 2, true, false, 60);
        rozhazetVMistnosti(p, rng, mi, ['kaluz', 'houby', 'trosky'], r(plocha / 9));
        break;
      case 'balvany':
        for (let k = 0; k < r(plocha / 16); k++) zkusit(p, rng, mi, 'balvan_velky', 2, 2, true);
        for (let k = 0; k < r(plocha / 12); k++) zkusit(p, rng, mi, 'balvan', 1, 1, true);
        rozhazetVMistnosti(p, rng, mi, ['trosky'], r(plocha / 8));
        break;
      case 'hodovna': {
        const svisle = m.h > m.w;
        const delka = Math.max(2, Math.min(5, (svisle ? m.h : m.w) - 3));
        const ok = zkusit(p, rng, mi, 'stul', svisle ? 1 : delka, svisle ? delka : 1, true, false, 60);
        if (!ok) zkusit(p, rng, mi, 'stul', 2, 1, true);
        zkusit(p, rng, mi, 'krb', 2, 1, true, true, 50);
        for (let k = 0; k < r(plocha / 10); k++) zkusit(p, rng, mi, 'zidle', 1, 1, false);
        zkusit(p, rng, mi, 'sud', 1, 1, true, true);
        break;
      }
      case 'kasarna':
        for (let k = 0; k < r(plocha / 7); k++) zkusit(p, rng, mi, 'postel', 1, 2, true, true);
        zkusit(p, rng, mi, 'stul', 1, 1, true);
        zkusit(p, rng, mi, 'stojan', 2, 1, true, true);
        break;
      case 'sklad':
        for (let k = 0; k < r(plocha / 5); k++) zkusit(p, rng, mi, rng.chance(0.5) ? 'bedna' : 'sud', 1, 1, true, rng.chance(0.7));
        rozhazetVMistnosti(p, rng, mi, ['pytle', 'trosky'], r(plocha / 12));
        break;
      case 'zbrojnice':
        for (let k = 0; k < r(plocha / 8); k++) zkusit(p, rng, mi, 'stojan', 2, 1, true, true);
        zkusit(p, rng, mi, 'stul', 2, 1, true);
        zkusit(p, rng, mi, 'bedna', 1, 1, true, true);
        break;
      case 'trunni':
        if (m.w >= 4 && m.h >= 4) {
          const x0 = m.x + 1;
          const y0 = m.y + 1;
          polozitKoberec(p, mi, x0, y0, m.w - 2, m.h - 2, rng);
        }
        sloupy(p, mi, rng);
        zkusit(p, rng, mi, 'trun', 1, 1, true, true, 60);
        zkusit(p, rng, mi, 'zaroviste', 1, 1, true);
        break;
      case 'kuchyne':
        zkusit(p, rng, mi, 'krb', 2, 1, true, true, 50);
        zkusit(p, rng, mi, 'stul', 2, 1, true);
        for (let k = 0; k < r(plocha / 9); k++) zkusit(p, rng, mi, rng.chance(0.5) ? 'sud' : 'bedna', 1, 1, true, true);
        break;
      case 'cely':
        for (let k = 0; k < r(plocha / 6); k++) zkusit(p, rng, mi, 'postel', 1, 2, true, true);
        zkusit(p, rng, mi, 'svicky', 1, 1, false);
        break;
      case 'knihovna':
        for (let k = 0; k < r(plocha / 6); k++) zkusit(p, rng, mi, 'regal', 2, 1, true, true);
        zkusit(p, rng, mi, 'stul', 1, 1, true);
        break;
      case 'ruda':
        for (let k = 0; k < r(plocha / 8); k++) zkusit(p, rng, mi, 'ruda', 1, 1, false);
        zkusit(p, rng, mi, 'vozik', 1, 1, true);
        zkusit(p, rng, mi, 'bedna', 1, 1, true, true);
        rozhazetVMistnosti(p, rng, mi, ['trosky', 'krumpac'], r(plocha / 10));
        break;
      case 'tabor':
        zkusit(p, rng, mi, 'ohniste', 1, 1, false);
        for (let k = 0; k < r(plocha / 10); k++) zkusit(p, rng, mi, 'pelech', 1, 1, false);
        zkusit(p, rng, mi, rng.chance(0.5) ? 'bedna' : 'sud', 1, 1, true, true);
        rozhazetVMistnosti(p, rng, mi, ['pytle', 'kosti'], r(plocha / 14));
        break;
      case 'nanos':
        for (let k = 0; k < r(plocha / 9); k++) zkusit(p, rng, mi, 'nanos', 1, 1, false);
        rozhazetVMistnosti(p, rng, mi, ['trosky', 'kosti', 'kaluz', 'sud_rozbity'], r(plocha / 7));
        break;
      case 'lod': {
        /* hlavní loď chrámu: koberec, sloupořadí, lavice */
        polozitKoberec(p, mi, m.x + m.w / 2 - 1, m.y + 1, 2, m.h - 2, rng);
        for (let y = m.y + 1; y < m.y + m.h - 1; y += 2) {
          for (const x of [m.x, m.x + m.w - 1]) if (volno(p, mi, x, y, 1, 1)) polozit(p, { typ: 'sloup', x, y, w: 1, h: 1, smer: 0, blokuje: true, v: hash2(Math.min(x, d.sirka - 1 - x), y, 1) });
        }
        const sirkaLavice = Math.max(1, m.w / 2 - 2);
        for (let y = m.y + 2; y < m.y + m.h - 2; y += 2) {
          const xl = m.x + 1;
          const xr = m.x + m.w - 1 - sirkaLavice;
          if (volno(p, mi, xl, y, sirkaLavice, 1) && volno(p, mi, xr, y, sirkaLavice, 1)) {
            polozit(p, { typ: 'lavice', x: xl, y, w: sirkaLavice, h: 1, smer: 0, blokuje: true, v: 0.3 });
            polozit(p, { typ: 'lavice', x: xr, y, w: sirkaLavice, h: 1, smer: 0, blokuje: true, v: 0.3 });
          }
        }
        break;
      }
      case 'oltar': {
        const x = m.x + m.w / 2 - 1;
        polozit(p, { typ: 'oltar', x, y: m.y, w: 2, h: 1, smer: 3, blokuje: true, v: 0.5 });
        for (const zx of [m.x, m.x + m.w - 1]) if (volno(p, mi, zx, m.y, 1, 1)) polozit(p, { typ: 'zaroviste', x: zx, y: m.y, w: 1, h: 1, smer: 0, blokuje: true, v: 0.5 });
        if (m.h >= 4) for (const zx of [m.x, m.x + m.w - 1]) if (volno(p, mi, zx, m.y + m.h - 2, 1, 1)) polozit(p, { typ: 'socha', x: zx, y: m.y + m.h - 2, w: 1, h: 1, smer: 0, blokuje: true, v: 0.5 });
        break;
      }
      case 'vstup':
        rozhazetVMistnosti(p, rng, mi, styl === 'jeskyne' || styl === 'doly' || styl === 'podtemno' || styl === 'ledova' ? ['trosky'] : ['trosky', 'svicky'], r(plocha / 14));
        if (styl === 'chram' || styl === 'krypta' || styl === 'tvrz') zkusit(p, rng, mi, 'zaroviste', 1, 1, true);
        break;
      case 'sloupy':
        for (let k = 0; k < r(plocha / 9); k++) zkusit(p, rng, mi, rng.chance(0.6) ? 'sloup_zlomeny' : 'sloup', 1, 1, true);
        rozhazetVMistnosti(p, rng, mi, ['trosky', 'ker', 'kameny'], r(plocha / 6));
        break;
      case 'socha':
        zkusit(p, rng, mi, 'socha', 1, 1, true);
        for (let k = 0; k < r(plocha / 14); k++) zkusit(p, rng, mi, 'sloup_zlomeny', 1, 1, true);
        rozhazetVMistnosti(p, rng, mi, ['ker', 'trosky', 'kameny'], r(plocha / 6));
        break;
      case 'studna':
        zkusit(p, rng, mi, 'studna', 1, 1, true, false, 50);
        zkusit(p, rng, mi, 'kmen', 2, 1, true);
        rozhazetVMistnosti(p, rng, mi, ['ker', 'kameny', 'trosky'], r(plocha / 6));
        break;
      case 'zarostla':
        for (let k = 0; k < r(plocha / 16); k++) zkusit(p, rng, mi, 'strom', 1, 1, true);
        zkusit(p, rng, mi, 'kmen', 2, 1, true);
        rozhazetVMistnosti(p, rng, mi, ['ker', 'ker', 'kameny'], r(plocha / 5));
        break;
    }
  });

  /* chodby */
  if (styl === 'doly') {
    /* výdřeva přes chodby */
    const W = d.sirka;
    for (const c of d.cesty) {
      for (let k = 2; k < c.length - 2; k += 4) {
        const i = c[k];
        if (d.mistnostIdx[i] >= 0 || p.obsazeno[i]) continue;
        const a = c[k - 1];
        const svisle = Math.abs(a - i) === W;
        polozit(p, { typ: 'vydreva', x: i % W, y: Math.floor(i / W), w: 1, h: 1, smer: svisle ? 1 : 0, blokuje: false, v: rng() });
      }
    }
    rozhazet(p, rng, ['trosky', 'krumpac', 'ruda'], Math.round(d.mapa.length / 90), true);
  } else if (styl === 'jeskyne') {
    rozhazet(p, rng, ['trosky', 'trosky', 'kaluz', 'houby'], Math.round(d.mapa.length / 70), true);
  } else if (styl === 'podtemno') {
    rozhazet(p, rng, ['trosky', 'houby_zari', 'houby_zari', 'houby_zari', 'kaluz'], Math.round(d.mapa.length / 45), true);
  } else if (styl === 'ledova') {
    rozhazet(p, rng, ['snih', 'snih', 'snih', 'trosky', 'kosti'], Math.round(d.mapa.length / 45), true);
  } else if (styl === 'kanaly') {
    rozhazet(p, rng, ['trosky', 'kaluz', 'nanos'], Math.round(d.mapa.length / 90), true);
  } else if (styl === 'ruiny') {
    rozhazet(p, rng, ['ker', 'kameny', 'trosky'], Math.round(d.mapa.length / 60), true);
  } else {
    rozhazet(p, rng, ['trosky', 'kosti'], Math.round(d.mapa.length / 140), true);
  }
}

function rozhazetVMistnosti(p: Polohovac, rng: Rng, mi: number, typy: string[], pocet: number) {
  const m = p.d.mistnosti[mi];
  const W = p.d.sirka;
  let n = 0;
  for (let k = 0; k < pocet * 6 && n < pocet; k++) {
    const i = rng.pick(m.bunky);
    if (p.obsazeno[i] || p.d.mapa[i] !== PODLAHA) continue;
    polozit(p, { typ: rng.pick(typy), x: i % W, y: Math.floor(i / W), w: 1, h: 1, smer: rng.int(0, 3), blokuje: false, v: rng() });
    n++;
  }
}

function polozitKoberec(p: Polohovac, mi: number, x: number, y: number, w: number, h: number, rng: Rng) {
  if (w < 1 || h < 1) return;
  /* koberec neblokuje a neobsazuje – kreslí se pod ostatním */
  p.d.rekvizity.unshift({ typ: 'koberec', x, y, w, h, smer: 0, blokuje: false, v: rng() });
  void mi;
}

/* ================================================================== truhly a pasti */

function umistitTruhly(d: Dungeon, rng: Rng) {
  if (d.par.poklady <= 0) return;
  const p = pripravitPolohovac(d);
  for (const r of d.rekvizity) {
    for (let yy = Math.floor(r.y); yy < Math.floor(r.y) + Math.ceil(r.h); yy++)
      for (let xx = Math.floor(r.x); xx < Math.floor(r.x) + Math.ceil(r.w); xx++) if (r.typ !== 'koberec') p.obsazeno[yy * d.sirka + xx] = 1;
  }
  const W = d.sirka;
  /* hlubší a slepé místnosti dřív */
  const poradi = d.mistnosti
    .map((m, i) => ({ i, k: (m.vstup ? -1000 : 0) + m.hloubka * (m.pocetOtvoru <= 1 ? 2 : 1) + rng() * 20 }))
    .sort((a, b) => b.k - a.k);
  let n = 0;
  for (let kolo = 0; kolo < 3 && n < d.par.poklady; kolo++) {
    for (const { i: mi } of poradi) {
      if (n >= d.par.poklady) break;
      const m = d.mistnosti[mi];
      if (m.vstup && d.mistnosti.length > 2) continue;
      const kZdi = m.bunky.filter((i) => {
        const x = i % W;
        const y = (i - x) / W;
        return volno(p, mi, x, y, 1, 1) && [0, 1, 2, 3].some((s) => uZdi(d, x, y, 1, 1, s));
      });
      if (!kZdi.length) continue;
      const i = rng.pick(kZdi);
      d.truhly.push({ x: i % W, y: Math.floor(i / W) });
      p.obsazeno[i] = 1;
      d.blokovano[i] = 1;
      n++;
    }
  }
}

function umistitPasti(d: Dungeon, rng: Rng) {
  if (d.par.pasti <= 0) return;
  const W = d.sirka;
  const p = pripravitPolohovac(d);
  for (const t of d.truhly) p.obsazeno[t.y * W + t.x] = 1;
  const kandidati: number[] = [];
  for (let i = 0; i < d.mapa.length; i++) {
    if (d.mapa[i] !== PODLAHA || p.obsazeno[i] || d.blokovano[i]) continue;
    const mi = d.mistnostIdx[i];
    if (mi >= 0 && d.mistnosti[mi].vstup) continue;
    if (Math.abs((i % W) - (d.start % W)) + Math.abs(Math.floor(i / W) - Math.floor(d.start / W)) < 4) continue;
    kandidati.push(i);
  }
  /* přednost chodbám a vstupům do místností */
  const vahy = kandidati.map((i) => (d.mistnostIdx[i] < 0 ? 3 : p.uDveri[i] ? 2 : 1));
  const vybrane = new Set<number>();
  for (let k = 0; k < d.par.pasti * 10 && vybrane.size < d.par.pasti && kandidati.length; k++) {
    const i = kandidati[rng.vaha(vahy)];
    const x = i % W;
    const y = (i - x) / W;
    if ([...vybrane].some((j) => Math.abs((j % W) - x) + Math.abs(Math.floor(j / W) - y) < 5)) continue;
    vybrane.add(i);
  }
  for (const i of vybrane) d.pasti.push({ x: i % W, y: Math.floor(i / W) });
}


/* ================================================================== propasti, trhliny, jezera (Podtemno, Ledová jeskyně) */

/** Buňky, které se nesmí přehradit propastí ani zalít: okolí otvorů, vstupu a schodů. */
function chraneneBunky(d: Dungeon): Uint8Array {
  const W = d.sirka;
  const out = new Uint8Array(d.mapa.length);
  const kolem = (i: number, r: number) => {
    const x = i % W;
    const y = (i - x) / W;
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < W && ny < d.vyska) out[ny * W + nx] = 1;
      }
  };
  for (const o of d.otvory) for (const i of [...o.vnitrni, ...o.vnejsi]) kolem(i, 1);
  kolem(d.start, 3);
  if (d.schody) for (const i of d.schody.bunky) kolem(i, 2);
  return out;
}

/** Počet políček dosažitelných ze startu bez přechodu přes propast. */
function dosazitelne(d: Dungeon): number {
  const W = d.sirka;
  const vid = new Uint8Array(d.mapa.length);
  const fronta = [d.start];
  vid[d.start] = 1;
  for (let k = 0; k < fronta.length; k++) {
    const i = fronta[k];
    const x = i % W;
    const y = (i - x) / W;
    for (let s = 0; s < 4; s++) {
      const nx = x + DX[s];
      const ny = y + DY[s];
      if (nx < 0 || ny < 0 || nx >= W || ny >= d.vyska) continue;
      const ni = ny * W + nx;
      if (vid[ni] || d.mapa[ni] === ZED || d.mapa[ni] === PROPAST) continue;
      vid[ni] = 1;
      fronta.push(ni);
    }
  }
  return fronta.length;
}

function pridatPropasti(d: Dungeon, rng: Rng) {
  const W = d.sirka;
  const led = d.par.styl === 'ledova';
  const sirka = led ? 1 : 2;
  const chraneno = chraneneBunky(d);
  const mozne = rng.shuffle(
    d.mistnosti.map((m, mi) => ({ m, mi })).filter(({ m }) => !m.vstup && m.bunky.length >= 18 && Math.min(m.w, m.h) >= 4 && m.hloubka < 9999),
  );
  let zakladni = dosazitelne(d);
  let hotovo = 0;
  const maxPocet = led ? 3 : 3;
  for (const { m, mi } of mozne) {
    if (hotovo >= maxPocet) break;
    if (!rng.chance(led ? 0.4 : 0.5)) continue;
    const vodorovne = m.w === m.h ? rng.chance(0.5) : m.w > m.h ? rng.chance(0.78) : rng.chance(0.22);
    const stred = vodorovne ? Math.round(m.stredY - sirka / 2 + rng.range(-0.6, 0.6)) : Math.round(m.stredX - sirka / 2 + rng.range(-0.6, 0.6));
    const od = vodorovne ? m.x : m.y;
    const delka = vodorovne ? m.w : m.h;
    /* trhlina po sloupcích/řádcích místnosti, mírně zvlněná */
    const sloupce: number[][] = [];
    let c0 = stred;
    for (let t = 0; t < delka; t++) {
      const predchozi = c0;
      if (rng.chance(0.3)) c0 += rng.pick([-1, 1]);
      c0 = Math.max(stred - 1, Math.min(stred + 1, c0));
      const bunky: number[] = [];
      /* při posunu zasáhne trhlina i do předchozí řady, ať je čtyřsouvislá */
      const q0 = t > 0 ? Math.min(c0, predchozi) : c0;
      const q1 = (t > 0 ? Math.max(c0, predchozi) : c0) + sirka - 1;
      for (let q = q0; q <= q1; q++) {
        const x = vodorovne ? od + t : q;
        const y = vodorovne ? q : od + t;
        if (x < 0 || y < 0 || x >= W || y >= d.vyska) continue;
        const i = y * W + x;
        if (d.mistnostIdx[i] !== mi || d.mapa[i] !== PODLAHA || chraneno[i]) continue;
        bunky.push(i);
      }
      sloupce.push(bunky);
    }
    const nenulove = sloupce.map((b, t) => ({ b, t })).filter(({ b }) => b.length);
    if (nenulove.length < 4) continue;
    /* mosty: lanové nebo kamenné, 1–2 na trhlinu, aspoň 3 sloupce od sebe */
    const mosty: number[] = [];
    const pocetMostu = nenulove.length >= 9 ? rng.int(1, 2) : 1;
    for (let k = 0; k < pocetMostu; k++) {
      for (let pokus = 0; pokus < 12; pokus++) {
        const t = nenulove[Math.floor(nenulove.length * (0.2 + rng() * 0.6))].t;
        if (mosty.every((u) => Math.abs(u - t) >= 3)) {
          mosty.push(t);
          break;
        }
      }
    }
    if (!mosty.length) mosty.push(nenulove[Math.floor(nenulove.length / 2)].t);
    const zmeneno: number[] = [];
    const nove: Rekvizita[] = [];
    sloupce.forEach((bunky, t) => {
      if (mosty.includes(t) && bunky.length) {
        const xs = bunky.map((i) => i % W);
        const ys = bunky.map((i) => Math.floor(i / W));
        const x0 = Math.min(...xs);
        const y0 = Math.min(...ys);
        nove.push({ typ: 'most', x: x0, y: y0, w: Math.max(...xs) - x0 + 1, h: Math.max(...ys) - y0 + 1, smer: vodorovne ? 1 : 0, blokuje: false, v: led ? 0.9 : rng() });
        return;
      }
      for (const i of bunky) {
        d.mapa[i] = PROPAST;
        zmeneno.push(i);
      }
    });
    let nepodarilo = dosazitelne(d) < zakladni - zmeneno.length;
    /* odříznuté kapsy: přidej další mosty tam, kde pomůžou */
    if (nepodarilo) {
      for (const t of rng.shuffle(nenulove.map((q) => q.t).filter((q) => !mosty.includes(q)))) {
        const bunky = sloupce[t];
        const zbyva = zmeneno.filter((i) => !bunky.includes(i));
        const pred = zmeneno.length;
        for (const i of bunky) d.mapa[i] = PODLAHA;
        const xs = bunky.map((i) => i % W);
        const ys = bunky.map((i) => Math.floor(i / W));
        const x0 = Math.min(...xs);
        const y0 = Math.min(...ys);
        nove.push({ typ: 'most', x: x0, y: y0, w: Math.max(...xs) - x0 + 1, h: Math.max(...ys) - y0 + 1, smer: vodorovne ? 1 : 0, blokuje: false, v: led ? 0.9 : rng() });
        zmeneno.length = 0;
        zmeneno.push(...zbyva);
        void pred;
        if (dosazitelne(d) >= zakladni - zmeneno.length) {
          nepodarilo = false;
          break;
        }
      }
    }
    if (nepodarilo) {
      for (const i of zmeneno) d.mapa[i] = PODLAHA;
      continue;
    }
    d.rekvizity.push(...nove);
    zakladni -= zmeneno.length;
    hotovo++;
  }
}

/** Jezera ve větších místnostech a potůčky v chodbách (Podtemno: podzemní voda, Ledová jeskyně: zamrzlá voda). */
function pridatVodu(d: Dungeon, rng: Rng) {
  const W = d.sirka;
  const chraneno = chraneneBunky(d);
  const led = d.par.styl === 'ledova';
  const mozne = rng.shuffle(d.mistnosti.map((m, mi) => ({ m, mi })).filter(({ m }) => !m.vstup && m.bunky.length >= 22 && Math.min(m.w, m.h) >= 5));
  let pocet = 0;
  for (const { m, mi } of mozne) {
    if (pocet >= 2) break;
    if (!rng.chance(led ? 0.55 : 0.45)) continue;
    const stred = { x: m.stredX + rng.range(-0.7, 0.7), y: m.stredY + rng.range(-0.7, 0.7) };
    const r = Math.max(1.6, Math.min(m.w, m.h) / 2 - 0.9) * rng.range(0.85, 1.1);
    const faze = rng() * 6;
    let n = 0;
    for (const i of m.bunky) {
      if (d.mapa[i] !== PODLAHA || chraneno[i]) continue;
      const x = i % W;
      const y = (i - x) / W;
      const uhel = Math.atan2(y + 0.5 - stred.y, x + 0.5 - stred.x);
      const dst = Math.hypot(x + 0.5 - stred.x, y + 0.5 - stred.y) * (1 + 0.18 * Math.sin(uhel * 3 + faze) + 0.1 * Math.sin(uhel * 5 + faze * 2));
      if (dst < r && d.mapa[i] === PODLAHA && d.mistnostIdx[i] === mi) {
        d.mapa[i] = VODA;
        n++;
      }
    }
    if (n >= 4) pocet++;
  }
  /* potůček / zamrzlý potok chodbou */
  if (rng.chance(0.65)) {
    const cesty = rng.shuffle(d.cesty.filter((c) => c.length >= 12));
    for (const c of cesty.slice(0, 1)) {
      const od = Math.floor(c.length * 0.18);
      const doo = Math.floor(c.length * 0.82);
      for (let k = od; k < doo; k++) {
        const i = c[k];
        if (d.mapa[i] !== PODLAHA || d.mistnostIdx[i] >= 0 || chraneno[i]) continue;
        d.mapa[i] = VODA;
      }
    }
  }
}

/* ================================================================== zdi pro dynamickou mlhu */

function stenyZBunek(d: Dungeon): Stena[] {
  const { sirka: W, vyska: H, bunka: b } = d;
  const pevne = (x: number, y: number, nx: number, ny: number) => {
    if (nx < 0 || ny < 0 || nx >= W || ny >= H) return false;
    return (d.mapa[y * W + x] === ZED) !== (d.mapa[ny * W + nx] === ZED);
  };
  const out: Stena[] = [];
  let n = 0;
  /* vodorovné hrany na linii y (mezi řádky y−1 a y) */
  for (let y = 1; y < H; y++) {
    let zac = -1;
    for (let x = 0; x <= W; x++) {
      const e = x < W && pevne(x, y - 1, x, y);
      if (e && zac < 0) zac = x;
      if (!e && zac >= 0) {
        out.push({ id: `g${n++}`, body: [zac * b, y * b, x * b, y * b], typ: 'zed', otevreno: false });
        zac = -1;
      }
    }
  }
  for (let x = 1; x < W; x++) {
    let zac = -1;
    for (let y = 0; y <= H; y++) {
      const e = y < H && pevne(x - 1, y, x, y);
      if (e && zac < 0) zac = y;
      if (!e && zac >= 0) {
        out.push({ id: `g${n++}`, body: [x * b, zac * b, x * b, y * b], typ: 'zed', otevreno: false });
        zac = -1;
      }
    }
  }
  return out;
}

function pridatDvere(d: Dungeon) {
  const b = d.bunka;
  let n = 0;
  for (const o of d.otvory) {
    if (o.typ === 'otvor') continue;
    /* u organických zdí dveře kousek přesahují, ať mezi nimi a zdí nezůstane škvíra */
    const e = d.obrysy ? b * 0.15 : 0;
    const sv = o.x1 === o.x2;
    d.steny.push({
      id: `${o.typ === 'tajne' ? 't' : 'd'}${n++}`,
      body: [Math.round(o.x1 * b - (sv ? 0 : e)), Math.round(o.y1 * b - (sv ? e : 0)), Math.round(o.x2 * b + (sv ? 0 : e)), Math.round(o.y2 * b + (sv ? e : 0))],
      typ: 'dvere',
      otevreno: false,
    });
  }
}

/* ------------------------------------------------------------------ organický obrys jeskyní (marching squares) */

function obrysJeskyne(d: Dungeon, drsnost: number): number[][] {
  const { sirka: W, vyska: H } = d;
  return marchingObrys(d, (x, y) => (d.mapa[y * W + x] !== ZED ? 1 : 0), drsnost, odvoditSeed(d.par.seed, 9), d.kamenne.includes(1) ? d.kamenne : null);
}

/** Hladký obrys oblasti zadané predikátem (marching squares); `ostre` = buňky s rovnými stěnami (kamenné komnaty). */
function marchingObrys(d: Dungeon, jePlne: (x: number, y: number) => number, drsnost: number, seed: number, ostre: Uint8Array | null): number[][] {
  const { sirka: W, vyska: H, bunka: b } = d;
  const CW = W + 1;
  const v = new Float32Array(CW * (H + 1));
  const plne = (x: number, y: number) => (x < 0 || y < 0 || x >= W || y >= H ? 0 : jePlne(x, y));
  const ostra = (x: number, y: number) => (ostre && x >= 0 && y >= 0 && x < W && y < H ? ostre[y * W + x] : 0);
  for (let j = 0; j <= H; j++)
    for (let i = 0; i <= W; i++) {
      let s = (plne(i - 1, j - 1) + plne(i, j - 1) + plne(i - 1, j) + plne(i, j)) / 4;
      if (s > 0 && s < 1) {
        if (ostre && (ostra(i - 1, j - 1) || ostra(i, j - 1) || ostra(i - 1, j) || ostra(i, j))) s = Math.max(s, 0.5001);
        else s += 0.18 + (hash2(i, j, seed) - 0.5) * drsnost;
      }
      v[j * CW + i] = s;
    }
  const T = 0.5;
  /* body na hranách: klíč hrany → [x, y] */
  const bod = (i0: number, j0: number, i1: number, j1: number): [number, number, string] => {
    const a = v[j0 * CW + i0];
    const c = v[j1 * CW + i1];
    const t = Math.abs(c - a) < 1e-6 ? 0.5 : Math.max(0.08, Math.min(0.92, (T - a) / (c - a)));
    const klic = i0 === i1 ? `v${i0},${Math.min(j0, j1)}` : `h${Math.min(i0, i1)},${j0}`;
    return [(i0 + (i1 - i0) * t) * b, (j0 + (j1 - j0) * t) * b, klic];
  };
  const seg: [number, number, string, number, number, string][] = [];
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const tl = v[j * CW + i] > T ? 1 : 0;
      const tr = v[j * CW + i + 1] > T ? 1 : 0;
      const br = v[(j + 1) * CW + i + 1] > T ? 1 : 0;
      const bl = v[(j + 1) * CW + i] > T ? 1 : 0;
      const k = tl * 8 + tr * 4 + br * 2 + bl;
      if (k === 0 || k === 15) continue;
      const top = () => bod(i, j, i + 1, j);
      const right = () => bod(i + 1, j, i + 1, j + 1);
      const bottom = () => bod(i, j + 1, i + 1, j + 1);
      const left = () => bod(i, j, i, j + 1);
      const s = (p: [number, number, string], q: [number, number, string]) => seg.push([...p, ...q]);
      const stredV = (v[j * CW + i] + v[j * CW + i + 1] + v[(j + 1) * CW + i + 1] + v[(j + 1) * CW + i]) / 4;
      switch (k) {
        case 1: case 14: s(left(), bottom()); break;
        case 2: case 13: s(bottom(), right()); break;
        case 3: case 12: s(left(), right()); break;
        case 4: case 11: s(top(), right()); break;
        case 6: case 9: s(top(), bottom()); break;
        case 7: case 8: s(left(), top()); break;
        case 5:
          if (stredV > T) { s(left(), top()); s(bottom(), right()); } else { s(left(), bottom()); s(top(), right()); }
          break;
        case 10:
          if (stredV > T) { s(top(), right()); s(left(), bottom()); } else { s(left(), top()); s(bottom(), right()); }
          break;
      }
    }
  /* spojit úsečky do uzavřených mnohoúhelníků */
  const podleKlice = new Map<string, number[]>();
  seg.forEach((sg, k) => {
    for (const kl of [sg[2], sg[5]]) {
      if (!podleKlice.has(kl)) podleKlice.set(kl, []);
      podleKlice.get(kl)!.push(k);
    }
  });
  const pouzito = new Uint8Array(seg.length);
  const polygony: number[][] = [];
  for (let k = 0; k < seg.length; k++) {
    if (pouzito[k]) continue;
    pouzito[k] = 1;
    const body: number[] = [seg[k][0], seg[k][1], seg[k][3], seg[k][4]];
    let klic = seg[k][5];
    const prvni = seg[k][2];
    for (let ochrana = 0; ochrana < seg.length && klic !== prvni; ochrana++) {
      const dalsi = (podleKlice.get(klic) ?? []).find((q) => !pouzito[q]);
      if (dalsi == null) break;
      pouzito[dalsi] = 1;
      const sg = seg[dalsi];
      if (sg[2] === klic) {
        body.push(sg[3], sg[4]);
        klic = sg[5];
      } else {
        body.push(sg[0], sg[1]);
        klic = sg[2];
      }
    }
    if (body.length >= 8) polygony.push(zjednodusit(drsnost > 0.32 ? chaikin(body) : body, b * 0.05));
  }
  return polygony;
}

function chaikin(b: number[]): number[] {
  const out: number[] = [];
  const n = b.length / 2;
  for (let i = 0; i < n; i++) {
    const x0 = b[i * 2];
    const y0 = b[i * 2 + 1];
    const x1 = b[((i + 1) % n) * 2];
    const y1 = b[((i + 1) % n) * 2 + 1];
    out.push(x0 * 0.75 + x1 * 0.25, y0 * 0.75 + y1 * 0.25, x0 * 0.25 + x1 * 0.75, y0 * 0.25 + y1 * 0.75);
  }
  return out;
}

/** Douglas–Peucker pro uzavřený mnohoúhelník. */
function zjednodusit(b: number[], tol: number): number[] {
  const n = b.length / 2;
  if (n < 6) return b;
  const drzet = new Uint8Array(n);
  const dp = (a: number, c: number) => {
    const ax = b[a * 2];
    const ay = b[a * 2 + 1];
    const cx = b[(c % n) * 2];
    const cy = b[(c % n) * 2 + 1];
    let max = 0;
    let idx = -1;
    const dx = cx - ax;
    const dy = cy - ay;
    const len = Math.hypot(dx, dy) || 1;
    for (let k = a + 1; k < c; k++) {
      const px = b[(k % n) * 2];
      const py = b[(k % n) * 2 + 1];
      const dist = Math.abs(dy * px - dx * py + cx * ay - cy * ax) / len;
      if (dist > max) {
        max = dist;
        idx = k;
      }
    }
    if (max > tol && idx > 0) {
      drzet[idx % n] = 1;
      dp(a, idx);
      dp(idx, c);
    }
  };
  const pul = Math.floor(n / 2);
  drzet[0] = 1;
  drzet[pul] = 1;
  dp(0, pul);
  dp(pul, n);
  const out: number[] = [];
  for (let i = 0; i < n; i++) if (drzet[i]) out.push(b[i * 2], b[i * 2 + 1]);
  return out;
}

function stenyZObrysu(obrysy: number[][]): Stena[] {
  const out: Stena[] = [];
  let n = 0;
  for (const p of obrysy) {
    const k = p.length / 2;
    for (let i = 0; i < k; i++) {
      const j = (i + 1) % k;
      out.push({ id: `g${n++}`, body: [Math.round(p[i * 2]), Math.round(p[i * 2 + 1]), Math.round(p[j * 2]), Math.round(p[j * 2 + 1])], typ: 'zed', otevreno: false });
    }
  }
  return out;
}

/* ================================================================== pomocné pro ostatní moduly */

export function jePodlaha(d: Dungeon, x: number, y: number) {
  return x >= 0 && y >= 0 && x < d.sirka && y < d.vyska && d.mapa[y * d.sirka + x] !== ZED;
}
