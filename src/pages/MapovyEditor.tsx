import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import './mapovy-editor.css';
import { api, ChybaApi, odkazTv, spustitPolling, ulozitPin } from '../api';
import { zmensitObrazek } from '../obrazky';
import { novyOdpocet, posunoutTah as posunoutTahStavu } from '../odpocty';
import { pridatStavNaZeton, zpracovatVyprsele } from '../ovladac/vyprsele';
import type { DoplnkyMapy, Dynamika, PosledniPohyb, PravidlaBoje, StavBoje, EfektNaMape, Iniciativa, KategorieZetonu, Mapa, MapaPrehled, MlhaTah, Mrizka, Nepritel, Odpocet, PolozkaIniciativy, PolozkaKnihovny, PolozkaStatbloku, SablonaDosahu, SadaNepratel, Stena, Stul, Token, TrasaMapy, Ucastnik, Udalost, ZonaZvuku, Zeton } from '../types';
import { aplikovatZraneni } from '../zraneni';
import HromadneAkce from '../mapa/HromadneAkce';
import { SadaDialog, rozestavitSadu } from '../mapa/Sady';
import { PrepinacPater } from '../mapa/Patra';
import type { PolozkaPatra } from '../mapa/Patra';
import { VYCHOZI_NOVY_EFEKT } from '../mapa/PanelAtmosfery';
import type { NovyEfekt } from '../mapa/PanelAtmosfery';
import { sloucitStav, vychoziMrizka } from '../types';
import { napomer } from '../mapa/kamera';
import PlatnoEditoru, { JE_MLHA, JE_ZED } from '../mapa/PlatnoEditoru';
import type { Nastroj, NovaSablona, PlatnoApi, PresunZetonu } from '../mapa/PlatnoEditoru';
import { idPohybu, posledniPohybZetonu, textTazeni, ukoncitVysilani, zapamatovatPohyb, zapomenoutPohyb } from '../mapa/tazeni';
import type { InfoPohybu } from '../mapa/tazeni';
import HorniLista from '../spolecne/HorniLista';
import PrvniKroky from '../mapa/PrvniKroky';
import LevyPanel from '../mapa/LevyPanel';
import Inspektor, { MAX_TAHU } from '../mapa/Inspektor';
import type { Zalozka } from '../mapa/Inspektor';
import { FormularDialog, KnihovnaDialog, NapovedaDialog } from '../mapa/Dialogy';
import type { ZadaniFormulare } from '../mapa/Dialogy';
import { Ikona } from '../mapa/Ikony';
import { Ukladac } from '../mapa/ukladani';
import type { KlicMapy, Planovani } from '../mapa/ukladani';
import { BARVY_KATEGORII, dalsiJmeno, normalizovatMapu, normalizovatToken, prichytit } from '../mapa/tokeny';
import { nazevZetonuHrace, zakladZetonuHrace } from '../mapa/zetonyHracu';
import { nazevZeSouboru, noveId } from '../mapa/soubory';
import FotkaZetonu from '../mapa/FotkaZetonu';
import { TvurceZetonuOkno, obrazkyZDobrodruzstvi } from '../spolecne/TvurceZetonu';
import { polozkaNaTahu, prepnoutStav, serazenaIniciativa, vycistitPotlaceni } from '../mapa/stavy';
import { VYCHOZI_MIL_NA_POLE, normalizovatPatro, zasazeneTokeny } from '../mapa/doplnky';
import { RychlyVyberStavu } from '../mapa/StavyUi';
import { jePozorovatel, pridatProzkoumano, viditelnePolygony } from '../mapa/vyhled';
import type { DruhHodu } from '../bestiar/Statblok';
import { chcePrihlaseni } from '../api';
import { PrihlaseniVyzva } from '../spolecne/Prihlaseni';
import { hodKostkou, rozebratAkci, textModifikatoru, velikostZetonu, videniVeTmeZeSmyslu } from '../bestiar';
import type { VysledekHodu } from '../bestiar';
import UkoncitBoj from '../boj/UkoncitBoj';
import { posouditPohybSeZdmi, polickaText } from '../boj/dosah';
import { rychlostZetonuBoj } from '../boj/model';
import { maxPohyb, novyTah, posouditTrasu } from '../boj/vzdalenost';
import type { TahBoje } from '../types';

type Faze = 'nacitani' | 'ok' | 'pin' | 'nenalezeno' | 'chyba';
interface Toast {
  id: number;
  text: string;
  typ: 'info' | 'chyba';
}
type Dialog =
  | null
  | { typ: 'formular'; zadani: ZadaniFormulare; hotovo: (v: Record<string, string> | null) => void }
  | { typ: 'knihovnaMap' }
  | { typ: 'knihovnaZetonu' }
  | { typ: 'napoveda' }
  | { typ: 'fotkaPaleta'; kategorie: KategorieZetonu }
  | { typ: 'fotkaTokenu'; ids: string[] }
  | { typ: 'sada'; sada: SadaNepratel | null };

/** Záznam v deníku hodů editoru (počítá se lokálně, hráčům se pošle jen na přání). */
interface ZaznamHodu {
  id: number;
  kdo: string;
  akce: string;
  utok: { kostka: number; bonus: number; soucet: number } | null;
  zraneni: (VysledekHodu & { typ: string })[];
  kriticky: boolean;
  odeslano: boolean;
}

const KLICE: KlicMapy[] = ['nazev', 'mrizka', 'mlha', 'tokeny', 'pohled', 'steny', 'dynamika', 'doplnky'];
type KlicHistorie = 'tokeny' | 'mlha' | 'steny' | 'doplnky';

const NASTROJE: { n: Nastroj; ikona: string; text: string; klavesa: string }[] = [
  { n: 'vyber', ikona: 'vyber', text: 'Výběr', klavesa: 'V' },
  { n: 'posun', ikona: 'ruka', text: 'Posun mapy (ruka) – tažení vždy posouvá', klavesa: 'Q' },
  { n: 'odkrytObdelnik', ikona: 'obdelnik', text: 'Odkrýt obdélníkem', klavesa: 'R' },
  { n: 'odkrytStetec', ikona: 'stetec', text: 'Odkrýt štětcem', klavesa: 'B' },
  { n: 'odkrytMnohouhelnik', ikona: 'mnohouhelnik', text: 'Odkrýt mnohoúhelníkem', klavesa: 'P' },
  { n: 'zakrytObdelnik', ikona: 'obdelnikPlny', text: 'Zakrýt obdélníkem', klavesa: 'Shift+R' },
  { n: 'zakrytStetec', ikona: 'stetec', text: 'Zakrýt štětcem', klavesa: 'Shift+B' },
  { n: 'kalibrace', ikona: 'kalibrace', text: 'Kalibrace mřížky', klavesa: 'G' },
  { n: 'zdi', ikona: 'zed', text: 'Zdi', klavesa: 'W' },
  { n: 'dvere', ikona: 'dvere', text: 'Dveře', klavesa: 'D' },
  { n: 'okno', ikona: 'okno', text: 'Okno (blokuje pohyb, ne výhled)', klavesa: 'O' },
  { n: 'dosah', ikona: 'dosah', text: 'Šablony dosahu kouzel', klavesa: 'A' },
  { n: 'pravitko', ikona: 'pravitko', text: 'Pravítko', klavesa: 'M' },
  { n: 'trasa', ikona: 'trasa', text: 'Trasa družiny', klavesa: 'C' },
  { n: 'efekt', ikona: 'efekt', text: 'Efekty na mapě (runa, portál, oheň…)', klavesa: 'E' },
  { n: 'zona', ikona: 'reproduktor', text: 'Zvuková zóna', klavesa: 'Z' },
];

const TIPY: Record<Nastroj, string> = {
  vyber: 'Klik = výběr · tažení žetonu = přesun (Alt = volně) · tažení po prázdné ploše = posun mapy · Shift + tažení = rámeček výběru · touchpad: dva prsty posouvají, roztažení přibližuje',
  posun: 'Tažení (myší i prstem) posouvá mapu · kolečko / roztažení prstů přibližuje · šipky na klávesnici posouvají · V = zpět na výběr',
  odkrytObdelnik: 'Táhni obdélník přes oblast, kterou mají hráči vidět',
  zakrytObdelnik: 'Táhni obdélník přes oblast, kterou chceš hráčům znovu zakrýt',
  odkrytStetec: 'Maluj po mapě – co přetřeš, hráči uvidí',
  zakrytStetec: 'Maluj po mapě – co přetřeš, se hráčům zase zakryje',
  odkrytMnohouhelnik: 'Klikej body obrysu · dvojklik / Enter uzavře · Backspace smaže bod · Esc zruší',
  zakrytMnohouhelnik: 'Klikej body obrysu · dvojklik / Enter uzavře · Backspace smaže bod · Esc zruší',
  kalibrace: 'Táhni rámeček přesně přes jedno políčko mřížky na mapě (Esc = zrušit)',
  zdi: 'Klikej body zdi (přichytí se k mřížce a koncům zdí, Alt = volně) · Esc / Enter / dvojklik ukončí · táhni koncový bod · klik na zeď = výběr, Delete smaže',
  dvere: 'Dvě kliknutí = dveře · v režimu výběru (V) je otevřeš / zavřeš kliknutím',
  okno: 'Klikej body okna – blokuje pohyb, ale ne výhled · Esc ukončí',
  dosah: 'Klik = počátek šablony, tažení = směr a velikost · klik na šablonu ji vybere, táhni ji nebo její úchyty · Delete smaže · Esc ukončí',
  pravitko: 'Klikáním přidáváš rohy, dvojklik nebo Enter měření ukončí, Esc zruší (tažením změříš jednu úsečku) – na bojové mapě pole a metry, na mapě světa míle a dny cesty',
  trasa: 'Klik přidá zastávku na konec trasy · táhni zastávku pro posun · Delete smaže vybranou zastávku · Esc ukončí',
  efekt: 'Klik položí efekt (nastavení v záložce Efekty) · klik na efekt ho vybere, tažení posune (Alt = volně) · Delete smaže',
  zona: 'Klikej body obrysu zóny · dvojklik / Enter uzavře · Backspace smaže bod · klik do zóny ji vybere, táhni její vrcholy · Delete smaže',
};

const EFEKTY: { typ: Udalost['typ']; ikona: string; text: string }[] = [
  { typ: 'blesk', ikona: 'blesk', text: 'Blesk' },
  { typ: 'otres', ikona: 'otres', text: 'Otřes' },
  { typ: 'vybuch', ikona: 'vybuch', text: 'Výbuch' },
];

