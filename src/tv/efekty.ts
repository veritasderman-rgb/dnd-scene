import type { Atmosfera } from '../types';
import { naZmenuDpr, noveCanvas, spriteGlow, zmerPlatno } from './platno';

/** Chyba v kreslicí smyčce se zapíše jen jednou, ne v každém snímku. */
let chybaZapsana = false;

/**
 * Částicový engine pro atmosféru. Jedno plátno, struct-of-arrays, žádné alokace ve smyčce,
 * předrenderované sprity. Při přepnutí se stará vrstva vytratí (1,5 s) a nová se rozjede.
 */

const MAX = 600;
const PRECHOD = 1.5;
type Typ = Exclude<Atmosfera, 'nic'>;

/** Základní počet částic při intenzitě 1. */
const ZAKLAD: Record<Typ, number> = {
  snih: 200,
  vanice: 380,
  dest: 300,
  bourka: 480,
  jiskry: 110,
  mlha: 7,
  magie: 70,
  popel: 170,
};

interface PruhCfg {
  vy0: number;
  vyR: number;
  vx0: number;
  vxR: number;
  delka: number;
  sirka: [number, number, number];
  alfa: [number, number, number];
  barva: string;
}
const PRUH: Record<'vanice' | 'dest' | 'bourka', PruhCfg> = {
  vanice: { vy0: 140, vyR: 200, vx0: -420, vxR: -520, delka: 0.03, sirka: [1.2, 2, 3.2], alfa: [0.3, 0.5, 0.75], barva: 'rgb(236,243,251)' },
  dest: { vy0: 950, vyR: 650, vx0: -90, vxR: -70, delka: 0.02, sirka: [0.8, 1.2, 1.8], alfa: [0.16, 0.26, 0.4], barva: 'rgb(190,208,232)' },
  bourka: { vy0: 1500, vyR: 900, vx0: -300, vxR: -200, delka: 0.022, sirka: [1, 1.6, 2.4], alfa: [0.2, 0.34, 0.5], barva: 'rgb(200,215,238)' },
};

interface Sprity {
  mekky: HTMLCanvasElement;
  ostry: HTMLCanvasElement;
  zhava: HTMLCanvasElement;
  oranz: HTMLCanvasElement;
  fialova: HTMLCanvasElement;
  azurova: HTMLCanvasElement;
  mlha: HTMLCanvasElement;
  popel: HTMLCanvasElement[];
  spodniZar: HTMLCanvasElement;
}
let SP: Sprity | null = null;

