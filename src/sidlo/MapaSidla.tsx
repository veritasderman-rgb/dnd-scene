import { useState } from 'react';
import type { SidloCtx } from '../pages/Sidlo';
import { KATALOG, polozka, prekazka, prubeh } from './pravidla';

const SIRKA = 54;
const VYSKA = 34;
const PATRA = [
  { klic: 'prizemi', nazev: 'Přízemí', patra: ['prizemi'] },
  { klic: 'nahore', nazev: 'Patro a věž', patra: ['patro', 'vez'] },
];

/** Mapa majáku: hotové, rozestavěné a volné stavby. Klepnutí otevře místnost nebo její stavbu. */
export default function MapaSidla({ c, stupen }: { c: SidloCtx; stupen: number }) {
  const [patro, setPatro] = useState('prizemi');
  const patra = PATRA.find((p) => p.klic === patro)!.patra;
  const s = c.sidlo;
  return (
    <section className="dm-panel sd-mapa-panel" aria-labelledby="sd-mapa-nadpis">
      <div className="km-sekce-hlava">
        <h2 id="sd-mapa-nadpis">Mapa</h2>
        <div className="km-prepinac sd-patra">
          {PATRA.map((p) => (
            <button key={p.klic} type="button" className={p.klic === patro ? 'aktivni' : ''} aria-pressed={p.klic === patro} onClick={() => setPatro(p.klic)}>
              {p.nazev}
            </button>
          ))}
        </div>
      </div>
      <div className="sd-mapa-posun">
        <div className="sd-mapa" style={{ aspectRatio: `${SIRKA} / ${VYSKA}` }}>
          <img src={`/sidlo/mapa-${stupen}.webp`} alt="Pohled na sídlo shora" draggable={false} />
          {KATALOG.filter((k) => k.plocha && patra.includes(k.patro ?? 'prizemi')).map((k) => {
            const m = s.mistnosti.find((x) => x.klic === k.klic);
            const zabrani = m ? null : prekazka(s, k);
            // zamčené stavby se neukazují, mapa by byla plná
            if (!m && zabrani) return null;
            const [x0, y0, x1, y1] = k.plocha!;
            const p = m?.stav === 'stavba' ? prubeh(m, c.den, s.tempo) : null;
            return (
              <button
                key={k.klic}
                type="button"
                className={`sd-plocha ${m ? m.stav : 'volno'}`}
                style={{ left: `${(x0 / SIRKA) * 100}%`, top: `${(y0 / VYSKA) * 100}%`, width: `${((x1 - x0) / SIRKA) * 100}%`, height: `${((y1 - y0) / VYSKA) * 100}%` }}
                onClick={() => (m ? c.otevrit(m.id) : c.stavet(k.klic))}
                title={m ? m.nazev : `Postavit: ${k.nazev}`}
                aria-label={m ? `${m.nazev}, ${m.stav === 'hotovo' ? 'hotovo' : m.stav === 'stavba' ? `zbývá ${p!.zbyva} dní` : 'poškozeno'}` : `Postavit: ${k.nazev}`}
              >
                <span aria-hidden>{k.ikona}</span>
                {p && <i style={{ width: `${Math.round(p.podil * 100)}%` }} />}
              </button>
            );
          })}
        </div>
      </div>
      <p className="sd-legenda">
        <span className="hotovo">hotovo</span>
        <span className="stavba">staví se</span>
        <span className="poskozeno">poškozeno</span>
        <span className="volno">jde postavit</span>
      </p>
      {s.mistnosti.some((m) => polozka(m.klic)?.patro === 'podzemi' || !polozka(m.klic)?.plocha) && <p className="km-pozn">Místnosti v podzemí a bez pevného místa najdeš v seznamu.</p>}
    </section>
  );
}
