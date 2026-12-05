/**
 * Pohyb hráče v bojovém režimu: kdo je na tahu, kolik políček zbývá, je žeton zamčený?
 * Čisté funkce, počítá se z dat, která hráč dostává pollingem (stav, mapa, hráči).
 */
import { VYCHOZI_RYCHLOST, maxPohyb, metryText, novyTah } from '../boj/vzdalenost';
import type { Mapa, Stav, TahBoje, Token } from '../types';
import type { Ja } from './pomocne';
import { jeMojePolozka, poliText, stavIniciativy } from './pomocne';

export interface PohybHrace {
  /** jsem na tahu (a mám žeton na mapě) */
  naTahu: boolean;
  /** žeton, který se na tahu hýbe */
  tokenId: string | null;
  /** tah platný pro mě (nebo zatím jen odhad: nový tah od aktuální pozice) */
  tah: TahBoje | null;
  /** rychlost ve stopách */
  rychlost: number;
  maxPolicek: number;
  ujito: number;
  zbyva: number;
  hlidat: Stav['boj']['pravidla']['hlidatPohyb'];
  diagonaly: Stav['boj']['pravidla']['diagonaly'];
  /** žeton je zamčený: hráči smí jen na svém tahu a teď nejsem na řadě */
  zamknuto: boolean;
  /** kdo je na tahu (u skryté položky „???“) */
  kdoNaTahu: string | null;
}

/** Text „2 pole · 3 m“ pro zbývající pohyb. */
export function zbyvaText(zbyva: number, stopy: number): string {
  const z = Math.max(0, zbyva);
  return `${poliText(z)} · ${metryText(z * stopy)}`;
}

export function spocitatPohyb(stav: Stav, mapa: Mapa | null, ja: Ja, moje: Token[], rychlostHrace: number | null | undefined): PohybHrace {
  const ini = stav.iniciativa;
  const pravidla = stav.boj.pravidla;
  const { aktualni } = stavIniciativy(ini);
  const mojeIds = new Set(moje.map((t) => t.id));
  const naTahuJa = Boolean(ini.zapnuta && aktualni && !aktualni.skryta && jeMojePolozka(aktualni, ja, mojeIds));
  const zamknuto = Boolean(ini.zapnuta && pravidla.hraciJenNaTahu && !naTahuJa);
  const zaklad = {
    hlidat: pravidla.hlidatPohyb,
    diagonaly: pravidla.diagonaly,
    zamknuto,
    kdoNaTahu: aktualni ? (aktualni.skryta ? '???' : aktualni.nazev) : null,
  };
  const prazdne: PohybHrace = { ...zaklad, naTahu: false, tokenId: null, tah: null, rychlost: Number(rychlostHrace) || VYCHOZI_RYCHLOST, maxPolicek: 0, ujito: 0, zbyva: 0 };
  if (!naTahuJa || !aktualni || !mapa) return prazdne;
  const token = moje.find((t) => t.id === aktualni.tokenId) ?? moje.find((t) => !t.mrtvy && !t.skryty) ?? null;
  if (!token) return prazdne;
  const ulozeny = stav.boj.tah;
  const tah = ulozeny && ulozeny.polozkaId === aktualni.id && ulozeny.tokenId === token.id ? ulozeny : novyTah(aktualni.id, token);
  const rychlost = Number(token.rychlost) || Number(rychlostHrace) || VYCHOZI_RYCHLOST;
  const max = maxPohyb(rychlost, mapa.mrizka, tah);
  return { ...zaklad, naTahu: true, tokenId: token.id, tah, rychlost, maxPolicek: max, ujito: tah.ujito, zbyva: max - tah.ujito };
}
