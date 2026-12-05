/**
 * Kresba dungeonu do plátna (bez mřížky – tu kreslí aplikace). Procedurální textury podle stylu,
 * zdi se stínem, dveře, schody a rekvizity, ať mapa vypadá jako ručně kreslená mapa pro VTT.
 */
import { hash2, odvoditSeed, vytvoritRng } from './prng';
import type { Rng } from './prng';
import { PODLAHA, VODA, ZED } from './dungeon';
import type { Dungeon, Rekvizita } from './dungeon';
import { jezera, kamenneZdi, krystalyNaZdech, kreslitPodzemniRekvizitu, ledoveZdi, podlahaLed, podlahaPodtemno, propasti, svetloRekvizity } from './kresba-podzemi';

type Ctx = CanvasRenderingContext2D;

/* ------------------------------------------------------------------ barvy */

function hexNaRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

/** Zesvětlí/ztmaví barvu (k > 0 světlejší, k < 0 tmavší), vrací rgb(). */
export function odstin(hex: string, k: number, a = 1): string {
  const [r, g, b] = hexNaRgb(hex);
  const f = (c: number) => Math.round(Math.max(0, Math.min(255, k >= 0 ? c + (255 - c) * k : c * (1 + k))));
  return a >= 1 ? `rgb(${f(r)},${f(g)},${f(b)})` : `rgba(${f(r)},${f(g)},${f(b)},${a})`;
}

/* ------------------------------------------------------------------ šum */

/** Měkké skvrny: náhodné pixely v malém rozlišení roztažené přes celé plátno. */
export function skvrny(ctx: Ctx, sirka: number, vyska: number, meritko: number, seed: number, alfa: number, rezim: GlobalCompositeOperation) {
  const w = Math.ceil(sirka / meritko) + 2;
  const h = Math.ceil(vyska / meritko) + 2;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const cx = c.getContext('2d')!;
  const img = cx.createImageData(w, h);
  const rng = vytvoritRng(seed);
  for (let i = 0; i < w * h; i++) {
    const v = Math.floor(rng() * 255);
    img.data[i * 4] = v;
    img.data[i * 4 + 1] = v;
    img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  cx.putImageData(img, 0, 0);
  ctx.save();
  ctx.globalAlpha = alfa;
  ctx.globalCompositeOperation = rezim;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(c, -meritko, -meritko, w * meritko, h * meritko);
  ctx.restore();
  c.width = c.height = 0;
}

let zrnitostCache: HTMLCanvasElement | null = null;
function zrnitost(): HTMLCanvasElement {
  if (zrnitostCache) return zrnitostCache;
  const c = document.createElement('canvas');
  c.width = c.height = 160;
  const cx = c.getContext('2d')!;
  const img = cx.createImageData(160, 160);
  const rng = vytvoritRng(4242);
  for (let i = 0; i < 160 * 160; i++) {
    const v = 110 + Math.floor(rng() * 40) + (rng() < 0.04 ? 60 : 0) - (rng() < 0.04 ? 70 : 0);
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  cx.putImageData(img, 0, 0);
  zrnitostCache = c;
  return c;
}

function zrno(ctx: Ctx, sirka: number, vyska: number, alfa: number) {
  const p = ctx.createPattern(zrnitost(), 'repeat');
  if (!p) return;
  ctx.save();
  ctx.globalAlpha = alfa;
  ctx.globalCompositeOperation = 'overlay';
  ctx.fillStyle = p;
  ctx.fillRect(0, 0, sirka, vyska);
  ctx.restore();
}

/* ------------------------------------------------------------------ geometrie */

interface Geometrie {
  podlaha: Path2D;
  zdi: Path2D;
  /** jeskyně: vyplnění sudá-lichá */
  evenodd: boolean;
}

function geometrie(d: Dungeon): Geometrie {
  const b = d.bunka;
  const W = d.sirka;
  const podlaha = new Path2D();
  const zdi = new Path2D();
  if (d.obrysy) {
    for (const p of d.obrysy) {
      podlaha.moveTo(p[0], p[1]);
      zdi.moveTo(p[0], p[1]);
      for (let i = 2; i < p.length; i += 2) {
        podlaha.lineTo(p[i], p[i + 1]);
        zdi.lineTo(p[i], p[i + 1]);
      }
      podlaha.closePath();
      zdi.closePath();
    }
    return { podlaha, zdi, evenodd: true };
  }
  for (let y = 0; y < d.vyska; y++) {
    let zac = -1;
    for (let x = 0; x <= W; x++) {
      const f = x < W && d.mapa[y * W + x] !== ZED;
      if (f && zac < 0) zac = x;
      if (!f && zac >= 0) {
        podlaha.rect(zac * b, y * b, (x - zac) * b, b);
        zac = -1;
      }
    }
  }
  for (const s of d.steny) {
    if (s.typ !== 'zed') continue;
    zdi.moveTo(s.body[0], s.body[1]);
    zdi.lineTo(s.body[2], s.body[3]);
  }
  for (const o of d.otvory) {
    if (o.typ !== 'tajne') continue;
    zdi.moveTo(o.x1 * b, o.y1 * b);
    zdi.lineTo(o.x2 * b, o.y2 * b);
  }
  return { podlaha, zdi, evenodd: false };
}

/* ================================================================== hlavní kresba */

export function vykreslitDungeon(d: Dungeon, cil?: HTMLCanvasElement): HTMLCanvasElement {
  const b = d.bunka;
  const sirka = d.sirka * b;
  const vyska = d.vyska * b;
  const canvas = cil ?? document.createElement('canvas');
  canvas.width = sirka;
  canvas.height = vyska;
  const ctx = canvas.getContext('2d')!;
  const seed = odvoditSeed(d.par.seed, 20);
  const rng = vytvoritRng(seed);
  const geo = geometrie(d);
  const pal = d.styl.paleta;
  const styl = d.par.styl;

  /* 1) okolí */
  ctx.fillStyle = pal.okoli;
  ctx.fillRect(0, 0, sirka, vyska);
  skvrny(ctx, sirka, vyska, b * 1.6, seed + 1, 0.35, 'soft-light');
  skvrny(ctx, sirka, vyska, b * 0.4, seed + 2, 0.18, 'soft-light');
  if (styl === 'ruiny') stinPodStromy(ctx, d);
  else skalniOkraj(ctx, d, rng);

  /* 2) podlaha */
  ctx.save();
  ctx.clip(geo.podlaha, geo.evenodd ? 'evenodd' : 'nonzero');
  podlahaStylu(ctx, d, rng);
  skvrny(ctx, sirka, vyska, b * 1.3, seed + 3, 0.3, 'soft-light');
  skvrny(ctx, sirka, vyska, b * 0.35, seed + 4, 0.14, 'overlay');
  if (styl === 'kanaly') vodaKanalu(ctx, d);
  if (styl === 'doly') koleje(ctx, d);
  if (styl === 'podtemno' || styl === 'ledova') {
    jezera(ctx, d);
    propasti(ctx, d);
  }
  if (styl !== 'ruiny' && styl !== 'ledova') vnitrniStin(ctx, geo, b);
  ctx.restore();

  /* 3) rekvizity */
  for (const r of d.rekvizity) if (r.typ === 'koberec' || r.typ === 'koberec_maly') kreslitRekvizitu(ctx, d, r);
  for (const r of d.rekvizity) if (!r.blokuje && r.typ !== 'koberec' && r.typ !== 'koberec_maly' && r.typ !== 'strom') kreslitRekvizitu(ctx, d, r);
  for (const r of d.rekvizity) if (r.blokuje && r.typ !== 'strom') kreslitRekvizitu(ctx, d, r);

  /* 4) zdi */
  if (styl === 'ruiny') {
    ruinyZdi(ctx, d);
    lesniOkraj(ctx, d);
    for (const r of d.rekvizity) if (r.typ === 'strom') kreslitRekvizitu(ctx, d, r);
  } else if (styl === 'ledova') {
    ledoveZdi(ctx, d, geo.podlaha, geo.zdi);
  } else {
    kreslitZdi(ctx, geo, d);
    if (styl === 'podtemno') {
      kamenneZdi(ctx, d);
      krystalyNaZdech(ctx, d, geo.podlaha);
    }
  }

  /* 5) dveře, schody */
  dvere(ctx, d);
  if (d.schody) schody(ctx, d);

  /* 6) světla a závěrečné zrno */
  svetla(ctx, d);
  zrno(ctx, sirka, vyska, 0.22);
  return canvas;
}

/* ================================================================== okolí */

function skalniOkraj(ctx: Ctx, d: Dungeon, rng: Rng) {
  const b = d.bunka;
  const W = d.sirka;
  const pal = d.styl.paleta;
  const blizko = (x: number, y: number) => {
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < W && ny < d.vyska && d.mapa[ny * W + nx] !== ZED) return true;
      }
    return false;
  };
  ctx.save();
  ctx.lineJoin = 'round';
  for (let y = 0; y < d.vyska; y++)
    for (let x = 0; x < W; x++) {
      if (d.mapa[y * W + x] !== ZED || !blizko(x, y)) continue;
      const n = 3 + Math.floor(hash2(x, y, 5) * 3);
      for (let k = 0; k < n; k++) {
        const cx = (x + rng()) * b;
        const cy = (y + rng()) * b;
        const r = b * (0.18 + rng() * 0.22);
        kamen(ctx, cx, cy, r, odstin(pal.okoliSvetle, rng() * 0.25 - 0.1), rng, 0.75);
      }
    }
  ctx.restore();
}

/** Nepravidelný kámen s jemným stínováním. */
export function kamen(ctx: Ctx, cx: number, cy: number, r: number, barva: string, rng: Rng, alfa = 1, obrys = 'rgba(0,0,0,0.6)') {
  const n = 6 + Math.floor(rng() * 3);
  const body: [number, number][] = [];
  const rot = rng() * Math.PI;
  for (let i = 0; i < n; i++) {
    const a = rot + (i / n) * Math.PI * 2;
    const rr = r * (0.7 + rng() * 0.45);
    body.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.85]);
  }
  const p = new Path2D();
  p.moveTo(body[0][0], body[0][1]);
  for (let i = 1; i < n; i++) p.lineTo(body[i][0], body[i][1]);
  p.closePath();
  ctx.save();
  ctx.globalAlpha = alfa;
  ctx.fillStyle = barva;
  ctx.fill(p);
  const g = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  g.addColorStop(0, 'rgba(255,255,255,0.18)');
  g.addColorStop(0.5, 'rgba(255,255,255,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.35)');
  ctx.fillStyle = g;
  ctx.fill(p);
  ctx.strokeStyle = obrys;
  ctx.lineWidth = Math.max(1, r * 0.12);
  ctx.stroke(p);
  ctx.restore();
}

