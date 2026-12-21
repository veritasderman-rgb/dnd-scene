import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cekaniText, OKNO_PIN, PIN_CIL, PIN_IP, stejnyPin, tabulkaZamku, zamekPoPokusu } from './_limity';

/**
 * Databáze je tu nahrazená simulací v paměti: pozná dotaz podle textu, chvíli „cestuje po síti“ a pak ho provede naráz.
 * Tím se ověří, že kód nerozhoduje podle dat načtených předem. Zámky a izolaci skutečného Postgresu simulace NEOVĚŘUJE.
 */
interface Dotaz { text: string; hodnoty: unknown[] }
const { stav, dotazy, izolace } = vi.hoisted(() => ({
  stav: { ucty: {} as Record<string, { ulozeno: number; limit: number }>, stoly: {} as Record<string, string | null>, kampane: {} as Record<string, string | null>, pokusy: [] as { klic: string; cas: number }[] },
  dotazy: [] as { text: string; hodnoty: unknown[] }[][],
  izolace: [] as unknown[],
}));

function provest({ text, hodnoty: h }: Dotaz): unknown[] {
  if (/pg_advisory_xact_lock/.test(text)) return [{}];
  if (/^SELECT 1 FROM ucty .* FOR UPDATE$/.test(text) || /^INSERT INTO stoly/.test(text)) return [];
  if (/^UPDATE ucty SET ulozeno_bajtu = ulozeno_bajtu \+/.test(text)) {
    const u = stav.ucty[stav.stoly[h[1] as string] ?? ''];
    if (!u || u.ulozeno + (h[0] as number) > u.limit) return [];
    u.ulozeno += h[0] as number;
    return [{ id: 'u' }];
  }
  if (/^UPDATE ucty SET ulozeno_bajtu = greatest\(ulozeno_bajtu -/.test(text)) {
    const u = stav.ucty[stav.stoly[h[1] as string] ?? ''];
    if (u) u.ulozeno = Math.max(0, u.ulozeno - (h[0] as number));
    return [];
  }
  if (/^SELECT u\.id, u\.ulozeno_bajtu/.test(text)) {
    const u = stav.ucty[stav.stoly[h[0] as string] ?? ''];
    return u ? [{ id: 'u', ulozeno: String(u.ulozeno), limit: String(u.limit) }] : [];
  }
  if (/^SELECT s\.vlastnik, coalesce/.test(text)) return (h[0] as string) in stav.stoly ? [{ vlastnik: stav.stoly[h[0] as string], blokovan: false }] : [];
  if (/^SELECT vlastnik FROM kampane/.test(text)) return (h[0] as string) in stav.kampane ? [{ vlastnik: stav.kampane[h[0] as string] }] : [];
  if (/^INSERT INTO pokusy \(klic\) SELECT/.test(text)) {
    const [klic, , okno, max] = h as [string, string, number, number];
    if (stav.pokusy.filter((p) => p.klic === klic && p.cas > Date.now() - okno * 1000).length >= max) return [];
    stav.pokusy.push({ klic, cas: Date.now() });
    return [{ klic }];
  }
  if (/^WITH hodiny/.test(text)) {
    const ted = Date.now();
    const cekat = [[h[0], h[1]], [h[2], h[3]]].map(([klic, zamky]) => {
      const casy = stav.pokusy.filter((p) => p.klic === klic && p.cas > ted - (h[4] as number) * 1000).map((p) => p.cas);
      if (!casy.length) return 0;
      const z = zamky as number[];
      return z[Math.min(casy.length, z.length) - 1] - (ted - Math.max(...casy)) / 1000;
    });
    const s = Math.ceil(Math.max(0, ...cekat));
    if (!s) stav.pokusy.push({ klic: h[0] as string, cas: ted }, { klic: h[2] as string, cas: ted });
    return [{ cekat: s, cas: String(ted), zapsano: s ? 0 : 2 }];
  }
  if (/^DELETE FROM pokusy WHERE klic/.test(text)) {
    let smazano = false;
    stav.pokusy = stav.pokusy.filter((p) => {
      if (p.klic === h[0]) return false;
      if (!smazano && p.klic === h[1] && p.cas === Number(h[2])) { smazano = true; return false; }
      return true;
    });
    return [];
  }
  if (/^DELETE FROM pokusy WHERE cas/.test(text)) return [];
  throw new Error(`Simulace nezná dotaz: ${text}`);
}

vi.mock('@neondatabase/serverless', () => ({
  neon: () => {
    const db = (casti: TemplateStringsArray, ...hodnoty: unknown[]) => {
      const q: Dotaz = { text: casti.join('?').replace(/\s+/g, ' ').trim(), hodnoty };
      const spustit = async () => {
        dotazy.push([q]);
        await new Promise((r) => setImmediate(r));
        return provest(q);
      };
      return { ...q, then: (a: never, b: never) => spustit().then(a, b), catch: (b: never) => spustit().catch(b) };
    };
    db.transaction = async (qs: Dotaz[], opts: unknown) => {
      dotazy.push(qs.map(({ text, hodnoty }) => ({ text, hodnoty })));
      izolace.push(opts);
      await new Promise((r) => setImmediate(r));
      return qs.map(provest);
    };
    return db;
  },
}));

const { kontrolaKvoty, overitPin, overitPristupKampan, prekrocenLimit, pristupKeStulu, sitProPin, smiVidetVse, sql, ulozitSoubor } = await import('./_lib');
const { MAX_STOLU_HOSTA, vlozitStul } = await import('./_ukazka');

let cisloSite = 0;
/** Každý test má vlastní síť, aby si nesdílely paměť vyhodnocených PINů. */
const novaSit = () => `198.51.${cisloSite >> 8}.${cisloSite++ & 255}`;
const pozadavek = (ip: string, pin?: string) =>
  new Request('http://localhost/api/stul', { headers: { 'x-vercel-forwarded-for': ip, ...(pin === undefined ? {} : { 'x-pin': pin }) } });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: 1_800_000_000_000 + cisloSite * 86_400_000 });
  Object.assign(stav, { ucty: {}, stoly: { hra: null }, kampane: { kampan: null }, pokusy: [] });
  dotazy.length = 0;
  izolace.length = 0;
  vi.stubEnv('DATABASE_URL', 'simulace');
  vi.stubEnv('APP_PIN', '4821');
  vi.stubEnv('VERCEL', '1');
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
const posun = (sekund: number) => vi.setSystemTime(Date.now() + sekund * 1000);

