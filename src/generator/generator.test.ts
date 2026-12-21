import { describe, expect, it } from 'vitest';
import { generovatDungeon, PODLAHA, ZED, type ParametryDungeonu } from './dungeon';
import { STYLY, VELIKOSTI, type StylId } from './styly';
import { planNebezpeci } from './nebezpeci';
import { ROZPOCET_XP, rozpocet } from './stretnuti';
import { nazevRodiny, rodinyTvora } from './rodiny';
import { hash2, odvoditSeed, vytvoritRng } from './prng';

const par = (seed: number, styl: StylId = 'krypta'): ParametryDungeonu => ({
  styl, velikost: 'maly', bunka: 40, seed, hustota: 0.3, sirkaChodby: 0, dvere: 0.5, tajneDvere: 0.1, pasti: 0.3, poklady: 0.3, rekvizity: true,
});

/** Strukturální otisk dungeonu (mapa buněk, místnosti, otvory). */
const otisk = (d: ReturnType<typeof generovatDungeon>) =>
  JSON.stringify([Array.from(d.mapa), d.mistnosti.map((m) => [m.x, m.y, m.w, m.h, m.role]), d.otvory.map((o) => [o.x1, o.y1, o.typ]), d.start]);

describe('prng', () => {
  it('stejné semínko dává stejnou posloupnost, jiné jinou', () => {
    const a = vytvoritRng(42), b = vytvoritRng(42), c = vytvoritRng(43);
    const sa = Array.from({ length: 20 }, () => a());
    expect(sa).toEqual(Array.from({ length: 20 }, () => b()));
    expect(sa).not.toEqual(Array.from({ length: 20 }, () => c()));
    sa.forEach((x) => { expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThan(1); });
  });

  it('int je včetně obou mezí, pick a shuffle zachovávají prvky', () => {
    const r = vytvoritRng(7);
    const hodnoty = new Set(Array.from({ length: 500 }, () => r.int(1, 3)));
    expect([...hodnoty].sort()).toEqual([1, 2, 3]);
    const pole = [1, 2, 3, 4, 5, 6];
    expect(r.shuffle([...pole]).sort()).toEqual(pole);
    expect(pole).toContain(r.pick(pole));
  });

  it('vaha respektuje nulové váhy', () => {
    const r = vytvoritRng(9);
    for (let i = 0; i < 200; i++) expect(r.vaha([0, 5, 0])).toBe(1);
  });

  it('semínko 0 se nahradí výchozím (nedegeneruje)', () => {
    const r = vytvoritRng(0);
    expect(new Set(Array.from({ length: 10 }, () => r())).size).toBeGreaterThan(1);
  });

  it('odvoditSeed a hash2 jsou deterministické a závisí na vstupu', () => {
    expect(odvoditSeed(5, 1)).toBe(odvoditSeed(5, 1));
    expect(odvoditSeed(5, 1)).not.toBe(odvoditSeed(5, 2));
    expect(hash2(3, 4, 5)).toBe(hash2(3, 4, 5));
    expect(hash2(3, 4, 5)).not.toBe(hash2(4, 3, 5));
    const h = hash2(10, 20, 30);
    expect(h).toBeGreaterThanOrEqual(0);
    expect(h).toBeLessThan(1);
  });
});

