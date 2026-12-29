import { describe, expect, it } from 'vitest';
import { KATALOG } from './katalog';
import { cenaStavby, dobaStavby, jeDostaveno, nejblizsi, noveSidlo, obsazeni, polozka, prekazka, provest, stupen } from './pravidla';
import type { AkceSidla, Sidlo } from './pravidla';

let n = 0;
const ctx = (den = 100) => ({ den, datum: `den ${den}`, kdy: '2026-12-29T00:00:00Z', noveId: () => `i${++n}` });
const krok = (s: Sidlo, a: AkceSidla, den = 100) => {
  const v = provest(s, a, ctx(den));
  if (!v.ok) throw new Error(v.chyba);
  return v.sidlo;
};
const spatne = (s: Sidlo, a: AkceSidla) => {
  const v = provest(s, a, ctx());
  return v.ok ? null : v.chyba;
};
const dobyte = (zl = 10000) => {
  let s = krok(noveSidlo(ctx().noveId), { co: 'dobyto', hodnota: true });
  s = krok(s, { co: 'srovnat' }, 200);
  return krok(s, { co: 'pohyb', castka: zl, popis: 'Poklad', kdo: '' });
};

describe('katalog', () => {
  it('má jedinečné klíče a platné návaznosti', () => {
    expect(new Set(KATALOG.map((k) => k.klic)).size).toBe(KATALOG.length);
    for (const k of KATALOG) for (const p of k.potrebuje ?? []) expect(polozka(p), `${k.klic} → ${p}`).toBeTruthy();
  });
  it('zvláštní místnosti mají úroveň a příkaz', () => {
    const z = KATALOG.filter((k) => k.druh === 'zvlastni');
    expect(z).toHaveLength(29);
    for (const k of z) expect(k.uroven && k.prikaz, k.klic).toBeTruthy();
  });
});

