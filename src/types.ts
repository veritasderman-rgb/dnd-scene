export type Atmosfera = 'nic' | 'snih' | 'vanice' | 'dest' | 'bourka' | 'jiskry' | 'mlha' | 'magie' | 'popel';
export type Nadech = 'nic' | 'krev' | 'mraz' | 'jed' | 'zlato' | 'noc';
export type StylTextu = 'kapitola' | 'misto' | 'rec';

export interface Stav {
  /** Co televize ukazuje: scénu (obrázek / animovanou scénu z YouTube), nebo mapu se žetony a mlhou. */
  rezim: 'scena' | 'mapa';
  scena: number | null;
  mapa: number | null;
  prizpusobeni: 'cely' | 'vyplnit';
  kenBurns: boolean;
  prezentace: { zapnuto: boolean; interval: number };
  atmosfera: Atmosfera;
  intenzita: number;
  tma: number;
  nadech: Nadech;
  text: { titulek: string; podtitulek: string; styl: StylTextu; viditelny: boolean };
  hudba: { zdroj: string; prehravat: boolean; hlasitost: number; nahodne: boolean };
  hlasitostEfektu: number;
  info: { skladba?: string; tvAktivni?: string };
  /** Až 3 současné vrstvy ambience z YouTube (déšť, oheň, hluk taverny…), každá s vlastní hlasitostí. */
  ambience: VrstvaAmbience[];
  iniciativa: Iniciativa;
  /** Handout ukázaný hráčům na TV (id z Stul.handouty), nebo volný obrázek (např. bestie z bestiáře) v `obrazek`, když id je null. */
  handout: { id: number | null; viditelny: boolean; obrazek?: { url: string; nazev: string; text?: string } | null };
  /** Herní čas podle kalendáře Harptos + počasí. */
  cas: HerniCas;
  /** Odpočty v kolech (Omráčený na 1 kolo, koncentrace 10 kol, strop se zřítí za 3 kola…). Snižují se s každým novým kolem iniciativy. */
  odpocty: Odpocet[];
  /** Hráčské telefony: osobní odkazy hráčů (/hrac/:id) ukazují mapu a postavu. */
  hraci: NastaveniHracu;
  /** Automatické efekty TV na události (přirozená 20, přirozená 1, smrt nepřítele, nové kolo…). */
  reakce: Reakce[];
  /** NPC ukázané na TV jako „kdo mluví“ (id z Stul.npc). */
  npc: { id: number | null; viditelny: boolean };
  /** Past / hádanka ukázaná na TV jako svitek s odhalenými nápovědami (id z Stul.zahady). */
  zahada: { id: number | null; viditelna: boolean };
  /** Nástěnka stop na TV. */
  nastenka: { viditelna: boolean };
  /** Scénář sezení: který scénář je otevřený a na kterém kroku (index) se hra nachází – synchronizuje se mezi zařízeními PJ. */
  scenar: { id: number | null; krok: number };
  /** TV kamera na mapě plynule sleduje žeton, který je na tahu. */
  kameraSleduje: boolean;
  /** Velká mapa boje a boj na telefonu: pravidla a stav aktuálního tahu (pohyb, akce, cíl). */
  boj: StavBoje;
  /** Přechod mezi scénami (a mezi scénou a mapou) na TV. */
  prechod: Prechod;
}

export type PrechodTyp = 'prolnuti' | 'zatmivacka' | 'stranka' | 'zadny';
export interface Prechod {
  typ: PrechodTyp;
  /** délka v ms (300–3000) */
  delka: number;
}

export type SpoustecReakce = 'nat20' | 'nat1' | 'smrtNepritele' | 'smrtHrace' | 'noveKolo' | 'zacatekBoje';

export interface Reakce {
  id: string;
  kdy: SpoustecReakce;
  zapnuta: boolean;
  /** okamžitý efekt na TV (Udalost['typ'] bez 'zvuk'/'hudba'/'hod') nebo null */
  efekt: 'blesk' | 'otres' | 'zasah' | 'vybuch' | 'kouzlo' | 'leceni' | null;
  /** zvuk: syntetický klíč (SynthZvuk) nebo id nahraného zvuku dobrodružství */
  synth: SynthZvuk | null;
  zvukId: number | null;
  /** krátký nápis přes obraz (např. „Kritický zásah!“), prázdné = žádný */
  text: string;
}

export interface Odpocet {
  id: string;
  nazev: string;
  /** zbývající počet kol (při 0 vyprší) */
  zbyva: number;
  /** žeton na aktivní mapě, ke kterému se váže (volitelně) */
  tokenId: string | null;
  /** klíč stavu ze STAVY_ZETONU, který se po vypršení sám odebere z žetonu (volitelně) */
  stav: string | null;
  /** ukázat odpočet hráčům (TV a mobily) */
  verejny: boolean;
}

export interface NastaveniHracu {
  /** hráčské telefony jsou zapnuté */
  zapnuto: boolean;
  /** PJ přepínač někdy přepnul sám; pak ho přidání prvního hráče samo nezapne */
  nastavenoRucne?: boolean;
  /** hráči smí posouvat svůj žeton (Token.hrac = jméno hráče) */
  pohybZetonu: boolean;
  /** hráči smí házet kostkou veřejně (TV ukáže animaci) */
  kostky: boolean;
  /** hráči si sami upravují HP své postavy („Dostal jsem zásah“) */
  vlastniHp?: boolean;
}

export interface VrstvaAmbience {
  /** odkaz na YouTube video (nebo id) */
  zdroj: string;
  nazev: string;
  /** 0–100 */
  hlasitost: number;
  zapnuta: boolean;
}

