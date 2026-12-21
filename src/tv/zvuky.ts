import type { SynthZvuk } from '../types';

/**
 * Syntetizované zvukové efekty (Web Audio) + přehrávání nahraných zvuků přes <audio>.
 * Zapojení: zdroje -> out (per zvuk) -> bus -> kompresor -> master (hlasitostEfektu) -> destinace.
 * "Reverb" je bez konvolveru: několik zpětnovazebních delayů s dolní propustí.
 */

interface K {
  ctx: AudioContext;
  out: GainNode;
  send: GainNode;
  bily: AudioBuffer;
  hnedy: AudioBuffer;
  uzly: AudioNode[];
}

const rnd = Math.random;

function reg<T extends AudioNode>(C: K, n: T): T {
  C.uzly.push(n);
  return n;
}
function spoj(...n: AudioNode[]) {
  for (let i = 0; i < n.length - 1; i++) n[i].connect(n[i + 1]);
}
function sum(C: K, buf: AudioBuffer, t: number, dur: number): AudioBufferSourceNode {
  const s = reg(C, C.ctx.createBufferSource());
  s.buffer = buf;
  s.loop = true;
  s.start(t, rnd() * Math.max(0.1, buf.duration - 0.2));
  s.stop(t + dur);
  return s;
}
function osc(C: K, typ: OscillatorType, f: number, t: number, dur: number): OscillatorNode {
  const o = reg(C, C.ctx.createOscillator());
  o.type = typ;
  o.frequency.setValueAtTime(f, t);
  o.start(t);
  o.stop(t + dur);
  return o;
}
function filtr(C: K, typ: BiquadFilterType, f: number, q = 0.7): BiquadFilterNode {
  const b = reg(C, C.ctx.createBiquadFilter());
  b.type = typ;
  b.frequency.value = f;
  b.Q.value = q;
  return b;
}
/** Obálka: rychlý nástup (a), pak exponenciální doznění (d). */
function obalka(C: K, t: number, a: number, peak: number, d: number): GainNode {
  const g = reg(C, C.ctx.createGain());
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(Math.max(0.0002, peak), t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  return g;
}
function posli(C: K, n: AudioNode, uroven: number) {
  const g = reg(C, C.ctx.createGain());
  g.gain.value = uroven;
  n.connect(g);
  g.connect(C.send);
}

/* ------------------------------------------------------------------ zvuky */

function hrom(C: K, t: number): number {
  // prasknutí
  {
    const s = sum(C, C.bily, t, 0.6);
    const hp = filtr(C, 'highpass', 2200);
    const g = obalka(C, t, 0.004, 0.85, 0.28);
    spoj(s, hp, g, C.out);
    posli(C, g, 0.3);
    const s2 = sum(C, C.bily, t + 0.05, 0.8);
    const bp = filtr(C, 'bandpass', 900, 0.7);
    const g2 = obalka(C, t + 0.05, 0.01, 0.5, 0.5);
    spoj(s2, bp, g2, C.out);
  }
  // dunění s kolísáním
  const t0 = t + 0.1;
  const r = sum(C, C.hnedy, t0, 5.2);
  const lp = filtr(C, 'lowpass', 420, 0.8);
  lp.frequency.setValueAtTime(420, t0);
  lp.frequency.exponentialRampToValueAtTime(80, t0 + 4.2);
  const g = reg(C, C.ctx.createGain());
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(1.7, t0 + 0.25);
  let tt = t0 + 0.5;
  while (tt < t0 + 4.2) {
    const p = (tt - t0) / 4.2;
    g.gain.linearRampToValueAtTime(1.7 * (1 - p) * (0.3 + 0.7 * rnd()), tt);
    tt += 0.25 + rnd() * 0.55;
  }
  g.gain.linearRampToValueAtTime(0.0001, t0 + 4.6);
  spoj(r, lp, g, C.out);
  posli(C, g, 0.35);
  // podtón
  const o = osc(C, 'sine', 52, t0, 3.2);
  o.frequency.exponentialRampToValueAtTime(34, t0 + 3);
  const go = obalka(C, t0, 0.15, 0.5, 2.6);
  spoj(o, go, C.out);
  return 4.7;
}

function vybuch(C: K, t: number): number {
  const s = sum(C, C.bily, t, 3);
  const lp = filtr(C, 'lowpass', 2000, 0.9);
  lp.frequency.setValueAtTime(2000, t);
  lp.frequency.exponentialRampToValueAtTime(80, t + 1.9);
  const g = obalka(C, t, 0.006, 1.0, 2.2);
  spoj(s, lp, g, C.out);
  posli(C, g, 0.25);
  const o = osc(C, 'sine', 50, t, 1.4);
  o.frequency.setValueAtTime(110, t);
  o.frequency.exponentialRampToValueAtTime(40, t + 0.5);
  const go = obalka(C, t, 0.004, 1.1, 0.9);
  spoj(o, go, C.out);
  const r = sum(C, C.hnedy, t, 3);
  const lp2 = filtr(C, 'lowpass', 300);
  const g2 = obalka(C, t + 0.05, 0.1, 1.4, 2.4);
  spoj(r, lp2, g2, C.out);
  return 3.2;
}

function mec(C: K, t: number): number {
  const uder = (t0: number, sila: number) => {
    const n = sum(C, C.bily, t0, 0.15);
    const hp = filtr(C, 'highpass', 2800);
    const g = obalka(C, t0, 0.001, 0.55 * sila, 0.09);
    spoj(n, hp, g, C.out);
    const n2 = sum(C, C.bily, t0, 0.6);
    const bp = filtr(C, 'bandpass', 3500, 2.5);
    bp.frequency.setValueAtTime(3500, t0);
    bp.frequency.exponentialRampToValueAtTime(9000, t0 + 0.35);
    const g2 = obalka(C, t0, 0.02, 0.16 * sila, 0.3);
    spoj(n2, bp, g2, C.out);
    const base = 0.96 + rnd() * 0.1;
    [2130, 2840, 3560, 4730, 5290, 6910].forEach((f, i) => {
      const o = osc(C, i % 2 ? 'sine' : 'triangle', f * base * (1 + (rnd() - 0.5) * 0.01), t0, 1.4);
      const go = obalka(C, t0, 0.001, (0.17 * sila) / (1 + i * 0.35), 1.0 / (1 + i * 0.45));
      spoj(o, go, C.out);
      posli(C, go, 0.2);
    });
    const tel = osc(C, 'triangle', 520 * base, t0, 0.2);
    const gt = obalka(C, t0, 0.001, 0.2 * sila, 0.08);
    spoj(tel, gt, C.out);
  };
  uder(t, 1);
  uder(t + 0.26, 0.55);
  return 1.9;
}

function kouzlo(C: K, t: number): number {
  const echo = reg(C, C.ctx.createDelay(1));
  echo.delayTime.value = 0.21;
  const fb = reg(C, C.ctx.createGain());
  fb.gain.value = 0.48;
  const lpf = filtr(C, 'lowpass', 4200);
  const ew = reg(C, C.ctx.createGain());
  ew.gain.value = 0.6;
  spoj(echo, lpf, fb, echo);
  lpf.connect(ew);
  ew.connect(C.out);
  const kroky = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
  kroky.forEach((n, i) => {
    const tt = t + i * 0.085;
    const f = 392 * Math.pow(2, n / 12);
    const o = osc(C, 'sine', f, tt, 0.6);
    const o2 = osc(C, 'triangle', f * 2.005, tt, 0.6);
    const g = obalka(C, tt, 0.006, 0.22, 0.38);
    const g2 = obalka(C, tt, 0.006, 0.07, 0.25);
    spoj(o, g, C.out);
    spoj(o2, g2, C.out);
    g.connect(echo);
    posli(C, g, 0.35);
  });
  const sv = sum(C, C.bily, t, 2);
  const bp = filtr(C, 'bandpass', 800, 3);
  bp.frequency.setValueAtTime(800, t);
  bp.frequency.exponentialRampToValueAtTime(6500, t + 1.5);
  const gs = reg(C, C.ctx.createGain());
  gs.gain.setValueAtTime(0.0001, t);
  gs.gain.linearRampToValueAtTime(0.16, t + 0.7);
  gs.gain.exponentialRampToValueAtTime(0.0001, t + 1.9);
  spoj(sv, bp, gs, C.out);
  posli(C, gs, 0.4);
  // závěrečný třpyt
  [1, 1.26, 1.5, 2].forEach((m, i) => {
    const o = osc(C, 'sine', 784 * m * (1 + (rnd() - 0.5) * 0.006), t + 0.85, 2.2);
    const g = reg(C, C.ctx.createGain());
    g.gain.setValueAtTime(0.0001, t + 0.85);
    g.gain.linearRampToValueAtTime(0.07 / (1 + i * 0.2), t + 1.0);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 2.8);
    spoj(o, g, C.out);
    posli(C, g, 0.5);
  });
  return 3.4;
}

