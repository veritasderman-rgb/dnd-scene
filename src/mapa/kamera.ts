/** Kamera mapy: obrazovka = mapa × zoom + (x, y). Všechny souřadnice obrazovky jsou v CSS pixelech. */

export interface Kamera {
  zoom: number;
  x: number;
  y: number;
}

export interface Obdelnik {
  x: number;
  y: number;
  sirka: number;
  vyska: number;
}

export const MIN_ZOOM = 0.02;
export const MAX_ZOOM = 12;

export function naObrazovku(k: Kamera, mx: number, my: number): [number, number] {
  return [mx * k.zoom + k.x, my * k.zoom + k.y];
}

export function naMapu(k: Kamera, sx: number, sy: number): [number, number] {
  return [(sx - k.x) / k.zoom, (sy - k.y) / k.zoom];
}

/** Vměstná obdélník mapy do plochy w×h (s okrajem v CSS px), na střed. */
export function prizpusobit(r: Obdelnik, w: number, h: number, okraj = 0): Kamera {
  const sw = Math.max(1, w - okraj * 2);
  const sh = Math.max(1, h - okraj * 2);
  const zoom = Math.min(sw / Math.max(1, r.sirka), sh / Math.max(1, r.vyska));
  return {
    zoom,
    x: w / 2 - (r.x + r.sirka / 2) * zoom,
    y: h / 2 - (r.y + r.vyska / 2) * zoom,
  };
}

/** Přiblížení kolem bodu obrazovky (kurzoru). */
export function zoomKolem(k: Kamera, sx: number, sy: number, faktor: number): Kamera {
  const zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, k.zoom * faktor));
  const f = zoom / k.zoom;
  return { zoom, x: sx - (sx - k.x) * f, y: sy - (sy - k.y) * f };
}

/** Co je z mapy vidět na ploše w×h. */
export function viditelnyObdelnik(k: Kamera, w: number, h: number): Obdelnik {
  const [x, y] = naMapu(k, 0, 0);
  return { x, y, sirka: w / k.zoom, vyska: h / k.zoom };
}

/** Rozšíří obdélník kolem středu na daný poměr stran (výchozí 16:9), nic neořízne. */
export function napomer(r: Obdelnik, pomer = 16 / 9): Obdelnik {
  let { sirka, vyska } = r;
  if (sirka / vyska > pomer) vyska = sirka / pomer;
  else sirka = vyska * pomer;
  return { x: r.x + r.sirka / 2 - sirka / 2, y: r.y + r.vyska / 2 - vyska / 2, sirka, vyska };
}

/** Plynulé prolnutí kamer: střed lineárně, zoom logaritmicky (působí přirozeně). */
export function prolnoutKamery(a: Kamera, b: Kamera, t: number, w: number, h: number): Kamera {
  const acx = (w / 2 - a.x) / a.zoom;
  const acy = (h / 2 - a.y) / a.zoom;
  const bcx = (w / 2 - b.x) / b.zoom;
  const bcy = (h / 2 - b.y) / b.zoom;
  const zoom = Math.exp(Math.log(a.zoom) + (Math.log(b.zoom) - Math.log(a.zoom)) * t);
  // střed se pohybuje tak, aby se obraz při oddalování „neodsouval“ – vážíme podle převrácené hodnoty zoomu
  const wa = 1 / a.zoom;
  const wb = 1 / b.zoom;
  const wz = 1 / zoom;
  const u = Math.abs(wb - wa) < 1e-9 ? t : (wz - wa) / (wb - wa);
  const cx = acx + (bcx - acx) * u;
  const cy = acy + (bcy - acy) * u;
  return { zoom, x: w / 2 - cx * zoom, y: h / 2 - cy * zoom };
}

export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
