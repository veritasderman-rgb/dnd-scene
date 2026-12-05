/**
 * Kresba stylů Podtemno a Ledová jeskyně: svítící houby, krystaly, propasti a trhliny s mosty, jezera / zamrzlé jezero,
 * opracované kamenné komnaty, průsvitné ledové stěny, rampouchy, sněhové jazyky a zamrzlé tvory.
 */
import { hash2, vytvoritRng } from './prng';
import type { Rng } from './prng';
import { ZED } from './dungeon';
import type { Dungeon, Rekvizita } from './dungeon';
import { kamen, odstin, skvrny } from './kresba';

type Ctx = CanvasRenderingContext2D;

function cestaZObrysu(polygony: number[][]): Path2D {
  const p = new Path2D();
  for (const o of polygony) {
    p.moveTo(o[0], o[1]);
    for (let i = 2; i < o.length; i += 2) p.lineTo(o[i], o[i + 1]);
    p.closePath();
  }
  return p;
}

/** Souřadnice bodů na obrysu po krocích, s vnitřní normálou (směr dovnitř podlahy). */
function bodyNaObrysu(ctx: Ctx, podlaha: Path2D, obrysy: number[][], krok: number, rng: Rng, hustota: number): { x: number; y: number; nx: number; ny: number; tx: number; ty: number }[] {
  const out: { x: number; y: number; nx: number; ny: number; tx: number; ty: number }[] = [];
  for (const p of obrysy) {
    const n = p.length / 2;
    for (let i = 0; i < n; i++) {
      const x0 = p[i * 2];
      const y0 = p[i * 2 + 1];
      const x1 = p[((i + 1) % n) * 2];
      const y1 = p[((i + 1) % n) * 2 + 1];
      const l = Math.hypot(x1 - x0, y1 - y0);
      if (l < 1) continue;
      const tx = (x1 - x0) / l;
      const ty = (y1 - y0) / l;
      let nx = -ty;
      let ny = tx;
      const kroku = Math.max(1, Math.round(l / krok));
      for (let k = 0; k < kroku; k++) {
        if (rng() > hustota) continue;
        const t = (k + 0.2 + rng() * 0.6) / kroku;
        const x = x0 + (x1 - x0) * t;
        const y = y0 + (y1 - y0) * t;
        /* normála dovnitř podlahy */
        const e = krok * 0.3;
        if (!ctx.isPointInPath(podlaha, x + nx * e, y + ny * e, 'evenodd')) {
          if (ctx.isPointInPath(podlaha, x - nx * e, y - ny * e, 'evenodd')) {
            nx = -nx;
            ny = -ny;
          } else continue;
        }
        out.push({ x, y, nx, ny, tx, ty });
      }
    }
  }
  return out;
}

/* ================================================================== podlahy */

export function podlahaPodtemno(ctx: Ctx, d: Dungeon, rng: Rng, skala: (c: Ctx, d: Dungeon, r: Rng) => void, dlazba: (c: Ctx, d: Dungeon, kde: (i: number) => boolean, v: number) => void) {
  const b = d.bunka;
  const W = d.sirka;
  skala(ctx, d, rng);
  /* žíly minerálů (slabě zářící) */
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const zily = new Path2D();
  const r2 = vytvoritRng(d.par.seed + 311);
  for (let k = 0; k < d.sirka * d.vyska * 0.05; k++) {
    let px = r2() * W * b;
    let py = r2() * d.vyska * b;
    zily.moveTo(px, py);
    let a = r2() * Math.PI * 2;
    for (let s = 0; s < 7; s++) {
      a += (r2() - 0.5) * 1.1;
      px += Math.cos(a) * b * 0.28;
      py += Math.sin(a) * b * 0.28;
      zily.lineTo(px, py);
    }
  }
  ctx.strokeStyle = 'rgba(70,230,200,0.10)';
  ctx.lineWidth = b * 0.08;
  ctx.stroke(zily);
  ctx.strokeStyle = 'rgba(120,255,225,0.22)';
  ctx.lineWidth = Math.max(1, b * 0.022);
  ctx.stroke(zily);
  ctx.restore();
  /* opracované komnaty: kamenná dlažba */
  if (d.kamenne.includes(1)) {
    dlazba(ctx, d, (i) => d.kamenne[i] === 1, 1);
    ctx.save();
    /* tmavší, studenější tón dlažby + mřížka rytých linií */
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = 'rgba(190,175,225,1)';
    const p = new Path2D();
    for (let i = 0; i < d.kamenne.length; i++) if (d.kamenne[i]) p.rect((i % W) * b, Math.floor(i / W) * b, b, b);
    ctx.fill(p);
    ctx.restore();
  }
}

