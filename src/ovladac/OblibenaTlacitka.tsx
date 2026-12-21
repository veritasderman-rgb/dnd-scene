import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import type { SynthZvuk } from '../types';
import Tip from '../spolecne/Tip';
import Ikona, { Znak } from '../spolecne/Ikona';
import { haptika, Sheet } from './Komponenty';
import type { Ctx } from './Komponenty';
import { posliUdalost, ZvukCilChip } from './ZvukCil';
import { EFEKTY_SEZNAM, SYNTH_ZVUKY } from './konstanty';
import type { TypEfektu } from './konstanty';
import { prepnoutHudbu } from './hudbaStav';

/**
 * Oblíbená tlačítka (rychlá lišta): až 8 tlačítek pro nejčastější efekty, zvuky, připravené scény a akce.
 * Ukládá se v prohlížeči zvlášť pro každé dobrodružství, na server nic nejde.
 */
export const MAX_OBLIBENYCH = 8;

export type AkceOb = 'tma' | 'skryt' | 'pauza';
export type PolozkaOb =
  | { t: 'efekt'; k: TypEfektu }
  | { t: 'synth'; k: SynthZvuk }
  | { t: 'zvuk'; id: number }
  | { t: 'preset'; id: number }
  | { t: 'akce'; k: AkceOb };

interface Ulozeno {
  polozky: PolozkaOb[];
  /** mini lišta v ostatních záložkách; null = výchozí (zapnutá v jednoduchém režimu) */
  mini: boolean | null;
}

const VYCHOZI: PolozkaOb[] = [
  { t: 'efekt', k: 'blesk' },
  { t: 'efekt', k: 'otres' },
  { t: 'akce', k: 'tma' },
  { t: 'akce', k: 'pauza' },
];

const UDALOST = 'dnd-scene-oblibena-zmena';
const klicUlozeni = (id: string) => `dnd-scene-oblibena:${id}`;

const AKCE_INFO: Record<AkceOb, { ikona: string; nazev: string }> = {
  tma: { ikona: 'tma', nazev: 'Tma' },
  skryt: { ikona: 'skryt', nazev: 'Skrýt vše z TV' },
  pauza: { ikona: 'pauza', nazev: 'Pauza hudby' },
};

export const klicPolozky = (p: PolozkaOb) => `${p.t}:${'k' in p ? p.k : p.id}`;

function platna(p: unknown): p is PolozkaOb {
  if (!p || typeof p !== 'object') return false;
  const o = p as Record<string, unknown>;
  if (o.t === 'efekt') return EFEKTY_SEZNAM.some((e) => e.typ === o.k);
  if (o.t === 'synth') return SYNTH_ZVUKY.some((z) => z.klic === o.k);
  if (o.t === 'zvuk' || o.t === 'preset') return typeof o.id === 'number';
  if (o.t === 'akce') return o.k === 'tma' || o.k === 'skryt' || o.k === 'pauza';
  return false;
}

function nacist(id: string): Ulozeno {
  try {
    const raw = localStorage.getItem(klicUlozeni(id));
    if (!raw) return { polozky: VYCHOZI, mini: null };
    const d = JSON.parse(raw) as Partial<Ulozeno>;
    const polozky = Array.isArray(d.polozky) ? d.polozky.filter(platna).slice(0, MAX_OBLIBENYCH) : VYCHOZI;
    return { polozky, mini: typeof d.mini === 'boolean' ? d.mini : null };
  } catch { // localStorage může být nedostupný (soukromý režim), použije se výchozí hodnota
    return { polozky: VYCHOZI, mini: null };
  }
}

