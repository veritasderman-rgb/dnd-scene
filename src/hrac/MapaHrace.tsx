import { useEffect, useRef, useState } from 'react';
import type { Iniciativa, Mapa, PosledniPohyb, Token } from '../types';
import type { Kamera } from '../mapa/kamera';
import { naMapu, prizpusobit, zoomKolem } from '../mapa/kamera';
import { normalizovatMapu, prichytit } from '../mapa/tokeny';
import { polozkaNaTahu } from '../mapa/stavy';
import { VykreslovacMapy } from '../mapa/vykreslovac';
import { zmerPlatno } from '../tv/platno';
import { poliText } from './pomocne';
import { VYCHOZI_RYCHLOST } from '../boj/vzdalenost';
import { spocitatDosah } from '../boj/dosah';
import { DOZNIVANI_MS, UKAZAT_POHYB_MS, kreslitTazeni, pohybViditelny, posunoutTazeni, pridatZastavku, trasaTazeni, vykresZPohybu, zacitTazeni } from '../mapa/tazeni';
import type { Tazeni, VykresTazeni } from '../mapa/tazeni';
import { zbyvaText } from './pohyb';
import type { PohybHrace } from './pohyb';

const MAX_ZOOM = 8;
const PRAH_POHYBU = 6;
const DVOJTAP_MS = 320;

type Gesto =
  | { typ: 'nic' }
  | { typ: 'posun'; id: number; sx: number; sy: number; kamera: Kamera; t0: number; pohnuto: boolean }
  | { typ: 'stisk'; a: number; b: number; vzdalenost: number; stred: [number, number]; kamera: Kamera }
  | {
      typ: 'zeton';
      id: number;
      tokenId: string;
      start: { x: number; y: number };
      /** posun prstu od středu žetonu (v px mapy) */
      dx: number;
      dy: number;
      sx: number;
      sy: number;
      nahled: { x: number; y: number };
      pohnuto: boolean;
      t0: number;
      /** měření při tažení (trasa, zastávky, prošlá políčka) */
      mereni: Tazeni | null;
      /** prst chvíli stojí → zastávka */
      drzeni: { x: number; y: number; t: number } | null;
    };

interface Props {
  mapa: Mapa;
  mojeId: number;
  smiPohyb: boolean;
  iniciativa: Iniciativa | null;
  /** odešle nový střed žetonu na server (s trasou přes zastávky / kolem zdí); při chybě vyhodí výjimku */
  onPresun: (tokenId: string, x: number, y: number, trasa?: [number, number][]) => Promise<void>;
  /** poslední přesun žetonu (Stav.boj.pohyb) – cizí přesun se na ~2 s ukáže */
  posledniPohyb?: PosledniPohyb | null;
  onChyba: (e: unknown) => void;
  /** bojový režim: můj pohyb na tahu (dosah, trasa, zbývající políčka) */
  pohyb?: PohybHrace | null;
  /** text pro zamčený žeton („Počkej na svůj tah – na tahu je X“) */
  zamknuto?: string | null;
}

/**
 * Mapa pro hráče na mobilu: stejné vykreslení jako TV (neprůhledná mlha, dynamický výhled, skryté žetony
 * a nepřátelé mimo výhled vynechané), posun jedním prstem, přiblížení dvěma, dvojí ťuknutí = můj žeton.
 * Vlastní žeton jde přetáhnout (přichytí se k mřížce, ukáže se pravítko).
 */