export function podlahaLed(ctx: Ctx, d: Dungeon, rng: Rng) {
  const b = d.bunka;
  const W = d.sirka;
  const pal = d.styl.paleta;
  ctx.fillStyle = pal.podlaha[0];
  ctx.fillRect(0, 0, W * b, d.vyska * b);
  skvrny(ctx, W * b, d.vyska * b, b * 2.8, d.par.seed + 140, 0.55, 'soft-light');
  skvrny(ctx, W * b, d.vyska * b, b * 0.9, d.par.seed + 141, 0.22, 'soft-light');
  /* ledové desky: velké zlomové plochy s lehce odlišným odstínem */
  for (let y = 0; y < d.vyska; y++)
    for (let x = 0; x < W; x++) {
      if (d.mapa[y * W + x] === ZED) continue;
      const n = 1 + Math.floor(hash2(x, y, 31) * 2);
      for (let k = 0; k < n; k++) {
        kamen(ctx, (x + rng()) * b, (y + rng()) * b, b * (0.3 + rng() * 0.3), odstin(pal.podlaha[Math.floor(rng() * 4)], rng() * 0.3 - 0.12), rng, 0.38, 'rgba(60,110,150,0.22)');
      }
    }
  /* praskliny: tmavě modré s bílým odleskem */
  const p = new Path2D();
  const ph = new Path2D();
  for (let y = 0; y < d.vyska; y++)
    for (let x = 0; x < W; x++) {
      if (d.mapa[y * W + x] === ZED || rng() > 0.2) continue;
      let px = (x + rng()) * b;
      let py = (y + rng()) * b;
      p.moveTo(px, py);
      ph.moveTo(px + b * 0.012, py + b * 0.012);
      let a = rng() * Math.PI * 2;
      for (let k = 0; k < 5; k++) {
        a += (rng() - 0.5) * 1.5;
        px += Math.cos(a) * b * 0.2;
        py += Math.sin(a) * b * 0.2;
        p.lineTo(px, py);
        ph.lineTo(px + b * 0.012, py + b * 0.012);
      }
    }
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(40,95,145,0.5)';
  ctx.lineWidth = Math.max(1, b * 0.024);
  ctx.stroke(p);
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = Math.max(1, b * 0.012);
  ctx.stroke(ph);
  /* jinovatka: drobné třpytky */
  for (let y = 0; y < d.vyska; y++)
    for (let x = 0; x < W; x++) {
      if (d.mapa[y * W + x] === ZED) continue;
      for (let k = 0; k < 4; k++) {
        const r = b * (0.008 + rng() * 0.016);
        ctx.fillStyle = `rgba(255,255,255,${0.35 + rng() * 0.5})`;
        ctx.beginPath();
        ctx.arc((x + rng()) * b, (y + rng()) * b, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  ctx.restore();
}

/* ================================================================== voda / led */

export function jezera(ctx: Ctx, d: Dungeon) {
  if (!d.jezera || !d.jezera.length) return;
  const b = d.bunka;
  const led = d.par.styl === 'ledova';
  const p = cestaZObrysu(d.jezera);
  const rng = vytvoritRng(d.par.seed + 411);
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (led) {
    /* zamrzlé jezero: lesklá hladká plocha */
    ctx.fillStyle = '#7fc4e6';
    ctx.fill(p, 'evenodd');
    ctx.save();
    ctx.clip(p, 'evenodd');
    const sirka = d.sirka * b;
    const vyska = d.vyska * b;
    const g = ctx.createLinearGradient(0, 0, sirka, vyska);
    g.addColorStop(0, 'rgba(235,252,255,0.55)');
    g.addColorStop(0.5, 'rgba(120,190,230,0.15)');
    g.addColorStop(1, 'rgba(20,90,150,0.5)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, sirka, vyska);
    skvrny(ctx, sirka, vyska, b * 1.4, d.par.seed + 412, 0.3, 'soft-light');
    /* tmavší střed (hloubka pod ledem) a světlý okraj */
    for (const [w, a, c] of [
      [b * 1.4, 0.2, '255,255,255'],
      [b * 0.8, 0.22, '230,250,255'],
      [b * 0.3, 0.3, '255,255,255'],
    ] as const) {
      ctx.strokeStyle = `rgba(${c},${a})`;
      ctx.lineWidth = w;
      ctx.stroke(p);
    }
    /* lesklé pruhy */
    ctx.rotate(-0.55);
    for (let k = -4; k < 70; k++) {
      const x = k * b * 0.9 + rng() * b * 0.3;
      ctx.fillStyle = `rgba(255,255,255,${0.08 + rng() * 0.16})`;
      ctx.fillRect(x - sirka * 0.2, -vyska * 0.2, b * (0.1 + rng() * 0.3), vyska * 1.6);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.restore();
    /* trhliny a uvězněné bublinky */
    ctx.save();
    ctx.clip(p, 'evenodd');
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = Math.max(1, b * 0.02);
    for (let k = 0; k < d.jezera.length * 6; k++) {
      const o = d.jezera[Math.floor(rng() * d.jezera.length)];
      const i = Math.floor(rng() * (o.length / 2)) * 2;
      let px = o[i];
      let py = o[i + 1];
      let a = rng() * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(px, py);
      for (let s = 0; s < 4 + Math.floor(rng() * 3); s++) {
        a += (rng() - 0.5) * 1.3;
        px += Math.cos(a) * b * 0.32;
        py += Math.sin(a) * b * 0.32;
        ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    for (let k = 0; k < 40; k++) {
      const o = d.jezera[Math.floor(rng() * d.jezera.length)];
      const i = Math.floor(rng() * (o.length / 2)) * 2;
      ctx.beginPath();
      ctx.arc(o[i] + (rng() - 0.5) * b * 2, o[i + 1] + (rng() - 0.5) * b * 2, b * (0.015 + rng() * 0.03), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    /* okraj: tmavě modrá linka + bílá jinovatka */
    ctx.strokeStyle = 'rgba(25,80,130,0.6)';
    ctx.lineWidth = b * 0.14;
    ctx.stroke(p);
    ctx.strokeStyle = 'rgba(245,252,255,0.9)';
    ctx.lineWidth = b * 0.05;
    ctx.stroke(p);
  } else {
    /* podzemní jezero: černá hloubka, tyrkysové mělčiny */
    ctx.fillStyle = '#040e16';
    ctx.fill(p, 'evenodd');
    ctx.save();
    ctx.clip(p, 'evenodd');
    for (const [w, a, c] of [
      [b * 1.7, 0.4, '14,64,78'],
      [b * 1.1, 0.4, '30,110,122'],
      [b * 0.6, 0.4, '60,165,172'],
      [b * 0.22, 0.45, '120,220,214'],
    ] as const) {
      ctx.strokeStyle = `rgba(${c},${a})`;
      ctx.lineWidth = w;
      ctx.stroke(p);
    }
    skvrny(ctx, d.sirka * b, d.vyska * b, b * 0.8, d.par.seed + 413, 0.28, 'soft-light');
    /* vlnky a světélkující plankton */
    ctx.strokeStyle = 'rgba(160,240,235,0.25)';
    ctx.lineWidth = Math.max(1, b * 0.02);
    for (let k = 0; k < d.jezera.length * 10; k++) {
      const o = d.jezera[Math.floor(rng() * d.jezera.length)];
      const i = Math.floor(rng() * (o.length / 2)) * 2;
      const cx = o[i] + (rng() - 0.5) * b * 3;
      const cy = o[i + 1] + (rng() - 0.5) * b * 3;
      ctx.beginPath();
      ctx.arc(cx, cy, b * (0.1 + rng() * 0.16), Math.PI * 1.1, Math.PI * 1.8);
      ctx.stroke();
    }
    for (let k = 0; k < 60; k++) {
      const o = d.jezera[Math.floor(rng() * d.jezera.length)];
      const i = Math.floor(rng() * (o.length / 2)) * 2;
      const cx = o[i] + (rng() - 0.5) * b * 3;
      const cy = o[i + 1] + (rng() - 0.5) * b * 3;
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, b * 0.11);
      g.addColorStop(0, 'rgba(150,255,230,0.9)');
      g.addColorStop(1, 'rgba(60,220,200,0)');
      ctx.fillStyle = g;
      ctx.fillRect(cx - b * 0.12, cy - b * 0.12, b * 0.24, b * 0.24);
    }
    ctx.restore();
    ctx.strokeStyle = 'rgba(6,8,14,0.7)';
    ctx.lineWidth = b * 0.2;
    ctx.stroke(p);
    ctx.strokeStyle = 'rgba(150,235,225,0.35)';
    ctx.lineWidth = b * 0.035;
    ctx.stroke(p);
  }
  ctx.restore();
}

/* ================================================================== propasti, trhliny */

export function propasti(ctx: Ctx, d: Dungeon) {
  if (!d.propasti || !d.propasti.length) return;
  const b = d.bunka;
  const led = d.par.styl === 'ledova';
  const p = cestaZObrysu(d.propasti);
  const rng = vytvoritRng(d.par.seed + 511);
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  /* vnější okraj: stín (jeskyně) / jinovatka (led) */
  ctx.strokeStyle = led ? 'rgba(240,250,255,0.95)' : 'rgba(6,4,12,0.85)';
  ctx.lineWidth = b * 0.42;
  ctx.stroke(p);
  ctx.strokeStyle = led ? 'rgba(130,190,230,0.9)' : odstin(d.styl.paleta.zedSvetla, -0.25, 0.8);
  ctx.lineWidth = b * 0.24;
  ctx.stroke(p);
  ctx.fillStyle = led ? '#02101f' : '#020108';
  ctx.fill(p, 'evenodd');
  ctx.save();
  ctx.clip(p, 'evenodd');
  const sloje: [number, number, string][] = led
    ? [
        [b * 1.0, 0.45, '60,130,190'],
        [b * 0.62, 0.45, '110,175,225'],
        [b * 0.3, 0.55, '190,230,250'],
      ]
    : [
        [b * 1.2, 0.5, '34,26,52'],
        [b * 0.74, 0.5, '62,50,88'],
        [b * 0.34, 0.5, '104,90,138'],
      ];
  for (const [w, a, c] of sloje) {
    ctx.strokeStyle = `rgba(${c},${a})`;
    ctx.lineWidth = w;
    ctx.stroke(p);
  }
  /* dno: slabé namodralé / nafialovělé mlžení */
  skvrny(ctx, d.sirka * b, d.vyska * b, b * 0.7, d.par.seed + 512, 0.18, 'soft-light');
  /* vrstvy skalních stupňů uvnitř */
  ctx.strokeStyle = led ? 'rgba(200,235,255,0.35)' : 'rgba(0,0,0,0.55)';
  ctx.lineWidth = Math.max(1, b * 0.03);
  for (const o of d.propasti) {
    const n = o.length / 2;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const x = o[i * 2] + (rng() - 0.5) * b * 0.12;
      const y = o[i * 2 + 1] + (rng() - 0.5) * b * 0.12;
      const cx = (o[((i + 1) % n) * 2] + o[((i + 2) % n) * 2]) / 2;
      void cx;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.save();
    ctx.translate(b * 0.1, b * 0.1);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
  ctx.restore();
  /* kameny / ledové střepy na okraji */
  ctx.save();
  for (const o of d.propasti) {
    const n = o.length / 2;
    for (let i = 0; i < n; i++) {
      const x0 = o[i * 2];
      const y0 = o[i * 2 + 1];
      const x1 = o[((i + 1) % n) * 2];
      const y1 = o[((i + 1) % n) * 2 + 1];
      const l = Math.hypot(x1 - x0, y1 - y0);
      const kroku = Math.max(1, Math.round(l / (b * 0.3)));
      for (let k = 0; k < kroku; k++) {
        if (rng() < 0.4) continue;
        const t = (k + rng()) / kroku;
        kamen(ctx, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, b * (0.04 + rng() * 0.06), led ? odstin('#cfe9f8', rng() * 0.2 - 0.15) : odstin(d.styl.paleta.zedSvetla, -0.4 - rng() * 0.2), rng, 0.9, 'rgba(0,0,0,0.6)');
      }
    }
  }
  ctx.restore();
}

/** Most přes trhlinu: lanový s prkny, nebo kamenná / zasněžená deska. */
export function most(ctx: Ctx, d: Dungeon, r: Rekvizita) {
  const b = d.bunka;
  const led = d.par.styl === 'ledova';
  const vertikalne = r.smer === 1; /* osa mostu je svislá */
  const x = r.x * b;
  const y = r.y * b;
  const w = r.w * b;
  const h = r.h * b;
  const presah = b * 0.3;
  const delka = (vertikalne ? h : w) + presah * 2;
  const sirka = b * 0.64;
  const rng = vytvoritRng(Math.floor(r.v * 1e9) + 7);
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  if (!vertikalne) ctx.rotate(-Math.PI / 2);
  /* teď osa svisle: délka podél y, od -delka/2 do +delka/2 */
  const L = delka / 2;
  /* stín do propasti */
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.beginPath();
  ctx.roundRect(-sirka / 2 + b * 0.07, -L + b * 0.1, sirka, delka, b * 0.05);
  ctx.fill();
  if (r.v < 0.55 && !led) {
    /* lano */
    ctx.lineCap = 'round';
    for (const sx of [-1, 1]) {
      ctx.strokeStyle = '#2a1c10';
      ctx.lineWidth = b * 0.075;
      ctx.beginPath();
      ctx.moveTo(sx * sirka * 0.5, -L);
      ctx.lineTo(sx * sirka * 0.5, L);
      ctx.stroke();
      ctx.strokeStyle = '#a07c4a';
      ctx.lineWidth = b * 0.04;
      ctx.stroke();
    }
    /* prkna */
    const kroku = Math.max(4, Math.round(delka / (b * 0.17)));
    for (let k = 0; k < kroku; k++) {
      const py = -L + b * 0.04 + (k + 0.5) * ((delka - b * 0.08) / kroku);
      const ph = (delka - b * 0.08) / kroku - b * 0.025;
      ctx.fillStyle = `rgb(${96 + Math.floor(rng() * 36)},${66 + Math.floor(rng() * 26)},${38 + Math.floor(rng() * 16)})`;
      ctx.fillRect(-sirka * 0.46, py - ph / 2, sirka * 0.92, ph);
      ctx.strokeStyle = 'rgba(0,0,0,0.55)';
      ctx.lineWidth = Math.max(1, b * 0.015);
      ctx.strokeRect(-sirka * 0.46, py - ph / 2, sirka * 0.92, ph);
      ctx.fillStyle = 'rgba(255,230,180,0.12)';
      ctx.fillRect(-sirka * 0.46, py - ph / 2, sirka * 0.92, ph * 0.25);
    }
    /* kotvicí kůly */
    for (const sy of [-L + b * 0.02, L - b * 0.02]) {
      for (const sx of [-1, 1]) {
        ctx.fillStyle = '#1d140c';
        ctx.beginPath();
        ctx.arc(sx * sirka * 0.5, sy, b * 0.07, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#6d5030';
        ctx.beginPath();
        ctx.arc(sx * sirka * 0.5, sy, b * 0.04, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else {
    /* kamenná / zasněžená deska */
    ctx.fillStyle = led ? '#dcecf6' : odstin(d.styl.paleta.zedSvetla, -0.28);
    ctx.beginPath();
    ctx.roundRect(-sirka / 2, -L, sirka, delka, b * 0.06);
    ctx.fill();
    ctx.strokeStyle = led ? 'rgba(40,100,150,0.7)' : 'rgba(0,0,0,0.7)';
    ctx.lineWidth = b * 0.04;
    ctx.stroke();
    ctx.strokeStyle = led ? 'rgba(255,255,255,0.9)' : 'rgba(255,255,255,0.18)';
    ctx.lineWidth = b * 0.03;
    ctx.beginPath();
    ctx.moveTo(-sirka / 2 + b * 0.04, -L + b * 0.05);
    ctx.lineTo(-sirka / 2 + b * 0.04, L - b * 0.05);
    ctx.stroke();
    ctx.strokeStyle = led ? 'rgba(60,120,170,0.45)' : 'rgba(0,0,0,0.5)';
    ctx.lineWidth = Math.max(1, b * 0.02);
    const spar = Math.max(1, Math.round(delka / (b * 0.5)));
    for (let k = 1; k < spar; k++) {
      const py = -L + (delka / spar) * k;
      ctx.beginPath();
      ctx.moveTo(-sirka / 2 + b * 0.02, py);
      ctx.lineTo(sirka / 2 - b * 0.02, py);
      ctx.stroke();
    }
    if (led) {
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      for (let k = 0; k < 4; k++) {
        ctx.beginPath();
        ctx.ellipse((rng() - 0.5) * sirka * 0.6, (rng() - 0.5) * delka * 0.8, b * 0.12, b * 0.07, rng() * 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();
}

/* ================================================================== zdi */

/** Rovné opracované zdi kamenných komnat (kreslí se přes skalní okraj). */
export function kamenneZdi(ctx: Ctx, d: Dungeon) {
  if (!d.kamenne.includes(1)) return;
  const b = d.bunka;
  const W = d.sirka;
  const o = b * 0.08;
  const p = new Path2D();
  for (let i = 0; i < d.kamenne.length; i++) {
    if (!d.kamenne[i]) continue;
    const x = i % W;
    const y = (i - x) / W;
    const zed = (nx: number, ny: number) => nx < 0 || ny < 0 || nx >= W || ny >= d.vyska || d.mapa[ny * W + nx] === ZED;
    if (zed(x, y - 1)) {
      p.moveTo(x * b - o, y * b - o);
      p.lineTo((x + 1) * b + o, y * b - o);
    }
    if (zed(x, y + 1)) {
      p.moveTo(x * b - o, (y + 1) * b + o);
      p.lineTo((x + 1) * b + o, (y + 1) * b + o);
    }
    if (zed(x - 1, y)) {
      p.moveTo(x * b - o, y * b - o);
      p.lineTo(x * b - o, (y + 1) * b + o);
    }
    if (zed(x + 1, y)) {
      p.moveTo((x + 1) * b + o, y * b - o);
      p.lineTo((x + 1) * b + o, (y + 1) * b + o);
    }
  }
  const pal = d.styl.paleta;
  ctx.save();
  ctx.lineCap = 'square';
  ctx.lineJoin = 'miter';
  ctx.strokeStyle = 'rgba(0,0,0,0.5)';
  ctx.lineWidth = b * 0.44;
  ctx.stroke(p);
  ctx.strokeStyle = '#08060e';
  ctx.lineWidth = b * 0.3;
  ctx.stroke(p);
  ctx.strokeStyle = odstin(pal.zedSvetla, -0.5);
  ctx.lineWidth = b * 0.2;
  ctx.stroke(p);
  ctx.strokeStyle = odstin(pal.zedSvetla, -0.2);
  ctx.lineWidth = b * 0.09;
  ctx.stroke(p);
  ctx.setLineDash([b * 0.04, b * 0.26]);
  ctx.lineCap = 'butt';
  ctx.strokeStyle = 'rgba(0,0,0,0.6)';
  ctx.lineWidth = b * 0.2;
  ctx.stroke(p);
  /* jemné teal runy podél zdi */
  ctx.setLineDash([b * 0.05, b * 0.45]);
  ctx.strokeStyle = 'rgba(80,235,205,0.55)';
  ctx.lineWidth = b * 0.035;
  ctx.stroke(p);
  ctx.restore();
}

/** Zářící krystaly vyrůstající ze stěn jeskyně Podtemno. */
export function krystalyNaZdech(ctx: Ctx, d: Dungeon, podlaha: Path2D) {
  if (!d.obrysy) return;
  const b = d.bunka;
  const rng = vytvoritRng(d.par.seed + 611);
  const body = bodyNaObrysu(ctx, podlaha, d.obrysy, b * 0.5, rng, 0.035);
  for (const q of body) {
    const barva = rng() < 0.55 ? '90,235,205' : '170,130,255';
    const n = 2 + Math.floor(rng() * 3);
    for (let k = 0; k < n; k++) {
      const a = Math.atan2(q.ny, q.nx) + (rng() - 0.5) * 1.1;
      const l = b * (0.1 + rng() * 0.16);
      const bx = q.x + q.tx * (k - n / 2) * b * 0.05;
      const by = q.y + q.ty * (k - n / 2) * b * 0.05;
      const g = ctx.createRadialGradient(bx, by, 0, bx, by, l * 3);
      g.addColorStop(0, `rgba(${barva},0.35)`);
      g.addColorStop(1, `rgba(${barva},0)`);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = g;
      ctx.fillRect(bx - l * 3, by - l * 3, l * 6, l * 6);
      ctx.restore();
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(a);
      ctx.fillStyle = `rgba(${barva},0.95)`;
      ctx.beginPath();
      ctx.moveTo(0, -b * 0.03);
      ctx.lineTo(l, 0);
      ctx.lineTo(0, b * 0.03);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.beginPath();
      ctx.moveTo(0, -b * 0.012);
      ctx.lineTo(l * 0.8, 0);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }
}

/** Průsvitné ledové stěny: modrobílé pásmo za zdí, fazety, jinovatka, rampouchy a odlesky. */
export function ledoveZdi(ctx: Ctx, d: Dungeon, podlaha: Path2D, zdi: Path2D) {
  const b = d.bunka;
  const sirka = d.sirka * b;
  const vyska = d.vyska * b;
  const rng = vytvoritRng(d.par.seed + 711);
  const ven = new Path2D();
  ven.rect(0, 0, sirka, vyska);
  ven.addPath(podlaha);
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  /* 1) ledová hmota za zdí – průsvitná, světlá u hrany a tmavnoucí do hloubky */
  ctx.save();
  ctx.clip(ven, 'evenodd');
  for (const [w, a, c] of [
    [b * 2.4, 0.2, '70,140,200'],
    [b * 1.7, 0.24, '110,175,225'],
    [b * 1.1, 0.3, '160,210,244'],
    [b * 0.6, 0.38, '205,237,255'],
  ] as const) {
    ctx.strokeStyle = `rgba(${c},${a})`;
    ctx.lineWidth = w;
    ctx.stroke(zdi);
  }
  /* fazety: úlomky ledu v různých odstínech */
  for (const q of bodyNaObrysu(ctx, podlaha, d.obrysy ?? [], b * 0.28, rng, 0.9)) {
    const dlouho = b * (0.18 + rng() * 0.5);
    const sir = b * (0.1 + rng() * 0.22);
    const sx = -q.nx;
    const sy = -q.ny;
    const x0 = q.x + sx * b * 0.04;
    const y0 = q.y + sy * b * 0.04;
    ctx.beginPath();
    ctx.moveTo(x0 - q.tx * sir, y0 - q.ty * sir);
    ctx.lineTo(x0 + q.tx * sir, y0 + q.ty * sir);
    ctx.lineTo(x0 + q.tx * sir * 0.4 + sx * dlouho, y0 + q.ty * sir * 0.4 + sy * dlouho);
    ctx.closePath();
    const svetly = rng() < 0.5;
    ctx.fillStyle = svetly ? `rgba(235,250,255,${0.2 + rng() * 0.3})` : `rgba(40,100,170,${0.18 + rng() * 0.25})`;
    ctx.fill();
    ctx.strokeStyle = `rgba(255,255,255,${0.15 + rng() * 0.3})`;
    ctx.lineWidth = Math.max(1, b * 0.012);
    ctx.stroke();
  }
  ctx.restore();
  /* 2) vnitřní jinovatka u stěny (uvnitř podlahy) */
  ctx.save();
  ctx.clip(podlaha, 'evenodd');
  for (const [w, a] of [
    [b * 1.1, 0.12],
    [b * 0.62, 0.16],
    [b * 0.3, 0.26],
  ] as const) {
    ctx.strokeStyle = `rgba(245,252,255,${a})`;
    ctx.lineWidth = w;
    ctx.stroke(zdi);
  }
  ctx.restore();
  /* 3) hrana zdi: tmavá linka, světlá linka, bílý odlesk */
  ctx.strokeStyle = 'rgba(8,30,60,0.55)';
  ctx.lineWidth = b * 0.16;
  ctx.stroke(zdi);
  ctx.strokeStyle = 'rgba(120,185,235,0.9)';
  ctx.lineWidth = b * 0.09;
  ctx.stroke(zdi);
  ctx.strokeStyle = 'rgba(255,255,255,0.95)';
  ctx.lineWidth = b * 0.035;
  ctx.stroke(zdi);
  /* 4) rampouchy z okraje do místnosti */
  const body = bodyNaObrysu(ctx, podlaha, d.obrysy ?? [], b * 0.42, rng, 0.42);
  for (const q of body) {
    const n = 1 + Math.floor(rng() * 3);
    for (let k = 0; k < n; k++) {
      const o = (k - (n - 1) / 2) * b * 0.1;
      const l = b * (0.1 + rng() * 0.2);
      const sir = b * (0.035 + rng() * 0.03);
      const bx = q.x + q.tx * o;
      const by = q.y + q.ty * o;
      const tx = bx + q.nx * l + (rng() - 0.5) * b * 0.02;
      const ty = by + q.ny * l;
      /* stín */
      ctx.fillStyle = 'rgba(10,40,80,0.3)';
      ctx.beginPath();
      ctx.moveTo(bx - q.tx * sir + b * 0.03, by - q.ty * sir + b * 0.04);
      ctx.lineTo(bx + q.tx * sir + b * 0.03, by + q.ty * sir + b * 0.04);
      ctx.lineTo(tx + b * 0.03, ty + b * 0.05);
      ctx.closePath();
      ctx.fill();
      const g = ctx.createLinearGradient(bx, by, tx, ty);
      g.addColorStop(0, 'rgba(235,250,255,0.95)');
      g.addColorStop(1, 'rgba(150,205,240,0.9)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(bx - q.tx * sir, by - q.ty * sir);
      ctx.lineTo(bx + q.tx * sir, by + q.ty * sir);
      ctx.lineTo(tx, ty);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(40,100,160,0.55)';
      ctx.lineWidth = Math.max(1, b * 0.012);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath();
      ctx.moveTo(bx - q.tx * sir * 0.3, by - q.ty * sir * 0.3);
      ctx.lineTo(tx, ty);
      ctx.stroke();
    }
  }
  /* 5) hvězdicové odlesky */
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = Math.max(1, b * 0.014);
  for (const q of bodyNaObrysu(ctx, podlaha, d.obrysy ?? [], b * 1.2, rng, 0.5)) {
    const l = b * (0.06 + rng() * 0.1);
    const x = q.x - q.nx * b * 0.1;
    const y = q.y - q.ny * b * 0.1;
    ctx.beginPath();
    ctx.moveTo(x - l, y);
    ctx.lineTo(x + l, y);
    ctx.moveTo(x, y - l);
    ctx.lineTo(x, y + l);
    ctx.stroke();
  }
  ctx.restore();
}

/* ================================================================== rekvizity */

const BARVY_HUB: [string, string, string][] = [
  ['#c9fff0', '#45e6c3', '#0b6a5a'],
  ['#ead7ff', '#a36bff', '#3d1d7a'],
  ['#d3f0ff', '#4aa8ff', '#143f7a'],
  ['#c9fff0', '#45e6c3', '#0b6a5a'],
];

function houba(ctx: Ctx, cx: number, cy: number, r: number, bar: [string, string, string], rng: Rng) {
  /* stín */
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath();
  ctx.ellipse(cx + r * 0.25, cy + r * 0.35, r * 1.05, r * 0.85, 0, 0, Math.PI * 2);
  ctx.fill();
  const g = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.05, cx, cy, r);
  g.addColorStop(0, bar[0]);
  g.addColorStop(0.45, bar[1]);
  g.addColorStop(1, bar[2]);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = Math.max(1, r * 0.1);
  ctx.stroke();
  /* skvrny na klobouku */
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  for (let k = 0; k < 3; k++) {
    ctx.beginPath();
    ctx.arc(cx + (rng() - 0.5) * r * 1.0, cy + (rng() - 0.5) * r * 1.0, r * (0.07 + rng() * 0.08), 0, Math.PI * 2);
    ctx.fill();
  }
}

export function kreslitPodzemniRekvizitu(ctx: Ctx, d: Dungeon, r: Rekvizita): boolean {
  const b = d.bunka;
  const x = r.x * b;
  const y = r.y * b;
  const w = r.w * b;
  const h = r.h * b;
  const cx = x + w / 2;
  const cy = y + h / 2;
  const rng = vytvoritRng(Math.floor(r.v * 1e9) + 1);
  const pal = d.styl.paleta;
  switch (r.typ) {
    case 'most':
      most(ctx, d, r);
      return true;
    case 'houby_zari': {
      const n = 4 + Math.floor(rng() * 5);
      const bar = BARVY_HUB[Math.floor(r.v * 97) % BARVY_HUB.length];
      for (let k = 0; k < n; k++) {
        const rr = b * (0.035 + rng() * rng() * 0.09);
        houba(ctx, x + b * (0.14 + rng() * 0.72), y + b * (0.14 + rng() * 0.72), rr, bar, rng);
      }
      /* výtrusy */
      ctx.fillStyle = `${bar[1]}aa`;
      for (let k = 0; k < 6; k++) {
        ctx.beginPath();
        ctx.arc(x + b * rng(), y + b * rng(), b * 0.012, 0, Math.PI * 2);
        ctx.fill();
      }
      return true;
    }
    case 'houba_velka': {
      const bar = BARVY_HUB[Math.floor(r.v * 97) % BARVY_HUB.length];
      const rr = b * (0.34 + r.v * 0.06);
      ctx.save();
      /* kmen v tmě + klobouk */
      houba(ctx, cx, cy, rr, bar, rng);
      /* lamely – radiální čárky */
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = Math.max(1, b * 0.012);
      for (let k = 0; k < 14; k++) {
        const a = (k / 14) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * rr * 0.2, cy + Math.sin(a) * rr * 0.2);
        ctx.lineTo(cx + Math.cos(a) * rr * 0.9, cy + Math.sin(a) * rr * 0.9);
        ctx.stroke();
      }
      houba(ctx, x + b * 0.78, y + b * 0.8, b * 0.07, bar, rng);
      ctx.restore();
      return true;
    }
    case 'krystal': {
      const led = d.par.styl === 'ledova';
      const sada: [string, string][] = led ? [['#eaf8ff', '#7cc7f2']] : [['#b8fff0', '#2fd9b6'], ['#e6d2ff', '#9a63ff']];
      const [svetly, tmavy] = sada[Math.floor(r.v * 53) % sada.length];
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.beginPath();
      ctx.ellipse(cx + b * 0.06, cy + b * 0.1, b * 0.34, b * 0.26, 0, 0, Math.PI * 2);
      ctx.fill();
      const n = 4 + Math.floor(rng() * 3);
      const uhly = Array.from({ length: n }, (_, k) => (k / n) * Math.PI * 2 + rng() * 0.6);
      for (const a of uhly) {
        const l = b * (0.2 + rng() * 0.17);
        const sir = b * (0.06 + rng() * 0.04);
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(a);
        const g = ctx.createLinearGradient(0, 0, l, 0);
        g.addColorStop(0, tmavy);
        g.addColorStop(1, svetly);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(0, -sir);
        ctx.lineTo(l * 0.8, -sir * 0.8);
        ctx.lineTo(l, 0);
        ctx.lineTo(l * 0.8, sir * 0.8);
        ctx.lineTo(0, sir);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.4)';
        ctx.lineWidth = Math.max(1, b * 0.012);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,0.7)';
        ctx.beginPath();
        ctx.moveTo(l * 0.05, -sir * 0.5);
        ctx.lineTo(l * 0.85, -sir * 0.3);
        ctx.stroke();
        ctx.restore();
      }
      return true;
    }
    case 'sloup_rezany': {
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath();
      ctx.arc(cx + b * 0.05, cy + b * 0.08, b * 0.34, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = odstin(pal.zedSvetla, -0.5);
      ctx.fillRect(x + b * 0.12, y + b * 0.12, b * 0.76, b * 0.76);
      ctx.strokeStyle = 'rgba(0,0,0,0.7)';
      ctx.lineWidth = b * 0.03;
      ctx.strokeRect(x + b * 0.12, y + b * 0.12, b * 0.76, b * 0.76);
      const g = ctx.createRadialGradient(cx - b * 0.1, cy - b * 0.12, b * 0.02, cx, cy, b * 0.33);
      g.addColorStop(0, odstin(pal.zedSvetla, 0.05));
      g.addColorStop(1, odstin(pal.zedSvetla, -0.5));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, b * 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      /* vyryté runy: zářící teal pásek s ryskami */
      ctx.strokeStyle = 'rgba(90,240,210,0.85)';
      ctx.lineWidth = Math.max(1, b * 0.022);
      ctx.beginPath();
      ctx.arc(cx, cy, b * 0.2, 0, Math.PI * 2);
      ctx.stroke();
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2 + 0.2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * b * 0.14, cy + Math.sin(a) * b * 0.14);
        ctx.lineTo(cx + Math.cos(a) * b * 0.25, cy + Math.sin(a) * b * 0.25);
        ctx.stroke();
      }
      return true;
    }
    case 'snih': {
      const n = 2 + Math.floor(rng() * 3);
      for (let k = 0; k < n; k++) {
        const px = x + b * (0.25 + rng() * 0.5);
        const py = y + b * (0.25 + rng() * 0.5);
        const rr = b * (0.14 + rng() * 0.2);
        ctx.fillStyle = 'rgba(40,90,140,0.25)';
        ctx.beginPath();
        ctx.ellipse(px + rr * 0.15, py + rr * 0.28, rr * 1.05, rr * 0.8, 0.3, 0, Math.PI * 2);
        ctx.fill();
        const g = ctx.createRadialGradient(px - rr * 0.3, py - rr * 0.35, rr * 0.05, px, py, rr);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.6, '#eef7fd');
        g.addColorStop(1, '#bfdbec');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(px, py, rr, rr * 0.78, 0.3, 0, Math.PI * 2);
        ctx.fill();
      }
      return true;
    }
    case 'led_blok':
    case 'zmrzly': {
      const zmrzly = r.typ === 'zmrzly';
      const rr = b * (zmrzly ? 0.4 : 0.34);
      ctx.save();
      ctx.shadowColor = 'rgba(0,20,50,0.55)';
      ctx.shadowBlur = b * 0.12;
      ctx.shadowOffsetX = b * 0.04;
      ctx.shadowOffsetY = b * 0.06;
      const body: [number, number][] = [];
      const m = 7;
      for (let k = 0; k < m; k++) {
        const a = (k / m) * Math.PI * 2 + 0.3;
        const rad = rr * (0.82 + rng() * 0.28);
        body.push([cx + Math.cos(a) * rad, cy + Math.sin(a) * rad * 0.92]);
      }
      const p = new Path2D();
      p.moveTo(body[0][0], body[0][1]);
      for (const q of body.slice(1)) p.lineTo(q[0], q[1]);
      p.closePath();
      const g = ctx.createLinearGradient(cx - rr, cy - rr, cx + rr, cy + rr);
      g.addColorStop(0, '#f2fbff');
      g.addColorStop(0.5, zmrzly ? '#9ccbea' : '#b4dbf2');
      g.addColorStop(1, zmrzly ? '#4f8fc0' : '#6fa9d2');
      ctx.fillStyle = g;
      ctx.fill(p);
      ctx.restore();
      ctx.strokeStyle = 'rgba(30,90,150,0.7)';
      ctx.lineWidth = Math.max(1, b * 0.03);
      ctx.stroke(p);
      if (zmrzly) {
        /* uvězněný tvor: tmavá silueta pod ledem */
        ctx.save();
        ctx.clip(p);
        ctx.fillStyle = 'rgba(30,38,52,0.78)';
        ctx.strokeStyle = 'rgba(30,38,52,0.78)';
        ctx.lineCap = 'round';
        ctx.translate(cx, cy);
        ctx.rotate(r.v * 6);
        if (r.v < 0.5) {
          ctx.beginPath();
          ctx.arc(-rr * 0.38, 0, rr * 0.17, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.ellipse(rr * 0.05, 0, rr * 0.34, rr * 0.19, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.lineWidth = rr * 0.1;
          for (const [ax, ay, bx, by] of [
            [-rr * 0.1, -rr * 0.12, -rr * 0.3, -rr * 0.38],
            [-rr * 0.1, rr * 0.12, -rr * 0.34, rr * 0.34],
            [rr * 0.3, -rr * 0.1, rr * 0.5, -rr * 0.3],
            [rr * 0.3, rr * 0.1, rr * 0.55, rr * 0.22],
          ]) {
            ctx.beginPath();
            ctx.moveTo(ax, ay);
            ctx.lineTo(bx, by);
            ctx.stroke();
          }
        } else {
          /* čtyřnožec */
          ctx.beginPath();
          ctx.ellipse(0, 0, rr * 0.42, rr * 0.2, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.arc(-rr * 0.5, -rr * 0.02, rr * 0.14, 0, Math.PI * 2);
          ctx.fill();
          ctx.lineWidth = rr * 0.09;
          for (const ax of [-0.25, 0.28]) {
            for (const sy of [-1, 1]) {
              ctx.beginPath();
              ctx.moveTo(rr * ax, sy * rr * 0.1);
              ctx.lineTo(rr * ax + rr * 0.05, sy * rr * 0.38);
              ctx.stroke();
            }
          }
        }
        ctx.restore();
      }
      /* fazety a odlesk */
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = Math.max(1, b * 0.018);
      ctx.beginPath();
      ctx.moveTo(body[5][0], body[5][1]);
      ctx.lineTo(cx - rr * 0.05, cy - rr * 0.1);
      ctx.lineTo(body[1][0], body[1][1]);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = Math.max(1, b * 0.03);
      ctx.beginPath();
      ctx.moveTo(body[4][0] + rr * 0.1, body[4][1] - rr * 0.05);
      ctx.lineTo(body[5][0] + rr * 0.05, body[5][1] + rr * 0.1);
      ctx.stroke();
      return true;
    }
    default:
      return false;
  }
}

/** Zvláštní světelné zdroje nových stylů (přičítá se aditivně). Vrací [barva, poloměr, síla] nebo null. */
export function svetloRekvizity(d: Dungeon, r: Rekvizita): [string, number, number] | null {
  const b = d.bunka;
  const led = d.par.styl === 'ledova';
  switch (r.typ) {
    case 'houby_zari':
      return ['70,235,200', b * 1.15, 1];
    case 'houba_velka':
      return [['69,230,195', '163,107,255', '74,168,255', '69,230,195'][Math.floor(r.v * 97) % 4], b * 1.8, 1.1];
    case 'krystal':
      return led ? ['150,215,255', b * 1, 0.7] : ['110,235,215', b * 1.3, 0.9];
    case 'sloup_rezany':
      return ['70,230,200', b * 0.7, 0.45];
    default:
      return null;
  }
}