function sprity(): Sprity {
  if (SP) return SP;
  const mlha = noveCanvas(512, 512);
  {
    const g = mlha.getContext('2d')!;
    for (let i = 0; i < 12; i++) {
      const x = 512 * (0.32 + Math.random() * 0.36);
      const y = 512 * (0.38 + Math.random() * 0.24);
      const r = 80 + Math.random() * 70;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, 'rgba(214,224,234,0.30)');
      gr.addColorStop(0.55, 'rgba(214,224,234,0.12)');
      gr.addColorStop(1, 'rgba(214,224,234,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, 512, 512);
    }
  }
  const popel: HTMLCanvasElement[] = [];
  for (let k = 0; k < 3; k++) {
    const c = noveCanvas(24, 24);
    const g = c.getContext('2d')!;
    g.fillStyle = k === 0 ? 'rgb(150,150,148)' : k === 1 ? 'rgb(120,118,116)' : 'rgb(172,170,166)';
    g.beginPath();
    const n = 5 + k;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.6;
      const r = 6 + Math.random() * 5;
      const px = 12 + Math.cos(a) * r;
      const py = 12 + Math.sin(a) * r * (0.55 + Math.random() * 0.4);
      if (i === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.closePath();
    g.fill();
    popel.push(c);
  }
  const spodniZar = noveCanvas(4, 256);
  {
    const g = spodniZar.getContext('2d')!;
    const gr = g.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, 'rgba(255,110,30,0)');
    gr.addColorStop(0.6, 'rgba(255,110,30,0.35)');
    gr.addColorStop(1, 'rgba(255,150,50,0.9)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 4, 256);
  }
  SP = {
    mekky: spriteGlow(64, [[0, 'rgba(255,255,255,0.95)'], [0.35, 'rgba(255,255,255,0.45)'], [1, 'rgba(255,255,255,0)']]),
    ostry: spriteGlow(32, [[0, 'rgba(255,255,255,1)'], [0.6, 'rgba(255,255,255,0.9)'], [1, 'rgba(255,255,255,0)']]),
    zhava: spriteGlow(64, [[0, 'rgba(255,250,200,1)'], [0.2, 'rgba(255,215,90,0.85)'], [0.55, 'rgba(255,140,30,0.3)'], [1, 'rgba(255,90,0,0)']]),
    oranz: spriteGlow(64, [[0, 'rgba(255,200,110,1)'], [0.2, 'rgba(255,130,40,0.8)'], [0.55, 'rgba(230,70,10,0.28)'], [1, 'rgba(200,40,0,0)']]),
    fialova: spriteGlow(64, [[0, 'rgba(245,225,255,1)'], [0.18, 'rgba(176,120,255,0.8)'], [0.55, 'rgba(120,70,230,0.25)'], [1, 'rgba(90,40,200,0)']]),
    azurova: spriteGlow(64, [[0, 'rgba(230,255,255,1)'], [0.18, 'rgba(110,230,255,0.8)'], [0.55, 'rgba(50,160,230,0.25)'], [1, 'rgba(30,110,200,0)']]),
    mlha,
    popel,
    spodniZar,
  };
  return SP;
}

const rnd = Math.random;
const TAU = Math.PI * 2;

class Vrstva {
  alpha = 0;
  cil = 1;
  intenz = 1;
  inic = 0;
  lim = 0;
  bleskZa: number;
  readonly x = new Float32Array(MAX);
  readonly y = new Float32Array(MAX);
  readonly vx = new Float32Array(MAX);
  readonly vy = new Float32Array(MAX);
  readonly s = new Float32Array(MAX);
  readonly a = new Float32Array(MAX);
  readonly f = new Float32Array(MAX);
  readonly v = new Float32Array(MAX);
  readonly d = new Float32Array(MAX);
  readonly e = new Float32Array(MAX);
  readonly k = new Uint8Array(MAX);

  constructor(readonly typ: Typ) {
    this.bleskZa = 7 + rnd() * 11;
  }

  cilPocet(): number {
    return Math.max(1, Math.min(MAX, Math.round(ZAKLAD[this.typ] * this.intenz)));
  }

  private spawn(i: number, rozptyl: boolean, w: number, h: number, S: number) {
    const { x, y, vx, vy, s, a, f, d, e, k } = this;
    f[i] = rnd() * TAU;
    switch (this.typ) {
      case 'snih': {
        const dd = rnd();
        d[i] = dd;
        s[i] = (1.2 + dd * 3.4) * S;
        vy[i] = (22 + dd * 48) * S;
        vx[i] = (rnd() - 0.5) * 10 * S;
        a[i] = 0.3 + 0.55 * dd;
        x[i] = rnd() * w;
        y[i] = rozptyl ? rnd() * h : -12 * S;
        break;
      }
      case 'vanice':
      case 'dest':
      case 'bourka': {
        const c = PRUH[this.typ];
        const dd = rnd();
        d[i] = dd;
        k[i] = dd < 0.33 ? 0 : dd < 0.66 ? 1 : 2;
        vy[i] = (c.vy0 + c.vyR * dd) * S;
        vx[i] = (c.vx0 + c.vxR * dd) * S;
        const posun = h * (-vx[i] / vy[i]);
        x[i] = rnd() * (w + posun);
        y[i] = rozptyl ? rnd() * h : -rnd() * 80 * S;
        break;
      }
      case 'jiskry': {
        s[i] = (3 + rnd() * 8) * S;
        vy[i] = -(40 + rnd() * 130) * S;
        vx[i] = (rnd() - 0.5) * 30 * S;
        d[i] = 0.08 + rnd() * 0.14; // rychlost stárnutí
        e[i] = 6 + rnd() * 9; // frekvence mihotání
        a[i] = rozptyl ? rnd() : 0; // stáří 0..1
        x[i] = rnd() * w;
        y[i] = rozptyl ? h * (0.3 + rnd() * 0.8) : h + rnd() * 20 * S;
        break;
      }
      case 'mlha': {
        s[i] = w * (0.3 + rnd() * 0.35);
        x[i] = rozptyl ? rnd() * w * 1.3 - w * 0.15 : -s[i];
        y[i] = h * (0.25 + rnd() * 0.75);
        vx[i] = (6 + rnd() * 16) * S * (rnd() < 0.3 ? -1 : 1);
        a[i] = 0.55 + rnd() * 0.45;
        break;
      }
      case 'magie': {
        x[i] = rnd() * w;
        y[i] = rnd() * h;
        vx[i] = (20 + rnd() * 80) * S; // poloměr oběhu
        vy[i] = (0.2 + rnd() * 0.6) * (rnd() < 0.5 ? -1 : 1); // úhlová rychlost
        s[i] = (5 + rnd() * 12) * S;
        d[i] = (3 + rnd() * 12) * S; // stoupání
        e[i] = 0.8 + rnd() * 2; // blikání
        k[i] = rnd() < 0.5 ? 0 : 1;
        break;
      }
      case 'popel': {
        const dd = rnd();
        d[i] = dd;
        s[i] = (1.6 + dd * 3.6) * S;
        vy[i] = (18 + dd * 38) * S;
        vx[i] = -(5 + rnd() * 15) * S;
        e[i] = 0.4 + rnd() * 1;
        a[i] = 0.25 + 0.4 * dd;
        k[i] = (rnd() * 3) | 0;
        x[i] = rnd() * w;
        y[i] = rozptyl ? rnd() * h : -12 * S;
        break;
      }
    }
  }

  krok(dt: number, t: number, w: number, h: number, S: number, spd: number) {
    const N = this.cilPocet();
    while (this.inic < N) this.spawn(this.inic++, true, w, h, S);
    const { x, y, vx, vy, f, v, d, e, a, s } = this;
    const prirustV = dt / 1.2;
    const horni = Math.max(this.lim, N);
    for (let i = 0; i < horni; i++) {
      v[i] = i < N ? Math.min(1, v[i] + prirustV) : Math.max(0, v[i] - prirustV);
    }
    // zjisti nový horní index živých částic
    let lim = horni;
    while (lim > N && v[lim - 1] <= 0.003) lim--;
    this.lim = lim;
    const mv = dt * spd;
    switch (this.typ) {
      case 'snih':
        for (let i = 0; i < lim; i++) {
          y[i] += vy[i] * mv;
          x[i] += (vx[i] + Math.sin(t * 0.6 + f[i]) * (14 + d[i] * 12) * S) * mv;
          if (y[i] > h + 12 * S) this.spawn(i, false, w, h, S);
          if (x[i] < -10) x[i] = w + 10;
          else if (x[i] > w + 10) x[i] = -10;
        }
        break;
      case 'vanice':
      case 'dest':
      case 'bourka':
        for (let i = 0; i < lim; i++) {
          x[i] += vx[i] * mv;
          y[i] += vy[i] * mv;
          if (y[i] > h + 40 * S || x[i] < -60 * S) this.spawn(i, false, w, h, S);
        }
        if (this.typ === 'bourka') this.bleskZa -= dt;
        break;
      case 'jiskry':
        for (let i = 0; i < lim; i++) {
          y[i] += vy[i] * mv;
          x[i] += (vx[i] + Math.sin(t * 1.5 + f[i]) * 26 * S) * mv;
          a[i] += d[i] * mv;
          if (a[i] >= 1 || y[i] < -20) this.spawn(i, false, w, h, S);
        }
        break;
      case 'mlha':
        for (let i = 0; i < lim; i++) {
          x[i] += vx[i] * mv;
          if (vx[i] > 0 && x[i] > w + s[i]) x[i] = -s[i];
          else if (vx[i] < 0 && x[i] < -s[i]) x[i] = w + s[i];
        }
        break;
      case 'magie':
        for (let i = 0; i < lim; i++) {
          f[i] += vy[i] * mv;
          y[i] -= d[i] * mv;
          x[i] += Math.sin(t * 0.2 + e[i]) * 4 * S * mv;
          if (y[i] < -60 * S) {
            y[i] = h + 60 * S;
            x[i] = rnd() * w;
          }
        }
        break;
      case 'popel':
        for (let i = 0; i < lim; i++) {
          y[i] += vy[i] * mv;
          x[i] += (vx[i] + Math.sin(t * e[i] + f[i]) * (18 + d[i] * 22) * S) * mv;
          if (y[i] > h + 12 * S) this.spawn(i, false, w, h, S);
          if (x[i] < -10) x[i] = w + 10;
          else if (x[i] > w + 10) x[i] = -10;
        }
        break;
    }
  }

  kresli(ctx: CanvasRenderingContext2D, t: number, w: number, h: number, S: number) {
    const P = sprity();
    const { x, y, s, a, f, v, d, e, k, vx, vy } = this;
    const lim = this.lim;
    const L = this.alpha;
    switch (this.typ) {
      case 'snih': {
        for (let i = 0; i < lim; i++) {
          if (v[i] <= 0.01) continue;
          if (d[i] > 0.72) {
            // blízké vločky: rozostřené
            const r = s[i] * 2.7;
            ctx.globalAlpha = L * v[i] * a[i] * 0.75;
            ctx.drawImage(P.mekky, x[i] - r, y[i] - r, r * 2, r * 2);
          } else {
            const r = s[i] * 1.15;
            ctx.globalAlpha = L * v[i] * a[i];
            ctx.drawImage(P.ostry, x[i] - r, y[i] - r, r * 2, r * 2);
          }
        }
        break;
      }
      case 'vanice':
      case 'dest':
      case 'bourka': {
        const c = PRUH[this.typ];
        if (this.typ === 'bourka') {
          ctx.globalAlpha = L * 0.28;
          ctx.fillStyle = 'rgb(6,10,20)';
          ctx.fillRect(0, 0, w, h);
        }
        if (this.typ === 'vanice') {
          ctx.globalAlpha = L * 0.1;
          ctx.fillStyle = 'rgb(236,243,251)';
          ctx.fillRect(0, 0, w, h);
          for (let b = 0; b < 4; b++) {
            const sirka = w * 1.6;
            const px = (((b * 0.43 * w - t * (240 + b * 90)) % (sirka * 1.4)) + sirka * 1.4) % (sirka * 1.4) - sirka * 0.5;
            ctx.globalAlpha = L * (0.2 + b * 0.02);
            ctx.drawImage(P.mlha, px, h * (0.1 + b * 0.2), sirka, h * 0.7);
          }
        }
        ctx.strokeStyle = c.barva;
        ctx.lineCap = 'round';
        for (let b = 0; b < 3; b++) {
          ctx.lineWidth = c.sirka[b] * S;
          ctx.globalAlpha = c.alfa[b] * L;
          ctx.beginPath();
          for (let i = 0; i < lim; i++) {
            if (k[i] !== b || v[i] < 0.4) continue;
            ctx.moveTo(x[i], y[i]);
            ctx.lineTo(x[i] - vx[i] * c.delka, y[i] - vy[i] * c.delka);
          }
          ctx.stroke();
        }
        break;
      }
      case 'jiskry': {
        ctx.globalCompositeOperation = 'lighter';
        // teplá záře u spodního okraje
        const mih = 0.55 + 0.25 * Math.sin(t * 3.1) + 0.12 * Math.sin(t * 7.3 + 1) + 0.08 * Math.sin(t * 13.7 + 2);
        ctx.globalAlpha = L * Math.max(0.2, mih) * 0.55;
        ctx.drawImage(P.spodniZar, 0, h * 0.72, w, h * 0.28);
        for (let i = 0; i < lim; i++) {
          if (v[i] <= 0.01) continue;
          const st = a[i];
          const zivot = 1 - st;
          const mihani = 0.6 + 0.4 * Math.sin(t * e[i] + f[i] * 3);
          const r = s[i] * (0.5 + 0.7 * zivot);
          ctx.globalAlpha = L * v[i] * Math.pow(zivot, 1.1) * mihani;
          ctx.drawImage(st < 0.35 ? P.zhava : P.oranz, x[i] - r, y[i] - r, r * 2, r * 2);
        }
        ctx.globalCompositeOperation = 'source-over';
        break;
      }
      case 'mlha': {
        for (let i = 0; i < lim; i++) {
          if (v[i] <= 0.01) continue;
          const r = s[i];
          ctx.globalAlpha = L * v[i] * a[i] * (0.8 + 0.2 * Math.sin(t * 0.25 + f[i]));
          ctx.drawImage(P.mlha, x[i] - r, y[i] - r * 0.6 + Math.sin(t * 0.12 + f[i]) * 14 * S, r * 2, r * 1.2);
        }
        break;
      }
      case 'magie': {
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < lim; i++) {
          if (v[i] <= 0.01) continue;
          const tw = Math.sin(t * e[i] + f[i] * 2);
          const al = L * v[i] * (0.3 + 0.55 * tw * tw);
          const px = x[i] + Math.cos(f[i]) * vx[i];
          const py = y[i] + Math.sin(f[i]) * vx[i] * 0.6;
          const sp = k[i] === 0 ? P.fialova : P.azurova;
          const r = s[i] * 2;
          ctx.globalAlpha = al;
          ctx.drawImage(sp, px - r, py - r, r * 2, r * 2);
          const r2 = s[i] * 0.45;
          ctx.globalAlpha = al * 0.9;
          ctx.drawImage(P.ostry, px - r2, py - r2, r2 * 2, r2 * 2);
        }
        ctx.globalCompositeOperation = 'source-over';
        break;
      }
      case 'popel': {
        for (let i = 0; i < lim; i++) {
          if (v[i] <= 0.01) continue;
          const r = s[i] * 1.8;
          ctx.globalAlpha = L * v[i] * a[i];
          ctx.drawImage(P.popel[k[i]], x[i] - r, y[i] - r, r * 2, r * 2);
        }
        break;
      }
    }
  }
}

