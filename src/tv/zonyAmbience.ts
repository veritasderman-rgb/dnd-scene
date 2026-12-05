import type { VrstvaAmbience, ZonaZvuku } from '../types';
import { AmbiencePrehravac } from './ambience';

const PRECHOD_MS = 1500;
const KROK_MS = 60;

interface Polozka {
  zdroj: string;
  /** cílová hlasitost (0–100); 0 = doznívá a pak se odebere */
  cil: number;
  ted: number;
}

/**
 * Ambience zvukových zón na mapě: samostatná sada vrstev (nezávislá na stav.ambience), každá aktivní zóna
 * přidá svůj zdroj, při vstupu se hlasitost plynule zvedne, při odchodu zeslábne (~1,5 s) a vrstva se odebere.
 */
export class ZonyAmbience {
  private pr: AmbiencePrehravac;
  private polozky = new Map<string, Polozka>();
  private casovac: ReturnType<typeof setInterval> | null = null;
  private zruseno = false;

  constructor(host: HTMLElement) {
    this.pr = new AmbiencePrehravac(host);
  }

  /** Nastaví aktuální aktivní zóny (volá se při změně jejich množiny). */
  nastav(zony: ZonaZvuku[]) {
    if (this.zruseno) return;
    const chtene = new Map<string, number>();
    for (const z of zony) {
      if (!z.zdroj?.trim()) continue;
      const h = Math.max(0, Math.min(100, Number.isFinite(z.hlasitost) ? z.hlasitost : 60));
      chtene.set(z.zdroj, Math.max(h, chtene.get(z.zdroj) ?? 0));
    }
    for (const [zdroj, h] of chtene) {
      const p = this.polozky.get(zdroj);
      if (p) p.cil = h;
      else this.polozky.set(zdroj, { zdroj, cil: h, ted: 0 });
    }
    for (const [zdroj, p] of this.polozky) if (!chtene.has(zdroj)) p.cil = 0;
    this.pouzit();
    this.spustitRampu();
  }

  private pouzit() {
    // aktivní vrstvy první, doznívající až za nimi (přehrávač drží nejvýš 3 vrstvy)
    const seznam = [...this.polozky.values()].sort((a, b) => Number(b.cil > 0) - Number(a.cil > 0));
    const vrstvy: VrstvaAmbience[] = seznam.map((p) => ({ zdroj: p.zdroj, nazev: 'zóna', hlasitost: p.ted, zapnuta: true }));
    this.pr.nastav(vrstvy);
  }

  private spustitRampu() {
    if (this.casovac) return;
    this.casovac = setInterval(() => {
      const krok = (100 * KROK_MS) / PRECHOD_MS;
      let zmena = false;
      for (const [zdroj, p] of this.polozky) {
        if (p.ted < p.cil) p.ted = Math.min(p.cil, p.ted + krok), (zmena = true);
        else if (p.ted > p.cil) p.ted = Math.max(p.cil, p.ted - krok), (zmena = true);
        if (p.cil === 0 && p.ted === 0) this.polozky.delete(zdroj);
      }
      this.pouzit();
      if (!zmena && this.casovac) {
        clearInterval(this.casovac);
        this.casovac = null;
      }
    }, KROK_MS);
  }

  /** Při efektech (hrom, kostky…) se ambience krátce ztlumí – stejně jako u stav.ambience. */
  ztlumit(zapnout: boolean) {
    this.pr.ztlumit(zapnout);
  }

  zrusit() {
    this.zruseno = true;
    if (this.casovac) clearInterval(this.casovac);
    this.casovac = null;
    this.polozky.clear();
    this.pr.zrusit();
  }
}