export interface PolozkaIniciativy {
  id: string;
  nazev: string;
  hodnota: number;
  /** žeton na aktivní mapě, který se při tahu zvýrazní */
  tokenId: string | null;
  nepritelId: number | null;
  hrac: boolean;
  /** skrytá před hráči (TV ji neukáže) */
  skryta: boolean;
  /** HP pro boj bez mapy (když položka nemá žeton); se žetonem se HP drží na žetonu */
  hp?: number | null;
  hpMax?: number | null;
  /** záchranné hody proti smrti (hráč na 0 HP): úspěchy / neúspěchy 0–3 */
  smrt?: { uspechy: number; neuspechy: number } | null;
}

export interface Iniciativa {
  zapnuta: boolean;
  kolo: number;
  /** index v seřazených položkách */
  naTahu: number;
  ukazatNaTv: boolean;
  polozky: PolozkaIniciativy[];
}

export type Pocasi = 'jasno' | 'oblacno' | 'zatazeno' | 'dest' | 'bourka' | 'snih' | 'vanice' | 'mlha';

export interface HerniCas {
  /** rok podle letopočtu Dalereckého (DR) */
  rok: number;
  /** 0–11 = měsíce Harptos (Hammer … Nightal) */
  mesic: number;
  /** 1–30; svátky mezi měsíci řeší pole svatek */
  den: number;
  /** název svátku mimo měsíce (Midwinter, Greengrass, Midsummer, Shieldmeet, Highharvestide, Feast of the Moon), jinak null */
  svatek: string | null;
  /** 0–24 (desetinné) */
  hodina: number;
  pocasi: Pocasi;
  /** podle hodiny automaticky nastavovat tmu a nádech scény */
  automatickeSvetlo: boolean;
  /** ukázat na TV malý ukazatel data, času a počasí */
  ukazatNaTv: boolean;
}

export const vychoziStav: Stav = {
  rezim: 'scena',
  scena: null,
  mapa: null,
  prizpusobeni: 'cely',
  kenBurns: true,
  prezentace: { zapnuto: false, interval: 20 },
  atmosfera: 'nic',
  intenzita: 1,
  tma: 0,
  nadech: 'nic',
  text: { titulek: '', podtitulek: '', styl: 'kapitola', viditelny: false },
  hudba: { zdroj: '', prehravat: false, hlasitost: 60, nahodne: false },
  hlasitostEfektu: 80,
  info: {},
  ambience: [],
  iniciativa: { zapnuta: false, kolo: 1, naTahu: 0, ukazatNaTv: true, polozky: [] },
  handout: { id: null, viditelny: false },
  cas: { rok: 1491, mesic: 0, den: 1, svatek: null, hodina: 12, pocasi: 'jasno', automatickeSvetlo: false, ukazatNaTv: false },
  odpocty: [],
  hraci: { zapnuto: false, pohybZetonu: false, kostky: true },
  reakce: [
    { id: 'r-nat20', kdy: 'nat20', zapnuta: true, efekt: 'kouzlo', synth: 'zvon', zvukId: null, text: 'Přirozená 20!' },
    { id: 'r-nat1', kdy: 'nat1', zapnuta: true, efekt: 'otres', synth: 'gong', zvukId: null, text: 'Přirozená 1…' },
    { id: 'r-smrt', kdy: 'smrtNepritele', zapnuta: true, efekt: 'zasah', synth: 'mec', zvukId: null, text: '' },
  ],
  npc: { id: null, viditelny: false },
  zahada: { id: null, viditelna: false },
  nastenka: { viditelna: false },
  scenar: { id: null, krok: 0 },
  kameraSleduje: false,
  boj: {
    pravidla: { diagonaly: '5', hlidatPohyb: 'varovat', hraciJenNaTahu: false, ukazatDosahNaTv: true },
    tah: null,
  },
  prechod: { typ: 'prolnuti', delka: 800 },
};

export function sloucitStav(s: Partial<Stav> | null | undefined): Stav {
  const z = s ?? {};
  return {
    ...vychoziStav,
    ...z,
    prezentace: { ...vychoziStav.prezentace, ...(z.prezentace ?? {}) },
    text: { ...vychoziStav.text, ...(z.text ?? {}) },
    hudba: { ...vychoziStav.hudba, ...(z.hudba ?? {}) },
    info: { ...(z.info ?? {}) },
    ambience: Array.isArray(z.ambience) ? z.ambience : [],
    iniciativa: { ...vychoziStav.iniciativa, ...(z.iniciativa ?? {}), polozky: Array.isArray(z.iniciativa?.polozky) ? z.iniciativa!.polozky : [] },
    handout: { ...vychoziStav.handout, ...(z.handout ?? {}) },
    cas: { ...vychoziStav.cas, ...(z.cas ?? {}) },
    odpocty: Array.isArray(z.odpocty) ? z.odpocty : [],
    hraci: { ...vychoziStav.hraci, ...(z.hraci ?? {}) },
    reakce: Array.isArray(z.reakce) ? z.reakce : vychoziStav.reakce,
    npc: { ...vychoziStav.npc, ...(z.npc ?? {}) },
    zahada: { ...vychoziStav.zahada, ...(z.zahada ?? {}) },
    scenar: { ...vychoziStav.scenar, ...(z.scenar ?? {}) },
    boj: { pravidla: { ...vychoziStav.boj.pravidla, ...(z.boj?.pravidla ?? {}) }, tah: z.boj?.tah ?? null, pohyb: z.boj?.pohyb ?? null },
    nastenka: { ...vychoziStav.nastenka, ...(z.nastenka ?? {}) },
    kameraSleduje: Boolean(z.kameraSleduje),
    prechod: { ...vychoziStav.prechod, ...(z.prechod ?? {}) },
  };
}