export class Efekty {
  private ctx: CanvasRenderingContext2D;
  private w = 1920;
  private h = 1080;
  private dpr = 1;
  private S = 1;
  private vrstvy: Vrstva[] = [];
  private typ: Atmosfera = 'nic';
  private intenz = 1;
  private raf = 0;
  private posledni = 0;
  private t = 0;
  private bezi = false;

  constructor(
    private canvas: HTMLCanvasElement,
    private onBlesk?: () => void,
  ) {
    this.ctx = canvas.getContext('2d', { alpha: true })!;
    sprity();
    this.zmenVelikost();
  }

  nastav(typ: Atmosfera, intenzita: number) {
    const i = Math.max(0.3, Math.min(1.5, Number.isFinite(intenzita) ? intenzita : 1));
    this.intenz = i;
    if (typ !== this.typ) {
      this.typ = typ;
      for (const v of this.vrstvy) v.cil = 0;
      if (typ !== 'nic') {
        const nova = new Vrstva(typ);
        nova.intenz = i;
        this.vrstvy.push(nova);
        // omez počet souběžných vrstev
        while (this.vrstvy.length > 3) this.vrstvy.shift();
      }
    } else {
      for (const v of this.vrstvy) if (v.cil > 0) v.intenz = i;
    }
  }

