/**
 * Dosah pohybu na mřížce: prohledávání políček od žetonu (Dijkstra) s cenou podle pravidla úhlopříček,
 * které neprojde zdí ani zavřenými dveřmi. Čisté funkce bez Reactu (bojová obrazovka, TV).
 */
import type { Mrizka, PravidlaBoje, Stena, TahBoje, Token } from '../types';
import { blokujiciUsecky, type Usecka } from '../mapa/vyhled';
import { maxPohyb, policka } from './vzdalenost';

/** Políčko relativně k výchozí pozici žetonu (celé posuny o velikost mřížky). */
export interface PolickoDosahu {
  /** posun v políčkách od výchozí pozice */
  i: number;
  j: number;
  /** střed žetonu na tomto políčku (px podkladu) */
  x: number;
  y: number;
  /** cena cesty v políčkách */
  cena: number;
}

export interface VysledekDosahu {
  /** všechna dosažitelná políčka do zadaného stropu ceny (klíč „i,j“) */
  policka: Map<string, PolickoDosahu>;
  /** výchozí pozice */
  x: number;
  y: number;
  velikost: number;
}

function protinaSe(ax: number, ay: number, bx: number, by: number, u: Usecka): boolean {
  const d = (bx - ax) * (u.by - u.ay) - (by - ay) * (u.bx - u.ax);
  if (Math.abs(d) < 1e-9) return false;
  const t = ((u.ax - ax) * (u.by - u.ay) - (u.ay - ay) * (u.bx - u.ax)) / d;
  const s = ((u.ax - ax) * (by - ay) - (u.ay - ay) * (bx - ax)) / d;
  return t > 1e-6 && t < 1 - 1e-6 && s >= -1e-6 && s <= 1 + 1e-6;
}

/** Blokuje úsečka (střed → střed) průchod? Kontroluje jen zdi v okolí (rychlé vyřazení obalem). */
function zablokovano(ax: number, ay: number, bx: number, by: number, usecky: Usecka[]): boolean {
  const x0 = Math.min(ax, bx), x1 = Math.max(ax, bx), y0 = Math.min(ay, by), y1 = Math.max(ay, by);
  for (const u of usecky) {
    if (Math.max(u.ax, u.bx) < x0 || Math.min(u.ax, u.bx) > x1 || Math.max(u.ay, u.by) < y0 || Math.min(u.ay, u.by) > y1) continue;
    if (protinaSe(ax, ay, bx, by, u)) return true;
  }
  return false;
}

const SMERY: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

/** Malá binární halda pro Dijkstru. */
class Halda<T> {
  private a: { k: number; v: T }[] = [];
  get delka() { return this.a.length; }
  vlozit(k: number, v: T) {
    const a = this.a;
    a.push({ k, v });
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p].k <= a[i].k) break;
      [a[p], a[i]] = [a[i], a[p]];
      i = p;
    }
  }
  vybrat(): { k: number; v: T } | undefined {
    const a = this.a;
    if (!a.length) return undefined;
    const top = a[0];
    const last = a.pop()!;
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1, r = l + 1;
        let m = i;
        if (l < a.length && a[l].k < a[m].k) m = l;
        if (r < a.length && a[r].k < a[m].k) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]];
        i = m;
      }
    }
    return top;
  }
}

/** Kontext hledání cest: zdi (blokující úsečky), rozměry mapy a velikost žetonu. Připrav jednou na celé tažení. */
export interface KontextCesty {
  v: number;
  usecky: Usecka[];
  pul: number;
  sirka: number;
  vyska: number;
}

export function pripravitKontext(m: Mrizka, steny: Stena[], sirka: number, vyska: number, velikostZetonu: number): KontextCesty {
  const v = Math.max(1, m.velikost);
  return { v, usecky: blokujiciUsecky(steny, sirka, vyska).slice(0, -4), pul: (Math.max(0.5, velikostZetonu) * v) / 2, sirka, vyska };
}

const uvnitrMapy = (k: KontextCesty, px: number, py: number) => px >= k.pul - 0.5 && py >= k.pul - 0.5 && px <= k.sirka - k.pul + 0.5 && py <= k.vyska - k.pul + 0.5;