export interface Scena {
  id: number;
  /** 'obrazek' = nahraný obrázek; 'youtube' = animovaná scéna (video běží ztlumené ve smyčce), url = náhled;
   *  'klip' = vlastní krátké video (mp4) v úložišti, url = náhled (první snímek), video = adresa mp4. */
  typ: 'obrazek' | 'youtube' | 'klip';
  youtubeId: string | null;
  video?: string | null;
  url: string;
  nazev: string;
  poradi: number;
  sirka: number | null;
  vyska: number | null;
}

export interface Zvuk {
  id: number;
  url: string;
  nazev: string;
}

export interface StulPrehled {
  id: string;
  nazev: string;
  vytvoreno: string;
  /** poslední změna (stav, obsah) */
  upraveno?: string;
  pocetScen: number;
  pocetHracu?: number;
  /** id kampaně, do které dobrodružství patří */
  kampanId?: string | null;
  /** vztah přihlášeného účtu k dobrodružství */
  role?: 'vlastnik' | 'spoluvypravec';
  pocetSpoluvypravecu?: number;
}

export interface Stul {
  id: string;
  nazev: string;
  verze: number;
  stav: Stav;
  sceny: Scena[];
  zvuky: Zvuk[];
  mapy: MapaPrehled[];
  zetony: Zeton[];
  nepratele: Nepritel[];
  presety: Preset[];
  handouty: Handout[];
  npc: Npc[];
  cutsceny: Cutscena[];
  zahady: Zahada[];
  sadyNepratel: SadaNepratel[];
  scenare: Scenar[];
  /** veřejné údaje hráčů (bez e-mailů a klíčů) – pro vizitky, iniciativu, zprávy */
  hraci: HracVerejny[];
  /** Celá mapa, kterou má televize ukázat (stav.rezim === 'mapa' && stav.mapa), jinak null. */
  aktivniMapa: Mapa | null;
  /** kampaň, do které dobrodružství patří (null = samostatné) */
  kampan?: KampanInfo | null;
  /** vlastníkem je host (zkouší bez účtu) – telefon nemá jeho cookie, ovladač přes QR nepůjde */
  hostVlastnik?: boolean;
}

/* ------------------------------------------------------------------ mapy */

/** Podklad mapy. Souřadnice všeho na mapě (mřížka, mlha, žetony, pohled) jsou v pixelech podkladu. */
export interface Podklad {
  typ: 'obrazek' | 'youtube';
  /** obrázek mapy, u YouTube náhled */
  url: string;
  youtubeId?: string | null;
  sirka: number;
  vyska: number;
}

export interface Mrizka {
  zapnuta: boolean;
  /** velikost políčka v pixelech podkladu */
  velikost: number;
  posunX: number;
  posunY: number;
  barva: string;
  /** neprůhlednost čar 0–1 */
  sila: number;
  /** kolik stop má jedno políčko (pro měření) */
  stopy: number;
  /** jak velké se kreslí žetony vůči svému políčku (0,3–1); jen vzhled, pravidla dál počítají s celým políčkem */
  zetony?: number;
}

/** Výchozí měřítko kreslení žetonů (polovina políčka). */
export const VYCHOZI_MERITKO_ZETONU = 0.5;
export const meritkoZetonu = (m: { zetony?: number } | null | undefined) => (typeof m?.zetony === 'number' && m.zetony >= 0.3 && m.zetony <= 1 ? m.zetony : VYCHOZI_MERITKO_ZETONU);

export const vychoziMrizka: Mrizka = { zapnuta: true, velikost: 70, posunX: 0, posunY: 0, barva: '#000000', sila: 0.35, stopy: 5 };

export interface MlhaTah {
  typ: 'odkryt' | 'zakryt';
  tvar: 'obdelnik' | 'stetec' | 'mnohouhelnik';
  /** ploché pole souřadnic [x1, y1, x2, y2, …]; obdélník = dva rohy; štětec = body tahu */
  body: number[];
  /** poloměr štětce v pixelech podkladu */
  polomer?: number;
}

export interface Mlha {
  zapnuta: boolean;
  tahy: MlhaTah[];
}

export type KategorieZetonu = 'hrac' | 'nepritel' | 'npc' | 'objekt';

export interface Token {
  id: string;
  nazev: string;
  /** URL obrázku žetonu (nahraný, z knihovny, nebo ikona /zetony/….svg) */
  obrazek: string | null;
  barva: string;
  kategorie: KategorieZetonu;
  /** střed žetonu v pixelech podkladu */
  x: number;
  y: number;
  /** rychlost chůze ve stopách (30 = 9 m = 6 políček); chybí = podle nepřítele/hráče, jinak 30 */
  rychlost?: number | null;
  /** velikost v políčkách (1 = Medium, 2 = Large, 3 = Huge, 4 = Gargantuan, 0.5 = Tiny) */
  velikost: number;
  skryty: boolean;
  mrtvy: boolean;
  hp: number | null;
  hpMax: number | null;
  /** hráči vidí HP lištu? */
  hpVerejne: boolean;
  /** id hráče (Ucastnik.id jako text), kterému žeton patří – pohled hráče: smí ho posouvat a vidí jeho HP */
  hrac?: string | null;
  /** stavy žetonu (zraněný, omráčený…) – klíče ze STAVY_ZETONU; kreslí se jako barevné kroužky */
  stavy?: string[];
  /** vazba na nepřítele dobrodružství (statistiky, statblok) */
  nepritelId?: number | null;
  ac?: number | null;
  /** světlo, které žeton nese (dynamická mlha): jasné a šeré v stopách */
  svetlo?: { jasne: number; sere: number } | null;
  /** vidění ve tmě v stopách (dynamická mlha) */
  videniVeTme?: number | null;
}

