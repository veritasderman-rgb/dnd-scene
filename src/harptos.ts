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

export interface DatumHarptos {
  rok: number;
  mesic: number;
  den: number;
  svatek: string | null;
}

export const SHIELDMEET = 'Shieldmeet (Setkání štítů)';

export function mesicSvatku(svatek: string): number {
  if (svatek === SHIELDMEET) return 6;
  const e = Object.entries(SVATKY_HARPTOS).find(([, n]) => n === svatek || n.split(' ')[0] === svatek.split(' ')[0]);
  return e ? Number(e[0]) : 0;
}

/** Posune datum o jeden den dopředu. */
export function denDopredu<T extends DatumHarptos>(t: T): T {
  if (t.svatek) {
    if (t.svatek.startsWith('Midsummer') && jePrestupny(t.rok)) return { ...t, svatek: SHIELDMEET, mesic: 6 };
    const m = mesicSvatku(t.svatek) + 1;
    return m > 11 ? { ...t, svatek: null, mesic: 0, den: 1, rok: t.rok + 1 } : { ...t, svatek: null, mesic: m, den: 1 };
  }
  if (t.den < 30) return { ...t, den: t.den + 1 };
  if (SVATKY_HARPTOS[t.mesic]) return { ...t, svatek: SVATKY_HARPTOS[t.mesic] };
  if (t.mesic >= 11) return { ...t, mesic: 0, den: 1, rok: t.rok + 1 };
  return { ...t, mesic: t.mesic + 1, den: 1 };
}

/** Posune datum o celé dny dopředu. */
export function posunoutDatum<T extends DatumHarptos>(t: T, dnu: number): T {
  let r = t;
  for (let i = 0; i < dnu; i++) r = denDopredu(r);
  return r;
}

/** Pořadové číslo dne (svátky mezi měsíci jsou samostatné dny) – pro počítání, kolik dní uběhlo mezi dvěma daty. */
export function poradiDne(c: DatumHarptos): number {
  const prestupny = jePrestupny(c.rok);
  // dny celých předchozích let; přestupné jsou roky dělitelné čtyřmi
  let dnu = c.rok * 365 + Math.floor((c.rok + 3) / 4);
  let mesic = Math.min(11, Math.max(0, c.mesic));
  let denVMesici = Math.min(30, Math.max(1, c.den));
  if (c.svatek) {
    mesic = mesicSvatku(c.svatek);
    denVMesici = c.svatek === SHIELDMEET ? 32 : 31;
  }
  for (let m = 0; m < mesic; m++) dnu += 30 + (SVATKY_HARPTOS[m] ? 1 : 0) + (m === 6 && prestupny ? 1 : 0);
  return dnu + denVMesici - 1;
}
