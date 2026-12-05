import { useEffect, useRef } from 'react';
import type { Mapa, SablonaDosahu, Token } from '../types';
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
  /** žeton puštěn (souřadnice přichycené na mřížku) */
  onPresun: (tokenId: string, x: number, y: number) => void;
  onKlepnuti: (tokenId: string) => void;
  onAoe: (x: number, y: number) => void;
  /** popisek během tažení (např. „+3 pole · zbývá 1“), barva podle limitu */
  nahledPresunu?: (tokenId: string, x: number, y: number) => { text: string; nad: boolean } | null;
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
}

/** Mapa bojové obrazovky: pohled PJ, posun a zoom (prsty, kolečko, touchpad), tažení žetonů, překryv tahu. */
export default function PlatnoBoje(pr: Props) {
  const platnoRef = useRef<HTMLCanvasElement>(null);
  const prRef = useRef(pr);
  prRef.current = pr;
  const st = useRef({ rucne: false, kamera: null as Kamera | null, mapaId: -1, w: 0, h: 0, dpr: 1, tazeni: null as Tazeni | null, ukazatele: new Map<number, [number, number]>() });
  const vykreslovac = useRef<VykreslovacMapy | null>(null);
  const raf = useRef(0);
  const detektor = useRef(new DetektorKolecka());
  const kreslitRef = useRef<() => void>(() => {});

  const naplanovat = () => {
    if (!raf.current) raf.current = requestAnimationFrame(() => kreslitRef.current());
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
      s.kamera = vychoziKamera();
      s.mapaId = p.mapa.id;
    }
    const k = s.kamera;
    const t = s.tazeni;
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
    });
    // náhled tažení: čára od začátku + popisek
    if (t?.druh === 'zeton' && t.pohnuto && t.id && p.nahledPresunu) {
      const tok = p.mapa.tokeny.find((x) => x.id === t.id);
      if (tok) {
        const [px, py] = prichytit(t.x, t.y, tok.velikost, p.mapa.mrizka);
        const n = p.nahledPresunu(t.id, px, py);
        if (n) {
          ctx.setTransform(s.dpr, 0, 0, s.dpr, 0, 0);
          const ax = tok.x * k.zoom + k.x, ay = tok.y * k.zoom + k.y;
          const bx = px * k.zoom + k.x, by = py * k.zoom + k.y;
          const barva = n.nad ? '#f87171' : '#e8c06a';
          ctx.beginPath();
          ctx.moveTo(ax, ay);
          ctx.lineTo(bx, by);
          ctx.lineWidth = 3;
          ctx.setLineDash([8, 6]);
          ctx.strokeStyle = barva;
          ctx.stroke();
          ctx.setLineDash([]);
          const r = (tok.velikost * p.mapa.mrizka.velikost * k.zoom) / 2;
          ctx.beginPath();
          ctx.rect(bx - r, by - r, r * 2, r * 2);
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.font = '700 14px Inter, system-ui, sans-serif';
          const tw = ctx.measureText(n.text).width + 16;
          const y0 = by - r - 30;
          ctx.fillStyle = 'rgba(14,11,8,0.92)';
          ctx.beginPath();
          ctx.roundRect(bx - tw / 2, y0, tw, 24, 12);
          ctx.fill();
          ctx.strokeStyle = barva;
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.fillStyle = '#f5ead2';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(n.text, bx, y0 + 12.5);
        }
      }
    }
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

  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = st.current;
    const p = prRef.current;
    if (!s.kamera) return;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    const [sx, sy] = bod(e);
    s.ukazatele.set(e.pointerId, [sx, sy]);
    if (s.ukazatele.size === 2) {
      const [a, b] = [...s.ukazatele.values()];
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
    const t = e.button === 0 ? zasah(sx, sy) : null;
    if (t) s.tazeni = { druh: 'zeton', id: t.id, sx, sy, tx: t.x, ty: t.y, x: t.x, y: t.y, pohnuto: false };
    else s.tazeni = { druh: 'posun', sx, sy, tx: s.kamera.x, ty: s.kamera.y, x: 0, y: 0, pohnuto: false };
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
    const dx = sx - t.sx, dy = sy - t.sy;
    if (!t.pohnuto && Math.hypot(dx, dy) > 6) t.pohnuto = true;
    if (!t.pohnuto) return;
    if (t.druh === 'posun') {
      s.kamera = { ...s.kamera, x: t.tx + dx, y: t.ty + dy };
      s.rucne = true;
    }
    else if (t.druh === 'zeton') {
      t.x = t.tx + dx / s.kamera.zoom;
      t.y = t.ty + dy / s.kamera.zoom;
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
    if (t.druh === 'pinch') {
      if (s.ukazatele.size === 0) s.tazeni = null;
      return;
    }
    s.tazeni = null;
    const p = prRef.current;
    if (t.druh === 'zeton' && t.id) {
      if (t.pohnuto) {
        const tok = p.mapa.tokeny.find((x) => x.id === t.id);
        if (tok) {
          const [x, y] = prichytit(t.x, t.y, tok.velikost, p.mapa.mrizka);
          const xx = Math.max(0, Math.min(p.mapa.podklad.sirka, x));
          const yy = Math.max(0, Math.min(p.mapa.podklad.vyska, y));
          if (xx !== tok.x || yy !== tok.y) p.onPresun(t.id, xx, yy);
        }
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

  return (
    <canvas
      ref={platnoRef}
      className={`bj-platno ${pr.rezimAoe ? 'aoe' : ''}`}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onWheel={onWheel}
      onContextMenu={(e) => e.preventDefault()}
      aria-label="Bojová mapa: tažením posuneš pohled, žetonem pohneš, dvěma prsty přiblížíš"
    />
  );
}