export default function MapovyEditor({ id, mapaId: pocatecniMapaId }: { id: string; mapaId: number | null }) {
  const [stul, setStulState] = useState<Stul | null>(null);
  const stulRef = useRef<Stul | null>(null);
  const setStul = useCallback((fn: Stul | null | ((s: Stul | null) => Stul | null)) => {
    const n = typeof fn === 'function' ? fn(stulRef.current) : fn;
    stulRef.current = n;
    setStulState(n);
  }, []);
  const [faze, setFaze] = useState<Faze>('nacitani');
  const [pokus, setPokus] = useState(0);
  const [online, setOnline] = useState(true);

  const [mapaId, setMapaId] = useState<number | null>(pocatecniMapaId);
  const mapaIdRef = useRef<number | null>(pocatecniMapaId);
  const [mapa, setMapaState] = useState<Mapa | null>(null);
  const mapaRef = useRef<Mapa | null>(null);
  const setMapa = useCallback((fn: Mapa | null | ((m: Mapa | null) => Mapa | null)) => {
    const n = typeof fn === 'function' ? fn(mapaRef.current) : fn;
    mapaRef.current = n;
    setMapaState(n);
  }, []);
  const [mapaFaze, setMapaFaze] = useState<'nacitani' | 'ok' | 'chyba'>('nacitani');

  const [nastroj, setNastrojState] = useState<Nastroj>('vyber');
  const [vybrane, setVybraneState] = useState<string[]>([]);
  const vybraneRef = useRef<string[]>([]);
  const setVybrane = useCallback((fn: string[] | ((v: string[]) => string[])) => {
    const n = typeof fn === 'function' ? fn(vybraneRef.current) : fn;
    vybraneRef.current = n;
    setVybraneState(n);
  }, []);
  const [zalozka, setZalozka] = useState<Zalozka>('zeton');
  const [polomer, setPolomer] = useState(1);
  const [kalibracePolicek, setKalibracePolicek] = useState(1);
  const [toasty, setToasty] = useState<Toast[]>([]);
  const [dialog, setDialog] = useState<Dialog>(null);
  const dialogRef = useRef<Dialog>(null);
  dialogRef.current = dialog;
  const [nahravam, setNahravam] = useState<string | null>(null);
  const [lzeZpet, setLzeZpet] = useState(false);
  const [vybranaStena, setVybranaStenaState] = useState<string | null>(null);
  const vybranaStenaRef = useRef<string | null>(null);
  const setVybranaStena = useCallback((v: string | null) => {
    vybranaStenaRef.current = v;
    setVybranaStenaState(v);
  }, []);
  const [nahledHracu, setNahledHracu] = useState(false);
  const [nahodneHp, setNahodneHp] = useState(false);
  const [rychleStavy, setRychleStavy] = useState(false);
  const [hraci, setHraci] = useState<Ucastnik[]>([]);
  const [hody, setHody] = useState<ZaznamHodu[]>([]);
  const [hodyOtevrene, setHodyOtevrene] = useState(true);
  const [vybranaSablona, setVybranaSablonaState] = useState<string | null>(null);
  const vybranaSablonaRef = useRef<string | null>(null);
  const setVybranaSablona = useCallback((v: string | null) => {
    vybranaSablonaRef.current = v;
    setVybranaSablonaState(v);
  }, []);
  const [novaSablona, setNovaSablona] = useState<NovaSablona>({ tvar: 'kruh', velikost: 20, barva: '#ef4444', nazev: '', verejna: true, pevna: false });
  const [vybranyBodTrasy, setVybranyBodTrasyState] = useState<number | null>(null);
  const vybranyBodTrasyRef = useRef<number | null>(null);
  const setVybranyBodTrasy = useCallback((v: number | null) => {
    vybranyBodTrasyRef.current = v;
    setVybranyBodTrasyState(v);
  }, []);
  const [vybranyEfekt, setVybranyEfektState] = useState<string | null>(null);
  const vybranyEfektRef = useRef<string | null>(null);
  const setVybranyEfekt = useCallback((v: string | null) => {
    vybranyEfektRef.current = v;
    setVybranyEfektState(v);
  }, []);
  const [vybranaZona, setVybranaZonaState] = useState<string | null>(null);
  const vybranaZonaRef = useRef<string | null>(null);
  const setVybranaZona = useCallback((v: string | null) => {
    vybranaZonaRef.current = v;
    setVybranaZonaState(v);
  }, []);
  const [novyEfekt, setNovyEfekt] = useState<NovyEfekt>(VYCHOZI_NOVY_EFEKT);
  /** patra ostatních map (načítají se líně, jen když jsou potřeba) */
  const [infoPater, setInfoPater] = useState<Record<number, NonNullable<DoplnkyMapy['patro']> | null>>({});
  const nactenaPatra = useRef(new Set<number>());
  /** nabídka „Přidat do iniciativy“ po položení sady nepřátel */
  const [nabidkaIniciativy, setNabidkaIniciativy] = useState<{ ids: string[]; text: string; n: number } | null>(null);
  const polozitSaduRef = useRef<(s: SadaNepratel, x?: number, y?: number) => void>(() => {});
  const nastrojRef = useRef<Nastroj>('vyber');
  nastrojRef.current = nastroj;

  const platnoApi = useRef<PlatnoApi | null>(null);
  const ukladac = useRef<Ukladac | null>(null);
  const verzeMapy = useRef(0);
  const historie = useRef<{ klic: KlicHistorie; hodnota: unknown; mapaId: number }[]>([]);
  const pollRef = useRef<ReturnType<typeof spustitPolling> | null>(null);
  const novaMapa = useRef<number | null>(null);

  /* ------------------------------------------------------------------ hlášky */
  const toastId = useRef(0);
  const toast = useCallback((text: string, typ: Toast['typ'] = 'info') => {
    const tid = ++toastId.current;
    setToasty((t) => [...t.slice(-3), { id: tid, text, typ }]);
    setTimeout(() => setToasty((t) => t.filter((x) => x.id !== tid)), typ === 'chyba' ? 6000 : 3200);
  }, []);
  const chyba = useCallback(
    (text: string, e?: unknown) => {
      if (e instanceof ChybaApi && e.status === 401) {
        setFaze('pin');
        return;
      }
      const zprava = e instanceof Error ? e.message : e ? String(e) : '';
      toast(zprava ? `${text}: ${zprava}` : text, 'chyba');
    },
    [toast],
  );
  const chybaRef = useRef(chyba);
  chybaRef.current = chyba;

  const formular = useCallback((zadani: ZadaniFormulare) => {
    return new Promise<Record<string, string> | null>((resolve) => {
      setDialog({
        typ: 'formular',
        zadani,
        hotovo: (v) => {
          setDialog(null);
          resolve(v);
        },
      });
    });
  }, []);

  const setNastroj = useCallback((n: Nastroj) => {
    setNastrojState(n);
    if (JE_MLHA[n]) setZalozka('mlha');
    else if (n === 'kalibrace') setZalozka('mrizka');
    else if (JE_ZED[n]) setZalozka('vyhled');
    else if (n === 'dosah') setZalozka('dosah');
    else if (n === 'trasa') setZalozka('svet');
    else if (n === 'efekt' || n === 'zona') setZalozka('efekty');
  }, []);

  /* ------------------------------------------------------------------ dobrodružství a polling */
  const obnovitMapuRef = useRef<() => void>(() => {});
  const [ukoncovaniBoje, setUkoncovaniBoje] = useState(false);
  useEffect(() => {
    let zruseno = false;
    setFaze('nacitani');
    api
      .stul(id)
      .then((s) => {
        if (zruseno) return;
        setStul(s);
        setFaze('ok');
        pollRef.current = spustitPolling(id, {
          interval: 2000,
          onZmena: (n) => {
            if (zruseno) return;
            setStul(n);
            obnovitMapuRef.current();
          },
          onSpojeni: (ok) => !zruseno && setOnline(ok),
          onChyba: (e) => {
            if (!zruseno && e instanceof ChybaApi && e.status === 401) setFaze('pin');
          },
        });
      })
      .catch((e) => {
        if (zruseno) return;
        if (e instanceof ChybaApi && e.status === 401) setFaze('pin');
        else if (e instanceof ChybaApi && e.status === 404) setFaze('nenalezeno');
        else setFaze('chyba');
      });
    return () => {
      zruseno = true;
      pollRef.current?.zastavit();
      pollRef.current = null;
    };
  }, [id, pokus, setStul]);

  const nacistHrace = useCallback(() => {
    api
      .hraci(id)
      .then(setHraci)
      .catch((err) => { console.warn('Hráče se nepodařilo načíst', err); });
  }, [id]);
  useEffect(() => {
    if (faze === 'ok') nacistHrace();
  }, [faze, nacistHrace]);
  const hraciNaMape = useMemo(() => new Set((mapa?.tokeny ?? []).map((t) => String(t.hrac ?? '')).filter(Boolean)), [mapa?.tokeny]);
  const barvyHracu = useMemo(() => new Map(hraci.map((h) => [String(h.id), h.barva])), [hraci]);

  useEffect(() => {
    const prev = document.title;
    document.title = stul?.nazev ? `${mapa?.nazev ? mapa.nazev + ' – ' : ''}${stul.nazev} – mapový editor` : 'Mapový editor – DnD scéna';
    return () => {
      document.title = prev;
    };
  }, [stul?.nazev, mapa?.nazev]);

  const vybratMapu = useCallback(
    (mid: number | null) => {
      if (mid === mapaIdRef.current) return;
      mapaIdRef.current = mid;
      setMapaId(mid);
    },
    [],
  );

  // vybraná mapa musí existovat; jinak vezmi tu, která je na TV, a teprve pak první
  useEffect(() => {
    if (!stul) return;
    if (novaMapa.current != null && stul.mapy.some((m) => m.id === novaMapa.current)) novaMapa.current = null;
    if (mapaId != null && (stul.mapy.some((m) => m.id === mapaId) || novaMapa.current === mapaId)) return;
    const naTv = stul.stav.mapa != null && stul.mapy.some((m) => m.id === stul.stav.mapa) ? stul.stav.mapa : null;
    const prvni = naTv ?? stul.mapy[0]?.id ?? null;
    if (prvni !== mapaId) vybratMapu(prvni);
  }, [stul, mapaId, vybratMapu]);

  // načtení mapy
  useEffect(() => {
    mapaIdRef.current = mapaId;
    ukladac.current?.dokoncit();
    ukladac.current = null;
    historie.current = [];
    setLzeZpet(false);
    setVybrane([]);
    setVybranaStena(null);
    setVybranaSablona(null);
    setVybranyBodTrasy(null);
    setVybranyEfekt(null);
    setVybranaZona(null);
    setNabidkaIniciativy(null);
    setMapa(null);
    if (mapaId == null) {
      history.replaceState(null, '', `/mapa/${id}`);
      setMapaFaze('ok');
      return;
    }
    history.replaceState(null, '', `/mapa/${id}/${mapaId}`);
    let zruseno = false;
    setMapaFaze('nacitani');
    api
      .mapa(mapaId)
      .then((m) => {
        if (zruseno) return;
        verzeMapy.current = m.verze;
        ukladac.current = new Ukladac(
          mapaId,
          api.zmenitMapu,
          (v) => {
            verzeMapy.current = Math.max(verzeMapy.current, v);
          },
          (e) => chybaRef.current('Změnu se nepodařilo uložit', e),
        );
        setMapa(normalizovatMapu(m));
        setMapaFaze('ok');
      })
      .catch((e) => {
        if (zruseno) return;
        setMapaFaze('chyba');
        if (e instanceof ChybaApi && e.status === 404) {
          toast('Mapa už neexistuje', 'chyba');
          setStul((s) => (s ? { ...s, mapy: s.mapy.filter((x) => x.id !== mapaId) } : s));
        } else chybaRef.current('Mapu se nepodařilo načíst', e);
      });
    return () => {
      zruseno = true;
    };
  }, [mapaId, id, setMapa, setStul, setVybrane, setVybranaStena, setVybranaSablona, setVybranyBodTrasy, setVybranyEfekt, setVybranaZona, toast]);

  // změny z jiných zařízení
  obnovitMapuRef.current = () => {
    const mid = mapaIdRef.current;
    if (mid == null || !mapaRef.current || mapaRef.current.id !== mid) return;
    api
      .mapa(mid)
      .then((m) => {
        const u = ukladac.current;
        if (mapaIdRef.current !== mid || !mapaRef.current || !u) return;
        if (m.verze <= verzeMapy.current) return;
        verzeMapy.current = m.verze;
        const n = normalizovatMapu(m);
        setMapa((prev) => {
          if (!prev || prev.id !== mid) return prev;
          const out: Mapa = { ...prev, podklad: n.podklad, verze: n.verze };
          for (const k of KLICE) if (!u.chraneny(k)) (out as unknown as Record<string, unknown>)[k] = n[k];
          return out;
        });
        setVybrane((v) => v.filter((x) => mapaRef.current?.tokeny.some((t) => t.id === x)));
      })
      .catch((err) => { console.warn('Obnovení mapy selhalo', err); });
  };

  // neodešlé změny při zavírání
  useEffect(() => {
    const pred = (e: BeforeUnloadEvent) => {
      if (ukladac.current?.zaneprazdneny()) {
        ukladac.current.dokoncit();
        e.preventDefault();
      }
    };
    window.addEventListener('beforeunload', pred);
    return () => {
      window.removeEventListener('beforeunload', pred);
      ukladac.current?.dokoncit();
    };
  }, []);

  /* ------------------------------------------------------------------ změny mapy */
  const zmenit = useCallback(
    <K extends KlicMapy>(klic: K, hodnota: Mapa[K], o: { historie?: boolean; plan?: Planovani } = {}) => {
      const m = mapaRef.current;
      const u = ukladac.current;
      if (!m || !u) return;
      if (o.historie && (klic === 'tokeny' || klic === 'mlha' || klic === 'steny' || klic === 'doplnky')) {
        historie.current.push({ klic, hodnota: m[klic], mapaId: m.id });
        if (historie.current.length > 100) historie.current.shift();
        setLzeZpet(true);
      }
      setMapa({ ...m, [klic]: hodnota });
      u.naplanovat(klic, hodnota, o.plan ?? { jak: 'hned' });
    },
    [setMapa],
  );

  const zpet = useCallback(() => {
    const m = mapaRef.current;
    if (!m) return;
    const h = historie.current.pop();
    setLzeZpet(historie.current.length > 0);
    if (h && h.mapaId === m.id) {
      zmenit(h.klic, h.hodnota as never);
      if (h.klic === 'tokeny') setVybrane((v) => v.filter((x) => (h.hodnota as Token[]).some((t) => t.id === x)));
      if (h.klic === 'steny' && vybranaStenaRef.current && !(h.hodnota as Stena[]).some((x) => x.id === vybranaStenaRef.current)) setVybranaStena(null);
      if (h.klic === 'doplnky') {
        const d = h.hodnota as DoplnkyMapy;
        if (vybranaSablonaRef.current && !d.sablony.some((x) => x.id === vybranaSablonaRef.current)) setVybranaSablona(null);
        if (vybranyBodTrasyRef.current != null && vybranyBodTrasyRef.current >= (d.trasa?.body.length ?? 0)) setVybranyBodTrasy(null);
        if (vybranyEfektRef.current && !(d.efekty ?? []).some((x) => x.id === vybranyEfektRef.current)) setVybranyEfekt(null);
        if (vybranaZonaRef.current && !(d.zony ?? []).some((x) => x.id === vybranaZonaRef.current)) setVybranaZona(null);
      }
      return;
    }
    if (m.mlha.tahy.length) zmenit('mlha', { ...m.mlha, tahy: m.mlha.tahy.slice(0, -1) });
  }, [zmenit, setVybrane, setVybranaStena, setVybranaSablona, setVybranyBodTrasy, setVybranyEfekt, setVybranaZona]);

  /** Paměť dynamické mlhy: přidá právě viděné oblasti (po dokončení pohybu hráče, otevření dveří…). */
  const aktualizovatProzkoumano = useCallback(() => {
    const m = mapaRef.current;
    if (!m || !m.dynamika.zapnuta || !m.dynamika.pamatovat || m.podklad.sirka <= 0) return;
    const vstup = { sirka: m.podklad.sirka, vyska: m.podklad.vyska, mrizka: m.mrizka, tokeny: m.tokeny, steny: m.steny, dynamika: m.dynamika };
    const nove = pridatProzkoumano(m.dynamika.prozkoumano, viditelnePolygony(vstup), m.podklad.sirka, m.podklad.vyska, m.mrizka);
    if (nove) zmenit('dynamika', { ...m.dynamika, prozkoumano: nove }, { plan: { jak: 'debounce', ms: 500 } });
  }, [zmenit]);

  const onTokeny = useCallback(
    (tokeny: Token[], konec: boolean, presun?: PresunZetonu) => {
      if (!konec) {
        ukladac.current?.naplanovat('tokeny', tokeny, { jak: 'throttle', ms: 250 });
        return;
      }
      const pred = new Map((mapaRef.current?.tokeny ?? []).map((t) => [t.id, t]));
      // bojový režim: přesun žetonu na tahu se započítá do pohybu tahu (stejně jako na Velké mapě boje)
      const sb = stulRef.current;
      const stb = sb ? sloucitStav(sb.stav) : null;
      const m0 = mapaRef.current;
      // tah žetonu na tahu (když ještě nevznikl nebo patří jiné položce, začne nový od výchozí pozice)
      const polozka = stb?.iniciativa.zapnuta ? polozkaNaTahu(stb.iniciativa) : null;
      const ulozeny = stb?.boj.tah;
      const p00 = polozka?.tokenId ? pred.get(polozka.tokenId) : undefined;
      const tah: TahBoje | null = polozka?.tokenId && p00 ? (ulozeny && ulozeny.polozkaId === polozka.id && ulozeny.tokenId === polozka.tokenId ? ulozeny : novyTah(polozka.id, p00)) : null;
      let novyBoj: StavBoje | null = null;
      let zapocteno: { bodu: number } | null = null;
      if (sb && stb && m0 && tah?.tokenId) {
        const p0 = pred.get(tah.tokenId);
        const n0 = tokeny.find((t) => t.id === tah.tokenId);
        if (p0 && n0 && (p0.x !== n0.x || p0.y !== n0.y)) {
          const rychlost = rychlostZetonuBoj(n0, sb.nepratele.find((x) => x.id === n0.nepritelId) ?? null, sb.hraci);
          // změřená trasa z plátna (zastávky, cesta kolem zdí) – jinak nejkratší cesta k cíli
          const r =
            presun && presun.tokenId === n0.id
              ? posouditTrasu(stb.boj.pravidla, rychlost, m0.mrizka, tah, presun.trasa)
              : posouditPohybSeZdmi(stb.boj.pravidla, rychlost, m0.mrizka, tah, n0, n0.x, n0.y, m0.steny, m0.podklad.sirka, m0.podklad.vyska);
          if (stb.boj.pravidla.hlidatPohyb !== 'vypnuto' && !r.povoleno) {
            tokeny = tokeny.map((t) => (t.id === n0.id ? { ...t, x: p0.x, y: p0.y } : t));
            toast(`Nad limit pohybu – zbývá ${polickaText(Math.max(0, maxPohyb(rychlost, m0.mrizka, tah) - tah.ujito))}`);
            if (presun) ukoncitVysilani(id, m0.id, null);
            presun = undefined;
          } else {
            novyBoj = { ...stb.boj, tah: r.nove };
            zapocteno = { bodu: r.nove.trasa.length - tah.trasa.length };
            if (r.prekroceno > 0 && stb.boj.pravidla.hlidatPohyb === 'varovat') toast(`${n0.nazev}: +${polickaText(r.prekroceno)} nad limit`);
          }
        }
      }
      // poslední přesun: zapamatovat (↩ Vrátit pohyb) a ukázat na TV / telefonech
      if (presun && m0 && stb) {
        const t = tokeny.find((x) => x.id === presun!.tokenId);
        zapamatovatPohyb(m0.id, presun.tokenId, { trasa: presun.trasa, policek: presun.policek, naTahu: Boolean(zapocteno && tah?.tokenId === presun.tokenId), bodu: zapocteno?.bodu ?? 0, vykres: presun.vykres });
        if (t && !t.skryty) {
          const pohyb: PosledniPohyb = { id: idPohybu(), mapaId: m0.id, tokenId: presun.tokenId, trasa: presun.trasa, text: textTazeni(presun.policek, null, m0.mrizka, presun.vykres.zed) };
          novyBoj = { ...(novyBoj ?? stb.boj), pohyb };
          ukoncitVysilani(id, m0.id, { ...presun.vykres, id: pohyb.id });
        }
      }
      if (novyBoj) {
        const boj = novyBoj;
        setStul((x) => (x ? { ...x, stav: { ...x.stav, boj } } : x));
        api.zmenitStav(id, { boj }).catch((err) => console.warn('Stav boje se nepodařilo uložit', err));
      }
      const hracSePohnul = tokeny.some((t) => {
        const p = pred.get(t.id);
        return jePozorovatel(t) && (!p || p.x !== t.x || p.y !== t.y);
      });
      zmenit('tokeny', tokeny, { historie: true });
      if (hracSePohnul) aktualizovatProzkoumano();
    },
    [zmenit, aktualizovatProzkoumano, toast, setStul, id],
  );

  /** Rychlost a tah žetonu pro měření při tažení. */
  const infoPohybu = useCallback((t: Token): InfoPohybu => {
    const sb = stulRef.current;
    const rychlost = sb ? rychlostZetonuBoj(t, sb.nepratele.find((x) => x.id === t.nepritelId) ?? null, sb.hraci) : t.rychlost || 30;
    const stb = sb ? sloucitStav(sb.stav) : null;
    const polozka = stb?.iniciativa.zapnuta ? polozkaNaTahu(stb.iniciativa) : null;
    const naTahu = Boolean(polozka && polozka.tokenId === t.id);
    const ulozeny = stb?.boj.tah;
    const tah = naTahu && ulozeny && ulozeny.polozkaId === polozka!.id && ulozeny.tokenId === t.id ? ulozeny : null;
    return { rychlost, naTahu, ujito: tah ? tah.ujito : 0, sprint: tah ? tah.sprint : false, obtiznyTeren: tah ? tah.obtiznyTeren : false };
  }, []);

  /** ↩ Vrátit pohyb: žeton zpět na začátek posledního přesunu (u žetonu na tahu se odečtou i ušlá políčka). */
  const vratitPohyb = useCallback(
    (tokenId: string) => {
      const m = mapaRef.current;
      if (!m) return;
      const t = m.tokeny.find((x) => x.id === tokenId);
      const p = posledniPohybZetonu(m.id, t);
      if (!t || !p) return;
      const [sx, sy] = p.trasa[0];
      zmenit('tokeny', m.tokeny.map((x) => (x.id === tokenId ? { ...x, x: sx, y: sy } : x)), { historie: true });
      zapomenoutPohyb(m.id, tokenId);
      const sb = stulRef.current;
      const stb = sb ? sloucitStav(sb.stav) : null;
      const tah = stb?.boj.tah;
      if (stb && tah && p.naTahu && tah.tokenId === tokenId) {
        const boj = { ...stb.boj, tah: { ...tah, ujito: Math.max(0, tah.ujito - p.policek), trasa: tah.trasa.length > p.bodu ? tah.trasa.slice(0, tah.trasa.length - p.bodu) : [[sx, sy] as [number, number]] } };
        setStul((x) => (x ? { ...x, stav: { ...x.stav, boj } } : x));
        api.zmenitStav(id, { boj }).catch((err) => console.warn('Stav boje se nepodařilo uložit', err));
      }
      toast(`${t.nazev}: pohyb vrácen`);
    },
    [zmenit, setStul, id, toast],
  );

  const zmenitDiagonaly = useCallback(
    (d: PravidlaBoje['diagonaly']) => {
      const sb = stulRef.current;
      if (!sb) return;
      const stb = sloucitStav(sb.stav);
      const boj = { ...stb.boj, pravidla: { ...stb.boj.pravidla, diagonaly: d } };
      setStul((x) => (x ? { ...x, stav: { ...x.stav, boj } } : x));
      api.zmenitStav(id, { boj }).catch((err) => console.warn('Stav boje se nepodařilo uložit', err));
    },
    [setStul, id],
  );

  /* ------------------------------------------------------------------ zdi a dynamická mlha */
  const onSteny = useCallback((steny: Stena[]) => zmenit('steny', steny, { historie: true, plan: { jak: 'debounce', ms: 300 } }), [zmenit]);

  const prepnoutDvere = useCallback(
    (sid: string) => {
      const m = mapaRef.current;
      if (!m) return;
      zmenit(
        'steny',
        m.steny.map((x) => (x.id === sid ? { ...x, otevreno: !x.otevreno } : x)),
        { plan: { jak: 'hned' } },
      );
      aktualizovatProzkoumano();
    },
    [zmenit, aktualizovatProzkoumano],
  );

  const upravitStenu = useCallback(
    (st: Stena) => {
      const m = mapaRef.current;
      if (!m) return;
      zmenit(
        'steny',
        m.steny.map((x) => (x.id === st.id ? st : x)),
        { historie: true },
      );
    },
    [zmenit],
  );

  const smazatStenu = useCallback(() => {
    const m = mapaRef.current;
    const sid = vybranaStenaRef.current;
    if (!m || !sid) return;
    zmenit(
      'steny',
      m.steny.filter((x) => x.id !== sid),
      { historie: true },
    );
    setVybranaStena(null);
  }, [zmenit, setVybranaStena]);

  const smazatVsechnySteny = useCallback(async () => {
    const m = mapaRef.current;
    if (!m) return;
    const v = await formular({ titulek: 'Smazat všechny zdi?', text: `Z mapy zmizí ${m.steny.length} zdí, dveří a oken. Jde to vrátit přes Ctrl + Z.`, pole: [], potvrdit: 'Smazat', nebezpecne: true });
    if (!v) return;
    zmenit('steny', [], { historie: true });
    setVybranaStena(null);
  }, [formular, zmenit, setVybranaStena]);

  const zmenitDynamiku = useCallback(
    (d: Dynamika) => {
      const m = mapaRef.current;
      if (!m) return;
      const zapnuto = d.zapnuta && !m.dynamika.zapnuta;
      zmenit('dynamika', d, { plan: { jak: 'debounce', ms: 300 } });
      if (zapnuto) {
        if (!m.tokeny.some((t) => t.kategorie === 'hrac')) toast('Dynamická mlha potřebuje žetony v kategorii „Hráč“ – podle nich se počítá výhled');
        aktualizovatProzkoumano();
      }
    },
    [zmenit, toast, aktualizovatProzkoumano],
  );


  const upravitVybrane = useCallback(
    (fn: (t: Token) => Token, plynule?: boolean) => {
      const m = mapaRef.current;
      if (!m) return;
      const sel = new Set(vybraneRef.current);
      if (!sel.size) return;
      const tokeny = m.tokeny.map((t) => (sel.has(t.id) ? normalizovatToken(fn(t)) : t));
      zmenit('tokeny', tokeny, plynule ? { plan: { jak: 'debounce', ms: 400 } } : { historie: true });
    },
    [zmenit],
  );

  const smazatVybrane = useCallback(() => {
    const m = mapaRef.current;
    const sel = new Set(vybraneRef.current);
    if (!m || !sel.size) return;
    zmenit(
      'tokeny',
      m.tokeny.filter((t) => !sel.has(t.id)),
      { historie: true },
    );
    setVybrane([]);
  }, [zmenit, setVybrane]);

  const duplikovatVybrane = useCallback(() => {
    const m = mapaRef.current;
    const sel = new Set(vybraneRef.current);
    if (!m || !sel.size) return;
    const nove: Token[] = [];
    const vsechny = [...m.tokeny];
    for (const t of m.tokeny) {
      if (!sel.has(t.id)) continue;
      const zaklad = t.nazev.replace(/ \d+$/, '');
      const kopie = { ...t, id: noveId(), nazev: dalsiJmeno(zaklad, vsechny), x: t.x + m.mrizka.velikost * Math.max(1, Math.round(t.velikost)) };
      nove.push(kopie);
      vsechny.push(kopie);
    }
    zmenit('tokeny', vsechny, { historie: true });
    setVybrane(nove.map((t) => t.id));
  }, [zmenit, setVybrane]);

  const posunoutVybrane = useCallback(
    (dx: number, dy: number) => {
      const m = mapaRef.current;
      if (!m || !vybraneRef.current.length) return;
      const v = m.mrizka.velikost;
      upravitVybrane((t) => ({ ...t, x: t.x + dx * v, y: t.y + dy * v }));
    },
    [upravitVybrane],
  );

  /** Po položení žetonu kategorie Hráč nabídne přiřazení ke hráči (kteří ještě nemají žeton na téhle mapě). */
  const hraciRef = useRef<Ucastnik[]>([]);
  hraciRef.current = hraci;
  const nabidnoutHrace = useCallback(
    async (t: Token) => {
      const m = mapaRef.current;
      const obsazeni = new Set((m?.tokeny ?? []).map((x) => x.hrac).filter(Boolean));
      const volni = hraciRef.current.filter((h) => !obsazeni.has(String(h.id)));
      if (!volni.length) return;
      const jmeno = t.nazev.replace(/ \d+$/, '').toLowerCase();
      const shoda = volni.find((h) => h.postava.toLowerCase() === jmeno || h.jmeno.toLowerCase() === jmeno);
      const v = await formular({
        titulek: 'Čí je tenhle žeton?',
        text: `Žeton „${t.nazev}“ může patřit hráči – pak ho smí na telefonu posouvat a uvidí jeho životy.`,
        pole: [
          {
            klic: 'hrac',
            popisek: 'Patří hráči',
            typ: 'volba',
            vychozi: shoda ? String(shoda.id) : '',
            moznosti: [{ hodnota: '', popisek: '— nikomu —' }, ...volni.map((h) => ({ hodnota: String(h.id), popisek: h.postava ? `${h.jmeno} (${h.postava})` : h.jmeno }))],
          },
        ],
        potvrdit: 'Přiřadit',
      });
      if (!v || !v.hrac) return;
      const aktualni = mapaRef.current;
      if (!aktualni) return;
      const h = hraciRef.current.find((x) => String(x.id) === v.hrac);
      zmenit('tokeny', aktualni.tokeny.map((x) => (x.id === t.id ? { ...x, hrac: v.hrac } : x)), { historie: true });
      if (h) toast(`Žeton ${t.nazev} patří hráči ${h.jmeno}`);
    },
    [formular, zmenit, toast],
  );

  const polozitToken = useCallback(
    (zaklad: Omit<Token, 'id' | 'x' | 'y' | 'nazev'> & { nazev: string }, x?: number, y?: number) => {
      const m = mapaRef.current;
      if (!m) return;
      let [cx, cy] = x == null || y == null ? platnoApi.current?.stred() ?? [m.podklad.sirka / 2, m.podklad.vyska / 2] : [x, y];
      [cx, cy] = prichytit(cx, cy, zaklad.velikost, m.mrizka);
      // když je na místě už jiný žeton, posuň o políčko vedle
      for (let i = 0; i < 12 && x == null && m.tokeny.some((t) => Math.abs(t.x - cx) < 1 && Math.abs(t.y - cy) < 1); i++) cx += m.mrizka.velikost;
      const t: Token = normalizovatToken({ ...zaklad, id: noveId(), nazev: dalsiJmeno(zaklad.nazev, m.tokeny), x: cx, y: cy });
      zmenit('tokeny', [...m.tokeny, t], { historie: true });
      setVybrane([t.id]);
      setZalozka('zeton');
      setNastroj('vyber');
      if (t.kategorie === 'hrac' && !t.hrac) void nabidnoutHrace(t);
    },
    [zmenit, setVybrane, setNastroj, nabidnoutHrace],
  );

  const polozitZeton = useCallback(
    (z: Zeton, x?: number, y?: number) =>
      polozitToken(
        { nazev: z.nazev, obrazek: z.url, barva: BARVY_KATEGORII[z.kategorie], kategorie: z.kategorie, velikost: 1, skryty: false, mrtvy: false, hp: null, hpMax: null, hpVerejne: false },
        x,
        y,
      ),
    [polozitToken],
  );

  /** Hráč z palety: nový žeton propojený s hráčem; kdo už na mapě je, toho klik vybere a přetažení přesune. */
  const polozitHrace = useCallback(
    (h: Ucastnik, x?: number, y?: number) => {
      const m = mapaRef.current;
      if (!m) return;
      const jmeno = nazevZetonuHrace(h);
      const ma = m.tokeny.find((t) => String(t.hrac ?? '') === String(h.id));
      if (ma) {
        if (x != null && y != null) {
          const [px, py] = prichytit(x, y, ma.velikost, m.mrizka);
          zmenit('tokeny', m.tokeny.map((t) => (t.id === ma.id ? { ...t, x: px, y: py } : t)), { historie: true });
          toast(`Žeton ${jmeno} přesunut`);
        } else toast(`Žeton ${jmeno} už na mapě je`);
        setVybrane([ma.id]);
        setZalozka('zeton');
        return;
      }
      polozitToken(zakladZetonuHrace(h), x, y);
    },
    [polozitToken, zmenit, toast, setVybrane],
  );

  const nahodneHpRef = useRef(nahodneHp);
  nahodneHpRef.current = nahodneHp;
  const polozitNepritele = useCallback(
    (n: Nepritel, x?: number, y?: number) => {
      const st = n.staty;
      let hp = st.hp;
      if (nahodneHpRef.current && st.hpVzorec) hp = Math.max(1, hodKostkou(st.hpVzorec).soucet);
      polozitToken(
        {
          nazev: n.nazev,
          obrazek: n.obrazek,
          barva: BARVY_KATEGORII[n.kategorie],
          kategorie: n.kategorie,
          velikost: velikostZetonu(st.velikost),
          skryty: false,
          mrtvy: false,
          hp,
          hpMax: hp,
          hpVerejne: false,
          stavy: [],
          nepritelId: n.id,
          ac: st.ac,
          videniVeTme: videniVeTmeZeSmyslu(st.smysly),
          svetlo: null,
        },
        x,
        y,
      );
    },
    [polozitToken],
  );

  const onDrop = useCallback(
    (data: string, x: number, y: number) => {
      try {
        const d = JSON.parse(data) as { zeton?: number; nepritel?: number; sada?: number; hrac?: number };
        if (d.hrac != null) {
          const h = hraciRef.current.find((q) => q.id === d.hrac);
          if (h) polozitHrace(h, x, y);
          return;
        }
        if (d.sada != null) {
          const sada = (stulRef.current?.sadyNepratel ?? []).find((q) => q.id === d.sada);
          if (sada) polozitSaduRef.current(sada, x, y);
          return;
        }
        if (d.nepritel != null) {
          const n = (stulRef.current?.nepratele ?? []).find((q) => q.id === d.nepritel);
          if (n) polozitNepritele(n, x, y);
          return;
        }
        const z = stulRef.current?.zetony.find((q) => q.id === d.zeton);
        if (z) polozitZeton(z, x, y);
      } catch {
        /* cizí data */
      }
    },
    [polozitZeton, polozitNepritele, polozitHrace],
  );


  /* ------------------------------------------------------------------ šablony dosahu a mapa světa */
  const zmenitDoplnky = useCallback(
    (d: DoplnkyMapy, plynule?: boolean) => zmenit('doplnky', d, plynule ? { plan: { jak: 'debounce', ms: 400 } } : { historie: true }),
    [zmenit],
  );

  const onSablony = useCallback(
    (sablony: SablonaDosahu[]) => {
      const m = mapaRef.current;
      if (!m) return;
      zmenitDoplnky({ ...m.doplnky, sablony });
    },
    [zmenitDoplnky],
  );

  const upravitSablonu = useCallback(
    (sab: SablonaDosahu, plynule?: boolean) => {
      const m = mapaRef.current;
      if (!m) return;
      zmenitDoplnky({ ...m.doplnky, sablony: m.doplnky.sablony.map((x) => (x.id === sab.id ? sab : x)) }, plynule);
    },
    [zmenitDoplnky],
  );

  const smazatSablonu = useCallback(
    (sid: string) => {
      const m = mapaRef.current;
      if (!m) return;
      zmenitDoplnky({ ...m.doplnky, sablony: m.doplnky.sablony.filter((x) => x.id !== sid) });
      if (vybranaSablonaRef.current === sid) setVybranaSablona(null);
    },
    [zmenitDoplnky, setVybranaSablona],
  );

  const smazatVsechnySablony = useCallback(() => {
    const m = mapaRef.current;
    if (!m) return;
    zmenitDoplnky({ ...m.doplnky, sablony: [] });
    setVybranaSablona(null);
  }, [zmenitDoplnky, setVybranaSablona]);

  const hromadneZraneni = useCallback(
    (zraneni: { id: string; hp: number }[]) => {
      const m = mapaRef.current;
      if (!m || !zraneni.length) return;
      const mapaZ = new Map(zraneni.map((z) => [z.id, z.hp]));
      let padlo = 0;
      const tokeny = m.tokeny.map((t) => {
        const d = mapaZ.get(t.id);
        if (d == null || t.hp == null) return t;
        const hp = Math.max(0, t.hp - d);
        if (hp === 0 && t.hp > 0) padlo++;
        return normalizovatToken(vycistitPotlaceni({ ...t, hp }));
      });
      zmenit('tokeny', tokeny, { historie: true });
      const celkem = zraneni.reduce((a, z) => a + z.hp, 0);
      toast(`Zásah: ${zraneni.length} ${zraneni.length === 1 ? 'žeton' : zraneni.length <= 4 ? 'žetony' : 'žetonů'}, celkem −${celkem} HP${padlo ? ` · na 0 HP: ${padlo}` : ''}`);
    },
    [zmenit, toast],
  );

  const hromadnyStav = useCallback(
    (ids: string[], klic: string) => {
      const m = mapaRef.current;
      if (!m || !ids.length) return;
      const sel = new Set(ids);
      zmenit('tokeny', m.tokeny.map((t) => (sel.has(t.id) ? prepnoutStav(t, klic, true) : t)), { historie: true });
      toast(`Stav přidán ${ids.length} ${ids.length === 1 ? 'žetonu' : 'žetonům'}`);
    },
    [zmenit, toast],
  );

  const onTrasa = useCallback(
    (trasa: TrasaMapy | null, plynule?: boolean) => {
      const m = mapaRef.current;
      if (!m) return;
      zmenitDoplnky({ ...m.doplnky, trasa }, plynule);
      if (!trasa) setVybranyBodTrasy(null);
    },
    [zmenitDoplnky, setVybranyBodTrasy],
  );

  const smazatBodTrasy = useCallback(() => {
    const m = mapaRef.current;
    const i = vybranyBodTrasyRef.current;
    if (!m || i == null || !m.doplnky.trasa) return;
    const body = m.doplnky.trasa.body.filter((_, j) => j !== i);
    onTrasa(body.length ? { ...m.doplnky.trasa, body } : null);
    setVybranyBodTrasy(null);
  }, [onTrasa, setVybranyBodTrasy]);

  const prepnoutSvet = useCallback(
    (zapnuto: boolean) => {
      const m = mapaRef.current;
      if (!m) return;
      zmenitDoplnky({ ...m.doplnky, svet: zapnuto, milNaPole: m.doplnky.milNaPole ?? VYCHOZI_MIL_NA_POLE });
      if (zapnuto && m.mrizka.zapnuta) {
        zmenit('mrizka', { ...mapaRef.current!.mrizka, zapnuta: false }, { plan: { jak: 'hned' } });
        toast('Mapa světa: mřížka skryta (zapneš ji v záložce Mřížka), pravítko měří v mílích');
      }
    },
    [zmenitDoplnky, zmenit, toast],
  );

  /* ------------------------------------------------------------------ mřížka a mlha */
  const zmenitMrizku = useCallback((m: Mrizka) => zmenit('mrizka', m, { plan: { jak: 'debounce', ms: 400 } }), [zmenit]);

  const onKalibrace = useCallback(
    (x1: number, y1: number, x2: number, y2: number) => {
      const m = mapaRef.current;
      if (!m) return;
      const n = Math.max(1, kalibracePolicek);
      const v = Math.round(((Math.abs(x2 - x1) + Math.abs(y2 - y1)) / 2 / n) * 100) / 100;
      if (v < 5) {
        toast('Rámeček je moc malý – přibliž si mapu a táhni přes celé políčko', 'chyba');
        return;
      }
      const posunX = Math.round((((Math.min(x1, x2) % v) + v) % v) * 100) / 100;
      const posunY = Math.round((((Math.min(y1, y2) % v) + v) % v) * 100) / 100;
      zmenit('mrizka', { ...m.mrizka, zapnuta: true, velikost: v, posunX, posunY }, { plan: { jak: 'hned' } });
      toast(`Mřížka zkalibrována: ${v.toLocaleString('cs-CZ')} px na políčko`);
      setNastroj('vyber');
      setZalozka('mrizka');
    },
    [zmenit, toast, kalibracePolicek, setNastroj],
  );

  const pridatTah = useCallback(
    (tah: MlhaTah) => {
      const m = mapaRef.current;
      if (!m) return;
      if (m.mlha.tahy.length >= MAX_TAHU) {
        toast(`Mlha má už ${MAX_TAHU} tahů. Použij „Odkrýt vše“ nebo „Zakrýt vše“ a začni znovu s většími plochami.`, 'chyba');
        return;
      }
      if (!m.mlha.zapnuta) toast('Mlha zapnuta – hráči teď vidí jen odkryté části');
      zmenit('mlha', { zapnuta: true, tahy: [...m.mlha.tahy, tah] }, { historie: true });
    },
    [zmenit, toast],
  );

  const odkrytVse = useCallback(() => {
    const m = mapaRef.current;
    if (!m) return;
    const o = m.mrizka.velikost * 2;
    zmenit('mlha', { zapnuta: true, tahy: [{ typ: 'odkryt', tvar: 'obdelnik', body: [-o, -o, m.podklad.sirka + o, m.podklad.vyska + o] }] }, { historie: true });
  }, [zmenit]);

  const zakrytVse = useCallback(() => {
    const m = mapaRef.current;
    if (!m) return;
    zmenit('mlha', { zapnuta: true, tahy: [] }, { historie: true });
  }, [zmenit]);

  /* ------------------------------------------------------------------ televize */
  const naTv = Boolean(stul && mapaId != null && stul.stav.rezim === 'mapa' && stul.stav.mapa === mapaId);

  const zmenitStavTv = useCallback(
    async (zmena: { rezim: 'mapa' | 'scena'; mapa?: number }) => {
      setStul((s) => (s ? { ...s, stav: { ...s.stav, ...zmena } } : s));
      try {
        await api.zmenitStav(id, zmena);
        pollRef.current?.obnovit();
      } catch (e) {
        chyba('Televizi se nepodařilo přepnout', e);
        pollRef.current?.obnovit();
      }
    },
    [id, chyba, setStul],
  );

  const ukazatNaTv = useCallback(() => {
    const mid = mapaIdRef.current;
    if (mid == null) return;
    void zmenitStavTv({ rezim: 'mapa', mapa: mid });
    toast('Mapa je na televizi');
  }, [zmenitStavTv, toast]);

  const zameritTv = useCallback(() => {
    const r = platnoApi.current?.viditelny();
    if (!r) return;
    const p = napomer(r);
    zmenit('pohled', { x: Math.round(p.x), y: Math.round(p.y), sirka: Math.round(p.sirka), vyska: Math.round(p.vyska) });
    if (!naTv) toast('Výřez pro TV nastaven – mapa ale zatím na televizi není');
  }, [zmenit, naTv, toast]);

  const efekt = useCallback(
    (typ: Udalost['typ']) => {
      api.udalost(id, { typ } as Udalost).catch((e) => chyba('Efekt se nepodařilo spustit', e));
    },
    [id, chyba],
  );

  /* ------------------------------------------------------------------ mapy: přidávání a správa */
  const pridanaMapa = useCallback(
    (m: Mapa | undefined, mid: number) => {
      if (m) {
        const prehled: MapaPrehled = { id: m.id, nazev: m.nazev, podklad: m.podklad };
        setStul((s) => (s && !s.mapy.some((x) => x.id === m.id) ? { ...s, mapy: [...s.mapy, prehled] } : s));
      }
      novaMapa.current = mid;
      vybratMapu(mid);
      pollRef.current?.obnovit();
    },
    [setStul, vybratMapu],
  );

  const nahratMapu = useCallback(
    async (f: File) => {
      setNahravam('Zmenšuji a nahrávám mapu…');
      try {
        const { blob, sirka, vyska } = await zmensitObrazek(f, 4096);
        const m = await api.nahratMapu(id, blob, nazevZeSouboru(f, 'Mapa'), sirka, vyska);
        pridanaMapa(m, m.id);
        toast(`Mapa „${m.nazev}“ nahrána`);
      } catch (e) {
        chyba('Nahrání mapy selhalo', e);
      } finally {
        setNahravam(null);
      }
    },
    [id, pridanaMapa, toast, chyba],
  );

  const mapaYoutube = useCallback(async () => {
    const v = await formular({
      titulek: 'Animovaná mapa z YouTube',
      text: 'Video poběží na TV ztlumené ve smyčce pod mřížkou, mlhou a žetony.',
      pole: [
        { klic: 'url', popisek: 'Odkaz na video', typ: 'url', povinne: true, placeholder: 'https://www.youtube.com/watch?v=…' },
        { klic: 'nazev', popisek: 'Název mapy', vychozi: 'Animovaná mapa' },
      ],
      potvrdit: 'Přidat mapu',
    });
    if (!v) return;
    setNahravam('Přidávám animovanou mapu…');
    try {
      const m = await api.youtubeMapa(id, v.url.trim(), v.nazev.trim() || 'Animovaná mapa');
      pridanaMapa(m, m.id);
    } catch (e) {
      chyba('Mapu z YouTube se nepodařilo přidat', e);
    } finally {
      setNahravam(null);
    }
  }, [id, formular, pridanaMapa, chyba]);

  const mapaOdkaz = useCallback(async () => {
    const v = await formular({
      titulek: 'Mapa z odkazu',
      text: 'Vlož přímý odkaz na obrázek mapy (https://…png/jpg/webp). Obrázek se stáhne k nám.',
      pole: [
        { klic: 'url', popisek: 'Odkaz na obrázek', typ: 'url', povinne: true, placeholder: 'https://…' },
        { klic: 'nazev', popisek: 'Název mapy (nepovinné)' },
      ],
      potvrdit: 'Stáhnout mapu',
    });
    if (!v) return;
    setNahravam('Stahuji mapu…');
    try {
      const r = await api.importZUrl(id, v.url.trim(), 'mapa', v.nazev.trim());
      pridanaMapa(r.mapa, r.id);
    } catch (e) {
      chyba('Mapu z odkazu se nepodařilo stáhnout', e);
    } finally {
      setNahravam(null);
    }
  }, [id, formular, pridanaMapa, chyba]);

  const mapaZKnihovny = useCallback(
    async (p: PolozkaKnihovny) => {
      try {
        const r = await api.pouzitZKnihovny(id, p.id, 'mapa');
        pridanaMapa(r.mapa, r.id);
        toast(`Mapa „${p.nazev}“ přidána`);
      } catch (e) {
        chyba('Mapu z knihovny se nepodařilo přidat', e);
        throw e;
      }
    },
    [id, pridanaMapa, toast, chyba],
  );

  const prejmenovatMapu = useCallback(
    async (m: MapaPrehled) => {
      const v = await formular({ titulek: 'Přejmenovat mapu', pole: [{ klic: 'nazev', popisek: 'Název', vychozi: m.nazev, povinne: true }], potvrdit: 'Uložit' });
      const nazev = v?.nazev.trim();
      if (!nazev || nazev === m.nazev) return;
      setStul((s) => (s ? { ...s, mapy: s.mapy.map((x) => (x.id === m.id ? { ...x, nazev } : x)) } : s));
      if (m.id === mapaRef.current?.id) zmenit('nazev', nazev);
      else
        api
          .zmenitMapu(m.id, { nazev })
          .then(() => pollRef.current?.obnovit())
          .catch((e) => chyba('Přejmenování selhalo', e));
    },
    [formular, setStul, zmenit, chyba],
  );

  const duplikovatMapu = useCallback(
    async (m: MapaPrehled) => {
      try {
        const k = await api.kopieMapy(m.id);
        pridanaMapa(k, k.id);
        toast(`Vytvořena kopie „${k.nazev}“`);
      } catch (e) {
        chyba('Kopii mapy se nepodařilo vytvořit', e);
      }
    },
    [pridanaMapa, toast, chyba],
  );

  const smazatMapu = useCallback(
    async (m: MapaPrehled) => {
      const v = await formular({
        titulek: 'Smazat mapu?',
        text: `Mapa „${m.nazev}“ se smaže i se žetony a mlhou. Tohle nejde vrátit.`,
        pole: [],
        potvrdit: 'Smazat mapu',
        nebezpecne: true,
      });
      if (!v) return;
      try {
        if (m.id === mapaIdRef.current) ukladac.current?.dokoncit();
        await api.smazatMapu(m.id);
        setStul((s) => (s ? { ...s, mapy: s.mapy.filter((x) => x.id !== m.id) } : s));
        if (m.id === mapaIdRef.current) {
          ukladac.current = null;
          const dalsi = stulRef.current?.mapy.find((x) => x.id !== m.id)?.id ?? null;
          vybratMapu(dalsi);
        }
        pollRef.current?.obnovit();
        toast(`Mapa „${m.nazev}“ smazána`);
      } catch (e) {
        chyba('Mapu se nepodařilo smazat', e);
      }
    },
    [formular, setStul, vybratMapu, toast, chyba],
  );

  /* ------------------------------------------------------------------ paleta žetonů */
  /** Žeton z vlastní fotky přibyl do palety (tvůrce žetonu už ho nahrál). */
  const zetonPridanDoPalety = useCallback(
    (z: Zeton) => {
      setStul((s) => (s && !s.zetony.some((x) => x.id === z.id) ? { ...s, zetony: [...s.zetony, z] } : s));
      pollRef.current?.obnovit();
    },
    [setStul],
  );

  /** Nastaví obrázek žetonům s danými id (jedna změna do historie). */
  const pouzitFotku = useCallback(
    (ids: string[], url: string) => {
      const m = mapaRef.current;
      if (!m) return;
      const sel = new Set(ids);
      zmenit(
        'tokeny',
        m.tokeny.map((t) => (sel.has(t.id) ? normalizovatToken({ ...t, obrazek: url }) : t)),
        { historie: true },
      );
      toast(ids.length > 1 ? `Fotka nastavena ${ids.length} žetonům` : 'Fotka nastavena žetonu');
    },
    [zmenit, toast],
  );

  const nepritelSNovymObrazkem = useCallback(
    (n: Nepritel) => {
      setStul((s) => (s ? { ...s, nepratele: (s.nepratele ?? []).map((x) => (x.id === n.id ? { ...x, obrazek: n.obrazek } : x)) } : s));
      pollRef.current?.obnovit();
    },
    [setStul],
  );

  const zetonOdkaz = useCallback(
    async (kategorie: KategorieZetonu) => {
      const v = await formular({
        titulek: 'Žeton z odkazu',
        pole: [
          { klic: 'url', popisek: 'Odkaz na obrázek', typ: 'url', povinne: true, placeholder: 'https://…png' },
          { klic: 'nazev', popisek: 'Jméno žetonu' },
          { klic: 'kategorie', popisek: 'Kategorie', typ: 'kategorie', vychozi: kategorie },
        ],
        potvrdit: 'Přidat žeton',
      });
      if (!v) return;
      setNahravam('Stahuji žeton…');
      try {
        await api.importZUrl(id, v.url.trim(), 'zeton', v.nazev.trim(), v.kategorie as KategorieZetonu);
        pollRef.current?.obnovit();
        toast('Žeton přidán do palety');
      } catch (e) {
        chyba('Žeton z odkazu se nepodařilo stáhnout', e);
      } finally {
        setNahravam(null);
      }
    },
    [id, formular, toast, chyba],
  );

  const zetonZKnihovny = useCallback(
    async (p: PolozkaKnihovny, kategorie: KategorieZetonu) => {
      try {
        await api.pouzitZKnihovny(id, p.id, 'mapa', kategorie);
        pollRef.current?.obnovit();
        toast(`Žeton „${p.nazev}“ přidán do palety`);
      } catch (e) {
        chyba('Žeton z knihovny se nepodařilo přidat', e);
        throw e;
      }
    },
    [id, toast, chyba],
  );

  const smazatZeton = useCallback(
    async (z: Zeton) => {
      const v = await formular({
        titulek: 'Odebrat žeton z palety?',
        text: `„${z.nazev}“ zmizí z palety. Žetony už položené na mapách zůstanou.`,
        pole: [],
        potvrdit: 'Odebrat',
        nebezpecne: true,
      });
      if (!v) return;
      setStul((s) => (s ? { ...s, zetony: s.zetony.filter((x) => x.id !== z.id) } : s));
      try {
        await api.smazatZeton(id, z.id);
      } catch (e) {
        chyba('Žeton se nepodařilo odebrat', e);
      }
      pollRef.current?.obnovit();
    },
    [id, formular, setStul, chyba],
  );

  const rychlyZeton = useCallback(async () => {
    const v = await formular({
      titulek: 'Rychlý žeton',
      text: 'Žeton bez obrázku – barevný kruh s iniciálami. Objeví se uprostřed obrazovky.',
      pole: [
        { klic: 'nazev', popisek: 'Jméno', povinne: true, placeholder: 'např. Bandita' },
        { klic: 'kategorie', popisek: 'Kategorie', typ: 'kategorie', vychozi: 'nepritel' },
        { klic: 'barva', popisek: 'Barva', typ: 'barva', vychozi: BARVY_KATEGORII.nepritel },
      ],
      potvrdit: 'Položit na mapu',
    });
    if (!v) return;
    const kategorie = v.kategorie as KategorieZetonu;
    polozitToken({ nazev: v.nazev.trim(), obrazek: null, barva: v.barva || BARVY_KATEGORII[kategorie], kategorie, velikost: 1, skryty: false, mrtvy: false, hp: null, hpMax: null, hpVerejne: false });
  }, [formular, polozitToken]);

  /* ------------------------------------------------------------------ hody nepřátel */
  const hodId = useRef(0);
  const hod = useCallback((t: Token, akce: PolozkaStatbloku, druh: DruhHodu) => {
    const r = rozebratAkci(akce.popis);
    let utok: ZaznamHodu['utok'] = null;
    let kriticky = false;
    if (druh === 'utok' && r.utok != null) {
      const k = hodKostkou('1d20').vysledky[0];
      kriticky = k === 20;
      utok = { kostka: k, bonus: r.utok, soucet: k + r.utok };
    }
    const zraneni = r.zraneni.map((z) => ({ ...hodKostkou(z.vzorec, Math.random, kriticky), typ: z.typ }));
    setHody((h) => [{ id: ++hodId.current, kdo: t.nazev, akce: akce.nazev, utok, zraneni, kriticky, odeslano: false }, ...h].slice(0, 12));
    setHodyOtevrene(true);
  }, []);

  const ukazatHod = useCallback(
    async (z: ZaznamHodu) => {
      setHody((h) => h.map((x) => (x.id === z.id ? { ...x, odeslano: true } : x)));
      try {
        if (z.utok) {
          await api.udalost(id, {
            typ: 'hod',
            vzorec: `1d20 ${z.utok.bonus < 0 ? '-' : '+'} ${Math.abs(z.utok.bonus)}`,
            vysledky: [z.utok.kostka],
            modifikator: z.utok.bonus,
            soucet: z.utok.soucet,
            popis: `${z.akce} – útok`,
            kdo: z.kdo,
          });
        }
        if (z.zraneni.length) {
          await api.udalost(id, {
            typ: 'hod',
            vzorec: z.zraneni.map((x) => x.vzorec).join(' + '),
            vysledky: z.zraneni.flatMap((x) => x.vysledky),
            modifikator: z.zraneni.reduce((a, x) => a + x.modifikator, 0),
            soucet: z.zraneni.reduce((a, x) => a + x.soucet, 0),
            popis: `${z.akce} – ${z.kriticky ? 'kritické poškození' : 'poškození'}`,
            kdo: z.kdo,
          });
        }
      } catch (e) {
        chyba('Hod se nepodařilo ukázat', e);
      }
    },
    [id, chyba],
  );

  /* ------------------------------------------------------------------ iniciativa */
  const iniciativa: Iniciativa = useMemo(() => sloucitStav(stul?.stav).iniciativa, [stul?.stav]);
  const iniciativaRef = useRef(iniciativa);
  iniciativaRef.current = iniciativa;
  const vIniciative = useMemo(() => new Set(iniciativa.polozky.map((x) => x.tokenId).filter((x): x is string => !!x)), [iniciativa]);
  const naTahuPolozka = polozkaNaTahu(iniciativa);
  const naTahu = naTahuPolozka?.tokenId && mapa?.tokeny.some((t) => t.id === naTahuPolozka.tokenId) ? naTahuPolozka.tokenId : null;

  const zapsatIniciativu = useCallback(
    async (nova: Iniciativa) => {
      setStul((s) => (s ? { ...s, stav: { ...s.stav, iniciativa: nova } } : s));
      try {
        await api.zmenitStav(id, { iniciativa: nova });
      } catch (e) {
        chyba('Iniciativu se nepodařilo uložit', e);
      }
      pollRef.current?.obnovit();
    },
    [id, setStul, chyba],
  );

  /** Přidá žetony do iniciativy: nepřátelům hodí d20 + bonus ze statbloku, hráčům se zeptá na hod. */
  const pridatDoIniciativy = useCallback(async (ids: string[]) => {
    const m = mapaRef.current;
    if (!m) return;
    const ini = iniciativaRef.current;
    const uz = new Set(ini.polozky.map((x) => x.tokenId));
    const tokeny = m.tokeny.filter((t) => ids.includes(t.id) && !uz.has(t.id));
    if (!tokeny.length) return;
    const hraci = tokeny.filter((t) => t.kategorie === 'hrac');
    let zadane: Record<string, string> = {};
    if (hraci.length) {
      const v = await formular({
        titulek: 'Iniciativa hráčů',
        text: 'Zadej, co hráči hodili. Prázdné pole = hodím za ně 1d20.',
        pole: hraci.map((t) => ({ klic: t.id, popisek: t.nazev || 'Hráč', placeholder: 'např. 17' })),
        potvrdit: 'Přidat do iniciativy',
      });
      if (!v) return;
      zadane = v;
    }
    const nepratele = stulRef.current?.nepratele ?? [];
    const nove: PolozkaIniciativy[] = tokeny.map((t) => {
      const n = t.nepritelId != null ? nepratele.find((x) => x.id === t.nepritelId) : null;
      const bonus = n?.staty.iniciativa ?? 0;
      const text = String(zadane[t.id] ?? '').trim();
      const rucne = t.kategorie === 'hrac' && text ? Number(text.replace(',', '.')) : NaN;
      const hodnota = Number.isFinite(rucne) ? rucne : hodKostkou('1d20').soucet + bonus;
      return { id: crypto.randomUUID(), nazev: t.nazev || 'Žeton', hodnota, tokenId: t.id, nepritelId: t.nepritelId ?? null, hrac: t.kategorie === 'hrac', skryta: t.skryty };
    });
    const aktualni = ini.zapnuta ? polozkaNaTahu(ini)?.id : null;
    const nova: Iniciativa = { ...ini, zapnuta: true, polozky: [...ini.polozky, ...nove] };
    if (!ini.zapnuta) {
      nova.kolo = 1;
      nova.naTahu = 0;
    } else if (aktualni) {
      nova.naTahu = Math.max(0, serazenaIniciativa(nova).findIndex((x) => x.id === aktualni));
    }
    await zapsatIniciativu(nova);
    toast(nove.length === 1 ? `${nove[0].nazev}: iniciativa ${nove[0].hodnota}` : `Do iniciativy přidáno ${nove.length} žetonů`);
  }, [formular, zapsatIniciativu, toast]);
  const doIniciativy = useCallback(() => pridatDoIniciativy(vybraneRef.current), [pridatDoIniciativy]);

  const zapsatTah = useCallback(
    async (zmena: { iniciativa: Iniciativa; odpocty: Odpocet[] }) => {
      setStul((s) => (s ? { ...s, stav: { ...s.stav, ...zmena } } : s));
      try {
        await api.zmenitStav(id, zmena);
      } catch (e) {
        chyba('Iniciativu se nepodařilo uložit', e);
      }
      pollRef.current?.obnovit();
    },
    [id, setStul, chyba],
  );

  const posunoutTah = useCallback(
    (smer: 1 | -1) => {
      const ini = iniciativaRef.current;
      if (!ini.zapnuta || !ini.polozky.length) return;
      const stav = sloucitStav(stulRef.current?.stav);
      const v = posunoutTahStavu({ iniciativa: { ...ini, naTahu: ((Math.floor(ini.naTahu) % ini.polozky.length) + ini.polozky.length) % ini.polozky.length }, odpocty: stav.odpocty }, smer);
      void zapsatTah({ iniciativa: v.iniciativa, odpocty: v.odpocty });
      if (v.noveKolo) api.zapsatDenik(id, `Kolo ${v.iniciativa.kolo}`, 'kolo').catch((err) => console.warn('Zápis kola do deníku selhal', err));
      if (v.vyprsele.length) {
        for (const o of v.vyprsele) api.zapsatDenik(id, `Vypršelo: ${o.nazev}`, 'kolo').catch((err) => console.warn('Zápis kola do deníku selhal', err));
        const mapaId = stav.mapa;
        void zpracovatVyprsele(v.vyprsele, {
          info: (t) => toast(t),
          chyba,
          mapaId,
          mapa: mapaRef.current,
          zapsat: (tokeny) => zmenit('tokeny', tokeny),
        });
      }
      const dalsi = serazenaIniciativa(v.iniciativa)[v.iniciativa.naTahu];
      const t = dalsi?.tokenId ? mapaRef.current?.tokeny.find((x) => x.id === dalsi.tokenId) : null;
      if (t) {
        const r = platnoApi.current?.viditelny();
        // když je žeton mimo obrazovku, přesuň na něj pohled
        if (r && (t.x < r.x || t.y < r.y || t.x > r.x + r.sirka || t.y > r.y + r.vyska)) platnoApi.current?.naStred(t.x, t.y);
      }
    },
    [id, zapsatTah, toast, chyba, zmenit],
  );

  /* ------------------------------------------------------------------ efekty a zvukové zóny */
  const onEfekty = useCallback(
    (efekty: EfektNaMape[]) => {
      const m = mapaRef.current;
      if (!m) return;
      zmenitDoplnky({ ...m.doplnky, efekty });
    },
    [zmenitDoplnky],
  );
  const onZony = useCallback(
    (zony: ZonaZvuku[]) => {
      const m = mapaRef.current;
      if (!m) return;
      zmenitDoplnky({ ...m.doplnky, zony });
    },
    [zmenitDoplnky],
  );
  const smazatVybranyEfekt = useCallback(() => {
    const m = mapaRef.current;
    const eid = vybranyEfektRef.current;
    if (!m || !eid) return;
    zmenitDoplnky({ ...m.doplnky, efekty: (m.doplnky.efekty ?? []).filter((x) => x.id !== eid) });
    setVybranyEfekt(null);
  }, [zmenitDoplnky, setVybranyEfekt]);
  const smazatVybranouZonu = useCallback(() => {
    const m = mapaRef.current;
    const zid = vybranaZonaRef.current;
    if (!m || !zid) return;
    zmenitDoplnky({ ...m.doplnky, zony: (m.doplnky.zony ?? []).filter((x) => x.id !== zid) });
    setVybranaZona(null);
  }, [zmenitDoplnky, setVybranaZona]);

  /* ------------------------------------------------------------------ patra */
  const patroMapy = mapa?.doplnky.patro ?? null;
  const potrebujiPatra = Boolean(patroMapy) || zalozka === 'efekty' || (stul?.mapy.length ?? 0) > 6;
  // aktuální mapa: patro bereme z editoru (mění se lokálně)
  useEffect(() => {
    if (!mapa) return;
    nactenaPatra.current.add(mapa.id);
    setInfoPater((s) => (JSON.stringify(s[mapa.id] ?? null) === JSON.stringify(patroMapy) ? s : { ...s, [mapa.id]: patroMapy }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapa?.id, JSON.stringify(patroMapy)]);
  // ostatní mapy: líně načíst jejich doplňky (jen když je přepínač pater potřeba)
  const idMap = stul?.mapy.map((m) => m.id).join(',') ?? '';
  useEffect(() => {
    if (!potrebujiPatra || !stul) return;
    for (const m of stul.mapy) {
      if (nactenaPatra.current.has(m.id)) continue;
      nactenaPatra.current.add(m.id);
      api
        .mapa(m.id)
        .then((x) => setInfoPater((s) => ({ ...s, [m.id]: normalizovatPatro(x.doplnky?.patro) })))
        .catch((err) => { console.warn('Patro mapy se nepodařilo načíst', err); return nactenaPatra.current.delete(m.id); });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [potrebujiPatra, idMap]);
  const skupinyPater = useMemo(() => [...new Set(Object.values(infoPater).filter(Boolean).map((x) => x!.skupina))].sort((a, b) => a.localeCompare(b, 'cs')), [infoPater]);
  const patra: PolozkaPatra[] = useMemo(() => {
    if (!patroMapy || !stul) return [];
    return stul.mapy
      .filter((m) => (m.id === mapa?.id ? patroMapy : infoPater[m.id])?.skupina === patroMapy.skupina)
      .map((m) => {
        const pt = m.id === mapa?.id ? patroMapy : infoPater[m.id]!;
        return { id: m.id, nazev: pt.nazev || m.nazev, poradi: pt.poradi };
      })
      .sort((a, b) => a.poradi - b.poradi || a.nazev.localeCompare(b.nazev, 'cs'));
  }, [patroMapy, stul, infoPater, mapa?.id]);
  const jinaPatra = patra.filter((x) => x.id !== mapa?.id);

  const presunoutDoPatra = useCallback(async () => {
    const m = mapaRef.current;
    const ids = vybraneRef.current;
    if (!m || !ids.length) return;
    const cile = jinaPatra;
    if (!cile.length) {
      toast('Tahle mapa nemá další patra – nastav je v záložce Efekty (Patro budovy)', 'chyba');
      return;
    }
    const v = await formular({
      titulek: 'Přesunout do patra',
      text: `${ids.length === 1 ? 'Žeton se přesune' : `${ids.length} žetonů se přesune`} na stejné místo jiného patra (budova „${m.doplnky.patro?.skupina ?? ''}“).`,
      pole: [{ klic: 'cil', popisek: 'Patro', typ: 'volba', vychozi: String(cile[0].id), moznosti: cile.map((x) => ({ hodnota: String(x.id), popisek: x.nazev })) }],
      potvrdit: 'Přesunout',
    });
    if (!v?.cil) return;
    const cilId = Number(v.cil);
    const aktualni = mapaRef.current;
    if (!aktualni) return;
    const sel = new Set(ids);
    const presouvane = aktualni.tokeny.filter((t) => sel.has(t.id));
    try {
      const cil = normalizovatMapu(await api.mapa(cilId));
      const obsazena = new Set(cil.tokeny.map((t) => t.id));
      const presunute = presouvane.map((t) => {
        const pul = (t.velikost * cil.mrizka.velikost) / 2;
        return {
          ...t,
          id: obsazena.has(t.id) ? noveId() : t.id,
          x: Math.max(Math.min(pul, cil.podklad.sirka / 2), Math.min(cil.podklad.sirka - pul, t.x)),
          y: Math.max(Math.min(pul, cil.podklad.vyska / 2), Math.min(cil.podklad.vyska - pul, t.y)),
        };
      });
      await api.zmenitMapu(cilId, { tokeny: [...cil.tokeny, ...presunute] });
      zmenit('tokeny', aktualni.tokeny.filter((t) => !sel.has(t.id)), { historie: true });
      setVybrane([]);
      const nazev = cile.find((x) => x.id === cilId)?.nazev ?? 'jiné patro';
      toast(presunute.length === 1 ? `${presunute[0].nazev} je teď v patře „${nazev}“` : `${presunute.length} žetonů přesunuto do patra „${nazev}“`);
      pollRef.current?.obnovit();
    } catch (e) {
      chyba('Žetony se nepodařilo přesunout', e);
    }
  }, [jinaPatra, formular, zmenit, setVybrane, toast, chyba]);

  /* ------------------------------------------------------------------ hromadné akce */
  const hromadnyZasah = useCallback(
    (zmena: number, polovina: ReadonlySet<string>) => {
      const m = mapaRef.current;
      const ids = vybraneRef.current;
      if (!m || !ids.length || !zmena) return;
      let akt: Mapa = m;
      const zapisy: string[] = [];
      let padlo = 0;
      for (const tid of ids) {
        const t = akt.tokeny.find((x) => x.id === tid);
        if (!t || (t.hp == null && t.hpMax == null)) continue;
        const r = aplikovatZraneni(akt, iniciativaRef.current, { druh: 'token', tokenId: tid }, { zmena, polovina: polovina.has(tid) });
        if (!r?.tokeny) continue;
        akt = { ...akt, tokeny: r.tokeny.map((x) => (x.id === tid ? normalizovatToken(vycistitPotlaceni(x)) : x)) };
        zapisy.push(r.zapis);
        if (r.padl) padlo++;
      }
      if (!zapisy.length) {
        toast('Vybrané žetony nemají životy', 'chyba');
        return;
      }
      zmenit('tokeny', akt.tokeny, { historie: true });
      api.zapsatDenik(id, zapisy.join(' · '), 'hp').catch((err) => console.warn('Zápis životů do deníku selhal', err));
      const n = zapisy.length;
      toast(
        `${zmena < 0 ? 'Zásah' : 'Léčení'}: ${n} ${n === 1 ? 'žeton' : n <= 4 ? 'žetony' : 'žetonů'} ${zmena < 0 ? `−${Math.abs(zmena)}` : `+${zmena}`} HP${polovina.size && zmena < 0 ? ` (½: ${[...polovina].filter((x) => ids.includes(x)).length})` : ''}${padlo ? ` · na 0 HP: ${padlo}` : ''} · Ctrl + Z vrátí`,
      );
    },
    [id, zmenit, toast],
  );

  const smazatVybraneDotaz = useCallback(async () => {
    const n = vybraneRef.current.length;
    if (!n) return;
    const v = await formular({ titulek: `Smazat ${n} ${n === 1 ? 'žeton' : n <= 4 ? 'žetony' : 'žetonů'}?`, text: 'Žetony zmizí z mapy. Jde to vrátit přes Ctrl + Z.', pole: [], potvrdit: 'Smazat', nebezpecne: true });
    if (v) smazatVybrane();
  }, [formular, smazatVybrane]);

  /* ------------------------------------------------------------------ sady nepřátel */
  const nabidkaCasovac = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const polozitSadu = useCallback(
    (sada: SadaNepratel, x?: number, y?: number) => {
      const m = mapaRef.current;
      if (!m) return;
      const [cx, cy] = x == null || y == null ? platnoApi.current?.stred() ?? [m.podklad.sirka / 2, m.podklad.vyska / 2] : [x, y];
      const nove = rozestavitSadu(sada, stulRef.current?.nepratele ?? [], m, cx, cy, nahodneHpRef.current);
      if (!nove.length) {
        toast('Sada je prázdná – nepřátelé z ní byli smazáni z bestiáře', 'chyba');
        return;
      }
      zmenit('tokeny', [...m.tokeny, ...nove], { historie: true });
      setVybrane(nove.map((t) => t.id));
      setZalozka('zeton');
      setNastroj('vyber');
      clearTimeout(nabidkaCasovac.current);
      setNabidkaIniciativy({ ids: nove.map((t) => t.id), text: `${sada.nazev}: ${nove.length} ${nove.length === 1 ? 'nepřítel' : nove.length <= 4 ? 'nepřátelé' : 'nepřátel'} na mapě`, n: Date.now() });
      nabidkaCasovac.current = setTimeout(() => setNabidkaIniciativy(null), 15000);
    },
    [zmenit, setVybrane, setNastroj, toast],
  );
  polozitSaduRef.current = polozitSadu;

  const ulozitSadu = useCallback(
    async (s: Omit<SadaNepratel, 'id'> & { id?: number }) => {
      try {
        const r = await api.ulozitSadu(id, s);
        const sada: SadaNepratel = { id: r.id ?? s.id!, nazev: s.nazev, polozky: s.polozky };
        setStul((x) => (x ? { ...x, sadyNepratel: [...(x.sadyNepratel ?? []).filter((q) => q.id !== sada.id), sada].sort((a, b) => a.id - b.id) } : x));
        pollRef.current?.obnovit();
        toast(s.id ? `Sada „${s.nazev}“ uložena` : `Sada „${s.nazev}“ vytvořena – přetáhni ji na mapu`);
      } catch (e) {
        chyba('Sadu se nepodařilo uložit', e);
        throw e;
      }
    },
    [id, setStul, toast, chyba],
  );

  const smazatSadu = useCallback(
    async (s: SadaNepratel) => {
      const v = await formular({ titulek: 'Smazat sadu?', text: `Sada „${s.nazev}“ zmizí z palety. Nepřátelé v bestiáři i žetony na mapách zůstanou.`, pole: [], potvrdit: 'Smazat sadu', nebezpecne: true });
      if (!v) return;
      setStul((x) => (x ? { ...x, sadyNepratel: (x.sadyNepratel ?? []).filter((q) => q.id !== s.id) } : x));
      try {
        await api.smazatSadu(id, s.id);
      } catch (e) {
        chyba('Sadu se nepodařilo smazat', e);
      }
      pollRef.current?.obnovit();
    },
    [id, formular, setStul, chyba],
  );

  /* ------------------------------------------------------------------ odpočty a hráči u žetonu */
  const odpocty = useMemo(() => sloucitStav(stul?.stav).odpocty, [stul?.stav]);

  const pridatOdpocet = useCallback(
    (t: Token, nazev: string, kola: number, stavKlic: string | null) => {
      const o = novyOdpocet(nazev, kola, { tokenId: t.id, stav: stavKlic, verejny: true });
      const stav = sloucitStav(stulRef.current?.stav);
      const nove = [...stav.odpocty, o];
      setStul((s) => (s ? { ...s, stav: { ...s.stav, odpocty: nove } } : s));
      api
        .zmenitStav(id, { odpocty: nove })
        .then(() => pollRef.current?.obnovit())
        .catch((e) => chyba('Odpočet se nepodařilo uložit', e));
      if (stavKlic) {
        const m = mapaRef.current;
        const tokeny = m ? pridatStavNaZeton(m.tokeny, t.id, stavKlic) : null;
        if (tokeny) zmenit('tokeny', tokeny, { historie: true });
      }
      toast(`Odpočet přidán: ${o.nazev} (${o.zbyva})`);
    },
    [id, setStul, chyba, toast, zmenit],
  );

  const smazatOdpocet = useCallback(
    (oid: string) => {
      const stav = sloucitStav(stulRef.current?.stav);
      const nove = stav.odpocty.filter((x) => x.id !== oid);
      setStul((s) => (s ? { ...s, stav: { ...s.stav, odpocty: nove } } : s));
      api
        .zmenitStav(id, { odpocty: nove })
        .then(() => pollRef.current?.obnovit())
        .catch((e) => chyba('Odpočet se nepodařilo smazat', e));
    },
    [id, setStul, chyba],
  );

  const prepnoutStavVybranych = useCallback((klic: string, zapnout: boolean) => upravitVybrane((t) => prepnoutStav(t, klic, zapnout)), [upravitVybrane]);

  /* ------------------------------------------------------------------ klávesnice */

  const klavesy = (e: KeyboardEvent) => {
    if (dialogRef.current || rychleStavyRef.current || e.defaultPrevented) return;
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
    const ctrl = e.ctrlKey || e.metaKey;
    if (e.key === '?') {
      e.preventDefault();
      setDialog({ typ: 'napoveda' });
      return;
    }
    if (ctrl) {
      if (e.code === 'KeyZ' && !e.shiftKey) {
        e.preventDefault();
        zpet();
      } else if (e.code === 'KeyD') {
        e.preventDefault();
        duplikovatVybrane();
      } else if (e.code === 'KeyA' && mapaRef.current) {
        e.preventDefault();
        setVybrane(mapaRef.current.tokeny.map((x) => x.id));
        setZalozka('zeton');
      }
      return;
    }
    if (e.altKey) return;
    const vyber = vybraneRef.current.length > 0;
    const krok = e.shiftKey ? 5 : 1;
    // + a − podle znaku (české rozložení má + na řadě číslic)
    if (e.key === '+' || e.key === '-') {
      platnoApi.current?.zoom(e.key === '+' ? 1.25 : 1 / 1.25);
      e.preventDefault();
      return;
    }
    switch (e.code) {
      case 'KeyV':
        setNastroj('vyber');
        break;
      case 'KeyQ':
        setNastroj('posun');
        break;
      case 'KeyR':
        setNastroj(e.shiftKey ? 'zakrytObdelnik' : 'odkrytObdelnik');
        break;
      case 'KeyB':
        setNastroj(e.shiftKey ? 'zakrytStetec' : 'odkrytStetec');
        break;
      case 'KeyP':
        setNastroj(e.shiftKey ? 'zakrytMnohouhelnik' : 'odkrytMnohouhelnik');
        break;
      case 'KeyG':
        setNastroj('kalibrace');
        break;
      case 'KeyW':
        setNastroj('zdi');
        break;
      case 'KeyD':
        setNastroj('dvere');
        break;
      case 'KeyO':
        setNastroj('okno');
        break;
      case 'KeyN':
        setNahledHracu((v) => !v);
        break;
      case 'KeyA':
        setNastroj('dosah');
        break;
      case 'KeyM':
        setNastroj('pravitko');
        break;
      case 'KeyC':
        setNastroj('trasa');
        break;
      case 'KeyE':
        setNastroj('efekt');
        break;
      case 'KeyZ':
        setNastroj('zona');
        break;
      case 'KeyS':
        if (vyber) setRychleStavy(true);
        break;
      case 'BracketRight':
        posunoutTah(1);
        break;
      case 'BracketLeft':
        posunoutTah(-1);
        break;
      case 'KeyF':
      case 'Digit0':
      case 'Numpad0':
        platnoApi.current?.prizpusobit();
        break;
      case 'KeyT':
        ukazatNaTv();
        break;
      case 'KeyH':
        if (vyber) {
          const vsechny = mapaRef.current?.tokeny.filter((x) => vybraneRef.current.includes(x.id)).every((x) => x.skryty);
          upravitVybrane((x) => ({ ...x, skryty: !vsechny }));
        }
        break;
      case 'KeyK':
        if (vyber) {
          const vsechny = mapaRef.current?.tokeny.filter((x) => vybraneRef.current.includes(x.id)).every((x) => x.mrtvy);
          upravitVybrane((x) => ({ ...x, mrtvy: !vsechny }));
        }
        break;
      case 'Delete':
      case 'Backspace':
        if (nastrojRef.current === 'dosah' && vybranaSablonaRef.current) smazatSablonu(vybranaSablonaRef.current);
        else if ((nastrojRef.current === 'efekt' || (!vyber && zalozka === 'efekty')) && vybranyEfektRef.current) smazatVybranyEfekt();
        else if ((nastrojRef.current === 'zona' || (!vyber && zalozka === 'efekty')) && vybranaZonaRef.current) smazatVybranouZonu();
        else if (nastrojRef.current === 'trasa' && vybranyBodTrasyRef.current != null) smazatBodTrasy();
        else if (vybranaStenaRef.current) smazatStenu();
        else if (vyber) smazatVybrane();
        break;
      case 'Escape':
        setNastroj('vyber');
        setVybrane([]);
        setVybranaStena(null);
        setVybranaSablona(null);
        setVybranyBodTrasy(null);
        setVybranyEfekt(null);
        setVybranaZona(null);
        break;
      case 'ArrowLeft':
      case 'ArrowRight':
      case 'ArrowUp':
      case 'ArrowDown':
        if (!vyber) {
          // bez výběru šipky posouvají pohled (Shift = rychleji)
          const o = e.shiftKey ? 320 : 90;
          platnoApi.current?.posunout(e.code === 'ArrowLeft' ? -o : e.code === 'ArrowRight' ? o : 0, e.code === 'ArrowUp' ? -o : e.code === 'ArrowDown' ? o : 0);
          break;
        }
        posunoutVybrane(e.code === 'ArrowLeft' ? -krok : e.code === 'ArrowRight' ? krok : 0, e.code === 'ArrowUp' ? -krok : e.code === 'ArrowDown' ? krok : 0);
        break;
      case 'Equal':
      case 'NumpadAdd':
        platnoApi.current?.zoom(1.25);
        break;
      case 'Minus':
      case 'NumpadSubtract':
        platnoApi.current?.zoom(1 / 1.25);
        break;
      default:
        return;
    }
    e.preventDefault();
  };
  const klavesyRef = useRef(klavesy);
  const rychleStavyRef = useRef(rychleStavy);
  rychleStavyRef.current = rychleStavy;
  klavesyRef.current = klavesy;
  useEffect(() => {
    const k = (e: KeyboardEvent) => klavesyRef.current(e);
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);

  /* ------------------------------------------------------------------ vykreslení */
  const vybraneTokeny = useMemo(() => (mapa ? mapa.tokeny.filter((t) => vybrane.includes(t.id)) : []), [mapa, vybrane]);
  const onVyber = useCallback(
    (ids: string[]) => {
      setVybrane(ids);
      if (ids.length) {
        setZalozka('zeton');
        setVybranaStena(null);
      }
    },
    [setVybrane, setVybranaStena],
  );
  const onVybratStenu = useCallback(
    (sid: string | null) => {
      setVybranaStena(sid);
      if (sid) {
        setVybrane([]);
        setZalozka('vyhled');
      }
    },
    [setVybranaStena, setVybrane],
  );
  const vybranaStenaObj = mapa && vybranaStena ? mapa.steny.find((x) => x.id === vybranaStena) ?? null : null;
  const vybranaSablonaObj = mapa && vybranaSablona ? mapa.doplnky.sablony.find((x) => x.id === vybranaSablona) ?? null : null;
  const zasazene = useMemo(() => (mapa && vybranaSablonaObj ? zasazeneTokeny(vybranaSablonaObj, mapa.tokeny, mapa.mrizka, { steny: mapa.steny, sirka: mapa.podklad.sirka, vyska: mapa.podklad.vyska }) : []), [mapa, vybranaSablonaObj]);
  const vybranyEfektObj = mapa && vybranyEfekt ? (mapa.doplnky.efekty ?? []).find((x) => x.id === vybranyEfekt) ?? null : null;
  const vybranaZonaObj = mapa && vybranaZona ? (mapa.doplnky.zony ?? []).find((x) => x.id === vybranaZona) ?? null : null;
  const hodina = stul ? sloucitStav(stul.stav).cas.hodina : null;

  if (faze === 'pin') return chcePrihlaseni() ? <PrihlaseniVyzva onOk={() => setPokus((p) => p + 1)} /> : <PinObrazovka onHotovo={() => setPokus((p) => p + 1)} />;
  if (faze === 'nacitani' || !stul) {
    if (faze === 'nenalezeno') return <Stred titulek="Dobrodružství nenalezeno" text="Odkaz je neplatný, nebo bylo dobrodružství smazáno." odkaz />;
    if (faze === 'chyba') return <Stred titulek="Nepodařilo se načíst" text="Zkontroluj připojení a zkus to znovu." akce={() => setPokus((p) => p + 1)} odkaz />;
    return (
      <div className="me-stred-obrazovka">
        <div className="me-spinner" />
      </div>
    );
  }

  const tvStav = naTv ? 'Tato mapa je na TV' : stul.stav.rezim === 'mapa' ? 'Na TV je jiná mapa' : 'Na TV je scéna';

  return (
    <div className="me">
      <HorniLista
        id={id}
        nazev={stul.nazev}
        aktivni="mapy"
        mapa={mapaId}
        vpravo={
          <>
            {!online && <span className="me-offline" title="Spojení se serverem se ztratilo">offline</span>}
            <button type="button" className="me-tl male" onClick={() => setDialog({ typ: 'napoveda' })} title="Klávesové zkratky (?)" aria-label="Klávesové zkratky">
              <span aria-hidden>⌨</span> <span className="me-zkr-text">Zkratky</span>
            </button>
          </>
        }
      />
      <div className="me-lista" role="group" aria-label="Nástrojová lišta editoru">
        <div className="me-titul">
          <div className="me-titul-text">
            <small>Mapa</small>
            {mapa ? (
              <button type="button" className="me-nazev-mapy" onClick={() => prejmenovatMapu(mapa)} title="Přejmenovat mapu" aria-label={`Přejmenovat mapu ${mapa.nazev}`}>
                {mapa.nazev} <Ikona jmeno="tuzka" velikost={11} />
              </button>
            ) : (
              <span className="me-nazev-mapy">žádná není vybraná</span>
            )}
          </div>
        </div>

        <div className="me-skupina me-nastroje-lista" role="toolbar" aria-label="Nástroje">
          {NASTROJE.map((x, i) => (
            <span key={x.n} className="me-obal-tl">
              {(i === 2 || i === 5 || i === 7 || i === 8 || i === 12 || i === 14) && <span className="me-oddelovac" />}
              <button
                type="button"
                className={`me-ikona-tl ${nastroj === x.n ? 'aktivni' : ''} ${x.n.startsWith('zakryt') ? 'zakryt' : ''} ${JE_ZED[x.n] ? 'zed' : ''}`}
                onClick={() => setNastroj(x.n)}
                title={`${x.text} (${x.klavesa})`}
                aria-label={`${x.text} (${x.klavesa})`}
                aria-pressed={nastroj === x.n}
                disabled={!mapa}
              >
                <Ikona jmeno={x.ikona} />
              </button>
            </span>
          ))}
          <span className="me-oddelovac" />
          <button type="button" className="me-ikona-tl" onClick={zpet} disabled={!mapa || (!lzeZpet && !mapa.mlha.tahy.length)} title="Zpět (Ctrl + Z)" aria-label="Zpět (Ctrl + Z)">
            <Ikona jmeno="zpet" />
          </button>
          <button type="button" className="me-ikona-tl" onClick={() => platnoApi.current?.prizpusobit()} disabled={!mapa} title="Přizpůsobit mapu oknu (F nebo 0)" aria-label="Přizpůsobit mapu oknu (F)">
            <Ikona jmeno="prizpusobit" />
          </button>
          <button type="button" className={`me-ikona-tl ${nahledHracu ? 'aktivni nahled' : ''}`} onClick={() => setNahledHracu((v) => !v)} disabled={!mapa} title="Náhled hráčů – přesně to, co vidí televize (N)" aria-label="Náhled hráčů (N)" aria-pressed={nahledHracu}>
            <Ikona jmeno="oko" />
          </button>
        </div>

        {iniciativa.zapnuta && iniciativa.polozky.length > 0 && (
          <div className="me-skupina me-iniciativa" aria-label="Iniciativa">
            <button type="button" className="me-ikona-tl" onClick={() => posunoutTah(-1)} title="Předchozí tah ([)" aria-label="Předchozí tah ([)">
              <Ikona jmeno="predchozi" />
            </button>
            <span className="me-iniciativa-text" title={serazenaIniciativa(iniciativa).map((x) => `${x.hodnota} ${x.nazev}`).join('\n')}>
              <small>Kolo {iniciativa.kolo}</small>
              <b>{naTahuPolozka?.nazev ?? '—'}</b>
            </span>
            <button type="button" className="me-tl male zlate" onClick={() => posunoutTah(1)} title="Další tah (])" aria-label="Další tah (])">
              <span className="me-tl-text">Další tah</span> <Ikona jmeno="dalsi" velikost={14} />
            </button>
            <a className="me-tl male zlate" href={`/boj/${id}`} title="Velká mapa boje – pro notebook a iPad: pohyb, cíle, zásahy a kouzla na jednom místě">⚔ <span className="me-tl-text">Velká mapa boje</span></a>
            <button type="button" className="me-tl male me-ukoncit-boj" onClick={() => setUkoncovaniBoje(true)} title="Ukončit souboj: vymazat iniciativu, odklidit poražené, odpočet kol a bojové stavy" aria-label="Ukončit souboj">
              ⚑ <span className="me-tl-text">Ukončit</span>
            </button>
          </div>
        )}
        {ukoncovaniBoje && mapa && (
          <UkoncitBoj
            id={id}
            iniciativa={iniciativa}
            odpocty={stul.stav.odpocty ?? []}
            mapaId={mapa.id}
            onZavrit={() => setUkoncovaniBoje(false)}
            onHotovo={(z) => {
              setUkoncovaniBoje(false);
              setStul((s) => (s ? { ...s, stav: { ...s.stav, iniciativa: z.iniciativa, odpocty: z.odpocty } } : s));
              obnovitMapuRef.current();
              toast(z.souhrn);
            }}
          />
        )}


        <div className="me-skupina me-tv">
          <span className={`me-tv-stav ${naTv ? 'zivy' : ''}`} title={tvStav}>
            <i />
            <span className="me-tl-text">{naTv ? 'Na TV' : stul.stav.rezim === 'mapa' ? 'TV: jiná mapa' : 'TV: scéna'}</span>
          </span>
          {naTv ? (
            <button type="button" className="me-tl" onClick={() => void zmenitStavTv({ rezim: 'scena' })} title="Přepnout televizi zpět na scénu">
              <Ikona jmeno="scena" velikost={16} /> <span className="me-tl-text">Zpět na scénu</span>
            </button>
          ) : (
            <button type="button" className="me-tl zlate" onClick={ukazatNaTv} disabled={!mapa} title="Ukázat tuto mapu na televizi (T)">
              <Ikona jmeno="tv" velikost={16} /> Ukázat na TV
            </button>
          )}
          <button type="button" className="me-tl" onClick={zameritTv} disabled={!mapa} title="Televize ukáže právě viditelnou část mapy (16 : 9) – tak zvětšíš výřez" aria-label="Zaměřit TV na viditelnou část mapy">
            <Ikona jmeno="zamerit" velikost={16} /> <span className="me-tl-text">Zaměřit TV sem</span>
          </button>
          <button type="button" className="me-tl" onClick={() => zmenit('pohled', null)} disabled={!mapa || !mapa.pohled} title="Televize ukáže celou mapu" aria-label="Televize ukáže celou mapu">
            <Ikona jmeno="prizpusobit" velikost={16} /> <span className="me-tl-text">Celá mapa</span>
          </button>
        </div>

        <div className="me-skupina me-efekty" aria-label="Efekty na TV">
          {EFEKTY.map((x) => (
            <button key={x.typ} type="button" className="me-ikona-tl efekt" onClick={() => efekt(x.typ)} title={`${x.text} na TV – jednorázový efekt`} aria-label={`${x.text} na TV`}>
              <Ikona jmeno={x.ikona} />
            </button>
          ))}
        </div>
      </div>

      <LevyPanel
        mapy={stul.mapy}
        skupinyMap={Object.fromEntries(Object.entries(infoPater).filter(([, v]) => v).map(([k, v]) => [k, v!.skupina]))}
        mapaId={mapaId}
        naTvId={stul.stav.rezim === 'mapa' ? stul.stav.mapa : null}
        zetony={stul.zetony}
        nahravam={nahravam}
        onVybratMapu={vybratMapu}
        onNahratMapu={nahratMapu}
        onMapaYoutube={mapaYoutube}
        onMapaOdkaz={mapaOdkaz}
        onMapaKnihovna={() => setDialog({ typ: 'knihovnaMap' })}
        onPrejmenovatMapu={prejmenovatMapu}
        onDuplikovatMapu={duplikovatMapu}
        onSmazatMapu={smazatMapu}
        onVlastniZeton={(k) => setDialog({ typ: 'fotkaPaleta', kategorie: k })}
        onZetonOdkaz={zetonOdkaz}
        onZetonKnihovna={() => setDialog({ typ: 'knihovnaZetonu' })}
        onRychlyZeton={rychlyZeton}
        onSmazatZeton={smazatZeton}
        onPolozit={(z) => polozitZeton(z)}
        nepratele={stul.nepratele ?? []}
        nahodneHp={nahodneHp}
        onNahodneHp={setNahodneHp}
        hraci={hraci}
        hraciNaMape={hraciNaMape}
        onPolozitHrace={(h) => polozitHrace(h as Ucastnik)}
        onPolozitNepritele={(n) => polozitNepritele(n)}
        odkazBestiar={`/bestiar/${id}`}
        odkazGenerator={`/generator/${id}`}
        sady={stul.sadyNepratel ?? []}
        onNovaSada={() => setDialog({ typ: 'sada', sada: null })}
        onUpravitSadu={(s) => setDialog({ typ: 'sada', sada: s })}
        onSmazatSadu={(s) => void smazatSadu(s)}
        onPolozitSadu={(s) => polozitSadu(s)}
      />

      <main className="me-stred">
        {mapa ? (
          <>
            <PlatnoEditoru
              mapa={mapa}
              nastroj={nastroj}
              vybrane={vybrane}
              polomerStetce={polomer}
              kalibracePolicek={kalibracePolicek}
              naTv={naTv}
              apiRef={platnoApi}
              onVyber={onVyber}
              onTokeny={onTokeny}
              diagonaly={stul ? sloucitStav(stul.stav).boj.pravidla.diagonaly : '5'}
              onDiagonaly={zmenitDiagonaly}
              infoPohybu={infoPohybu}
              onVratitPohyb={vratitPohyb}
              onTah={pridatTah}
              onKalibrace={onKalibrace}
              onDrop={onDrop}
              naTahu={naTahu}
              barvyHracu={barvyHracu}
              nahledHracu={nahledHracu}
              vybranaStena={vybranaStena}
              onVybratStenu={onVybratStenu}
              onSteny={onSteny}
              onPrepnoutDvere={prepnoutDvere}
              vybranaSablona={vybranaSablona}
              onVybratSablonu={setVybranaSablona}
              novaSablona={novaSablona}
              onSablony={onSablony}
              vybranyBodTrasy={vybranyBodTrasy}
              onVybratBodTrasy={setVybranyBodTrasy}
              onTrasa={onTrasa}
              hodina={hodina}
              vybranaZona={vybranaZona}
              onVybratZonu={(z) => {
                setVybranaZona(z);
                if (z) setZalozka('efekty');
              }}
              onZony={onZony}
              vybranyEfekt={vybranyEfekt}
              onVybratEfekt={(e) => {
                setVybranyEfekt(e);
                if (e) setZalozka('efekty');
              }}
              novyEfekt={novyEfekt}
              onEfekty={onEfekty}
              onZameritTv={zameritTv}
              onCelaMapaTv={() => zmenit('pohled', null)}
            />
            <PrvniKroky
              mapaId={mapa.id}
              kalibrovana={!(mapa.mrizka.velikost === vychoziMrizka.velikost && mapa.mrizka.posunX === 0 && mapa.mrizka.posunY === 0)}
              pocetZetonu={mapa.tokeny.length}
              mlhaPouzita={mapa.mlha.zapnuta || mapa.mlha.tahy.length > 0 || mapa.dynamika.zapnuta}
              svet={Boolean(mapa.doplnky.svet)}
              sPatry={Boolean(patroMapy && patra.length > 0)}
              onKalibrovat={() => setNastroj('kalibrace')}
              onZetony={() => document.querySelector('.me-sekce-zetony')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })}
              onMlha={() => setZalozka('mlha')}
            />
            <div className="me-tip">{TIPY[nastroj]}</div>
            {patroMapy && patra.length > 0 && (
              <PrepinacPater
                skupina={patroMapy.skupina}
                patra={patra}
                aktivni={mapa.id}
                naTvId={stul.stav.rezim === 'mapa' ? stul.stav.mapa : null}
                onVybrat={vybratMapu}
                onNaTv={ukazatNaTv}
                onNastavit={() => setZalozka('efekty')}
              />
            )}
            {vybraneTokeny.length > 1 && (
              <HromadneAkce
                tokeny={vybraneTokeny}
                onZasah={hromadnyZasah}
                onStavy={() => setRychleStavy(true)}
                onSkryt={() => {
                  const vsechny = vybraneTokeny.every((x) => x.skryty);
                  upravitVybrane((x) => ({ ...x, skryty: !vsechny }));
                }}
                onMrtvi={() => {
                  const vsechny = vybraneTokeny.every((x) => x.mrtvy);
                  upravitVybrane((x) => ({ ...x, mrtvy: !vsechny }));
                }}
                onDoIniciativy={() => void doIniciativy()}
                mimoIniciativu={vybraneTokeny.filter((t) => !vIniciative.has(t.id)).length}
                onPatro={jinaPatra.length ? () => void presunoutDoPatra() : undefined}
                onSmazat={() => void smazatVybraneDotaz()}
                onZrusit={() => setVybrane([])}
              />
            )}
            {nabidkaIniciativy && (
              <div className="me-nabidka" key={nabidkaIniciativy.n} role="status">
                <Ikona jmeno="skupina" velikost={16} />
                <span>{nabidkaIniciativy.text}</span>
                <button
                  type="button"
                  className="me-tl male zlate"
                  disabled={nabidkaIniciativy.ids.every((x) => vIniciative.has(x) || !mapa.tokeny.some((t) => t.id === x))}
                  onClick={() => {
                    void pridatDoIniciativy(nabidkaIniciativy.ids);
                    setNabidkaIniciativy(null);
                  }}
                >
                  <Ikona jmeno="kostka" velikost={14} /> Přidat do iniciativy
                </button>
                <button type="button" className="me-ikona-tl" onClick={() => setNabidkaIniciativy(null)} title="Zavřít">
                  <Ikona jmeno="zavrit" velikost={14} />
                </button>
              </div>
            )}
            {hody.length > 0 && (
              <DenikHodu hody={hody} otevreny={hodyOtevrene} onOtevrit={setHodyOtevrene} onUkazat={ukazatHod} onVymazat={() => setHody([])} />
            )}
          </>
        ) : mapaFaze === 'nacitani' && mapaId != null ? (
          <div className="me-prazdna-plocha">
            <div className="me-spinner" />
          </div>
        ) : (
          <div className="me-prazdna-plocha">
            <div className="me-uvitani siroke">
              <Ikona jmeno="mapa" velikost={40} />
              <h2>{stul.mapy.length ? 'Vyber mapu vlevo' : 'Zatím tu není žádná mapa'}</h2>
              <p>
                {stul.mapy.length
                  ? 'Klikni na mapu v seznamu vlevo, nebo přidej další některou z cest níže.'
                  : 'Mapa je podklad bojiště. Na ni pak položíš žetony, odkryješ mlhu války a ukážeš ji hráčům na TV. Začni jednou z těchto cest.'}
              </p>
              <div className="me-cesty">
                <label className="me-cesta hlavni" title="Nahrát obrázek bojové mapy z počítače">
                  <Ikona jmeno="nahrat" velikost={22} />
                  <b>Nahrát mapu</b>
                  <span>Obrázek z počítače (PNG, JPG, WebP). Mřížku pak zkalibruješ jedním tažením.</span>
                  <input
                    type="file"
                    accept="image/*"
                    hidden
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (f) void nahratMapu(f);
                    }}
                  />
                </label>
                <a className="me-cesta" href={`/knihovna/${id}`} title="Otevřít knihovnu map, žetonů a hudby">
                  <Ikona jmeno="kniha" velikost={22} />
                  <b>Z knihovny</b>
                  <span>Volně dostupné bojové mapy, žetony a hudba. Jedním klikem je přidáš.</span>
                </a>
                <a className="me-cesta" href={`/generator/${id}`} title="Vygenerovat náhodný dungeon">
                  <Ikona jmeno="mapa" velikost={22} />
                  <b>Generátor</b>
                  <span>Náhodný dungeon se zdmi, dveřmi a nepřáteli, hotový jedním kliknutím.</span>
                </a>
                <button type="button" className="me-cesta" onClick={mapaYoutube} title="Animovaná mapa: smyčka videa z YouTube jako podklad">
                  <Ikona jmeno="youtube" velikost={22} />
                  <b>Animovaná z YouTube</b>
                  <span>Vlož odkaz na video se smyčkou (deště, svíčky, oheň) a mapa ožije.</span>
                </button>
              </div>
              <p className="me-uvitani-pozn">Máš odkaz na obrázek? Použij tlačítko s řetězem v seznamu map vlevo.</p>
            </div>
          </div>
        )}
      </main>

      {mapa ? (
        <Inspektor
          zalozka={zalozka}
          onZalozka={setZalozka}
          mapa={mapa}
          vybrane={vybraneTokeny}
          zetony={stul.zetony}
          nastroj={nastroj}
          onNastroj={setNastroj}
          polomer={polomer}
          onPolomer={setPolomer}
          kalibracePolicek={kalibracePolicek}
          onKalibracePolicek={setKalibracePolicek}
          onUpravit={upravitVybrane}
          onVlastniFotka={() => vybraneTokeny.length && setDialog({ typ: 'fotkaTokenu', ids: vybraneTokeny.map((t) => t.id) })}
          onSmazatVybrane={smazatVybrane}
          onDuplikovat={duplikovatVybrane}
          onMrizka={zmenitMrizku}
          onMlhaZapnuta={(v) => mapa && zmenit('mlha', { ...mapa.mlha, zapnuta: v }, { historie: true })}
          onOdkrytVse={odkrytVse}
          onZakrytVse={zakrytVse}
          onZpet={zpet}
          lzeZpet={lzeZpet || mapa.mlha.tahy.length > 0}
          nepratele={stul.nepratele ?? []}
          onHod={hod}
          onDoIniciativy={() => void doIniciativy()}
          vIniciative={vIniciative}
          vybranaStena={vybranaStenaObj}
          onDynamika={zmenitDynamiku}
          onUpravitStenu={upravitStenu}
          onSmazatStenu={smazatStenu}
          onSmazatVsechnySteny={() => void smazatVsechnySteny()}
          nahledHracu={nahledHracu}
          onNahledHracu={setNahledHracu}
          hraci={hraci}
          onNactiHrace={nacistHrace}
          odpocty={odpocty}
          onPridatOdpocet={pridatOdpocet}
          onSmazatOdpocet={smazatOdpocet}
          novaSablona={novaSablona}
          onNovaSablona={setNovaSablona}
          vybranaSablona={vybranaSablonaObj}
          onVybratSablonu={setVybranaSablona}
          onUpravitSablonu={upravitSablonu}
          onSmazatSablonu={smazatSablonu}
          onSmazatVsechnySablony={smazatVsechnySablony}
          zasazene={zasazene}
          onHromadneZraneni={hromadneZraneni}
          onHromadnyStav={hromadnyStav}
          onSvet={prepnoutSvet}
          onDoplnky={zmenitDoplnky}
          vybranyBodTrasy={vybranyBodTrasy}
          onVybratBodTrasy={setVybranyBodTrasy}
          onTrasa={onTrasa}
          onUkazatBod={(x, y) => platnoApi.current?.naStred(x, y)}
          hodina={hodina}
          novyEfekt={novyEfekt}
          onNovyEfekt={setNovyEfekt}
          vybranyEfekt={vybranyEfektObj}
          onVybratEfekt={setVybranyEfekt}
          vybranaZona={vybranaZonaObj}
          onVybratZonu={setVybranaZona}
          skupinyPater={skupinyPater}
          onPresunoutDoPatra={jinaPatra.length ? () => void presunoutDoPatra() : undefined}
        />
      ) : (
        <aside className="me-pravy prazdny" />
      )}

      {dialog?.typ === 'formular' && <FormularDialog zadani={dialog.zadani} onHotovo={dialog.hotovo} />}
      {dialog?.typ === 'knihovnaMap' && <KnihovnaDialog titulek="Knihovna map" druhy={['mapa', 'animovana']} onPridat={(p) => mapaZKnihovny(p)} onZavrit={() => setDialog(null)} />}
      {dialog?.typ === 'knihovnaZetonu' && <KnihovnaDialog titulek="Knihovna žetonů" druhy={['zeton']} sKategorii onPridat={zetonZKnihovny} onZavrit={() => setDialog(null)} />}
      {dialog?.typ === 'fotkaPaleta' && (
        <TvurceZetonuOkno
          id={id}
          nazev=""
          kategorie={dialog.kategorie}
          vyberKategorie
          upravitNazev
          nadpis="Žeton z vlastní fotky"
          napoveda="Nahraj fotku z disku (nebo z galerie telefonu), posuň ji a přibliž do kruhu. Pro předměty jako truhla nebo vůz zvol „Čtverec / původní tvar“. Hotový žeton se uloží do palety."
          dobrodruzstvi={obrazkyZDobrodruzstvi(stul)}
          potvrdit="Přidat do palety"
          onChyba={chyba}
          onZavrit={() => setDialog(null)}
          onHotovo={(_url, _puvodni, z) => {
            zetonPridanDoPalety(z);
            toast(`Žeton „${z.nazev}“ přidán do palety`);
          }}
        />
      )}
      {dialog?.typ === 'fotkaTokenu' &&
        (() => {
          const ks = vybraneTokeny.filter((t) => dialog.ids.includes(t.id));
          return ks.length ? (
            <FotkaZetonu id={id} stul={stul} vybrane={ks} vsechnyZetony={mapa?.tokeny ?? []} onChyba={chyba} onZeton={zetonPridanDoPalety} onPouzit={pouzitFotku} onNepritel={nepritelSNovymObrazkem} onZavrit={() => setDialog(null)} />
          ) : null;
        })()}
      {dialog?.typ === 'napoveda' && <NapovedaDialog onZavrit={() => setDialog(null)} />}
      {dialog?.typ === 'sada' && <SadaDialog sada={dialog.sada} nepratele={stul.nepratele ?? []} onUlozit={ulozitSadu} onZavrit={() => setDialog(null)} />}
      {rychleStavy && vybraneTokeny.length > 0 && <RychlyVyberStavu tokeny={vybraneTokeny} onPrepnout={prepnoutStavVybranych} onZavrit={() => setRychleStavy(false)} />}

      <div className="me-toasty" aria-live="polite">
        {toasty.map((t) => (
          <div key={t.id} className={`me-toast ${t.typ}`}>
            {t.text}
          </div>
        ))}
      </div>
    </div>
  );
}

function DenikHodu({ hody, otevreny, onOtevrit, onUkazat, onVymazat }: { hody: ZaznamHodu[]; otevreny: boolean; onOtevrit: (v: boolean) => void; onUkazat: (z: ZaznamHodu) => void; onVymazat: () => void }) {
  return (
    <div className={`me-hody ${otevreny ? '' : 'sbaleny'}`}>
      <div className="me-hody-hlava">
        <button type="button" onClick={() => onOtevrit(!otevreny)} title={otevreny ? 'Sbalit' : 'Rozbalit'}>
          <Ikona jmeno="kostka" velikost={14} /> Hody PJ <small>({hody.length})</small>
        </button>
        {otevreny && (
          <button type="button" className="me-hody-vymazat" onClick={onVymazat} title="Vymazat hody">
            <Ikona jmeno="kos" velikost={13} />
          </button>
        )}
      </div>
      {otevreny && (
        <ul>
          {hody.map((z, i) => {
            const zraneni = z.zraneni.reduce((a, x) => a + x.soucet, 0);
            return (
              <li key={z.id} className={i === 0 ? 'novy' : ''}>
                <div className="me-hod-hlava">
                  <b>{z.kdo}</b> · {z.akce}
                </div>
                <div className="me-hod-vysledek">
                  {z.utok && (
                    <span className={`me-hod-utok ${z.utok.kostka === 20 ? 'krit' : z.utok.kostka === 1 ? 'fail' : ''}`} title={`1d20 (${z.utok.kostka}) ${textModifikatoru(z.utok.bonus)}`}>
                      <strong>{z.utok.soucet}</strong>
                      <small>
                        k zásahu ({z.utok.kostka}
                        {textModifikatoru(z.utok.bonus)}){z.utok.kostka === 20 ? ' · KRITICKÝ' : z.utok.kostka === 1 ? ' · minul' : ''}
                      </small>
                    </span>
                  )}
                  {z.zraneni.length > 0 && (
                    <span className="me-hod-zraneni" title={z.zraneni.map((x) => `${x.vzorec}: [${x.vysledky.join(', ')}]${x.modifikator ? ` ${textModifikatoru(x.modifikator)}` : ''} = ${x.soucet}`).join('\n')}>
                      <strong>{zraneni}</strong>
                      <small>{z.zraneni.map((x) => `${x.soucet}${x.typ ? ` ${x.typ.toLowerCase()}` : ''}`).join(' + ')}</small>
                    </span>
                  )}
                </div>
                <button type="button" className="me-tl male" disabled={z.odeslano} onClick={() => onUkazat(z)} title="Ukázat hod hráčům na TV">
                  {z.odeslano ? 'Ukázáno' : 'Ukázat hráčům'}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function Stred({ titulek, text, akce, odkaz }: { titulek: string; text: string; akce?: () => void; odkaz?: boolean }) {
  return (
    <div className="me-stred-obrazovka">
      <div className="me-karta">
        <h1>{titulek}</h1>
        <p>{text}</p>
        <div className="me-uvitani-tl">
          {akce && (
            <button type="button" className="me-tl zlate" onClick={akce}>
              Zkusit znovu
            </button>
          )}
          {odkaz && (
            <a className="me-tl" href="/">
              Na úvod
            </a>
          )}
        </div>
      </div>
    </div>
  );
}

function PinObrazovka({ onHotovo }: { onHotovo: () => void }) {
  const [pin, setPin] = useState('');
  return (
    <div className="me-stred-obrazovka">
      <form
        className="me-karta"
        onSubmit={(e) => {
          e.preventDefault();
          ulozitPin(pin.trim());
          onHotovo();
        }}
      >
        <h1>Je potřeba PIN</h1>
        <p>Úpravy jsou chráněné PINem. Zadej ho jednou, prohlížeč si ho zapamatuje.</p>
        <input className="me-vstup velky" type="password" inputMode="numeric" autoFocus value={pin} onChange={(e) => setPin(e.target.value)} placeholder="PIN" />
        <div className="me-uvitani-tl">
          <button type="submit" className="me-tl zlate" disabled={!pin.trim()}>
            Pokračovat
          </button>
        </div>
      </form>
    </div>
  );
}
