/**
 * Sdílená mezipaměť obrázků pro plátno mapy. crossOrigin se schválně NEnastavuje:
 * pixely z plátna nikdy nečteme a úložiště nemá CORS hlavičky.
 * SVG (často jen s viewBox, bez vlastní velikosti) se jednou vykreslí do plátna 512 px,
 * aby šly spolehlivě ořezávat a škálovat.
 */

export interface Kreslitelny {
  zdroj: CanvasImageSource;
  w: number;
  h: number;
}

interface Zaznam {
  img: HTMLImageElement;
  stav: 'nacita' | 'ok' | 'chyba';
  hotovy: Kreslitelny | null;
}

const cache = new Map<string, Zaznam>();
const posluchaci = new Set<() => void>();

function oznamit() {
  for (const p of posluchaci) {
    try {
      p();
    } catch (err) { console.warn('Posluchač načtení obrázku selhal', err); }
  }
}

function jeSvg(url: string) {
  return /\.svg(\?|#|$)/i.test(url) || url.startsWith('data:image/svg');
}

function pripravit(url: string, img: HTMLImageElement): Kreslitelny {
  const nw = img.naturalWidth;
  const nh = img.naturalHeight;
  if (!jeSvg(url) && nw > 0 && nh > 0) return { zdroj: img, w: nw, h: nh };
  const max = 512;
  const m = nw > 0 && nh > 0 ? max / Math.max(nw, nh) : 1;
  const w = nw > 0 && nh > 0 ? Math.max(1, Math.round(nw * m)) : max;
  const h = nw > 0 && nh > 0 ? Math.max(1, Math.round(nh * m)) : max;
  try {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    if (!ctx) return { zdroj: img, w, h };
    ctx.drawImage(img, 0, 0, w, h);
    return { zdroj: c, w, h };
  } catch { // zmenšení je jen optimalizace, použije se originál
    return { zdroj: img, w, h };
  }
}

/** Vrátí načtený obrázek k vykreslení, nebo null (a začne ho načítat; po načtení zavolá posluchače). */
export function obrazek(url: string | null | undefined): Kreslitelny | null {
  if (!url) return null;
  let z = cache.get(url);
  if (!z) {
    const img = new Image();
    img.decoding = 'async';
    z = { img, stav: 'nacita', hotovy: null };
    cache.set(url, z);
    const zaznam = z;
    img.onload = () => {
      zaznam.hotovy = pripravit(url, img);
      zaznam.stav = 'ok';
      oznamit();
    };
    img.onerror = () => {
      zaznam.stav = 'chyba';
      oznamit();
    };
    img.src = url;
  }
  return z.stav === 'ok' ? z.hotovy : null;
}

export function stavObrazku(url: string): Zaznam['stav'] | 'nic' {
  return cache.get(url)?.stav ?? 'nic';
}

/** Přihlásí se k odběru „nějaký obrázek se načetl“. Vrací odhlášení. */
export function priNacteni(fn: () => void): () => void {
  posluchaci.add(fn);
  return () => {
    posluchaci.delete(fn);
  };
}
