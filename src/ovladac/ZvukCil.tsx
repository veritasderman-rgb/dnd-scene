import { useEffect, useState } from 'react';
import { api } from '../api';
import type { Udalost } from '../types';
import { Sheet } from './Komponenty';
import type { Ctx } from './Komponenty';
import Tip from '../spolecne/Tip';
import Ikona from '../spolecne/Ikona';
import { Zvuky } from '../tv/zvuky';
import { tvPripojena, useTvPripojena } from './useTvPripojena';

/**
 * Kde hraje zvuk: na TV, v tomto zařízení (ovladači), obojí, nebo automaticky
 * (TV, je-li připojená; jinak toto zařízení). Pamatuje se na každém zařízení.
 */
export type KdeZvuk = 'auto' | 'tv' | 'tady' | 'oboji';

const KLIC = 'dnd-scene-zvuk-cil';
const UDALOST = 'dnd-scene-zvuk-cil-zmena';

export function cistKdeZvuk(): KdeZvuk {
  try {
    const v = localStorage.getItem(KLIC);
    return v === 'tv' || v === 'tady' || v === 'oboji' ? v : 'auto';
  } catch { // localStorage může být nedostupný (soukromý režim), použije se výchozí hodnota
    return 'auto';
  }
}
function psatKdeZvuk(v: KdeZvuk) {
  try {
    localStorage.setItem(KLIC, v);
  } catch {
    /* localStorage může být plný nebo zakázaný, volba se jen nezapamatuje */
  }
  window.dispatchEvent(new Event(UDALOST));
}

export { tvPripojena };

export interface Cil {
  tv: boolean;
  tady: boolean;
  tvJe: boolean;
  nastaveni: KdeZvuk;
}
export function cilZvuku(c: Ctx): Cil {
  const nastaveni = cistKdeZvuk();
  const tvJe = tvPripojena(c.stav.info.tvAktivni);
  if (nastaveni === 'tv') return { tv: true, tady: false, tvJe, nastaveni };
  if (nastaveni === 'tady') return { tv: false, tady: true, tvJe, nastaveni };
  if (nastaveni === 'oboji') return { tv: true, tady: true, tvJe, nastaveni };
  return { tv: tvJe, tady: !tvJe, tvJe, nastaveni };
}

/* ---- místní přehrávání (stejný syntezátor jako na TV) */
let mistni: Zvuky | null = null;
const SYNTH_EFEKTU: Partial<Record<Udalost['typ'], 'hrom' | 'vybuch' | 'kouzlo' | 'leceni'>> = {
  blesk: 'hrom',
  vybuch: 'vybuch',
  kouzlo: 'kouzlo',
  leceni: 'leceni',
};

/** Zavolat přímo v obsluze ťuknutí (iOS pustí zvuk jen z uživatelského gesta). */
export function prehratTady(c: Ctx, u: Udalost) {
  if (!mistni) mistni = new Zvuky();
  const z = mistni;
  z.nastavHlasitost(c.stav.hlasitostEfektu);
  try {
    if (u.typ === 'zvuk') {
      if (u.synth) {
        void z.start().then(() => z.prehratSynth(u.synth!)).catch((err) => console.warn('Zvuk v ovladači se nepodařilo přehrát', err));
      } else if (u.zvukId != null) {
        const zv = c.stul.zvuky.find((x) => x.id === Number(u.zvukId));
        if (zv) z.prehratUrl(zv.url);
      }
    } else if (u.typ === 'hod') {
      const p = u.vysledky[0];
      const krit = /d20(?!\d)/i.test(u.vzorec) ? (p === 20 ? 1 : p === 1 ? -1 : 0) : 0;
      void z.start().then(() => z.prehratKostky(krit)).catch((err) => console.warn('Zvuk v ovladači se nepodařilo přehrát', err));
    } else {
      const s = SYNTH_EFEKTU[u.typ];
      if (s) void z.start().then(() => z.prehratSynth(s)).catch((err) => console.warn('Zvuk v ovladači se nepodařilo přehrát', err));
    }
  } catch (e) {
    console.warn('Místní zvuk selhal', e);
  }
}

function zvukovaUdalost(u: Udalost) {
  return u.typ === 'zvuk' || u.typ === 'hod' || u.typ in SYNTH_EFEKTU;
}