function leceni(C: K, t: number): number {
  [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
    const t0 = t + i * 0.13;
    [[1, 1], [2, 0.3], [3.01, 0.1]].forEach(([m, a], j) => {
      const o = osc(C, 'sine', f * m, t0, 4.2);
      const g = reg(C, C.ctx.createGain());
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.1 * a, t0 + 0.32);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 3.6 / (1 + j * 0.6));
      spoj(o, g, C.out);
      posli(C, g, 0.9);
    });
  });
  return 4.4;
}

function srdce(C: K, t: number): number {
  const tlukot = (t0: number, sila: number) => {
    const o = osc(C, 'sine', 70, t0, 0.35);
    o.frequency.setValueAtTime(72, t0);
    o.frequency.exponentialRampToValueAtTime(38, t0 + 0.14);
    const g = obalka(C, t0, 0.005, 0.95 * sila, 0.2);
    spoj(o, g, C.out);
    const n = sum(C, C.hnedy, t0, 0.3);
    const lp = filtr(C, 'lowpass', 140);
    const gn = obalka(C, t0, 0.004, 1.0 * sila, 0.12);
    spoj(n, lp, gn, C.out);
  };
  for (let i = 0; i < 4; i++) {
    const t0 = t + i * 0.92;
    tlukot(t0, 1);
    tlukot(t0 + 0.24, 0.68);
  }
  return 3.9;
}

