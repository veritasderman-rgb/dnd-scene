import { useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import type { Mapa, MlhaTah, Token } from '../types';
import type { Kamera, Obdelnik } from './kamera';
import { naMapu, napomer, prizpusobit, viditelnyObdelnik, zoomKolem } from './kamera';
import { prichytit, vzdalenostPolicek } from './tokeny';
import { VykreslovacMapy, zaoblenyObdelnik } from './vykreslovac';
import { VideoPozadi } from './videoPozadi';
import { Ikona } from './Ikony';

export type Nastroj =
  | 'vyber'
  | 'odkrytObdelnik'
  | 'zakrytObdelnik'
  | 'odkrytStetec'
  | 'zakrytStetec'
  | 'odkrytMnohouhelnik'
  | 'zakrytMnohouhelnik'
  | 'kalibrace';

export const JE_MLHA: Record<Nastroj, boolean> = {
  vyber: false,
  odkrytObdelnik: true,
  zakrytObdelnik: true,
  odkrytStetec: true,
  zakrytStetec: true,
  odkrytMnohouhelnik: true,
  zakrytMnohouhelnik: true,
  kalibrace: false,
};

export interface PlatnoApi {
  prizpusobit(): void;
  /** viditelná část mapy v pixelech podkladu */
  viditelny(): Obdelnik | null;
  /** střed obrazovky v souřadnicích mapy */
  stred(): [number, number];
  zoom(faktor: number): void;
  /** přesune kameru tak, aby byl bod uprostřed */
  naStred(x: number, y: number): void;
}

export const MIME_ZETON = 'application/x-dnd-zeton';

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
  /** konec = false během tažení (náhled k průběžnému uložení), true po puštění */
  onTokeny: (tokeny: Token[], konec: boolean) => void;
  onTah: (tah: MlhaTah) => void;
  onKalibrace: (x1: number, y1: number, x2: number, y2: number) => void;
  onDrop: (data: string, x: number, y: number) => void;
}

type Akce =
  | { typ: 'posun'; sx: number; sy: number; kx: number; ky: number }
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
    }
  | { typ: 'ram'; x0: number; y0: number; x1: number; y1: number; pridat: boolean; puvodni: string[] }
  | { typ: 'obdelnik'; x0: number; y0: number; x1: number; y1: number; ucel: 'odkryt' | 'zakryt' | 'kalibrace' }
  | { typ: 'stetec'; body: number[]; ucel: 'odkryt' | 'zakryt' };

const zaokr = (v: number) => Math.round(v * 10) / 10;

