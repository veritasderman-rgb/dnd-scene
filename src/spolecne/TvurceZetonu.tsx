import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import './tvurce-zetonu.css';
import { api, knihovnaStrana } from '../api';
import type { PolozkaKn } from '../api';
import { zmensitObrazek } from '../obrazky';
import { inicialy, BARVY_KATEGORII, KATEGORIE, NAZVY_KATEGORII_JEDN } from '../mapa/tokeny';
import { nazevZeSouboru } from '../mapa/soubory';
import type { KategorieZetonu, Stul, Zeton } from '../types';

/**
 * Tvůrce žetonu: z fotky (z disku, z galerie telefonu, ze schránky, z knihovny, z URL) udělá kulatý žeton s rámem,
 * nebo ponechá původní tvar (předměty). Používá ho mapový editor, bestiář, NPC i hráči.
 */

/* ------------------------------------------------------------------ vykreslení žetonu */

export type StylRamu = 'jednoduchy' | 'zlaty' | 'runovy' | 'bez' | 'ctverec';

export const STYLY_RAMU: { klic: StylRamu; popisek: string }[] = [
  { klic: 'jednoduchy', popisek: 'Jednoduchý' },
  { klic: 'zlaty', popisek: 'Zlatý' },
  { klic: 'runovy', popisek: 'Runový' },
  { klic: 'bez', popisek: 'Bez rámečku' },
  { klic: 'ctverec', popisek: 'Čtverec / původní tvar' },
];

/** Obrázek připravený pro plátno (SVG bez rozměrů a velké fotky se jednou převedou na plátno). */
interface Zdroj {
  zdroj: CanvasImageSource;
  w: number;
  h: number;
}

interface Kadr {
  /** 1 = obrázek právě vyplní kruh; víc = přiblíženo */
  zoom: number;
  /** posun obrázku vůči středu v pixelech plátna 512 */
  ox: number;
  oy: number;
}

interface Volby {
  barva: string;
  styl: StylRamu;
  nazev: string;
  stitek: boolean;
}

const REF = 512;
const POLOMER = REF / 2;

function rgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) {
    const k = /^#?([0-9a-f]{3})$/i.exec(hex.trim());
    if (k) return [...k[1]].map((x) => parseInt(x + x, 16)) as [number, number, number];
    return [59, 130, 246];
  }
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function smichat(hex: string, cil: [number, number, number], q: number) {
  const [r, g, b] = rgb(hex);
  return `rgb(${Math.round(r + (cil[0] - r) * q)},${Math.round(g + (cil[1] - g) * q)},${Math.round(b + (cil[2] - b) * q)})`;
}
const svetlejsi = (h: string, q: number) => smichat(h, [255, 255, 255], q);
const tmavsi = (h: string, q: number) => smichat(h, [0, 0, 0], q);

/** Poloměr kruhu s obrázkem pro daný styl rámu (v rozměru 512). */
function polomerObrazku(styl: StylRamu) {
  return styl === 'runovy' ? 206 : styl === 'zlaty' ? 212 : styl === 'bez' ? 252 : 214;
}

function kruh(ctx: CanvasRenderingContext2D, r: number) {
  ctx.beginPath();
  ctx.arc(POLOMER, POLOMER, r, 0, Math.PI * 2);
}

function mezikruzi(ctx: CanvasRenderingContext2D, rVnejsi: number, rVnitrni: number, styl: string | CanvasGradient) {
  ctx.beginPath();
  ctx.arc(POLOMER, POLOMER, rVnejsi, 0, Math.PI * 2);
  ctx.arc(POLOMER, POLOMER, rVnitrni, 0, Math.PI * 2, true);
  ctx.fillStyle = styl;
  ctx.fill('evenodd');
}

function zlatyPrechod(ctx: CanvasRenderingContext2D) {
  const g = ctx.createLinearGradient(40, 40, REF - 40, REF - 40);
  g.addColorStop(0, '#fbe9a6');
  g.addColorStop(0.35, '#d4a54a');
  g.addColorStop(0.6, '#8a6420');
  g.addColorStop(1, '#e8c56a');
  return g;
}

