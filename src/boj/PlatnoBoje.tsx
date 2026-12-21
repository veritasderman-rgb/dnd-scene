import { useEffect, useRef } from 'react';
import type { Mapa, PravidlaBoje, SablonaDosahu, Token } from '../types';
import { kreslitTazeni, odebratZastavku, posledniPohybZetonu, posunoutTazeni, pridatZastavku, trasaTazeni, ukoncitVysilani, vysilatTazeni, zacitTazeni } from '../mapa/tazeni';
import type { InfoPohybu, Tazeni as MereniTazeni } from '../mapa/tazeni';
import type { PresunZetonu } from '../mapa/PlatnoEditoru';
import { VYCHOZI_RYCHLOST } from './vzdalenost';
import { stulZAdresy } from '../hdmi/kanal';
import type { Kamera, Obdelnik } from '../mapa/kamera';
import { naMapu, prizpusobit, viditelnyObdelnik, zoomKolem } from '../mapa/kamera';
import { DetektorKolecka, nacistPredvolby } from '../mapa/navigace';
import { prichytit } from '../mapa/tokeny';
import { VykreslovacMapy } from '../mapa/vykreslovac';
import { zmerPlatno } from '../tv/platno';
import type { PrekryvBoje } from './kresleniBoje';

export interface ApiPlatnaBoje {
  naStred: (x: number, y: number) => void;
  viditelny: () => Obdelnik | null;
  prizpusobit: () => void;
}

interface Props {
  mapa: Mapa;
  naTahu: string | null;
  vybrany: string | null;
  zasazene?: ReadonlySet<string>;
  prekryv: PrekryvBoje | null;
  /** šablona plošného kouzla (jen lokální, nebo i na mapě) */
  sablona: SablonaDosahu | null;
  /** režim plošného kouzla: tažení po mapě posouvá / otáčí šablonu */
  rezimAoe: boolean;
  barvyHracu?: ReadonlyMap<string, string>;
  hodina?: number | null;
  /** žeton puštěn (souřadnice přichycené na mřížku); presun = změřená trasa (zastávky, cesta kolem zdí) */
  onPresun: (tokenId: string, x: number, y: number, presun?: PresunZetonu) => void;
  /** způsob měření vzdáleností */
  diagonaly: PravidlaBoje['diagonaly'];
  /** rychlost a tah žetonu pro měření při tažení */
  infoPohybu?: (t: Token) => InfoPohybu;
  /** „↩ Vrátit pohyb“ – poslední zapamatovaný přesun žetonu */
  onVratitPohyb?: (tokenId: string) => void;
  onKlepnuti: (tokenId: string) => void;
  onAoe: (x: number, y: number) => void;
  /** pravý klik nebo dlouhý stisk na dveřích (id stěny) */
  onDvere?: (stenaId: string) => void;
  apiRef?: React.MutableRefObject<ApiPlatnaBoje | null>;
}

interface Tazeni {
  druh: 'zeton' | 'posun' | 'aoe' | 'pinch';
  id?: string;
  sx: number;
  sy: number;
  tx: number;
  ty: number;
  x: number;
  y: number;
  pohnuto: boolean;
  kamera?: Kamera;
  vzdalenost?: number;
  stred?: [number, number];
  /** měření při tažení žetonu */
  mereni?: MereniTazeni | null;
  drzeni?: { x: number; y: number; t: number } | null;
  zastavkaCas?: number;
  /** dlouhý stisk na dveřích (čeká se ~500 ms bez posunu) */
  dvere?: { id: string; t: number } | null;
}

/** Přiblížení a posun plátna se pamatují po dobu sezení prohlížeče, zvlášť pro každou mapu. */
const klicKamery = (mapaId: number) => `dnd-boj-kamera-${mapaId}`;
const DLOUHY_STISK_MS = 500;

/** Uložený pohled: zoom a střed v pixelech podkladu (nezávisle na velikosti okna). */
function nacistKameru(mapaId: number, w: number, h: number): Kamera | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(klicKamery(mapaId)) || 'null') as { zoom?: unknown; cx?: unknown; cy?: unknown } | null;
    if (!v || typeof v.zoom !== 'number' || typeof v.cx !== 'number' || typeof v.cy !== 'number') return null;
    if (![v.zoom, v.cx, v.cy].every(Number.isFinite) || v.zoom <= 0) return null;
    return { zoom: v.zoom, x: w / 2 - v.cx * v.zoom, y: h / 2 - v.cy * v.zoom };
  } catch { // poškozený nebo nedostupný uložený pohled se zahodí
    return null;
  }
}

