import { useEffect, useRef, useState } from 'react';

interface Transformace {
  s: number;
  x: number;
  y: number;
}

/** Obrázek s přiblížením dvěma prsty, posunem a dvojím ťuknutím (1× ↔ 2,5×). */
export default function ZoomObrazek({ src, alt = '' }: { src: string; alt?: string }) {
  const [t, setT] = useState<Transformace>({ s: 1, x: 0, y: 0 });
  const tRef = useRef(t);
  tRef.current = t;
  const ukazatele = useRef(new Map<number, [number, number]>());
  const gesto = useRef<{ typ: 'posun'; sx: number; sy: number; t: Transformace } | { typ: 'stisk'; d: number; stred: [number, number]; t: Transformace } | null>(null);
  const tap = useRef<{ t: number; x: number; y: number } | null>(null);
  const obalRef = useRef<HTMLDivElement>(null);

  useEffect(() => setT({ s: 1, x: 0, y: 0 }), [src]);

  const omezit = (n: Transformace): Transformace => {
    const s = Math.max(1, Math.min(6, n.s));
    if (s === 1) return { s: 1, x: 0, y: 0 };
    const el = obalRef.current;
    const w = el?.clientWidth ?? 400;
    const h = el?.clientHeight ?? 600;
    const mx = ((s - 1) * w) / 2;
    const my = ((s - 1) * h) / 2;
    return { s, x: Math.max(-mx, Math.min(mx, n.x)), y: Math.max(-my, Math.min(my, n.y)) };
  };

  const bod = (e: React.PointerEvent): [number, number] => {
    const r = obalRef.current!.getBoundingClientRect();
    return [e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2];
  };

  const zacitStisk = () => {
    const [a, b] = [...ukazatele.current.values()];
    gesto.current = { typ: 'stisk', d: Math.max(10, Math.hypot(a[0] - b[0], a[1] - b[1])), stred: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], t: tRef.current };
  };

  return (
    <div
      ref={obalRef}
      className="hr-zoom"
      onPointerDown={(e) => {
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          /* zachycení ukazatele není nutné, tažení funguje i bez něj */
        }
        const p = bod(e);
        ukazatele.current.set(e.pointerId, p);
        if (ukazatele.current.size === 1) {
          gesto.current = { typ: 'posun', sx: p[0], sy: p[1], t: tRef.current };
          const ted = performance.now();
          const pred = tap.current;
          if (pred && ted - pred.t < 320 && Math.hypot(p[0] - pred.x, p[1] - pred.y) < 40) {
            tap.current = null;
            const cur = tRef.current;
            if (cur.s > 1.05) setT({ s: 1, x: 0, y: 0 });
            else setT(omezit({ s: 2.5, x: -p[0] * 1.5, y: -p[1] * 1.5 }));
          } else tap.current = { t: ted, x: p[0], y: p[1] };
        } else if (ukazatele.current.size === 2) zacitStisk();
      }}
      onPointerMove={(e) => {
        if (!ukazatele.current.has(e.pointerId)) return;
        const p = bod(e);
        ukazatele.current.set(e.pointerId, p);
        const g = gesto.current;
        if (!g) return;
        if (g.typ === 'posun' && ukazatele.current.size === 1) {
          if (g.t.s <= 1) return;
          setT(omezit({ s: g.t.s, x: g.t.x + p[0] - g.sx, y: g.t.y + p[1] - g.sy }));
        } else if (g.typ === 'stisk' && ukazatele.current.size >= 2) {
          const [a, b] = [...ukazatele.current.values()];
          const d = Math.max(10, Math.hypot(a[0] - b[0], a[1] - b[1]));
          const stred: [number, number] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
          const s = Math.max(1, Math.min(6, g.t.s * (d / g.d)));
          // bod obrázku pod počátečním středem zůstane pod prsty
          const ix = (g.stred[0] - g.t.x) / g.t.s;
          const iy = (g.stred[1] - g.t.y) / g.t.s;
          setT(omezit({ s, x: stred[0] - ix * s, y: stred[1] - iy * s }));
        }
      }}
      onPointerUp={(e) => {
        ukazatele.current.delete(e.pointerId);
        const zbyva = [...ukazatele.current.values()][0];
        gesto.current = zbyva ? { typ: 'posun', sx: zbyva[0], sy: zbyva[1], t: tRef.current } : null;
      }}
      onPointerCancel={(e) => {
        ukazatele.current.delete(e.pointerId);
        gesto.current = null;
      }}
    >
      <img src={src} alt={alt} draggable={false} style={{ transform: `translate3d(${t.x}px, ${t.y}px, 0) scale(${t.s})` }} />
    </div>
  );
}
