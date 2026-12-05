/**
 * Měření při tažení žetonu (jako v Owlbear Rodeo) – společné pro mapový editor, bojovou obrazovku a mapu hráče.
 *
 * Při tažení se kreslí: „duch“ žetonu na startu, trasa od startu přes body trasy (zastávky) k aktuálnímu
 * políčku, prošlá políčka obarvená podle rychlosti (zelená = v rychlosti, žlutá = do sprintu ×2, červená = nad)
 * a popisek „4 pole · 6 m“ (u žetonu na tahu „ušlo 4 + 2 = 6 / 6“). Když rovná čára vede přes zeď nebo zavřené
 * dveře, trasa ji obejde (nejkratší cesta po políčkách). Délka trasy = součet úseků (delkaTrasy) – stejně
 * ji počítá i server (api/mapa.ts, pohybHrace s `trasa`).
 *
 * Výpočty (hledání cesty, prošlá políčka, popisek) běží jen při změně políčka pod kurzorem; kreslení
 * v každém snímku jen prochází připravená pole.
 */
import type { Kamera } from './kamera';
import type { Mapa, Mlha, MlhaTah, Mrizka, PosledniPohyb, PravidlaBoje, Token } from '../types';
import { delkaTrasy, maxPohyb, metryText, poleText, policka } from '../boj/vzdalenost';
import { najitCestu, pripravitKontext, useckaPruchozi } from '../boj/dosah';
import type { KontextCesty } from '../boj/dosah';
import { bodVPolygonu, jeBodVidet } from './vyhled';
import type { Vyhled } from './vyhled';
import { poslat } from '../hdmi/kanal';

export type Bod = [number, number];

/** Co o pohybu žetonu ví stránka (rychlost, tah). */
export interface InfoPohybu {
  /** rychlost ve stopách */
  rychlost: number;
  /** žeton je na tahu – počítá se od už ušlých políček */
  naTahu: boolean;
  /** ušlá políčka v tomto tahu */
  ujito: number;
  sprint?: boolean;
  obtiznyTeren?: boolean;
}

/** Barevné pásmo políčka / trasy: 0 = v rychlosti, 1 = do sprintu (×2), 2 = nad. */
export type Pasmo = 0 | 1 | 2;
export const BARVY_PASEM = ['#4ade80', '#facc15', '#f87171'] as const;
const VYPLN_PASEM = ['rgba(74,222,128,0.26)', 'rgba(250,204,21,0.26)', 'rgba(248,113,113,0.3)'] as const;

/** Vykreslitelná podoba tažení (jde poslat kanálem na TV – jen čísla a texty). */
export interface VykresTazeni {
  tokenId: string;
  /** aktuální (živá) pozice žetonu */
  x: number;
  y: number;
  trasa: Bod[];
  /** počet bodů trasy, které jsou pevné zastávky (ne automaticky dohledaná cesta) */
  zastavky?: number[];
  /** prošlá políčka: ploché pole [x, y, pásmo, …] */
  bunky: number[];
  velikost: number;
  barva: string;
  text: string;
  pasmo: Pasmo;
  zed?: boolean;
  /** barva čáry místo barvy pásma (pravítko) */
  barvaCary?: string;
  /** id hotového přesunu (TV podle něj pozná, že ho už ukázala) */
  id?: string;
}

export interface Tazeni {
  tokenId: string;
  velikost: number;
  barva: string;
  start: Bod;
  /** pevné úseky (každý končí zastávkou) */
  useky: Bod[][];
  /** úsek od poslední zastávky ke kurzoru (bez počátečního bodu) */
  usek: Bod[];
  kurzor: Bod;
  /** úsek vede přes zeď (cesta kolem neexistuje nebo PJ drží Ctrl) */
  zed: boolean;
  skrz: boolean;
  obchazet: boolean;
  diag: PravidlaBoje['diagonaly'];
  m: Mrizka;
  kontext: KontextCesty | null;
  info: InfoPohybu;
  /** rychlost v políčkách (bez sprintu) */
  zaklad: number;
  /** ušlá políčka tohoto tažení */
  policek: number;
  vykres: VykresTazeni;
}

