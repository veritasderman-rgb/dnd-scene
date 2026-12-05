import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';

export interface LosovaniAPI {
  spustit: (d: { jmena: string[]; vybrany: number; otazka: string }) => void;
}

const CELKEM_MS = 4200;
const ZOBRAZENI_VYSLEDKU_MS = 5200;

const R = 460;
const STRED = 500;

function bod(uhelStupne: number, r: number) {
  const a = ((uhelStupne - 90) * Math.PI) / 180;
  return [STRED + r * Math.cos(a), STRED + r * Math.sin(a)] as const;
}

function vysec(od: number, do_: number) {
  const [x1, y1] = bod(od, R);
  const [x2, y2] = bod(do_, R);
  const velky = do_ - od > 180 ? 1 : 0;
  return `M${STRED} ${STRED} L${x1.toFixed(2)} ${y1.toFixed(2)} A${R} ${R} 0 ${velky} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z`;
}

function zkratit(t: string, max: number) {
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
}

/**
 * Losování: kolo štěstí s jmény (střídavě tmavé a zlaté výseče), nahoře otázka. Točí se ~4 s se zpomalováním,
 * zastaví se na vybraném jménu, to se zvýrazní a ukáže velké. Zvuk (buben a zvonění) spouští rodič přes onStart.
 */
