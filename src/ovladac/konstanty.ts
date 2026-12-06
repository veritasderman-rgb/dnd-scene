import type { Reakce, SynthZvuk } from '../types';

export const SYNTH_ZVUKY: { klic: SynthZvuk; popisek: string }[] = [
  { klic: 'hrom', popisek: 'Hrom' },
  { klic: 'vybuch', popisek: 'Výbuch' },
  { klic: 'mec', popisek: 'Meč' },
  { klic: 'kouzlo', popisek: 'Kouzlo' },
  { klic: 'leceni', popisek: 'Léčení' },
  { klic: 'srdce', popisek: 'Srdce' },
  { klic: 'gong', popisek: 'Gong' },
  { klic: 'vitr', popisek: 'Vítr' },
  { klic: 'buben', popisek: 'Válečný buben' },
  { klic: 'zvon', popisek: 'Zvon' },
];

export type TypEfektu = NonNullable<Reakce['efekt']>;

export const EFEKTY_SEZNAM: { typ: TypEfektu; popisek: string; ikona: string }[] = [
  { typ: 'blesk', popisek: 'Blesk', ikona: 'blesk' },
  { typ: 'otres', popisek: 'Otřes', ikona: 'otres' },
  { typ: 'zasah', popisek: 'Zásah', ikona: 'zasah' },
  { typ: 'vybuch', popisek: 'Výbuch', ikona: 'vybuch' },
  { typ: 'kouzlo', popisek: 'Kouzlo', ikona: 'kouzlo' },
  { typ: 'leceni', popisek: 'Léčení', ikona: 'leceni' },
];

export function youtubeIdZTextu(t: string): string {
  const s = t.trim();
  const m = s.match(/(?:youtu\.be\/|[?&]v=|\/embed\/|\/shorts\/|\/live\/)([\w-]{11})/);
  if (m) return m[1];
  return s;
}