  zmenVelikost = () => {
    const { w, h, dpr } = zmerPlatno(this.canvas, 2);
    this.w = w;
    this.h = h;
    this.dpr = dpr;
    this.S = h / 1080;
  };

  start() {
    if (this.bezi) return;
    this.bezi = true;
    window.addEventListener('resize', this.zmenVelikost);
    this.odhlasitDpr = naZmenuDpr(this.zmenVelikost);
    this.posledni = performance.now();
    this.raf = requestAnimationFrame(this.snimek);
  }

  zastavit() {
    this.bezi = false;
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.zmenVelikost);
    this.odhlasitDpr();
  }

  private odhlasitDpr: () => void = () => undefined;

  private snimek = (now: number) => {
    if (!this.bezi) return;
    this.raf = requestAnimationFrame(this.snimek);
    try {
      const dt = Math.min(0.05, Math.max(0.001, (now - this.posledni) / 1000));
      this.posledni = now;
      this.t += dt;
      const { ctx, w, h, S } = this;
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const spd = 0.55 + 0.45 * this.intenz;
      let odstranit = false;
      for (const v of this.vrstvy) {
        if (v.cil > 0) v.alpha = Math.min(1, v.alpha + dt / PRECHOD);
        else {
          v.alpha = Math.max(0, v.alpha - dt / PRECHOD);
          if (v.alpha <= 0) {
            odstranit = true;
            continue;
          }
        }
        v.krok(dt, this.t, w, h, S, spd);
        v.kresli(ctx, this.t, w, h, S);
        if (v.typ === 'bourka' && v.cil > 0 && v.alpha > 0.6 && v.bleskZa <= 0) {
          v.bleskZa = 7 + rnd() * 11;
          try {
            this.onBlesk?.();
          } catch (err) {
            console.warn('Reakce na blesk selhala', err);
            /* efekt nesmí shodit stránku */
          }
        }
      }
      ctx.globalAlpha = 1;
      if (odstranit) this.vrstvy = this.vrstvy.filter((v) => !(v.cil === 0 && v.alpha <= 0));
    } catch (err) { if (!chybaZapsana) { chybaZapsana = true; console.error('Kreslení efektů selhalo', err); } }
  };
}