const stejne = (a: Bod, b: Bod) => Math.abs(a[0] - b[0]) < 0.5 && Math.abs(a[1] - b[1]) < 0.5;

export function zacitTazeni(o: { token: Token; mapa: Mapa; diag: PravidlaBoje['diagonaly']; info: InfoPohybu; obchazet: boolean }): Tazeni {
  const { token: t, mapa } = o;
  const m = mapa.mrizka;
  const bezMrizky = Boolean(mapa.doplnky?.svet) && !m.zapnuta;
  const kontext = bezMrizky || mapa.podklad.sirka <= 0 ? null : pripravitKontext(m, mapa.steny ?? [], mapa.podklad.sirka, mapa.podklad.vyska, t.velikost);
  const zaklad = maxPohyb(o.info.rychlost, m, { sprint: false, obtiznyTeren: Boolean(o.info.obtiznyTeren) });
  const start: Bod = [t.x, t.y];
  const z: Tazeni = {
    tokenId: t.id,
    velikost: t.velikost,
    barva: t.barva,
    start,
    useky: [],
    usek: [],
    kurzor: start,
    zed: false,
    skrz: false,
    obchazet: o.obchazet,
    diag: o.diag,
    m,
    kontext,
    info: o.info,
    zaklad,
    policek: 0,
    vykres: { tokenId: t.id, x: t.x, y: t.y, trasa: [start], bunky: [], velikost: t.velikost, barva: t.barva, text: '', pasmo: 0 },
  };
  prepocitat(z);
  return z;
}

/** Konec poslední zastávky (nebo start). */
const kotva = (z: Tazeni): Bod => {
  const u = z.useky[z.useky.length - 1];
  return u ? u[u.length - 1] : z.start;
};

/** Nová pozice kurzoru (už přichycená). Vrací true, když se něco přepočítalo. */
export function posunoutTazeni(z: Tazeni, x: number, y: number, skrz: boolean): boolean {
  if (stejne(z.kurzor, [x, y]) && skrz === z.skrz) {
    z.kurzor = [x, y];
    z.vykres.x = x;
    z.vykres.y = y;
    return false;
  }
  z.kurzor = [x, y];
  z.skrz = skrz;
  prepocitat(z);
  return true;
}

/** Zastávka na aktuálním políčku (Mezerník, pravé tlačítko, podržení prstu). */
export function pridatZastavku(z: Tazeni): boolean {
  if (!z.usek.length || stejne(kotva(z), z.kurzor)) return false;
  z.useky.push(z.usek);
  z.usek = [];
  prepocitat(z);
  return true;
}

/** Odebere poslední zastávku (Backspace). */
export function odebratZastavku(z: Tazeni): boolean {
  if (!z.useky.length) return false;
  z.useky.pop();
  prepocitat(z);
  return true;
}

export function trasaTazeni(z: Tazeni): Bod[] {
  const out: Bod[] = [z.start];
  for (const u of z.useky) out.push(...u);
  out.push(...z.usek);
  return out;
}

export function pasmoPoli(c: number, zaklad: number): Pasmo {
  return c <= zaklad ? 0 : c <= zaklad * 2 ? 1 : 2;
}

/** Text popisku pro hotovou trasu. */
export function textTazeni(policek: number, info: InfoPohybu | null, m: Mrizka, zed = false): string {
  let t: string;
  if (info?.naTahu) {
    const max = maxPohyb(info.rychlost, m, { sprint: Boolean(info.sprint), obtiznyTeren: Boolean(info.obtiznyTeren) });
    t = `ušlo ${info.ujito} + ${policek} = ${info.ujito + policek} / ${max}`;
  } else t = `${poleText(policek)} · ${metryText(policek * (m.stopy || 5))}`;
  return zed ? `${t} · přes zeď` : t;
}

