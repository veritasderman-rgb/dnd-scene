/**
 * Překryv bojového režimu na mapě: dosah pohybu (měkce vyplněná políčka s obrysem), ušlá trasa tahu
 * (čárkovaná, nad limit červeně), „duch“ výchozí pozice a čára k cíli obarvená podle krytu.
 * Kreslí se v souřadnicích obrazovky (ostré při každém zoomu). Používá VykreslovacMapy (PJ i TV).
 */
import type { Kamera } from '../mapa/kamera';

export interface PrekryvBoje {
  /** středy dosažitelných pozic žetonu (px podkladu) + velikost políčka v px */
  dosah?: { body: { x: number; y: number }[]; pole: number } | null;
  /** ušlá trasa v tomto tahu (px podkladu) */
  trasa?: [number, number][] | null;
  /** index bodu trasy, od kterého je trasa nad limit (červeně) */
  prekrocenoOd?: number | null;
  /** popisek u konce trasy („4 / 6 polí“) */
  popisTrasy?: string | null;
  /** o kolik px podkladu nad koncem trasy dát popisek (poloměr žetonu) */
  odsazeniPopisu?: number;
  /** výchozí pozice žetonu na začátku tahu */
  duch?: { x: number; y: number; r: number; barva: string } | null;
  /** čára k vybranému cíli */
  cil?: { ax: number; ay: number; bx: number; by: number; barva: string; popis: string } | null;
}

const ZLATA = '232,192,106';

export function kreslitPrekryvBoje(ctx: CanvasRenderingContext2D, p: PrekryvBoje, k: Kamera, dpr: number, tv: boolean) {
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const sx = (x: number) => x * k.zoom + k.x;
  const sy = (y: number) => y * k.zoom + k.y;

  // --- dosah pohybu
  if (p.dosah && p.dosah.body.length) {
    const pole = p.dosah.pole;
    const s = pole * k.zoom;
    const klic = (x: number, y: number) => `${Math.round(x / pole * 2)},${Math.round(y / pole * 2)}`;
    const mnozina = new Set(p.dosah.body.map((b) => klic(b.x, b.y)));
    ctx.fillStyle = `rgba(${ZLATA},${tv ? 0.16 : 0.2})`;
    ctx.beginPath();
    for (const b of p.dosah.body) ctx.rect(sx(b.x) - s / 2 + 0.5, sy(b.y) - s / 2 + 0.5, s - 1, s - 1);
    ctx.fill();
    // obrys oblasti: hrany, za kterými už políčko není
    ctx.beginPath();
    for (const b of p.dosah.body) {
      const x0 = sx(b.x) - s / 2, y0 = sy(b.y) - s / 2;
      if (!mnozina.has(klic(b.x, b.y - pole))) { ctx.moveTo(x0, y0); ctx.lineTo(x0 + s, y0); }
      if (!mnozina.has(klic(b.x, b.y + pole))) { ctx.moveTo(x0, y0 + s); ctx.lineTo(x0 + s, y0 + s); }
      if (!mnozina.has(klic(b.x - pole, b.y))) { ctx.moveTo(x0, y0); ctx.lineTo(x0, y0 + s); }
      if (!mnozina.has(klic(b.x + pole, b.y))) { ctx.moveTo(x0 + s, y0); ctx.lineTo(x0 + s, y0 + s); }
    }
    ctx.lineWidth = tv ? 3 : 2;
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.stroke();
    ctx.lineWidth = tv ? 2 : 1.4;
    ctx.strokeStyle = `rgba(${ZLATA},0.85)`;
    ctx.stroke();
  }

  // --- duch výchozí pozice
  if (p.duch) {
    const r = p.duch.r * k.zoom;
    ctx.beginPath();
    ctx.arc(sx(p.duch.x), sy(p.duch.y), Math.max(4, r), 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fill();
    ctx.setLineDash([5, 5]);
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // --- trasa tahu
  const t = p.trasa;
  if (t && t.length >= 2) {
    const od = p.prekrocenoOd ?? null;
    const usek = (a: number, b: number, barva: string, w: number) => {
      ctx.beginPath();
      ctx.moveTo(sx(t[a][0]), sy(t[a][1]));
      for (let i = a + 1; i <= b; i++) ctx.lineTo(sx(t[i][0]), sy(t[i][1]));
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.setLineDash([]);
      ctx.lineWidth = w + 3;
      ctx.strokeStyle = 'rgba(0,0,0,0.55)';
      ctx.stroke();
      ctx.setLineDash([10, 7]);
      ctx.lineWidth = w;
      ctx.strokeStyle = barva;
      ctx.stroke();
      ctx.setLineDash([]);
    };
    const w = tv ? 4 : 3;
    if (od == null) usek(0, t.length - 1, `rgb(${ZLATA})`, w);
    else {
      if (od > 0) usek(0, od, `rgb(${ZLATA})`, w);
      usek(od, t.length - 1, '#f87171', w);
    }
    for (let i = 1; i < t.length - 1; i++) {
      ctx.beginPath();
      ctx.arc(sx(t[i][0]), sy(t[i][1]), 3.5, 0, Math.PI * 2);
      ctx.fillStyle = od != null && i > od ? '#f87171' : `rgb(${ZLATA})`;
      ctx.fill();
    }
    if (p.popisTrasy) stitek(ctx, sx(t[t.length - 1][0]), sy(t[t.length - 1][1]) - (p.odsazeniPopisu ?? 0) * k.zoom - 12, p.popisTrasy, od != null ? '#f87171' : `rgb(${ZLATA})`, tv ? 16 : 13);
  }

  // --- čára k cíli
  if (p.cil) {
    const c = p.cil;
    ctx.beginPath();
    ctx.moveTo(sx(c.ax), sy(c.ay));
    ctx.lineTo(sx(c.bx), sy(c.by));
    ctx.lineCap = 'round';
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.stroke();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = c.barva;
    ctx.setLineDash([2, 6]);
    ctx.stroke();
    ctx.setLineDash([]);
    stitek(ctx, (sx(c.ax) + sx(c.bx)) / 2, (sy(c.ay) + sy(c.by)) / 2, c.popis, c.barva, 13);
  }
  ctx.restore();
}

function stitek(ctx: CanvasRenderingContext2D, x: number, y: number, text: string, barva: string, vel: number) {
  ctx.font = `700 ${vel}px Inter, system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const w = ctx.measureText(text).width + vel;
  const h = vel * 1.7;
  const r = h / 2;
  const x0 = x - w / 2, y0 = y - h;
  ctx.beginPath();
  ctx.moveTo(x0 + r, y0);
  ctx.arcTo(x0 + w, y0, x0 + w, y0 + h, r);
  ctx.arcTo(x0 + w, y0 + h, x0, y0 + h, r);
  ctx.arcTo(x0, y0 + h, x0, y0, r);
  ctx.arcTo(x0, y0, x0 + w, y0, r);
  ctx.closePath();
  ctx.fillStyle = 'rgba(14,11,8,0.9)';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = barva;
  ctx.stroke();
  ctx.fillStyle = '#f5ead2';
  ctx.fillText(text, x, y0 + h / 2 + 0.5);
}
