import { neon } from '@neondatabase/serverless';
import { AwsClient } from 'aws4fetch';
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

export async function ulozitSoubor(klic: string, data: ArrayBuffer, typ: string) {
  const res = await s3().fetch(verejnaUrl(klic), {
    method: 'PUT',
    body: data,
    headers: { 'content-type': typ, 'cache-control': 'public, max-age=31536000, immutable' },
  });
  if (!res.ok) throw new Error(`Uložení souboru selhalo (${res.status}): ${await res.text()}`);
}

export async function smazatSoubor(klic: string) {
  try {
    await s3().fetch(verejnaUrl(klic), { method: 'DELETE' });
  } catch {
    /* soubor navíc v úložišti nevadí */
  }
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

/** Volitelný PIN: když je APP_PIN nastavený, změny a seznam stolů ho chtějí v hlavičce x-pin. */
export function overitPin(req: Request): Response | null {
  const pin = process.env.APP_PIN;
  if (!pin) return null;
  if (req.headers.get('x-pin') === pin) return null;
  return chyba('Je potřeba PIN', 401);
}

export function nahodneId(delka = 10) {
  const abeceda = 'abcdefghijkmnpqrstuvwxyz23456789';
  const bajty = crypto.getRandomValues(new Uint8Array(delka));
  return Array.from(bajty, (b) => abeceda[b % abeceda.length]).join('');
}

export async function nacistStul(id: string): Promise<Stul | null> {
  const db = sql();
  const rows = (await db`
    SELECT s.id, s.nazev, s.verze, s.stav, k.id AS "kampanId", k.nazev AS "kampanNazev", k.aktivni_stul AS "kampanAktivni"
    FROM stoly s LEFT JOIN kampane k ON k.id = s.kampan_id WHERE s.id = ${id}`) as {
    id: string;
    nazev: string;
    verze: number;
    stav: unknown;
    kampanId: string | null;
    kampanNazev: string | null;
    kampanAktivni: string | null;
  }[];
  if (!rows.length) return null;
  const r = rows[0];
  const stav = sloucitStav(r.stav as never);
  const aktivniId = stav.rezim === 'mapa' && stav.mapa ? stav.mapa : null;
  const [sceny, zvuky, mapy, zetony, aktivni, nepratele, presety, handouty, npc, cutsceny, zahady, sady, hraci, scenare] = await Promise.all([
    db`SELECT id, typ, youtube_id AS "youtubeId", url, nazev, poradi, sirka, vyska FROM sceny WHERE stul_id = ${id} ORDER BY poradi, id`,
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
  };
}

/** Zápis do deníku sezení (nevadí, když selže). */
export async function zapsatDenik(stulId: string, typ: string, text: string, data: Record<string, unknown> = {}) {
  try {
    await sql()`INSERT INTO denik (stul_id, typ, text, data) VALUES (${stulId}, ${typ}, ${text.slice(0, 2000)}, ${JSON.stringify(data)}::jsonb)`;
  } catch {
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

/** Stáhne soubor z internetu (knihovna, import z URL) – max. 25 MB. */
export async function stahnout(url: string): Promise<{ data: ArrayBuffer; typ: string }> {
  if (!/^https:\/\//i.test(url)) throw new Error('Podporované jsou jen https odkazy');
  const res = await fetch(url, { headers: { 'user-agent': 'dnd-scene/1.0 (soukromá aplikace pro hraní D&D)' }, redirect: 'follow' });
  if (!res.ok) throw new Error(`Stažení selhalo (${res.status})`);
  const typ = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  const delka = Number(res.headers.get('content-length') || 0);
  if (delka > 25_000_000) throw new Error('Soubor je moc velký (max. 25 MB)');
  const data = await res.arrayBuffer();
  if (data.byteLength > 25_000_000) throw new Error('Soubor je moc velký (max. 25 MB)');
  return { data, typ: typ || odhadnoutTyp(url) };
}

export function odhadnoutTyp(url: string): string {
  const p = url.split('?')[0].toLowerCase();
  if (p.endsWith('.png')) return 'image/png';
  if (p.endsWith('.webp')) return 'image/webp';
  if (p.endsWith('.svg')) return 'image/svg+xml';
  if (p.endsWith('.gif')) return 'image/gif';
  return 'image/jpeg';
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
