import { chyba, json, nahodneId, overitPristup, overitPristupKampan, overitPuvod, parametr, sql, ucetZPozadavku, zapsatDenik } from './_lib.js';
import type { ClenDruziny, DobrodruzstviKampane, KampanDetail, KampanPrehled, NepritelKampane, NpcKampane, ZaznamKroniky } from '../src/types.js';
import { popisData, poradiDne, posunoutDatum } from '../src/harptos.js';
import { vychoziStav } from '../src/types.js';
import type { HerniCas } from '../src/types.js';
import { noveSidlo, provest } from '../src/sidlo/pravidla.js';
import type { AkceSidla, Sidlo } from '../src/sidlo/pravidla.js';

/*
 * Kampaň = skupina dobrodružství, mezi kterými putuje jedna družina.
 * Členové družiny mají ucastnici.kampan_id a „bydlí“ v aktivním dobrodružství kampaně (ucastnici.stul_id = kampane.aktivni_stul).
 * Přesun družiny jen přepíše stul_id → id, klíče odkazů, žetony, bonusy, kouzla i portréty zůstávají.
 */

type Db = ReturnType<typeof sql>;

async function nacistKampan(db: Db, id: string) {
  const r = (await db`SELECT id, nazev, popis, aktivni_stul AS "aktivniStul", vytvoreno, upraveno FROM kampane WHERE id = ${id}`) as KampanDetail['kampan'][];
  return r[0] ?? null;
}

async function patriDoKampane(db: Db, kampan: string, stul: string) {
  const r = (await db`SELECT 1 FROM stoly WHERE id = ${stul} AND kampan_id = ${kampan}`) as unknown[];
  return r.length > 0;
}

async function zvysitVerzi(db: Db, stul: string) {
  await db`UPDATE stoly SET verze = verze + 1, upraveno = now() WHERE id = ${stul}`;
}

function clen(r: ClenDruziny): ClenDruziny {
  return { ...r, id: Number(r.id) };
}

/** Přesune družinu do dobrodružství `cil` a přenese herní čas z předchozího místa. */
async function presunoutDruzinu(db: Db, kampan: string, cil: string, odkud: string | null) {
  await db`UPDATE ucastnici SET stul_id = ${cil} WHERE kampan_id = ${kampan}`;
  if (odkud && odkud !== cil) {
    await db`
      UPDATE stoly SET stav = stav || jsonb_build_object('cas', (SELECT p.stav->'cas' FROM stoly p WHERE p.id = ${odkud})),
        verze = verze + 1, upraveno = now()
      WHERE id = ${cil} AND EXISTS (SELECT 1 FROM stoly p WHERE p.id = ${odkud} AND p.stav ? 'cas')`;
    await zvysitVerzi(db, odkud);
  }
  await zvysitVerzi(db, cil);
  await db`UPDATE kampane SET aktivni_stul = ${cil}, upraveno = now() WHERE id = ${kampan}`;
}

/** Zápisy deníku, které do kroniky nepatří (každý hod, kola, iniciativa…). Hody jen s přirozenou 20 / 1 na d20. */
function prirozena(z: { typ: string; data: Record<string, unknown> }): 20 | 1 | null {
  if (z.typ !== 'hod') return null;
  const vzorec = String(z.data?.vzorec ?? '');
  const v = Array.isArray(z.data?.vysledky) ? (z.data.vysledky as unknown[]).map(Number) : [];
  if (!/d20\b/i.test(vzorec) || !v.length) return null;
  if (v[0] === 20) return 20;
  if (v[0] === 1) return 1;
  return null;
}

function dulezity(z: { typ: string; text: string; data: Record<string, unknown> }) {
  if (['kolo', 'iniciativa', 'hraci', 'kouzlo'].includes(z.typ)) return false;
  if (z.typ === 'hod') return prirozena(z) !== null;
  if (z.typ === 'hp') return /zemřel|stabiliz|přirozená|→ 0(\/|\s|$)/i.test(z.text);
  return true;
}

/* ------------------------------------------------------------------ sídlo družiny */

