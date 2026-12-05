import { chyba, json, nahodneId, overitPin, sql, smazatSoubor } from './_lib.js';
import { vychoziStav } from '../src/types.js';

export async function GET(req: Request) {
  const zamitnuto = overitPin(req);
  if (zamitnuto) return zamitnuto;
  const rows = await sql()`
    SELECT s.id, s.nazev, s.vytvoreno, s.upraveno, s.kampan_id AS "kampanId",
      (SELECT count(*)::int FROM sceny c WHERE c.stul_id = s.id) AS "pocetScen",
      (SELECT count(*)::int FROM ucastnici u WHERE u.stul_id = s.id) AS "pocetHracu"
    FROM stoly s ORDER BY s.upraveno DESC`;
  return json(rows);
}

/** POST /api/stoly { nazev, kampanId? } — nové dobrodružství (volitelně rovnou v kampani). */
export async function POST(req: Request) {
  const zamitnuto = overitPin(req);
  if (zamitnuto) return zamitnuto;
  const telo = (await req.json().catch(() => ({}))) as { nazev?: string; kampanId?: string };
  const nazev = (telo.nazev || '').trim().slice(0, 120) || 'Nové dobrodružství';
  const id = nahodneId();
  const db = sql();
  let kampanId: string | null = null;
  if (telo.kampanId) {
    const k = (await db`SELECT id FROM kampane WHERE id = ${String(telo.kampanId)}`) as { id: string }[];
    kampanId = k[0]?.id ?? null;
  }
  await db`INSERT INTO stoly (id, nazev, stav, kampan_id) VALUES (${id}, ${nazev}, ${JSON.stringify(vychoziStav)}::jsonb, ${kampanId})`;
  if (kampanId) {
    // první dobrodružství kampaně se stane místem, kde je družina
    await db`UPDATE kampane SET aktivni_stul = coalesce(aktivni_stul, ${id}), upraveno = now() WHERE id = ${kampanId}`;
  }
  return json({ id, nazev });
}

export async function DELETE(req: Request) {
  const zamitnuto = overitPin(req);
  if (zamitnuto) return zamitnuto;
  const id = new URL(req.url).searchParams.get('id');
  if (!id) return chyba('Chybí id');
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
    SELECT klic FROM sceny WHERE stul_id = ${id} AND klic <> '' UNION ALL SELECT klic FROM zvuky WHERE stul_id = ${id}
    UNION ALL SELECT podklad->>'klic' FROM mapy WHERE stul_id = ${id} AND podklad ? 'klic'`) as { klic: string }[];
  const zetony = (await db`SELECT klic, url FROM zetony WHERE stul_id = ${id} AND klic IS NOT NULL`) as { klic: string; url: string }[];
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
  const smazat = [...klice.map((k) => k.klic), ...zetony.filter((z) => !pouzite.has(z.url)).map((z) => z.klic)];
  await Promise.all(smazat.map((k) => smazatSoubor(k)));
  return json({ ok: true });
}
