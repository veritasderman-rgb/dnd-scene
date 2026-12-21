import { describe, expect, it } from 'vitest';
import {
  detekovatTyp, hlavickySouboru, jeVerejnaIp, nezapornyInt, overitTypZvuku, overitUrl, precistSLimitem, rozmeryNahravky, rozmeryObrazku, stahnout,
  typSedi, verejnyStul, youtubeId,
} from './_lib';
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

/* ------------------------------------------------------------------ nahrávání a import */

/** Obsah souboru: text se zapisuje po bajtech (latin1), čísla přímo. */
const obsah = (...casti: (string | number[])[]) => buf(casti.flatMap((c) => (typeof c === 'string' ? [...c].map((z) => z.charCodeAt(0)) : c)));
const PNG = obsah('\x89PNG\r\n\x1a\n', [0, 0, 0, 13], 'IHDR', [0, 0, 2, 128, 0, 0, 1, 224]); // 640 × 480
const MP3 = obsah([0xff, 0xfb, 0x90, 0x64]);

describe('detekovatTyp', () => {
  it.each<[string, ArrayBuffer]>([
    ['image/png', PNG],
    ['image/jpeg', obsah([0xff, 0xd8, 0xff, 0xe0])],
    ['image/webp', obsah('RIFF', [0, 0, 0, 0], 'WEBPVP8 ')],
    ['image/gif', obsah('GIF87a')],
    ['image/gif', obsah('GIF89a')],
    ['audio/mpeg', MP3],
    ['audio/mpeg', obsah([0xff, 0xf3, 0x40, 0xc4])],
    ['audio/mpeg', obsah('ID3', [4, 0, 0, 0, 0, 0, 2, 0, 0], [0xff, 0xfb, 0x90, 0x64])],
    ['audio/aac', obsah('ID3', [4, 0, 0, 0, 0, 0, 2, 0, 0], [0xff, 0xf1, 0x50, 0x80])],
    ['audio/aac', obsah([0xff, 0xf1, 0x50, 0x80])],
    ['audio/aac', obsah([0xff, 0xf9, 0x50, 0x80])],
    ['audio/aac', obsah('ADIF')],
    ['audio/mp4', obsah([0, 0, 0, 32], 'ftypM4A ')],
    ['audio/mp4', obsah([0, 0, 0, 32], 'ftypmp42')],
    ['audio/wav', obsah('RIFF', [0, 0, 0, 0], 'WAVEfmt ')],
    ['audio/ogg', obsah('OggS', [0, 2])],
    ['image/svg+xml', obsah('<svg xmlns="http://www.w3.org/2000/svg"/>')],
    ['image/svg+xml', obsah([0xef, 0xbb, 0xbf], '<?xml version="1.0"?>\n<!-- <html> -->\n<!DOCTYPE svg [ <!ENTITY a "b"> ]>\n<svg>')],
  ])('pozná %s', (typ, data) => {
    expect(detekovatTyp(data)).toBe(typ);
  });
  it.each<[string, ArrayBuffer]>([
    ['prázdný soubor', obsah()],
    ['HTML', obsah('<!DOCTYPE html><html><svg></svg></html>')],
    ['HTML v UTF-16', obsah([0xff, 0xfe, 0x3c, 0, 0x68, 0])],
    ['neukončený komentář', obsah('<!-- <svg>')],
    ['spustitelný soubor', obsah('MZ', [0x90, 0])],
    ['RIFF jiného druhu', obsah('RIFF', [0, 0, 0, 0], 'AVI ')],
    ['AVIF', obsah([0, 0, 0, 32], 'ftypavif')],
  ])('%s → null', (_, data) => {
    expect(detekovatTyp(data)).toBeNull();
  });
});

