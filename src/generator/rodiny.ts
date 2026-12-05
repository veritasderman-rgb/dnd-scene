/**
 * „Rodiny“ nepřátel: tematicky soudržné skupiny pro plánovač střetnutí (několik drowů s vůdcem,
 * pavouci s ettercapem, yetiové, ledoví mefiti s mrazovým obrem…). Tvor může patřit do více rodin.
 */

export interface RodinaNepratel {
  id: string;
  nazev: string;
  jmeno: RegExp;
}

export const RODINY: RodinaNepratel[] = [
  /* Podtemno */
  { id: 'drow', nazev: 'Temní elfové', jmeno: /^(Drow|Shadow Elf|Drider)|Giant Spider|Phase Spider/ },
  { id: 'pavouci', nazev: 'Pavoučí doupě', jmeno: /Spider|Ettercap|Drider|Web Zombie|Chelicerae/ },
  { id: 'houby', nazev: 'Houbový porost', jmeno: /Fung|Shrieker|Mush|Void|Duskwilt|Strobing|Mulcher|Myconid/ },
  { id: 'slizy', nazev: 'Slizy a rosoly', jmeno: /Ooze|Jelly|Pudding|Slime|Gelatinous|Skitterhaunt/ },
  { id: 'derro', nazev: 'Šílení derrové', jmeno: /Derro|Dogmole/ },
  { id: 'hlubinni', nazev: 'Obyvatelé hlubin', jmeno: /Duergar|Deep Dwarf|Deep Gnome|Svirfneblin|Pech|Xorn|Gargoyle|Rust Monster|Troglodyte|Mole Lizard/ },
  { id: 'goblinoidi', nazev: 'Goblinoidi', jmeno: /Goblin|Hobgoblin|Bugbear|^Orc\b|Worg/ },
  { id: 'havet', nazev: 'Podzemní havěť', jmeno: /\bRat\b|Giant Rat|Swarm of Rats|Rat King|Ratfolk|\bBat\b|Giant Bat|Swarm of Bats|Vampire Bat|Albino Bat|Stirge|Beetle|Centipede|Piercer|Darkmantle|Giant Lizard|Corpse Worm/ },
  { id: 'obri', nazev: 'Ogři, trollové a obři', jmeno: /Ogre|Troll|Ettin|Cave Giant|Ogrepede/ },
  { id: 'nemrtvi', nazev: 'Ghúlové a nemrtví', jmeno: /Ghoul|Ghast|Darakhul|Web Zombie|Ogrepede|Iron Ghoul/ },
  { id: 'draci', nazev: 'Jeskynní draci a jejich služebníci', jmeno: /Cave Dragon|Cave Drake|Deep Drake|Kobold/ },
  { id: 'aberace', nazev: 'Aberace z hlubin', jmeno: /Grimlock|Gibbering|Grick|Chuul|Cloaker|Aboleth|Otyugh|Roper|Behir|Angler|Bloodsapper|Basilisk|Mimic|Purple Worm|Ankheg/ },
  /* Sever */
  { id: 'vlci', nazev: 'Vlčí smečka', jmeno: /Wolf|Worg|Fenris/ },
  { id: 'medvedi', nazev: 'Medvědi', jmeno: /Bear|Ursa|Bearfolk|Grolar/ },
  { id: 'yeti', nazev: 'Yetiové a sněžné příšery', jmeno: /Yeti|Abominable|Sasquatch|White Ape|Snow Cat|Wendigo/ },
  { id: 'led', nazev: 'Ledoví elementálové a mefiti', jmeno: /Mephit|Ice Elemental|Permafrost|Golem, Ice|Rime Worm|Snow Terror|Frost Mole|Frostveil|Frostjack/ },
  { id: 'obri-led', nazev: 'Mrazoví obři a jejich služebníci', jmeno: /Frost Giant|Snow Giant|Thursir|Jotun|Hill Giant|Stone Giant|Ice Mephit|Winter Wolf|Ice Elemental|Einherjar/ },
  { id: 'draci-led', nazev: 'Bílí draci', jmeno: /White Dragon|Boreal Dragon|Hoarfrost Drake|Wyvern|Rimewing|Ice Mephit/ },
  { id: 'babky', nazev: 'Zimní babice', jmeno: /Hag|Ice Maiden|Aniwye|Snow Hag|Winter Hag|Frostjack|Raven/ },
  { id: 'nemrtvi-led', nazev: 'Mrazoví nemrtví', jmeno: /Chill Haunt|Winterghast|Külmking|Einherjar|Wendigo/ },
  { id: 'cervi', nazev: 'Ledoví červi', jmeno: /Worm|Remorhaz|Glacial Crawler|Ooze, Snow|Iceworm|Behemoth|Akhlut|Crawler/ },
  { id: 'severani', nazev: 'Severští válečníci', jmeno: /Berserker|Wolf Reaver|Bearfolk|^Orc\b|Goblin|Bugbear|Einherjar|Ogre|Ettin|Dire Wolf|^Wolf$/ },
  { id: 'zver', nazev: 'Severská zvěř', jmeno: /Elk|Goat|Raven|Owl|Eagle|Griffon|Roc|Mammoth|Saber|Whale|Tiger|Snow Cat|Rimewing|Boar/ },
];

/** Rodiny tvora: podle názvu, jinak podle typu (`typ:Nemrtvý`), ať funguje i „Vše“. */
export function rodinyTvora(nazev: string, typ: string | null | undefined): string[] {
  const out = RODINY.filter((r) => r.jmeno.test(nazev)).map((r) => r.id);
  if (!out.length) out.push(`typ:${typ || 'jiny'}`);
  return out;
}

export function nazevRodiny(id: string): string {
  const r = RODINY.find((x) => x.id === id);
  if (r) return r.nazev;
  return id.startsWith('typ:') ? id.slice(4) : id;
}

/** Krátký štítek zdroje pro odznak u nepřítele. */
export const ODZNAKY_ZDROJE: Record<string, string> = {
  'srd-2024': 'SRD 5.2',
  'srd-2014': 'SRD 5.1',
  'tob-2023': 'ToB',
  tob2: 'ToB 2',
  tob3: 'ToB 3',
  ccdx: 'CCDX',
  'a5e-mm': 'A5E',
};

export function odznakZdroje(klic: string | null | undefined, zdroj?: string): string {
  if (klic && ODZNAKY_ZDROJE[klic]) return ODZNAKY_ZDROJE[klic];
  return zdroj ? zdroj.slice(0, 8) : 'SRD';
}
