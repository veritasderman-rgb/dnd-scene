import { createHash, timingSafeEqual } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { neon } from '@neondatabase/serverless';
import { AwsClient } from 'aws4fetch';
import { cekaniText, rezervovatMisto, uvolnitMisto, zapsatPokus, zkusitPin } from './_limity.js';
import type { Cutscena, Handout, HracVerejny, Mapa, MapaPrehled, Nepritel, Npc, Preset, SadaNepratel, Scena, Stul, Zahada, Zeton, Zvuk, Scenar } from '../src/types.js';
import { sloucitStav, vychoziDoplnky, vychoziDynamika, vychoziMrizka } from '../src/types.js';

function env(nazev: string): string {
  const v = process.env[nazev];
  if (!v) throw new Error(`Chybí proměnná prostředí ${nazev}`);
  return v;
}

let _sql: ReturnType<typeof neon<false, false>> | null = null;
export function sql() {
  if (!_sql) _sql = neon<false, false>(env('DATABASE_URL'));
  return _sql;
}

let _s3: AwsClient | null = null;
function s3() {
  if (!_s3) {
    _s3 = new AwsClient({
      accessKeyId: env('S3_ACCESS_KEY_ID'),
      secretAccessKey: env('S3_SECRET_ACCESS_KEY'),
      service: 's3',
      region: process.env.S3_REGION || 'eu-central-1',
    });
  }
  return _s3;
}

export function verejnaUrl(klic: string) {
  return `${env('S3_ENDPOINT').replace(/\/$/, '')}/${env('S3_BUCKET')}/${klic}`;
}

/**
 * Hlavičky veřejného souboru. SVG může nést skript: s `attachment` se při přímém otevření adresy stáhne, místo aby se
 * vykreslilo jako dokument. V <img> a na plátně funguje dál (tam se skripty nespouštějí a Content-Disposition neplatí).
 * Typ musí zůstat image/svg+xml – s application/octet-stream by prohlížeč SVG v <img> nezobrazil.
 */
export function hlavickySouboru(typ: string): Record<string, string> {
  return {
    'content-type': typ,
    'cache-control': 'public, max-age=31536000, immutable',
    ...(typ === 'image/svg+xml' ? { 'content-disposition': 'attachment' } : {}),
  };
}

/** Uloží veřejný soubor `STUL/druh/id.přípona`. Místo pro něj už zabrala kontrolaKvoty; když uložení selže, vrátí se. */
export async function ulozitSoubor(klic: string, data: ArrayBuffer, typ: string) {
  try {
    const res = await s3().fetch(verejnaUrl(klic), {
      method: 'PUT',
      body: data,
      headers: hlavickySouboru(typ),
    });
    if (!res.ok) throw new Error(`Uložení souboru selhalo (${res.status}): ${await res.text()}`);
  } catch (e) {
    await uvolnitMisto(sql(), klic.split('/')[0], data.byteLength).catch((err) => console.error('Vrácení zabraného místa selhalo', err));
    throw e;
  }
}

export async function smazatSoubor(klic: string) {
  try {
    await s3().fetch(verejnaUrl(klic), { method: 'DELETE' });
  } catch (err) {
    console.warn('Smazání souboru z úložiště selhalo', err);
    /* soubor navíc v úložišti nevadí */
  }
}

/** Neveřejný soubor (zálohy): klíč s náhodnou příponou, bez veřejné cache; čte se jen přes API s přihlašovacími údaji. */
export async function ulozitSoukromySoubor(klic: string, data: ArrayBuffer | string, typ: string) {
  const res = await s3().fetch(verejnaUrl(klic), {
    method: 'PUT',
    body: data,
    headers: { 'content-type': typ, 'cache-control': 'private, no-store' },
  });
  if (!res.ok) throw new Error(`Uložení souboru selhalo (${res.status}): ${await res.text()}`);
}

/** Přečte soubor z úložiště podepsaným požadavkem (pro neveřejné soubory, např. zálohy). */
export async function nacistSoubor(klic: string): Promise<ArrayBuffer> {
  const res = await s3().fetch(verejnaUrl(klic), { method: 'GET' });
  if (!res.ok) throw new Error(`Načtení souboru selhalo (${res.status})`);
  return res.arrayBuffer();
}

export function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

export function chyba(zprava: string, status = 400) {
  return json({ chyba: zprava }, status);
}

/**
 * Volitelný PIN: když je APP_PIN nastavený, změny u původních dobrodružství a kampaní ho chtějí v hlavičce x-pin.
 * Počet pokusů je omezený na síť i na cíl (`stul:ID`, `kampan:ID`…), viz _limity.ts. Požadavek bez PINu se jako pokus nepočítá.
 */
export async function overitPin(req: Request, cil: string): Promise<Response | null> {
  const pin = process.env.APP_PIN;
  if (!pin) return null;
  const zadany = req.headers.get('x-pin');
  if (!zadany) return chyba('Je potřeba PIN', 401);
  const v = await zkusitPin(sql, zadany, pin, sitProPin(req), cil);
  if (v.stav === 'ok') return null;
  if (v.stav === 'spatny') return chyba('Je potřeba PIN', 401);
  const odpoved = chyba(`Příliš mnoho pokusů o PIN. Zkuste to znovu za ${cekaniText(v.cekat)}.`, 429);
  odpoved.headers.set('retry-after', String(v.cekat));
  return odpoved;
}

/**
 * Síť, ze které požadavek přišel (pro limit pokusů o PIN). Hlavičce x-vercel-forwarded-for se dá věřit jen na Vercelu,
 * jinde si ji může poslat kdokoli – tam mají všichni společné počítadlo. U IPv6 se počítá celá síť /64 (jeden zákazník).
 */
export function sitProPin(req: Request): string {
  const ip = process.env.VERCEL ? (req.headers.get('x-vercel-forwarded-for') || '').split(',')[0].trim() : '';
  if (isIP(ip) === 4) return ip;
  const s = isIP(ip) === 6 ? skupinyIpv6(ip) : null;
  if (!s) return 'neznama';
  if (s.slice(0, 5).every((x) => x === 0) && s[5] === 0xffff) return [s[6] >> 8, s[6] & 255, s[7] >> 8, s[7] & 255].join('.');
  return `${s.slice(0, 4).map((x) => x.toString(16)).join(':')}::/64`;
}

export function nahodneId(delka = 10) {
  const abeceda = 'abcdefghijkmnpqrstuvwxyz23456789';
  const bajty = crypto.getRandomValues(new Uint8Array(delka));
  return Array.from(bajty, (b) => abeceda[b % abeceda.length]).join('');
}

