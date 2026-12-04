/** Kalendář Harptos (Forgotten Realms): 12 měsíců po 30 dnech + svátky mezi nimi. */
export const MESICE_HARPTOS: { nazev: string; cesky: string; prezdivka: string; rocniDoba: 'zima' | 'jaro' | 'leto' | 'podzim' }[] = [
  { nazev: 'Hammer', cesky: 'Kladivo', prezdivka: 'Hluboká zima', rocniDoba: 'zima' },
  { nazev: 'Alturiak', cesky: 'Alturiak', prezdivka: 'Spár zimy', rocniDoba: 'zima' },
  { nazev: 'Ches', cesky: 'Ches', prezdivka: 'Spár západů slunce', rocniDoba: 'jaro' },
  { nazev: 'Tarsakh', cesky: 'Tarsakh', prezdivka: 'Spár bouří', rocniDoba: 'jaro' },
  { nazev: 'Mirtul', cesky: 'Mirtul', prezdivka: 'Tání', rocniDoba: 'jaro' },
  { nazev: 'Kythorn', cesky: 'Kythorn', prezdivka: 'Čas květů', rocniDoba: 'leto' },
  { nazev: 'Flamerule', cesky: 'Flamerule', prezdivka: 'Letní žár', rocniDoba: 'leto' },
  { nazev: 'Eleasis', cesky: 'Eleasis', prezdivka: 'Vysoké slunce', rocniDoba: 'leto' },
  { nazev: 'Eleint', cesky: 'Eleint', prezdivka: 'Vadnutí', rocniDoba: 'podzim' },
  { nazev: 'Marpenoth', cesky: 'Marpenoth', prezdivka: 'Opad listí', rocniDoba: 'podzim' },
  { nazev: 'Uktar', cesky: 'Uktar', prezdivka: 'Hnití', rocniDoba: 'podzim' },
  { nazev: 'Nightal', cesky: 'Nightal', prezdivka: 'Pozvolný sestup', rocniDoba: 'zima' },
];

/** Svátek, který následuje po daném měsíci (index měsíce → název). Shieldmeet jen v přestupném roce (každý 4.) po Midsummer. */
export const SVATKY_HARPTOS: Record<number, string> = {
  0: 'Midwinter (Slunovrat)',
  3: 'Greengrass (Zelená tráva)',
  6: 'Midsummer (Letnice)',
  8: 'Highharvestide (Dožínky)',
  10: 'Feast of the Moon (Svátek měsíce)',
};

export function jePrestupny(rokDR: number) {
  return rokDR % 4 === 0;
}

export function popisData(rok: number, mesic: number, den: number, svatek: string | null) {
  if (svatek) return `${svatek}, ${rok} DR`;
  const m = MESICE_HARPTOS[((mesic % 12) + 12) % 12];
  return `${den}. ${m.nazev} (${m.prezdivka}), ${rok} DR`;
}

/** Denní doba podle hodiny. */
export function denniDoba(hodina: number): 'noc' | 'svitani' | 'den' | 'soumrak' {
  const h = ((hodina % 24) + 24) % 24;
  if (h < 5 || h >= 21) return 'noc';
  if (h < 7) return 'svitani';
  if (h < 19) return 'den';
  return 'soumrak';
}

/** Doporučená tma (0–0.9) pro automatické světlo podle hodiny – plynulé přechody za svítání a soumraku. */
export function tmaPodleHodiny(hodina: number): number {
  const h = ((hodina % 24) + 24) % 24;
  if (h >= 7 && h < 19) return 0;
  if (h >= 21 || h < 5) return 0.7;
  if (h >= 5 && h < 7) return 0.7 * (1 - (h - 5) / 2);
  return 0.7 * ((h - 19) / 2);
}
