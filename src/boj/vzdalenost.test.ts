import { describe, expect, it } from 'vitest';
import {
  delkaTrasy, maxPohyb, metryText, novyTah, overitTrasu, poleText, policka, polickaZPosunu, posouditPohyb, posouditTrasu,
  pridatPohyb, rychlostZTextu, stopyNaMetry, vzdalenostZetonu, zbyvaPohybu, type ZpusobMereni,
} from './vzdalenost';
import type { Mrizka, PravidlaBoje, Token } from '../types';

const mrizka: Mrizka = { zapnuta: true, velikost: 70, posunX: 0, posunY: 0, barva: '#000', sila: 0.35, stopy: 5 };
const token = (x: number, y: number, velikost = 1): Token => ({
  id: 't', nazev: 'T', obrazek: null, barva: '#fff', kategorie: 'postava' as Token['kategorie'], x, y, velikost,
  skryty: false, mrtvy: false, hp: null, hpMax: null, hpVerejne: false,
});
const pravidla = (p: Partial<PravidlaBoje> = {}): PravidlaBoje => ({ diagonaly: '5', hlidatPohyb: 'varovat', hraciJenNaTahu: false, ukazatDosahNaTv: false, ...p });

describe('převod stop na metry', () => {
  it('5 stop = 1,5 m, zaokrouhleno na desetiny', () => {
    expect(stopyNaMetry(5)).toBe(1.5);
    expect(stopyNaMetry(30)).toBe(9);
    expect(stopyNaMetry(0)).toBe(0);
    expect(stopyNaMetry(25)).toBe(7.5);
  });
  it('metryText používá desetinnou čárku', () => {
    expect(metryText(5)).toBe('1,5 m');
    expect(metryText(30)).toBe('9 m');
  });
});

describe('rychlostZTextu', () => {
  it('prázdný vstup dává null', () => {
    expect(rychlostZTextu(null)).toBeNull();
    expect(rychlostZTextu(undefined)).toBeNull();
    expect(rychlostZTextu('')).toBeNull();
  });
  it('stopy (ft. / stop)', () => {
    expect(rychlostZTextu('30 ft.')).toBe(30);
    expect(rychlostZTextu('30 ft., fly 60 ft.')).toBe(30);
    expect(rychlostZTextu('40 stop')).toBe(40);
    expect(rychlostZTextu('Walk 25 FT')).toBe(25);
  });
  it('metry se převedou na stopy po pěti', () => {
    expect(rychlostZTextu('9 m')).toBe(30);
    expect(rychlostZTextu('9,0 m')).toBe(30);
    expect(rychlostZTextu('7.5 m')).toBe(25);
  });
  it('holé číslo, jinak null', () => {
    expect(rychlostZTextu('30')).toBe(30);
    expect(rychlostZTextu('pomalá')).toBeNull();
  });

  // PODEZŘELÉ CHOVÁNÍ (nezměněno): bere se PRVNÍ nalezené číslo ve stopách, ne „walk“.
  // U „fly 60 ft., 30 ft.“ (let uveden první) tak vyjde 60, i když chůze je 30.
  it('podezřelé: u „fly 60 ft., 30 ft.“ vrací 60 (první číslo), ne rychlost chůze', () => {
    expect(rychlostZTextu('fly 60 ft., 30 ft.')).toBe(60);
  });
  // PODEZŘELÉ: „swim 40 ft.“ bez chůze se bere jako rychlost chůze.
  it('podezřelé: samotné „swim 40 ft.“ vrací 40', () => {
    expect(rychlostZTextu('swim 40 ft.')).toBe(40);
  });
});

