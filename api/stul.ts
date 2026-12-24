import {
  chyba, json, nacistStul, nahledYoutube, overitPristup, parametr, prepocitatVyuzitiStolu, pristupKeStulu, smazatSoubor, smiVidetVse, sql, verejnyStul,
  youtubeId, zapsatDenik, zvysitVerzi,
} from './_lib.js';
import type { Stav } from '../src/types.js';

const POVOLENE_UDALOSTI = new Set(['blesk', 'otres', 'zasah', 'vybuch', 'kouzlo', 'leceni', 'zvuk', 'hudba', 'hod', 'cutscena', 'losovani', 'vizitka', 'kouzloKarta']);
const KLICE_STAVU = new Set<keyof Stav>([
  'rezim', 'mapa', 'scena', 'prizpusobeni', 'kenBurns', 'prezentace', 'atmosfera', 'intenzita', 'tma', 'nadech', 'text', 'hudba',
  'hlasitostEfektu', 'info', 'ambience', 'iniciativa', 'handout', 'cas', 'odpocty', 'hraci', 'reakce', 'npc', 'zahada', 'nastenka', 'kameraSleduje', 'scenar', 'boj', 'prechod',
]);

/**
 * Celý stůl: stav, scény a zvuky. Čte ho i televize, proto bez přihlášení – u dobrodružství s vlastníkem ale jen veřejnou podobu.
 * ?pj = stránky PJ: bez přístupu 401/403 (přihlášení nebo PIN). ?denik, ?zapisky, ?zpravy, ?statistiky = jen PJ.
 */
