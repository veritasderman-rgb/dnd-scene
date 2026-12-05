import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { api, knihovnaStrana } from '../api';
import type { PolozkaKn } from '../api';
import { zmensitObrazek } from '../obrazky';
import { inicialy } from '../mapa/tokeny';
import { Prepinac, Sheet } from './Komponenty';
import type { Ctx } from './Komponenty';

/* ------------------------------------------------------------------ vykreslení žetonu */

export type StylRamu = 'jednoduchy' | 'zlaty' | 'runovy';

export const STYLY_RAMU: { klic: StylRamu; popisek: string }[] = [
  { klic: 'jednoduchy', popisek: 'Jednoduchý' },
  { klic: 'zlaty', popisek: 'Zlatý' },
  { klic: 'runovy', popisek: 'Runový' },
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
  return styl === 'runovy' ? 206 : styl === 'zlaty' ? 212 : 214;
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
  const rObr = polomerObrazku(v.styl);

  // vnitřek: obrázek v kruhu
  ctx.save();
  kruh(ctx, rObr + 4);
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
  const stin = ctx.createRadialGradient(POLOMER, POLOMER, rObr * 0.7, POLOMER, POLOMER, rObr + 4);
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

  if (v.styl === 'jednoduchy') {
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

/* ------------------------------------------------------------------ editor */

type Zalozka = 'knihovna' | 'dobrodruzstvi' | 'adresa' | null;

interface ZdrojInfo {
  /** 'nahrani' = soubor ze zařízení (nahraje se i jako portrét), 'url' = adresa obrázku (použije se rovnou jako portrét) */
  druh: 'nahrani' | 'url';
  url: string;
  soubor?: File;
}

export interface VysledekZetonu {
  zeton: string;
  portret: string | null;
}

export default function ZetonPostavy({
  c,
  jmeno,
  postava,
  barva,
  zeton,
  portret,
  onHotovo,
  onZavrit,
}: {
  c: Ctx;
  jmeno: string;
  postava: string;
  barva: string;
  zeton: string | null;
  portret: string | null;
  onHotovo: (v: VysledekZetonu) => void;
  onZavrit: () => void;
}) {
  const nazev = postava.trim() || jmeno.trim() || 'Hráč';
  const [zdroj, setZdroj] = useState<ZdrojInfo | null>(null);
  const [obraz, setObraz] = useState<Zdroj | null>(null);
  const [kadr, setKadr] = useState<Kadr>({ zoom: 1, ox: 0, oy: 0 });
  const [styl, setStyl] = useState<StylRamu>('jednoduchy');
  const [stitek, setStitek] = useState(false);
  const [zalozka, setZalozka] = useState<Zalozka>(null);
  const [nacita, setNacita] = useState(false);
  const [zprava, setZprava] = useState<string | null>(null);
  const [uklada, setUklada] = useState(false);
  const [url, setUrl] = useState('');
  const soubor = useRef<HTMLInputElement>(null);
  const velke = useRef<HTMLCanvasElement>(null);
  const male = useRef<HTMLCanvasElement>(null);
  const mini = useRef<HTMLCanvasElement>(null);
  const blobUrl = useRef<string | null>(null);
  const poradi = useRef(0);

  const barvaOk = /^#[0-9a-f]{3,6}$/i.test(barva) ? barva : '#3b82f6';
  const volby: Volby = { barva: barvaOk, styl, nazev, stitek };

  const uvolnit = () => {
    if (blobUrl.current) URL.revokeObjectURL(blobUrl.current);
    blobUrl.current = null;
  };
  useEffect(() => uvolnit, []);

  /** Načte zdroj do editoru; při selhání ukáže srozumitelnou zprávu. */
  const nacist = useCallback(async (info: ZdrojInfo, adresaProNacteni: string, ticho = false) => {
    const moje = ++poradi.current;
    setNacita(true);
    setZprava(null);
    try {
      const z = await nacistObrazek(adresaProNacteni, info.druh === 'url');
      if (moje !== poradi.current) return;
      setObraz(z);
      setZdroj(info);
      setKadr({ zoom: 1, ox: 0, oy: 0 });
      setZalozka(null);
    } catch {
      if (moje !== poradi.current) return;
      if (!ticho) setZprava(info.druh === 'url' ? ZPRAVA_CORS : 'Obrázek se nepodařilo načíst.');
    }
    if (moje === poradi.current) setNacita(false);
  }, []);

  // při úpravě existujícího žetonu se začne od portrétu postavy
  useEffect(() => {
    if (portret) void nacist({ druh: 'url', url: portret }, portret, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const zSouboru = async (f: File | undefined) => {
    if (soubor.current) soubor.current.value = '';
    if (!f) return;
    uvolnit();
    const u = URL.createObjectURL(f);
    blobUrl.current = u;
    await nacist({ druh: 'nahrani', url: u, soubor: f }, u);
  };

  const zAdresy = (u: string) => void nacist({ druh: 'url', url: u }, u);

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
    const sx = body.reduce((s, p) => s + p.x, 0) / body.length;
    const sy = body.reduce((s, p) => s + p.y, 0) / body.length;
    const d = body.length > 1 ? Math.hypot(body[0].x - body[1].x, body[0].y - body[1].y) : 0;
    gesto.current = { d, zoom: k.zoom, sx, sy, ox: k.ox, oy: k.oy };
  };

  const dolu = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!obraz) return;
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
    const mx = body.reduce((s, p) => s + p.x, 0) / body.length;
    const my = body.reduce((s, p) => s + p.y, 0) / body.length;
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
      if (!obrazRef.current) return;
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
      const plat = document.createElement('canvas');
      plat.width = plat.height = 512;
      const ctx = plat.getContext('2d');
      if (!ctx) throw new Error('Plátno není k dispozici');
      vykreslitZeton(ctx, 512, obraz, kadr, volby);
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
      const z = await api.nahratZeton(c.id, blob, nazev, 'postava');
      let novyPortret: string | null = null;
      if (zdroj?.druh === 'nahrani' && zdroj.soubor) {
        const { blob: orig } = await zmensitObrazek(zdroj.soubor, 1600);
        novyPortret = (await api.nahratZeton(c.id, orig, `${nazev} (portrét)`, 'postava')).url;
      } else if (zdroj?.druh === 'url') {
        novyPortret = zdroj.url;
      }
      c.obnovit();
      onHotovo({ zeton: z.url, portret: novyPortret });
    } catch (e) {
      if (e instanceof DOMException && e.name === 'SecurityError') setZprava(ZPRAVA_CORS);
      else c.chyba('Nepodařilo se vytvořit žeton', e);
    }
    setUklada(false);
  };

  /* ------------------------------------------------------------ zdroje: dobrodružství */
  const zDobrodruzstvi: { url: string; nazev: string }[] = [];
  const videno = new Set<string>();
  for (const z of c.stul.zetony) if (!videno.has(z.url)) (videno.add(z.url), zDobrodruzstvi.push({ url: z.url, nazev: z.nazev }));
  for (const n of c.stul.nepratele) if (n.obrazek && !videno.has(n.obrazek)) (videno.add(n.obrazek), zDobrodruzstvi.push({ url: n.obrazek, nazev: n.nazev }));
  for (const n of c.stul.npc) if (n.obrazek && !videno.has(n.obrazek)) (videno.add(n.obrazek), zDobrodruzstvi.push({ url: n.obrazek, nazev: n.jmeno }));

  return (
    <Sheet nadpis={`Žeton postavy: ${nazev}`} onZavrit={onZavrit} plny siroky>
      <div className="zp">
        <p className="zp-napoveda">Vyber obrázek postavy, posuň ho a přibliž do kruhu. Výsledný žeton dostane rám v barvě hráče.</p>

        <div className="zp-zdroje" role="group" aria-label="Zdroj obrázku">
          <input ref={soubor} type="file" accept="image/*" hidden onChange={(e) => void zSouboru(e.target.files?.[0])} />
          <button type="button" className="ov-tl zlate" onClick={() => soubor.current?.click()}>
            📷 Nahrát nebo vyfotit
          </button>
          <button type="button" className={`ov-tl ${zalozka === 'knihovna' ? 'aktivni' : ''}`} aria-expanded={zalozka === 'knihovna'} onClick={() => setZalozka(zalozka === 'knihovna' ? null : 'knihovna')}>
            Knihovna žetonů
          </button>
          <button type="button" className={`ov-tl ${zalozka === 'dobrodruzstvi' ? 'aktivni' : ''}`} aria-expanded={zalozka === 'dobrodruzstvi'} onClick={() => setZalozka(zalozka === 'dobrodruzstvi' ? null : 'dobrodruzstvi')}>
            Z dobrodružství
          </button>
          <button type="button" className={`ov-tl ${zalozka === 'adresa' ? 'aktivni' : ''}`} aria-expanded={zalozka === 'adresa'} onClick={() => setZalozka(zalozka === 'adresa' ? null : 'adresa')}>
            Adresa (URL)
          </button>
        </div>

        {zalozka === 'knihovna' && <VyberZKnihovny onVyber={(u) => zAdresy(u)} />}
        {zalozka === 'dobrodruzstvi' &&
          (zDobrodruzstvi.length === 0 ? (
            <p className="ov-prazdno">V dobrodružství zatím nejsou žádné obrázky žetonů.</p>
          ) : (
            <div className="npc-paleta zp-paleta">
              {zDobrodruzstvi.map((o) => (
                <button key={o.url} type="button" className="npc-paleta-pol" title={o.nazev} aria-label={o.nazev} onClick={() => zAdresy(o.url)}>
                  <img src={o.url} alt="" loading="lazy" draggable={false} />
                </button>
              ))}
            </div>
          ))}
        {zalozka === 'adresa' && (
          <div className="zp-adresa">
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
            <button type="button" className="ov-tl" disabled={!url.trim() || nacita} onClick={() => zAdresy(url.trim())}>
              Načíst
            </button>
          </div>
        )}

        {nacita && <p className="ov-prazdno" aria-live="polite">Načítám obrázek…</p>}
        {zprava && (
          <p className="zp-chyba" role="alert">
            {zprava}
          </p>
        )}

        <div className="zp-editor">
          <div className="zp-platno-obal">
            <canvas
              ref={velke}
              className={`zp-platno ${obraz ? 'aktivni' : ''}`}
              aria-label="Úprava žetonu: tažením posuneš obrázek, štípnutím nebo kolečkem ho přiblížíš"
              onPointerDown={dolu}
              onPointerMove={pohyb}
              onPointerUp={nahoru}
              onPointerCancel={nahoru}
            />
            {!obraz && !nacita && (
              <span className="zp-prazdne">
                {zeton ? 'Žeton už je hotový. Vyber nový obrázek, nebo ho nech.' : 'Vyber obrázek postavy.'}
              </span>
            )}
          </div>
          <div className="zp-ovladani">
            <label className="zp-zoom">
              <span>
                Přiblížení <b>{kadr.zoom.toFixed(2).replace('.', ',')}×</b>
              </span>
              <input type="range" min={1} max={4} step={0.01} value={Math.min(4, kadr.zoom)} disabled={!obraz} onChange={(e) => nastavKadr({ ...kadr, zoom: Number(e.target.value) })} aria-label="Přiblížení" />
            </label>
            <div className="ov-pole">
              <span>Rám</span>
              <div className="zp-styly" role="radiogroup" aria-label="Styl rámu">
                {STYLY_RAMU.map((s) => (
                  <button key={s.klic} type="button" role="radio" aria-checked={styl === s.klic} className={`ov-tl ${styl === s.klic ? 'aktivni' : ''}`} onClick={() => setStyl(s.klic)}>
                    {s.popisek}
                  </button>
                ))}
              </div>
            </div>
            <Prepinac zapnuto={stitek} onZmena={setStitek} popisek="Jmenovka na žetonu" tip="Pod kruh se přidá malý štítek se jménem postavy. Na mapě bývá čitelnější bez něj, hodí se u větších žetonů." />
            <div className="zp-nahledy" aria-label="Náhled žetonu">
              <div>
                <canvas ref={male} className="zp-mini" style={{ width: 64, height: 64 }} aria-hidden="true" />
                <small>na mapě (64 px)</small>
              </div>
              <div>
                <canvas ref={mini} className="zp-mini" style={{ width: 40, height: 40 }} aria-hidden="true" />
                <small>40 px</small>
              </div>
            </div>
          </div>
        </div>

        <div className="ov-dva">
          <button type="button" className="ov-tl" onClick={onZavrit}>
            Zrušit
          </button>
          <button type="button" className="ov-tl zlate" disabled={!obraz || uklada} onClick={() => void ulozit()}>
            {uklada ? 'Ukládám…' : 'Uložit žeton'}
          </button>
        </div>
      </div>
    </Sheet>
  );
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
      .catch(() => {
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
    } catch {
      setChyba('Další položky se nepodařilo načíst.');
    }
  };

  return (
    <div className="zp-knihovna">
      <input type="search" value={hledej} onChange={(e) => setHledej(e.target.value)} placeholder="Hledat v knihovně žetonů…" aria-label="Hledat v knihovně žetonů" autoCapitalize="off" />
      {chyba && <p className="zp-chyba">{chyba}</p>}
      {nacita && <p className="ov-prazdno">Načítám…</p>}
      {!nacita && !polozky.length && !chyba && <p className="ov-prazdno">Nic nenalezeno.</p>}
      <div className="npc-paleta zp-paleta">
        {polozky.map((p) => (
          <button key={p.id} type="button" className="npc-paleta-pol" title={p.nazev} aria-label={p.nazev} onClick={() => onVyber(p.url)}>
            <img src={p.nahled ?? p.url} alt="" loading="lazy" draggable={false} />
          </button>
        ))}
      </div>
      {polozky.length < celkem && (
        <button type="button" className="ov-tl siroke" onClick={() => void dalsi()}>
          Zobrazit další ({celkem - polozky.length})
        </button>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ pole do formuláře hráče */

/** Kulatý náhled žetonu hráče (bez obrázku barevný kruh s iniciálou). */
export function ZetonNahled({ zeton, barva, nazev, velikost = 40 }: { zeton?: string | null; barva: string; nazev: string; velikost?: number }) {
  return zeton ? (
    <img className="hr-zeton-obr" src={zeton} alt="" draggable={false} style={{ width: velikost, height: velikost }} />
  ) : (
    <span className="hr-zeton-obr bez" aria-hidden="true" style={{ width: velikost, height: velikost, background: barva, fontSize: velikost * 0.42 }}>
      {inicialy(nazev).slice(0, 2)}
    </span>
  );
}

/** Pole „Žeton postavy“ s náhledem a tlačítkem, které otevře tvorbu žetonu. */
export function PoleZetonu({
  c,
  jmeno,
  postava,
  barva,
  zeton,
  portret,
  onZmena,
}: {
  c: Ctx;
  jmeno: string;
  postava: string;
  barva: string;
  zeton: string | null;
  portret: string | null;
  onZmena: (v: { zeton: string | null; portret: string | null }) => void;
}) {
  const [otevreno, setOtevreno] = useState(false);
  const nazev = postava.trim() || jmeno.trim() || 'Hráč';
  return (
    <div className="ov-pole hr-pole-zetonu">
      <span>Žeton postavy</span>
      <div className="hr-pole-zetonu-radek">
        <ZetonNahled zeton={zeton} barva={barva} nazev={nazev} velikost={56} />
        <div className="hr-pole-zetonu-tl">
          <button type="button" className="ov-tl" onClick={() => setOtevreno(true)}>
            {zeton ? 'Upravit žeton' : 'Vytvořit žeton'}
          </button>
          {zeton && (
            <button type="button" className="ov-tl nebezpecne" onClick={() => onZmena({ zeton: null, portret })}>
              Odebrat
            </button>
          )}
        </div>
      </div>
      {otevreno &&
        createPortal(
        <ZetonPostavy
          c={c}
          jmeno={jmeno}
          postava={postava}
          barva={barva}
          zeton={zeton}
          portret={portret}
          onZavrit={() => setOtevreno(false)}
          onHotovo={(v) => {
            setOtevreno(false);
            onZmena({ zeton: v.zeton, portret: v.portret ?? portret });
          }}
        />,
          document.body,
        )}
    </div>
  );
}
