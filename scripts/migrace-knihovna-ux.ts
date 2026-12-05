/**
 * Aditivní migrace knihovny pro UX: oblíbené, naposledy použité, česká kategorie (chipy), normalizovaný hledací text.
 * Lze spouštět opakovaně:  npx tsx scripts/migrace-knihovna-ux.ts
 * Nové položky ze seed-knihovna.ts dostanou `hledani` triggerem; kategorie se dopočítají opětovným spuštěním tohoto skriptu.
 */
import { config } from 'dotenv';
import { neon } from '@neondatabase/serverless';

config({ path: '.env.local' });
const sql = neon(process.env.DATABASE_URL!);

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Český štítek -> klíčová slova (po normalizaci; do 3 znaků přesná shoda slova, jinak začátek slova). */
const TEMATA: [string, string[]][] = [
  ['Dungeon', ['dungeon', 'kobka', 'krypta', 'crypt', 'catacomb', 'katakomb', 'vezeni', 'prison']],
  ['Jeskyně', ['jeskyn', 'cave', 'cavern', 'underdark', 'mine', 'dul', 'dolech']],
  ['Les', ['les', 'forest', 'wood', 'grove', 'jungle', 'dzungl', 'haj']],
  ['Město', ['mesto', 'city', 'town', 'vesnic', 'village', 'ulice', 'street', 'trh', 'market', 'namesti']],
  ['Hospoda', ['taverna', 'tavern', 'hospoda', 'inn', 'hostinec', 'pub']],
  ['Loď a přístav', ['lod', 'ship', 'pristav', 'harbor', 'harbour', 'dock', 'sailing', 'more', 'sea', 'pobrezi', 'ostrov']],
  ['Hrad a pevnost', ['hrad', 'castle', 'pevnost', 'fort', 'tvrz', 'sidlo', 'manor', 'palac', 'palace']],
  ['Chrám', ['chram', 'temple', 'shrine', 'kostel', 'church', 'katedral', 'cathedral', 'svatyne', 'sacred', 'klaster', 'monaster']],
  ['Ruiny', ['ruin', 'zricenin']],
  ['Hřbitov', ['hrbitov', 'graveyard', 'cemetery', 'hrob', 'mausole']],
  ['Zima a sníh', ['snih', 'snow', 'zima', 'winter', 'ice', 'arctic', 'vanice', 'frozen']],
  ['Poušť', ['pust', 'desert']],
  ['Bažina', ['bazin', 'swamp', 'marsh']],
  ['Hory', ['hory', 'hor', 'mountain', 'vrchol']],
  ['Most', ['most', 'bridge']],
  ['Voda', ['voda', 'river', 'reka', 'lake', 'jezero', 'vodopad', 'waterfall']],
  ['Aréna', ['arena']],
  ['Trůnní sál', ['trunni', 'throne']],
  ['Knihovna', ['knihovn', 'library']],
  ['Láva a oheň', ['lava', 'volcan', 'sopka']],
  ['Sci-fi', ['sci-fi', 'scifi', 'spaceship']],
  ['Boss', ['boss']],
];

const SVETY: [string, string[]][] = [
  ['Bloodborne', ['bloodborne', 'cainhurst']],
  ['Theros', ['theros']],
  ['Ravenloft', ['ravenloft']],
  ['Elden Ring', ['elden ring']],
  ['Japonsko', ['japonsko', 'samurai']],
];

const PREJMENOVAT: Record<string, string> = {
  'zima/sníh': 'Zima a sníh', 'hrad/šlechta': 'Hrad a pevnost', 'noc u ohně': 'Noc u ohně', cestování: 'Cestování', taverna: 'Hospoda', 'netvoři': 'Netvoři',
};
const ZETONY_STITKY: Record<string, string> = {
  beasts: 'Zvířata', undead: 'Nemrtví', dragons: 'Draci', elementals: 'Elementálové', fiends: 'Ďáblové a démoni', aberrations: 'Zrůdy', humanoids: 'Humanoidi',
  'povolání': 'Povolání',
};
const ZETON_KAT: Record<string, string> = { nepritel: 'Nepřátelé', hrac: 'Hrdinové', npc: 'NPC', objekt: 'Objekty' };

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function zhoduje(slova: string[], kw: string) {
  return slova.some((w) => (kw.length <= 3 ? w === kw : w.startsWith(kw)));
}

