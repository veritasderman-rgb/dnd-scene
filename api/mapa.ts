import { chyba, json, nacistMapu, nahledYoutube, overitPin, parametr, smazatSoubor, sql, youtubeId, zvysitVerzi } from './_lib.js';
import type { Mapa } from '../src/types.js';
import { vychoziMrizka } from '../src/types.js';

/** GET /api/mapa?id=MAPA — celá mapa (mřížka, mlha, žetony). Čte i televize, proto bez PINu. */
export async function GET(req: Request) {
  const id = Number(parametr(req, 'id'));
  if (!id) return chyba('Chybí id');
  const mapa = await nacistMapu(id);
  if (!mapa) return chyba('Mapa neexistuje', 404);
  return json(mapa);
}

/**
 * POST /api/mapa?stul=STUL&akce=youtube  { url, nazev } — mapa s animovaným podkladem z YouTube.
 * (Mapy z obrázku vznikají přes /api/upload?druh=mapa, z knihovny přes /api/knihovna.)
 * POST /api/mapa?id=MAPA&akce=kopie — duplikát mapy (stejný podklad, žetony i mlha).
 */
export async function POST(req: Request) {
  const zamitnuto = overitPin(req);
  if (zamitnuto) return zamitnuto;
  const akce = parametr(req, 'akce');
  const db = sql();

  if (akce === 'youtube') {
    const stul = parametr(req, 'stul');
    if (!stul) return chyba('Chybí stul');
    const telo = (await req.json().catch(() => ({}))) as { url?: string; nazev?: string };
    const yt = youtubeId(String(telo.url || ''));
    if (!yt) return chyba('Nerozpoznaný odkaz na YouTube');
    const podklad = { typ: 'youtube', url: nahledYoutube(yt), youtubeId: yt, sirka: 1920, vyska: 1080 };
    const mrizka = { ...vychoziMrizka, zapnuta: false, velikost: 80 };
    const rows = (await db`
      INSERT INTO mapy (stul_id, nazev, podklad, mrizka)
      VALUES (${stul}, ${String(telo.nazev || 'Animovaná mapa').slice(0, 200)}, ${JSON.stringify(podklad)}::jsonb, ${JSON.stringify(mrizka)}::jsonb)
      RETURNING id`) as { id: number }[];
    await zvysitVerzi(stul);
    return json(await nacistMapu(Number(rows[0].id)));
  }

  if (akce === 'kopie') {
    const id = Number(parametr(req, 'id'));
    const rows = (await db`
      INSERT INTO mapy (stul_id, nazev, podklad, mrizka, mlha, tokeny, pohled, steny, dynamika)
      SELECT stul_id, nazev || ' (kopie)', podklad, mrizka, mlha, tokeny, pohled, steny, dynamika FROM mapy WHERE id = ${id}
      RETURNING id, stul_id AS "stulId"`) as { id: number; stulId: string }[];
    if (!rows.length) return chyba('Mapa neexistuje', 404);
    await zvysitVerzi(rows[0].stulId);
    return json(await nacistMapu(Number(rows[0].id)));
  }

  return chyba('Neznámá akce');
}

/**
 * PATCH /api/mapa?id=MAPA  { nazev?, mrizka?, mlha?, tokeny?, pohled?, steny?, dynamika? }
 * Každý poslaný klíč se přepíše celý. Zvýší verzi mapy i dobrodružství (televize si mapu načte znovu).
 */
export async function PATCH(req: Request) {
  const zamitnuto = overitPin(req);
  if (zamitnuto) return zamitnuto;
  const id = Number(parametr(req, 'id'));
  if (!id) return chyba('Chybí id');
  const z = (await req.json().catch(() => null)) as Partial<Mapa> | null;
  if (!z || typeof z !== 'object') return chyba('Neplatná data');
  const db = sql();
  const j = (v: unknown) => (v === undefined ? null : JSON.stringify(v));
  const rows = (await db`
    UPDATE mapy SET
      nazev = coalesce(${z.nazev ?? null}, nazev),
      mrizka = coalesce(${j(z.mrizka)}::jsonb, mrizka),
      mlha = coalesce(${j(z.mlha)}::jsonb, mlha),
      tokeny = coalesce(${j(z.tokeny)}::jsonb, tokeny),
      steny = coalesce(${j(z.steny)}::jsonb, steny),
      dynamika = coalesce(${j(z.dynamika)}::jsonb, dynamika),
      pohled = CASE WHEN ${'pohled' in z} THEN ${j(z.pohled)}::jsonb ELSE pohled END,
      verze = verze + 1, upraveno = now()
    WHERE id = ${id}
    RETURNING verze, stul_id AS "stulId"`) as { verze: number; stulId: string }[];
  if (!rows.length) return chyba('Mapa neexistuje', 404);
  await zvysitVerzi(rows[0].stulId);
  return json({ verze: rows[0].verze });
}

/** DELETE /api/mapa?id=MAPA */
export async function DELETE(req: Request) {
  const zamitnuto = overitPin(req);
  if (zamitnuto) return zamitnuto;
  const id = Number(parametr(req, 'id'));
  if (!id) return chyba('Chybí id');
  const db = sql();
  const rows = (await db`DELETE FROM mapy WHERE id = ${id} RETURNING stul_id AS "stulId", podklad`) as {
    stulId: string;
    podklad: { klic?: string };
  }[];
  if (!rows.length) return chyba('Mapa neexistuje', 404);
  if (rows[0].podklad?.klic) await smazatSoubor(rows[0].podklad.klic);
  await db`UPDATE stoly SET stav = stav || '{"mapa": null, "rezim": "scena"}'::jsonb WHERE id = ${rows[0].stulId} AND (stav->>'mapa')::bigint = ${id}`;
  await zvysitVerzi(rows[0].stulId);
  return json({ ok: true });
}
