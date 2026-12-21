/**
 * Vytvoření mapy v dobrodružství z vygenerovaného dungeonu: JPEG ≤ 4 MB → nová mapa,
 * mřížka, zdi a dveře pro dynamickou mlhu, nepřátelé (chybějící se založí ze SRD), pasti a truhly.
 */
import { api } from '../api';
import { hodKostkou, normalizovatStatblok, velikostZetonu, videniVeTmeZeSmyslu } from '../bestiar';
import { vychoziMrizka } from '../types';
import type { Nepritel, Statblok, Stena, Stul, Token } from '../types';
import type { Dungeon } from './dungeon';
import { PODLAHA } from './dungeon';
import { odvoditSeed, vytvoritRng } from './prng';
import type { KandidatNepritele, Stretnuti } from './stretnuti';
import type { Nebezpeci, TypNebezpeci } from './nebezpeci';

const LIMIT = 4 * 1024 * 1024 - 64 * 1024;

const svg = (s: string) => `data:image/svg+xml;utf8,${encodeURIComponent(s)}`;

export const IKONA_PASTI = svg(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="#2a0f0d" stroke="#e0533f" stroke-width="4"/><path d="M14 44 L20 22 L26 44 L32 18 L38 44 L44 22 L50 44 Z" fill="#c9cdd2" stroke="#1b1b1b" stroke-width="2" stroke-linejoin="round"/><rect x="12" y="43" width="40" height="6" rx="2" fill="#6b5a4a"/></svg>`,
);

export const IKONA_TRUHLY = svg(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect x="8" y="22" width="48" height="32" rx="4" fill="#7a4e24" stroke="#2a170a" stroke-width="3"/><path d="M8 30 Q8 12 32 12 Q56 12 56 30 Z" fill="#8f5d2c" stroke="#2a170a" stroke-width="3"/><rect x="8" y="28" width="48" height="5" fill="#d4a54a"/><rect x="18" y="12" width="5" height="42" fill="#d4a54a" opacity=".85"/><rect x="41" y="12" width="5" height="42" fill="#d4a54a" opacity=".85"/><rect x="27" y="27" width="10" height="12" rx="2" fill="#f0cf7e" stroke="#2a170a" stroke-width="2"/></svg>`,
);


