import { chyba, detekovatTyp, json, kontrolaKvoty, nacistMapu, nahodneId, overitPristup, parametr, rozmeryNahravky, sql, typSedi, ulozitSoubor, verejnaUrl, zapsatSoubor, zvysitVerzi } from './_lib.js';
import { vychoziMrizka } from '../src/types.js';

const MAX = 4_300_000; // Vercel pustí tělo požadavku do 4,5 MB

// SVG tu schválně není: může nést skript a soubory leží na veřejné adrese (aplikace SVG před nahráním převádí na PNG nebo JPEG)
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

/**
 * POST /api/upload?id=STUL&druh=scena|zvuk|mapa|zeton&nazev=…&sirka=&vyska=[&kategorie=] ; tělo = surová data souboru.
 * Typ se ověřuje podle obsahu, rozměry se čtou ze souboru (sirka a vyska jsou jen záloha).
 * mapa: vytvoří novou mapu s tímto obrázkem jako podkladem; zeton: uloží žeton do palety dobrodružství.
 */
export async function POST(req: Request) {
  const id = parametr(req, 'id');
  const zamitnuto = await overitPristup(req, id);
  if (zamitnuto) return zamitnuto;
  const druh = parametr(req, 'druh');
  if (!id || !druh || !['scena', 'zvuk', 'mapa', 'zeton', 'handout'].includes(druh)) return chyba('Chybí parametry');
  const typ = (req.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  const pripona = PRIPONY[typ];
  if (!pripona) return chyba(`Nepodporovaný typ souboru: ${typ || 'neznámý'}`);
  if (druh !== 'zvuk' && !typ.startsWith('image/')) return chyba('Musí to být obrázek');
  if (druh === 'zvuk' && !typ.startsWith('audio/')) return chyba('Zvuk musí být zvukový soubor');

  const data = await req.arrayBuffer();
  if (!data.byteLength) return chyba('Prázdný soubor');
  if (data.byteLength > MAX) return chyba('Soubor je moc velký (max. 4 MB)', 413);
  if (!typSedi(typ, detekovatTyp(data))) return chyba(`Obsah souboru neodpovídá typu ${typ}`, 415);
  const rozmery = druh === 'zvuk' ? null : rozmeryNahravky(data, parametr(req, 'sirka'), parametr(req, 'vyska'));

  // kvóta úložiště vlastníka dobrodružství (původní dobrodružství bez vlastníka kvótu nemají)
  const plno = await kontrolaKvoty(id, data.byteLength);
  if (plno) return plno;
  const velikost = data.byteLength;

  const klic = `${id}/${druh}/${nahodneId(14)}.${pripona}`;
  await ulozitSoubor(klic, data, typ);
  const radek = await zapsatSoubor(id, velikost, () => vlozitRadek(req, { id, druh, klic, velikost, rozmery }));
  await zvysitVerzi(id);
  return json(radek);
}

/** Vloží řádek o souboru, který už leží v úložišti, a vrátí ho pro klienta. */
async function vlozitRadek(req: Request, { id, druh, klic, velikost, rozmery }: {
  id: string; druh: string; klic: string; velikost: number; rozmery: ReturnType<typeof rozmeryNahravky>;
}): Promise<unknown> {
  const db = sql();
  const url = verejnaUrl(klic);
  const nazev = (parametr(req, 'nazev') || '').slice(0, 200);

  let radek: unknown;
  if (druh === 'mapa') {
    const { sirka, vyska } = rozmery ?? { sirka: 2000, vyska: 2000 };
    const podklad = { typ: 'obrazek', url, klic, sirka, vyska, velikost };
    const rows = (await db`
      INSERT INTO mapy (stul_id, nazev, podklad, mrizka)
      VALUES (${id}, ${nazev || 'Mapa'}, ${JSON.stringify(podklad)}::jsonb, ${JSON.stringify(vychoziMrizka)}::jsonb)
      RETURNING id`) as { id: number }[];
    radek = await nacistMapu(Number(rows[0].id));
  } else if (druh === 'handout') {
    const rows = await db`
      INSERT INTO handouty (stul_id, nazev, url, klic, poradi, velikost)
      VALUES (${id}, ${nazev || 'Handout'}, ${url}, ${klic}, (SELECT coalesce(max(poradi), -1) + 1 FROM handouty WHERE stul_id = ${id}), ${velikost})
      RETURNING id, nazev, url, text, poradi`;
    radek = { ...rows[0], id: Number(rows[0].id) };
  } else if (druh === 'zeton') {
    const k = parametr(req, 'kategorie');
    // 'postava' = obrázek hráčského žetonu / portrétu: uloží se (kvůli úklidu souborů při smazání dobrodružství), ale v paletě se neukazuje
    const kategorie = k && ['hrac', 'nepritel', 'npc', 'objekt', 'postava'].includes(k) ? k : 'nepritel';
    // tvar=puvodni: značka v adrese (úložiště ji ignoruje); mapa pak žeton nekreslí do kruhu, ale v původním tvaru
    const urlZetonu = parametr(req, 'tvar') === 'puvodni' ? `${url}?tvar=puvodni` : url;
    const rows = await db`
      INSERT INTO zetony (stul_id, nazev, url, klic, kategorie, velikost) VALUES (${id}, ${nazev || 'Žeton'}, ${urlZetonu}, ${klic}, ${kategorie}, ${velikost})
      RETURNING id, nazev, url, kategorie`;
    radek = { ...rows[0], id: Number(rows[0].id) };
  } else if (druh === 'scena') {
    const { sirka, vyska } = rozmery ?? { sirka: null, vyska: null };
    const rows = await db`
      INSERT INTO sceny (stul_id, klic, url, nazev, poradi, sirka, vyska, velikost)
      VALUES (${id}, ${klic}, ${url}, ${nazev},
        (SELECT coalesce(max(poradi), -1) + 1 FROM sceny WHERE stul_id = ${id}), ${sirka}, ${vyska}, ${velikost})
      RETURNING id, url, nazev, poradi, sirka, vyska`;
    radek = { ...rows[0], id: Number(rows[0].id) };
  } else {
    const rows = await db`
      INSERT INTO zvuky (stul_id, klic, url, nazev, velikost) VALUES (${id}, ${klic}, ${url}, ${nazev || 'Zvuk'}, ${velikost})
      RETURNING id, url, nazev`;
    radek = { ...rows[0], id: Number(rows[0].id) };
  }
  return radek;
}
