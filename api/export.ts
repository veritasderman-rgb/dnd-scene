import { randomBytes } from 'node:crypto';
import {
  chyba, json, nacistMapu, nacistSoubor, nacistStul, nahodneId, overitPristupKampan, overitPuvod, parametr, pristupKeStulu, smazatSoubor, sql,
  stejne, ucetZPozadavku, ulozitSoukromySoubor,
} from './_lib.js';
import type { Mapa, Stul } from '../src/types.js';

interface Zaloha {
  format: 'dnd-scene-zaloha';
  verze: 1 | 2;
  exportovano: string;
  stul: Omit<Stul, 'aktivniMapa' | 'mapy' | 'verze' | 'hraci' | 'kampan'> & { mapy: Mapa[] };
  /** kampaň, do které dobrodružství patřilo; při obnovení se dobrodružství do ní vrátí, pokud kampaň ještě existuje */
  kampan?: { id: string; nazev: string } | null;
  /** identita členů družiny (pro přiřazení žetonů hráčů při obnovení do kampaně) */
  druzina?: { id: number; jmeno: string; postava: string }[];
  denik: { cas: string; typ: string; text: string; data: unknown }[];
  /** od verze 2: hráči včetně e-mailů (klíče odkazů se při obnovení vygenerují nové), nástěnka, zápisník */
  ucastnici?: { id: number; jmeno: string; postava: string; email: string | null; barva: string; portret: string | null; zeton?: string | null; citat: string; popis: string; bonusy: Record<string, number>; kouzla: string[] }[];
  nastenka?: { karty: unknown[]; nite: unknown[] } | null;
  zapisky?: { autor: string; ucastnikId: number | null; text: string; vytvoreno: string }[];
}

/** Sestaví zálohu celého dobrodružství (soubory zůstávají v úložišti, záloha drží jejich URL). */
async function sestavitZalohu(id: string): Promise<{ zaloha: Zaloha; nazev: string; verze: number } | null> {
  const stul = await nacistStul(id);
  if (!stul) return null;
  const mapy = await Promise.all(stul.mapy.map((m) => nacistMapu(m.id)));
  const db = sql();
  const denik = await db`SELECT cas, typ, text, data FROM denik WHERE stul_id = ${id} ORDER BY cas`;
  const ucastnici = (await db`SELECT id, jmeno, postava, email, barva, portret, zeton, citat, popis, bonusy, kouzla FROM ucastnici WHERE stul_id = ${id} ORDER BY id`) as NonNullable<Zaloha['ucastnici']>;
  const nastenkaR = (await db`SELECT data FROM nastenky WHERE stul_id = ${id}`) as { data: { karty: unknown[]; nite: unknown[] } }[];
  const zapisky = (await db`SELECT autor, ucastnik_id AS "ucastnikId", text, vytvoreno FROM zapisky WHERE stul_id = ${id} ORDER BY vytvoreno`) as NonNullable<Zaloha['zapisky']>;
  const { aktivniMapa: _a, mapy: _m, verze, hraci: _h, kampan, ...zbytek } = stul;
  const zaloha: Zaloha = {
    format: 'dnd-scene-zaloha',
    verze: 2,
    kampan: kampan ? { id: kampan.id, nazev: kampan.nazev } : null,
    druzina: kampan
      ? ((await db`SELECT id, jmeno, postava FROM ucastnici WHERE kampan_id = ${kampan.id} ORDER BY id`) as { id: number; jmeno: string; postava: string }[]).map((u) => ({ id: Number(u.id), jmeno: u.jmeno, postava: u.postava ?? '' }))
      : undefined,
    ucastnici: ucastnici.map((u) => ({ ...u, id: Number(u.id), bonusy: u.bonusy ?? {}, kouzla: u.kouzla ?? [] })),
    nastenka: nastenkaR[0]?.data ?? null,
    zapisky: zapisky.map((x) => ({ ...x, ucastnikId: x.ucastnikId == null ? null : Number(x.ucastnikId) })),
    exportovano: new Date().toISOString(),
    stul: { ...zbytek, mapy: mapy.filter(Boolean).map((m) => { const { stulId: _s, ...r } = m!; return r; }) },
    denik: denik as Zaloha['denik'],
  };
  return { zaloha, nazev: stul.nazev, verze };
}