export async function GET(req: Request) {
  const id = parametr(req, 'id');
  if (!id) return chyba('Chybí id');
  if (parametr(req, 'nastenka') !== null) {
    const rows = (await sql()`SELECT data, verze FROM nastenky WHERE stul_id = ${id}`) as { data: { karty: unknown[]; nite: unknown[] }; verze: number }[];
    const d = rows[0]?.data ?? { karty: [], nite: [] };
    // bez přístupu PJ (TV) jen veřejné karty a nitě mezi nimi
    const v = (await sql()`SELECT vlastnik FROM stoly WHERE id = ${id}`) as { vlastnik: string | null }[];
    const jePj = v.length > 0 && (await smiVidetVse(req, id, v[0].vlastnik));
    if (!jePj || parametr(req, 'verejna') !== null) {
      const karty = (d.karty as { id: string; verejna?: boolean }[]).filter((k) => k.verejna);
      const ids = new Set(karty.map((k) => k.id));
      const nite = (d.nite as { od: string; do: string }[]).filter((n) => ids.has(n.od) && ids.has(n.do));
      return json({ karty, nite, verze: rows[0]?.verze ?? 0 });
    }
    return json({ ...d, verze: rows[0]?.verze ?? 0 });
  }
  if (parametr(req, 'zapisky') !== null || parametr(req, 'zpravy') !== null) {
    const zamitnuto = await overitPristup(req, id);
    if (zamitnuto) return zamitnuto;
    if (parametr(req, 'zapisky') !== null) {
      // v kampani se zápisník družiny nese napříč všemi dobrodružstvími kampaně
      const rows = await sql()`SELECT z.id, z.autor, z.ucastnik_id AS "ucastnikId", z.text, z.vytvoreno, z.stul_id AS "stulId", s.nazev AS "stulNazev"
        FROM zapisky z JOIN stoly s ON s.id = z.stul_id
        WHERE z.stul_id = ${id} OR s.kampan_id = (SELECT kampan_id FROM stoly WHERE id = ${id})
        ORDER BY z.vytvoreno DESC LIMIT 500`;
      return json((rows as { id: number }[]).map((r) => ({ ...r, id: Number(r.id), ucastnikId: (r as { ucastnikId?: unknown }).ucastnikId == null ? null : Number((r as { ucastnikId?: unknown }).ucastnikId) })));
    }
    // v kampani nezávisí historie zpráv na dobrodružství: zprávy členům družiny se berou podle hráče, ne podle stolu
    const rows = await sql()`SELECT id, ucastnik_id AS "ucastnikId", text, precteno, vytvoreno FROM zpravy
      WHERE stul_id = ${id} OR ucastnik_id IN (SELECT u.id FROM ucastnici u WHERE u.kampan_id IS NOT NULL AND u.kampan_id = (SELECT kampan_id FROM stoly WHERE id = ${id}))
      ORDER BY vytvoreno DESC LIMIT 300`;
    return json((rows as { id: number; ucastnikId: number }[]).map((r) => ({ ...r, id: Number(r.id), ucastnikId: Number(r.ucastnikId) })));
  }
  if (parametr(req, 'statistiky') !== null) {
    const zamitnuto = await overitPristup(req, id);
    if (zamitnuto) return zamitnuto;
    const db = sql();
    const [souhrn, hraci] = await Promise.all([
      db`SELECT
          count(DISTINCT date_trunc('day', cas - interval '6 hours'))::int AS sezeni,
          min(cas) AS "prvniSezeni", max(cas) AS "posledniSezeni",
          count(*) FILTER (WHERE typ = 'hod')::int AS hodu,
          count(*) FILTER (WHERE typ = 'hod' AND data->>'vzorec' ILIKE '%d20%' AND (data->'vysledky'->>0)::int = 20)::int AS "prirozenych20",
          count(*) FILTER (WHERE typ = 'hod' AND data->>'vzorec' ILIKE '%d20%' AND (data->'vysledky'->>0)::int = 1)::int AS "prirozenych1",
          count(*) FILTER (WHERE typ = 'kolo' OR text ILIKE 'Kolo %')::int AS kol,
          count(*) FILTER (WHERE text ILIKE 'Boj začal%')::int AS boju,
          count(*) FILTER (WHERE typ = 'preset' OR text ILIKE 'Scéna:%')::int AS scen,
          count(*) FILTER (WHERE text ILIKE 'Handout:%')::int AS handoutu
        FROM denik WHERE stul_id = ${id}`,
      db`SELECT coalesce(data->>'kdo', 'PJ') AS kdo, count(*)::int AS hodu,
          count(*) FILTER (WHERE data->>'vzorec' ILIKE '%d20%' AND (data->'vysledky'->>0)::int = 20)::int AS nat20,
          count(*) FILTER (WHERE data->>'vzorec' ILIKE '%d20%' AND (data->'vysledky'->>0)::int = 1)::int AS nat1
        FROM denik WHERE stul_id = ${id} AND typ = 'hod' GROUP BY 1 ORDER BY 2 DESC LIMIT 20`,
    ]);
    return json({ ...(souhrn[0] as object), hraci });
  }
  if (parametr(req, 'denik') !== null) {
    const zamitnuto = await overitPristup(req, id);
    if (zamitnuto) return zamitnuto;
    const rows = await sql()`SELECT id, cas, typ, text, data FROM denik WHERE stul_id = ${id} ORDER BY cas DESC LIMIT 1000`;
    return json((rows as { id: number }[]).map((r) => ({ ...r, id: Number(r.id) })));
  }
  if (parametr(req, 'pj') !== null) {
    const p = await pristupKeStulu(req, id);
    if (!p.ok) return p.odpoved;
    const stul = await nacistStul(id);
    if (!stul) return chyba('Stůl neexistuje', 404);
    return json(stul);
  }
  const stul = await nacistStul(id);
  if (!stul) return chyba('Stůl neexistuje', 404);
  const v = (await sql()`SELECT vlastnik FROM stoly WHERE id = ${id}`) as { vlastnik: string | null }[];
  if (v[0]?.vlastnik && !(await smiVidetVse(req, id, v[0].vlastnik))) return json(verejnyStul(stul));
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
  const zmena = (await req.json().catch(() => /* neplatné tělo odmítne validace níže */ null)) as Partial<Stav> | null;
  if (!zmena || typeof zmena !== 'object') return chyba('Neplatná data');
  const klice = Object.keys(zmena) as (keyof Stav)[];
  if (!klice.length || klice.some((k) => !KLICE_STAVU.has(k))) return chyba('Neznámý klíč stavu');
  const jenInfo = klice.length === 1 && klice[0] === 'info';
  // zápis bez přihlášení: jen malý objekt (název skladby, stav TV)
  if (jenInfo && (!zmena.info || typeof zmena.info !== 'object' || Array.isArray(zmena.info) || JSON.stringify(zmena.info).length > 2000)) return chyba('Neplatná data');
  if (!jenInfo) {
    const zamitnuto = await overitPristup(req, id);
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
  const id = parametr(req, 'id');
  if (!id) return chyba('Chybí id');
  const akce = parametr(req, 'akce') || 'udalost';
  const telo = (await req.json().catch(() => /* prázdné nebo neplatné tělo = bez parametrů */ ({}))) as Record<string, unknown>;
  const db = sql();

  /** Hod hráče z mobilu (bez PINu, s klíčem z osobního odkazu; jen když PJ povolil kostky u hráčských telefonů). Tělo jako událost 'hod' + k. */
  if (akce === 'hodHrace') {
    const st = (await db`SELECT stav->'hraci' AS hraci FROM stoly WHERE id = ${id}`) as { hraci: { zapnuto?: boolean; kostky?: boolean } | null }[];
    if (!st.length) return chyba('Dobrodružství neexistuje', 404);
    if (!st[0].hraci?.zapnuto || st[0].hraci.kostky === false) return chyba('Kostky hráčů nejsou povolené', 403);
    const hrac = (await db`SELECT jmeno, postava FROM ucastnici WHERE klic = ${String(telo.k || '')} AND stul_id = ${id}`) as { jmeno: string; postava: string }[];
    if (!hrac.length) return chyba('Neplatný odkaz hráče', 403);
    telo.kdo = hrac[0].postava || hrac[0].jmeno;
    const data = {
      vzorec: String(telo.vzorec || '').slice(0, 40),
      vysledky: (Array.isArray(telo.vysledky) ? telo.vysledky : []).slice(0, 20).map(Number),
      modifikator: Number(telo.modifikator) || 0,
      soucet: Number(telo.soucet) || 0,
      popis: String(telo.popis || '').slice(0, 80),
      kdo: String(telo.kdo || 'Hráč').slice(0, 40),
    };
    const rows = (await db`INSERT INTO udalosti (stul_id, typ, data) VALUES (${id}, 'hod', ${JSON.stringify(data)}::jsonb) RETURNING id`) as { id: number }[];
    await zapsatDenik(id, 'hod', `${data.kdo} hodil ${data.vzorec} = ${data.soucet}${data.popis ? ` (${data.popis})` : ''}`, data);
    return json({ id: Number(rows[0].id) });
  }

  const zamitnuto = await overitPristup(req, id);
  if (zamitnuto) return zamitnuto;

  if (akce === 'udalost') {
    const typ = String(telo.typ || '');
    if (!POVOLENE_UDALOSTI.has(typ)) return chyba('Neznámá událost');
    const { typ: _t, ...data } = telo;
    const rows = (await db`
      INSERT INTO udalosti (stul_id, typ, data) VALUES (${id}, ${typ}, ${JSON.stringify(data)}::jsonb) RETURNING id`) as { id: number }[];
    if (Math.random() < 0.05) await db`DELETE FROM udalosti WHERE vytvoreno < now() - interval '1 day'`;
    if (typ === 'hod') {
      const d = data as { kdo?: string; vzorec?: string; soucet?: number; popis?: string };
      await zapsatDenik(id, 'hod', `${d.kdo || 'DM'} hodil ${d.vzorec || ''} = ${d.soucet ?? '?'}${d.popis ? ` (${d.popis})` : ''}`, data);
    }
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

  /* ---------- presety: { nazev, ikona, data } (id → úprava) */
  if (akce === 'preset') {
    const pid = Number(telo.id) || 0;
    const nazev = String(telo.nazev || '').trim().slice(0, 120) || 'Scéna';
    const ikona = String(telo.ikona || '').slice(0, 16);
    const data = JSON.stringify(telo.data ?? {});
    const rows = (pid
      ? await db`UPDATE presety SET nazev = ${nazev}, ikona = ${ikona}, data = ${data}::jsonb WHERE id = ${pid} AND stul_id = ${id} RETURNING id`
      : await db`INSERT INTO presety (stul_id, nazev, ikona, data, poradi)
          VALUES (${id}, ${nazev}, ${ikona}, ${data}::jsonb, (SELECT coalesce(max(poradi), -1) + 1 FROM presety WHERE stul_id = ${id})) RETURNING id`) as { id: number }[];
    await zvysitVerzi(id);
    return json({ id: Number(rows[0]?.id) });
  }

  /** Použít preset: přepíše uložené klíče stavu a zapíše do deníku. */
  if (akce === 'pouzitPreset') {
    const rows = (await db`SELECT nazev, data FROM presety WHERE id = ${Number(telo.id)} AND stul_id = ${id}`) as { nazev: string; data: Record<string, unknown> }[];
    if (!rows.length) return chyba('Preset neexistuje', 404);
    const r = (await db`UPDATE stoly SET stav = stav || ${JSON.stringify(rows[0].data)}::jsonb, verze = verze + 1, upraveno = now()
      WHERE id = ${id} RETURNING verze`) as { verze: number }[];
    await zapsatDenik(id, 'preset', `Scéna: ${rows[0].nazev}`);
    return json({ verze: r[0]?.verze });
  }

  /* ---------- handouty: { id?, nazev, text } (obrázek přes /api/upload?druh=handout nebo importem) */
  if (akce === 'handout') {
    const hid = Number(telo.id);
    await db`UPDATE handouty SET nazev = coalesce(${(telo.nazev as string) ?? null}, nazev), text = coalesce(${(telo.text as string) ?? null}, text)
      WHERE id = ${hid} AND stul_id = ${id}`;
    await zvysitVerzi(id);
    return json({ ok: true });
  }

  /* ---------- NPC: { id?, jmeno, obrazek?, popis, vztah, poznamky, nepritelId? } (obrázek URL – nahraj přes upload druh=zeton nebo import) */
  if (akce === 'npc') {
    const nid = Number(telo.id) || 0;
    const jmeno = String(telo.jmeno || '').trim().slice(0, 120);
    if (!jmeno) return chyba('Chybí jméno');
    const v = {
      obrazek: telo.obrazek ? String(telo.obrazek) : null,
      popis: String(telo.popis ?? '').slice(0, 2000),
      vztah: String(telo.vztah ?? '').slice(0, 200),
      poznamky: String(telo.poznamky ?? '').slice(0, 4000),
      nepritelId: telo.nepritelId ? Number(telo.nepritelId) : null,
    };
    const rows = (nid
      ? await db`UPDATE npc SET jmeno = ${jmeno}, obrazek = ${v.obrazek}, popis = ${v.popis}, vztah = ${v.vztah}, poznamky = ${v.poznamky}, nepritel_id = ${v.nepritelId}
          WHERE id = ${nid} AND stul_id = ${id} RETURNING id`
      : await db`INSERT INTO npc (stul_id, jmeno, obrazek, popis, vztah, poznamky, nepritel_id, poradi)
          VALUES (${id}, ${jmeno}, ${v.obrazek}, ${v.popis}, ${v.vztah}, ${v.poznamky}, ${v.nepritelId}, (SELECT coalesce(max(poradi), -1) + 1 FROM npc WHERE stul_id = ${id}))
          RETURNING id`) as { id: number }[];
    await zvysitVerzi(id);
    return json({ id: Number(rows[0]?.id) });
  }

  /* ---------- cut-scény: { id?, nazev, ikona, kroky } */
  if (akce === 'cutscena') {
    const cid = Number(telo.id) || 0;
    const nazev = String(telo.nazev || '').trim().slice(0, 120) || 'Cut-scéna';
    const ikona = String(telo.ikona || '').slice(0, 16);
    const kroky = JSON.stringify(Array.isArray(telo.kroky) ? (telo.kroky as unknown[]).slice(0, 60) : []);
    const rows = (cid
      ? await db`UPDATE cutsceny SET nazev = ${nazev}, ikona = ${ikona}, kroky = ${kroky}::jsonb WHERE id = ${cid} AND stul_id = ${id} RETURNING id`
      : await db`INSERT INTO cutsceny (stul_id, nazev, ikona, kroky, poradi)
          VALUES (${id}, ${nazev}, ${ikona}, ${kroky}::jsonb, (SELECT coalesce(max(poradi), -1) + 1 FROM cutsceny WHERE stul_id = ${id})) RETURNING id`) as { id: number }[];
    await zvysitVerzi(id);
    return json({ id: Number(rows[0]?.id) });
  }

  /* ---------- pasti a hádanky: { id?, nazev, typ, zadani, napovedy[], reseni, obrazek, poznamky } */
  /* ---------- scénář sezení: { id?, nazev, kroky } */
  if (akce === 'scenar') {
    const sid = Number(telo.id) || 0;
    const nazev = String(telo.nazev || '').trim().slice(0, 120) || 'Sezení';
    const kroky = JSON.stringify(Array.isArray(telo.kroky) ? (telo.kroky as unknown[]).slice(0, 200) : []);
    const rows = (sid
      ? await db`UPDATE scenare SET nazev = ${nazev}, kroky = ${kroky}::jsonb WHERE id = ${sid} AND stul_id = ${id} RETURNING id`
      : await db`INSERT INTO scenare (stul_id, nazev, kroky, poradi)
          VALUES (${id}, ${nazev}, ${kroky}::jsonb, (SELECT coalesce(max(poradi), -1) + 1 FROM scenare WHERE stul_id = ${id})) RETURNING id`) as { id: number }[];
    if (!rows.length) return chyba('Scénář neexistuje', 404);
    await zvysitVerzi(id);
    return json({ id: Number(rows[0].id) });
  }

  if (akce === 'zahada') {
    const zid = Number(telo.id) || 0;
    const nazev = String(telo.nazev || '').trim().slice(0, 120) || 'Hádanka';
    const typ = telo.typ === 'past' ? 'past' : 'hadanka';
    const napovedy = JSON.stringify(Array.isArray(telo.napovedy) ? (telo.napovedy as unknown[]).slice(0, 20) : []);
    const v = { zadani: String(telo.zadani ?? '').slice(0, 4000), reseni: String(telo.reseni ?? '').slice(0, 4000), obrazek: telo.obrazek ? String(telo.obrazek) : null, poznamky: String(telo.poznamky ?? '').slice(0, 4000) };
    const rows = (zid
      ? await db`UPDATE zahady SET nazev = ${nazev}, typ = ${typ}, zadani = ${v.zadani}, napovedy = ${napovedy}::jsonb, reseni = ${v.reseni}, obrazek = ${v.obrazek}, poznamky = ${v.poznamky}
          WHERE id = ${zid} AND stul_id = ${id} RETURNING id`
      : await db`INSERT INTO zahady (stul_id, nazev, typ, zadani, napovedy, reseni, obrazek, poznamky, poradi)
          VALUES (${id}, ${nazev}, ${typ}, ${v.zadani}, ${napovedy}::jsonb, ${v.reseni}, ${v.obrazek}, ${v.poznamky}, (SELECT coalesce(max(poradi), -1) + 1 FROM zahady WHERE stul_id = ${id}))
          RETURNING id`) as { id: number }[];
    await zvysitVerzi(id);
    return json({ id: Number(rows[0]?.id) });
  }

  /* ---------- sady nepřátel: { id?, nazev, polozky: [{nepritelId, pocet}] } */
  if (akce === 'sada') {
    const sid = Number(telo.id) || 0;
    const nazev = String(telo.nazev || '').trim().slice(0, 120) || 'Sada nepřátel';
    const polozky = JSON.stringify(Array.isArray(telo.polozky) ? (telo.polozky as { nepritelId: number; pocet: number }[]).slice(0, 30).map((p) => ({ nepritelId: Number(p.nepritelId), pocet: Math.max(1, Math.min(30, Number(p.pocet) || 1)) })) : []);
    const rows = (sid
      ? await db`UPDATE sady_nepratel SET nazev = ${nazev}, polozky = ${polozky}::jsonb WHERE id = ${sid} AND stul_id = ${id} RETURNING id`
      : await db`INSERT INTO sady_nepratel (stul_id, nazev, polozky) VALUES (${id}, ${nazev}, ${polozky}::jsonb) RETURNING id`) as { id: number }[];
    await zvysitVerzi(id);
    return json({ id: Number(rows[0]?.id) });
  }

  /* ---------- nástěnka stop: { karty, nite } (celá) */
  if (akce === 'nastenka') {
    const data = JSON.stringify({ karty: Array.isArray(telo.karty) ? (telo.karty as unknown[]).slice(0, 300) : [], nite: Array.isArray(telo.nite) ? (telo.nite as unknown[]).slice(0, 600) : [] });
    const rows = (await db`
      INSERT INTO nastenky (stul_id, data) VALUES (${id}, ${data}::jsonb)
      ON CONFLICT (stul_id) DO UPDATE SET data = EXCLUDED.data, verze = nastenky.verze + 1, upraveno = now()
      RETURNING verze`) as { verze: number }[];
    await zvysitVerzi(id);
    return json({ verze: rows[0].verze });
  }

  /* ---------- skrytá zpráva hráči: { hracId, text } */
  if (akce === 'zprava') {
    const text = String(telo.text || '').trim().slice(0, 2000);
    if (!text) return chyba('Prázdná zpráva');
    const h = (await db`SELECT id FROM ucastnici WHERE id = ${Number(telo.hracId)} AND stul_id = ${id}`) as { id: number }[];
    if (!h.length) return chyba('Hráč neexistuje', 404);
    const rows = (await db`INSERT INTO zpravy (stul_id, ucastnik_id, text) VALUES (${id}, ${h[0].id}, ${text}) RETURNING id`) as { id: number }[];
    return json({ id: Number(rows[0].id) });
  }

  /* ---------- zápisek PJ do společného zápisníku družiny: { text } */
  if (akce === 'zapisek') {
    const text = String(telo.text || '').trim().slice(0, 4000);
    if (!text) return chyba('Prázdný zápisek');
    const rows = (await db`INSERT INTO zapisky (stul_id, autor, text) VALUES (${id}, 'Pán jeskyně', ${text}) RETURNING id`) as { id: number }[];
    return json({ id: Number(rows[0].id) });
  }

  /* ---------- deník: { typ?, text } ruční zápis DM */
  if (akce === 'denik') {
    const text = String(telo.text || '').trim();
    if (!text) return chyba('Prázdný zápis');
    await zapsatDenik(id, String(telo.typ || 'poznamka').slice(0, 30), text, (telo.data as Record<string, unknown>) ?? {});
    return json({ ok: true });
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

/** Smazání scény (?scena=), zvuku (?zvuk=), žetonu z palety (?zeton=), presetu (?preset=), handoutu (?handout=) nebo zápisu deníku (?denik=). */
export async function DELETE(req: Request) {
  const id = parametr(req, 'id');
  const zamitnuto = await overitPristup(req, id);
  if (zamitnuto) return zamitnuto;
  const scena = parametr(req, 'scena');
  const zvuk = parametr(req, 'zvuk');
  const zeton = parametr(req, 'zeton');
  const preset = parametr(req, 'preset');
  const handout = parametr(req, 'handout');
  const denik = parametr(req, 'denik');
  const npcId = parametr(req, 'npc');
  const cutscena = parametr(req, 'cutscena');
  const zahada = parametr(req, 'zahada');
  const sada = parametr(req, 'sada');
  const zapisek = parametr(req, 'zapisek');
  const scenar = parametr(req, 'scenar');
  if (!id) return chyba('Chybí parametry');
  const db = sql();
  if (zahada || sada || zapisek || scenar) {
    if (scenar) await db`DELETE FROM scenare WHERE id = ${Number(scenar)} AND stul_id = ${id}`;
    if (zahada) await db`DELETE FROM zahady WHERE id = ${Number(zahada)} AND stul_id = ${id}`;
    if (sada) await db`DELETE FROM sady_nepratel WHERE id = ${Number(sada)} AND stul_id = ${id}`;
    if (zapisek) await db`DELETE FROM zapisky WHERE id = ${Number(zapisek)} AND (stul_id = ${id} OR stul_id IN (SELECT s.id FROM stoly s WHERE s.kampan_id IS NOT NULL AND s.kampan_id = (SELECT kampan_id FROM stoly WHERE id = ${id})))`;
    await zvysitVerzi(id);
    return json({ ok: true });
  }
  if (preset || denik || npcId || cutscena) {
    if (preset) await db`DELETE FROM presety WHERE id = ${Number(preset)} AND stul_id = ${id}`;
    if (npcId) await db`DELETE FROM npc WHERE id = ${Number(npcId)} AND stul_id = ${id}`;
    if (cutscena) await db`DELETE FROM cutsceny WHERE id = ${Number(cutscena)} AND stul_id = ${id}`;
    if (denik) await db`DELETE FROM denik WHERE id = ${Number(denik)} AND stul_id = ${id}`;
    await zvysitVerzi(id);
    return json({ ok: true });
  }
  if (handout) {
    const h = (await db`DELETE FROM handouty WHERE id = ${Number(handout)} AND stul_id = ${id} RETURNING klic`) as { klic: string | null }[];
    if (h[0]?.klic) await smazatSoubor(h[0].klic);
    await prepocitatVyuzitiStolu(id);
    await zvysitVerzi(id);
    return json({ ok: true });
  }
  if (!scena && !zvuk && !zeton) return chyba('Chybí parametry');
  const rows = (scena
    ? await db`DELETE FROM sceny WHERE id = ${Number(scena)} AND stul_id = ${id} RETURNING klic, video_klic AS "videoKlic"`
    : zvuk
      ? await db`DELETE FROM zvuky WHERE id = ${Number(zvuk)} AND stul_id = ${id} RETURNING klic`
      : await db`DELETE FROM zetony WHERE id = ${Number(zeton)} AND stul_id = ${id} RETURNING klic`) as { klic: string | null; videoKlic?: string | null }[];
  if (rows[0]?.klic) await smazatSoubor(rows[0].klic);
  if (rows[0]?.videoKlic) await smazatSoubor(rows[0].videoKlic);
  await prepocitatVyuzitiStolu(id);
  await zvysitVerzi(id);
  return json({ ok: true });
}