describe('pravidla zámku', () => {
  it('síť: čtyři pokusy volné, pak 30 s a dál dvojnásobek do 15 minut', () => {
    expect(tabulkaZamku(PIN_IP)).toEqual([0, 0, 0, 0, 30, 60, 120, 240, 480, 900]);
    expect(zamekPoPokusu(500, PIN_IP)).toBe(900);
  });
  it('cíl: zámek až po dvacátém pokusu, nejvýš 5 minut', () => {
    const t = tabulkaZamku(PIN_CIL);
    expect(t.slice(0, 19).every((x) => x === 0)).toBe(true);
    expect(t.slice(19)).toEqual([30, 60, 120, 240, 300]);
  });
  it('porovnání PINu a text čekání', () => {
    expect(stejnyPin('4821', '4821')).toBe(true);
    expect(stejnyPin('4822', '4821')).toBe(false);
    expect(stejnyPin('48', '4821')).toBe(false);
    expect([cekaniText(30), cekaniText(60), cekaniText(61)]).toEqual(['30 s', '1 min', '2 min']);
  });
});

describe('sitProPin', () => {
  it('na Vercelu bere IP z x-vercel-forwarded-for, IPv6 po sítích /64', () => {
    expect(sitProPin(pozadavek('203.0.113.7, 10.0.0.1'))).toBe('203.0.113.7');
    expect(sitProPin(pozadavek('2001:db8:1:2:aaaa::1'))).toBe('2001:db8:1:2::/64');
    expect(sitProPin(pozadavek('2001:db8:1:2:bbbb::9'))).toBe('2001:db8:1:2::/64');
    expect(sitProPin(pozadavek('::ffff:203.0.113.7'))).toBe('203.0.113.7');
    expect(sitProPin(pozadavek('nesmysl'))).toBe('neznama');
  });
  it('mimo Vercel hlavičce nevěří', () => {
    vi.stubEnv('VERCEL', '');
    expect(sitProPin(pozadavek('203.0.113.7'))).toBe('neznama');
  });
});