export async function nacistStul(id: string): Promise<Stul | null> {
  const db = sql();
  const rows = (await db`
    SELECT s.id, s.nazev, s.verze, s.stav, k.id AS "kampanId", k.nazev AS "kampanNazev", k.aktivni_stul AS "kampanAktivni", COALESCE(u.host, false) AS "hostVlastnik"
    FROM stoly s LEFT JOIN kampane k ON k.id = s.kampan_id LEFT JOIN ucty u ON u.id = s.vlastnik WHERE s.id = ${id}`) as {
    id: string;
    nazev: string;
    verze: number;
    stav: unknown;
    kampanId: string | null;
    kampanNazev: string | null;
    kampanAktivni: string | null;
    hostVlastnik: boolean;
  }[];
  if (!rows.length) return null;
  const r = rows[0];
  const stav = sloucitStav(r.stav as never);
  const aktivniId = stav.rezim === 'mapa' && stav.mapa ? stav.mapa : null;
  const [sceny, zvuky, mapy, zetony, aktivni, nepratele, presety, handouty, npc, cutsceny, zahady, sady, hraci, scenare] = await Promise.all([
    db`SELECT id, typ, youtube_id AS "youtubeId", video, url, nazev, poradi, sirka, vyska FROM sceny WHERE stul_id = ${id} ORDER BY poradi, id`,
    db`SELECT id, url, nazev FROM zvuky WHERE stul_id = ${id} ORDER BY id`,
    db`SELECT id, nazev, podklad FROM mapy WHERE stul_id = ${id} ORDER BY id`,
    db`SELECT id, nazev, url, kategorie FROM zetony WHERE stul_id = ${id} AND kategorie <> 'postava' ORDER BY kategorie, nazev, id`,
    aktivniId ? nacistMapu(aktivniId, id) : Promise.resolve(null),
    db`SELECT id, nazev, zaklad, uprava, staty, obrazek, kategorie, poznamky FROM nepratele WHERE stul_id = ${id} ORDER BY nazev, id`,
    db`SELECT id, nazev, ikona, data, poradi FROM presety WHERE stul_id = ${id} ORDER BY poradi, id`,
    db`SELECT id, nazev, url, text, poradi FROM handouty WHERE stul_id = ${id} ORDER BY poradi, id`,
    db`SELECT id, jmeno, obrazek, popis, vztah, poznamky, nepritel_id AS "nepritelId", poradi FROM npc WHERE stul_id = ${id} ORDER BY poradi, id`,
    db`SELECT id, nazev, ikona, kroky, poradi FROM cutsceny WHERE stul_id = ${id} ORDER BY poradi, id`,
    db`SELECT id, nazev, typ, zadani, napovedy, reseni, obrazek, poznamky, poradi FROM zahady WHERE stul_id = ${id} ORDER BY poradi, id`,
    db`SELECT id, nazev, polozky FROM sady_nepratel WHERE stul_id = ${id} ORDER BY nazev, id`,
    db`SELECT id, jmeno, postava, barva, portret, zeton, citat, popis, bonusy, kouzla FROM ucastnici WHERE stul_id = ${id} ORDER BY id`,
    db`SELECT id, nazev, kroky, poradi FROM scenare WHERE stul_id = ${id} ORDER BY poradi, id`,
  ]);
  return {
    id: r.id,
    nazev: r.nazev,
    verze: r.verze,
    stav,
    sceny: (sceny as Scena[]).map((s) => ({ ...s, id: Number(s.id) })),
    zvuky: (zvuky as Zvuk[]).map((z) => ({ ...z, id: Number(z.id) })),
    mapy: (mapy as MapaPrehled[]).map((m) => ({ ...m, id: Number(m.id) })),
    zetony: (zetony as Zeton[]).map((z) => ({ ...z, id: Number(z.id) })),
    aktivniMapa: aktivni,
    nepratele: (nepratele as Nepritel[]).map((n) => ({ ...n, id: Number(n.id) })),
    presety: (presety as Preset[]).map((p) => ({ ...p, id: Number(p.id) })),
    handouty: (handouty as Handout[]).map((h) => ({ ...h, id: Number(h.id) })),
    npc: (npc as Npc[]).map((n) => ({ ...n, id: Number(n.id), nepritelId: n.nepritelId == null ? null : Number(n.nepritelId) })),
    cutsceny: (cutsceny as Cutscena[]).map((c) => ({ ...c, id: Number(c.id) })),
    zahady: (zahady as Zahada[]).map((z) => ({ ...z, id: Number(z.id) })),
    sadyNepratel: (sady as SadaNepratel[]).map((x) => ({ ...x, id: Number(x.id) })),
    hraci: (hraci as HracVerejny[]).map((h) => ({ ...h, id: Number(h.id) })),
    scenare: (scenare as Scenar[]).map((x) => ({ ...x, id: Number(x.id) })),
    kampan: r.kampanId ? { id: r.kampanId, nazev: r.kampanNazev ?? '', aktivniStul: r.kampanAktivni } : null,
    hostVlastnik: Boolean(r.hostVlastnik),
  };
}

/** Zápis do deníku sezení (nevadí, když selže). */
export async function zapsatDenik(stulId: string, typ: string, text: string, data: Record<string, unknown> = {}) {
  try {
    await sql()`INSERT INTO denik (stul_id, typ, text, data) VALUES (${stulId}, ${typ}, ${text.slice(0, 2000)}, ${JSON.stringify(data)}::jsonb)`;
  } catch (err) {
    console.error('Zápis do deníku selhal', err);
    /* deník není kritický */
  }
}

export async function nacistMapu(mapaId: number, stulId?: string): Promise<(Mapa & { stulId: string }) | null> {
  const rows = (await sql()`
    SELECT id, stul_id AS "stulId", nazev, podklad, mrizka, mlha, tokeny, pohled, steny, dynamika, doplnky, verze FROM mapy
    WHERE id = ${mapaId}`) as (Mapa & { stulId: string })[];
  const m = rows[0];
  if (!m || (stulId && m.stulId !== stulId)) return null;
  return {
    ...m,
    id: Number(m.id),
    mrizka: { ...vychoziMrizka, ...(m.mrizka ?? {}) },
    mlha: { zapnuta: Boolean(m.mlha?.zapnuta), tahy: Array.isArray(m.mlha?.tahy) ? m.mlha.tahy : [] },
    tokeny: Array.isArray(m.tokeny) ? m.tokeny : [],
    pohled: m.pohled ?? null,
    steny: Array.isArray(m.steny) ? m.steny : [],
    doplnky: { ...vychoziDoplnky, ...(m.doplnky ?? {}), sablony: Array.isArray(m.doplnky?.sablony) ? m.doplnky.sablony : [] },
    dynamika: { ...vychoziDynamika, ...(m.dynamika ?? {}), prozkoumano: Array.isArray(m.dynamika?.prozkoumano) ? m.dynamika.prozkoumano : [] },
  };
}