/** Oblíbená tlačítka dobrodružství; všechny instance (Scény, mini lišta) se mezi sebou synchronizují. */
export function useOblibena(id: string) {
  const [data, setData] = useState<Ulozeno>(() => nacist(id));

  useEffect(() => {
    setData(nacist(id));
    const f = () => setData(nacist(id));
    window.addEventListener(UDALOST, f);
    window.addEventListener('storage', f);
    return () => {
      window.removeEventListener(UDALOST, f);
      window.removeEventListener('storage', f);
    };
  }, [id]);

  const zapsat = useCallback(
    (z: Partial<Ulozeno>) => {
      const novy = { ...nacist(id), ...z };
      try {
        localStorage.setItem(klicUlozeni(id), JSON.stringify(novy));
      } catch {
        /* localStorage může být plný nebo zakázaný, volba se jen nezapamatuje */
      }
      setData(novy);
      window.dispatchEvent(new Event(UDALOST));
    },
    [id],
  );

  return {
    polozky: data.polozky,
    mini: data.mini,
    nastavitPolozky: (p: PolozkaOb[]) => zapsat({ polozky: p.slice(0, MAX_OBLIBENYCH) }),
    nastavitMini: (m: boolean) => zapsat({ mini: m }),
  };
}

interface Popis {
  ikona: string;
  nazev: string;
  aktivni?: boolean;
}

/** Ikona a název tlačítka; null = odkazuje na smazanou věc (tlačítko se neukáže). */
function popis(p: PolozkaOb, c: Ctx): Popis | null {
  const { stav, stul } = c;
  switch (p.t) {
    case 'efekt': {
      const e = EFEKTY_SEZNAM.find((x) => x.typ === p.k);
      return e ? { ikona: e.ikona, nazev: e.popisek } : null;
    }
    case 'synth': {
      const z = SYNTH_ZVUKY.find((x) => x.klic === p.k);
      return z ? { ikona: 'zvonek', nazev: z.popisek } : null;
    }
    case 'zvuk': {
      const z = stul.zvuky.find((x) => x.id === p.id);
      return z ? { ikona: 'zvuk', nazev: z.nazev } : null;
    }
    case 'preset': {
      const pr = stul.presety.find((x) => x.id === p.id);
      return pr ? { ikona: pr.ikona || 'sceny', nazev: pr.nazev } : null;
    }
    case 'akce':
      if (p.k === 'tma') return { ...AKCE_INFO.tma, aktivni: stav.tma > 0.05 };
      if (p.k === 'skryt') return { ...AKCE_INFO.skryt, aktivni: stav.scena === null && stav.rezim === 'scena' };
      if (!stav.hudba.zdroj.trim()) return { ikona: 'hudba', nazev: 'Vybrat hudbu' };
      return stav.hudba.prehravat ? { ikona: 'pauza', nazev: 'Pauza hudby' } : { ikona: 'prehrat', nazev: 'Pustit hudbu', aktivni: true };
  }
}

async function spustit(p: PolozkaOb, c: Ctx) {
  const { stav } = c;
  haptika(15);
  try {
    switch (p.t) {
      case 'efekt':
        await posliUdalost(c, { typ: p.k });
        break;
      case 'synth':
        await posliUdalost(c, { typ: 'zvuk', synth: p.k });
        break;
      case 'zvuk':
        await posliUdalost(c, { typ: 'zvuk', zvukId: p.id });
        break;
      case 'preset': {
        await api.pouzitPreset(c.id, p.id);
        c.obnovit();
        break;
      }
      case 'akce':
        if (p.k === 'tma') c.zmenit({ tma: stav.tma > 0.05 ? 0 : 0.75 });
        else if (p.k === 'pauza') prepnoutHudbu(c);
        else {
          c.zmenit({
            rezim: 'scena',
            scena: null,
            text: { ...stav.text, viditelny: false },
            handout: { ...stav.handout, viditelny: false },
            npc: { ...stav.npc, viditelny: false },
            zahada: { ...stav.zahada, viditelna: false },
          });
          c.info('Z TV je skryto vše');
        }
    }
  } catch (e) {
    c.chyba('Nepodařilo se spustit tlačítko', e);
  }
}