export default function MapaHrace({ mapa: surova, mojeId, smiPohyb, iniciativa, onPresun, onChyba, pohyb, zamknuto, posledniPohyb }: Props) {
  const obalRef = useRef<HTMLDivElement>(null);
  const platnoRef = useRef<HTMLCanvasElement>(null);
  const vykreslovacRef = useRef<VykreslovacMapy | null>(null);
  const rafRef = useRef(0);
  const s = useRef({
    mapa: null as Mapa | null,
    mapaId: -1,
    w: 0,
    h: 0,
    dpr: 1,
    kamera: null as Kamera | null,
    /** hráč s kamerou hýbal – při změně velikosti už ji neresetuj */
    upraveno: false,
    ukazatele: new Map<number, [number, number]>(),
    gesto: { typ: 'nic' } as Gesto,
    /** odeslané, ale serverem ještě nepotvrzené pozice */
    cekajici: new Map<string, { x: number; y: number; t: number }>(),
    posledniTap: null as { t: number; x: number; y: number } | null,
    naTahu: null as string | null,
    /** dosah pohybu kolem zdí (středy políček, ploché pole) – přepočítá se jen při změně klíče */
    dosahKlic: '',
    dosahBody: [] as number[],
    /** cizí hotový přesun (doznívá ~2 s) */
    cizi: null as { d: VykresTazeni; t0: number } | null,
    videnyPohyb: null as string | null,
  });
  const propsRef = useRef({ mojeId, smiPohyb, onPresun, onChyba, pohyb: pohyb ?? null });
  propsRef.current = { mojeId, smiPohyb, onPresun, onChyba, pohyb: pohyb ?? null };
  const kreslitRef = useRef<() => void>(() => {});
  const [taham, setTaham] = useState(false);
  const [napoveda, setNapoveda] = useState(true);

  const naplanovat = () => {
    if (!rafRef.current) rafRef.current = requestAnimationFrame(() => kreslitRef.current());
  };

  const jeMuj = (t: Token) => String(t.hrac ?? '') === String(propsRef.current.mojeId);

  /** Žetony s lokálními úpravami (čekající pozice, náhled tažení, HP u vlastních vždy). */
  const pripravitTokeny = (sNahledem: boolean): Token[] => {
    const st = s.current;
    if (!st.mapa) return [];
    const g = st.gesto;
    const out = st.mapa.tokeny.map((t) => {
      let x = t.x;
      let y = t.y;
      const c = st.cekajici.get(t.id);
      if (c) {
        x = c.x;
        y = c.y;
      }
      if (sNahledem && g.typ === 'zeton' && g.tokenId === t.id && g.pohnuto) {
        x = g.nahled.x;
        y = g.nahled.y;
      }
      const muj = jeMuj(t);
      if (x === t.x && y === t.y && !muj) return t;
      return { ...t, x, y, hpVerejne: t.hpVerejne || muj };
    });
    // vlastní žetony navrch, tažený úplně nahoru (vykreslovač řadí stabilně podle velikosti a pořadí)
    if (sNahledem) {
      const moje = out.filter((t) => jeMuj(t));
      if (moje.length) {
        const ostatni = out.filter((t) => !jeMuj(t));
        out.length = 0;
        out.push(...ostatni, ...moje);
      }
    }
    if (sNahledem && g.typ === 'zeton' && g.pohnuto) {
      const i = out.findIndex((t) => t.id === g.tokenId);
      if (i >= 0) out.push(...out.splice(i, 1));
    }
    return out;
  };

  const zakladniZoom = (m: Mapa, w: number, h: number) => prizpusobit({ x: 0, y: 0, sirka: m.podklad.sirka, vyska: m.podklad.vyska }, w, h, 0).zoom;

  const omezit = (k: Kamera): Kamera => {
    const st = s.current;
    if (!st.mapa || !st.w) return k;
    const p = st.mapa.podklad;
    const minZoom = Math.min(zakladniZoom(st.mapa, st.w, st.h) * 0.6, MAX_ZOOM);
    const zoom = Math.max(minZoom, Math.min(MAX_ZOOM, k.zoom));
    let { x, y } = k;
    if (zoom !== k.zoom) {
      // zachovej střed obrazovky
      const [cx, cy] = naMapu(k, st.w / 2, st.h / 2);
      x = st.w / 2 - cx * zoom;
      y = st.h / 2 - cy * zoom;
    }
    const mw = p.sirka * zoom;
    const mh = p.vyska * zoom;
    // aspoň čtvrtina obrazovky ať je pořád mapa
    x = Math.min(st.w * 0.75, Math.max(st.w * 0.25 - mw, x));
    y = Math.min(st.h * 0.75, Math.max(st.h * 0.25 - mh, y));
    return { zoom, x, y };
  };

  const kameraNaZeton = (t: Token | undefined): Kamera | null => {
    const st = s.current;
    if (!st.mapa || !t || !st.w) return null;
    const bunka = st.mapa.mrizka.velikost;
    const zaklad = zakladniZoom(st.mapa, st.w, st.h);
    const zoom = Math.max(zaklad, Math.min(2.5, 58 / bunka), st.kamera && st.kamera.zoom > zaklad * 1.05 ? st.kamera.zoom : 0);
    const c = st.cekajici.get(t.id);
    const x = c?.x ?? t.x;
    const y = c?.y ?? t.y;
    return omezit({ zoom: Math.min(MAX_ZOOM, zoom), x: st.w / 2 - x * zoom, y: st.h / 2 - y * zoom });
  };

  const muj = () => {
    const st = s.current;
    return st.mapa?.tokeny.find((t) => jeMuj(t) && !t.skryty);
  };

  const vychoziKamera = (): Kamera | null => {
    const st = s.current;
    if (!st.mapa || !st.w) return null;
    const z = kameraNaZeton(muj());
    if (z) return z;
    return celaMapa();
  };

  const celaMapa = (): Kamera | null => {
    const st = s.current;
    if (!st.mapa || !st.w) return null;
    const p = st.mapa.podklad;
    const r = st.mapa.pohled && st.mapa.pohled.sirka > 0 && st.mapa.pohled.vyska > 0 ? st.mapa.pohled : { x: 0, y: 0, sirka: p.sirka, vyska: p.vyska };
    return prizpusobit(r, st.w, st.h, 8);
  };

  kreslitRef.current = () => {
    rafRef.current = 0;
    const c = platnoRef.current;
    const st = s.current;
    const v = vykreslovacRef.current;
    if (!c || !v || !st.mapa || !st.w) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    if (!st.kamera) st.kamera = vychoziKamera();
    const k = st.kamera;
    if (!k) return;
    const ted = performance.now();
    // staré nepotvrzené pozice zahoď
    for (const [id, x] of st.cekajici) if (ted - x.t > 8000) st.cekajici.delete(id);

    const tokeny = pripravitTokeny(true);
    // cizí hotový přesun: ~2 s naplno, pak dozní
    let cizi: { d: VykresTazeni; alfa: number } | null = null;
    if (st.cizi) {
      const po = ted - st.cizi.t0;
      if (po > UKAZAT_POHYB_MS + DOZNIVANI_MS) st.cizi = null;
      else cizi = { d: st.cizi.d, alfa: po <= UKAZAT_POHYB_MS ? 1 : 1 - (po - UKAZAT_POHYB_MS) / DOZNIVANI_MS };
    }
    v.kreslit(ctx, {
      sirka: st.w,
      vyska: st.h,
      dpr: st.dpr,
      kamera: k,
      podklad: st.mapa.podklad,
      mrizka: st.mapa.mrizka,
      mlha: st.mapa.mlha,
      tokeny,
      tokenyVyhledu: pripravitTokeny(false),
      steny: st.mapa.steny,
      dynamika: st.mapa.dynamika,
      doplnky: st.mapa.doplnky ?? null,
      naTahu: st.naTahu,
      cas: ted,
      kreslitPodklad: true,
      jmena: true,
      podZetony: (c) => {
        const mapa = st.mapa;
        if (!mapa) return;
        const g0 = st.gesto;
        if (g0.typ === 'zeton' && g0.pohnuto && g0.mereni) kreslitTazeni(c, g0.mereni.vykres, k, st.dpr, mapa.mrizka, { cast: 'pod' });
        if (cizi) kreslitTazeni(c, cizi.d, k, st.dpr, mapa.mrizka, { cast: 'pod', alfa: cizi.alfa });
      },
    });

    const g = st.gesto;
    const poh = propsRef.current.pohyb;
    if (poh && poh.naTahu && poh.tokenId && poh.hlidat !== 'vypnuto' && !(g.typ === 'zeton' && g.pohnuto)) kreslitDosah(ctx, st.dpr, k, st.mapa, poh, tokeny.find((t) => t.id === poh.tokenId), st);
    if (g.typ === 'zeton' && g.pohnuto && g.mereni) kreslitTazeni(ctx, g.mereni.vykres, k, st.dpr, st.mapa.mrizka, { cast: 'nad' });
    if (cizi) kreslitTazeni(ctx, cizi.d, k, st.dpr, st.mapa.mrizka, { cast: 'nad', alfa: cizi.alfa });
    if (st.naTahu || cizi) naplanovat();
  };

  /* ------------------------------------------------------------ životní cyklus */
  useEffect(() => {
    const v = new VykreslovacMapy('tv', () => naplanovat());
    vykreslovacRef.current = v;
    const zmerit = () => {
      const c = platnoRef.current;
      if (!c) return;
      const st = s.current;
      const { w, h, dpr } = zmerPlatno(c, 2);
      if (w === st.w && h === st.h && dpr === st.dpr) return;
      const stare = st.kamera && st.w ? naMapu(st.kamera, st.w / 2, st.h / 2) : null;
      st.w = w;
      st.h = h;
      st.dpr = dpr;
      if (!st.upraveno || !stare || !st.kamera) st.kamera = vychoziKamera();
      else st.kamera = omezit({ zoom: st.kamera.zoom, x: w / 2 - stare[0] * st.kamera.zoom, y: h / 2 - stare[1] * st.kamera.zoom });
      naplanovat();
    };
    zmerit();
    const ro = new ResizeObserver(zmerit);
    if (platnoRef.current) ro.observe(platnoRef.current);
    const t = setTimeout(() => setNapoveda(false), 6000);
    return () => {
      ro.disconnect();
      v.zrusit();
      vykreslovacRef.current = null;
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // nová data mapy
  useEffect(() => {
    const st = s.current;
    const m = normalizovatMapu(surova);
    if (m.id !== st.mapaId) {
      st.mapaId = m.id;
      st.mapa = m;
      st.kamera = null;
      st.upraveno = false;
      st.cekajici.clear();
      st.gesto = { typ: 'nic' };
      setTaham(false);
    } else {
      st.mapa = m;
      // potvrzené pozice už nepotřebujeme držet
      for (const [id, c] of st.cekajici) {
        const t = m.tokeny.find((x) => x.id === id);
        if (!t || (Math.abs(t.x - c.x) < 0.5 && Math.abs(t.y - c.y) < 0.5)) st.cekajici.delete(id);
      }
      // žeton, který zrovna táhnu, zmizel (PJ ho smazal / skryl / odebral)
      const g = st.gesto;
      if (g.typ === 'zeton') {
        const t = m.tokeny.find((x) => x.id === g.tokenId);
        if (!t || t.skryty || !jeMuj(t)) {
          st.gesto = { typ: 'nic' };
          setTaham(false);
        }
      }
    }
    naplanovat();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [surova]);

  // cizí hotový přesun (PJ nebo jiný hráč) – ukaž ho na chvíli, jen když ho smí hráči vidět
  useEffect(() => {
    const st = s.current;
    const p = posledniPohyb;
    if (st.videnyPohyb === null) {
      st.videnyPohyb = p?.id ?? '';
      return;
    }
    if (!p || p.id === st.videnyPohyb) return;
    st.videnyPohyb = p.id;
    if (!st.mapa || st.mapa.id !== p.mapaId) return;
    const t = st.mapa.tokeny.find((x) => x.id === p.tokenId);
    if (!t || jeMuj(t)) return;
    if (!pohybViditelny(st.mapa, t, p.trasa, vykreslovacRef.current?.posledniVyhled ?? null)) return;
    st.cizi = { d: vykresZPohybu(p, t), t0: performance.now() };
    naplanovat();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [posledniPohyb?.id]);

  // změna dosahu / trasy v bojovém režimu
  useEffect(() => {
    naplanovat();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pohyb]);

  // pohyb byl zakázán uprostřed tažení
  useEffect(() => {
    if (!smiPohyb && s.current.gesto.typ === 'zeton') {
      s.current.gesto = { typ: 'nic' };
      setTaham(false);
      naplanovat();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [smiPohyb]);

  // žeton na tahu
  const polozka = polozkaNaTahu(iniciativa);
  const naTahu = polozka && !polozka.skryta ? polozka.tokenId : null;
  useEffect(() => {
    const st = s.current;
    const t = naTahu && st.mapa?.tokeny.find((x) => x.id === naTahu);
    st.naTahu = t && !t.skryty ? naTahu : null;
    naplanovat();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [naTahu, surova]);

  /* ------------------------------------------------------------ gesta */
  const bodPlatna = (e: { clientX: number; clientY: number }): [number, number] => {
    const r = platnoRef.current!.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };

  const zetonPodPrstem = (sx: number, sy: number): Token | null => {
    const st = s.current;
    if (!st.mapa || !st.kamera || !propsRef.current.smiPohyb) return null;
    const k = st.kamera;
    let nejlepsi: Token | null = null;
    let nejmensi = Infinity;
    for (const t of pripravitTokeny(false)) {
      if (!jeMuj(t) || t.skryty) continue;
      const cx = t.x * k.zoom + k.x;
      const cy = t.y * k.zoom + k.y;
      const r = Math.max(26, (t.velikost * st.mapa.mrizka.velikost * k.zoom) / 2);
      const d = Math.hypot(sx - cx, sy - cy);
      if (d <= r && d < nejmensi) {
        nejmensi = d;
        nejlepsi = t;
      }
    }
    return nejlepsi;
  };

  const zacitStisk = () => {
    const st = s.current;
    const [a, b] = [...st.ukazatele.keys()];
    const pa = st.ukazatele.get(a)!;
    const pb = st.ukazatele.get(b)!;
    st.gesto = {
      typ: 'stisk',
      a,
      b,
      vzdalenost: Math.max(10, Math.hypot(pa[0] - pb[0], pa[1] - pb[1])),
      stred: [(pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2],
      kamera: st.kamera!,
    };
  };

  const onPointerDown = (e: React.PointerEvent) => {
    const st = s.current;
    if (!st.kamera) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      /* zachycení ukazatele není nutné, tažení funguje i bez něj */
    }
    const p = bodPlatna(e);
    st.ukazatele.set(e.pointerId, p);
    setNapoveda(false);
    if (st.ukazatele.size === 1) {
      const t = zetonPodPrstem(p[0], p[1]);
      if (t) {
        const [mx, my] = naMapu(st.kamera, p[0], p[1]);
        st.gesto = { typ: 'zeton', id: e.pointerId, tokenId: t.id, start: { x: t.x, y: t.y }, dx: mx - t.x, dy: my - t.y, sx: p[0], sy: p[1], nahled: { x: t.x, y: t.y }, pohnuto: false, t0: performance.now(), mereni: null, drzeni: null };
      } else {
        st.gesto = { typ: 'posun', id: e.pointerId, sx: p[0], sy: p[1], kamera: st.kamera, t0: performance.now(), pohnuto: false };
      }
    } else if (st.ukazatele.size === 2) {
      // druhý prst zruší tažení žetonu a začne přibližovat
      if (st.gesto.typ === 'zeton') {
        setTaham(false);
        if (st.gesto.drzeni) clearTimeout(st.gesto.drzeni.t);
      }
      zacitStisk();
    }
    naplanovat();
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const st = s.current;
    if (!st.ukazatele.has(e.pointerId) || !st.kamera || !st.mapa) return;
    const p = bodPlatna(e);
    st.ukazatele.set(e.pointerId, p);
    const g = st.gesto;
    if (g.typ === 'posun' && g.id === e.pointerId) {
      const dx = p[0] - g.sx;
      const dy = p[1] - g.sy;
      if (!g.pohnuto && Math.hypot(dx, dy) < PRAH_POHYBU) return;
      g.pohnuto = true;
      st.upraveno = true;
      st.kamera = omezit({ zoom: g.kamera.zoom, x: g.kamera.x + dx, y: g.kamera.y + dy });
      naplanovat();
    } else if (g.typ === 'stisk') {
      const pa = st.ukazatele.get(g.a);
      const pb = st.ukazatele.get(g.b);
      if (!pa || !pb) return;
      const d = Math.max(10, Math.hypot(pa[0] - pb[0], pa[1] - pb[1]));
      const stred: [number, number] = [(pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2];
      const zoom = Math.max(0.01, Math.min(MAX_ZOOM, g.kamera.zoom * (d / g.vzdalenost)));
      const [mx, my] = naMapu(g.kamera, g.stred[0], g.stred[1]);
      st.upraveno = true;
      st.kamera = omezit({ zoom, x: stred[0] - mx * zoom, y: stred[1] - my * zoom });
      naplanovat();
    } else if (g.typ === 'zeton' && g.id === e.pointerId) {
      if (!g.pohnuto && Math.hypot(p[0] - g.sx, p[1] - g.sy) < PRAH_POHYBU) return;
      if (!g.pohnuto) setTaham(true);
      const t = st.mapa.tokeny.find((x) => x.id === g.tokenId);
      if (!g.pohnuto && t) {
        const poh = propsRef.current.pohyb;
        const naTahu = Boolean(poh && poh.naTahu && poh.tokenId === t.id && poh.hlidat !== 'vypnuto');
        g.mereni = zacitTazeni({
          token: { ...t, x: g.start.x, y: g.start.y },
          mapa: st.mapa,
          diag: poh?.diagonaly ?? '5',
          info: { rychlost: Number(t.rychlost) || poh?.rychlost || VYCHOZI_RYCHLOST, naTahu, ujito: naTahu ? poh!.ujito : 0, sprint: naTahu ? poh!.tah?.sprint : false, obtiznyTeren: naTahu ? poh!.tah?.obtiznyTeren : false },
          obchazet: true,
        });
      }
      g.pohnuto = true;
      const [mx, my] = naMapu(st.kamera, p[0], p[1]);
      const p2 = st.mapa.podklad;
      const rx = Math.max(0, Math.min(p2.sirka, mx - g.dx));
      const ry = Math.max(0, Math.min(p2.vyska, my - g.dy));
      const [nx, ny] = st.mapa.mrizka.velikost > 0 ? prichytit(rx, ry, t?.velikost ?? 1, st.mapa.mrizka) : [rx, ry];
      g.nahled = { x: Math.max(0, Math.min(p2.sirka, nx)), y: Math.max(0, Math.min(p2.vyska, ny)) };
      if (g.mereni) {
        // hráč nikdy neprojde zdí: trasa vždy obchází
        posunoutTazeni(g.mereni, Math.round(g.nahled.x * 100) / 100, Math.round(g.nahled.y * 100) / 100, false);
        // prst chvíli stojí na místě → zastávka (bod trasy)
        if (!g.drzeni || Math.hypot(p[0] - g.drzeni.x, p[1] - g.drzeni.y) > 8) {
          if (g.drzeni) clearTimeout(g.drzeni.t);
          g.drzeni = {
            x: p[0],
            y: p[1],
            t: window.setTimeout(() => {
              if (s.current.gesto !== g || !g.mereni) return;
              if (pridatZastavku(g.mereni)) {
                try {
                  navigator.vibrate?.(10);
                } catch {
                  /* vibrace je jen doplněk a prohlížeč ji může odmítnout */
                }
                naplanovat();
              }
            }, 450),
          };
        }
      }
      // u okraje obrazovky posuň kameru
      const okraj = 36;
      let px = 0;
      let py = 0;
      if (p[0] < okraj) px = 6;
      else if (p[0] > st.w - okraj) px = -6;
      if (p[1] < okraj) py = 6;
      else if (p[1] > st.h - okraj) py = -6;
      if (px || py) st.kamera = omezit({ ...st.kamera, x: st.kamera.x + px, y: st.kamera.y + py });
      naplanovat();
    }
  };

  const tap = (p: [number, number]) => {
    const st = s.current;
    const ted = performance.now();
    const pred = st.posledniTap;
    if (pred && ted - pred.t < DVOJTAP_MS && Math.hypot(p[0] - pred.x, p[1] - pred.y) < 40) {
      st.posledniTap = null;
      naMujZeton();
      return;
    }
    st.posledniTap = { t: ted, x: p[0], y: p[1] };
  };

  const onPointerUp = (e: React.PointerEvent) => {
    const st = s.current;
    if (!st.ukazatele.has(e.pointerId)) return;
    const p = st.ukazatele.get(e.pointerId)!;
    st.ukazatele.delete(e.pointerId);
    const zruseno = e.type === 'pointercancel';
    const g = st.gesto;
    if (g.typ === 'posun' && g.id === e.pointerId) {
      if (!g.pohnuto && !zruseno && performance.now() - g.t0 < 350) tap(p);
      st.gesto = { typ: 'nic' };
    } else if (g.typ === 'zeton' && g.id === e.pointerId) {
      st.gesto = { typ: 'nic' };
      setTaham(false);
      if (g.drzeni) clearTimeout(g.drzeni.t);
      if (!g.pohnuto) {
        if (!zruseno && performance.now() - g.t0 < 350) tap(p);
      } else if (!zruseno && (Math.abs(g.nahled.x - g.start.x) > 0.5 || Math.abs(g.nahled.y - g.start.y) > 0.5)) {
        const { tokenId } = g;
        const m = g.mereni;
        const cil = m ? { x: m.kurzor[0], y: m.kurzor[1] } : { ...g.nahled };
        const poh = propsRef.current.pohyb;
        const hlida = Boolean(poh && poh.naTahu && poh.tokenId === tokenId && poh.hlidat !== 'vypnuto');
        if (m && m.zed && poh && poh.hlidat !== 'vypnuto') {
          // přes zeď hráč nesmí (cesta kolem neexistuje)
          propsRef.current.onChyba(new Error('Tudy to nejde – cestu blokuje zeď nebo zavřené dveře'));
          naplanovat();
          return;
        }
        if (hlida && poh!.hlidat === 'blokovat' && st.mapa && m && m.policek > poh!.zbyva) {
          // nad limit: žeton se hned vrátí, na server se to ani neposílá
          propsRef.current.onChyba(new Error(`Nad limit pohybu, zbývá ${zbyvaText(poh!.zbyva, st.mapa.mrizka.stopy || 5)}`));
          naplanovat();
          return;
        }
        const trasa = m ? trasaTazeni(m) : null;
        st.cekajici.set(tokenId, { ...cil, t: performance.now() });
        propsRef.current.onPresun(tokenId, cil.x, cil.y, trasa && trasa.length <= 40 ? trasa : undefined).catch((chyba) => {
          const c = st.cekajici.get(tokenId);
          if (c && c.x === cil.x && c.y === cil.y) st.cekajici.delete(tokenId);
          propsRef.current.onChyba(chyba);
          naplanovat();
        });
      }
    } else if (g.typ === 'stisk') {
      // zbylý prst pokračuje v posunu
      const zbyva = [...st.ukazatele.entries()][0];
      if (zbyva && st.kamera) st.gesto = { typ: 'posun', id: zbyva[0], sx: zbyva[1][0], sy: zbyva[1][1], kamera: st.kamera, t0: 0, pohnuto: true };
      else st.gesto = { typ: 'nic' };
    }
    naplanovat();
  };

  const onWheel = (e: React.WheelEvent) => {
    const st = s.current;
    if (!st.kamera) return;
    const [sx, sy] = bodPlatna(e);
    st.upraveno = true;
    st.kamera = omezit(zoomKolem(st.kamera, sx, sy, Math.exp(-e.deltaY * 0.0015)));
    naplanovat();
  };

  const naMujZeton = () => {
    const k = kameraNaZeton(muj());
    if (!k) return;
    s.current.kamera = k;
    s.current.upraveno = true;
    naplanovat();
  };

  const naCelouMapu = () => {
    const k = celaMapa();
    if (!k) return;
    s.current.kamera = k;
    s.current.upraveno = true;
    naplanovat();
  };

  const mojeViditelne = surova.tokeny?.some((t) => String(t.hrac ?? '') === String(mojeId) && !t.skryty);

  return (
    <div className="hr-mapa" ref={obalRef}>
      <canvas
        ref={platnoRef}
        className={`hr-mapa-platno ${taham ? 'taham' : ''}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onWheel={onWheel}
        onContextMenu={(e) => e.preventDefault()}
      />
      {pohyb?.naTahu && pohyb.hlidat !== 'vypnuto' && (
        <div className={`hr-pohyb-chip ${pohyb.zbyva < 0 ? 'preslo' : ''}`} role="status">
          {pohyb.zbyva < 0 ? `Překročeno o ${poliText(-pohyb.zbyva)}` : `Zbývá ${zbyvaText(pohyb.zbyva, surova.mrizka?.stopy || 5)}`}
          <small>
            ušel jsi {pohyb.ujito} z {pohyb.maxPolicek} polí
          </small>
        </div>
      )}
      {zamknuto && !(pohyb?.naTahu && pohyb.hlidat !== 'vypnuto') && mojeViditelne && (
        <div className="hr-zamek-chip" role="status">
          🔒 {zamknuto}
        </div>
      )}
      {napoveda && smiPohyb && mojeViditelne && !(pohyb?.naTahu && pohyb.hlidat !== 'vypnuto') && !zamknuto && <div className="hr-mapa-napoveda">Svůj žeton přesuneš tažením prstem</div>}
      <div className="hr-mapa-tlacitka">
        <button type="button" className="hr-kulate" onClick={naCelouMapu} aria-label="Celá mapa" title="Celá mapa">
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden>
            <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        {mojeViditelne && (
          <button type="button" className="hr-tlacitko-zeton" onClick={naMujZeton}>
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden>
              <circle cx="12" cy="12" r="7" fill="none" stroke="currentColor" strokeWidth="2" />
              <circle cx="12" cy="12" r="2.5" fill="currentColor" />
              <path d="M12 1.5v3M12 19.5v3M1.5 12h3M19.5 12h3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
            Můj žeton
          </button>
        )}
      </div>
    </div>
  );
}

/** Dosah pohybu kolem žetonu na tahu (políčka, kam ještě dojde kolem zdí a zavřených dveří) a už ušlá trasa. */
function kreslitDosah(ctx: CanvasRenderingContext2D, dpr: number, k: Kamera, mapa: Mapa, poh: PohybHrace, t: Token | undefined, cache: { dosahKlic: string; dosahBody: number[] }) {
  if (!t) return;
  const m = mapa.mrizka;
  const v = Math.max(1, m.velikost);
  const n = Math.min(60, Math.max(0, poh.zbyva));
  const klic = `${mapa.id}|${mapa.verze ?? ''}|${t.x},${t.y},${t.velikost}|${n}|${poh.diagonaly}|${mapa.steny.length}`;
  if (cache.dosahKlic !== klic) {
    cache.dosahKlic = klic;
    const body: number[] = [];
    if (n > 0) {
      const d = spocitatDosah(t.x, t.y, t.velikost, n, m, mapa.steny, mapa.podklad.sirka, mapa.podklad.vyska, poh.diagonaly);
      for (const p of d.policka.values()) body.push(p.x, p.y);
    }
    cache.dosahBody = body;
  }
  ctx.save();
  ctx.setTransform(dpr * k.zoom, 0, 0, dpr * k.zoom, dpr * k.x, dpr * k.y);
  const b = cache.dosahBody;
  if (b.length) {
    ctx.fillStyle = 'rgba(240,207,126,0.24)';
    ctx.strokeStyle = 'rgba(240,207,126,0.4)';
    ctx.lineWidth = 1.2 / k.zoom;
    ctx.beginPath();
    for (let i = 0; i + 1 < b.length; i += 2) ctx.rect(b[i] - v / 2, b[i + 1] - v / 2, v, v);
    ctx.fill();
    ctx.beginPath();
    for (let i = 0; i + 1 < b.length; i += 2) ctx.rect(b[i] - v / 2 + 0.5 / k.zoom, b[i + 1] - v / 2 + 0.5 / k.zoom, v - 1 / k.zoom, v - 1 / k.zoom);
    ctx.stroke();
  }
  const trasa = poh.tah?.trasa ?? [];
  if (trasa.length > 1) {
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.lineWidth = 6 / k.zoom;
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    trasa.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
    ctx.setLineDash([8 / k.zoom, 6 / k.zoom]);
    ctx.lineWidth = 3 / k.zoom;
    ctx.strokeStyle = poh.zbyva < 0 ? 'rgba(255,110,96,0.95)' : 'rgba(240,207,126,0.95)';
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(trasa[0][0], trasa[0][1], 6 / k.zoom, 0, Math.PI * 2);
    ctx.fillStyle = '#f0cf7e';
    ctx.fill();
  }
  ctx.restore();
}
