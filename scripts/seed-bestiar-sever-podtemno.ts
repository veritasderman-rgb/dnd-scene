/**
 * Stvůry severu a Podtemna: aditivní migrace + import z OTEVŘENĚ licencovaných dokumentů Open5e.
 *   npx tsx scripts/seed-bestiar-sever-podtemno.ts
 *
 * - přidá sloupce prostredi (text[]) a zdroj_klic, nic nemaže
 * - označí vhodné stvůry ze SRD 5.2 (prostredi = {sever} / {podtemno})
 * - naimportuje vybrané stvůry z SRD 5.1 (CC BY 4.0) a z knih Kobold Press / EN Publishing (OGL 1.0a)
 * - doplní české názvy z data/bestiar-cz.json
 * Idempotentní (upsert podle klic). NIKDY nepřidávej statbloky z produktů WotC mimo SRD (mind flayer, beholder, umber hulk,
 * hook horror, yuan-ti, githyanki, displacer beast, carrion crawler, slaad, kuo-toa, quaggoth, nic z Rime of the Frostmaiden
 * ani Out of the Abyss) – viz ZAKAZANE níž.
 */
import { config } from 'dotenv';
import { readFileSync } from 'node:fs';
import { neon } from '@neondatabase/serverless';
import type { PolozkaStatbloku, Statblok } from '../src/types.js';

config({ path: '.env.local' });
const sql = neon(process.env.DATABASE_URL!);

/* ------------------------------------------------------------------ zdroje a licence */

interface Zdroj {
  zkratka: string;
  /** text do sloupce zdroj */
  zdroj: string;
  licence: string;
}
const ZDROJE: Record<string, Zdroj> = {
  'srd-2014': { zkratka: 'SRD 5.1', zdroj: 'System Reference Document 5.1 (Wizards of the Coast) přes Open5e', licence: 'CC BY 4.0' },
  'tob-2023': { zkratka: 'ToB', zdroj: 'Tome of Beasts 1 (2023 Edition), Kobold Press / Open Design, přes Open5e', licence: 'OGL 1.0a' },
  tob2: { zkratka: 'ToB2', zdroj: 'Tome of Beasts 2, Kobold Press / Open Design, přes Open5e', licence: 'OGL 1.0a' },
  tob3: { zkratka: 'ToB3', zdroj: 'Tome of Beasts 3, Kobold Press / Open Design, přes Open5e', licence: 'OGL 1.0a' },
  ccdx: { zkratka: 'CC', zdroj: 'Creature Codex, Kobold Press / Open Design, přes Open5e', licence: 'OGL 1.0a' },
  'a5e-mm': { zkratka: 'A5E', zdroj: 'Level Up: Advanced 5th Edition – Monstrous Menagerie, EN Publishing, přes Open5e', licence: 'OGL 1.0a' },
};

type Env = 'sever' | 'podtemno';
/** Vybrané stvůry: dokument -> prostředí -> přesné anglické názvy v Open5e. */
const VYBER: Record<string, Partial<Record<string, string[]>>> = {
  'srd-2014': {
    'sever,podtemno': ['Orc'],
    podtemno: ['Drow', 'Duergar', 'Deep Gnome (Svirfneblin)', 'Shrieker', 'Swarm of Beetles'],
  },
  'tob-2023': {
    sever: ['Ice Maiden', 'Rime Worm', 'Rime Worm Grub', 'Bearfolk', 'Frostveil', 'Son of Fenris', 'Einherjar', 'Thursir', 'Wolf Reaver Dwarf', 'Jotun', 'White Ape'],
    podtemno: ['Darakhul', 'Iron Ghoul', 'Angler Worm', 'Dogmole', 'Cave Dragon Wyrmling', 'Young Cave Dragon', 'Adult Cave Dragon', 'Ancient Cave Dragon', 'Deep Drake', 'Chelicerae', 'Ghostwalk Spider', 'Corrupting Ooze', 'Skitterhaunt', 'Rat King', 'Ratfolk', 'Spider of Leng'],
  },
  tob2: {
    sever: ['Boreal Dragon Wyrmling', 'Young Boreal Dragon', 'Adult Boreal Dragon', 'Ancient Boreal Dragon', 'Hoarfrost Drake', 'Frost Mole', 'Giant Snow Beetle', 'Glacier Behemoth', 'Chill Haunt', 'Winterghast', 'Ice Elemental', 'Cryoceros', 'Akhlut', 'Aniwye', 'Sasquatch', 'Snow Giant', 'Snow Terror'],
    podtemno: ['Cave Drake', 'Cave Giant Shaman', 'Derro Explorer', 'Derro Guard', 'Derro Shadowseeker', 'Deep Troll', 'Mineral Ooze', 'Amber Ooze', 'Sapphire Jelly', 'Ogrepede', 'Corpse Worm', 'Web Zombie', 'Bloodsapper', 'Strobing Fungus'],
  },
  tob3: {
    sever: ['Elemental, Permafrost', 'Frostjack', 'Glacial Crawler', 'Golem, Ice', 'Grolar Bear', 'Grolar Bear Alpha', 'Hag, Floe', 'Iceworm', 'Ooze, Snow', 'Malmbjorn'],
    podtemno: ['Cave Mimic', 'Derro, Abysswalker', 'Derro, Hellforged', 'Derro, Voidwarped', 'Fungi, Duskwilt', 'Fungi, Mulcher', 'Fungi, Mush Marcher', 'Fungi, Void Fungus', 'Ooze, Scintillating', 'Stone-Eater Slime', 'Giant Mole Lizard'],
  },
  ccdx: {
    sever: ['Ursa Polaris', 'Wendigo', 'Snow Cat', 'Rimewing', 'Snow Hag', 'Külmking', 'Bearfolk Chieftain'],
    podtemno: ['Crypt Spider', 'Giant Albino Bat', 'Giant Vampire Bat', 'Cave Giant', 'Pech', 'Pech Lithlord', 'Shadow Ooze', 'Foxfire Ooze', 'Purple Slime', 'Ruby Ooze', 'Darakhul High Priestess'],
  },
  'a5e-mm': {
    sever: ['Yeti', 'Abominable Snowman', 'Ice Worm', 'Winter Hag', 'Frost Giant Jarl', 'Cave Bear'],
    podtemno: ['Shadow Elf Warrior', 'Shadow Elf Champion Warrior', 'Shadow Elf High Priest', 'Shadow Elf Mage', 'Shadow Elf Spellcaster Drider', 'Deep Dwarf Soldier', 'Troglodyte', 'Cave Troll', 'Piercer', 'Elder Black Pudding', 'Ur-Otyugh'],
  },
};

