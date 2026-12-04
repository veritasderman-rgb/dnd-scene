/**
 * Společný vykreslovač mapy pro editor (pohled PJ) i televizi.
 * Pořadí: podklad → mřížka → (PJ: mlha → žetony) / (TV: žetony → mlha).
 */
import type { Mlha, Mrizka, Podklad, Token } from '../types';
import type { Kamera } from './kamera';
import { viditelnyObdelnik } from './kamera';
import { MaskaMlhy } from './mlha';
import { obrazek, priNacteni } from './obrazky';
import { barvaHp, inicialy } from './tokeny';
import { PRIBLIZENI_YT } from './videoPozadi';

export type RezimVykresleni = 'pj' | 'tv';

export const BARVA_MLHY_TV = '#050506';
const BARVA_MLHY_PJ = 'rgb(8, 12, 30)';
const PRUHLEDNOST_MLHY_PJ = 0.55;

export interface VstupVykresleni {
  sirka: number;
  vyska: number;
  dpr: number;
  kamera: Kamera;
  podklad: Podklad;
  mrizka: Mrizka;
  mlha: Mlha;
  tokeny: Token[];
  /** kreslit obrázek podkladu? (u YouTube mapy jen náhled, než se video rozjede) */
  kreslitPodklad: boolean;
  vybrane?: ReadonlySet<string>;
  /** id žetonu pod kurzorem (jen PJ) */
  najety?: string | null;
  /** zobrazit jména žetonů (TV) */
  jmena?: boolean;
}

export class VykreslovacMapy {
  private maska: MaskaMlhy;
  private odhlasit: () => void;

  constructor(
    readonly rezim: RezimVykresleni,
    onObrazek: () => void,
  ) {
    this.maska = rezim === 'tv' ? new MaskaMlhy(BARVA_MLHY_TV, 2048) : new MaskaMlhy(BARVA_MLHY_PJ, 3072);
    this.odhlasit = priNacteni(onObrazek);
  }

  zrusit() {
    this.odhlasit();
  }

  kreslit(ctx: CanvasRenderingContext2D, v: VstupVykresleni) {
    const { dpr, kamera: k, podklad: p } = v;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, v.sirka, v.vyska);

    // --- podklad
    ctx.setTransform(dpr * k.zoom, 0, 0, dpr * k.zoom, dpr * k.x, dpr * k.y);
    if (v.kreslitPodklad) {
      const img = obrazek(p.url);
      if (img) {
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = k.zoom < 1 ? 'high' : 'medium';
        if (p.typ === 'youtube') {
          // náhledy YouTube (4:3) mají u 16:9 videí černé pruhy – vezmi jen střed 16:9,
          // a stejně jako video ho přibliž (viz PRIBLIZENI_YT), ať po rozjetí videa obraz neposkočí
          const h0 = Math.min(img.h, (img.w * 9) / 16);
          const w = img.w / PRIBLIZENI_YT;
          const h = h0 / PRIBLIZENI_YT;
          ctx.drawImage(img.zdroj, (img.w - w) / 2, (img.h - h) / 2, w, h, 0, 0, p.sirka, p.vyska);
        } else {
          ctx.drawImage(img.zdroj, 0, 0, p.sirka, p.vyska);
        }
      } else if (this.rezim === 'pj') {
        ctx.fillStyle = '#1a1612';
        ctx.fillRect(0, 0, p.sirka, p.vyska);
      }
    }

    // --- mřížka
    if (v.mrizka.zapnuta) this.kreslitMrizku(ctx, v);

    if (this.rezim === 'tv') {
      this.kreslitTokeny(ctx, v);
      this.kreslitMlhu(ctx, v);
    } else {
      this.kreslitMlhu(ctx, v);
      this.kreslitTokeny(ctx, v);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = 1;
  }

  private kreslitMrizku(ctx: CanvasRenderingContext2D, v: VstupVykresleni) {
    const { kamera: k, mrizka: m, podklad: p, dpr } = v;
    const vel = m.velikost;
    if (vel * k.zoom < 5) return; // moc husté, jen by šumělo
    const vid = viditelnyObdelnik(k, v.sirka, v.vyska);
    const x0 = Math.max(0, vid.x);
    const y0 = Math.max(0, vid.y);
    const x1 = Math.min(p.sirka, vid.x + vid.sirka);
    const y1 = Math.min(p.vyska, vid.y + vid.vyska);
    if (x1 <= x0 || y1 <= y0) return;

    // kreslíme v souřadnicích obrazovky, ať jsou čáry ostré a stejně tlusté při každém zoomu
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const sirkaCary = this.rezim === 'tv' ? Math.max(1, Math.min(2, vel * k.zoom * 0.022)) : 1;
    const zarovnat = (s: number) => (sirkaCary % 2 === 1 ? Math.round(s) + 0.5 : s);
    ctx.beginPath();
    const sx0 = x0 * k.zoom + k.x;
    const sx1 = x1 * k.zoom + k.x;
    const sy0 = y0 * k.zoom + k.y;
    const sy1 = y1 * k.zoom + k.y;
    let i = Math.ceil((x0 - m.posunX) / vel);
    for (let x = m.posunX + i * vel; x <= x1 + 0.001; x = m.posunX + ++i * vel) {
      const sx = zarovnat(x * k.zoom + k.x);
      ctx.moveTo(sx, sy0);
      ctx.lineTo(sx, sy1);
    }
    let j = Math.ceil((y0 - m.posunY) / vel);
    for (let y = m.posunY + j * vel; y <= y1 + 0.001; y = m.posunY + ++j * vel) {
      const sy = zarovnat(y * k.zoom + k.y);
      ctx.moveTo(sx0, sy);
      ctx.lineTo(sx1, sy);
    }
    ctx.globalAlpha = m.sila;
    ctx.strokeStyle = m.barva;
    ctx.lineWidth = sirkaCary;
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.setTransform(dpr * k.zoom, 0, 0, dpr * k.zoom, dpr * k.x, dpr * k.y);
  }

