import { describe, expect, it } from 'vitest';
import { rozmeryObrazku, nezapornyInt, verejnyStul, youtubeId } from './_lib';
import type { Mapa, Stul, Token } from '../src/types';

// Import _lib.ts je bez vedlejších účinků: DATABASE_URL a S3_* se čtou až při prvním použití sql()/s3().

const buf = (bajty: number[]) => new Uint8Array(bajty).buffer;

describe('nezapornyInt', () => {
  it('platné nezáporné celé číslo projde', () => {
    expect(nezapornyInt('0', 7)).toBe(0);
    expect(nezapornyInt('42', 7)).toBe(42);
  });
  it.each([[null], [''], ['  '], ['abc'], ['NaN'], ['Infinity'], ['-1'], ['1.5'], ['1e400']])('%j dává výchozí hodnotu', (h) => {
    expect(nezapornyInt(h, -1)).toBe(-1);
  });
});

describe('youtubeId', () => {
  const id = 'dQw4w9WgXcQ';
  it.each([
    [`https://www.youtube.com/watch?v=${id}`],
    [`https://www.youtube.com/watch?v=${id}&t=30s`],
    [`https://youtu.be/${id}`],
    [`https://youtu.be/${id}?si=abc`],
    [`https://www.youtube.com/shorts/${id}`],
    [`https://www.youtube.com/embed/${id}`],
    [`https://www.youtube.com/live/${id}`],
    [id],
    [`  ${id}  `],
  ])('%s → id', (vstup) => {
    expect(youtubeId(vstup)).toBe(id);
  });
  it('neplatný vstup dává null', () => {
    expect(youtubeId('')).toBeNull();
    expect(youtubeId('ahoj světe')).toBeNull();
    expect(youtubeId('https://example.com/video')).toBeNull();
    expect(youtubeId('https://www.youtube.com/')).toBeNull();
  });
});

