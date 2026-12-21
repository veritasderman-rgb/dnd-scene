import { describe, expect, it } from 'vitest';
import { rychlostZetonu, viditelnostCile, VYCHOZI_RYCHLOST, NAZVY_KRYTU } from './pravidla';
import type { Mrizka, Stena, Token } from '../types';

const mrizka: Mrizka = { zapnuta: true, velikost: 70, posunX: 0, posunY: 0, barva: '#000', sila: 0.35, stopy: 5 };
const token = (x: number, y: number, extra: Partial<Token> = {}): Token => ({
  id: 't', nazev: 'T', obrazek: null, barva: '#fff', kategorie: 'postava' as Token['kategorie'], x, y, velikost: 1,
  skryty: false, mrtvy: false, hp: null, hpMax: null, hpVerejne: false, ...extra,
});
const stena = (body: [number, number, number, number], typ: Stena['typ'] = 'zed', otevreno = false): Stena => ({ id: 's', body, typ, otevreno });

describe('rychlostZetonu', () => {
  it('vlastní rychlost má přednost před nepřítelem i hráčem', () => {
    const t = token(0, 0, { rychlost: 40, nepritelId: 1, hrac: 'h' });
    expect(rychlostZetonu(t, { rychlostNepritele: () => 50, rychlostHrace: () => 20 })).toBe(40);
  });
  it('nepřítel > hráč > výchozí', () => {
    const t = token(0, 0, { nepritelId: 1, hrac: 'h' });
    expect(rychlostZetonu(t, { rychlostNepritele: () => 50, rychlostHrace: () => 20 })).toBe(50);
    expect(rychlostZetonu(t, { rychlostNepritele: () => null, rychlostHrace: () => 20 })).toBe(20);
    expect(rychlostZetonu(t, {})).toBe(VYCHOZI_RYCHLOST);
    expect(VYCHOZI_RYCHLOST).toBe(30);
  });
});

describe('viditelnostCile (kryt)', () => {
  const sirka = 700, vyska = 700;
  const utocnik = token(105, 315);
  const cil = token(525, 315);

  it('bez zdí je cíl vidět bez krytu', () => {
    expect(viditelnostCile(utocnik, cil, [], mrizka, sirka, vyska)).toEqual({ viditelny: true, kryt: 'zadny' });
  });
  it('plná zeď mezi nimi = mimo výhled', () => {
    const r = viditelnostCile(utocnik, cil, [stena([315, 0, 315, 700])], mrizka, sirka, vyska);
    expect(r).toEqual({ viditelny: false, kryt: 'uplny' });
  });
  it('zeď zakrývající jen část cíle = poloviční kryt', () => {
    // krátká zeď blokuje jen paprsky k horním rohům
    const r = viditelnostCile(utocnik, cil, [stena([315, 200, 315, 300])], mrizka, sirka, vyska);
    expect(r.viditelny).toBe(true);
    expect(r.kryt).toBe('polovicni');
  });
  it('otevřené dveře a okno neblokují, zavřené dveře ano', () => {
    expect(viditelnostCile(utocnik, cil, [stena([315, 0, 315, 700], 'dvere', true)], mrizka, sirka, vyska).kryt).toBe('zadny');
    expect(viditelnostCile(utocnik, cil, [stena([315, 0, 315, 700], 'okno')], mrizka, sirka, vyska).kryt).toBe('zadny');
    expect(viditelnostCile(utocnik, cil, [stena([315, 0, 315, 700], 'dvere', false)], mrizka, sirka, vyska).kryt).toBe('uplny');
  });
  it('každý druh krytu má český název', () => {
    expect(Object.keys(NAZVY_KRYTU).sort()).toEqual(['polovicni', 'triCtvrtiny', 'uplny', 'zadny']);
  });
});
