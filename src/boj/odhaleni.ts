import type { PolozkaIniciativy, Token } from '../types';

/** Nepřítel je před hráči skrytý, když je skrytá jeho položka v iniciativě, nebo žeton na mapě. */
export function jeSkrytyNepritel(p: PolozkaIniciativy | null | undefined, t: Token | null | undefined): boolean {
  if (p?.hrac || t?.kategorie === 'hrac') return false;
  return Boolean(p?.skryta || t?.skryty);
}

export const HINT_SKRYTI = 'Skrytí nepřátelé se na TV v iniciativě ukazují jako „???“ a na mapě nejsou vidět, dokud je neodhalíš.';

/** Odhalí zadané žetony a jejich položky v iniciativě (žetony i iniciativa zvlášť, aby TV ukázala obojí). */
export function odhalit(
  tokeny: Token[],
  polozky: PolozkaIniciativy[],
  kdo: { tokenId?: string | null; polozkaId?: string | null }[],
): { tokeny: Token[]; polozky: PolozkaIniciativy[] } {
  const tIds = new Set(kdo.map((k) => k.tokenId).filter((x): x is string => Boolean(x)));
  const pIds = new Set(kdo.map((k) => k.polozkaId).filter((x): x is string => Boolean(x)));
  // položka s žetonem se odhaluje i přes žeton, a naopak
  for (const p of polozky) if (pIds.has(p.id) && p.tokenId) tIds.add(p.tokenId);
  for (const p of polozky) if (p.tokenId && tIds.has(p.tokenId)) pIds.add(p.id);
  return {
    tokeny: tokeny.map((t) => (tIds.has(t.id) && t.skryty ? { ...t, skryty: false } : t)),
    polozky: polozky.map((p) => (pIds.has(p.id) && p.skryta ? { ...p, skryta: false } : p)),
  };
}
