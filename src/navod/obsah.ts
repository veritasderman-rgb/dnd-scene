/**
 * Obsah návodu. Texty používají drobné značky:
 *  **tučně**, `Klávesa` (vykreslí se jako <kbd>), [text](/cesta/{d}) – {d} se nahradí id dobrodružství.
 */
export type Blok =
  | { t: 'p'; x: string }
  | { t: 'h'; x: string }
  | { t: 'ol'; x: string[] }
  | { t: 'ul'; x: string[] }
  | { t: 'tip'; x: string }
  | { t: 'pozor'; x: string }
  | { t: 'kbd'; x: [string, string][] };

export interface Kapitola {
  id: string;
  ikona: string;
  nazev: string;
  /** krátký úvod pod nadpisem */
  uvod: string;
  bloky: Blok[];
}

export const KAPITOLY: Kapitola[] = [
  {
    id: 'rychly-start',
    ikona: '⚡',
    nazev: 'Rychlý start (5 minut)',
    uvod: 'Od prázdné stránky k první scéně na televizi.',
    bloky: [
      {
        t: 'ol',
        x: [
          'Na úvodní stránce založ **dobrodružství** (jedna kampaň nebo jedna hra). Otevře se ovladač.',
          'V ovladači otevři záložku **Scény** a nahraj pár obrázků: ilustrace míst, portréty, cokoli, co chceš ukázat. Obrázky se v prohlížeči zmenší samy.',
          'Na záložce **Hudba** vlož odkaz na playlist nebo video z YouTube a ulož ho do oblíbených.',
          'Na počítači otevři [televizi](/tv/{d}) v Chromu. Klikni na **Spustit scénu** (jinak prohlížeč nepustí zvuk) a stiskni `F` pro celou obrazovku.',
          'V Chromu zvol ⋮ → **Odeslat…** → vyber Chromecast → **Odeslat kartu**. Obraz se objeví na televizi.',
          'Na telefonu naskenuj QR kód z televize (nebo otevři [ovladač](/ovladac/{d})) a klepnutím na scénu ji ukaž družině.',
        ],
      },
      { t: 'tip', x: 'Při první přípravě ti pomůže **Průvodce přípravou**: na úvodní stránce klepni u dobrodružství na „Příprava“. Ukáže, co už máš hotové a co ještě chybí.' },
      { t: 'p', x: 'Zbytek návodu si nech jako tahák. Najdeš v něm, co kde připravit, jak hrát boj s mapou, jak pozvat hráče a co dělat, když se něco zasekne.' },
    ],
  },
  {
    id: 'priprava',
    ikona: '📜',
    nazev: 'Příprava dobrodružství',
    uvod: 'Co, kdy a kde připravit. Nemusíš všechno, začni scénami a hudbou.',
    bloky: [
      { t: 'h', x: 'Scény a obrázky' },
      { t: 'p', x: 'Scéna je obrázek na celou televizi: místo, město, hostinec, portrét. Nahraj je v [ovladači](/ovladac/{d}#sceny) na záložce **Scény**. Zdarma najdeš hotové obrázky v [knihovně](/knihovna/{d}), kde jsou i **animované scény** z YouTube (video běží ztlumené ve smyčce).' },
      { t: 'ul', x: [
        'Pořadí scén měníš přetažením, název upravíš klepnutím na pero.',
        '**Prezentace** je automatické střídání scén v nastaveném intervalu. Hodí se na přestávku nebo na příchod hostů.',
        '**Připravené scény** (presety) uloží najednou obraz, hudbu, atmosféru a tmu. Jedním ťuknutím pak přepneš celou náladu.',
      ] },
      { t: 'h', x: 'Hudba a ambience' },
      { t: 'p', x: 'Na záložce **Hudba** vlož odkaz na YouTube playlist nebo video. Playlist se uloží do **Oblíbených**, takže ho příště pustíš jedním klepnutím. V knihovně je i hotová hudba a **ambience** (déšť, oheň, hluk taverny). Ambience se vrství, až tři zároveň, každá s vlastní hlasitostí.' },
      { t: 'tip', x: 'Některá videa mají zakázané vkládání do jiných stránek. Televize je sama přeskočí. Když něco nehraje, zkus jiné video nebo playlist.' },
      { t: 'h', x: 'Mapy: knihovna, nahrání, generátor' },
      { t: 'p', x: 'Mapu získáš třemi způsoby.' },
      { t: 'ol', x: [
        '**Z [knihovny](/knihovna/{d})**: asi 1800 volně dostupných map. Klepni na „Použít“ a mapa se zkopíruje do dobrodružství.',
        '**Nahráním nebo z odkazu**: v [mapovém editoru](/mapa/{d}) vlevo nahraj obrázek, vlož adresu obrázku nebo odkaz na animovanou mapu z YouTube. Obrázek má mít do zhruba 4 MB.',
        '**[Generátorem](/generator/{d})**: náhodný dungeon s chodbami, místnostmi a plánem střetnutí. Čísla, nepřátele, pasti a tajné dveře vidíš jen ty, do obrázku mapy se nekreslí.',
      ] },
      { t: 'h', x: 'Kalibrace mřížky' },
      { t: 'p', x: 'Aby sedělo měřítko a pohyb po políčkách, musí editor vědět, jak velké je na mapě jedno políčko.' },
      { t: 'ol', x: [
        'V mapovém editoru stiskni `G` (nástroj Kalibrace).',
        'Táhni myší přes přesně **jedno políčko** mapy.',
        'Pokud mapa nemá mřížku, nastav velikost políčka ručně a mřížku posuň, dokud nesedí s čarami na obrázku.',
      ] },
      { t: 'h', x: 'Žetony' },
      { t: 'p', x: 'Žetony přetáhneš z palety vlevo na mapu. Nahraj vlastní, vlož z odkazu nebo vezmi z knihovny. Rychlý žeton bez obrázku vznikne ze jména a barvy. Každý žeton má kategorii (hráč, nepřítel, NPC, objekt), velikost, životy a stavy. Žeton hráče můžeš přiřadit konkrétnímu hráči, aby ho mohl na mobilu posouvat.' },
      { t: 'h', x: 'Nepřátelé, varianty a sady' },
      { t: 'p', x: 'V [bestiáři](/bestiar/{d}) je několik stovek nestvůr z SRD 5.2 česky. Každou přidáš do dobrodružství:' },
      { t: 'ul', x: [
        '**tak, jak je** (základní),',
        'jako **slabší** nebo **silnější** variantu (upraví se obtížnost a statistiky),',
        'nebo si vytvoříš **vlastního nepřítele**.',
      ] },
      { t: 'p', x: 'Uložení nepřátelé se objeví v paletě „Nepřátelé dobrodružství“ v mapovém editoru. Přetáhni je na mapu a máš i statblok a rychlé hody. Z nepřátel dobrodružství si v ovladači na záložce **Boj** složíš **sady nepřátel** (například „4 goblini a vůdce“) a do boje je vložíš naráz.' },
      { t: 'h', x: 'NPC, handouty, pasti a hádanky, cut-scény' },
      { t: 'ul', x: [
        '**Postavy (NPC)**: v menu ovladače. Karta s portrétem a jménem se ukáže na televizi jako „kdo mluví“.',
        '**Handouty**: dopisy, mapy pokladů, nápisy. Nahraješ je na záložce Scény a jedním klepnutím je ukážeš na televizi.',
        '**Pasti a hádanky**: v menu ovladače. Zadání a nápovědy se ukážou na televizi jako svitek, nápovědy odhaluješ postupně. Řešení vidíš jen ty.',
        '**Cut-scény**: krátké filmové vložky z kroků (obraz, text, efekt, zvuk, hudba, pauza, ztmavení). Začni hotovou šablonou.',
      ] },
      { t: 'h', x: 'Nástěnka zjištění' },
      { t: 'p', x: '[Nástěnka](/nastenka/{d}) je tabule s kartami (NPC, místa, stopy) propojenými nitěmi. Každá karta i nit může být veřejná. Veřejné karty můžeš zapnout na televizi, takže družina vidí, co už zjistila. Veřejná nit se ukáže jen tehdy, když jsou veřejné obě karty, které spojuje.' },
      { t: 'h', x: 'Hráči a pozvánky e-mailem' },
      { t: 'ol', x: [
        'V ovladači otevři Menu → **Hráči** (nebo rovnou [tady](/ovladac/{d}#hraci)).',
        'Přidej každého hráče: jméno, postavu a e-mail.',
        'Klepni na **Pozvat**. Každý dostane e-mail s osobním odkazem. Odkaz je tajný a patří jen jemu.',
        'Zapni **Pohled hráčů** a podle chuti povol pohyb žetonů, veřejné hody a vlastní úpravu životů.',
      ] },
    ],
  },
  {
    id: 'pred-hrou',
    ikona: '📺',
    nazev: 'Před hrou',
    uvod: 'Zapojení televize, ovladač v telefonu, zvuk a PIN.',
    bloky: [
      { t: 'h', x: 'Televize: laptop, Chrome a Chromecast' },
      { t: 'ol', x: [
        'Připoj laptop a Chromecast do stejné wifi sítě.',
        'Na laptopu otevři v **Chromu** [televizi](/tv/{d}). Jiný prohlížeč na odesílání nestačí.',
        'Klikni na **Spustit scénu**. Prohlížeč pouští zvuk až po kliknutí, proto tu úvodní obrazovku vidíš.',
        'Zvol ⋮ → **Odeslat…** → vyber Chromecast. U zdroje zvol **Odeslat kartu**.',
        'Na televizi stiskni na laptopu `F` pro celou obrazovku (platí i v okně televize). Klávesu stiskni v kartě televize, ne v ovladači.',
      ] },
      { t: 'pozor', x: 'Laptop musí zůstat zapnutý a karta televize otevřená po celou hru. Vypni v laptopu spánek a spořič obrazovky. Starý Chromecast sám od sebe webové stránky neotevře.' },
      { t: 'h', x: 'Ovladač na mobilu' },
      { t: 'p', x: 'Na úvodní obrazovce televize je QR kód. Naskenuj ho iPhonem a otevře se [ovladač](/ovladac/{d}). Ovládat může víc zařízení najednou, třeba telefon a tablet. Na iPhonu si ovladač přidej na plochu přes Sdílet → Přidat na plochu, bude se chovat jako aplikace.' },
      { t: 'h', x: 'PIN' },
      { t: 'p', x: 'Když je v aplikaci nastavený PIN (proměnná `APP_PIN`), vyžádá si ho seznam dobrodružství a ovladač. Zadáš ho jednou a prohlížeč si ho pamatuje. Televize a odkazy pro hráče PIN nechtějí, aby fungovaly bez přihlašování.' },
      { t: 'h', x: 'Test zvuku' },
      { t: 'ol', x: [
        'V ovladači na záložce **Efekty** klepni na efekt (třeba Blesk) nebo na některý ze zvuků a poslouchej, jestli zvuk jde z televize.',
        'Na záložce **Hudba** pusť playlist a nastav hlasitost.',
        'Hlasitost efektů a hudby jsou dva oddělené posuvníky. Celkovou hlasitost nastav na televizi.',
      ] },
      { t: 'tip', x: 'Ovladač nahoře ukazuje „TV připojena“ nebo „TV zatím nepřipojena“. Když je nepřipojena, zkontroluj na laptopu, že je karta televize otevřená a nespí.' },
    ],
  },
  {
    id: 'behem-hry',
    ikona: '🎲',
    nazev: 'Během hry',
    uvod: 'Všechno, co ovládáš z mobilu u stolu.',
    bloky: [
      { t: 'h', x: 'Scény a hudba' },
      { t: 'p', x: 'Záložka **Scény**: klepni na obrázek a televize se plynule přepne. **Pomalý pohyb obrazu** (Ken Burns) obrázek jemně přibližuje. Přepínač zobrazení volí, jestli se obrázek vejde celý, nebo vyplní obrazovku. Záložka **Hudba** spustí nebo zastaví playlist, přeskočí skladbu a nastaví hlasitost.' },
      { t: 'h', x: 'Efekty a zvuky' },
      { t: 'p', x: 'Záložka **Efekty** má okamžité efekty (blesk, otřes, zásah, výbuch, kouzlo, léčení), **atmosféru** (sníh, vánice, déšť, bouřka, jiskry, mlha, magie, popel) s intenzitou, **tmu a nádech** (krev, mráz, jed, zlato, noc) a zvuky. Vlastní zvuky nahraješ (MP3) nebo vezmeš z knihovny. **Automatické reakce** pustí efekt a zvuk samy při přirozené 20, přirozené 1 nebo smrti nepřítele.' },
      { t: 'h', x: 'Text přes obraz' },
      { t: 'p', x: 'Záložka **Text**: napiš titulek a podtitulek a vyber styl. **Kapitola** je velký nadpis, **Místo** název lokace, **Řeč** repliku NPC. Text se objeví přes obraz a můžeš ho skrýt. Posledních pět textů najdeš v historii.' },
      { t: 'h', x: 'Čas a počasí' },
      { t: 'p', x: 'Na záložce Efekty nastavíš herní datum podle kalendáře Harptos, hodinu a počasí. Při **automatickém světle podle času** se podle hodiny sama upraví tma a nádech scény. Malý ukazatel data a času můžeš zapnout na televizi.' },
      { t: 'h', x: 'Mapa a mlha války' },
      { t: 'p', x: 'Na záložce **Mapy** vybereš, kterou mapu ukáže televize. Žetony, mřížku a mlhu upravuješ v [mapovém editoru](/mapa/{d}) na počítači, tlačítko `T` mapu ukáže na televizi. **Mlha války** celou mapu hráčům zakryje. Odkrýváš ji obdélníkem (`R`), štětcem (`B`) nebo mnohoúhelníkem (`P`). Zpět ji zakryješ stejnými nástroji se `Shift`. Skryté žetony vidíš jen ty. Tlačítko **Náhled hráčů** (`N`) ukáže přesně to, co vidí televize.' },
      { t: 'p', x: '**Dynamická mlha** používá zdi, dveře a okna: po nakreslení zdí (`W`), dveří (`D`) a oken (`O`) se mlha odkrývá podle výhledu hráčských žetonů, okolního světla a světla či vidění ve tmě, které žeton nese. Jednou viděná místa mohou zůstat ztlumeně odkrytá.' },
      { t: 'h', x: 'Boj: iniciativa' },
      { t: 'ol', x: [
        'Na záložce **Boj** přidej nepřátele z dobrodružství (nebo celou sadu). Nepřátelé **hází virtuálně**, iniciativu jim vygeneruje aplikace.',
        'Hráči házejí **fyzicky**. Hodnotu napíšou do telefonu (v pohledu hráče na záložce Boj), nebo ji zadáš ty ručně u jména.',
        'Zapni **Boj zapnut**. Pořadí se seřadí a televize ho ukáže.',
        'Tlačítky u tahu posouváš kolo. Na mapě se zvýrazní žeton, který je na tahu. Tahy můžeš posouvat i z editoru mapy (`]` a `[`).',
      ] },
      { t: 'tip', x: 'Nepřátele můžeš v pořadí **skrýt** před hráči (ikona oka) a odhalit je, až se objeví.' },
      { t: 'h', x: 'Odečítání životů na tři ťuknutí' },
      { t: 'p', x: 'Hráč hodí fyzicky, ty rozhodneš, zda zasáhl, a zadáš číslo.' },
      { t: 'ol', x: [
        '**Vyber cíl**: klepni na bojovníka.',
        '**Zadej číslo**: na číselné klávesnici nebo rychlou hodnotou. U úspěšné záchrany můžeš zapnout polovinu zranění.',
        'Klepni na **Zásah** (nebo **Léčení**). Životy se přepíšou, žeton se překreslí a zápis jde do deníku.',
      ] },
      { t: 'p', x: 'Pak je na řadě další hráč. Chybu vrátí tlačítko Zpět. Při nule životů nepřítel padne a hráč je v bezvědomí, kde se mu počítají **záchrany proti smrti**.' },
      { t: 'h', x: 'Stavy žetonů a odpočty' },
      { t: 'p', x: 'Žeton může mít stavy jako Omráčený, Otrávený, Hořící, Koncentrace, Požehnaný nebo Označený. V editoru stiskni `S` a vyber stav. Zraněný a Vážně zraněný se dopočítají z životů sami. **Odpočty v kolech** (například „Zmámený na 3 kola“ nebo „koncentrace 10 kol“) se snižují s každým novým kolem. Po vypršení se dá stav ze žetonu sám odebrat. Odpočet můžeš ukázat hráčům.' },
      { t: 'h', x: 'Šablony dosahu a kamera' },
      { t: 'p', x: 'V editoru nástrojem `A` nakreslíš kouzlo: kruh, čtverec, čáru nebo kužel (Ohnivá koule, Dech draka a další předvolby). V oblasti vidíš, které žetony zasáhne, a můžeš jim hromadně dát zranění nebo stav. Přepínač **Kamera sleduje tah** na televizi plynule najíždí na žeton, který je na tahu.' },
      { t: 'h', x: 'Losování, tajné hody, zprávy, vizitky a kouzla' },
      { t: 'ul', x: [
        '**Losování** (Menu): vybere jednoho z družiny a ukáže to na televizi.',
        '**Kostky**: plovoucí panel s hody. Veřejný hod se na televizi ukáže s animací. **Tajný hod** (d20 plus bonus za každého hráče, například na vnímání) vidíš jen ty.',
        '**Soukromé zprávy**: napíšeš hráči zprávu, uvidí ji jen on v pohledu hráče.',
        '**Vizitky**: portrét, citát a popis postavy. Ukážeš je na televizi, když se družina potkává s novou postavou.',
        '**Karty kouzel**: hráč si v pohledu hráče vybere svá kouzla ze SRD a může ti kartu poslat na televizi.',
        '**Deník sezení** sám zaznamenává boje, kola a hody. Poznámky si můžeš dopsat.',
      ] },
    ],
  },
  {
    id: 'zetony-mapa',
    ikona: '🗺',
    nazev: 'Žetony a mapa',
    uvod: 'Ovládání mapového editoru, klávesy a hromadné akce.',
    bloky: [
      { t: 'p', x: 'Mapový editor je pro počítač. Klávesnice funguje, když nepíšeš do textového pole. Stejný seznam si otevřeš v editoru klávesou `?`.' },
      { t: 'h', x: 'Nástroje' },
      { t: 'kbd', x: [
        ['V', 'Výběr a přesun žetonů'],
        ['R / B / P', 'Odkrýt mlhu: obdélník / štětec / mnohoúhelník (dvojklik nebo Enter uzavře)'],
        ['Shift + R / B / P', 'Zakrýt mlhu stejnými nástroji'],
        ['G', 'Kalibrace mřížky (táhni přes jedno políčko)'],
        ['W / D / O', 'Kreslit zdi / dveře / okna (Esc, Enter nebo dvojklik ukončí)'],
        ['A', 'Šablony dosahu kouzel'],
        ['M', 'Pravítko (na mapě světa míle a dny cesty)'],
        ['C', 'Trasa družiny (klik přidá zastávku)'],
        ['E', 'Efekty na mapě (runa, portál, magický kruh, oheň, mlha, záře, GIF)'],
        ['Z', 'Zvuková zóna (klikej body, Enter uzavře)'],
        ['N', 'Náhled hráčů: to, co vidí televize'],
        ['T', 'Ukázat tuto mapu na televizi'],
      ] },
      { t: 'h', x: 'Pohyb po mapě' },
      { t: 'kbd', x: [
        ['Kolečko myši', 'Přiblížení kolem kurzoru'],
        ['Mezerník + tažení', 'Posun mapy (též prostřední nebo pravé tlačítko)'],
        ['F nebo 0', 'Přizpůsobit mapu oknu'],
        ['+ / −', 'Přiblížit / oddálit'],
        ['Esc', 'Zrušit výběr nebo rozpracovaný tvar'],
        ['Ctrl + Z', 'Zpět (žetony, mlha, zdi, šablony, trasa)'],
        ['?', 'Přehled všech zkratek (také tlačítko ⌨ Zkratky)'],
      ] },
      { t: 'h', x: 'Výběr více žetonů a hromadné akce' },
      { t: 'kbd', x: [
        ['Shift + klik / rámeček', 'Přidat do výběru'],
        ['Ctrl + A', 'Vybrat všechny žetony'],
        ['Šipky', 'Posun výběru o políčko (Shift = o pět)'],
        ['Alt při tažení', 'Bez přichytávání k mřížce'],
        ['Ctrl + D', 'Duplikovat vybrané žetony'],
        ['H', 'Skrýt nebo ukázat vybrané žetony hráčům'],
        ['K', 'Označit vybrané jako mrtvé'],
        ['S', 'Rychlý výběr stavů vybraných žetonů'],
        ['Delete', 'Smazat vybrané žetony, zeď, šablonu nebo zastávku'],
        ['] / [', 'Další / předchozí tah v iniciativě'],
      ] },
      { t: 'p', x: 'Vybrané žetony mají v panelu vpravo společný inspektor: velikost, kategorie, stavy, odpočty a hromadné zásahy či léčení číselnou klávesnicí. V poli zásahu potvrdí `Enter` zásah, `Shift` + `Enter` léčení.' },
      { t: 'h', x: 'Patra' },
      { t: 'p', x: 'Mapy se **stejným názvem budovy** jsou patra jednoho místa. Nahoře nad mapou mezi patry přepínáš a žetony přesouváš o patro výš nebo níž. Budovu a název patra nastavíš v dialogu mapy.' },
      { t: 'h', x: 'Zvukové zóny' },
      { t: 'p', x: 'Nástrojem `Z` obkresli oblast na mapě a přiřaď jí odkaz na YouTube s ambience (například potok, hospoda, jeskyně). Když žeton vejde do zóny, ambience se na televizi plynule zesílí, po odchodu doznívá. U každé zóny nastavíš zdroj a hlasitost.' },
      { t: 'h', x: 'Efekty a den a noc' },
      { t: 'p', x: 'Nástrojem `E` umístíš na mapu efekty: runu, portál, magický kruh, oheň, mlhu, záři nebo vlastní animovaný GIF (PNG, GIF a WebP s průhledností). Panel **Den a noc** přepíná světelnou náladu mapy. Pochodeň, lucerna nebo kouzlo Světlo u žetonu určuje, kolik políček vidí jasně a kolik v šeru.' },
      { t: 'p', x: 'Na mapě kontinentu nebo regionu zapni **mapu světa**: pravítko pak ukáže míle a dny cesty podle tempa a mřížka se schová. Trasou družiny (`C`) vyznačíš cestu a navštívená místa odkryješ štětcem mlhy.' },
    ],
  },
  {
    id: 'hraci',
    ikona: '👥',
    nazev: 'Pro hráče',
    uvod: 'Co hráč dělá na mobilu a jak mu pošleš odkaz.',
    bloky: [
      { t: 'h', x: 'Jak poslat odkaz' },
      { t: 'ol', x: [
        'V ovladači otevři Menu → **Hráči** ([rovnou tady](/ovladac/{d}#hraci)).',
        'Přidej hráče s e-mailem a klepni na **Pozvat**. Každý dostane osobní odkaz. U hráče vidíš, kdy byl pozván.',
        'Odkaz je tajný a patří jen tomu hráči. Když unikne, vyrob mu nový odkaz a starý přestane platit.',
        'Zapni **Pohled hráčů**. Dokud je vypnutý, hráč vidí jen zprávu, že stůl ještě nezačal.',
      ] },
      { t: 'tip', x: 'Hráči nepotřebují žádný účet ani aplikaci. Stačí odkaz v telefonu. Doporučuj jim stránku nechat otevřenou a přidat si ji na plochu.' },
      { t: 'h', x: 'Co hráč vidí a dělá' },
      { t: 'ul', x: [
        '**Mapa**: vidí odkrytou část mapy a svoji postavu. Svůj žeton posune prstem (když to povolíš).',
        '**Kostky**: hází kostkami. Je-li povolený veřejný hod, uvidí ho i televize s animací. Pamatuje si posledních 15 hodů.',
        '**Boj**: pořadí iniciativy, své stavy a hod na iniciativu. Hodí-li fyzicky, zadá výsledek a ty ho vidíš na televizi s popiskem Iniciativa.',
        '**Kouzla**: seznam svých kouzel ze SRD s kartami. Kartu může poslat na televizi.',
        '**Deník**: zápisník družiny a soukromé zprávy od tebe. Vizitku postavy (portrét, citát, popis) si hráč upraví u své postavy.',
        'Může si sám upravit životy své postavy („Dostal jsem zásah“), pokud to povolíš.',
      ] },
      { t: 'h', x: 'Co povolit' },
      { t: 'ul', x: [
        '**Pohled hráčů zapnutý**: bez něj hráči nic nevidí.',
        '**Hráči smí hýbat svými žetony**: žeton musí mít v inspektoru nastaveno „Patří hráči“.',
        '**Hráči smí házet kostkou na TV** a **Hráči si sami upravují HP**: podle toho, jak rád(a) hraješ.',
      ] },
    ],
  },
  {
    id: 'reseni',
    ikona: '🛠',
    nazev: 'Tipy a řešení problémů',
    uvod: 'Když se něco nechová, jak čekáš.',
    bloky: [
      { t: 'h', x: 'Na televizi není slyšet hudba ani zvuky' },
      { t: 'ul', x: [
        'Klikni v kartě televize na úvodní obrazovce na **Spustit scénu**. Dokud neklikneš, Chrome zvuk blokuje.',
        'V Chromu zkontroluj, že karta není ztlumená (pravé tlačítko na kartě).',
        'Když ani po zvýšení hlasitosti v ovladači nic neslyšíš, zkontroluj hlasitost televize.',
        'Video na YouTube může mít zakázané vkládání. Zkus jiné video nebo playlist.',
      ] },
      { t: 'h', x: 'Chromecast sekne nebo je obraz zpožděný' },
      { t: 'ul', x: [
        'Zkus kartu poslat znovu a nepouštěj na laptopu těžké programy.',
        'Připoj laptop a Chromecast na stejnou wifi, nejlépe 5 GHz. Pokud to jde, připoj laptop kabelem.',
        'Videoscény a animované mapy zatěžují víc než obrázky. Při potížích zkus statický obrázek.',
        'Televize se s ovladačem synchronizuje zhruba každou desetinu až půl sekundy, malé zpoždění je normální.',
      ] },
      { t: 'h', x: 'Mapa se na televizi nezobrazí' },
      { t: 'ul', x: [
        'Televize může ukazovat scénu. Přepni ji v ovladači na záložce **Mapy** nebo v editoru tlačítkem `T`.',
        'Pokud je celá mapa zakrytá, mlha války zatím nic neodkryla. Odkryj oblast nástrojem `R` nebo `B`.',
        'Zkontroluj **Náhled hráčů** (`N`): vidíš v něm přesně to, co televize.',
      ] },
      { t: 'h', x: 'Hráč nemůže pohnout žetonem' },
      { t: 'ol', x: [
        'V ovladači zapni **Pohled hráčů** a **Hráči smí hýbat svými žetony**.',
        'V mapovém editoru vyber žeton hráče a v inspektoru nastav **Patří hráči** na správné jméno.',
        'Hráč musí mít otevřený svůj osobní odkaz (ne odkaz na televizi).',
      ] },
      { t: 'h', x: 'Limity úložiště' },
      { t: 'ul', x: [
        'Nahrávaný soubor smí mít nejvýše asi **4 MB**. Obrázky se před odesláním v prohlížeči zmenší (nejdelší strana 2560 px).',
        'Pokud se velká mapa nenahraje, zmenši ji v editoru obrázků nebo ji vlož jako odkaz.',
        'Soubory jsou čitelné podle adresy. Nenahrávej nic citlivého.',
      ] },
      { t: 'h', x: 'Záloha a obnova' },
      { t: 'p', x: 'Na úvodní stránce má každé dobrodružství tlačítko **Záloha**: stáhne soubor JSON se vším, co v dobrodružství je. Tlačítko **Obnovit ze zálohy** ho nahraje jako nové dobrodružství. Zálohu si udělej před větší úpravou i před smazáním.' },
      { t: 'pozor', x: 'Smazání dobrodružství je nevratné. Smaže i všechny nahrané obrázky a zvuky. Aplikace se předtím zeptá.' },
    ],
  },
];