function prepocitat(z: Tazeni) {
  const a = kotva(z);
  const k = z.kontext;
  if (stejne(a, z.kurzor)) {
    z.usek = [];
    z.zed = false;
  } else {
    const pruchozi = !k || useckaPruchozi(k, a[0], a[1], z.kurzor[0], z.kurzor[1]);
    if (pruchozi || z.skrz || !z.obchazet) {
      z.usek = [z.kurzor];
      z.zed = !pruchozi;
    } else {
      const cesta = najitCestu(k!, a[0], a[1], z.kurzor[0], z.kurzor[1], z.m, z.diag);
      z.usek = cesta ? cesta.slice(1) : [z.kurzor];
      z.zed = !cesta;
    }
  }
  const trasa = trasaTazeni(z);
  z.policek = delkaTrasy(trasa, z.m, z.diag);
  const predtim = z.info.naTahu ? z.info.ujito : 0;
  const v = z.vykres;
  v.x = z.kurzor[0];
  v.y = z.kurzor[1];
  v.trasa = trasa;
  v.bunky = proslaPolicka(trasa, z.m, z.diag, predtim, z.zaklad);
  v.pasmo = pasmoPoli(predtim + z.policek, z.zaklad);
  v.zed = z.zed;
  v.text = textTazeni(z.policek, z.info, z.m, z.zed);
  let n = 0;
  v.zastavky = z.useky.map((u) => (n += u.length));
}

/** Prošlá políčka trasy s pásmem podle součtu (ploché pole [x, y, pásmo, …]). */
export function proslaPolicka(trasa: Bod[], m: Mrizka, diag: PravidlaBoje['diagonaly'], predtim: number, zaklad: number): number[] {
  const out: number[] = [];
  if (!trasa.length) return out;
  const v = Math.max(1, m.velikost);
  out.push(trasa[0][0], trasa[0][1], pasmoPoli(predtim, zaklad));
  let soucet = predtim;
  for (let s = 1; s < trasa.length; s++) {
    const [ax, ay] = trasa[s - 1];
    const [bx, by] = trasa[s];
    const di = (bx - ax) / v, dj = (by - ay) / v;
    const ri = Math.round(di), rj = Math.round(dj);
    const mrizkove = Math.abs(di - ri) < 0.02 && Math.abs(dj - rj) < 0.02;
    const n = Math.max(1, Math.round(Math.max(Math.abs(di), Math.abs(dj))));
    for (let k = 1; k <= n; k++) {
      const x = mrizkove ? ax + Math.round((k * ri) / n) * v : ax + ((bx - ax) * k) / n;
      const y = mrizkove ? ay + Math.round((k * rj) / n) * v : ay + ((by - ay) * k) / n;
      out.push(x, y, pasmoPoli(soucet + policka(ax, ay, x, y, m, diag), zaklad));
    }
    soucet += policka(ax, ay, bx, by, m, diag);
  }
  return out;
}

/** Vykreslitelná podoba hotového přesunu (pro TV / telefony z PosledniPohyb). */
export function vykresZPohybu(p: PosledniPohyb, t: Token | undefined): VykresTazeni {
  const konec = p.trasa[p.trasa.length - 1] ?? [t?.x ?? 0, t?.y ?? 0];
  return { tokenId: p.tokenId, x: konec[0], y: konec[1], trasa: p.trasa, bunky: [], velikost: t?.velikost ?? 1, barva: t?.barva ?? '#e8c06a', text: p.text, pasmo: 0 };
}

/* ------------------------------------------------------------------ kreslení */