describe('overitPin', () => {
  it('bez APP_PIN nebo bez zadaného PINu nesahá do databáze', async () => {
    expect((await overitPin(pozadavek(novaSit()), 'stul:hra'))?.status).toBe(401);
    vi.stubEnv('APP_PIN', '');
    expect(await overitPin(pozadavek(novaSit(), 'cokoli'), 'stul:hra')).toBeNull();
    expect(dotazy).toHaveLength(0);
  });

  it('po pátém špatném pokusu zamkne na 30 s i správný PIN, další chyba zámek prodlouží', async () => {
    const ip = novaSit();
    for (let i = 0; i < 5; i++) expect((await overitPin(pozadavek(ip, `x${i}`), 'stul:hra'))?.status).toBe(401);
    const zamek = await overitPin(pozadavek(ip, '4821'), 'stul:hra');
    expect(zamek?.status).toBe(429);
    expect(zamek?.headers.get('retry-after')).toBe('30');
    expect(((await zamek?.json()) as { chyba: string }).chyba).toBe('Příliš mnoho pokusů o PIN. Zkuste to znovu za 30 s.');
    posun(30);
    expect((await overitPin(pozadavek(ip, 'x5'), 'stul:hra'))?.status).toBe(401);
    posun(59);
    expect((await overitPin(pozadavek(ip, '4821'), 'stul:hra'))?.status).toBe(429);
    posun(1);
    expect(await overitPin(pozadavek(ip, '4821'), 'stul:hra')).toBeNull();
    expect(stav.pokusy.filter((p) => p.klic === `pin-ip:${ip}`)).toHaveLength(0);
  });

  it('špatné pokusy se po hodině zapomenou', async () => {
    const ip = novaSit();
    for (let i = 0; i < 5; i++) await overitPin(pozadavek(ip, `x${i}`), 'stul:hra');
    posun(OKNO_PIN);
    for (let i = 5; i < 9; i++) expect((await overitPin(pozadavek(ip, `x${i}`), 'stul:hra'))?.status).toBe(401);
    expect(await overitPin(pozadavek(ip, '4821'), 'stul:hra')).toBeNull();
  });

  it('cíl se zamkne i při střídání sítí, jiný cíl ne', async () => {
    for (let i = 0; i < 20; i++) expect((await overitPin(pozadavek(novaSit(), `x${i}`), 'stul:hra'))?.status).toBe(401);
    expect((await overitPin(pozadavek(novaSit(), '4821'), 'stul:hra'))?.status).toBe(429);
    expect(await overitPin(pozadavek(novaSit(), '4821'), 'stul:jina')).toBeNull();
  });

  it('kdo PIN už zadal, toho cizí hádání nezamkne; správný PIN nestojí další dotazy', async () => {
    const ip = novaSit();
    expect(await overitPin(pozadavek(ip, '4821'), 'stul:hra')).toBeNull();
    for (let i = 0; i < 20; i++) await overitPin(pozadavek(novaSit(), `x${i}`), 'stul:hra');
    const pred = dotazy.length;
    expect(await overitPin(pozadavek(ip, '4821'), 'stul:hra')).toBeNull();
    expect(dotazy.length).toBe(pred);
  });

  it('stejný špatný PIN uložený v prohlížeči se počítá jednou', async () => {
    const ip = novaSit();
    const r = await Promise.all(Array.from({ length: 12 }, () => overitPin(pozadavek(ip, 'stary'), 'stul:hra')));
    expect(r.every((x) => x?.status === 401)).toBe(true);
    expect(stav.pokusy.filter((p) => p.klic === `pin-ip:${ip}`)).toHaveLength(1);
  });

  it('simulovaný souběh: ze sta různých PINů naráz se vyhodnotí jen pět, správný mezi nimi neprojde', async () => {
    const ip = novaSit();
    const piny = [...Array.from({ length: 99 }, (_, i) => `x${i}`), '4821'];
    const r = await Promise.all(piny.map((p) => overitPin(pozadavek(ip, p), 'stul:hra')));
    expect(r.filter((x) => x?.status === 401)).toHaveLength(5);
    expect(r.filter((x) => x?.status === 429)).toHaveLength(95);
  });

  it('dotaz: zámky v pořadí síť, cíl a až pak podmíněný zápis, vše v READ COMMITTED', async () => {
    const ip = novaSit();
    await overitPin(pozadavek(ip, 'x'), 'stul:hra');
    const t = dotazy[0];
    expect(t).toHaveLength(3);
    expect(t[0]).toMatchObject({ text: expect.stringContaining('pg_advisory_xact_lock'), hodnoty: [`pin-ip:${ip}`] });
    expect(t[1]).toMatchObject({ text: expect.stringContaining('pg_advisory_xact_lock'), hodnoty: ['pin-cil:stul:hra'] });
    expect(t[2].text).toMatch(/INSERT INTO pokusy .* WHERE \(SELECT s FROM cekani\) = 0/);
    expect(JSON.stringify(t)).not.toContain('4821');
    expect(izolace[0]).toEqual({ isolationLevel: 'ReadCommitted' });
  });
});