/** Herní čas kampaně = čas dobrodružství, kde je právě družina. */
async function casKampane(db: Db, stul: string | null): Promise<HerniCas> {
  if (!stul) return vychoziStav.cas;
  const r = (await db`SELECT stav->'cas' AS cas FROM stoly WHERE id = ${stul}`) as { cas: Partial<HerniCas> | null }[];
  return { ...vychoziStav.cas, ...(r[0]?.cas ?? {}) };
}

async function nacistSidlo(db: Db, kampan: string) {
  const r = (await db`SELECT data, verze FROM sidla WHERE kampan_id = ${kampan}`) as { data: Sidlo; verze: number }[];
  return r[0] ?? null;
}

async function odpovedSidla(db: Db, kampan: KampanDetail['kampan']) {
  const [r, cas] = await Promise.all([nacistSidlo(db, kampan.id), casKampane(db, kampan.aktivniStul)]);
  return { sidlo: r?.data ?? null, verze: r?.verze ?? 0, cas, den: poradiDne(cas) };
}

/** Změna sídla: pravidla počítá `provest`, zápis projde jen nad verzí, ze které se počítalo (souběžná změna = zkusit znovu). */
async function zmenitSidlo(db: Db, kampan: KampanDetail['kampan'], akce: AkceSidla): Promise<Response> {
  const cas = await casKampane(db, kampan.aktivniStul);
  const okolnosti = { den: poradiDne(cas), datum: popisData(cas.rok, cas.mesic, cas.den, cas.svatek), kdy: new Date().toISOString(), noveId: () => nahodneId(8) };
  for (let pokus = 0; pokus < 5; pokus++) {
    const r = await nacistSidlo(db, kampan.id);
    if (!r) return chyba('Kampaň zatím nemá sídlo', 404);
    const v = provest(r.data, akce, okolnosti);
    if (!v.ok) return chyba(v.chyba);
    const zapsano = (await db`
      UPDATE sidla SET data = ${JSON.stringify(v.sidlo)}::jsonb, verze = verze + 1, upraveno = now()
      WHERE kampan_id = ${kampan.id} AND verze = ${r.verze} RETURNING verze`) as { verze: number }[];
    if (!zapsano.length) continue;
    if (kampan.aktivniStul) for (const t of v.zapisy) await zapsatDenik(kampan.aktivniStul, 'kampan', `${t} (${okolnosti.datum})`);
    return json({ sidlo: v.sidlo, verze: zapsano[0].verze, cas, den: okolnosti.den });
  }
  return chyba('Sídlo se právě mění odjinud, zkus to znovu', 409);
}

/* ------------------------------------------------------------------ GET */

/**
 * GET /api/kampane — seznam kampaní (dobrodružství, družina).
 * GET /api/kampane?id=K — detail: dobrodružství s počty, družina, NPC a nepřátelé napříč kampaní.
 * GET /api/kampane?id=K&denik[&od=ISO][&stul=S][&vse=1] — společný deník kampaně po stránkách (nejnovější první).
 * GET /api/kampane?id=K&sidlo — sídlo družiny a herní datum.
 * GET /api/kampane?id=K&kronika — kronika kampaně jako Markdown ke stažení.
 */