describe('sídlo', () => {
  it('začíná jako ruina, ve které se nedá stavět', () => {
    const s = noveSidlo(ctx().noveId);
    expect(stupen(s)).toBe(1);
    expect(s.mistnosti.every((m) => m.stav === 'poskozeno')).toBe(true);
    expect(spatne(s, { co: 'stavet', klic: 'kovarna' })).toMatch(/dobýt/);
  });
  it('po dobytí se základ opravuje deset dní a pak je hotový', () => {
    let s = krok(noveSidlo(ctx().noveId), { co: 'dobyto', hodnota: true }, 100);
    expect(nejblizsi(s, 104)?.zbyva).toBe(6);
    s = krok(s, { co: 'srovnat' }, 109);
    expect(s.mistnosti.some((m) => m.stav === 'hotovo')).toBe(false);
    s = krok(s, { co: 'srovnat' }, 110);
    expect(s.mistnosti.every((m) => m.stav === 'hotovo')).toBe(true);
    expect(stupen(s)).toBe(2);
  });
  it('stavba strhne peníze a bez peněz nezačne', () => {
    expect(spatne(dobyte(100), { co: 'stavet', klic: 'kovarna' })).toMatch(/chybí 400/);
    const s = krok(dobyte(600), { co: 'stavet', klic: 'kovarna' });
    expect(s.pokladna).toBe(100);
    expect(s.pohyby[0]).toMatchObject({ castka: -500, popis: 'Stavba: Kovárna' });
  });
  it('splněný úkol a tempo zkrátí stavbu', () => {
    expect(dobaStavby({ dnu: 45, ukolHotov: true }, 1)).toBe(23);
    expect(dobaStavby({ dnu: 20, ukolHotov: false }, 0.5)).toBe(10);
    let s = krok(dobyte(), { co: 'stavet', klic: 'kovarna' }, 300);
    const m = () => s.mistnosti.find((x) => x.klic === 'kovarna')!;
    expect(jeDostaveno(m(), 310, s.tempo)).toBe(false);
    s = krok(s, { co: 'ukol', id: m().id, hotov: true });
    expect(jeDostaveno(m(), 310, s.tempo)).toBe(true);
  });
  it('splněný úkol i změna tempa rovnou dokončí stavbu, které už nic nezbývá', () => {
    const zaklad = krok(dobyte(), { co: 'stavet', klic: 'dilna' }, 300);
    const id = zaklad.mistnosti.at(-1)!.id;
    const poUkolu = krok(zaklad, { co: 'ukol', id, hotov: true }, 310);
    expect(poUkolu.mistnosti.at(-1)!.stav).toBe('hotovo');
    expect(prekazka(poUkolu, polozka('knihovna')!)).toBeNull();
    expect(krok(zaklad, { co: 'upravit', tempo: 0.5 }, 310).mistnosti.at(-1)!.stav).toBe('hotovo');
    expect(krok(zaklad, { co: 'ukol', id, hotov: true }, 309).mistnosti.at(-1)!.stav).toBe('stavba');
  });
  it('posun data zpátky nedostaví ani nerozbije stavbu', () => {
    const s = krok(dobyte(), { co: 'stavet', klic: 'kovarna' }, 300);
    expect(nejblizsi(s, 290)?.zbyva).toBe(20);
  });
  it('hlídá úroveň, duplicity a patra', () => {
    const s = dobyte();
    expect(prekazka(s, polozka('portal')!)).toBe('Od 9. úrovně');
    expect(prekazka(s, polozka('knihovna')!)).toBe('Nejdřív Dílna');
    expect(prekazka(krok(s, { co: 'stavet', klic: 'dilna' }), polozka('dilna')!)).toBe('Už v sídle je');
    let d = krok(s, { co: 'stavet', klic: 'loznice', velikost: 'mala' });
    d = krok(d, { co: 'stavet', klic: 'loznice', velikost: 'mala' });
    expect(d.mistnosti.filter((m) => m.klic === 'loznice')).toHaveLength(2);
  });
  it('místnost, na které stojí jiná, nejde zrušit; zrušená stavba peníze vrátí', () => {
    let s = krok(dobyte(5000), { co: 'stavet', klic: 'dilna' });
    const dilna = s.mistnosti.find((m) => m.klic === 'dilna')!;
    s = krok(s, { co: 'dokoncit', id: dilna.id });
    s = krok(s, { co: 'stavet', klic: 'knihovna' });
    expect(spatne(s, { co: 'zrusit', id: dilna.id })).toMatch(/Knihovna/);
    s = krok(s, { co: 'zrusit', id: s.mistnosti.find((m) => m.klic === 'knihovna')!.id });
    expect(s.pokladna).toBe(4500);
  });
  it('podle knihy jsou zvláštní místnosti zdarma a hned', () => {
    let s = krok(dobyte(0.01), { co: 'upravit', pravidla: 'kniha' });
    expect(cenaStavby(polozka('kovarna')!, undefined, 'kniha')).toEqual({ cena: 0, dnu: 0 });
    s = krok(s, { co: 'stavet', klic: 'kovarna' });
    expect(s.mistnosti.at(-1)?.stav).toBe('hotovo');
  });
  it('počítá zvláštní místnosti na postavu a stáje ze začátku nechává stranou', () => {
    const s = krok(dobyte(), { co: 'stavet', klic: 'kovarna' });
    expect(obsazeni(s, 4)).toEqual({ ma: 1, smi: 8 });
  });
  it('pokladna nejde do mínusu a zaokrouhluje na měďáky', () => {
    const s = dobyte(10);
    expect(spatne(s, { co: 'pohyb', castka: -11, popis: '', kdo: '' })).toMatch(/jen 10 zl/);
    expect(krok(krok(s, { co: 'pohyb', castka: 0.1, popis: '', kdo: '' }), { co: 'pohyb', castka: 0.2, popis: '', kdo: '' }).pokladna).toBe(10.3);
  });
  it('nemění původní dokument a neznámou akci odmítne', () => {
    const s = dobyte();
    const pred = JSON.stringify(s);
    provest(s, { co: 'stavet', klic: 'kovarna' }, ctx());
    expect(JSON.stringify(s)).toBe(pred);
    expect(spatne(s, { co: 'nesmysl' } as unknown as AkceSidla)).toBe('Neznámá akce');
  });
  it('odchod místnosti odpojí obyvatele', () => {
    let s = krok(dobyte(), { co: 'stavet', klic: 'kovarna' });
    const id = s.mistnosti.at(-1)!.id;
    s = krok(s, { co: 'obyvatel', jmeno: 'Marta', role: 'kovářka', mistnost: id });
    s = krok(s, { co: 'zrusit', id });
    expect(s.obyvatele[0].mistnost).toBeNull();
  });
});