/** Smí žeton udělat krok ze středu (cx, cy) na sousední střed (nx, ny)? Úhlopříčka nesmí proklouznout rohem zdi. */
export function volnyKrok(k: KontextCesty, cx: number, cy: number, nx: number, ny: number): boolean {
  const u = k.usecky;
  if (zablokovano(cx, cy, nx, ny, u)) return false;
  if (cx !== nx && cy !== ny) {
    const a = !zablokovano(cx, cy, nx, cy, u) && !zablokovano(nx, cy, nx, ny, u);
    const b = !zablokovano(cx, cy, cx, ny, u) && !zablokovano(cx, ny, nx, ny, u);
    if (!a && !b) return false;
  }
  return true;
}

/**
 * Projde žeton rovnou čarou z A do B? Čára se rozloží na kroky po políčkách (jako při kreslení trasy)
 * a každý krok musí být volný. A i B jsou středy žetonu na stejné mřížce.
 */
export function useckaPruchozi(k: KontextCesty, ax: number, ay: number, bx: number, by: number): boolean {
  const di = Math.round((bx - ax) / k.v), dj = Math.round((by - ay) / k.v);
  const n = Math.max(Math.abs(di), Math.abs(dj));
  if (n === 0) return !zablokovano(ax, ay, bx, by, k.usecky);
  let px = ax, py = ay;
  for (let s = 1; s <= n; s++) {
    const nx = ax + Math.round((s * di) / n) * k.v, ny = ay + Math.round((s * dj) / n) * k.v;
    if (!volnyKrok(k, px, py, nx, ny)) return false;
    px = nx;
    py = ny;
  }
  return true;
}

const POSUN_KLICE = 4096;
const klicStavu = (i: number, j: number, p: number) => (((i + POSUN_KLICE) * 8192 + (j + POSUN_KLICE)) << 1) | p;

/**
 * Nejkratší cesta žetonu z A do B po políčkách kolem zdí a zavřených dveří (A*), cena podle způsobu měření.
 * Vrací lomené body trasy (A, rohy…, B) – úseky jsou volné a součet jejich délek (delkaTrasy) není větší
 * než cena nalezené cesty. null = cesta neexistuje (nebo B neleží na mřížce žetonu).
 */