/* ---------------------------------------------------------------- stahování z cizích adres */

/** Rozsahy IPv4, kam server nesmí: privátní, loopback, link-local (i metadata cloudu 169.254.169.254), CGNAT, multicast, vyhrazené. */
const ZAKAZANE_IPV4: [string, number][] = [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.88.99.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
];

const cisloIpv4 = (ip: string) => ip.split('.').reduce((n, c) => n * 256 + Number(c), 0);

/** Osm šestnáctibitových skupin adresy IPv6 (zápis sjednotí parser URL), nebo null. */
function skupinyIpv6(ip: string): number[] | null {
  let h: string;
  try {
    h = new URL(`http://[${ip}]/`).hostname.slice(1, -1);
  } catch { // neplatná IP adresa se vrací jako null
    return null; // např. adresa se zónou (fe80::1%eth0)
  }
  const cisla = (t: string) => (t ? t.split(':').map((x) => parseInt(x, 16)) : []);
  const [zacatek, konec] = h.split('::');
  const z = cisla(zacatek);
  if (konec === undefined) return z;
  const k = cisla(konec);
  return [...z, ...new Array<number>(8 - z.length - k.length).fill(0), ...k];
}

/** Je to veřejná (globálně směrovatelná) adresa? Cokoli nerozpoznaného = ne. */
export function jeVerejnaIp(ip: string): boolean {
  const druh = isIP(ip);
  if (druh === 4) {
    const n = cisloIpv4(ip);
    return !ZAKAZANE_IPV4.some(([sit, maska]) => {
      const velikost = 2 ** (32 - maska);
      return Math.floor(n / velikost) === Math.floor(cisloIpv4(sit) / velikost);
    });
  }
  if (druh !== 6) return false;
  const s = skupinyIpv6(ip);
  if (!s) return false;
  // IPv4-mapped (::ffff:a.b.c.d) rozhoduje vložená IPv4
  if (s.slice(0, 5).every((x) => x === 0) && s[5] === 0xffff) {
    return jeVerejnaIp([s[6] >> 8, s[6] & 255, s[7] >> 8, s[7] & 255].join('.'));
  }
  // globální unicast je jen 2000::/3; tím odpadá ::, ::1, fc00::/7, fe80::/10, ff00::/8 i NAT64 64:ff9b::/96
  if (s[0] >> 13 !== 1) return false;
  if (s[0] === 0x2001 && s[1] < 0x200) return false; // 2001::/23 zvláštní účely (Teredo, ORCHID…)
  if (s[0] === 0x2001 && s[1] === 0xdb8) return false; // dokumentace
  if (s[0] === 0x2002) return false; // 6to4 – uvnitř může být privátní IPv4
  if (s[0] === 0x3fff && s[1] < 0x1000) return false; // dokumentace 3fff::/20
  return true;
}

/** Překlad jména na všechny jeho adresy (v testech se předává vlastní). */
export type Resolver = (hostitel: string) => Promise<string[]>;
const resolverDns: Resolver = async (h) => (await lookup(h, { all: true })).map((a) => a.address);

const CHYBA_ADRESY = 'Odkaz vede na nepovolenou adresu';

/**
 * Smí server tuhle adresu stáhnout? Jen https na výchozím portu, bez přihlašovacích údajů a jen na veřejné IP adresy
 * (stačí jediná neveřejná a odkaz se odmítne). Vrací rozebranou URL, jinak vyhodí chybu.
 * `zaklad` = adresa, vůči které se vyhodnotí relativní přesměrování.
 */
export async function overitUrl(vstup: string, resolver: Resolver = resolverDns, zaklad?: URL): Promise<URL> {
  let u: URL;
  try {
    u = new URL(vstup, zaklad);
  } catch { // místo výjimky parseru vracíme srozumitelnou chybu
    throw new Error('Neplatný odkaz');
  }
  if (u.protocol !== 'https:') throw new Error('Podporované jsou jen https odkazy');
  if (u.port) throw new Error('Odkaz s vlastním portem není povolený');
  if (u.username || u.password) throw new Error('Odkaz nesmí obsahovat přihlašovací údaje');
  const host = u.hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (!host || host === 'localhost' || host.endsWith('.localhost')) throw new Error(CHYBA_ADRESY);
  let adresy: string[];
  if (isIP(host)) adresy = [host];
  else {
    try {
      adresy = await resolver(host);
    } catch (err) {
      console.warn('Překlad jména hostitele selhal', err);
      adresy = [];
    }
    if (!adresy.length) throw new Error('Server z odkazu se nepodařilo najít');
  }
  if (!adresy.every(jeVerejnaIp)) throw new Error(CHYBA_ADRESY);
  return u;
}

const MAX_STAZENI = 25_000_000;
const MAX_PRESMEROVANI = 3;
const CAS_STAZENI_MS = 15_000;

/** Přečte tělo po částech; po překročení limitu stahování přeruší (Content-Length může chybět nebo lhát). */
export async function precistSLimitem(res: Response, max: number): Promise<ArrayBuffer> {
  if (!res.body) return new ArrayBuffer(0);
  const ctecka = res.body.getReader();
  const casti: Uint8Array[] = [];
  let celkem = 0;
  for (;;) {
    const { done, value } = await ctecka.read();
    if (done) break;
    celkem += value.byteLength;
    if (celkem > max) {
      await ctecka.cancel().catch(() => /* zrušení čtení je jen úklid, výsledek požadavku na něm nezávisí */ {});
      throw new Error(`Soubor je moc velký (max. ${Math.floor(max / 1_000_000)} MB)`);
    }
    casti.push(value);
  }
  const vysledek = new Uint8Array(celkem);
  let i = 0;
  for (const c of casti) {
    vysledek.set(c, i);
    i += c.byteLength;
  }
  return vysledek.buffer;
}

/** Čeká na slib nejdéle do vypršení signálu (překlad DNS sám signál nepřijímá). */
function doVyprseni<T>(slib: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const konec = () => reject(signal.reason);
    if (signal.aborted) return konec();
    signal.addEventListener('abort', konec, { once: true });
    slib.then(resolve, reject).finally(() => signal.removeEventListener('abort', konec));
  });
}

