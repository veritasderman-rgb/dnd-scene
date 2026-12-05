/**
 * Kreslení šablon dosahu a trasy družiny (společné pro editor PJ, televizi i mobily hráčů).
 * Kreslí se v souřadnicích obrazovky (ostré čáry při každém zoomu).
 */
import type { Mrizka, SablonaDosahu, TrasaMapy } from '../types';
import type { Kamera } from './kamera';
import { delkaPx, obrysSablony, popisVelikosti } from './doplnky';

export interface ZakladKresleni {
  kamera: Kamera;
  dpr: number;
  mrizka: Mrizka;
  tv: boolean;
}

export function rgba(hex: string, a: number) {
  let h = hex.replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h.slice(0, 6), 16);
  if (!Number.isFinite(n)) return `rgba(239,68,68,${a})`;
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

function pilulka(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  const r = h / 2;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/* ------------------------------------------------------------------ šablony dosahu */

export function kreslitSablony(
  ctx: CanvasRenderingContext2D,
  sablony: SablonaDosahu[],
  z: ZakladKresleni,
  o: { pruhlednost?: ReadonlyMap<string, number>; vybrana?: string | null } = {},
) {
  const { kamera: k, dpr } = z;
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const sx = (x: number) => x * k.zoom + k.x;
  const sy = (y: number) => y * k.zoom + k.y;
  for (const s of sablony) {
    const a = o.pruhlednost?.get(s.id) ?? 1;
    if (a <= 0.001) continue;
    const vybrana = o.vybrana === s.id;
    ctx.globalAlpha = a;
    ctx.beginPath();
    const obrys = obrysSablony(s, z.mrizka);
    let cx: number;
    let cy: number;
    if (!obrys) {
      const r = delkaPx(s, z.mrizka) * k.zoom;
      ctx.arc(sx(s.x), sy(s.y), Math.max(0.5, r), 0, Math.PI * 2);
      // štítek kruhu nahoře uvnitř (střed patří počátku a úchytům), u malého kruhu pod ním
      cx = sx(s.x);
      cy = r > 70 ? sy(s.y) - r + (z.tv ? 26 : 18) : sy(s.y) + r + (z.tv ? 18 : 13);
    } else {
      obrys.forEach(([x, y], i) => (i ? ctx.lineTo(sx(x), sy(y)) : ctx.moveTo(sx(x), sy(y))));
      ctx.closePath();
      cx = obrys.reduce((a2, b) => a2 + sx(b[0]), 0) / obrys.length;
      cy = obrys.reduce((a2, b) => a2 + sy(b[1]), 0) / obrys.length;
    }
    // výplň s jemným přechodem (střed světlejší)
    ctx.fillStyle = rgba(s.barva, z.tv ? 0.26 : 0.22);
    ctx.fill();
    ctx.lineJoin = 'round';
    ctx.lineWidth = (z.tv ? 3 : 2) + 2.5;
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.stroke();
    ctx.lineWidth = z.tv ? 3 : vybrana ? 2.5 : 2;
    ctx.strokeStyle = rgba(s.barva, 0.95);
    if (!s.verejna && !z.tv) ctx.setLineDash([7, 5]);
    ctx.stroke();
    ctx.setLineDash([]);
    if (vybrana) {
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.setLineDash([3, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    // počátek
    ctx.beginPath();
    ctx.arc(sx(s.x), sy(s.y), z.tv ? 4 : 3, 0, Math.PI * 2);
    ctx.fillStyle = rgba(s.barva, 1);
    ctx.fill();
    ctx.lineWidth = 1.25;
    ctx.strokeStyle = 'rgba(0,0,0,0.8)';
    ctx.stroke();
    // štítek
    // velikost u názvu jen když ji název sám neobsahuje (předvolby „Ohnivá koule 20 ft“)
    const velikost = s.nazev.includes(String(s.velikost)) ? '' : popisVelikosti(s);
    const text = z.tv ? s.nazev : [s.nazev, velikost, s.verejna ? '' : 'skrytá'].filter(Boolean).join(' · ');
    if (text) {
      const vel = z.tv ? 17 : 11;
      ctx.font = z.tv ? `700 ${vel}px Cinzel, 'Times New Roman', serif` : `600 ${vel}px Inter, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const tw = ctx.measureText(text).width + vel * 1.1;
      const h = vel * 1.65;
      pilulka(ctx, cx - tw / 2, cy - h / 2, tw, h);
      ctx.fillStyle = 'rgba(10,8,6,0.72)';
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = rgba(s.barva, 0.8);
      ctx.stroke();
      ctx.fillStyle = '#f6ead0';
      ctx.fillText(text, cx, cy + 0.5);
    }
  }
  ctx.restore();
}

/* ------------------------------------------------------------------ trasa družiny */

/** Body uhlazené Catmull-Romovou křivkou + jemné „ruční“ zvlnění; každý bod nese index úseku. */
function vyhlazenaTrasa(body: [number, number][], vlneni: number): { x: number; y: number; usek: number }[] {
  const out: { x: number; y: number; usek: number }[] = [];
  if (body.length === 0) return out;
  if (body.length === 1) return [{ x: body[0][0], y: body[0][1], usek: 0 }];
  for (let i = 0; i < body.length - 1; i++) {
    const p0 = body[Math.max(0, i - 1)];
    const p1 = body[i];
    const p2 = body[i + 1];
    const p3 = body[Math.min(body.length - 1, i + 2)];
    const delka = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const n = Math.max(6, Math.min(60, Math.round(delka / 7)));
    const nx = -(p2[1] - p1[1]) / (delka || 1);
    const ny = (p2[0] - p1[0]) / (delka || 1);
    for (let j = i === 0 ? 0 : 1; j <= n; j++) {
      const t = j / n;
      const t2 = t * t;
      const t3 = t2 * t;
      const x = 0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
      const y = 0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
      // ruční zvlnění: nulové na zastávkách, deterministické (stejné při každém snímku)
      const w = Math.sin(t * Math.PI) * vlneni * Math.sin(t * Math.PI * 3 + i * 1.7) * Math.min(1, delka / 120);
      out.push({ x: x + nx * w, y: y + ny * w, usek: i });
    }
  }
  return out;
}

export function kreslitTrasu(
  ctx: CanvasRenderingContext2D,
  trasa: TrasaMapy,
  z: ZakladKresleni,
  o: {
    /** 0–1: jak velká část posledního úseku je nakreslená (animace nové zastávky na TV) */
    postup?: number;
    cas?: number;
    /** PJ: index vybrané zastávky */
    vybranyBod?: number | null;
    najetyBod?: number | null;
    /** PJ: popisky zastávek */
    popisky?: boolean;
  } = {},
) {
  const { kamera: k, dpr } = z;
  if (!trasa.body.length) return;
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const sx = (x: number) => x * k.zoom + k.x;
  const sy = (y: number) => y * k.zoom + k.y;
  const body = trasa.body.map((b) => [sx(b.x), sy(b.y)] as [number, number]);
  const postup = Math.max(0, Math.min(1, o.postup ?? 1));
  const barva = trasa.barva || '#e8c06a';
  const tl = z.tv ? 4 : 3;

  const pts = vyhlazenaTrasa(body, z.tv ? 3 : 2.2);
  // ořez posledního úseku podle postupu animace
  const posledni = body.length - 2;
  let kresli = pts;
  let hrot: { x: number; y: number } | null = null;
  if (postup < 1 && posledni >= 0) {
    const pred = pts.filter((p) => p.usek < posledni);
    const usek = pts.filter((p) => p.usek === posledni);
    let celkem = 0;
    for (let i = 1; i < usek.length; i++) celkem += Math.hypot(usek[i].x - usek[i - 1].x, usek[i].y - usek[i - 1].y);
    const cil = celkem * postup;
    const vysledek = [...pred];
    let d = 0;
    for (let i = 0; i < usek.length; i++) {
      if (i === 0) {
        vysledek.push(usek[0]);
        continue;
      }
      const a = usek[i - 1];
      const b = usek[i];
      const l = Math.hypot(b.x - a.x, b.y - a.y);
      if (d + l >= cil) {
        const t = l > 0 ? (cil - d) / l : 0;
        hrot = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
        vysledek.push({ ...hrot, usek: posledni });
        break;
      }
      d += l;
      vysledek.push(b);
    }
    kresli = vysledek;
  }

  if (kresli.length >= 2) {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    kresli.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.lineWidth = tl + 4;
    ctx.strokeStyle = 'rgba(20,12,4,0.55)';
    ctx.stroke();
    ctx.setLineDash([tl * 3.2, tl * 2.2]);
    ctx.lineWidth = tl;
    ctx.strokeStyle = barva;
    ctx.shadowColor = rgba(barva, 0.6);
    ctx.shadowBlur = (z.tv ? 6 : 3) * dpr;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    if (hrot) {
      // brk, který trasu právě kreslí
      ctx.beginPath();
      ctx.arc(hrot.x, hrot.y, tl * 1.3, 0, Math.PI * 2);
      ctx.fillStyle = '#fff6d8';
      ctx.shadowColor = rgba(barva, 0.95);
      ctx.shadowBlur = 12 * dpr;
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.shadowBlur = 0;
    }
  }

  // zastávky
  const r = z.tv ? 14 : 10;
  const pulz = 0.5 + 0.5 * Math.sin(((o.cas ?? 0) / 1300) * Math.PI * 2);
  body.forEach(([x, y], i) => {
    const jePosledni = i === body.length - 1;
    let meritko = 1;
    if (jePosledni && body.length > 1 && postup < 1) {
      if (postup < 0.85) return;
      meritko = 0.4 + 0.6 * ((postup - 0.85) / 0.15);
    }
    const rr = r * meritko;
    if (jePosledni) {
      ctx.beginPath();
      ctx.arc(x, y, rr + 4 + pulz * (z.tv ? 9 : 6), 0, Math.PI * 2);
      ctx.lineWidth = 2;
      ctx.strokeStyle = rgba(barva, 0.75 - pulz * 0.55);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(x, y, rr, 0, Math.PI * 2);
    ctx.fillStyle = jePosledni ? barva : '#1a1209';
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 4 * dpr;
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.lineWidth = o.vybranyBod === i ? 3 : 2;
    ctx.strokeStyle = o.vybranyBod === i ? '#ffffff' : o.najetyBod === i ? '#fff3d6' : jePosledni ? '#1a1209' : barva;
    ctx.stroke();
    if (rr > 6) {
      ctx.font = `800 ${Math.round(rr * (i + 1 >= 10 ? 0.9 : 1.1))}px Inter, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = jePosledni ? '#1a1209' : barva;
      ctx.fillText(String(i + 1), x, y + 1);
    }
    // popisek zastávky
    const b = trasa.body[i];
    const ukazat = o.popisky !== false && (b.popis || (!z.tv && b.den)) && meritko >= 1;
    if (ukazat) {
      const hlavni = b.popis || '';
      const vedlejsi = b.den || '';
      const vel = z.tv ? 16 : 11;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = z.tv ? `700 ${vel}px Cinzel, 'Times New Roman', serif` : `600 ${vel}px Inter, system-ui, sans-serif`;
      const w1 = hlavni ? ctx.measureText(hlavni).width : 0;
      ctx.font = `500 ${vel * 0.82}px Inter, system-ui, sans-serif`;
      const w2 = vedlejsi ? ctx.measureText(vedlejsi).width : 0;
      const w = Math.max(w1, w2) + vel * 1.1;
      const h = (hlavni && vedlejsi ? vel * 2.35 : vel * 1.6);
      const lx = x + r + 6;
      const ly = y - h / 2;
      pilulka(ctx, lx, ly, w, h);
      ctx.fillStyle = 'rgba(14,10,6,0.78)';
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = rgba(barva, 0.55);
      ctx.stroke();
      let ty = hlavni && vedlejsi ? ly + vel * 0.78 : y + 0.5;
      if (hlavni) {
        ctx.font = z.tv ? `700 ${vel}px Cinzel, 'Times New Roman', serif` : `600 ${vel}px Inter, system-ui, sans-serif`;
        ctx.fillStyle = '#f6e3b0';
        ctx.fillText(hlavni, lx + vel * 0.55, ty);
        ty += vel * 1.05;
      }
      if (vedlejsi) {
        ctx.font = `500 ${vel * 0.82}px Inter, system-ui, sans-serif`;
        ctx.fillStyle = 'rgba(232,215,180,0.75)';
        ctx.fillText(vedlejsi, lx + vel * 0.55, hlavni ? ty : y + 0.5);
      }
    }
  });
  ctx.restore();
}