/** Runy se kreslí z čar (bez závislosti na písmu): svislice s odbočkami, pokaždé jiná podle pozice. */
function runy(ctx: CanvasRenderingContext2D, rStred: number, vyska: number) {
  const pocet = 22;
  ctx.save();
  ctx.translate(POLOMER, POLOMER);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(20,17,13,0.62)';
  ctx.lineWidth = 3.2;
  for (let i = 0; i < pocet; i++) {
    ctx.save();
    ctx.rotate((i / pocet) * Math.PI * 2);
    ctx.translate(0, -rStred);
    const v = vyska / 2;
    const varianta = (i * 7 + 3) % 6;
    ctx.beginPath();
    ctx.moveTo(0, -v);
    ctx.lineTo(0, v);
    if (varianta === 0) {
      ctx.moveTo(0, -v);
      ctx.lineTo(v * 0.7, -v * 0.2);
      ctx.lineTo(0, v * 0.35);
    } else if (varianta === 1) {
      ctx.moveTo(-v * 0.6, -v * 0.55);
      ctx.lineTo(v * 0.6, v * 0.45);
    } else if (varianta === 2) {
      ctx.moveTo(0, -v);
      ctx.lineTo(v * 0.65, -v * 0.45);
      ctx.moveTo(0, -v * 0.1);
      ctx.lineTo(v * 0.65, v * 0.45);
    } else if (varianta === 3) {
      ctx.moveTo(-v * 0.6, -v * 0.1);
      ctx.lineTo(0, -v * 0.7);
      ctx.lineTo(v * 0.6, -v * 0.1);
    } else if (varianta === 4) {
      ctx.moveTo(0, -v);
      ctx.lineTo(-v * 0.6, -v * 0.3);
      ctx.moveTo(0, v * 0.1);
      ctx.lineTo(-v * 0.6, v * 0.8);
    } else {
      ctx.moveTo(-v * 0.55, v * 0.1);
      ctx.lineTo(0, -v * 0.5);
      ctx.lineTo(v * 0.55, v * 0.1);
      ctx.moveTo(0, -v * 0.5);
      ctx.lineTo(0, v);
    }
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

/** Omezí posun a přiblížení tak, aby obrázek vždy plně vyplnil kruh. */
export function omezitKadr(k: Kadr, z: Zdroj, styl: StylRamu): Kadr {
  if (styl === 'ctverec') return { zoom: 1, ox: 0, oy: 0 };
  const r = polomerObrazku(styl);
  const zoom = Math.max(1, Math.min(6, k.zoom));
  const s = ((2 * r) / Math.min(z.w, z.h)) * zoom;
  const mx = Math.max(0, (z.w * s - 2 * r) / 2);
  const my = Math.max(0, (z.h * s - 2 * r) / 2);
  return { zoom, ox: Math.max(-mx, Math.min(mx, k.ox)), oy: Math.max(-my, Math.min(my, k.oy)) };
}

/**
 * Vykreslí hotový žeton (kruh s rámem, na průhledném pozadí) do plátna o straně `velikost`.
 * Bez obrázku nakreslí barevný kruh s iniciálami.
 */
export function vykreslitZeton(ctx: CanvasRenderingContext2D, velikost: number, z: Zdroj | null, k: Kadr, v: Volby) {
  const q = velikost / REF;
  ctx.save();
  ctx.setTransform(q, 0, 0, q, 0, 0);
  ctx.clearRect(0, 0, REF, REF);
  if (v.styl === 'ctverec') {
    // původní tvar: obrázek se jen vejde do čtverce (náhled), průhlednost zůstane
    if (z) {
      const s = Math.min((REF * 0.92) / z.w, (REF * 0.92) / z.h);
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(z.zdroj, (REF - z.w * s) / 2, (REF - z.h * s) / 2, z.w * s, z.h * s);
    }
    ctx.restore();
    return;
  }
  const rObr = polomerObrazku(v.styl);

  // vnitřek: obrázek v kruhu
  ctx.save();
  kruh(ctx, Math.min(rObr + 4, POLOMER));
  ctx.clip();
  ctx.fillStyle = '#1d1913';
  ctx.fillRect(0, 0, REF, REF);
  if (z) {
    const kk = omezitKadr(k, z, v.styl);
    const s = ((2 * rObr) / Math.min(z.w, z.h)) * kk.zoom;
    const sw = z.w * s;
    const sh = z.h * s;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(z.zdroj, POLOMER + kk.ox - sw / 2, POLOMER + kk.oy - sh / 2, sw, sh);
  } else {
    const g = ctx.createRadialGradient(POLOMER - 70, POLOMER - 80, 20, POLOMER, POLOMER, rObr);
    g.addColorStop(0, svetlejsi(v.barva, 0.25));
    g.addColorStop(1, tmavsi(v.barva, 0.45));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, REF, REF);
    const t = inicialy(v.nazev);
    ctx.font = `700 ${t.length > 2 ? 150 : 190}px Inter, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.fillText(t, POLOMER, POLOMER + 8);
  }
  // jemný vnitřní stín
  const stin = ctx.createRadialGradient(POLOMER, POLOMER, rObr * 0.7, POLOMER, POLOMER, Math.min(rObr + 4, POLOMER));
  stin.addColorStop(0, 'rgba(0,0,0,0)');
  stin.addColorStop(1, 'rgba(0,0,0,0.35)');
  ctx.fillStyle = stin;
  ctx.fillRect(0, 0, REF, REF);
  ctx.restore();

  const hlavni = v.barva;
  const lesk = () => {
    const g = ctx.createLinearGradient(0, 0, 0, REF);
    g.addColorStop(0, 'rgba(255,255,255,0.28)');
    g.addColorStop(0.5, 'rgba(255,255,255,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.28)');
    return g;
  };

  if (v.styl === 'bez') {
    // jen kruh bez rámečku
  } else if (v.styl === 'jednoduchy') {
    mezikruzi(ctx, 254, 250, '#14110d');
    mezikruzi(ctx, 250, 216, hlavni);
    mezikruzi(ctx, 250, 216, lesk());
    mezikruzi(ctx, 216, 211, '#14110d');
    mezikruzi(ctx, 211, 209, 'rgba(255,255,255,0.18)');
  } else if (v.styl === 'zlaty') {
    mezikruzi(ctx, 254, 247, zlatyPrechod(ctx));
    mezikruzi(ctx, 247, 243, '#14110d');
    mezikruzi(ctx, 243, 214, hlavni);
    mezikruzi(ctx, 243, 214, lesk());
    mezikruzi(ctx, 214, 209, zlatyPrechod(ctx));
    mezikruzi(ctx, 209, 207, '#14110d');
  } else {
    mezikruzi(ctx, 254, 250, '#14110d');
    mezikruzi(ctx, 250, 245, zlatyPrechod(ctx));
    mezikruzi(ctx, 245, 212, hlavni);
    mezikruzi(ctx, 245, 212, lesk());
    runy(ctx, 228.5, 24);
    mezikruzi(ctx, 212, 208, zlatyPrechod(ctx));
    mezikruzi(ctx, 208, 205, '#14110d');
  }

  if (v.stitek && v.nazev.trim()) {
    const text = v.nazev.trim().slice(0, 24);
    ctx.save();
    let pismo = 40;
    ctx.font = `700 ${pismo}px Georgia, 'Times New Roman', serif`;
    while (ctx.measureText(text).width > 250 && pismo > 16) {
      pismo -= 2;
      ctx.font = `700 ${pismo}px Georgia, 'Times New Roman', serif`;
    }
    const sirka = Math.min(316, Math.max(150, ctx.measureText(text).width + 48));
    const vyska = 58;
    const x = POLOMER - sirka / 2;
    const y = 394;
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 3;
    ctx.beginPath();
    ctx.roundRect(x, y, sirka, vyska, 14);
    ctx.fillStyle = '#17130e';
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.lineWidth = 4;
    ctx.strokeStyle = zlatyPrechod(ctx);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f6e7b8';
    ctx.fillText(text, POLOMER, y + vyska / 2 + 2);
    ctx.restore();
  }
  ctx.restore();
}

/* ------------------------------------------------------------------ načtení obrázku */

const MAX_ZDROJ = 2048;

function nacistObrazek(url: string, crossOrigin: boolean): Promise<Zdroj> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    let adresa = url;
    if (crossOrigin) {
      img.crossOrigin = 'anonymous';
      // Prohlížeč má obrázek možná v mezipaměti z <img> bez CORS (úložiště posílá hlavičky jen podle Origin),
      // a pak by CORS načtení selhalo. Jiná adresa vynutí nové stažení s hlavičkami.
      try {
        const u = new URL(url, location.href);
        if (u.origin !== location.origin && /^https?:$/.test(u.protocol) && !u.searchParams.has('cors')) {
          u.searchParams.set('cors', '1');
          adresa = u.toString();
        }
      } catch {
        /* neplatná adresa – načtení selže samo */
      }
    }
    img.onload = () => {
      let w = img.naturalWidth;
      let h = img.naturalHeight;
      const svg = /\.svg(\?|#|$)/i.test(url) || url.startsWith('data:image/svg');
      if (!w || !h || svg || Math.max(w, h) > MAX_ZDROJ) {
        const m = w && h ? Math.min(svg ? 1024 / Math.max(w, h) : 1, MAX_ZDROJ / Math.max(w, h)) : 1;
        const cw = w && h ? Math.max(1, Math.round(w * m)) : 1024;
        const ch = w && h ? Math.max(1, Math.round(h * m)) : 1024;
        const c = document.createElement('canvas');
        c.width = cw;
        c.height = ch;
        const x = c.getContext('2d');
        if (!x) return reject(new Error('Plátno není k dispozici'));
        x.drawImage(img, 0, 0, cw, ch);
        return resolve({ zdroj: c, w: cw, h: ch });
      }
      resolve({ zdroj: img, w, h });
    };
    img.onerror = () => reject(new Error('nenacteno'));
    img.src = adresa;
  });
}

function naPng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Obrázek se nepodařilo vytvořit'))), 'image/png');
    } catch (e) {
      reject(e);
    }
  });
}

export const ZPRAVA_CORS = 'Tento obrázek nejde upravit – stáhni ho a nahraj ze zařízení.';


/* ------------------------------------------------------------------ načtení souboru z disku / galerie / schránky */

export const ZPRAVA_FORMAT = 'Tento formát neumím otevřít – ulož fotku jako JPG nebo PNG';

/** Zmenší zdroj na nejvýš MAX_ZDROJ px (kvůli rychlosti) a vrátí ho připravený pro plátno. */
function zdrojZObrazu(img: CanvasImageSource, w: number, h: number, zavrit?: () => void, vzdyPlatno = false): Zdroj {
  if (!w || !h) throw new Error('prazdny');
  if (Math.max(w, h) <= MAX_ZDROJ && !vzdyPlatno) return { zdroj: img, w, h };
  const m = Math.min(1, MAX_ZDROJ / Math.max(w, h));
  const cw = Math.max(1, Math.round(w * m));
  const ch = Math.max(1, Math.round(h * m));
  const c = document.createElement('canvas');
  c.width = cw;
  c.height = ch;
  const x = c.getContext('2d');
  if (!x) throw new Error('Plátno není k dispozici');
  x.imageSmoothingQuality = 'high';
  x.drawImage(img, 0, 0, cw, ch);
  zavrit?.();
  return { zdroj: c, w: cw, h: ch };
}

export async function nacistSoubor(f: File): Promise<Zdroj> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(f);
      return zdrojZObrazu(bmp, bmp.width, bmp.height, () => bmp.close?.());
    } catch {
      /* spadne na HTMLImageElement */
    }
  }
  const u = URL.createObjectURL(f);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('format'));
      i.src = u;
    });
    return zdrojZObrazu(img, img.naturalWidth, img.naturalHeight, undefined, true);
  } finally {
    URL.revokeObjectURL(u);
  }
}

/** Obrázek v původním tvaru (bez ořezu), nejvýš 512 px, s průhledností. */
export function platnoPuvodni(z: Zdroj): HTMLCanvasElement {
  const m = Math.min(1, REF / Math.max(z.w, z.h));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(z.w * m));
  c.height = Math.max(1, Math.round(z.h * m));
  const x = c.getContext('2d');
  if (!x) throw new Error('Plátno není k dispozici');
  x.imageSmoothingQuality = 'high';
  x.drawImage(z.zdroj, 0, 0, c.width, c.height);
  return c;
}

/** Obrázky žetonů, nepřátel a NPC z dobrodružství (bez opakování) pro záložku „Z dobrodružství“. */
export function obrazkyZDobrodruzstvi(stul: Pick<Stul, 'zetony' | 'nepratele' | 'npc'>): { url: string; nazev: string }[] {
  const videno = new Set<string>();
  const out: { url: string; nazev: string }[] = [];
  const pridat = (url: string | null | undefined, nazev: string) => {
    if (url && !videno.has(url)) {
      videno.add(url);
      out.push({ url, nazev });
    }
  };
  for (const z of stul.zetony) pridat(z.url, z.nazev);
  for (const n of stul.nepratele ?? []) pridat(n.obrazek, n.nazev);
  for (const n of stul.npc ?? []) pridat(n.obrazek, n.jmeno);
  return out;
}

/* ------------------------------------------------------------------ tvůrce */

type Zalozka = 'knihovna' | 'dobrodruzstvi' | 'adresa' | null;

interface ZdrojInfo {
  /** 'nahrani' = soubor ze zařízení (nahraje se i jako původní fotka), 'url' = adresa obrázku */
  druh: 'nahrani' | 'url';
  url?: string;
  soubor?: File;
}

export type KategorieUploadu = KategorieZetonu | 'postava';

/** Výchozí rám podle kategorie: nepřítel červený prsten, NPC zlatý, předmět bez rámečku, hráč v barvě hráče. */
export function vychoziRamecek(k: KategorieUploadu): StylRamu {
  if (k === 'npc') return 'zlaty';
  if (k === 'objekt') return 'bez';
  return 'jednoduchy';
}

export interface ObalProps {
  nadpis: string;
  onZavrit: () => void;
  children: ReactNode;
}
export type Obal = (p: ObalProps) => ReactNode;

export interface TvurceProps {
  /** id dobrodružství (kam se žeton nahraje) */
  id: string;
  nazev: string;
  /** barva rámu; bez ní se vezme barva kategorie */
  barva?: string;
  kategorie: KategorieUploadu;
  vychoziObrazek?: string | null;
  ramecek?: StylRamu;
  nadpis?: string;
  napoveda?: string;
  /** obrázky z dobrodružství pro záložku „Z dobrodružství“ (bez nich se záložka nezobrazí) */
  dobrodruzstvi?: { url: string; nazev: string }[];
  /** ukázat volbu kategorie (paleta) */
  vyberKategorie?: boolean;
  /** ukázat políčko pro název žetonu */
  upravitNazev?: boolean;
  /** nahrát i původní fotku (vrací se jako druhý parametr onHotovo) */
  ulozitPuvodni?: boolean;
  stitekVychozi?: boolean;
  /** text tlačítka pro uložení */
  potvrdit?: string;
  /** vlastní volby pod nastavením (např. zaškrtávátka) */
  dodatek?: ReactNode;
  obal?: Obal;
  onChyba: (text: string, e?: unknown) => void;
  onHotovo: (url: string, puvodniUrl: string | null, zeton: Zeton) => void | Promise<void>;
  onZavrit: () => void;
}

function ObalModal({ nadpis, onZavrit, children }: ObalProps) {
  const zavrit = useRef(onZavrit);
  zavrit.current = onZavrit;
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        zavrit.current();
      }
    };
    window.addEventListener('keydown', k, true);
    return () => window.removeEventListener('keydown', k, true);
  }, []);
  return (
    <div className="tz-pozadi" onPointerDown={(e) => e.target === e.currentTarget && onZavrit()}>
      <div className="tz-okno" role="dialog" aria-modal aria-label={nadpis}>
        <div className="tz-hlava">
          <h2>{nadpis}</h2>
          <button type="button" className="tz-zavrit" onClick={onZavrit} title="Zavřít (Esc)" aria-label="Zavřít">
            ✕
          </button>
        </div>
        <div className="tz-telo">{children}</div>
      </div>
    </div>
  );
}

export default function TvurceZetonu(p: TvurceProps) {
  const { id, onChyba } = p;
  const [kat, setKat] = useState<KategorieUploadu>(p.kategorie);
  const [nazevPole, setNazevPole] = useState(p.nazev);
  const nazevRucne = useRef(false);
  const [zdroj, setZdroj] = useState<ZdrojInfo | null>(null);
  const [obraz, setObraz] = useState<Zdroj | null>(null);
  const [kadr, setKadr] = useState<Kadr>({ zoom: 1, ox: 0, oy: 0 });
  const [styl, setStylState] = useState<StylRamu>(p.ramecek ?? vychoziRamecek(p.kategorie));
  const stylRucne = useRef(Boolean(p.ramecek));
  const [barvaRucne, setBarvaRucne] = useState<string | null>(null);
  const [stitek, setStitek] = useState(Boolean(p.stitekVychozi));
  const [zalozka, setZalozka] = useState<Zalozka>(null);
  const [nacita, setNacita] = useState(false);
  const [zprava, setZprava] = useState<string | null>(null);
  const [uklada, setUklada] = useState(false);
  const [url, setUrl] = useState('');
  const [taz, setTaz] = useState(false);
  const soubor = useRef<HTMLInputElement>(null);
  const velke = useRef<HTMLCanvasElement>(null);
  const male = useRef<HTMLCanvasElement>(null);
  const mini = useRef<HTMLCanvasElement>(null);
  const poradi = useRef(0);

  const nazev = nazevPole.trim() || p.nazev.trim() || 'Žeton';
  const barvaZaklad = barvaRucne ?? p.barva ?? BARVY_KATEGORII[kat === 'postava' ? 'hrac' : kat];
  const barva = /^#[0-9a-f]{3,6}$/i.test(barvaZaklad) ? barvaZaklad : '#3b82f6';
  const volby: Volby = { barva, styl, nazev, stitek: stitek && styl !== 'ctverec' };

  const nastavStyl = (s: StylRamu) => {
    stylRucne.current = true;
    setStylState(s);
  };
  const zmenitKategorii = (k: KategorieZetonu) => {
    setKat(k);
    if (!stylRucne.current) setStylState(vychoziRamecek(k));
  };

  /** Načte zdroj do editoru; při selhání ukáže srozumitelnou zprávu. */
  const nacist = useCallback(async (info: ZdrojInfo, nacteni: () => Promise<Zdroj>, ticho = false) => {
    const moje = ++poradi.current;
    setNacita(true);
    setZprava(null);
    try {
      const z = await nacteni();
      if (moje !== poradi.current) return;
      setObraz(z);
      setZdroj(info);
      setKadr({ zoom: 1, ox: 0, oy: 0 });
      setZalozka(null);
    } catch (err) {
      console.warn('Načtení obrázku pro žeton selhalo', err);
      if (moje !== poradi.current) return;
      if (!ticho) setZprava(info.druh === 'url' ? ZPRAVA_CORS : ZPRAVA_FORMAT);
    }
    if (moje === poradi.current) setNacita(false);
  }, []);

  // úprava existujícího žetonu: začne od zadaného obrázku
  useEffect(() => {
    if (p.vychoziObrazek) {
      const u = p.vychoziObrazek;
      void nacist({ druh: 'url', url: u }, () => nacistObrazek(u, true), true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const zSouboru = useCallback(
    async (f: File | undefined | null) => {
      if (soubor.current) soubor.current.value = '';
      if (!f) return;
      if (f.type && !f.type.startsWith('image/')) {
        setZprava('To není obrázek. Vyber fotku nebo obrázek (JPG, PNG, WebP).');
        return;
      }
      if (!nazevRucne.current && !p.nazev.trim()) setNazevPole(nazevZeSouboru(f, 'Žeton'));
      await nacist({ druh: 'nahrani', soubor: f }, () => nacistSoubor(f));
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [nacist],
  );
  const zSouboruRef = useRef(zSouboru);
  zSouboruRef.current = zSouboru;

  const zAdresy = (u: string) => void nacist({ druh: 'url', url: u }, () => nacistObrazek(u, true));

  // vložení obrázku ze schránky (Ctrl/⌘+V)
  useEffect(() => {
    const vlozit = (e: ClipboardEvent) => {
      const cil = e.target as HTMLElement | null;
      if (cil && (cil.tagName === 'INPUT' || cil.tagName === 'TEXTAREA') && !(e.clipboardData?.files?.length)) return;
      const polozky = [...(e.clipboardData?.items ?? [])];
      const it = polozky.find((x) => x.kind === 'file' && x.type.startsWith('image/'));
      const f = it?.getAsFile();
      if (f) {
        e.preventDefault();
        void zSouboruRef.current(f);
      }
    };
    window.addEventListener('paste', vlozit);
    return () => window.removeEventListener('paste', vlozit);
  }, []);

  /* ------------------------------------------------------------ táhni a pusť soubor */
  const maSoubor = (e: React.DragEvent) => [...(e.dataTransfer?.types ?? [])].includes('Files');
  const nadTaz = (e: React.DragEvent) => {
    if (!maSoubor(e)) return;
    e.preventDefault();
    setTaz(true);
  };
  const pustit = (e: React.DragEvent) => {
    if (!maSoubor(e)) return;
    e.preventDefault();
    setTaz(false);
    void zSouboru(e.dataTransfer.files?.[0]);
  };

  /* ------------------------------------------------------------ vykreslení náhledů */
  useEffect(() => {
    const kresli = (cv: HTMLCanvasElement | null, px: number) => {
      if (!cv) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const velikost = Math.round(px * dpr);
      if (cv.width !== velikost) {
        cv.width = velikost;
        cv.height = velikost;
      }
      const ctx = cv.getContext('2d');
      if (ctx) vykreslitZeton(ctx, velikost, obraz, kadr, volby);
    };
    kresli(velke.current, 320);
    kresli(male.current, 64);
    kresli(mini.current, 40);
  });

  /* ------------------------------------------------------------ gesta: tah, štípnutí, kolečko */
  const ukazatele = useRef(new Map<number, { x: number; y: number }>());
  const gesto = useRef<{ d: number; zoom: number; sx: number; sy: number; ox: number; oy: number } | null>(null);
  const kadrRef = useRef(kadr);
  kadrRef.current = kadr;
  const obrazRef = useRef(obraz);
  obrazRef.current = obraz;
  const stylRef = useRef(styl);
  stylRef.current = styl;

  const nastavKadr = (k: Kadr) => {
    const o = obrazRef.current;
    setKadr(o ? omezitKadr(k, o, stylRef.current) : k);
  };

  const zacitGesto = () => {
    const body = [...ukazatele.current.values()];
    if (!body.length) {
      gesto.current = null;
      return;
    }
    const k = kadrRef.current;
    const sx = body.reduce((s, q) => s + q.x, 0) / body.length;
    const sy = body.reduce((s, q) => s + q.y, 0) / body.length;
    const d = body.length > 1 ? Math.hypot(body[0].x - body[1].x, body[0].y - body[1].y) : 0;
    gesto.current = { d, zoom: k.zoom, sx, sy, ox: k.ox, oy: k.oy };
  };

  const dolu = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!obraz || styl === 'ctverec') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    ukazatele.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    zacitGesto();
  };
  const pohyb = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!ukazatele.current.has(e.pointerId) || !gesto.current) return;
    ukazatele.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const body = [...ukazatele.current.values()];
    const g = gesto.current;
    const rect = e.currentTarget.getBoundingClientRect();
    const k = REF / rect.width;
    const mx = body.reduce((s, q) => s + q.x, 0) / body.length;
    const my = body.reduce((s, q) => s + q.y, 0) / body.length;
    let zoom = g.zoom;
    if (body.length > 1 && g.d > 0) zoom = g.zoom * (Math.hypot(body[0].x - body[1].x, body[0].y - body[1].y) / g.d);
    nastavKadr({ zoom, ox: g.ox + (mx - g.sx) * k, oy: g.oy + (my - g.sy) * k });
  };
  const nahoru = (e: React.PointerEvent<HTMLCanvasElement>) => {
    ukazatele.current.delete(e.pointerId);
    zacitGesto();
  };

  useEffect(() => {
    const cv = velke.current;
    if (!cv) return;
    const kolecko = (e: WheelEvent) => {
      if (!obrazRef.current || stylRef.current === 'ctverec') return;
      e.preventDefault();
      const k = kadrRef.current;
      nastavKadr({ ...k, zoom: k.zoom * (e.deltaY < 0 ? 1.08 : 1 / 1.08) });
    };
    cv.addEventListener('wheel', kolecko, { passive: false });
    return () => cv.removeEventListener('wheel', kolecko);
  });

  // při změně stylu se rozsah posunu liší, kadr se znovu omezí
  useEffect(() => {
    if (obrazRef.current) setKadr((k) => omezitKadr(k, obrazRef.current!, styl));
  }, [styl]);

  /* ------------------------------------------------------------ uložení */
  const ulozit = async () => {
    if (!obraz) return;
    setUklada(true);
    setZprava(null);
    try {
      let plat: HTMLCanvasElement;
      if (styl === 'ctverec') plat = platnoPuvodni(obraz);
      else {
        plat = document.createElement('canvas');
        plat.width = plat.height = 512;
        const ctx = plat.getContext('2d');
        if (!ctx) throw new Error('Plátno není k dispozici');
        vykreslitZeton(ctx, 512, obraz, kadr, volby);
      }
      let blob: Blob;
      try {
        blob = await naPng(plat);
      } catch (e) {
        if (e instanceof DOMException && e.name === 'SecurityError') {
          setZprava(ZPRAVA_CORS);
          setUklada(false);
          return;
        }
        throw e;
      }
      const z = await api.nahratZeton(id, blob, nazev, kat, styl === 'ctverec' ? 'puvodni' : undefined);
      let puvodni: string | null = null;
      if (p.ulozitPuvodni) {
        if (zdroj?.druh === 'nahrani' && zdroj.soubor) {
          const { blob: orig } = await zmensitObrazek(zdroj.soubor, 1600);
          puvodni = (await api.nahratZeton(id, orig, `${nazev} (portrét)`, 'postava')).url;
        } else if (zdroj?.druh === 'url' && zdroj.url) {
          puvodni = zdroj.url;
        }
      }
      await p.onHotovo(z.url, puvodni, z);
      p.onZavrit();
    } catch (e) {
      if (e instanceof DOMException && e.name === 'SecurityError') setZprava(ZPRAVA_CORS);
      else onChyba('Nepodařilo se vytvořit žeton', e);
    }
    setUklada(false);
  };

  const Obal = p.obal ?? ObalModal;
  const nadpis = p.nadpis ?? `Žeton z fotky: ${nazev}`;
  const ctverec = styl === 'ctverec';

  return (
    <Obal nadpis={nadpis} onZavrit={p.onZavrit}>
      <div className={`tz ${taz ? 'taz' : ''}`} onDragEnter={nadTaz} onDragOver={nadTaz} onDragLeave={(e) => e.currentTarget === e.target && setTaz(false)} onDrop={pustit}>
        {taz && <div className="tz-taz">Pusť obrázek sem</div>}
        <p className="tz-napoveda">{p.napoveda ?? 'Nahraj fotku nebo obrázek, posuň ho a přibliž do kruhu a vyber rámeček. Pro předměty (truhla, vůz) zvol „Čtverec / původní tvar“.'}</p>

        <div className="tz-zdroje" role="group" aria-label="Zdroj obrázku">
          {/* bez atributu capture: iPhone nabídne Knihovnu fotek / Vyfotit / Vybrat soubor, počítač okno s výběrem souboru */}
          <input ref={soubor} type="file" accept="image/*" hidden onChange={(e) => void zSouboru(e.target.files?.[0])} />
          <button type="button" className="tz-tl zlate tz-nahrat" onClick={() => soubor.current?.click()}>
            📷 Nahrát fotku
          </button>
          <button type="button" className={`tz-tl ${zalozka === 'knihovna' ? 'aktivni' : ''}`} aria-expanded={zalozka === 'knihovna'} onClick={() => setZalozka(zalozka === 'knihovna' ? null : 'knihovna')}>
            Knihovna žetonů
          </button>
          {p.dobrodruzstvi && (
            <button type="button" className={`tz-tl ${zalozka === 'dobrodruzstvi' ? 'aktivni' : ''}`} aria-expanded={zalozka === 'dobrodruzstvi'} onClick={() => setZalozka(zalozka === 'dobrodruzstvi' ? null : 'dobrodruzstvi')}>
              Z dobrodružství
            </button>
          )}
          <button type="button" className={`tz-tl ${zalozka === 'adresa' ? 'aktivni' : ''}`} aria-expanded={zalozka === 'adresa'} onClick={() => setZalozka(zalozka === 'adresa' ? null : 'adresa')}>
            Adresa (URL)
          </button>
        </div>
        <p className="tz-mala">Můžeš sem také přetáhnout obrázek myší nebo ho vložit ze schránky (Ctrl/⌘+V).</p>

        {zalozka === 'knihovna' && <VyberZKnihovny onVyber={(u) => zAdresy(u)} />}
        {zalozka === 'dobrodruzstvi' &&
          p.dobrodruzstvi &&
          (p.dobrodruzstvi.length === 0 ? (
            <p className="tz-prazdno">V dobrodružství zatím nejsou žádné obrázky žetonů.</p>
          ) : (
            <div className="tz-paleta">
              {p.dobrodruzstvi.map((o) => (
                <button key={o.url} type="button" className="tz-paleta-pol" title={o.nazev} aria-label={o.nazev} onClick={() => zAdresy(o.url)}>
                  <img src={o.url} alt="" loading="lazy" draggable={false} />
                </button>
              ))}
            </div>
          ))}
        {zalozka === 'adresa' && (
          <div className="tz-adresa">
            <input
              type="url"
              inputMode="url"
              value={url}
              placeholder="https://…"
              aria-label="Adresa obrázku"
              onChange={(e) => setUrl(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  if (url.trim()) zAdresy(url.trim());
                }
              }}
              autoCapitalize="off"
              autoCorrect="off"
            />
            <button type="button" className="tz-tl" disabled={!url.trim() || nacita} onClick={() => zAdresy(url.trim())}>
              Načíst
            </button>
          </div>
        )}

        {nacita && (
          <p className="tz-prazdno" aria-live="polite">
            Načítám obrázek…
          </p>
        )}
        {zprava && (
          <p className="tz-chyba" role="alert">
            {zprava}
          </p>
        )}

        <div className="tz-editor">
          <div className="tz-platno-obal">
            <canvas
              ref={velke}
              className={`tz-platno ${obraz && !ctverec ? 'aktivni' : ''}`}
              aria-label={ctverec ? 'Náhled žetonu v původním tvaru' : 'Úprava žetonu: tažením posuneš obrázek, štípnutím nebo kolečkem ho přiblížíš'}
              onPointerDown={dolu}
              onPointerMove={pohyb}
              onPointerUp={nahoru}
              onPointerCancel={nahoru}
            />
            {!obraz && !nacita && <span className="tz-prazdne">Vyber obrázek tlačítkem „Nahrát fotku“.</span>}
          </div>
          <div className="tz-ovladani">
            {p.upravitNazev && (
              <label className="tz-pole">
                <span>Název žetonu</span>
                <input
                  type="text"
                  value={nazevPole}
                  maxLength={80}
                  onChange={(e) => {
                    nazevRucne.current = true;
                    setNazevPole(e.target.value);
                  }}
                  placeholder="Např. Truhla, Kultista…"
                />
              </label>
            )}
            {p.vyberKategorie && (
              <div className="tz-pole">
                <span>Kategorie</span>
                <div className="tz-segment" role="radiogroup" aria-label="Kategorie žetonu">
                  {KATEGORIE.map((k) => (
                    <button key={k} type="button" role="radio" aria-checked={kat === k} className={kat === k ? 'aktivni' : ''} onClick={() => zmenitKategorii(k)}>
                      <i style={{ background: BARVY_KATEGORII[k] }} />
                      {NAZVY_KATEGORII_JEDN[k]}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <label className="tz-zoom">
              <span>
                Přiblížení <b>{ctverec ? '–' : `${kadr.zoom.toFixed(2).replace('.', ',')}×`}</b>
              </span>
              <input type="range" min={1} max={4} step={0.01} value={Math.min(4, kadr.zoom)} disabled={!obraz || ctverec} onChange={(e) => nastavKadr({ ...kadr, zoom: Number(e.target.value) })} aria-label="Přiblížení" />
            </label>
            <div className="tz-pole">
              <span>Rám</span>
              <div className="tz-styly" role="radiogroup" aria-label="Styl rámu">
                {STYLY_RAMU.map((s) => (
                  <button key={s.klic} type="button" role="radio" aria-checked={styl === s.klic} className={`tz-tl ${styl === s.klic ? 'aktivni' : ''}`} onClick={() => nastavStyl(s.klic)}>
                    {s.popisek}
                  </button>
                ))}
              </div>
              {ctverec && <small className="tz-mala">Obrázek se neořízne, jen se zmenší na nejvýš 512 px. Průhlednost zůstane (hodí se PNG s průhledným pozadím).</small>}
            </div>
            {!ctverec && styl !== 'bez' && (
              <label className="tz-barva">
                <span>Barva rámu</span>
                <input type="color" value={barva.length === 7 ? barva : '#3b82f6'} onChange={(e) => setBarvaRucne(e.target.value)} aria-label="Barva rámu" />
              </label>
            )}
            {!ctverec && (
              <label className="tz-prepinac">
                <input type="checkbox" checked={stitek} onChange={(e) => setStitek(e.target.checked)} />
                <span>Jmenovka na žetonu</span>
              </label>
            )}
            <div className="tz-nahledy" aria-label="Náhled žetonu">
              <div>
                <canvas ref={male} className="tz-mini" style={{ width: 64, height: 64 }} aria-hidden="true" />
                <small>na mapě (64 px)</small>
              </div>
              <div>
                <canvas ref={mini} className="tz-mini" style={{ width: 40, height: 40 }} aria-hidden="true" />
                <small>40 px</small>
              </div>
            </div>
          </div>
        </div>

        {p.dodatek && <div className="tz-dodatek">{p.dodatek}</div>}

        <div className="tz-tlacitka">
          <button type="button" className="tz-tl" onClick={p.onZavrit}>
            Zrušit
          </button>
          <button type="button" className="tz-tl zlate" disabled={!obraz || uklada} onClick={() => void ulozit()}>
            {uklada ? 'Ukládám…' : p.potvrdit ?? 'Uložit žeton'}
          </button>
        </div>
      </div>
    </Obal>
  );
}

/** Totéž v okně přes celou stránku (pro mapový editor a bestiář). */
export function TvurceZetonuOkno(p: TvurceProps) {
  return createPortal(<TvurceZetonu {...p} />, document.body);
}

/** Hledání v knihovně žetonů (stránkované po 60). */
function VyberZKnihovny({ onVyber }: { onVyber: (url: string) => void }) {
  const [hledej, setHledej] = useState('');
  const [q, setQ] = useState('');
  const [polozky, setPolozky] = useState<PolozkaKn[]>([]);
  const [celkem, setCelkem] = useState(0);
  const [nacita, setNacita] = useState(true);
  const [chyba, setChyba] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setQ(hledej.trim()), 250);
    return () => clearTimeout(t);
  }, [hledej]);

  useEffect(() => {
    let zruseno = false;
    setNacita(true);
    setChyba(null);
    knihovnaStrana({ druh: 'zeton', q, razeni: 'nazev' }, 0, 60)
      .then((r) => {
        if (zruseno) return;
        setPolozky(r.polozky);
        setCelkem(r.celkem);
        setNacita(false);
      })
      .catch((err) => {
          console.warn('Knihovnu žetonů se nepodařilo načíst', err);
        if (zruseno) return;
        setChyba('Knihovnu se nepodařilo načíst.');
        setNacita(false);
      });
    return () => {
      zruseno = true;
    };
  }, [q]);

  const dalsi = async () => {
    try {
      const r = await knihovnaStrana({ druh: 'zeton', q, razeni: 'nazev' }, polozky.length, 60);
      setPolozky((p) => [...p, ...r.polozky]);
      setCelkem(r.celkem);
    } catch (err) {
      console.warn('Knihovnu žetonů se nepodařilo načíst', err);
      setChyba('Další položky se nepodařilo načíst.');
    }
  };

  return (
    <div className="tz-knihovna">
      <input type="search" value={hledej} onChange={(e) => setHledej(e.target.value)} placeholder="Hledat v knihovně žetonů…" aria-label="Hledat v knihovně žetonů" autoCapitalize="off" />
      {chyba && <p className="tz-chyba">{chyba}</p>}
      {nacita && <p className="tz-prazdno">Načítám…</p>}
      {!nacita && !polozky.length && !chyba && <p className="tz-prazdno">Nic nenalezeno.</p>}
      <div className="tz-paleta">
        {polozky.map((p) => (
          <button key={p.id} type="button" className="tz-paleta-pol" title={p.nazev} aria-label={p.nazev} onClick={() => onVyber(p.url)}>
            <img src={p.nahled ?? p.url} alt="" loading="lazy" draggable={false} />
          </button>
        ))}
      </div>
      {polozky.length < celkem && (
        <button type="button" className="tz-tl siroke" onClick={() => void dalsi()}>
          Zobrazit další ({celkem - polozky.length})
        </button>
      )}
    </div>
  );
}