/** Plná lišta: mřížka tlačítek s úpravou (přidat, odebrat, přeuspořádat). */
export function OblibenaLista({ c }: { c: Ctx }) {
  const ob = useOblibena(c.id);
  const [uprava, setUprava] = useState(false);
  const [pridat, setPridat] = useState(false);
  const [stisk, setStisk] = useState<string | null>(null);

  const posun = (i: number, smer: -1 | 1) => {
    const j = i + smer;
    if (j < 0 || j >= ob.polozky.length) return;
    const n = [...ob.polozky];
    [n[i], n[j]] = [n[j], n[i]];
    ob.nastavitPolozky(n);
  };

  return (
    <section className="ov-sekce ob-sekce" data-ov="oblibena">
      <div className="ov-sekce-hlava ov-tipbox">
        <h2>
          Oblíbená tlačítka
          <Tip nadpis="Oblíbená tlačítka">
            Až 8 tlačítek na to, co používáš nejčastěji: efekty, zvuky, připravené scény, tma, skrytí obrazu nebo pauza hudby. Nastavení se pamatuje jen v tomto zařízení.
          </Tip>
        </h2>
        <span className="ob-hlava-akce">
          <ZvukCilChip c={c} />
        <button type="button" className={`ov-tl maly ${uprava ? 'zlate' : ''}`} onClick={() => setUprava(!uprava)} aria-pressed={uprava}>
          {uprava ? 'Hotovo' : (<><Ikona nazev="upravit" velikost={16} /> Upravit</>)}
        </button>
        </span>
      </div>

      {ob.polozky.length === 0 && !uprava && <p className="ov-prazdno">Zatím žádná tlačítka. Ťukni na Upravit a přidej si je.</p>}
      <div className="ob-mrizka">
        {ob.polozky.map((p, i) => {
          const d = popis(p, c);
          const k = klicPolozky(p);
          if (!d) {
            return uprava ? (
              <div key={k} className="ob-pol">
                <div className="ob-tl ob-chybi">Smazáno</div>
                <div className="ob-upravy">
                  <button type="button" className="ov-tl maly nebezpecne" aria-label="Odebrat nedostupné tlačítko" onClick={() => ob.nastavitPolozky(ob.polozky.filter((_, x) => x !== i))}>
                    <Ikona nazev="zavrit" velikost={18} />
                  </button>
                </div>
              </div>
            ) : null;
          }
          return (
            <div key={k} className="ob-pol">
              <button
                type="button"
                className={`ob-tl ${d.aktivni ? 'aktivni' : ''} ${stisk === k ? 'stisk' : ''}`}
                disabled={uprava}
                onClick={() => {
                  setStisk(k);
                  setTimeout(() => setStisk((x) => (x === k ? null : x)), 220);
                  void spustit(p, c);
                }}
              >
                <span className="ob-ikona" aria-hidden="true"><Znak z={d.ikona} velikost={26} /></span>
                <span className="ob-nazev">{d.nazev}</span>
              </button>
              {uprava && (
                <div className="ob-upravy">
                  <button type="button" className="ov-tl maly" aria-label={`Posunout doleva: ${d.nazev}`} disabled={i === 0} onClick={() => posun(i, -1)}>
                    ◀
                  </button>
                  <button type="button" className="ov-tl maly nebezpecne" aria-label={`Odebrat: ${d.nazev}`} onClick={() => ob.nastavitPolozky(ob.polozky.filter((_, x) => x !== i))}>
                    <Ikona nazev="zavrit" velikost={18} />
                  </button>
                  <button type="button" className="ov-tl maly" aria-label={`Posunout doprava: ${d.nazev}`} disabled={i === ob.polozky.length - 1} onClick={() => posun(i, 1)}>
                    ▶
                  </button>
                </div>
              )}
            </div>
          );
        })}
        {uprava && ob.polozky.length < MAX_OBLIBENYCH && (
          <button type="button" className="ob-tl ob-pridat" onClick={() => setPridat(true)}>
            <span className="ob-ikona" aria-hidden="true"><Ikona nazev="pridat" velikost={26} /></span>
            <span className="ob-nazev">Přidat</span>
          </button>
        )}
      </div>
      {uprava && (
        <label className="ob-mini-volba">
          <input type="checkbox" checked={ob.mini ?? true} onChange={(e) => ob.nastavitMini(e.target.checked)} />
          <span>Ukázat lištu i nahoře v ostatních záložkách</span>
        </label>
      )}
      {pridat && <VyberTlacitka c={c} polozky={ob.polozky} onPridat={(p) => ob.nastavitPolozky([...ob.polozky, p])} onZavrit={() => setPridat(false)} />}
    </section>
  );
}

