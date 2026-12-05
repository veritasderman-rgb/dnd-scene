const LIMIT = 4 * 1024 * 1024;

interface Zdroj {
  w: number;
  h: number;
  kreslit: (ctx: CanvasRenderingContext2D, sw: number, sh: number) => void;
  zavrit: () => void;
}

async function nacist(file: File): Promise<Zdroj> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(file);
      return {
        w: bmp.width,
        h: bmp.height,
        kreslit: (ctx, sw, sh) => ctx.drawImage(bmp, 0, 0, sw, sh),
        zavrit: () => bmp.close?.(),
      };
    } catch {
      /* spadne na HTMLImageElement */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('Obrázek se nepodařilo načíst'));
      i.src = url;
    });
    return {
      w: img.naturalWidth,
      h: img.naturalHeight,
      kreslit: (ctx, sw, sh) => ctx.drawImage(img, 0, 0, sw, sh),
      zavrit: () => URL.revokeObjectURL(url),
    };
  } catch (e) {
    URL.revokeObjectURL(url);
    throw e;
  }
}

function naBlob(canvas: HTMLCanvasElement, kvalita: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) return resolve(b);
        try {
          const data = canvas.toDataURL('image/jpeg', kvalita).split(',')[1];
          const bin = atob(data);
          const pole = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) pole[i] = bin.charCodeAt(i);
          resolve(new Blob([pole], { type: 'image/jpeg' }));
        } catch (e) {
          reject(e);
        }
      },
      'image/jpeg',
      kvalita,
    );
  });
}

async function vykreslit(z: Zdroj, max: number, kvalita: number) {
  const meritko = Math.min(1, max / Math.max(z.w, z.h));
  const sirka = Math.max(1, Math.round(z.w * meritko));
  const vyska = Math.max(1, Math.round(z.h * meritko));
  const canvas = document.createElement('canvas');
  canvas.width = sirka;
  canvas.height = vyska;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Plátno není k dispozici');
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, sirka, vyska);
  z.kreslit(ctx, sirka, vyska);
  const blob = await naBlob(canvas, kvalita);
  canvas.width = canvas.height = 0;
  return { blob, sirka, vyska };
}

export async function zmensitObrazek(file: File, max = 2560): Promise<{ blob: Blob; sirka: number; vyska: number }> {
  const z = await nacist(file);
  try {
    let v = await vykreslit(z, max, 0.86);
    if (v.blob.size > LIMIT) v = await vykreslit(z, max, 0.75);
    if (v.blob.size > LIMIT) v = await vykreslit(z, Math.round(max * 0.8), 0.75);
    return v;
  } finally {
    z.zavrit();
  }
}

/**
 * Scéna pro televizi: až 3840 px na delší straně (ostré i na 4K přes HDMI), pořád do 4 MB.
 * Nejdřív se ubírá kvalita JPEGu, teprve potom rozlišení. Menší obrázky se nezvětšují.
 */
export async function zmensitScenu(file: File): Promise<{ blob: Blob; sirka: number; vyska: number }> {
  const z = await nacist(file);
  try {
    const stupne: [number, number][] = [
      [3840, 0.9],
      [3840, 0.84],
      [3840, 0.78],
      [3840, 0.72],
      [3200, 0.8],
      [2560, 0.8],
      [2560, 0.7],
      [2048, 0.7],
    ];
    let v: Awaited<ReturnType<typeof vykreslit>> | null = null;
    for (const [max, kvalita] of stupne) {
      v = await vykreslit(z, max, kvalita);
      if (v.blob.size <= LIMIT) return v;
    }
    return v!;
  } finally {
    z.zavrit();
  }
}
