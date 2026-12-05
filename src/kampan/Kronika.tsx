import { useCallback, useEffect, useState } from 'react';
import { apiKampane } from '../api';
import type { ZaznamKroniky } from '../types';
import type { KampanCtx } from '../pages/Kampan';

const IKONY: Record<string, string> = {
  poznamka: '📝',
  preset: '🎬',
  scena: '🎬',
  handout: '📜',
  boj: '⚔️',
  kolo: '🔄',
  cas: '🕐',
  hod: '🎲',
  hp: '❤️',
  kouzlo: '✨',
  iniciativa: '⚡',
  hraci: '👥',
  kampan: '🧭',
};

function den(iso: string) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('cs-CZ', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}
function hodina(iso: string) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' });
}

/** Sekce „Kronika“: společný deník všech dobrodružství kampaně (nejnovější nahoře), filtr podle dobrodružství, stažení .md. */
export default function KronikaKampane({ c, verze }: { c: KampanCtx; verze: number }) {
  const { kampan, dobrodruzstvi } = c.detail;
  const [stul, setStul] = useState<string>('');
  const [vse, setVse] = useState(false);
  const [zaznamy, setZaznamy] = useState<ZaznamKroniky[] | null>(null);
  const [dalsi, setDalsi] = useState<string | null>(null);
  const [nacita, setNacita] = useState(false);
  const [stahuje, setStahuje] = useState(false);
  const chyba = c.chyba;

  const nacist = useCallback(
    async (od: string | null) => {
      setNacita(true);
      try {
        const r = await apiKampane.denik(kampan.id, { od, stul: stul || null, vse });
        setZaznamy((p) => (od && p ? [...p, ...r.zaznamy] : r.zaznamy));
        setDalsi(r.dalsi);
      } catch (e) {
        chyba(e, 'Kroniku se nepodařilo načíst');
      }
      setNacita(false);
    },
    [kampan.id, stul, vse, chyba],
  );

  useEffect(() => {
    nacist(null);
  }, [nacist, verze]);

  const stahnout = async () => {
    setStahuje(true);
    try {
      await apiKampane.stahnoutKroniku(kampan.id);
    } catch (e) {
      chyba(e, 'Kroniku se nepodařilo stáhnout');
    }
    setStahuje(false);
  };

  const vicDobrodruzstvi = dobrodruzstvi.length > 1;
  let posledniDen = '';

  return (
    <section className="dm-panel km-sekce km-kronika" aria-labelledby="km-kronika-nadpis">
      <div className="km-sekce-hlava">
        <h2 id="km-kronika-nadpis">Kronika</h2>
        <button type="button" className="dm-tl maly" disabled={stahuje} onClick={stahnout}>
          {stahuje ? 'Stahuji…' : 'Stáhnout kroniku (.md)'}
        </button>
      </div>
      <div className="km-filtry">
        {vicDobrodruzstvi && (
          <select value={stul} onChange={(e) => setStul(e.target.value)} aria-label="Filtrovat podle dobrodružství">
            <option value="">Všechna dobrodružství</option>
            {dobrodruzstvi.map((d) => (
              <option key={d.id} value={d.id}>
                {d.nazev}
              </option>
            ))}
          </select>
        )}
        <label className="km-zaskrt">
          <input type="checkbox" checked={vse} onChange={(e) => setVse(e.target.checked)} />
          Ukázat i všechny hody, kola a iniciativu
        </label>
      </div>
      {zaznamy === null ? (
        <p className="dm-tlumene">Načítám…</p>
      ) : zaznamy.length === 0 ? (
        <p className="dm-tlumene">Kronika je zatím prázdná. Zápisy přibývají při hře – poznámky v deníku ovladače, boje, nové dny, handouty a přesuny družiny.</p>
      ) : (
        <ol className="km-osa">
          {zaznamy.map((z) => {
            const d = den(z.cas);
            const novyDen = d !== posledniDen;
            posledniDen = d;
            return (
              <li key={z.id} className={`km-zaznam typ-${z.typ}`}>
                {novyDen && <div className="km-den">{d}</div>}
                <div className="km-zaznam-radek">
                  <span className="km-zaznam-cas">{hodina(z.cas)}</span>
                  <span className="km-zaznam-ikona" aria-hidden>
                    {IKONY[z.typ] ?? '•'}
                  </span>
                  <span className="km-zaznam-text">
                    {z.text}
                    {vicDobrodruzstvi && !stul && <small className="km-zaznam-misto">{z.stulNazev}</small>}
                  </span>
                </div>
              </li>
            );
          })}
        </ol>
      )}
      {dalsi && (
        <button type="button" className="dm-tl km-starsi" disabled={nacita} onClick={() => nacist(dalsi)}>
          {nacita ? 'Načítám…' : 'Načíst starší zápisy'}
        </button>
      )}
    </section>
  );
}
