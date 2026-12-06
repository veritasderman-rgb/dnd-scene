/**
 * Společný vykreslovač mapy pro editor (pohled PJ) i televizi.
 * Pořadí: podklad → mřížka → (PJ: mlha → žetony) / (TV: žetony → mlha).
 */
import type { DoplnkyMapy, Dynamika, EfektNaMape, Mlha, Mrizka, Podklad, Stena, Token } from '../types';
import { meritkoZetonu } from '../types';
import { tmaPodleHodiny } from '../harptos';
import { VrstvaTmy, efektAnimuje, kreslitEfekty, kreslitZony, zdrojeSvetla } from './efekty';
import type { Kamera } from './kamera';
import { viditelnyObdelnik } from './kamera';
import { MaskaMlhy } from './mlha';
import { obrazek, priNacteni } from './obrazky';
import { efektivniStavy } from './stavy';
import { kreslitSablony, kreslitTrasu } from './kresleniDoplnku';
import { barvaHp, inicialy, jeTvarPuvodni } from './tokeny';
import { PRIBLIZENI_YT } from './videoPozadi';
import { MaskaVyhledu, jeZetonVidet } from './vyhled';
import type { Vyhled } from './vyhled';
import { kreslitPrekryvBoje, type PrekryvBoje } from '../boj/kresleniBoje';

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
  /** zdi, dveře, okna (dynamická mlha) */
  steny?: Stena[];
  dynamika?: Dynamika;
  /** žetony v cílových pozicích pro výpočet výhledu (TV animuje pohyb – výhled se počítá jen jednou) */
  tokenyVyhledu?: Token[];
  /** id žetonu, který je v iniciativě na tahu */
  naTahu?: string | null;
  /** čas v ms (pulzování zvýraznění tahu) */
  cas?: number;
  /** PJ: kreslit zdi; body = i koncové body (nástroj zdí) */
  kreslitSteny?: boolean;
  bodySten?: boolean;
  vybranaStena?: string | null;
  najetaStena?: string | null;
  /** PJ: barva hráče podle Token.hrac (id hráče jako text) – kreslí se jako malá tečka u žetonu; TV to ignoruje */
  barvyHracu?: ReadonlyMap<string, string>;
  /** šablony dosahu a trasa (Mapa.doplnky); v režimu 'tv' se kreslí jen veřejné */
  doplnky?: DoplnkyMapy | null;
  /** TV: neprůhlednost šablon podle id (prolínání při objevení / zmizení) */
  pruhlednostSablon?: ReadonlyMap<string, number>;
  /** TV: 0–1, kolik z posledního úseku trasy je nakresleno (animace nové zastávky) */
  postupTrasy?: number;
  /** PJ: vybraná šablona, vybraná / najetá zastávka trasy */
  vybranaSablona?: string | null;
  vybranyBodTrasy?: number | null;
  najetyBodTrasy?: number | null;
  /** PJ: žetony zasažené šablonou (červené pulzování) */
  zasazene?: ReadonlySet<string>;
  /** herní hodina (Stav.cas.hodina); když má mapa zapnuté doplnky.svetloDne, stmívá se podle ní a světla žetonů svítí */
  hodina?: number | null;
  /** PJ: síla tmy v pohledu PJ (0–1, výchozí 0,6 – ať je mapa pořád čitelná) */
  silaTmy?: number;
  /** PJ: kreslit zvukové zóny (doplnky.zony) */
  kreslitZony?: boolean;
  vybranaZona?: string | null;
  /** PJ: zóny, ve kterých právě stojí hráč (zvýrazní se) */
  aktivniZony?: ReadonlySet<string>;
  vybranyEfekt?: string | null;
  /** bojový režim: dosah pohybu, trasa tahu, výchozí pozice a čára k cíli (kreslí se pod žetony) */
  boj?: PrekryvBoje | null;
  /** vlastní kreslení těsně pod žetony (měření při tažení); transformace = dpr, souřadnice obrazovky */
  podZetony?: (ctx: CanvasRenderingContext2D) => void;
}