/**
 * Stáhne soubor z internetu (knihovna, import z URL) – max. 25 MB, 15 s a 3 přesměrování; každý cíl se znovu ověří (overitUrl).
 * `typ` je jen to, co server ohlásil (může být prázdný nebo lživý) – skutečný typ určuje detekovatTyp.
 *
 * Známé omezení: `fetch` si jméno přeloží znovu sám, takže mezi kontrolou DNS a spojením může útočník adresu přepnout
 * (DNS rebinding). Úplné řešení by se muselo připojit přímo na ověřenou IP adresu, což `fetch` ve Vercel runtime
 * jednoduše neumožňuje. Zneužití dál ztěžuje povinné https s platným certifikátem pro dané jméno.
 */
export async function stahnout(
  url: string,
  { resolver = resolverDns, nacist = fetch }: { resolver?: Resolver; nacist?: typeof fetch } = {},
): Promise<{ data: ArrayBuffer; typ: string }> {
  const signal = AbortSignal.timeout(CAS_STAZENI_MS);
  try {
    let cil = await doVyprseni(overitUrl(url, resolver), signal);
    for (let presmerovani = 0; ; presmerovani++) {
      const res = await nacist(cil, {
        headers: { 'user-agent': 'dnd-scene/1.0 (soukromá aplikace pro hraní D&D)' },
        redirect: 'manual',
        signal,
      });
      if ([301, 302, 303, 307, 308].includes(res.status)) {
        await res.body?.cancel().catch(() => /* zrušení čtení je jen úklid, výsledek požadavku na něm nezávisí */ {});
        const kam = res.headers.get('location');
        if (!kam) throw new Error(`Stažení selhalo (${res.status})`);
        if (presmerovani >= MAX_PRESMEROVANI) throw new Error('Odkaz se přesměrovává příliš mnohokrát');
        cil = await doVyprseni(overitUrl(kam, resolver, cil), signal);
        continue;
      }
      if (!res.ok) {
        await res.body?.cancel().catch(() => /* zrušení čtení je jen úklid, výsledek požadavku na něm nezávisí */ {});
        throw new Error(`Stažení selhalo (${res.status})`);
      }
      const typ = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
      return { data: await precistSLimitem(res, MAX_STAZENI), typ };
    }
  } catch (e) {
    if (signal.aborted) throw new Error('Stažení trvalo příliš dlouho');
    throw e;
  }
}

/* ---------------------------------------------------------------- skutečný typ souboru */

/** Různá jména téhož typu → jméno, které vrací detekovatTyp. */
const STEJNE_TYPY: Record<string, string> = {
  'audio/mp3': 'audio/mpeg',
  'audio/x-m4a': 'audio/mp4',
  'audio/m4a': 'audio/mp4',
  'audio/x-wav': 'audio/wav',
};

export const PRIPONY_ZVUKU: Record<string, string> = {
  'audio/mpeg': 'mp3',
  'audio/mp4': 'm4a',
  'audio/aac': 'aac',
  'audio/wav': 'wav',
  'audio/ogg': 'ogg',
};

/** Začíná text (po XML deklaraci, komentářích a DOCTYPE) značkou <svg>? */
function jeSvg(b: Uint8Array): boolean {
  let t = new TextDecoder().decode(b.subarray(0, 65_536)).trimStart();
  for (;;) {
    let konec: number;
    if (t.startsWith('<?')) konec = t.indexOf('?>') + 2;
    else if (t.startsWith('<!--')) konec = t.indexOf('-->', 4) + 3;
    else if (/^<!doctype\s/i.test(t)) {
      const zavorka = t.indexOf('>');
      const podmnozina = t.indexOf('[');
      konec = podmnozina >= 0 && podmnozina < zavorka ? t.indexOf('>', t.indexOf(']', podmnozina) + 1) + 1 : zavorka + 1;
    } else return /^<(\w+:)?svg[\s/>]/.test(t);
    if (konec < 4) return false; // neukončená deklarace nebo komentář
    t = t.slice(konec).trimStart();
  }
}

/** Typ souboru podle obsahu (magické bajty) bez ohledu na to, co tvrdí hlavička nebo přípona. Neznámý obsah = null. */
export function detekovatTyp(buf: ArrayBuffer): string | null {
  const b = new Uint8Array(buf);
  const text = (od: number, delka: number) => String.fromCharCode(...b.subarray(od, od + delka));
  if (text(0, 8) === '\x89PNG\r\n\x1a\n') return 'image/png';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (/^GIF8[79]a/.test(text(0, 6))) return 'image/gif';
  if (text(0, 4) === 'RIFF' && text(8, 4) === 'WEBP') return 'image/webp';
  if (/^(RIFF|RF64)$/.test(text(0, 4)) && text(8, 4) === 'WAVE') return 'audio/wav';
  if (text(0, 4) === 'OggS') return 'audio/ogg';
  // kontejner MP4; AVIF a HEIC používají stejný, ale jsou to obrázky
  if (text(4, 4) === 'ftyp') return /^(avi[fs]|he[iv][a-z]|mi[fa]1|msf1)$/.test(text(8, 4)) ? null : 'audio/mp4';
  if (text(0, 4) === 'ADIF') return 'audio/aac';
  // značka ID3 bývá před MP3, výjimečně i před AAC – rozhodne první rámec za ní
  const id3 = text(0, 3) === 'ID3' && b.length >= 10;
  const i = id3 ? 10 + ((b[6] & 127) << 21) + ((b[7] & 127) << 14) + ((b[8] & 127) << 7) + (b[9] & 127) : 0;
  if (b[i] === 0xff && (b[i + 1] & 0xf6) === 0xf0) return 'audio/aac'; // ADTS (vrstva 00)
  if (id3) return 'audio/mpeg';
  // rámec MPEG: synchronizace, platná verze, vrstva II/III, platný datový tok a vzorkovací frekvence
  if (b[0] === 0xff && (b[1] & 0xe0) === 0xe0 && (b[1] & 0x18) !== 0x08) {
    const vrstva = b[1] & 0x06;
    if ((vrstva === 0x02 || vrstva === 0x04) && b[2] >> 4 !== 15 && (b[2] & 0x0c) !== 0x0c) return 'audio/mpeg';
  }
  return jeSvg(b) ? 'image/svg+xml' : null;
}

