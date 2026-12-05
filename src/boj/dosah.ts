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

/**
 * Dosažitelná políčka z pozice (x, y) do ceny `strop` (v políčkách).
 * Úhlopříčka: „5“ = vždy 1, „5-10-5“ = každá druhá 2 (stav parity se nese cestou).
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
  const v = Math.max(1, m.velikost);
  const usecky = blokujiciUsecky(steny, sirka, vyska).slice(0, -4);
  const pul = (Math.max(0.5, velikostZetonu) * v) / 2;
  const policka = new Map<string, PolickoDosahu>();
  const nejlepsi = new Map<string, number>(); // „i,j,parita“ → cena
  const halda = new Halda<{ i: number; j: number; p: number }>();
  const limit = Math.max(0, Math.floor(strop));
  halda.vlozit(0, { i: 0, j: 0, p: 0 });
  nejlepsi.set('0,0,0', 0);
  const uvnitr = (px: number, py: number) => px >= pul - 0.5 && py >= pul - 0.5 && px <= sirka - pul + 0.5 && py <= vyska - pul + 0.5;
  const volno = (ax: number, ay: number, bx: number, by: number) => !zablokovano(ax, ay, bx, by, usecky);

  while (halda.delka) {
    const top = halda.vybrat()!;
    const { i, j, p } = top.v;
    const cena = top.k;
    if ((nejlepsi.get(`${i},${j},${p}`) ?? Infinity) < cena) continue;
    const klic = `${i},${j}`;
    const cx = x + i * v, cy = y + j * v;
    const stare = policka.get(klic);
    if (!stare || stare.cena > cena) policka.set(klic, { i, j, x: cx, y: cy, cena });
    for (const [di, dj] of SMERY) {
      const ni = i + di, nj = j + dj;
      const nx = x + ni * v, ny = y + nj * v;
      if (!uvnitr(nx, ny)) continue;
      const diagonala = di !== 0 && dj !== 0;
      let krok = 1;
      let np = p;
      if (diagonala) {
        if (diag === '5-10-5') {
          krok = p === 1 ? 2 : 1;
          np = 1 - p;
        }
      }
      const nc = cena + krok;
      if (nc > limit) continue;
      if (!volno(cx, cy, nx, ny)) continue;
      if (diagonala && !(volno(cx, cy, nx, cy) && volno(nx, cy, nx, ny)) && !(volno(cx, cy, cx, ny) && volno(cx, ny, nx, ny))) continue;
      const nk = `${ni},${nj},${np}`;
      if ((nejlepsi.get(nk) ?? Infinity) <= nc) continue;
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
