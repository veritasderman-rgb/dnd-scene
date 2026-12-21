import { naZmenuDpr, spriteGlow, zmerPlatno } from './platno';

/** Jednorázové jiskřičky: kouzlo (sbíhající se) a léčení (stoupající světélka). Běží jen když je co kreslit. */

/** Chyba v kreslicí smyčce se zapíše jen jednou, ne v každém snímku. */
let chybaZapsana = false;

const MAX = 140;
const TAU = Math.PI * 2;
const rnd = Math.random;

export class Zablesky {
  private ctx: CanvasRenderingContext2D;
  private w = 1920;
  private h = 1080;
  private dpr = 1;
  private S = 1;
  private raf = 0;
  private posledni = 0;
  private pocet = 0;
  private spritFial: HTMLCanvasElement;
  private spritAzur: HTMLCanvasElement;
  private spritZel: HTMLCanvasElement;
  private spritZlat: HTMLCanvasElement;
  private spritBila: HTMLCanvasElement;
  // pole částic
  private t = new Float32Array(MAX); // věk (záporný = zpoždění)
  private dur = new Float32Array(MAX);
  private x0 = new Float32Array(MAX);
  private y0 = new Float32Array(MAX);
  private r0 = new Float32Array(MAX);
  private th0 = new Float32Array(MAX);
  private spin = new Float32Array(MAX);
  private vy = new Float32Array(MAX);
  private sw = new Float32Array(MAX);
  private sz = new Float32Array(MAX);
  private rezim = new Uint8Array(MAX); // 0 sbíhá, 1 stoupá
  private barva = new Uint8Array(MAX);

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
    this.spritFial = spriteGlow(48, [[0, 'rgba(246,230,255,1)'], [0.2, 'rgba(180,125,255,0.85)'], [0.6, 'rgba(120,70,230,0.2)'], [1, 'rgba(90,40,200,0)']]);
    this.spritAzur = spriteGlow(48, [[0, 'rgba(232,255,255,1)'], [0.2, 'rgba(115,232,255,0.85)'], [0.6, 'rgba(50,160,230,0.2)'], [1, 'rgba(30,110,200,0)']]);
    this.spritZel = spriteGlow(48, [[0, 'rgba(240,255,235,1)'], [0.2, 'rgba(150,255,160,0.85)'], [0.6, 'rgba(70,200,110,0.2)'], [1, 'rgba(40,160,80,0)']]);
    this.spritZlat = spriteGlow(48, [[0, 'rgba(255,250,220,1)'], [0.2, 'rgba(255,225,130,0.85)'], [0.6, 'rgba(235,170,60,0.2)'], [1, 'rgba(210,130,30,0)']]);
    this.spritBila = spriteGlow(24, [[0, 'rgba(255,255,255,1)'], [0.5, 'rgba(255,255,255,0.7)'], [1, 'rgba(255,255,255,0)']]);
    this.zmenVelikost();
    window.addEventListener('resize', this.zmenVelikost);
    this.odhlasitDpr = naZmenuDpr(this.zmenVelikost);
  }

  private odhlasitDpr: () => void;

  zrusit() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    window.removeEventListener('resize', this.zmenVelikost);
    this.odhlasitDpr();
  }

  private zmenVelikost = () => {
    const { w, h, dpr } = zmerPlatno(this.canvas, 2);
    this.w = w;
    this.h = h;
    this.dpr = dpr;
    this.S = h / 1080;
  };

  private volne(): number {
    // najdi mrtvou částici
    for (let i = 0; i < MAX; i++) if (this.t[i] >= this.dur[i]) return i;
    return -1;
  }

  kouzlo() {
    const { w, h, S } = this;
    const R = Math.hypot(w, h) * 0.5;
    for (let n = 0; n < 80; n++) {
      const i = this.volne();
      if (i < 0) break;
      this.rezim[i] = 0;
      this.barva[i] = n % 2;
      this.t[i] = -rnd() * 0.7;
      this.dur[i] = 0.9 + rnd() * 0.6;
      this.r0[i] = R * (0.45 + rnd() * 0.55);
      this.th0[i] = rnd() * TAU;
      this.spin[i] = (rnd() < 0.5 ? -1 : 1) * (1.2 + rnd() * 2);
      this.sz[i] = (5 + rnd() * 11) * S;
    }
    this.start();
  }

  leceni() {
    const { w, h, S } = this;
    for (let n = 0; n < 90; n++) {
      const i = this.volne();
      if (i < 0) break;
      this.rezim[i] = 1;
      this.barva[i] = n % 3 === 0 ? 3 : 2;
      this.t[i] = -rnd() * 1.4;
      this.dur[i] = 2.2 + rnd() * 1.6;
      this.x0[i] = w * (0.12 + rnd() * 0.76);
      this.y0[i] = h * (0.78 + rnd() * 0.3);
      this.vy[i] = (70 + rnd() * 150) * S;
      this.sw[i] = rnd() * TAU;
      this.sz[i] = (4 + rnd() * 10) * S;
    }
    this.start();
  }

  private start() {
    if (this.raf) return;
    this.posledni = performance.now();
    this.raf = requestAnimationFrame(this.snimek);
  }

  private snimek = (now: number) => {
    this.raf = 0;
    try {
      const dt = Math.min(0.05, Math.max(0.001, (now - this.posledni) / 1000));
      this.posledni = now;
      const { ctx, w, h } = this;
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'lighter';
      const cx = w / 2;
      const cy = h / 2;
      let zive = 0;
      for (let i = 0; i < MAX; i++) {
        if (this.t[i] >= this.dur[i]) continue;
        this.t[i] += dt;
        if (this.t[i] >= this.dur[i]) continue;
        zive++;
        if (this.t[i] < 0) continue;
        const p = this.t[i] / this.dur[i];
        let x: number;
        let y: number;
        let al: number;
        if (this.rezim[i] === 0) {
          const e = p * p * (3 - 2 * p);
          const r = this.r0[i] * (1 - e);
          const th = this.th0[i] + this.spin[i] * e;
          x = cx + Math.cos(th) * r;
          y = cy + Math.sin(th) * r * 0.62;
          al = Math.min(1, p * 4) * (1 - Math.pow(p, 6));
        } else {
          y = this.y0[i] - this.vy[i] * this.t[i];
          x = this.x0[i] + Math.sin(this.t[i] * 1.6 + this.sw[i]) * 22 * this.S;
          al = Math.sin(p * Math.PI);
        }
        const sp = this.barva[i] === 0 ? this.spritFial : this.barva[i] === 1 ? this.spritAzur : this.barva[i] === 2 ? this.spritZel : this.spritZlat;
        const r = this.sz[i] * 2.2;
        ctx.globalAlpha = Math.max(0, al) * 0.9;
        ctx.drawImage(sp, x - r, y - r, r * 2, r * 2);
        const r2 = this.sz[i] * 0.5;
        ctx.globalAlpha = Math.max(0, al);
        ctx.drawImage(this.spritBila, x - r2, y - r2, r2 * 2, r2 * 2);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      this.pocet = zive;
      if (zive > 0) this.raf = requestAnimationFrame(this.snimek);
      else ctx.clearRect(0, 0, w, h);
    } catch (err) { if (!chybaZapsana) { chybaZapsana = true; console.error('Kreslení záblesků selhalo', err); } }
  };
}
