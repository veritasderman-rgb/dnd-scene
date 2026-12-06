/** Předloha ukázkového dobrodružství (generováno z ukazka.json – upravuj JSON a spusť převod). */
const predloha = {
  "format": "dnd-scene-ukazka",
  "verze": 1,
  "nazev": "Ukázka: Ztracený důl u Mlžného brodu",
  "popis": "Předloha ukázkového dobrodružství. Všechny obrázky, videa a hudba se berou ze sdílené knihovny podle adresy (nic se nenahrává ani nekopíruje). Klíče v poli knihovna se v dalších částech používají jako odkazy; chybí-li položka v knihovně, příslušná část se při vytvoření vynechá.",
  "hraci": {
    "zapnuto": true,
    "pohybZetonu": true,
    "kostky": true
  },
  "knihovna": {
    "hospoda": "https://br-withered-art-bg8s6jvz.storage.c-9.eu-central-1.aws.neon.tech/media/knihovna/sceny-el/hospoda.webp",
    "cesta": "https://br-withered-art-bg8s6jvz.storage.c-9.eu-central-1.aws.neon.tech/media/knihovna/sceny-el/stezka.webp",
    "vchod": "https://br-withered-art-bg8s6jvz.storage.c-9.eu-central-1.aws.neon.tech/media/knihovna/sceny-el/most.webp",
    "sin": "https://br-withered-art-bg8s6jvz.storage.c-9.eu-central-1.aws.neon.tech/media/knihovna/sceny-el/sin.webp",
    "poklad": "https://br-withered-art-bg8s6jvz.storage.c-9.eu-central-1.aws.neon.tech/media/knihovna/sceny-el/trezor.webp",
    "bojmapa": "https://br-withered-art-bg8s6jvz.storage.c-9.eu-central-1.aws.neon.tech/media/knihovna/mapy/index-card-dungeon-ii-map-14-cave-of-the-candleman.webp",
    "hudbaHospoda": "https://www.youtube.com/watch?v=orgikrTCKTc",
    "hudbaBoj": "https://www.youtube.com/watch?v=t3B802PIuB0",
    "ambienceJeskyne": "https://www.youtube.com/watch?v=3radp0y5FFs",
    "klipJeskyne": "https://www.youtube.com/watch?v=mrmnOXCmIkA",
    "zetonKobold": "https://br-withered-art-bg8s6jvz.storage.c-9.eu-central-1.aws.neon.tech/media/knihovna/zetony-el/kobold.webp",
    "zetonSkret": "https://br-withered-art-bg8s6jvz.storage.c-9.eu-central-1.aws.neon.tech/media/knihovna/zetony-el/goblin.webp",
    "zetonOgr": "https://br-withered-art-bg8s6jvz.storage.c-9.eu-central-1.aws.neon.tech/media/knihovna/zetony-el/ogr.webp",
    "zetonHostinsky": "https://br-withered-art-bg8s6jvz.storage.c-9.eu-central-1.aws.neon.tech/media/knihovna/zetony-el/hostinsky.webp",
    "zetonHornice": "https://br-withered-art-bg8s6jvz.storage.c-9.eu-central-1.aws.neon.tech/media/knihovna/zetony-el/trpaslici-knezka.webp",
    "zetonBojovnik": "https://br-withered-art-bg8s6jvz.storage.c-9.eu-central-1.aws.neon.tech/media/knihovna/zetony-el/borin.webp",
    "zetonKouzelnik": "https://br-withered-art-bg8s6jvz.storage.c-9.eu-central-1.aws.neon.tech/media/knihovna/zetony-el/lyra.webp",
    "zetonTulak": "https://br-withered-art-bg8s6jvz.storage.c-9.eu-central-1.aws.neon.tech/media/knihovna/zetony-el/tulak.webp",
    "zetonKnez": "https://br-withered-art-bg8s6jvz.storage.c-9.eu-central-1.aws.neon.tech/media/knihovna/zetony-el/knezka.webp"
  },
  "sceny": [
    {
      "k": "hospoda",
      "nazev": "Hospoda U Mlžného brodu",
      "zdroj": "hospoda"
    },
    {
      "k": "cesta",
      "nazev": "Lesní stezka",
      "zdroj": "cesta"
    },
    {
      "k": "vchod",
      "nazev": "Kamenný most k dolu",
      "zdroj": "vchod"
    },
    {
      "k": "sin",
      "nazev": "Důlní síň",
      "zdroj": "sin"
    },
    {
      "k": "poklad",
      "nazev": "Trezor s pokladem",
      "zdroj": "poklad"
    }
  ],
  "mapa": {
    "k": "dul",
    "nazev": "Důlní síň s pilíři (bojová mapa)",
    "zdroj": "bojmapa",
    "pohled": {
      "x": 620,
      "y": 300,
      "sirka": 3556,
      "vyska": 2000
    }
  },
  "nepratele": [
    {
      "k": "kobold",
      "bestie": "srd-2024_kobold-warrior",
      "nazev": "Kobold válečník",
      "obrazek": "zetonKobold",
      "poznamky": "Slabý, ale útočí ve smečce. Zkus s ním ukázat, jak funguje iniciativa a zásah."
    },
    {
      "k": "skret",
      "bestie": "srd-2024_goblin-warrior",
      "nazev": "Skřet válečník",
      "obrazek": "zetonSkret",
      "poznamky": "Střílí z úkrytu za pilíři. Po výstřelu se schová."
    },
    {
      "k": "ogr",
      "bestie": "srd-2024_ogre",
      "nazev": "Ogr (vůdce přepadení)",
      "obrazek": "zetonOgr",
      "poznamky": "Vůdce přepadení. Velký žeton ukazuje, jak vypadá tvor o velikosti Velká (2×2 políčka)."
    }
  ],
  "zetonyNaMape": [
    {
      "nepritel": "kobold",
      "bunka": [
        13.5,
        5.5
      ]
    },
    {
      "nepritel": "kobold",
      "bunka": [
        15.5,
        5.5
      ]
    },
    {
      "nepritel": "skret",
      "bunka": [
        15.5,
        3.5
      ]
    },
    {
      "nepritel": "skret",
      "bunka": [
        15.5,
        4.5
      ]
    },
    {
      "nepritel": "ogr",
      "bunka": [
        14,
        4
      ]
    }
  ],
  "sadyNepratel": [
    {
      "nazev": "Přepadení v dole",
      "polozky": [
        {
          "nepritel": "kobold",
          "pocet": 2
        },
        {
          "nepritel": "skret",
          "pocet": 2
        },
        {
          "nepritel": "ogr",
          "pocet": 1
        }
      ]
    }
  ],
  "npc": [
    {
      "k": "hostinsky",
      "jmeno": "Valdemar Pěnička",
      "obrazek": "zetonHostinsky",
      "vztah": "Hostinský, zadavatel",
      "popis": "Zavalitý hostinský s vlhkým pěnivým šátkem přes rameno. Mluví potichu a každou větu ukončí pohledem ke dveřím.",
      "poznamky": "Ví, že důl zavřel jeho dědeček. Zná cestu k zavalenému vchodu a nabízí za návrat truhlice 50 zlatých. Neví, že v dole sídlí banda skřetů."
    },
    {
      "k": "hornice",
      "jmeno": "Gerta Kamenná",
      "obrazek": "zetonHornice",
      "vztah": "Stará hornice, rádkyně",
      "popis": "Drobná trpasličí babka s kloboukem plným hřebíků. Sedí u cesty na pařezu a hladí kladívko jako kočku.",
      "poznamky": "Zná hádanku na bráně dolu: odpověď je „díra“. Prozradí ji jen tomu, kdo se zeptá zdvořile nebo jí donese pivo."
    }
  ],
  "zahady": [
    {
      "nazev": "Hádanka na bráně dolu",
      "typ": "hadanka",
      "zadani": "Na kamenném nadpraží je vytesáno: „Čím víc z něj bereš, tím je větší. Co to je?“",
      "napovedy": [
        "Tuhle věc dobře znají všichni horníci.",
        "Nedá se chytit do ruky, jen vykopat. A po kopání jí je víc."
      ],
      "reseni": "Díra (jáma, štola). Po správné odpovědi se kamenná brána odsune.",
      "poznamky": "Hráči si můžou hodit na Vhled nebo Dějiny (SO 12), než se pustí do odpovědi. Nápovědy odhaluj postupně."
    }
  ],
  "cutsceny": [
    {
      "nazev": "Ťukání z hlubin",
      "ikona": "⛏️",
      "kroky": [
        {
          "typ": "tma",
          "trvani": 1.5
        },
        {
          "typ": "video",
          "zdroj": "klipJeskyne",
          "trvani": 7,
          "zacatek": 4
        },
        {
          "typ": "zvuk",
          "synth": "gong"
        },
        {
          "typ": "text",
          "titulek": "Ťuk… ťuk… ťuk…",
          "podtitulek": "Z hlubin dolu se ozývá kovové klepání.",
          "styl": "misto",
          "trvani": 4
        }
      ]
    }
  ],
  "presety": [
    {
      "nazev": "Hospoda",
      "ikona": "🍺",
      "data": {
        "rezim": "scena",
        "scena": "hospoda",
        "hudba": {
          "zdroj": "hudbaHospoda",
          "prehravat": true,
          "hlasitost": 45,
          "nahodne": false
        },
        "atmosfera": "nic",
        "text": {
          "titulek": "Hospoda U Mlžného brodu",
          "podtitulek": "",
          "styl": "misto",
          "viditelny": true
        }
      }
    },
    {
      "nazev": "Jeskyně",
      "ikona": "🕯️",
      "data": {
        "rezim": "scena",
        "scena": "sin",
        "ambience": [
          {
            "zdroj": "ambienceJeskyne",
            "nazev": "Jeskyně",
            "hlasitost": 50,
            "zapnuta": true
          }
        ],
        "atmosfera": "mlha",
        "intenzita": 0.5,
        "tma": 0.25,
        "nadech": "noc"
      }
    },
    {
      "nazev": "Boj",
      "ikona": "⚔️",
      "data": {
        "rezim": "mapa",
        "mapa": "dul",
        "hudba": {
          "zdroj": "hudbaBoj",
          "prehravat": true,
          "hlasitost": 55,
          "nahodne": false
        },
        "atmosfera": "nic",
        "tma": 0
      }
    }
  ],
  "scenar": {
    "nazev": "Ukázkové sezení",
    "kroky": [
      {
        "nazev": "1. Hospoda U Mlžného brodu",
        "minuty": 15,
        "npc": "hostinsky",
        "stav": {
          "rezim": "scena",
          "scena": "hospoda",
          "hudba": {
            "zdroj": "hudbaHospoda",
            "prehravat": true,
            "hlasitost": 45,
            "nahodne": false
          },
          "atmosfera": "nic",
          "tma": 0,
          "text": {
            "titulek": "Hospoda U Mlžného brodu",
            "podtitulek": "Večer v pohraniční vsi",
            "styl": "misto",
            "viditelny": true
          }
        },
        "poznamka": "Ťukni na Začít (u dalších kroků na Další) a sleduj televizi: objeví se hospoda, hraje hudba a nahoře je nápis. Hostinský Valdemar je ukázaný jako „kdo mluví“ (karta NPC dole na TV). Řekni: „Hostinský se nakloní přes pult a ztiší hlas: v dole za Mlžným brodem zmizelo pět horníků. Nabízí 50 zlatých za to, že se podíváte.“ Tady zkus: v záložce Hudba ztlumit hlasitost, nebo na TV schovat NPC tlačítkem u karty."
      },
      {
        "nazev": "2. Cesta k dolu",
        "minuty": 10,
        "npc": "hornice",
        "stav": {
          "rezim": "scena",
          "scena": "cesta",
          "hudba": {
            "zdroj": "",
            "prehravat": false,
            "hlasitost": 60,
            "nahodne": false
          },
          "prizpusobeni": "vyplnit",
          "atmosfera": "mlha",
          "intenzita": 0.6,
          "text": {
            "titulek": "Lesní stezka",
            "podtitulek": "Za Mlžným brodem",
            "styl": "misto",
            "viditelny": true
          }
        },
        "poznamka": "Hudba se vypnula a na TV se rozhostila mlha. Na pařezu u cesty sedí stará hornice Gerta. Řekni: „Ukazuje hřebíkem k úbočí: tam je štola, ale její brána se otevře jen tomu, kdo zná odpověď.“ Tady zkus: v záložce Efekty přidat jiné počasí, nebo si rozjeď vlastní scénu z knihovny."
      },
      {
        "nazev": "3. Vchod do dolu",
        "minuty": 15,
        "zahada": "Hádanka na bráně dolu",
        "cutscena": "Ťukání z hlubin",
        "stav": {
          "rezim": "scena",
          "scena": "vchod",
          "prizpusobeni": "cely",
          "atmosfera": "nic",
          "tma": 0.2,
          "text": {
            "titulek": "Vchod do dolu",
            "podtitulek": "",
            "styl": "misto",
            "viditelny": true
          }
        },
        "poznamka": "Na TV je kamenný most a za ním brána. Hádanka se na TV ukázala sama (zadání je hned vidět), karta Gerty z minulého kroku zmizela. Nápovědy odhaluj po jedné v panelu hádanky, řešení (díra) vidíš jen ty. Tady zkus: tlačítko „Cut-scéna“ přehraje krátkou vložku s ťukáním z hlubin. Po správné odpovědi se brána odsune. Potom ťukni na preset Jeskyně nahoře a přejdi do síně."
      },
      {
        "nazev": "4. Přepadení v dole",
        "minuty": 30,
        "sadaNepratel": "Přepadení v dole",
        "stav": {
          "rezim": "mapa",
          "mapa": "dul",
          "hudba": {
            "zdroj": "hudbaBoj",
            "prehravat": true,
            "hlasitost": 55,
            "nahodne": false
          },
          "ambience": [
            {
              "zdroj": "ambienceJeskyne",
              "nazev": "Jeskyně",
              "hlasitost": 35,
              "zapnuta": true
            }
          ],
          "atmosfera": "nic",
          "tma": 0,
          "text": {
            "titulek": "",
            "podtitulek": "",
            "styl": "misto",
            "viditelny": false
          }
        },
        "poznamka": "TV přepnula na bojovou mapu a hraje bojová hudba. Dva koboldi a dva skřeti číhají na mapě skrytí, vůdce Ogr stojí uprostřed. Hádanka z minulého kroku se z TV sama uklidila. Tady zkus: v záložce Boj přidej sadu „Přepadení v dole“ a zahaj boj. Nepřátele odhalíš zaškrtnutím „Odhalit nepřátele na mapě“ při zahájení, nebo je později odhal tlačítkem 👁 Odhalit u tahu. Kobold má 7 životů, ogr 68."
      },
      {
        "nazev": "5. Trezor s pokladem",
        "minuty": 10,
        "stav": {
          "rezim": "scena",
          "scena": "poklad",
          "hudba": {
            "zdroj": "",
            "prehravat": false,
            "hlasitost": 60,
            "nahodne": false
          },
          "ambience": [],
          "atmosfera": "jiskry",
          "intenzita": 0.8,
          "tma": 0,
          "text": {
            "titulek": "Trezor s pokladem",
            "podtitulek": "Konec ukázkového sezení",
            "styl": "kapitola",
            "viditelny": true
          }
        },
        "poznamka": "Konec ukázky: na TV jiskří trezor. Řekni: „V truhle leží tři sta zlatých a pět horníkových krumpáčů zdobených runami.“ Pak si vymysli vlastní pokračování. Ukázku smažeš na úvodní stránce tlačítkem „Smazat ukázku“ a založíš si vlastní dobrodružství."
      }
    ]
  },
  "druzina": [
    {
      "jmeno": "Hráč 1",
      "postava": "Borin, bojovník",
      "barva": "#d97706",
      "zeton": "zetonBojovnik",
      "popis": "Trpasličí bojovník se sekerou. Ukázková postava – jméno hráče i postavy přepiš.",
      "bunka": [
        13.5,
        10.5
      ]
    },
    {
      "jmeno": "Hráč 2",
      "postava": "Lyra, elfí kouzelnice",
      "barva": "#7c3aed",
      "zeton": "zetonKouzelnik",
      "popis": "Mladá kouzelnice s knihou kouzel. Ukázková postava.",
      "bunka": [
        14.5,
        10.5
      ]
    },
    {
      "jmeno": "Hráč 3",
      "postava": "Kes, tulák",
      "barva": "#059669",
      "zeton": "zetonTulak",
      "popis": "Tichý tulák s dýkami. Ukázková postava.",
      "bunka": [
        13.5,
        11.5
      ]
    },
    {
      "jmeno": "Hráč 4",
      "postava": "Sestra Mira, kněžka",
      "barva": "#2563eb",
      "zeton": "zetonKnez",
      "popis": "Kněžka světla s palcátem. Ukázková postava.",
      "bunka": [
        14.5,
        11.5
      ]
    }
  ]
} as const;
export default predloha;