export default function PlatnoEditoru(props: Props) {
  const propsRef = useRef(props);
  propsRef.current = props;
  const obalRef = useRef<HTMLDivElement>(null);
  const platnoRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLDivElement>(null);
  const vykreslovac = useRef<VykreslovacMapy | null>(null);
  const video = useRef<VideoPozadi | null>(null);
  const raf = useRef(0);
  const [zoomText, setZoomText] = useState('100 %');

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
  });

  const naplanovat = () => {
    if (!raf.current) raf.current = requestAnimationFrame(kreslit);
  };

  const zmenitKameru = (k: Kamera) => {
    s.current.kamera = k;
    setZoomText(`${Math.round(k.zoom * 100)} %`);
    naplanovat();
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
    const v = vykreslovac.current;
    if (!c || !v) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const st = s.current;
    const { mapa, vybrane, naTv, nastroj } = propsRef.current;
    if (st.prizpusobitPri === mapa.id && st.w > 0) {
      st.prizpusobitPri = -1;
      const p = mapa.podklad;
      st.kamera = prizpusobit({ x: 0, y: 0, sirka: p.sirka, vyska: p.vyska }, st.w, st.h, 36);
      setZoomText(`${Math.round(st.kamera.zoom * 100)} %`);
    }
    const k = st.kamera;
    const p = mapa.podklad;
    if (videoRef.current) {
      videoRef.current.style.width = `${p.sirka}px`;
      videoRef.current.style.height = `${p.vyska}px`;
      videoRef.current.style.transform = `translate3d(${k.x}px, ${k.y}px, 0) scale(${k.zoom})`;
    }
    v.kreslit(ctx, {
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
    });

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
    // pravítko při tažení žetonu
    if (a?.typ === 'zeton' && a.pohnuto) {
      const z = a.start.get(a.primarni);
      const t = (st.nahled ?? mapa.tokeny).find((x) => x.id === a.primarni);
      if (z && t) {
        const m = mapa.mrizka;
        const pole = vzdalenostPolicek(t.x - z.x, t.y - z.y, m);
        ctx.save();
        ctx.setLineDash([6, 5]);
        ctx.lineWidth = 2;
        ctx.strokeStyle = 'rgba(240,207,126,0.9)';
        ctx.beginPath();
        ctx.moveTo(sx(z.x), sy(z.y));
        ctx.lineTo(sx(t.x), sy(t.y));
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.arc(sx(z.x), sy(z.y), 4, 0, Math.PI * 2);
        ctx.fillStyle = '#f0cf7e';
        ctx.fill();
        ctx.restore();
        const r = (t.velikost * m.velikost * k.zoom) / 2;
        stitek(ctx, `${pole} ${pole === 1 ? 'pole' : pole >= 2 && pole <= 4 ? 'pole' : 'polí'} · ${pole * m.stopy} ft`, sx(t.x), sy(t.y) - r - 16, '#f0cf7e');
      }
    }
  }

  /* ------------------------------------------------------------------ životní cyklus */
  useEffect(() => {
    const v = new VykreslovacMapy('pj', naplanovat);
    vykreslovac.current = v;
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
    };
    const ro = new ResizeObserver(zmerit);
    if (obalRef.current) ro.observe(obalRef.current);
    zmerit();
    return () => {
      ro.disconnect();
      v.zrusit();
      vykreslovac.current = null;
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

  useEffect(() => {
    s.current.mnohouhelnik = [];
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
      zmenitKameru({ ...k, x: s.current.w / 2 - x * k.zoom, y: s.current.h / 2 - y * k.zoom });
    },
  };

  /* ------------------------------------------------------------------ vstup */
  const aktualizovatKurzor = () => {
    const c = platnoRef.current;
    if (!c) return;
    const st = s.current;
    const n = propsRef.current.nastroj;
    let kurzor = 'default';
    if (st.akce?.typ === 'posun') kurzor = 'grabbing';
    else if (st.mezernik) kurzor = 'grab';
    else if (st.akce?.typ === 'zeton') kurzor = 'grabbing';
    else if (n === 'vyber') kurzor = st.najety ? 'grab' : 'default';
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

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = platnoRef.current;
    if (!c) return;
    c.focus({ preventScroll: true });
    const st = s.current;
    const [px, py] = souradnice(e);
    const [mx, my] = naMapu(st.kamera, px, py);
    const pr = propsRef.current;
    const posun = e.button === 1 || e.button === 2 || (e.button === 0 && st.mezernik);
    if (posun) {
      e.preventDefault();
      st.akce = { typ: 'posun', sx: px, sy: py, kx: st.kamera.x, ky: st.kamera.y };
      c.setPointerCapture(e.pointerId);
      aktualizovatKurzor();
      return;
    }
    if (e.button !== 0) return;
    const n = pr.nastroj;
    if (n === 'vyber') {
      const t = zasah(mx, my);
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
        st.akce = { typ: 'zeton', primarni: t.id, start, offX: mx - t.x, offY: my - t.y, dx: 0, dy: 0, pohnuto: false, sx: px, sy: py, odeslano: 0 };
      } else {
        const pridat = e.shiftKey || e.ctrlKey || e.metaKey;
        if (!pridat && pr.vybrane.length) pr.onVyber([]);
        st.akce = { typ: 'ram', x0: mx, y0: my, x1: mx, y1: my, pridat, puvodni: pridat ? pr.vybrane : [] };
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
    c.setPointerCapture(e.pointerId);
    naplanovat();
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const st = s.current;
    const [px, py] = souradnice(e);
    st.mys = [px, py];
    st.alt = e.altKey;
    const [mx, my] = naMapu(st.kamera, px, py);
    const pr = propsRef.current;
    const a = st.akce;
    if (!a) {
      if (pr.nastroj === 'vyber') {
        const t = zasah(mx, my);
        const id = t?.id ?? null;
        if (id !== st.najety) {
          st.najety = id;
          aktualizovatKurzor();
        }
      }
      if (pr.nastroj !== 'vyber' && pr.nastroj !== 'kalibrace') naplanovat();
      return;
    }
    if (a.typ === 'posun') {
      zmenitKameru({ ...st.kamera, x: a.kx + px - a.sx, y: a.ky + py - a.sy });
      return;
    }
    if (a.typ === 'zeton') {
      if (!a.pohnuto && Math.hypot(px - a.sx, py - a.sy) < 3) return;
      a.pohnuto = true;
      const z = a.start.get(a.primarni)!;
      const t = pr.mapa.tokeny.find((x) => x.id === a.primarni);
      let nx = mx - a.offX;
      let ny = my - a.offY;
      if (!e.altKey && t) [nx, ny] = prichytit(nx, ny, t.velikost, pr.mapa.mrizka);
      a.dx = nx - z.x;
      a.dy = ny - z.y;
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
    const a = st.akce;
    const c = platnoRef.current;
    if (c?.hasPointerCapture(e.pointerId)) c.releasePointerCapture(e.pointerId);
    if (!a) return;
    st.akce = null;
    const pr = propsRef.current;
    const [px, py] = souradnice(e);
    const [mx, my] = naMapu(st.kamera, px, py);
    if (a.typ === 'zeton') {
      if (a.pohnuto && st.nahled && (a.dx !== 0 || a.dy !== 0)) pr.onTokeny(st.nahled, true);
      st.nahled = null;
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

  const uzavritMnohouhelnik = () => {
    const st = s.current;
    const pr = propsRef.current;
    const b = st.mnohouhelnik;
    st.mnohouhelnik = [];
    if (b.length >= 6) pr.onTah({ typ: pr.nastroj === 'zakrytMnohouhelnik' ? 'zakryt' : 'odkryt', tvar: 'mnohouhelnik', body: b });
    naplanovat();
  };

  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    const st = s.current;
    const [px, py] = souradnice(e);
    const jednotka = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1;
    const d = e.deltaY * jednotka;
    const faktor = Math.exp(-d * (e.ctrlKey ? 0.01 : 0.0018));
    zmenitKameru(zoomKolem(st.kamera, px, py, faktor));
  };

  useEffect(() => {
    const c = platnoRef.current;
    if (!c) return;
    c.addEventListener('wheel', onWheel, { passive: false });
    return () => c.removeEventListener('wheel', onWheel);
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
      if (e.code === 'Space') {
        e.preventDefault();
        if (!s.current.mezernik) {
          s.current.mezernik = true;
          aktualizovatKurzor();
        }
      }
      const n = propsRef.current.nastroj;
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
          if (s.current.najety) {
            s.current.najety = null;
            aktualizovatKurzor();
          }
          naplanovat();
        }}
        onDoubleClick={() => {
          const n = propsRef.current.nastroj;
          if (n === 'odkrytMnohouhelnik' || n === 'zakrytMnohouhelnik') uzavritMnohouhelnik();
        }}
        onContextMenu={(e) => e.preventDefault()}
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
      <div className="me-zoom">
        <button type="button" title="Oddálit (−)" onClick={() => props.apiRef.current?.zoom(1 / 1.25)}>
          <Ikona jmeno="minus" velikost={16} />
        </button>
        <button type="button" className="me-zoom-text" title="Přizpůsobit (F)" onClick={prizpusobitTed}>
          {zoomText}
        </button>
        <button type="button" title="Přiblížit (+)" onClick={() => props.apiRef.current?.zoom(1.25)}>
          <Ikona jmeno="plus" velikost={16} />
        </button>
      </div>
    </div>
  );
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