export async function GET(req: Request) {
  const db = sql();
  const id = parametr(req, 'id');

  if (!id) {
    // jen kampaně přihlášeného účtu (bez přihlášení prázdný seznam)
    const ucet = await ucetZPozadavku(req);
    if (!ucet) return json([]);
    const kampane = (await db`
      SELECT k.id, k.nazev, k.popis, k.aktivni_stul AS "aktivniStul", a.nazev AS "aktivniNazev", k.vytvoreno, k.upraveno,
        coalesce((SELECT json_agg(json_build_object('id', s.id, 'nazev', s.nazev) ORDER BY s.vytvoreno) FROM stoly s WHERE s.kampan_id = k.id), '[]'::json) AS dobrodruzstvi,
        coalesce((SELECT json_agg(json_build_object('id', u.id, 'jmeno', u.jmeno, 'postava', u.postava, 'barva', u.barva, 'zeton', u.zeton, 'portret', u.portret, 'stulId', u.stul_id) ORDER BY u.id)
          FROM ucastnici u WHERE u.kampan_id = k.id), '[]'::json) AS druzina
      FROM kampane k LEFT JOIN stoly a ON a.id = k.aktivni_stul
      WHERE k.vlastnik = ${ucet.id}
      ORDER BY greatest(k.upraveno, coalesce(a.upraveno, k.upraveno)) DESC`) as KampanPrehled[];
    return json(kampane.map((k) => ({ ...k, druzina: k.druzina.map(clen) })));
  }

  const zamitnuto = await overitPristupKampan(req, id, { cteni: true });
  if (zamitnuto) return zamitnuto;
  const kampan = await nacistKampan(db, id);
  if (!kampan) return chyba('Kampaň neexistuje', 404);

  if (parametr(req, 'kronika') !== null) return kronika(db, kampan);
  if (parametr(req, 'sidlo') !== null) return json(await odpovedSidla(db, kampan));

  if (parametr(req, 'denik') !== null) {
    const od = parametr(req, 'od');
    const stul = parametr(req, 'stul');
    const vse = parametr(req, 'vse') === '1';
    const limit = 120;
    const rows = (await db`
      SELECT d.id, d.cas, d.cas::text AS kurzor, d.typ, d.text, d.data, d.stul_id AS "stulId", s.nazev AS "stulNazev"
      FROM denik d JOIN stoly s ON s.id = d.stul_id
      WHERE s.kampan_id = ${id}
        AND (${stul}::text IS NULL OR d.stul_id = ${stul})
        AND (${od}::timestamptz IS NULL OR d.cas < ${od}::timestamptz)
      ORDER BY d.cas DESC, d.id DESC
      LIMIT ${limit}`) as (ZaznamKroniky & { kurzor: string })[];
    const zaznamy = rows.filter((r) => vse || dulezity(r)).map(({ kurzor: _k, ...r }) => ({ ...r, id: Number(r.id) }));
    // kurzor v plné přesnosti Postgresu (mikrosekundy), aby se na hranici stránek nic neztratilo
    const dalsi = rows.length === limit ? rows[rows.length - 1].kurzor : null;
    return json({ zaznamy, dalsi });
  }

  const [dobrodruzstvi, druzina, npc, nepratele] = await Promise.all([
    db`
      SELECT s.id, s.nazev, s.vytvoreno, s.upraveno,
        greatest(s.upraveno, coalesce((SELECT max(d.cas) FROM denik d WHERE d.stul_id = s.id), s.upraveno)) AS "posledniZmena",
        (SELECT count(*)::int FROM sceny c WHERE c.stul_id = s.id) AS "pocetScen",
        (SELECT count(*)::int FROM mapy m WHERE m.stul_id = s.id) AS "pocetMap",
        (SELECT count(*)::int FROM npc n WHERE n.stul_id = s.id) AS "pocetNpc",
        (SELECT count(*)::int FROM nepratele n WHERE n.stul_id = s.id) AS "pocetNepratel",
        (SELECT count(*)::int FROM ucastnici u WHERE u.stul_id = s.id AND u.kampan_id IS DISTINCT FROM ${id}) AS "pocetMistnichHracu",
        s.stav->'cas' AS cas
      FROM stoly s WHERE s.kampan_id = ${id} ORDER BY s.vytvoreno`,
    db`SELECT id, jmeno, postava, barva, zeton, portret, stul_id AS "stulId" FROM ucastnici WHERE kampan_id = ${id} ORDER BY id`,
    db`
      SELECT n.id, n.jmeno, n.obrazek, n.popis, n.vztah, n.poznamky, n.nepritel_id AS "nepritelId", n.poradi, n.stul_id AS "stulId", s.nazev AS "stulNazev"
      FROM npc n JOIN stoly s ON s.id = n.stul_id WHERE s.kampan_id = ${id} ORDER BY lower(n.jmeno), n.id`,
    db`
      SELECT n.id, n.nazev, n.kategorie, n.obrazek, n.zaklad, n.uprava, (n.staty->>'cr')::float AS cr, n.staty->>'typ' AS typ,
        n.stul_id AS "stulId", s.nazev AS "stulNazev"
      FROM nepratele n JOIN stoly s ON s.id = n.stul_id WHERE s.kampan_id = ${id} ORDER BY lower(n.nazev), n.id`,
  ]);
  const detail: KampanDetail = {
    kampan,
    dobrodruzstvi: dobrodruzstvi as DobrodruzstviKampane[],
    druzina: (druzina as ClenDruziny[]).map(clen),
    npc: (npc as NpcKampane[]).map((n) => ({ ...n, id: Number(n.id), nepritelId: n.nepritelId == null ? null : Number(n.nepritelId) })),
    nepratele: (nepratele as NepritelKampane[]).map((n) => ({ ...n, id: Number(n.id) })),
  };
  return json(detail);
}

