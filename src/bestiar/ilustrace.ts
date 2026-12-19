import seznam from './ilustrace.json';

/**
 * Ilustrace bestií z bestiáře (SRD a otevřené knihy). Obrázky jsou statické soubory v public/bestiar:
 *   /bestiar/portret/<klic>.webp  (portrét 768 px)
 *   /bestiar/zeton/<klic>.webp    (kulatý žeton 256 px s průhledným okolím)
 * Seznam klíčů, které ilustraci mají, je v ilustrace.json (generuje se při přidání obrázků).
 */
const MAPA = seznam as Record<string, { varianta?: string }>;

export interface IlustraceBestie {
  portret: string;
  zeton: string;
}

export function ilustraceBestie(klic: string | null | undefined): IlustraceBestie | null {
  if (!klic || !MAPA[klic]) return null;
  return { portret: `/bestiar/portret/${klic}.webp`, zeton: `/bestiar/zeton/${klic}.webp` };
}

export const zetonBestie = (klic: string | null | undefined) => ilustraceBestie(klic)?.zeton ?? null;