const ikonaNebezpeci = (barva: string, tvar: string) =>
  svg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="#14101c" stroke="${barva}" stroke-width="4"/>${tvar}</svg>`);

export const IKONY_NEBEZPECI: Record<TypNebezpeci, string> = {
  spory: ikonaNebezpeci('#6fe0a0', '<g fill="#6fe0a0" opacity=".9"><circle cx="24" cy="30" r="9"/><circle cx="38" cy="26" r="8"/><circle cx="33" cy="38" r="9"/></g><g fill="#d6ffe6"><circle cx="20" cy="22" r="2"/><circle cx="44" cy="38" r="2"/><circle cx="30" cy="46" r="2"/></g>'),
  strop: ikonaNebezpeci('#b3a7d6', '<path d="M14 22 L28 14 L42 20 L50 32 L40 44 L24 46 L14 36 Z" fill="#8a80a8" stroke="#2a2438" stroke-width="3"/><path d="M26 26 L34 24 L38 32" stroke="#2a2438" stroke-width="3" fill="none"/>'),
  propast: ikonaNebezpeci('#9a7de0', '<path d="M12 28 L24 24 L30 30 L40 22 L52 28 L46 40 L36 36 L28 44 L18 40 Z" fill="#030208" stroke="#9a7de0" stroke-width="2"/>'),
  led: ikonaNebezpeci('#8fd6ff', '<path d="M12 32 L22 20 L34 24 L46 18 L52 32 L44 46 L30 42 L18 46 Z" fill="#cfeeff" stroke="#3a7ab0" stroke-width="2"/><path d="M22 20 L30 32 L26 44 M34 24 L30 32 L44 46" stroke="#3a7ab0" stroke-width="2.5" fill="none"/>'),
  rampouchy: ikonaNebezpeci('#cfeeff', '<g fill="#e6f7ff" stroke="#3a7ab0" stroke-width="2"><path d="M14 14 L24 14 L19 46 Z"/><path d="M26 14 L38 14 L32 54 Z"/><path d="M40 14 L50 14 L45 40 Z"/></g>'),
  pruvan: ikonaNebezpeci('#9fe0ff', '<g fill="none" stroke="#cfeeff" stroke-width="4" stroke-linecap="round"><path d="M12 24 H38 a6 6 0 1 0 -6 -6"/><path d="M12 34 H46 a6 6 0 1 1 -6 6"/><path d="M12 44 H30"/></g>'),
};

function noveId(): string {
  try {
    return crypto.randomUUID();
  } catch { // crypto.randomUUID není všude dostupné, stačí náhradní ID
    return Math.random().toString(36).slice(2) + Date.now().toString(36);
  }
}

function naBlob(canvas: HTMLCanvasElement, typ: string, kvalita?: number): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Obrázek se nepodařilo vytvořit'))), typ, kvalita));
}

/** JPEG do limitu; když to nejde ani při nižší kvalitě, zmenší obrázek (vrací měřítko). */
export async function jpegDoLimitu(zdroj: HTMLCanvasElement): Promise<{ blob: Blob; meritko: number; sirka: number; vyska: number }> {
  let meritko = 1;
  for (let kolo = 0; kolo < 4; kolo++) {
    let c = zdroj;
    if (meritko < 1) {
      c = document.createElement('canvas');
      c.width = Math.round(zdroj.width * meritko);
      c.height = Math.round(zdroj.height * meritko);
      const x = c.getContext('2d')!;
      x.imageSmoothingQuality = 'high';
      x.drawImage(zdroj, 0, 0, c.width, c.height);
    }
    for (const q of [0.9, 0.84, 0.76, 0.66, 0.56]) {
      const blob = await naBlob(c, 'image/jpeg', q);
      if (blob.size <= LIMIT) return { blob, meritko, sirka: c.width, vyska: c.height };
    }
    meritko *= 0.8;
  }
  throw new Error('Obrázek je i po zmenšení větší než 4 MB');
}

export async function stahnoutPng(canvas: HTMLCanvasElement, nazev: string) {
  const blob = await naBlob(canvas, 'image/png');
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nazev;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

interface PripravenyNepritel {
  id: number;
  nazev: string;
  staty: Statblok;
  obrazek: string | null;
}

export interface MoznostiVytvoreni {
  stulId: string;
  stul: Stul;
  dungeon: Dungeon;
  obrazek: HTMLCanvasElement;
  stretnuti: Stretnuti[];
  /** skryté značky nebezpečí prostředí */
  nebezpeci?: Nebezpeci[];
  nazev: string;
  hoditZivoty: boolean;
  hraciKeVstupu: boolean;
  onPrubeh?: (text: string) => void;
}

export interface VysledekVytvoreni {
  mapaId: number;
  novychNepratel: number;
  zetonu: number;
  sten: number;
}

export async function vytvoritMapu(o: MoznostiVytvoreni): Promise<VysledekVytvoreni> {
  const { dungeon: d, stul } = o;
  const prubeh = o.onPrubeh ?? (() => {});

  /* 1) nepřátelé dobrodružství (chybějící ze SRD) */
  prubeh('Připravuji nepřátele…');
  const pripraveni = new Map<string, PripravenyNepritel>();
  let novych = 0;
  const klicKandidata = (k: KandidatNepritele) => (k.nepritelId != null ? `n${k.nepritelId}` : `s${k.klic}`);
  const nepratele: Nepritel[] = [...stul.nepratele];
  for (const s of o.stretnuti)
    for (const g of s.skupiny) {
      const k = g.kandidat;
      const kk = klicKandidata(k);
      if (pripraveni.has(kk)) continue;
      let n: Nepritel | undefined;
      if (k.nepritelId != null) n = nepratele.find((x) => x.id === k.nepritelId);
      if (!n && k.klic) n = nepratele.find((x) => x.zaklad === k.klic && x.uprava === 'zaklad' && x.kategorie === 'nepritel');
      if (n) {
        pripraveni.set(kk, { id: n.id, nazev: n.nazev, staty: normalizovatStatblok(n.staty), obrazek: n.obrazek });
        continue;
      }
      if (!k.klic) continue;
      prubeh(`Zakládám nepřítele: ${k.nazev}…`);
      const b = await api.bestie(k.klic);
      const staty = normalizovatStatblok({ ...b.staty, nazev: b.nazevCz || b.staty?.nazev || b.nazev });
      const nazev = staty.nazev;
      const poznamky = b.zdroj ? `Zdroj: ${b.zdroj}${b.licence ? ` · Licence: ${b.licence}` : ''}` : '';
      const r = await api.ulozitNepritele(o.stulId, { nazev, zaklad: b.klic, uprava: 'zaklad', staty, obrazek: null, kategorie: 'nepritel', poznamky });
      const novy: Nepritel = { id: r.id, nazev, zaklad: b.klic, uprava: 'zaklad', staty, obrazek: null, kategorie: 'nepritel', poznamky };
      nepratele.push(novy);
      pripraveni.set(kk, { id: r.id, nazev, staty, obrazek: null });
      novych++;
    }

  /* 2) obrázek */
  prubeh('Ukládám obrázek mapy…');
  const jpeg = await jpegDoLimitu(o.obrazek);
  const m = jpeg.meritko;
  const bunka = d.bunka * m;
  const mapa = await api.nahratMapu(o.stulId, jpeg.blob, o.nazev, jpeg.sirka, jpeg.vyska);

  /* 3) žetony */
  const tokeny: Token[] = [];
  const rngHp = vytvoritRng(odvoditSeed(d.par.seed, 99));
  const cislovani = new Map<string, number>();
  const zakladTokenu = (): Omit<Token, 'id' | 'nazev' | 'x' | 'y' | 'kategorie' | 'barva'> => ({
    obrazek: null,
    velikost: 1,
    skryty: false,
    mrtvy: false,
    hp: null,
    hpMax: null,
    hpVerejne: false,
    stavy: [],
    nepritelId: null,
    ac: null,
    svetlo: null,
    videniVeTme: null,
  });
  const celkem = new Map<string, number>();
  for (const s of o.stretnuti) for (const g of s.skupiny) celkem.set(klicKandidata(g.kandidat), (celkem.get(klicKandidata(g.kandidat)) ?? 0) + g.pocet);
  for (const s of o.stretnuti) {
    for (const u of s.umisteni) {
      const g = s.skupiny[u.skupina];
      if (!g) continue;
      const p = pripraveni.get(klicKandidata(g.kandidat));
      if (!p) continue;
      const vel = velikostZetonu(p.staty.velikost);
      const bloku = Math.max(1, Math.ceil(vel));
      const n = (cislovani.get(p.nazev) ?? 0) + 1;
      cislovani.set(p.nazev, n);
      let hp = p.staty.hp;
      if (o.hoditZivoty && p.staty.hpVzorec) hp = Math.max(1, hodKostkou(p.staty.hpVzorec, rngHp).soucet);
      tokeny.push({
        ...zakladTokenu(),
        id: noveId(),
        nazev: (celkem.get(klicKandidata(g.kandidat)) ?? 1) > 1 ? `${p.nazev} ${n}` : p.nazev,
        obrazek: p.obrazek,
        barva: '#dc2626',
        kategorie: 'nepritel',
        x: (u.x + bloku / 2) * bunka,
        y: (u.y + bloku / 2) * bunka,
        velikost: vel,
        skryty: true,
        hp,
        hpMax: hp,
        nepritelId: p.id,
        ac: p.staty.ac,
        videniVeTme: videniVeTmeZeSmyslu(p.staty.smysly),
      });
    }
  }
  d.pasti.forEach((t, i) =>
    tokeny.push({ ...zakladTokenu(), id: noveId(), nazev: `Past ${i + 1}`, obrazek: IKONA_PASTI, barva: '#9ca3af', kategorie: 'objekt', x: (t.x + 0.5) * bunka, y: (t.y + 0.5) * bunka, velikost: 0.7, skryty: true }),
  );
  d.truhly.forEach((t, i) =>
    tokeny.push({ ...zakladTokenu(), id: noveId(), nazev: `Truhla ${i + 1}`, obrazek: IKONA_TRUHLY, barva: '#9ca3af', kategorie: 'objekt', x: (t.x + 0.5) * bunka, y: (t.y + 0.5) * bunka, velikost: 0.8 }),
  );
  (o.nebezpeci ?? []).forEach((n) => {
    const v = n.velikost;
    tokeny.push({ ...zakladTokenu(), id: noveId(), nazev: n.nazev, obrazek: IKONY_NEBEZPECI[n.typ], barva: '#9ca3af', kategorie: 'objekt', x: (n.x + v / 2) * bunka, y: (n.y + v / 2) * bunka, velikost: v, skryty: true });
  });
  if (o.hraciKeVstupu && stul.hraci.length) {
    const tma = d.styl.okolniSvetlo < 0.5;
    const obsazeno = new Set<number>();
    for (const t of tokeny) obsazeno.add(Math.floor(t.y / bunka) * d.sirka + Math.floor(t.x / bunka));
    const mista = volnaMistaUVstupu(d, stul.hraci.length, obsazeno);
    stul.hraci.forEach((h, i) => {
      const c = mista[i];
      if (c == null) return;
      tokeny.push({
        ...zakladTokenu(),
        id: noveId(),
        nazev: h.postava || h.jmeno,
        obrazek: h.portret,
        barva: h.barva || '#3b82f6',
        kategorie: 'hrac',
        hrac: String(h.id),
        x: ((c % d.sirka) + 0.5) * bunka,
        y: (Math.floor(c / d.sirka) + 0.5) * bunka,
        hpVerejne: true,
        svetlo: tma ? { jasne: 20, sere: 40 } : null,
      });
    });
  }

  /* 4) zdi, dveře, mřížka, dynamická mlha */
  prubeh('Ukládám zdi, dveře a žetony…');
  const steny: Stena[] = d.steny.map((s) => ({ ...s, body: s.body.map((v) => Math.round(v * m)) as Stena['body'] }));
  await api.zmenitMapu(mapa.id, {
    mrizka: { ...vychoziMrizka, velikost: bunka, posunX: 0, posunY: 0, zapnuta: true },
    steny,
    dynamika: { zapnuta: true, okolniSvetlo: d.styl.okolniSvetlo, pamatovat: true, prozkoumano: [] },
    mlha: { zapnuta: false, tahy: [] },
    tokeny,
  });
  return { mapaId: mapa.id, novychNepratel: novych, zetonu: tokeny.length, sten: steny.length };
}

/** Volné buňky podlahy nejblíž startu (BFS), pro postavení družiny ke vstupu. */
export function volnaMistaUVstupu(d: Dungeon, pocet: number, obsazeno: Set<number> = new Set()): number[] {
  const W = d.sirka;
  const vid = new Uint8Array(d.mapa.length);
  const fronta = [d.start];
  vid[d.start] = 1;
  const out: number[] = [];
  for (let k = 0; k < fronta.length && out.length < pocet; k++) {
    const i = fronta[k];
    if (d.mapa[i] === PODLAHA && !d.blokovano[i] && !obsazeno.has(i)) out.push(i);
    const x = i % W;
    const y = (i - x) / W;
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= d.vyska) continue;
      const ni = ny * W + nx;
      if (vid[ni] || d.mapa[ni] === 0) continue;
      vid[ni] = 1;
      fronta.push(ni);
    }
  }
  return out;
}