function gong(C: K, t: number): number {
  const base = 78;
  const pomery = [1, 1.47, 2.09, 2.56, 3.37, 4.11, 5.42, 6.9];
  pomery.forEach((r, i) => {
    const f = base * r;
    const dec = 5.2 / (1 + i * 0.28);
    const pk = 0.3 / Math.pow(i + 1, 0.65);
    const nastup = i < 2 ? 0.04 : 0.25 + i * 0.03;
    [0, 0.9].forEach((det) => {
      const o = osc(C, 'sine', f + det * (i + 1) * 0.5, t, dec + 1);
      const g = reg(C, C.ctx.createGain());
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(pk * 0.7, t + nastup);
      g.gain.exponentialRampToValueAtTime(0.0001, t + nastup + dec);
      spoj(o, g, C.out);
      posli(C, g, 0.3);
    });
  });
  const n = sum(C, C.bily, t, 0.3);
  const lp = filtr(C, 'lowpass', 1400);
  const gn = obalka(C, t, 0.003, 0.35, 0.18);
  spoj(n, lp, gn, C.out);
  return 5.6;
}

function vitr(C: K, t: number): number {
  const D = 5;
  const env = reg(C, C.ctx.createGain());
  env.gain.setValueAtTime(0.0001, t);
  env.gain.linearRampToValueAtTime(0.55, t + 1.3);
  env.gain.setValueAtTime(0.55, t + D - 1.5);
  env.gain.linearRampToValueAtTime(0.0001, t + D);
  const lfo2 = osc(C, 'sine', 0.6, t, D);
  const lfo2g = reg(C, C.ctx.createGain());
  lfo2g.gain.value = 0.15;
  spoj(lfo2, lfo2g);
  lfo2g.connect(env.gain);
  env.connect(C.out);
  posli(C, env, 0.25);
  // jasný šum
  const n = sum(C, C.bily, t, D);
  const bp = filtr(C, 'bandpass', 650, 1.4);
  const lfo = osc(C, 'sine', 0.35, t, D);
  const lg = reg(C, C.ctx.createGain());
  lg.gain.value = 320;
  spoj(lfo, lg);
  lg.connect(bp.frequency);
  spoj(n, bp, env);
  // hluboký proud
  const n2 = sum(C, C.hnedy, t, D);
  const lp = filtr(C, 'lowpass', 420);
  const lfo3 = osc(C, 'sine', 0.22, t, D);
  const lg3 = reg(C, C.ctx.createGain());
  lg3.gain.value = 160;
  spoj(lfo3, lg3);
  lg3.connect(lp.frequency);
  const g2 = reg(C, C.ctx.createGain());
  g2.gain.value = 1.2;
  spoj(n2, lp, g2, env);
  return D;
}

