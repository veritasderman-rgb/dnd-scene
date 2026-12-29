/**
 * Místnosti, které jde v sídle postavit. Úrovně, příkazy a podmínky zvláštních místností drží systém Bastion (pravidla 2024);
 * ceny a dny zvláštních místností jsou domácí pravidlo – podle knihy je postava dostává zdarma se svou úrovní.
 * `plocha` = obdélník na mapě majáku v políčkách (x0, y0, x1, y1; mapa má 54 × 34).
 */
export type DruhMistnosti = 'zakladni' | 'zvlastni' | 'domaci';
export type Velikost = 'mala' | 'stredni' | 'velka';

export interface PolozkaKatalogu {
  klic: string;
  nazev: string;
  ikona: string;
  druh: DruhMistnosti;
  /** od které úrovně postavy (jen zvláštní) */
  uroven?: 5 | 9 | 13 | 17;
  prikaz?: string;
  podminka?: string;
  popis: string;
  /** úkol místo peněz – návrh pro PJ */
  ukol?: string;
  /** místnosti, na kterých tahle stojí (patro, přístavba) */
  potrebuje?: string[];
  plocha?: [number, number, number, number];
  patro?: 'prizemi' | 'patro' | 'vez' | 'podzemi';
  /** jen v pravidlech „podle domácích“ – jiná cena než podle úrovně */
  cena?: number;
  dnu?: number;
  /** smí stát vícekrát */
  vickrat?: boolean;
}

export const VELIKOSTI: Record<Velikost, { nazev: string; policek: number; cena: number; dnu: number }> = {
  mala: { nazev: 'Malá', policek: 4, cena: 500, dnu: 20 },
  stredni: { nazev: 'Střední', policek: 16, cena: 1000, dnu: 45 },
  velka: { nazev: 'Velká', policek: 36, cena: 3000, dnu: 125 },
};

/** Domácí ceny zvláštních místností podle úrovně, od které jsou dostupné. */
export const CENY_ZVLASTNICH: Record<5 | 9 | 13 | 17, { cena: number; dnu: number }> = {
  5: { cena: 500, dnu: 20 },
  9: { cena: 1000, dnu: 45 },
  13: { cena: 2000, dnu: 60 },
  17: { cena: 3000, dnu: 125 },
};

/** Kolik zvláštních místností má jedna postava podle úrovně. */
export function mistNaPostavu(uroven: number): number {
  return uroven >= 17 ? 6 : uroven >= 13 ? 5 : uroven >= 9 ? 4 : uroven >= 5 ? 2 : 0;
}

