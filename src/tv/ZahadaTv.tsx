import { useEffect, useRef, useState } from 'react';
import type { Zahada } from '../types';

/**
 * Past / hádanka: velký pergamenový svitek, který se rozvine, se zadáním (EB Garamond), případným obrázkem
 * a odhalenými nápovědami, které naskakují po jedné s jemnou září. Řešení a poznámky PJ se nikdy neukazují.
 */
export default function ZahadaTv({ zahada, viditelna }: { zahada: Zahada | null; viditelna: boolean }) {
  const [obsah, setObsah] = useState<Zahada | null>(zahada);
  const [ukaz, setUkaz] = useState(false);
  const pocatek = useRef(0);
  const predchoziId = useRef<number | null>(null);

  useEffect(() => {
    if (zahada && viditelna) {
      if (predchoziId.current !== zahada.id) {
        // nová hádanka: nápovědy, které už jsou odhalené, naskočí po rozvinutí postupně
        pocatek.current = zahada.napovedy.filter((n) => n.odhalena).length;
        predchoziId.current = zahada.id;
      }
      setObsah(zahada);
    }
  }, [zahada, viditelna]);

  useEffect(() => {
    if (!viditelna) predchoziId.current = null;
  }, [viditelna]);

  const chce = viditelna && Boolean(zahada);
  useEffect(() => {
    let r2 = 0;
    const r1 = requestAnimationFrame(() => {
      r2 = requestAnimationFrame(() => setUkaz(chce));
    });
    return () => {
      cancelAnimationFrame(r1);
      cancelAnimationFrame(r2);
    };
  }, [chce]);

  const [chybaObr, setChybaObr] = useState<string | null>(null);
  if (!obsah) return null;
  const odhalene = obsah.napovedy.map((n, i) => ({ ...n, i })).filter((n) => n.odhalena && n.text.trim());
  const zadani = (obsah.zadani || '').trim();
  const delka = zadani.length + odhalene.reduce((a, n) => a + n.text.length, 0);
  const velikost = delka > 650 ? 'maly' : delka > 340 ? 'stredni' : 'velky';
  const obrazek = obsah.obrazek && chybaObr !== obsah.obrazek ? obsah.obrazek : null;

  return (
    <div className={`tv-zahada ${ukaz ? 'zobrazen' : ''}`} aria-hidden>
      <div className="tv-zahada-zavoj" />
      <div className="tv-zahada-svitek">
        <div className="tv-zahada-tyc horni" />
        <div className="tv-zahada-rozvinuti">
          <div className={`tv-zahada-papir ${velikost}`}>
            <div className="tv-zahada-druh">{obsah.typ === 'past' ? 'Past' : 'Hádanka'}</div>
            {obsah.nazev && <h2 className="tv-zahada-titul">{obsah.nazev}</h2>}
            <svg className="tv-zahada-orn" viewBox="0 0 400 24" aria-hidden>
              <path d="M10 12h150M240 12h150" stroke="currentColor" strokeWidth="1.5" fill="none" />
              <path d="M200 3l7 9-7 9-7-9z" fill="currentColor" />
              <circle cx="176" cy="12" r="2.5" fill="currentColor" />
              <circle cx="224" cy="12" r="2.5" fill="currentColor" />
            </svg>
            <div className={`tv-zahada-telo ${obrazek ? 's-obrazkem' : ''}`}>
              {obrazek && (
                <div className="tv-zahada-obrazek">
                  <img src={obrazek} alt="" draggable={false} onError={() => setChybaObr(obrazek)} />
                </div>
              )}
              <div className="tv-zahada-texty">
                {zadani && <p className="tv-zahada-zadani">{zadani}</p>}
                {odhalene.length > 0 && (
                  <ol className="tv-zahada-napovedy">
                    {odhalene.map((n, poradi) => (
                      <li
                        key={`${obsah.id}-${n.i}`}
                        style={{ animationDelay: n.i < pocatek.current ? `${1.7 + poradi * 0.55}s` : '0s' }}
                      >
                        <span className="tv-zahada-cislo">{poradi + 1}</span>
                        <span>{n.text}</span>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            </div>
          </div>
        </div>
        <div className="tv-zahada-tyc dolni" />
      </div>
    </div>
  );
}
