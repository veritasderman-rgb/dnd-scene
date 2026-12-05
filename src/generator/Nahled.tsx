import { useCallback, useEffect, useRef, useState } from 'react';
import type { Dungeon } from './dungeon';
import type { Stretnuti } from './stretnuti';
import type { Nebezpeci } from './nebezpeci';

export interface VrstvyNahledu {
  cisla: boolean;
  nepratele: boolean;
  mrizka: boolean;
  zdi: boolean;
}

interface Kamera {
  x: number;
  y: number;
  z: number;
}

const BARVY_OBTIZNOSTI = { nizka: '#6fae4d', stredni: '#d4a54a', vysoka: '#e0533f' } as const;

function inicialy(nazev: string) {
  const s = nazev.replace(/\(.*?\)/g, '').trim().split(/\s+/);
  return (s.length > 1 ? s[0][0] + s[1][0] : s[0].slice(0, 2)).toUpperCase();
}

/** Živý náhled s posunem a přiblížením (myš, kolečko, prsty) a překryvem jen pro PJ. */
export default function Nahled({ dungeon, obrazek, stretnuti, vrstvy, verze, nebezpeci = [] }: { dungeon: Dungeon; obrazek: HTMLCanvasElement; stretnuti: Stretnuti[]; vrstvy: VrstvyNahledu; verze: string; nebezpeci?: Nebezpeci[] }) {
  const platno = useRef<HTMLCanvasElement>(null);
  const obal = useRef<HTMLDivElement>(null);
  const kamera = useRef<Kamera>({ x: 0, y: 0, z: 0.2 });
  const [, setTik] = useState(0);
  const prekreslit = useCallback(() => setTik((t) => t + 1), []);
  const ukazatele = useRef(new Map<number, { x: number; y: number }>());
  const gesto = useRef<{ d: number; z: number; cx: number; cy: number; kx: number; ky: number } | null>(null);
  const posledniVelikost = useRef<string>('');

  const prizpusobit = useCallback(() => {
    const el = obal.current;
    if (!el) return;
    const w = el.clientWidth;
    const h = el.clientHeight;
    const z = Math.min((w - 40) / obrazek.width, (h - 40) / obrazek.height);
    kamera.current = { z, x: (w - obrazek.width * z) / 2, y: (h - obrazek.height * z) / 2 };
    prekreslit();
  }, [obrazek, prekreslit]);

  /* nový rozměr mapy → přizpůsobit */
  useEffect(() => {
    const k = `${obrazek.width}x${obrazek.height}`;
    if (k !== posledniVelikost.current) {
      posledniVelikost.current = k;
      prizpusobit();
    } else prekreslit();
  }, [obrazek, verze, prizpusobit, prekreslit]);

  useEffect(() => {
    const el = obal.current;
    if (!el) return;
    const ro = new ResizeObserver(() => prekreslit());
    ro.observe(el);
    return () => ro.disconnect();
  }, [prekreslit]);

  /* kresba */
  useEffect(() => {
    const c = platno.current;
    const el = obal.current;
    if (!c || !el) return;
    const dpr = window.devicePixelRatio || 1;
    const w = el.clientWidth;
    const h = el.clientHeight;
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
      c.style.width = `${w}px`;
      c.style.height = `${h}px`;
    }
    const ctx = c.getContext('2d')!;
    const { x: kx, y: ky, z } = kamera.current;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.translate(kx, ky);
    ctx.scale(z, z);
    ctx.shadowColor = 'rgba(0,0,0,0.7)';
    ctx.shadowBlur = 30;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(obrazek, 0, 0);
    ctx.shadowColor = 'transparent';
    const d = dungeon;
    const b = d.bunka;
    if (vrstvy.mrizka) {
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 1 / z;
      ctx.beginPath();
      for (let x = 0; x <= d.sirka; x++) {
        ctx.moveTo(x * b, 0);
        ctx.lineTo(x * b, d.vyska * b);
      }
      for (let y = 0; y <= d.vyska; y++) {
        ctx.moveTo(0, y * b);
        ctx.lineTo(d.sirka * b, y * b);
      }
      ctx.stroke();
    }
    if (vrstvy.zdi) {
      ctx.lineCap = 'round';
      for (const s of d.steny) {
        const tajne = s.id.startsWith('t');
        ctx.strokeStyle = s.typ === 'dvere' ? (tajne ? '#c084fc' : '#fb923c') : '#38bdf8';
        ctx.lineWidth = Math.max(2 / z, b * 0.06);
        ctx.beginPath();
        ctx.moveTo(s.body[0], s.body[1]);
        ctx.lineTo(s.body[2], s.body[3]);
        ctx.stroke();
      }
    }
    /* tajné dveře vždy (PJ musí vědět, kde jsou) */
    for (const o of d.otvory) {
      if (o.typ !== 'tajne') continue;
      ctx.save();
      ctx.strokeStyle = '#c084fc';
      ctx.setLineDash([b * 0.12, b * 0.08]);
      ctx.lineWidth = b * 0.08;
      ctx.beginPath();
      ctx.moveTo(o.x1 * b, o.y1 * b);
      ctx.lineTo(o.x2 * b, o.y2 * b);
      ctx.stroke();
      ctx.restore();
    }
    if (vrstvy.nepratele) {
      /* pasti a truhly */
      for (const t of d.pasti) znacka(ctx, (t.x + 0.5) * b, (t.y + 0.5) * b, b * 0.3, '#e0533f', '!');
      for (const t of d.truhly) znacka(ctx, (t.x + 0.5) * b, (t.y + 0.5) * b, b * 0.3, '#d4a54a', '$');
      /* nebezpečí prostředí */
      for (const n of nebezpeci) znacka(ctx, (n.x + n.velikost / 2) * b, (n.y + n.velikost / 2) * b, b * 0.3 * n.velikost, '#a78bfa', '!');
      /* nepřátelé */
      for (const s of stretnuti) {
        for (const u of s.umisteni) {
          const g = s.skupiny[u.skupina];
          if (!g) continue;
          const vel = Math.max(1, Math.ceil(g.kandidat.velikost));
          const r = (vel * b) / 2;
          const cx = u.x * b + r;
          const cy = u.y * b + r;
          ctx.fillStyle = 'rgba(160,25,20,0.88)';
          ctx.strokeStyle = '#ffd7cf';
          ctx.lineWidth = b * 0.05;
          ctx.beginPath();
          ctx.arc(cx, cy, r * 0.78, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#fff';
          ctx.font = `700 ${r * 0.62}px Inter, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(inicialy(g.kandidat.nazev), cx, cy + r * 0.03);
        }
      }
    }
    ctx.restore();

    /* popisky v pixelech obrazovky */
    if (vrstvy.cisla) {
      const doObrazovky = (x: number, y: number) => [kx + x * b * z, ky + y * b * z] as const;
      const plan = new Map(stretnuti.map((s) => [s.mistnost, s]));
      for (let mi = 0; mi < d.mistnosti.length; mi++) {
        const m = d.mistnosti[mi];
        const [sx, sy] = doObrazovky(m.stredX, m.stredY);
        const s = plan.get(mi);
        const r = 13;
        ctx.fillStyle = m.vstup ? '#2c6e3f' : s ? BARVY_OBTIZNOSTI[s.obtiznost] : 'rgba(23,19,15,0.92)';
        ctx.strokeStyle = '#f0cf7e';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = s && !m.vstup ? '#140e08' : '#f7ecd2';
        ctx.font = '700 13px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(m.cislo), sx, sy + 0.5);
        if (m.vstup) stitek(ctx, sx, sy + r + 12, 'Vstup', '#2c6e3f');
        else if (s && vrstvy.nepratele) stitek(ctx, sx, sy + r + 12, s.skupiny.map((g) => `${g.pocet}× ${g.kandidat.nazev}`).join(', '), 'rgba(15,11,8,0.88)');
      }
    }
  });

  /* ovládání */
  const priblizit = (f: number, cx: number, cy: number) => {
    const k = kamera.current;
    const z = Math.max(0.05, Math.min(4, k.z * f));
    const s = z / k.z;
    kamera.current = { z, x: cx - (cx - k.x) * s, y: cy - (cy - k.y) * s };
    prekreslit();
  };

  useEffect(() => {
    const el = obal.current;
    if (!el) return;
    const kolecko = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      if (e.ctrlKey || Math.abs(e.deltaY) > Math.abs(e.deltaX)) priblizit(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), e.clientX - r.left, e.clientY - r.top);
      else {
        kamera.current = { ...kamera.current, x: kamera.current.x - e.deltaX, y: kamera.current.y - e.deltaY };
        prekreslit();
      }
    };
    el.addEventListener('wheel', kolecko, { passive: false });
    return () => el.removeEventListener('wheel', kolecko);
  });

  const onPointerDown = (e: React.PointerEvent) => {
    (e.target as Element).setPointerCapture?.(e.pointerId);
    ukazatele.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ukazatele.current.size === 2) {
      const [a, c] = [...ukazatele.current.values()];
      const r = obal.current!.getBoundingClientRect();
      gesto.current = { d: Math.hypot(a.x - c.x, a.y - c.y), z: kamera.current.z, cx: (a.x + c.x) / 2 - r.left, cy: (a.y + c.y) / 2 - r.top, kx: kamera.current.x, ky: kamera.current.y };
    }
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const p = ukazatele.current.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    ukazatele.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ukazatele.current.size === 2 && gesto.current) {
      const [a, c] = [...ukazatele.current.values()];
      const r = obal.current!.getBoundingClientRect();
      const g = gesto.current;
      const z = Math.max(0.05, Math.min(4, (g.z * Math.hypot(a.x - c.x, a.y - c.y)) / Math.max(1, g.d)));
      const cx = (a.x + c.x) / 2 - r.left;
      const cy = (a.y + c.y) / 2 - r.top;
      const s = z / g.z;
      kamera.current = { z, x: cx - (g.cx - g.kx) * s, y: cy - (g.cy - g.ky) * s };
      prekreslit();
    } else if (ukazatele.current.size === 1) {
      kamera.current = { ...kamera.current, x: kamera.current.x + dx, y: kamera.current.y + dy };
      prekreslit();
    }
  };
  const onPointerUp = (e: React.PointerEvent) => {
    ukazatele.current.delete(e.pointerId);
    if (ukazatele.current.size < 2) gesto.current = null;
  };

  const stredZoom = (f: number) => {
    const el = obal.current;
    if (el) priblizit(f, el.clientWidth / 2, el.clientHeight / 2);
  };

  return (
    <div className="gd-nahled" ref={obal}>
      <canvas ref={platno} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp} />
      <div className="gd-zoom">
        <button type="button" onClick={() => stredZoom(1.25)} aria-label="Přiblížit">
          +
        </button>
        <button type="button" onClick={() => stredZoom(0.8)} aria-label="Oddálit">
          −
        </button>
        <button type="button" onClick={prizpusobit} aria-label="Celá mapa" title="Celá mapa">
          ⤢
        </button>
      </div>
    </div>
  );
}

function znacka(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, barva: string, text: string) {
  ctx.save();
  ctx.fillStyle = 'rgba(10,8,6,0.85)';
  ctx.strokeStyle = barva;
  ctx.lineWidth = r * 0.2;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = barva;
  ctx.font = `800 ${r * 1.2}px Inter, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y + r * 0.05);
  ctx.restore();
}

function stitek(ctx: CanvasRenderingContext2D, x: number, y: number, text: string, pozadi: string) {
  ctx.save();
  ctx.font = '600 11px Inter, sans-serif';
  const t = text.length > 46 ? `${text.slice(0, 45)}…` : text;
  const w = ctx.measureText(t).width + 12;
  ctx.fillStyle = pozadi;
  ctx.strokeStyle = 'rgba(240,207,126,0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x - w / 2, y - 9, w, 18, 5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#f2e6cc';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(t, x, y + 0.5);
  ctx.restore();
}
