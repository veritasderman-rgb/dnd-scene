import {
  chyba, json, nacistMapu, nahledYoutube, overitPristup, parametr, prepocitatVyuzitiStolu, pristupKMape, smazatSoubor, smiVidetVse, sql, verejnaMapa,
  youtubeId, zapsatDenik, zvysitVerzi,
} from './_lib.js';
import type { Mapa, TahBoje } from '../src/types.js';
import { sloucitStav, vychoziMrizka } from '../src/types.js';
import { seraditIniciativu } from '../src/odpocty.js';
import { VYCHOZI_RYCHLOST, delkaTrasy, maxPohyb, metryText, novyTah, overitTrasu, poleText, posouditPohyb, posouditTrasu } from '../src/boj/vzdalenost.js';

const bezDiakritiky = (s: string | null | undefined) =>
  (s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();

/**
 * GET /api/mapa?id=MAPA&stul=STUL — celá mapa (mřížka, mlha, žetony). Čte i televize, proto bez přihlášení (u vlastněných dobrodružství bez skrytých žetonů).
 * Bez přístupu PJ je potřeba znát i id dobrodružství, kterému mapa patří (čísla map jdou po sobě).
 */
export async function GET(req: Request) {
  const id = Number(parametr(req, 'id'));
  if (!id) return chyba('Chybí id');
  const mapa = await nacistMapu(id);
  if (!mapa) return chyba('Mapa neexistuje', 404);
  const v = (await sql()`SELECT vlastnik FROM stoly WHERE id = ${mapa.stulId}`) as { vlastnik: string | null }[];
  const jePj = await smiVidetVse(req, mapa.stulId, v[0]?.vlastnik ?? null);
  if (!jePj && parametr(req, 'stul') !== mapa.stulId) return chyba('Mapa neexistuje', 404);
  if (v[0]?.vlastnik && !jePj) return json(verejnaMapa(mapa));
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
   * POST /api/mapa?id=MAPA&akce=pohybHrace  { tokenId, x, y, k, trasa? } — hráč z mobilu posouvá SVŮJ žeton (bez PINu).
   * k = tajný klíč z osobního odkazu hráče. Povoleno jen když PJ zapnul hráčské telefony s pohybem žetonů a token.hrac === id hráče.
   * trasa (nepovinná) = body cesty [[x, y], …] (nejvýš 40, poslední = x, y; první smí být start): pohyb se pak počítá
   * po úsecích (cesta kolem zdí jako na telefonu), jinak vzdušnou čarou od posledního bodu tahu.
   */
  if (akce === 'pohybHrace') {
    const id = Number(parametr(req, 'id'));
    const t = (await req.json().catch(() => /* prázdné nebo neplatné tělo = bez parametrů */ ({}))) as { tokenId?: string; x?: number; y?: number; k?: string; trasa?: unknown };
    const mapa = await nacistMapu(id);
    if (!mapa) return chyba('Mapa neexistuje', 404);
    const st = (await db`SELECT stav->'hraci' AS hraci, stav->'boj' AS boj, stav->'iniciativa' AS iniciativa FROM stoly WHERE id = ${mapa.stulId}`) as {
      hraci: { zapnuto?: boolean; pohybZetonu?: boolean } | null;
      boj: unknown;
      iniciativa: unknown;
    }[];
    if (!st[0]?.hraci?.zapnuto || !st[0].hraci.pohybZetonu) return chyba('Pohyb žetonů hráči není povolený', 403);
    const hrac = (await db`SELECT id, postava, bonusy FROM ucastnici WHERE klic = ${String(t.k || '')} AND stul_id = ${mapa.stulId}`) as {
      id: number;
      postava: string;
      bonusy: Record<string, number> | null;
    }[];
    if (!hrac.length) return chyba('Neplatný odkaz hráče', 403);
    const token = mapa.tokeny.find((k) => k.id === t.tokenId);
    if (!token || String(token.hrac ?? '') !== String(hrac[0].id)) return chyba('Tohle není tvůj žeton', 403);
    const x = Number(t.x), y = Number(t.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return chyba('Neplatná pozice');
    const nx = Math.max(0, Math.min(mapa.podklad.sirka, x));
    const ny = Math.max(0, Math.min(mapa.podklad.vyska, y));
    let trasa: [number, number][] | null = null;
    if (t.trasa !== undefined && t.trasa !== null) {
      trasa = overitTrasu(t.trasa, 40);
      if (!trasa) return chyba('Neplatná trasa');
      const posl = trasa[trasa.length - 1];
      if (Math.abs(posl[0] - x) > 0.5 || Math.abs(posl[1] - y) > 0.5) return chyba('Trasa nekončí v cíli');
      trasa[trasa.length - 1] = [nx, ny];
    }

    // Velká mapa boje: kdo je na tahu a kolik smí ještě ujít
    const stavBoje = sloucitStav({ boj: st[0].boj, iniciativa: st[0].iniciativa } as never);
    const ini = stavBoje.iniciativa;
    const pravidla = stavBoje.boj.pravidla;
    let novaTah: TahBoje | null = null;
    let zbyva: number | null = null;
    if (ini.zapnuta && ini.polozky.length) {
      const serazene = seraditIniciativu(ini.polozky);
      const naTahu = serazene[Math.min(Math.max(0, Math.floor(ini.naTahu)), serazene.length - 1)];
      const jeMuj = Boolean(naTahu && (naTahu.tokenId === token.id || (!naTahu.tokenId && naTahu.hrac && bezDiakritiky(naTahu.nazev) === bezDiakritiky(hrac[0].postava))));
      if (!jeMuj) {
        if (pravidla.hraciJenNaTahu) return chyba('Teď nejsi na tahu', 403);
      } else if (pravidla.hlidatPohyb !== 'vypnuto') {
        const puvodni = stavBoje.boj.tah;
        const tah: TahBoje = puvodni && puvodni.polozkaId === naTahu.id && puvodni.tokenId === token.id ? puvodni : novyTah(naTahu.id, token);
        const rychlost = Number(token.rychlost) || Number(hrac[0].bonusy?.rychlost) || VYCHOZI_RYCHLOST;
        const v = trasa ? posouditTrasu(pravidla, rychlost, mapa.mrizka, tah, trasa) : posouditPohyb(pravidla, rychlost, mapa.mrizka, tah, nx, ny);
        zbyva = maxPohyb(rychlost, mapa.mrizka, v.nove) - v.nove.ujito;
        if (!v.povoleno) return json({ chyba: 'Nad limit pohybu', zbyva: maxPohyb(rychlost, mapa.mrizka, tah) - tah.ujito }, 409);
        novaTah = v.nove;
      }
    }

    const nove = mapa.tokeny.map((k) => (k.id === token.id ? { ...k, x: nx, y: ny } : k));
    await db`UPDATE mapy SET tokeny = ${JSON.stringify(nove)}::jsonb, verze = verze + 1, upraveno = now() WHERE id = ${id}`;
    // poslední přesun: TV a telefony ho na chvíli ukážou (trasa a popisek „4 pole · 6 m“)
    const bodyPohybu: [number, number][] = [[token.x, token.y]];
    for (const b of trasa ?? [[nx, ny]]) {
      const p = bodyPohybu[bodyPohybu.length - 1];
      if (Math.abs(p[0] - b[0]) > 0.5 || Math.abs(p[1] - b[1]) > 0.5) bodyPohybu.push(b);
    }
    const ujito = delkaTrasy(bodyPohybu, mapa.mrizka, pravidla.diagonaly);
    const pohyb = token.skryty
      ? null
      : { id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`, mapaId: id, tokenId: token.id, trasa: bodyPohybu, text: `${poleText(ujito)} · ${metryText(ujito * (mapa.mrizka.stopy || 5))}` };
    // jen dotčené klíče boje (pravidla a tah, které mezitím změnil PJ, zůstanou)
    const zmenaBoje = novaTah ? { tah: novaTah, pohyb } : { pohyb };
    await db`UPDATE stoly SET stav = stav || jsonb_build_object('boj', coalesce(stav->'boj', '{}'::jsonb) || ${JSON.stringify(zmenaBoje)}::jsonb), verze = verze + 1, upraveno = now() WHERE id = ${mapa.stulId}`;
    return json({ ok: true, ujito: novaTah?.ujito ?? null, ...(zbyva != null ? { zbyva } : {}) });
  }

  /**
   * POST /api/mapa?id=MAPA&akce=hpHrace  { tokenId, zmena, k } — hráč si upraví HP SVÉ postavy (zásah −, léčení +), bez PINu.
   * Povoleno jen když PJ zapnul hráčské telefony a hraci.vlastniHp.
   */
  if (akce === 'hpHrace') {
    const id = Number(parametr(req, 'id'));
    const t = (await req.json().catch(() => /* prázdné nebo neplatné tělo = bez parametrů */ ({}))) as { tokenId?: string; zmena?: number; k?: string };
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

  if (akce === 'youtube') {
    const stul = parametr(req, 'stul');
    const zamitnuto = await overitPristup(req, stul);
    if (zamitnuto) return zamitnuto;
    if (!stul) return chyba('Chybí stul');
    const telo = (await req.json().catch(() => /* prázdné nebo neplatné tělo = bez parametrů */ ({}))) as { url?: string; nazev?: string };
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
    const p = await pristupKMape(req, id);
    if (!p.ok) return p.odpoved;
    const rows = (await db`
      INSERT INTO mapy (stul_id, nazev, podklad, mrizka, mlha, tokeny, pohled, steny, dynamika, doplnky)
      SELECT stul_id, nazev || ' (kopie)', podklad - 'klic' - 'velikost', mrizka, mlha, tokeny, pohled, steny, dynamika, doplnky FROM mapy WHERE id = ${id}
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
  const id = Number(parametr(req, 'id'));
  if (!id) return chyba('Chybí id');
  const p = await pristupKMape(req, id);
  if (!p.ok) return p.odpoved;
  const z = (await req.json().catch(() => /* neplatné tělo odmítne validace níže */ null)) as Partial<Mapa> | null;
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
  const id = Number(parametr(req, 'id'));
  if (!id) return chyba('Chybí id');
  const p = await pristupKMape(req, id);
  if (!p.ok) return p.odpoved;
  const db = sql();
  const rows = (await db`DELETE FROM mapy WHERE id = ${id} RETURNING stul_id AS "stulId", podklad`) as {
    stulId: string;
    podklad: { klic?: string };
  }[];
  if (!rows.length) return chyba('Mapa neexistuje', 404);
  if (rows[0].podklad?.klic) await smazatSoubor(rows[0].podklad.klic);
  await db`UPDATE stoly SET stav = stav || '{"mapa": null, "rezim": "scena"}'::jsonb WHERE id = ${rows[0].stulId} AND (stav->>'mapa')::bigint = ${id}`;
  await prepocitatVyuzitiStolu(rows[0].stulId);
  await zvysitVerzi(rows[0].stulId);
  return json({ ok: true });
}