/** Zeď / dveře / okno pro dynamickou mlhu; úsečka v pixelech podkladu. */
export interface Stena {
  id: string;
  /** [x1, y1, x2, y2] */
  body: [number, number, number, number];
  typ: 'zed' | 'dvere' | 'okno';
  /** dveře: otevřené = neblokují výhled */
  otevreno: boolean;
}

export interface Dynamika {
  /** dynamická mlha podle výhledu hráčských žetonů */
  zapnuta: boolean;
  /** okolní světlo 0 (tma, vidí jen se světlem/viděním ve tmě) – 1 (den, vidí vše v dohledu) */
  okolniSvetlo: number;
  /** jednou viděná místa zůstanou ztlumeně odkrytá */
  pamatovat: boolean;
  /** prozkoumané oblasti (polygony výhledu), ploché pole souřadnic na položku */
  prozkoumano: number[][];
}

/** Výřez mapy pro televizi v pixelech podkladu; null = celá mapa. */
export interface Pohled {
  x: number;
  y: number;
  sirka: number;
  vyska: number;
}

export interface MapaPrehled {
  id: number;
  nazev: string;
  podklad: Podklad;
}

export interface Mapa extends MapaPrehled {
  mrizka: Mrizka;
  mlha: Mlha;
  tokeny: Token[];
  pohled: Pohled | null;
  steny: Stena[];
  dynamika: Dynamika;
  doplnky: DoplnkyMapy;
  verze: number;
}

/** Šablona dosahu kouzla/zbraně na mapě (pixely podkladu). */
export interface SablonaDosahu {
  id: string;
  tvar: 'kruh' | 'kuzel' | 'cara' | 'ctverec';
  /** počátek (střed kruhu / vrchol kužele / začátek čáry) */
  x: number;
  y: number;
  /** velikost ve stopách: poloměr kruhu, délka kužele/čáry, strana čtverce */
  velikost: number;
  /** šířka čáry ve stopách (jen 'cara') */
  sirka?: number;
  /** směr v radiánech (kužel, čára) */
  uhel: number;
  barva: string;
  nazev: string;
  /** vidí ji hráči (TV, mobily) */
  verejna: boolean;
}

/** Trasa družiny (mapa světa): body v pixelech podkladu, s popisky zastávek. */
export interface TrasaMapy {
  body: { x: number; y: number; popis: string; den?: string }[];
  barva: string;
  verejna: boolean;
}

export interface DoplnkyMapy {
  /** mapa světa / regionu (cestování, trasa) místo bojové mapy */
  svet: boolean;
  sablony: SablonaDosahu[];
  trasa: TrasaMapy | null;
  /** měřítko mapy světa: kolik mil je jedno políčko mřížky (když svet) */
  milNaPole: number | null;
  /** patro budovy/dungeonu: mapy se stejnou skupinou jsou patra jednoho místa */
  patro?: { skupina: string; nazev: string; poradi: number } | null;
  /** zvukové zóny: když do zóny vstoupí žeton hráče, TV přidá ambienci */
  zony?: ZonaZvuku[];
  /** vlastní animované efekty položené na mapu (runa, portál, magický kruh…) */
  efekty?: EfektNaMape[];
  /** mapa se stmívá podle herního času (Stav.cas) a světla žetonů svítí */
  svetloDne?: boolean;
  /** mihotání světel pochodní a ohňů */
  mihotani?: boolean;
}

export interface ZonaZvuku {
  id: string;
  nazev: string;
  /** mnohoúhelník [x1, y1, x2, y2, …] v pixelech podkladu */
  body: number[];
  /** odkaz na YouTube (ambience) */
  zdroj: string;
  hlasitost: number;
}

export interface EfektNaMape {
  id: string;
  nazev: string;
  x: number;
  y: number;
  /** velikost (průměr) v políčkách */
  velikost: number;
  /** obrázek (PNG/GIF/WebP s průhledností) nebo vestavěný efekt */
  obrazek: string | null;
  vestaveny: 'runa' | 'portal' | 'kruh' | 'ohen' | 'mlha' | 'zare' | null;
  animace: 'pulz' | 'rotace' | 'plamen' | 'zadna';
  barva: string;
  verejny: boolean;
}

export const vychoziDoplnky: DoplnkyMapy = { svet: false, sablony: [], trasa: null, milNaPole: null, patro: null, zony: [], efekty: [], svetloDne: false, mihotani: true };

/** NPC dobrodružství – galerie postav, které PJ ukazuje na TV jako „kdo mluví“. */
export interface Npc {
  id: number;
  jmeno: string;
  obrazek: string | null;
  /** krátký popis vzhledu a povahy (pro PJ i TV) */
  popis: string;
  /** vztah k družině (přítel, nepřítel, zaměstnavatel…) */
  vztah: string;
  /** soukromé poznámky PJ (na TV se neukazují) */
  poznamky: string;
  nepritelId: number | null;
  poradi: number;
}

export type KrokCutsceny =
  | { typ: 'obraz'; url: string; trvani: number; kenBurns?: boolean }
  | { typ: 'video'; youtubeId: string; trvani: number; zacatek?: number }
  /** krátký filmový klip (MP4 z knihovny, např. Mixkit) – přehraje se ztlumeně od `zacatek` po dobu `trvani` */
  | { typ: 'klip'; url: string; trvani: number; zacatek?: number }
  | { typ: 'text'; titulek: string; podtitulek: string; styl: StylTextu; trvani: number }
  | { typ: 'efekt'; efekt: 'blesk' | 'otres' | 'zasah' | 'vybuch' | 'kouzlo' | 'leceni' }
  | { typ: 'zvuk'; synth?: SynthZvuk; zvukId?: number }
  | { typ: 'hudba'; zdroj: string }
  | { typ: 'pauza'; trvani: number }
  | { typ: 'tma'; trvani: number };

