import { chyba, json, nacistMapu, nacistStul, nahodneId, overitPin, parametr, sql } from './_lib.js';
import type { Mapa, Stul } from '../src/types.js';

interface Zaloha {
  format: 'dnd-scene-zaloha';
  verze: 1 | 2;
  exportovano: string;
  stul: Omit<Stul, 'aktivniMapa' | 'mapy' | 'verze' | 'hraci' | 'kampan'> & { mapy: Mapa[] };
  /** jen pro informaci: kampaň, do které dobrodružství patřilo (při obnovení se členství v kampani neobnovuje) */
  kampan?: { id: string; nazev: string } | null;
  denik: { cas: string; typ: string; text: string; data: unknown }[];
  /** od verze 2: hráči včetně e-mailů (klíče odkazů se při obnovení vygenerují nové), nástěnka, zápisník */
  ucastnici?: { id: number; jmeno: string; postava: string; email: string | null; barva: string; portret: string | null; zeton?: string | null; citat: string; popis: string; bonusy: Record<string, number>; kouzla: string[] }[];
  nastenka?: { karty: unknown[]; nite: unknown[] } | null;
  zapisky?: { autor: string; ucastnikId: number | null; text: string; vytvoreno: string }[];
}

/** GET /api/export?id=STUL — záloha celého dobrodružství jako JSON (soubory zůstávají v úložišti, záloha drží jejich URL). */
export async function GET(req: Request) {
  const zamitnuto = overitPin(req);
  if (zamitnuto) return zamitnuto;
  const id = parametr(req, 'id');
  if (!id) return chyba('Chybí id');
  const stul = await nacistStul(id);
  if (!stul) return chyba('Dobrodružství neexistuje', 404);
  const mapy = await Promise.all(stul.mapy.map((m) => nacistMapu(m.id)));
  const denik = await sql()`SELECT cas, typ, text, data FROM denik WHERE stul_id = ${id} ORDER BY cas`;
  const db = sql();
  const ucastnici = (await db`SELECT id, jmeno, postava, email, barva, portret, zeton, citat, popis, bonusy, kouzla FROM ucastnici WHERE stul_id = ${id} ORDER BY id`) as NonNullable<Zaloha['ucastnici']>;
  const nastenkaR = (await db`SELECT data FROM nastenky WHERE stul_id = ${id}`) as { data: { karty: unknown[]; nite: unknown[] } }[];
  const zapisky = (await db`SELECT autor, ucastnik_id AS "ucastnikId", text, vytvoreno FROM zapisky WHERE stul_id = ${id} ORDER BY vytvoreno`) as NonNullable<Zaloha['zapisky']>;
  const { aktivniMapa: _a, mapy: _m, verze: _v, hraci: _h, kampan, ...zbytek } = stul;
  const zaloha: Zaloha = {
    format: 'dnd-scene-zaloha',
    verze: 2,
    kampan: kampan ? { id: kampan.id, nazev: kampan.nazev } : null,
    ucastnici: ucastnici.map((u) => ({ ...u, id: Number(u.id), bonusy: u.bonusy ?? {}, kouzla: u.kouzla ?? [] })),
    nastenka: nastenkaR[0]?.data ?? null,
    zapisky: zapisky.map((x) => ({ ...x, ucastnikId: x.ucastnikId == null ? null : Number(x.ucastnikId) })),
    exportovano: new Date().toISOString(),
    stul: { ...zbytek, mapy: mapy.filter(Boolean).map((m) => { const { stulId: _s, ...r } = m!; return r; }) },
    denik: denik as Zaloha['denik'],
  };
  const nazevSouboru = `${stul.nazev.normalize('NFD').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '') || 'dobrodruzstvi'}.json`;
  return new Response(JSON.stringify(zaloha, null, 1), {
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'content-disposition': `attachment; filename="${nazevSouboru}"`,
      'cache-control': 'no-store',
    },
  });
}

/**
 * POST /api/export — obnoví zálohu jako NOVÉ dobrodružství (odkazy na soubory se převezmou, nic se nekopíruje).
 * Id scén a map se přečíslují; stav se přemapuje na nová id.
 */
export async function POST(req: Request) {
  const zamitnuto = overitPin(req);
  if (zamitnuto) return zamitnuto;
  const z = (await req.json().catch(() => null)) as Zaloha | null;
  if (!z || z.format !== 'dnd-scene-zaloha' || !z.stul) return chyba('Neplatná záloha');
  const db = sql();
  const s = z.stul;
  const id = nahodneId();
  const scenaMapa = new Map<number, number>();
  const mapaMapa = new Map<number, number>();
  const nepritelMapa = new Map<number, number>();
  await db`INSERT INTO stoly (id, nazev, stav) VALUES (${id}, ${`${s.nazev} (obnoveno)`}, '{}'::jsonb)`;
  for (const sc of s.sceny ?? []) {
    const r = (await db`INSERT INTO sceny (stul_id, klic, url, nazev, poradi, typ, youtube_id, sirka, vyska)
      VALUES (${id}, '', ${sc.url}, ${sc.nazev}, ${sc.poradi}, ${sc.typ ?? 'obrazek'}, ${sc.youtubeId ?? null}, ${sc.sirka}, ${sc.vyska}) RETURNING id`) as { id: number }[];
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
  for (const zp of z.zapisky ?? []) await db`INSERT INTO zapisky (stul_id, autor, ucastnik_id, text, vytvoreno)
    VALUES (${id}, ${zp.autor}, ${zp.ucastnikId != null ? ucastnikMapa.get(zp.ucastnikId) ?? null : null}, ${zp.text}, ${zp.vytvoreno})`;
  for (const m of s.mapy ?? []) {
    const podklad = { ...m.podklad } as Record<string, unknown>;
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
  return json({ id });
}
