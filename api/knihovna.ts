import {
  chyba, json, nacistMapu, nahledYoutube, nahodneId, odhadnoutTyp, overitPin, parametr, PRIPONY_OBRAZKU, rozmeryObrazku,
  sql, stahnout, ulozitSoubor, verejnaUrl, youtubeId, zvysitVerzi,
} from './_lib.js';
import type { KategorieZetonu, PolozkaKnihovny } from '../src/types.js';
import { vychoziMrizka } from '../src/types.js';

/** GET /api/knihovna?druh=mapa|zeton|animovana&q=hledany text — sdílená knihovna volně dostupných map, žetonů a animovaných map. */
export async function GET(req: Request) {
  const druh = parametr(req, 'druh');
  const q = (parametr(req, 'q') || '').trim();
  const vzor = `%${q}%`;
  const rows = await sql()`
    SELECT id, druh, nazev, url, nahled, zdroj, autor, licence, stitky, mrizka, data FROM knihovna
    WHERE (${druh}::text IS NULL OR druh = ${druh})
      AND (${q} = '' OR nazev ILIKE ${vzor} OR array_to_string(stitky, ' ') ILIKE ${vzor} OR coalesce(autor, '') ILIKE ${vzor})
    ORDER BY druh, nazev LIMIT 1000`;
  return json((rows as PolozkaKnihovny[]).map((r) => ({ ...r, id: Number(r.id) })));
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
  const zamitnuto = overitPin(req);
  if (zamitnuto) return zamitnuto;
  const akce = parametr(req, 'akce');
  const telo = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const stul = String(telo.stul || '');
  if (!stul) return chyba('Chybí dobrodružství');
  const db = sql();
  const existuje = await db`SELECT 1 FROM stoly WHERE id = ${stul}`;
  if (!existuje.length) return chyba('Dobrodružství neexistuje', 404);
  const kategorie = (['hrac', 'nepritel', 'npc', 'objekt'].includes(String(telo.kategorie)) ? telo.kategorie : 'nepritel') as KategorieZetonu;

  try {
    if (akce === 'pouzit') {
      const rows = (await db`SELECT * FROM knihovna WHERE id = ${Number(telo.polozka)}`) as PolozkaKnihovny[];
      const p = rows[0];
      if (!p) return chyba('Položka knihovny neexistuje', 404);
      if (p.druh === 'zvuk') {
        const { data, typ } = await stahnout(p.url);
        const pripona = ({ 'audio/mpeg': 'mp3', 'audio/ogg': 'ogg', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/mp4': 'm4a' } as Record<string, string>)[typ]
          || p.url.split('?')[0].split('.').pop() || 'mp3';
        const klic = `${stul}/zvuk/${nahodneId(14)}.${pripona}`;
        await ulozitSoubor(klic, data, typ.startsWith('audio/') ? typ : `audio/${pripona === 'mp3' ? 'mpeg' : pripona}`);
        const r = (await db`INSERT INTO zvuky (stul_id, klic, url, nazev) VALUES (${stul}, ${klic}, ${verejnaUrl(klic)}, ${p.nazev}) RETURNING id`) as { id: number }[];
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
    return chyba(e instanceof Error ? e.message : String(e), 502);
  }
  return chyba('Neznámá akce');
}

function nazevZUrl(url: string) {
  try {
    const posledni = decodeURIComponent(new URL(url).pathname.split('/').pop() || '');
    return posledni.replace(/\.[a-z0-9]+$/i, '').replace(/[-_]+/g, ' ').slice(0, 120) || 'Obrázek';
  } catch {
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
  const db = sql();
  const { data, typ: hlaseny } = await stahnout(url);
  const typ = PRIPONY_OBRAZKU[hlaseny] ? hlaseny : odhadnoutTyp(url);
  const pripona = PRIPONY_OBRAZKU[typ];
  if (!pripona) throw new Error('Odkaz nevede na obrázek');
  const rozmery = rozmeryObrazku(data) ?? { sirka: 0, vyska: 0 };
  const klic = `${stul}/${jako}/${nahodneId(14)}.${pripona}`;
  await ulozitSoubor(klic, data, typ);
  const verejna = verejnaUrl(klic);

  if (jako === 'zeton') {
    const rows = (await db`
      INSERT INTO zetony (stul_id, nazev, url, klic, kategorie) VALUES (${stul}, ${nazev}, ${verejna}, ${klic}, ${kategorie}) RETURNING id`) as { id: number }[];
    return { druh: 'zeton', id: Number(rows[0].id) };
  }
  if (jako === 'handout') {
    const rows = (await db`
      INSERT INTO handouty (stul_id, nazev, url, klic, poradi)
      VALUES (${stul}, ${nazev}, ${verejna}, ${klic}, (SELECT coalesce(max(poradi), -1) + 1 FROM handouty WHERE stul_id = ${stul})) RETURNING id`) as { id: number }[];
    return { druh: 'handout', id: Number(rows[0].id) };
  }
  if (jako === 'scena') {
    const rows = (await db`
      INSERT INTO sceny (stul_id, klic, url, nazev, poradi, sirka, vyska)
      VALUES (${stul}, ${klic}, ${verejna}, ${nazev}, (SELECT coalesce(max(poradi), -1) + 1 FROM sceny WHERE stul_id = ${stul}),
        ${rozmery.sirka || null}, ${rozmery.vyska || null})
      RETURNING id`) as { id: number }[];
    return { druh: 'scena', id: Number(rows[0].id) };
  }
  const podklad = { typ: 'obrazek', url: verejna, klic, sirka: rozmery.sirka || 2000, vyska: rozmery.vyska || 2000 };
  const mrizka = { ...vychoziMrizka, zapnuta: true, velikost: mrizkaPx || vychoziMrizka.velikost };
  const rows = (await db`
    INSERT INTO mapy (stul_id, nazev, podklad, mrizka) VALUES (${stul}, ${nazev}, ${JSON.stringify(podklad)}::jsonb, ${JSON.stringify(mrizka)}::jsonb)
    RETURNING id`) as { id: number }[];
  return { druh: 'mapa', id: Number(rows[0].id), mapa: await nacistMapu(Number(rows[0].id)) };
}
