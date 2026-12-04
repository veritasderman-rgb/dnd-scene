import { chyba, json, nahodneId, overitPin, parametr, sql, ulozitSoubor, verejnaUrl, zvysitVerzi } from './_lib.js';

const MAX = 4_300_000; // Vercel pustí tělo požadavku do 4,5 MB

const PRIPONY: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/mp4': 'm4a',
  'audio/x-m4a': 'm4a',
  'audio/aac': 'aac',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/ogg': 'ogg',
};

/** POST /api/upload?id=STUL&druh=scena|zvuk&nazev=…&sirka=&vyska= ; tělo = surová data souboru. */
export async function POST(req: Request) {
  const zamitnuto = overitPin(req);
  if (zamitnuto) return zamitnuto;
  const id = parametr(req, 'id');
  const druh = parametr(req, 'druh');
  if (!id || (druh !== 'scena' && druh !== 'zvuk')) return chyba('Chybí parametry');
  const typ = (req.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  const pripona = PRIPONY[typ];
  if (!pripona) return chyba(`Nepodporovaný typ souboru: ${typ || 'neznámý'}`);
  if (druh === 'scena' && !typ.startsWith('image/')) return chyba('Scéna musí být obrázek');
  if (druh === 'zvuk' && !typ.startsWith('audio/')) return chyba('Zvuk musí být zvukový soubor');

  const data = await req.arrayBuffer();
  if (!data.byteLength) return chyba('Prázdný soubor');
  if (data.byteLength > MAX) return chyba('Soubor je moc velký (max. 4 MB)', 413);

  const db = sql();
  const existuje = await db`SELECT 1 FROM stoly WHERE id = ${id}`;
  if (!existuje.length) return chyba('Stůl neexistuje', 404);

  const klic = `${id}/${druh}/${nahodneId(14)}.${pripona}`;
  await ulozitSoubor(klic, data, typ);
  const url = verejnaUrl(klic);
  const nazev = (parametr(req, 'nazev') || '').slice(0, 200);

  let radek: unknown;
  if (druh === 'scena') {
    const sirka = Number(parametr(req, 'sirka')) || null;
    const vyska = Number(parametr(req, 'vyska')) || null;
    const rows = await db`
      INSERT INTO sceny (stul_id, klic, url, nazev, poradi, sirka, vyska)
      VALUES (${id}, ${klic}, ${url}, ${nazev},
        (SELECT coalesce(max(poradi), -1) + 1 FROM sceny WHERE stul_id = ${id}), ${sirka}, ${vyska})
      RETURNING id, url, nazev, poradi, sirka, vyska`;
    radek = { ...rows[0], id: Number(rows[0].id) };
  } else {
    const rows = await db`
      INSERT INTO zvuky (stul_id, klic, url, nazev) VALUES (${id}, ${klic}, ${url}, ${nazev || 'Zvuk'})
      RETURNING id, url, nazev`;
    radek = { ...rows[0], id: Number(rows[0].id) };
  }
  await zvysitVerzi(id);
  return json(radek);
}
