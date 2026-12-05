/** Nebezpečí prostředí (Podtemno, Ledová jeskyně): skryté objektové značky s poznámkou pro PJ. */
import { PODLAHA, PROPAST, VODA } from './dungeon';
import type { Dungeon } from './dungeon';
import { odvoditSeed, vytvoritRng } from './prng';
import type { Stretnuti } from './stretnuti';

export type TypNebezpeci = 'spory' | 'strop' | 'propast' | 'led' | 'rampouchy' | 'pruvan';

export interface Nebezpeci {
  typ: TypNebezpeci;
  nazev: string;
  poznamka: string;
  /** levý horní roh v políčkách (pro velikost 2 blok 2×2) */
  x: number;
  y: number;
  velikost: 1 | 2;
  mistnost: number | null;
}

const POPIS: Record<TypNebezpeci, { nazev: string; poznamka: string }> = {
  spory: { nazev: 'Jedovaté spory', poznamka: 'Oblak spor z houbového porostu. Kdo do oblasti vstoupí nebo v ní začne tah, hází záchranu na Odolnost (SO 12); při nezdaru je 1 minutu otrávený a utrpí 1k6 jedovatého zranění.' },
  strop: { nazev: 'Nestabilní strop', poznamka: 'Hluk nebo boj uvolní kameny ze stropu. Záchrana na Obratnost (SO 13): při nezdaru 2k10 drtivého zranění, při úspěchu polovina.' },
  propast: { nazev: 'Propast', poznamka: 'Skrytý okraj propasti nebo uvolněná římsa. Záchrana na Obratnost (SO 12), jinak pád 3k6 drtivého zranění do hlubiny (nebo na nižší úroveň podle PJ).' },
  led: { nazev: 'Tenký led', poznamka: 'Led pod větším tvorem praskne. Záchrana na Obratnost (SO 12): při nezdaru pád do ledové vody, 1k6 zranění chladem a nutnost vylézt (Atletika SO 10).' },
  rampouchy: { nazev: 'Padající rampouchy', poznamka: 'Hlasitý zvuk shodí rampouchy ze stropu. Záchrana na Obratnost (SO 12): při nezdaru 2k6 bodného zranění, při úspěchu polovina.' },
  pruvan: { nazev: 'Mrazivý průvan', poznamka: 'Ledový proud vzduchu vane chodbou. Záchrana na Odolnost (SO 12): při nezdaru 2k6 zranění chladem a rychlost sníží o 3 m do konce příštího tahu.' },
};

export function planNebezpeci(d: Dungeon, stretnuti: Stretnuti[]): Nebezpeci[] {
  if (!d.styl.nebezpeci) return [];
  const W = d.sirka;
  const rng = vytvoritRng(odvoditSeed(d.par.seed, 41));
  const led = d.par.styl === 'ledova';
  const typy: TypNebezpeci[] = led ? ['led', 'rampouchy', 'pruvan'] : ['spory', 'strop', 'propast'];
  const pocet = Math.max(2, Math.min(6, Math.round(d.mistnosti.length * 0.4)));
  const zabrano = new Uint8Array(d.mapa.length);
  for (const s of stretnuti) for (const u of s.umisteni) {
    const v = Math.max(1, Math.ceil(s.skupiny[u.skupina]?.kandidat.velikost ?? 1));
    for (let y = u.y; y < u.y + v; y++) for (let x = u.x; x < u.x + v; x++) zabano(zabrano, W, x, y);
  }
  for (const t of [...d.pasti, ...d.truhly]) zabano(zabrano, W, t.x, t.y);
  for (const r of d.rekvizity) for (let y = Math.floor(r.y); y < Math.ceil(r.y + r.h); y++) for (let x = Math.floor(r.x); x < Math.ceil(r.x + r.w); x++) if (r.blokuje) zabano(zabrano, W, x, y);
  const start = { x: d.start % W, y: Math.floor(d.start / W) };
  const volna = (i: number) => d.mapa[i] === PODLAHA && !zabrano[i] && !d.blokovano[i] && Math.abs((i % W) - start.x) + Math.abs(Math.floor(i / W) - start.y) > 5;
  const bunkaOK = (x: number, y: number, v: number) => {
    for (let yy = y; yy < y + v; yy++) for (let xx = x; xx < x + v; xx++) {
      if (xx < 0 || yy < 0 || xx >= W || yy >= d.vyska) return false;
      const i = yy * W + xx;
      if (!(d.mapa[i] === PODLAHA || d.mapa[i] === VODA) || zabrano[i] || d.blokovano[i]) return false;
    }
    return true;
  };
  const sousedi = (i: number, typ: number) => {
    const x = i % W;
    const y = (i - x) / W;
    return [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => x + dx >= 0 && y + dy >= 0 && x + dx < W && y + dy < d.vyska && d.mapa[(y + dy) * W + x + dx] === typ);
  };
  const uZdi = (i: number) => {
    const x = i % W;
    const y = (i - x) / W;
    return [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => d.mapa[(y + dy) * W + x + dx] === 0);
  };
  const houby = d.rekvizity.filter((r) => r.typ === 'houby_zari' || r.typ === 'houba_velka');
  const kandidati = (typ: TypNebezpeci): number[] => {
    const vse: number[] = [];
    for (let i = 0; i < d.mapa.length; i++) if (volna(i)) vse.push(i);
    const mist = (i: number) => d.mistnostIdx[i];
    switch (typ) {
      case 'spory': {
        const u = vse.filter((i) => houby.some((h) => Math.abs(h.x - (i % W)) + Math.abs(h.y - Math.floor(i / W)) <= 3));
        return u.length ? u : vse.filter((i) => mist(i) >= 0);
      }
      case 'strop':
        return vse.filter((i) => mist(i) >= 0 && !d.mistnosti[mist(i)].vstup);
      case 'propast': {
        const u = vse.filter((i) => sousedi(i, PROPAST));
        return u.length ? u : vse.filter((i) => mist(i) < 0);
      }
      case 'led': {
        const u = vse.filter((i) => sousedi(i, VODA));
        return u.length ? u : vse.filter((i) => mist(i) >= 0);
      }
      case 'rampouchy':
        return vse.filter((i) => mist(i) >= 0 && uZdi(i));
      case 'pruvan':
        return vse.filter((i) => mist(i) < 0);
    }
  };
  const out: Nebezpeci[] = [];
  const poradi: TypNebezpeci[] = [];
  while (poradi.length < pocet) poradi.push(...rng.shuffle([...typy]));
  for (const typ of poradi.slice(0, pocet)) {
    const kand = kandidati(typ).filter((i) => !out.some((o) => Math.abs(o.x - (i % W)) + Math.abs(o.y - Math.floor(i / W)) < 5));
    if (!kand.length) continue;
    const i = rng.pick(kand);
    let x = i % W;
    let y = (i - x) / W;
    let velikost: 1 | 2 = 1;
    for (const [dx, dy] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) if (typ !== 'propast' && bunkaOK(x + dx, y + dy, 2)) { x += dx; y += dy; velikost = 2; break; }
    for (let yy = y; yy < y + velikost; yy++) for (let xx = x; xx < x + velikost; xx++) zabano(zabrano, W, xx, yy);
    const mi = d.mistnostIdx[y * W + x];
    out.push({ typ, ...POPIS[typ], x, y, velikost, mistnost: mi >= 0 ? mi : null });
  }
  return out;
}

function zabano(z: Uint8Array, W: number, x: number, y: number) {
  const i = y * W + x;
  if (x >= 0 && i >= 0 && i < z.length) z[i] = 1;
}