/** Pojistka: produkty WotC mimo SRD (product identity) se nikdy neimportují, ani omylem přes seznam výš. */
const ZAKAZANE = /mind flayer|illithid|beholder|gauth|spectator|death tyrant|umber hulk|hook horror|yuan-ti|githyanki|githzerai|displacer beast|carrion crawler|slaad|kuo-toa|quaggoth|grell|nothic|neogi|intellect devourer|xvart|rime of the frostmaiden|out of the abyss/i;

/* ------------------------------------------------------------------ SRD 5.2: označení stvůr (prostředí) */

const SEVER_52 = [
  'Frost Giant', 'Hill Giant', 'Stone Giant', 'Winter Wolf', 'Remorhaz', 'Ice Mephit', 'Mammoth', 'Polar Bear', 'Black Bear', 'Brown Bear',
  'Saber-Toothed Tiger', 'White Dragon Wyrmling', 'Young White Dragon', 'Adult White Dragon', 'Ancient White Dragon', 'Wolf', 'Dire Wolf', 'Worg',
  'Elk', 'Giant Elk', 'Killer Whale', 'Owlbear', 'Troll', 'Ogre', 'Ettin', 'Giant Eagle', 'Griffon', 'Wyvern', 'Werebear', 'Berserker',
  'Goblin Warrior', 'Goblin Boss', 'Goblin Minion', 'Bugbear Warrior', 'Giant Goat', 'Roc', 'Giant Owl', 'Raven', 'Swarm of Ravens',
];
const PODTEMNO_52 = [
  'Aboleth', 'Ankheg', 'Basilisk', 'Behir', 'Black Pudding', 'Chuul', 'Cloaker', 'Darkmantle', 'Drider', 'Ettercap', 'Gelatinous Cube',
  'Gibbering Mouther', 'Gray Ooze', 'Grick', 'Grimlock', 'Giant Spider', 'Giant Wolf Spider', 'Phase Spider', 'Spider', 'Giant Centipede',
  'Swarm of Bats', 'Bat', 'Giant Bat', 'Violet Fungus', 'Shrieker Fungus', 'Ochre Jelly', 'Otyugh', 'Purple Worm', 'Roper', 'Rust Monster', 'Troll',
  'Ogre', 'Ettin', 'Mimic', 'Giant Fire Beetle', 'Giant Rat', 'Swarm of Rats', 'Rat', 'Stirge', 'Giant Lizard', 'Kobold Warrior', 'Goblin Warrior',
  'Goblin Boss', 'Goblin Minion', 'Hobgoblin Warrior', 'Hobgoblin Captain', 'Bugbear Warrior', 'Bugbear Stalker', 'Ghoul', 'Ghast', 'Xorn',
  'Gargoyle',
];

/* ------------------------------------------------------------------ převod statbloku (stejná logika jako seed-bestiar.ts) */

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
  const rychlost = Object.entries(c.speed ?? {})
    .filter(([k, v]) => k !== 'unit' && k !== 'hover' && typeof v === 'number' && v)
    .map(([k, v]) => (k === 'walk' ? `${v} ft.` : `${k} ${v} ft.`))
    .join(', ') + (c.speed?.hover ? ' (hover)' : '');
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
    // statblocky 2014 nemají iniciativu: odvodí se z Obratnosti
    iniciativa: c.initiative_bonus ?? Math.floor(((a.dexterity ?? 10) - 10) / 2),
    rysy: ((c.traits ?? []) as O5[]).map((t) => ({ nazev: t.name, popis: t.desc })),
    akce: podle('ACTION'),
    bonusoveAkce: podle('BONUS_ACTION'),
    reakce: podle('REACTION'),
    legendarniAkce: podle('LEGENDARY_ACTION'),
  };
}

