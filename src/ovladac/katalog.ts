/** Katalog všech částí ovladače: pro hledání (Hledat…), menu ⋯ a odkazy typu #hraci. */

export type Tab = 'sceny' | 'mapy' | 'boj' | 'efekty' | 'hudba' | 'text' | 'scenar';
export type List = 'hraci' | 'npc' | 'zahady' | 'denik' | 'zapisnik' | 'statistiky';
export type AkceKlic = 'odkazTv' | 'prejmenovat' | 'skrytObraz' | 'tvHdmi';
export type SkupinaMenu = 'Příprava' | 'Během hry' | 'Hráči' | 'Záznamy' | 'Nastavení' | 'Další stránky';

export type Cil =
  | { druh: 'tab'; tab: Tab; sekce?: string }
  | { druh: 'list'; list: List }
  | { druh: 'odkaz'; href: (id: string) => string; noveOkno?: boolean }
  | { druh: 'akce'; akce: AkceKlic };

export interface Polozka {
  id: string;
  nazev: string;
  /** jednořádkový popis pod názvem */
  popis: string;
  ikona: string;
  /** české klíčové výrazy a synonyma (bez ohledu na diakritiku) */
  klice: string;
  cil: Cil;
  /** skupina v menu ⋯ (bez skupiny jen ve vyhledávání) */
  menu?: SkupinaMenu;
}

export const TABY: { klic: Tab; popisek: string; ikona: string }[] = [
  { klic: 'sceny', popisek: 'Scény', ikona: 'sceny' },
  { klic: 'mapy', popisek: 'Mapy', ikona: 'mapy' },
  { klic: 'boj', popisek: 'Boj', ikona: 'boj' },
  { klic: 'efekty', popisek: 'Efekty', ikona: 'blesk' },
  { klic: 'hudba', popisek: 'Hudba', ikona: 'hudba' },
  { klic: 'text', popisek: 'Text', ikona: 'upravit' },
  { klic: 'scenar', popisek: 'Scénář', ikona: 'scenar' },
];

export const SKUPINY_MENU: SkupinaMenu[] = ['Příprava', 'Během hry', 'Hráči', 'Záznamy', 'Nastavení', 'Další stránky'];

const t = (tab: Tab, sekce?: string): Cil => ({ druh: 'tab', tab, sekce });
const l = (list: List): Cil => ({ druh: 'list', list });
const o = (href: (id: string) => string, noveOkno?: boolean): Cil => ({ druh: 'odkaz', href, noveOkno });

