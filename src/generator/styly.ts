/** Styly dungeonu: tvar místností, paleta a typy nepřátel, které se do nich hodí. */

export type StylId = 'krypta' | 'jeskyne' | 'tvrz' | 'chram' | 'doly' | 'kanaly' | 'ruiny' | 'podtemno' | 'ledova';

/** Prostředí nepřátel podle značek v bestiáři. */
export type ProstrediNepratel = 'sever' | 'podtemno';

export type TvarDungeonu = 'obdelniky' | 'jeskyne' | 'symetricky';

/** Nestvůra ze SRD se hodí, když sedí typ (česky, jak je v bestiáři) a/nebo anglický název. */
export interface PravidloNepratel {
  typy?: string[];
  jmena?: RegExp;
}

export interface PaletaStylu {
  /** pevná hornina / les mimo chodby */
  okoli: string;
  okoliSvetle: string;
  /** podlaha – základní tóny */
  podlaha: string[];
  /** spáry mezi kameny */
  spara: string;
  /** barva zdi (linka obrysu) */
  zed: string;
  zedSvetla: string;
  /** akcent (oheň, voda, mech…) */
  akcent: string;
}

export interface StylDungeonu {
  id: StylId;
  nazev: string;
  popis: string;
  tvar: TvarDungeonu;
  /** rozsah stran obdélníkových místností v políčkách */
  mistnost: [number, number];
  /** výchozí šířka chodeb */
  sirkaChodby: 1 | 2 | 3;
  /** jak moc se chodby kroutí (šum v ceně cesty) */
  klikatost: number;
  okolniSvetlo: number;
  paleta: PaletaStylu;
  nepratele: PravidloNepratel[];
  /** popis vhodných nepřátel pro UI */
  popisNepratel: string;
  /** styl bere nepřátele výhradně z bestiáře podle této značky prostředí (místo pravidel výše) */
  prostredi?: ProstrediNepratel;
  /** další tvorové ze značek prostředí, kteří se do stylu hodí (k pravidlům výše) */
  dodatky?: { prostredi: ProstrediNepratel; jmena?: RegExp; maxCr?: number }[];
  /** styl má vlastní nebezpečí prostředí (skryté značky) */
  nebezpeci?: boolean;
}