export interface VolbyKresleni {
  /** televize: silnější čáry a větší písmo */
  tv?: boolean;
  /** celková průhlednost (doznívání na TV, poslední trasa vybraného žetonu) */
  alfa?: number;
  /** bez prošlých políček a s tlumenou čarou (zapamatovaná poslední trasa) */
  slabe?: boolean;
  /** část: 'pod' = políčka, duch a čára (pod žetony), 'nad' = jen popisek (nad žetony), výchozí obojí */
  cast?: 'pod' | 'nad' | 'vse';
  /** kreslit ducha žetonu na startu */
  duch?: boolean;
}

/** Vykreslí tažení v souřadnicích obrazovky (ostré při každém zoomu). */
export function kreslitTazeni(ctx: CanvasRenderingContext2D, z: VykresTazeni, k: Kamera, dpr: number, m: Mrizka, o: VolbyKresleni = {}) {
  const t = z.trasa;
  if (!t.length) return;
  const sx = (x: number) => x * k.zoom + k.x;
  const sy = (y: number) => y * k.zoom + k.y;
  const tv = Boolean(o.tv);
  const v = Math.max(1, m.velikost);
  const cast = o.cast ?? 'vse';
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.globalAlpha = Math.max(0, Math.min(1, o.alfa ?? 1));
  if (cast !== 'nad') kreslitPod(ctx, z, k, m, o, sx, sy, tv, v);
  // popisek nad cílem
  if (cast !== 'pod' && z.text) {
    const konec = t[t.length - 1];
    const r = (Math.max(0.5, z.velikost) * v * k.zoom) / 2;
    const vel = tv ? 18 : 13;
    let y = sy(konec[1]) - r - (tv ? 18 : 14);
    if (y < vel * 2) y = sy(konec[1]) + r + vel * 2;
    stitekTazeni(ctx, sx(konec[0]), y, z.text, z.barvaCary ?? (o.slabe ? '#e8c06a' : BARVY_PASEM[z.pasmo]), vel);
  }
  ctx.restore();
}

