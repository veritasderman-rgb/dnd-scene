import type { Iniciativa, Odpocet, Token } from '../types';

/** Co se má při ukončení souboje uklidit. */
export interface VolbyUkonceni {
  /** vymazat pořadí iniciativy (jinak se jen vypne a schová) */
  vymazatIniciativu: boolean;
  /** při mazání ponechat v seznamu hráče (pro příští boj) */
  ponechatHrace: boolean;
  /** odstranit z mapy poražené nepřátele (mrtvé) */
  mrtveZMapy: boolean;
  /** odstranit z mapy všechny nepřátele, i živé (utekli, boj skončil jinak) */
  vsechnyNeprateleZMapy: boolean;
  /** smazat odpočty v kolech (efekty kouzel apod.) */
  smazatOdpocty: boolean;
  /** sundat ze žetonů bojové stavy (omráčení, koncentrace, ležící…) – zranění, bezvědomí, otrava a vyčerpání zůstanou */
  sundatBojoveStavy: boolean;
}

export const VYCHOZI_VOLBY: VolbyUkonceni = {
  vymazatIniciativu: true,
  ponechatHrace: false,
  mrtveZMapy: true,
  vsechnyNeprateleZMapy: false,
  smazatOdpocty: true,
  sundatBojoveStavy: true,
};

/** Stavy, které po boji ztrácejí smysl. Zranění, bezvědomí, otrava, zkamenění a vyčerpání trvají dál. */
export const BOJOVE_STAVY = new Set([
  'omraceny', 'zmameny', 'vystraseny', 'paralyzovany', 'zadrzeny', 'uchopeny', 'lezici', 'oslepeny', 'ohluchly',
  'neviditelny', 'neschopny', 'koncentrace', 'pozehnany', 'proklety', 'horici', 'oznaceny',
]);

export const jeMrtvy = (t: Token) => t.mrtvy || (t.stavy ?? []).includes('mrtvy');

/** Nová iniciativa po ukončení boje. */
export function ukoncitIniciativu(ini: Iniciativa, v: VolbyUkonceni): Iniciativa {
  if (!v.vymazatIniciativu) return { ...ini, zapnuta: false };
  const polozky = v.ponechatHrace ? ini.polozky.filter((p) => p.hrac).map((p) => ({ ...p, hodnota: 0 })) : [];
  return { ...ini, zapnuta: false, kolo: 1, naTahu: 0, polozky };
}

/** Úklid žetonů na mapě. Vrací nové žetony a počty pro souhrn. */
export function ukoncitNaMape(tokeny: Token[], v: VolbyUkonceni): { tokeny: Token[]; odebrano: number; stavySundany: number } {
  let odebrano = 0;
  let stavySundany = 0;
  const vysledek: Token[] = [];
  for (const t of tokeny) {
    const nepritel = t.kategorie === 'nepritel';
    if (nepritel && (v.vsechnyNeprateleZMapy || (v.mrtveZMapy && jeMrtvy(t)))) {
      odebrano += 1;
      continue;
    }
    if (v.sundatBojoveStavy && t.stavy?.some((s) => BOJOVE_STAVY.has(s))) {
      stavySundany += 1;
      vysledek.push({ ...t, stavy: t.stavy.filter((s) => !BOJOVE_STAVY.has(s)) });
    } else vysledek.push(t);
  }
  return { tokeny: vysledek, odebrano, stavySundany };
}

/** Odpočty po boji: buď všechny pryč, nebo jen ty navázané na odebrané žetony. */
export function ukoncitOdpocty(odpocty: Odpocet[], v: VolbyUkonceni, zbyleTokeny: Set<string> | null): Odpocet[] {
  if (v.smazatOdpocty) return [];
  if (!zbyleTokeny) return odpocty;
  return odpocty.filter((o) => !o.tokenId || zbyleTokeny.has(o.tokenId));
}

/**
 * Kdo padl v právě končícím boji: nepřátelé z iniciativy, jejichž žeton je mrtvý (nebo položka bez žetonu má 0 HP).
 * Mrtvé žetony, které v iniciativě nejsou (zůstaly ležet z dřívějších bojů), se nepočítají.
 */
export function padliVBoji(ini: Iniciativa, tokeny: Token[]): string[] {
  const podleId = new Map(tokeny.map((t) => [t.id, t]));
  const padli: string[] = [];
  for (const p of ini.polozky) {
    if (p.hrac) continue;
    const t = p.tokenId ? podleId.get(p.tokenId) : undefined;
    const padl = t ? t.kategorie !== 'hrac' && (jeMrtvy(t) || (t.hp != null && t.hp <= 0)) : p.hp != null && p.hp <= 0;
    if (padl) padli.push(t?.nazev || p.nazev);
  }
  return padli;
}

/** Krátký souhrn do deníku. */
export function souhrnBoje(ini: Iniciativa, mrtvi: string[]): string {
  const kola = ini.kolo;
  const casti = [`Boj skončil po ${kola} ${kola === 1 ? 'kole' : 'kolech'}`];
  if (mrtvi.length) casti.push(`poraženi: ${mrtvi.join(', ')}`);
  return casti.join(' – ') + '.';
}