describe('polickaZPosunu (čtyři způsoby měření)', () => {
  const cases: [number, number, ZpusobMereni, number][] = [
    // úhlopříčka = 1 pole (pravidla 2024)
    [3, 3, '5', 3], [5, 2, '5', 5], [0, 0, '5', 0], [-4, 2, '5', 4],
    // střídavě 1–2–1
    [3, 3, '5-10-5', 4], [2, 2, '5-10-5', 3], [1, 1, '5-10-5', 1], [5, 0, '5-10-5', 5], [5, 4, '5-10-5', 7],
    // skutečná vzdálenost (zaokrouhlená)
    [3, 4, 'euklid', 5], [1, 1, 'euklid', 1], [5, 0, 'euklid', 5], [2, 2, 'euklid', 3],
    // bez úhlopříček
    [3, 3, 'manhattan', 6], [-3, 2, 'manhattan', 5], [4, 0, 'manhattan', 4],
  ];
  it.each(cases)('posun %i × %i, režim %s → %i', (dx, dy, diag, ocekavano) => {
    expect(polickaZPosunu(dx, dy, diag)).toBe(ocekavano);
  });
});

describe('policka a vzdalenostZetonu', () => {
  it('převádí pixely na políčka a zaokrouhluje', () => {
    expect(policka(0, 0, 140, 0, mrizka, '5')).toBe(2);
    expect(policka(0, 0, 210, 210, mrizka, '5-10-5')).toBe(4);
    expect(policka(0, 0, 100, 0, mrizka, '5')).toBe(1); // 1,43 → 1
  });
  it('velikost mřížky 0 se bere jako 1 (bez dělení nulou)', () => {
    expect(Number.isFinite(policka(0, 0, 3, 4, { ...mrizka, velikost: 0 }, '5'))).toBe(true);
  });
  it('vzdálenost žetonů je od okraje k okraji', () => {
    expect(vzdalenostZetonu(token(35, 35), token(35 + 70 * 3, 35), mrizka, '5')).toBe(3);
    // velký tvor se 3 poli (lichá velikost): odečte se celé pole z každé strany
    expect(vzdalenostZetonu(token(0, 0, 3), token(70 * 3, 0), mrizka, '5')).toBe(2);
    expect(vzdalenostZetonu(token(0, 0, 3), token(70, 0), mrizka, '5')).toBe(0);
    // sousední žetony velikosti 1: 1 pole
    expect(vzdalenostZetonu(token(0, 0), token(70, 0), mrizka, '5')).toBe(1);
  });

  // PODEZŘELÉ CHOVÁNÍ (nezměněno): u sudé velikosti (2 = Large) vychází posun o půl pole (x.5)
  // a Math.round ho zaokrouhluje nahoru, takže odečtení poloviny žetonu nemá žádný účinek:
  // Large tvor s dosahem „sousedí“ na vzdálenosti 1, ne 0, a vzdálenost se rovná vzdálenosti středů.
  it('podezřelé: u velikosti 2 se půlpole z okraje zaokrouhlí nahoru a odečet nic nezmění', () => {
    expect(vzdalenostZetonu(token(0, 0, 2), token(70, 0), mrizka, '5')).toBe(1);
    expect(vzdalenostZetonu(token(0, 0, 2), token(70 * 3, 0), mrizka, '5')).toBe(3);
  });
});

describe('poleText', () => {
  it('česká čísla: 1 pole, 2–4 pole, jinak polí', () => {
    expect(poleText(1)).toBe('1 pole');
    expect(poleText(3)).toBe('3 pole');
    expect(poleText(5)).toBe('5 polí');
    expect(poleText(0)).toBe('0 polí');
    expect(poleText(-2)).toBe('-2 pole');
  });
});