export const POLOZKY: Polozka[] = [
  /* ------------------------------------------------------------ záložky */
  { id: 'tab-sceny', nazev: 'Scény', popis: 'Obrázky na TV, prezentace, handouty, cut-scény', ikona: '🖼', klice: 'obrazek obrazky scena sceny galerie pozadi fotka obraz tv', cil: t('sceny') },
  { id: 'tab-mapy', nazev: 'Mapy', popis: 'Pustit mapu na TV, patra, mapový editor', ikona: '🗺', klice: 'mapa mapy mlha valky mlhu zetony zeton mrizka patro patra editor dungeon', cil: t('mapy') },
  { id: 'tab-boj', nazev: 'Boj', popis: 'Boj na telefonu: životy, iniciativa, tahy a kola', ikona: '⚔', klice: 'boj bojovy rezim souboj hp zivoty zraneni leceni iniciativa tah kolo bojovnici nepratele', cil: t('boj') },
  { id: 'tab-efekty', nazev: 'Efekty', popis: 'Blesk, atmosféra, tma, zvuky, čas a počasí', ikona: '⚡', klice: 'efekt efekty blesk otres vybuch atmosfera pocasi dest snih tma noc zvuk', cil: t('efekty') },
  { id: 'tab-hudba', nazev: 'Hudba', popis: 'YouTube playlisty, ambience, hlasitost', ikona: '♪', klice: 'hudba pisnicka playlist youtube skladba music zvuk hlasitost prehravac', cil: t('hudba') },
  { id: 'tab-text', nazev: 'Text', popis: 'Titulky, řeč postav, NPC, pasti a hádanky', ikona: '✎', klice: 'text titulek podtitulek rec dialog replika napis', cil: t('text') },

  { id: 'tab-scenar', nazev: 'Scénář sezení', popis: 'Kroky večera s taháky: Další krok změní TV', ikona: '📜', klice: 'scenar scenare sezeni plan priprava vecera beat krok kroky tahak poznamky hrat dalsi pruvodce osnova', cil: t('scenar'), menu: 'Příprava' },
  { id: 'scenar-hrat', nazev: 'Hrát scénář (herní režim)', popis: 'Další krok, tahák velkým písmem, postava a boj', ikona: '▶', klice: 'scenar hrat hra herni rezim dalsi krok tahak sezeni pokracovat predchozi', cil: t('scenar', 'scenar') },

  /* ------------------------------------------------------------ Scény */
  { id: 'sceny-pridat', nazev: 'Přidat nebo nahrát scénu', popis: 'Nahrát obrázky, animovaná scéna z YouTube, odkaz, knihovna', ikona: '＋', klice: 'nahrat upload pridat obrazek obrazky youtube video animovana odkaz url knihovna scena', cil: t('sceny', 'sceny-seznam') },
  { id: 'presety', nazev: 'Připravené scény', popis: 'Uložená nálada: obraz, hudba a atmosféra jedním ťuknutím', ikona: '🎬', klice: 'preset presety nalada ulozit scenu kombinace pripravene scena', cil: t('sceny', 'presety'), menu: 'Příprava' },
  { id: 'cutsceny', nazev: 'Cut-scény', popis: 'Krátké filmy pro TV poskládané z kroků', ikona: '🎞', klice: 'cutscena cutscene cut film intro sekvence animace video kroky', cil: t('sceny', 'cutsceny'), menu: 'Příprava' },
  { id: 'handouty', nazev: 'Handouty', popis: 'Dopisy, mapy pokladů a nápisy pro hráče', ikona: '📜', klice: 'handout handouty dopis list listina mapa pokladu napis zprava papir', cil: t('sceny', 'handouty'), menu: 'Příprava' },
  { id: 'zobrazeni', nazev: 'Zobrazení scén', popis: 'Přizpůsobení obrazu, Ken Burns, prezentace', ikona: '🖥', klice: 'ken burns prizpusobeni vyplnit cely obrazek prezentace slideshow interval pohyb zoom', cil: t('sceny', 'zobrazeni') },

  /* ------------------------------------------------------------ Mapy */
  { id: 'mapy-seznam', nazev: 'Seznam map', popis: 'Pustit mapu na TV, upravit ji nebo smazat', ikona: '🗺', klice: 'mapa mapy seznam patro dungeon pustit', cil: t('mapy', 'mapy-seznam') },
  { id: 'mapy-tv', nazev: 'Kamera a nástěnka na TV', popis: 'Kamera sleduje tah, nástěnka stop na TV', ikona: '🎥', klice: 'kamera sleduje tah nastenka stop tv zjisteni', cil: t('mapy', 'mapy-seznam') },

  /* ------------------------------------------------------------ Boj */
  { id: 'hp', nazev: 'Životy, zásahy a léčení', popis: 'Zásah nebo léčení bojovníků, záchrany proti smrti', ikona: '❤', klice: 'hp zivoty zraneni zasah leceni lecit smrt zachrana bojovnici zetony', cil: t('boj', 'hp') },
  { id: 'iniciativa', nazev: 'Iniciativa', popis: 'Pořadí tahů, kola, zapnout nebo ukončit boj', ikona: '🛡', klice: 'iniciativa poradi kolo tah boj zapnout novy boj seradit', cil: t('boj', 'iniciativa') },
  { id: 'odpocty', nazev: 'Odpočet kol', popis: 'Trvání kouzel, jedů a efektů v kolech', ikona: '⏳', klice: 'odpocet odpocty odpocet kol kola kouzlo jed trvani koncentrace stav casovac', cil: t('boj', 'odpocty'), menu: 'Během hry' },
  { id: 'pridat-boj', nazev: 'Přidat do boje', popis: 'Hráče ručně, nepřátele z dobrodružství', ikona: '＋', klice: 'pridat nepratele nepritel monstra hrac iniciativa bestiar', cil: t('boj', 'pridat') },
  { id: 'sady', nazev: 'Sady nepřátel', popis: 'Celá skupina nepřátel do boje jedním ťuknutím', ikona: '👹', klice: 'sada sady skupina nepratele horda', cil: t('boj', 'sady'), menu: 'Příprava' },
  { id: 'losovani', nazev: 'Losování', popis: 'Kolo štěstí na TV: koho si drak vyhlédne?', ikona: '🎰', klice: 'los losovani kolo stesti nahodny vyber drak vylosovat', cil: t('boj', 'losovani'), menu: 'Během hry' },
  { id: 'kostky', nazev: 'Kostky', popis: 'Hody veřejně na TV nebo skrytě, tajný hod za družinu', ikona: '🎲', klice: 'kostka kostky hod hodit d20 d6 d100 tajny vyhoda nevyhoda', cil: t('boj', 'kostky'), menu: 'Během hry' },

  /* ------------------------------------------------------------ Efekty */
  { id: 'efekty-okamzite', nazev: 'Okamžité efekty', popis: 'Blesk, otřes, zásah, výbuch, kouzlo, léčení', ikona: '⚡', klice: 'blesk otres zasah vybuch kouzlo leceni efekt buch', cil: t('efekty', 'okamzite') },
  { id: 'atmosfera', nazev: 'Atmosféra', popis: 'Sníh, déšť, bouřka, mlha, jiskry a intenzita', ikona: '🌧', klice: 'atmosfera snih dest bourka mlha jiskry popel vanice magie pocasi intenzita', cil: t('efekty', 'atmosfera') },
  { id: 'tma', nazev: 'Tma a nádech', popis: 'Ztmavení obrazu a barevný filtr přes TV', ikona: '🌑', klice: 'tma tmavo noc nadech filtr barva krev mraz jed zlato svetlo ztmavit', cil: t('efekty', 'tma') },
  { id: 'zvuky', nazev: 'Zvuky', popis: 'Zvukové efekty, nahrání vlastních, hlasitost efektů', ikona: '🔔', klice: 'zvuk zvuky gong sfx nahrat hlasitost efektu knihovna', cil: t('efekty', 'zvuky') },
  { id: 'reakce', nazev: 'Efekty na TV při 20, smrti a novém kole', popis: 'TV sama zareaguje na přirozenou 20, smrt, nové kolo (automatické efekty na TV)', ikona: '🤖', klice: 'reakce automaticke automaticke reakce efekty nat20 nat1 smrt kolo zacatek boje automat', cil: t('efekty', 'reakce'), menu: 'Během hry' },
  { id: 'cas', nazev: 'Čas a počasí', popis: 'Herní datum, hodina, počasí, automatické světlo', ikona: '🌤', klice: 'cas hodina datum den pocasi harptos svetlo svit odpocinek kalendar rok mesic', cil: t('efekty', 'cas'), menu: 'Během hry' },

  /* ------------------------------------------------------------ Hudba */
  { id: 'hudba-zdroj', nazev: 'Přehrávač hudby', popis: 'Odkaz z YouTube, přehrát, další skladba, hlasitost', ikona: '▶', klice: 'prehravac play pauza prehrat hlasitost nahodne youtube skladba playlist', cil: t('hudba', 'hudba-zdroj') },
  { id: 'ambience', nazev: 'Ambience', popis: 'Až tři vrstvy zvuků prostředí: déšť, oheň, taverna', ikona: '🔥', klice: 'ambience ambient prostredi dest ohen hospoda taverna hluk vrstvy', cil: t('hudba', 'ambience'), menu: 'Během hry' },
  { id: 'playlisty', nazev: 'Oblíbené playlisty', popis: 'Uložené odkazy na často používané playlisty', ikona: '★', klice: 'oblibene playlist playlisty ulozene youtube', cil: t('hudba', 'playlisty') },

  /* ------------------------------------------------------------ Text */
  { id: 'text-tv', nazev: 'Text na TV', popis: 'Titulek, podtitulek, replika postavy', ikona: '✎', klice: 'text titulek podtitulek rec replika napis dialog mluvi', cil: t('text', 'text-tv') },
  { id: 'npc', nazev: 'Postavy (NPC)', popis: 'Galerie postav: ukázat na TV, replika, vztah k družině', ikona: '🎭', klice: 'npc postava postavy postavy hospodsky obchodnik vypravec vztah', cil: l('npc'), menu: 'Příprava' },
  { id: 'zahady', nazev: 'Pasti a hádanky', popis: 'Svitek na TV s postupně odhalovanými nápovědami', ikona: '🧩', klice: 'past pasti hadanka hadanky zahada napoveda svitek reseni', cil: l('zahady'), menu: 'Příprava' },

  /* ------------------------------------------------------------ Hráči */
  { id: 'hraci', nazev: 'Hráči a osobní odkazy', popis: 'Přidat hráče, odkazy, hráčské telefony', ikona: '👥', klice: 'hrac hraci druzina pozvanka odkaz zeton postava pohled hracu telefon telefony hracske pridat predem email vymenit novy odkaz', cil: l('hraci'), menu: 'Hráči' },
  { id: 'pozvanky', nazev: 'Rozeslat pozvánky', popis: 'E-mailem pošle každému hráči jeho osobní odkaz', ikona: '✉', klice: 'pozvanka pozvanky email e-mail mail rozeslat odeslat poslat odkaz hraci', cil: l('hraci'), menu: 'Hráči' },
  { id: 'hraci-qr', nazev: 'QR kód nebo sdílení odkazu hráče', popis: 'Odkaz hráče naskenuješ, zkopíruješ, sdílíš nebo vyměníš', ikona: '▦', klice: 'qr kod sdilet sdileni kopirovat odkaz vymenit novy odkaz hrac', cil: l('hraci') },
  { id: 'vizitky', nazev: 'Vizitky postav', popis: 'Vizitka hráčské postavy nebo celé družiny na TV', ikona: '🪪', klice: 'vizitka vizitky predstavit druzinu portret citat', cil: l('hraci'), menu: 'Hráči' },
  { id: 'zpravy', nazev: 'Soukromá zpráva hráči', popis: 'Napíšeš jednomu hráči zprávu jen do jeho telefonu', ikona: '💬', klice: 'zprava zpravy soukroma napsat hrac poznamka secret', cil: l('hraci') },
  { id: 'vlastni-hp', nazev: 'Hráčské telefony a jejich práva', popis: 'Zapnout hráčské telefony, pohyb žetonů, hody, vlastní HP', ikona: '📱', klice: 'pohled hracu hracske telefony zapnout vlastni hp pohyb zetonu kostky prava hraci telefon', cil: l('hraci') },

  /* ------------------------------------------------------------ Záznamy */
  { id: 'denik', nazev: 'Deník sezení', popis: 'Co se ve hře stalo a kdy', ikona: '📖', klice: 'denik zapis historie log sezeni udalosti', cil: l('denik'), menu: 'Záznamy' },
  { id: 'zapisnik', nazev: 'Zápisník družiny', popis: 'Poznámky, které si píše družina', ikona: '📓', klice: 'zapisnik poznamky druzina zapisky', cil: l('zapisnik'), menu: 'Záznamy' },
  { id: 'statistiky', nazev: 'Statistiky', popis: 'Hody kostkou, přirozené 20 a 1, přehled sezení', ikona: '📊', klice: 'statistiky statistika hody nat20 nat1 prehled graf', cil: l('statistiky'), menu: 'Záznamy' },

  /* ------------------------------------------------------------ Nastavení a akce */
  { id: 'skryt', nazev: 'Skrýt obraz na TV', popis: 'TV zčerná, dokud nevybereš scénu', ikona: '⬛', klice: 'skryt obraz cerna tv zhasnout schovat', cil: { druh: 'akce', akce: 'skrytObraz' } },
  { id: 'odkaz-tv', nazev: 'Zkopírovat odkaz na TV', popis: 'Odkaz pro Chromecast nebo prohlížeč na televizi', ikona: '🔗', klice: 'odkaz tv televize zkopirovat chromecast cast url', cil: { druh: 'akce', akce: 'odkazTv' }, menu: 'Nastavení' },
  { id: 'prejmenovat', nazev: 'Přejmenovat dobrodružství', popis: 'Změní název, který vidíš v seznamu', ikona: '✏', klice: 'prejmenovat nazev jmeno dobrodruzstvi', cil: { druh: 'akce', akce: 'prejmenovat' }, menu: 'Nastavení' },
  { id: 'domu', nazev: 'Všechna dobrodružství', popis: 'Zpět na úvodní stránku se seznamem', ikona: '←', klice: 'domu uvod seznam dobrodruzstvi zpet', cil: o(() => '/'), menu: 'Nastavení' },

  /* ------------------------------------------------------------ další stránky */
  { id: 'str-mapa', nazev: 'Mapový editor', popis: 'Mřížka, žetony, mlha války, stěny (na počítači)', ikona: '🗺', klice: 'mapovy editor mapa mlha zetony mrizka steny', cil: o((id) => `/mapa/${id}`), menu: 'Další stránky' },
  { id: 'str-knihovna', nazev: 'Knihovna', popis: 'Mapy, žetony, hudba a zvuky zdarma', ikona: '📚', klice: 'knihovna mapy zetony hudba zvuky zdarma stahnout', cil: o((id) => `/knihovna/${id}`), menu: 'Další stránky' },
  { id: 'str-bestiar', nazev: 'Bestiář', popis: 'Nepřátelé podle pravidel a jejich varianty', ikona: '🐉', klice: 'bestiar nepratele monstra stat blok pravidla', cil: o((id) => `/bestiar/${id}`), menu: 'Další stránky' },
  { id: 'str-generator', nazev: 'Generátor dungeonu', popis: 'Náhodný dungeon jedním kliknutím', ikona: '🏰', klice: 'generator dungeon nahodny jeskyne mapa vygenerovat', cil: o((id) => `/generator/${id}`), menu: 'Další stránky' },
  { id: 'str-nastenka', nazev: 'Nástěnka stop', popis: 'Stopy, postavy a nitě mezi nimi', ikona: '📌', klice: 'nastenka zjisteni nastenka zjisteni stopy nite vysetrovani', cil: o((id) => `/nastenka/${id}`), menu: 'Další stránky' },
  { id: 'str-boj', nazev: 'Velká mapa boje', popis: 'Pro notebook a iPad: iniciativa, pohyb, cíle a zásahy na jedné obrazovce', ikona: '⚔', klice: 'bojovy rezim obrazovka velka mapa boje notebook ipad boj souboj iniciativa', cil: o((id) => `/boj/${id}`), menu: 'Další stránky' },
  { id: 'str-navod', nazev: 'Návod', popis: 'Příprava, hraní a ovládání krok za krokem', ikona: '❓', klice: 'navod napoveda pomoc jak postup prirucka', cil: o((id) => `/navod?d=${id}`), menu: 'Další stránky' },
  { id: 'str-tv', nazev: 'Televize (nové okno)', popis: 'Otevře obraz pro televizi v nové záložce (pro Chromecast)', ikona: '📺', klice: 'tv televize obraz okno nahled chromecast', cil: o((id) => `/tv/${id}`, true), menu: 'Další stránky' },
  { id: 'tv-hdmi', nazev: 'TV na kabelu (druhý monitor)', popis: 'Televize na kabelu HDMI jako druhá obrazovka: obraz v samostatném okně, bez zpoždění', ikona: '🖥', klice: 'tv pres hdmi hdmi kabel druha obrazovka monitor televize tv okno projektor rozsirit', cil: { druh: 'akce', akce: 'tvHdmi' }, menu: 'Další stránky' },
];