function nazevSouboru(nazev: string, pripona = '') {
  return `${nazev.normalize('NFD').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '') || 'dobrodruzstvi'}${pripona}.json`;
}

function souborJson(text: string | ArrayBuffer, nazev: string) {
  return new Response(text, {
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'content-disposition': `attachment; filename="${nazev}"`,
      'cache-control': 'no-store',
    },
  });
}

/* ================================================================== zálohy v úložišti */

const MAX_RUCNICH = 20;
const DENNICH = 7;
const TYDENNICH = 4;
const DEN_MS = 24 * 3600 * 1000;

interface RadekZalohy { id: number; vytvoreno: string; druh: 'auto' | 'rucni'; velikost: number; klic: string; verze_stolu: number; popis: string }

/** Uloží zálohu dobrodružství do úložiště (klíč s 32 náhodnými bajty – bucket je veřejně čitelný, klíč se nikdy neposílá ven). */
async function vytvoritZalohu(stulId: string, druh: 'auto' | 'rucni', popis = ''): Promise<{ id: number; velikost: number } | null> {
  const z = await sestavitZalohu(stulId);
  if (!z) return null;
  const text = JSON.stringify(z.zaloha);
  const cas = new Date().toISOString().replace(/[:.]/g, '-');
  const klic = `zalohy/${stulId}/${cas}-${randomBytes(32).toString('hex')}.json`;
  await ulozitSoukromySoubor(klic, text, 'application/json; charset=utf-8');
  const velikost = Buffer.byteLength(text);
  const r = (await sql()`INSERT INTO zalohy (stul_id, druh, velikost, klic, verze_stolu, popis)
    VALUES (${stulId}, ${druh}, ${velikost}, ${klic}, ${z.verze}, ${popis.slice(0, 200)}) RETURNING id`) as { id: number }[];
  await procistit(stulId);
  return { id: Number(r[0].id), velikost };
}

/** ISO týden (rok-týden) pro retenci týdenních záloh. */
function tyden(d: Date) {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const den = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - den);
  const zacatek = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return `${t.getUTCFullYear()}-${Math.ceil(((t.getTime() - zacatek.getTime()) / DEN_MS + 1) / 7)}`;
}

/**
 * Retence: ruční – posledních 20; automatické – nejnovější záloha z každého z posledních 7 dní (se zálohou)
 * a k tomu nejnovější záloha z každého ze 4 předchozích týdnů. Ostatní se smažou i se souborem.
 */
async function procistit(stulId: string) {
  const db = sql();
  const vse = (await db`SELECT id, vytvoreno, druh, klic FROM zalohy WHERE stul_id = ${stulId} ORDER BY vytvoreno DESC, id DESC`) as Pick<RadekZalohy, 'id' | 'vytvoreno' | 'druh' | 'klic'>[];
  const smazat: typeof vse = [];
  vse.filter((z) => z.druh === 'rucni').slice(MAX_RUCNICH).forEach((z) => smazat.push(z));
  const dny = new Set<string>();
  const tydnyDennich = new Set<string>();
  const tydny = new Set<string>();
  for (const z of vse.filter((x) => x.druh === 'auto')) {
    const d = new Date(z.vytvoreno);
    const den = d.toISOString().slice(0, 10);
    const t = tyden(d);
    if (dny.has(den)) { smazat.push(z); continue; }
    if (dny.size < DENNICH) { dny.add(den); tydnyDennich.add(t); continue; }
    if (tydnyDennich.has(t) || tydny.has(t)) { smazat.push(z); continue; }
    if (tydny.size < TYDENNICH) { tydny.add(t); continue; }
    smazat.push(z);
  }
  if (!smazat.length) return 0;
  const ids = smazat.map((z) => Number(z.id));
  await db`DELETE FROM zalohy WHERE id = ANY(${ids}::bigint[])`;
  await Promise.all(smazat.map((z) => smazatSoubor(z.klic)));
  return smazat.length;
}
/* ================================================================== GET */