/** Cut-scéna: sekvence kroků, kterou TV přehraje jako celoobrazovkovou vložku; na konci se může použít preset. */
export interface Cutscena {
  id: number;
  nazev: string;
  ikona: string;
  kroky: KrokCutsceny[];
  /** preset, který ovladač použije po dohrání (volitelně) – uložen v kroky? ne: samostatně */
  poradi: number;
}

export interface Statistiky {
  sezeni: number;
  prvniSezeni: string | null;
  posledniSezeni: string | null;
  hodu: number;
  prirozenych20: number;
  prirozenych1: number;
  kol: number;
  boju: number;
  scen: number;
  handoutu: number;
  /** nejčastější házející (kdo → počet hodů, nat20) */
  hraci: { kdo: string; hodu: number; nat20: number; nat1: number }[];
}

export const vychoziDynamika: Dynamika = { zapnuta: false, okolniSvetlo: 1, pamatovat: true, prozkoumano: [] };

/* ------------------------------------------------------------------ bestiář a nepřátelé */

export interface PolozkaStatbloku {
  nazev: string;
  popis: string;
}

/** Statblok nestvůry (SRD 5.2 nebo vlastní). Texty akcí jsou v angličtině ze SRD, u vlastních libovolně. */
export interface Statblok {
  nazev: string;
  velikost: string;
  typ: string;
  presvedceni: string;
  ac: number;
  acPopis: string;
  hp: number;
  hpVzorec: string;
  rychlost: string;
  /** síla, obratnost, odolnost, inteligence, moudrost, charisma */
  vlastnosti: { sil: number; obr: number; odl: number; int: number; mou: number; cha: number };
  zachrany: string;
  dovednosti: string;
  odolnosti: string;
  smysly: string;
  jazyky: string;
  cr: number;
  xp: number;
  iniciativa: number;
  rysy: PolozkaStatbloku[];
  akce: PolozkaStatbloku[];
  bonusoveAkce: PolozkaStatbloku[];
  reakce: PolozkaStatbloku[];
  legendarniAkce: PolozkaStatbloku[];
}

export interface BestiePrehled {
  id: number;
  klic: string;
  nazev: string;
  nazevCz: string | null;
  typ: string | null;
  velikost: string | null;
  cr: number | null;
  ac: number | null;
  hp: number | null;
  /** prostředí, kam stvůra patří: 'sever', 'podtemno' */
  prostredi: string[];
  /** zdrojový dokument a licence (SRD 5.2/5.1 = CC BY 4.0, knihy Kobold Press / EN Publishing = OGL 1.0a) */
  zdroj: string;
  licence: string;
  /** klíč dokumentu v Open5e (srd-2024, srd-2014, tob-2023, tob2, tob3, ccdx, a5e-mm) */
  zdrojKlic: string | null;
}

export interface Bestie extends BestiePrehled {
  hpVzorec: string | null;
  staty: Statblok;
}

export type UpravaNepritele = 'zaklad' | 'slabsi' | 'silnejsi' | 'vlastni';

/** Nepřítel uložený v dobrodružství: kopie ze SRD, variace (slabší/silnější) nebo úplně vlastní. */
export interface Nepritel {
  id: number;
  nazev: string;
  /** klíč bestie ze SRD, ze které vychází (null u úplně vlastních) */
  zaklad: string | null;
  uprava: UpravaNepritele;
  staty: Statblok;
  /** obrázek žetonu */
  obrazek: string | null;
  kategorie: KategorieZetonu;
  poznamky: string;
}

/* ------------------------------------------------------------------ presety, handouty, deník */

/** Připravená scéna jedním ťuknutím: uložené klíče stavu, které se při použití přepíšou. */
export interface Preset {
  id: number;
  nazev: string;
  ikona: string;
  data: Partial<Pick<Stav, 'rezim' | 'scena' | 'mapa' | 'atmosfera' | 'intenzita' | 'tma' | 'nadech' | 'text' | 'hudba' | 'ambience' | 'prizpusobeni' | 'kenBurns'>>;
  poradi: number;
}

export interface Handout {
  id: number;
  nazev: string;
  url: string;
  /** volitelný text (dopis, nápis), který se ukáže pod obrázkem */
  text: string;
  poradi: number;
}

export interface ZaznamDeniku {
  id: number;
  cas: string;
  typ: string;
  text: string;
  data: Record<string, unknown>;
}

/** Žeton uložený u dobrodružství (paleta, ze které se přetahuje na mapu). */
export interface Zeton {
  id: number;
  nazev: string;
  url: string;
  kategorie: KategorieZetonu;
}

export type DruhKnihovny = 'mapa' | 'zeton' | 'animovana' | 'hudba' | 'ambience' | 'zvuk' | 'klip';

