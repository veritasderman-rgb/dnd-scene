import { zmensitObrazek } from '../obrazky';

export function nazevZeSouboru(f: File, vychozi = 'Bez názvu') {
  const n = f.name.replace(/\.[a-z0-9]+$/i, '').replace(/[-_]+/g, ' ').trim();
  return (n || vychozi).slice(0, 120);
}

function nacistObrazek(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const i = new Image();
    i.onload = () => resolve(i);
    i.onerror = () => reject(new Error('Obrázek se nepodařilo načíst'));
    i.src = url;
  });
}

/**
 * Obrázek žetonu: malé PNG/WebP (≤ 1 MB) se nahraje tak, jak je. Cokoli jiného (velké soubory, JPEG, GIF, SVG)
 * se vykreslí do max. 512 px jako PNG – průhlednost zůstane zachovaná (server SVG nepřijímá).
 */
export async function pripravitObrazekZetonu(f: File): Promise<Blob> {
  if ((f.type === 'image/png' || f.type === 'image/webp') && f.size <= 1_000_000) return f;
  const url = URL.createObjectURL(f);
  try {
    const img = await nacistObrazek(url);
    const w0 = img.naturalWidth || 512;
    const h0 = img.naturalHeight || 512;
    const m = Math.min(1, 512 / Math.max(w0, h0));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w0 * m));
    c.height = Math.max(1, Math.round(h0 * m));
    const ctx = c.getContext('2d');
    if (!ctx) throw new Error('Plátno není k dispozici');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/png'));
    if (blob && blob.size <= 4_000_000) return blob;
  } catch {
    /* zkusíme JPEG přes společný pomocník */
  } finally {
    URL.revokeObjectURL(url);
  }
  return (await zmensitObrazek(f, 512)).blob;
}

export function noveId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  } catch { // crypto.randomUUID není všude dostupné, stačí náhradní ID
    /* nezabezpečený kontext (http v síti) */
  }
  return 'z' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}