/** Odpovídá ohlášený typ skutečnému obsahu? */
export function typSedi(ohlaseny: string, skutecny: string | null): boolean {
  return skutecny !== null && (STEJNE_TYPY[ohlaseny] ?? ohlaseny) === skutecny;
}

/**
 * Typ staženého zvuku podle obsahu. Vyhodí chybu, když to zvuk není nebo když server ohlásil jiný známý typ;
 * neurčité hlášení (prázdné, application/octet-stream…) nevadí.
 */
export function overitTypZvuku(ohlaseny: string, data: ArrayBuffer): string {
  const skutecny = detekovatTyp(data);
  if (!skutecny || !PRIPONY_ZVUKU[skutecny]) throw new Error('Odkaz nevede na podporovaný zvuk');
  const o = STEJNE_TYPY[ohlaseny] ?? ohlaseny;
  if ((PRIPONY_ZVUKU[o] || PRIPONY_OBRAZKU[o]) && o !== skutecny) throw new Error('Obsah zvuku neodpovídá ohlášenému typu');
  return skutecny;
}

const MAX_ROZMER = 20_000;

/** Rozměry nahraného obrázku: ze souboru; hodnoty od klienta (jen celá čísla 1–20000) jsou záloha, když je ze souboru zjistit nejde. */
export function rozmeryNahravky(data: ArrayBuffer, sirka: string | null, vyska: string | null): { sirka: number; vyska: number } | null {
  try {
    const r = rozmeryObrazku(data);
    if (r && r.sirka > 0 && r.vyska > 0) return r;
  } catch {
    /* useknutá hlavička */
  }
  const s = nezapornyInt(sirka, 0);
  const v = nezapornyInt(vyska, 0);
  return s > 0 && v > 0 && s <= MAX_ROZMER && v <= MAX_ROZMER ? { sirka: s, vyska: v } : null;
}

export const PRIPONY_OBRAZKU: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/svg+xml': 'svg',
  'image/gif': 'gif',
};

/** Rozměry obrázku z hlavičky souboru (PNG, JPEG, WebP, GIF, SVG s width/height nebo viewBox). */
export function rozmeryObrazku(buf: ArrayBuffer): { sirka: number; vyska: number } | null {
  const b = new Uint8Array(buf);
  const dv = new DataView(buf);
  if (b[0] === 0x89 && b[1] === 0x50) return { sirka: dv.getUint32(16), vyska: dv.getUint32(20) };
  if (b[0] === 0x47 && b[1] === 0x49) return { sirka: dv.getUint16(6, true), vyska: dv.getUint16(8, true) };
  if (b[0] === 0x52 && b[1] === 0x49 && b[8] === 0x57) {
    const druh = String.fromCharCode(b[12], b[13], b[14], b[15]);
    if (druh === 'VP8X') return { sirka: 1 + (b[24] | (b[25] << 8) | (b[26] << 16)), vyska: 1 + (b[27] | (b[28] << 8) | (b[29] << 16)) };
    if (druh === 'VP8 ') return { sirka: dv.getUint16(26, true) & 0x3fff, vyska: dv.getUint16(28, true) & 0x3fff };
    if (druh === 'VP8L') {
      const v = dv.getUint32(21, true);
      return { sirka: (v & 0x3fff) + 1, vyska: ((v >> 14) & 0x3fff) + 1 };
    }
  }
  if (b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i < b.length) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1];
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
        return { vyska: dv.getUint16(i + 5), sirka: dv.getUint16(i + 7) };
      }
      i += 2 + dv.getUint16(i + 2);
    }
  }
  const zacatek = new TextDecoder().decode(b.slice(0, 2000));
  if (zacatek.includes('<svg')) {
    const w = /width="([\d.]+)/.exec(zacatek);
    const h = /height="([\d.]+)/.exec(zacatek);
    if (w && h) return { sirka: Math.round(+w[1]), vyska: Math.round(+h[1]) };
    const vb = /viewBox="[\d.\-]+ [\d.\-]+ ([\d.]+) ([\d.]+)/.exec(zacatek);
    if (vb) return { sirka: Math.round(+vb[1]), vyska: Math.round(+vb[2]) };
  }
  return null;
}

/** Vytáhne id videa z odkazu na YouTube (watch?v=, youtu.be/, shorts/, embed/, live/) nebo holé id. */
export function youtubeId(vstup: string): string | null {
  const t = vstup.trim();
  if (/^[\w-]{11}$/.test(t)) return t;
  try {
    const u = new URL(t);
    if (u.hostname.includes('youtu.be')) return u.pathname.slice(1, 12) || null;
    const v = u.searchParams.get('v');
    if (v) return v.slice(0, 11);
    const m = /\/(shorts|embed|live)\/([\w-]{11})/.exec(u.pathname);
    if (m) return m[2];
  } catch {
    /* není URL */
  }
  return null;
}

