import { chyba, json, nacistMapu, nahledYoutube, overitPin, parametr, smazatSoubor, sql, youtubeId, zapsatDenik, zvysitVerzi } from './_lib.js';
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
  const akce = parametr(req, 'akce');
  const db = sql();

  /**
   * POST /api/mapa?id=MAPA&akce=pohybHrace  { tokenId, x, y, k } — hráč z mobilu posouvá SVŮJ žeton (bez PINu).
   * k = tajný klíč z osobního odkazu hráče. Povoleno jen když PJ zapnul pohled hráčů s pohybem žetonů a token.hrac === id hráče.
   */
  if (akce === 'pohybHrace') {
    const id = Number(parametr(req, 'id'));
    const t = (await req.json().catch(() => ({}))) as { tokenId?: string; x?: number; y?: number; k?: string };
    const mapa = await nacistMapu(id);
    if (!mapa) return chyba('Mapa neexistuje', 404);
    const st = (await db`SELECT stav->'hraci' AS hraci FROM stoly WHERE id = ${mapa.stulId}`) as { hraci: { zapnuto?: boolean; pohybZetonu?: boolean } | null }[];
    if (!st[0]?.hraci?.zapnuto || !st[0].hraci.pohybZetonu) return chyba('Pohyb žetonů hráči není povolený', 403);
    const hrac = (await db`SELECT id FROM ucastnici WHERE klic = ${String(t.k || '')} AND stul_id = ${mapa.stulId}`) as { id: number }[];
    if (!hrac.length) return chyba('Neplatný odkaz hráče', 403);
    const token = mapa.tokeny.find((k) => k.id === t.tokenId);
    if (!token || String(token.hrac ?? '') !== String(hrac[0].id)) return chyba('Tohle není tvůj žeton', 403);
    const x = Number(t.x), y = Number(t.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return chyba('Neplatná pozice');
    const nove = mapa.tokeny.map((k) => (k.id === token.id ? { ...k, x: Math.max(0, Math.min(mapa.podklad.sirka, x)), y: Math.max(0, Math.min(mapa.podklad.vyska, y)) } : k));
    await db`UPDATE mapy SET tokeny = ${JSON.stringify(nove)}::jsonb, verze = verze + 1, upraveno = now() WHERE id = ${id}`;
    await zvysitVerzi(mapa.stulId);
    return json({ ok: true });
  }

  /**
   * POST /api/mapa?id=MAPA&akce=hpHrace  { tokenId, zmena, k } — hráč si upraví HP SVÉ postavy (zásah −, léčení +), bez PINu.
   * Povoleno jen když PJ zapnul pohled hráčů a hraci.vlastniHp.
   */
  if (akce === 'hpHrace') {
    const id = Number(parametr(req, 'id'));
    const t = (await req.json().catch(() => ({}))) as { tokenId?: string; zmena?: number; k?: string };
    const mapa = await nacistMapu(id);
    if (!mapa) return chyba('Mapa neexistuje', 404);
    const st = (await db`SELECT stav->'hraci' AS hraci FROM stoly WHERE id = ${mapa.stulId}`) as { hraci: { zapnuto?: boolean; vlastniHp?: boolean } | null }[];
    if (!st[0]?.hraci?.zapnuto || !st[0].hraci.vlastniHp) return chyba('Úprava HP hráči není povolená', 403);
    const hrac = (await db`SELECT id, postava, jmeno FROM ucastnici WHERE klic = ${String(t.k || '')} AND stul_id = ${mapa.stulId}`) as { id: number; postava: string; jmeno: string }[];
    if (!hrac.length) return chyba('Neplatný odkaz hráče', 403);
    const token = mapa.tokeny.find((k) => k.id === t.tokenId);
    if (!token || String(token.hrac ?? '') !== String(hrac[0].id)) return chyba('Tohle není tvůj žeton', 403);
    const zmena = Math.round(Number(t.zmena) || 0);
    if (!zmena || Math.abs(zmena) > 999) return chyba('Neplatná změna');
    const puvodni = token.hp ?? token.hpMax ?? 0;
    const nove = Math.max(0, token.hpMax != null ? Math.min(token.hpMax, puvodni + zmena) : puvodni + zmena);
    const stavy = new Set(token.stavy ?? []);
    if (nove <= 0) stavy.add('bezvedomi'); else stavy.delete('bezvedomi');
    const tokeny = mapa.tokeny.map((k) => (k.id === token.id ? { ...k, hp: nove, stavy: [...stavy] } : k));
    await db`UPDATE mapy SET tokeny = ${JSON.stringify(tokeny)}::jsonb, verze = verze + 1, upraveno = now() WHERE id = ${id}`;
    await zvysitVerzi(mapa.stulId);
    await zapsatDenik(mapa.stulId, 'hp', `${hrac[0].postava || hrac[0].jmeno}: ${zmena < 0 ? '−' + Math.abs(zmena) : '+' + zmena} HP → ${nove}${token.hpMax != null ? '/' + token.hpMax : ''} (zadal hráč)`);
    return json({ hp: nove });
  }

  const zamitnuto = overitPin(req);
  if (zamitnuto) return zamitnuto;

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
      INSERT INTO mapy (stul_id, nazev, podklad, mrizka, mlha, tokeny, pohled, steny, dynamika, doplnky)
      SELECT stul_id, nazev || ' (kopie)', podklad - 'klic', mrizka, mlha, tokeny, pohled, steny, dynamika, doplnky FROM mapy WHERE id = ${id}
      RETURNING id, stul_id AS "stulId"`) as { id: number; stulId: string }[];
    if (!rows.length) return chyba('Mapa neexistuje', 404);
    await zvysitVerzi(rows[0].stulId);
    return json(await nacistMapu(Number(rows[0].id)));
  }

  return chyba('Neznámá akce');
}

/**
 * PATCH /api/mapa?id=MAPA  { nazev?, mrizka?, mlha?, tokeny?, pohled?, steny?, dynamika?, doplnky? }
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
      doplnky = coalesce(${j(z.doplnky)}::jsonb, doplnky),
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