/* ------------------------------------------------------------------ 1) schéma (aditivní) */

await sql`ALTER TABLE bestiar ADD COLUMN IF NOT EXISTS prostredi text[] NOT NULL DEFAULT '{}'`;
await sql`ALTER TABLE bestiar ADD COLUMN IF NOT EXISTS zdroj_klic text`;
await sql`CREATE INDEX IF NOT EXISTS bestiar_prostredi_idx ON bestiar USING gin (prostredi)`;
await sql`UPDATE bestiar SET zdroj_klic = 'srd-2024' WHERE zdroj_klic IS NULL AND klic LIKE 'srd-2024\_%'`;

/* ------------------------------------------------------------------ 2) označení SRD 5.2 */

const sever52 = SEVER_52;
const podtemno52 = PODTEMNO_52;
for (const [env, jmena] of [['sever', sever52], ['podtemno', podtemno52]] as [Env, string[]][]) {
  const r = (await sql`
    UPDATE bestiar SET prostredi = array_append(prostredi, ${env})
    WHERE klic LIKE 'srd-2024\_%' AND nazev = ANY(${jmena}::text[]) AND NOT (${env} = ANY(prostredi))
    RETURNING klic`) as unknown[];
  console.log(`SRD 5.2: ${r.length} nově označeno „${env}“`);
}

/* ------------------------------------------------------------------ 3) import z otevřených dokumentů */

const cz = JSON.parse(readFileSync(new URL('../data/bestiar-cz.json', import.meta.url), 'utf8')) as Record<string, string>;
const souhrn: Record<string, number> = {};
let celkem = 0;
for (const [dok, skupiny] of Object.entries(VYBER)) {
  const zdroj = ZDROJE[dok];
  // celý dokument (stránkovaně), vybere se podle názvu
  const podleNazvu = new Map<string, O5>();
  let url: string | null = `https://api.open5e.com/v2/creatures/?document__key=${dok}&limit=100`;
  while (url) {
    const r: O5 = await (await fetch(url)).json();
    for (const c of r.results as O5[]) podleNazvu.set(c.name, c);
    url = r.next;
  }
  for (const [envy, jmena] of Object.entries(skupiny)) {
    const prostredi = envy.split(',');
    for (const jmeno of jmena ?? []) {
      const c = podleNazvu.get(jmeno);
      if (!c) { console.warn(`!! ${dok}: „${jmeno}“ v Open5e není`); continue; }
      if (ZAKAZANE.test(c.name)) { console.warn(`!! přeskočeno (zakázané): ${c.name}`); continue; }
      if (c.document?.key !== dok) { console.warn(`!! ${c.name}: nesedí dokument ${c.document?.key}`); continue; }
      const s = prevest(c);
      await sql`
        INSERT INTO bestiar (klic, nazev, nazev_cz, typ, velikost, cr, ac, hp, hp_vzorec, staty, zdroj, licence, prostredi, zdroj_klic)
        VALUES (${c.key}, ${c.name}, ${cz[c.key] ?? null}, ${s.typ}, ${s.velikost}, ${s.cr}, ${s.ac}, ${s.hp}, ${s.hpVzorec}, ${JSON.stringify(s)}::jsonb,
          ${zdroj.zdroj}, ${zdroj.licence}, ${prostredi}::text[], ${dok})
        ON CONFLICT (klic) DO UPDATE SET nazev = EXCLUDED.nazev, nazev_cz = coalesce(EXCLUDED.nazev_cz, bestiar.nazev_cz), typ = EXCLUDED.typ,
          velikost = EXCLUDED.velikost, cr = EXCLUDED.cr, ac = EXCLUDED.ac, hp = EXCLUDED.hp, hp_vzorec = EXCLUDED.hp_vzorec, staty = EXCLUDED.staty,
          zdroj = EXCLUDED.zdroj, licence = EXCLUDED.licence, prostredi = EXCLUDED.prostredi, zdroj_klic = EXCLUDED.zdroj_klic`;
      souhrn[`${dok}:${envy}`] = (souhrn[`${dok}:${envy}`] ?? 0) + 1;
      celkem++;
    }
  }
}
console.log('Importováno:', souhrn, `celkem ${celkem}`);

/* ------------------------------------------------------------------ 4) české názvy (jen kde chybí, nic nepřepisuje) */

const klice = Object.keys(cz);
const nazvy = klice.map((k) => cz[k]);
const r = (await sql`
  UPDATE bestiar b SET nazev_cz = v.cz FROM (SELECT unnest(${klice}::text[]) AS klic, unnest(${nazvy}::text[]) AS cz) v
  WHERE b.klic = v.klic AND b.nazev_cz IS NULL RETURNING b.klic`) as unknown[];
console.log(`Doplněno českých názvů: ${r.length}`);
const stav = await sql`SELECT unnest(prostredi) AS prostredi, count(*)::int FROM bestiar GROUP BY 1`;
console.log('Stav v DB:', stav);
