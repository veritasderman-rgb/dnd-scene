/** Společné pomůcky pro canvas: sprity a změna velikosti s ohledem na devicePixelRatio. */

export function noveCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/** Měkká kulatá záře předrenderovaná do spritu. */
export function spriteGlow(size: number, stops: Array<[number, string]>): HTMLCanvasElement {
  const c = noveCanvas(size, size);
  const g = c.getContext('2d')!;
  const r = size / 2;
  const grad = g.createRadialGradient(r, r, 0, r, r, r);
  for (const [o, col] of stops) grad.addColorStop(o, col);
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return c;
}

/** Nejvýš tolik pixelů plátna (≈ 4K) – ostrý obraz i na 4K televizi, ale bez zbytečné zátěže nad ni. */
export const MAX_PIXELU = 3840 * 2160;

/**
 * Nastaví vnitřní rozlišení plátna podle CSS velikosti × devicePixelRatio (ostré na HiDPI / 4K),
 * nejvýš `maxDpr` a nejvýš `maxPixelu` pixelů celkem.
 */
export function zmerPlatno(canvas: HTMLCanvasElement, maxDpr = 2, maxPixelu = MAX_PIXELU) {
  const w = canvas.clientWidth || window.innerWidth;
  const h = canvas.clientHeight || window.innerHeight;
  const strop = Math.sqrt(maxPixelu / Math.max(1, w * h));
  const dpr = Math.max(0.5, Math.min(window.devicePixelRatio || 1, maxDpr, strop));
  const pw = Math.round(w * dpr);
  const ph = Math.round(h * dpr);
  if (canvas.width !== pw || canvas.height !== ph) {
    canvas.width = pw;
    canvas.height = ph;
  }
  return { w, h, dpr };
}

/**
 * Zavolá `f`, když se změní devicePixelRatio – např. když okno přetáhneš z notebooku na televizi
 * (jiné měřítko obrazovky) nebo změníš přiblížení. Vrací funkci pro odhlášení.
 */
export function naZmenuDpr(f: () => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => undefined;
  let mq: MediaQueryList | null = null;
  let zruseno = false;
  const prihlasit = () => {
    if (zruseno) return;
    mq = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
    mq.addEventListener('change', zmena, { once: true });
  };
  const zmena = () => {
    f();
    prihlasit();
  };
  prihlasit();
  return () => {
    zruseno = true;
    mq?.removeEventListener('change', zmena);
  };
}
