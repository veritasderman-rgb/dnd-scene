import { useEffect, useState } from 'react';
import type { Stav } from '../types';

type T = Stav['text'];

/** Textové překryvy: kapitola, místo, řeč. Při skrytí zůstane obsah, aby se mohl plynule vytratit. */
export default function TextPrekryv({ text }: { text: T }) {
  const [obsah, setObsah] = useState<T>(text);
  const [ukaz, setUkaz] = useState(false);

  useEffect(() => {
    if (text.viditelny) setObsah(text);
  }, [text]);

  useEffect(() => {
    // dvojitý rAF, aby se přechod spustil i při prvním vykreslení
    let r2 = 0;
    const r1 = requestAnimationFrame(() => {
      r2 = requestAnimationFrame(() => setUkaz(text.viditelny));
    });
    return () => {
      cancelAnimationFrame(r1);
      cancelAnimationFrame(r2);
    };
  }, [text.viditelny]);

  const { titulek, podtitulek, styl } = obsah;
  const trida = ukaz ? 'zobrazen' : '';
  const dT = titulek.length;
  const dP = podtitulek.length;

  return (
    <div className={`tv-text tv-text-${styl} ${trida}`}>
      <div className="tv-text-zatmeni" />
      {styl === 'kapitola' && (
        <div className="tv-kapitola">
          <h1 className={dT > 32 ? 'dlouhy' : dT > 18 ? 'stredni' : ''}>{titulek}</h1>
          {titulek && podtitulek && (
            <svg className="tv-kapitola-oddelovac" viewBox="0 0 400 24" aria-hidden>
              <defs>
                <linearGradient id="kap-linka" x1="0" x2="1">
                  <stop offset="0" stopColor="#d4a54a" stopOpacity="0" />
                  <stop offset="0.5" stopColor="#f0cf7e" />
                  <stop offset="1" stopColor="#d4a54a" stopOpacity="0" />
                </linearGradient>
              </defs>
              <path d="M0 12 H168 M232 12 H400" stroke="url(#kap-linka)" strokeWidth="1.5" fill="none" />
              <path d="M200 2 L210 12 L200 22 L190 12 Z" fill="#f0cf7e" />
              <path d="M178 12 L184 8 L184 16 Z M222 12 L216 8 L216 16 Z" fill="#d4a54a" />
            </svg>
          )}
          {podtitulek && <p className={dP > 90 ? 'dlouhy' : ''}>{podtitulek}</p>}
        </div>
      )}
      {styl === 'misto' && (
        <div className="tv-misto">
          <div className="tv-misto-linka" />
          <h2 className={dT > 26 ? 'dlouhy' : ''}>{titulek}</h2>
          {podtitulek && <p>{podtitulek}</p>}
        </div>
      )}
      {styl === 'rec' && (
        <div className="tv-rec">
          <div className="tv-rec-obsah">
            {titulek && <div className="tv-rec-jmeno">{titulek}</div>}
            <p className={dP > 260 ? 'dlouhy' : dP > 140 ? 'stredni' : ''}>{podtitulek}</p>
          </div>
        </div>
      )}
    </div>
  );
}
