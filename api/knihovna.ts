import {
  chyba, detekovatTyp, json, kontrolaKvoty, nacistMapu, nahledYoutube, nahodneId, overitPin, overitPristup, overitPuvod, overitTypZvuku, parametr,
  PRIPONY_OBRAZKU, PRIPONY_ZVUKU, rozmeryObrazku, sql, stahnout, ucetZPozadavku, ulozitSoubor, verejnaUrl, youtubeId, zapsatSoubor, zvysitVerzi,
} from './_lib.js';
import type { KategorieZetonu, PolozkaKnihovny } from '../src/types.js';
import { vychoziMrizka } from '../src/types.js';

/** Bez diakritiky a malými písmeny – stejné pravidlo jako SQL funkce knihovna_hledani_text (viz scripts/migrace-knihovna-ux.ts). */
function normalizovat(s: string) {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

const SLOUPCE = `id, druh, nazev, url, nahled, zdroj, autor, licence, stitky, mrizka, data, oblibena, pouzito_kdy AS "pouzitoKdy", kategorie`;

interface Filtr {
  druh: string | null;
  vzory: string[];
  stitek: string | null;
  zdroj: string | null;
  oblibene: boolean;
}

function cteFiltr(req: Request): Filtr {
  const q = normalizovat((parametr(req, 'q') || '').trim());
  return {
    druh: parametr(req, 'druh') || null,
    vzory: q.split(/\s+/).filter(Boolean).slice(0, 6).map((t) => `%${t.replace(/[\\%_]/g, (c) => `\\${c}`)}%`),
    stitek: parametr(req, 'stitek') || null,
    zdroj: parametr(req, 'zdroj') || null,
    oblibene: parametr(req, 'oblibene') === '1',
  };
}

/**
 * GET /api/knihovna?druh=&q=&stitek=&zdroj=&oblibene=1&razeni=nazev|nove|oblibene|pouzite&limit=60&offset=0
 *   → { polozky, celkem }. Bez parametru `limit` vrací starý tvar (pole, max. 1000 položek) kvůli ostatním částem aplikace.
 * GET /api/knihovna?fasety=1&druh=…  → { celkem, stitky, zdroje, druhy: [{ druh, pocet }] } (počty podle q a oblibene) pro aktuální filtr (q, oblibene).
 *   `stitek` a `zdroj` se do počtů druhého seznamu započítávají, každý seznam ale ignoruje vlastní filtr.
 * razeni=pouzite vrací jen dříve použité položky, nejnovější první.
 */
export async function GET(req: Request) {
  const f = cteFiltr(req);
  const db = sql();
  const limitParam = parametr(req, 'limit');
  // oblíbené a naposledy použité: přihlášený účet má vlastní (knihovna_ucet), jinak platí původní společné příznaky
  const ucet = await ucetZPozadavku(req);
  const zdroj = (n: number) =>
    ucet
      ? `(SELECT k.id, k.druh, k.nazev, k.url, k.nahled, k.zdroj, k.autor, k.licence, k.stitky, k.mrizka, k.data, k.kategorie, k.skryta, k.hledani,
           coalesce(ku.oblibena, false) AS oblibena, ku.pouzito_kdy
         FROM knihovna k LEFT JOIN knihovna_ucet ku ON ku.knihovna_id = k.id AND ku.ucet_id = $${n}) AS knihovna`
      : 'knihovna';
  const p = (base: unknown[]) => (ucet ? [...base, ucet.id] : base);

  if (parametr(req, 'fasety')) {
    const [stitky, zdroje, celkem, druhy] = await Promise.all([
      db.query(
        `SELECT k AS nazev, count(*)::int AS pocet FROM ${zdroj(5)}, unnest(kategorie) AS k
         WHERE ($1::text IS NULL OR druh = $1) AND NOT skryta AND hledani ILIKE ALL($2::text[])
           AND ($3::text IS NULL OR autor = $3) AND (NOT $4::boolean OR oblibena)
         GROUP BY k ORDER BY pocet DESC, k LIMIT 60`,
        p([f.druh, f.vzory, f.zdroj, f.oblibene]),
      ),
      db.query(
        `SELECT coalesce(autor, 'neuvedeno') AS nazev, count(*)::int AS pocet FROM ${zdroj(5)}
         WHERE ($1::text IS NULL OR druh = $1) AND NOT skryta AND hledani ILIKE ALL($2::text[])
           AND ($3::text IS NULL OR $3 = ANY(kategorie)) AND (NOT $4::boolean OR oblibena)
         GROUP BY 1 ORDER BY pocet DESC, 1 LIMIT 60`,
        p([f.druh, f.vzory, f.stitek, f.oblibene]),
      ),
      db.query(
        `SELECT count(*)::int AS n FROM ${zdroj(6)}
         WHERE ($1::text IS NULL OR druh = $1) AND NOT skryta AND hledani ILIKE ALL($2::text[])
           AND ($3::text IS NULL OR $3 = ANY(kategorie)) AND ($4::text IS NULL OR autor = $4)
           AND (NOT $5::boolean OR oblibena)`,
        p([f.druh, f.vzory, f.stitek, f.zdroj, f.oblibene]),
      ),
      db.query(
        `SELECT druh, count(*)::int AS pocet FROM ${zdroj(3)}
         WHERE NOT skryta AND hledani ILIKE ALL($1::text[]) AND (NOT $2::boolean OR oblibena) GROUP BY druh`,
        p([f.vzory, f.oblibene]),
      ),
    ]);
    return json({ celkem: Number((celkem as { n: number }[])[0].n), stitky, zdroje, druhy });
  }

  const razeni = parametr(req, 'razeni') || 'nazev';
  const strankovat = limitParam !== null && limitParam !== undefined && limitParam !== '';
  const limit = strankovat ? Math.min(Math.max(Number(limitParam) || 60, 1), 200) : 1000;
  const offset = strankovat ? Math.max(Number(parametr(req, 'offset')) || 0, 0) : 0;
  const hledano = f.vzory.length > 0;
  const nedavne = razeni === 'pouzite';
  const [rows, pocet] = await Promise.all([
    db.query(
      `SELECT ${SLOUPCE} FROM ${zdroj(12)}
       WHERE ($1::text IS NULL OR druh = $1) AND NOT skryta AND hledani ILIKE ALL($2::text[])
         AND ($3::text IS NULL OR $3 = ANY(kategorie)) AND ($4::text IS NULL OR autor = $4)
         AND (NOT $5::boolean OR oblibena) AND (NOT $6::boolean OR pouzito_kdy IS NOT NULL)
       ORDER BY
         CASE WHEN $6::boolean THEN pouzito_kdy END DESC NULLS LAST,
         CASE WHEN $7::text = 'oblibene' THEN oblibena END DESC NULLS LAST,
         CASE WHEN $7::text = 'nove' THEN id END DESC NULLS LAST,
         CASE WHEN $8::boolean THEN (knihovna_hledani_text(nazev) ILIKE $9) END DESC NULLS LAST,
         ${strankovat ? 'lower(nazev), id' : 'druh, nazev, id'}
       LIMIT $10 OFFSET $11`,
      p([f.druh, f.vzory, f.stitek, f.zdroj, f.oblibene, nedavne, razeni, hledano, hledano ? f.vzory[0] : '%', limit, offset]),
    ),
    strankovat
      ? db.query(
          `SELECT count(*)::int AS n FROM ${zdroj(7)}
           WHERE ($1::text IS NULL OR druh = $1) AND NOT skryta AND hledani ILIKE ALL($2::text[])
             AND ($3::text IS NULL OR $3 = ANY(kategorie)) AND ($4::text IS NULL OR autor = $4)
             AND (NOT $5::boolean OR oblibena) AND (NOT $6::boolean OR pouzito_kdy IS NOT NULL)`,
          p([f.druh, f.vzory, f.stitek, f.zdroj, f.oblibene, nedavne]),
        )
      : Promise.resolve(null),
  ]);
  const polozky = (rows as PolozkaKnihovny[]).map((r) => ({ ...r, id: Number(r.id) }));
  if (!strankovat) return json(polozky);
  return json({ polozky, celkem: Number((pocet as { n: number }[])[0].n) });
}

/** Označí položku knihovny jako použitou – přihlášenému účtu zvlášť, jinak společně. */
async function oznacitPouziti(ucetId: string | null, polozka: number) {
  if (ucetId) {
    await sql()`INSERT INTO knihovna_ucet (ucet_id, knihovna_id, pouzito_kdy) VALUES (${ucetId}, ${polozka}, now())
      ON CONFLICT (ucet_id, knihovna_id) DO UPDATE SET pouzito_kdy = now()`;
  } else {
    await sql()`UPDATE knihovna SET pouzito_kdy = now() WHERE id = ${polozka}`;
  }
}

type Cil = 'mapa' | 'scena' | 'zeton' | 'handout';

/**
 * POST /api/knihovna?akce=pouzit  { polozka: id, stul, jako?: 'mapa'|'scena', kategorie? }
 *   Zkopíruje položku z knihovny do dobrodružství (obrázek se stáhne do našeho úložiště).
 *   Animovaná mapa (YouTube) se nestahuje, jen se založí mapa nebo animovaná scéna.
 * POST /api/knihovna?akce=url  { stul, url, jako: 'mapa'|'scena'|'zeton', nazev?, kategorie? }
 *   Import libovolného obrázku z internetu (nebo odkazu na YouTube pro mapu/scénu).
 */
export async function POST(req: Request) {
  const puvod = overitPuvod(req);
  if (puvod) return puvod;
  const akce = parametr(req, 'akce');
  const telo = (await req.json().catch(() => /* prázdné nebo neplatné tělo = bez parametrů */ ({}))) as Record<string, unknown>;
  const ucet = await ucetZPozadavku(req);

  /** POST ?akce=oblibena { polozka, oblibena? } – přepne (nebo nastaví) hvězdičku. */
  if (akce === 'oblibena') {
    const polozka = Number(telo.polozka);
    if (!Number.isFinite(polozka)) return chyba('Chybí položka');
    const hodnota = typeof telo.oblibena === 'boolean' ? telo.oblibena : null;
    if (ucet) {
      const ex = (await sql()`SELECT 1 FROM knihovna WHERE id = ${polozka}`) as unknown[];
      if (!ex.length) return chyba('Položka knihovny neexistuje', 404);
      const r = (await sql()`INSERT INTO knihovna_ucet (ucet_id, knihovna_id, oblibena) VALUES (${ucet.id}, ${polozka}, coalesce(${hodnota}::boolean, true))
        ON CONFLICT (ucet_id, knihovna_id) DO UPDATE SET oblibena = coalesce(${hodnota}::boolean, NOT knihovna_ucet.oblibena)
        RETURNING oblibena`) as { oblibena: boolean }[];
      return json({ id: polozka, oblibena: r[0].oblibena });
    }
    // bez účtu: původní společné příznaky (chráněné jako dřív APP_PIN)
    const zamitnuto = await overitPin(req, 'knihovna');
    if (zamitnuto) return zamitnuto;
    const r = (await sql()`UPDATE knihovna SET oblibena = coalesce(${hodnota}::boolean, NOT oblibena) WHERE id = ${polozka} RETURNING id, oblibena`) as { id: number; oblibena: boolean }[];
    if (!r.length) return chyba('Položka knihovny neexistuje', 404);
    return json({ id: Number(r[0].id), oblibena: r[0].oblibena });
  }
  /** POST ?akce=pouzito { polozka } – jen označí položku jako naposledy použitou (hudba/ambience se pouští mimo tuto API). */
  if (akce === 'pouzito') {
    const polozka = Number(telo.polozka);
    if (!Number.isFinite(polozka)) return chyba('Chybí položka');
    if (!ucet) {
      const zamitnuto = await overitPin(req, 'knihovna');
      if (zamitnuto) return zamitnuto;
    }
    await oznacitPouziti(ucet?.id ?? null, polozka);
    return json({ ok: true });
  }

  const stul = String(telo.stul || '');
  if (!stul) return chyba('Chybí dobrodružství');
  const zamitnuto = await overitPristup(req, stul);
  if (zamitnuto) return zamitnuto;
  const db = sql();
  const kategorie = (['hrac', 'nepritel', 'npc', 'objekt'].includes(String(telo.kategorie)) ? telo.kategorie : 'nepritel') as KategorieZetonu;

  try {
    if (akce === 'pouzit') {
      const rows = (await db`SELECT * FROM knihovna WHERE id = ${Number(telo.polozka)}`) as PolozkaKnihovny[];
      const p = rows[0];
      if (!p) return chyba('Položka knihovny neexistuje', 404);
      await oznacitPouziti(ucet?.id ?? null, Number(p.id));
      if (p.druh === 'zvuk') {
        const { data, typ: hlaseny } = await stahnout(p.url);
        const typ = overitTypZvuku(hlaseny, data);
        const plno = await kontrolaKvoty(stul, data.byteLength);
        if (plno) return plno;
        const klic = `${stul}/zvuk/${nahodneId(14)}.${PRIPONY_ZVUKU[typ]}`;
        await ulozitSoubor(klic, data, typ);
        const r = await zapsatSoubor(stul, data.byteLength, async () =>
          (await db`INSERT INTO zvuky (stul_id, klic, url, nazev, velikost) VALUES (${stul}, ${klic}, ${verejnaUrl(klic)}, ${p.nazev}, ${data.byteLength}) RETURNING id`) as { id: number }[]);
        await zvysitVerzi(stul);
        return json({ druh: 'zvuk', id: Number(r[0].id) });
      }
      if (p.druh === 'hudba' || p.druh === 'ambience') return chyba('Hudbu a ambienci pusť přímo přes odkaz (hudba.zdroj / ambience)');
      const jako: Cil = p.druh === 'zeton' ? 'zeton' : telo.jako === 'scena' ? 'scena' : 'mapa';
      const yt = p.druh === 'animovana' ? youtubeId(p.url) : null;
      const vysledek = yt
        ? await zalozitYoutube(stul, yt, p.nazev, jako === 'scena' ? 'scena' : 'mapa', p.mrizka)
        : await zalozitZUrl(stul, p.url, p.nazev, jako, telo.kategorie ? kategorie : ((p.data?.kategorie as KategorieZetonu) || kategorie), p.mrizka);
      await zvysitVerzi(stul);
      return json(vysledek);
    }

    if (akce === 'url') {
      const url = String(telo.url || '').trim();
      const jako = (['mapa', 'scena', 'zeton', 'handout'].includes(String(telo.jako)) ? telo.jako : 'mapa') as Cil;
      const nazev = String(telo.nazev || '').trim().slice(0, 200);
      const yt = (jako === 'mapa' || jako === 'scena') && /youtu/.test(url) ? youtubeId(url) : null;
      const vysledek = yt
        ? await zalozitYoutube(stul, yt, nazev || 'Animovaná mapa', jako === 'scena' ? 'scena' : 'mapa', null)
        : await zalozitZUrl(stul, url, nazev || nazevZUrl(url), jako, kategorie, null);
      await zvysitVerzi(stul);
      return json(vysledek);
    }
  } catch (e) {
    if (e instanceof ChybaKvoty) return e.odpoved;
    return chyba(e instanceof Error ? e.message : String(e), 502);
  }
  return chyba('Neznámá akce');
}

class ChybaKvoty extends Error {
  constructor(public odpoved: Response) {
    super('kvóta');
  }
}

function nazevZUrl(url: string) {
  try {
    const posledni = decodeURIComponent(new URL(url).pathname.split('/').pop() || '');
    return posledni.replace(/\.[a-z0-9]+$/i, '').replace(/[-_]+/g, ' ').slice(0, 120) || 'Obrázek';
  } catch { // neplatnou URL nahradí obecný název
    return 'Obrázek';
  }
}

async function zalozitYoutube(stul: string, yt: string, nazev: string, jako: 'mapa' | 'scena', mrizkaPx: number | null) {
  const db = sql();
  if (jako === 'scena') {
    const rows = (await db`
      INSERT INTO sceny (stul_id, klic, url, nazev, poradi, typ, youtube_id, sirka, vyska)
      VALUES (${stul}, '', ${nahledYoutube(yt)}, ${nazev}, (SELECT coalesce(max(poradi), -1) + 1 FROM sceny WHERE stul_id = ${stul}),
        'youtube', ${yt}, 1920, 1080)
      RETURNING id`) as { id: number }[];
    return { druh: 'scena', id: Number(rows[0].id) };
  }
  const podklad = { typ: 'youtube', url: nahledYoutube(yt), youtubeId: yt, sirka: 1920, vyska: 1080 };
  const mrizka = { ...vychoziMrizka, zapnuta: Boolean(mrizkaPx), velikost: mrizkaPx || 80 };
  const rows = (await db`
    INSERT INTO mapy (stul_id, nazev, podklad, mrizka) VALUES (${stul}, ${nazev}, ${JSON.stringify(podklad)}::jsonb, ${JSON.stringify(mrizka)}::jsonb)
    RETURNING id`) as { id: number }[];
  return { druh: 'mapa', id: Number(rows[0].id), mapa: await nacistMapu(Number(rows[0].id)) };
}

async function zalozitZUrl(stul: string, url: string, nazev: string, jako: Cil, kategorie: KategorieZetonu, mrizkaPx: number | null) {
  const { data } = await stahnout(url);
  // rozhoduje obsah; weby typ obrázku často hlásí špatně (WebP jako JPEG, SVG jako text/plain)
  const typ = detekovatTyp(data);
  const pripona = typ && PRIPONY_OBRAZKU[typ];
  if (!typ || !pripona) throw new Error('Odkaz nevede na podporovaný obrázek (PNG, JPEG, WebP, GIF, SVG)');
  const plno = await kontrolaKvoty(stul, data.byteLength);
  if (plno) throw new ChybaKvoty(plno);
  const velikost = data.byteLength;
  const rozmery = rozmeryObrazku(data) ?? { sirka: 0, vyska: 0 };
  const klic = `${stul}/${jako}/${nahodneId(14)}.${pripona}`;
  await ulozitSoubor(klic, data, typ);
  return zapsatSoubor(stul, velikost, () => vlozitObrazek({ stul, klic, nazev, jako, kategorie, mrizkaPx, rozmery, velikost }));
}

/** Založí mapu, scénu, žeton nebo handout s obrázkem, který už leží v úložišti. */
async function vlozitObrazek({ stul, klic, nazev, jako, kategorie, mrizkaPx, rozmery, velikost }: {
  stul: string; klic: string; nazev: string; jako: Cil; kategorie: KategorieZetonu; mrizkaPx: number | null; rozmery: { sirka: number; vyska: number }; velikost: number;
}) {
  const db = sql();
  const verejna = verejnaUrl(klic);
  if (jako === 'zeton') {
    const rows = (await db`
      INSERT INTO zetony (stul_id, nazev, url, klic, kategorie, velikost) VALUES (${stul}, ${nazev}, ${verejna}, ${klic}, ${kategorie}, ${velikost}) RETURNING id`) as { id: number }[];
    return { druh: 'zeton', id: Number(rows[0].id) };
  }
  if (jako === 'handout') {
    const rows = (await db`
      INSERT INTO handouty (stul_id, nazev, url, klic, poradi, velikost)
      VALUES (${stul}, ${nazev}, ${verejna}, ${klic}, (SELECT coalesce(max(poradi), -1) + 1 FROM handouty WHERE stul_id = ${stul}), ${velikost}) RETURNING id`) as { id: number }[];
    return { druh: 'handout', id: Number(rows[0].id) };
  }
  if (jako === 'scena') {
    const rows = (await db`
      INSERT INTO sceny (stul_id, klic, url, nazev, poradi, sirka, vyska, velikost)
      VALUES (${stul}, ${klic}, ${verejna}, ${nazev}, (SELECT coalesce(max(poradi), -1) + 1 FROM sceny WHERE stul_id = ${stul}),
        ${rozmery.sirka || null}, ${rozmery.vyska || null}, ${velikost})
      RETURNING id`) as { id: number }[];
    return { druh: 'scena', id: Number(rows[0].id) };
  }
  const podklad = { typ: 'obrazek', url: verejna, klic, sirka: rozmery.sirka || 2000, vyska: rozmery.vyska || 2000, velikost };
  const mrizka = { ...vychoziMrizka, zapnuta: true, velikost: mrizkaPx || vychoziMrizka.velikost };
  const rows = (await db`
    INSERT INTO mapy (stul_id, nazev, podklad, mrizka) VALUES (${stul}, ${nazev}, ${JSON.stringify(podklad)}::jsonb, ${JSON.stringify(mrizka)}::jsonb)
    RETURNING id`) as { id: number }[];
  return { druh: 'mapa', id: Number(rows[0].id), mapa: await nacistMapu(Number(rows[0].id)) };
}