function kreslitPod(ctx: CanvasRenderingContext2D, z: VykresTazeni, k: Kamera, m: Mrizka, o: VolbyKresleni, sx: (x: number) => number, sy: (y: number) => number, tv: boolean, v: number) {
  const t = z.trasa;
  // prošlá políčka (jedna výplň na pásmo, ať se překryvy neztmavují)
  if (!o.slabe && z.bunky.length) {
    const s = Math.max(0.5, z.velikost) * v * k.zoom;
    for (let p = 0; p < 3; p++) {
      ctx.beginPath();
      let nic = true;
      for (let i = 0; i + 2 < z.bunky.length; i += 3) {
        if (z.bunky[i + 2] !== p) continue;
        nic = false;
        ctx.rect(sx(z.bunky[i]) - s / 2 + 1, sy(z.bunky[i + 1]) - s / 2 + 1, s - 2, s - 2);
      }
      if (nic) continue;
      ctx.fillStyle = VYPLN_PASEM[p];
      ctx.fill();
      if (z.velikost <= 1) {
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = BARVY_PASEM[p];
        ctx.globalAlpha = Math.max(0, Math.min(1, o.alfa ?? 1)) * 0.7;
        ctx.stroke();
        ctx.globalAlpha = Math.max(0, Math.min(1, o.alfa ?? 1));
      }
    }
  }

  // duch žetonu na startu
  if (o.duch !== false && z.tokenId) {
    const r = Math.max(5, (Math.max(0.5, z.velikost) * v * k.zoom) / 2 - 2);
    ctx.beginPath();
    ctx.arc(sx(t[0][0]), sy(t[0][1]), r, 0, Math.PI * 2);
    ctx.fillStyle = z.barva || '#888';
    const a0 = ctx.globalAlpha;
    ctx.globalAlpha = a0 * (o.slabe ? 0.18 : 0.32);
    ctx.fill();
    ctx.globalAlpha = a0 * (o.slabe ? 0.5 : 0.85);
    ctx.setLineDash([6, 5]);
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = a0;
  }

  // trasa
  if (t.length >= 2) {
    const barva = z.barvaCary ?? (o.slabe ? 'rgba(232,192,106,0.9)' : BARVY_PASEM[z.pasmo]);
    const w = tv ? 5 : 3;
    ctx.beginPath();
    ctx.moveTo(sx(t[0][0]), sy(t[0][1]));
    for (let i = 1; i < t.length; i++) ctx.lineTo(sx(t[i][0]), sy(t[i][1]));
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = w + 3;
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.stroke();
    if (z.zed) ctx.setLineDash([9, 7]);
    else if (o.slabe) ctx.setLineDash([4, 6]);
    ctx.lineWidth = w;
    ctx.strokeStyle = barva;
    ctx.stroke();
    ctx.setLineDash([]);
    // zastávky
    for (const i of z.zastavky ?? []) {
      const b = t[i];
      if (!b) continue;
      ctx.beginPath();
      ctx.arc(sx(b[0]), sy(b[1]), tv ? 7 : 5.5, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(0,0,0,0.75)';
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(sx(t[0][0]), sy(t[0][1]), tv ? 5 : 4, 0, Math.PI * 2);
    ctx.fillStyle = barva;
    ctx.fill();
  }
}

function stitekTazeni(ctx: CanvasRenderingContext2D, x: number, y: number, text: string, barva: string, vel: number) {
  ctx.font = `700 ${vel}px Inter, system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const w = ctx.measureText(text).width + vel * 1.2;
  const h = vel * 1.8;
  const sirka = ctx.canvas.width / (ctx.getTransform().a || 1);
  const cx = Math.max(w / 2 + 4, Math.min(sirka - w / 2 - 4, x));
  ctx.beginPath();
  ctx.roundRect(cx - w / 2, y - h / 2, w, h, h / 2);
  ctx.fillStyle = 'rgba(14,11,8,0.92)';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = barva;
  ctx.stroke();
  ctx.fillStyle = '#f5ead2';
  ctx.fillText(text, cx, y + 0.5);
}

/* ------------------------------------------------------------------ paměť posledních přesunů (relace) */

export interface ZapamatovanyPohyb {
  trasa: Bod[];
  policek: number;
  /** přesun se započítal do tahu (při vrácení se odečte) */
  naTahu: boolean;
  /** počet bodů přidaných do TahBoje.trasa */
  bodu: number;
  vykres: VykresTazeni;
}

const pamet = new Map<string, ZapamatovanyPohyb>();
const klicPameti = (mapaId: number, tokenId: string) => `${mapaId}:${tokenId}`;

export function zapamatovatPohyb(mapaId: number, tokenId: string, p: ZapamatovanyPohyb) {
  pamet.set(klicPameti(mapaId, tokenId), p);
}

/** Poslední přesun žetonu, pokud žeton pořád stojí v jeho cíli. */
export function posledniPohybZetonu(mapaId: number, t: Token | undefined | null): ZapamatovanyPohyb | null {
  if (!t) return null;
  const p = pamet.get(klicPameti(mapaId, t.id));
  if (!p) return null;
  const konec = p.trasa[p.trasa.length - 1];
  if (!konec || !stejne(konec, [t.x, t.y])) return null;
  return p;
}

export function zapomenoutPohyb(mapaId: number, tokenId: string) {
  pamet.delete(klicPameti(mapaId, tokenId));
}

/* ------------------------------------------------------------------ viditelnost pro hráče */

function vTahu(t: MlhaTah, x: number, y: number): boolean {
  const b = t.body;
  if (t.tvar === 'obdelnik') {
    if (b.length < 4) return false;
    return x >= Math.min(b[0], b[2]) && x <= Math.max(b[0], b[2]) && y >= Math.min(b[1], b[3]) && y <= Math.max(b[1], b[3]);
  }
  if (t.tvar === 'mnohouhelnik') return b.length >= 6 && bodVPolygonu(x, y, b);
  const r = t.polomer ?? 0;
  if (b.length === 2) return (x - b[0]) ** 2 + (y - b[1]) ** 2 <= r * r;
  for (let i = 2; i + 1 < b.length; i += 2) {
    const ax = b[i - 2], ay = b[i - 1], bx = b[i], by = b[i + 1];
    const dx = bx - ax, dy = by - ay;
    const dd = dx * dx + dy * dy || 1e-9;
    const u = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / dd));
    if ((ax + u * dx - x) ** 2 + (ay + u * dy - y) ** 2 <= r * r) return true;
  }
  return false;
}

/** Je bod odkrytý statickou mlhou války? */
export function bodOdkryty(mlha: Mlha | null | undefined, x: number, y: number): boolean {
  if (!mlha?.zapnuta) return true;
  let odkryto = false;
  for (const t of mlha.tahy) if (vTahu(t, x, y)) odkryto = t.typ === 'odkryt';
  return odkryto;
}

/**
 * Smí hráči (TV, telefony) vidět přesun žetonu? Nikdy skrytý žeton; u ne-hráčských žetonů musí být celá trasa
 * odkrytá mlhou a (při dynamické mlze) ve výhledu hráčů.
 */
export function pohybViditelny(mapa: Pick<Mapa, 'mlha'>, t: Token | undefined, trasa: Bod[], vyhled: Vyhled | null): boolean {
  if (!t || t.skryty) return false;
  if (t.kategorie === 'hrac') return true;
  for (const [x, y] of trasa) {
    if (!bodOdkryty(mapa.mlha, x, y)) return false;
    if (vyhled && !jeBodVidet(vyhled, x, y)) return false;
  }
  return true;
}

/* ------------------------------------------------------------------ vysílání na TV (BroadcastChannel) */

const VYSILANI_MS = 66;
let posledniVysilani = 0;
let cekajiciVysilani: ReturnType<typeof setTimeout> | null = null;
let cekajiciData: { stul: string; mapaId: number; data: VykresTazeni } | null = null;

const kopie = (d: VykresTazeni): VykresTazeni => ({ ...d, trasa: d.trasa.map((b) => [b[0], b[1]] as Bod), bunky: d.bunky.slice(), zastavky: d.zastavky?.slice() });

/** Živé tažení pro TV ve stejném prohlížeči (nejvýš ~15× za sekundu). */
export function vysilatTazeni(stul: string | null, mapaId: number, data: VykresTazeni) {
  if (!stul) return;
  cekajiciData = { stul, mapaId, data };
  const ted = performance.now();
  const odeslat = () => {
    cekajiciVysilani = null;
    if (!cekajiciData) return;
    posledniVysilani = performance.now();
    poslat(cekajiciData.stul, { druh: 'tazeni', mapaId: cekajiciData.mapaId, data: kopie(cekajiciData.data) });
    cekajiciData = null;
  };
  if (ted - posledniVysilani >= VYSILANI_MS) odeslat();
  else if (!cekajiciVysilani) cekajiciVysilani = setTimeout(odeslat, VYSILANI_MS - (ted - posledniVysilani));
}

/** Konec tažení: s daty = hotový přesun (TV ho chvíli ukáže), bez dat = zrušeno (Esc). */
export function ukoncitVysilani(stul: string | null, mapaId: number, data: VykresTazeni | null) {
  if (cekajiciVysilani) clearTimeout(cekajiciVysilani);
  cekajiciVysilani = null;
  cekajiciData = null;
  if (!stul) return;
  poslat(stul, { druh: 'tazeni', mapaId, data: data ? kopie(data) : null, konec: true });
}

/** Nové id přesunu pro PosledniPohyb. */
export function idPohybu(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

/** Doba, po kterou TV / telefon ukazuje hotový přesun, a doznívání. */
export const UKAZAT_POHYB_MS = 2000;
export const DOZNIVANI_MS = 600;