function VyberTlacitka({ c, polozky, onPridat, onZavrit }: { c: Ctx; polozky: PolozkaOb[]; onPridat: (p: PolozkaOb) => void; onZavrit: () => void }) {
  const mam = new Set(polozky.map(klicPolozky));
  const plno = polozky.length >= MAX_OBLIBENYCH;
  const nabidka = (p: PolozkaOb, ikona: string, nazev: string) => {
    const uz = mam.has(klicPolozky(p));
    return (
      <button key={klicPolozky(p)} type="button" className={`ov-tl ob-vyber ${uz ? 'aktivni' : ''}`} disabled={uz || plno} onClick={() => onPridat(p)}>
        <span className="ob-vyber-ikona" aria-hidden="true"><Znak z={ikona} velikost={18} /></span> {nazev}
        {uz && ' ✓'}
      </button>
    );
  };
  return (
    <Sheet nadpis={`Přidat tlačítko (${polozky.length} / ${MAX_OBLIBENYCH})`} onZavrit={onZavrit} siroky>
      {plno && <p className="ov-napoveda">Máš plno. Nejdřív některé tlačítko odeber.</p>}
      <div className="ov-podnadpis">Akce</div>
      <div className="ob-vyber-mrizka">
        {(Object.keys(AKCE_INFO) as AkceOb[]).map((k) => nabidka({ t: 'akce', k }, AKCE_INFO[k].ikona, AKCE_INFO[k].nazev))}
      </div>
      <div className="ov-podnadpis">Efekty</div>
      <div className="ob-vyber-mrizka">{EFEKTY_SEZNAM.map((e) => nabidka({ t: 'efekt', k: e.typ }, e.ikona, e.popisek))}</div>
      <div className="ov-podnadpis">Zvuky</div>
      <div className="ob-vyber-mrizka">{SYNTH_ZVUKY.map((z) => nabidka({ t: 'synth', k: z.klic }, 'zvonek', z.popisek))}</div>
      {c.stul.zvuky.length > 0 && (
        <>
          <div className="ov-podnadpis">Zvuky dobrodružství a z knihovny</div>
          <div className="ob-vyber-mrizka">{c.stul.zvuky.map((z) => nabidka({ t: 'zvuk', id: z.id }, 'zvuk', z.nazev))}</div>
        </>
      )}
      {c.stul.presety.length > 0 && (
        <>
          <div className="ov-podnadpis">Připravené scény</div>
          <div className="ob-vyber-mrizka">
            {[...c.stul.presety].sort((a, b) => a.poradi - b.poradi).map((p) => nabidka({ t: 'preset', id: p.id }, p.ikona || 'sceny', p.nazev))}
          </div>
        </>
      )}
    </Sheet>
  );
}

/** Úzká lišta (přilepená nahoře v ostatních záložkách): jedno ťuknutí = spuštění. */
export function OblibenaMini({ c, rezimJednoduchy }: { c: Ctx; rezimJednoduchy: boolean }) {
  const ob = useOblibena(c.id);
  const zapnuto = ob.mini ?? rezimJednoduchy;
  if (!zapnuto) return null;
  const videt = ob.polozky.map((p) => ({ p, d: popis(p, c) })).filter((x): x is { p: PolozkaOb; d: Popis } => x.d !== null);
  if (!videt.length) return null;
  return (
    <div className="ob-mini" role="toolbar" aria-label="Oblíbená tlačítka">
      {videt.map(({ p, d }) => (
        <button key={klicPolozky(p)} type="button" className={`ob-mini-tl ${d.aktivni ? 'aktivni' : ''}`} aria-label={d.nazev} onClick={() => void spustit(p, c)}>
          <span aria-hidden="true"><Znak z={d.ikona} velikost={20} /></span>
          <span className="ob-mini-nazev">{d.nazev}</span>
        </button>
      ))}
    </div>
  );
}