/**
 * GET /api/export?id=STUL — stažení zálohy (JSON).
 * GET /api/export?akce=zalohy&id=STUL — seznam uložených záloh (+ líná automatická záloha, když je poslední starší než 24 h).
 * GET /api/export?akce=stahnout&id=STUL&zaloha=ID — stažení uložené zálohy.
 * GET /api/export?akce=cron — denní automatické zálohy (Vercel Cron, hlavička Authorization: Bearer CRON_SECRET).
 */
export async function GET(req: Request) {
  const akce = parametr(req, 'akce');
  if (akce === 'cron') return cron(req);
  const id = parametr(req, 'id');
  if (!id) return chyba('Chybí id');
  const p = await pristupKeStulu(req, id);
  if (!p.ok) return p.odpoved;
  if (akce === 'zalohy') {
    await pojistka(id).catch((err) => { console.error('Pojistná záloha před výpisem záloh selhala', err); return null; });
    return json(await seznamZaloh(id));
  }
  if (akce === 'stahnout') {
    const r = await najitZalohu(id, parametr(req, 'zaloha'));
    if (!r) return chyba('Záloha neexistuje', 404);
    const nazev = (await sql()`SELECT nazev FROM stoly WHERE id = ${id}`) as { nazev: string }[];
    const data = await nacistSoubor(r.klic);
    return souborJson(data, nazevSouboru(nazev[0]?.nazev ?? '', `-${new Date(r.vytvoreno).toISOString().slice(0, 10)}`));
  }
  if (akce) return chyba('Neznámá akce');
  const z = await sestavitZalohu(id);
  if (!z) return chyba('Dobrodružství neexistuje', 404);
  return souborJson(JSON.stringify(z.zaloha, null, 1), nazevSouboru(z.nazev));
}

async function seznamZaloh(stulId: string) {
  const rows = (await sql()`SELECT id, vytvoreno, druh, velikost, verze_stolu, popis FROM zalohy WHERE stul_id = ${stulId} ORDER BY vytvoreno DESC, id DESC`) as Omit<RadekZalohy, 'klic'>[];
  // klíč v úložišti se ven nikdy neposílá
  return rows.map((r) => ({ id: Number(r.id), vytvoreno: r.vytvoreno, druh: r.druh, velikost: Number(r.velikost), verzeStolu: Number(r.verze_stolu), popis: r.popis }));
}

async function najitZalohu(stulId: string, zaloha: string | null) {
  if (!zaloha || !/^\d{1,18}$/.test(zaloha)) return null;
  const r = (await sql()`SELECT id, vytvoreno, druh, klic FROM zalohy WHERE id = ${zaloha} AND stul_id = ${stulId}`) as Pick<RadekZalohy, 'id' | 'vytvoreno' | 'druh' | 'klic'>[];
  return r[0] ?? null;
}

/** Změnilo se dobrodružství od poslední automatické zálohy (a je starší než `stari` ms)? */
async function potrebujeZalohu(stulId: string, stariMs: number) {
  const r = (await sql()`
    SELECT s.verze, s.upraveno, z.vytvoreno AS posledni, z.verze_stolu AS "verzeZalohy", coalesce(u.host, false) AS host
    FROM stoly s LEFT JOIN ucty u ON u.id = s.vlastnik LEFT JOIN LATERAL (SELECT vytvoreno, verze_stolu FROM zalohy WHERE stul_id = s.id AND druh = 'auto' ORDER BY vytvoreno DESC LIMIT 1) z ON true
    WHERE s.id = ${stulId}`) as { verze: number; upraveno: string | null; posledni: string | null; verzeZalohy: number | null; host: boolean }[];
  const x = r[0];
  if (!x || x.host) return false;
  if (!x.posledni) return true;
  if (Date.now() - new Date(x.posledni).getTime() < stariMs) return false;
  return Number(x.verze) !== Number(x.verzeZalohy) || (x.upraveno != null && new Date(x.upraveno) > new Date(x.posledni));
}