function buben(C: K, t: number): number {
  const tom = (t0: number, f: number, sila: number) => {
    const o = osc(C, 'sine', f, t0, 0.8);
    o.frequency.setValueAtTime(f * 1.7, t0);
    o.frequency.exponentialRampToValueAtTime(f, t0 + 0.07);
    const g = obalka(C, t0, 0.003, 0.95 * sila, 0.55);
    spoj(o, g, C.out);
    posli(C, g, 0.3);
    const o2 = osc(C, 'triangle', f * 2.2, t0, 0.3);
    const g2 = obalka(C, t0, 0.002, 0.22 * sila, 0.18);
    spoj(o2, g2, C.out);
    const n = sum(C, C.bily, t0, 0.08);
    const lp = filtr(C, 'lowpass', 900);
    const gn = obalka(C, t0, 0.001, 0.35 * sila, 0.04);
    spoj(n, lp, gn, C.out);
  };
  const vzor: Array<[number, number, number]> = [
    [0, 88, 1],
    [0.5, 88, 0.9],
    [1.0, 74, 1],
    [1.27, 98, 0.75],
    [1.75, 80, 1],
    [2.3, 64, 1],
  ];
  for (const [dt, f, s] of vzor) tom(t + dt, f * (0.98 + rnd() * 0.04), s);
  return 3.3;
}

function zvon(C: K, t: number): number {
  const pomery = [0.5, 1, 1.183, 1.506, 2, 2.514, 2.662, 3.011, 4.166];
  const amp = [0.55, 1, 0.7, 0.55, 0.6, 0.35, 0.3, 0.25, 0.2];
  const uder = (t0: number, sila: number) => {
    const base = 196;
    pomery.forEach((r, i) => {
      const f = base * r;
      const dec = 3.2 / Math.pow(Math.max(r, 0.8), 0.45);
      [0, 0.45].forEach((det) => {
        const o = osc(C, 'sine', f + det, t0, dec + 0.5);
        const g = obalka(C, t0, 0.003, 0.12 * amp[i] * sila, dec);
        spoj(o, g, C.out);
        posli(C, g, 0.35);
      });
    });
    const n = sum(C, C.bily, t0, 0.06);
    const bp = filtr(C, 'bandpass', 2500, 1.2);
    const gn = obalka(C, t0, 0.001, 0.25 * sila, 0.04);
    spoj(n, bp, gn, C.out);
  };
  uder(t, 1);
  uder(t + 1.7, 0.8);
  return 4.9;
}

/** Hod kostkou: chrastění (série šumových cvaknutí, řídnoucí) a závěrečný úder o stůl. k…=0 běžný, 1 = přirozená 20 (zvonivý závěr), -1 = přirozená 1 (temný). */
function kostky(C: K, t: number, krit = 0): number {
  const trvani = 1.05;
  let tt = t;
  let krok = 0.045;
  while (tt < t + trvani) {
    const p = (tt - t) / trvani;
    const sila = 0.35 + rnd() * 0.45;
    const n = sum(C, C.bily, tt, 0.05);
    const bp = filtr(C, 'bandpass', 2400 + rnd() * 2600, 1.6);
    const g = obalka(C, tt, 0.001, sila * (1 - p * 0.55), 0.035);
    spoj(n, bp, g, C.out);
    // dřevěný "klep"
    if (rnd() < 0.5) {
      const o = osc(C, 'triangle', 380 + rnd() * 260, tt, 0.06);
      const go = obalka(C, tt, 0.001, 0.12 * (1 - p), 0.04);
      spoj(o, go, C.out);
    }
    krok *= 1.07;
    tt += krok * (0.6 + rnd() * 0.8);
  }
  // dopad
  const td = t + trvani + 0.02;
  const o = osc(C, 'sine', 120, td, 0.5);
  o.frequency.setValueAtTime(120, td);
  o.frequency.exponentialRampToValueAtTime(48, td + 0.18);
  const go = obalka(C, td, 0.002, 0.9, 0.32);
  spoj(o, go, C.out);
  const n = sum(C, C.hnedy, td, 0.4);
  const lp = filtr(C, 'lowpass', 700);
  const gn = obalka(C, td, 0.002, 0.8, 0.22);
  spoj(n, lp, gn, C.out);
  posli(C, gn, 0.2);
  if (krit > 0) {
    [880, 1318.5, 1760, 2637].forEach((f, i) => {
      const t0 = td + 0.12 + i * 0.07;
      const oc = osc(C, 'sine', f, t0, 1.8);
      const gc = obalka(C, t0, 0.005, 0.11, 1.4);
      spoj(oc, gc, C.out);
      posli(C, gc, 0.8);
    });
    return trvani + 2.1;
  }
  if (krit < 0) {
    const o2 = osc(C, 'sawtooth', 110, td + 0.1, 1.2);
    o2.frequency.exponentialRampToValueAtTime(55, td + 1.0);
    const lp2 = filtr(C, 'lowpass', 400);
    const g2 = obalka(C, td + 0.1, 0.02, 0.22, 0.9);
    spoj(o2, lp2, g2, C.out);
    posli(C, g2, 0.4);
    return trvani + 1.5;
  }
  return trvani + 0.9;
}


