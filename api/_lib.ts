import { neon } from '@neondatabase/serverless';
import { AwsClient } from 'aws4fetch';
import type { Scena, Stul, Zvuk } from '../src/types.js';
import { sloucitStav } from '../src/types.js';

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
  const rows = (await db`SELECT id, nazev, verze, stav FROM stoly WHERE id = ${id}`) as {
    id: string;
    nazev: string;
    verze: number;
    stav: unknown;
  }[];
  if (!rows.length) return null;
  const [sceny, zvuky] = await Promise.all([
    db`SELECT id, url, nazev, poradi, sirka, vyska FROM sceny WHERE stul_id = ${id} ORDER BY poradi, id`,
    db`SELECT id, url, nazev FROM zvuky WHERE stul_id = ${id} ORDER BY id`,
  ]);
  const r = rows[0];
  return {
    id: r.id,
    nazev: r.nazev,
    verze: r.verze,
    stav: sloucitStav(r.stav as never),
    sceny: (sceny as Scena[]).map((s) => ({ ...s, id: Number(s.id) })),
    zvuky: (zvuky as Zvuk[]).map((z) => ({ ...z, id: Number(z.id) })),
  };
}

export async function zvysitVerzi(id: string) {
  await sql()`UPDATE stoly SET verze = verze + 1, upraveno = now() WHERE id = ${id}`;
}

export function parametr(req: Request, nazev: string) {
  return new URL(req.url).searchParams.get(nazev);
}
