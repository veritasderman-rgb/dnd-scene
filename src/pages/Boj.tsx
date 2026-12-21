import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, ChybaApi, ulozitPin } from '../api';
import { hodKostkou, rozebratAkci, textModifikatoru } from '../bestiar';
import type { DruhHodu } from '../bestiar/Statblok';
import HorniLista from '../spolecne/HorniLista';
import { useStul } from '../ovladac/useStul';
import { odebratStavyVyprselych } from '../ovladac/vyprsele';
import { normalizovatMapu } from '../mapa/tokeny';
import { napomer } from '../mapa/kamera';
import { polozkaNaTahu, serazenaIniciativa } from '../mapa/stavy';
import { zasazeneTokeny } from '../mapa/doplnky';
import { Ukladac, type KlicMapy, type Planovani } from '../mapa/ukladani';
import { novyOdpocet, posunoutTah } from '../odpocty';
import type { Iniciativa, Mapa, Nepritel, Odpocet, PolozkaIniciativy, PolozkaStatbloku, PravidlaBoje, SablonaDosahu, StavBoje, Stav, TahBoje, Token, Udalost } from '../types';
import UkoncitBoj from '../boj/UkoncitBoj';
import PlatnoBoje, { type ApiPlatnaBoje } from '../boj/PlatnoBoje';
import SloupecIniciativy from '../boj/SloupecIniciativy';
import PanelTahu, { type HodPj } from '../boj/PanelTahu';
import Klavesnice, { type RezimKlavesnice } from '../boj/Klavesnice';
import StavKouzlo, { type VolbaStavu } from '../boj/StavKouzlo';
import PlosneKouzlo, { PRESETY_AOE } from '../boj/PlosneKouzlo';
import { odhalit } from '../boj/odhaleni';
import ZahajeniBoje, { hodIniciativy, polozkaBezZetonu, polozkaZeZetonu, seraditPolozky, zetonNepritele } from '../boj/ZahajeniBoje';
import { polickaText, posouditPohybSeZdmi } from '../boj/dosah';
import {
  BARVY_KRYTU, TEXT_KRYTU, dosahTahu, odebratStav as odebratStavZetonu, odpoctyBezStavu, popsatCile, prekryvTahu, pridatStavy,
  rychlostNepritele, sestavitBojovniky, ukoncitKoncentraci, vratitZivoty, zmenitZivoty, type Bojovnik, type ZalohaZivotu,
} from '../boj/model';
import { delkaTrasy, maxPohyb, novyTah, posouditTrasu } from '../boj/vzdalenost';
import { idPohybu, posledniPohybZetonu, textTazeni, ukoncitVysilani, zapamatovatPohyb, zapomenoutPohyb } from '../mapa/tazeni';
import type { InfoPohybu } from '../mapa/tazeni';
import type { PresunZetonu } from '../mapa/PlatnoEditoru';
import '../boj/boj.css';
import { chcePrihlaseni } from '../api';
import { obrazekProTv } from '../bestiar/ilustrace';
import { nepritelZBestie } from '../bestiar/zBestie';
import PridatZBestiare, { type ZdrojBestiare } from '../boj/PridatZBestiare';
import { PrihlaseniVyzva } from '../spolecne/Prihlaseni';

const KLICE_MAPY: KlicMapy[] = ['nazev', 'mrizka', 'mlha', 'tokeny', 'pohled', 'steny', 'dynamika', 'doplnky'];
const ID_AOE = 'boj-aoe';

interface Toast {
  id: number;
  text: string;
  druh: 'info' | 'chyba' | 'varovani';
  zpet?: () => void;
}

interface Volby {
  preskakovatMrtve: boolean;
  efektyNaTv: boolean;
}

function nacistVolby(): Volby {
  try {
    const v = JSON.parse(localStorage.getItem('dnd-boj-volby') || '{}') as Partial<Volby>;
    return { preskakovatMrtve: v.preskakovatMrtve !== false, efektyNaTv: v.efektyNaTv !== false };
  } catch { // localStorage může být nedostupný (soukromý režim), použije se výchozí hodnota
    return { preskakovatMrtve: true, efektyNaTv: true };
  }
}

function useMedia(dotaz: string) {
  const [v, setV] = useState(() => window.matchMedia(dotaz).matches);
  useEffect(() => {
    const m = window.matchMedia(dotaz);
    const f = () => setV(m.matches);
    m.addEventListener('change', f);
    return () => m.removeEventListener('change', f);
  }, [dotaz]);
  return v;
}

type Dialog =
  | { typ: 'klavesnice'; rezim: RezimKlavesnice; cile: string[]; aoe?: boolean }
  | { typ: 'stav'; cil: string }
  | { typ: 'pridat' }
  | { typ: 'bestiar' }
  | { typ: 'ukoncit' }
  | null;

