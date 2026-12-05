import { api } from '../api';

/**
 * Nastaví obrázek všem žetonům daného nepřítele na zadaných mapách (každá mapa se načte čerstvá, aby se nepřepsaly cizí změny).
 * Vrací počet změněných žetonů a map.
 */
export async function nastavitObrazekZetonuNepritele(mapy: { id: number }[], nepritelId: number, url: string): Promise<{ mapy: number; zetony: number }> {
  let pocetMap = 0;
  let pocetZetonu = 0;
  for (const m of mapy) {
    const mapa = await api.mapa(m.id);
    const dotcene = mapa.tokeny.filter((t) => t.nepritelId === nepritelId && t.obrazek !== url);
    if (!dotcene.length) continue;
    await api.zmenitMapu(m.id, { tokeny: mapa.tokeny.map((t) => (t.nepritelId === nepritelId ? { ...t, obrazek: url } : t)) });
    pocetMap++;
    pocetZetonu += dotcene.length;
  }
  return { mapy: pocetMap, zetony: pocetZetonu };
}