export interface PolozkaKnihovny {
  id: number;
  druh: DruhKnihovny;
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

export type SynthZvuk = 'hrom' | 'vybuch' | 'mec' | 'kouzlo' | 'leceni' | 'srdce' | 'gong' | 'vitr' | 'buben' | 'zvon';

export type Udalost =
  | { typ: 'blesk' }
  | { typ: 'otres' }
  | { typ: 'zasah' }
  | { typ: 'vybuch' }
  | { typ: 'kouzlo' }
  | { typ: 'leceni' }
  | { typ: 'zvuk'; synth?: SynthZvuk; zvukId?: number }
  | { typ: 'hudba'; prikaz: 'dalsi' | 'predchozi' | 'znovu' }
  /** Veřejný hod kostkou – TV ukáže animaci. Skryté hody DM se na server neposílají. */
  | { typ: 'hod'; vzorec: string; vysledky: number[]; modifikator: number; soucet: number; popis: string; kdo: string }
  /** přehraj cut-scénu (id z Stul.cutsceny) */
  | { typ: 'cutscena'; id: number }
  /** losování: TV roztočí kolo se jmény a zastaví na `vybrany` (index) */
  | { typ: 'losovani'; jmena: string[]; vybrany: number; otazka: string }
  /** vizitka hráčské postavy na TV (id z Stul.hraci) */
  | { typ: 'vizitka'; hracId: number }
  /** karta kouzla na TV (klíč ze SRD, kdo sesílá) */
  | { typ: 'kouzloKarta'; klic: string; kdo: string };

export interface UdalostZaznam {
  id: number;
  typ: Udalost['typ'];
  data: Record<string, unknown>;
}

export interface PollOdpoved {
  verze: number;
  stul?: Stul;
  udalosti: UdalostZaznam[];
  posledni: number;
}

/** Stavy žetonů podle pravidel D&D 5.5 + praktické stavy u stolu. Kreslí se jako barevný kroužek kolem žetonu. */
export const STAVY_ZETONU: { klic: string; nazev: string; barva: string; zkratka: string }[] = [
  { klic: 'zraneny', nazev: 'Zraněný', barva: '#f59e0b', zkratka: 'ZR' },
  { klic: 'vazneZraneny', nazev: 'Vážně zraněný', barva: '#dc2626', zkratka: 'VZ' },
  { klic: 'bezvedomi', nazev: 'V bezvědomí', barva: '#4b5563', zkratka: 'BV' },
  { klic: 'omraceny', nazev: 'Omráčený', barva: '#facc15', zkratka: 'OM' },
  { klic: 'zmameny', nazev: 'Zmámený', barva: '#ec4899', zkratka: 'ZM' },
  { klic: 'otraveny', nazev: 'Otrávený', barva: '#65a30d', zkratka: 'OT' },
  { klic: 'vystraseny', nazev: 'Vystrašený', barva: '#a855f7', zkratka: 'VY' },
  { klic: 'paralyzovany', nazev: 'Paralyzovaný', barva: '#0ea5e9', zkratka: 'PA' },
  { klic: 'zkameneny', nazev: 'Zkamenělý', barva: '#9ca3af', zkratka: 'ZK' },
  { klic: 'zadrzeny', nazev: 'Zadržený', barva: '#b45309', zkratka: 'ZD' },
  { klic: 'uchopeny', nazev: 'Uchopený', barva: '#d97706', zkratka: 'UC' },
  { klic: 'lezici', nazev: 'Ležící', barva: '#78716c', zkratka: 'LE' },
  { klic: 'oslepeny', nazev: 'Oslepený', barva: '#1f2937', zkratka: 'OS' },
  { klic: 'ohluchly', nazev: 'Ohluchlý', barva: '#6b7280', zkratka: 'OH' },
  { klic: 'neviditelny', nazev: 'Neviditelný', barva: '#e5e7eb', zkratka: 'NV' },
  { klic: 'neschopny', nazev: 'Neschopný', barva: '#7c2d12', zkratka: 'NE' },
  { klic: 'vycerpany', nazev: 'Vyčerpaný', barva: '#92400e', zkratka: 'VČ' },
  { klic: 'koncentrace', nazev: 'Koncentrace', barva: '#38bdf8', zkratka: 'KO' },
  { klic: 'pozehnany', nazev: 'Požehnaný', barva: '#fde68a', zkratka: 'PO' },
  { klic: 'proklety', nazev: 'Prokletý', barva: '#581c87', zkratka: 'PR' },
  { klic: 'horici', nazev: 'Hořící', barva: '#f97316', zkratka: 'HO' },
  { klic: 'oznaceny', nazev: 'Označený (cíl)', barva: '#ef4444', zkratka: 'CÍL' },
];

/** Hráč u stolu s osobním odkazem (pohled hráče na mobilu). Token.hrac = String(Ucastnik.id). */
export interface Ucastnik {
  id: number;
  jmeno: string;
  postava: string;
  email: string;
  barva: string;
  pozvano: string | null;
  /** osobní odkaz /hrac/:stul?k=… (jen pro PJ) */
  odkaz: string;
  portret?: string | null;
  /** kulatý hráčský žeton (URL) */
  zeton?: string | null;
  citat?: string;
  popis?: string;
  bonusy?: Record<string, number>;
  kouzla?: string[];
}

/* ------------------------------------------------------------------ krok 6 */

export interface NapovedaZahady {
  text: string;
  odhalena: boolean;
}

/** Past nebo hádanka: zadání a nápovědy se ukazují hráčům na TV jako svitek, řešení vidí jen PJ. */
export interface Zahada {
  id: number;
  nazev: string;
  typ: 'past' | 'hadanka';
  zadani: string;
  napovedy: NapovedaZahady[];
  reseni: string;
  obrazek: string | null;
  poznamky: string;
  poradi: number;
}

export interface SadaNepratel {
  id: number;
  nazev: string;
  polozky: { nepritelId: number; pocet: number }[];
}

/** Hráč bez citlivých údajů (bez e-mailu a klíče). */
export interface HracVerejny {
  id: number;
  jmeno: string;
  postava: string;
  barva: string;
  portret: string | null;
  /** kulatý hráčský žeton (URL obrázku) vytvořený z portrétu – pokládá se na mapy */
  zeton?: string | null;
  citat: string;
  popis: string;
  /** bonusy pro tajné hody PJ (vnimani, vhled, prirodaPrezitiu…) – vidí jen PJ a hráč sám */
  bonusy: Record<string, number>;
  /** klíče kouzel ze SRD, která postava zná */
  kouzla: string[];
}

export interface KouzloPrehled {
  id: number;
  klic: string;
  nazev: string;
  nazevCz: string | null;
  uroven: number;
  skola: string | null;
}

export interface Kouzlo extends KouzloPrehled {
  data: {
    nazev: string; uroven: number; skola: string; sesilani: string; dosah: string; slozky: string; material: string; trvani: string;
    koncentrace: boolean; ritual: boolean; popis: string; vyssiUrovne: string; zachrana: string; utok: boolean; zraneni: string;
    typyZraneni: string; tvar: string | null; velikostTvaru: number | null; povolani: string[];
  };
  zdroj: string;
  licence: string;
}

export interface Zapisek {
  id: number;
  autor: string;
  ucastnikId: number | null;
  text: string;
  vytvoreno: string;
  /** v kampani: dobrodružství, do kterého zápisek patří */
  stulId?: string;
  stulNazev?: string;
}

export interface ZpravaHraci {
  id: number;
  ucastnikId: number;
  text: string;
  precteno: string | null;
  vytvoreno: string;
}

export interface KartaNastenky {
  id: string;
  x: number;
  y: number;
  typ: 'npc' | 'misto' | 'stopa' | 'obrazek' | 'text';
  /** odkaz na NPC id / scénu / handout (volitelně) */
  ref: number | null;
  nadpis: string;
  text: string;
  obrazek: string | null;
  barva: string;
  /** vidí ji hráči na TV */
  verejna: boolean;
}

export interface NitNastenky {
  id: string;
  od: string;
  do: string;
  barva: string;
  popis: string;
}

export interface Nastenka {
  karty: KartaNastenky[];
  nite: NitNastenky[];
  verze: number;
}

/* ------------------------------------------------------------------ scénář sezení */

/** Jeden krok (beat) sezení: co se ukáže na TV + tahák pro PJ. */
export interface KrokScenare {
  /** stabilní id kroku (crypto.randomUUID) */
  id: string;
  nazev: string;
  /** tahák pro PJ: co říct, co se stane, obtížnosti hodů, odměny… (vidí jen PJ) */
  poznamka: string;
  /** klíče stavu, které se při spuštění kroku nastaví (stejně jako preset); prázdné = TV se nemění */
  stav: Preset['data'];
  /** volitelně při spuštění: ukázat kartu NPC „kdo mluví“ */
  npc?: number | null;
  /** volitelně: ukázat handout */
  handout?: number | null;
  /** volitelně: přehrát cut-scénu */
  cutscena?: number | null;
  /** cut-scéna se spustí sama při startu kroku (jinak jen tlačítko v herním režimu) */
  cutscenaAuto?: boolean;
  /** při startu kroku nechat viditelné předchozí NPC / handout / hádanku (jinak se schovají) */
  nechatPredchozi?: boolean;
  /** volitelně: ukázat past/hádanku */
  zahada?: number | null;
  /** volitelně: sada nepřátel připravená „do boje“ (jen nabídka tlačítka, nespouští se sama) */
  sadaNepratel?: number | null;
  /** odhad trvání v minutách (pro přehled délky sezení) */
  minuty?: number | null;
}

export interface Scenar {
  id: number;
  nazev: string;
  kroky: KrokScenare[];
  poradi: number;
}

/* ------------------------------------------------------------------ kampaně */

/** Kampaň, do které dobrodružství patří (v Stul.kampan). */
export interface KampanInfo {
  id: string;
  nazev: string;
  /** dobrodružství, kde je právě družina */
  aktivniStul: string | null;
}

/** Člen družiny kampaně – jen veřejné údaje. */
export interface ClenDruziny {
  id: number;
  jmeno: string;
  postava: string;
  barva: string;
  zeton: string | null;
  portret: string | null;
  /** dobrodružství, kde hráč právě je */
  stulId?: string;
}

export interface KampanPrehled {
  id: string;
  nazev: string;
  popis: string;
  aktivniStul: string | null;
  aktivniNazev: string | null;
  vytvoreno: string;
  upraveno: string;
  dobrodruzstvi: { id: string; nazev: string }[];
  druzina: ClenDruziny[];
}

export interface DobrodruzstviKampane {
  id: string;
  nazev: string;
  vytvoreno: string;
  upraveno: string;
  /** poslední změna obsahu nebo poslední zápis v deníku */
  posledniZmena: string;
  pocetScen: number;
  pocetMap: number;
  pocetNpc: number;
  pocetNepratel: number;
  /** hráči dobrodružství, kteří nepatří do družiny */
  pocetMistnichHracu: number;
  cas: HerniCas | null;
}

export interface NpcKampane extends Npc {
  stulId: string;
  stulNazev: string;
}

export interface NepritelKampane {
  id: number;
  nazev: string;
  kategorie: KategorieZetonu;
  obrazek: string | null;
  zaklad: string | null;
  uprava: UpravaNepritele;
  cr: number | null;
  typ: string | null;
  stulId: string;
  stulNazev: string;
}

export interface KampanDetail {
  kampan: { id: string; nazev: string; popis: string; aktivniStul: string | null; vytvoreno: string; upraveno: string };
  dobrodruzstvi: DobrodruzstviKampane[];
  druzina: ClenDruziny[];
  npc: NpcKampane[];
  nepratele: NepritelKampane[];
}

/** Sídlo družiny spolu s herním datem, podle kterého se počítají stavby. */
export interface OdpovedSidla {
  sidlo: import('./sidlo/pravidla.js').Sidlo | null;
  verze: number;
  cas: HerniCas;
  /** pořadí herního dne (viz poradiDne) */
  den: number;
}

export interface ZaznamKroniky extends ZaznamDeniku {
  stulId: string;
  stulNazev: string;
}

export interface StrankaKroniky {
  zaznamy: ZaznamKroniky[];
  /** kurzor pro další (starší) stránku, null = konec */
  dalsi: string | null;
}

/* ------------------------------------------------------------------ bojový režim */

export interface PravidlaBoje {
  /**
   * počítání vzdáleností: '5' = úhlopříčka 1 pole (pravidla 2024), '5-10-5' = každá druhá úhlopříčka 2 pole,
   * 'euklid' = skutečná vzdálenost (zaokrouhlená na celá pole), 'manhattan' = bez úhlopříček (jen vodorovně a svisle)
   */
  diagonaly: '5' | '5-10-5' | 'euklid' | 'manhattan';
  /** hlídání pohybu na tahu: vypnuto / jen varovat (červená trasa) / zablokovat pohyb nad limit */
  hlidatPohyb: 'vypnuto' | 'varovat' | 'blokovat';
  /** hráči smí hýbat svým žetonem z mobilu jen na svém tahu (a v rámci zbývajícího pohybu podle hlídání) */
  hraciJenNaTahu: boolean;
  /** na TV ukázat dosah pohybu postavy na tahu */
  ukazatDosahNaTv: boolean;
}

/** Stav aktuálního tahu – nuluje se při každém posunu iniciativy. */
export interface TahBoje {
  /** položka iniciativy na tahu */
  polozkaId: string;
  tokenId: string | null;
  /** kde žeton stál na začátku tahu (px podkladu) */
  start: { x: number; y: number } | null;
  /** ušlá políčka v tomto tahu (součet úseků) */
  ujito: number;
  /** body trasy v tomto tahu (px podkladu), pro vykreslení */
  trasa: [number, number][];
  /** sprint (Dash) = dvojnásobný pohyb */
  sprint: boolean;
  /** pohyb obtížným terénem = každé políčko za dvě */
  obtiznyTeren: boolean;
  /** využité akce v tahu */
  akce: boolean;
  bonusova: boolean;
  reakce: boolean;
  /** vybraný cíl (tokenId) – pro dosah, viditelnost a odečet HP */
  cil: string | null;
}

/** Poslední dokončený přesun žetonu – TV a telefony ho na ~2 s ukážou (i přes Chromecast, bez živého vysílání). */
export interface PosledniPohyb {
  /** jedinečné id přesunu (podle něj se pozná nový přesun) */
  id: string;
  mapaId: number;
  tokenId: string;
  /** body trasy od startu po cíl (px podkladu) */
  trasa: [number, number][];
  /** popisek, např. „4 pole · 6 m“ */
  text: string;
}

export interface StavBoje {
  pravidla: PravidlaBoje;
  tah: TahBoje | null;
  /** poslední přesun žetonu (ukáže se na TV a telefonech) */
  pohyb?: PosledniPohyb | null;
}

/* ---------------------------------------------------------------- správa aplikace, zpětná vazba, zálohy */

export interface SpravaSouhrn {
  /** registrované účty (bez hostů) */
  ucty: number;
  /** hosté – vyzkoušení bez registrace */
  hoste: number;
  hoste7: number;
  overeno: number;
  blokovano: number;
  dobrodruzstvi: number;
  bezVlastnika: number;
  kampane: number;
  ulozeno: number;
  registrace7: number;
  registrace30: number;
  /** nových relací (přihlášení) za 7 dní */
  prihlaseni7: number;
  /** účtů přihlášených za 7 dní */
  aktivni7: number;
  zalohy: number;
  zalohyBajtu: number;
  /** nevyřízené zprávy zpětné vazby */
  zpetnaVazba: number;
}

export interface SpravaUcet {
  id: string;
  email: string;
  jmeno: string;
  vytvoreno: string;
  posledniPrihlaseni: string | null;
  overen: boolean;
  blokovan: boolean;
  spravce: boolean;
  /** host bez registrace */
  host?: boolean;
  ulozenoBajtu: number;
  limitBajtu: number;
  dobrodruzstvi: number;
  /** účet přihlášeného správce */
  ja: boolean;
}

export interface SpravaPrehled {
  souhrn: SpravaSouhrn;
  celkem: number;
  strana: number;
  naStranu: number;
  ucty: SpravaUcet[];
}

export interface SpravaDobrodruzstvi {
  id: string;
  nazev: string;
  vytvoreno: string;
  upraveno: string | null;
  kampan: string | null;
  bajtu: number;
  scen: number;
  map: number;
  hracu: number;
  zaloh: number;
  posledniZaloha: string | null;
}

export type TypZpetneVazby = 'chyba' | 'napad' | 'dotaz';

export interface ZpravaZpetneVazby {
  id: number;
  typ: TypZpetneVazby;
  text: string;
  kontext: { cesta?: string; prohlizec?: string; sestaveni?: string; obrazovka?: string };
  kontakt: string | null;
  vytvoreno: string;
  vyrizeno: boolean;
  ucetId: string | null;
  ucetEmail: string | null;
  ucetJmeno: string | null;
}

export interface ZalohaDobrodruzstvi {
  id: number;
  vytvoreno: string;
  druh: 'auto' | 'rucni';
  velikost: number;
  verzeStolu: number;
  popis: string;
}
