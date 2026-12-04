/**
 * Naplní tabulku bestiar nestvůrami ze SRD 5.2 (CC BY 4.0) přes Open5e API.
 *   npx tsx scripts/seed-bestiar.ts
 */
import { config } from 'dotenv';
import { neon } from '@neondatabase/serverless';
import type { PolozkaStatbloku, Statblok } from '../src/types.js';

config({ path: '.env.local' });
const sql = neon(process.env.DATABASE_URL!);

const VELIKOST: Record<string, string> = { tiny: 'Drobná', small: 'Malá', medium: 'Střední', large: 'Velká', huge: 'Obrovská', gargantuan: 'Gigantická' };
const TYP: Record<string, string> = {
  aberration: 'Zrůda', beast: 'Zvíře', celestial: 'Nebešťan', construct: 'Výtvor', dragon: 'Drak', elemental: 'Elementál', fey: 'Víla',
  fiend: 'Běs', giant: 'Obr', humanoid: 'Humanoid', monstrosity: 'Nestvůra', ooze: 'Sliz', plant: 'Rostlina', undead: 'Nemrtvý', swarm: 'Roj',
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type O5 = any;

function seznam(o: Record<string, number> | null | undefined, zkratky: Record<string, string> = {}) {
  if (!o) return '';
  return Object.entries(o).filter(([, v]) => v != null).map(([k, v]) => `${zkratky[k] ?? k.replace(/_/g, ' ')} ${v >= 0 ? '+' : ''}${v}`).join(', ');
}

function prevest(c: O5): Statblok {
  const a = c.ability_scores ?? {};
  const rychlost = Object.entries(c.speed ?? {}).filter(([k, v]) => k !== 'unit' && v).map(([k, v]) => (k === 'walk' ? `${v} ft.` : `${k} ${v} ft.`)).join(', ');
  const ri = c.resistances_and_immunities ?? {};
  const odolnosti = [
    ri.damage_vulnerabilities_display && `Zranitelnost: ${ri.damage_vulnerabilities_display}`,
    ri.damage_resistances_display && `Odolnost: ${ri.damage_resistances_display}`,
    ri.damage_immunities_display && `Imunita: ${ri.damage_immunities_display}`,
    ri.condition_immunities_display && `Imunita vůči stavům: ${ri.condition_immunities_display}`,
  ].filter(Boolean).join('; ');
  const smysly = [
    c.darkvision_range && `vidění ve tmě ${c.darkvision_range} ft.`,
    c.blindsight_range && `slepecký smysl ${c.blindsight_range} ft.`,
    c.tremorsense_range && `vnímání otřesů ${c.tremorsense_range} ft.`,
    c.truesight_range && `pravdivé vidění ${c.truesight_range} ft.`,
    c.passive_perception != null && `pasivní Vnímání ${c.passive_perception}`,
  ].filter(Boolean).join(', ');
  const akce = (c.actions ?? []) as O5[];
  const podle = (typ: string) => akce.filter((x) => (x.action_type || 'ACTION') === typ).map((x): PolozkaStatbloku => ({ nazev: x.name, popis: x.desc }));
  return {
    nazev: c.name,
    velikost: VELIKOST[c.size?.key] ?? c.size?.name ?? '',
    typ: TYP[c.type?.key] ?? c.type?.name ?? '',
    presvedceni: c.alignment ?? '',
    ac: c.armor_class ?? 10,
    acPopis: c.armor_detail ?? '',
    hp: c.hit_points ?? 1,
    hpVzorec: c.hit_dice ?? '',
    rychlost,
    vlastnosti: { sil: a.strength ?? 10, obr: a.dexterity ?? 10, odl: a.constitution ?? 10, int: a.intelligence ?? 10, mou: a.wisdom ?? 10, cha: a.charisma ?? 10 },
    zachrany: seznam(c.saving_throws, { strength: 'Sil', dexterity: 'Obr', constitution: 'Odl', intelligence: 'Int', wisdom: 'Mou', charisma: 'Cha' }),
    dovednosti: seznam(c.skill_bonuses),
    odolnosti,
    smysly,
    jazyky: c.languages?.as_string ?? '',
    cr: c.challenge_rating ?? 0,
    xp: c.experience_points ?? 0,
    iniciativa: c.initiative_bonus ?? Math.floor(((a.dexterity ?? 10) - 10) / 2),
    rysy: ((c.traits ?? []) as O5[]).map((t) => ({ nazev: t.name, popis: t.desc })),
    akce: podle('ACTION'),
    bonusoveAkce: podle('BONUS_ACTION'),
    reakce: podle('REACTION'),
    legendarniAkce: podle('LEGENDARY_ACTION'),
  };
}

let url: string | null = 'https://api.open5e.com/v2/creatures/?document__key=srd-2024&limit=100';
let n = 0;
while (url) {
  const r: O5 = await (await fetch(url)).json();
  for (const c of r.results as O5[]) {
    const s = prevest(c);
    await sql`
      INSERT INTO bestiar (klic, nazev, typ, velikost, cr, ac, hp, hp_vzorec, staty, zdroj, licence)
      VALUES (${c.key}, ${c.name}, ${s.typ}, ${s.velikost}, ${s.cr}, ${s.ac}, ${s.hp}, ${s.hpVzorec}, ${JSON.stringify(s)}::jsonb,
        'System Reference Document 5.2 (Wizards of the Coast) přes Open5e', 'CC BY 4.0')
      ON CONFLICT (klic) DO UPDATE SET nazev = EXCLUDED.nazev, typ = EXCLUDED.typ, velikost = EXCLUDED.velikost, cr = EXCLUDED.cr,
        ac = EXCLUDED.ac, hp = EXCLUDED.hp, hp_vzorec = EXCLUDED.hp_vzorec, staty = EXCLUDED.staty`;
    n++;
  }
  url = r.next;
}
console.log(`Hotovo: ${n} nestvůr`);
