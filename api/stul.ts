import { chyba, json, nacistStul, nahledYoutube, overitPin, parametr, smazatSoubor, sql, youtubeId, zvysitVerzi } from './_lib.js';
import type { Stav } from '../src/types.js';

const POVOLENE_UDALOSTI = new Set(['blesk', 'otres', 'zasah', 'vybuch', 'kouzlo', 'leceni', 'zvuk', 'hudba']);
const KLICE_STAVU = new Set<keyof Stav>([
  'rezim', 'mapa', 'scena', 'prizpusobeni', 'kenBurns', 'prezentace', 'atmosfera', 'intenzita', 'tma', 'nadech', 'text', 'hudba',
  'hlasitostEfektu', 'info',
]);

/** Celý stůl: stav, scény a zvuky. Čte ho i televize, proto bez PINu. */
export async function GET(req: Request) {
  const id = parametr(req, 'id');
  if (!id) return chyba('Chybí id');
  const stul = await nacistStul(id);
  if (!stul) return chyba('Stůl neexistuje', 404);
  return json(stul);
}

/**
 * Změna stavu. Posílají se celé klíče nejvyšší úrovně (např. celý objekt `text`),
 * databáze je jen přepíše (jsonb ||), takže se dvě zařízení nepřepisují navzájem.
 * Klíč `info` smí zapisovat i televize (aktuální skladba) bez PINu.
 */
export async function PATCH(req: Request) {
  const id = parametr(req, 'id');
  if (!id) return chyba('Chybí id');
  const zmena = (await req.json().catch(() => null)) as Partial<Stav> | null;
  if (!zmena || typeof zmena !== 'object') return chyba('Neplatná data');
  const klice = Object.keys(zmena) as (keyof Stav)[];
  if (!klice.length || klice.some((k) => !KLICE_STAVU.has(k))) return chyba('Neznámý klíč stavu');
  const jenInfo = klice.length === 1 && klice[0] === 'info';
  if (!jenInfo) {
    const zamitnuto = overitPin(req);
    if (zamitnuto) return zamitnuto;
  }
  const rows = (await sql()`
    UPDATE stoly SET stav = stav || ${JSON.stringify(zmena)}::jsonb, verze = verze + 1, upraveno = now()
    WHERE id = ${id} RETURNING verze`) as { verze: number }[];
  if (!rows.length) return chyba('Stůl neexistuje', 404);
  return json({ verze: rows[0].verze });
}

/** Jednorázová událost (blesk, zvuk, další skladba…), nebo přejmenování stolu / scény. */
export async function POST(req: Request) {
  const zamitnuto = overitPin(req);
  if (zamitnuto) return zamitnuto;
  const id = parametr(req, 'id');
  if (!id) return chyba('Chybí id');
  const akce = parametr(req, 'akce') || 'udalost';
  const telo = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const db = sql();

  if (akce === 'udalost') {
    const typ = String(telo.typ || '');
    if (!POVOLENE_UDALOSTI.has(typ)) return chyba('Neznámá událost');
    const { typ: _t, ...data } = telo;
    const rows = (await db`
      INSERT INTO udalosti (stul_id, typ, data) VALUES (${id}, ${typ}, ${JSON.stringify(data)}::jsonb) RETURNING id`) as { id: number }[];
    if (Math.random() < 0.05) await db`DELETE FROM udalosti WHERE vytvoreno < now() - interval '1 day'`;
    return json({ id: Number(rows[0].id) });
  }

  if (akce === 'video') {
    const yt = youtubeId(String(telo.url || ''));
    if (!yt) return chyba('Nerozpoznaný odkaz na YouTube');
    const nazev = String(telo.nazev || '').trim().slice(0, 200) || 'Animovaná scéna';
    const rows = (await db`
      INSERT INTO sceny (stul_id, klic, url, nazev, poradi, typ, youtube_id, sirka, vyska)
      VALUES (${id}, '', ${nahledYoutube(yt)}, ${nazev}, (SELECT coalesce(max(poradi), -1) + 1 FROM sceny WHERE stul_id = ${id}),
        'youtube', ${yt}, 1920, 1080)
      RETURNING id`) as { id: number }[];
    await zvysitVerzi(id);
    return json({ id: Number(rows[0].id) });
  }

  if (akce === 'prejmenovat') {
    const nazev = String(telo.nazev || '').trim().slice(0, 120);
    if (!nazev) return chyba('Prázdný název');
    await db`UPDATE stoly SET nazev = ${nazev}, verze = verze + 1 WHERE id = ${id}`;
    return json({ ok: true });
  }

  if (akce === 'scena') {
    const scenaId = Number(telo.scenaId);
    const nazev = String(telo.nazev ?? '').trim().slice(0, 200);
    await db`UPDATE sceny SET nazev = ${nazev} WHERE id = ${scenaId} AND stul_id = ${id}`;
    await zvysitVerzi(id);
    return json({ ok: true });
  }

  if (akce === 'poradi') {
    const poradi = Array.isArray(telo.poradi) ? (telo.poradi as unknown[]).map(Number) : [];
    for (let i = 0; i < poradi.length; i++) {
      await db`UPDATE sceny SET poradi = ${i} WHERE id = ${poradi[i]} AND stul_id = ${id}`;
    }
    await zvysitVerzi(id);
    return json({ ok: true });
  }

  return chyba('Neznámá akce');
}

/** Smazání scény (?scena=), zvuku (?zvuk=) nebo žetonu z palety (?zeton=). */
export async function DELETE(req: Request) {
  const zamitnuto = overitPin(req);
  if (zamitnuto) return zamitnuto;
  const id = parametr(req, 'id');
  const scena = parametr(req, 'scena');
  const zvuk = parametr(req, 'zvuk');
  const zeton = parametr(req, 'zeton');
  if (!id || (!scena && !zvuk && !zeton)) return chyba('Chybí parametry');
  const db = sql();
  const rows = (scena
    ? await db`DELETE FROM sceny WHERE id = ${Number(scena)} AND stul_id = ${id} RETURNING klic`
    : zvuk
      ? await db`DELETE FROM zvuky WHERE id = ${Number(zvuk)} AND stul_id = ${id} RETURNING klic`
      : await db`DELETE FROM zetony WHERE id = ${Number(zeton)} AND stul_id = ${id} RETURNING klic`) as { klic: string | null }[];
  if (rows[0]?.klic) await smazatSoubor(rows[0].klic);
  await zvysitVerzi(id);
  return json({ ok: true });
}