/* ------------------------------------------------------------------ POST */

/**
 * POST /api/kampane { id?, nazev, popis } — nová kampaň / úprava.
 * POST /api/kampane?akce=pridat { kampan, stul, pripojitHrace } — dobrodružství do kampaně. První dobrodružství: jeho hráči = družina.
 *   Další: pripojitHrace=true → hráči dobrodružství se připojí k družině (přesunou se tam, kde družina je); jinak zůstanou místní.
 * POST /api/kampane?akce=odebrat { kampan, stul } — vyjme dobrodružství (když tam byla družina, přesune se do jiného dobrodružství kampaně).
 * POST /api/kampane?akce=aktivni { kampan, stul } — družina se přesouvá do dobrodružství (přenese se herní čas).
 * POST /api/kampane?akce=prevzitNpc { kampan, npc, do } — kopie NPC (i s navázaným nepřítelem) do jiného dobrodružství kampaně.
 * POST /api/kampane?akce=zalozitSidlo { kampan, nazev } — sídlo družiny (začíná jako ruina, o kterou se bojuje).
 * POST /api/kampane?akce=sidlo { kampan, zmena } — změna sídla (viz AkceSidla v src/sidlo/pravidla.ts).
 * POST /api/kampane?akce=posunoutCas { kampan, dnu } — posune herní datum tam, kde je družina.
 * POST /api/kampane?akce=prevzitNepratele { kampan, ids, do } — kopie vlastních nepřátel do jiného dobrodružství kampaně.
 */