describe('generovatDungeon', () => {
  it('je deterministický: stejné semínko = stejné podzemí, jiné semínko = jiné', () => {
    expect(otisk(generovatDungeon(par(123)))).toBe(otisk(generovatDungeon(par(123))));
    expect(otisk(generovatDungeon(par(123)))).not.toBe(otisk(generovatDungeon(par(124))));
  });

  for (const styl of STYLY.map((s) => s.id)) {
    it(`základní invarianty: styl ${styl}`, () => {
      for (const seed of [1, 2, 3]) {
        const d = generovatDungeon(par(seed, styl));
        const { sirka, vyska } = VELIKOSTI.maly;
        expect(d.sirka).toBe(sirka);
        expect(d.vyska).toBe(vyska);
        expect(d.mapa.length).toBe(sirka * vyska);
        expect(d.mistnosti.length).toBeGreaterThan(0);
        // vstup je právě jeden, čísla místností 1..n a vstupní buňka je podlaha
        expect(d.mistnosti.filter((m) => m.vstup)).toHaveLength(1);
        // čísla nejsou v pořadí pole místností (řadí se podle hloubky), ale tvoří řadu 1..n
        expect(d.mistnosti.map((m) => m.cislo).sort((a, b) => a - b)).toEqual(d.mistnosti.map((_, i) => i + 1));
        expect(d.start).toBeGreaterThanOrEqual(0);
        expect(d.start).toBeLessThan(d.mapa.length);
        expect(d.mapa[d.start]).not.toBe(ZED);
        // buňky místností leží uvnitř mapy a nejsou zeď
        for (const m of d.mistnosti) for (const b of m.bunky) {
          expect(b).toBeGreaterThanOrEqual(0);
          expect(b).toBeLessThan(d.mapa.length);
          expect(d.mapa[b]).not.toBe(ZED);
        }
        expect(Array.from(d.mapa).some((b) => b === PODLAHA)).toBe(true);
      }
    });
  }

  it('větší velikost dává víc místností než malá (pro stejné semínko)', () => {
    const maly = generovatDungeon(par(11));
    const velky = generovatDungeon({ ...par(11), velikost: 'velky' });
    expect(velky.mistnosti.length).toBeGreaterThan(maly.mistnosti.length);
  });
});

describe('planNebezpeci', () => {
  // jen styly s příznakem nebezpeci; jeskyne ho nemá, takže by plán byl prázdný a test by nic neověřil
  const styly: StylId[] = STYLY.filter((s) => s.nebezpeci).map((s) => s.id);

  it('existují přesně dva styly s nebezpečím', () => {
    expect([...styly].sort()).toEqual(['ledova', 'podtemno']);
  });

  it.each(styly)('styl %s: vznikne nebezpečí, plán je deterministický a nic nepoloží mimo podlahu', (styl) => {
    const d = generovatDungeon(par(5, styl));
    const a = planNebezpeci(d, []);
    expect(a.length).toBeGreaterThan(0);
    expect(JSON.stringify(a)).toBe(JSON.stringify(planNebezpeci(d, [])));
    for (const n of a) expect(d.mapa[n.y * d.sirka + n.x]).toBe(PODLAHA);
  });
});

describe('stretnuti a rodiny', () => {
  it('rozpocet násobí počtem postav a ořezává úroveň do 1–20', () => {
    expect(rozpocet(1, 4, 'nizka')).toBe(200);
    expect(rozpocet(5, 4, 'stredni')).toBe(3000);
    expect(rozpocet(5, 1, 'vysoka')).toBe(1100);
    expect(rozpocet(0, 1, 'nizka')).toBe(ROZPOCET_XP[1][0]);
    expect(rozpocet(99, 1, 'vysoka')).toBe(ROZPOCET_XP[20][2]);
    expect(rozpocet(3, 0, 'nizka')).toBe(150); // aspoň jedna postava
  });

  it('rodinyTvora podle jména, jinak podle typu; nazevRodiny', () => {
    expect(rodinyTvora('Giant Spider', 'Zvíře')).toContain('pavouci');
    expect(rodinyTvora('Nějaký Neznámý', 'Nemrtvý')).toEqual(['typ:Nemrtvý']);
    expect(rodinyTvora('Nějaký Neznámý', null)).toEqual(['typ:jiny']);
    expect(nazevRodiny('pavouci')).toBe('Pavoučí doupě');
    expect(nazevRodiny('typ:Nemrtvý')).toBe('Nemrtvý');
  });
});