export const KATALOG: PolozkaKatalogu[] = [
  /* základní – jen zázemí, bez příkazů */
  { klic: 'sin', nazev: 'Síň', ikona: '🔥', druh: 'zakladni', popis: 'Krb, dlouhý stůl a místo, kde se družina sejde.', plocha: [17, 7, 23, 13], patro: 'prizemi' },
  { klic: 'kuchyne', nazev: 'Kuchyně', ikona: '🍲', druh: 'zakladni', popis: 'Ohniště, zásoby a poklop do sklepa.', plocha: [23, 7, 27, 13], patro: 'prizemi' },
  { klic: 'pokoje', nazev: 'Pokoje', ikona: '🛏️', druh: 'zakladni', popis: 'Čtyři pokoje v patře hlavního domu.', plocha: [17, 7, 27, 13], patro: 'patro' },
  { klic: 'loznice', nazev: 'Další pokoj', ikona: '🛌', druh: 'zakladni', popis: 'Pokoj pro nového člena družiny nebo hosta.', vickrat: true },
  { klic: 'spiz', nazev: 'Spíž a sklep', ikona: '🥫', druh: 'zakladni', popis: 'Suchý sklad jídla na zimu.', vickrat: true },
  { klic: 'lazen', nazev: 'Lázeň', ikona: '🛁', druh: 'zakladni', popis: 'Káď, kamna a horká voda po cestě.', vickrat: true },
  { klic: 'salon', nazev: 'Salon', ikona: '🪑', druh: 'zakladni', popis: 'Klidná místnost na hosty a jednání.', vickrat: true },
  { klic: 'dvur', nazev: 'Dvůr', ikona: '🌿', druh: 'zakladni', popis: 'Upravené prostranství mezi stavbami.', vickrat: true },

  /* od 5. úrovně */
  { klic: 'pracovna', nazev: 'Pracovna mága', ikona: '📜', druh: 'zvlastni', uroven: 5, prikaz: 'Výroba', podminka: 'postava sesílá přes magické ohnisko nebo nástroj', popis: 'Knihy kouzel, ohniska a drobné kouzelné předměty.', ukol: 'Najít v Hlubině učence, který prodá svou knihovnu.', plocha: [11, 7.4, 16.2, 12.6], patro: 'vez' },
  { klic: 'zbrojnice', nazev: 'Zbrojnice', ikona: '🛡️', druh: 'zvlastni', uroven: 5, prikaz: 'Obchod', popis: 'Zásoba zbraní a zbrojí pro obránce sídla.', ukol: 'Přivézt výzbroj po padlých strážích kultu.', plocha: [27, 7, 31, 11], patro: 'prizemi' },
  { klic: 'kasarna', nazev: 'Kasárna', ikona: '⛺', druh: 'zvlastni', uroven: 5, prikaz: 'Nábor', popis: 'Ubytování pro obránce, které sem družina naverbuje.', ukol: 'Přesvědčit veterány, že tu mají budoucnost.', plocha: [24, 20, 28, 24], patro: 'prizemi' },
  { klic: 'zahrada', nazev: 'Zahrada', ikona: '🌱', druh: 'zvlastni', uroven: 5, prikaz: 'Sklizeň', popis: 'Byliny, jídlo, květiny nebo jedy podle toho, co se zasadí.', ukol: 'Získat sazenice od druidů.', plocha: [38, 3, 44, 7], patro: 'prizemi' },
  { klic: 'knihovna', nazev: 'Knihovna', ikona: '📚', druh: 'zvlastni', uroven: 5, prikaz: 'Bádání', popis: 'Odpovědi na otázky o lidech, místech a legendách.', ukol: 'Zachránit svazky z vyhořelého kláštera.', potrebuje: ['dilna'], plocha: [17, 13, 21, 17], patro: 'patro' },
  { klic: 'svatyne', nazev: 'Svatý háj', ikona: '🌳', druh: 'zvlastni', uroven: 5, prikaz: 'Výroba', podminka: 'postava sesílá přes svatý symbol nebo druidské ohnisko', popis: 'Kamenný kruh a starý strom, místo pro modlitbu i léčení.', ukol: 'Očistit háj od stop kultu.', plocha: [37.6, 19.6, 42.4, 24.4], patro: 'prizemi' },
  { klic: 'kovarna', nazev: 'Kovárna', ikona: '⚒️', druh: 'zvlastni', uroven: 5, prikaz: 'Výroba', popis: 'Zbraně, zbroje a kovové předměty.', ukol: 'Najít kováře, který se nebojí Podtemna pod podlahou.', plocha: [33, 7, 37, 11], patro: 'prizemi' },
  { klic: 'sklad', nazev: 'Sklad v jeskyni', ikona: '📦', druh: 'zvlastni', uroven: 5, prikaz: 'Obchod', popis: 'Zboží z lodí, které se dá levně koupit a dráž prodat.', ukol: 'Vyčistit jeskyni a opravit molo.', patro: 'podzemi' },
  { klic: 'dilna', nazev: 'Dílna', ikona: '🪚', druh: 'zvlastni', uroven: 5, prikaz: 'Výroba', popis: 'Nářadí a řemeslníci na výrobu vybavení.', ukol: 'Přivézt sadu nářadí od řemeslnického cechu.', plocha: [17, 13, 21, 17], patro: 'prizemi' },

  /* od 9. úrovně */
  { klic: 'staje', nazev: 'Stáje', ikona: '🐎', druh: 'zvlastni', uroven: 9, prikaz: 'Obchod', popis: 'Místo pro koně a povoz. V tomhle sídle jsou domácím pravidlem od začátku.', plocha: [30, 20, 36, 24], patro: 'prizemi' },
  { klic: 'herna', nazev: 'Herna', ikona: '🎲', druh: 'zvlastni', uroven: 9, prikaz: 'Obchod', popis: 'Karty, kostky a podíl z výher.', ukol: 'Vyhrát herní stoly v krčmě Hlubiny.', potrebuje: ['laborator'], plocha: [17, 17, 21, 21], patro: 'patro' },
  { klic: 'sklenik', nazev: 'Skleník', ikona: '🪴', druh: 'zvlastni', uroven: 9, prikaz: 'Sklizeň', popis: 'Vzácné rostliny, které venku nerostou.', ukol: 'Přivézt živou rostlinu z Podtemna.', plocha: [39, 8, 43, 12], patro: 'prizemi' },
  { klic: 'laborator', nazev: 'Laboratoř', ikona: '⚗️', druh: 'zvlastni', uroven: 9, prikaz: 'Výroba', popis: 'Alchymie, lektvary a jedy.', ukol: 'Zabavit vybavení pašerákům.', potrebuje: ['dilna'], plocha: [17, 17, 21, 21], patro: 'prizemi' },
  { klic: 'sakristie', nazev: 'Sakristie', ikona: '🕯️', druh: 'zvlastni', uroven: 9, prikaz: 'Výroba', podminka: 'postava sesílá přes svatý symbol nebo druidské ohnisko', popis: 'Svěcená voda a posvátné předměty.' },
  { klic: 'skriptorium', nazev: 'Skriptorium', ikona: '🖋️', druh: 'zvlastni', uroven: 9, prikaz: 'Výroba', popis: 'Opisy knih, svitky kouzel a papíry všeho druhu.' },
  { klic: 'portal', nazev: 'Portál', ikona: '🌀', druh: 'zvlastni', uroven: 9, prikaz: 'Nábor', popis: 'Teleportační kruh. Než poprvé ožije, potřebuje čas, kámen a někoho, kdo ví, co dělá.', ukol: 'Získat znakovou řadu kruhu v Hlubině.', plocha: [31, 13, 35, 17], patro: 'prizemi', cena: 3000, dnu: 90 },
  { klic: 'divadlo', nazev: 'Divadlo', ikona: '🎭', druh: 'zvlastni', uroven: 9, prikaz: 'Posílení', popis: 'Jeviště pro hry a koncerty.' },
  { klic: 'cviciste', nazev: 'Cvičiště', ikona: '🎯', druh: 'zvlastni', uroven: 9, prikaz: 'Posílení', popis: 'Trenér, figuríny a terče.', ukol: 'Porazit mistra šermu v čestném souboji.', plocha: [37, 13.5, 43, 18.5], patro: 'prizemi' },
  { klic: 'trofeje', nazev: 'Síň trofejí', ikona: '🏆', druh: 'zvlastni', uroven: 9, prikaz: 'Bádání', popis: 'Památky na výpravy a to, co se z nich dá vyčíst.' },

  /* od 13. úrovně */
  { klic: 'archiv', nazev: 'Archiv', ikona: '🗄️', druh: 'zvlastni', uroven: 13, prikaz: 'Bádání', podminka: 'nejdřív Knihovna', popis: 'Vzácné svazky v suché části jeskyní.', potrebuje: ['knihovna'], patro: 'podzemi' },
  { klic: 'meditace', nazev: 'Místnost ticha', ikona: '🧘', druh: 'zvlastni', uroven: 13, prikaz: 'Posílení', popis: 'Místo, kde se dá soustředit mysl i tělo.' },
  { klic: 'zverinec', nazev: 'Zvěřinec', ikona: '🦅', druh: 'zvlastni', uroven: 13, prikaz: 'Nábor', popis: 'Ohrady a hnízdiště pro tvory, kteří sídlo hlídají.', ukol: 'Odchovat gryfí mládě.', plocha: [30, 1.6, 36, 5.6], patro: 'prizemi' },
  { klic: 'hvezdarna', nazev: 'Hvězdárna', ikona: '🔭', druh: 'zvlastni', uroven: 13, prikaz: 'Posílení', podminka: 'postava používá sesílací ohnisko', popis: 'Měděná kopule nad zbrojnicí a pohled mezi hvězdy.', potrebuje: ['zbrojnice'], plocha: [27, 7, 31, 11], patro: 'patro' },
  { klic: 'hospoda', nazev: 'Hospoda', ikona: '🍺', druh: 'zvlastni', uroven: 13, prikaz: 'Bádání', popis: 'Pivo, pocestní a zprávy z celého kraje.', ukol: 'Získat recept na pivo, za kterým se jezdí.', plocha: [48, 11, 53, 15], patro: 'prizemi' },
  { klic: 'relikviar', nazev: 'Relikviář', ikona: '✨', druh: 'zvlastni', uroven: 13, prikaz: 'Sklizeň', podminka: 'postava sesílá přes svatý symbol nebo druidské ohnisko', popis: 'Posvátné předměty hluboko ve skále.', patro: 'podzemi' },

  /* od 17. úrovně */
  { klic: 'demiplan', nazev: 'Vlastní polosvět', ikona: '🚪', druh: 'zvlastni', uroven: 17, prikaz: 'Posílení', podminka: 'postava sesílá přes magické ohnisko nebo nástroj', popis: 'Dveře, za kterými není skála.' },
  { klic: 'cech', nazev: 'Cechovní síň', ikona: '⚖️', druh: 'zvlastni', uroven: 17, prikaz: 'Nábor', podminka: 'postava ovládá některou dovednost jako mistr', popis: 'Sídlo cechu, který poslouchá družinu.' },
  { klic: 'svatostanek', nazev: 'Svatostánek', ikona: '🌞', druh: 'zvlastni', uroven: 17, prikaz: 'Posílení', podminka: 'postava sesílá přes svatý symbol nebo druidské ohnisko', popis: 'Útočiště, kam se družina dokáže vrátit.' },
  { klic: 'valecna', nazev: 'Válečná síň', ikona: '🗺️', druh: 'zvlastni', uroven: 17, prikaz: 'Nábor', podminka: 'postava má bojový styl nebo obranu beze zbroje', popis: 'Mapy, velitelé a vojsko.' },

  /* domácí – patří k majáku */
  { klic: 'svetlo', nazev: 'Světlo majáku', ikona: '🗼', druh: 'domaci', popis: 'Probuzené srdce, runa a strážce. Od té noci o sídle ví celé pobřeží.', ukol: 'Najít runu, která probudí srdce majáku.', plocha: [10.6, 7, 16.6, 13], patro: 'vez', cena: 1500, dnu: 30 },
  { klic: 'hradby', nazev: 'Hradby a brána', ikona: '🏰', druh: 'domaci', popis: 'Kamenná zeď kolem dvora s bránou k cestě.', ukol: 'Získat povolení a kameníky z Hlubiny.', plocha: [44.6, 15.8, 47.4, 21.8], patro: 'prizemi', cena: 5000, dnu: 120 },
  { klic: 'podtemno', nazev: 'Průchod do Podtemna', ikona: '🕳️', druh: 'domaci', popis: 'Prorazit zazděnou chodbu v jeskyni. Otevírá cestu oběma směry.', patro: 'podzemi', cena: 200, dnu: 5 },
];

const PODLE_KLICE = new Map(KATALOG.map((k) => [k.klic, k]));
export const polozka = (klic: string): PolozkaKatalogu | undefined => PODLE_KLICE.get(klic);

/** Co v sídle stojí od začátku (po dobytí se to opravuje). */
export const ZAKLAD = ['sin', 'kuchyne', 'pokoje', 'staje'];