/** Bojový režim pro PJ (iPad na šířku / počítač): iniciativa, mapa s pohybem a dosahem, panel tahu a vyhodnocení. */
export default function Boj({ id }: { id: string }) {
  const { stul, faze, online, zmenitStav, upravit, obnovit, opakovat, nastavitChybu } = useStul(id);
  const uzky = useMedia('(max-width: 759px) and (orientation: portrait)');
  const [toasty, setToasty] = useState<Toast[]>([]);
  const citac = useRef(0);
  const toast = useCallback((text: string, druh: Toast['druh'] = 'info', zpet?: () => void) => {
    const tid = ++citac.current;
    setToasty((t) => [...t.slice(-2), { id: tid, text, druh, zpet }]);
    setTimeout(() => setToasty((t) => t.filter((x) => x.id !== tid)), zpet ? 9000 : druh === 'chyba' ? 6000 : 3800);
  }, []);
  const chyba = useCallback((text: string, e?: unknown) => toast(e instanceof Error ? `${text}: ${e.message}` : text, 'chyba'), [toast]);
  useEffect(() => nastavitChybu((e) => chyba('Spojení se serverem selhalo', e)), [nastavitChybu, chyba]);

  const [volby, setVolby] = useState<Volby>(nacistVolby);
  const zmenitVolby = (v: Partial<Volby>) => {
    const n = { ...volby, ...v };
    setVolby(n);
    localStorage.setItem('dnd-boj-volby', JSON.stringify(n));
  };

  /* ------------------------------------------------------------------ mapa */
  // mapa z odkazu (?mapa=…) z mapového editoru, jinak ta, která je na TV
  const [mapaVolba, setMapaVolba] = useState<number | null>(() => {
    const m = Number(new URLSearchParams(location.search).get('mapa'));
    return Number.isFinite(m) && m > 0 ? m : null;
  });
  const mapaId = stul ? (mapaVolba != null && stul.mapy.some((m) => m.id === mapaVolba) ? mapaVolba : null) ?? (stul.stav.mapa && stul.mapy.some((m) => m.id === stul.stav.mapa) ? stul.stav.mapa : stul.mapy[0]?.id ?? null) : null;
  const [mapa, setMapaStav] = useState<Mapa | null>(null);
  const mapaRef = useRef<Mapa | null>(null);
  const setMapa = useCallback((m: Mapa | null) => {
    mapaRef.current = m;
    setMapaStav(m);
  }, []);
  const ukladac = useRef<Ukladac | null>(null);
  const verzeMapy = useRef(0);
  const platnoApi = useRef<ApiPlatnaBoje | null>(null);
  const chybaRef = useRef(chyba);
  chybaRef.current = chyba;

  useEffect(() => {
    ukladac.current?.dokoncit();
    ukladac.current = null;
    setMapa(null);
    if (mapaId == null) return;
    let zruseno = false;
    api.mapa(mapaId).then((m) => {
      if (zruseno) return;
      verzeMapy.current = m.verze;
      ukladac.current = new Ukladac(mapaId, api.zmenitMapu, (v) => { verzeMapy.current = Math.max(verzeMapy.current, v); }, (e) => chybaRef.current('Změnu mapy se nepodařilo uložit', e));
      setMapa(normalizovatMapu(m));
    }).catch((e) => !zruseno && chybaRef.current('Mapu se nepodařilo načíst', e));
    return () => {
      zruseno = true;
    };
  }, [mapaId, setMapa]);

  useEffect(() => () => ukladac.current?.dokoncit(), []);

  // změny mapy z jiných zařízení (editor, telefony hráčů)
  const prevzit = useCallback((n: Mapa) => {
    const m = mapaRef.current;
    const u = ukladac.current;
    if (!m || !u || n.id !== m.id || n.verze <= verzeMapy.current) return;
    verzeMapy.current = n.verze;
    const nn = normalizovatMapu(n);
    const out: Mapa = { ...m, podklad: nn.podklad, verze: nn.verze };
    for (const k of KLICE_MAPY) if (!u.chraneny(k)) (out as unknown as Record<string, unknown>)[k] = nn[k];
    setMapa(out);
  }, [setMapa]);
  const posledniVerzeStolu = useRef(-1);
  useEffect(() => {
    if (!stul || mapaId == null) return;
    if (stul.aktivniMapa && stul.aktivniMapa.id === mapaId) prevzit(stul.aktivniMapa);
    else if (stul.verze !== posledniVerzeStolu.current) {
      const t = setTimeout(() => api.mapa(mapaId).then(prevzit).catch((err) => console.warn('Obnovení mapy boje selhalo', err)), 150);
      posledniVerzeStolu.current = stul.verze;
      return () => clearTimeout(t);
    }
    posledniVerzeStolu.current = stul.verze;
  }, [stul, mapaId, prevzit]);

  const zapsatMapu = useCallback(<K extends KlicMapy>(klic: K, hodnota: Mapa[K], plan: Planovani = { jak: 'hned' }) => {
    const m = mapaRef.current;
    if (!m || !ukladac.current) return;
    setMapa({ ...m, [klic]: hodnota });
    ukladac.current.naplanovat(klic, hodnota, plan);
  }, [setMapa]);
  const zapsatTokeny = useCallback((tokeny: Token[]) => zapsatMapu('tokeny', tokeny), [zapsatMapu]);

  /* ------------------------------------------------------------------ odvozené */
  const stav: Stav | null = stul?.stav ?? null;
  const ini = stav?.iniciativa ?? null;
  const boj: StavBoje | null = stav?.boj ?? null;
  const bojovnici = useMemo(() => (stul && ini ? sestavitBojovniky(ini, mapa, stul.nepratele, stul.hraci) : []), [stul, ini, mapa]);
  const polozkaTahu = ini ? polozkaNaTahu(ini) : null;
  const aktivni = (polozkaTahu && bojovnici.find((b) => b.p.id === polozkaTahu.id)) || null;
  const tah: TahBoje | null = boj?.tah && aktivni && boj.tah.polozkaId === aktivni.p.id ? boj.tah : null;
  const pravidla: PravidlaBoje = boj?.pravidla ?? { diagonaly: '5', hlidatPohyb: 'varovat', hraciJenNaTahu: false, ukazatDosahNaTv: true };
  const ctx = useRef({ stul, ini, boj, aktivni, tah, mapa, bojovnici, volby });
  ctx.current = { stul, ini, boj, aktivni, tah, mapa, bojovnici, volby };

  const zapsatBoj = useCallback((zmena: Partial<StavBoje>, dalsi: Partial<Stav> = {}) => {
    const b = ctx.current.boj;
    if (!b) return Promise.resolve();
    return zmenitStav({ boj: { ...b, ...zmena }, ...dalsi }).catch((e) => chyba('Nepodařilo se uložit boj', e));
  }, [zmenitStav, chyba]);
  const zapsatTah = useCallback((zmena: Partial<TahBoje>) => {
    const t = ctx.current.tah;
    if (!t) return;
    void zapsatBoj({ tah: { ...t, ...zmena } });
  }, [zapsatBoj]);
  const denik = useCallback((text: string, typ = 'boj') => { api.zapsatDenik(id, text, typ).catch((err) => console.warn('Zápis do deníku selhal', err)); }, [id]);
  const efekt = useCallback((u: Udalost) => { if (ctx.current.volby.efektyNaTv) api.udalost(id, u).catch((err) => console.warn('Efekt na TV se nepodařilo spustit', err)); }, [id]);

  // tah musí odpovídat položce na tahu (tah posunutý z ovladače / editoru → nový tah)
  const opraveno = useRef('');
  useEffect(() => {
    if (!ini?.zapnuta || !aktivni || !boj) return;
    if (mapaId != null && !mapa) return;
    const spatne = !boj.tah || boj.tah.polozkaId !== aktivni.p.id || (aktivni.t && boj.tah.tokenId !== aktivni.t.id);
    const klic = `${aktivni.p.id}|${aktivni.t?.id ?? ''}`;
    if (!spatne || opraveno.current === klic) return;
    opraveno.current = klic;
    void zapsatBoj({ tah: novyTah(aktivni.p.id, aktivni.t) });
  }, [ini?.zapnuta, aktivni, boj, mapa, mapaId, zapsatBoj]);

  /* ------------------------------------------------------------------ cíl */
  const [vyber, setVyber] = useState<{ tah: string; cil: string | null } | null>(null);
  const klicTahu = tah ? `${ini?.kolo ?? 0}|${tah.polozkaId}` : '';
  const cilId = tah && vyber?.tah === klicTahu ? vyber.cil : (tah?.cil ? bojovnici.find((b) => b.t?.id === tah.cil)?.p.id ?? null : null);
  const cil = cilId ? bojovnici.find((b) => b.p.id === cilId) ?? null : null;
  const vybratCil = (b: Bojovnik) => {
    if (!tah) return;
    if (aktivni && b.p.id === aktivni.p.id) return;
    const nove = cilId === b.p.id ? null : b.p.id;
    setVyber({ tah: klicTahu, cil: nove });
    zapsatTah({ cil: nove ? b.t?.id ?? null : null });
  };
  /** bojovník s rozbalenou kartou úprav v levém sloupci */
  const [otevreny, setOtevreny] = useState<string | null>(null);
  const klepnutiNaZeton = (tokenId: string) => {
    const b = bojovnici.find((x) => x.t?.id === tokenId);
    if (!b) return;
    vybratCil(b);
    setOtevreny(b.p.id);
  };

  /* ------------------------------------------------------------------ dosah a překryv */
  const [aoe, setAoe] = useState<SablonaDosahu | null>(null);
  const [aoePolovina, setAoePolovina] = useState<Set<string>>(new Set());
  const [aoeNaTv, setAoeNaTv] = useState(false);
  const stopyNaPole = mapa?.mrizka.stopy || 5;
  const max = aktivni && mapa ? maxPohyb(aktivni.rychlost, mapa.mrizka, tah) : Math.floor((aktivni?.rychlost ?? 30) / 5);
  const dosah = useMemo(() => {
    if (!mapa || !boj || !tah || !aktivni?.t) return null;
    return dosahTahu(mapa, { ...boj, tah }, aktivni.t, aktivni.rychlost);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapa?.id, mapa?.steny, mapa?.mrizka, aktivni?.t?.x, aktivni?.t?.y, aktivni?.t?.velikost, aktivni?.rychlost, tah?.ujito, tah?.sprint, tah?.obtiznyTeren, tah?.polozkaId, pravidla.diagonaly]);
  const cile = useMemo(() => popsatCile(aktivni, bojovnici, mapa, pravidla.diagonaly), [aktivni, bojovnici, mapa, pravidla.diagonaly]);
  const prekryv = useMemo(() => {
    if (!mapa || !boj || !tah || !aktivni?.t) return null;
    const p = prekryvTahu(mapa, { ...boj, tah }, aktivni.t, aktivni.rychlost, dosah?.dosah ?? null, false);
    if (p && cil?.t && !aoe) {
      const info = cile.find((c) => c.b.p.id === cil.p.id);
      if (info) p.cil = { ax: aktivni.t.x, ay: aktivni.t.y, bx: cil.t.x, by: cil.t.y, barva: BARVY_KRYTU[info.kryt], popis: `${info.vzdalenost ?? '?'} ${info.vzdalenost === 1 ? 'pole' : 'polí'} · ${TEXT_KRYTU[info.kryt]}` };
    }
    return p;
  }, [mapa, boj, tah, aktivni, dosah, cil, cile, aoe]);
  const zasazene = useMemo(() => (aoe && mapa ? zasazeneTokeny(aoe, mapa.tokeny, mapa.mrizka, { steny: mapa.steny, sirka: mapa.podklad.sirka, vyska: mapa.podklad.vyska }) : []), [aoe, mapa]);
  const aoeZaZdi = useMemo(() => {
    if (!aoe || !mapa || !mapa.steny.length) return [];
    const ids = new Set(zasazene.map((t) => t.id));
    return zasazeneTokeny(aoe, mapa.tokeny, mapa.mrizka).filter((t) => !ids.has(t.id)).map((t) => t.nazev);
  }, [aoe, mapa, zasazene]);
  const zasazeneMnozina = useMemo(() => new Set(zasazene.map((t) => t.id)), [zasazene]);
  const barvyHracu = useMemo(() => new Map((stul?.hraci ?? []).map((h) => [String(h.id), h.barva])), [stul?.hraci]);

  /** Bojovník k žetonu (i mimo iniciativu – plošné kouzlo zasáhne kohokoli). */
  const bojovnikZetonu = useCallback((t: Token): Bojovnik => {
    const b = ctx.current.bojovnici.find((x) => x.t?.id === t.id);
    if (b) return b;
    const pseudo: PolozkaIniciativy = { id: `t:${t.id}`, nazev: t.nazev, hodnota: 0, tokenId: t.id, nepritelId: t.nepritelId ?? null, hrac: t.kategorie === 'hrac', skryta: t.skryty };
    return sestavitBojovniky({ zapnuta: true, kolo: 1, naTahu: 0, ukazatNaTv: false, polozky: [pseudo] }, { ...(ctx.current.mapa as Mapa), tokeny: [t] }, ctx.current.stul?.nepratele ?? [], ctx.current.stul?.hraci ?? [])[0];
  }, []);

  /* ------------------------------------------------------------------ pohyb */
  const infoPohybu = (t: Token): InfoPohybu => {
    const { tah: tt, aktivni: a } = ctx.current;
    const naTahu = Boolean(ini?.zapnuta && tt && a?.t?.id === t.id);
    const rychlost = naTahu && a ? a.rychlost : bojovnikZetonu(t).rychlost;
    return { rychlost, naTahu, ujito: naTahu && tt ? tt.ujito : 0, sprint: naTahu && tt ? tt.sprint : false, obtiznyTeren: naTahu && tt ? tt.obtiznyTeren : false };
  };

  const presun = (tokenId: string, x: number, y: number, mereni?: PresunZetonu) => {
    const m = mapaRef.current;
    if (!m) return;
    const t = m.tokeny.find((z) => z.id === tokenId);
    if (!t) return;
    const posunute = m.tokeny.map((z) => (z.id === tokenId ? { ...z, x, y } : z));
    const { tah: tt, aktivni: a, boj: bj } = ctx.current;
    // poslední přesun pro TV / telefony (nikdy u skrytého žetonu)
    const pohyb = mereni && !t.skryty ? { id: idPohybu(), mapaId: m.id, tokenId, trasa: mereni.trasa, text: textTazeni(mereni.policek, null, m.mrizka, mereni.vykres.zed) } : null;
    const hotovo = (naTahu: boolean, bodu: number) => {
      if (!mereni) return;
      zapamatovatPohyb(m.id, tokenId, { trasa: mereni.trasa, policek: mereni.policek, naTahu, bodu, vykres: mereni.vykres });
      if (pohyb) ukoncitVysilani(id, m.id, { ...mereni.vykres, id: pohyb.id });
    };
    if (ini?.zapnuta && tt && bj && a?.t?.id === tokenId) {
      const r = mereni
        ? { ...posouditTrasu(bj.pravidla, a.rychlost, m.mrizka, tt, mereni.trasa), zed: Boolean(mereni.vykres.zed) }
        : posouditPohybSeZdmi(bj.pravidla, a.rychlost, m.mrizka, tt, t, x, y, m.steny, m.podklad.sirka, m.podklad.vyska);
      const zbyva = maxPohyb(a.rychlost, m.mrizka, tt) - tt.ujito;
      if (bj.pravidla.hlidatPohyb !== 'vypnuto' && !r.povoleno) {
        toast(`Nad limit pohybu – zbývá ${polickaText(Math.max(0, zbyva))}`, 'varovani');
        if (mereni) ukoncitVysilani(id, m.id, null);
        setMapa({ ...m });
        return;
      }
      zapsatTokeny(posunute);
      void zapsatBoj(pohyb ? { tah: r.nove, pohyb } : { tah: r.nove });
      hotovo(true, r.nove.trasa.length - tt.trasa.length);
      if (r.prekroceno > 0 && bj.pravidla.hlidatPohyb === 'varovat') toast(`${a.nazev}: +${polickaText(r.prekroceno)} nad limit`, 'varovani');
      else if (r.zed) toast('Cesta vede přes zeď – počítám vzdušnou čarou', 'varovani');
      return;
    }
    zapsatTokeny(posunute);
    if (pohyb) void zapsatBoj({ pohyb });
    hotovo(false, 0);
  };

  /** ↩ Vrátit pohyb: zpět na začátek posledního přesunu (u žetonu na tahu se odečtou ušlá políčka). */
  const vratitPohyb = (tokenId: string) => {
    const m = mapaRef.current;
    if (!m) return;
    const t = m.tokeny.find((z) => z.id === tokenId);
    const p = posledniPohybZetonu(m.id, t);
    if (!t || !p) return;
    const [sx, sy] = p.trasa[0];
    zapsatTokeny(m.tokeny.map((z) => (z.id === tokenId ? { ...z, x: sx, y: sy } : z)));
    zapomenoutPohyb(m.id, tokenId);
    const tt = ctx.current.tah;
    if (p.naTahu && tt && tt.tokenId === tokenId) {
      zapsatTah({ ujito: Math.max(0, tt.ujito - p.policek), trasa: tt.trasa.length > p.bodu ? tt.trasa.slice(0, tt.trasa.length - p.bodu) : [[sx, sy]] });
    }
    toast(`${t.nazev}: pohyb vrácen`);
  };

  const vratitNaZacatek = () => {
    const m = mapaRef.current;
    const t = ctx.current.tah;
    const a = ctx.current.aktivni;
    if (!m || !t?.start || !a?.t) return;
    const start = t.start;
    zapsatTokeny(m.tokeny.map((z) => (z.id === a.t!.id ? { ...z, x: start.x, y: start.y } : z)));
    zapsatTah({ ujito: 0, trasa: [[start.x, start.y]] });
  };

  const pohybVycerpan = () => {
    const t = ctx.current.tah;
    const m = mapaRef.current;
    if (!t || !m) return;
    if (t.ujito < max) zapsatTah({ ujito: max });
    else zapsatTah({ ujito: delkaTrasy(t.trasa, m.mrizka, pravidla.diagonaly) });
  };

  /* ------------------------------------------------------------------ iniciativa */
  const zapsatIniciativu = useCallback((polozky: PolozkaIniciativy[], zmena: Partial<Iniciativa> = {}) => {
    const i = ctx.current.ini;
    if (!i) return;
    const naTahuId = polozkaNaTahu(i)?.id;
    const serazene = seraditPolozky(polozky);
    let naTahu = naTahuId ? serazene.findIndex((p) => p.id === naTahuId) : 0;
    if (naTahu < 0) naTahu = Math.min(i.naTahu, Math.max(0, serazene.length - 1));
    zmenitStav({ iniciativa: { ...i, polozky: serazene, naTahu, ...zmena } }).catch((e) => chyba('Iniciativu se nepodařilo uložit', e));
  }, [zmenitStav, chyba]);

  const zmenitPoradi = (ids: string[]) => {
    if (!ini) return;
    const podle = new Map(ini.polozky.map((p) => [p.id, p]));
    const stare = serazenaIniciativa(ini).map((p) => p.id);
    const nove = ids.map((x) => ({ ...podle.get(x)! }));
    // přesunutá položka = ta, jejíž sousedé se změnili nejvíc; dostane hodnotu souseda (shodné hodnoty drží pořadí v poli)
    const presunuta = ids.find((x, i) => stare.indexOf(x) !== i && Math.abs(stare.indexOf(x) - i) === Math.max(...ids.map((y, j) => Math.abs(stare.indexOf(y) - j))));
    const i = nove.findIndex((p) => p.id === presunuta);
    if (i >= 0) {
      const dalsi = nove[i + 1];
      const pred = nove[i - 1];
      if (dalsi) nove[i].hodnota = Math.min(dalsi.hodnota > (pred?.hodnota ?? Infinity) ? pred!.hodnota : dalsi.hodnota, pred?.hodnota ?? Infinity);
      else if (pred) nove[i].hodnota = Math.min(nove[i].hodnota, pred.hodnota);
      // ať je pole seřazené: všem pod přesunutou nesmí být víc než jí
      for (let j = i + 1; j < nove.length; j++) if (nove[j].hodnota > nove[j - 1].hodnota) nove[j].hodnota = nove[j - 1].hodnota;
    }
    const naTahuId = polozkaTahu?.id;
    const naTahu = Math.max(0, nove.findIndex((p) => p.id === naTahuId));
    zmenitStav({ iniciativa: { ...ini, polozky: nove, naTahu } }).catch((e) => chyba('Pořadí se nepodařilo uložit', e));
  };

  const hoditNepratelum = () => {
    if (!ini || !stul) return;
    zapsatIniciativu(ini.polozky.map((p) => (p.hrac ? p : { ...p, hodnota: hodIniciativy(stul.nepratele.find((n) => n.id === p.nepritelId)) })));
    toast('Nepřátelé hodili iniciativu znovu');
  };

  /* ------------------------------------------------------------------ přidání z bestiáře */
  /**
   * Přidá do boje `pocet` kusů nepřítele: žetony vedle sebe u středu pohledu PJ (HP, OČ a rychlost ze statbloku) a položky
   * iniciativy. Bestie ze základního bestiáře se nejdřív uloží mezi nepřátele dobrodružství (stejně jako to dělá Bestiář),
   * ať mají žetony statblok. Když boj běží, noví si hodí iniciativu a zařadí se podle ní – kdo je na tahu, se nemění.
   */
  const pridatZBestiare = async (zdroj: ZdrojBestiare, pocet: number, skryte: boolean): Promise<boolean> => {
    const s0 = ctx.current.stul;
    if (!s0) return false;
    let n: Nepritel;
    try {
      if ('nepritel' in zdroj) n = zdroj.nepritel;
      else {
        const uz = s0.nepratele.find((x) => x.zaklad === zdroj.bestie.klic && x.uprava === 'zaklad');
        if (uz) n = uz;
        else {
          const data = nepritelZBestie(await api.bestie(zdroj.bestie.klic));
          const r = await api.ulozitNepritele(id, data);
          const novy: Nepritel = { ...data, id: r.id };
          n = novy;
          upravit((s) => (s.nepratele.some((x) => x.id === novy.id) ? s : { ...s, nepratele: [...s.nepratele, novy] }));
          obnovit();
        }
      }
    } catch (e) {
      chyba('Nestvůru se nepodařilo přidat', e);
      return false;
    }
    // po čekání na server znovu aktuální stav (mezitím se mohl posunout tah nebo pohnout žeton)
    const i = ctx.current.ini;
    const m = mapaRef.current;
    if (!i) return false;
    const nepratele = [...(ctx.current.stul?.nepratele ?? []).filter((x) => x.id !== n.id), n];
    const r = platnoApi.current?.viditelny();
    const stred: [number, number] | null = r && m ? [Math.max(0, Math.min(m.podklad.sirka, r.x + r.sirka / 2)), Math.max(0, Math.min(m.podklad.vyska, r.y + r.vyska / 2))] : null;
    // „Stejní nepřátelé hází společně“ (volba ze zahájení boje) platí i pro posily
    const spolecne = localStorage.getItem('dnd-boj-skupiny') === '1';
    let spolecnyHod = spolecne ? i.polozky.find((p) => !p.hrac && p.nepritelId === n.id)?.hodnota ?? null : null;
    const nove: PolozkaIniciativy[] = [];
    let tokeny = m?.tokeny ?? [];
    for (let k = 0; k < pocet; k++) {
      let p: PolozkaIniciativy;
      if (m) {
        const t = { ...zetonNepritele(n, m, tokeny, stred), skryty: skryte };
        tokeny = [...tokeny, t];
        p = polozkaZeZetonu(t, nepratele);
      } else p = polozkaBezZetonu(n, [...i.polozky, ...nove]);
      if (spolecne) {
        if (spolecnyHod == null) spolecnyHod = p.hodnota;
        else p.hodnota = spolecnyHod;
      }
      nove.push(p);
    }
    if (m) zapsatTokeny(tokeny);
    if (i.zapnuta) zapsatIniciativu([...i.polozky, ...nove]);
    else zmenitStav({ iniciativa: { ...i, zapnuta: false, kolo: 1, naTahu: 0, polozky: seraditPolozky([...i.polozky, ...nove]) } }).catch((e) => chyba('Iniciativu se nepodařilo uložit', e));
    const kdo = `${pocet > 1 ? `${pocet}× ` : ''}${n.nazev}`;
    toast(i.zapnuta ? `Do boje: ${kdo} (iniciativa ${nove.map((p) => p.hodnota).join(', ')})${skryte && m ? ' – skrytě' : ''}` : `Přidáno do přípravy boje: ${kdo}${skryte && m ? ' – skrytě' : ''}`);
    if (i.zapnuta) denik(skryte && m ? `Do boje se přidali další nepřátelé (${pocet})` : `Do boje se přidal: ${kdo}`);
    return true;
  };

  /* ------------------------------------------------------------------ zahájení */
  const zacit = ({ ukazatNaTv, odhalit: odhalitSkryte }: { ukazatNaTv: boolean; odhalit: boolean }) => {
    if (!ini || !boj || !stul) return;
    let polozky = seraditPolozky(ini.polozky);
    if (!polozky.length) return;
    const m = mapaRef.current;
    let tokeny = m?.tokeny ?? [];
    if (m) {
      // rychlost a životy ze statbloku / bonusu hráče rovnou na žeton (ať je vidí i TV a server)
      const vBoji = new Set(polozky.map((p) => p.tokenId).filter(Boolean));
      let zmena = false;
      tokeny = m.tokeny.map((t) => {
        if (!vBoji.has(t.id)) return t;
        const n = t.nepritelId != null ? stul.nepratele.find((x) => x.id === t.nepritelId) : null;
        const r = t.rychlost ?? (t.kategorie === 'hrac' ? null : rychlostNepritele(n));
        const hp = t.hp ?? (t.hpMax ?? n?.staty?.hp ?? null);
        const hpMax = t.hpMax ?? n?.staty?.hp ?? null;
        if (r === (t.rychlost ?? null) && hp === t.hp && hpMax === t.hpMax) return t;
        zmena = true;
        return { ...t, rychlost: r ?? t.rychlost ?? null, hp, hpMax };
      });
      if (zmena) zapsatTokeny(tokeny);
    }
    if (odhalitSkryte) {
      // „Odhalit nepřátele na mapě“: skryté nepřátele v boji ukázat na mapě i v iniciativě na TV
      const o = odhalit(tokeny, polozky, polozky.filter((p) => !p.hrac).map((p) => ({ polozkaId: p.id, tokenId: p.tokenId })));
      polozky = o.polozky;
      if (m && o.tokeny.some((t, i) => t !== tokeny[i])) {
        tokeny = o.tokeny;
        zapsatTokeny(tokeny);
      }
    }
    const prvni = polozky[0];
    const tok = prvni.tokenId ? tokeny.find((t) => t.id === prvni.tokenId) ?? null : null;
    opraveno.current = `${prvni.id}|${tok?.id ?? ''}`;
    zmenitStav({
      iniciativa: { ...ini, zapnuta: true, kolo: 1, naTahu: 0, polozky },
      boj: { ...boj, tah: novyTah(prvni.id, tok) },
      ...(ukazatNaTv && m ? { rezim: 'mapa' as const, mapa: m.id } : {}),
    }).catch((e) => chyba('Boj se nepodařilo zahájit', e));
    denik(`Boj začal: ${polozky.map((p) => `${p.nazev} (${p.hodnota})`).join(', ')}`);
  };

  const odhalitBojovnika = (b: Bojovnik) => {
    const i = ctx.current.ini;
    const m = mapaRef.current;
    if (!i) return;
    const o = odhalit(m?.tokeny ?? [], i.polozky, [{ polozkaId: b.p.id, tokenId: b.t?.id ?? b.p.tokenId }]);
    if (m && o.tokeny.some((t, k) => t !== m.tokeny[k])) zapsatTokeny(o.tokeny);
    zapsatIniciativu(o.polozky);
    toast(`${b.nazev} je odhalen`);
  };

  /* ------------------------------------------------------------------ další tah */
  const posunout = (smer: 1 | -1) => {
    const { ini: i, stul: s, boj: bj } = ctx.current;
    if (!i?.zapnuta || !i.polozky.length || !s || !bj) return;
    let st: Pick<Stav, 'iniciativa' | 'odpocty'> = { iniciativa: i, odpocty: s.stav.odpocty ?? [] };
    let vyprsele: Odpocet[] = [];
    let noveKolo = false;
    let dalsi: PolozkaIniciativy | null = null;
    const preskoceno: string[] = [];
    for (let n = 0; n < i.polozky.length; n++) {
      const v = posunoutTah(st, smer);
      st = { iniciativa: v.iniciativa, odpocty: v.odpocty };
      vyprsele = [...vyprsele, ...v.vyprsele];
      noveKolo = noveKolo || v.noveKolo;
      dalsi = serazenaIniciativa(v.iniciativa)[v.iniciativa.naTahu] ?? null;
      const b = dalsi && ctx.current.bojovnici.find((x) => x.p.id === dalsi!.id);
      if (!(smer === 1 && ctx.current.volby.preskakovatMrtve && b && !b.hrac && b.mrtvy)) break;
      preskoceno.push(b.nazev);
    }
    if (!dalsi) return;
    const m = mapaRef.current;
    const tok = dalsi.tokenId && m ? m.tokeny.find((t) => t.id === dalsi!.tokenId) ?? null : null;
    opraveno.current = `${dalsi.id}|${tok?.id ?? ''}`;
    zmenitStav({ iniciativa: st.iniciativa, odpocty: st.odpocty, boj: { ...bj, tah: novyTah(dalsi.id, tok) } }).catch((e) => chyba('Tah se nepodařilo uložit', e));
    setAoe(null);
    if (noveKolo) denik(`Kolo ${st.iniciativa.kolo}`, 'kolo');
    if (vyprsele.length) {
      for (const o of vyprsele) denik(`Vypršelo: ${o.nazev}`, 'kolo');
      toast(`Vypršelo: ${vyprsele.map((o) => o.nazev).join(', ')}`);
      if (m) {
        const tokeny = odebratStavyVyprselych(m.tokeny, vyprsele.filter((o) => o.tokenId && o.stav));
        if (tokeny) zapsatTokeny(tokeny);
      }
    }
    if (preskoceno.length) toast(`Přeskočeno (padlí): ${preskoceno.join(', ')}`);
    const b = ctx.current.bojovnici.find((x) => x.p.id === dalsi!.id);
    if (b?.hrac && b.bezvedomi && b.smrt) toast(`${b.nazev} je v bezvědomí – hod záchrany proti smrti`, 'varovani');
    if (tok) {
      const r = platnoApi.current?.viditelny();
      if (r && (tok.x < r.x || tok.y < r.y || tok.x > r.x + r.sirka || tok.y > r.y + r.vyska)) platnoApi.current?.naStred(tok.x, tok.y);
    }
  };

  /* ------------------------------------------------------------------ životy */
  const zapsatZivoty = (tokeny: Token[] | null, iniciativa: Iniciativa | null) => {
    if (tokeny) zapsatTokeny(tokeny);
    if (iniciativa) zmenitStav({ iniciativa }).catch((e) => chyba('Životy se nepodařilo uložit', e));
  };

  const zivoty = (cileB: { b: Bojovnik; polovina: boolean }[], zmena: number, typZraneni: string | null = null) => {
    const { ini: i, aktivni: a } = ctx.current;
    if (!i) return;
    const r = zmenitZivoty(mapaRef.current, i, cileB, zmena, a?.nazev ?? null);
    if (!r) return;
    zapsatZivoty(r.tokeny, r.iniciativa);
    for (const z of r.zapisy) denik(typZraneni ? `${z} (${typZraneni})` : z, 'hp');
    efekt({ typ: zmena < 0 ? 'zasah' : 'leceni' });
    const zaloha: ZalohaZivotu = r.zaloha;
    const text = r.hlasky.length <= 2 ? r.hlasky.join(' · ') : `${r.hlasky.slice(0, 2).join(' · ')} · a ${r.hlasky.length - 2} dalších`;
    toast(text, 'info', () => {
      const v = vratitZivoty(mapaRef.current, ctx.current.ini!, zaloha);
      zapsatZivoty(v.tokeny, v.iniciativa);
      denik(`Zpět: ${text}`, 'hp');
      toast('Vráceno zpět');
    });
  };

  const nastavitHp = (b: Bojovnik, n: number) => {
    const zmena = n - (b.hp ?? 0);
    if (zmena === 0) return;
    zivoty([{ b, polovina: false }], zmena);
  };

  const zachrana = (b: Bojovnik, druh: 'uspechy' | 'neuspechy') => {
    const i = ctx.current.ini;
    if (!i) return;
    const stare = b.smrt ?? { uspechy: 0, neuspechy: 0 };
    const nove = { ...stare, [druh]: Math.min(3, stare[druh] + 1) };
    if (nove.uspechy >= 3) {
      zmenitStav({ iniciativa: { ...i, polozky: i.polozky.map((p) => (p.id === b.p.id ? { ...p, smrt: null } : p)) } }).catch((err) => console.warn('Záchrany proti smrti se nepodařilo uložit', err));
      toast(`${b.nazev} je stabilizovaný`);
      denik(`${b.nazev}: stabilizován (3 úspěšné záchrany)`, 'hp');
      return;
    }
    zmenitStav({ iniciativa: { ...i, polozky: i.polozky.map((p) => (p.id === b.p.id ? { ...p, smrt: nove } : p)) } }).catch((err) => console.warn('Záchrany proti smrti se nepodařilo uložit', err));
    if (nove.neuspechy >= 3 && stare.neuspechy < 3) {
      const m = mapaRef.current;
      if (b.t && m) zapsatTokeny(m.tokeny.map((t) => (t.id === b.t!.id ? { ...t, mrtvy: true } : t)));
      toast(`${b.nazev} zemřel`, 'varovani');
      denik(`${b.nazev}: zemřel (3 neúspěšné záchrany)`, 'hp');
    }
  };

  const nat20 = (b: Bojovnik) => {
    zivoty([{ b, polovina: false }], 1 - (b.hp ?? 0));
    const i = ctx.current.ini;
    if (i) setTimeout(() => {
      const ii = ctx.current.ini!;
      zmenitStav({ iniciativa: { ...ii, polozky: ii.polozky.map((p) => (p.id === b.p.id ? { ...p, smrt: null } : p)) } }).catch((err) => console.warn('Záchrany proti smrti se nepodařilo uložit', err));
    }, 50);
    denik(`${b.nazev}: přirozená 20 na záchraně proti smrti → 1 HP`, 'hp');
  };

  const minul = () => {
    if (!aktivni || !cil) return;
    denik(`${aktivni.nazev} → ${cil.nazev}: minul`, 'boj');
    efekt({ typ: 'zvuk', synth: 'vitr' });
    toast(`${aktivni.nazev} minul (${cil.nazev})`);
  };

  /* ------------------------------------------------------------------ stavy a kouzla */
  const pouzitStav = (cilB: Bojovnik, v: VolbaStavu) => {
    const { stul: s, aktivni: a } = ctx.current;
    if (!s) return;
    const m = mapaRef.current;
    let tokeny = m?.tokeny ?? null;
    if (tokeny && cilB.t && v.stavy.length) tokeny = pridatStavy(tokeny, cilB.t.id, v.stavy);
    const sesilatel = v.koncentrace && a?.t ? a : null;
    if (tokeny && sesilatel?.t) tokeny = pridatStavy(tokeny, sesilatel.t.id, ['koncentrace']);
    let odpocty = [...(s.stav.odpocty ?? [])];
    if (v.kola != null) {
      const nazev = `${v.nazev} – ${cilB.nazev}`;
      const stavy = v.stavy.length ? v.stavy : [null];
      for (const k of stavy) odpocty.push(novyOdpocet(nazev, v.kola, { tokenId: cilB.t?.id ?? null, stav: cilB.t ? k : null, verejny: v.verejny }));
      if (sesilatel?.t) {
        odpocty = odpocty.filter((o) => !(o.tokenId === sesilatel.t!.id && o.stav === 'koncentrace' && o.nazev === `Koncentrace – ${v.nazev}`));
        odpocty.push(novyOdpocet(`Koncentrace – ${v.nazev}`, v.kola, { tokenId: sesilatel.t.id, stav: 'koncentrace', verejny: v.verejny }));
      }
    }
    if (tokeny && m && tokeny !== m.tokeny) zapsatTokeny(tokeny);
    if (v.kola != null) zmenitStav({ odpocty }).catch((e) => chyba('Odpočet se nepodařilo uložit', e));
    const trvani = v.kola != null ? ` na ${v.kola} ${v.kola === 1 ? 'kolo' : v.kola <= 4 ? 'kola' : 'kol'}` : '';
    denik(`${a ? `${a.nazev} → ` : ''}${cilB.nazev}: ${v.nazev}${trvani}${sesilatel ? ' (koncentrace)' : ''}`, 'boj');
    efekt({ typ: 'kouzlo' });
    toast(`${cilB.nazev}: ${v.nazev}${trvani}`);
  };

  const upravitZeton = (b: Bojovnik, zmena: Partial<Token>) => {
    const m = mapaRef.current;
    if (!b.t || !m) return;
    zapsatTokeny(m.tokeny.map((t) => (t.id === b.t!.id ? { ...t, ...zmena } : t)));
  };

  const sundatStav = (b: Bojovnik, klic: string) => {
    const s = ctx.current.stul;
    const m = mapaRef.current;
    if (!b.t || !m || !s) return;
    let tokeny = odebratStavZetonu(m.tokeny, b.t.id, klic);
    let odpocty = odpoctyBezStavu(s.stav.odpocty ?? [], b.t.id, klic);
    if (klic === 'koncentrace') {
      const k = ukoncitKoncentraci(s.stav.odpocty ?? [], b.t.id);
      odpocty = k.odpocty;
      const t2 = odebratStavyVyprselych(tokeny, k.zrusene.filter((o) => o.tokenId && o.stav));
      if (t2) tokeny = t2;
      if (k.zrusene.length) toast(`Konec koncentrace: ${[...new Set(k.zrusene.map((o) => o.nazev.replace(/^Koncentrace – /, '')))].join(', ')}`);
    }
    zapsatTokeny(tokeny);
    if (odpocty.length !== (s.stav.odpocty ?? []).length) zmenitStav({ odpocty }).catch((err) => console.warn('Odpočty se nepodařilo uložit', err));
  };

  /* ------------------------------------------------------------------ podoba bojovníka na TV */
  /** Obrázek, který jde ukázat hráčům: hráč = portrét, nepřítel = fotka / portrét z bestiáře, jinak obrázek žetonu. */
  const podoba = useCallback((b: Bojovnik): string | null => {
    if (b.hrac) {
      const h = b.t?.hrac ? ctx.current.stul?.hraci.find((x) => String(x.id) === String(b.t!.hrac)) : null;
      return h?.portret ?? b.t?.obrazek ?? null;
    }
    if (b.n) return obrazekProTv(b.n.zaklad, b.n.obrazek) ?? b.t?.obrazek ?? null;
    return b.t?.obrazek ?? null;
  }, []);
  const handoutTv = stav?.handout ?? null;
  /** URL volného obrázku, který je právě přes TV (handout bez id), jinak null */
  const podobaNaTv = handoutTv && handoutTv.viditelny && handoutTv.id == null ? handoutTv.obrazek?.url ?? null : null;
  const skrytPodobu = () => {
    const h = ctx.current.stul?.stav.handout;
    if (!h) return;
    zmenitStav({ handout: { ...h, viditelny: false } }).catch((e) => chyba('Obrázek se nepodařilo stáhnout z TV', e));
  };
  const prepnoutPodobu = (b: Bojovnik) => {
    const url = podoba(b);
    // skrytého nepřítele hráčům neukazujeme (ani jménem v popisku)
    if (!url || b.skryty) return;
    if (podobaNaTv === url) return skrytPodobu();
    zmenitStav({ handout: { id: null, viditelny: true, obrazek: { url, nazev: b.nazev } } }).catch((e) => chyba('Nepodařilo se ukázat obrázek na TV', e));
  };

  /* ------------------------------------------------------------------ co je na TV */
  /** Výřez mapy pro TV = to, co PJ právě vidí na plátně (rozšířené na 16 : 9, v pixelech podkladu). */
  const zameritTv = () => {
    const r = platnoApi.current?.viditelny();
    const m = mapaRef.current;
    const s = ctx.current.stul?.stav;
    if (!r || !m || !s) return;
    const p = napomer(r);
    zapsatMapu('pohled', { x: Math.round(p.x), y: Math.round(p.y), sirka: Math.round(p.sirka), vyska: Math.round(p.vyska) });
    if (s.kameraSleduje) {
      zmenitStav({ kameraSleduje: false }).catch((e) => chyba('Sledování tahu se nepodařilo vypnout', e));
      toast('TV zaměřena na tvůj pohled – sledování tahu kamerou jsem vypnul');
    } else if (s.rezim !== 'mapa' || s.mapa !== m.id) toast('Výřez pro TV nastaven – mapa ale zatím na televizi není');
    else toast('TV zaměřena na tvůj pohled');
  };
  const celaMapaTv = () => {
    const m = mapaRef.current;
    const s = ctx.current.stul?.stav;
    if (!m || !s) return;
    zapsatMapu('pohled', null);
    toast(s.kameraSleduje && s.iniciativa.zapnuta ? 'Výřez zrušen – TV ale dál sleduje, kdo je na tahu' : s.rezim !== 'mapa' || s.mapa !== m.id ? 'Výřez zrušen – mapa ale zatím na televizi není' : 'TV ukazuje celou mapu');
  };

  /* ------------------------------------------------------------------ dveře */
  /** Otevře / zavře dveře na mapě (pravý klik nebo dlouhý stisk na plátně); dosah pohybu i výhled na TV se přepočítají. */
  const prepnoutDvere = (stenaId: string) => {
    const m = mapaRef.current;
    const d = m?.steny.find((x) => x.id === stenaId);
    if (!m || !d || d.typ !== 'dvere') return;
    zapsatMapu('steny', m.steny.map((x) => (x.id === stenaId ? { ...x, otevreno: !x.otevreno } : x)));
    toast(d.otevreno ? 'Dveře zavřeny' : 'Dveře otevřeny');
  };

  /* ------------------------------------------------------------------ plošné kouzlo */
  const otevritAoe = () => {
    const a = ctx.current.aktivni;
    const m = mapaRef.current;
    if (!m) return;
    const p = PRESETY_AOE[0];
    const x = cil?.t?.x ?? a?.t?.x ?? m.podklad.sirka / 2;
    const y = cil?.t?.y ?? a?.t?.y ?? m.podklad.vyska / 2;
    setAoe({ id: ID_AOE, tvar: p.tvar, x, y, velikost: p.velikost, uhel: 0, barva: p.barva, nazev: p.nazev, verejna: true });
    setAoePolovina(new Set());
  };
  const posunoutAoe = (x: number, y: number) => {
    setAoe((s) => {
      if (!s) return s;
      const a = ctx.current.aktivni;
      if ((s.tvar === 'kuzel' || s.tvar === 'cara') && a?.t) return { ...s, x: a.t.x, y: a.t.y, uhel: Math.atan2(y - a.t.y, x - a.t.x) };
      if (s.tvar === 'ctverec') {
        const m = mapaRef.current;
        const L = m ? (s.velikost / (m.mrizka.stopy || 5)) * m.mrizka.velikost : 0;
        return { ...s, x: x - L / 2, y, uhel: 0 };
      }
      return { ...s, x, y };
    });
  };
  const zmenitAoe = (s: SablonaDosahu) => {
    const a = ctx.current.aktivni;
    if ((s.tvar === 'kuzel' || s.tvar === 'cara') && a?.t && aoe && aoe.tvar !== s.tvar) setAoe({ ...s, x: a.t.x, y: a.t.y });
    else setAoe(s);
  };
  // šablona na TV (doplňky mapy)
  const aoeNaMape = useRef(false);
  useEffect(() => {
    const m = mapaRef.current;
    if (!m) return;
    const ukazat = Boolean(aoe && aoeNaTv);
    if (!ukazat && !aoeNaMape.current) return;
    const ostatni = m.doplnky.sablony.filter((x) => x.id !== ID_AOE);
    zapsatMapu('doplnky', { ...m.doplnky, sablony: ukazat && aoe ? [...ostatni, aoe] : ostatni }, { jak: 'throttle', ms: 120 });
    aoeNaMape.current = ukazat;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aoe, aoeNaTv]);

  /* ------------------------------------------------------------------ hody nepřátel (jen pro PJ) */
  const [hody, setHody] = useState<HodPj[]>([]);
  const hod = (akce: PolozkaStatbloku, druh: DruhHodu) => {
    const r = rozebratAkci(akce.popis);
    let text = '';
    if (druh === 'utok' && r.utok != null) {
      const h = hodKostkou(`1d20${r.utok >= 0 ? '+' : ''}${r.utok}`);
      const k = h.vysledky[0];
      text = `útok ${h.soucet} (d20 ${k} ${textModifikatoru(r.utok)})${k === 20 ? ' – přirozená 20!' : k === 1 ? ' – přirozená 1' : ''}`;
      if (r.zraneni.length) {
        const z = r.zraneni.map((x) => ({ x, h: hodKostkou(x.vzorec, Math.random, k === 20) }));
        text += ` · zranění ${z.reduce((s, q) => s + q.h.soucet, 0)} (${z.map((q) => `${q.h.vzorec}${q.x.typ ? ` ${q.x.typ}` : ''}`).join(' + ')})`;
      }
    } else if (r.zraneni.length) {
      const z = r.zraneni.map((x) => ({ x, h: hodKostkou(x.vzorec) }));
      text = `zranění ${z.reduce((s, q) => s + q.h.soucet, 0)} (${z.map((q) => `${q.h.vzorec}: ${q.h.vysledky.join('+')}${q.h.modifikator ? textModifikatoru(q.h.modifikator) : ''}`).join(' · ')})`;
    }
    if (!text) return;
    setHody((x) => [{ id: Date.now(), nazev: akce.nazev, text }, ...x].slice(0, 6));
  };
  useEffect(() => setHody([]), [aktivni?.p.id]);

  /* ------------------------------------------------------------------ dialogy */
  const [dialog, setDialog] = useState<Dialog>(null);
  const [poKonci, setPoKonci] = useState(false);

  // klávesy: ] další tah, [ předchozí
  const posunoutRef = useRef(posunout);
  posunoutRef.current = posunout;
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
      if (document.querySelector('.bjk-zaves, .ub-zaves')) return;
      if (e.key === ']') posunoutRef.current(1);
      else if (e.key === '[') posunoutRef.current(-1);
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);

  /* ------------------------------------------------------------------ vykreslení */
  if (faze === 'pin') return chcePrihlaseni() ? <PrihlaseniVyzva onOk={opakovat} /> : <PinObrazovka onHotovo={opakovat} />;
  if (faze === 'nenalezeno') return <Stred text="Dobrodružství neexistuje." odkaz />;
  if (faze === 'chyba') return <Stred text="Nepodařilo se načíst dobrodružství." akce={opakovat} />;
  if (!stul || !stav || !ini || !boj) return <div className="bj-nacitani">✦</div>;

  if (uzky) {
    return (
      <div className="bj-uzky">
        <h1>⚔ Velká mapa boje</h1>
        <p>Velká mapa boje potřebuje širší displej – iPad na šířku nebo notebook.</p>
        <p>Na telefonu použij záložku <b>Boj</b> v ovladači (Boj na telefonu).</p>
        <a className="bj-tl hlavni velke" href={`/ovladac/${id}#boj`}>Otevřít Boj v ovladači</a>
      </div>
    );
  }

  const mapaPlatno = mapa ? (
    <PlatnoBoje
      mapa={mapa}
      naTahu={ini.zapnuta ? aktivni?.t?.id ?? null : null}
      vybrany={cil?.t?.id ?? null}
      zasazene={zasazeneMnozina}
      prekryv={ini.zapnuta ? prekryv : null}
      sablona={aoe}
      rezimAoe={Boolean(aoe)}
      barvyHracu={barvyHracu}
      hodina={stav.cas?.hodina ?? null}
      onPresun={presun}
      onKlepnuti={klepnutiNaZeton}
      onAoe={posunoutAoe}
      onDvere={prepnoutDvere}
      diagonaly={pravidla.diagonaly}
      infoPohybu={infoPohybu}
      onVratitPohyb={vratitPohyb}
      apiRef={platnoApi}
    />
  ) : (
    <div className="bj-bez-mapy">
      {mapaId != null ? 'Načítám mapu…' : (
        <>
          <p>Dobrodružství nemá mapu – boj poběží jen s pořadím a životy.</p>
          <a className="bj-tl" href={`/mapa/${id}`}>Vytvořit mapu v editoru</a>
        </>
      )}
    </div>
  );

  const scenaTv = stav.scena != null ? stul.sceny.find((x) => x.id === stav.scena) ?? null : null;
  const mapaTv = stav.mapa != null ? stul.mapy.find((x) => x.id === stav.mapa) ?? null : null;
  const mapaNaTv = Boolean(mapa && stav.rezim === 'mapa' && stav.mapa === mapa.id);
  const naTvText = stav.rezim === 'mapa' ? (mapaTv ? `mapa ${mapaTv.nazev || 'bez názvu'}` : 'mapa (žádná není vybraná)') : scenaTv ? `scéna ${scenaTv.nazev || 'bez názvu'}` : 'scéna (žádná není vybraná)';
  const handoutNazev = stav.handout.id == null ? stav.handout.obrazek?.nazev ?? '' : stul.handouty.find((x) => x.id === stav.handout.id)?.nazev ?? '';

  const ovladaniMapy = (
    <div className="bj-mapa-lista">
      {stul.mapy.length > 1 && (
        <select value={mapaId ?? ''} onChange={(e) => setMapaVolba(Number(e.target.value))} aria-label="Mapa boje">
          {stul.mapy.map((m) => <option key={m.id} value={m.id}>{m.nazev}</option>)}
        </select>
      )}
      {mapa && <button type="button" className="bj-tl male" onClick={() => platnoApi.current?.prizpusobit()} title="Tvůj pohled: vejít celou mapu (na TV se nic nezmění)">⤢ Celá mapa</button>}
      {mapa && aktivni?.t && ini.zapnuta && <button type="button" className="bj-tl male" onClick={() => platnoApi.current?.naStred(aktivni.t!.x, aktivni.t!.y)}>◎ Na tahu</button>}
      <button type="button" className="bj-tl male" onClick={() => setDialog({ typ: 'bestiar' })} title="Najít nestvůru v bestiáři a rovnou ji přidat do boje (žetony na mapu i do iniciativy)">＋ Přidat z bestiáře</button>
      {mapa?.steny.some((x) => x.typ === 'dvere') && (
        <span className="bj-lista-pozn" title="Dveře na mapě otevřeš nebo zavřeš pravým klikem, na dotykové obrazovce dlouhým stiskem (půl vteřiny bez pohybu). Při zaměřování plošného kouzla jsou dveře zamčené.">🚪 Dveře: pravý klik / podržet</span>
      )}
      {!online && <span className="bj-offline">⚠ offline</span>}
      <div className="bj-tv-lista" role="group" aria-label="Co je na TV">
        <span className="bj-tv-stav" title="Co právě ukazuje televize">
          📺 Na TV: {naTvText}
          {stav.handout.viditelny && <em> · přes to {stav.handout.id == null ? 'obrázek' : 'handout'}{handoutNazev ? ` „${handoutNazev}“` : ''}</em>}
        </span>
        {mapa && !mapaNaTv && (
          <button type="button" className="bj-tl male" onClick={() => zmenitStav({ rezim: 'mapa', mapa: mapa.id }).catch((e) => chyba('Mapu se nepodařilo ukázat na TV', e))}>📺 Ukázat na TV</button>
        )}
        {mapa && <button type="button" className="bj-tl male" onClick={zameritTv} title="TV ukáže přesně ten kus mapy, který teď vidíš (doplněný na 16 : 9)">📺 Zaměřit TV sem</button>}
        {mapa && <button type="button" className="bj-tl male" onClick={celaMapaTv} disabled={!mapa.pohled} title={mapa.pohled ? 'Zrušit výřez – TV ukáže celou mapu' : 'TV už ukazuje celou mapu'}>📺 Celá mapa</button>}
        {stav.rezim === 'mapa' && scenaTv && (
          <button type="button" className="bj-tl male" onClick={() => zmenitStav({ rezim: 'scena' }).catch((e) => chyba('Scénu se nepodařilo vrátit na TV', e))} title={`Vrátit na TV scénu „${scenaTv.nazev}“`}>Zpět na scénu</button>
        )}
        {stav.handout.viditelny && <button type="button" className="bj-tl male" onClick={skrytPodobu}>Skrýt handout</button>}
        {mapa && (
          <label className="bjs-check bj-tv-sleduje" title="Během boje kamera na TV sama najíždí na žeton, který je na tahu">
            <input type="checkbox" checked={stav.kameraSleduje} onChange={(e) => zmenitStav({ kameraSleduje: e.target.checked }).catch((er) => chyba('Nastavení se nepodařilo uložit', er))} />
            <span>TV sleduje, kdo je na tahu</span>
          </label>
        )}
      </div>
    </div>
  );

  const dlg = dialog;
  const cileDialogu = dlg?.typ === 'klavesnice'
    ? dlg.aoe
      ? zasazene.map((t) => bojovnikZetonu(t))
      : dlg.cile.map((x) => bojovnici.find((b) => b.p.id === x)).filter((b): b is Bojovnik => Boolean(b))
    : [];

  return (
    <div className="bj-stranka">
      <HorniLista id={id} nazev={stul.nazev} aktivni="boj" mapa={mapaId} />
      {!ini.zapnuta ? (
        <div className="bj-priprava">
          <main className="bj-stred">{mapaPlatno}{ovladaniMapy}</main>
          <ZahajeniBoje
            stul={stul}
            mapa={mapa}
            ini={ini}
            onIniciativa={(n) => zmenitStav({ iniciativa: n }).catch((e) => chyba('Iniciativu se nepodařilo uložit', e))}
            onTokeny={zapsatTokeny}
            onZacit={zacit}
            automaticky={!poKonci}
            stredPohledu={() => {
              const r = platnoApi.current?.viditelny();
              return r ? [r.x + r.sirka / 2, r.y + r.vyska / 2] : null;
            }}
          />
        </div>
      ) : (
        <div className="bj-obrazovka">
          <SloupecIniciativy
            bojovnici={bojovnici}
            aktivniId={aktivni?.p.id ?? null}
            cilId={cilId}
            kolo={ini.kolo}
            onVybrat={vybratCil}
            onPoradi={zmenitPoradi}
            onHodnota={(pid, v) => zapsatIniciativu(ini.polozky.map((p) => (p.id === pid ? { ...p, hodnota: v } : p)))}
            onOdebrat={(pid) => zapsatIniciativu(ini.polozky.filter((p) => p.id !== pid))}
            onSkryta={(pid) => {
              zapsatIniciativu(ini.polozky.map((p) => (p.id === pid ? { ...p, skryta: !p.skryta } : p)));
              const b = bojovnici.find((x) => x.p.id === pid);
              if (b && !b.p.skryta && podobaNaTv && podobaNaTv === podoba(b)) skrytPodobu();
            }}
            onHoditNepratelum={hoditNepratelum}
            onPridat={() => setDialog({ typ: 'pridat' })}
            onZachrana={zachrana}
            otevreny={otevreny}
            onOtevrit={setOtevreny}
            onHp={(b, rezim) => setDialog({ typ: 'klavesnice', rezim, cile: [b.p.id] })}
            onPridatStav={(b) => setDialog({ typ: 'stav', cil: b.p.id })}
            onOdebratStav={sundatStav}
            onSvetlo={(b, svetlo) => upravitZeton(b, { svetlo })}
            onVideni={(b, videniVeTme) => upravitZeton(b, { videniVeTme })}
            onSkryty={(b) => {
              if (b.skryty) return odhalitBojovnika(b);
              upravitZeton(b, { skryty: true });
              zapsatIniciativu(ini.polozky.map((p) => (p.id === b.p.id ? { ...p, skryta: true } : p)));
              // jeho podoba nesmí zůstat viset na TV
              if (podobaNaTv && podobaNaTv === podoba(b)) skrytPodobu();
              toast(`${b.nazev} je skrytý před hráči`);
            }}
            podoba={podoba}
            podobaNaTv={podobaNaTv}
            onPodoba={prepnoutPodobu}
            onMrtvy={(b) => { if (b.t) { upravitZeton(b, { mrtvy: !b.t.mrtvy }); denik(`${b.nazev}: ${b.t.mrtvy ? 'znovu na nohou' : 'padl'}`, 'hp'); } }}
          />
          <main className="bj-stred">{mapaPlatno}{ovladaniMapy}</main>
          {aktivni ? (
            <PanelTahu
              aktivni={aktivni}
              tah={tah}
              maxPohyb={max}
              pravidla={pravidla}
              stopyNaPole={stopyNaPole}
              cile={cile}
              cilId={cilId}
              odpocty={stav.odpocty ?? []}
              hody={hody}
              volby={volby}
              maMapu={Boolean(mapa)}
              onHp={() => setDialog({ typ: 'klavesnice', rezim: 'nastavit', cile: [aktivni.p.id] })}
              onOdebratStav={sundatStav}
              onTah={zapsatTah}
              onPohybVycerpan={pohybVycerpan}
              onVratit={vratitNaZacatek}
              onPravidla={(p) => void zapsatBoj({ pravidla: p })}
              onVolby={zmenitVolby}
              onCil={vybratCil}
              onZasah={() => cil && setDialog({ typ: 'klavesnice', rezim: 'zasah', cile: [cil.p.id] })}
              onMinul={minul}
              onLeceni={() => cil && setDialog({ typ: 'klavesnice', rezim: 'leceni', cile: [cil.p.id] })}
              onStav={() => cil && setDialog({ typ: 'stav', cil: cil.p.id })}
              onPlosne={otevritAoe}
              onZachrana={zachrana}
              onOdhalit={odhalitBojovnika}
              podobaCile={cil && podoba(cil) ? { naTv: podobaNaTv === podoba(cil) } : null}
              onPodobaCile={() => cil && prepnoutPodobu(cil)}
              onNat20={nat20}
              onHod={hod}
              onSmazatHody={() => setHody([])}
              nahradaAkci={aoe ? (
                <PlosneKouzlo
                  sablona={aoe}
                  zasazeni={zasazene.map(bojovnikZetonu)}
                  zaZdi={aoeZaZdi}
                  polovina={aoePolovina}
                  naTv={aoeNaTv}
                  onSablona={zmenitAoe}
                  onPolovina={(k) => setAoePolovina((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; })}
                  onVsichniPolovina={(v) => setAoePolovina(v ? new Set(zasazene.map((t) => t.id)) : new Set())}
                  onNaTv={setAoeNaTv}
                  onZranit={() => setDialog({ typ: 'klavesnice', rezim: 'zasah', cile: [], aoe: true })}
                  onZavrit={() => setAoe(null)}
                />
              ) : undefined}
            />
          ) : (
            <aside className="bj-panel"><p className="bj-prazdno">Nikdo není na tahu.</p></aside>
          )}
          <footer className="bj-spodek">
            <button type="button" className="bj-tl velke" onClick={() => posunout(-1)} aria-label="Předchozí tah ([)">◀ Předchozí</button>
            <div className="bj-spodek-info" aria-live="polite">
              <span>Boj běží – kolo <b>{ini.kolo}</b></span>
              <span className="bj-spodek-tah">Na tahu: <b>{aktivni?.nazev ?? '—'}</b></span>
              {(stav.odpocty ?? []).length > 0 && (
                <span className="bj-spodek-odpocty" title={(stav.odpocty ?? []).map((o) => `${o.nazev}: ${o.zbyva}`).join('\n')}>⏳ {(stav.odpocty ?? []).length}</span>
              )}
            </div>
            <button type="button" className="bj-tl hlavni velke bj-dalsi" onClick={() => posunout(1)} aria-label="Další tah (])">Další tah ▶</button>
            <button type="button" className="bj-tl velke bj-konec" onClick={() => setDialog({ typ: 'ukoncit' })}>⚑ Ukončit boj</button>
          </footer>
        </div>
      )}

      {dlg?.typ === 'klavesnice' && cileDialogu.length > 0 && (
        <Klavesnice
          rezim={dlg.rezim}
          cil={cileDialogu.length === 1 ? cileDialogu[0].nazev : `${cileDialogu.length} cíle`}
          polovinaPovolena={!dlg.aoe}
          nahled={(n, pul) => {
            if (cileDialogu.length !== 1) return dlg.aoe ? `${cileDialogu.length} cílů · ½ u ${aoePolovina.size}` : null;
            const b = cileDialogu[0];
            if (b.hp == null && dlg.rezim !== 'nastavit') return null;
            const hp = b.hp ?? 0;
            let nove = dlg.rezim === 'nastavit' ? n : dlg.rezim === 'zasah' ? hp - (pul ? Math.floor(n / 2) : n) : hp + n;
            if (b.hpMax != null) nove = Math.min(b.hpMax, nove);
            nove = Math.max(0, nove);
            return `${hp} → ${nove} HP${nove === 0 && dlg.rezim !== 'leceni' ? (b.hrac ? ' · bezvědomí' : ' · padne') : ''}`;
          }}
          onPotvrdit={(n, pul, typ) => {
            setDialog(null);
            if (dlg.rezim === 'nastavit') nastavitHp(cileDialogu[0], n);
            else if (dlg.aoe) {
              zivoty(cileDialogu.map((b) => ({ b, polovina: aoePolovina.has(b.t?.id ?? b.p.id) })), -n, typ);
              efekt({ typ: 'vybuch' });
            } else zivoty(cileDialogu.map((b) => ({ b, polovina: pul })), dlg.rezim === 'zasah' ? -n : n, typ);
          }}
          onZavrit={() => setDialog(null)}
        />
      )}
      {dlg?.typ === 'stav' && (() => {
        const b = bojovnici.find((x) => x.p.id === dlg.cil);
        if (!b) return null;
        return (
          <StavKouzlo
            cil={b.nazev}
            sesilajici={aktivni?.t && aktivni.p.id !== b.p.id ? aktivni.nazev : null}
            maZeton={Boolean(b.t)}
            onPotvrdit={(v) => {
              setDialog(null);
              pouzitStav(b, v);
            }}
            onZavrit={() => setDialog(null)}
          />
        );
      })()}
      {dlg?.typ === 'pridat' && (
        <PridatDoBoje
          stul={stul}
          mapa={mapa}
          ini={ini}
          onZavrit={() => setDialog(null)}
          onPridat={(polozky, tokeny) => {
            if (tokeny) zapsatTokeny(tokeny);
            zapsatIniciativu([...ini.polozky, ...polozky]);
            toast(polozky.length === 1 ? `${polozky[0].nazev}: iniciativa ${polozky[0].hodnota}` : `Do boje přidáno: ${polozky.length}`);
          }}
          stredPohledu={() => {
            const r = platnoApi.current?.viditelny();
            return r ? [r.x + r.sirka / 2, r.y + r.vyska / 2] : null;
          }}
        />
      )}
      {dlg?.typ === 'bestiar' && (
        <PridatZBestiare
          nepratele={stul.nepratele}
          bezi={ini.zapnuta}
          maMapu={Boolean(mapa)}
          onZavrit={() => setDialog(null)}
          onPridat={pridatZBestiare}
        />
      )}
      {dlg?.typ === 'ukoncit' && (
        <UkoncitBoj
          id={id}
          iniciativa={ini}
          odpocty={stav.odpocty ?? []}
          mapaId={mapa?.id ?? null}
          onZavrit={() => setDialog(null)}
          onHotovo={(z) => {
            setDialog(null);
            setAoe(null);
            setPoKonci(true);
            zmenitStav({ iniciativa: z.iniciativa, odpocty: z.odpocty, boj: { ...boj, tah: null } }).catch((err) => console.warn('Stav po ukončení boje se nepodařilo uložit', err));
            if (mapa) api.mapa(mapa.id).then((m) => { verzeMapy.current = 0; prevzit(m); }).catch((err) => console.warn('Mapu po ukončení boje se nepodařilo načíst', err));
            obnovit();
            toast(z.souhrn);
          }}
        />
      )}

      <div className="bj-toasty" aria-live="polite">
        {toasty.map((t) => (
          <div key={t.id} className={`bj-toast ${t.druh}`} role={t.druh === 'chyba' ? 'alert' : 'status'}>
            <span>{t.text}</span>
            {t.zpet && (
              <button type="button" className="bj-tl male" onClick={() => { t.zpet!(); setToasty((x) => x.filter((y) => y.id !== t.id)); }}>Zpět</button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ přidání do běžícího boje */

function PridatDoBoje({ stul, mapa, ini, onZavrit, onPridat, stredPohledu }: {
  stul: NonNullable<ReturnType<typeof useStul>['stul']>;
  mapa: Mapa | null;
  ini: Iniciativa;
  onZavrit: () => void;
  onPridat: (polozky: PolozkaIniciativy[], tokeny: Token[] | null) => void;
  stredPohledu: () => [number, number] | null;
}) {
  const [hodnoty, setHodnoty] = useState<Record<string, string>>({});
  const [jmeno, setJmeno] = useState('');
  const [hodnota, setHodnota] = useState('');
  const vBoji = new Set(ini.polozky.map((p) => p.tokenId).filter(Boolean));
  const mimo = (mapa?.tokeny ?? []).filter((t) => !vBoji.has(t.id) && t.kategorie !== 'objekt');

  const pridatZeton = (t: Token) => {
    const p = polozkaZeZetonu(t, stul.nepratele);
    if (p.hrac) {
      const v = Number((hodnoty[t.id] ?? '').replace(',', '.'));
      if (!Number.isFinite(v) || (hodnoty[t.id] ?? '').trim() === '') return;
      p.hodnota = Math.round(v);
    }
    onPridat([p], null);
  };

  return (
    <div className="bjk-zaves" onClick={onZavrit}>
      <div className="bjk bjs" role="dialog" aria-modal="true" aria-label="Přidat do boje" onClick={(e) => e.stopPropagation()}>
        <header className="bjk-hlava">
          <div><small>Boj běží</small><b>Přidat do boje</b></div>
          <button type="button" className="bj-ikona" onClick={onZavrit} aria-label="Zavřít">✕</button>
        </header>
        <div className="bjs-telo">
          <div className="bjs-nadpis">Žetony na mapě mimo boj</div>
          {mimo.length === 0 && <p className="bj-prazdno">Všechny žetony už bojují.</p>}
          <ul className="bjz-seznam">
            {mimo.map((t) => (
              <li key={t.id}>
                <span className="bjz-jmeno">{t.nazev || 'Žeton'}<small>{t.kategorie === 'hrac' ? 'hráč – zadej hod' : 'hodí d20 + bonus'}</small></span>
                {t.kategorie === 'hrac' && (
                  <input className="bjz-hodnota" type="number" inputMode="numeric" placeholder="?" value={hodnoty[t.id] ?? ''} onChange={(e) => setHodnoty((h) => ({ ...h, [t.id]: e.target.value }))} aria-label={`Iniciativa: ${t.nazev}`} />
                )}
                <button type="button" className="bj-tl male" onClick={() => pridatZeton(t)} disabled={t.kategorie === 'hrac' && !(hodnoty[t.id] ?? '').trim()}>Přidat</button>
              </li>
            ))}
          </ul>
          <div className="bjs-nadpis">Posily z dobrodružství {mapa ? '(položí se na mapu)' : ''}</div>
          <div className="bjz-cipy">
            {stul.nepratele.map((n) => (
              <button key={n.id} type="button" className="bjz-cip" onClick={() => {
                if (mapa) {
                  const t = zetonNepritele(n, mapa, mapa.tokeny, stredPohledu());
                  onPridat([polozkaZeZetonu(t, stul.nepratele)], [...mapa.tokeny, t]);
                } else onPridat([polozkaBezZetonu(n, ini.polozky)], null);
              }}>+ {n.nazev}</button>
            ))}
            {stul.nepratele.length === 0 && <span className="bj-prazdno">Žádní nepřátelé v dobrodružství.</span>}
          </div>
          <div className="bjs-nadpis">Vlastní položka (bez žetonu)</div>
          <form className="bjp-radek" onSubmit={(e) => {
            e.preventDefault();
            const v = Number(hodnota.replace(',', '.'));
            if (!jmeno.trim() || !Number.isFinite(v) || !hodnota.trim()) return;
            onPridat([{ id: crypto.randomUUID(), nazev: jmeno.trim(), hodnota: Math.round(v), tokenId: null, nepritelId: null, hrac: false, skryta: false }], null);
            setJmeno('');
            setHodnota('');
          }}>
            <input type="text" placeholder="Jméno" value={jmeno} onChange={(e) => setJmeno(e.target.value)} maxLength={40} aria-label="Jméno" />
            <input className="bjz-hodnota" type="number" inputMode="numeric" placeholder="Init." value={hodnota} onChange={(e) => setHodnota(e.target.value)} aria-label="Iniciativa" />
            <button type="submit" className="bj-tl male" disabled={!jmeno.trim() || !hodnota.trim()}>Přidat</button>
          </form>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ pomocné obrazovky */

function Stred({ text, akce, odkaz }: { text: string; akce?: () => void; odkaz?: boolean }) {
  return (
    <div className="bj-uzky">
      <p>{text}</p>
      {akce && <button type="button" className="bj-tl" onClick={akce}>Zkusit znovu</button>}
      {odkaz && <a className="bj-tl" href="/">Všechna dobrodružství</a>}
    </div>
  );
}

function PinObrazovka({ onHotovo }: { onHotovo: () => void }) {
  const [pin, setPin] = useState('');
  const [chyba, setChyba] = useState('');
  return (
    <div className="bj-uzky">
      <h1>PIN Pána jeskyně</h1>
      <form onSubmit={async (e) => {
        e.preventDefault();
        ulozitPin(pin);
        try {
          await api.seznamStolu();
          onHotovo();
        } catch (er) {
          setChyba(er instanceof ChybaApi && er.status === 401 ? 'Špatný PIN' : 'Nepodařilo se ověřit PIN');
        }
      }}>
        <input type="password" inputMode="numeric" value={pin} onChange={(e) => setPin(e.target.value)} aria-label="PIN" autoFocus />
        <button type="submit" className="bj-tl hlavni">Pokračovat</button>
      </form>
      {chyba && <p className="bj-chyba">{chyba}</p>}
    </div>
  );
}
