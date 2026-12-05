import type { Iniciativa, Mapa, PolozkaIniciativy, Token } from './types';

/**
 * Elegantní odečítání životů: hráči házejí fyzicky, PJ rozhodne zásah a zadá číslo.
 * Cíl je žeton na aktivní mapě (HP na žetonu) nebo položka iniciativy bez žetonu (HP na položce).
 */
export type CilZraneni = { druh: 'token'; tokenId: string } | { druh: 'iniciativa'; polozkaId: string };

export interface VolbyZraneni {
  /** kladné = léčení, záporné = zranění */
  zmena: number;
  /** poloviční zranění (odolnost / úspěšná záchrana), zaokrouhleno dolů */
  polovina?: boolean;
  /** dočasné HP se ignorují (zjednodušení) */
  kdo?: string | null;
}

export interface VysledekZraneni {
  /** nové pole žetonů, pokud se měnil žeton (pošli přes api.zmenitMapu) */
  tokeny: Token[] | null;
  /** nová iniciativa, pokud se měnila položka (pošli přes api.zmenitStav) */
  iniciativa: Iniciativa | null;
  /** text do deníku, např. „Turgen → Skřet 2: −8 HP (zbývá 4/12)“ */
  zapis: string;
  /** cíl klesl na 0 HP */
  padl: boolean;
  /** cíl je hráč (kategorie 'hrac' nebo položka.hrac) – na 0 HP bezvědomí a záchrany místo smrti */
  hrac: boolean;
  /** hodnoty pro tlačítko Zpět */
  predtim: { hp: number | null };
  nove: { hp: number | null; hpMax: number | null };
}

function upravitHp(hp: number | null | undefined, hpMax: number | null | undefined, zmena: number) {
  const max = hpMax ?? null;
  const puvodni = hp ?? max ?? 0;
  let nove = puvodni + zmena;
  if (max != null) nove = Math.min(max, nove);
  nove = Math.max(0, nove);
  return { puvodni, nove, max };
}

export function aplikovatZraneni(
  mapa: Mapa | null,
  iniciativa: Iniciativa,
  cil: CilZraneni,
  volby: VolbyZraneni,
): VysledekZraneni | null {
  const zmena = volby.polovina && volby.zmena < 0 ? -Math.floor(Math.abs(volby.zmena) / 2) : volby.zmena;
  const znak = zmena < 0 ? `−${Math.abs(zmena)}` : `+${zmena}`;
  const kdo = volby.kdo ? `${volby.kdo} → ` : '';

  if (cil.druh === 'token') {
    if (!mapa) return null;
    const t = mapa.tokeny.find((x) => x.id === cil.tokenId);
    if (!t) return null;
    const { puvodni, nove, max } = upravitHp(t.hp, t.hpMax, zmena);
    const hrac = t.kategorie === 'hrac';
    const stavy = new Set(t.stavy ?? []);
    if (nove <= 0) {
      if (hrac) stavy.add('bezvedomi');
    } else {
      stavy.delete('bezvedomi');
    }
    const tokeny = mapa.tokeny.map((x) =>
      x.id === t.id ? { ...x, hp: nove, hpMax: max ?? x.hpMax ?? null, stavy: [...stavy], mrtvy: !hrac && nove <= 0 ? true : nove > 0 ? false : x.mrtvy } : x,
    );
    return {
      tokeny,
      iniciativa: null,
      zapis: `${kdo}${t.nazev}: ${znak} HP${volby.polovina ? ' (polovina)' : ''} → ${nove}${max != null ? `/${max}` : ''}${nove <= 0 ? (hrac ? ' – v bezvědomí' : ' – padl') : ''}`,
      padl: puvodni > 0 && nove <= 0,
      hrac,
      predtim: { hp: t.hp ?? null },
      nove: { hp: nove, hpMax: max },
    };
  }

  const p = iniciativa.polozky.find((x) => x.id === cil.polozkaId);
  if (!p) return null;
  const { puvodni, nove, max } = upravitHp(p.hp, p.hpMax, zmena);
  const polozky: PolozkaIniciativy[] = iniciativa.polozky.map((x) =>
    x.id === p.id ? { ...x, hp: nove, hpMax: max ?? x.hpMax ?? null, smrt: p.hrac && nove <= 0 ? x.smrt ?? { uspechy: 0, neuspechy: 0 } : nove > 0 ? null : x.smrt } : x,
  );
  return {
    tokeny: null,
    iniciativa: { ...iniciativa, polozky },
    zapis: `${kdo}${p.nazev}: ${znak} HP${volby.polovina ? ' (polovina)' : ''} → ${nove}${max != null ? `/${max}` : ''}${nove <= 0 ? (p.hrac ? ' – v bezvědomí' : ' – padl') : ''}`,
    padl: puvodni > 0 && nove <= 0,
    hrac: p.hrac,
    predtim: { hp: p.hp ?? null },
    nove: { hp: nove, hpMax: max },
  };
}

/** Kdo je právě na tahu (pro text „X → Y“). */
export function naTahu(iniciativa: Iniciativa, serazene: PolozkaIniciativy[]): PolozkaIniciativy | null {
  if (!iniciativa.zapnuta || !serazene.length) return null;
  return serazene[Math.min(iniciativa.naTahu, serazene.length - 1)] ?? null;
}