/** Líná automatická záloha: poslední je starší než 24 h a dobrodružství se od ní změnilo (funguje i bez cronu). */
async function pojistka(stulId: string) {
  if (await potrebujeZalohu(stulId, DEN_MS)) return vytvoritZalohu(stulId, 'auto', 'Automatická záloha');
  return null;
}

/**
 * Vercel Cron: zálohuje dobrodružství změněná od jejich poslední automatické zálohy (nejdéle nezálohovaná první),
 * po ~8 s skončí (zbytek dožene další běh). Bez CRON_SECRET odmítá.
 * Volitelně ?jen=STUL (jen jedno dobrodružství) a ?max=N.
 */
async function cron(req: Request) {
  const tajemstvi = process.env.CRON_SECRET;
  const h = req.headers.get('authorization') || '';
  if (!tajemstvi || !stejne(h, `Bearer ${tajemstvi}`)) return chyba('Neoprávněno', 401);
  const zacatek = Date.now();
  const jen = parametr(req, 'jen');
  const max = Math.min(500, Math.max(1, Number(parametr(req, 'max')) || 200));
  const kandidati = (await sql()`
    SELECT s.id FROM stoly s
    LEFT JOIN LATERAL (SELECT vytvoreno, verze_stolu FROM zalohy WHERE stul_id = s.id AND druh = 'auto' ORDER BY vytvoreno DESC LIMIT 1) z ON true
    WHERE (${jen}::text IS NULL OR s.id = ${jen})
      AND NOT EXISTS (SELECT 1 FROM ucty u WHERE u.id = s.vlastnik AND u.host)
      AND (z.vytvoreno IS NULL OR s.verze <> z.verze_stolu OR s.upraveno > z.vytvoreno)
    ORDER BY z.vytvoreno ASC NULLS FIRST, s.upraveno ASC
    LIMIT ${max}`) as { id: string }[];
  const hotovo: string[] = [];
  const chyby: string[] = [];
  for (const k of kandidati) {
    if (Date.now() - zacatek > 8000) break;
    try {
      await vytvoritZalohu(k.id, 'auto', 'Automatická záloha');
      hotovo.push(k.id);
    } catch (e) {
      chyby.push(`${k.id}: ${String(e).slice(0, 120)}`);
    }
  }
  // úklid prošlých hostů (vyzkoušení bez registrace), pokud modul ukázky existuje
  let hosteSmazano: unknown = null;
  if (!jen) {
    try {
      const m = (await import('./_ukazka.js')) as { smazatProsleHosty?: (max: number) => Promise<unknown> };
      if (typeof m.smazatProsleHosty === 'function') hosteSmazano = await m.smazatProsleHosty(50);
    } catch (e) {
      chyby.push(`hosté: ${String(e).slice(0, 120)}`);
    }
  }
  return json({ ok: true, kandidatu: kandidati.length, zalohovano: hotovo.length, zbyva: kandidati.length - hotovo.length - chyby.length, chyby, hosteSmazano });
}

/* ================================================================== POST */

/**
 * POST /api/export — obnoví nahranou zálohu jako NOVÉ dobrodružství přihlášeného účtu.
 * POST /api/export?akce=zalohovat&id=STUL — ruční záloha do úložiště (max. 20, nejstarší se mažou).
 * POST /api/export?akce=pojistka&id=STUL — líná automatická záloha (při otevření ovladače).
 * POST /api/export?akce=obnovit&id=STUL&zaloha=ID — obnoví uloženou zálohu jako nové dobrodružství (stejný účet a kampaň).
 */