describe('rozmeryObrazku', () => {
  it('PNG z hlavičky IHDR', () => {
    const b = new Uint8Array(24);
    b.set([0x89, 0x50, 0x4e, 0x47]);
    const dv = new DataView(b.buffer);
    dv.setUint32(16, 640);
    dv.setUint32(20, 480);
    expect(rozmeryObrazku(b.buffer)).toEqual({ sirka: 640, vyska: 480 });
  });
  it('GIF (little endian)', () => {
    const b = new Uint8Array(10);
    b.set([0x47, 0x49, 0x46]);
    new DataView(b.buffer).setUint16(6, 320, true);
    new DataView(b.buffer).setUint16(8, 200, true);
    expect(rozmeryObrazku(b.buffer)).toEqual({ sirka: 320, vyska: 200 });
  });
  it('JPEG: najde značku SOF0 za segmentem APP0', () => {
    const b = new Uint8Array(40);
    b.set([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00]); // SOI + APP0 délky 4 (tj. 2+2)
    b.set([0xff, 0xc0, 0x00, 0x11, 0x08], 8);
    const dv = new DataView(b.buffer);
    dv.setUint16(13, 768); // výška
    dv.setUint16(15, 1024); // šířka
    // značka začíná na indexu 8: i+5 = 13, i+7 = 15
    expect(rozmeryObrazku(b.buffer)).toEqual({ sirka: 1024, vyska: 768 });
  });
  it('WebP VP8X', () => {
    const b = new Uint8Array(32);
    b.set([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
    b.set([0x56, 0x50, 0x38, 0x58], 12); // VP8X
    const w = 800 - 1, h = 600 - 1;
    b.set([w & 255, (w >> 8) & 255, (w >> 16) & 255], 24);
    b.set([h & 255, (h >> 8) & 255, (h >> 16) & 255], 27);
    expect(rozmeryObrazku(b.buffer)).toEqual({ sirka: 800, vyska: 600 });
  });
  it('SVG: width/height, jinak viewBox', () => {
    const enc = (s: string) => new TextEncoder().encode(s).buffer as ArrayBuffer;
    expect(rozmeryObrazku(enc('<svg xmlns="x" width="120" height="80"></svg>'))).toEqual({ sirka: 120, vyska: 80 });
    expect(rozmeryObrazku(enc('<svg viewBox="0 0 300 150"></svg>'))).toEqual({ sirka: 300, vyska: 150 });
    expect(rozmeryObrazku(enc('<svg></svg>'))).toBeNull();
  });
  it('neznámý formát dává null', () => {
    expect(rozmeryObrazku(buf([1, 2, 3, 4]))).toBeNull();
    expect(rozmeryObrazku(buf([]))).toBeNull();
  });
});

const token = (id: string, extra: Partial<Token> = {}): Token => ({
  id, nazev: id, obrazek: null, barva: '#fff', kategorie: 'postava' as Token['kategorie'], x: 0, y: 0, velikost: 1,
  skryty: false, mrtvy: false, hp: null, hpMax: null, hpVerejne: false, ...extra,
});

function vzorovyStul(): Stul {
  const mapa = { id: 1, tokeny: [token('viditelny'), token('skryty', { skryty: true }), token('hracSkryty', { skryty: true, hrac: 'h1' })] } as unknown as Mapa;
  return {
    id: 's', nazev: 'Stůl', verze: 1,
    stav: {} as Stul['stav'],
    sceny: [{ id: 1 }] as Stul['sceny'],
    zvuky: [], mapy: [], zetony: [],
    nepratele: [{ id: 1 }] as unknown as Stul['nepratele'],
    presety: [{ id: 1 }] as unknown as Stul['presety'],
    handouty: [], cutsceny: [],
    npc: [{ id: 1, jmeno: 'Hospodský', obrazek: null, popis: 'tlustý', vztah: 'přítel', poznamky: 'je zrádce', nepritelId: 7, poradi: 0 }],
    zahady: [{
      id: 1, nazev: 'Past', typ: 'past', zadani: 'Zadání', reseni: 'Řešení', poznamky: 'Poznámky', obrazek: null, poradi: 0,
      napovedy: [{ text: 'odhalená', odhalena: true }, { text: 'skrytá', odhalena: false }],
    }],
    sadyNepratel: [{ id: 1 }] as unknown as Stul['sadyNepratel'],
    scenare: [{ id: 1 }] as unknown as Stul['scenare'],
    hraci: [], aktivniMapa: mapa,
  };
}

describe('verejnyStul', () => {
  it('odstraní nepřátele, presety, sady nepřátel a scénáře', () => {
    const v = verejnyStul(vzorovyStul());
    expect(v.nepratele).toEqual([]);
    expect(v.presety).toEqual([]);
    expect(v.sadyNepratel).toEqual([]);
    expect(v.scenare).toEqual([]);
  });
  it('NPC: bez poznámek a vazby na nepřítele, zbytek zůstane', () => {
    const [n] = verejnyStul(vzorovyStul()).npc;
    expect(n.poznamky).toBe('');
    expect(n.nepritelId).toBeNull();
    expect(n).toMatchObject({ jmeno: 'Hospodský', popis: 'tlustý', vztah: 'přítel' });
  });
  it('záhady: bez řešení a poznámek, skryté nápovědy bez textu, odhalené zůstanou', () => {
    const [z] = verejnyStul(vzorovyStul()).zahady;
    expect(z.reseni).toBe('');
    expect(z.poznamky).toBe('');
    expect(z.zadani).toBe('Zadání');
    expect(z.napovedy).toEqual([{ text: 'odhalená', odhalena: true }, { text: '', odhalena: false }]);
  });
  it('aktivní mapa: skryté žetony zmizí, kromě žetonů hráčů', () => {
    const v = verejnyStul(vzorovyStul());
    expect(v.aktivniMapa!.tokeny.map((t) => t.id)).toEqual(['viditelny', 'hracSkryty']);
  });
  it('bez aktivní mapy zůstane null; nesouvisející pole se zachovají', () => {
    const s = { ...vzorovyStul(), aktivniMapa: null };
    const v = verejnyStul(s);
    expect(v.aktivniMapa).toBeNull();
    expect(v.sceny).toEqual(s.sceny);
    expect(v.nazev).toBe('Stůl');
  });
  it('nemění vstupní objekt', () => {
    const s = vzorovyStul();
    verejnyStul(s);
    expect(s.zahady[0].reseni).toBe('Řešení');
    expect(s.nepratele).toHaveLength(1);
    expect(s.aktivniMapa!.tokeny).toHaveLength(3);
  });
  it('chybějící napovedy (undefined) nepadá', () => {
    const s = vzorovyStul();
    (s.zahady[0] as { napovedy?: unknown }).napovedy = undefined;
    expect(verejnyStul(s).zahady[0].napovedy).toEqual([]);
  });
});