export async function POST(req: Request) {
  const puvod = overitPuvod(req);
  if (puvod) return puvod;
  const db = sql();
  const akce = parametr(req, 'akce');
  const telo = (await req.json().catch(() => /* prázdné nebo neplatné tělo = bez parametrů */ ({}))) as Record<string, unknown>;

  if (!akce) {
    const nazev = String(telo.nazev ?? '').trim().slice(0, 120);
    const popis = String(telo.popis ?? '').slice(0, 4000);
    const kid = telo.id ? String(telo.id) : '';
    if (kid) {
      const z = await overitPristupKampan(req, kid);
      if (z) return z;
      const rows = (await db`
        UPDATE kampane SET nazev = coalesce(nullif(${nazev}, ''), nazev),
          popis = CASE WHEN ${telo.popis !== undefined} THEN ${popis} ELSE popis END, upraveno = now()
        WHERE id = ${kid} RETURNING id`) as { id: string }[];
      if (!rows.length) return chyba('Kampaň neexistuje', 404);
      return json({ id: kid });
    }
    const ucet = await ucetZPozadavku(req);
    if (!ucet) return json({ chyba: 'Pro založení kampaně se přihlaste', prihlaseni: true }, 401);
    const id = nahodneId();
    await db`INSERT INTO kampane (id, nazev, popis, vlastnik) VALUES (${id}, ${nazev || 'Nová kampaň'}, ${popis}, ${ucet.id})`;
    return json({ id });
  }

  const kampanId = String(telo.kampan ?? '');
  if (!kampanId) return chyba('Kampaň neexistuje', 404);
  const zamitnuto = await overitPristupKampan(req, kampanId);
  if (zamitnuto) return zamitnuto;
  const kampan = await nacistKampan(db, kampanId);
  if (!kampan) return chyba('Kampaň neexistuje', 404);

  if (akce === 'pridat') {
    const stul = String(telo.stul ?? '');
    const bezPristupu = await overitPristup(req, stul, { jenVlastnik: true });
    if (bezPristupu) return bezPristupu;
    const s = (await db`SELECT id, nazev, kampan_id AS "kampanId" FROM stoly WHERE id = ${stul}`) as { id: string; nazev: string; kampanId: string | null }[];
    if (!s.length) return chyba('Dobrodružství neexistuje', 404);
    if (s[0].kampanId === kampan.id) return json({ ok: true });
    if (s[0].kampanId) return chyba('Dobrodružství už patří do jiné kampaně – nejdřív ho z ní vyjměte', 409);
    await db`UPDATE stoly SET kampan_id = ${kampan.id}, verze = verze + 1, upraveno = now() WHERE id = ${stul}`;
    const druzina = (await db`SELECT count(*)::int AS n FROM ucastnici WHERE kampan_id = ${kampan.id}`) as { n: number }[];
    const aktivniPlatne = kampan.aktivniStul && kampan.aktivniStul !== stul && (await patriDoKampane(db, kampan.id, kampan.aktivniStul));
    if (!aktivniPlatne) {
      // první dobrodružství (nebo kampaň bez místa družiny): hráči tohoto dobrodružství tvoří družinu
      await db`UPDATE ucastnici SET kampan_id = ${kampan.id} WHERE stul_id = ${stul} AND kampan_id IS NULL`;
      if (druzina[0].n > 0) await db`UPDATE ucastnici SET stul_id = ${stul} WHERE kampan_id = ${kampan.id}`;
      await db`UPDATE kampane SET aktivni_stul = ${stul}, upraveno = now() WHERE id = ${kampan.id}`;
      return json({ ok: true, aktivni: stul });
    }
    if (telo.pripojitHrace) {
      const r = (await db`UPDATE ucastnici SET kampan_id = ${kampan.id}, stul_id = ${kampan.aktivniStul} WHERE stul_id = ${stul} AND kampan_id IS NULL RETURNING id`) as unknown[];
      if (r.length) {
        await zvysitVerzi(db, kampan.aktivniStul!);
        await zapsatDenik(kampan.aktivniStul!, 'kampan', `K družině se připojili hráči z dobrodružství ${s[0].nazev} (${r.length})`);
      }
    }
    await db`UPDATE kampane SET upraveno = now() WHERE id = ${kampan.id}`;
    return json({ ok: true, aktivni: kampan.aktivniStul });
  }

  if (akce === 'odebrat') {
    const stul = String(telo.stul ?? '');
    if (!(await patriDoKampane(db, kampan.id, stul))) return chyba('Dobrodružství do kampaně nepatří', 404);
    await db`UPDATE stoly SET kampan_id = NULL, verze = verze + 1, upraveno = now() WHERE id = ${stul}`;
    let presunutoDo: string | null = null;
    if (kampan.aktivniStul === stul) {
      const jiny = (await db`SELECT id FROM stoly WHERE kampan_id = ${kampan.id} ORDER BY upraveno DESC LIMIT 1`) as { id: string }[];
      if (jiny.length) {
        presunutoDo = jiny[0].id;
        await presunoutDruzinu(db, kampan.id, presunutoDo, stul);
      } else {
        // poslední dobrodružství: družina v něm zůstane jako jeho hráči a kampaň zůstane prázdná
        await db`UPDATE ucastnici SET kampan_id = NULL WHERE kampan_id = ${kampan.id}`;
        await db`UPDATE kampane SET aktivni_stul = NULL, upraveno = now() WHERE id = ${kampan.id}`;
      }
    } else {
      await db`UPDATE kampane SET upraveno = now() WHERE id = ${kampan.id}`;
    }
    return json({ ok: true, presunutoDo });
  }

  if (akce === 'aktivni') {
    const stul = String(telo.stul ?? '');
    if (!(await patriDoKampane(db, kampan.id, stul))) return chyba('Dobrodružství do kampaně nepatří', 404);
    if (kampan.aktivniStul === stul) return json({ ok: true, aktivni: stul });
    const odkud = kampan.aktivniStul && (await patriDoKampane(db, kampan.id, kampan.aktivniStul)) ? kampan.aktivniStul : null;
    const nazvy = (await db`SELECT id, nazev FROM stoly WHERE id IN (${stul}, ${odkud ?? stul})`) as { id: string; nazev: string }[];
    const nazev = (sid: string | null) => nazvy.find((n) => n.id === sid)?.nazev ?? '';
    await presunoutDruzinu(db, kampan.id, stul, odkud);
    if (odkud) await zapsatDenik(odkud, 'kampan', `Družina odchází do: ${nazev(stul)}`);
    const st = (await db`SELECT stav->'cas' AS cas FROM stoly WHERE id = ${stul}`) as { cas: { rok?: number; mesic?: number; den?: number; svatek?: string | null } | null }[];
    const cas = st[0]?.cas;
    const kdy = cas && cas.rok != null ? ` – ${popisData(cas.rok, cas.mesic ?? 0, cas.den ?? 1, cas.svatek ?? null)}` : '';
    await zapsatDenik(stul, 'kampan', `Družina dorazila${odkud ? ` z: ${nazev(odkud)}` : ''}${kdy}`);
    return json({ ok: true, aktivni: stul });
  }

  if (akce === 'prevzitNpc') {
    const cil = String(telo.do ?? '');
    if (!(await patriDoKampane(db, kampan.id, cil))) return chyba('Cílové dobrodružství do kampaně nepatří', 404);
    const n = (await db`
      SELECT n.id, n.nepritel_id AS "nepritelId" FROM npc n JOIN stoly s ON s.id = n.stul_id
      WHERE n.id = ${Number(telo.npc)} AND s.kampan_id = ${kampan.id}`) as { id: number; nepritelId: number | null }[];
    if (!n.length) return chyba('NPC v kampani neexistuje', 404);
    let nepritel: number | null = null;
    if (n[0].nepritelId != null) {
      const r = (await db`
        INSERT INTO nepratele (stul_id, nazev, zaklad, uprava, staty, obrazek, kategorie, poznamky)
        SELECT ${cil}, nazev, zaklad, uprava, staty, obrazek, kategorie, poznamky FROM nepratele
        WHERE id = ${n[0].nepritelId} AND stul_id IN (SELECT id FROM stoly WHERE kampan_id = ${kampan.id})
        RETURNING id`) as { id: number }[];
      nepritel = r[0] ? Number(r[0].id) : null;
    }
    // klic = '' → smazání kopie nesmaže soubor obrázku původního NPC
    const r = (await db`
      INSERT INTO npc (stul_id, jmeno, obrazek, klic, popis, vztah, poznamky, nepritel_id, poradi)
      SELECT ${cil}, jmeno, obrazek, '', popis, vztah, poznamky, ${nepritel}, (SELECT coalesce(max(poradi), -1) + 1 FROM npc WHERE stul_id = ${cil})
      FROM npc WHERE id = ${n[0].id} RETURNING id`) as { id: number }[];
    await zvysitVerzi(db, cil);
    return json({ id: Number(r[0].id) });
  }

  if (akce === 'prevzitNepratele') {
    const cil = String(telo.do ?? '');
    if (!(await patriDoKampane(db, kampan.id, cil))) return chyba('Cílové dobrodružství do kampaně nepatří', 404);
    const ids = (Array.isArray(telo.ids) ? (telo.ids as unknown[]) : []).map(Number).filter((x) => Number.isFinite(x)).slice(0, 200);
    if (!ids.length) return chyba('Nevybrali jste žádné nepřátele');
    const r = (await db`
      INSERT INTO nepratele (stul_id, nazev, zaklad, uprava, staty, obrazek, kategorie, poznamky)
      SELECT ${cil}, n.nazev, n.zaklad, n.uprava, n.staty, n.obrazek, n.kategorie, n.poznamky
      FROM nepratele n JOIN stoly s ON s.id = n.stul_id
      WHERE n.id = ANY(${ids}::bigint[]) AND s.kampan_id = ${kampan.id} AND n.stul_id <> ${cil}
      ORDER BY n.id RETURNING id`) as { id: number }[];
    if (r.length) await zvysitVerzi(db, cil);
    return json({ pocet: r.length });
  }

  if (akce === 'zalozitSidlo') {
    const s = noveSidlo(() => nahodneId(8), String(telo.nazev ?? '').trim().slice(0, 120) || undefined);
    await db`INSERT INTO sidla (kampan_id, data) VALUES (${kampan.id}, ${JSON.stringify(s)}::jsonb) ON CONFLICT (kampan_id) DO NOTHING`;
    return json(await odpovedSidla(db, kampan));
  }

  if (akce === 'sidlo') {
    if (!telo.zmena || typeof telo.zmena !== 'object') return chyba('Chybí změna');
    return zmenitSidlo(db, kampan, telo.zmena as AkceSidla);
  }

  if (akce === 'posunoutCas') {
    const dnu = Math.round(Number(telo.dnu));
    if (!Number.isFinite(dnu) || dnu < 1 || dnu > 1000) return chyba('Zadej počet dní od 1 do 1000');
    if (!kampan.aktivniStul) return chyba('Družina zatím není v žádném dobrodružství');
    // zápis projde jen nad datem, ze kterého se počítalo; dva posuny naráz se tak sečtou a změna z ovladače se nepřepíše
    let cas: HerniCas | null = null;
    for (let pokus = 0; pokus < 5 && !cas; pokus++) {
      const r = (await db`SELECT stav->'cas' AS cas FROM stoly WHERE id = ${kampan.aktivniStul}`) as { cas: Partial<HerniCas> | null }[];
      if (!r[0]) return chyba('Dobrodružství neexistuje', 404);
      const novy = posunoutDatum({ ...vychoziStav.cas, ...(r[0].cas ?? {}) }, dnu);
      const zapsano = await db`
        UPDATE stoly SET stav = stav || jsonb_build_object('cas', ${JSON.stringify(novy)}::jsonb), verze = verze + 1, upraveno = now()
        WHERE id = ${kampan.aktivniStul} AND stav->'cas' IS NOT DISTINCT FROM ${r[0].cas ? JSON.stringify(r[0].cas) : null}::jsonb RETURNING id`;
      if (zapsano.length) cas = novy;
    }
    if (!cas) return chyba('Datum se právě mění odjinud, zkus to znovu', 409);
    await zapsatDenik(kampan.aktivniStul, 'cas', `Uplynulo ${dnu} dní v sídle: ${popisData(cas.rok, cas.mesic, cas.den, cas.svatek)}`);
    // dostavěné místnosti se rovnou označí
    const r = await nacistSidlo(db, kampan.id);
    return r ? zmenitSidlo(db, kampan, { co: 'srovnat' }) : json(await odpovedSidla(db, kampan));
  }

  return chyba('Neznámá akce');
}

