import type { Mlha, MlhaTah } from '../types';

/**
 * Maska mlhy ve vlastním (offscreen) plátně. Plátno má okraj kolem mapy, aby rozmazání hran
 * v režimu TV nezpůsobilo průsvitný lem na okraji mapy. Tahy se aplikují postupně: když nové pole
 * tahů začíná stejnými objekty jako minule, kreslí se jen nové tahy.
 */
export class MaskaMlhy {
  /** maska v barvě mlhy (průhledné = odkryto) */
  private platno: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  /** rozmazaná kopie (jen TV) */
  private rozmazane: HTMLCanvasElement | null = null;
  private tahy: MlhaTah[] = [];
  private klicRozmeru = '';
  private klicRozmazani = '';
  private spinaveRozmazani = true;
  /** pixely masky na pixel mapy */
  meritko = 1;
  /** okraj v pixelech masky */
  okraj = 0;

  constructor(
    private barva: string,
    private maxRozmer: number,
  ) {}

  /** Připraví masku pro danou mlhu. Vrátí plátno k vykreslení (případně rozmazané). */
  pripravit(mlha: Mlha, sirka: number, vyska: number, rozmazat: number): HTMLCanvasElement | null {
    if (typeof document === 'undefined' || sirka <= 0 || vyska <= 0) return null;
    const meritko = Math.min(1, this.maxRozmer / Math.max(sirka, vyska));
    const okraj = Math.ceil(Math.max(8, rozmazat * meritko * 3));
    const klic = `${sirka}x${vyska}@${meritko}+${okraj}`;
    if (klic !== this.klicRozmeru || !this.platno || !this.ctx) {
      this.klicRozmeru = klic;
      this.meritko = meritko;
      this.okraj = okraj;
      const c = this.platno ?? document.createElement('canvas');
      c.width = Math.ceil(sirka * meritko) + okraj * 2;
      c.height = Math.ceil(vyska * meritko) + okraj * 2;
      this.platno = c;
      this.ctx = c.getContext('2d');
      this.tahy = [];
      this.preplnit();
    }
    const ctx = this.ctx;
    if (!ctx) return null;

    const nove = mlha.tahy;
    let shoda = this.tahy.length <= nove.length;
    if (shoda) {
      for (let i = 0; i < this.tahy.length; i++) {
        if (this.tahy[i] !== nove[i]) {
          shoda = false;
          break;
        }
      }
    }
    if (!shoda) {
      this.preplnit();
      this.tahy = [];
    }
    if (this.tahy.length !== nove.length || !shoda) {
      for (let i = this.tahy.length; i < nove.length; i++) this.aplikovat(ctx, nove[i]);
      this.tahy = nove.slice();
      this.spinaveRozmazani = true;
    }

    if (rozmazat <= 0) return this.platno;
    const r = rozmazat * meritko;
    const klicR = `${klic}|${r.toFixed(2)}`;
    if (klicR !== this.klicRozmazani) this.spinaveRozmazani = true;
    if (this.spinaveRozmazani) {
      this.klicRozmazani = klicR;
      this.spinaveRozmazani = false;
      const p = this.platno!;
      const c = this.rozmazane ?? document.createElement('canvas');
      if (c.width !== p.width || c.height !== p.height) {
        c.width = p.width;
        c.height = p.height;
      }
      const g = c.getContext('2d');
      if (g) {
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.globalCompositeOperation = 'source-over';
        g.clearRect(0, 0, c.width, c.height);
        g.filter = `blur(${r.toFixed(1)}px)`; // prohlížeče bez podpory filtru ho prostě ignorují
        g.drawImage(p, 0, 0);
        g.filter = 'none';
      }
      this.rozmazane = c;
    }
    return this.rozmazane;
  }

  private preplnit() {
    const ctx = this.ctx;
    const c = this.platno;
    if (!ctx || !c) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = this.barva;
    ctx.fillRect(0, 0, c.width, c.height);
  }

  private aplikovat(ctx: CanvasRenderingContext2D, t: MlhaTah) {
    const b = t.body;
    if (!b || b.length < 2) return;
    const s = this.meritko;
    ctx.setTransform(s, 0, 0, s, this.okraj, this.okraj);
    ctx.globalCompositeOperation = t.typ === 'odkryt' ? 'destination-out' : 'source-over';
    ctx.fillStyle = this.barva;
    ctx.strokeStyle = this.barva;
    if (t.tvar === 'obdelnik') {
      if (b.length < 4) return;
      const x = Math.min(b[0], b[2]);
      const y = Math.min(b[1], b[3]);
      ctx.fillRect(x, y, Math.abs(b[2] - b[0]), Math.abs(b[3] - b[1]));
    } else if (t.tvar === 'stetec') {
      const r = Math.max(1, t.polomer ?? 30);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = r * 2;
      if (b.length < 4) {
        ctx.beginPath();
        ctx.arc(b[0], b[1], r, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(b[0], b[1]);
        for (let i = 2; i + 1 < b.length; i += 2) ctx.lineTo(b[i], b[i + 1]);
        ctx.stroke();
      }
    } else if (t.tvar === 'mnohouhelnik') {
      if (b.length < 6) return;
      ctx.beginPath();
      ctx.moveTo(b[0], b[1]);
      for (let i = 2; i + 1 < b.length; i += 2) ctx.lineTo(b[i], b[i + 1]);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }
}