/** Odešle událost na TV a/nebo zahraje zvuk zde, podle nastavení „Kde hraje zvuk“. Bez zvuku (otřes, zásah…) jde vždy na TV. */
export async function posliUdalost(c: Ctx, u: Udalost): Promise<void> {
  if (!zvukovaUdalost(u)) {
    await api.udalost(c.id, u);
    return;
  }
  const cil = cilZvuku(c);
  if (cil.tady) prehratTady(c, u);
  // jen „Na TV“ bez připojené TV: zvuk nikdo neuslyší – nabídni přehrání tady
  if (cil.nastaveni === 'tv' && !cil.tvJe && u.typ !== 'hod') {
    window.dispatchEvent(new CustomEvent('dnd-zvuk-nikdo', { detail: { prehrat: () => prehratTady(c, u) } }));
  }
  // čistý zvuk jen „tady“ na TV neposíláme; efekty (blesk…) a hody mají obraz na TV, takže jdou vždy
  if (u.typ === 'zvuk' && !cil.tv) return;
  await api.udalost(c.id, u);
}

/** Hint při spuštění hudby bez televize (hudba hraje jen tam). */
export function hudbaBezTv(c: Ctx) {
  if (!tvPripojena(c.stav.info.tvAktivni)) c.info('Hudba hraje na televizi – otevři obrazovku TV');
}

const POPISKY: { k: KdeZvuk; p: string; t: string }[] = [
  { k: 'auto', p: 'Automaticky', t: 'Na TV, když je připojená; jinak v tomto zařízení.' },
  { k: 'tv', p: 'Na TV', t: 'Zvuk hraje jen na televizi.' },
  { k: 'tady', p: 'V tomto zařízení', t: 'Zvuk hraje jen tady; na TV se neozve.' },
  { k: 'oboji', p: 'Obojí', t: 'Zvuk hraje na TV i tady.' },
];

function useKdeZvuk() {
  const [v, setV] = useState<KdeZvuk>(cistKdeZvuk);
  useEffect(() => {
    const f = () => setV(cistKdeZvuk());
    window.addEventListener(UDALOST, f);
    window.addEventListener('storage', f);
    return () => {
      window.removeEventListener(UDALOST, f);
      window.removeEventListener('storage', f);
    };
  }, []);
  return v;
}

const jeDotyk = () => typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;

/** Reproduktorek se stavem: kam teď půjde zvuk. Ťuknutím se nastavení změní. */
export function ZvukCilChip({ c }: { c: Ctx }) {
  const nastaveni = useKdeZvuk();
  const [otevreno, setOtevreno] = useState(false);
  useTvPripojena(c.stav.info.tvAktivni);
  const cil = cilZvuku(c);
  const zde = jeDotyk() ? 'Tento telefon' : 'Tento počítač';
  let text: string;
  if (cil.tv && cil.tady) text = `TV i ${zde.toLowerCase()}`;
  else if (cil.tady) text = nastaveni === 'auto' ? `${zde} – TV není připojená` : zde;
  else text = nastaveni === 'tv' && !cil.tvJe ? 'TV – není připojená' : 'TV';
  return (
    <>
      <button type="button" className="zc-chip" onClick={() => setOtevreno(true)} aria-label={`Kde hraje zvuk: ${text}`}>
        <Ikona nazev="zvuk" velikost={16} /> {text}
      </button>
      {otevreno && (
        <Sheet nadpis="Kde hraje zvuk" onZavrit={() => setOtevreno(false)} siroky>
          <p className="ov-napoveda">
            Efekty a zvuky z ovladače.
            <Tip nadpis="Kde hraje zvuk">Hudba a ambience z YouTube hrají vždy jen na televizi. Zvukové efekty můžeš slyšet i přímo v tomto zařízení, třeba když TV zrovna není zapnutá.</Tip>
          </p>
          <div className="zc-volby" role="radiogroup">
            {POPISKY.map((o) => (
              <button
                key={o.k}
                type="button"
                role="radio"
                aria-checked={nastaveni === o.k}
                className={`ov-tl zc-volba ${nastaveni === o.k ? 'aktivni' : ''}`}
                onClick={() => {
                  psatKdeZvuk(o.k);
                  setOtevreno(false);
                }}
              >
                <b>{o.p}</b>
                <small>{o.t}</small>
              </button>
            ))}
          </div>
        </Sheet>
      )}
    </>
  );
}

/** Krátké upozornění „TV není připojená“ s nabídkou přehrát zvuk tady. */
export function ZvukNikdoVyzva() {
  const [v, setV] = useState<null | { prehrat: () => void }>(null);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined;
    const f = (e: Event) => {
      setV((e as CustomEvent).detail);
      clearTimeout(t);
      t = setTimeout(() => setV(null), 6000);
    };
    window.addEventListener('dnd-zvuk-nikdo', f);
    return () => {
      window.removeEventListener('dnd-zvuk-nikdo', f);
      clearTimeout(t);
    };
  }, []);
  if (!v) return null;
  return (
    <div className="zc-nikdo" role="status">
      <span>TV není připojená – zvuk nikdo neuslyší</span>
      <button
        type="button"
        className="ov-tl maly zlate"
        onClick={() => {
          v.prehrat();
          setV(null);
        }}
      >
        Přehrát tady
      </button>
    </div>
  );
}