export const STYLY: StylDungeonu[] = [
  {
    id: 'krypta',
    nazev: 'Krypta',
    popis: 'Pohřební komory, sarkofágy, sloupy a kosti.',
    tvar: 'obdelniky',
    mistnost: [3, 7],
    sirkaChodby: 1,
    klikatost: 0.25,
    okolniSvetlo: 0.2,
    paleta: {
      okoli: '#15130f',
      okoliSvetle: '#2a2620',
      podlaha: ['#6d675d', '#625c52', '#77716a', '#5a554c'],
      spara: '#2c2823',
      zed: '#1a1714',
      zedSvetla: '#8a8174',
      akcent: '#9fd36a',
    },
    nepratele: [{ typy: ['Nemrtvý'] }, { jmena: /Ghoul|Ghast|Swarm of Rats|Rat\b|Cultist|Gargoyle|Swarm of Bats|Giant Spider/ }],
    popisNepratel: 'nemrtví, ghúlové, krysy, kultisté',
  },
  {
    id: 'jeskyne',
    nazev: 'Jeskyně',
    popis: 'Organické jeskyně propojené tunely, krápníky a balvany.',
    tvar: 'jeskyne',
    mistnost: [4, 9],
    sirkaChodby: 2,
    klikatost: 1.2,
    okolniSvetlo: 0.15,
    paleta: {
      okoli: '#17140f',
      okoliSvetle: '#2c261d',
      podlaha: ['#6b5c48', '#5e5140', '#76674f', '#55493a'],
      spara: '#2e271e',
      zed: '#1b1712',
      zedSvetla: '#8d7b62',
      akcent: '#6ec3c9',
    },
    nepratele: [
      { typy: ['Zvíře'], jmena: /Spider|Bat|Rat|Bear|Wolf|Centipede|Lizard|Beetle|Toad|Frog|Scorpion|Snake|Badger|Weasel|Ape|Boar|Hyena|Constrictor/ },
      { typy: ['Nestvůra'], jmena: /Owlbear|Ankheg|Bulette|Basilisk|Ettercap|Phase Spider|Rust Monster|Stirge|Mimic|Darkmantle|Drider|Death Dog|Manticore|Werewolf|Wererat|Hydra|Behir|Purple Worm|Remorhaz|Minotaur/ },
      { typy: ['Zrůda'] },
      { typy: ['Víla'], jmena: /Goblin|Bugbear|Hobgoblin|Worg/ },
      { typy: ['Sliz'] },
      { typy: ['Obr'], jmena: /Ogre|Troll|Ettin|Hill Giant/ },
      { typy: ['Rostlina'], jmena: /Fungus|Shrieker/ },
    ],
    popisNepratel: 'zvířata, nestvůry, zrůdy, skřeti, slizy, drobní tvorové z Podtemna',
    dodatky: [{ prostredi: 'podtemno', maxCr: 3 }],
  },
  {
    id: 'tvrz',
    nazev: 'Tvrz/hrad',
    popis: 'Síně, kasárna, sklady a hodovní stoly.',
    tvar: 'obdelniky',
    mistnost: [4, 9],
    sirkaChodby: 2,
    klikatost: 0.15,
    okolniSvetlo: 0.25,
    paleta: {
      okoli: '#141210',
      okoliSvetle: '#2b2621',
      podlaha: ['#7a7064', '#6e655a', '#857a6c', '#655c52'],
      spara: '#2f2a25',
      zed: '#191613',
      zedSvetla: '#9b8f7e',
      akcent: '#e0a040',
    },
    nepratele: [
      { typy: ['Humanoid'], jmena: /Bandit|Guard|Knight|Veteran|Warrior|Scout|Mage|Tough|Spy|Berserker|Noble|Priest|Gladiator|Assassin|Captain/ },
      { typy: ['Víla'], jmena: /Goblin|Hobgoblin|Bugbear|Worg/ },
      { typy: ['Obr'], jmena: /Ogre|Ettin|Troll/ },
      { typy: ['Výtvor'], jmena: /Animated|Shield Guardian|Golem/ },
      { typy: ['Zvíře'], jmena: /Mastiff|Rat|Wolf/ },
    ],
    popisNepratel: 'stráže, banditi, rytíři, skřeti, ogrové',
  },
  {
    id: 'chram',
    nazev: 'Chrám',
    popis: 'Souměrná loď se sloupořadím, oltář, lavice a kaple.',
    tvar: 'symetricky',
    mistnost: [4, 7],
    sirkaChodby: 2,
    klikatost: 0.05,
    okolniSvetlo: 0.25,
    paleta: {
      okoli: '#13110f',
      okoliSvetle: '#29241f',
      podlaha: ['#8a8174', '#7d756a', '#968c7e', '#6f685e'],
      spara: '#35302a',
      zed: '#181513',
      zedSvetla: '#b0a492',
      akcent: '#c0392b',
    },
    nepratele: [
      { typy: ['Humanoid'], jmena: /Cultist|Priest|Fanatic|Mage|Guard|Knight|Assassin|Archmage/ },
      { typy: ['Běs'] },
      { typy: ['Nemrtvý'], jmena: /Mummy|Ghost|Specter|Wight|Wraith|Skeleton|Zombie|Shadow|Vampire|Lich/ },
      { typy: ['Výtvor'], jmena: /Animated|Golem|Shield Guardian/ },
      { typy: ['Elementál'], jmena: /Gargoyle/ },
      { typy: ['Nebešťan'], jmena: /Couatl|Deva|Naga/ },
    ],
    popisNepratel: 'kultisté, kněží, běsi, nemrtví, oživlé sochy',
  },
  {
    id: 'doly',
    nazev: 'Doly',
    popis: 'Klikaté štoly s kolejemi, výdřeva, vozíky a hromady rudy.',
    tvar: 'obdelniky',
    mistnost: [3, 6],
    sirkaChodby: 1,
    klikatost: 0.9,
    okolniSvetlo: 0.15,
    paleta: {
      okoli: '#16130f',
      okoliSvetle: '#2d271f',
      podlaha: ['#6a5a45', '#5f503d', '#74634b', '#544636'],
      spara: '#2f271d',
      zed: '#1a1611',
      zedSvetla: '#8c7a60',
      akcent: '#e8a33a',
    },
    nepratele: [
      { typy: ['Drak'], jmena: /Kobold/ },
      { typy: ['Víla'], jmena: /Goblin|Bugbear|Hobgoblin/ },
      { typy: ['Výtvor'] },
      { typy: ['Zvíře'], jmena: /Beetle|Centipede|Spider|Rat|Bat|Scorpion/ },
      { typy: ['Zrůda'], jmena: /Grimlock|Grick|Roper|Darkmantle|Gibbering|Otyugh/ },
      { typy: ['Elementál'], jmena: /Gargoyle|Dust Mephit|Magma|Magmin|Earth Elemental|Xorn/ },
      { typy: ['Nestvůra'], jmena: /Rust Monster|Ankheg|Bulette|Purple Worm|Umber/ },
      { typy: ['Sliz'] },
      { typy: ['Humanoid'], jmena: /Bandit|Tough/ },
    ],
    popisNepratel: 'koboldi, skřeti, výtvory, zrůdy z hlubin, duergaři a derrové',
    dodatky: [{ prostredi: 'podtemno', jmena: /Duergar|Derro|Deep Dwarf|Deep Gnome|Pech|Xorn|Troglodyte|Dogmole|Rust Monster|Grimlock|Mole/ }],
  },
  {
    id: 'kanaly',
    nazev: 'Kanály',
    popis: 'Cihlové stoky s kanálem vody uprostřed, mříže a nánosy.',
    tvar: 'obdelniky',
    mistnost: [4, 8],
    sirkaChodby: 3,
    klikatost: 0.1,
    okolniSvetlo: 0.15,
    paleta: {
      okoli: '#12130f',
      okoliSvetle: '#262820',
      podlaha: ['#6c5a4c', '#615044', '#776455', '#58493e'],
      spara: '#2b231d',
      zed: '#16150f',
      zedSvetla: '#8a7866',
      akcent: '#4f6b45',
    },
    nepratele: [
      { typy: ['Sliz'] },
      { typy: ['Zvíře'], jmena: /Rat|Crocodile|Centipede|Snake|Frog|Toad|Spider|Insects/ },
      { jmena: /Wererat|Otyugh|Ghoul|Ghast|Zombie|Gibbering|Darkmantle|Grick/ },
      { typy: ['Humanoid'], jmena: /Bandit|Tough|Spy|Cultist|Assassin|Scout/ },
    ],
    popisNepratel: 'slizy, krysy, krysodlaci, otyugh, ghúlové, zloději',
    dodatky: [{ prostredi: 'podtemno', jmena: /Ooze|Jelly|Pudding|Slime|Rat King|Ratfolk|Ghoul|Otyugh|Gibbering|Gelatinous/ }],
  },
  {
    id: 'ruiny',
    nazev: 'Lesní ruiny',
    popis: 'Mýtiny s rozpadlými zdmi v hustém lese, stezky mezi stromy.',
    tvar: 'obdelniky',
    mistnost: [4, 9],
    sirkaChodby: 2,
    klikatost: 0.8,
    okolniSvetlo: 0.8,
    paleta: {
      okoli: '#0f1a10',
      okoliSvetle: '#1f3320',
      podlaha: ['#5b6b3a', '#536234', '#667744', '#4a5830'],
      spara: '#2b2f1c',
      zed: '#0c140c',
      zedSvetla: '#8f8a78',
      akcent: '#a7d36a',
    },
    nepratele: [
      { typy: ['Víla'] },
      { typy: ['Rostlina'] },
      { typy: ['Zvíře'], jmena: /Wolf|Boar|Bear|Spider|Snake|Panther|Elk|Deer|Badger|Owl|Hawk|Raven|Wasp|Ape|Lion|Tiger|Constrictor|Insects/ },
      { typy: ['Nestvůra'], jmena: /Owlbear|Harpy|Ettercap|Werewolf|Wereboar|Weretiger|Werebear|Griffon|Hippogriff|Cockatrice|Phase Spider|Manticore|Chimera|Winter Wolf|Basilisk/ },
      { typy: ['Humanoid'], jmena: /Bandit|Druid|Scout|Berserker|Tough/ },
      { typy: ['Nemrtvý'], jmena: /Will-o'-Wisp|Banshee/ },
      { typy: ['Běs'], jmena: /Gnoll/ },
    ],
    popisNepratel: 'víly, rostliny, lesní zvěř, sovomedvědi, banditi, severští vlci a medvědi',
    dodatky: [{ prostredi: 'sever', jmena: /Wolf|Bear|Elk|Owl|Eagle|Raven|Griffon/ }],
  },
  {
    id: 'podtemno',
    nazev: 'Podtemno',
    popis: 'Temné jeskyně se svítícími houbami, propastmi s lávkami, podzemními jezery a kamennými komnatami drowů a duergarů.',
    tvar: 'jeskyne',
    mistnost: [4, 9],
    sirkaChodby: 2,
    klikatost: 1.3,
    okolniSvetlo: 0.1,
    paleta: {
      okoli: '#0a0812',
      okoliSvetle: '#1c1729',
      podlaha: ['#3b3452', '#352e4a', '#433b5c', '#2e2943'],
      spara: '#1a1527',
      zed: '#09070f',
      zedSvetla: '#7a6c9c',
      akcent: '#45e6c3',
    },
    nepratele: [],
    popisNepratel: 'temní elfové, pavouci, houbové hrůzy, slizy, derrové, duergaři',
    prostredi: 'podtemno',
    nebezpeci: true,
  },
  {
    id: 'ledova',
    nazev: 'Ledová jeskyně',
    popis: 'Průsvitné ledové stěny, zamrzlé jezero, sněhové jazyky, rampouchy, trhliny v ledu a zamrzlé tvory.',
    tvar: 'jeskyne',
    mistnost: [4, 9],
    sirkaChodby: 2,
    klikatost: 1.1,
    okolniSvetlo: 0.35,
    paleta: {
      okoli: '#0c1a2a',
      okoliSvetle: '#27445f',
      podlaha: ['#b4d0e2', '#a9c8dc', '#c0d9e8', '#9dbfd6'],
      spara: '#6f97b3',
      zed: '#15304a',
      zedSvetla: '#e6f5ff',
      akcent: '#8fd6ff',
    },
    nepratele: [],
    popisNepratel: 'vlci, medvědi, yetiové, ledové elementály, mrazoví obři, bílí draci',
    prostredi: 'sever',
    nebezpeci: true,
  },
];

export const STYLY_PODLE_ID: Record<StylId, StylDungeonu> = Object.fromEntries(STYLY.map((s) => [s.id, s])) as Record<StylId, StylDungeonu>;

export function seHodiDoStylu(styl: StylDungeonu, typ: string | null, nazev: string): boolean {
  return styl.nepratele.some((p) => (!p.typy || (typ != null && p.typy.includes(typ))) && (!p.jmena || p.jmena.test(nazev)));
}

export type VelikostDungeonu = 'maly' | 'stredni' | 'velky';

export const VELIKOSTI: Record<VelikostDungeonu, { nazev: string; sirka: number; vyska: number; mistnosti: number }> = {
  maly: { nazev: 'Malý', sirka: 30, vyska: 22, mistnosti: 6 },
  stredni: { nazev: 'Střední', sirka: 40, vyska: 28, mistnosti: 10 },
  velky: { nazev: 'Velký', sirka: 50, vyska: 36, mistnosti: 16 },
};