export async function POST(req: Request) {
  const akce = parametr(req, 'akce');
  if (akce) {
    const id = parametr(req, 'id');
    const p = await pristupKeStulu(req, id);
    if (!p.ok) return p.odpoved;
    const stulId = id!;
    if (akce === 'zalohovat') {
      const telo = (await req.json().catch(() => /* prázdné nebo neplatné tělo = bez parametrů */ ({}))) as { popis?: unknown };
      const r = await vytvoritZalohu(stulId, 'rucni', String(telo?.popis ?? '').trim() || 'Ruční záloha');
      if (!r) return chyba('Dobrodružství neexistuje', 404);
      return json({ ok: true, ...r, zalohy: await seznamZaloh(stulId) });
    }
    if (akce === 'pojistka') {
      const r = await pojistka(stulId);
      return json({ ok: true, zalohovano: Boolean(r) });
    }
    if (akce === 'obnovit') {
      const r = await najitZalohu(stulId, parametr(req, 'zaloha'));
      if (!r) return chyba('Záloha neexistuje', 404);
      const z = JSON.parse(new TextDecoder().decode(await nacistSoubor(r.klic))) as Zaloha;
      const puvodni = (await sql()`SELECT vlastnik, kampan_id AS "kampanId" FROM stoly WHERE id = ${stulId}`) as { vlastnik: string | null; kampanId: string | null }[];
      // nové dobrodružství patří stejnému účtu jako původní (u původních bez vlastníka přihlášenému účtu, jinak zůstane bez vlastníka)
      const vlastnik = puvodni[0]?.vlastnik ?? p.ucet?.id ?? null;
      const kampanOk = async (kampanId: string) => kampanId === puvodni[0]?.kampanId || !(await overitPristupKampan(req, kampanId));
      return obnovit(z, vlastnik, kampanOk, ' (obnoveno ze zálohy)');
    }
    return chyba('Neznámá akce');
  }
  const puvod = overitPuvod(req);
  if (puvod) return puvod;
  // obnovené dobrodružství je nové → patří přihlášenému účtu
  const ucet = await ucetZPozadavku(req);
  if (!ucet) return json({ chyba: 'Pro obnovení zálohy se přihlaste', prihlaseni: true }, 401);
  const z = (await req.json().catch(() => /* neplatné tělo odmítne validace níže */ null)) as Zaloha | null;
  return obnovit(z, ucet.id, async (kampanId) => !(await overitPristupKampan(req, kampanId)));
}

/** DELETE /api/export?id=STUL&zaloha=ID — smaže uloženou zálohu i se souborem. */
export async function DELETE(req: Request) {
  const id = parametr(req, 'id');
  const p = await pristupKeStulu(req, id);
  if (!p.ok) return p.odpoved;
  const r = await najitZalohu(id!, parametr(req, 'zaloha'));
  if (!r) return chyba('Záloha neexistuje', 404);
  await sql()`DELETE FROM zalohy WHERE id = ${r.id}`;
  await smazatSoubor(r.klic);
  return json({ ok: true });
}