export function nahledYoutube(id: string) {
  return `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
}

export async function zvysitVerzi(id: string) {
  await sql()`UPDATE stoly SET verze = verze + 1, upraveno = now() WHERE id = ${id}`;
}

export function parametr(req: Request, nazev: string) {
  return new URL(req.url).searchParams.get(nazev);
}

/** Nezáporné celé číslo z parametru. Chybějící, prázdná, nečíselná, záporná nebo desetinná hodnota = `vychozi`. */
export function nezapornyInt(hodnota: string | null, vychozi: number): number {
  if (hodnota === null || hodnota.trim() === '') return vychozi;
  const n = Number(hodnota);
  return Number.isSafeInteger(n) && n >= 0 ? n : vychozi;
}

/* ================================================================== účty Pánů jeskyně */

export const COOKIE_RELACE = 'dnd_relace';
export const DELKA_RELACE_S = 60 * 24 * 3600;

export interface Ucet {
  id: string;
  email: string;
  jmeno: string;
  overen: boolean;
  spravce: boolean;
  ulozenoBajtu: number;
  limitBajtu: number;
  /** SHA-256 tokenu relace, ze které požadavek přišel */
  relace: string;
}

export function sha256(text: string) {
  return createHash('sha256').update(text).digest('hex');
}

/** Porovnání řetězců v konstantním čase (délka se prozradit smí). */
export function stejne(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function cookie(req: Request, nazev: string): string | null {
  const h = req.headers.get('cookie');
  if (!h) return null;
  for (const cast of h.split(';')) {
    const i = cast.indexOf('=');
    if (i > 0 && cast.slice(0, i).trim() === nazev) return decodeURIComponent(cast.slice(i + 1).trim());
  }
  return null;
}

function hostitel(req: Request) {
  return (req.headers.get('x-forwarded-host') || req.headers.get('host') || new URL(req.url).host).split(',')[0].trim().toLowerCase();
}

/** Na localhostu (vývoj přes http) se cookie posílá bez Secure, jinak by ji prohlížeč neuložil. */
export function jeLocalhost(req: Request) {
  return /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(hostitel(req));
}

export function cookieRelace(req: Request, token: string | null) {
  const secure = jeLocalhost(req) ? '' : '; Secure';
  if (!token) return `${COOKIE_RELACE}=; HttpOnly${secure}; SameSite=Lax; Path=/; Max-Age=0`;
  return `${COOKIE_RELACE}=${token}; HttpOnly${secure}; SameSite=Lax; Path=/; Max-Age=${DELKA_RELACE_S}`;
}

/**
 * Ochrana proti CSRF u požadavků, které něco mění: cookie má SameSite=Lax a navíc
 * hlavička Origin (posílá ji každý prohlížeč u POST/PATCH/DELETE) musí patřit stejnému webu.
 */
export function overitPuvod(req: Request): Response | null {
  const metoda = req.method.toUpperCase();
  if (metoda === 'GET' || metoda === 'HEAD' || metoda === 'OPTIONS') return null;
  if (req.headers.get('sec-fetch-site') === 'cross-site') return chyba('Požadavek z cizího webu byl odmítnut', 403);
  const origin = req.headers.get('origin');
  if (!origin || origin === 'null') return origin === 'null' ? chyba('Požadavek z cizího webu byl odmítnut', 403) : null;
  let host: string;
  try {
    host = new URL(origin).host.toLowerCase();
  } catch { // neparsovatelný Origin = cizí původ
    return chyba('Požadavek z cizího webu byl odmítnut', 403);
  }
  const povolene = new Set([hostitel(req)]);
  if (process.env.APP_URL) {
    try {
      povolene.add(new URL(process.env.APP_URL).host.toLowerCase());
    } catch (err) {
      console.warn('Neplatná APP_URL', err);
      /* neplatná APP_URL */
    }
  }
  return povolene.has(host) ? null : chyba('Požadavek z cizího webu byl odmítnut', 403);
}

/** Přihlášený účet podle cookie relace (nebo null). */
export async function ucetZPozadavku(req: Request): Promise<Ucet | null> {
  const token = cookie(req, COOKIE_RELACE);
  if (!token || !/^[A-Za-z0-9_-]{20,100}$/.test(token)) return null;
  const hash = sha256(token);
  const rows = (await sql()`
    SELECT u.id, u.email, u.jmeno, u.overen, u.spravce, u.ulozeno_bajtu AS "ulozenoBajtu", u.limit_bajtu AS "limitBajtu"
    FROM relace r JOIN ucty u ON u.id = r.ucet_id
    WHERE r.token_hash = ${hash} AND r.vyprsi > now() AND NOT u.blokovan`) as Omit<Ucet, 'relace'>[];
  if (!rows.length) return null;
  const u = rows[0];
  return { ...u, ulozenoBajtu: Number(u.ulozenoBajtu), limitBajtu: Number(u.limitBajtu), relace: hash };
}

/** Správce původních dobrodružství: e-mail ze SPRAVCE_EMAIL; když jdou posílat e-maily, musí být ověřený. */
export function maBytSpravce(u: { email: string; overen: boolean }) {
  const e = (process.env.SPRAVCE_EMAIL || '').trim().toLowerCase();
  if (!e || !stejne(e, u.email.toLowerCase())) return false;
  // Správcem je jen účet s OVĚŘENÝM e-mailem – bez ověření by si správcovskou adresu mohl zaregistrovat kdokoli.
  return u.overen;
}

export function chybaPrihlaseni(prihlasen: boolean) {
  return prihlasen
    ? json({ chyba: 'K tomuto dobrodružství nemáte přístup. Požádejte jeho Pána jeskyně, ať vás přidá jako spoluvypravěče.', prihlaseni: true, jinyUcet: true }, 403)
    : json({ chyba: 'Přihlaste se jako Pán jeskyně tohoto dobrodružství', prihlaseni: true }, 401);
}

export type Pristup =
  | { ok: true; ucet: Ucet | null; vlastnik: string | null; role: 'vlastnik' | 'spoluvypravec' | 'puvodni' }
  | { ok: false; odpoved: Response };

/**
 * Smí požadavek spravovat dobrodružství?
 *  a) dobrodružství má vlastníka → přihlášený účet je vlastník nebo spoluvypravěč (stul_spravci),
 *  b) původní dobrodružství bez vlastníka → staré pravidlo s APP_PIN (overitPin).
 * jenVlastnik = smazání a správa spoluvypravěčů.
 * S nastaveným APP_PIN odpovídá neexistující dobrodružství stejně jako špatný PIN (404 dostane jen ten, kdo PIN zná).
 */
export async function pristupKeStulu(req: Request, stulId: string | null | undefined, opts: { jenVlastnik?: boolean } = {}): Promise<Pristup> {
  const puvod = overitPuvod(req);
  if (puvod) return { ok: false, odpoved: puvod };
  if (!stulId) return { ok: false, odpoved: chyba('Chybí dobrodružství') };
  const rows = (await sql()`SELECT s.vlastnik, coalesce(u.blokovan, false) AS blokovan FROM stoly s LEFT JOIN ucty u ON u.id = s.vlastnik WHERE s.id = ${stulId}`) as { vlastnik: string | null; blokovan: boolean }[];
  if (!rows.length) return { ok: false, odpoved: (await overitPin(req, `stul:${stulId}`)) ?? chyba('Dobrodružství neexistuje', 404) };
  // zablokovaný účet vlastníka: dobrodružství nejde spravovat ani spoluvypravěčům (TV a hráči fungují dál)
  if (rows[0].blokovan) return { ok: false, odpoved: chyba('Účet vlastníka tohoto dobrodružství je zablokovaný', 403) };
  const vlastnik = rows[0].vlastnik;
  if (!vlastnik) {
    const pin = await overitPin(req, `stul:${stulId}`);
    if (pin) return { ok: false, odpoved: pin };
    return { ok: true, ucet: await ucetZPozadavku(req), vlastnik: null, role: 'puvodni' };
  }
  const ucet = await ucetZPozadavku(req);
  if (!ucet) return { ok: false, odpoved: chybaPrihlaseni(false) };
  if (ucet.id === vlastnik) return { ok: true, ucet, vlastnik, role: 'vlastnik' };
  if (!opts.jenVlastnik) {
    const s = (await sql()`SELECT 1 FROM stul_spravci WHERE stul_id = ${stulId} AND ucet_id = ${ucet.id}`) as unknown[];
    if (s.length) return { ok: true, ucet, vlastnik, role: 'spoluvypravec' };
  }
  return { ok: false, odpoved: opts.jenVlastnik ? chyba('Tohle smí jen vlastník dobrodružství', 403) : chybaPrihlaseni(true) };
}

/** Zkratka: null = povoleno, jinak odpověď s chybou. */
export async function overitPristup(req: Request, stulId: string | null | undefined, opts: { jenVlastnik?: boolean } = {}): Promise<Response | null> {
  const p = await pristupKeStulu(req, stulId, opts);
  return p.ok ? null : p.odpoved;
}

/** Přístup k dobrodružství podle id mapy. */
export async function pristupKMape(req: Request, mapaId: number): Promise<Pristup & { stulId?: string }> {
  const r = (await sql()`SELECT stul_id AS "stulId" FROM mapy WHERE id = ${mapaId}`) as { stulId: string }[];
  if (!r.length) {
    const puvod = overitPuvod(req);
    return { ok: false, odpoved: puvod ?? (await overitPin(req, `mapa:${mapaId}`)) ?? chyba('Mapa neexistuje', 404) };
  }
  return { ...(await pristupKeStulu(req, r[0].stulId)), stulId: r[0].stulId };
}

/**
 * Kampaň: s vlastníkem → jen vlastník (čtení i spoluvypravěč některého jejího dobrodružství); bez vlastníka → APP_PIN.
 */
export async function overitPristupKampan(req: Request, kampanId: string, opts: { cteni?: boolean } = {}): Promise<Response | null> {
  const puvod = overitPuvod(req);
  if (puvod) return puvod;
  const rows = (await sql()`SELECT vlastnik FROM kampane WHERE id = ${kampanId}`) as { vlastnik: string | null }[];
  if (!rows[0]?.vlastnik) {
    const pin = await overitPin(req, `kampan:${kampanId}`);
    return pin ?? (rows.length ? null : chyba('Kampaň neexistuje', 404));
  }
  const ucet = await ucetZPozadavku(req);
  if (!ucet) return json({ chyba: 'Přihlaste se jako Pán jeskyně této kampaně', prihlaseni: true }, 401);
  if (ucet.id === rows[0].vlastnik) return null;
  if (opts.cteni) {
    const s = (await sql()`SELECT 1 FROM stul_spravci ss JOIN stoly s ON s.id = ss.stul_id WHERE s.kampan_id = ${kampanId} AND ss.ucet_id = ${ucet.id} LIMIT 1`) as unknown[];
    if (s.length) return null;
  }
  return json({ chyba: 'K této kampani nemáte přístup', prihlaseni: true, jinyUcet: true }, 403);
}

/** Je požadavek oprávněný vidět neveřejná data dobrodružství (řešení hádanek, poznámky…)? Bez vedlejších odpovědí. */
export async function smiVidetVse(req: Request, stulId: string, vlastnik: string | null): Promise<boolean> {
  if (!vlastnik) return !(await overitPin(req, `stul:${stulId}`));
  const ucet = await ucetZPozadavku(req);
  if (!ucet) return false;
  if (ucet.id === vlastnik) return true;
  const s = (await sql()`SELECT 1 FROM stul_spravci WHERE stul_id = ${stulId} AND ucet_id = ${ucet.id}`) as unknown[];
  return s.length > 0;
}

/**
 * Veřejná podoba dobrodružství pro TV a hráče (jen u dobrodružství s vlastníkem bez přihlášení):
 * bez řešení a poznámek hádanek, skrytých nápověd, poznámek NPC, statbloků nepřátel, scénářů, presetů a sad
 * a bez skrytých žetonů, které nepatří hráčům.
 */
export function verejnyStul(s: Stul): Stul {
  return {
    ...s,
    nepratele: [],
    presety: [],
    sadyNepratel: [],
    scenare: [],
    npc: s.npc.map((n) => ({ ...n, poznamky: '', nepritelId: null })),
    zahady: s.zahady.map((z) => ({
      ...z,
      reseni: '',
      poznamky: '',
      napovedy: (z.napovedy ?? []).map((n) => (n.odhalena ? n : { ...n, text: '' })),
    })),
    aktivniMapa: s.aktivniMapa ? verejnaMapa(s.aktivniMapa) : null,
  };
}

export function verejnaMapa<M extends Mapa>(m: M): M {
  return { ...m, tokeny: m.tokeny.filter((t) => !t.skryty || t.hrac) };
}

/* ---------------------------------------------------------------- limity pokusů */

/** Zaznamená pokus; true = limit je překročený (pokus se pak nepočítá). */
export async function prekrocenLimit(klic: string, max: number, oknoSekund: number): Promise<boolean> {
  const db = sql();
  if (!(await zapsatPokus(db, klic, max, oknoSekund))) return true;
  if (Math.random() < 0.02) await db`DELETE FROM pokusy WHERE cas < now() - interval '1 day'`;
  return false;
}

export function ipAdresa(req: Request) {
  return (req.headers.get('x-vercel-forwarded-for') || req.headers.get('x-real-ip') || req.headers.get('x-forwarded-for') || 'neznama').split(',')[0].trim();
}

/* ---------------------------------------------------------------- kvóta úložiště */

/**
 * Zkontroluje kvótu vlastníka dobrodružství a místo rovnou zabere (jedním příkazem, takže souběžná nahrání limit nepřelezou).
 * null = vejde se, nebo jde o původní dobrodružství bez vlastníka, které kvótu nemá. Volá se těsně před ulozitSoubor.
 */
export async function kontrolaKvoty(stulId: string, bajtu: number): Promise<Response | null> {
  if (await rezervovatMisto(sql(), stulId, bajtu)) return null;
  const r = (await sql()`SELECT u.id, u.ulozeno_bajtu AS ulozeno, u.limit_bajtu AS "limit" FROM stoly s JOIN ucty u ON u.id = s.vlastnik WHERE s.id = ${stulId}`) as { id: string; ulozeno: number; limit: number }[];
  if (!r.length) return null;
  const mb = (n: number) => (n < 1048576 ? `${Math.ceil(n / 1024)} kB` : `${Math.round(n / 1048576)} MB`);
  return chyba(`Úložiště účtu je plné (${mb(Number(r[0].ulozeno))} z ${mb(Number(r[0].limit))}). Smažte nepoužívané scény, mapy nebo zvuky.`, 413);
}

/**
 * Zapíše řádek o souboru, pro který už kontrolaKvoty zabrala místo, a teprve potom srovná využití (součet se bere z řádků).
 * Když zápis selže, místo se vrátí. Srovnání i po chybě: kdyby řádek přece jen vznikl, musí se počítat.
 */
export async function zapsatSoubor<T>(stulId: string, bajtu: number, zapis: () => Promise<T>): Promise<T> {
  let vysledek: T;
  try {
    vysledek = await zapis();
  } catch (e) {
    try {
      await uvolnitMisto(sql(), stulId, bajtu);
      await pricistVyuziti(stulId, bajtu);
    } catch (err) {
      console.error('Vrácení zabraného místa selhalo', err);
    }
    throw e;
  }
  await pricistVyuziti(stulId, bajtu);
  return vysledek;
}

/**
 * Po vložení řádku o souboru (viz zapsatSoubor). Bajty už přičetla kontrolaKvoty; tady se počítadlo jen dorovná nahoru podle
 * skutečných souborů, kdyby rezervaci mezitím smazal souběžný přepočet. Dolů se nesahá, mohla by se ztratit rezervace jiného nahrávání.
 */
async function pricistVyuziti(stulId: string, bajtu: number) {
  if (!bajtu) return;
  const r = (await sql()`SELECT vlastnik FROM stoly WHERE id = ${stulId}`) as { vlastnik: string | null }[];
  await prepocitatVyuziti(r[0]?.vlastnik, true);
}

/** Přepočítá využití úložiště účtu ze známých velikostí souborů v jeho dobrodružstvích (jenZvysit = nikdy nesnižovat). */
export async function prepocitatVyuziti(ucetId: string | null | undefined, jenZvysit = false) {
  if (!ucetId) return;
  await sql()`
    UPDATE ucty SET ulozeno_bajtu = greatest(CASE WHEN ${jenZvysit}::boolean THEN ulozeno_bajtu ELSE 0 END, coalesce((
      SELECT sum(v) FROM (
        SELECT velikost AS v FROM sceny WHERE stul_id IN (SELECT id FROM stoly WHERE vlastnik = ${ucetId})
        UNION ALL SELECT velikost FROM zvuky WHERE stul_id IN (SELECT id FROM stoly WHERE vlastnik = ${ucetId})
        UNION ALL SELECT velikost FROM zetony WHERE stul_id IN (SELECT id FROM stoly WHERE vlastnik = ${ucetId})
        UNION ALL SELECT velikost FROM handouty WHERE stul_id IN (SELECT id FROM stoly WHERE vlastnik = ${ucetId})
        UNION ALL SELECT coalesce((podklad->>'velikost')::bigint, 0) FROM mapy WHERE stul_id IN (SELECT id FROM stoly WHERE vlastnik = ${ucetId})
      ) x), 0))
    WHERE id = ${ucetId}`;
}

export async function prepocitatVyuzitiStolu(stulId: string) {
  const r = (await sql()`SELECT vlastnik FROM stoly WHERE id = ${stulId}`) as { vlastnik: string | null }[];
  await prepocitatVyuziti(r[0]?.vlastnik);
}

/* ---------------------------------------------------------------- smazání celého dobrodružství */

export async function smazatDobrodruzstvi(id: string) {
  const db = sql();
  // Družina kampaně nesmí zmizet se smazaným dobrodružstvím: když je tu a kampaň má jiné dobrodružství, přesune se tam.
  const k = (await db`
    SELECT k.id, (SELECT o.id FROM stoly o WHERE o.kampan_id = k.id AND o.id <> ${id} ORDER BY o.upraveno DESC LIMIT 1) AS jiny
    FROM kampane k WHERE k.aktivni_stul = ${id}`) as { id: string; jiny: string | null }[];
  for (const kampan of k) {
    if (!kampan.jiny) continue;
    await db`UPDATE ucastnici SET stul_id = ${kampan.jiny} WHERE kampan_id = ${kampan.id} AND stul_id = ${id}`;
    await db`UPDATE kampane SET aktivni_stul = ${kampan.jiny}, upraveno = now() WHERE id = ${kampan.id}`;
    await db`UPDATE stoly SET verze = verze + 1, upraveno = now() WHERE id = ${kampan.jiny}`;
  }
  const klice = (await db`
    SELECT klic FROM sceny WHERE stul_id = ${id} AND klic <> '' UNION ALL SELECT video_klic FROM sceny WHERE stul_id = ${id} AND video_klic IS NOT NULL UNION ALL SELECT klic FROM zvuky WHERE stul_id = ${id}
    UNION ALL SELECT podklad->>'klic' FROM mapy WHERE stul_id = ${id} AND podklad ? 'klic'`) as { klic: string }[];
  const zetony = (await db`SELECT klic, url FROM zetony WHERE stul_id = ${id} AND klic IS NOT NULL`) as { klic: string; url: string }[];
  const vlastnik = (await db`SELECT vlastnik FROM stoly WHERE id = ${id}`) as { vlastnik: string | null }[];
  // soubory záloh (řádky v tabulce zalohy smaže ON DELETE CASCADE)
  const zalohy = (await db`SELECT klic FROM zalohy WHERE stul_id = ${id}`.catch((err) => { console.error('Načtení záloh ke smazání selhalo, soubory mohou v úložišti zůstat', err); return []; })) as { klic: string }[];
  await db`DELETE FROM stoly WHERE id = ${id}`;
  // Obrázky žetonů, portrétů a NPC můžou díky kampani používat i jiná dobrodružství (družina, převzaté NPC/nepřátelé) – ty se nemažou.
  const urls = zetony.map((z) => z.url);
  const pouzite = new Set(
    urls.length
      ? ((await db`
          SELECT u FROM unnest(${urls}::text[]) AS u
          WHERE EXISTS (SELECT 1 FROM ucastnici WHERE portret = u OR zeton = u)
             OR EXISTS (SELECT 1 FROM npc WHERE obrazek = u)
             OR EXISTS (SELECT 1 FROM nepratele WHERE obrazek = u)`) as { u: string }[]).map((r) => r.u)
      : [],
  );
  const smazat = [...klice.map((x) => x.klic), ...zetony.filter((z) => !pouzite.has(z.url)).map((z) => z.klic), ...zalohy.map((x) => x.klic)];
  await Promise.all(smazat.map((x) => smazatSoubor(x)));
  await prepocitatVyuziti(vlastnik[0]?.vlastnik);
}