describe('pohyb v tahu', () => {
  it('maxPohyb: 30 stop = 6 políček, sprint dvojnásobek, obtížný terén polovina', () => {
    expect(maxPohyb(30, mrizka, null)).toBe(6);
    expect(maxPohyb(30, mrizka, { sprint: true, obtiznyTeren: false })).toBe(12);
    expect(maxPohyb(30, mrizka, { sprint: false, obtiznyTeren: true })).toBe(3);
    expect(maxPohyb(30, mrizka, { sprint: true, obtiznyTeren: true })).toBe(6);
    expect(maxPohyb(30, { ...mrizka, stopy: 10 }, null)).toBe(3);
    expect(maxPohyb(30, { ...mrizka, stopy: 0 }, null)).toBe(6); // 0 se bere jako 5
  });

  it('novyTah a zbyvaPohybu', () => {
    const t = novyTah('p1', token(70, 70));
    expect(t).toMatchObject({ polozkaId: 'p1', tokenId: 't', ujito: 0, start: { x: 70, y: 70 }, trasa: [[70, 70]], cil: null });
    expect(zbyvaPohybu(30, mrizka, t)).toBe(6);
    expect(zbyvaPohybu(30, mrizka, null)).toBe(6);
    expect(novyTah('p2', null)).toMatchObject({ tokenId: null, start: null, trasa: [] });
  });

  it('pridatPohyb přičítá úseky a nemění původní tah', () => {
    const t = novyTah('p', token(0, 0));
    const t2 = pridatPohyb(t, 210, 0, mrizka, '5');
    expect(t2.ujito).toBe(3);
    expect(t.ujito).toBe(0);
    const t3 = pridatPohyb(t2, 210, 140, mrizka, '5');
    expect(t3.ujito).toBe(5);
    expect(t3.trasa).toEqual([[0, 0], [210, 0], [210, 140]]);
  });

  it('delkaTrasy sečte úseky', () => {
    expect(delkaTrasy([[0, 0], [70, 0], [70, 70]], mrizka, '5')).toBe(2);
    expect(delkaTrasy([[0, 0]], mrizka, '5')).toBe(0);
  });

  it('posouditPohyb: varovat nechá projít, blokovat zakáže překročení', () => {
    const t = novyTah('p', token(0, 0));
    const daleko = 70 * 8; // 8 polí při rychlosti 30 stop (6 polí)
    const v = posouditPohyb(pravidla({ hlidatPohyb: 'varovat' }), 30, mrizka, t, daleko, 0);
    expect(v).toMatchObject({ povoleno: true, prekroceno: 2 });
    const b = posouditPohyb(pravidla({ hlidatPohyb: 'blokovat' }), 30, mrizka, t, daleko, 0);
    expect(b).toMatchObject({ povoleno: false, prekroceno: 2 });
    const ok = posouditPohyb(pravidla({ hlidatPohyb: 'blokovat' }), 30, mrizka, t, 70 * 6, 0);
    expect(ok).toMatchObject({ povoleno: true, prekroceno: 0 });
  });

  it('posouditTrasu: první bod shodný s posledním bodem tahu se přeskočí, výsledek odpovídá po sobě jdoucím pridatPohyb', () => {
    const t = novyTah('p', token(0, 0));
    const r = posouditTrasu(pravidla(), 30, mrizka, t, [[0, 0], [70, 0], [70, 70]]);
    expect(r.nove.ujito).toBe(2);
    expect(r.nove.trasa).toEqual([[0, 0], [70, 0], [70, 70]]);
    const rBlok = posouditTrasu(pravidla({ hlidatPohyb: 'blokovat' }), 30, mrizka, t, [[70 * 7, 0]]);
    expect(rBlok).toMatchObject({ povoleno: false, prekroceno: 1 });
  });

  it('overitTrasu odmítá neplatné vstupy', () => {
    expect(overitTrasu([[1, 2], [3, 4]])).toEqual([[1, 2], [3, 4]]);
    expect(overitTrasu([['1', '2']])).toEqual([[1, 2]]); // řetězce s čísly se převedou
    expect(overitTrasu([])).toBeNull();
    expect(overitTrasu('x')).toBeNull();
    expect(overitTrasu([[1]])).toBeNull();
    expect(overitTrasu([[1, NaN]])).toBeNull();
    expect(overitTrasu([[1, Infinity]])).toBeNull();
    expect(overitTrasu(Array.from({ length: 41 }, () => [0, 0]))).toBeNull();
    expect(overitTrasu(Array.from({ length: 41 }, () => [0, 0]), 50)).toHaveLength(41);
  });
});
