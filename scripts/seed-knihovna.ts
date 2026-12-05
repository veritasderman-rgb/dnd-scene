/**
 * Naplní sdílenou knihovnu z JSON souborů v data/. Lze spouštět opakovaně (upsert podle druhu a URL).
 *   npx tsx scripts/seed-knihovna.ts
 */
import { config } from 'dotenv';
import { readFileSync, existsSync } from 'node:fs';
import { neon } from '@neondatabase/serverless';

config({ path: '.env.local' });
const sql = neon(process.env.DATABASE_URL!);

interface Radek {
  druh: 'mapa' | 'zeton' | 'animovana' | 'zvuk';
  skryta?: boolean;
  nazev: string;
  url: string;
  nahled: string | null;
  zdroj: string | null;
  autor: string | null;
  licence: string | null;
  stitky: string[];
  mrizka: number | null;
  data: Record<string, unknown>;
}

const radky: Radek[] = [];

if (existsSync('data/knihovna-animovane.json')) {
  const anim = JSON.parse(readFileSync('data/knihovna-animovane.json', 'utf8')) as {
    youtubeId: string; nazev: string; kanal: string; kanalUrl: string; stitky?: string[]; mrizka?: number | null; delkaSek?: number;
  }[];
  for (const a of anim) {
    radky.push({
      druh: 'animovana',
      nazev: a.nazev,
      url: `https://www.youtube.com/watch?v=${a.youtubeId}`,
      nahled: `https://i.ytimg.com/vi/${a.youtubeId}/hqdefault.jpg`,
      zdroj: a.kanalUrl,
      autor: a.kanal,
      licence: 'YouTube – jen vložené přehrávání (embed), video se nestahuje',
      stitky: a.stitky ?? [],
      mrizka: a.mrizka ?? null,
      data: { youtubeId: a.youtubeId, delkaSek: a.delkaSek ?? null },
    });
  }
}

for (const soubor of ['data/knihovna-mapy.json', 'data/knihovna-zetony.json', 'data/knihovna-hudba.json', 'data/knihovna-zvuky.json', 'data/knihovna-dndavid.json', 'data/knihovna-klipy.json']) {
  if (!existsSync(soubor)) continue;
  for (const r of JSON.parse(readFileSync(soubor, 'utf8')) as Radek[]) radky.push(r);
}

await sql`ALTER TABLE knihovna ADD COLUMN IF NOT EXISTS skryta boolean NOT NULL DEFAULT false`;
let n = 0;
for (const r of radky) {
  await sql`
    INSERT INTO knihovna (druh, nazev, url, nahled, zdroj, autor, licence, stitky, mrizka, data, skryta)
    VALUES (${r.druh}, ${r.nazev}, ${r.url}, ${r.nahled}, ${r.zdroj}, ${r.autor}, ${r.licence}, ${r.stitky}, ${r.mrizka}, ${JSON.stringify(r.data ?? {})}::jsonb, ${r.skryta ?? false})
    ON CONFLICT (druh, url) DO UPDATE SET nazev = EXCLUDED.nazev, nahled = EXCLUDED.nahled, zdroj = EXCLUDED.zdroj, autor = EXCLUDED.autor,
      licence = EXCLUDED.licence, stitky = EXCLUDED.stitky, mrizka = EXCLUDED.mrizka, data = EXCLUDED.data, skryta = EXCLUDED.skryta`;
  n++;
}
console.log(`Hotovo: ${n} položek`);
