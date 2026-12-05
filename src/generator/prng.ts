/**
 * Malý deterministický generátor náhodných čísel (mulberry32) + pomocné funkce.
 * Stejné semínko = stejný dungeon.
 */

export interface Rng {
  (): number;
  /** celé číslo v intervalu [a, b] včetně */
  int(a: number, b: number): number;
  /** desetinné číslo v intervalu [a, b) */
  range(a: number, b: number): number;
  chance(p: number): boolean;
  pick<T>(pole: readonly T[]): T;
  shuffle<T>(pole: T[]): T[];
  /** vážený výběr indexu */
  vaha(vahy: readonly number[]): number;
}

export function vytvoritRng(seed: number): Rng {
  let a = seed >>> 0 || 0x9e3779b9;
  const r = (() => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }) as Rng;
  r.int = (x, y) => x + Math.floor(r() * (y - x + 1));
  r.range = (x, y) => x + r() * (y - x);
  r.chance = (p) => r() < p;
  r.pick = (pole) => pole[Math.floor(r() * pole.length)];
  r.shuffle = (pole) => {
    for (let i = pole.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [pole[i], pole[j]] = [pole[j], pole[i]];
    }
    return pole;
  };
  r.vaha = (vahy) => {
    const s = vahy.reduce((x, y) => x + y, 0);
    let v = r() * s;
    for (let i = 0; i < vahy.length; i++) {
      v -= vahy[i];
      if (v <= 0) return i;
    }
    return vahy.length - 1;
  };
  return r;
}

/** Odvozené semínko pro samostatný proud náhody (rozložení vs. nepřátelé vs. kresba). */
export function odvoditSeed(seed: number, sul: number): number {
  let h = (seed ^ Math.imul(sul + 0x7f4a7c15, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  return (h ^ (h >>> 16)) >>> 0;
}

/** Deterministický hash dvou celých čísel → [0, 1). */
export function hash2(x: number, y: number, seed: number): number {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 2246822519)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = (h ^ (h >>> 16)) >>> 0;
  return h / 4294967296;
}

export function noveSemeno(): number {
  return 1 + Math.floor(Math.random() * 999998);
}
