import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import type { HracVerejny } from '../types';

export interface VizitkaAPI {
  ukaz: (h: HracVerejny) => void;
}

const TRVANI_MS = 6200;

/** Filmová vizitka hráčské postavy: černé pruhy, portrét v klenutém rámu, jméno ve stylu kapitoly, citát a popis. */
const VizitkaTv = forwardRef<VizitkaAPI>(function VizitkaTv(_p, ref) {
  const [h, setH] = useState<(HracVerejny & { klic: number }) | null>(null);
  const [ukaz, setUkaz] = useState(false);
  const [chybaObr, setChybaObr] = useState<string | null>(null);
  const casovace = useRef<ReturnType<typeof setTimeout>[]>([]);

  const vycistit = useCallback(() => {
    casovace.current.forEach(clearTimeout);
    casovace.current = [];
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      ukaz: (hrac) => {
        vycistit();
        setUkaz(false);
        setH({ ...hrac, klic: Date.now() });
        casovace.current.push(
          setTimeout(() => setUkaz(true), 60),
          setTimeout(() => setUkaz(false), TRVANI_MS),
          setTimeout(() => setH(null), TRVANI_MS + 1300),
        );
      },
    }),
    [vycistit],
  );
  useEffect(() => vycistit, [vycistit]);

  if (!h) return null;
  const jmeno = (h.postava || h.jmeno || '').trim();
  const hrac = h.postava && h.jmeno ? h.jmeno : '';
  const citat = (h.citat || '').trim();
  const popis = (h.popis || '').trim();
  const obrazek = h.portret && chybaObr !== h.portret ? h.portret : null;
  const dlouhe = jmeno.length > 16;

  return (
    <div className={`tv-viz ${ukaz ? 'zobrazen' : ''}`} style={{ ['--barva' as string]: h.barva || '#d4a54a' }} aria-hidden>
      <div className="tv-viz-pas horni" />
      <div className="tv-viz-pas dolni" />
      <div className="tv-viz-zavoj" />
      <div className="tv-viz-karta">
        <div className="tv-viz-ram">
          <div className="tv-viz-portret">
            {obrazek ? <img src={obrazek} alt="" draggable={false} onError={() => setChybaObr(h.portret)} /> : <span className="tv-viz-monogram">{jmeno.charAt(0).toUpperCase() || '?'}</span>}
          </div>
        </div>
        <div className="tv-viz-text">
          <div className="tv-viz-nadpis">Hrdina družiny</div>
          <h1 className={`tv-viz-jmeno ${dlouhe ? 'dlouhe' : ''}`}>{jmeno}</h1>
          {hrac && <div className="tv-viz-hrac">hraje {hrac}</div>}
          <svg className="tv-viz-orn" viewBox="0 0 300 20" aria-hidden>
            <path d="M0 10h115M185 10h115" stroke="currentColor" strokeWidth="1.5" fill="none" />
            <path d="M150 2l6 8-6 8-6-8z" fill="currentColor" />
          </svg>
          {citat && <blockquote className="tv-viz-citat">{citat}</blockquote>}
          {popis && <p className="tv-viz-popis">{popis}</p>}
        </div>
      </div>
    </div>
  );
});

export default VizitkaTv;