/** Vzdálenost bodu od úsečky. */
function odUsecky(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1, dy = y2 - y1;
  const d2 = dx * dx + dy * dy;
  const t = d2 > 0 ? Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / d2)) : 0;
  return Math.hypot(px - (x1 + dx * t), py - (y1 + dy * t));
}

/** Mapa bojové obrazovky: pohled PJ, posun a zoom (prsty, kolečko, touchpad), tažení žetonů, překryv tahu. */
export default function PlatnoBoje(pr: Props) {
  const platnoRef = useRef<HTMLCanvasElement>(null);
  const prRef = useRef(pr);
  prRef.current = pr;
  const st = useRef({ rucne: false, kamera: null as Kamera | null, mapaId: -1, w: 0, h: 0, dpr: 1, tazeni: null as Tazeni | null, ukazatele: new Map<number, [number, number]>(), ulozeno: '', ukladani: 0, zapis: null as (() => void) | null });
  const vykreslovac = useRef<VykreslovacMapy | null>(null);
  const raf = useRef(0);
  const detektor = useRef(new DetektorKolecka());
  const kreslitRef = useRef<() => void>(() => {});

  const naplanovat = () => {
    if (!raf.current) raf.current = requestAnimationFrame(() => kreslitRef.current());
  };

  /** Žeton s posledním zapamatovaným přesunem (vybraný, jinak ten na tahu), který pořád stojí v cíli. */
  function zetonKVraceni(): Token | null {
    const p = prRef.current;
    if (!p.onVratitPohyb) return null;
    for (const id of [p.vybrany, p.naTahu]) {
      const t = id ? p.mapa.tokeny.find((x) => x.id === id) : null;
      if (t && posledniPohybZetonu(p.mapa.id, t)) return t;
    }
    return null;
  }

  const poslatMereni = (t: Tazeni) => {
    const p = prRef.current;
    const tok = p.mapa.tokeny.find((x) => x.id === t.id);
    if (t.mereni && tok && !tok.skryty) vysilatTazeni(stulZAdresy(), p.mapa.id, t.mereni.vykres);
  };
  const zastavka = (t: Tazeni): boolean => {
    if (!t.mereni) return false;
    const ted = performance.now();
    if (ted - (t.zastavkaCas ?? 0) < 150) return false;
    t.zastavkaCas = ted;
    const ok = pridatZastavku(t.mereni);
    if (ok) poslatMereni(t);
    naplanovat();
    return ok;
  };
  const zrusitTazeni = () => {
    const s = st.current;
    const t = s.tazeni;
    if (t?.druh !== 'zeton') return;
    if (t.drzeni) clearTimeout(t.drzeni.t);
    if (t.mereni && t.pohnuto) ukoncitVysilani(stulZAdresy(), prRef.current.mapa.id, null);
    s.tazeni = null;
    naplanovat();
  };

  // klávesy během tažení žetonu: Mezerník = zastávka, Backspace = zpět o zastávku, Esc = zrušit, Ctrl = skrz zdi
  useEffect(() => {
    const ctrl = (drzi: boolean) => {
      const t = st.current.tazeni;
      if (t?.druh !== 'zeton' || !t.mereni || !t.pohnuto) return;
      if (posunoutTazeni(t.mereni, t.mereni.kurzor[0], t.mereni.kurzor[1], drzi)) {
        poslatMereni(t);
        naplanovat();
      }
    };
    const dolu = (e: KeyboardEvent) => {
      if (e.key === 'Control' || e.key === 'Meta') return ctrl(true);
      const t = st.current.tazeni;
      if (t?.druh !== 'zeton' || !t.pohnuto) return;
      let hotovo = true;
      if (e.key === 'Escape') zrusitTazeni();
      else if (e.code === 'Space') {
        if (!e.repeat) zastavka(t);
      } else if ((e.key === 'Backspace' || e.key === 'Delete') && t.mereni) {
        if (odebratZastavku(t.mereni)) {
          poslatMereni(t);
          naplanovat();
        }
      } else hotovo = false;
      if (hotovo) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    };
    const nahoru = (e: KeyboardEvent) => {
      if (e.key === 'Control' || e.key === 'Meta') ctrl(false);
    };
    window.addEventListener('keydown', dolu, true);
    window.addEventListener('keyup', nahoru, true);
    return () => {
      window.removeEventListener('keydown', dolu, true);
      window.removeEventListener('keyup', nahoru, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Zapíše ručně nastavený pohled do sessionStorage (se zpožděním, ať se nepíše při každém snímku). */
  const zapamatovatKameru = () => {
    const s = st.current;
    if (!s.kamera || s.mapaId < 0 || s.w <= 1 || s.h <= 1) return;
    const mapaId = s.mapaId;
    const text = s.rucne
      ? JSON.stringify({ zoom: Number(s.kamera.zoom.toFixed(5)), cx: Math.round((s.w / 2 - s.kamera.x) / s.kamera.zoom), cy: Math.round((s.h / 2 - s.kamera.y) / s.kamera.zoom) })
      : '';
    const klic = `${mapaId}|${text}`;
    if (klic === s.ulozeno) return;
    // čekající zápis jiné mapy se nesmí ztratit (PJ přepnul mapu hned po posunu)
    clearTimeout(s.ukladani);
    if (s.zapis && !s.ulozeno.startsWith(`${mapaId}|`)) s.zapis();
    s.ulozeno = klic;
    const zapis = () => {
      if (s.zapis === zapis) s.zapis = null;
      try {
        if (text) sessionStorage.setItem(klicKamery(mapaId), text);
        else sessionStorage.removeItem(klicKamery(mapaId));
      } catch {
        /* plné nebo zakázané úložiště – pohled se jen nezapamatuje */
      }
    };
    s.zapis = zapis;
    s.ukladani = window.setTimeout(zapis, 250);
  };

  const vychoziKamera = () => {
    const s = st.current;
    const m = prRef.current.mapa;
    return prizpusobit({ x: 0, y: 0, sirka: m.podklad.sirka, vyska: m.podklad.vyska }, Math.max(1, s.w), Math.max(1, s.h), 16);
  };

  kreslitRef.current = () => {
    raf.current = 0;
    const c = platnoRef.current;
    const v = vykreslovac.current;
    const s = st.current;
    const p = prRef.current;
    if (!c || !v) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    if (!s.kamera || s.mapaId !== p.mapa.id) {
      // jiná mapa (nebo první kreslení): uložený pohled z tohoto sezení, jinak celá mapa
      const ulozena = s.mapaId !== p.mapa.id && s.w > 1 && s.h > 1 ? nacistKameru(p.mapa.id, s.w, s.h) : null;
      if (s.mapaId !== p.mapa.id) s.rucne = Boolean(ulozena);
      s.kamera = ulozena ?? vychoziKamera();
      // plátno ještě nemá rozměr → uložený pohled se zkusí znovu po změření
      if (s.w > 1 && s.h > 1) s.mapaId = p.mapa.id;
    }
    const k = s.kamera;
    zapamatovatKameru();
    const t = s.tazeni;
    const vratitTok = zetonKVraceni();
    const tokeny: Token[] = t?.druh === 'zeton' && t.pohnuto ? p.mapa.tokeny.map((x) => (x.id === t.id ? { ...x, x: t.x, y: t.y } : x)) : p.mapa.tokeny;
    const doplnky = p.sablona ? { ...p.mapa.doplnky, sablony: [...p.mapa.doplnky.sablony.filter((x) => x.id !== p.sablona!.id), p.sablona] } : p.mapa.doplnky;
    const animuje = v.kreslit(ctx, {
      sirka: s.w,
      vyska: s.h,
      dpr: s.dpr,
      kamera: k,
      podklad: p.mapa.podklad,
      mrizka: p.mapa.mrizka,
      mlha: p.mapa.mlha,
      tokeny,
      kreslitPodklad: true,
      vybrane: p.vybrany ? new Set([p.vybrany]) : undefined,
      steny: p.mapa.steny,
      dynamika: p.mapa.dynamika,
      naTahu: p.naTahu,
      cas: performance.now(),
      kreslitSteny: true,
      barvyHracu: p.barvyHracu,
      doplnky,
      vybranaSablona: p.sablona?.id ?? null,
      zasazene: p.zasazene,
      hodina: p.hodina ?? null,
      boj: p.prekryv,
      podZetony: (c) => {
        if (t?.druh === 'zeton' && t.pohnuto && t.mereni) kreslitTazeni(c, t.mereni.vykres, k, s.dpr, p.mapa.mrizka, { cast: 'pod' });
        else if (!t && vratitTok) {
          const z = posledniPohybZetonu(p.mapa.id, vratitTok);
          if (z) kreslitTazeni(c, z.vykres, k, s.dpr, p.mapa.mrizka, { cast: 'pod', slabe: true, alfa: 0.75 });
        }
      },
    });
    // měření při tažení: popisek nad žetony (políčka, duch a trasa se kreslí pod žetony)
    if (t?.druh === 'zeton' && t.pohnuto && t.mereni) kreslitTazeni(ctx, t.mereni.vykres, k, s.dpr, p.mapa.mrizka, { cast: 'nad' });
    if (animuje || p.naTahu || p.zasazene?.size) naplanovat();
  };

  useEffect(() => {
    const v = new VykreslovacMapy('pj', () => naplanovat());
    vykreslovac.current = v;
    const zmerit = () => {
      const c = platnoRef.current;
      if (!c) return;
      const { w, h, dpr } = zmerPlatno(c, 2);
      const s = st.current;
      const zmena = s.w !== w || s.h !== h;
      s.w = w;
      s.h = h;
      s.dpr = dpr;
      // dokud PJ s pohledem nehýbal, mapa se vejde celá i po změně rozvržení
      if (zmena && !s.rucne) s.kamera = null;
      naplanovat();
    };
    zmerit();
    const ro = new ResizeObserver(zmerit);
    if (platnoRef.current) ro.observe(platnoRef.current);
    return () => {
      ro.disconnect();
      zrusitDrzeniDveri(st.current.tazeni);
      clearTimeout(st.current.ukladani);
      st.current.zapis?.();
      v.zrusit();
      cancelAnimationFrame(raf.current);
      raf.current = 0;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    naplanovat();
  });

  useEffect(() => {
    if (!pr.apiRef) return;
    pr.apiRef.current = {
      naStred: (x, y) => {
        const s = st.current;
        if (!s.kamera) return;
        s.kamera = { ...s.kamera, x: s.w / 2 - x * s.kamera.zoom, y: s.h / 2 - y * s.kamera.zoom };
        s.rucne = true;
        naplanovat();
      },
      viditelny: () => {
        const s = st.current;
        return s.kamera ? viditelnyObdelnik(s.kamera, s.w, s.h) : null;
      },
      prizpusobit: () => {
        st.current.kamera = vychoziKamera();
        st.current.rucne = false;
        naplanovat();
      },
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pr.apiRef]);

  /* ------------------------------------------------------------------ ovládání */
  const bod = (e: { clientX: number; clientY: number }): [number, number] => {
    const r = platnoRef.current!.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };

  const zasah = (sx: number, sy: number): Token | null => {
    const s = st.current;
    const p = prRef.current;
    if (!s.kamera) return null;
    const [mx, my] = naMapu(s.kamera, sx, sy);
    const serazene = [...p.mapa.tokeny].sort((a, b) => a.velikost - b.velikost);
    for (const t of serazene) {
      const r = Math.max((t.velikost * p.mapa.mrizka.velikost) / 2, 14 / s.kamera.zoom);
      if ((t.x - mx) ** 2 + (t.y - my) ** 2 <= r * r) return t;
    }
    return null;
  };

  /** Dveře pod bodem obrazovky (jen typ „dveře“; zdi a okna se z boje nepřepínají). */
  const zasahDveri = (sx: number, sy: number): string | null => {
    const s = st.current;
    const p = prRef.current;
    if (!s.kamera || !p.onDvere) return null;
    const [mx, my] = naMapu(s.kamera, sx, sy);
    const tolerance = 14 / s.kamera.zoom;
    let nej: string | null = null;
    let nejD = tolerance;
    for (const z of p.mapa.steny) {
      if (z.typ !== 'dvere') continue;
      const d = odUsecky(mx, my, z.body[0], z.body[1], z.body[2], z.body[3]);
      if (d <= nejD) {
        nejD = d;
        nej = z.id;
      }
    }
    return nej;
  };
  const zrusitDrzeniDveri = (t: Tazeni | null) => {
    if (t?.dvere) clearTimeout(t.dvere.t);
    if (t) t.dvere = null;
  };

  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = st.current;
    const p = prRef.current;
    if (!s.kamera) return;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    const [sx, sy] = bod(e);
    s.ukazatele.set(e.pointerId, [sx, sy]);
    if (s.ukazatele.size === 2) {
      const [a, b] = [...s.ukazatele.values()];
      zrusitDrzeniDveri(s.tazeni);
      s.tazeni = { druh: 'pinch', sx, sy, tx: 0, ty: 0, x: 0, y: 0, pohnuto: true, kamera: s.kamera, vzdalenost: Math.hypot(a[0] - b[0], a[1] - b[1]), stred: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] };
      naplanovat();
      return;
    }
    if (s.ukazatele.size > 2) return;
    if (p.rezimAoe && e.button !== 1) {
      const [mx, my] = naMapu(s.kamera, sx, sy);
      s.tazeni = { druh: 'aoe', sx, sy, tx: mx, ty: my, x: mx, y: my, pohnuto: false };
      p.onAoe(mx, my);
      return;
    }
    // pravý klik na dveřích je přepne (pravé tlačítko jinak posouvá pohled)
    if (e.button === 2) {
      const dvere = zasahDveri(sx, sy);
      if (dvere) {
        s.tazeni = null;
        p.onDvere?.(dvere);
        return;
      }
    }
    const t = e.button === 0 ? zasah(sx, sy) : null;
    if (t) s.tazeni = { druh: 'zeton', id: t.id, sx, sy, tx: t.x, ty: t.y, x: t.x, y: t.y, pohnuto: false };
    else {
      const tah: Tazeni = { druh: 'posun', sx, sy, tx: s.kamera.x, ty: s.kamera.y, x: 0, y: 0, pohnuto: false };
      s.tazeni = tah;
      // dlouhý stisk na dveřích (bez posunu) je přepne; žeton nad dveřmi má přednost
      const dvere = e.button === 0 ? zasahDveri(sx, sy) : null;
      if (dvere) {
        tah.dvere = { id: dvere, t: window.setTimeout(() => {
          tah.dvere = null;
          if (st.current.tazeni !== tah || tah.pohnuto) return;
          // stisk je vyřízený: další pohyb prstu už pohled neposune
          st.current.tazeni = null;
          prRef.current.onDvere?.(dvere);
          try {
            navigator.vibrate?.(12);
          } catch {
            /* vibrace je jen doplněk a prohlížeč ji může odmítnout */
          }
        }, DLOUHY_STISK_MS) };
      }
    }
  };

  const onMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = st.current;
    const t = s.tazeni;
    if (!s.ukazatele.has(e.pointerId) || !t || !s.kamera) return;
    const [sx, sy] = bod(e);
    s.ukazatele.set(e.pointerId, [sx, sy]);
    if (t.druh === 'pinch') {
      if (s.ukazatele.size < 2 || !t.kamera || !t.vzdalenost || !t.stred) return;
      const [a, b] = [...s.ukazatele.values()];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      const stred: [number, number] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const k = zoomKolem(t.kamera, t.stred[0], t.stred[1], d / t.vzdalenost);
      s.kamera = { ...k, x: k.x + stred[0] - t.stred[0], y: k.y + stred[1] - t.stred[1] };
      s.rucne = true;
      naplanovat();
      return;
    }
    if (t.druh === 'zeton' && e.button === 2 && (e.buttons & 2) && t.pohnuto) {
      zastavka(t);
      return;
    }
    const dx = sx - t.sx, dy = sy - t.sy;
    if (!t.pohnuto && Math.hypot(dx, dy) > 6) {
      t.pohnuto = true;
      zrusitDrzeniDveri(t);
      const p = prRef.current;
      const tok = t.druh === 'zeton' ? p.mapa.tokeny.find((x) => x.id === t.id) : null;
      if (tok) t.mereni = zacitTazeni({ token: tok, mapa: p.mapa, diag: p.diagonaly, info: p.infoPohybu?.(tok) ?? { rychlost: tok.rychlost || VYCHOZI_RYCHLOST, naTahu: false, ujito: 0 }, obchazet: nacistPredvolby().obchazetZdi });
    }
    if (!t.pohnuto) return;
    if (t.druh === 'posun') {
      s.kamera = { ...s.kamera, x: t.tx + dx, y: t.ty + dy };
      s.rucne = true;
    }
    else if (t.druh === 'zeton') {
      t.x = t.tx + dx / s.kamera.zoom;
      t.y = t.ty + dy / s.kamera.zoom;
      const p = prRef.current;
      const tok = p.mapa.tokeny.find((x) => x.id === t.id);
      if (t.mereni && tok) {
        const [px, py] = e.altKey ? [t.x, t.y] : prichytit(t.x, t.y, tok.velikost, p.mapa.mrizka);
        const xx = Math.round(Math.max(0, Math.min(p.mapa.podklad.sirka, px)) * 10) / 10;
        const yy = Math.round(Math.max(0, Math.min(p.mapa.podklad.vyska, py)) * 10) / 10;
        posunoutTazeni(t.mereni, xx, yy, e.ctrlKey || e.metaKey);
        if (!tok.skryty) vysilatTazeni(stulZAdresy(), p.mapa.id, { ...t.mereni.vykres, x: t.x, y: t.y });
        // dotyk: prst chvíli stojí → zastávka
        if (e.pointerType === 'touch' && (!t.drzeni || Math.hypot(sx - t.drzeni.x, sy - t.drzeni.y) > 8)) {
          if (t.drzeni) clearTimeout(t.drzeni.t);
          t.drzeni = { x: sx, y: sy, t: window.setTimeout(() => {
            if (st.current.tazeni !== t) return;
            if (zastavka(t)) {
              try {
                navigator.vibrate?.(10);
              } catch {
                /* vibrace je jen doplněk a prohlížeč ji může odmítnout */
              }
            }
          }, 450) };
        }
      }
    } else if (t.druh === 'aoe') {
      const [mx, my] = naMapu(s.kamera, sx, sy);
      prRef.current.onAoe(mx, my);
    }
    naplanovat();
  };

  const onUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = st.current;
    s.ukazatele.delete(e.pointerId);
    const t = s.tazeni;
    if (!t) return;
    zrusitDrzeniDveri(t);
    if (t.druh === 'pinch') {
      if (s.ukazatele.size === 0) s.tazeni = null;
      return;
    }
    s.tazeni = null;
    const p = prRef.current;
    if (t.druh === 'zeton' && t.drzeni) clearTimeout(t.drzeni.t);
    if (t.druh === 'zeton' && t.id) {
      if (t.pohnuto) {
        const tok = p.mapa.tokeny.find((x) => x.id === t.id);
        if (tok && e.type !== 'pointercancel') {
          const m = t.mereni;
          const xx = m ? m.kurzor[0] : Math.max(0, Math.min(p.mapa.podklad.sirka, prichytit(t.x, t.y, tok.velikost, p.mapa.mrizka)[0]));
          const yy = m ? m.kurzor[1] : Math.max(0, Math.min(p.mapa.podklad.vyska, prichytit(t.x, t.y, tok.velikost, p.mapa.mrizka)[1]));
          if (xx !== tok.x || yy !== tok.y) p.onPresun(t.id, xx, yy, m ? { tokenId: t.id, trasa: trasaTazeni(m), policek: m.policek, vykres: m.vykres } : undefined);
          else if (m && !tok.skryty) ukoncitVysilani(stulZAdresy(), p.mapa.id, null);
        } else if (t.mereni) ukoncitVysilani(stulZAdresy(), p.mapa.id, null);
      } else p.onKlepnuti(t.id);
    }
    naplanovat();
  };

  const onWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    const s = st.current;
    if (!s.kamera) return;
    const a = detektor.current.vyhodnotit(e.nativeEvent, nacistPredvolby().kolecko);
    const [sx, sy] = bod(e);
    s.rucne = true;
    if (a.typ === 'zoom') s.kamera = zoomKolem(s.kamera, sx, sy, a.faktor);
    else s.kamera = { ...s.kamera, x: s.kamera.x - a.dx, y: s.kamera.y - a.dy };
    naplanovat();
  };

  // kolečko bez posunu stránky
  useEffect(() => {
    const c = platnoRef.current;
    if (!c) return;
    const zabran = (e: WheelEvent) => e.preventDefault();
    c.addEventListener('wheel', zabran, { passive: false });
    return () => c.removeEventListener('wheel', zabran);
  }, []);

  const vratit = zetonKVraceni();
  return (
    <>
    {vratit && (
      <button type="button" className="bj-vratit-pohyb" onClick={() => pr.onVratitPohyb?.(vratit.id)} title="Vrátit žeton na začátek posledního přesunu">
        ↩ Vrátit pohyb <small>{vratit.nazev}</small>
      </button>
    )}
    <canvas
      ref={platnoRef}
      className={`bj-platno ${pr.rezimAoe ? 'aoe' : ''}`}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onWheel={onWheel}
      onContextMenu={(e) => {
        e.preventDefault();
        const t = st.current.tazeni;
        if (t?.druh === 'zeton' && t.pohnuto) zastavka(t);
      }}
      aria-label="Bojová mapa: tažením posuneš pohled, žetonem pohneš, dvěma prsty přiblížíš, dveře přepneš pravým klikem nebo dlouhým stiskem"
    />
    </>
  );
}
