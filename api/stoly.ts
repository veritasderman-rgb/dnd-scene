import { chyba, json, nahodneId, overitPin, sql, smazatSoubor } from './_lib.js';
import { vychoziStav } from '../src/types.js';

export async function GET(req: Request) {
  const zamitnuto = overitPin(req);
  if (zamitnuto) return zamitnuto;
  const rows = await sql()`
    SELECT s.id, s.nazev, s.vytvoreno, s.upraveno, (SELECT count(*)::int FROM sceny c WHERE c.stul_id = s.id) AS "pocetScen",
      (SELECT count(*)::int FROM ucastnici u WHERE u.stul_id = s.id) AS "pocetHracu"
    FROM stoly s ORDER BY s.upraveno DESC`;
  return json(rows);
}

export async function POST(req: Request) {
  const zamitnuto = overitPin(req);
  if (zamitnuto) return zamitnuto;
  const telo = (await req.json().catch(() => ({}))) as { nazev?: string };
  const nazev = (telo.nazev || '').trim().slice(0, 120) || 'Nové dobrodružství';
  const id = nahodneId();
  await sql()`INSERT INTO stoly (id, nazev, stav) VALUES (${id}, ${nazev}, ${JSON.stringify(vychoziStav)}::jsonb)`;
  return json({ id, nazev });
}

export async function DELETE(req: Request) {
  const zamitnuto = overitPin(req);
  if (zamitnuto) return zamitnuto;
  const id = new URL(req.url).searchParams.get('id');
  if (!id) return chyba('Chybí id');
  const db = sql();
  const klice = (await db`
    SELECT klic FROM sceny WHERE stul_id = ${id} AND klic <> '' UNION ALL SELECT klic FROM zvuky WHERE stul_id = ${id}
    UNION ALL SELECT klic FROM zetony WHERE stul_id = ${id} AND klic IS NOT NULL
    UNION ALL SELECT podklad->>'klic' FROM mapy WHERE stul_id = ${id} AND podklad ? 'klic'`) as { klic: string }[];
  await db`DELETE FROM stoly WHERE id = ${id}`;
  await Promise.all(klice.map((k) => smazatSoubor(k.klic)));
  return json({ ok: true });
}