function vnitrniStin(ctx: Ctx, geo: Geometrie, b: number) {
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const [w, a] of [
    [b * 1.5, 0.1],
    [b * 0.9, 0.12],
    [b * 0.5, 0.16],
    [b * 0.24, 0.22],
  ] as const) {
    ctx.strokeStyle = `rgba(0,0,0,${a})`;
    ctx.lineWidth = w;
    ctx.stroke(geo.zdi);
  }
  ctx.restore();
}

/** Kameny podél organického obrysu (jeskyně, doly). */
function skalniHrana(ctx: Ctx, d: Dungeon) {
  const b = d.bunka;
  const rng = vytvoritRng(d.par.seed + 81);
  const pal = d.styl.paleta;
  for (const p of d.obrysy ?? []) {
    const n = p.length / 2;
    for (let i = 0; i < n; i++) {
      const x0 = p[i * 2];
      const y0 = p[i * 2 + 1];
      const x1 = p[((i + 1) % n) * 2];
      const y1 = p[((i + 1) % n) * 2 + 1];
      const l = Math.hypot(x1 - x0, y1 - y0);
      const kroku = Math.max(1, Math.round(l / (b * 0.22)));
      for (let k = 0; k < kroku; k++) {
        const t = (k + rng()) / kroku;
        const r = b * (0.05 + rng() * 0.07);
        kamen(ctx, x0 + (x1 - x0) * t + (rng() - 0.5) * b * 0.06, y0 + (y1 - y0) * t + (rng() - 0.5) * b * 0.06, r, odstin(pal.zedSvetla, -0.35 - rng() * 0.25), rng, 1, 'rgba(0,0,0,0.75)');
      }
    }
  }
}

function kreslitZdi(ctx: Ctx, geo: Geometrie, d: Dungeon) {
  const b = d.bunka;
  const pal = d.styl.paleta;
  const jeskyne = !!d.obrysy;
  ctx.save();
  ctx.lineJoin = jeskyne ? 'round' : 'miter';
  ctx.lineCap = jeskyne ? 'round' : 'square';
  /* vnější stín do okolí */
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = b * 0.42;
  ctx.stroke(geo.zdi);
  ctx.strokeStyle = pal.zed;
  ctx.lineWidth = b * 0.26;
  ctx.stroke(geo.zdi);
  if (jeskyne) {
    /* hrubý skalní okraj: tmavá linka + nepravidelné kameny podél */
    ctx.strokeStyle = odstin(pal.zedSvetla, -0.62);
    ctx.lineWidth = b * 0.12;
    ctx.stroke(geo.zdi);
    ctx.restore();
    skalniHrana(ctx, d);
    return;
  }
  /* kamenné jádro zdi */
  ctx.strokeStyle = odstin(pal.zedSvetla, -0.45);
  ctx.lineWidth = b * 0.15;
  ctx.stroke(geo.zdi);
  ctx.strokeStyle = odstin(pal.zedSvetla, -0.2, 0.55);
  ctx.lineWidth = b * 0.07;
  ctx.stroke(geo.zdi);
  if (!jeskyne) {
    /* spáry ve zdi */
    ctx.setLineDash([b * 0.04, b * 0.3]);
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.lineWidth = b * 0.15;
    ctx.lineCap = 'butt';
    ctx.stroke(geo.zdi);
    ctx.setLineDash([]);
  }
  ctx.restore();
}

/* ================================================================== podlahy */

function podlahaStylu(ctx: Ctx, d: Dungeon, rng: Rng) {
  const styl = d.par.styl;
  const pal = d.styl.paleta;
  ctx.fillStyle = pal.spara;
  ctx.fillRect(0, 0, d.sirka * d.bunka, d.vyska * d.bunka);
  switch (styl) {
    case 'krypta':
      dlazba(ctx, d, () => true, 1);
      break;
    case 'chram':
      dlazdice(ctx, d);
      break;
    case 'tvrz':
      dlazba(ctx, d, (i) => d.mistnostIdx[i] < 0, 1);
      prkna(ctx, d);
      break;
    case 'jeskyne':
      skala(ctx, d, rng);
      break;
    case 'doly':
      hlina(ctx, d, rng);
      break;
    case 'kanaly':
      cihly(ctx, d);
      break;
    case 'ruiny':
      trava(ctx, d, rng);
      break;
    case 'podtemno':
      podlahaPodtemno(ctx, d, rng, skala, (c, dd, kde, v) => dlazba(c, dd, kde, v));
      break;
    case 'ledova':
      podlahaLed(ctx, d, rng);
      break;
  }
}

/** Nepravidelná kamenná dlažba po políčkách. */
function dlazba(ctx: Ctx, d: Dungeon, kde: (i: number) => boolean, velikost: number, cast = 1) {
  const b = d.bunka;
  const W = d.sirka;
  const pal = d.styl.paleta;
  const seed = d.par.seed;
  const sv = new Path2D();
  const tm = new Path2D();
  for (let y = 0; y < d.vyska; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (d.mapa[i] === ZED || !kde(i)) continue;
      if (cast < 1 && hash2(x, y, seed + 31) > cast) continue;
      const h = hash2(x, y, seed);
      const rozlozeni = h < 0.3 ? 0 : h < 0.55 ? 1 : h < 0.8 ? 2 : 3;
      const kameny: [number, number, number, number][] = [];
      const m = b * velikost;
      const x0 = x * b;
      const y0 = y * b;
      if (rozlozeni === 0) kameny.push([x0, y0, m, m]);
      else if (rozlozeni === 1) kameny.push([x0, y0, m / 2, m], [x0 + m / 2, y0, m / 2, m]);
      else if (rozlozeni === 2) kameny.push([x0, y0, m, m / 2], [x0, y0 + m / 2, m, m / 2]);
      else kameny.push([x0, y0, m * 0.6, m * 0.55], [x0 + m * 0.6, y0, m * 0.4, m * 0.55], [x0, y0 + m * 0.55, m * 0.4, m * 0.45], [x0 + m * 0.4, y0 + m * 0.55, m * 0.6, m * 0.45]);
      kameny.forEach(([kx, ky, kw, kh], k) => {
        const hh = hash2(x * 4 + k, y * 4 + k, seed + 7);
        const zak = pal.podlaha[Math.floor(hh * pal.podlaha.length)];
        ctx.fillStyle = odstin(zak, (hash2(x + k * 13, y, seed + 9) - 0.5) * 0.22);
        const j = b * 0.035;
        const sx = kx + j + (hh - 0.5) * j;
        const sy = ky + j + (hash2(k, x * y, seed) - 0.5) * j;
        const sw = kw - 2 * j;
        const sh = kh - 2 * j;
        ctx.beginPath();
        ctx.roundRect(sx, sy, sw, sh, b * 0.06);
        ctx.fill();
        sv.moveTo(sx + 2, sy + sh - 2);
        sv.lineTo(sx + 2, sy + 2);
        sv.lineTo(sx + sw - 2, sy + 2);
        tm.moveTo(sx + sw - 1, sy + 2);
        tm.lineTo(sx + sw - 1, sy + sh - 1);
        tm.lineTo(sx + 2, sy + sh - 1);
        /* praskliny */
        if (hh > 0.86) {
          tm.moveTo(sx + sw * 0.2, sy + sh * hh * 0.8);
          tm.lineTo(sx + sw * 0.5, sy + sh * 0.5);
          tm.lineTo(sx + sw * 0.75, sy + sh * (1 - hh * 0.5));
        }
      });
    }
  ctx.save();
  ctx.lineWidth = Math.max(1, b * 0.025);
  ctx.strokeStyle = 'rgba(255,255,255,0.10)';
  ctx.stroke(sv);
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.stroke(tm);
  ctx.restore();
}

/** Velké leštěné dlaždice v šachovnici (chrám). */
function dlazdice(ctx: Ctx, d: Dungeon) {
  const b = d.bunka;
  const W = d.sirka;
  const pal = d.styl.paleta;
  const seed = d.par.seed;
  const zily = new Path2D();
  for (let y = 0; y < d.vyska; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (d.mapa[i] === ZED) continue;
      const tmava = (x + y) % 2 === 0;
      const h = hash2(x, y, seed);
      ctx.fillStyle = odstin(tmava ? pal.podlaha[3] : pal.podlaha[2], (h - 0.5) * 0.12 + (tmava ? -0.05 : 0.04));
      ctx.fillRect(x * b + 1.5, y * b + 1.5, b - 3, b - 3);
      /* mramorové žilky */
      if (h > 0.45) {
        const sx = x * b + h * b * 0.6;
        const sy = y * b + 2;
        zily.moveTo(sx, sy);
        zily.bezierCurveTo(sx + b * 0.3, sy + b * 0.3, sx - b * 0.2, sy + b * 0.6, sx + b * 0.25 * (h - 0.5), y * b + b - 2);
      }
    }
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.07)';
  ctx.lineWidth = Math.max(1, b * 0.02);
  ctx.stroke(zily);
  /* lesk – světlý pruh */
  ctx.restore();
}