/* ------------------------------------------------------------------ DELETE */

/** DELETE /api/kampane?id=K — zruší kampaň. Dobrodružství ani hráče nemaže, jen je odpojí. */
export async function DELETE(req: Request) {
  const id = parametr(req, 'id');
  if (!id) return chyba('Chybí id');
  const zamitnuto = await overitPristupKampan(req, id);
  if (zamitnuto) return zamitnuto;
  const db = sql();
  await db`UPDATE ucastnici SET kampan_id = NULL WHERE kampan_id = ${id}`;
  await db`UPDATE stoly SET kampan_id = NULL, verze = verze + 1 WHERE kampan_id = ${id}`;
  await db`DELETE FROM kampane WHERE id = ${id}`;
  return json({ ok: true });
}

/* ------------------------------------------------------------------ kronika (Markdown) */

const PRAHA = 'Europe/Prague';

function den(iso: string) {
  return new Date(iso).toLocaleDateString('cs-CZ', { timeZone: PRAHA, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}
function hodina(iso: string) {
  return new Date(iso).toLocaleTimeString('cs-CZ', { timeZone: PRAHA, hour: '2-digit', minute: '2-digit' });
}
function md(s: string) {
  return s.replace(/\s+/g, ' ').replace(/([\\`*_[\]#<>])/g, '\\$1').trim();
}

/** Jeden řádek kroniky podle typu zápisu deníku. */
function radekKroniky(z: { typ: string; text: string; data: Record<string, unknown> }) {
  const t = md(z.text);
  switch (z.typ) {
    case 'hod': {
      const p = prirozena(z);
      const kdo = md(String(z.data?.kdo ?? 'Někdo'));
      const popis = z.data?.popis ? ` (${md(String(z.data.popis))})` : '';
      return p === 20 ? `**Přirozená 20!** ${kdo}${popis}` : `**Přirozená 1…** ${kdo}${popis}`;
    }
    case 'boj':
      return `**Boj:** ${t.replace(/^Boj začal:\s*/i, 'začal – ')}`;
    case 'cas':
      return `*${t}*`;
    case 'handout':
      return `Družina získala: ${t.replace(/^Handout:\s*/i, '')}`;
    case 'preset':
    case 'scena':
      return t.startsWith('Scéna') ? t : `Scéna: ${t}`;
    case 'kampan':
      return `**${t}**`;
    case 'hp':
      return t;
    default:
      return t;
  }
}

async function kronika(db: Db, kampan: KampanDetail['kampan']) {
  const [stoly, druzina, zaznamy] = await Promise.all([
    db`SELECT id, nazev, vytvoreno FROM stoly WHERE kampan_id = ${kampan.id}`,
    db`SELECT jmeno, postava FROM ucastnici WHERE kampan_id = ${kampan.id} ORDER BY id`,
    db`SELECT d.cas, d.typ, d.text, d.data, d.stul_id AS "stulId" FROM denik d JOIN stoly s ON s.id = d.stul_id
       WHERE s.kampan_id = ${kampan.id} ORDER BY d.cas, d.id`,
  ]);
  const zz = (zaznamy as { cas: string; typ: string; text: string; data: Record<string, unknown>; stulId: string }[]).filter(dulezity);
  const st = stoly as { id: string; nazev: string; vytvoreno: string }[];
  // dobrodružství v pořadí, v jakém se v nich hrálo (první zápis), nehraná nakonec
  const prvni = new Map<string, string>();
  for (const z of zz) if (!prvni.has(z.stulId)) prvni.set(z.stulId, String(z.cas));
  st.sort((a, b) => (prvni.get(a.id) ?? `~${a.vytvoreno}`).localeCompare(prvni.get(b.id) ?? `~${b.vytvoreno}`));

  const radky: string[] = [`# Kronika kampaně: ${md(kampan.nazev)}`, ''];
  if (kampan.popis.trim()) radky.push(kampan.popis.trim(), '');
  const d = druzina as { jmeno: string; postava: string }[];
  if (d.length) {
    radky.push('**Družina:** ' + d.map((h) => (h.postava ? `${md(h.postava)} (${md(h.jmeno)})` : md(h.jmeno))).join(', '), '');
  }
  radky.push(`*Staženo ${den(new Date().toISOString())}.*`, '');
  for (const s of st) {
    const vlastni = zz.filter((z) => z.stulId === s.id);
    radky.push(`## ${md(s.nazev)}`, '');
    if (!vlastni.length) {
      radky.push('*Zatím bez zápisů.*', '');
      continue;
    }
    let posledniDen = '';
    for (const z of vlastni) {
      const dd = den(String(z.cas));
      if (dd !== posledniDen) {
        radky.push('', `### ${dd.charAt(0).toUpperCase()}${dd.slice(1)}`, '');
        posledniDen = dd;
      }
      radky.push(`- ${hodina(String(z.cas))} – ${radekKroniky(z)}`);
    }
    radky.push('');
  }
  const soubor = `kronika-${kampan.nazev.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'kampan'}.md`;
  return new Response(radky.join('\n').replace(/\n{3,}/g, '\n\n'), {
    headers: {
      'content-type': 'text/markdown; charset=utf-8',
      'content-disposition': `attachment; filename="${soubor}"`,
      'cache-control': 'no-store',
    },
  });
}