export function najitCestu(k: KontextCesty, ax: number, ay: number, bx: number, by: number, m: Mrizka, diag: PravidlaBoje['diagonaly'], maxUzlu = 60000): [number, number][] | null {
  const v = k.v;
  const ci = Math.round((bx - ax) / v), cj = Math.round((by - ay) / v);
  if (Math.abs(ax + ci * v - bx) > 1 || Math.abs(ay + cj * v - by) > 1) return null;
  if (ci === 0 && cj === 0) return [[ax, ay], [bx, by]];
  const odh = (i: number, j: number) => {
    const dx = Math.abs(ci - i), dy = Math.abs(cj - j);
    const max = Math.max(dx, dy), min = Math.min(dx, dy);
    if (diag === 'manhattan') return dx + dy;
    if (diag === '5-10-5') return max + Math.floor(min / 2);
    if (diag === 'euklid') return max - min + min * Math.SQRT2;
    return max;
  };
  const g = new Map<number, number>();
  const rodic = new Map<number, number>();
  const halda = new Halda<number>();
  const k0 = klicStavu(0, 0, 0);
  g.set(k0, 0);
  halda.vlozit(odh(0, 0), k0);
  let cil: number | null = null;
  let uzlu = 0;
  while (halda.delka) {
    const top = halda.vybrat()!;
    const kl = top.v;
    const p = kl & 1;
    const ij = kl >> 1;
    const i = Math.floor(ij / 8192) - POSUN_KLICE, j = (ij % 8192) - POSUN_KLICE;
    const cena = g.get(kl)!;
    if (top.k - odh(i, j) > cena + 1e-9) continue; // zastaralý záznam
    if (i === ci && j === cj) {
      cil = kl;
      break;
    }
    if (++uzlu > maxUzlu) return null;
    const cx = ax + i * v, cy = ay + j * v;
    for (const [di, dj] of SMERY) {
      const diagonala = di !== 0 && dj !== 0;
      if (diagonala && diag === 'manhattan') continue;
      const ni = i + di, nj = j + dj;
      const nx = ax + ni * v, ny = ay + nj * v;
      if (!uvnitrMapy(k, nx, ny)) continue;
      let krok = 1;
      let np = 0;
      if (diagonala) {
        if (diag === '5-10-5') {
          krok = p === 1 ? 2 : 1;
          np = 1 - p;
        } else if (diag === 'euklid') krok = Math.SQRT2;
      } else if (diag === '5-10-5') np = p;
      const nk = klicStavu(ni, nj, np);
      const nc = cena + krok;
      if ((g.get(nk) ?? Infinity) <= nc + 1e-9) continue;
      if (!volnyKrok(k, cx, cy, nx, ny)) continue;
      g.set(nk, nc);
      rodic.set(nk, kl);
      halda.vlozit(nc + odh(ni, nj), nk);
    }
  }
  if (cil == null) return null;
  // políčka cesty od cíle ke startu
  const kroky: [number, number][] = [];
  for (let x: number | undefined = cil; x != null; x = rodic.get(x)) {
    const ij = x >> 1;
    kroky.push([Math.floor(ij / 8192) - POSUN_KLICE, (ij % 8192) - POSUN_KLICE]);
  }
  kroky.reverse();
  // rohy (změna směru)
  const rohy: [number, number][] = [kroky[0]];
  for (let s = 1; s < kroky.length - 1; s++) {
    const [pi, pj] = kroky[s - 1], [i, j] = kroky[s], [ni, nj] = kroky[s + 1];
    if (i - pi !== ni - i || j - pj !== nj - j) rohy.push(kroky[s]);
  }
  rohy.push(kroky[kroky.length - 1]);
  const body: [number, number][] = rohy.map(([i, j]) => [ax + i * v, ay + j * v]);
  // vyhlazení: vynech rohy, když rovná čára projde a nebude delší
  const delka = (a: [number, number], b: [number, number]) => policka(a[0], a[1], b[0], b[1], m, diag);
  const out: [number, number][] = [body[0]];
  let a = 0;
  while (a < body.length - 1) {
    let nej = a + 1;
    let soucet = delka(body[a], body[a + 1]);
    let s = soucet;
    for (let b = a + 2; b < body.length; b++) {
      s += delka(body[b - 1], body[b]);
      if (delka(body[a], body[b]) <= s && useckaPruchozi(k, body[a][0], body[a][1], body[b][0], body[b][1])) {
        nej = b;
        soucet = s;
      }
    }
    void soucet;
    out.push(body[nej]);
    a = nej;
  }
  out[out.length - 1] = [bx, by];
  return out;
}

/**
 * Dosažitelná políčka z pozice (x, y) do ceny `strop` (v políčkách).
 * Úhlopříčka: „5“ = vždy 1, „5-10-5“ = každá druhá 2 (stav parity se nese cestou), „euklid“ = √2 (cena se zaokrouhlí),
 * „manhattan“ = úhlopříčně se nechodí.
 * Úhlopříčný krok vyžaduje volnou úhlopříčku a aspoň jednu volnou „rohovou“ cestu (žádné prosmýknutí rohem zdi).
 */
