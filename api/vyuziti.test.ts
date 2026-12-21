import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Pořadí kroků při uložení souboru: rezervace → úložiště → řádek v databázi → srovnání využití.
 * Databáze i úložiště jsou simulace; „jiný přepočet“ se spustí přesně mezi nahráním souboru a vložením řádku.
 */
const { stav } = vi.hoisted(() => ({
  stav: { ulozeno: 0, radky: [] as number[], poNahrani: () => {}, insert: 'ok' as 'ok' | 'chyba' | 'vlozi a spadne', polozka: {} as Record<string, unknown> },
}));
const LIMIT = 10_000;
const soucet = () => stav.radky.reduce((a, b) => a + b, 0);

function provest(text: string, h: unknown[]): unknown[] {
  if (/FROM relace r JOIN ucty/.test(text)) return [{ id: 'petr', email: 'petr@example.com', jmeno: 'Petr', overen: true, spravce: false, ulozenoBajtu: 0, limitBajtu: LIMIT }];
  if (/^SELECT s\.vlastnik, coalesce/.test(text)) return [{ vlastnik: 'petr', blokovan: false }];
  if (/^SELECT vlastnik FROM stoly/.test(text)) return [{ vlastnik: 'petr' }];
  if (/^SELECT \* FROM knihovna/.test(text)) return [stav.polozka];
  if (/^UPDATE ucty SET ulozeno_bajtu = ulozeno_bajtu \+/.test(text)) {
    if (stav.ulozeno + (h[0] as number) > LIMIT) return [];
    stav.ulozeno += h[0] as number;
    return [{ id: 'petr' }];
  }
  if (/^UPDATE ucty SET ulozeno_bajtu = greatest\(ulozeno_bajtu -/.test(text)) {
    stav.ulozeno = Math.max(0, stav.ulozeno - (h[0] as number));
    return [];
  }
  if (/^UPDATE ucty SET ulozeno_bajtu = greatest\(CASE/.test(text)) {
    stav.ulozeno = Math.max(h[0] ? stav.ulozeno : 0, soucet());
    return [];
  }
  const vlozeni = /^INSERT INTO (mapy|sceny|zetony|handouty|zvuky) /.exec(text);
  if (vlozeni) {
    const velikost = vlozeni[1] === 'mapy' ? (JSON.parse(h[2] as string) as { velikost: number }).velikost : (h.at(-1) as number);
    if (stav.insert !== 'chyba') stav.radky.push(velikost);
    if (stav.insert !== 'ok') throw new Error('databáze vypadla');
    return [{ id: 1 }];
  }
  if (/^SELECT id, stul_id AS "stulId", nazev, podklad/.test(text)) return [{ id: 1, stulId: 'hra' }];
  if (/^UPDATE stoly SET verze|^INSERT INTO knihovna_ucet/.test(text)) return [];
  throw new Error(`Simulace nezná dotaz: ${text}`);
}

vi.mock('@neondatabase/serverless', () => ({
  neon: () => async (casti: TemplateStringsArray, ...h: unknown[]) => provest(casti.join('?').replace(/\s+/g, ' ').trim(), h),
}));

const knihovna = await import('./knihovna');
const upload = await import('./upload');

const PNG = new Uint8Array(100);
PNG.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const OGG = new Uint8Array(100);
OGG.set([0x4f, 0x67, 0x67, 0x53]);
const ZDROJ = 'https://93.184.216.34';

const hlavicky = { cookie: 'dnd_relace=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' };
const poslat = (akce: string, telo: object) =>
  knihovna.POST(new Request(`http://localhost/api/knihovna?akce=${akce}`, { method: 'POST', headers: hlavicky, body: JSON.stringify({ stul: 'hra', ...telo }) }));
const nahrat = (druh: string, data: Uint8Array<ArrayBuffer>, typ: string) =>
  upload.POST(new Request(`http://localhost/api/upload?id=hra&druh=${druh}`, { method: 'POST', headers: { ...hlavicky, 'content-type': typ }, body: data }));

const cesty: [string, () => Promise<Response>][] = [
  ...['mapa', 'scena', 'zeton', 'handout'].map((jako): [string, () => Promise<Response>] => [`import z odkazu: ${jako}`, () => poslat('url', { url: `${ZDROJ}/a.png`, jako })]),
  ['zvuk z knihovny', () => poslat('pouzit', { polozka: 1 })],
  ...['mapa', 'scena', 'zeton', 'handout'].map((druh): [string, () => Promise<Response>] => [`nahrání: ${druh}`, () => nahrat(druh, PNG, 'image/png')]),
  ['nahrání: zvuk', () => nahrat('zvuk', OGG, 'audio/ogg')],
];

beforeEach(() => {
  // účet už má jeden soubor o 1000 bajtech
  Object.assign(stav, { ulozeno: 1000, radky: [1000], poNahrani: () => {}, insert: 'ok', polozka: { id: 1, druh: 'zvuk', nazev: 'Zvuk', url: `${ZDROJ}/a.ogg` } });
  vi.stubEnv('DATABASE_URL', 'simulace');
  vi.stubEnv('S3_ENDPOINT', 'https://uloziste.invalid');
  for (const k of ['S3_BUCKET', 'S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY']) vi.stubEnv(k, 'test');
  vi.stubGlobal('fetch', vi.fn(async (cil: RequestInfo | URL) => {
    const url = cil instanceof Request ? cil.url : String(cil);
    if (url.startsWith(ZDROJ)) return url.endsWith('.ogg') ? new Response(OGG, { headers: { 'content-type': 'audio/ogg' } }) : new Response(PNG);
    stav.poNahrani();
    return new Response('');
  }));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe.each(cesty)('%s', (_nazev, spustit) => {
  it('soubor se započítá jednou', async () => {
    expect((await spustit()).status).toBe(200);
    expect(stav.ulozeno).toBe(1100);
  });
  it('započítá se, i když rezervaci mezi nahráním a vložením řádku zruší jiný přepočet', async () => {
    stav.poNahrani = () => { stav.ulozeno = soucet(); };
    expect((await spustit()).status).toBe(200);
    expect(stav.radky).toEqual([1000, 100]);
    expect(stav.ulozeno).toBe(1100);
  });
  it.each([['chyba', 1000], ['vlozi a spadne', 1100]] as const)('zápis řádku selže (%s): využití odpovídá skutečným řádkům', async (insert, ocekavano) => {
    stav.insert = insert;
    const r = await spustit().catch((e: Error) => e);
    expect(r instanceof Error ? r.message : ((await r.json()) as { chyba: string }).chyba).toBe('databáze vypadla');
    expect(stav.ulozeno).toBe(ocekavano);
  });
});
