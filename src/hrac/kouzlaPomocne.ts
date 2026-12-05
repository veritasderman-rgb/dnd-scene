import type { Kouzlo } from '../types';

/** Barvy škol magie (české názvy ze SRD seedu) – pro karty kouzel na TV i v mobilu. */
export const BARVY_SKOL: Record<string, string> = {
  Iluze: '#a78bfa',
  Nekromancie: '#7ddc7a',
  Odvrhávání: '#60a5fa',
  Očarování: '#f472b6',
  Přeměňování: '#f5a524',
  Vyvolávání: '#2dd4bf',
  Věštění: '#e2e8f0',
  Zaklínání: '#fb6a4a',
};

export function barvaSkoly(skola: string | null | undefined) {
  return (skola && BARVY_SKOL[skola]) || '#d4a54a';
}

export function urovenText(u: number) {
  return u === 0 ? 'Trik' : `${u}. úroveň`;
}

export function urovenSkola(k: Pick<Kouzlo, 'uroven' | 'skola'>) {
  return `${urovenText(k.uroven)}${k.skola ? ` · ${k.skola}` : ''}`;
}

const JEDNOTKY: [RegExp, (n: number) => string][] = [
  [/\b(\d+)\s*(?:minutes?)\b/gi, (n) => `${n} ${n === 1 ? 'minuta' : n < 5 ? 'minuty' : 'minut'}`],
  [/\b(\d+)\s*(?:hours?)\b/gi, (n) => `${n} ${n === 1 ? 'hodina' : n < 5 ? 'hodiny' : 'hodin'}`],
  [/\b(\d+)\s*(?:days?)\b/gi, (n) => `${n} ${n === 1 ? 'den' : n < 5 ? 'dny' : 'dní'}`],
  [/\b(\d+)\s*(?:rounds?)\b/gi, (n) => `${n} ${n === 1 ? 'kolo' : n < 5 ? 'kola' : 'kol'}`],
];

/** Stručný český překlad doby sesílání z údajů SRD („action“, „1 minute“ …). Neznámé zůstane původně. */
export function sesilaniCz(s: string) {
  const t = (s || '').trim();
  if (!t) return '–';
  const nizke = t.toLowerCase();
  if (nizke === 'action') return 'akce';
  if (nizke === 'bonus action') return 'bonusová akce';
  if (nizke.startsWith('reaction')) return 'reakce';
  let r = t;
  for (const [re, f] of JEDNOTKY) r = r.replace(re, (_m, n) => f(Number(n)));
  return r;
}

export function dosahCz(s: string) {
  const t = (s || '').trim();
  if (!t) return '–';
  const nizke = t.toLowerCase();
  if (nizke === 'self') return 'na sebe';
  if (nizke === 'touch') return 'dotyk';
  if (nizke === 'sight') return 'dohled';
  if (nizke === 'unlimited') return 'neomezený';
  return t
    .replace(/\bSelf\b/g, 'na sebe')
    .replace(/(\d+)[- ]foot/gi, (_m, n) => `${n} ft`)
    .replace(/(\d+)\s*(?:feet|ft\.?)/gi, (_m, n) => `${n} ft (${Math.round(Number(n) * 0.3 * 10) / 10} m)`)
    .replace(/(\d+)\s*miles?/gi, (_m, n) => `${n} ${Number(n) === 1 ? 'míle' : 'mil'}`)
    .replace(/\bCone\b/gi, 'kužel')
    .replace(/\bLine\b/gi, 'čára')
    .replace(/\bSphere\b/gi, 'koule')
    .replace(/\bCube\b/gi, 'krychle')
    .replace(/\bEmanation\b/gi, 'aura')
    .replace(/\bCylinder\b/gi, 'válec');
}

export function trvaniCz(s: string, koncentrace = false) {
  const t = (s || '').trim();
  if (!t) return '–';
  const nizke = t.toLowerCase();
  if (nizke === 'instantaneous') return 'okamžité';
  if (nizke === 'until dispelled') return 'do zrušení';
  if (nizke === 'until dispelled or triggered') return 'do zrušení nebo spuštění';
  if (nizke === 'special') return 'zvláštní';
  let r = t.replace(/^concentration,?\s*/i, 'koncentrace, ').replace(/\bup to\b/gi, 'až').replace(/\bor\b/gi, 'nebo');
  for (const [re, f] of JEDNOTKY) r = r.replace(re, (_m, n) => f(Number(n)));
  if (koncentrace && !/koncentrace/i.test(r)) r = `koncentrace, ${r}`;
  return r;
}

/** Začátek popisu zkrácený na celé slovo (kvůli kartě na TV). */
export function ukazkaPopisu(popis: string, max = 220) {
  const t = (popis || '').replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const rez = t.slice(0, max);
  const mezera = rez.lastIndexOf(' ');
  return `${(mezera > max * 0.6 ? rez.slice(0, mezera) : rez).replace(/[\s,;:.-]+$/, '')}…`;
}