describe('typSedi a overitTypZvuku', () => {
  it('uznává různá jména téhož typu', () => {
    expect(typSedi('image/png', 'image/png')).toBe(true);
    expect(typSedi('audio/mp3', 'audio/mpeg')).toBe(true);
    expect(typSedi('audio/x-m4a', 'audio/mp4')).toBe(true);
    expect(typSedi('audio/x-wav', 'audio/wav')).toBe(true);
  });
  it('podvržený nebo neznámý obsah neprojde', () => {
    expect(typSedi('image/png', detekovatTyp(obsah('<svg onload="alert(1)"/>')))).toBe(false);
    expect(typSedi('image/png', detekovatTyp(obsah('<html>')))).toBe(false);
    expect(typSedi('image/jpeg', detekovatTyp(PNG))).toBe(false);
    expect(typSedi('audio/mpeg', detekovatTyp(PNG))).toBe(false);
  });
  it('zvuk z knihovny: rozhoduje obsah, rozpor se známým hlášeným typem se odmítne', () => {
    expect(overitTypZvuku('audio/mp3', MP3)).toBe('audio/mpeg');
    expect(overitTypZvuku('', MP3)).toBe('audio/mpeg');
    expect(overitTypZvuku('application/octet-stream', MP3)).toBe('audio/mpeg');
    expect(() => overitTypZvuku('audio/ogg', MP3)).toThrow('neodpovídá');
    expect(() => overitTypZvuku('audio/mpeg', obsah('<html>'))).toThrow('nevede');
    expect(() => overitTypZvuku('', PNG)).toThrow('nevede');
  });
});

describe('hlavickySouboru', () => {
  it('jen SVG se ukládá jako příloha a typ mu zůstává', () => {
    expect(hlavickySouboru('image/svg+xml')).toMatchObject({ 'content-type': 'image/svg+xml', 'content-disposition': 'attachment' });
    expect(hlavickySouboru('image/png')).not.toHaveProperty('content-disposition');
  });
});

describe('rozmeryNahravky', () => {
  const neznamy = obsah([1, 2, 3, 4]);
  it('rozměry ze souboru mají přednost před hodnotami od klienta', () => {
    expect(rozmeryNahravky(PNG, '1', '99999')).toEqual({ sirka: 640, vyska: 480 });
  });
  it('záloha od klienta jen v rozumném rozsahu', () => {
    expect(rozmeryNahravky(neznamy, '800', '20000')).toEqual({ sirka: 800, vyska: 20000 });
    for (const h of [null, '', '0', '-5', '1.5', '20001', '1e9', 'abc']) expect(rozmeryNahravky(neznamy, h, '600')).toBeNull();
  });
  it('useknutá hlavička nespadne', () => {
    expect(rozmeryNahravky(obsah('\x89PNG\r\n\x1a\n'), '10', '20')).toEqual({ sirka: 10, vyska: 20 });
  });
});

describe('jeVerejnaIp', () => {
  it.each([
    '0.0.0.0', '10.0.0.1', '100.64.0.1', '100.127.255.255', '127.0.0.1', '169.254.169.254', '172.16.0.1', '172.31.255.255', '192.0.0.1', '192.0.2.1',
    '192.168.1.1', '198.18.0.1', '198.19.255.255', '198.51.100.7', '203.0.113.9', '224.0.0.1', '239.1.1.1', '240.0.0.1', '255.255.255.255',
    '::', '::1', 'fc00::1', 'fd12:3456::1', 'fe80::1', 'fe80::1%eth0', 'fec0::1', 'ff02::1', '2001::1', '2001:db8::1', '2002:7f00:1::', '64:ff9b::7f00:1',
    '::127.0.0.1', '::ffff:127.0.0.1', '::ffff:10.0.0.1', '::ffff:a9fe:a9fe', '0:0:0:0:0:ffff:192.168.0.1', 'nesmysl', '',
  ])('%s neprojde', (ip) => {
    expect(jeVerejnaIp(ip)).toBe(false);
  });
  it.each([
    '1.1.1.1', '9.255.255.255', '11.0.0.0', '100.63.255.255', '100.128.0.0', '172.15.255.255', '172.32.0.0', '192.167.255.255', '223.255.255.255',
    '2606:4700:4700::1111', '2a00:1450:4014:80c::200e', '2001:4860:4860::8888', '::ffff:8.8.8.8',
  ])('%s projde', (ip) => {
    expect(jeVerejnaIp(ip)).toBe(true);
  });
});

