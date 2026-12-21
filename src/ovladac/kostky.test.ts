import { afterEach, describe, expect, it, vi } from 'vitest';
import { KOSTKY, hodKostkou, spocitat, vzorecText } from './kostky';

afterEach(() => vi.restoreAllMocks());

describe('hodKostkou', () => {
  it.each(KOSTKY)('d%i: výsledky jsou celá čísla v rozsahu 1–strany a padnou obě krajní hodnoty', (strany) => {
    const videno = new Set<number>();
    for (let i = 0; i < 4000; i++) {
      const v = hodKostkou(strany);
      expect(Number.isInteger(v)).toBe(true);
      expect(v).toBeGreaterThanOrEqual(1);
      expect(v).toBeLessThanOrEqual(strany);
      videno.add(v);
    }
    expect(videno.has(1)).toBe(true);
    expect(videno.has(strany)).toBe(true);
  });

  it('řídí se crypto.getRandomValues: modulo strany + 1', () => {
    vi.spyOn(crypto, 'getRandomValues').mockImplementation(((a: Uint32Array) => { a[0] = 25; return a; }) as typeof crypto.getRandomValues);
    expect(hodKostkou(20)).toBe(6); // 25 % 20 + 1
    expect(hodKostkou(6)).toBe(2);
  });

  // PODEZŘELÉ CHOVÁNÍ (nezměněno): modulo bias. 2^32 není násobek počtu stran (např. 20),
  // takže nejnižší hodnoty padají o špetku častěji. Pro hru zanedbatelné, ale není to rovnoměrné.
  it('podezřelé: modulo bias – uint32 2^32−1 dává u d20 hodnotu 16, nikoli rovnoměrné rozdělení', () => {
    vi.spyOn(crypto, 'getRandomValues').mockImplementation(((a: Uint32Array) => { a[0] = 0xffffffff; return a; }) as typeof crypto.getRandomValues);
    expect(hodKostkou(20)).toBe((0xffffffff % 20) + 1);
    // 2^32 = 214748364 × 20 + 16 → hodnoty 1–16 padají s větší četností než 17–20
    expect(2 ** 32 % 20).toBe(16);
  });

  it('když crypto selže, použije se Math.random', () => {
    vi.spyOn(crypto, 'getRandomValues').mockImplementation(() => { throw new Error('bez cryptu'); });
    vi.spyOn(Math, 'random').mockReturnValue(0.999);
    expect(hodKostkou(20)).toBe(20);
    vi.spyOn(Math, 'random').mockReturnValue(0);
    expect(hodKostkou(20)).toBe(1);
  });
});

describe('vzorecText', () => {
  it('modifikátor a označení výhody', () => {
    expect(vzorecText(1, 20, 0, 'normal')).toBe('1d20');
    expect(vzorecText(2, 6, 3, 'normal')).toBe('2d6+3');
    expect(vzorecText(1, 8, -2, 'normal')).toBe('1d8-2');
    expect(vzorecText(1, 20, 5, 'vyhoda')).toBe('1d20+5 (výhoda)');
    expect(vzorecText(1, 20, 0, 'nevyhoda')).toBe('1d20 (nevýhoda)');
  });
});

describe('spocitat', () => {
  it('součet = hozené hodnoty + modifikátor, počet hodnot odpovídá', () => {
    for (let i = 0; i < 200; i++) {
      const r = spocitat(3, 6, 2, 'normal');
      expect(r.vysledky).toHaveLength(3);
      expect(r.soucet).toBe(r.vysledky.reduce((a, b) => a + b, 0) + 2);
      expect(r.soucet).toBeGreaterThanOrEqual(5);
      expect(r.soucet).toBeLessThanOrEqual(20);
      expect(r.oba).toBeUndefined();
    }
  });

  it('výhoda bere vyšší, nevýhoda nižší ze dvou d20', () => {
    const hody = [4, 17];
    const mock = () => vi.spyOn(crypto, 'getRandomValues').mockImplementation(((a: Uint32Array) => { a[0] = hody.shift()! - 1; return a; }) as typeof crypto.getRandomValues);
    mock();
    hody.splice(0, hody.length, 4, 17);
    const v = spocitat(1, 20, 3, 'vyhoda');
    expect(v.oba).toEqual([4, 17]);
    expect(v.vysledky).toEqual([17]);
    expect(v.soucet).toBe(20);
    hody.splice(0, hody.length, 4, 17);
    const n = spocitat(1, 20, 3, 'nevyhoda');
    expect(n.oba).toEqual([4, 17]);
    expect(n.vysledky).toEqual([4]);
    expect(n.soucet).toBe(7);
  });

  it('výhoda/nevýhoda platí jen pro jedno d20; jinak se ignoruje (a vzorec je bez značky)', () => {
    const a = spocitat(1, 8, 0, 'vyhoda');
    expect(a.oba).toBeUndefined();
    expect(a.vzorec).toBe('1d8');
    const b = spocitat(2, 20, 0, 'nevyhoda');
    expect(b.oba).toBeUndefined();
    expect(b.vysledky).toHaveLength(2);
  });

  it('nula kostek dává součet = modifikátor', () => {
    expect(spocitat(0, 6, 4, 'normal')).toMatchObject({ vysledky: [], soucet: 4 });
  });
});