/** Co otevřít podle #hashe v adrese. */
export const HASHE: Record<string, Cil> = {
  sceny: { druh: 'tab', tab: 'sceny' },
  mapy: { druh: 'tab', tab: 'mapy' },
  boj: { druh: 'tab', tab: 'boj' },
  efekty: { druh: 'tab', tab: 'efekty' },
  hudba: { druh: 'tab', tab: 'hudba' },
  text: { druh: 'tab', tab: 'text' },
  scenar: { druh: 'tab', tab: 'scenar', sekce: 'scenar' },
  hraci: { druh: 'list', list: 'hraci' },
  denik: { druh: 'list', list: 'denik' },
  zapisnik: { druh: 'list', list: 'zapisnik' },
  statistiky: { druh: 'list', list: 'statistiky' },
  npc: { druh: 'tab', tab: 'text', sekce: 'npc' },
  zahady: { druh: 'tab', tab: 'text', sekce: 'zahady' },
  handouty: { druh: 'tab', tab: 'sceny', sekce: 'handouty' },
  cutsceny: { druh: 'tab', tab: 'sceny', sekce: 'cutsceny' },
  presety: { druh: 'tab', tab: 'sceny', sekce: 'presety' },
  iniciativa: { druh: 'tab', tab: 'boj', sekce: 'iniciativa' },
  odpocty: { druh: 'tab', tab: 'boj', sekce: 'odpocty' },
  kostky: { druh: 'tab', tab: 'boj', sekce: 'kostky' },
  losovani: { druh: 'tab', tab: 'boj', sekce: 'losovani' },
  ambience: { druh: 'tab', tab: 'hudba', sekce: 'ambience' },
  cas: { druh: 'tab', tab: 'efekty', sekce: 'cas' },
  reakce: { druh: 'tab', tab: 'efekty', sekce: 'reakce' },
};