/** Obnoví zálohu jako NOVÉ dobrodružství (odkazy na soubory se převezmou, nic se nekopíruje); id se přečíslují. */
async function obnovit(z: Zaloha | null, vlastnik: string | null, kampanOk: (kampanId: string) => Promise<boolean>, pripona = ' (obnoveno)') {
  if (!z || z.format !== 'dnd-scene-zaloha' || !z.stul) return chyba('Neplatná záloha');
  const db = sql();
  const s = z.stul;
  const id = nahodneId();
  const scenaMapa = new Map<number, number>();
  const mapaMapa = new Map<number, number>();
  const nepritelMapa = new Map<number, number>();
  // kampaň: pokud existuje, obnovené dobrodružství se do ní vrátí (družinu nezakládáme znovu)
  // do kampaně jen tehdy, když k ní má účet přístup
  const kampanR = z.kampan?.id && (await kampanOk(z.kampan.id)) ? ((await db`SELECT id, nazev FROM kampane WHERE id = ${z.kampan.id}`) as { id: string; nazev: string }[]) : [];
  const kampan = kampanR[0] ?? null;
  const druzinaDb = kampan ? ((await db`SELECT id, jmeno, postava FROM ucastnici WHERE kampan_id = ${kampan.id} ORDER BY id`) as { id: number; jmeno: string; postava: string }[]) : [];
  const maDruzinu = druzinaDb.length > 0;
  const zalohaDruzina = new Set((z.druzina ?? []).map((d) => Number(d.id)));
  /** člen družiny v záloze, který už v kampani existuje: nevkládá se znovu, žetony se přemapují na existujícího člena */
  const existujici = new Map<number, number>();
  if (maDruzinu) {
    for (const u of z.ucastnici ?? []) {
      // záloha bez seznamu družiny (starší): za členy se berou všichni hráči zálohy
      if (z.druzina && !zalohaDruzina.has(Number(u.id))) continue;
      const shoda = druzinaDb.find((d) => d.jmeno === u.jmeno && (d.postava ?? '') === (u.postava ?? ''));
      existujici.set(Number(u.id), shoda ? Number(shoda.id) : -1);
    }
  }
  await db`INSERT INTO stoly (id, nazev, stav, kampan_id, vlastnik) VALUES (${id}, ${`${s.nazev}${pripona}`.slice(0, 200)}, '{}'::jsonb, ${kampan ? kampan.id : null}, ${vlastnik})`;
  for (const sc of s.sceny ?? []) {
    const r = (await db`INSERT INTO sceny (stul_id, klic, url, nazev, poradi, typ, youtube_id, video, sirka, vyska)
      VALUES (${id}, '', ${sc.url}, ${sc.nazev}, ${sc.poradi}, ${sc.typ ?? 'obrazek'}, ${sc.youtubeId ?? null}, ${sc.video ?? null}, ${sc.sirka}, ${sc.vyska}) RETURNING id`) as { id: number }[];
    scenaMapa.set(sc.id, Number(r[0].id));
  }
  for (const zv of s.zvuky ?? []) await db`INSERT INTO zvuky (stul_id, klic, url, nazev) VALUES (${id}, '', ${zv.url}, ${zv.nazev})`;
  for (const zt of s.zetony ?? []) await db`INSERT INTO zetony (stul_id, nazev, url, kategorie) VALUES (${id}, ${zt.nazev}, ${zt.url}, ${zt.kategorie})`;
  for (const n of s.nepratele ?? []) {
    const r = (await db`INSERT INTO nepratele (stul_id, nazev, zaklad, uprava, staty, obrazek, kategorie, poznamky)
      VALUES (${id}, ${n.nazev}, ${n.zaklad}, ${n.uprava}, ${JSON.stringify(n.staty)}::jsonb, ${n.obrazek}, ${n.kategorie}, ${n.poznamky ?? ''}) RETURNING id`) as { id: number }[];
    nepritelMapa.set(n.id, Number(r[0].id));
  }
  const ucastnikMapa = new Map<number, number>();
  for (const u of z.ucastnici ?? []) {
    if (existujici.has(Number(u.id))) {
      const e = existujici.get(Number(u.id))!;
      if (e > 0) ucastnikMapa.set(Number(u.id), e);
      continue;
    }
    const r = (await db`INSERT INTO ucastnici (stul_id, jmeno, postava, email, klic, barva, portret, zeton, citat, popis, bonusy, kouzla)
      VALUES (${id}, ${u.jmeno}, ${u.postava ?? ''}, ${u.email ?? null}, ${crypto.randomUUID().replace(/-/g, '')}, ${u.barva ?? '#d8b25a'},
        ${u.portret ?? null}, ${u.zeton ?? null}, ${u.citat ?? ''}, ${u.popis ?? ''}, ${JSON.stringify(u.bonusy ?? {})}::jsonb, ${JSON.stringify(u.kouzla ?? [])}::jsonb) RETURNING id`) as { id: number }[];
    ucastnikMapa.set(u.id, Number(r[0].id));
  }
  const npcMapa = new Map<number, number>();
  for (const n of s.npc ?? []) {
    const r = (await db`INSERT INTO npc (stul_id, jmeno, obrazek, klic, popis, vztah, poznamky, nepritel_id, poradi)
      VALUES (${id}, ${n.jmeno}, ${n.obrazek}, '', ${n.popis ?? ''}, ${n.vztah ?? ''}, ${n.poznamky ?? ''},
        ${n.nepritelId ? nepritelMapa.get(n.nepritelId) ?? null : null}, ${n.poradi ?? 0}) RETURNING id`) as { id: number }[];
    npcMapa.set(n.id, Number(r[0].id));
  }
  for (const c of s.cutsceny ?? []) await db`INSERT INTO cutsceny (stul_id, nazev, ikona, kroky, poradi) VALUES (${id}, ${c.nazev}, ${c.ikona ?? '🎬'}, ${JSON.stringify(c.kroky ?? [])}::jsonb, ${c.poradi ?? 0})`;
  for (const h of s.zahady ?? []) await db`INSERT INTO zahady (stul_id, nazev, typ, zadani, napovedy, reseni, obrazek, poznamky, poradi)
    VALUES (${id}, ${h.nazev}, ${h.typ}, ${h.zadani ?? ''}, ${JSON.stringify(h.napovedy ?? [])}::jsonb, ${h.reseni ?? ''}, ${h.obrazek ?? null}, ${h.poznamky ?? ''}, ${h.poradi ?? 0})`;
  for (const sada of s.sadyNepratel ?? []) {
    const polozky = (sada.polozky ?? []).filter((p) => nepritelMapa.has(p.nepritelId)).map((p) => ({ ...p, nepritelId: nepritelMapa.get(p.nepritelId)! }));
    await db`INSERT INTO sady_nepratel (stul_id, nazev, polozky) VALUES (${id}, ${sada.nazev}, ${JSON.stringify(polozky)}::jsonb)`;
  }
  if (z.nastenka) {
    const karty = (z.nastenka.karty as { typ?: string; ref?: number | null }[]).map((k) => (k.typ === 'npc' && k.ref != null ? { ...k, ref: npcMapa.get(k.ref) ?? null } : k));
    await db`INSERT INTO nastenky (stul_id, data, verze) VALUES (${id}, ${JSON.stringify({ karty, nite: z.nastenka.nite ?? [] })}::jsonb, 1)`;
  }
  for (const zp of z.zapisky ?? []) {
    // v kampani zápisník sdílí všechna dobrodružství: co už v kampani je (stejný autor, text a čas), se nezdvojuje
    if (kampan) {
      const uz = (await db`SELECT 1 FROM zapisky zz JOIN stoly ss ON ss.id = zz.stul_id
        WHERE ss.kampan_id = ${kampan.id} AND zz.autor = ${zp.autor} AND zz.text = ${zp.text} AND date_trunc('milliseconds', zz.vytvoreno) = date_trunc('milliseconds', ${zp.vytvoreno}::timestamptz) LIMIT 1`) as unknown[];
      if (uz.length) continue;
    }
    await db`INSERT INTO zapisky (stul_id, autor, ucastnik_id, text, vytvoreno)
    VALUES (${id}, ${zp.autor}, ${zp.ucastnikId != null ? ucastnikMapa.get(zp.ucastnikId) ?? null : null}, ${zp.text}, ${zp.vytvoreno})`;
  }
  for (const m of s.mapy ?? []) {
    const podklad = { ...m.podklad } as Record<string, unknown>;
    delete podklad.velikost;
    delete podklad.klic; // soubor patří původnímu dobrodružství – nesmí se smazat s kopií
    const tokeny = (m.tokeny ?? []).map((t) => ({
      ...t,
      nepritelId: t.nepritelId ? nepritelMapa.get(t.nepritelId) ?? null : null,
      hrac: t.hrac && ucastnikMapa.has(Number(t.hrac)) ? String(ucastnikMapa.get(Number(t.hrac))) : null,
    }));
    const r = (await db`INSERT INTO mapy (stul_id, nazev, podklad, mrizka, mlha, tokeny, pohled, steny, dynamika, doplnky)
      VALUES (${id}, ${m.nazev}, ${JSON.stringify(podklad)}::jsonb, ${JSON.stringify(m.mrizka)}::jsonb, ${JSON.stringify(m.mlha)}::jsonb,
        ${JSON.stringify(tokeny)}::jsonb, ${m.pohled ? JSON.stringify(m.pohled) : null}::jsonb, ${JSON.stringify(m.steny ?? [])}::jsonb,
        ${JSON.stringify(m.dynamika ?? {})}::jsonb, ${JSON.stringify(m.doplnky ?? {})}::jsonb) RETURNING id`) as { id: number }[];
    mapaMapa.set(m.id, Number(r[0].id));
  }
  for (const p of s.presety ?? []) {
    const data = { ...p.data };
    if (data.scena) data.scena = scenaMapa.get(data.scena) ?? null;
    if (data.mapa) data.mapa = mapaMapa.get(data.mapa) ?? null;
    await db`INSERT INTO presety (stul_id, nazev, ikona, data, poradi) VALUES (${id}, ${p.nazev}, ${p.ikona}, ${JSON.stringify(data)}::jsonb, ${p.poradi})`;
  }
  for (const sc of s.scenare ?? []) {
    const kroky = (sc.kroky ?? []).map((k) => ({
      ...k,
      stav: { ...k.stav, ...(k.stav?.scena ? { scena: scenaMapa.get(k.stav.scena) ?? null } : {}), ...(k.stav?.mapa ? { mapa: mapaMapa.get(k.stav.mapa) ?? null } : {}) },
      npc: k.npc ? npcMapa.get(k.npc) ?? null : null,
      handout: null, cutscena: null, zahada: null,
      sadaNepratel: null,
    }));
    await db`INSERT INTO scenare (stul_id, nazev, kroky, poradi) VALUES (${id}, ${sc.nazev}, ${JSON.stringify(kroky)}::jsonb, ${sc.poradi ?? 0})`;
  }
  for (const h of s.handouty ?? []) await db`INSERT INTO handouty (stul_id, nazev, url, text, poradi) VALUES (${id}, ${h.nazev}, ${h.url}, ${h.text}, ${h.poradi})`;
  for (const d of z.denik ?? []) await db`INSERT INTO denik (stul_id, cas, typ, text, data) VALUES (${id}, ${d.cas}, ${d.typ}, ${d.text}, ${JSON.stringify(d.data ?? {})}::jsonb)`;
  const stav = { ...s.stav, scena: s.stav?.scena ? scenaMapa.get(s.stav.scena) ?? null : null, mapa: s.stav?.mapa ? mapaMapa.get(s.stav.mapa) ?? null : null, handout: { id: null, viditelny: false }, zahada: { id: null, viditelna: false }, npc: { id: null, viditelny: false } };
  await db`UPDATE stoly SET stav = ${JSON.stringify(stav)}::jsonb WHERE id = ${id}`;
  if (kampan) await db`UPDATE kampane SET upraveno = now() WHERE id = ${kampan.id}`;
  return json({ id, kampan: kampan ? kampan.id : null, kampanNazev: kampan ? kampan.nazev : null });
}
