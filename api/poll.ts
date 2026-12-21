import { chyba, json, nacistStul, nezapornyInt, parametr, smiVidetVse, sql, verejnyStul } from './_lib.js';
import type { PollOdpoved, UdalostZaznam } from '../src/types.js';

/**
 * Televize i ovladače se sem ptají každou chvíli.
 * ?v = verze stavu, kterou klient má; ?e = id poslední události, kterou už viděl (-1 = žádnou, jen zjistit poslední).
 * Vrací celý stůl jen tehdy, když se verze změnila, a nové události z posledních 20 sekund.
 */
export async function GET(req: Request) {
  const id = parametr(req, 'id');
  if (!id) return chyba('Chybí id');
  const v = nezapornyInt(parametr(req, 'v'), 0);
  const e = nezapornyInt(parametr(req, 'e'), -1);

  const rows = (await sql()`
    SELECT s.verze, s.vlastnik,
      (SELECT coalesce(max(u.id), 0) FROM udalosti u WHERE u.stul_id = s.id) AS posledni,
      CASE WHEN ${e} < 0 THEN '[]'::json ELSE (
        SELECT coalesce(json_agg(json_build_object('id', u.id, 'typ', u.typ, 'data', u.data) ORDER BY u.id), '[]'::json)
        FROM udalosti u
        WHERE u.stul_id = s.id AND u.id > ${e} AND u.vytvoreno > now() - interval '20 seconds'
      ) END AS udalosti
    FROM stoly s WHERE s.id = ${id}`) as { verze: number; vlastnik: string | null; posledni: number; udalosti: UdalostZaznam[] }[];

  if (!rows.length) return chyba('Stůl neexistuje', 404);
  const r = rows[0];
  const odpoved: PollOdpoved = {
    verze: r.verze,
    posledni: Number(r.posledni),
    udalosti: r.udalosti.map((u) => ({ ...u, id: Number(u.id) })),
  };
  if (r.verze !== v) {
    const stul = await nacistStul(id);
    // dobrodružství s vlastníkem: TV a hráči bez přihlášení dostanou veřejnou podobu (bez řešení, poznámek, skrytých žetonů…)
    if (stul) odpoved.stul = r.vlastnik && !(await smiVidetVse(req, id, r.vlastnik)) ? verejnyStul(stul) : stul;
  }
  return json(odpoved);
}
