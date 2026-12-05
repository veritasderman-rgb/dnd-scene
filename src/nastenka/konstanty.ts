import type { CSSProperties } from 'react';
import type { KartaNastenky } from '../types';

export const SIRKA_DESKY = 2000;
export const VYSKA_DESKY = 1200;
export const SIRKA_KARTY = 220;

/** Šest barev připínáčků (a nití). */
export const BARVY_PINU: { barva: string; nazev: string }[] = [
  { barva: '#c0392b', nazev: 'Červená' },
  { barva: '#2f6fb5', nazev: 'Modrá' },
  { barva: '#3f8f4a', nazev: 'Zelená' },
  { barva: '#e0b030', nazev: 'Žlutá' },
  { barva: '#8a4bbf', nazev: 'Fialová' },
  { barva: '#e07b2b', nazev: 'Oranžová' },
];

export const NAZVY_TYPU: Record<KartaNastenky['typ'], string> = {
  npc: 'NPC',
  misto: 'Místo',
  stopa: 'Stopa',
  obrazek: 'Obrázek',
  text: 'Poznámka',
};

export function jeFoto(k: KartaNastenky) {
  return k.typ === 'npc' || k.typ === 'obrazek';
}

export function vyskaKarty(k: KartaNastenky) {
  return jeFoto(k) ? 216 : 164;
}

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Mírné, ale stále stejné natočení karty podle id (stupně). */
export function natoceni(id: string) {
  return ((hash(id) % 700) / 100) - 3.5;
}

/** Poloha hlavičky připínáčku (po natočení karty). */
export function polohaPinu(k: KartaNastenky) {
  const r = (natoceni(k.id) * Math.PI) / 180;
  const d = vyskaKarty(k) / 2 - 12;
  return { x: k.x + d * Math.sin(r), y: k.y - d * Math.cos(r) };
}

export interface GeometrieNite {
  ax: number; ay: number; bx: number; by: number; cx: number; cy: number;
  /** střed prověšené nitě */
  sx: number; sy: number;
  cesta: string;
}

/** Mírně prověšená nit (kvadratická křivka) mezi dvěma připínáčky. */
export function geometrieNite(a: KartaNastenky, b: KartaNastenky): GeometrieNite {
  const p = polohaPinu(a);
  const q = polohaPinu(b);
  const d = Math.hypot(q.x - p.x, q.y - p.y);
  const prohyb = Math.min(80, 12 + d * 0.13);
  const cx = (p.x + q.x) / 2;
  const cy = (p.y + q.y) / 2 + prohyb * 2;
  return {
    ax: p.x, ay: p.y, bx: q.x, by: q.y, cx, cy,
    sx: 0.25 * p.x + 0.5 * cx + 0.25 * q.x,
    sy: 0.25 * p.y + 0.5 * cy + 0.25 * q.y,
    cesta: `M${p.x.toFixed(1)} ${p.y.toFixed(1)} Q${cx.toFixed(1)} ${cy.toFixed(1)} ${q.x.toFixed(1)} ${q.y.toFixed(1)}`,
  };
}

const KORK_SVG = `<svg xmlns='http://www.w3.org/2000/svg' width='400' height='400'>
<filter id='a' x='0' y='0' width='100%' height='100%'><feTurbulence type='fractalNoise' baseFrequency='0.045' numOctaves='3' seed='7' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0.34  0 0 0 0 0.2  0 0 0 0 0.09  0 0 0 1.1 -0.25'/></filter>
<filter id='b' x='0' y='0' width='100%' height='100%'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' seed='3' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0.25  0 0 0 0 0.14  0 0 0 0 0.06  0 0 0 2.6 -1.05'/></filter>
<filter id='c' x='0' y='0' width='100%' height='100%'><feTurbulence type='fractalNoise' baseFrequency='0.7' numOctaves='2' seed='11' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0.93  0 0 0 0 0.78  0 0 0 0 0.55  0 0 0 2.4 -1.35'/></filter>
<rect width='400' height='400' fill='#a67846'/>
<rect width='400' height='400' filter='url(#a)'/>
<rect width='400' height='400' filter='url(#b)'/>
<rect width='400' height='400' filter='url(#c)' opacity='.8'/>
</svg>`;

export const KORK_URL = `url("data:image/svg+xml,${encodeURIComponent(KORK_SVG)}")`;

/** Korková textura, která se hýbe a škáluje spolu s pohledem. */
export function korkStyl(x: number, y: number, k: number): CSSProperties {
  return {
    backgroundColor: '#9a6e3f',
    backgroundImage: KORK_URL,
    backgroundSize: `${400 * k}px ${400 * k}px`,
    backgroundPosition: `${x}px ${y}px`,
  };
}

/** Výřez nástěnky, který se vejde do rámečku, s okrajem. */
export function obalkaKaret(karty: KartaNastenky[], okraj = 90) {
  if (!karty.length) return { x: 0, y: 0, w: SIRKA_DESKY, h: VYSKA_DESKY };
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const k of karty) {
    x0 = Math.min(x0, k.x - SIRKA_KARTY / 2);
    x1 = Math.max(x1, k.x + SIRKA_KARTY / 2);
    y0 = Math.min(y0, k.y - vyskaKarty(k) / 2);
    y1 = Math.max(y1, k.y + vyskaKarty(k) / 2);
  }
  return { x: x0 - okraj, y: y0 - okraj, w: x1 - x0 + okraj * 2, h: y1 - y0 + okraj * 2 };
}

export function pohledPro(obal: { x: number; y: number; w: number; h: number }, sirka: number, vyska: number, maxK = 1.5) {
  if (sirka <= 0 || vyska <= 0) return { x: 0, y: 0, k: 1 };
  const k = Math.min(maxK, sirka / obal.w, vyska / obal.h);
  return { k, x: (sirka - obal.w * k) / 2 - obal.x * k, y: (vyska - obal.h * k) / 2 - obal.y * k };
}

export function noveId(predpona: string) {
  return predpona + Math.random().toString(36).slice(2, 9);
}