const LosovaniTv = forwardRef<LosovaniAPI, { onStart: () => void }>(function LosovaniTv({ onStart }, ref) {
  const [data, setData] = useState<{ jmena: string[]; vybrany: number; otazka: string; klic: number } | null>(null);
  const [faze, setFaze] = useState<'toci' | 'vysledek' | 'mizi'>('toci');
  const [zobrazit, setZobrazit] = useState(false);
  const kolo = useRef<SVGGElement>(null);
  const ukazatel = useRef<SVGGElement>(null);
  const raf = useRef(0);
  const casovace = useRef<ReturnType<typeof setTimeout>[]>([]);

  const vycistit = useCallback(() => {
    cancelAnimationFrame(raf.current);
    casovace.current.forEach(clearTimeout);
    casovace.current = [];
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      spustit: (d) => {
        const jmena = d.jmena.map((j) => String(j)).filter((j) => j.trim()).slice(0, 24);
        if (jmena.length < 2) return;
        vycistit();
        const vybrany = Math.max(0, Math.min(jmena.length - 1, Math.floor(d.vybrany)));
        setData({ jmena, vybrany, otazka: String(d.otazka ?? ''), klic: Date.now() });
        setFaze('toci');
        setZobrazit(false);
        requestAnimationFrame(() => requestAnimationFrame(() => setZobrazit(true)));
      },
    }),
    [vycistit],
  );

  useEffect(() => {
    if (!data) return;
    const n = data.jmena.length;
    const sirka = 360 / n;
    // zastavit tak, aby střed vybrané výseče byl nahoře pod ukazatelem (s drobnou náhodou uvnitř výseče)
    const jitter = (Math.random() - 0.5) * sirka * 0.6;
    const cil = 360 * 6 - (data.vybrany + 0.5) * sirka + jitter;
    const start = performance.now() + 700;
    onStart();
    const krok = (t: number) => {
      const p = Math.max(0, Math.min(1, (t - start) / CELKEM_MS));
      const e = 1 - Math.pow(1 - p, 3.2);
      const uhel = cil * e;
      kolo.current?.setAttribute('transform', `rotate(${uhel.toFixed(2)} ${STRED} ${STRED})`);
      // ukazatel cvaká o hrany výsečí
      const zbytek = (((uhel % sirka) + sirka) % sirka) / sirka;
      const klopeni = p < 1 ? Math.max(0, 1 - zbytek * 5) * -22 * (1 - p * 0.6) : 0;
      ukazatel.current?.setAttribute('transform', `rotate(${klopeni.toFixed(2)} ${STRED} 60)`);
      if (p < 1) raf.current = requestAnimationFrame(krok);
      else setFaze('vysledek');
    };
    raf.current = requestAnimationFrame(krok);
    casovace.current.push(
      setTimeout(() => setFaze('mizi'), 700 + CELKEM_MS + ZOBRAZENI_VYSLEDKU_MS),
      setTimeout(() => {
        setData(null);
        setZobrazit(false);
      }, 700 + CELKEM_MS + ZOBRAZENI_VYSLEDKU_MS + 1200),
    );
    return vycistit;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data?.klic]);

  useEffect(() => vycistit, [vycistit]);

  if (!data) return null;
  const n = data.jmena.length;
  const sirka = 360 / n;
  const velikostTextu = n <= 6 ? 54 : n <= 10 ? 42 : n <= 16 ? 32 : 24;
  const maxZnaku = n <= 6 ? 16 : n <= 10 ? 14 : 12;

  return (
    <div className={`tv-los ${zobrazit && faze !== 'mizi' ? 'zobrazen' : ''} faze-${faze}`} aria-hidden>
      <div className="tv-los-pozadi" />
      <div className="tv-los-obsah">
        {data.otazka.trim() && <h2 className="tv-los-otazka">{data.otazka}</h2>}
        <div className="tv-los-kolo-obal">
          <svg className="tv-los-svg" viewBox="0 0 1000 1000">
            <defs>
              <radialGradient id="los-zlato" cx="50%" cy="50%" r="55%">
                <stop offset="0%" stopColor="#f6dc93" />
                <stop offset="100%" stopColor="#b8862f" />
              </radialGradient>
              <radialGradient id="los-tma" cx="50%" cy="50%" r="55%">
                <stop offset="0%" stopColor="#2d241b" />
                <stop offset="100%" stopColor="#120e0a" />
              </radialGradient>
              <filter id="los-zare" x="-20%" y="-20%" width="140%" height="140%">
                <feGaussianBlur stdDeviation="9" result="b" />
                <feMerge>
                  <feMergeNode in="b" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>
            <circle cx={STRED} cy={STRED} r={R + 24} fill="#0b0805" stroke="#d4a54a" strokeWidth="6" />
            <g ref={kolo}>
              {data.jmena.map((j, i) => {
                const od = i * sirka;
                const do_ = (i + 1) * sirka;
                const zlata = i % 2 === 1;
                const vitez = faze === 'vysledek' && i === data.vybrany;
                const stred = od + sirka / 2;
                const [tx, ty] = bod(stred, R * 0.58);
                return (
                  <g key={i} className={`tv-los-vysec ${vitez ? 'vitez' : faze === 'vysledek' ? 'ztlumena' : ''}`}>
                    <path d={vysec(od, do_)} fill={vitez ? '#fff0b8' : zlata ? 'url(#los-zlato)' : 'url(#los-tma)'} stroke="#d4a54a" strokeWidth="2.5" filter={vitez ? 'url(#los-zare)' : undefined} />
                    <text
                      x={tx}
                      y={ty}
                      transform={`rotate(${stred - 90} ${tx} ${ty})`}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontFamily="Cinzel, serif"
                      fontWeight="700"
                      fontSize={velikostTextu}
                      fill={vitez ? '#2a1a08' : zlata ? '#2a1a08' : '#f0cf7e'}
                    >
                      {zkratit(j, maxZnaku)}
                    </text>
                  </g>
                );
              })}
            </g>
            <circle cx={STRED} cy={STRED} r="64" fill="#0b0805" stroke="#d4a54a" strokeWidth="6" />
            <circle cx={STRED} cy={STRED} r="30" fill="url(#los-zlato)" />
            <g ref={ukazatel}>
              <path d="M500 112 L474 40 Q500 14 526 40 Z" fill="#c0392b" stroke="#f0cf7e" strokeWidth="5" strokeLinejoin="round" />
              <circle cx="500" cy="48" r="7" fill="#f0cf7e" />
            </g>
          </svg>
        </div>
        <div className={`tv-los-vitez ${faze === 'vysledek' ? 'zobrazen' : ''}`}>
          <span className="tv-los-vitez-stitek">Osud rozhodl</span>
          <strong>{data.jmena[data.vybrany]}</strong>
        </div>
      </div>
    </div>
  );
});

export default LosovaniTv;