/** Losování: bubnový roll, který se zrychluje a sílí po `trvani` sekund, závěrečný úder a zvonivý akord. */
function losovani(C: K, t: number, trvani: number): number {
  let tt = t;
  while (tt < t + trvani) {
    const p = (tt - t) / trvani;
    const sila = 0.18 + 0.55 * p + rnd() * 0.12;
    const n = sum(C, C.bily, tt, 0.06);
    const bp = filtr(C, 'bandpass', 1700 + rnd() * 500, 0.9);
    const g = obalka(C, tt, 0.001, sila, 0.05);
    spoj(n, bp, g, C.out);
    const o = osc(C, 'sine', 150 + rnd() * 12, tt, 0.14);
    const go = obalka(C, tt, 0.002, 0.28 * sila, 0.09);
    spoj(o, go, C.out);
    tt += 0.14 - 0.1 * p * p;
  }
  // závěrečný úder
  const t1 = t + trvani;
  const o = osc(C, 'sine', 120, t1, 0.9);
  o.frequency.exponentialRampToValueAtTime(52, t1 + 0.35);
  const go = obalka(C, t1, 0.003, 1, 0.6);
  spoj(o, go, C.out);
  posli(C, go, 0.3);
  const n = sum(C, C.bily, t1, 0.12);
  const lp = filtr(C, 'lowpass', 2200);
  const gn = obalka(C, t1, 0.001, 0.7, 0.1);
  spoj(n, lp, gn, C.out);
  // zvonivý akord (dur) po zastavení kola
  [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
    const t2 = t1 + 0.12 + i * 0.07;
    const oc = osc(C, 'triangle', f, t2, 2.6);
    const gc = obalka(C, t2, 0.01, 0.2, 2.1);
    spoj(oc, gc, C.out);
    posli(C, gc, 0.45);
    const oh = osc(C, 'sine', f * 2.005, t2, 1.4);
    const gh = obalka(C, t2, 0.005, 0.06, 1.1);
    spoj(oh, gh, C.out);
  });
  return trvani + 3.2;
}

const SYNTH: Record<SynthZvuk, (C: K, t: number) => number> = { hrom, vybuch, mec, kouzlo, leceni, srdce, gong, vitr, buben, zvon };

/* ------------------------------------------------------------------ motor */

export class Zvuky {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private bus!: GainNode;
  private send!: GainNode;
  private bily!: AudioBuffer;
  private hnedy!: AudioBuffer;
  private hlasitost = 0.8;
  private aktivni = 0;
  private audia = new Set<HTMLAudioElement>();
  /** Volá se při změně "hraje nějaký efekt" (pro ztlumení hudby). */
  onAktivita: ((hraje: boolean) => void) | null = null;

  get pripraveno() {
    return !!this.ctx && this.ctx.state === 'running';
  }

  async start() {
    if (!this.ctx) {
      const AC: typeof AudioContext = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC();
      this.sestav(this.ctx);
    }
    if (this.ctx.state === 'suspended') await this.ctx.resume();
  }

