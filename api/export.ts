import { chyba, json, nacistMapu, nacistStul, nahodneId, overitPin, parametr, sql } from './_lib.js';
import type { Mapa, Stul } from '../src/types.js';

interface Zaloha {
  format: 'dnd-scene-zaloha';
  verze: 1;
  exportovano: string;
  stul: Omit<Stul, 'aktivniMapa' | 'mapy' | 'verze'> & { mapy: Mapa[] };
  denik: { cas: string; typ: string; text: string; data: unknown }[];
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
  const { aktivniMapa: _a, mapy: _m, verze: _v, ...zbytek } = stul;
  const zaloha: Zaloha = {
    format: 'dnd-scene-zaloha',
    verze: 1,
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
  for (const m of s.mapy ?? []) {
    const podklad = { ...m.podklad } as Record<string, unknown>;
    delete podklad.klic; // soubor patří původnímu dobrodružství – nesmí se smazat s kopií
    const tokeny = (m.tokeny ?? []).map((t) => ({ ...t, nepritelId: t.nepritelId ? nepritelMapa.get(t.nepritelId) ?? null : null }));
    const r = (await db`INSERT INTO mapy (stul_id, nazev, podklad, mrizka, mlha, tokeny, pohled, steny, dynamika)
      VALUES (${id}, ${m.nazev}, ${JSON.stringify(podklad)}::jsonb, ${JSON.stringify(m.mrizka)}::jsonb, ${JSON.stringify(m.mlha)}::jsonb,
        ${JSON.stringify(tokeny)}::jsonb, ${m.pohled ? JSON.stringify(m.pohled) : null}::jsonb, ${JSON.stringify(m.steny ?? [])}::jsonb,
        ${JSON.stringify(m.dynamika ?? {})}::jsonb) RETURNING id`) as { id: number }[];
    mapaMapa.set(m.id, Number(r[0].id));
  }
  for (const p of s.presety ?? []) {
    const data = { ...p.data };
    if (data.scena) data.scena = scenaMapa.get(data.scena) ?? null;
    if (data.mapa) data.mapa = mapaMapa.get(data.mapa) ?? null;
    await db`INSERT INTO presety (stul_id, nazev, ikona, data, poradi) VALUES (${id}, ${p.nazev}, ${p.ikona}, ${JSON.stringify(data)}::jsonb, ${p.poradi})`;
  }
  for (const h of s.handouty ?? []) await db`INSERT INTO handouty (stul_id, nazev, url, text, poradi) VALUES (${id}, ${h.nazev}, ${h.url}, ${h.text}, ${h.poradi})`;
  for (const d of z.denik ?? []) await db`INSERT INTO denik (stul_id, cas, typ, text, data) VALUES (${id}, ${d.cas}, ${d.typ}, ${d.text}, ${JSON.stringify(d.data ?? {})}::jsonb)`;
  const stav = { ...s.stav, scena: s.stav?.scena ? scenaMapa.get(s.stav.scena) ?? null : null, mapa: s.stav?.mapa ? mapaMapa.get(s.stav.mapa) ?? null : null, handout: { id: null, viditelny: false } };
  await db`UPDATE stoly SET stav = ${JSON.stringify(stav)}::jsonb WHERE id = ${id}`;
  return json({ id });
}