export function spocitatDosah(
  x: number,
  y: number,
  velikostZetonu: number,
  strop: number,
  m: Mrizka,
  steny: Stena[],
  sirka: number,
  vyska: number,
  diag: PravidlaBoje['diagonaly'],
): VysledekDosahu {
  const k = pripravitKontext(m, steny, sirka, vyska, velikostZetonu);
  const v = k.v;
  const policka = new Map<string, PolickoDosahu>();
  const nejlepsi = new Map<number, number>(); // stav → cena
  const halda = new Halda<{ i: number; j: number; p: number }>();
  const limit = Math.max(0, Math.floor(strop));
  // skutečná vzdálenost: cena se zaokrouhluje na celá pole
  const limitCeny = diag === 'euklid' ? limit + 0.5 - 1e-6 : limit;
  halda.vlozit(0, { i: 0, j: 0, p: 0 });
  nejlepsi.set(klicStavu(0, 0, 0), 0);

  while (halda.delka) {
    const top = halda.vybrat()!;
    const { i, j, p } = top.v;
    const cena = top.k;
    if ((nejlepsi.get(klicStavu(i, j, p)) ?? Infinity) < cena) continue;
    const klic = `${i},${j}`;
    const cx = x + i * v, cy = y + j * v;
    const zaokr = diag === 'euklid' ? Math.round(cena) : cena;
    const stare = policka.get(klic);
    if (!stare || stare.cena > zaokr) policka.set(klic, { i, j, x: cx, y: cy, cena: zaokr });
    for (const [di, dj] of SMERY) {
      const diagonala = di !== 0 && dj !== 0;
      if (diagonala && diag === 'manhattan') continue;
      const ni = i + di, nj = j + dj;
      const nx = x + ni * v, ny = y + nj * v;
      if (!uvnitrMapy(k, nx, ny)) continue;
      let krok = 1;
      let np = p;
      if (diagonala) {
        if (diag === '5-10-5') {
          krok = p === 1 ? 2 : 1;
          np = 1 - p;
        } else if (diag === 'euklid') krok = Math.SQRT2;
      }
      const nc = cena + krok;
      if (nc > limitCeny) continue;
      const nk = klicStavu(ni, nj, np);
      if ((nejlepsi.get(nk) ?? Infinity) <= nc) continue;
      if (!volnyKrok(k, cx, cy, nx, ny)) continue;
      nejlepsi.set(nk, nc);
      halda.vlozit(nc, { i: ni, j: nj, p: np });
    }
  }
  return { policka, x, y, velikost: velikostZetonu };
}

/** Cena cesty na pozici (tx, ty) podle výsledku dosahu (null = nedosažitelné v rámci stropu). */
export function cenaNa(d: VysledekDosahu, tx: number, ty: number, m: Mrizka): number | null {
  const v = Math.max(1, m.velikost);
  const i = Math.round((tx - d.x) / v), j = Math.round((ty - d.y) / v);
  return d.policka.get(`${i},${j}`)?.cena ?? null;
}

/**
 * Posouzení přesunu žetonu na tahu s ohledem na zdi: cena úseku = nejkratší cesta kolem zdí (když existuje),
 * jinak vzdušná čára (PJ může přesunout i přes zeď – teleport, pád…).
 */
export function posouditPohybSeZdmi(
  pravidla: PravidlaBoje,
  rychlostStop: number,
  m: Mrizka,
  tah: TahBoje,
  token: Token,
  x: number,
  y: number,
  steny: Stena[],
  sirka: number,
  vyska: number,
): { povoleno: boolean; prekroceno: number; nove: TahBoje; usek: number; zed: boolean } {
  const posl = tah.trasa[tah.trasa.length - 1] ?? (tah.start ? [tah.start.x, tah.start.y] : [token.x, token.y]);
  const vzdusne = policka(posl[0], posl[1], x, y, m, pravidla.diagonaly);
  const d = spocitatDosah(posl[0], posl[1], token.velikost, vzdusne * 3 + 4, m, steny, sirka, vyska, pravidla.diagonaly);
  const cena = cenaNa(d, x, y, m);
  const usek = cena ?? vzdusne;
  const nove: TahBoje = { ...tah, ujito: tah.ujito + usek, trasa: [...tah.trasa, [x, y]] };
  const prekroceno = Math.max(0, nove.ujito - maxPohyb(rychlostStop, m, nove));
  const povoleno = !(pravidla.hlidatPohyb === 'blokovat' && prekroceno > 0);
  return { povoleno, prekroceno, nove, usek, zed: cena == null && vzdusne > 0 };
}

/** Index bodu trasy, od kterého je trasa nad limit (null = v limitu). Úseky se počítají vzdušnou čarou. */
export function indexPrekroceni(trasa: [number, number][], max: number, m: Mrizka, diag: PravidlaBoje['diagonaly']): number | null {
  let s = 0;
  for (let i = 1; i < trasa.length; i++) {
    s += policka(trasa[i - 1][0], trasa[i - 1][1], trasa[i][0], trasa[i][1], m, diag);
    if (s > max) return i - 1;
  }
  return null;
}

/** České skloňování „políčko“. */
export function polickaText(n: number) {
  const a = Math.abs(n);
  if (a === 1) return `${n} políčko`;
  if (a >= 2 && a <= 4) return `${n} políčka`;
  return `${n} políček`;
}