describe('overitUrl', () => {
  const verejny = async () => ['93.184.216.34', '2606:4700::1'];
  it('veřejná https adresa projde', async () => {
    expect((await overitUrl('https://example.com/a.png?x=1', verejny)).href).toBe('https://example.com/a.png?x=1');
    expect((await overitUrl('https://example.com:443/a.png', verejny)).port).toBe('');
  });
  it.each([
    'http://example.com/a.png', 'ftp://example.com/a', 'file:///etc/passwd', 'data:image/png,x', 'https://example.com:8443/a.png',
    'https://uzivatel:heslo@example.com/', 'https://uzivatel@example.com/', 'https://localhost/', 'https://LOCALHOST./', 'https://x.localhost/',
    'https://127.0.0.1/', 'https://127.1/', 'https://2130706433/', 'https://0x7f.0.0.1/', 'https://169.254.169.254/latest/meta-data/', 'https://[::1]/',
    'https://[::ffff:127.0.0.1]/', 'https://[fd00::1]/', 'nesmysl', '',
  ])('%j neprojde', async (url) => {
    await expect(overitUrl(url, verejny)).rejects.toThrow();
  });
  it('stačí jediná neveřejná adresa z DNS', async () => {
    await expect(overitUrl('https://example.com/', async () => ['93.184.216.34', '10.0.0.5'])).rejects.toThrow('nepovolenou');
  });
  it('neznámé jméno se odmítne', async () => {
    await expect(overitUrl('https://example.com/', async () => [])).rejects.toThrow('nepodařilo najít');
    await expect(overitUrl('https://example.com/', () => Promise.reject(new Error('ENOTFOUND')))).rejects.toThrow('nepodařilo najít');
  });
});

describe('stahnout', () => {
  const resolver = async (h: string) => [h === 'vnitrni.example' ? '10.0.0.5' : '93.184.216.34'];
  /** Náhrada fetch: odpovědi podle adresy, zaznamená volané adresy. */
  function sit(odpovedi: Record<string, () => Response>) {
    const volano: string[] = [];
    const nacist = (async (u: URL, init: RequestInit) => {
      expect(init.redirect).toBe('manual');
      volano.push(u.href);
      return odpovedi[u.href]();
    }) as unknown as typeof fetch;
    return { volano, nacist };
  }
  const presmerovat = (kam: string) => () => new Response(null, { status: 302, headers: { location: kam } });

  it('platný soubor stáhne i přes přesměrování (také relativní)', async () => {
    const s = sit({
      'https://a.example/1': presmerovat('/2'),
      'https://a.example/2': presmerovat('https://b.example/3'),
      'https://b.example/3': presmerovat('https://b.example/4.png'),
      'https://b.example/4.png': () => new Response(PNG, { headers: { 'content-type': 'image/png; charset=x' } }),
    });
    const r = await stahnout('https://a.example/1', { resolver, nacist: s.nacist });
    expect(r.typ).toBe('image/png');
    expect(new Uint8Array(r.data)).toEqual(new Uint8Array(PNG));
    expect(s.volano).toHaveLength(4);
  });
  it.each(['http://a.example/x', 'https://vnitrni.example/', 'https://169.254.169.254/', 'https://a.example:8080/'])('přesměrování na %s se nenásleduje', async (kam) => {
    const s = sit({ 'https://a.example/1': presmerovat(kam) });
    await expect(stahnout('https://a.example/1', { resolver, nacist: s.nacist })).rejects.toThrow();
    expect(s.volano).toEqual(['https://a.example/1']);
  });
  it('čtvrté přesměrování už neprojde', async () => {
    const s = sit({ 'https://a.example/1': presmerovat('/1') });
    await expect(stahnout('https://a.example/1', { resolver, nacist: s.nacist })).rejects.toThrow('příliš mnohokrát');
    expect(s.volano).toHaveLength(4);
  });
  it('chybový stav', async () => {
    const s = sit({ 'https://a.example/1': () => new Response('ne', { status: 404 }) });
    await expect(stahnout('https://a.example/1', { resolver, nacist: s.nacist })).rejects.toThrow('404');
  });
});

describe('precistSLimitem', () => {
  it('po překročení limitu přestane číst a proud zruší', async () => {
    let poslano = 0;
    let zruseno = false;
    const proud = new ReadableStream<Uint8Array>({
      pull(c) {
        poslano++;
        c.enqueue(new Uint8Array(10));
      },
      cancel() {
        zruseno = true;
      },
    });
    await expect(precistSLimitem(new Response(proud), 35)).rejects.toThrow('moc velký');
    expect(zruseno).toBe(true);
    expect(poslano).toBeLessThan(8);
  });
  it('přesně na limitu projde', async () => {
    expect((await precistSLimitem(new Response(new Uint8Array(35)), 35)).byteLength).toBe(35);
  });
});
