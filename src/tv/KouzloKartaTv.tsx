import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { api } from '../api';
import type { Kouzlo } from '../types';
import { barvaSkoly, dosahCz, sesilaniCz, trvaniCz, ukazkaPopisu, urovenText } from '../hrac/kouzlaPomocne';

export interface KouzloKartaAPI {
  ukaz: (klic: string, kdo: string) => void;
}

const TRVANI_MS = 7200;

/** Elegantní karta kouzla na TV: název, škola, klíčové údaje a krátká ukázka popisu, s září v barvě školy magie. */
const KouzloKartaTv = forwardRef<KouzloKartaAPI>(function KouzloKartaTv(_p, ref) {
  const [k, setK] = useState<{ kouzlo: Kouzlo; kdo: string; klic: number } | null>(null);
  const [ukaz, setUkaz] = useState(false);
  const casovace = useRef<ReturnType<typeof setTimeout>[]>([]);
  const poradi = useRef(0);

  const vycistit = useCallback(() => {
    casovace.current.forEach(clearTimeout);
    casovace.current = [];
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      ukaz: (klic, kdo) => {
        const n = ++poradi.current;
        api
          .kouzlo(klic)
          .then((kouzlo) => {
            if (n !== poradi.current) return;
            vycistit();
            setUkaz(false);
            setK({ kouzlo, kdo, klic: Date.now() });
            casovace.current.push(
              setTimeout(() => setUkaz(true), 60),
              setTimeout(() => setUkaz(false), TRVANI_MS),
              setTimeout(() => setK(null), TRVANI_MS + 1200),
            );
          })
          .catch((e) => console.warn('Kartu kouzla se nepodařilo načíst', e));
      },
    }),
    [vycistit],
  );
  useEffect(() => vycistit, [vycistit]);

  if (!k) return null;
  const { kouzlo, kdo } = k;
  const d = kouzlo.data;
  const barva = barvaSkoly(kouzlo.skola);
  const cz = kouzlo.nazevCz || kouzlo.nazev;

  return (
    <div className={`tv-kz ${ukaz ? 'zobrazen' : ''}`} style={{ ['--skola' as string]: barva }} aria-hidden>
      <div className="tv-kz-zare" />
      <div className="tv-kz-karta">
        <svg className="tv-kz-runy" viewBox="0 0 200 200" aria-hidden>
          <circle cx="100" cy="100" r="92" fill="none" stroke="currentColor" strokeWidth="1.2" strokeDasharray="2 6" />
          <circle cx="100" cy="100" r="78" fill="none" stroke="currentColor" strokeWidth="0.8" />
          <path d="M100 14l12 60 60 12-60 12-12 60-12-60-60-12 60-12z" fill="none" stroke="currentColor" strokeWidth="0.9" />
        </svg>
        {kdo && <div className="tv-kz-kdo">{kdo} sesílá</div>}
        <h1 className="tv-kz-nazev">{cz}</h1>
        {kouzlo.nazevCz && <div className="tv-kz-original">{kouzlo.nazev}</div>}
        <div className="tv-kz-skola">
          {urovenText(kouzlo.uroven)}
          {kouzlo.skola ? ` · ${kouzlo.skola}` : ''}
          {d.ritual && <span className="tv-kz-znacka">Rituál</span>}
          {d.koncentrace && <span className="tv-kz-znacka kon">Koncentrace</span>}
        </div>
        <svg className="tv-kz-orn" viewBox="0 0 300 20" aria-hidden>
          <path d="M0 10h115M185 10h115" stroke="currentColor" strokeWidth="1.5" fill="none" />
          <path d="M150 2l6 8-6 8-6-8z" fill="currentColor" />
        </svg>
        <dl className="tv-kz-staty">
          <div>
            <dt>Sesílání</dt>
            <dd>{sesilaniCz(d.sesilani)}</dd>
          </div>
          <div>
            <dt>Dosah</dt>
            <dd>{dosahCz(d.dosah)}</dd>
          </div>
          <div>
            <dt>Trvání</dt>
            <dd>{trvaniCz(d.trvani, d.koncentrace)}</dd>
          </div>
          <div>
            <dt>Složky</dt>
            <dd>{d.slozky || '–'}</dd>
          </div>
        </dl>
        <p className="tv-kz-popis" lang="en">
          {ukazkaPopisu(d.popis, 220)}
        </p>
      </div>
    </div>
  );
});

export default KouzloKartaTv;