function kategorie(r: { druh: string; nazev: string; stitky: string[]; data: Record<string, unknown> }): string[] {
  const out = new Set<string>();
  const stitky = r.stitky ?? [];
  const dk = typeof r.data?.kategorie === 'string' ? (r.data.kategorie as string) : '';
  if (r.druh === 'zeton') {
    if (ZETON_KAT[dk]) out.add(ZETON_KAT[dk]);
    for (const s of stitky) if (ZETONY_STITKY[s]) out.add(ZETONY_STITKY[s]);
    return [...out];
  }
  if (r.druh === 'zvuk') {
    if (dk) out.add(PREJMENOVAT[dk] ?? cap(dk));
    return [...out];
  }
  if (dk) out.add(PREJMENOVAT[dk] ?? cap(dk));
  const text = norm(`${r.nazev} ${stitky.join(' ')}`);
  const slova = text.split(/[^a-z0-9-]+/).filter(Boolean);
  for (const [label, kws] of TEMATA) if (kws.some((kw) => zhoduje(slova, norm(kw)))) out.add(label);
  for (const [label, kws] of SVETY) if (kws.some((kw) => text.includes(kw))) out.add(label);
  if (r.druh === 'mapa' || r.druh === 'animovana') {
    if (/s mrizkou|\bgrid\b/.test(text)) out.add('S mřížkou');
    if (/bez mrizky|gridless/.test(text)) out.add('Bez mřížky');
    if (r.druh === 'animovana' && /\binterior\b/.test(text)) out.add('Interiér');
    if (r.druh === 'animovana' && /\bexterior\b/.test(text)) out.add('Exteriér');
  }
  return [...out];
}

await sql`ALTER TABLE knihovna ADD COLUMN IF NOT EXISTS oblibena boolean NOT NULL DEFAULT false`;
await sql`ALTER TABLE knihovna ADD COLUMN IF NOT EXISTS pouzito_kdy timestamptz`;
await sql`ALTER TABLE knihovna ADD COLUMN IF NOT EXISTS kategorie text[] NOT NULL DEFAULT '{}'`;
await sql`ALTER TABLE knihovna ADD COLUMN IF NOT EXISTS hledani text NOT NULL DEFAULT ''`;

await sql`
  CREATE OR REPLACE FUNCTION knihovna_hledani_text(t text) RETURNS text LANGUAGE sql IMMUTABLE AS $f$
    SELECT translate(lower(coalesce(t, '')),
      'áäàâãåčćçďéěëèêíîïìňñóöôòõøřšśťúůüùûýÿžźż',
      'aaaaaaccc' || 'deeeeeiiiinnoooooorssstuuuuuyyzzz')
  $f$`;
await sql`
  CREATE OR REPLACE FUNCTION knihovna_hledani_trg() RETURNS trigger LANGUAGE plpgsql AS $f$
  BEGIN
    NEW.hledani := knihovna_hledani_text(NEW.nazev || ' ' || array_to_string(NEW.stitky, ' ') || ' ' || coalesce(NEW.autor, '') || ' ' || array_to_string(NEW.kategorie, ' '));
    RETURN NEW;
  END $f$`;
await sql`DROP TRIGGER IF EXISTS knihovna_hledani ON knihovna`;
await sql`CREATE TRIGGER knihovna_hledani BEFORE INSERT OR UPDATE OF nazev, stitky, autor, kategorie ON knihovna FOR EACH ROW EXECUTE FUNCTION knihovna_hledani_trg()`;

await sql`CREATE INDEX IF NOT EXISTS knihovna_druh_nazev_idx ON knihovna (druh, nazev)`;
await sql`CREATE INDEX IF NOT EXISTS knihovna_kategorie_idx ON knihovna USING gin (kategorie)`;
await sql`CREATE INDEX IF NOT EXISTS knihovna_oblibena_idx ON knihovna (druh) WHERE oblibena`;
await sql`CREATE INDEX IF NOT EXISTS knihovna_pouzito_idx ON knihovna (pouzito_kdy DESC) WHERE pouzito_kdy IS NOT NULL`;

const rows = (await sql`SELECT id, druh, nazev, stitky, data FROM knihovna`) as { id: number; druh: string; nazev: string; stitky: string[]; data: Record<string, unknown> }[];
let n = 0;
for (const r of rows) {
  const k = kategorie(r);
  await sql`UPDATE knihovna SET kategorie = ${k} WHERE id = ${r.id}`;
  n++;
}
console.log(`Hotovo, kategorie dopočítány u ${n} položek.`);
const top = await sql`SELECT druh, k, count(*)::int n FROM knihovna, unnest(kategorie) k GROUP BY 1,2 ORDER BY 1,3 DESC`;
const bez = await sql`SELECT druh, count(*)::int n FROM knihovna WHERE cardinality(kategorie) = 0 GROUP BY 1`;
console.log(top.map((t) => `${t.druh}/${t.k}:${t.n}`).join(' '));
console.log('bez kategorie', JSON.stringify(bez));
