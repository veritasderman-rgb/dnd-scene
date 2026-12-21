import { chyba, json, overitPristup, parametr, sql, zvysitVerzi } from './_lib.js';
import type { Bestie, BestiePrehled, Nepritel } from '../src/types.js';

/**
 * GET /api/bestiar?q=&typ=&crOd=&crDo=&prostredi=sever|podtemno  — seznam nestvůr (SRD 5.2 CC BY 4.0, SRD 5.1, OGL knihy; zdroj a licence u každé)
 * GET /api/bestiar?klic=srd-2024_goblin  — jedna nestvůra s celým statblokem
 */
export async function GET(req: Request) {
  const klic = parametr(req, 'klic');
  const db = sql();
  /* ---------- kouzla SRD 5.2: ?kouzla&q=&uroven=  nebo ?kouzlo=KLIC */
  const kouzlo = parametr(req, 'kouzlo');
  if (kouzlo) {
    const rows = (await db`SELECT id, klic, nazev, nazev_cz AS "nazevCz", uroven, skola, data, zdroj, licence FROM kouzla WHERE klic = ${kouzlo}`) as { id: number }[];
    if (!rows.length) return chyba('Kouzlo neexistuje', 404);
    return json({ ...rows[0], id: Number(rows[0].id) });
  }
  if (parametr(req, 'kouzla') !== null) {
    const q = (parametr(req, 'q') || '').trim();
    const vzor = `%${q}%`;
    const uroven = parametr(req, 'uroven');
    const klice = parametr(req, 'klice');
    const seznam = klice ? klice.split(',').slice(0, 200) : null;
    const rows = (await db`
      SELECT id, klic, nazev, nazev_cz AS "nazevCz", uroven, skola FROM kouzla
      WHERE (${q} = '' OR nazev ILIKE ${vzor} OR coalesce(nazev_cz, '') ILIKE ${vzor})
        AND (${uroven}::int IS NULL OR uroven = ${uroven}::int)
        AND (${seznam}::text[] IS NULL OR klic = ANY(${seznam}::text[]))
      ORDER BY uroven, coalesce(nazev_cz, nazev) LIMIT 400`) as { id: number }[];
    return json(rows.map((r) => ({ ...r, id: Number(r.id) })));
  }
  if (klic) {
    const rows = (await db`
      SELECT id, klic, nazev, nazev_cz AS "nazevCz", typ, velikost, cr, ac, hp, hp_vzorec AS "hpVzorec", staty, zdroj, licence, prostredi, zdroj_klic AS "zdrojKlic"
      FROM bestiar WHERE klic = ${klic}`) as Bestie[];
    if (!rows.length) return chyba('Nestvůra neexistuje', 404);
    return json({ ...rows[0], id: Number(rows[0].id) });
  }
  const q = (parametr(req, 'q') || '').trim();
  const vzor = `%${q}%`;
  const typ = parametr(req, 'typ');
  const crOd = parametr(req, 'crOd');
  const crDo = parametr(req, 'crDo');
  const prostredi = ['sever', 'podtemno'].includes(String(parametr(req, 'prostredi'))) ? parametr(req, 'prostredi') : null;
  const rows = (await db`
    SELECT id, klic, nazev, nazev_cz AS "nazevCz", typ, velikost, cr, ac, hp, prostredi, zdroj, licence, zdroj_klic AS "zdrojKlic" FROM bestiar
    WHERE (${prostredi}::text IS NULL OR ${prostredi}::text = ANY(prostredi))
      AND (${q} = '' OR nazev ILIKE ${vzor} OR coalesce(nazev_cz, '') ILIKE ${vzor})
      AND (${typ}::text IS NULL OR typ = ${typ})
      AND (${crOd}::real IS NULL OR cr >= ${crOd}::real)
      AND (${crDo}::real IS NULL OR cr <= ${crDo}::real)
    ORDER BY coalesce(nazev_cz, nazev) LIMIT 1000`) as BestiePrehled[];
  return json(rows.map((r) => ({ ...r, id: Number(r.id) })));
}

/**
 * POST /api/bestiar?stul=STUL  { id?, nazev, zaklad, uprava, staty, obrazek, kategorie, poznamky }
 *   Uloží nepřítele dobrodružství (bez id = nový, s id = úprava). Statblok (staty) počítá klient (src/bestiar.ts).
 */
export async function POST(req: Request) {
  const stul = parametr(req, 'stul');
  const zamitnuto = await overitPristup(req, stul);
  if (zamitnuto) return zamitnuto;
  if (!stul) return chyba('Chybí stul');
  const n = (await req.json().catch(() => /* neplatné tělo odmítne validace níže */ null)) as (Partial<Nepritel> & { id?: number }) | null;
  if (!n || !n.staty || typeof n.staty !== 'object') return chyba('Chybí statblok');
  const nazev = String(n.nazev || n.staty.nazev || 'Nepřítel').trim().slice(0, 120);
  const uprava = ['zaklad', 'slabsi', 'silnejsi', 'vlastni'].includes(String(n.uprava)) ? n.uprava! : 'vlastni';
  const kategorie = ['hrac', 'nepritel', 'npc', 'objekt'].includes(String(n.kategorie)) ? n.kategorie! : 'nepritel';
  const db = sql();
  const rows = (n.id
    ? await db`
        UPDATE nepratele SET nazev = ${nazev}, zaklad = ${n.zaklad ?? null}, uprava = ${uprava}, staty = ${JSON.stringify(n.staty)}::jsonb,
          obrazek = ${n.obrazek ?? null}, kategorie = ${kategorie}, poznamky = ${String(n.poznamky ?? '')}
        WHERE id = ${n.id} AND stul_id = ${stul} RETURNING id`
    : await db`
        INSERT INTO nepratele (stul_id, nazev, zaklad, uprava, staty, obrazek, kategorie, poznamky)
        VALUES (${stul}, ${nazev}, ${n.zaklad ?? null}, ${uprava}, ${JSON.stringify(n.staty)}::jsonb, ${n.obrazek ?? null}, ${kategorie}, ${String(n.poznamky ?? '')})
        RETURNING id`) as { id: number }[];
  if (!rows.length) return chyba('Nepřítel neexistuje', 404);
  await zvysitVerzi(stul);
  return json({ id: Number(rows[0].id) });
}

/** DELETE /api/bestiar?stul=STUL&nepritel=ID */
export async function DELETE(req: Request) {
  const stul = parametr(req, 'stul');
  const zamitnuto = await overitPristup(req, stul);
  if (zamitnuto) return zamitnuto;
  const id = Number(parametr(req, 'nepritel'));
  if (!stul || !id) return chyba('Chybí parametry');
  await sql()`DELETE FROM nepratele WHERE id = ${id} AND stul_id = ${stul}`;
  await zvysitVerzi(stul);
  return json({ ok: true });
}