/** Prkna v místnostech (tvrz). */
function prkna(ctx: Ctx, d: Dungeon) {
  const b = d.bunka;
  const W = d.sirka;
  const seed = d.par.seed;
  const drevo = ['#6e5236', '#634a30', '#77593a', '#5b432b'];
  d.mistnosti.forEach((m, mi) => {
    const svisle = m.h > m.w;
    const pocet = 4;
    const sire = b / pocet;
    const spary = new Path2D();
    const letokruhy = new Path2D();
    const clip = new Path2D();
    for (const i of m.bunky) clip.rect((i % W) * b, Math.floor(i / W) * b, b, b);
    ctx.save();
    ctx.clip(clip);
    const delkaCela = (svisle ? m.h : m.w) * b;
    const pruhu = (svisle ? m.w : m.h) * pocet;
    for (let p = 0; p < pruhu; p++) {
      let pos = -hash2(p, mi, seed) * b * 2;
      let k = 0;
      while (pos < delkaCela) {
        const delka = b * (1.2 + hash2(p, k, seed + mi) * 2.2);
        const barva = drevo[Math.floor(hash2(p * 7, k, seed + 3) * drevo.length)];
        ctx.fillStyle = odstin(barva, (hash2(k, p, seed) - 0.5) * 0.2);
        const [px, py, pw, ph] = svisle ? [m.x * b + p * sire, m.y * b + pos, sire, delka] : [m.x * b + pos, m.y * b + p * sire, delka, sire];
        ctx.fillRect(px, py, pw, ph);
        if (svisle) {
          spary.moveTo(px, py);
          spary.lineTo(px + pw, py);
          spary.moveTo(px, py);
          spary.lineTo(px, py + ph);
          letokruhy.moveTo(px + pw * 0.4, py + ph * 0.1);
          letokruhy.lineTo(px + pw * 0.45, py + ph * 0.9);
        } else {
          spary.moveTo(px, py);
          spary.lineTo(px, py + ph);
          spary.moveTo(px, py);
          spary.lineTo(px + pw, py);
          letokruhy.moveTo(px + pw * 0.1, py + ph * 0.45);
          letokruhy.lineTo(px + pw * 0.9, py + ph * 0.5);
        }
        pos += delka;
        k++;
      }
    }
    ctx.lineWidth = Math.max(1, b * 0.022);
    ctx.strokeStyle = 'rgba(20,12,6,0.75)';
    ctx.stroke(spary);
    ctx.strokeStyle = 'rgba(30,18,8,0.25)';
    ctx.lineWidth = Math.max(1, b * 0.012);
    ctx.stroke(letokruhy);
    ctx.restore();
  });
}

function skala(ctx: Ctx, d: Dungeon, rng: Rng) {
  const b = d.bunka;
  const W = d.sirka;
  const pal = d.styl.paleta;
  ctx.fillStyle = pal.podlaha[0];
  ctx.fillRect(0, 0, d.sirka * b, d.vyska * b);
  skvrny(ctx, d.sirka * b, d.vyska * b, b * 2.5, d.par.seed + 40, 0.5, 'soft-light');
  /* plošky horniny */
  for (let y = 0; y < d.vyska; y++)
    for (let x = 0; x < W; x++) {
      if (d.mapa[y * W + x] === ZED) continue;
      const n = 1 + Math.floor(hash2(x, y, 3) * 2);
      for (let k = 0; k < n; k++) {
        const cx = (x + rng()) * b;
        const cy = (y + rng()) * b;
        kamen(ctx, cx, cy, b * (0.25 + rng() * 0.25), odstin(pal.podlaha[Math.floor(rng() * 4)], rng() * 0.16 - 0.08), rng, 0.45, 'rgba(0,0,0,0.25)');
      }
      if (rng() < 0.5) oblazky(ctx, x * b, y * b, b, rng, pal.podlaha[2], 3);
    }
  praskliny(ctx, d, rng, 0.25);
}

function hlina(ctx: Ctx, d: Dungeon, rng: Rng) {
  const b = d.bunka;
  const W = d.sirka;
  const pal = d.styl.paleta;
  ctx.fillStyle = pal.podlaha[0];
  ctx.fillRect(0, 0, d.sirka * b, d.vyska * b);
  skvrny(ctx, d.sirka * b, d.vyska * b, b * 1.2, d.par.seed + 41, 0.55, 'soft-light');
  /* místnosti s udusanou plochou z prken (šachty) */
  for (let y = 0; y < d.vyska; y++)
    for (let x = 0; x < W; x++) {
      if (d.mapa[y * W + x] === ZED) continue;
      oblazky(ctx, x * b, y * b, b, rng, pal.podlaha[3], 5);
    }
  praskliny(ctx, d, rng, 0.12);
}

function cihly(ctx: Ctx, d: Dungeon) {
  const b = d.bunka;
  const W = d.sirka;
  const pal = d.styl.paleta;
  const seed = d.par.seed;
  const bw = b / 2;
  const bh = b / 4;
  for (let y = 0; y < d.vyska; y++)
    for (let x = 0; x < W; x++) {
      if (d.mapa[y * W + x] !== PODLAHA) continue;
      for (let r = 0; r < 4; r++) {
        const posun = r % 2 ? bw / 2 : 0;
        for (let c = -1; c < 2; c++) {
          const px = x * b + c * bw + posun;
          const py = y * b + r * bh;
          const h = hash2(x * 8 + c + 2, y * 4 + r, seed);
          ctx.fillStyle = odstin(pal.podlaha[Math.floor(h * 4)], (h - 0.5) * 0.25);
          ctx.fillRect(Math.max(x * b, px + 1.2), py + 1.2, Math.min(px + bw - 1.2, x * b + b) - Math.max(x * b, px + 1.2), bh - 2.4);
        }
      }
    }
}

function trava(ctx: Ctx, d: Dungeon, rng: Rng) {
  const b = d.bunka;
  const W = d.sirka;
  const pal = d.styl.paleta;
  ctx.fillStyle = pal.podlaha[0];
  ctx.fillRect(0, 0, d.sirka * b, d.vyska * b);
  skvrny(ctx, d.sirka * b, d.vyska * b, b * 1.5, d.par.seed + 42, 0.6, 'soft-light');
  /* hliněné stezky v chodbách */
  ctx.save();
  for (let y = 0; y < d.vyska; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (d.mapa[i] === ZED || d.mistnostIdx[i] >= 0) continue;
      const cx = (x + 0.5) * b;
      const cy = (y + 0.5) * b;
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, b * 0.8);
      g.addColorStop(0, 'rgba(110,88,58,0.55)');
      g.addColorStop(1, 'rgba(110,88,58,0)');
      ctx.fillStyle = g;
      ctx.fillRect(cx - b, cy - b, b * 2, b * 2);
    }
  ctx.restore();
  /* zbytky dlažby v mýtinách */
  dlazba(ctx, d, (i) => d.mistnostIdx[i] >= 0, 1, 0.55);
  /* mech přes dlažbu */
  skvrny(ctx, d.sirka * b, d.vyska * b, b * 0.7, d.par.seed + 43, 0.35, 'multiply');
  /* stébla */
  const svetla = new Path2D();
  const tmava = new Path2D();
  for (let y = 0; y < d.vyska; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (d.mapa[i] === ZED) continue;
      const n = d.mistnostIdx[i] >= 0 ? 10 : 6;
      for (let k = 0; k < n; k++) {
        const px = (x + rng()) * b;
        const py = (y + rng()) * b;
        const l = b * (0.06 + rng() * 0.08);
        const a = -Math.PI / 2 + (rng() - 0.5) * 1.2;
        const p = rng() < 0.5 ? svetla : tmava;
        p.moveTo(px, py);
        p.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l);
      }
    }
  ctx.save();
  ctx.lineWidth = Math.max(1, b * 0.018);
  ctx.lineCap = 'round';
  ctx.strokeStyle = odstin(pal.akcent, -0.2, 0.5);
  ctx.stroke(svetla);
  ctx.strokeStyle = 'rgba(20,35,15,0.5)';
  ctx.stroke(tmava);
  ctx.restore();
}