/** Geometrie prstenců stavů kolem žetonu (v px obrazovky). */
export function prstenceStavu(r: number, pocet: number) {
  const sirka = Math.max(2, Math.min(6, r * 0.1));
  const mezera = Math.max(1, sirka * 0.35);
  const n = Math.min(3, pocet);
  return { sirka, mezera, n, vnejsi: r + n * (sirka + mezera) };
}

export class VykreslovacMapy {
  private maska: MaskaMlhy;
  private vyhled: MaskaVyhledu;
  private odhlasit: () => void;
  private tma = new VrstvaTmy();
  /** výhled spočítaný při posledním kreslení (null = dynamická mlha vypnutá) */
  posledniVyhled: Vyhled | null = null;

  constructor(
    readonly rezim: RezimVykresleni,
    onObrazek: () => void,
  ) {
    this.maska = rezim === 'tv' ? new MaskaMlhy(BARVA_MLHY_TV, 2048) : new MaskaMlhy(BARVA_MLHY_PJ, 3072);
    this.vyhled = new MaskaVyhledu(rezim === 'tv' ? 1600 : 1024);
    this.odhlasit = priNacteni(onObrazek);
  }

  zrusit() {
    this.odhlasit();
  }

  /** Vykreslí mapu. Vrací true, když obraz obsahuje animaci (efekty, mihotání světel) a má se překreslit v dalším snímku. */
  kreslit(ctx: CanvasRenderingContext2D, v: VstupVykresleni): boolean {
    const { dpr, kamera: k, podklad: p } = v;
    let animuje = false;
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
        ctx.imageSmoothingQuality = k.zoom < 1 || this.rezim === 'tv' ? 'high' : 'medium';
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

    // --- dynamická mlha: výhled hráčů (maska se přepočítá jen při změně)
    const dyn = v.dynamika?.zapnuta ? v.dynamika : null;
    let masku: HTMLCanvasElement | null = null;
    if (dyn) {
      masku = this.vyhled.pripravit(
        { sirka: p.sirka, vyska: p.vyska, mrizka: v.mrizka, tokeny: v.tokenyVyhledu ?? v.tokeny, steny: v.steny ?? [], dynamika: dyn },
        v.mrizka.velikost * (this.rezim === 'tv' ? 0.28 : 0.12),
      );
      this.posledniVyhled = this.vyhled.vyhled;
    } else this.posledniVyhled = null;

    // --- den a noc, efekty
    const tv = this.rezim === 'tv';
    const d = v.doplnky;
    const cas = v.cas ?? performance.now();
    const mihotani = d?.mihotani !== false;
    const efekty = (d?.efekty ?? []).filter((e) => !tv || e.verejny);
    const spodni = efekty.filter((e) => e.vestaveny !== 'mlha');
    const horni = efekty.filter((e) => e.vestaveny === 'mlha');
    if (efekty.some((e) => efektAnimuje(e, mihotani))) animuje = true;
    const silaTmy = d?.svetloDne && v.hodina != null && Number.isFinite(v.hodina) ? tmaPodleHodiny(v.hodina) * 1.2 * (tv ? 1 : Math.max(0, Math.min(1, v.silaTmy ?? 0.6))) : 0;
    const zaklEf = { kamera: k, dpr, mrizka: v.mrizka, cas, mihotani, tma: silaTmy };
    const pruhlEf = (e: EfektNaMape) => (tv || e.verejny ? 1 : 0.5);
    const kreslitEf = (seznam: EfektNaMape[]) => {
      if (seznam.length) kreslitEfekty(ctx, seznam, zaklEf, { pruhlednost: pruhlEf, vybrany: tv ? null : v.vybranyEfekt, sirka: v.sirka, vyska: v.vyska });
    };
    if (d && silaTmy > 0.001) {
      const sila = silaTmy;
      {
        const svetla = zdrojeSvetla(v.tokeny, d.efekty ?? [], v.mrizka, tv);
        this.tma.kreslit(ctx, { sirka: v.sirka, vyska: v.vyska, dpr, kamera: k, sila, svetla, cas, mihotani, podklad: p });
        if (mihotani && svetla.some((x) => x.mihota)) animuje = true;
      }
    }

    if (this.rezim === 'tv') {
      const vyhled = this.posledniVyhled;
      // nepřátelé / NPC mimo výhled hráčů se nekreslí
      let tokeny = v.tokeny;
      if (vyhled) {
        const cile = new Map((v.tokenyVyhledu ?? v.tokeny).map((t) => [t.id, t]));
        tokeny = v.tokeny.filter((t) => t.kategorie === 'hrac' || jeZetonVidet(vyhled, cile.get(t.id) ?? t, v.mrizka));
      }
      kreslitEf(spodni);
      this.kreslitDoplnky(ctx, v);
      if (v.boj) kreslitPrekryvBoje(ctx, v.boj, k, dpr, true);
      this.podZetony(ctx, v);
      this.kreslitTokeny(ctx, { ...v, tokeny });
      kreslitEf(horni);
      this.kreslitMlhu(ctx, v);
      if (masku) this.kreslitMaskuVyhledu(ctx, v, masku, 1);
    } else {
      this.kreslitMlhu(ctx, v);
      if (masku) this.kreslitMaskuVyhledu(ctx, v, masku, 0.42);
      if (v.kreslitSteny && v.steny?.length) this.kreslitSteny(ctx, v);
      kreslitEf(spodni);
      if (v.kreslitZony && d?.zony?.length) kreslitZony(ctx, d.zony, { kamera: k, dpr, vybrana: v.vybranaZona, aktivni: v.aktivniZony });
      this.kreslitDoplnky(ctx, v);
      if (v.boj) kreslitPrekryvBoje(ctx, v.boj, k, dpr, false);
      this.podZetony(ctx, v);
      this.kreslitTokeny(ctx, v);
      kreslitEf(horni);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    return animuje;
  }

  private podZetony(ctx: CanvasRenderingContext2D, v: VstupVykresleni) {
    if (!v.podZetony) return;
    ctx.save();
    ctx.setTransform(v.dpr, 0, 0, v.dpr, 0, 0);
    v.podZetony(ctx);
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  /** Trasa družiny a šablony dosahu (TV: jen veřejné). */
  private kreslitDoplnky(ctx: CanvasRenderingContext2D, v: VstupVykresleni) {
    const d = v.doplnky;
    if (!d) return;
    const tv = this.rezim === 'tv';
    const zaklad = { kamera: v.kamera, dpr: v.dpr, mrizka: v.mrizka, tv };
    if (d.trasa && d.trasa.body.length && (!tv || d.trasa.verejna)) {
      kreslitTrasu(ctx, d.trasa, zaklad, {
        postup: v.postupTrasy,
        cas: v.cas,
        vybranyBod: tv ? null : v.vybranyBodTrasy,
        najetyBod: tv ? null : v.najetyBodTrasy,
      });
    }
    const sablony = tv ? d.sablony.filter((s) => s.verejna) : d.sablony;
    if (sablony.length) kreslitSablony(ctx, sablony, zaklad, { pruhlednost: v.pruhlednostSablon, vybrana: tv ? null : v.vybranaSablona });
    ctx.setTransform(v.dpr, 0, 0, v.dpr, 0, 0);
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

  private kreslitMaskuVyhledu(ctx: CanvasRenderingContext2D, v: VstupVykresleni, c: HTMLCanvasElement, pruhlednost: number) {
    const { kamera: k, podklad: p, dpr } = v;
    const s = this.vyhled.meritko;
    const o = this.vyhled.okraj;
    ctx.setTransform(dpr * k.zoom, 0, 0, dpr * k.zoom, dpr * k.x, dpr * k.y);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'medium';
    ctx.save();
    if (this.rezim === 'pj') {
      ctx.beginPath();
      ctx.rect(0, 0, p.sirka, p.vyska);
      ctx.clip();
    }
    ctx.globalAlpha = pruhlednost;
    ctx.drawImage(c, -o / s, -o / s, c.width / s, c.height / s);
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  /** Zdi (zlaté), dveře (oranžové, otevřené čárkovaně), okna (modrá čárkovaná) – v px obrazovky, ať jsou ostré. */
  private kreslitSteny(ctx: CanvasRenderingContext2D, v: VstupVykresleni) {
    const { kamera: k, dpr } = v;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.save();
    ctx.lineCap = 'round';
    const sx = (x: number) => x * k.zoom + k.x;
    const sy = (y: number) => y * k.zoom + k.y;
    const sirka = Math.max(2, Math.min(5, v.mrizka.velikost * k.zoom * 0.06));
    for (const st of v.steny ?? []) {
      const [ax, ay, bx, by] = st.body;
      const x1 = sx(ax);
      const y1 = sy(ay);
      const x2 = sx(bx);
      const y2 = sy(by);
      const vybrana = st.id === v.vybranaStena;
      const najeta = st.id === v.najetaStena;
      const barva = st.typ === 'zed' ? '#e2b75e' : st.typ === 'dvere' ? '#fb923c' : '#7dd3fc';
      const w = st.typ === 'dvere' ? sirka * 1.7 : sirka;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.setLineDash([]);
      ctx.lineWidth = w + 3;
      ctx.strokeStyle = vybrana ? 'rgba(255,255,255,0.85)' : 'rgba(0,0,0,0.65)';
      ctx.stroke();
      if (st.typ === 'okno') ctx.setLineDash([w * 2, w * 1.6]);
      else if (st.typ === 'dvere' && st.otevreno) ctx.setLineDash([w * 1.4, w * 1.4]);
      ctx.lineWidth = w;
      ctx.strokeStyle = najeta && !vybrana ? '#fff3d6' : barva;
      ctx.stroke();
      ctx.setLineDash([]);
      if (st.typ === 'dvere') {
        // malý panel uprostřed (kliknutím se otevírají)
        const mx = (x1 + x2) / 2;
        const my = (y1 + y2) / 2;
        const rr = Math.max(4, w * 1.3);
        ctx.beginPath();
        ctx.arc(mx, my, rr, 0, Math.PI * 2);
        ctx.fillStyle = st.otevreno ? 'rgba(20,14,8,0.85)' : barva;
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = st.otevreno ? barva : 'rgba(0,0,0,0.7)';
        ctx.stroke();
      }
      if (v.bodySten || vybrana) {
        for (const [x, y] of [
          [x1, y1],
          [x2, y2],
        ]) {
          ctx.beginPath();
          ctx.arc(x, y, vybrana ? 4.5 : 3, 0, Math.PI * 2);
          ctx.fillStyle = vybrana ? '#fff' : barva;
          ctx.fill();
          ctx.lineWidth = 1;
          ctx.strokeStyle = 'rgba(0,0,0,0.8)';
          ctx.stroke();
        }
      }
    }
    ctx.restore();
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
    const r = ((t.velikost * v.mrizka.velikost * k.zoom) / 2) * meritkoZetonu(v.mrizka);
    if (cx + r < -60 || cy + r < -60 || cx - r > v.sirka + 60 || cy - r > v.vyska + 60) return;
    const pj = this.rezim === 'pj';
    const vybrany = pj && v.vybrane?.has(t.id);
    const najety = pj && v.najety === t.id;

    const stavy = t.mrtvy ? [] : efektivniStavy(t);
    const pr = prstenceStavu(r, stavy.length);
    const naTahu = v.naTahu === t.id;
    const pulz = naTahu ? 0.5 + 0.5 * Math.sin(((v.cas ?? 0) / 1400) * Math.PI * 2) : 0;

    ctx.save();
    if (t.skryty && pj) ctx.globalAlpha = 0.4;

    // záře pod žetonem na tahu
    if (naTahu) {
      const g = ctx.createRadialGradient(cx, cy, r * 0.8, cx, cy, pr.vnejsi + r * 0.75 + 6);
      g.addColorStop(0, `rgba(240,200,110,${0.42 + pulz * 0.18})`);
      g.addColorStop(1, 'rgba(240,200,110,0)');
      ctx.beginPath();
      ctx.arc(cx, cy, pr.vnejsi + r * 0.75 + 6, 0, Math.PI * 2);
      ctx.fillStyle = g;
      ctx.fill();
    }

    // zasažený šablonou dosahu: červená pulzující záře
    const zasazen = pj && v.zasazene?.has(t.id);
    const pulzZ = zasazen ? 0.5 + 0.5 * Math.sin(((v.cas ?? 0) / 700) * Math.PI * 2) : 0;
    if (zasazen) {
      const rz = pr.vnejsi + 5 + pulzZ * 5;
      const g = ctx.createRadialGradient(cx, cy, r * 0.7, cx, cy, rz + 6);
      g.addColorStop(0, `rgba(239,68,68,${0.35 + pulzZ * 0.25})`);
      g.addColorStop(1, 'rgba(239,68,68,0)');
      ctx.beginPath();
      ctx.arc(cx, cy, rz + 6, 0, Math.PI * 2);
      ctx.fillStyle = g;
      ctx.fill();
    }

    const puvodni = jeTvarPuvodni(t.obrazek) ? obrazek(t.obrazek) : null;
    if (puvodni) {
      // původní tvar (truhla, vůz…): obrázek se jen vejde do políčka, bez kruhu a rámu
      const m = Math.min((r * 2) / puvodni.w, (r * 2) / puvodni.h);
      const dw = puvodni.w * m;
      const dh = puvodni.h * m;
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.55)';
      ctx.shadowBlur = Math.max(3, r * 0.2) * v.dpr;
      ctx.shadowOffsetY = Math.max(1, r * 0.05) * v.dpr;
      if (t.mrtvy) ctx.filter = 'grayscale(1) brightness(0.6)';
      ctx.drawImage(puvodni.zdroj, cx - dw / 2, cy - dh / 2, dw, dh);
      ctx.restore();
    } else {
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
    }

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

    // prstence stavů (max. 3; čtvrtý a další dělí vnější prstenec na oblouky)
    if (stavy.length && r > 3) {
      for (let i = 0; i < pr.n; i++) {
        const rr = r + pr.mezera + pr.sirka / 2 + i * (pr.sirka + pr.mezera);
        const skupina = i < 2 || stavy.length <= 3 ? [stavy[i]] : stavy.slice(2);
        const dil = (Math.PI * 2) / skupina.length;
        ctx.lineWidth = pr.sirka + 1.5;
        ctx.strokeStyle = 'rgba(0,0,0,0.55)';
        ctx.beginPath();
        ctx.arc(cx, cy, rr, 0, Math.PI * 2);
        ctx.stroke();
        ctx.lineWidth = pr.sirka;
        skupina.forEach((st, j) => {
          const mez = skupina.length > 1 ? Math.min(0.12, dil * 0.12) : 0;
          ctx.beginPath();
          ctx.arc(cx, cy, rr, -Math.PI / 2 + j * dil + mez, -Math.PI / 2 + (j + 1) * dil - mez);
          ctx.strokeStyle = st.def.barva;
          ctx.globalAlpha = (t.skryty && pj ? 0.4 : 1) * (st.auto ? 0.9 : 1);
          ctx.stroke();
        });
        ctx.globalAlpha = t.skryty && pj ? 0.4 : 1;
      }
    }

    // zvýraznění tahu: pulzující zlatý prstenec
    if (naTahu) {
      ctx.beginPath();
      ctx.arc(cx, cy, pr.vnejsi + 3 + pulz * 3, 0, Math.PI * 2);
      ctx.lineWidth = 2.5 + pulz;
      ctx.strokeStyle = `rgba(250,214,120,${0.75 + pulz * 0.25})`;
      ctx.shadowColor = 'rgba(255,200,90,0.9)';
      ctx.shadowBlur = (10 + pulz * 12) * v.dpr;
      ctx.stroke();
      ctx.shadowColor = 'transparent';
      ctx.shadowBlur = 0;
    }

    if (zasazen) {
      ctx.beginPath();
      ctx.arc(cx, cy, pr.vnejsi + 2 + pulzZ * 3, 0, Math.PI * 2);
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = `rgba(248,113,113,${0.7 + pulzZ * 0.3})`;
      ctx.shadowColor = 'rgba(239,68,68,0.9)';
      ctx.shadowBlur = (8 + pulzZ * 10) * v.dpr;
      ctx.stroke();
      ctx.shadowColor = 'transparent';
      ctx.shadowBlur = 0;
    }

    if (vybrany || najety) {
      ctx.beginPath();
      ctx.arc(cx, cy, pr.vnejsi + (naTahu ? 9 : 3.5), 0, Math.PI * 2);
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

    // PJ: tečka v barvě hráče, kterému žeton patří
    const barvaHrace = pj && t.hrac ? v.barvyHracu?.get(String(t.hrac)) : undefined;
    if (barvaHrace && r > 6) {
      ctx.globalAlpha = 1;
      const br = Math.max(5, Math.min(9, r * 0.3));
      const bx = cx - r * 0.72;
      const by = cy + r * 0.72;
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fillStyle = barvaHrace;
      ctx.fill();
      ctx.lineWidth = 1.75;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.beginPath();
      ctx.arc(bx, by, br + 1.4, 0, Math.PI * 2);
      ctx.stroke();
    }

    // PJ: štítky stavů při najetí / výběru
    if (pj && (vybrany || najety) && stavy.length) {
      ctx.globalAlpha = 1;
      ctx.font = '700 9px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const sirky = stavy.map((st) => Math.max(16, ctx.measureText(st.def.zkratka).width + 8));
      const celkem = sirky.reduce((a, b) => a + b, 0) + (stavy.length - 1) * 3;
      let x = cx - celkem / 2;
      const y = cy - pr.vnejsi - (naTahu ? 18 : 12);
      stavy.forEach((st, i) => {
        zaoblenyObdelnik(ctx, x, y - 7, sirky[i], 14, 7);
        ctx.fillStyle = st.def.barva;
        ctx.fill();
        ctx.lineWidth = 1;
        ctx.strokeStyle = st.auto ? 'rgba(255,255,255,0.7)' : 'rgba(0,0,0,0.75)';
        if (st.auto) ctx.setLineDash([2, 2]);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = svetlost(st.def.barva) > 0.6 ? '#111' : '#fff';
        ctx.fillText(st.def.zkratka, x + sirky[i] / 2, y + 0.5);
        x += sirky[i] + 3;
      });
      ctx.globalAlpha = t.skryty ? 0.4 : 1;
    }

    // TV: značka „na tahu“ nad žetonem
    if (naTahu && !pj) {
      const vel = Math.max(12, Math.min(18, r * 0.32));
      const y = cy - pr.vnejsi - 10 - pulz * 4;
      ctx.font = `700 ${vel}px Cinzel, 'Times New Roman', serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const text = 'na tahu';
      const tw = ctx.measureText(text).width + vel * 1.2;
      const h = vel * 1.55;
      ctx.beginPath();
      ctx.moveTo(cx - vel * 0.45, y - 1);
      ctx.lineTo(cx + vel * 0.45, y - 1);
      ctx.lineTo(cx, y + vel * 0.5);
      ctx.closePath();
      ctx.fillStyle = '#e8c06a';
      ctx.fill();
      zaoblenyObdelnik(ctx, cx - tw / 2, y - h - 1, tw, h, h / 2);
      ctx.fillStyle = 'rgba(20,14,6,0.88)';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#e8c06a';
      ctx.stroke();
      ctx.fillStyle = '#f6dc94';
      ctx.fillText(text, cx, y - h / 2 - 0.5);
    }

    // HP lišta a jméno
    let y = cy + pr.vnejsi + 4;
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

/** relativní světlost barvy 0–1 (pro volbu barvy textu na štítku) */
function svetlost(hex: string) {
  const [r, g, b] = rgb(hex);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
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