  private kreslitMlhu(ctx: CanvasRenderingContext2D, v: VstupVykresleni) {
    if (!v.mlha.zapnuta) return;
    const { kamera: k, podklad: p, dpr } = v;
    // blur() v plátně je směrodatná odchylka – viditelný přechod je zhruba dvojnásobný (≈ 0,45 políčka)
    const rozmazat = this.rezim === 'tv' ? v.mrizka.velikost * 0.22 : 0;
    const c = this.maska.pripravit(v.mlha, p.sirka, p.vyska, rozmazat);
    if (!c) return;
    const s = this.maska.meritko;
    const o = this.maska.okraj;
    ctx.setTransform(dpr * k.zoom, 0, 0, dpr * k.zoom, dpr * k.x, dpr * k.y);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'medium';
    if (this.rezim === 'pj') {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, p.sirka, p.vyska);
      ctx.clip();
      ctx.globalAlpha = PRUHLEDNOST_MLHY_PJ;
      ctx.drawImage(c, -o / s, -o / s, c.width / s, c.height / s);
      ctx.restore();
      ctx.globalAlpha = 1;
    } else {
      ctx.drawImage(c, -o / s, -o / s, c.width / s, c.height / s);
    }
  }

  private kreslitTokeny(ctx: CanvasRenderingContext2D, v: VstupVykresleni) {
    const { dpr } = v;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // větší žetony (objekty, draci) pod menší
    const serazene = v.tokeny
      .map((t, i) => ({ t, i }))
      .sort((a, b) => b.t.velikost - a.t.velikost || a.i - b.i)
      .map((x) => x.t);
    for (const t of serazene) {
      if (t.skryty && this.rezim === 'tv') continue;
      this.kreslitToken(ctx, t, v);
    }
  }

  private kreslitToken(ctx: CanvasRenderingContext2D, t: Token, v: VstupVykresleni) {
    const { kamera: k } = v;
    const cx = t.x * k.zoom + k.x;
    const cy = t.y * k.zoom + k.y;
    const r = (t.velikost * v.mrizka.velikost * k.zoom) / 2;
    if (cx + r < -60 || cy + r < -60 || cx - r > v.sirka + 60 || cy - r > v.vyska + 60) return;
    const pj = this.rezim === 'pj';
    const vybrany = pj && v.vybrane?.has(t.id);
    const najety = pj && v.najety === t.id;

    ctx.save();
    if (t.skryty && pj) ctx.globalAlpha = 0.4;

    // stín
    ctx.shadowColor = 'rgba(0,0,0,0.65)';
    ctx.shadowBlur = Math.max(3, r * 0.25) * v.dpr;
    ctx.shadowOffsetY = Math.max(1, r * 0.06) * v.dpr;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = '#14110d';
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;

    const okraj = Math.max(1.5, Math.min(r * 0.13, 6));
    const vnitrni = Math.max(0.5, r - okraj * 0.5);
    const img = obrazek(t.obrazek);
    if (img) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, vnitrni, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = '#1d1913';
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
      if (t.mrtvy) ctx.filter = 'grayscale(1) brightness(0.6)';
      const m = Math.min(img.w, img.h);
      ctx.drawImage(img.zdroj, (img.w - m) / 2, (img.h - m) / 2, m, m, cx - vnitrni, cy - vnitrni, vnitrni * 2, vnitrni * 2);
      ctx.filter = 'none';
      ctx.restore();
    } else {
      const g = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.35, r * 0.1, cx, cy, r);
      g.addColorStop(0, svetlejsi(t.barva, 0.25));
      g.addColorStop(1, tmavsi(t.barva, 0.45));
      ctx.beginPath();
      ctx.arc(cx, cy, vnitrni, 0, Math.PI * 2);
      ctx.fillStyle = t.mrtvy ? '#3a3a3a' : g;
      ctx.fill();
      if (r > 7) {
        const text = inicialy(t.nazev);
        ctx.font = `700 ${Math.max(7, r * (text.length > 2 ? 0.62 : 0.78))}px Inter, system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(255,255,255,0.95)';
        ctx.fillText(text, cx, cy + r * 0.04);
      }
    }

    // barevný prstenec
    ctx.beginPath();
    ctx.arc(cx, cy, r - okraj / 2, 0, Math.PI * 2);
    ctx.lineWidth = okraj;
    ctx.strokeStyle = t.mrtvy ? '#6b6b6b' : t.barva;
    ctx.stroke();

    if (t.mrtvy) {
      const d = r * 0.55;
      ctx.beginPath();
      ctx.moveTo(cx - d, cy - d);
      ctx.lineTo(cx + d, cy + d);
      ctx.moveTo(cx + d, cy - d);
      ctx.lineTo(cx - d, cy + d);
      ctx.lineCap = 'round';
      ctx.lineWidth = Math.max(2, r * 0.16);
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.stroke();
      ctx.lineWidth = Math.max(1.5, r * 0.11);
      ctx.strokeStyle = '#dc2626';
      ctx.stroke();
    }

    if (vybrany || najety) {
      ctx.beginPath();
      ctx.arc(cx, cy, r + 3.5, 0, Math.PI * 2);
      ctx.lineWidth = vybrany ? 2.5 : 1.5;
      ctx.strokeStyle = vybrany ? '#f0cf7e' : 'rgba(240,207,126,0.55)';
      if (vybrany) {
        ctx.shadowColor = 'rgba(240,190,90,0.8)';
        ctx.shadowBlur = 10 * v.dpr;
      }
      ctx.stroke();
      ctx.shadowColor = 'transparent';
      ctx.shadowBlur = 0;
    }

    if (t.skryty && pj) {
      ctx.globalAlpha = 1;
      const br = Math.max(7, Math.min(11, r * 0.36));
      const bx = cx + r * 0.72;
      const by = cy - r * 0.72;
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fillStyle = '#17130f';
      ctx.fill();
      ctx.lineWidth = 1.25;
      ctx.strokeStyle = '#d4a54a';
      ctx.stroke();
      kreslitPreskrtnuteOko(ctx, bx, by, br * 0.62);
    }

    // HP lišta a jméno
    let y = cy + r + 4;
    const ukazHp = t.hp != null && t.hpMax != null && t.hpMax > 0 && (pj || t.hpVerejne);
    if (ukazHp && r > 5) {
      const w = Math.max(24, Math.min(r * 1.7, 120));
      const h = Math.max(4, Math.min(r * 0.14, 8));
      const pomer = Math.max(0, Math.min(1, t.hp! / t.hpMax!));
      zaoblenyObdelnik(ctx, cx - w / 2 - 1, y - 1, w + 2, h + 2, (h + 2) / 2);
      ctx.fillStyle = 'rgba(0,0,0,0.75)';
      ctx.fill();
      if (pomer > 0) {
        zaoblenyObdelnik(ctx, cx - w / 2, y, w * pomer, h, h / 2);
        ctx.fillStyle = barvaHp(pomer);
        ctx.fill();
      }
      y += h + 4;
    }
    const ukazJmeno = t.nazev && (pj ? r > 6 || vybrany || najety : v.jmena !== false && r > 9);
    if (ukazJmeno) {
      const vel = pj ? 12 : Math.max(13, Math.min(20, r * 0.36));
      ctx.font = `600 ${vel}px Inter, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      const text = t.nazev.length > 28 ? t.nazev.slice(0, 27) + '…' : t.nazev;
      const tw = ctx.measureText(text).width;
      const px = vel * 0.45;
      zaoblenyObdelnik(ctx, cx - tw / 2 - px, y, tw + px * 2, vel * 1.45, vel * 0.5);
      ctx.fillStyle = pj ? 'rgba(13,11,9,0.82)' : 'rgba(8,6,4,0.62)';
      ctx.fill();
      ctx.fillStyle = t.mrtvy ? '#9a8f80' : pj && vybrany ? '#f6e7c1' : '#efe4cc';
      ctx.fillText(text, cx, y + vel * 0.24);
    }
    ctx.restore();
  }
}

export function zaoblenyObdelnik(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function kreslitPreskrtnuteOko(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.save();
  ctx.strokeStyle = '#f0cf7e';
  ctx.lineWidth = Math.max(1.1, s * 0.22);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - s, y);
  ctx.quadraticCurveTo(x, y - s * 1.05, x + s, y);
  ctx.quadraticCurveTo(x, y + s * 1.05, x - s, y);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, s * 0.32, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x - s * 0.9, y + s * 0.9);
  ctx.lineTo(x + s * 0.9, y - s * 0.9);
  ctx.stroke();
  ctx.restore();
}

function rgb(hex: string): [number, number, number] {
  let h = hex.replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h.slice(0, 6), 16);
  if (!Number.isFinite(n)) return [128, 128, 128];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function svetlejsi(hex: string, o: number) {
  const [r, g, b] = rgb(hex);
  return `rgb(${Math.round(r + (255 - r) * o)},${Math.round(g + (255 - g) * o)},${Math.round(b + (255 - b) * o)})`;
}
function tmavsi(hex: string, o: number) {
  const [r, g, b] = rgb(hex);
  return `rgb(${Math.round(r * (1 - o))},${Math.round(g * (1 - o))},${Math.round(b * (1 - o))})`;
}