function oblazky(ctx: Ctx, x0: number, y0: number, b: number, rng: Rng, barva: string, n: number) {
  ctx.save();
  for (let k = 0; k < n; k++) {
    const r = b * (0.015 + rng() * 0.03);
    const x = x0 + rng() * b;
    const y = y0 + rng() * b;
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(x + r * 0.4, y + r * 0.5, r, r * 0.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = odstin(barva, rng() * 0.3);
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * 0.8, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function praskliny(ctx: Ctx, d: Dungeon, rng: Rng, hustota: number) {
  const b = d.bunka;
  const W = d.sirka;
  const p = new Path2D();
  for (let y = 0; y < d.vyska; y++)
    for (let x = 0; x < W; x++) {
      if (d.mapa[y * W + x] === ZED || rng() > hustota) continue;
      let px = (x + rng()) * b;
      let py = (y + rng()) * b;
      p.moveTo(px, py);
      let a = rng() * Math.PI * 2;
      for (let k = 0; k < 4; k++) {
        a += (rng() - 0.5) * 1.4;
        px += Math.cos(a) * b * 0.18;
        py += Math.sin(a) * b * 0.18;
        p.lineTo(px, py);
      }
    }
  ctx.save();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = Math.max(1, b * 0.02);
  ctx.stroke(p);
  ctx.restore();
}

/* ------------------------------------------------------------------ voda v kanálech */

function vodaKanalu(ctx: Ctx, d: Dungeon) {
  const b = d.bunka;
  const W = d.sirka;
  const voda = new Path2D();
  const obruba = new Path2D();
  for (let y = 0; y < d.vyska; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (d.mapa[i] !== VODA) continue;
      voda.rect(x * b, y * b, b, b);
      const okraj = (nx: number, ny: number) => nx >= 0 && ny >= 0 && nx < W && ny < d.vyska && d.mapa[ny * W + nx] !== VODA;
      if (okraj(x, y - 1)) {
        obruba.moveTo(x * b, y * b);
        obruba.lineTo(x * b + b, y * b);
      }
      if (okraj(x, y + 1)) {
        obruba.moveTo(x * b, y * b + b);
        obruba.lineTo(x * b + b, y * b + b);
      }
      if (okraj(x - 1, y)) {
        obruba.moveTo(x * b, y * b);
        obruba.lineTo(x * b, y * b + b);
      }
      if (okraj(x + 1, y)) {
        obruba.moveTo(x * b + b, y * b);
        obruba.lineTo(x * b + b, y * b + b);
      }
    }
  ctx.save();
  ctx.clip(voda);
  ctx.fillStyle = '#1f3a2e';
  ctx.fillRect(0, 0, d.sirka * b, d.vyska * b);
  skvrny(ctx, d.sirka * b, d.vyska * b, b * 0.9, d.par.seed + 60, 0.55, 'soft-light');
  /* hloubka u okrajů */
  ctx.strokeStyle = 'rgba(5,15,10,0.6)';
  ctx.lineWidth = b * 0.5;
  ctx.stroke(obruba);
  /* odlesky */
  const rng = vytvoritRng(d.par.seed + 61);
  ctx.strokeStyle = 'rgba(190,230,200,0.16)';
  ctx.lineWidth = Math.max(1, b * 0.02);
  ctx.lineCap = 'round';
  for (let y = 0; y < d.vyska; y++)
    for (let x = 0; x < W; x++) {
      if (d.mapa[y * W + x] !== VODA) continue;
      for (let k = 0; k < 2; k++) {
        const cx = (x + rng()) * b;
        const cy = (y + rng()) * b;
        ctx.beginPath();
        ctx.arc(cx, cy, b * (0.08 + rng() * 0.12), Math.PI * 1.1, Math.PI * 1.8);
        ctx.stroke();
      }
    }
  ctx.restore();
  /* kamenná obruba */
  ctx.save();
  ctx.lineCap = 'square';
  ctx.strokeStyle = '#2a241d';
  ctx.lineWidth = b * 0.14;
  ctx.stroke(obruba);
  ctx.strokeStyle = '#7d6d5c';
  ctx.lineWidth = b * 0.08;
  ctx.stroke(obruba);
  ctx.setLineDash([b * 0.22, b * 0.03]);
  ctx.strokeStyle = 'rgba(0,0,0,0.5)';
  ctx.lineWidth = b * 0.08;
  ctx.lineCap = 'butt';
  ctx.stroke(obruba);
  ctx.restore();
}

/* ------------------------------------------------------------------ koleje v dolech */

function koleje(ctx: Ctx, d: Dungeon) {
  const b = d.bunka;
  const W = d.sirka;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const c of d.cesty) {
    if (c.length < 3) continue;
    const body = c.map((i) => [(i % W + 0.5) * b, (Math.floor(i / W) + 0.5) * b] as [number, number]);
    /* pražce */
    ctx.strokeStyle = '#4a3622';
    ctx.lineWidth = b * 0.08;
    for (let k = 0; k < body.length - 1; k++) {
      const [x0, y0] = body[k];
      const [x1, y1] = body[k + 1];
      const dx = (x1 - x0) / b;
      const dy = (y1 - y0) / b;
      for (let t = 0; t < 1; t += 1 / 3) {
        const px = x0 + (x1 - x0) * t;
        const py = y0 + (y1 - y0) * t;
        ctx.beginPath();
        ctx.moveTo(px - dy * b * 0.26, py + dx * b * 0.26);
        ctx.lineTo(px + dy * b * 0.26, py - dx * b * 0.26);
        ctx.stroke();
      }
    }
    /* kolejnice */
    for (const strana of [-1, 1]) {
      const p = new Path2D();
      body.forEach(([x, y], k) => {
        const [ax, ay] = body[Math.max(0, k - 1)];
        const [bx, by] = body[Math.min(body.length - 1, k + 1)];
        let nx = -(by - ay);
        let ny = bx - ax;
        const l = Math.hypot(nx, ny) || 1;
        nx /= l;
        ny /= l;
        const px = x + nx * b * 0.17 * strana;
        const py = y + ny * b * 0.17 * strana;
        if (k === 0) p.moveTo(px, py);
        else p.lineTo(px, py);
      });
      ctx.strokeStyle = '#1e1c1a';
      ctx.lineWidth = b * 0.06;
      ctx.stroke(p);
      ctx.strokeStyle = '#8d8a84';
      ctx.lineWidth = b * 0.025;
      ctx.stroke(p);
    }
  }
  ctx.restore();
}

/* ================================================================== lesní ruiny */

function stinPodStromy(ctx: Ctx, d: Dungeon) {
  const b = d.bunka;
  skvrny(ctx, d.sirka * b, d.vyska * b, b * 0.8, d.par.seed + 70, 0.4, 'soft-light');
}

function lesniOkraj(ctx: Ctx, d: Dungeon) {
  const b = d.bunka;
  const W = d.sirka;
  const rng = vytvoritRng(d.par.seed + 71);
  const pal = d.styl.paleta;
  const vzd = new Int16Array(W * d.vyska).fill(99);
  /* vzdálenost od podlahy (Chebyshev, max 3) */
  for (let y = 0; y < d.vyska; y++)
    for (let x = 0; x < W; x++) {
      if (d.mapa[y * W + x] !== ZED) continue;
      let m = 99;
      for (let dy = -3; dy <= 3; dy++)
        for (let dx = -3; dx <= 3; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx >= 0 && ny >= 0 && nx < W && ny < d.vyska && d.mapa[ny * W + nx] !== ZED) m = Math.min(m, Math.max(Math.abs(dx), Math.abs(dy)));
        }
      vzd[y * W + x] = m;
    }
  /* stín lesa na okraji mýtin */
  ctx.save();
  for (let y = 0; y < d.vyska; y++)
    for (let x = 0; x < W; x++) {
      if (vzd[y * W + x] !== 1) continue;
      const cx = (x + 0.5) * b;
      const cy = (y + 0.5) * b;
      const g = ctx.createRadialGradient(cx + b * 0.15, cy + b * 0.2, b * 0.3, cx + b * 0.15, cy + b * 0.2, b * 1.25);
      g.addColorStop(0, 'rgba(0,0,0,0.55)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(cx - b * 1.3, cy - b * 1.3, b * 2.8, b * 2.8);
    }
  ctx.restore();
  /* koruny stromů: nejdřív vzdálené (tmavé), pak okrajové */
  const stromy: [number, number, number, number][] = [];
  for (let y = 0; y < d.vyska; y++)
    for (let x = 0; x < W; x++) {
      const v = vzd[y * W + x];
      if (v > 50) continue;
      if (v >= 3 && (x + y) % 2) continue;
      let ox = 0;
      let oy = 0;
      if (v === 1) {
        /* odsunout od mýtiny, ať koruna nezakrývá pochozí políčka */
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx >= 0 && ny >= 0 && nx < W && ny < d.vyska && d.mapa[ny * W + nx] !== ZED) {
              ox -= dx;
              oy -= dy;
            }
          }
      }
      const r = b * (v === 1 ? 0.42 + rng() * 0.4 : 0.75 + rng() * 0.4);
      if (v === 1) {
        const l = Math.hypot(ox, oy) || 1;
        const posun = Math.max(0.04, r / b - 0.42);
        ox = (ox / l) * posun;
        oy = (oy / l) * posun;
      }
      const j = v === 1 ? 0.12 : 0.3;
      stromy.push([(x + 0.5 + ox + (rng() - 0.5) * j * 2) * b, (y + 0.5 + oy + (rng() - 0.5) * j * 2) * b, r, v]);
    }
  stromy.sort((a, c) => c[3] - a[3] || a[1] - c[1]);
  for (const [x, y, r, v] of stromy) koruna(ctx, x, y, r, pal, rng, v >= 3 ? -0.35 : v === 2 ? -0.15 : 0);
}