describe('neexistující hra a špatný PIN', () => {
  const popis = async (r: Response | null) => ({ status: r?.status, telo: await r?.text(), hlavicky: [...(r?.headers ?? [])] });
  const stul = async (req: Request, id: string) => {
    const p = await pristupKeStulu(req, id);
    return p.ok ? null : p.odpoved;
  };
  it.each([['špatný PIN', 'x'], ['bez PINu', undefined]])('%s: odpověď je stejná', async (_n, pin) => {
    expect(await popis(await stul(pozadavek(novaSit(), pin), 'hra'))).toEqual(await popis(await stul(pozadavek(novaSit(), pin), 'neni')));
    expect(await popis(await overitPristupKampan(pozadavek(novaSit(), pin), 'kampan'))).toEqual(await popis(await overitPristupKampan(pozadavek(novaSit(), pin), 'neni')));
  });
  it('i zámek přijde ve stejnou chvíli', async () => {
    const prubeh = async (id: string) => {
      const ip = novaSit();
      const s: (number | undefined)[] = [];
      for (let i = 0; i < 7; i++) s.push((await stul(pozadavek(ip, `x${i}`), id))?.status);
      return s;
    };
    expect(await prubeh('neni')).toEqual(await prubeh('hra'));
  });
  it('se správným PINem nebo bez APP_PIN zůstává 404', async () => {
    expect((await stul(pozadavek(novaSit(), '4821'), 'neni'))?.status).toBe(404);
    vi.stubEnv('APP_PIN', '');
    expect((await stul(pozadavek(novaSit()), 'neni'))?.status).toBe(404);
  });
  it('smiVidetVse nejde použít k obejití limitu', async () => {
    const ip = novaSit();
    for (let i = 0; i < 5; i++) expect(await smiVidetVse(pozadavek(ip, `x${i}`), 'hra', null)).toBe(false);
    expect(await smiVidetVse(pozadavek(ip, '4821'), 'hra', null)).toBe(false);
  });
});

