import { useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import type { EfektNaMape, Mapa, MlhaTah, PravidlaBoje, SablonaDosahu, Stena, Token, TrasaMapy, ZonaZvuku } from '../types';
import type { Kamera, Obdelnik } from './kamera';
import { MAX_ZOOM, MIN_ZOOM, easeOut, naMapu, napomer, prizpusobit, viditelnyObdelnik, zoomKolem } from './kamera';
import { DetektorKolecka, dotykoveZarizeni, nacistPredvolby, ulozitPredvolby } from './navigace';
import type { PredvolbyNavigace, RezimKolecka, RezimSipek } from './navigace';
import Minimapa from './Minimapa';
import type { StavMinimapy } from './Minimapa';
import { prichytit, vzdalenostPolicek } from './tokeny';
import { noveId } from './soubory';
import { VykreslovacMapy, zaoblenyObdelnik } from './vykreslovac';
import { VideoPozadi } from './videoPozadi';
import { Ikona } from './Ikony';
import { BARVA_TRASY, TEMPA, bodVSablone, pxNaStopy, textCesty, textDni, textMil, uchytKonce, vzdalenostMil, zasazeneTokeny } from './doplnky';
import type { TvarSablony } from './doplnky';
import { BARVA_ZONY, aktivniZony } from './efekty';
import { bodVPolygonu } from './vyhled';
import { kreslitTazeni, odebratZastavku, posledniPohybZetonu, posunoutTazeni, pridatZastavku, trasaTazeni, ukoncitVysilani, vysilatTazeni, zacitTazeni } from './tazeni';
import type { Bod, InfoPohybu, Tazeni, VykresTazeni } from './tazeni';
import { NAZVY_MERENI, ZPUSOBY_MERENI, VYCHOZI_RYCHLOST, delkaTrasy, metryText, poleText } from '../boj/vzdalenost';
import { stulZAdresy } from '../hdmi/kanal';

export type Nastroj =
  | 'vyber'
  | 'posun'
  | 'odkrytObdelnik'
  | 'zakrytObdelnik'
  | 'odkrytStetec'
  | 'zakrytStetec'
  | 'odkrytMnohouhelnik'
  | 'zakrytMnohouhelnik'
  | 'kalibrace'
  | 'zdi'
  | 'dvere'
  | 'okno'
  | 'dosah'
  | 'trasa'
  | 'pravitko'
  | 'efekt'
  | 'zona';

export const JE_MLHA: Record<Nastroj, boolean> = {
  vyber: false,
  posun: false,
  odkrytObdelnik: true,
  zakrytObdelnik: true,
  odkrytStetec: true,
  zakrytStetec: true,
  odkrytMnohouhelnik: true,
  zakrytMnohouhelnik: true,
  kalibrace: false,
  zdi: false,
  dvere: false,
  okno: false,
  dosah: false,
  trasa: false,
  pravitko: false,
  efekt: false,
  zona: false,
};

/** Nástroje kreslení zdí / dveří / oken. */
export const JE_ZED: Record<Nastroj, boolean> = {
  vyber: false,
  posun: false,
  odkrytObdelnik: false,
  zakrytObdelnik: false,
  odkrytStetec: false,
  zakrytStetec: false,
  odkrytMnohouhelnik: false,
  zakrytMnohouhelnik: false,
  kalibrace: false,
  zdi: true,
  dvere: true,
  okno: true,
  dosah: false,
  trasa: false,
  pravitko: false,
  efekt: false,
  zona: false,
};

/** Co se vytvoří kliknutím nástrojem Dosah. pevna = velikost z předvolby (tažení mění jen směr). */
export interface NovaSablona {
  tvar: TvarSablony;
  velikost: number;
  sirka?: number;
  barva: string;
  nazev: string;
  verejna: boolean;
  pevna: boolean;
}

const TYP_STENY: Partial<Record<Nastroj, Stena['typ']>> = { zdi: 'zed', dvere: 'dvere', okno: 'okno' };
const BARVA_STENY: Record<Stena['typ'], string> = { zed: '#e2b75e', dvere: '#fb923c', okno: '#7dd3fc' };

export interface PlatnoApi {
  prizpusobit(): void;
  /** viditelná část mapy v pixelech podkladu */
  viditelny(): Obdelnik | null;
  /** střed obrazovky v souřadnicích mapy */
  stred(): [number, number];
  zoom(faktor: number): void;
  /** přesune kameru tak, aby byl bod uprostřed */
  naStred(x: number, y: number): void;
  /** posune pohled o dx, dy pixelů obrazovky (kladné = doprava / dolů); plynule = krátká animace */
  posunout(dx: number, dy: number, plynule?: boolean): void;
}

export const MIME_ZETON = 'application/x-dnd-zeton';

/** Dokončený přesun žetonu s měřením (trasa od startu přes zastávky do cíle). */
export interface PresunZetonu {
  tokenId: string;
  trasa: Bod[];
  policek: number;
  vykres: VykresTazeni;
}

interface Props {
  mapa: Mapa;
  nastroj: Nastroj;
  vybrane: string[];
  /** poloměr štětce v políčkách */
  polomerStetce: number;
  /** kolik políček zabírá kalibrační rámeček (na šířku i výšku) */
  kalibracePolicek: number;
  naTv: boolean;
  apiRef: RefObject<PlatnoApi | null>;
  onVyber: (ids: string[]) => void;
  /** konec = false během tažení (náhled k průběžnému uložení), true po puštění; presun = změřená trasa taženého žetonu */
  onTokeny: (tokeny: Token[], konec: boolean, presun?: PresunZetonu) => void;
  /** způsob měření vzdáleností (Stav.boj.pravidla.diagonaly) */
  diagonaly?: PravidlaBoje['diagonaly'];
  onDiagonaly?: (d: PravidlaBoje['diagonaly']) => void;
  /** rychlost a tah žetonu pro měření při tažení */
  infoPohybu?: (t: Token) => InfoPohybu;
  /** „↩ Vrátit pohyb“ u vybraného žetonu (poslední zapamatovaný přesun) */
  onVratitPohyb?: (tokenId: string) => void;
  onTah: (tah: MlhaTah) => void;
  onKalibrace: (x1: number, y1: number, x2: number, y2: number) => void;
  onDrop: (data: string, x: number, y: number) => void;
  /** id žetonu na tahu (pulzující zvýraznění) */
  naTahu: string | null;
  /** barvy hráčů podle Token.hrac (tečka u žetonu v pohledu PJ) */
  barvyHracu?: ReadonlyMap<string, string>;
  /** vykreslit přesně to, co vidí televize */
  nahledHracu: boolean;
  vybranaStena: string | null;
  onVybratStenu: (id: string | null) => void;
  /** nové pole stěn (po dokončení úpravy) */
  onSteny: (steny: Stena[]) => void;
  onPrepnoutDvere: (id: string) => void;
  /* šablony dosahu */
  vybranaSablona?: string | null;
  onVybratSablonu?: (id: string | null) => void;
  novaSablona?: NovaSablona;
  /** nové pole šablon (po dokončení úpravy) */
  onSablony?: (sablony: SablonaDosahu[]) => void;
  /* trasa (mapa světa) */
  vybranyBodTrasy?: number | null;
  onVybratBodTrasy?: (i: number | null) => void;
  onTrasa?: (trasa: TrasaMapy | null) => void;
  /* den a noc */
  /** herní hodina (Stav.cas.hodina) – náhled tmy, když má mapa zapnuté svetloDne */
  hodina?: number | null;
  /* zvukové zóny */
  vybranaZona?: string | null;
  onVybratZonu?: (id: string | null) => void;
  /** nové pole zón (po dokončení úpravy) */
  onZony?: (zony: ZonaZvuku[]) => void;
  /* efekty na mapě */
  vybranyEfekt?: string | null;
  onVybratEfekt?: (id: string | null) => void;
  /** co položí kliknutí nástrojem Efekt */
  novyEfekt?: Omit<EfektNaMape, 'id' | 'x' | 'y'>;
  /** nové pole efektů (po dokončení úpravy) */
  onEfekty?: (efekty: EfektNaMape[]) => void;
  /* výřez televize (tlačítka v minimapě) */
  /** televize ukáže právě viditelnou část mapy */
  onZameritTv?: () => void;
  /** televize ukáže celou mapu */
  onCelaMapaTv?: () => void;
}

/** Údaje o stisku potřebné k zahájení akce (i se zpožděním u dotyku). */
interface Vstup {
  clientX: number;
  clientY: number;
  button: number;
  shiftKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  pointerId: number;
  pointerType: string;
}

const naVstup = (e: { clientX: number; clientY: number; button: number; shiftKey: boolean; ctrlKey: boolean; metaKey: boolean; altKey: boolean; pointerId: number; pointerType: string }): Vstup => ({
  clientX: e.clientX,
  clientY: e.clientY,
  button: e.button,
  shiftKey: e.shiftKey,
  ctrlKey: e.ctrlKey,
  metaKey: e.metaKey,
  altKey: e.altKey,
  pointerId: e.pointerId,
  pointerType: e.pointerType,
});

/** Dotyk se potvrdí až po posunu prstu o tolik pixelů nebo po puštění (ať druhý prst stihne začít sevření). */
const PRAH_DOTYKU = 8;
const DLOUHY_STISK_MS = 500;

type Akce =
  | { typ: 'posun'; sx: number; sy: number; kx: number; ky: number; pohnuto?: boolean; vyprazdnit?: boolean }
  | {
      typ: 'zeton';
      primarni: string;
      start: Map<string, { x: number; y: number }>;
      offX: number;
      offY: number;
      dx: number;
      dy: number;
      pohnuto: boolean;
      sx: number;
      sy: number;
      odeslano: number;
      /** měření při tažení (trasa, zastávky, prošlá políčka) */
      tazeni: Tazeni | null;
      /** dotyk: prst chvíli stojí → zastávka */
      drzeni: { x: number; y: number; t: number } | null;
      /** poslední zastávka (proti dvojitému přidání pravým tlačítkem) */
      zastavkaCas: number;
    }
  | { typ: 'ram'; x0: number; y0: number; x1: number; y1: number; pridat: boolean; puvodni: string[] }
  | { typ: 'obdelnik'; x0: number; y0: number; x1: number; y1: number; ucel: 'odkryt' | 'zakryt' | 'kalibrace' }
  | { typ: 'stetec'; body: number[]; ucel: 'odkryt' | 'zakryt' }
  | { typ: 'bodSteny'; ids: { id: string; i: 0 | 1 }[]; x0: number; y0: number; sx: number; sy: number; pohnuto: boolean }
  | { typ: 'sablona'; jak: 'nova' | 'posun' | 'konec'; id: string; offX: number; offY: number; sx: number; sy: number; pohnuto: boolean }
  | { typ: 'bodTrasy'; i: number; sx: number; sy: number; pohnuto: boolean }
  | { typ: 'bodZony'; id: string; i: number; sx: number; sy: number; pohnuto: boolean }
  | { typ: 'efekt'; id: string; offX: number; offY: number; sx: number; sy: number; pohnuto: boolean }
  | { typ: 'pravitko'; sx: number; sy: number; novy: boolean };

const zaokr = (v: number) => Math.round(v * 10) / 10;

export default function PlatnoEditoru(props: Props) {
  const propsRef = useRef(props);
  propsRef.current = props;
  const obalRef = useRef<HTMLDivElement>(null);
  const platnoRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLDivElement>(null);
  const vykreslovac = useRef<VykreslovacMapy | null>(null);
  const vykreslovacTv = useRef<VykreslovacMapy | null>(null);
  const video = useRef<VideoPozadi | null>(null);
  const raf = useRef(0);
  const [zoomText, setZoomText] = useState('100 %');
  const [predvolby, setPredvolbyState] = useState<PredvolbyNavigace>(nacistPredvolby);
  const predvolbyRef = useRef(predvolby);
  predvolbyRef.current = predvolby;
  const setPredvolby = (zmena: Partial<PredvolbyNavigace>) => {
    const n = { ...predvolbyRef.current, ...zmena };
    predvolbyRef.current = n;
    setPredvolbyState(n);
    ulozitPredvolby(n);
  };
  const [nastaveni, setNastaveni] = useState(false);
  const navigaceRef = useRef<HTMLDivElement>(null);
  // nastavení ovládání se zavře kliknutím mimo něj nebo klávesou Esc
  useEffect(() => {
    if (!nastaveni) return;
    const mimo = (e: PointerEvent) => {
      if (!navigaceRef.current?.contains(e.target as Node)) setNastaveni(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setNastaveni(false);
    };
    window.addEventListener('pointerdown', mimo, true);
    window.addEventListener('keydown', esc);
    return () => {
      window.removeEventListener('pointerdown', mimo, true);
      window.removeEventListener('keydown', esc);
    };
  }, [nastaveni]);
  const [dotykove] = useState(dotykoveZarizeni);
  const detektor = useRef(new DetektorKolecka());
  const minimapaOdber = useRef<((s: StavMinimapy) => void) | null>(null);

  const s = useRef({
    kamera: { zoom: 1, x: 0, y: 0 } as Kamera,
    prizpusobitPri: -1 as number, // id mapy, pro kterou se má kamera přizpůsobit
    w: 0,
    h: 0,
    dpr: 1,
    akce: null as Akce | null,
    nahled: null as Token[] | null,
    mnohouhelnik: [] as number[],
    mys: null as [number, number] | null,
    najety: null as string | null,
    mezernik: false,
    videoHraje: false,
    alt: false,
    /** poslední bod rozkreslené lomené čáry zdí */
    retez: null as [number, number] | null,
    /** přichycený bod pod kurzorem (nástroje zdí) */
    bodZdi: null as [number, number] | null,
    najetaStena: null as string | null,
    nahledSten: null as Stena[] | null,
    /** rozpracované šablony (tažení) – po puštění se odešlou */
    nahledSablon: null as SablonaDosahu[] | null,
    nahledTrasy: null as TrasaMapy | null,
    najetyBodTrasy: null as number | null,
    /** pravítko (nástroj M): body lomené čáry, živý konec; aktivni = ještě se měří (klik přidá roh) */
    pravitko: null as { body: Bod[]; konec: Bod; aktivni: boolean } | null,
    /** Ctrl / ⌘ držený (tažení žetonu rovně skrz zdi) */
    ctrl: false,
    /** poslední pravítko odvysílané na TV (klíč) */
    pravitkoTv: '',
    /** rozkreslená zvuková zóna (body mnohoúhelníku) */
    zona: [] as number[],
    nahledZon: null as ZonaZvuku[] | null,
    nahledEfektu: null as EfektNaMape[] | null,
    /** prsty na plátně (souřadnice obrazovky) */
    dotyky: new Map<number, { x: number; y: number }>(),
    /** první prst čeká, jestli nepřijde druhý (sevření) nebo jestli se pohne */
    cekajici: null as { v: Vstup; sx: number; sy: number } | null,
    casDotyku: 0,
    /** prst, jehož zbytek gesta se ignoruje (po dlouhém stisku) */
    ignorovanyDotyk: null as number | null,
    stipnuti: null as { ids: [number, number]; d0: number; mx0: number; my0: number; k0: Kamera } | null,
    animace: 0,
  });

  const naplanovat = () => {
    if (!raf.current) raf.current = requestAnimationFrame(kreslit);
  };

  const stavMinimapy = (): StavMinimapy | null => {
    const st = s.current;
    if (st.w <= 0 || st.h <= 0) return null;
    const { mapa } = propsRef.current;
    const p = mapa.podklad;
    return { vyrez: viditelnyObdelnik(st.kamera, st.w, st.h), tv: napomer(mapa.pohled ?? { x: 0, y: 0, sirka: p.sirka, vyska: p.vyska }) };
  };
  const oznamitMinimape = () => {
    const f = minimapaOdber.current;
    if (!f) return;
    const x = stavMinimapy();
    if (x) f(x);
  };

  const zmenitKameru = (k: Kamera) => {
    s.current.kamera = k;
    setZoomText(`${Math.round(k.zoom * 100)} %`);
    oznamitMinimape();
    naplanovat();
  };

  const zrusitAnimaci = () => {
    if (s.current.animace) cancelAnimationFrame(s.current.animace);
    s.current.animace = 0;
  };

  /** Krátký plynulý přesun kamery (tlačítka šipek). */
  const animovatKameru = (cil: Kamera) => {
    zrusitAnimaci();
    const od = s.current.kamera;
    const t0 = performance.now();
    const krok = () => {
      const t = Math.min(1, (performance.now() - t0) / 200);
      const e = easeOut(t);
      zmenitKameru({ zoom: od.zoom + (cil.zoom - od.zoom) * e, x: od.x + (cil.x - od.x) * e, y: od.y + (cil.y - od.y) * e });
      s.current.animace = t < 1 ? requestAnimationFrame(krok) : 0;
    };
    s.current.animace = requestAnimationFrame(krok);
  };

  const posunoutPohled = (dx: number, dy: number, plynule = false) => {
    const k = s.current.kamera;
    const cil = { ...k, x: k.x - dx, y: k.y - dy };
    if (plynule) animovatKameru(cil);
    else {
      zrusitAnimaci();
      zmenitKameru(cil);
    }
  };

  const prizpusobitTed = () => {
    const { w, h } = s.current;
    const p = propsRef.current.mapa.podklad;
    if (w <= 0 || h <= 0) return;
    zmenitKameru(prizpusobit({ x: 0, y: 0, sirka: p.sirka, vyska: p.vyska }, w, h, 36));
  };

  /* ------------------------------------------------------------------ kreslení */
  function kreslit() {
    raf.current = 0;
    const c = platnoRef.current;
    const v = propsRef.current.nahledHracu ? vykreslovacTv.current : vykreslovac.current;
    if (!c || !v) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const st = s.current;
    const { mapa, vybrane, naTv, nastroj, naTahu, nahledHracu, vybranaStena } = propsRef.current;
    const tokenNaTahu = naTahu ? mapa.tokeny.find((t) => t.id === naTahu) : null;
    if (st.prizpusobitPri === mapa.id && st.w > 0) {
      st.prizpusobitPri = -1;
      const p = mapa.podklad;
      st.kamera = prizpusobit({ x: 0, y: 0, sirka: p.sirka, vyska: p.vyska }, st.w, st.h, 36);
      setZoomText(`${Math.round(st.kamera.zoom * 100)} %`);
      oznamitMinimape();
    }
    const k = st.kamera;
    const p = mapa.podklad;
    if (videoRef.current) {
      videoRef.current.style.width = `${p.sirka}px`;
      videoRef.current.style.height = `${p.vyska}px`;
      videoRef.current.style.transform = `translate3d(${k.x}px, ${k.y}px, 0) scale(${k.zoom})`;
    }
    const sablony = st.nahledSablon ?? mapa.doplnky.sablony;
    const trasa = st.nahledTrasy ?? mapa.doplnky.trasa;
    const zony = st.nahledZon ?? mapa.doplnky.zony ?? [];
    const efekty = st.nahledEfektu ?? mapa.doplnky.efekty ?? [];
    const vybranaSablona = propsRef.current.vybranaSablona ?? null;
    const sablonaObj = vybranaSablona ? sablony.find((x) => x.id === vybranaSablona) ?? null : null;
    const zasazene = sablonaObj && !nahledHracu ? new Set(zasazeneTokeny(sablonaObj, st.nahled ?? mapa.tokeny, mapa.mrizka, { steny: mapa.steny, sirka: mapa.podklad.sirka, vyska: mapa.podklad.vyska }).map((t) => t.id)) : undefined;
    const animaceMapy = v.kreslit(ctx, {
      sirka: st.w,
      vyska: st.h,
      dpr: st.dpr,
      kamera: k,
      podklad: p,
      mrizka: mapa.mrizka,
      mlha: mapa.mlha,
      tokeny: st.nahled ?? mapa.tokeny,
      kreslitPodklad: p.typ !== 'youtube' || !st.videoHraje,
      vybrane: new Set(vybrane),
      najety: st.najety,
      jmena: true,
      steny: st.nahledSten ?? mapa.steny,
      dynamika: mapa.dynamika,
      naTahu: tokenNaTahu && !(nahledHracu && tokenNaTahu.skryty) ? naTahu : null,
      cas: performance.now(),
      kreslitSteny: !nahledHracu,
      bodySten: JE_ZED[nastroj],
      vybranaStena,
      najetaStena: st.najetaStena,
      barvyHracu: nahledHracu ? undefined : propsRef.current.barvyHracu,
      doplnky: { ...mapa.doplnky, sablony, trasa, zony, efekty },
      vybranaSablona,
      vybranyBodTrasy: propsRef.current.vybranyBodTrasy ?? null,
      najetyBodTrasy: st.najetyBodTrasy,
      zasazene,
      hodina: propsRef.current.hodina ?? null,
      kreslitZony: !nahledHracu,
      vybranaZona: propsRef.current.vybranaZona ?? null,
      aktivniZony: zony.length ? new Set(aktivniZony({ tokeny: st.nahled ?? mapa.tokeny, doplnky: { ...mapa.doplnky, zony } }).map((z) => z.id)) : undefined,
      vybranyEfekt: propsRef.current.vybranyEfekt ?? null,
      podZetony: kreslitPodZetony,
    });
    // pulzování (žeton na tahu, zasažené žetony, poslední zastávka trasy, efekty, mihotání světel)
    if (animaceMapy || tokenNaTahu || zasazene?.size || (trasa?.body.length && (!nahledHracu || trasa.verejna))) naplanovat();

    // ---- překryvy v souřadnicích obrazovky
    ctx.setTransform(st.dpr, 0, 0, st.dpr, 0, 0);
    const sx = (x: number) => x * k.zoom + k.x;
    const sy = (y: number) => y * k.zoom + k.y;

    // okraj mapy
    ctx.strokeStyle = 'rgba(212,165,74,0.25)';
    ctx.lineWidth = 1;
    ctx.strokeRect(Math.round(sx(0)) + 0.5, Math.round(sy(0)) + 0.5, Math.round(p.sirka * k.zoom), Math.round(p.vyska * k.zoom));

    // výřez televize
    const tv = napomer(mapa.pohled ?? { x: 0, y: 0, sirka: p.sirka, vyska: p.vyska });
    {
      const x = sx(tv.x);
      const y = sy(tv.y);
      const w = tv.sirka * k.zoom;
      const h = tv.vyska * k.zoom;
      ctx.save();
      ctx.setLineDash([10, 6]);
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.strokeRect(x + 1, y + 1, w, h);
      ctx.strokeStyle = naTv ? '#f0cf7e' : 'rgba(212,165,74,0.7)';
      ctx.strokeRect(x, y, w, h);
      ctx.setLineDash([]);
      const text = naTv ? 'TV · živě' : 'TV';
      ctx.font = '600 11px Inter, system-ui, sans-serif';
      const tw = ctx.measureText(text).width + 14;
      // štítek drž ve viditelné ploše
      const lx = Math.max(6, Math.min(x, st.w - tw - 6));
      const ly = Math.max(26, Math.min(y, st.h - 6));
      zaoblenyObdelnik(ctx, lx, ly - 20, tw, 18, 4);
      ctx.fillStyle = naTv ? '#d4a54a' : 'rgba(23,19,15,0.9)';
      ctx.fill();
      ctx.fillStyle = naTv ? '#1a1209' : '#f0cf7e';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, lx + 7, ly - 11);
      ctx.restore();
    }

    const a = st.akce;
    if (a?.typ === 'ram') {
      const x = Math.min(sx(a.x0), sx(a.x1));
      const y = Math.min(sy(a.y0), sy(a.y1));
      const w = Math.abs(sx(a.x1) - sx(a.x0));
      const h = Math.abs(sy(a.y1) - sy(a.y0));
      ctx.fillStyle = 'rgba(240,207,126,0.08)';
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = 'rgba(240,207,126,0.8)';
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(x + 0.5, y + 0.5, w, h);
      ctx.setLineDash([]);
    }
    if (a?.typ === 'obdelnik') {
      const x = Math.min(sx(a.x0), sx(a.x1));
      const y = Math.min(sy(a.y0), sy(a.y1));
      const w = Math.abs(sx(a.x1) - sx(a.x0));
      const h = Math.abs(sy(a.y1) - sy(a.y0));
      if (a.ucel === 'kalibrace') {
        ctx.strokeStyle = '#4ade80';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x, y, w, h);
        const n = Math.max(1, propsRef.current.kalibracePolicek);
        const vel = ((Math.abs(a.x1 - a.x0) + Math.abs(a.y1 - a.y0)) / 2 / n).toFixed(1);
        stitek(ctx, `${vel} px / políčko`, x + w / 2, y + h + 16, '#4ade80');
      } else {
        ctx.fillStyle = a.ucel === 'odkryt' ? 'rgba(160,220,255,0.18)' : 'rgba(0,0,0,0.45)';
        ctx.fillRect(x, y, w, h);
        ctx.strokeStyle = a.ucel === 'odkryt' ? 'rgba(160,220,255,0.9)' : 'rgba(255,255,255,0.5)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x, y, w, h);
      }
    }
    if (a?.typ === 'stetec' && a.body.length >= 2) {
      const r = propsRef.current.polomerStetce * mapa.mrizka.velikost * k.zoom;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = r * 2;
      ctx.strokeStyle = a.ucel === 'odkryt' ? 'rgba(160,220,255,0.28)' : 'rgba(0,0,0,0.5)';
      ctx.fillStyle = ctx.strokeStyle;
      ctx.beginPath();
      ctx.moveTo(sx(a.body[0]), sy(a.body[1]));
      for (let i = 2; i + 1 < a.body.length; i += 2) ctx.lineTo(sx(a.body[i]), sy(a.body[i + 1]));
      if (st.mys) ctx.lineTo(st.mys[0], st.mys[1]);
      if (a.body.length === 2 && !st.mys) {
        ctx.arc(sx(a.body[0]), sy(a.body[1]), r, 0, Math.PI * 2);
        ctx.fill();
      } else ctx.stroke();
      ctx.restore();
    }
    if ((nastroj === 'odkrytStetec' || nastroj === 'zakrytStetec') && st.mys) {
      const r = propsRef.current.polomerStetce * mapa.mrizka.velikost * k.zoom;
      ctx.beginPath();
      ctx.arc(st.mys[0], st.mys[1], r, 0, Math.PI * 2);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(st.mys[0], st.mys[1], Math.max(1, r - 1.5), 0, Math.PI * 2);
      ctx.strokeStyle = nastroj === 'odkrytStetec' ? 'rgba(180,230,255,0.95)' : 'rgba(240,207,126,0.95)';
      ctx.stroke();
    }
    if ((nastroj === 'odkrytMnohouhelnik' || nastroj === 'zakrytMnohouhelnik') && st.mnohouhelnik.length >= 2) {
      const b = st.mnohouhelnik;
      const odkryt = nastroj === 'odkrytMnohouhelnik';
      ctx.beginPath();
      ctx.moveTo(sx(b[0]), sy(b[1]));
      for (let i = 2; i + 1 < b.length; i += 2) ctx.lineTo(sx(b[i]), sy(b[i + 1]));
      if (st.mys) ctx.lineTo(st.mys[0], st.mys[1]);
      ctx.closePath();
      ctx.fillStyle = odkryt ? 'rgba(160,220,255,0.15)' : 'rgba(0,0,0,0.4)';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = odkryt ? 'rgba(160,220,255,0.9)' : 'rgba(240,207,126,0.9)';
      ctx.stroke();
      for (let i = 0; i + 1 < b.length; i += 2) {
        ctx.beginPath();
        ctx.arc(sx(b[i]), sy(b[i + 1]), i === 0 ? 5 : 3.5, 0, Math.PI * 2);
        ctx.fillStyle = i === 0 ? '#f0cf7e' : '#fff';
        ctx.fill();
      }
    }
    // rozkreslená zvuková zóna
    if (nastroj === 'zona' && st.zona.length >= 2) {
      const b = st.zona;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(sx(b[0]), sy(b[1]));
      for (let i = 2; i + 1 < b.length; i += 2) ctx.lineTo(sx(b[i]), sy(b[i + 1]));
      if (st.mys) ctx.lineTo(st.mys[0], st.mys[1]);
      ctx.closePath();
      ctx.fillStyle = 'rgba(45,212,191,0.12)';
      ctx.fill();
      ctx.setLineDash([9, 6]);
      ctx.lineWidth = 2;
      ctx.strokeStyle = BARVA_ZONY;
      ctx.stroke();
      ctx.setLineDash([]);
      for (let i = 0; i + 1 < b.length; i += 2) {
        ctx.beginPath();
        ctx.arc(sx(b[i]), sy(b[i + 1]), i === 0 ? 5.5 : 3.5, 0, Math.PI * 2);
        ctx.fillStyle = i === 0 ? '#99f6e4' : '#fff';
        ctx.fill();
      }
      ctx.restore();
    }

    // rozkreslená zeď a přichycený bod
    if (JE_ZED[nastroj] && st.bodZdi && !st.akce) {
      const typ = TYP_STENY[nastroj] ?? 'zed';
      const [bx, by] = st.bodZdi;
      if (st.retez) {
        const [ax, ay] = st.retez;
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineWidth = 5;
        ctx.strokeStyle = 'rgba(0,0,0,0.55)';
        ctx.beginPath();
        ctx.moveTo(sx(ax), sy(ay));
        ctx.lineTo(sx(bx), sy(by));
        ctx.stroke();
        ctx.setLineDash([8, 5]);
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = BARVA_STENY[typ];
        ctx.stroke();
        ctx.restore();
        const delka = Math.hypot(bx - ax, by - ay);
        if (delka > 1) {
          const ft = Math.round(((delka / mapa.mrizka.velikost) * mapa.mrizka.stopy) * 10) / 10;
          stitek(ctx, `${ft.toLocaleString('cs-CZ')} ft`, (sx(ax) + sx(bx)) / 2, (sy(ay) + sy(by)) / 2 - 16, BARVA_STENY[typ]);
        }
        ctx.beginPath();
        ctx.arc(sx(ax), sy(ay), 4, 0, Math.PI * 2);
        ctx.fillStyle = BARVA_STENY[typ];
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(sx(bx), sy(by), 6, 0, Math.PI * 2);
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(0,0,0,0.7)';
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(sx(bx), sy(by), 5, 0, Math.PI * 2);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = BARVA_STENY[typ];
      ctx.stroke();
    }
    if (nahledHracu) {
      ctx.save();
      ctx.font = '600 11px Inter, system-ui, sans-serif';
      const text = 'Náhled hráčů – takhle to vidí televize';
      const tw = ctx.measureText(text).width + 20;
      // pod přepínačem pater (ten je vlevo nahoře nad plátnem)
      const ly = mapa.doplnky.patro ? 52 : 10;
      zaoblenyObdelnik(ctx, st.w / 2 - tw / 2, ly, tw, 24, 12);
      ctx.fillStyle = 'rgba(13,11,9,0.88)';
      ctx.fill();
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#bfe8fb';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, st.w / 2, ly + 12.5);
      ctx.restore();
    }

    // úchyty vybrané šablony (nástroj Dosah)
    if (sablonaObj && nastroj === 'dosah' && !nahledHracu) {
      const [ex, ey] = uchytKonce(sablonaObj, mapa.mrizka);
      const ox = sx(sablonaObj.x);
      const oy = sy(sablonaObj.y);
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.lineTo(sx(ex), sy(ey));
      ctx.stroke();
      ctx.setLineDash([]);
      // počátek = posun
      ctx.beginPath();
      ctx.arc(ox, oy, 7, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(13,11,9,0.85)';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(ox - 3.5, oy);
      ctx.lineTo(ox + 3.5, oy);
      ctx.moveTo(ox, oy - 3.5);
      ctx.lineTo(ox, oy + 3.5);
      ctx.lineWidth = 1.5;
      ctx.stroke();
      // konec = otočení / velikost
      ctx.beginPath();
      ctx.arc(sx(ex), sy(ey), 7.5, 0, Math.PI * 2);
      ctx.fillStyle = sablonaObj.barva;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
      ctx.restore();
      if (a?.typ === 'sablona' && a.pohnuto) {
        const n = zasazene?.size ?? 0;
        const ft = sablonaObj.velikost.toLocaleString('cs-CZ', { maximumFractionDigits: 1 });
        const stupne = (Math.round((sablonaObj.uhel * 180) / Math.PI) % 360 + 360) % 360;
        stitek(ctx, `${ft} ft${sablonaObj.tvar !== 'kruh' ? ` · ${stupne}°` : ''} · zasaženo: ${n}`, sx(ex), sy(ey) - 22, sablonaObj.barva);
      }
    }

    // trasa: náhled dalšího úseku k myši
    if (nastroj === 'trasa' && st.mys && !st.akce && st.najetyBodTrasy == null && !nahledHracu) {
      const posl = trasa?.body[trasa.body.length - 1];
      const [mx, my] = naMapu(k, st.mys[0], st.mys[1]);
      if (posl) {
        ctx.save();
        ctx.setLineDash([6, 6]);
        ctx.lineWidth = 2;
        ctx.strokeStyle = 'rgba(232,192,106,0.75)';
        ctx.beginPath();
        ctx.moveTo(sx(posl.x), sy(posl.y));
        ctx.lineTo(st.mys[0], st.mys[1]);
        ctx.stroke();
        ctx.restore();
        if (mapa.doplnky.svet) {
          const mil = vzdalenostMil(mx - posl.x, my - posl.y, mapa.mrizka, mapa.doplnky);
          stitek(ctx, `${textMil(mil)} · ${textCesty(mil)}`, st.mys[0], st.mys[1] - 22, trasa?.barva || BARVA_TRASY);
        }
      }
      ctx.beginPath();
      ctx.arc(st.mys[0], st.mys[1], 6, 0, Math.PI * 2);
      ctx.lineWidth = 2;
      ctx.strokeStyle = trasa?.barva || BARVA_TRASY;
      ctx.stroke();
    }

    // pravítko (nástroj M): lomená čára s rohy
    const pv = vykresPravitka();
    if (pv) {
      kreslitTazeni(ctx, pv, k, st.dpr, mapa.mrizka, {});
      if (mapa.doplnky.svet && pv.trasa.length >= 2) {
        const mil = milTrasy(pv.trasa, mapa);
        const [pomale, , rychle] = TEMPA;
        const konec = pv.trasa[pv.trasa.length - 1];
        stitek(ctx, `pomalým tempem ${textDni(mil / pomale.mil)} · rychlým ${textDni(mil / rychle.mil)}`, sx(konec[0]), sy(konec[1]) - 48, '#bfe8fb');
      }
    }
    vysilatPravitko(pv);

    // měření při tažení žetonu (popisek nad žetony; políčka a trasa se kreslí pod žetony)
    if (a?.typ === 'zeton' && a.pohnuto && a.tazeni) {
      kreslitTazeni(ctx, a.tazeni.vykres, k, st.dpr, mapa.mrizka, { cast: 'nad' });
    } else if (a?.typ === 'zeton' && a.pohnuto) {
      // mapa světa: míle a dny cesty
      const z = a.start.get(a.primarni);
      const t = (st.nahled ?? mapa.tokeny).find((x) => x.id === a.primarni);
      if (z && t) {
        const m = mapa.mrizka;
        ctx.save();
        ctx.setLineDash([6, 5]);
        ctx.lineWidth = 2;
        ctx.strokeStyle = 'rgba(240,207,126,0.9)';
        ctx.beginPath();
        ctx.moveTo(sx(z.x), sy(z.y));
        ctx.lineTo(sx(t.x), sy(t.y));
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
        const r = (t.velikost * m.velikost * k.zoom) / 2;
        const radky = popisVzdalenosti(t.x - z.x, t.y - z.y, mapa, false);
        radky.forEach((txt, i) => stitek(ctx, txt, sx(t.x), sy(t.y) - r - 16 - (radky.length - 1 - i) * 26, '#f0cf7e'));
      }
    }
  }

  /** Pod žetony: zapamatovaná poslední trasa vybraného žetonu a rozpracované tažení. */
  function kreslitPodZetony(ctx: CanvasRenderingContext2D) {
    const st = s.current;
    const { mapa, vybrane, nahledHracu } = propsRef.current;
    const a = st.akce;
    if (a?.typ === 'zeton' && a.pohnuto && a.tazeni) {
      kreslitTazeni(ctx, a.tazeni.vykres, st.kamera, st.dpr, mapa.mrizka, { cast: 'pod' });
      return;
    }
    if (nahledHracu || vybrane.length !== 1 || a) return;
    const p = posledniPohybZetonu(mapa.id, mapa.tokeny.find((t) => t.id === vybrane[0]));
    if (p) kreslitTazeni(ctx, p.vykres, st.kamera, st.dpr, mapa.mrizka, { cast: 'pod', slabe: true, alfa: 0.75 });
  }

  /** Pravítko jako vykreslitelná trasa (null = nic k měření). */
  function vykresPravitka(): VykresTazeni | null {
    const p = s.current.pravitko;
    if (!p) return null;
    const { mapa, diagonaly } = propsRef.current;
    const posl = p.body[p.body.length - 1];
    const trasa: Bod[] = p.aktivni && (Math.abs(posl[0] - p.konec[0]) > 0.5 || Math.abs(posl[1] - p.konec[1]) > 0.5) ? [...p.body, p.konec] : p.body;
    if (trasa.length < 2) return null;
    const m = mapa.mrizka;
    let text: string;
    if (mapa.doplnky.svet) {
      const mil = milTrasy(trasa, mapa);
      text = `${textMil(mil)} · ${textCesty(mil)}`;
    } else {
      const n = delkaTrasy(trasa, m, diagonaly ?? '5');
      text = `${poleText(n)} · ${metryText(n * (m.stopy || 5))}`;
    }
    const konec = trasa[trasa.length - 1];
    const zastavky: number[] = [];
    for (let i = 1; i < trasa.length - 1; i++) zastavky.push(i);
    return { tokenId: '', x: konec[0], y: konec[1], trasa, zastavky, bunky: [], velikost: 0.5, barva: '#7dd3fc', barvaCary: '#7dd3fc', text, pasmo: 0 };
  }

  /** Pravítko na TV (předvolba „Ukázat měření na TV“) – posílá se jen při změně. */
  function vysilatPravitko(pv: VykresTazeni | null) {
    const st = s.current;
    const klic = pv && predvolbyRef.current.mereniNaTv ? `${pv.text}|${pv.trasa.map((b) => b.join(',')).join(';')}` : '';
    if (klic === st.pravitkoTv) return;
    const bylo = st.pravitkoTv;
    st.pravitkoTv = klic;
    const stul = stulZAdresy();
    if (pv && klic) vysilatTazeni(stul, propsRef.current.mapa.id, pv);
    else if (bylo) ukoncitVysilani(stul, propsRef.current.mapa.id, null);
  }

  /* ------------------------------------------------------------------ životní cyklus */
  useEffect(() => {
    const v = new VykreslovacMapy('pj', naplanovat);
    vykreslovac.current = v;
    const vTv = new VykreslovacMapy('tv', naplanovat);
    vykreslovacTv.current = vTv;
    const zmerit = () => {
      const c = platnoRef.current;
      const o = obalRef.current;
      if (!c || !o) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = o.clientWidth;
      const h = o.clientHeight;
      const st = s.current;
      // drž střed obrazu při změně velikosti
      if (st.w > 0 && st.h > 0) {
        st.kamera = { ...st.kamera, x: st.kamera.x + (w - st.w) / 2, y: st.kamera.y + (h - st.h) / 2 };
      }
      st.w = w;
      st.h = h;
      st.dpr = dpr;
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
      c.style.width = `${w}px`;
      c.style.height = `${h}px`;
      kreslit();
      oznamitMinimape();
    };
    const ro = new ResizeObserver(zmerit);
    if (obalRef.current) ro.observe(obalRef.current);
    zmerit();
    return () => {
      ro.disconnect();
      v.zrusit();
      vTv.zrusit();
      vykreslovac.current = null;
      vykreslovacTv.current = null;
      cancelAnimationFrame(raf.current);
      raf.current = 0;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const host = videoRef.current;
    if (!host) return;
    const vp = new VideoPozadi(host, (h) => {
      s.current.videoHraje = h;
      naplanovat();
    });
    video.current = vp;
    return () => {
      vp.zrusit();
      video.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // nová mapa → přizpůsobit, video
  const mapaId = props.mapa.id;
  const yt = props.mapa.podklad.typ === 'youtube' ? props.mapa.podklad.youtubeId ?? null : null;
  useEffect(() => {
    s.current.prizpusobitPri = mapaId;
    s.current.mnohouhelnik = [];
    s.current.akce = null;
    s.current.nahled = null;
    s.current.retez = null;
    s.current.nahledSten = null;
    s.current.nahledSablon = null;
    s.current.nahledTrasy = null;
    s.current.pravitko = null;
    s.current.zona = [];
    s.current.nahledZon = null;
    s.current.nahledEfektu = null;
    naplanovat();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapaId]);
  useEffect(() => {
    s.current.videoHraje = false;
    video.current?.nastav(yt);
    naplanovat();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [yt]);

  // jakákoli změna vstupů → překreslit
  useEffect(() => {
    naplanovat();
  });

  // změna výřezu televize → minimapa
  const pohledKlic = JSON.stringify(props.mapa.pohled ?? null);
  useEffect(() => {
    oznamitMinimape();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pohledKlic, props.mapa.podklad.sirka, props.mapa.podklad.vyska]);

  useEffect(() => {
    s.current.mnohouhelnik = [];
    s.current.zona = [];
    s.current.retez = null;
    s.current.bodZdi = null;
    s.current.pravitko = null;
    s.current.najetyBodTrasy = null;
    naplanovat();
    aktualizovatKurzor();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.nastroj]);

  props.apiRef.current = {
    prizpusobit: prizpusobitTed,
    viditelny: () => (s.current.w > 0 ? viditelnyObdelnik(s.current.kamera, s.current.w, s.current.h) : null),
    stred: () => naMapu(s.current.kamera, s.current.w / 2, s.current.h / 2),
    zoom: (f) => zmenitKameru(zoomKolem(s.current.kamera, s.current.w / 2, s.current.h / 2, f)),
    naStred: (x, y) => {
      const k = s.current.kamera;
      zrusitAnimaci();
      zmenitKameru({ ...k, x: s.current.w / 2 - x * k.zoom, y: s.current.h / 2 - y * k.zoom });
    },
    posunout: posunoutPohled,
  };

  /* ------------------------------------------------------------------ vstup */
  const aktualizovatKurzor = () => {
    const c = platnoRef.current;
    if (!c) return;
    const st = s.current;
    const n = propsRef.current.nastroj;
    let kurzor = 'default';
    if (st.akce?.typ === 'posun') kurzor = 'grabbing';
    else if (st.mezernik || n === 'posun') kurzor = 'grab';
    else if (st.akce?.typ === 'zeton') kurzor = 'grabbing';
    else if (st.akce?.typ === 'bodSteny' || st.akce?.typ === 'bodTrasy' || st.akce?.typ === 'bodZony' || st.akce?.typ === 'efekt' || (st.akce?.typ === 'sablona' && st.akce.jak === 'posun')) kurzor = 'grabbing';
    else if (n === 'trasa' && st.najetyBodTrasy != null) kurzor = 'grab';
    else if (n === 'vyber') kurzor = st.najety ? 'move' : st.najetaStena ? 'pointer' : 'grab';
    else if (n === 'odkrytStetec' || n === 'zakrytStetec') kurzor = 'none';
    else kurzor = 'crosshair';
    if (c.style.cursor !== kurzor) c.style.cursor = kurzor;
  };

  const souradnice = (e: { clientX: number; clientY: number }): [number, number] => {
    const r = platnoRef.current!.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };

  const zasah = (mx: number, my: number): Token | null => {
    const { mapa } = propsRef.current;
    const tokeny = s.current.nahled ?? mapa.tokeny;
    const min = 6 / s.current.kamera.zoom;
    // nejmenší jsou nahoře (kreslí se poslední)
    const serazene = tokeny
      .map((t, i) => ({ t, i }))
      .sort((a, b) => a.t.velikost - b.t.velikost || b.i - a.i);
    for (const { t } of serazene) {
      const r = Math.max(min, (t.velikost * mapa.mrizka.velikost) / 2);
      if ((t.x - mx) ** 2 + (t.y - my) ** 2 <= r * r) return t;
    }
    return null;
  };

  /* ------------------------------------------------------------------ zdi */
  const steny = () => s.current.nahledSten ?? propsRef.current.mapa.steny;

  /** Přichycení bodu zdi: ke koncovým bodům (do 10 px), jinak k průsečíkům mřížky; Alt = volně. */
  const prichytitBodZdi = (mx: number, my: number, volne: boolean, krome?: Set<string>): [number, number] => {
    const k = s.current.kamera;
    const tol = 10 / k.zoom;
    let nej: [number, number] | null = null;
    let nejD = tol * tol;
    for (const st of steny()) {
      for (const i of [0, 1] as const) {
        if (krome?.has(`${st.id}:${i}`)) continue;
        const x = st.body[i * 2];
        const y = st.body[i * 2 + 1];
        const d = (x - mx) ** 2 + (y - my) ** 2;
        if (d <= nejD) {
          nejD = d;
          nej = [x, y];
        }
      }
    }
    if (nej) return nej;
    const m = propsRef.current.mapa.mrizka;
    if (!volne && m.velikost * k.zoom >= 6) {
      return [zaokr(m.posunX + Math.round((mx - m.posunX) / m.velikost) * m.velikost), zaokr(m.posunY + Math.round((my - m.posunY) / m.velikost) * m.velikost)];
    }
    return [zaokr(mx), zaokr(my)];
  };

  /** Koncové body pod kurzorem (všechny shodné – spojené zdi se posouvají spolu). */
  const zasahBodu = (mx: number, my: number): { ids: { id: string; i: 0 | 1 }[]; x: number; y: number } | null => {
    const tol = 8 / s.current.kamera.zoom;
    let nej: { x: number; y: number } | null = null;
    let nejD = tol * tol;
    for (const st of steny()) {
      for (const i of [0, 1]) {
        const x = st.body[i * 2];
        const y = st.body[i * 2 + 1];
        const d = (x - mx) ** 2 + (y - my) ** 2;
        if (d <= nejD) {
          nejD = d;
          nej = { x, y };
        }
      }
    }
    if (!nej) return null;
    const ids: { id: string; i: 0 | 1 }[] = [];
    for (const st of steny()) {
      for (const i of [0, 1] as const) if (Math.abs(st.body[i * 2] - nej.x) < 0.5 && Math.abs(st.body[i * 2 + 1] - nej.y) < 0.5) ids.push({ id: st.id, i });
    }
    return { ids, ...nej };
  };

  /** Nejbližší stěna do tol px obrazovky. */
  const zasahSteny = (mx: number, my: number, tolPx: number, jenDvere = false): Stena | null => {
    const tol = tolPx / s.current.kamera.zoom;
    let nej: Stena | null = null;
    let nejD = tol * tol;
    for (const st of steny()) {
      if (jenDvere && st.typ !== 'dvere') continue;
      const [ax, ay, bx, by] = st.body;
      const dx = bx - ax;
      const dy = by - ay;
      const dd = dx * dx + dy * dy || 1e-9;
      const t = Math.max(0, Math.min(1, ((mx - ax) * dx + (my - ay) * dy) / dd));
      const d = (ax + t * dx - mx) ** 2 + (ay + t * dy - my) ** 2;
      if (d <= nejD) {
        nejD = d;
        nej = st;
      }
    }
    return nej;
  };

  /* ------------------------------------------------------------------ šablony a trasa */
  const sablonyTed = () => s.current.nahledSablon ?? propsRef.current.mapa.doplnky.sablony;
  const trasaTed = () => s.current.nahledTrasy ?? propsRef.current.mapa.doplnky.trasa;

  /** Přichycení k průsečíkům a středům políček (krok půl políčka); Alt nebo mapa bez mřížky = volně. */
  const prichytitPul = (mx: number, my: number, volne: boolean): [number, number] => {
    const { mapa } = propsRef.current;
    const m = mapa.mrizka;
    if (volne || (mapa.doplnky.svet && !m.zapnuta) || m.velikost * s.current.kamera.zoom < 8) return [zaokr(mx), zaokr(my)];
    const h = m.velikost / 2;
    return [zaokr(m.posunX + Math.round((mx - m.posunX) / h) * h), zaokr(m.posunY + Math.round((my - m.posunY) / h) * h)];
  };

  /** Šablona pod kurzorem (nejvýš ležící = poslední). */
  const zasahSablony = (mx: number, my: number): SablonaDosahu | null => {
    const tol = 4 / s.current.kamera.zoom;
    const m = propsRef.current.mapa.mrizka;
    const sab = sablonyTed();
    for (let i = sab.length - 1; i >= 0; i--) if (bodVSablone(sab[i], m, mx, my, tol)) return sab[i];
    return null;
  };

  const zasahBoduTrasy = (mx: number, my: number): number | null => {
    const t = trasaTed();
    if (!t) return null;
    const tol = 13 / s.current.kamera.zoom;
    let nej: number | null = null;
    let nejD = tol * tol;
    t.body.forEach((b, i) => {
      const d = (b.x - mx) ** 2 + (b.y - my) ** 2;
      if (d <= nejD) {
        nejD = d;
        nej = i;
      }
    });
    return nej;
  };

  /* ------------------------------------------------------------------ zóny a efekty */
  const zonyTed = () => s.current.nahledZon ?? propsRef.current.mapa.doplnky.zony ?? [];
  const efektyTed = () => s.current.nahledEfektu ?? propsRef.current.mapa.doplnky.efekty ?? [];

  /** Efekt pod kurzorem (nejvýš ležící = poslední). */
  const zasahEfektu = (mx: number, my: number): EfektNaMape | null => {
    const { mapa } = propsRef.current;
    const ef = efektyTed();
    const min = 10 / s.current.kamera.zoom;
    for (let i = ef.length - 1; i >= 0; i--) {
      const r = Math.max(min, (ef[i].velikost * mapa.mrizka.velikost) / 2);
      if ((ef[i].x - mx) ** 2 + (ef[i].y - my) ** 2 <= r * r) return ef[i];
    }
    return null;
  };

  /** Vrchol vybrané zóny pod kurzorem. */
  const zasahBoduZony = (mx: number, my: number): { id: string; i: number } | null => {
    const id = propsRef.current.vybranaZona;
    const z = id ? zonyTed().find((x) => x.id === id) : null;
    if (!z) return null;
    const tol = 9 / s.current.kamera.zoom;
    for (let i = 0; i + 1 < z.body.length; i += 2) if (Math.hypot(z.body[i] - mx, z.body[i + 1] - my) <= tol) return { id: z.id, i };
    return null;
  };

  const zasahZony = (mx: number, my: number): ZonaZvuku | null => {
    const z = zonyTed();
    for (let i = z.length - 1; i >= 0; i--) if (bodVPolygonu(mx, my, z[i].body)) return z[i];
    return null;
  };

  const uzavritZonu = () => {
    const st = s.current;
    const pr = propsRef.current;
    const b = st.zona;
    st.zona = [];
    if (b.length >= 6 && pr.onZony) {
      const zony = pr.mapa.doplnky.zony ?? [];
      const nova: ZonaZvuku = { id: noveId(), nazev: `Zóna ${zony.length + 1}`, body: b, zdroj: '', hlasitost: 60 };
      pr.onZony([...zony, nova]);
      pr.onVybratZonu?.(nova.id);
    }
    naplanovat();
  };

  const zachytit = (id: number) => {
    try {
      platnoRef.current?.setPointerCapture(id);
    } catch {
      /* prst už je zvednutý */
    }
  };

  /** Zahájí akci podle nástroje (myš hned, dotyk až po potvrzení). */
  const zacit = (e: Vstup) => {
    const c = platnoRef.current;
    if (!c) return;
    const st = s.current;
    const [px, py] = souradnice(e);
    const [mx, my] = naMapu(st.kamera, px, py);
    const pr = propsRef.current;
    const posun = e.button === 1 || e.button === 2 || (e.button === 0 && (st.mezernik || pr.nastroj === 'posun'));
    if (posun) {
      st.akce = { typ: 'posun', sx: px, sy: py, kx: st.kamera.x, ky: st.kamera.y };
      zachytit(e.pointerId);
      aktualizovatKurzor();
      return;
    }
    if (e.button !== 0) return;
    const n = pr.nastroj;
    if (JE_ZED[n]) {
      const typ = TYP_STENY[n] ?? 'zed';
      if (st.retez) {
        const [bx, by] = prichytitBodZdi(mx, my, e.altKey);
        const [ax, ay] = st.retez;
        if (Math.hypot(bx - ax, by - ay) > 0.5) {
          pr.onSteny([...pr.mapa.steny, { id: noveId(), body: [ax, ay, bx, by], typ, otevreno: false }]);
        }
        st.retez = typ === 'dvere' ? null : [bx, by];
        naplanovat();
        return;
      }
      const bod = !e.shiftKey ? zasahBodu(mx, my) : null;
      if (bod) {
        st.akce = { typ: 'bodSteny', ids: bod.ids, x0: bod.x, y0: bod.y, sx: px, sy: py, pohnuto: false };
        zachytit(e.pointerId);
        aktualizovatKurzor();
        return;
      }
      const stena = !e.shiftKey ? zasahSteny(mx, my, 6) : null;
      if (stena) {
        pr.onVybratStenu(stena.id);
        naplanovat();
        return;
      }
      if (pr.vybranaStena) pr.onVybratStenu(null);
      st.retez = prichytitBodZdi(mx, my, e.altKey);
      st.bodZdi = st.retez;
      naplanovat();
      return;
    }
    if (n === 'dosah') {
      const tolH = 11 / st.kamera.zoom;
      const sel = pr.vybranaSablona ? sablonyTed().find((x) => x.id === pr.vybranaSablona) : null;
      const zacit = (jak: 'nova' | 'posun' | 'konec', sab: SablonaDosahu) => {
        st.akce = { typ: 'sablona', jak, id: sab.id, offX: mx - sab.x, offY: my - sab.y, sx: px, sy: py, pohnuto: false };
        zachytit(e.pointerId);
        aktualizovatKurzor();
        naplanovat();
      };
      if (sel) {
        const [ex, ey] = uchytKonce(sel, pr.mapa.mrizka);
        if (Math.hypot(mx - ex, my - ey) <= tolH) return zacit('konec', sel);
        if (Math.hypot(mx - sel.x, my - sel.y) <= tolH) return zacit('posun', sel);
      }
      const zasazena = zasahSablony(mx, my);
      if (zasazena) {
        pr.onVybratSablonu?.(zasazena.id);
        return zacit('posun', zasazena);
      }
      const ns = pr.novaSablona;
      if (!ns || !pr.onSablony) return;
      const [ox, oy] = prichytitPul(mx, my, e.altKey);
      const nova: SablonaDosahu = {
        id: noveId(),
        tvar: ns.tvar,
        x: ox,
        y: oy,
        velikost: ns.velikost,
        ...(ns.tvar === 'cara' ? { sirka: ns.sirka ?? 5 } : {}),
        uhel: 0,
        barva: ns.barva,
        nazev: ns.nazev,
        verejna: ns.verejna,
      };
      st.nahledSablon = [...pr.mapa.doplnky.sablony, nova];
      pr.onVybratSablonu?.(nova.id);
      return zacit('nova', nova);
    }
    if (n === 'zona') {
      const b = st.zona;
      const k = st.kamera;
      if (!b.length) {
        const bod = zasahBoduZony(mx, my);
        if (bod) {
          st.akce = { typ: 'bodZony', id: bod.id, i: bod.i, sx: px, sy: py, pohnuto: false };
          zachytit(e.pointerId);
          aktualizovatKurzor();
          return;
        }
        const z = !e.shiftKey ? zasahZony(mx, my) : null;
        if (z) {
          pr.onVybratZonu?.(z.id);
          naplanovat();
          return;
        }
        if (pr.vybranaZona) pr.onVybratZonu?.(null);
      } else {
        const lx = b[b.length - 2] * k.zoom + k.x;
        const ly = b[b.length - 1] * k.zoom + k.y;
        if (Math.hypot(lx - px, ly - py) < 4) return; // druhé kliknutí dvojkliku
        const fx = b[0] * k.zoom + k.x;
        const fy = b[1] * k.zoom + k.y;
        if (b.length >= 6 && Math.hypot(fx - px, fy - py) < 9) {
          uzavritZonu();
          return;
        }
      }
      const [bx, by] = e.altKey ? [zaokr(mx), zaokr(my)] : prichytitPul(mx, my, false);
      st.zona = [...b, bx, by];
      naplanovat();
      return;
    }
    if (n === 'efekt') {
      const ef = zasahEfektu(mx, my);
      if (ef) {
        pr.onVybratEfekt?.(ef.id);
        st.akce = { typ: 'efekt', id: ef.id, offX: mx - ef.x, offY: my - ef.y, sx: px, sy: py, pohnuto: false };
        zachytit(e.pointerId);
        aktualizovatKurzor();
        naplanovat();
        return;
      }
      const ne = pr.novyEfekt;
      if (!ne || !pr.onEfekty) return;
      const m = pr.mapa.mrizka;
      const [ex, ey] = e.altKey || (pr.mapa.doplnky.svet && !m.zapnuta) ? [zaokr(mx), zaokr(my)] : prichytit(mx, my, ne.velikost, m);
      const novy: EfektNaMape = { ...ne, id: noveId(), x: zaokr(ex), y: zaokr(ey) };
      pr.onEfekty([...efektyTed(), novy]);
      pr.onVybratEfekt?.(novy.id);
      naplanovat();
      return;
    }
    if (n === 'trasa') {
      const i = zasahBoduTrasy(mx, my);
      if (i != null) {
        pr.onVybratBodTrasy?.(i);
        st.akce = { typ: 'bodTrasy', i, sx: px, sy: py, pohnuto: false };
        zachytit(e.pointerId);
        aktualizovatKurzor();
        naplanovat();
        return;
      }
      if (!pr.onTrasa) return;
      const t = pr.mapa.doplnky.trasa ?? { body: [], barva: BARVA_TRASY, verejna: true };
      const nova: TrasaMapy = { ...t, body: [...t.body, { x: zaokr(mx), y: zaokr(my), popis: '' }] };
      pr.onTrasa(nova);
      pr.onVybratBodTrasy?.(nova.body.length - 1);
      naplanovat();
      return;
    }
    if (n === 'pravitko') {
      const b: Bod = pr.mapa.doplnky.svet ? [mx, my] : prichytitPul(mx, my, e.altKey);
      const p = st.pravitko;
      if (!p || !p.aktivni) {
        st.pravitko = { body: [b], konec: b, aktivni: true };
        st.akce = { typ: 'pravitko', sx: px, sy: py, novy: true };
      } else {
        const posl = p.body[p.body.length - 1];
        // druhé kliknutí dvojkliku (stejný bod) roh nepřidá
        if (Math.abs(posl[0] - b[0]) > 0.5 || Math.abs(posl[1] - b[1]) > 0.5) p.body.push(b);
        p.konec = b;
        st.akce = { typ: 'pravitko', sx: px, sy: py, novy: false };
      }
      zachytit(e.pointerId);
      naplanovat();
      return;
    }
    if (n === 'vyber') {
      const t = zasah(mx, my);
      const dvere = t ? null : zasahSteny(mx, my, 9, true);
      if (dvere) {
        pr.onPrepnoutDvere(dvere.id);
        naplanovat();
        return;
      }
      if (t) {
        let vyber = pr.vybrane;
        if (e.shiftKey || e.ctrlKey || e.metaKey) {
          vyber = vyber.includes(t.id) ? vyber.filter((x) => x !== t.id) : [...vyber, t.id];
          pr.onVyber(vyber);
          if (!vyber.includes(t.id)) return;
        } else if (!vyber.includes(t.id)) {
          vyber = [t.id];
          pr.onVyber(vyber);
        }
        const start = new Map<string, { x: number; y: number }>();
        for (const tk of pr.mapa.tokeny) if (vyber.includes(tk.id)) start.set(tk.id, { x: tk.x, y: tk.y });
        st.akce = { typ: 'zeton', primarni: t.id, start, offX: mx - t.x, offY: my - t.y, dx: 0, dy: 0, pohnuto: false, sx: px, sy: py, odeslano: 0, tazeni: null, drzeni: null, zastavkaCas: 0 };
      } else if (e.shiftKey || e.ctrlKey || e.metaKey) {
        // Shift + tažení po prázdné ploše = rámeček výběru (přidává k výběru)
        st.akce = { typ: 'ram', x0: mx, y0: my, x1: mx, y1: my, pridat: true, puvodni: pr.vybrane };
      } else {
        // tažení po prázdné ploše = posun mapy, pouhé kliknutí zruší výběr
        st.akce = { typ: 'posun', sx: px, sy: py, kx: st.kamera.x, ky: st.kamera.y, pohnuto: false, vyprazdnit: true };
        zachytit(e.pointerId);
        aktualizovatKurzor();
        return;
      }
    } else if (n === 'odkrytObdelnik' || n === 'zakrytObdelnik' || n === 'kalibrace') {
      st.akce = { typ: 'obdelnik', x0: mx, y0: my, x1: mx, y1: my, ucel: n === 'kalibrace' ? 'kalibrace' : n === 'odkrytObdelnik' ? 'odkryt' : 'zakryt' };
    } else if (n === 'odkrytStetec' || n === 'zakrytStetec') {
      st.akce = { typ: 'stetec', body: [zaokr(mx), zaokr(my)], ucel: n === 'odkrytStetec' ? 'odkryt' : 'zakryt' };
    } else if (n === 'odkrytMnohouhelnik' || n === 'zakrytMnohouhelnik') {
      const b = st.mnohouhelnik;
      const k = st.kamera;
      if (b.length >= 2) {
        const lx = b[b.length - 2] * k.zoom + k.x;
        const ly = b[b.length - 1] * k.zoom + k.y;
        if (Math.hypot(lx - px, ly - py) < 4) return; // druhé kliknutí dvojkliku
        // kliknutí na první bod uzavře mnohoúhelník
        const fx = b[0] * k.zoom + k.x;
        const fy = b[1] * k.zoom + k.y;
        if (b.length >= 6 && Math.hypot(fx - px, fy - py) < 9) {
          uzavritMnohouhelnik();
          return;
        }
      }
      st.mnohouhelnik = [...b, zaokr(mx), zaokr(my)];
      naplanovat();
      return;
    }
    zachytit(e.pointerId);
    naplanovat();
  };

  /* ------------------------------------------------------------------ měření při tažení */
  type AkceZeton = Extract<Akce, { typ: 'zeton' }>;
  /** Zastávka trasy na aktuálním políčku (Mezerník, pravé tlačítko, podržení prstu). */
  const zastavka = (a: AkceZeton): boolean => {
    if (!a.tazeni) return false;
    const ted = performance.now();
    if (ted - a.zastavkaCas < 150) return false;
    a.zastavkaCas = ted;
    const ok = pridatZastavku(a.tazeni);
    if (ok) poslatTazeni(a);
    naplanovat();
    return ok;
  };
  const poslatTazeni = (a: AkceZeton) => {
    const pr = propsRef.current;
    const t = pr.mapa.tokeny.find((x) => x.id === a.primarni);
    if (a.tazeni && t && !t.skryty) vysilatTazeni(stulZAdresy(), pr.mapa.id, a.tazeni.vykres);
  };
  /** Klávesy během tažení žetonu: Mezerník = zastávka, Backspace = zpět o zastávku, Esc = zrušit, Ctrl = skrz zdi. */
  const klavesaTazeni = (e: KeyboardEvent): boolean => {
    const st = s.current;
    const a = st.akce;
    if (a?.typ !== 'zeton' || !a.pohnuto) return false;
    if (e.key === 'Escape') {
      zrusitAkci();
      return true;
    }
    if (!a.tazeni) return false;
    if (e.code === 'Space') {
      if (!e.repeat) zastavka(a);
      return true;
    }
    if (e.key === 'Backspace' || e.key === 'Delete') {
      if (odebratZastavku(a.tazeni)) {
        poslatTazeni(a);
        naplanovat();
      }
      return true;
    }
    if (e.key === 'Control' || e.key === 'Meta') return false;
    // ostatní klávesy (přepnutí nástroje apod.) během tažení nic nedělají
    return !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && e.key.length === 1;
  };
  /** Změna Ctrl během tažení: přepočítat trasu (skrz zdi / kolem). */
  const ctrlTazeni = (drzi: boolean) => {
    const st = s.current;
    st.ctrl = drzi;
    const a = st.akce;
    if (a?.typ !== 'zeton' || !a.tazeni || !a.pohnuto) return;
    if (posunoutTazeni(a.tazeni, a.tazeni.kurzor[0], a.tazeni.kurzor[1], drzi)) {
      poslatTazeni(a);
      naplanovat();
    }
  };

  /* ------------------------------------------------------------------ dotyk: sevření a dlouhý stisk */
  const zrusitAkci = () => {
    const st = s.current;
    const a = st.akce;
    const pr = propsRef.current;
    if (a?.typ === 'zeton' && a.odeslano > 0) pr.onTokeny(pr.mapa.tokeny, false);
    if (a?.typ === 'zeton') {
      if (a.drzeni) clearTimeout(a.drzeni.t);
      if (a.tazeni && a.pohnuto) ukoncitVysilani(stulZAdresy(), pr.mapa.id, null);
    }
    if (a?.typ === 'pravitko' && a.novy) st.pravitko = null;
    st.akce = null;
    st.nahled = null;
    st.nahledSten = null;
    st.nahledSablon = null;
    st.nahledTrasy = null;
    st.nahledZon = null;
    st.nahledEfektu = null;
    aktualizovatKurzor();
    naplanovat();
  };

  const potvrditDotyk = () => {
    const st = s.current;
    const ck = st.cekajici;
    if (!ck) return;
    st.cekajici = null;
    clearTimeout(st.casDotyku);
    zacit(ck.v);
  };

  /** Prst chvíli stojí na žetonu (nástroj Výběr) → přidat do výběru / odebrat z něj. */
  const dlouhyStisk = () => {
    const st = s.current;
    const ck = st.cekajici;
    if (!ck || propsRef.current.nastroj !== 'vyber') return;
    const [mx, my] = naMapu(st.kamera, ck.sx, ck.sy);
    const t = zasah(mx, my);
    if (!t) return;
    st.cekajici = null;
    st.ignorovanyDotyk = ck.v.pointerId;
    const pr = propsRef.current;
    pr.onVyber(pr.vybrane.includes(t.id) ? pr.vybrane.filter((x) => x !== t.id) : [...pr.vybrane, t.id]);
    try {
      navigator.vibrate?.(20);
    } catch {
      /* vibrace je jen doplněk a prohlížeč ji může odmítnout */
    }
    naplanovat();
  };

  const zacitStipnuti = () => {
    const st = s.current;
    st.cekajici = null;
    clearTimeout(st.casDotyku);
    st.ignorovanyDotyk = null;
    zrusitAkci();
    const [[ia, a], [ib, b]] = [...st.dotyky.entries()];
    st.stipnuti = { ids: [ia, ib], d0: Math.max(10, Math.hypot(a.x - b.x, a.y - b.y)), mx0: (a.x + b.x) / 2, my0: (a.y + b.y) / 2, k0: { ...st.kamera } };
  };

  const pohnoutStipnuti = () => {
    const st = s.current;
    const g = st.stipnuti;
    if (!g) return;
    const a = st.dotyky.get(g.ids[0]);
    const b = st.dotyky.get(g.ids[1]);
    if (!a || !b) return;
    const d = Math.max(10, Math.hypot(a.x - b.x, a.y - b.y));
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2;
    const k0 = g.k0;
    const zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, k0.zoom * (d / g.d0)));
    // bod mapy pod počátečním středem prstů zůstane pod aktuálním středem
    const wx = (g.mx0 - k0.x) / k0.zoom;
    const wy = (g.my0 - k0.y) / k0.zoom;
    zmenitKameru({ zoom, x: mx - wx * zoom, y: my - wy * zoom });
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = platnoRef.current;
    if (!c) return;
    c.focus({ preventScroll: true });
    zrusitAnimaci();
    const st = s.current;
    if (e.pointerType === 'touch') {
      const [px, py] = souradnice(e);
      st.dotyky.set(e.pointerId, { x: px, y: py });
      zachytit(e.pointerId);
      if (st.stipnuti) return; // třetí prst
      if (st.dotyky.size >= 2) {
        zacitStipnuti();
        return;
      }
      // první prst počká: druhý prst = sevření, pohyb = tažení, puštění = klepnutí
      st.cekajici = { v: naVstup(e), sx: px, sy: py };
      st.ignorovanyDotyk = null;
      clearTimeout(st.casDotyku);
      if (propsRef.current.nastroj === 'vyber') st.casDotyku = window.setTimeout(dlouhyStisk, DLOUHY_STISK_MS);
      return;
    }
    if (e.button === 1) e.preventDefault(); // bez automatického posouvání prohlížeče
    zacit(naVstup(e));
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const st = s.current;
    const [px, py] = souradnice(e);
    if (e.pointerType === 'touch') {
      const d = st.dotyky.get(e.pointerId);
      if (d) {
        d.x = px;
        d.y = py;
      }
      if (st.stipnuti) {
        pohnoutStipnuti();
        return;
      }
      if (st.ignorovanyDotyk === e.pointerId) return;
      if (st.cekajici && st.cekajici.v.pointerId === e.pointerId) {
        if (Math.hypot(px - st.cekajici.sx, py - st.cekajici.sy) < PRAH_DOTYKU) return;
        potvrditDotyk();
      }
    }
    st.mys = [px, py];
    st.alt = e.altKey;
    const [mx, my] = naMapu(st.kamera, px, py);
    const pr = propsRef.current;
    const a = st.akce;
    st.ctrl = e.ctrlKey || e.metaKey;
    if (st.pravitko?.aktivni && pr.nastroj === 'pravitko') {
      st.pravitko.konec = pr.mapa.doplnky.svet ? [mx, my] : prichytitPul(mx, my, e.altKey);
    }
    if (!a) {
      if (pr.nastroj === 'vyber') {
        const t = zasah(mx, my);
        const id = t?.id ?? null;
        const dvere = t ? null : zasahSteny(mx, my, 9, true)?.id ?? null;
        if (id !== st.najety || dvere !== st.najetaStena) {
          st.najety = id;
          st.najetaStena = dvere;
          aktualizovatKurzor();
          naplanovat();
        }
      }
      if (JE_ZED[pr.nastroj]) {
        st.bodZdi = prichytitBodZdi(mx, my, e.altKey);
        const najeta = st.retez ? null : zasahSteny(mx, my, 6)?.id ?? null;
        st.najetaStena = najeta;
        const naBodu = !st.retez && zasahBodu(mx, my);
        const c = platnoRef.current;
        if (c) c.style.cursor = naBodu ? 'move' : 'crosshair';
        naplanovat();
        return;
      }
      if (pr.nastroj === 'trasa') {
        const i = zasahBoduTrasy(mx, my);
        if (i !== st.najetyBodTrasy) {
          st.najetyBodTrasy = i;
          aktualizovatKurzor();
        }
      }
      if (pr.nastroj === 'efekt' || (pr.nastroj === 'zona' && !st.zona.length)) {
        const c = platnoRef.current;
        const kurzor = pr.nastroj === 'efekt' ? (zasahEfektu(mx, my) ? 'move' : 'copy') : zasahBoduZony(mx, my) ? 'move' : zasahZony(mx, my) ? 'pointer' : 'crosshair';
        if (c && c.style.cursor !== kurzor) c.style.cursor = kurzor;
        if (pr.nastroj === 'efekt') return;
      }
      if (pr.nastroj === 'dosah') {
        const c = platnoRef.current;
        const sel = pr.vybranaSablona ? sablonyTed().find((x) => x.id === pr.vybranaSablona) : null;
        const tolH = 11 / st.kamera.zoom;
        let kurzor = 'crosshair';
        if (sel) {
          const [ex, ey] = uchytKonce(sel, pr.mapa.mrizka);
          if (Math.hypot(mx - ex, my - ey) <= tolH) kurzor = 'alias';
          else if (Math.hypot(mx - sel.x, my - sel.y) <= tolH) kurzor = 'move';
        }
        if (kurzor === 'crosshair' && zasahSablony(mx, my)) kurzor = 'move';
        if (c && c.style.cursor !== kurzor) c.style.cursor = kurzor;
        return;
      }
      if (pr.nastroj !== 'vyber' && pr.nastroj !== 'kalibrace') naplanovat();
      return;
    }
    if (a.typ === 'sablona') {
      if (!a.pohnuto && Math.hypot(px - a.sx, py - a.sy) < 4) return;
      a.pohnuto = true;
      const m = pr.mapa.mrizka;
      const zaklad = st.nahledSablon ?? pr.mapa.doplnky.sablony;
      st.nahledSablon = zaklad.map((x) => {
        if (x.id !== a.id) return x;
        if (a.jak === 'posun') {
          const [nx, ny] = prichytitPul(mx - a.offX, my - a.offY, e.altKey);
          return { ...x, x: nx, y: ny };
        }
        const dx = mx - x.x;
        const dy = my - x.y;
        let uhel = Math.atan2(dy, dx);
        if (x.tvar === 'ctverec' && !e.altKey) uhel = Math.round(uhel / (Math.PI / 2)) * (Math.PI / 2);
        else if (e.shiftKey) uhel = Math.round(uhel / (Math.PI / 12)) * (Math.PI / 12);
        let velikost = x.velikost;
        if (!(a.jak === 'nova' && pr.novaSablona?.pevna)) {
          const ft = pxNaStopy(Math.hypot(dx, dy), m);
          velikost = e.altKey ? Math.max(1, Math.round(ft)) : Math.max(5, Math.round(ft / 5) * 5);
        }
        return { ...x, uhel, velikost };
      });
      naplanovat();
      return;
    }
    if (a.typ === 'bodZony') {
      if (!a.pohnuto && Math.hypot(px - a.sx, py - a.sy) < 3) return;
      a.pohnuto = true;
      const [bx, by] = e.altKey ? [zaokr(mx), zaokr(my)] : prichytitPul(mx, my, false);
      st.nahledZon = (pr.mapa.doplnky.zony ?? []).map((z) => {
        if (z.id !== a.id) return z;
        const body = [...z.body];
        body[a.i] = bx;
        body[a.i + 1] = by;
        return { ...z, body };
      });
      naplanovat();
      return;
    }
    if (a.typ === 'efekt') {
      if (!a.pohnuto && Math.hypot(px - a.sx, py - a.sy) < 3) return;
      a.pohnuto = true;
      const m = pr.mapa.mrizka;
      st.nahledEfektu = (pr.mapa.doplnky.efekty ?? []).map((x) => {
        if (x.id !== a.id) return x;
        let nx = mx - a.offX;
        let ny = my - a.offY;
        if (!e.altKey && !(pr.mapa.doplnky.svet && !m.zapnuta)) [nx, ny] = prichytit(nx, ny, x.velikost, m);
        return { ...x, x: zaokr(nx), y: zaokr(ny) };
      });
      naplanovat();
      return;
    }
    if (a.typ === 'bodTrasy') {
      if (!a.pohnuto && Math.hypot(px - a.sx, py - a.sy) < 3) return;
      a.pohnuto = true;
      const t = pr.mapa.doplnky.trasa;
      if (t) st.nahledTrasy = { ...t, body: t.body.map((b, i) => (i === a.i ? { ...b, x: zaokr(mx), y: zaokr(my) } : b)) };
      naplanovat();
      return;
    }
    if (a.typ === 'pravitko') {
      naplanovat();
      return;
    }
    if (a.typ === 'posun') {
      if (!a.pohnuto && Math.hypot(px - a.sx, py - a.sy) >= 3) a.pohnuto = true;
      zmenitKameru({ ...st.kamera, x: a.kx + px - a.sx, y: a.ky + py - a.sy });
      return;
    }
    if (a.typ === 'bodSteny') {
      if (!a.pohnuto && Math.hypot(px - a.sx, py - a.sy) < 3) return;
      a.pohnuto = true;
      const krome = new Set(a.ids.map((x) => `${x.id}:${x.i}`));
      const [nx, ny] = prichytitBodZdi(mx, my, e.altKey, krome);
      const mapaId = new Map(a.ids.map((x) => [x.id, x.i] as const));
      st.nahledSten = pr.mapa.steny.map((w) => {
        if (!mapaId.has(w.id)) return w;
        const body = [...w.body] as Stena['body'];
        for (const q of a.ids) {
          if (q.id !== w.id) continue;
          body[q.i * 2] = nx;
          body[q.i * 2 + 1] = ny;
        }
        return { ...w, body };
      });
      naplanovat();
      return;
    }
    if (a.typ === 'zeton') {
      // pravé tlačítko během tažení = zastávka (tlačítko přibylo k levému → pointermove s button 2)
      if (e.button === 2 && (e.buttons & 2) && a.pohnuto) {
        zastavka(a);
        return;
      }
      if (!a.pohnuto && Math.hypot(px - a.sx, py - a.sy) < 3) return;
      const z = a.start.get(a.primarni)!;
      const t = pr.mapa.tokeny.find((x) => x.id === a.primarni);
      if (!a.pohnuto && t && !pr.mapa.doplnky.svet) {
        a.tazeni = zacitTazeni({ token: { ...t, x: z.x, y: z.y }, mapa: pr.mapa, diag: pr.diagonaly ?? '5', info: pr.infoPohybu?.(t) ?? { rychlost: t.rychlost || VYCHOZI_RYCHLOST, naTahu: false, ujito: 0 }, obchazet: predvolbyRef.current.obchazetZdi });
      }
      a.pohnuto = true;
      let nx = mx - a.offX;
      let ny = my - a.offY;
      const bezMrizky = pr.mapa.doplnky.svet && !pr.mapa.mrizka.zapnuta;
      if (!e.altKey && !bezMrizky && t) [nx, ny] = prichytit(nx, ny, t.velikost, pr.mapa.mrizka);
      a.dx = nx - z.x;
      a.dy = ny - z.y;
      if (a.tazeni) {
        posunoutTazeni(a.tazeni, zaokr(nx), zaokr(ny), e.ctrlKey || e.metaKey);
        if (t && !t.skryty) vysilatTazeni(stulZAdresy(), pr.mapa.id, a.tazeni.vykres);
        // dotyk: prst chvíli stojí na místě → zastávka
        if (e.pointerType === 'touch') {
          if (!a.drzeni || Math.hypot(px - a.drzeni.x, py - a.drzeni.y) > 8) {
            if (a.drzeni) clearTimeout(a.drzeni.t);
            a.drzeni = { x: px, y: py, t: window.setTimeout(() => {
              if (s.current.akce !== a) return;
              if (zastavka(a)) {
                try {
                  navigator.vibrate?.(10);
                } catch {
                  /* vibrace je jen doplněk a prohlížeč ji může odmítnout */
                }
              }
            }, 450) };
          }
        }
      }
      st.nahled = pr.mapa.tokeny.map((tk) => {
        const p0 = a.start.get(tk.id);
        return p0 ? { ...tk, x: zaokr(p0.x + a.dx), y: zaokr(p0.y + a.dy) } : tk;
      });
      const ted = performance.now();
      if (ted - a.odeslano > 250) {
        a.odeslano = ted;
        pr.onTokeny(st.nahled, false);
      }
      aktualizovatKurzor();
      naplanovat();
      return;
    }
    if (a.typ === 'ram' || a.typ === 'obdelnik') {
      a.x1 = mx;
      a.y1 = my;
      if (a.typ === 'ram') {
        const x0 = Math.min(a.x0, a.x1);
        const x1 = Math.max(a.x0, a.x1);
        const y0 = Math.min(a.y0, a.y1);
        const y1 = Math.max(a.y0, a.y1);
        const uvnitr = pr.mapa.tokeny.filter((t) => t.x >= x0 && t.x <= x1 && t.y >= y0 && t.y <= y1).map((t) => t.id);
        const vyber = [...new Set([...a.puvodni, ...uvnitr])];
        if (vyber.join() !== pr.vybrane.join()) pr.onVyber(vyber);
      }
      naplanovat();
      return;
    }
    if (a.typ === 'stetec') {
      const min = pr.mapa.mrizka.velikost * 0.25;
      const b = a.body;
      if (Math.hypot(mx - b[b.length - 2], my - b[b.length - 1]) >= min) b.push(zaokr(mx), zaokr(my));
      naplanovat();
    }
  };

  const onPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const st = s.current;
    const c = platnoRef.current;
    if (c?.hasPointerCapture(e.pointerId)) c.releasePointerCapture(e.pointerId);
    if (e.pointerType === 'touch') {
      st.dotyky.delete(e.pointerId);
      if (st.stipnuti) {
        if (!st.stipnuti.ids.includes(e.pointerId)) return;
        st.stipnuti = null;
        // zbylý prst plynule pokračuje v posunu
        const zbyly = [...st.dotyky.values()][0];
        st.akce = zbyly ? { typ: 'posun', sx: zbyly.x, sy: zbyly.y, kx: st.kamera.x, ky: st.kamera.y, pohnuto: true } : null;
        return;
      }
      if (st.ignorovanyDotyk === e.pointerId) {
        st.ignorovanyDotyk = null;
        return;
      }
      if (st.cekajici?.v.pointerId === e.pointerId) {
        if (e.type === 'pointercancel') {
          st.cekajici = null;
          clearTimeout(st.casDotyku);
          return;
        }
        potvrditDotyk(); // klepnutí
      }
    }
    const a = st.akce;
    if (!a) return;
    st.akce = null;
    const pr = propsRef.current;
    const [px, py] = souradnice(e);
    const [mx, my] = naMapu(st.kamera, px, py);
    if (a.typ === 'sablona') {
      if (st.nahledSablon && (a.pohnuto || a.jak === 'nova')) pr.onSablony?.(st.nahledSablon);
      st.nahledSablon = null;
    } else if (a.typ === 'bodTrasy') {
      if (a.pohnuto && st.nahledTrasy) pr.onTrasa?.(st.nahledTrasy);
      st.nahledTrasy = null;
    } else if (a.typ === 'bodZony') {
      if (a.pohnuto && st.nahledZon) pr.onZony?.(st.nahledZon);
      st.nahledZon = null;
    } else if (a.typ === 'efekt') {
      if (a.pohnuto && st.nahledEfektu) pr.onEfekty?.(st.nahledEfektu);
      st.nahledEfektu = null;
    } else if (a.typ === 'bodSteny') {
      if (a.pohnuto && st.nahledSten) {
        // úsečky zkrácené na nulovou délku zahoď
        pr.onSteny(st.nahledSten.filter((w) => Math.hypot(w.body[2] - w.body[0], w.body[3] - w.body[1]) > 0.5));
      } else if (!a.pohnuto) {
        st.retez = [a.x0, a.y0];
        st.bodZdi = st.retez;
      }
      st.nahledSten = null;
    } else if (a.typ === 'posun') {
      if (a.vyprazdnit && !a.pohnuto && pr.vybrane.length) pr.onVyber([]);
    } else if (a.typ === 'zeton') {
      if (a.drzeni) clearTimeout(a.drzeni.t);
      const t = pr.mapa.tokeny.find((x) => x.id === a.primarni);
      if (a.pohnuto && st.nahled && (a.dx !== 0 || a.dy !== 0)) {
        const presun: PresunZetonu | undefined = a.tazeni ? { tokenId: a.primarni, trasa: trasaTazeni(a.tazeni), policek: a.tazeni.policek, vykres: a.tazeni.vykres } : undefined;
        pr.onTokeny(st.nahled, true, presun);
      } else if (a.tazeni && a.pohnuto && t && !t.skryty) ukoncitVysilani(stulZAdresy(), pr.mapa.id, null);
      st.nahled = null;
    } else if (a.typ === 'pravitko') {
      // stisk – táhnutí – puštění = jedna úsečka (jako dřív); klikání = rohy, dvojklik / Enter = konec
      const p = st.pravitko;
      if (p && a.novy && Math.hypot(px - a.sx, py - a.sy) > 6) {
        p.body.push(p.konec);
        p.aktivni = false;
      }
    } else if (a.typ === 'obdelnik') {
      const w = Math.abs(a.x1 - a.x0);
      const h = Math.abs(a.y1 - a.y0);
      if (w * st.kamera.zoom >= 3 && h * st.kamera.zoom >= 3) {
        if (a.ucel === 'kalibrace') pr.onKalibrace(a.x0, a.y0, a.x1, a.y1);
        else
          pr.onTah({
            typ: a.ucel,
            tvar: 'obdelnik',
            body: [zaokr(Math.min(a.x0, a.x1)), zaokr(Math.min(a.y0, a.y1)), zaokr(Math.max(a.x0, a.x1)), zaokr(Math.max(a.y0, a.y1))],
          });
      }
    } else if (a.typ === 'stetec') {
      const b = a.body;
      if (Math.hypot(mx - b[b.length - 2], my - b[b.length - 1]) > 1) b.push(zaokr(mx), zaokr(my));
      pr.onTah({ typ: a.ucel, tvar: 'stetec', body: b, polomer: zaokr(pr.polomerStetce * pr.mapa.mrizka.velikost) });
    }
    aktualizovatKurzor();
    naplanovat();
  };

  /** Dokončí pravítko (dvojklik, Enter): živý konec se stane posledním bodem, měření zůstane vidět. */
  const ukoncitPravitko = () => {
    const p = s.current.pravitko;
    if (!p || !p.aktivni) return;
    const posl = p.body[p.body.length - 1];
    if (Math.abs(posl[0] - p.konec[0]) > 0.5 || Math.abs(posl[1] - p.konec[1]) > 0.5) p.body.push(p.konec);
    p.aktivni = false;
    if (p.body.length < 2) s.current.pravitko = null;
    naplanovat();
  };

  const uzavritMnohouhelnik = () => {
    const st = s.current;
    const pr = propsRef.current;
    const b = st.mnohouhelnik;
    st.mnohouhelnik = [];
    if (b.length >= 6) pr.onTah({ typ: pr.nastroj === 'zakrytMnohouhelnik' ? 'zakryt' : 'odkryt', tvar: 'mnohouhelnik', body: b });
    naplanovat();
  };

  /** Kolečko: touchpad dvěma prsty posouvá, sevření a kolečko myši přibližují (viz navigace.ts). */
  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    zrusitAnimaci();
    const st = s.current;
    const [px, py] = souradnice(e);
    const a = detektor.current.vyhodnotit(e, predvolbyRef.current.kolecko);
    if (a.typ === 'posun') zmenitKameru({ ...st.kamera, x: st.kamera.x - a.dx, y: st.kamera.y - a.dy });
    else zmenitKameru(zoomKolem(st.kamera, px, py, a.faktor));
  };

  useEffect(() => {
    const c = platnoRef.current;
    if (!c) return;
    c.addEventListener('wheel', onWheel, { passive: false });
    // Safari: sevření na touchpadu Macu chodí jako gesture* (ne jako wheel s ctrlKey); na iPadu ho řeší dotyky
    let meritko = 1;
    type Gesto = Event & { scale: number; clientX: number; clientY: number };
    const gStart = (e: Event) => {
      e.preventDefault();
      meritko = 1;
    };
    const gZmena = (e: Event) => {
      e.preventDefault();
      if (s.current.dotyky.size > 0) return;
      const g = e as Gesto;
      const f = g.scale / meritko;
      meritko = g.scale;
      const [px, py] = souradnice(g);
      zmenitKameru(zoomKolem(s.current.kamera, px, py, f));
    };
    c.addEventListener('gesturestart', gStart);
    c.addEventListener('gesturechange', gZmena);
    return () => {
      c.removeEventListener('wheel', onWheel);
      c.removeEventListener('gesturestart', gStart);
      c.removeEventListener('gesturechange', gZmena);
      zrusitAnimaci();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // mezerník = posun, Enter/Esc pro mnohoúhelník
  useEffect(() => {
    const vPoli = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
    };
    const dolu = (e: KeyboardEvent) => {
      if (vPoli(e)) return;
      if (e.key === 'Control' || e.key === 'Meta') ctrlTazeni(true);
      if (klavesaTazeni(e)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }
      const pv = s.current.pravitko;
      if (propsRef.current.nastroj === 'pravitko' && pv) {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopImmediatePropagation();
          s.current.pravitko = null;
          naplanovat();
          return;
        }
        if (pv.aktivni && e.key === 'Enter') {
          e.preventDefault();
          e.stopImmediatePropagation();
          ukoncitPravitko();
          return;
        }
        if (pv.aktivni && (e.key === 'Backspace' || e.key === 'Delete')) {
          e.preventDefault();
          e.stopImmediatePropagation();
          if (pv.body.length > 1) pv.body.pop();
          else s.current.pravitko = null;
          naplanovat();
          return;
        }
      }
      if (e.code === 'Space') {
        e.preventDefault();
        if (!s.current.mezernik) {
          s.current.mezernik = true;
          aktualizovatKurzor();
        }
      }
      const n = propsRef.current.nastroj;
      if (JE_ZED[n] && s.current.retez && (e.key === 'Escape' || e.key === 'Enter')) {
        e.preventDefault();
        e.stopImmediatePropagation();
        s.current.retez = null;
        naplanovat();
        return;
      }
      if (n === 'zona' && s.current.zona.length) {
        if (e.key === 'Enter') {
          e.preventDefault();
          e.stopImmediatePropagation();
          uzavritZonu();
        } else if (e.key === 'Escape') {
          e.preventDefault();
          e.stopImmediatePropagation();
          s.current.zona = [];
          naplanovat();
        } else if (e.key === 'Backspace' || e.key === 'Delete') {
          e.preventDefault();
          e.stopImmediatePropagation();
          s.current.zona = s.current.zona.slice(0, -2);
          naplanovat();
        }
        return;
      }
      if ((n === 'odkrytMnohouhelnik' || n === 'zakrytMnohouhelnik') && s.current.mnohouhelnik.length) {
        if (e.key === 'Enter') {
          e.preventDefault();
          uzavritMnohouhelnik();
        } else if (e.key === 'Escape') {
          e.preventDefault();
          e.stopImmediatePropagation();
          s.current.mnohouhelnik = [];
          naplanovat();
        } else if (e.key === 'Backspace') {
          e.preventDefault();
          s.current.mnohouhelnik = s.current.mnohouhelnik.slice(0, -2);
          naplanovat();
        }
      }
    };
    const nahoru = (e: KeyboardEvent) => {
      if (e.key === 'Control' || e.key === 'Meta') ctrlTazeni(false);
      if (e.code === 'Space') {
        s.current.mezernik = false;
        aktualizovatKurzor();
      }
    };
    const rozostreni = () => {
      s.current.mezernik = false;
      aktualizovatKurzor();
    };
    window.addEventListener('keydown', dolu, true);
    window.addEventListener('keyup', nahoru);
    window.addEventListener('blur', rozostreni);
    return () => {
      window.removeEventListener('keydown', dolu, true);
      window.removeEventListener('keyup', nahoru);
      window.removeEventListener('blur', rozostreni);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // „↩ Vrátit pohyb“: vybraný jeden žeton, který stojí v cíli zapamatovaného přesunu
  const jedenVybrany = props.vybrane.length === 1 && props.onVratitPohyb && !props.nahledHracu ? props.mapa.tokeny.find((t) => t.id === props.vybrane[0]) : undefined;
  const vratitPohyb = jedenVybrany && posledniPohybZetonu(props.mapa.id, jedenVybrany) ? jedenVybrany : null;

  return (
    <div className="me-platno-obal" ref={obalRef}>
      <div className="me-platno-video" ref={videoRef} aria-hidden />
      <canvas
        ref={platnoRef}
        className="me-platno"
        tabIndex={0}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onPointerLeave={() => {
          s.current.mys = null;
          s.current.bodZdi = s.current.retez ? s.current.bodZdi : null;
          if (s.current.najety) {
            s.current.najety = null;
            aktualizovatKurzor();
          }
          naplanovat();
        }}
        onDoubleClick={() => {
          const n = propsRef.current.nastroj;
          if (n === 'odkrytMnohouhelnik' || n === 'zakrytMnohouhelnik') uzavritMnohouhelnik();
          if (n === 'zona') uzavritZonu();
          if (n === 'pravitko') ukoncitPravitko();
          if (JE_ZED[n]) {
            s.current.retez = null;
            naplanovat();
          }
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          const a = s.current.akce;
          if (a?.typ === 'zeton' && a.pohnuto) zastavka(a);
        }}
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes(MIME_ZETON)) {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'copy';
          }
        }}
        onDrop={(e) => {
          const data = e.dataTransfer.getData(MIME_ZETON);
          if (!data) return;
          e.preventDefault();
          const [px, py] = souradnice(e);
          const [mx, my] = naMapu(s.current.kamera, px, py);
          propsRef.current.onDrop(data, mx, my);
        }}
      />
      {vratitPohyb && (
        <button type="button" className="me-vratit-pohyb" onClick={() => props.onVratitPohyb?.(vratitPohyb.id)} title={`Vrátit ${vratitPohyb.nazev} na začátek posledního přesunu`}>
          ↩ Vrátit pohyb <small>{vratitPohyb.nazev}</small>
        </button>
      )}
      {props.nastroj === 'pravitko' && (
        <button
          type="button"
          className={`me-mereni-tv ${predvolby.mereniNaTv ? 'zap' : ''}`}
          aria-pressed={predvolby.mereniNaTv}
          onClick={() => {
            setPredvolby({ mereniNaTv: !predvolby.mereniNaTv });
            naplanovat();
          }}
          title="Ukázat měření pravítkem i na televizi"
        >
          📺 Měření na TV: {predvolby.mereniNaTv ? 'zapnuto' : 'vypnuto'}
        </button>
      )}
      <div className="me-navigace" ref={navigaceRef}>
        {props.mapa.podklad.sirka > 0 && (
          <Minimapa
            podklad={props.mapa.podklad}
            odberRef={minimapaOdber}
            pocatecni={stavMinimapy()}
            rozbalena={predvolby.minimapa}
            onRozbalit={(v) => setPredvolby({ minimapa: v })}
            naTv={props.naTv}
            onNaStred={(x, y) => props.apiRef.current?.naStred(x, y)}
            onZameritTv={props.onZameritTv}
            onCelaMapaTv={props.onCelaMapaTv}
            tvJeCela={!props.mapa.pohled}
          />
        )}
        <div className="me-navigace-radek">
          {(predvolby.sipky === 'zap' || (predvolby.sipky === 'auto' && dotykove)) && (
            <div className="me-sipky" role="group" aria-label="Posun mapy">
              {(
                [
                  ['nahoru', 0, -1, '↑', 'Posunout nahoru'],
                  ['vlevo', -1, 0, '←', 'Posunout doleva'],
                  ['vpravo', 1, 0, '→', 'Posunout doprava'],
                  ['dolu', 0, 1, '↓', 'Posunout dolů'],
                ] as const
              ).map(([k, dx, dy, znak, text]) => (
                <button key={k} type="button" className={`me-sipka ${k}`} title={text} aria-label={text} onClick={() => posunoutPohled((dx * s.current.w) / 2, (dy * s.current.h) / 2, true)}>
                  {znak}
                </button>
              ))}
            </div>
          )}
          <div className="me-zoom">
            <button type="button" title="Oddálit (−)" aria-label="Oddálit" onClick={() => props.apiRef.current?.zoom(1 / 1.25)}>
              <Ikona jmeno="minus" velikost={16} />
            </button>
            <button type="button" className="me-zoom-text" title="Přizpůsobit (F)" onClick={prizpusobitTed}>
              {zoomText}
            </button>
            <button type="button" title="Přiblížit (+)" aria-label="Přiblížit" onClick={() => props.apiRef.current?.zoom(1.25)}>
              <Ikona jmeno="plus" velikost={16} />
            </button>
            <button type="button" className="me-zoom-oddelene" title="Přizpůsobit mapu oknu (F)" aria-label="Přizpůsobit mapu oknu" onClick={prizpusobitTed}>
              <Ikona jmeno="prizpusobit" velikost={15} />
            </button>
            <button
              type="button"
              className={`me-zoom-oddelene ${nastaveni ? 'aktivni' : ''}`}
              title="Ovládání mapy: kolečko, touchpad, šipky, přehled"
              aria-label="Ovládání mapy"
              aria-expanded={nastaveni}
              onClick={() => setNastaveni((v) => !v)}
            >
              ⚙
            </button>
          </div>
        </div>
        {nastaveni && (
          <div className="me-nav-nastaveni" role="dialog" aria-label="Ovládání mapy">
            <div className="me-nav-nadpis">Ovládání mapy</div>
            <VolbaNavigace<RezimKolecka>
              popisek="Kolečko / touchpad"
              hodnota={predvolby.kolecko}
              volby={[
                ['auto', 'Automaticky'],
                ['posun', 'Posouvá'],
                ['zoom', 'Přibližuje'],
              ]}
              onZmena={(v) => setPredvolby({ kolecko: v })}
            />
            <p className="me-nav-pozn">
              {predvolby.kolecko === 'auto'
                ? 'Touchpad: dva prsty posouvají, roztažení prstů přibližuje. Kolečko myši přibližuje.'
                : predvolby.kolecko === 'posun'
                  ? 'Kolečko i touchpad posouvají mapu. Přiblížíš s Ctrl (⌘) nebo roztažením prstů.'
                  : 'Kolečko i touchpad přibližují kolem kurzoru. Posun: tažení po prázdné ploše.'}
            </p>
            <VolbaNavigace<RezimSipek>
              popisek="Šipky na obrazovce"
              hodnota={predvolby.sipky}
              volby={[
                ['auto', 'Na dotyku'],
                ['zap', 'Vždy'],
                ['vyp', 'Nikdy'],
              ]}
              onZmena={(v) => setPredvolby({ sipky: v })}
            />
            <label className="me-nav-zatrzitko">
              <input type="checkbox" checked={predvolby.minimapa} onChange={(e) => setPredvolby({ minimapa: e.target.checked })} /> Přehled mapy (minimapa)
            </label>
            <div className="me-nav-nadpis">Měření a pohyb</div>
            {props.onDiagonaly && (
              <label className="me-nav-vyber">
                <span>Měření vzdáleností</span>
                <select value={props.diagonaly ?? '5'} onChange={(e) => props.onDiagonaly?.(e.target.value as PravidlaBoje['diagonaly'])}>
                  {ZPUSOBY_MERENI.map((d) => (
                    <option key={d} value={d}>
                      {NAZVY_MERENI[d]}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className="me-nav-zatrzitko">
              <input type="checkbox" checked={predvolby.obchazetZdi} onChange={(e) => setPredvolby({ obchazetZdi: e.target.checked })} /> Trasa obchází zdi
            </label>
            <label className="me-nav-zatrzitko">
              <input type="checkbox" checked={predvolby.mereniNaTv} onChange={(e) => setPredvolby({ mereniNaTv: e.target.checked })} /> Ukázat měření na TV (pravítko M)
            </label>
            <p className="me-nav-pozn">Při tažení žetonu: Mezerník nebo pravé tlačítko = bod trasy, Backspace = zpět o bod, Esc = zrušit, Ctrl = rovně skrz zeď, Alt = bez přichytávání. Na dotyku bod trasy přidáš podržením prstu.</p>
            <p className="me-nav-pozn">Tažení po prázdné ploše posouvá mapu, Shift + tažení vybírá rámečkem. Šipky na klávesnici posouvají, když nic není vybrané.</p>
          </div>
        )}
      </div>
    </div>
  );
}

function VolbaNavigace<T extends string>({ popisek, hodnota, volby, onZmena }: { popisek: string; hodnota: T; volby: [T, string][]; onZmena: (v: T) => void }) {
  return (
    <div className="me-nav-volba" role="radiogroup" aria-label={popisek}>
      <span>{popisek}</span>
      <div>
        {volby.map(([v, text]) => (
          <button key={v} type="button" role="radio" aria-checked={hodnota === v} className={hodnota === v ? 'aktivni' : ''} onClick={() => onZmena(v)}>
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Popisek vzdálenosti: bojová mapa v políčkách a stopách (5e), mapa světa v mílích a dnech cesty (D&D 2024). */
function popisVzdalenosti(dx: number, dy: number, mapa: Mapa, tempa: boolean): string[] {
  if (mapa.doplnky.svet) {
    const mil = vzdalenostMil(dx, dy, mapa.mrizka, mapa.doplnky);
    const radky = [`${textMil(mil)} · ${textCesty(mil)}`];
    if (tempa) {
      const [pomale, , rychle] = TEMPA;
      radky.push(`pomalým tempem ${textDni(mil / pomale.mil)} · rychlým ${textDni(mil / rychle.mil)}`);
    }
    return radky;
  }
  const m = mapa.mrizka;
  const pole = vzdalenostPolicek(dx, dy, m);
  return [`${pole} ${pole === 1 ? 'pole' : pole >= 2 && pole <= 4 ? 'pole' : 'polí'} · ${(pole * m.stopy).toLocaleString('cs-CZ')} ft`];
}

/** Délka lomené čáry v mílích (mapa světa). */
function milTrasy(trasa: Bod[], mapa: Mapa): number {
  let mil = 0;
  for (let i = 1; i < trasa.length; i++) mil += vzdalenostMil(trasa[i][0] - trasa[i - 1][0], trasa[i][1] - trasa[i - 1][1], mapa.mrizka, mapa.doplnky);
  return mil;
}

function stitek(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, barva: string) {
  ctx.save();
  ctx.font = '600 12px Inter, system-ui, sans-serif';
  const w = ctx.measureText(text).width + 14;
  zaoblenyObdelnik(ctx, x - w / 2, y - 11, w, 22, 11);
  ctx.fillStyle = 'rgba(13,11,9,0.9)';
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = barva;
  ctx.stroke();
  ctx.fillStyle = barva;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y + 0.5);
  ctx.restore();
}