function koruna(ctx: Ctx, x: number, y: number, r: number, pal: Dungeon['styl']['paleta'], rng: Rng, tma: number) {
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.arc(x + r * 0.15, y + r * 0.2, r * 1.02, 0, Math.PI * 2);
  ctx.fill();
  const odstiny = [pal.okoliSvetle, '#2a3b1a', '#1c3328', '#33401f', '#203a24'];
  const zaklad = odstiny[Math.floor(rng() * odstiny.length)];
  const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r);
  g.addColorStop(0, odstin(zaklad, 0.22 + tma));
  g.addColorStop(1, odstin(pal.okoli, tma * 0.5));
  ctx.fillStyle = g;
  ctx.beginPath();
  const n = 9;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    const rr = r * (0.85 + rng() * 0.2);
    const px = x + Math.cos(a) * rr;
    const py = y + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.quadraticCurveTo(x + Math.cos(a - Math.PI / n) * rr * 1.18, y + Math.sin(a - Math.PI / n) * rr * 1.18, px, py);
  }
  ctx.fill();
  /* shluky listí */
  for (let k = 0; k < 5; k++) {
    const a = rng() * Math.PI * 2;
    const dd = r * rng() * 0.5;
    const cx = x + Math.cos(a) * dd - r * 0.12;
    const cy = y + Math.sin(a) * dd - r * 0.12;
    const rr = r * (0.25 + rng() * 0.2);
    const gg = ctx.createRadialGradient(cx - rr * 0.3, cy - rr * 0.3, 0, cx, cy, rr);
    gg.addColorStop(0, odstin(pal.akcent, -0.35 + tma, 0.55));
    gg.addColorStop(1, odstin(pal.okoliSvetle, tma, 0));
    ctx.fillStyle = gg;
    ctx.beginPath();
    ctx.arc(cx, cy, rr, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** Rozpadlé kamenné zdi na okrajích mýtin. */
function ruinyZdi(ctx: Ctx, d: Dungeon) {
  const b = d.bunka;
  const W = d.sirka;
  const seed = d.par.seed + 72;
  const p = new Path2D();
  d.mistnosti.forEach((m, mi) => {
    for (const i of m.bunky) {
      const x = i % W;
      const y = (i - x) / W;
      for (let s = 0; s < 4; s++) {
        const nx = x + [1, 0, -1, 0][s];
        const ny = y + [0, 1, 0, -1][s];
        if (nx < 0 || ny < 0 || nx >= W || ny >= d.vyska || d.mapa[ny * W + nx] !== ZED) continue;
        if (hash2(x * 4 + s, y + mi, seed) < 0.3) continue;
        const [x1, y1, x2, y2] = s === 0 ? [x + 1, y, x + 1, y + 1] : s === 2 ? [x, y, x, y + 1] : s === 1 ? [x, y + 1, x + 1, y + 1] : [x, y, x + 1, y];
        const zk = hash2(x, y * 4 + s, seed + 1) * 0.25;
        p.moveTo((x1 + (x2 - x1) * zk) * b, (y1 + (y2 - y1) * zk) * b);
        p.lineTo((x2 - (x2 - x1) * zk * 0.5) * b, (y2 - (y2 - y1) * zk * 0.5) * b);
      }
    }
  });
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = b * 0.3;
  ctx.stroke(p);
  ctx.strokeStyle = '#5d5a4e';
  ctx.lineWidth = b * 0.2;
  ctx.lineCap = 'butt';
  ctx.stroke(p);
  ctx.setLineDash([b * 0.14, b * 0.04]);
  ctx.strokeStyle = '#8b8574';
  ctx.lineWidth = b * 0.12;
  ctx.stroke(p);
  ctx.setLineDash([]);
  ctx.restore();
}

/* ================================================================== dveře a schody */

function dvere(ctx: Ctx, d: Dungeon) {
  const b = d.bunka;
  const kanaly = d.par.styl === 'kanaly';
  for (const o of d.otvory) {
    if (o.typ !== 'dvere') continue;
    const svisle = o.x1 === o.x2;
    const x1 = o.x1 * b;
    const y1 = o.y1 * b;
    const x2 = o.x2 * b;
    const y2 = o.y2 * b;
    const delka = svisle ? y2 - y1 : x2 - x1;
    ctx.save();
    ctx.translate(x1, y1);
    if (svisle) ctx.rotate(Math.PI / 2);
    /* teď vodorovně od (0,0) do (delka,0) */
    const t = b * 0.22;
    const j = b * 0.16;
    /* zárubně (u organických zdí dolů a jeskyní bez nich) */
    if (!d.obrysy) {
    ctx.fillStyle = '#0d0b09';
    ctx.fillRect(-j * 0.6, -t * 0.9, j * 1.5, t * 1.8);
    ctx.fillRect(delka - j * 0.9, -t * 0.9, j * 1.5, t * 1.8);
    ctx.fillStyle = odstin(d.styl.paleta.zedSvetla, -0.35);
    ctx.fillRect(-j * 0.45, -t * 0.75, j * 1.2, t * 1.5);
    ctx.fillRect(delka - j * 0.75, -t * 0.75, j * 1.2, t * 1.5);
    }
    const dx = j * 0.75;
    const dw = delka - 2 * dx;
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = b * 0.08;
    ctx.shadowOffsetY = b * 0.03;
    if (kanaly) {
      ctx.fillStyle = 'rgba(10,10,10,0.6)';
      ctx.fillRect(dx, -t * 0.25, dw, t * 0.5);
      ctx.shadowColor = 'transparent';
      ctx.strokeStyle = '#3d3a36';
      ctx.lineWidth = b * 0.05;
      ctx.strokeRect(dx, -t * 0.25, dw, t * 0.5);
      ctx.strokeStyle = '#6d6a64';
      ctx.lineWidth = b * 0.025;
      for (let k = 1; k < delka / (b * 0.14); k++) {
        ctx.beginPath();
        ctx.moveTo(dx + k * b * 0.14, -t * 0.4);
        ctx.lineTo(dx + k * b * 0.14, t * 0.4);
        ctx.stroke();
      }
    } else {
      const dvoje = o.vnitrni.length >= 2;
      const kridla = dvoje ? 2 : 1;
      const kw = dw / kridla;
      for (let k = 0; k < kridla; k++) {
        const kx = dx + k * kw;
        ctx.fillStyle = '#5a3b20';
        ctx.fillRect(kx, -t / 2, kw, t);
        ctx.shadowColor = 'transparent';
        /* prkna */
        ctx.strokeStyle = 'rgba(25,14,5,0.8)';
        ctx.lineWidth = Math.max(1, b * 0.018);
        ctx.beginPath();
        ctx.moveTo(kx, -t / 6);
        ctx.lineTo(kx + kw, -t / 6);
        ctx.moveTo(kx, t / 6);
        ctx.lineTo(kx + kw, t / 6);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,220,170,0.12)';
        ctx.fillRect(kx, -t / 2, kw, t / 3);
        /* kování */
        ctx.fillStyle = '#2b2722';
        ctx.fillRect(kx + kw * 0.18, -t / 2, b * 0.05, t);
        ctx.fillRect(kx + kw * 0.78, -t / 2, b * 0.05, t);
        ctx.strokeStyle = '#1a120a';
        ctx.lineWidth = Math.max(1, b * 0.025);
        ctx.strokeRect(kx, -t / 2, kw, t);
        ctx.fillStyle = '#c9a24a';
        ctx.beginPath();
        ctx.arc(dvoje ? (k === 0 ? kx + kw - b * 0.07 : kx + b * 0.07) : kx + kw * 0.5, 0, b * 0.035, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }
}

function schody(ctx: Ctx, d: Dungeon) {
  const s = d.schody!;
  const b = d.bunka;
  const W = d.sirka;
  const xs = s.bunky.map((i) => i % W);
  const ys = s.bunky.map((i) => Math.floor(i / W));
  const x0 = Math.min(...xs) * b;
  const y0 = Math.min(...ys) * b;
  const w = (Math.max(...xs) + 1) * b - x0;
  const h = (Math.max(...ys) + 1) * b - y0;
  ctx.save();
  ctx.translate(x0 + w / 2, y0 + h / 2);
  /* otočit tak, aby zeď byla „nahoře“ (−y) */
  const rot = [Math.PI / 2, Math.PI, -Math.PI / 2, 0][s.smer];
  ctx.rotate(rot);
  const dw = s.smer === 0 || s.smer === 2 ? h : w;
  const dh = s.smer === 0 || s.smer === 2 ? w : h;
  const kroku = 6;
  ctx.shadowColor = 'rgba(0,0,0,0.5)';
  ctx.shadowBlur = b * 0.1;
  ctx.fillStyle = odstin(d.styl.paleta.zedSvetla, -0.35);
  ctx.fillRect(-dw / 2, -dh / 2 - b * 0.1, dw, dh + b * 0.1);
  ctx.shadowColor = 'transparent';
  for (let k = 0; k < kroku; k++) {
    const t = k / kroku;
    const y = -dh / 2 + t * dh;
    ctx.fillStyle = odstin(d.styl.paleta.zedSvetla, -0.75 + t * 0.55);
    ctx.fillRect(-dw / 2 + b * 0.08, y, dw - b * 0.16, dh / kroku - b * 0.02);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(-dw / 2 + b * 0.08, y + dh / kroku - b * 0.05, dw - b * 0.16, b * 0.03);
  }
  ctx.strokeStyle = '#0d0b09';
  ctx.lineWidth = b * 0.06;
  ctx.beginPath();
  ctx.moveTo(-dw / 2 + b * 0.04, -dh / 2);
  ctx.lineTo(-dw / 2 + b * 0.04, dh / 2);
  ctx.moveTo(dw / 2 - b * 0.04, -dh / 2);
  ctx.lineTo(dw / 2 - b * 0.04, dh / 2);
  ctx.stroke();
  /* šipka nahoru (ven) */
  ctx.fillStyle = 'rgba(240,207,126,0.55)';
  ctx.beginPath();
  ctx.moveTo(0, -dh * 0.32);
  ctx.lineTo(b * 0.16, -dh * 0.05);
  ctx.lineTo(-b * 0.16, -dh * 0.05);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/* ================================================================== světla */

function svetla(ctx: Ctx, d: Dungeon) {
  const b = d.bunka;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const r of d.rekvizity) {
    let barva: string | null = null;
    let rad = 0;
    if (r.typ === 'zaroviste' || r.typ === 'krb' || r.typ === 'ohniste') {
      barva = '255,150,60';
      rad = b * 1.8;
    } else if (r.typ === 'svicky' || r.typ === 'oltar') {
      barva = '255,190,100';
      rad = b * 0.9;
    } else if (r.typ === 'houby') {
      barva = '90,200,210';
      rad = b * 0.8;
    }
    let sila = 1;
    const nove = svetloRekvizity(d, r);
    if (nove) {
      barva = nove[0];
      rad = nove[1];
      sila = nove[2];
    } else if (r.typ === 'zaroviste' && d.par.styl === 'podtemno') {
      barva = '100,210,255';
    }
    if (!barva) continue;
    const cx = (r.x + r.w / 2) * b;
    const cy = (r.y + r.h / 2) * b;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
    g.addColorStop(0, `rgba(${barva},${0.32 * sila})`);
    g.addColorStop(0.4, `rgba(${barva},${0.12 * sila})`);
    g.addColorStop(1, `rgba(${barva},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
  }
  ctx.restore();
}

/* ================================================================== rekvizity */

function stin(ctx: Ctx, b: number, sila = 1) {
  ctx.shadowColor = `rgba(0,0,0,${0.6 * sila})`;
  ctx.shadowBlur = b * 0.12;
  ctx.shadowOffsetX = b * 0.04;
  ctx.shadowOffsetY = b * 0.06;
}
function bezStinu(ctx: Ctx) {
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;
}

function kreslitRekvizitu(ctx: Ctx, d: Dungeon, r: Rekvizita) {
  if (kreslitPodzemniRekvizitu(ctx, d, r)) return;
  const b = d.bunka;
  const x = r.x * b;
  const y = r.y * b;
  const w = r.w * b;
  const h = r.h * b;
  const cx = x + w / 2;
  const cy = y + h / 2;
  const rng = vytvoritRng(Math.floor(r.v * 1e9) + 1);
  const pal = d.styl.paleta;
  const kamenBarva = odstin(pal.zedSvetla, -0.25);
  ctx.save();
  switch (r.typ) {
    case 'sloup':
    case 'sloup_zlomeny': {
      stin(ctx, b);
      ctx.fillStyle = odstin(pal.zedSvetla, -0.4);
      ctx.fillRect(x + b * 0.12, y + b * 0.12, b * 0.76, b * 0.76);
      bezStinu(ctx);
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.lineWidth = b * 0.03;
      ctx.strokeRect(x + b * 0.12, y + b * 0.12, b * 0.76, b * 0.76);
      const g = ctx.createRadialGradient(cx - b * 0.1, cy - b * 0.12, b * 0.02, cx, cy, b * 0.33);
      g.addColorStop(0, odstin(pal.zedSvetla, 0.15));
      g.addColorStop(1, odstin(pal.zedSvetla, -0.45));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, b * 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      if (r.typ === 'sloup_zlomeny') {
        ctx.strokeStyle = 'rgba(0,0,0,0.55)';
        ctx.lineWidth = b * 0.025;
        ctx.beginPath();
        ctx.moveTo(cx - b * 0.25, cy - b * 0.05);
        ctx.lineTo(cx - b * 0.05, cy + b * 0.06);
        ctx.lineTo(cx + b * 0.1, cy - b * 0.08);
        ctx.lineTo(cx + b * 0.26, cy + b * 0.04);
        ctx.stroke();
        kamen(ctx, x + b * 0.85, y + b * 0.8, b * 0.12, kamenBarva, rng);
      } else {
        ctx.strokeStyle = 'rgba(255,255,255,0.15)';
        ctx.beginPath();
        ctx.arc(cx, cy, b * 0.2, 0, Math.PI * 2);
        ctx.stroke();
      }
      break;
    }
    case 'sarkofag': {
      const v = r.h > r.w;
      stin(ctx, b);
      ctx.fillStyle = odstin(pal.zedSvetla, -0.3);
      ctx.beginPath();
      ctx.roundRect(x + b * 0.12, y + b * 0.12, w - b * 0.24, h - b * 0.24, b * 0.1);
      ctx.fill();
      bezStinu(ctx);
      ctx.strokeStyle = 'rgba(0,0,0,0.65)';
      ctx.lineWidth = b * 0.035;
      ctx.stroke();
      ctx.fillStyle = odstin(pal.zedSvetla, -0.15);
      ctx.beginPath();
      ctx.roundRect(x + b * 0.2, y + b * 0.2, w - b * 0.4, h - b * 0.4, b * 0.08);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.stroke();
      /* reliéf postavy */
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.fillStyle = odstin(pal.zedSvetla, 0.05);
      const hx = v ? cx : x + b * 0.45;
      const hy = v ? y + b * 0.45 : cy;
      ctx.beginPath();
      ctx.arc(hx, hy, b * 0.13, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      if (v) {
        ctx.moveTo(cx, y + b * 0.6);
        ctx.lineTo(cx, y + h - b * 0.35);
        ctx.moveTo(cx - b * 0.18, y + b * 0.85);
        ctx.lineTo(cx + b * 0.18, y + b * 0.85);
      } else {
        ctx.moveTo(x + b * 0.6, cy);
        ctx.lineTo(x + w - b * 0.35, cy);
        ctx.moveTo(x + b * 0.85, cy - b * 0.18);
        ctx.lineTo(x + b * 0.85, cy + b * 0.18);
      }
      ctx.lineWidth = b * 0.05;
      ctx.stroke();
      break;
    }
    case 'oltar': {
      stin(ctx, b);
      ctx.fillStyle = odstin(pal.zedSvetla, -0.1);
      ctx.fillRect(x + b * 0.08, y + b * 0.15, w - b * 0.16, h - b * 0.3);
      bezStinu(ctx);
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.lineWidth = b * 0.03;
      ctx.strokeRect(x + b * 0.08, y + b * 0.15, w - b * 0.16, h - b * 0.3);
      ctx.fillStyle = d.par.styl === 'chram' ? '#8e1f1a' : '#3b2a4a';
      ctx.fillRect(cx - b * 0.3, y + b * 0.15, b * 0.6, h - b * 0.3);
      ctx.fillStyle = '#c9a24a';
      ctx.fillRect(cx - b * 0.3, y + b * 0.15, b * 0.6, b * 0.04);
      ctx.fillRect(cx - b * 0.3, y + h - b * 0.19, b * 0.6, b * 0.04);
      for (const sx of [x + b * 0.25, x + w - b * 0.25]) svicka(ctx, sx, cy, b);
      ctx.fillStyle = '#d8c79a';
      ctx.fillRect(cx - b * 0.12, cy - b * 0.08, b * 0.24, b * 0.16);
      break;
    }
    case 'zaroviste': {
      stin(ctx, b);
      ctx.fillStyle = '#26221e';
      ctx.beginPath();
      ctx.arc(cx, cy, b * 0.3, 0, Math.PI * 2);
      ctx.fill();
      bezStinu(ctx);
      ctx.strokeStyle = '#4b443c';
      ctx.lineWidth = b * 0.05;
      ctx.stroke();
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, b * 0.24);
      const studeny = d.par.styl === 'podtemno';
      g.addColorStop(0, studeny ? '#e6fbff' : '#fff2b0');
      g.addColorStop(0.4, studeny ? '#4fc8ff' : '#ff9a2e');
      g.addColorStop(1, studeny ? '#123a7a' : '#7a1e05');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, b * 0.22, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'socha': {
      stin(ctx, b);
      ctx.fillStyle = odstin(pal.zedSvetla, -0.35);
      ctx.fillRect(x + b * 0.1, y + b * 0.1, b * 0.8, b * 0.8);
      bezStinu(ctx);
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.lineWidth = b * 0.03;
      ctx.strokeRect(x + b * 0.1, y + b * 0.1, b * 0.8, b * 0.8);
      stin(ctx, b, 0.7);
      ctx.fillStyle = odstin(pal.zedSvetla, 0.05);
      ctx.beginPath();
      ctx.ellipse(cx, cy + b * 0.05, b * 0.3, b * 0.17, 0, 0, Math.PI * 2);
      ctx.fill();
      bezStinu(ctx);
      ctx.stroke();
      ctx.fillStyle = odstin(pal.zedSvetla, 0.2);
      ctx.beginPath();
      ctx.arc(cx, cy - b * 0.02, b * 0.13, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'svicky':
      for (let k = 0; k < 3 + Math.floor(rng() * 3); k++) svicka(ctx, x + b * (0.25 + rng() * 0.5), y + b * (0.25 + rng() * 0.5), b);
      break;
    case 'kosti':
    case 'lebky': {
      ctx.strokeStyle = '#d9cfb4';
      ctx.lineCap = 'round';
      for (let k = 0; k < 3 + Math.floor(rng() * 3); k++) {
        const bx = x + b * (0.2 + rng() * 0.6);
        const by = y + b * (0.2 + rng() * 0.6);
        const a = rng() * Math.PI;
        const l = b * (0.08 + rng() * 0.1);
        ctx.lineWidth = b * 0.035;
        ctx.beginPath();
        ctx.moveTo(bx - Math.cos(a) * l, by - Math.sin(a) * l);
        ctx.lineTo(bx + Math.cos(a) * l, by + Math.sin(a) * l);
        ctx.stroke();
        ctx.fillStyle = '#d9cfb4';
        for (const sg of [-1, 1]) {
          ctx.beginPath();
          ctx.arc(bx + Math.cos(a) * l * sg, by + Math.sin(a) * l * sg, b * 0.025, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      if (r.typ === 'lebky' || rng() < 0.4) {
        const sx = x + b * (0.3 + rng() * 0.4);
        const sy = y + b * (0.3 + rng() * 0.4);
        ctx.fillStyle = '#e6dcc0';
        ctx.beginPath();
        ctx.arc(sx, sy, b * 0.075, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#2a241c';
        ctx.beginPath();
        ctx.arc(sx - b * 0.025, sy, b * 0.018, 0, Math.PI * 2);
        ctx.arc(sx + b * 0.025, sy, b * 0.018, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'trosky':
    case 'kameny':
      for (let k = 0; k < 4 + Math.floor(rng() * 5); k++) {
        kamen(ctx, x + b * (0.15 + rng() * 0.7), y + b * (0.15 + rng() * 0.7), b * (0.04 + rng() * 0.08), r.typ === 'kameny' ? odstin('#7c7a66', rng() * 0.2) : odstin(kamenBarva, rng() * 0.2 - 0.1), rng);
      }
      break;
    case 'balvan':
    case 'balvan_velky':
      stin(ctx, b);
      kamen(ctx, cx, cy, Math.min(w, h) * 0.38, odstin(d.styl.tvar === 'jeskyne' ? pal.zedSvetla : kamenBarva, -0.2), rng);
      bezStinu(ctx);
      kamen(ctx, cx - w * 0.08, cy - h * 0.08, Math.min(w, h) * 0.18, odstin(pal.zedSvetla, -0.05), rng, 0.6, 'rgba(0,0,0,0)');
      break;
    case 'krapnik': {
      stin(ctx, b);
      const g = ctx.createRadialGradient(cx - b * 0.06, cy - b * 0.08, 0, cx, cy, b * 0.36);
      g.addColorStop(0, odstin(pal.zedSvetla, 0.3));
      g.addColorStop(0.5, odstin(pal.zedSvetla, -0.15));
      g.addColorStop(1, odstin(pal.zedSvetla, -0.6));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, b * 0.34, 0, Math.PI * 2);
      ctx.fill();
      bezStinu(ctx);
      ctx.strokeStyle = 'rgba(0,0,0,0.3)';
      ctx.lineWidth = b * 0.02;
      for (const rr of [0.26, 0.17]) {
        ctx.beginPath();
        ctx.arc(cx - b * 0.02, cy - b * 0.02, b * rr, 0, Math.PI * 2);
        ctx.stroke();
      }
      break;
    }
    case 'houby':
      for (let k = 0; k < 4 + Math.floor(rng() * 4); k++) {
        const hx = x + b * (0.2 + rng() * 0.6);
        const hy = y + b * (0.2 + rng() * 0.6);
        const hr = b * (0.04 + rng() * 0.06);
        ctx.fillStyle = 'rgba(0,0,0,0.4)';
        ctx.beginPath();
        ctx.arc(hx + hr * 0.3, hy + hr * 0.4, hr, 0, Math.PI * 2);
        ctx.fill();
        const g = ctx.createRadialGradient(hx - hr * 0.3, hy - hr * 0.3, 0, hx, hy, hr);
        g.addColorStop(0, '#d8fbff');
        g.addColorStop(0.5, pal.akcent);
        g.addColorStop(1, odstin(pal.akcent, -0.5));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(hx, hy, hr, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    case 'kaluz': {
      ctx.fillStyle = 'rgba(20,35,45,0.55)';
      ctx.beginPath();
      ctx.ellipse(cx, cy, b * (0.25 + r.v * 0.15), b * (0.16 + r.v * 0.1), r.v * 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(160,200,220,0.2)';
      ctx.lineWidth = b * 0.02;
      ctx.stroke();
      break;
    }
    case 'jezirko': {
      stin(ctx, b, 0.5);
      ctx.fillStyle = odstin(pal.zedSvetla, -0.4);
      blob(ctx, cx, cy, w * 0.46, h * 0.44, rng);
      ctx.fill();
      bezStinu(ctx);
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, w * 0.42);
      g.addColorStop(0, '#0d2a33');
      g.addColorStop(1, '#2b5a63');
      ctx.fillStyle = g;
      blob(ctx, cx, cy, w * 0.38, h * 0.36, rng);
      ctx.fill();
      ctx.strokeStyle = 'rgba(180,230,240,0.25)';
      ctx.lineWidth = b * 0.02;
      for (let k = 0; k < 3; k++) {
        ctx.beginPath();
        ctx.arc(cx + (rng() - 0.5) * w * 0.3, cy + (rng() - 0.5) * h * 0.3, b * (0.1 + rng() * 0.12), Math.PI * 1.1, Math.PI * 1.8);
        ctx.stroke();
      }
      break;
    }
    case 'pelech': {
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath();
      ctx.ellipse(cx + b * 0.03, cy + b * 0.04, b * 0.38, b * 0.24, r.v * 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#6b5233';
      ctx.beginPath();
      ctx.ellipse(cx, cy, b * 0.36, b * 0.22, r.v * 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(30,20,10,0.6)';
      ctx.lineWidth = b * 0.02;
      ctx.stroke();
      ctx.fillStyle = '#8b6d45';
      ctx.beginPath();
      ctx.ellipse(cx - b * 0.05, cy - b * 0.03, b * 0.2, b * 0.11, r.v * 3, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'ohniste': {
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        kamen(ctx, cx + Math.cos(a) * b * 0.28, cy + Math.sin(a) * b * 0.28, b * 0.07, '#5d5850', rng);
      }
      ctx.strokeStyle = '#3a2a18';
      ctx.lineWidth = b * 0.06;
      ctx.beginPath();
      ctx.moveTo(cx - b * 0.15, cy - b * 0.1);
      ctx.lineTo(cx + b * 0.15, cy + b * 0.1);
      ctx.moveTo(cx - b * 0.15, cy + b * 0.1);
      ctx.lineTo(cx + b * 0.15, cy - b * 0.1);
      ctx.stroke();
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, b * 0.18);
      g.addColorStop(0, 'rgba(255,240,170,0.95)');
      g.addColorStop(0.5, 'rgba(255,140,40,0.8)');
      g.addColorStop(1, 'rgba(160,40,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, b * 0.18, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'regal':
    case 'stojan': {
      stin(ctx, b);
      const [rx, ry, rw, rh] = obdelnikUZdi(x, y, w, h, r.smer, b * 0.32);
      ctx.fillStyle = '#4e3620';
      ctx.fillRect(rx, ry, rw, rh);
      bezStinu(ctx);
      ctx.strokeStyle = '#1e140a';
      ctx.lineWidth = b * 0.03;
      ctx.strokeRect(rx, ry, rw, rh);
      const delka = Math.max(rw, rh);
      const vod = rw >= rh;
      for (let k = 0; k < delka / (b * 0.12) - 1; k++) {
        const px = vod ? rx + b * 0.06 + k * b * 0.12 : rx + rw * 0.2;
        const py = vod ? ry + rh * 0.2 : ry + b * 0.06 + k * b * 0.12;
        if (r.typ === 'regal') {
          ctx.fillStyle = r.v > 0.5 && d.par.styl === 'krypta' ? '#d9cfb4' : ['#7a2e22', '#2e4a6b', '#4a5e2e', '#6b5a2e', '#5b2e5e'][Math.floor(rng() * 5)];
          if (vod) ctx.fillRect(px, py, b * 0.09, rh * 0.6);
          else ctx.fillRect(px, py, rw * 0.6, b * 0.09);
        } else if (k % 2 === 0) {
          ctx.strokeStyle = '#a9adb3';
          ctx.lineWidth = b * 0.025;
          ctx.beginPath();
          if (vod) {
            ctx.moveTo(px + b * 0.04, ry - b * 0.08);
            ctx.lineTo(px + b * 0.04, ry + rh + b * 0.08);
          } else {
            ctx.moveTo(rx - b * 0.08, py + b * 0.04);
            ctx.lineTo(rx + rw + b * 0.08, py + b * 0.04);
          }
          ctx.stroke();
        }
      }
      break;
    }
    case 'stul': {
      stin(ctx, b);
      ctx.fillStyle = '#6a4a2c';
      ctx.beginPath();
      ctx.roundRect(x + b * 0.12, y + b * 0.12, w - b * 0.24, h - b * 0.24, b * 0.05);
      ctx.fill();
      bezStinu(ctx);
      ctx.strokeStyle = '#24170b';
      ctx.lineWidth = b * 0.03;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(30,18,8,0.45)';
      ctx.lineWidth = b * 0.015;
      const vod = w >= h;
      for (let k = 1; k < 4; k++) {
        ctx.beginPath();
        if (vod) {
          ctx.moveTo(x + b * 0.12, y + b * 0.12 + ((h - b * 0.24) * k) / 4);
          ctx.lineTo(x + w - b * 0.12, y + b * 0.12 + ((h - b * 0.24) * k) / 4);
        } else {
          ctx.moveTo(x + b * 0.12 + ((w - b * 0.24) * k) / 4, y + b * 0.12);
          ctx.lineTo(x + b * 0.12 + ((w - b * 0.24) * k) / 4, y + h - b * 0.12);
        }
        ctx.stroke();
      }
      /* talíře a korbele */
      const n = Math.max(1, Math.round((r.w * r.h) * 1.5));
      for (let k = 0; k < n; k++) {
        const px = x + b * 0.25 + rng() * (w - b * 0.5);
        const py = y + b * 0.25 + rng() * (h - b * 0.5);
        ctx.fillStyle = rng() < 0.5 ? '#bdb5a3' : '#7a5a34';
        ctx.beginPath();
        ctx.arc(px, py, b * 0.06, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.4)';
        ctx.stroke();
      }
      break;
    }
    case 'zidle': {
      stin(ctx, b, 0.7);
      ctx.fillStyle = '#5a3d22';
      ctx.fillRect(cx - b * 0.14, cy - b * 0.14, b * 0.28, b * 0.28);
      bezStinu(ctx);
      ctx.strokeStyle = '#1e140a';
      ctx.lineWidth = b * 0.025;
      ctx.strokeRect(cx - b * 0.14, cy - b * 0.14, b * 0.28, b * 0.28);
      break;
    }
    case 'krb': {
      const [rx, ry, rw, rh] = obdelnikUZdi(x, y, w, h, r.smer, b * 0.5);
      stin(ctx, b);
      ctx.fillStyle = odstin(pal.zedSvetla, -0.3);
      ctx.fillRect(rx, ry, rw, rh);
      bezStinu(ctx);
      ctx.strokeStyle = '#120e0a';
      ctx.lineWidth = b * 0.035;
      ctx.strokeRect(rx, ry, rw, rh);
      const ix = rx + rw * 0.2;
      const iy = ry + rh * 0.2;
      ctx.fillStyle = '#1a120c';
      ctx.fillRect(ix, iy, rw * 0.6, rh * 0.6);
      const g = ctx.createRadialGradient(rx + rw / 2, ry + rh / 2, 0, rx + rw / 2, ry + rh / 2, Math.max(rw, rh) * 0.35);
      g.addColorStop(0, 'rgba(255,230,150,0.95)');
      g.addColorStop(0.5, 'rgba(240,110,30,0.8)');
      g.addColorStop(1, 'rgba(120,30,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(ix, iy, rw * 0.6, rh * 0.6);
      break;
    }
    case 'sud':
    case 'sud_rozbity': {
      stin(ctx, b);
      const rr = b * 0.3;
      ctx.fillStyle = '#6d4a28';
      ctx.beginPath();
      ctx.arc(cx, cy, rr, 0, Math.PI * 2);
      ctx.fill();
      bezStinu(ctx);
      ctx.strokeStyle = '#2a2420';
      ctx.lineWidth = b * 0.04;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, rr * 0.72, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(30,18,8,0.5)';
      ctx.lineWidth = b * 0.015;
      for (let k = -2; k <= 2; k++) {
        ctx.beginPath();
        ctx.moveTo(cx + k * rr * 0.28, cy - Math.sqrt(Math.max(0, rr * rr * 0.5 - (k * rr * 0.28) ** 2)));
        ctx.lineTo(cx + k * rr * 0.28, cy + Math.sqrt(Math.max(0, rr * rr * 0.5 - (k * rr * 0.28) ** 2)));
        ctx.stroke();
      }
      if (r.typ === 'sud_rozbity') {
        ctx.fillStyle = 'rgba(40,60,30,0.6)';
        ctx.beginPath();
        ctx.ellipse(cx + rr * 0.6, cy + rr * 0.5, rr * 0.7, rr * 0.4, 0.4, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'bedna': {
      stin(ctx, b);
      const s = b * 0.62;
      ctx.translate(cx, cy);
      ctx.rotate((r.v - 0.5) * 0.4);
      ctx.fillStyle = '#7a5733';
      ctx.fillRect(-s / 2, -s / 2, s, s);
      bezStinu(ctx);
      ctx.strokeStyle = '#2a1a0c';
      ctx.lineWidth = b * 0.035;
      ctx.strokeRect(-s / 2, -s / 2, s, s);
      ctx.strokeStyle = 'rgba(42,26,12,0.7)';
      ctx.lineWidth = b * 0.05;
      ctx.beginPath();
      ctx.moveTo(-s / 2 + b * 0.05, -s / 2 + b * 0.05);
      ctx.lineTo(s / 2 - b * 0.05, s / 2 - b * 0.05);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,220,170,0.12)';
      ctx.lineWidth = b * 0.03;
      ctx.strokeRect(-s / 2 + b * 0.06, -s / 2 + b * 0.06, s - b * 0.12, s - b * 0.12);
      break;
    }
    case 'pytle':
      for (let k = 0; k < 2 + Math.floor(rng() * 2); k++) {
        const px = x + b * (0.3 + rng() * 0.4);
        const py = y + b * (0.3 + rng() * 0.4);
        stin(ctx, b, 0.6);
        ctx.fillStyle = odstin('#a08a62', rng() * 0.2 - 0.1);
        ctx.beginPath();
        ctx.ellipse(px, py, b * 0.16, b * 0.12, rng() * 3, 0, Math.PI * 2);
        ctx.fill();
        bezStinu(ctx);
        ctx.strokeStyle = 'rgba(40,30,15,0.6)';
        ctx.lineWidth = b * 0.02;
        ctx.stroke();
      }
      break;
    case 'postel': {
      stin(ctx, b);
      const v = r.h > r.w;
      ctx.fillStyle = '#4e3620';
      ctx.fillRect(x + b * 0.12, y + b * 0.1, w - b * 0.24, h - b * 0.2);
      bezStinu(ctx);
      ctx.fillStyle = ['#6b2a24', '#2e4560', '#4e5a2c'][Math.floor(r.v * 3)];
      if (v) ctx.fillRect(x + b * 0.17, y + b * 0.55, w - b * 0.34, h - b * 0.7);
      else ctx.fillRect(x + b * 0.55, y + b * 0.17, w - b * 0.7, h - b * 0.34);
      ctx.fillStyle = '#d8d0bb';
      if (v) ctx.fillRect(x + b * 0.2, y + b * 0.18, w - b * 0.4, b * 0.28);
      else ctx.fillRect(x + b * 0.18, y + b * 0.2, b * 0.28, h - b * 0.4);
      ctx.strokeStyle = '#1e140a';
      ctx.lineWidth = b * 0.03;
      ctx.strokeRect(x + b * 0.12, y + b * 0.1, w - b * 0.24, h - b * 0.2);
      break;
    }
    case 'trun': {
      stin(ctx, b);
      const [rx, ry, rw, rh] = obdelnikUZdi(x, y, w, h, r.smer, b * 0.75);
      ctx.fillStyle = '#5a1f1a';
      ctx.fillRect(rx + b * 0.1, ry + b * 0.05, rw - b * 0.2, rh - b * 0.1);
      bezStinu(ctx);
      ctx.strokeStyle = '#c9a24a';
      ctx.lineWidth = b * 0.05;
      ctx.strokeRect(rx + b * 0.1, ry + b * 0.05, rw - b * 0.2, rh - b * 0.1);
      ctx.fillStyle = '#8e2a22';
      ctx.fillRect(rx + b * 0.2, ry + b * 0.15, rw - b * 0.4, rh - b * 0.3);
      break;
    }
    case 'koberec': {
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(x + b * 0.08, y + b * 0.1, w, h);
      ctx.fillStyle = d.par.styl === 'chram' ? '#6d1914' : '#5a2020';
      ctx.fillRect(x + b * 0.05, y + b * 0.05, w - b * 0.1, h - b * 0.1);
      ctx.strokeStyle = '#c9a24a';
      ctx.lineWidth = b * 0.04;
      ctx.strokeRect(x + b * 0.14, y + b * 0.14, w - b * 0.28, h - b * 0.28);
      ctx.strokeStyle = 'rgba(201,162,74,0.45)';
      ctx.setLineDash([b * 0.06, b * 0.06]);
      ctx.strokeRect(x + b * 0.24, y + b * 0.24, w - b * 0.48, h - b * 0.48);
      ctx.setLineDash([]);
      break;
    }
    case 'koberec_maly': {
      ctx.fillStyle = '#4a2a3a';
      ctx.beginPath();
      ctx.ellipse(cx, cy, b * 0.42, b * 0.32, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#c9a24a';
      ctx.lineWidth = b * 0.03;
      ctx.stroke();
      break;
    }
    case 'lavice': {
      stin(ctx, b);
      ctx.fillStyle = '#5e4128';
      ctx.fillRect(x + b * 0.06, y + b * 0.25, w - b * 0.12, b * 0.32);
      ctx.fillStyle = '#4a321d';
      ctx.fillRect(x + b * 0.06, y + b * 0.6, w - b * 0.12, b * 0.12);
      bezStinu(ctx);
      ctx.strokeStyle = '#1e140a';
      ctx.lineWidth = b * 0.025;
      ctx.strokeRect(x + b * 0.06, y + b * 0.25, w - b * 0.12, b * 0.32);
      ctx.strokeRect(x + b * 0.06, y + b * 0.6, w - b * 0.12, b * 0.12);
      break;
    }
    case 'ruda': {
      for (let k = 0; k < 6; k++) {
        kamen(ctx, x + b * (0.25 + rng() * 0.5), y + b * (0.25 + rng() * 0.5), b * (0.08 + rng() * 0.08), odstin('#4a4440', rng() * 0.2), rng);
      }
      for (let k = 0; k < 6; k++) {
        ctx.fillStyle = rng() < 0.5 ? '#e8c35a' : '#7fb8d8';
        ctx.fillRect(x + b * (0.2 + rng() * 0.6), y + b * (0.2 + rng() * 0.6), b * 0.03, b * 0.03);
      }
      break;
    }
    case 'vozik': {
      stin(ctx, b);
      ctx.fillStyle = '#3d3a36';
      ctx.fillRect(x + b * 0.2, y + b * 0.12, b * 0.6, b * 0.76);
      bezStinu(ctx);
      ctx.fillStyle = '#1a1816';
      for (const [wx, wy] of [
        [0.14, 0.24],
        [0.8, 0.24],
        [0.14, 0.68],
        [0.8, 0.68],
      ])
        ctx.fillRect(x + b * wx, y + b * wy, b * 0.06, b * 0.12);
      ctx.strokeStyle = '#6d6a64';
      ctx.lineWidth = b * 0.035;
      ctx.strokeRect(x + b * 0.2, y + b * 0.12, b * 0.6, b * 0.76);
      for (let k = 0; k < 5; k++) kamen(ctx, x + b * (0.32 + rng() * 0.36), y + b * (0.28 + rng() * 0.44), b * 0.08, '#55504a', rng);
      break;
    }
    case 'krumpac': {
      ctx.strokeStyle = '#6b4a2a';
      ctx.lineWidth = b * 0.035;
      ctx.lineCap = 'round';
      const a = r.v * Math.PI;
      ctx.beginPath();
      ctx.moveTo(cx - Math.cos(a) * b * 0.25, cy - Math.sin(a) * b * 0.25);
      ctx.lineTo(cx + Math.cos(a) * b * 0.25, cy + Math.sin(a) * b * 0.25);
      ctx.stroke();
      ctx.strokeStyle = '#8d8a84';
      ctx.lineWidth = b * 0.04;
      const hx = cx + Math.cos(a) * b * 0.25;
      const hy = cy + Math.sin(a) * b * 0.25;
      ctx.beginPath();
      ctx.moveTo(hx - Math.sin(a) * b * 0.14, hy + Math.cos(a) * b * 0.14);
      ctx.lineTo(hx + Math.sin(a) * b * 0.14, hy - Math.cos(a) * b * 0.14);
      ctx.stroke();
      break;
    }
    case 'vydreva': {
      stin(ctx, b, 0.8);
      ctx.fillStyle = '#5a3e22';
      if (r.smer === 1) ctx.fillRect(x - b * 0.05, cy - b * 0.07, b * 1.1, b * 0.14);
      else ctx.fillRect(cx - b * 0.07, y - b * 0.05, b * 0.14, b * 1.1);
      ctx.fillStyle = '#4a321b';
      if (r.smer === 1) {
        ctx.fillRect(x - b * 0.08, cy - b * 0.1, b * 0.16, b * 0.2);
        ctx.fillRect(x + b * 0.92, cy - b * 0.1, b * 0.16, b * 0.2);
      } else {
        ctx.fillRect(cx - b * 0.1, y - b * 0.08, b * 0.2, b * 0.16);
        ctx.fillRect(cx - b * 0.1, y + b * 0.92, b * 0.2, b * 0.16);
      }
      break;
    }
    case 'nanos': {
      ctx.fillStyle = 'rgba(70,80,45,0.7)';
      blob(ctx, cx, cy, b * 0.4, b * 0.32, rng);
      ctx.fill();
      for (let k = 0; k < 4; k++) kamen(ctx, x + b * (0.25 + rng() * 0.5), y + b * (0.25 + rng() * 0.5), b * 0.06, '#5a4e3e', rng);
      break;
    }
    case 'strom':
      koruna(ctx, cx, cy, b * (0.6 + r.v * 0.25), pal, rng, 0.05);
      break;
    case 'ker': {
      for (let k = 0; k < 4; k++) {
        const px = cx + (rng() - 0.5) * b * 0.4;
        const py = cy + (rng() - 0.5) * b * 0.4;
        const rr = b * (0.1 + rng() * 0.1);
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.beginPath();
        ctx.arc(px + rr * 0.3, py + rr * 0.4, rr, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = odstin('#3e5a2a', rng() * 0.25);
        ctx.beginPath();
        ctx.arc(px, py, rr, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'kmen': {
      stin(ctx, b);
      const v = r.h > r.w;
      ctx.fillStyle = '#4e3a24';
      ctx.beginPath();
      if (v) ctx.roundRect(cx - b * 0.22, y + b * 0.1, b * 0.44, h - b * 0.2, b * 0.2);
      else ctx.roundRect(x + b * 0.1, cy - b * 0.22, w - b * 0.2, b * 0.44, b * 0.2);
      ctx.fill();
      bezStinu(ctx);
      ctx.strokeStyle = '#21170c';
      ctx.lineWidth = b * 0.03;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(25,15,5,0.5)';
      ctx.lineWidth = b * 0.015;
      for (let k = 0; k < 5; k++) {
        ctx.beginPath();
        if (v) {
          const px = cx + (rng() - 0.5) * b * 0.3;
          ctx.moveTo(px, y + b * (0.2 + rng() * 0.3));
          ctx.lineTo(px, y + h - b * (0.2 + rng() * 0.3));
        } else {
          const py = cy + (rng() - 0.5) * b * 0.3;
          ctx.moveTo(x + b * (0.2 + rng() * 0.3), py);
          ctx.lineTo(x + w - b * (0.2 + rng() * 0.3), py);
        }
        ctx.stroke();
      }
      ctx.fillStyle = '#9b7a4e';
      ctx.beginPath();
      if (v) ctx.ellipse(cx, y + h - b * 0.14, b * 0.2, b * 0.06, 0, 0, Math.PI * 2);
      else ctx.ellipse(x + w - b * 0.14, cy, b * 0.06, b * 0.2, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'studna': {
      stin(ctx, b);
      ctx.fillStyle = odstin('#8b8574', -0.15);
      ctx.beginPath();
      ctx.arc(cx, cy, b * 0.4, 0, Math.PI * 2);
      ctx.fill();
      bezStinu(ctx);
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.lineWidth = b * 0.03;
      ctx.stroke();
      ctx.fillStyle = '#0c1a1e';
      ctx.beginPath();
      ctx.arc(cx, cy, b * 0.26, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#5a3e22';
      ctx.lineWidth = b * 0.07;
      ctx.beginPath();
      ctx.moveTo(cx - b * 0.45, cy);
      ctx.lineTo(cx + b * 0.45, cy);
      ctx.stroke();
      break;
    }
  }
  ctx.restore();
}

function svicka(ctx: Ctx, x: number, y: number, b: number) {
  ctx.fillStyle = '#e8dcc0';
  ctx.beginPath();
  ctx.arc(x, y, b * 0.035, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffcf5a';
  ctx.beginPath();
  ctx.arc(x, y, b * 0.016, 0, Math.PI * 2);
  ctx.fill();
}

function blob(ctx: Ctx, cx: number, cy: number, rx: number, ry: number, rng: Rng) {
  ctx.beginPath();
  const n = 10;
  const pts: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = 0.8 + rng() * 0.3;
    pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
  }
  for (let i = 0; i <= n; i++) {
    const p = pts[i % n];
    const q = pts[(i + 1) % n];
    const mx = (p[0] + q[0]) / 2;
    const my = (p[1] + q[1]) / 2;
    if (i === 0) ctx.moveTo(mx, my);
    else ctx.quadraticCurveTo(p[0], p[1], mx, my);
  }
  ctx.closePath();
}

/** Obdélník přimknutý ke zdi na straně smer (0 = V, 1 = J, 2 = Z, 3 = S) s hloubkou hl. */
function obdelnikUZdi(x: number, y: number, w: number, h: number, smer: number, hl: number): [number, number, number, number] {
  switch (smer) {
    case 0:
      return [x + w - hl, y + 2, hl - 2, h - 4];
    case 2:
      return [x + 2, y + 2, hl - 2, h - 4];
    case 1:
      return [x + 2, y + h - hl, w - 4, hl - 2];
    default:
      return [x + 2, y + 2, w - 4, hl - 2];
  }
}
