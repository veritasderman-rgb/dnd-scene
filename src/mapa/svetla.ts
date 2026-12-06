/** Předvolby světla, které žeton nese (stopy: jasné + šeré). */
export const SVETLA: { nazev: string; svetlo: { jasne: number; sere: number } | null }[] = [
  { nazev: 'Žádné', svetlo: null },
  { nazev: 'Svíčka', svetlo: { jasne: 5, sere: 5 } },
  { nazev: 'Pochodeň', svetlo: { jasne: 20, sere: 20 } },
  { nazev: 'Lucerna', svetlo: { jasne: 30, sere: 30 } },
  { nazev: 'Kouzlo Světlo', svetlo: { jasne: 20, sere: 20 } },
];

/** Index předvolby odpovídající světlu žetonu (−1 = vlastní hodnoty). */
export function indexSvetla(s: { jasne: number; sere: number } | null | undefined): number {
  return SVETLA.findIndex((x) => (x.svetlo ? Boolean(s) && x.svetlo.jasne === s!.jasne && x.svetlo.sere === s!.sere : !s));
}
