import { vychoziMrizka } from '../types';
import type { KategorieZetonu, Mapa, Mlha, MlhaTah, Mrizka, Token } from '../types';

export const BARVY_KATEGORII: Record<KategorieZetonu, string> = {
  hrac: '#3b82f6',
  nepritel: '#dc2626',
  npc: '#d4a54a',
  objekt: '#9ca3af',
};

export const NAZVY_KATEGORII: Record<KategorieZetonu, string> = {
  hrac: 'Hráči',
  nepritel: 'Nepřátelé',
  npc: 'NPC',
  objekt: 'Objekty',
};

export const NAZVY_KATEGORII_JEDN: Record<KategorieZetonu, string> = {
  hrac: 'Hráč',
  nepritel: 'Nepřítel',
  npc: 'NPC',
  objekt: 'Objekt',
};

export const KATEGORIE: KategorieZetonu[] = ['hrac', 'nepritel', 'npc', 'objekt'];

const cislo = (v: unknown, z: number) => (typeof v === 'number' && Number.isFinite(v) ? v : z);

/** Doplní chybějící pole žetonu (data ze serveru můžou být neúplná). */
export function normalizovatToken(t: Partial<Token> & { id?: string }): Token {
  const kategorie = (KATEGORIE as string[]).includes(String(t.kategorie)) ? (t.kategorie as KategorieZetonu) : 'nepritel';
  const hp = typeof t.hp === 'number' && Number.isFinite(t.hp) ? t.hp : null;
  const hpMax = typeof t.hpMax === 'number' && Number.isFinite(t.hpMax) ? t.hpMax : null;
  return {
    id: String(t.id ?? Math.random().toString(36).slice(2)),
    nazev: typeof t.nazev === 'string' ? t.nazev : '',
    obrazek: typeof t.obrazek === 'string' && t.obrazek ? t.obrazek : null,
    barva: typeof t.barva === 'string' && t.barva ? t.barva : BARVY_KATEGORII[kategorie],
    kategorie,
    x: cislo(t.x, 0),
    y: cislo(t.y, 0),
    velikost: Math.max(0.25, Math.min(8, cislo(t.velikost, 1))),
    skryty: Boolean(t.skryty),
    mrtvy: Boolean(t.mrtvy),
    hp,
    hpMax,
    hpVerejne: Boolean(t.hpVerejne),
  };
}

export function normalizovatMrizku(m: Partial<Mrizka> | null | undefined): Mrizka {
  const z = { ...vychoziMrizka, ...(m ?? {}) };
  return {
    zapnuta: Boolean(z.zapnuta),
    velikost: Math.max(2, cislo(z.velikost, vychoziMrizka.velikost)),
    posunX: cislo(z.posunX, 0),
    posunY: cislo(z.posunY, 0),
    barva: typeof z.barva === 'string' ? z.barva : vychoziMrizka.barva,
    sila: Math.max(0, Math.min(1, cislo(z.sila, vychoziMrizka.sila))),
    stopy: cislo(z.stopy, 5),
  };
}

export function normalizovatMlhu(m: Partial<Mlha> | null | undefined): Mlha {
  const tahy = Array.isArray(m?.tahy) ? (m!.tahy as MlhaTah[]).filter((t) => t && Array.isArray(t.body)) : [];
  return { zapnuta: Boolean(m?.zapnuta), tahy };
}

export function normalizovatMapu(m: Mapa): Mapa {
  return {
    ...m,
    mrizka: normalizovatMrizku(m.mrizka),
    mlha: normalizovatMlhu(m.mlha),
    tokeny: (Array.isArray(m.tokeny) ? m.tokeny : []).map((t) => normalizovatToken(t)),
    pohled: m.pohled ?? null,
  };
}

export function inicialy(nazev: string): string {
  const slova = nazev.trim().split(/\s+/).filter(Boolean);
  if (!slova.length) return '?';
  const cislo = slova.length > 1 && /^\d+$/.test(slova[slova.length - 1]) ? slova.pop()! : '';
  const pismena = slova.length > 1 ? slova[0][0] + slova[1][0] : slova[0].slice(0, 2);
  return (pismena.toUpperCase() + cislo).slice(0, 3);
}

/** Přichytí střed žetonu: liché velikosti na středy políček, sudé na průsečíky mřížky. */
export function prichytit(x: number, y: number, velikost: number, m: Mrizka): [number, number] {
  const v = m.velikost;
  const suda = velikost >= 2 && Math.round(velikost) % 2 === 0;
  if (suda) {
    return [m.posunX + Math.round((x - m.posunX) / v) * v, m.posunY + Math.round((y - m.posunY) / v) * v];
  }
  return [m.posunX + (Math.floor((x - m.posunX) / v) + 0.5) * v, m.posunY + (Math.floor((y - m.posunY) / v) + 0.5) * v];
}

/** Vzdálenost podle pravidel 5e (každá diagonála = 1 políčko). */
export function vzdalenostPolicek(dx: number, dy: number, m: Mrizka): number {
  return Math.max(Math.round(Math.abs(dx) / m.velikost), Math.round(Math.abs(dy) / m.velikost));
}

/** Další volné jméno: „Goblin“, „Goblin 2“, „Goblin 3“… */
export function dalsiJmeno(zaklad: string, tokeny: Token[]): string {
  const z = zaklad.trim() || 'Žeton';
  const esc = z.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`^${esc}(?: (\\d+))?$`);
  let max = 0;
  let nalezeno = false;
  for (const t of tokeny) {
    const m = re.exec(t.nazev);
    if (m) {
      nalezeno = true;
      max = Math.max(max, m[1] ? Number(m[1]) : 1);
    }
  }
  return nalezeno ? `${z} ${max + 1}` : z;
}

export function barvaHp(pomer: number) {
  if (pomer > 0.5) return '#4ade80';
  if (pomer > 0.25) return '#facc15';
  return '#ef4444';
}