describe('prekrocenLimit', () => {
  it('simulovaný souběh pustí přesně max pokusů', async () => {
    const r = await Promise.all(Array.from({ length: 40 }, () => prekrocenLimit('registrace:test', 5, 3600)));
    expect(r.filter((x) => !x)).toHaveLength(5);
  });
  it('nejdřív zámek na klíč, pak podmíněný INSERT', async () => {
    await prekrocenLimit('k', 5, 3600);
    expect(dotazy[0].map((q) => q.text.split(' ')[0])).toEqual(['SELECT', 'INSERT']);
    expect(dotazy[0][1].text).toMatch(/WHERE \(SELECT count\(\*\) FROM pokusy .*\) < \?::int/);
    expect(dotazy[0][1].hodnoty).toEqual(['k', 'k', 3600, 5]);
  });
});

describe('kvóta úložiště', () => {
  const MB = 1048576;
  beforeEach(() => {
    stav.ucty = { petr: { ulozeno: 40 * MB, limit: 50 * MB } };
    stav.stoly = { hra: null, petrova: 'petr' };
  });
  it('simulovaný souběh: z deseti nahrání po 4 MB projdou dvě a limit se nepřeleze', async () => {
    const r = await Promise.all(Array.from({ length: 10 }, () => kontrolaKvoty('petrova', 4 * MB)));
    expect(r.filter((x) => x === null)).toHaveLength(2);
    expect(stav.ucty.petr.ulozeno).toBe(48 * MB);
    const plno = r.find((x) => x !== null)!;
    expect(plno.status).toBe(413);
    expect(await plno.json()).toEqual({ chyba: 'Úložiště účtu je plné (48 MB z 50 MB). Smažte nepoužívané scény, mapy nebo zvuky.' });
  });
  it('přesně do limitu se soubor vejde', async () => {
    expect(await kontrolaKvoty('petrova', 10 * MB)).toBeNull();
    expect((await kontrolaKvoty('petrova', 1))?.status).toBe(413);
  });
  it('dobrodružství bez vlastníka kvótu nemá', async () => {
    expect(await kontrolaKvoty('hra', 999 * MB)).toBeNull();
  });
  it('kontrola i přičtení jsou jeden podmíněný UPDATE', async () => {
    await kontrolaKvoty('petrova', 5);
    expect(dotazy).toHaveLength(1);
    expect(dotazy[0][0].text).toMatch(/^UPDATE ucty SET ulozeno_bajtu = ulozeno_bajtu \+ .* AND ulozeno_bajtu \+ \?::bigint <= limit_bajtu RETURNING id$/);
    expect(dotazy[0][0].hodnoty).toEqual([5, 'petrova', 5]);
  });
  it('když úložiště soubor nepřijme, zabrané místo se vrátí', async () => {
    for (const k of ['S3_ENDPOINT', 'S3_BUCKET', 'S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY']) vi.stubEnv(k, 'https://uloziste.invalid');
    vi.stubGlobal('fetch', vi.fn(async () => new Response('ne', { status: 403 })));
    await kontrolaKvoty('petrova', 4);
    await expect(ulozitSoubor('petrova/scena/a.png', new ArrayBuffer(4), 'image/png')).rejects.toThrow('Uložení souboru selhalo (403)');
    expect(stav.ucty.petr.ulozeno).toBe(40 * MB);
  });
});

describe('vlozitStul', () => {
  it('zamkne řádek účtu a limity ověří až v INSERT; nic nevloženo = false', async () => {
    expect(await vlozitStul(sql(), { id: 'a', nazev: 'Hra', vlastnik: 'host', hlidatHosta: true })).toBe(false);
    const [zamek, zapis] = dotazy[0];
    expect(zamek).toEqual({ text: 'SELECT 1 FROM ucty WHERE id = ? FOR UPDATE', hodnoty: ['host'] });
    expect(zapis.text).toMatch(/^INSERT INTO stoly .* SELECT .* WHERE .*NOT EXISTS .*ukazka.* < \?::int\) RETURNING id$/);
    expect(zapis.hodnoty.at(-1)).toBe(MAX_STOLU_HOSTA);
    expect(izolace[0]).toEqual({ isolationLevel: 'ReadCommitted' });
  });
});