  private sestav(ctx: AudioContext) {
    const sr = ctx.sampleRate;
    const delka = Math.floor(sr * 6);
    this.bily = ctx.createBuffer(1, delka, sr);
    this.hnedy = ctx.createBuffer(1, delka, sr);
    const b = this.bily.getChannelData(0);
    const h = this.hnedy.getChannelData(0);
    let last = 0;
    let max = 0;
    for (let i = 0; i < delka; i++) {
      const w = Math.random() * 2 - 1;
      b[i] = w;
      last = (last + 0.02 * w) / 1.02;
      h[i] = last;
      if (Math.abs(last) > max) max = Math.abs(last);
    }
    const norm = max > 0 ? 0.95 / max : 1;
    for (let i = 0; i < delka; i++) h[i] *= norm;

    this.master = ctx.createGain();
    this.master.gain.value = this.hlasitost;
    const komp = ctx.createDynamicsCompressor();
    komp.threshold.value = -14;
    komp.knee.value = 12;
    komp.ratio.value = 6;
    komp.attack.value = 0.004;
    komp.release.value = 0.25;
    this.bus = ctx.createGain();
    this.bus.gain.value = 0.8;
    this.bus.connect(komp);
    komp.connect(this.master);
    this.master.connect(ctx.destination);

    // sdílený "reverb" ze zpětnovazebních delayů
    this.send = ctx.createGain();
    const wet = ctx.createGain();
    wet.gain.value = 0.55;
    const cfg: Array<[number, number, number]> = [
      [0.067, 0.52, 3200],
      [0.109, 0.47, 2600],
      [0.163, 0.42, 2000],
      [0.231, 0.38, 1500],
    ];
    for (const [dt, fb, lp] of cfg) {
      const d = ctx.createDelay(1);
      d.delayTime.value = dt;
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = lp;
      const g = ctx.createGain();
      g.gain.value = fb;
      this.send.connect(d);
      d.connect(f);
      f.connect(g);
      g.connect(d);
      f.connect(wet);
    }
    wet.connect(this.bus);
  }

  /** hlasitostEfektu 0–100 */
  nastavHlasitost(v: number) {
    const h = Math.max(0, Math.min(1, (Number.isFinite(v) ? v : 80) / 100));
    this.hlasitost = h;
    if (this.ctx) this.master.gain.setTargetAtTime(h, this.ctx.currentTime, 0.03);
    for (const a of this.audia) a.volume = h;
  }

  private zacatek() {
    this.aktivni++;
    if (this.aktivni === 1) this.onAktivita?.(true);
  }
  private konec() {
    this.aktivni = Math.max(0, this.aktivni - 1);
    if (this.aktivni === 0) this.onAktivita?.(false);
  }

  prehratSynth(typ: SynthZvuk) {
    const fn = SYNTH[typ];
    if (fn) this.spustitSynth((C, t) => fn(C, t));
  }

  /** Bubnový roll losování (trvani v sekundách) a po něm úder se zvonivým akordem. */
  prehratLosovani(trvani = 4) {
    this.spustitSynth((C, t) => losovani(C, t, trvani));
  }

  /** Chrastění kostky + úder. krit: 1 = přirozená 20, -1 = přirozená 1. */
  prehratKostky(krit = 0) {
    this.spustitSynth((C, t) => kostky(C, t, krit));
  }

  private spustitSynth(fn: (C: K, t: number) => number) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const out = ctx.createGain();
    out.gain.value = 1;
    out.connect(this.bus);
    const C: K = { ctx, out, send: this.send, bily: this.bily, hnedy: this.hnedy, uzly: [] };
    let dur = 3;
    try {
      dur = fn(C, ctx.currentTime + 0.02);
    } catch (e) {
      console.warn('Syntéza zvuku selhala', e);
    }
    this.zacatek();
    setTimeout(() => {
      this.konec();
    }, dur * 1000);
    // po doznění odpoj uzly, ať se neudrží ve smyčkách zpětné vazby
    setTimeout(
      () => {
        for (const n of C.uzly) {
          try {
            n.disconnect();
          } catch {
            /* už odpojeno */
          }
        }
        try {
          out.disconnect();
        } catch {
          /* už odpojeno */
        }
      },
      dur * 1000 + 800,
    );
  }

  prehratUrl(url: string) {
    try {
      const a = new Audio(url);
      a.preload = 'auto';
      a.volume = this.hlasitost;
      this.audia.add(a);
      this.zacatek();
      let hotovo = false;
      const konec = () => {
        if (hotovo) return;
        hotovo = true;
        clearTimeout(pojistka);
        this.audia.delete(a);
        this.konec();
      };
      const pojistka = setTimeout(() => {
        try {
          a.pause();
        } catch {
          /* zastavení zvuku po limitu je jen pojistka */
        }
        konec();
      }, 180000);
      a.addEventListener('ended', konec);
      a.addEventListener('error', konec);
      a.play().catch(konec);
    } catch (e) {
      console.warn('Přehrání zvuku selhalo', e);
    }
  }
}
