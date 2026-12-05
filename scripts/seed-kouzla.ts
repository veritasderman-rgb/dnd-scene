/** Naplní tabulku kouzla kouzly ze SRD 5.2 (CC BY 4.0) přes Open5e.  npx tsx scripts/seed-kouzla.ts */
import { config } from 'dotenv';
import { neon } from '@neondatabase/serverless';
config({ path: '.env.local', quiet: true });
const sql = neon(process.env.DATABASE_URL!);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type O = any;
const SKOLA: Record<string, string> = {
  abjuration: 'Odvrhávání', conjuration: 'Vyvolávání', divination: 'Věštění', enchantment: 'Očarování', evocation: 'Zaklínání',
  illusion: 'Iluze', necromancy: 'Nekromancie', transmutation: 'Přeměňování',
};
let url: string | null = 'https://api.open5e.com/v2/spells/?document__key=srd-2024&limit=100';
let n = 0;
while (url) {
  const r: O = await (await fetch(url)).json();
  for (const s of r.results as O[]) {
    const data = {
      nazev: s.name, uroven: s.level, skola: SKOLA[s.school?.key] ?? s.school?.name ?? '', skolaKlic: s.school?.key ?? '',
      sesilani: s.casting_time, dosah: s.range_text ?? '', slozky: [s.verbal && 'V', s.somatic && 'S', s.material && 'M'].filter(Boolean).join(', '),
      material: s.material_specified ?? '', trvani: s.duration ?? '', koncentrace: !!s.concentration, ritual: !!s.ritual,
      popis: s.desc ?? '', vyssiUrovne: s.higher_level ?? '', zachrana: s.saving_throw_ability ?? '', utok: !!s.attack_roll,
      zraneni: s.damage_roll ?? '', typyZraneni: (s.damage_types ?? []).join(', '),
      tvar: s.shape_type ?? null, velikostTvaru: s.shape_size ?? null, povolani: (s.classes ?? []).map((c: O) => c.name ?? c.key ?? c),
    };
    await sql`INSERT INTO kouzla (klic, nazev, uroven, skola, data, zdroj, licence)
      VALUES (${s.key}, ${s.name}, ${s.level}, ${data.skola}, ${JSON.stringify(data)}::jsonb, 'System Reference Document 5.2 (Wizards of the Coast) přes Open5e', 'CC BY 4.0')
      ON CONFLICT (klic) DO UPDATE SET nazev = EXCLUDED.nazev, uroven = EXCLUDED.uroven, skola = EXCLUDED.skola, data = EXCLUDED.data`;
    n++;
  }
  url = r.next;
}
console.log(`Hotovo: ${n} kouzel`);
