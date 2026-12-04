import { useEffect, useMemo, useRef, useState } from 'react';
import { STAVY_ZETONU } from '../types';
import type { Token } from '../types';
import { stavZetonu } from './stavy';

type Souhrn = 'zap' | 'auto' | 'cast' | null;

function souhrn(tokeny: Token[], klic: string): Souhrn {
  let rucne = 0;
  let auto = 0;
  for (const t of tokeny) {
    const s = stavZetonu(t, klic);
    if (s === 'rucni') rucne++;
    else if (s === 'auto') auto++;
  }
  if (rucne + auto === 0) return null;
  if (rucne + auto < tokeny.length) return 'cast';
  return rucne ? 'zap' : 'auto';
}

/** Mřížka barevných čipů všech stavů; klik přepne stav u všech vybraných žetonů. */
export function CipyStavu({ tokeny, onPrepnout }: { tokeny: Token[]; onPrepnout: (klic: string, zapnout: boolean) => void }) {
  return (
    <div className="me-stavy-cipy">
      {STAVY_ZETONU.map((d) => {
        const s = souhrn(tokeny, d.klic);
        return (
          <button
            key={d.klic}
            type="button"
            className={`me-stav-cip ${s ?? ''}`}
            style={{ ['--barva' as string]: d.barva }}
            onClick={() => onPrepnout(d.klic, s !== 'zap' && s !== 'auto')}
            title={s === 'auto' ? `${d.nazev} – automaticky podle životů (klikem vypneš)` : s === 'cast' ? `${d.nazev} – jen u části výběru` : d.nazev}
          >
            <i />
            {d.nazev}
            {s === 'auto' && <small>auto</small>}
          </button>
        );
      })}
    </div>
  );
}

/** Rychlý výběr stavu (klávesa S): psaním filtruješ, Enter přepne první shodu, Esc zavře. */
export function RychlyVyberStavu({ tokeny, onPrepnout, onZavrit }: { tokeny: Token[]; onPrepnout: (klic: string, zapnout: boolean) => void; onZavrit: () => void }) {
  const [hledat, setHledat] = useState('');
  const vstup = useRef<HTMLInputElement>(null);
  useEffect(() => {
    vstup.current?.focus();
  }, []);
  const bezDiakritiky = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const shody = useMemo(() => {
    const q = bezDiakritiky(hledat.trim());
    return q ? STAVY_ZETONU.filter((d) => bezDiakritiky(d.nazev).includes(q) || bezDiakritiky(d.zkratka).startsWith(q)) : STAVY_ZETONU;
  }, [hledat]);
  const prepnout = (klic: string) => {
    const s = souhrn(tokeny, klic);
    onPrepnout(klic, s !== 'zap' && s !== 'auto');
  };
  return (
    <div className="me-rychle-stavy-pozadi" onPointerDown={(e) => e.target === e.currentTarget && onZavrit()}>
      <div className="me-rychle-stavy" role="dialog" aria-label="Stavy žetonů">
        <div className="me-rychle-stavy-hlava">
          <b>Stavy</b>
          <span>
            {tokeny.length === 1 ? tokeny[0].nazev : `${tokeny.length} žetonů`}
          </span>
        </div>
        <input
          ref={vstup}
          className="me-vstup"
          value={hledat}
          placeholder="Piš název stavu… (Enter přepne, Esc zavře)"
          onChange={(e) => setHledat(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape' || (e.key.toLowerCase() === 's' && !hledat)) {
              e.preventDefault();
              e.stopPropagation();
              onZavrit();
            } else if (e.key === 'Enter' && shody[0]) {
              e.preventDefault();
              prepnout(shody[0].klic);
              setHledat('');
            }
          }}
        />
        <div className="me-stavy-cipy">
          {shody.map((d, i) => {
            const s = souhrn(tokeny, d.klic);
            return (
              <button key={d.klic} type="button" className={`me-stav-cip ${s ?? ''} ${i === 0 && hledat ? 'prvni' : ''}`} style={{ ['--barva' as string]: d.barva }} onClick={() => prepnout(d.klic)}>
                <i />
                {d.nazev}
                {s === 'auto' && <small>auto</small>}
              </button>
            );
          })}
          {!shody.length && <p className="me-napoveda">Žádný stav neodpovídá.</p>}
        </div>
      </div>
    </div>
  );
}