export function bezDiakritiky(s: string) {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/** Seřazené výsledky hledání: každé slovo dotazu musí něco najít v názvu, popisu nebo klíčových výrazech. */
export function hledat(polozky: Polozka[], dotaz: string): Polozka[] {
  const slova = bezDiakritiky(dotaz).split(/[\s,;]+/).filter(Boolean);
  if (!slova.length) return polozky;
  const body = (p: Polozka) => {
    const nazev = bezDiakritiky(p.nazev);
    const klice = bezDiakritiky(p.klice).split(/\s+/);
    const popis = bezDiakritiky(p.popis);
    let soucet = 0;
    for (const s of slova) {
      let b = 0;
      const koren = s.length >= 5 ? s.slice(0, -1) : s;
      if (nazev.split(/\s+/).some((w) => w.startsWith(s))) b = 5;
      else if (nazev.split(/\s+/).some((w) => w.startsWith(koren))) b = 4;
      else if (nazev.includes(s)) b = 3;
      else if (klice.some((k) => k.startsWith(s))) b = 3;
      else if (klice.some((k) => k.includes(s)) || popis.includes(s)) b = 1;
      if (!b) return 0;
      soucet += b;
    }
    return soucet;
  };
  return polozky
    .map((p, i) => ({ p, i, b: body(p) }))
    .filter((x) => x.b > 0)
    .sort((a, b) => b.b - a.b || a.i - b.i)
    .map((x) => x.p);
}

export function kategorie(p: Polozka): string {
  if (p.cil.druh === 'tab') return p.cil.sekce ? (TABY.find((x) => x.klic === (p.cil as { tab: Tab }).tab)?.popisek ?? '') : 'Záložka';
  if (p.cil.druh === 'list') return 'Panel';
  if (p.cil.druh === 'odkaz') return 'Stránka';
  return 'Akce';
}
