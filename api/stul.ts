import { chyba, json, nacistStul, nahledYoutube, overitPin, parametr, smazatSoubor, sql, youtubeId, zapsatDenik, zvysitVerzi } from './_lib.js';
import type { Stav } from '../src/types.js';

const POVOLENE_UDALOSTI = new Set(['blesk', 'otres', 'zasah', 'vybuch', 'kouzlo', 'leceni', 'zvuk', 'hudba', 'hod']);
const KLICE_STAVU = new Set<keyof Stav>([
  'rezim', 'mapa', 'scena', 'prizpusobeni', 'kenBurns', 'prezentace', 'atmosfera', 'intenzita', 'tma', 'nadech', 'text', 'hudba',
  'hlasitostEfektu', 'info', 'ambience', 'iniciativa', 'handout', 'cas', 'odpocty', 'hraci',
]);

/** Celý stůl: stav, scény a zvuky. Čte ho i televize, proto bez PINu. ?denik = deník sezení (s PINem). */
export async function GET(req: Request) {
  const id = parametr(req, 'id');
  if (!id) return chyba('Chybí id');
  if (parametr(req, 'denik') !== null) {
    const zamitnuto = overitPin(req);
    if (zamitnuto) return zamitnuto;
    const rows = await sql()`SELECT id, cas, typ, text, data FROM denik WHERE stul_id = ${id} ORDER BY cas DESC LIMIT 1000`;
    return json((rows as { id: number }[]).map((r) => ({ ...r, id: Number(r.id) })));
  }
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
  const id = parametr(req, 'id');
  if (!id) return chyba('Chybí id');
  const akce = parametr(req, 'akce') || 'udalost';
  const telo = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const db = sql();

  /** Hod hráče z mobilu (bez PINu, s klíčem z osobního odkazu; jen když PJ povolil kostky v pohledu hráčů). Tělo jako událost 'hod' + k. */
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

  const zamitnuto = overitPin(req);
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
  const zamitnuto = overitPin(req);
  if (zamitnuto) return zamitnuto;
  const id = parametr(req, 'id');
  const scena = parametr(req, 'scena');
  const zvuk = parametr(req, 'zvuk');
  const zeton = parametr(req, 'zeton');
  const preset = parametr(req, 'preset');
  const handout = parametr(req, 'handout');
  const denik = parametr(req, 'denik');
  if (!id) return chyba('Chybí parametry');
  const db = sql();
  if (preset || denik) {
    if (preset) await db`DELETE FROM presety WHERE id = ${Number(preset)} AND stul_id = ${id}`;
    if (denik) await db`DELETE FROM denik WHERE id = ${Number(denik)} AND stul_id = ${id}`;
    await zvysitVerzi(id);
    return json({ ok: true });
  }
  if (handout) {
    const h = (await db`DELETE FROM handouty WHERE id = ${Number(handout)} AND stul_id = ${id} RETURNING klic`) as { klic: string | null }[];
    if (h[0]?.klic) await smazatSoubor(h[0].klic);
    await zvysitVerzi(id);
    return json({ ok: true });
  }
  if (!scena && !zvuk && !zeton) return chyba('Chybí parametry');
  const rows = (scena
    ? await db`DELETE FROM sceny WHERE id = ${Number(scena)} AND stul_id = ${id} RETURNING klic`
    : zvuk
      ? await db`DELETE FROM zvuky WHERE id = ${Number(zvuk)} AND stul_id = ${id} RETURNING klic`
      : await db`DELETE FROM zetony WHERE id = ${Number(zeton)} AND stul_id = ${id} RETURNING klic`) as { klic: string | null }[];
  if (rows[0]?.klic) await smazatSoubor(rows[0].klic);
  await zvysitVerzi(id);
  return json({ ok: true });
}
