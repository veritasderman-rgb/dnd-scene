import type { SidloCtx } from '../pages/Sidlo';
import { AvatarClena, pocet } from '../kampan/spolecne';
import { polozka, prubeh } from './pravidla';
import type { Mistnost } from './pravidla';

const PORADI: Record<Mistnost['stav'], number> = { stavba: 0, poskozeno: 1, hotovo: 2 };

/** Seznam místností: nejdřív co se staví, pak poškozené, pak hotové. */
export default function MistnostiSidla({ c }: { c: SidloCtx }) {
  const s = c.sidlo;
  const serazene = [...s.mistnosti].sort((a, b) => PORADI[a.stav] - PORADI[b.stav]);
  return (
    <section className="dm-panel km-sekce" aria-labelledby="sd-mistnosti-nadpis">
      <div className="km-sekce-hlava">
        <h2 id="sd-mistnosti-nadpis">Místnosti</h2>
        <button type="button" className="dm-tl maly zlate" disabled={!s.dobyto} onClick={() => c.stavet()}>
          Postavit
        </button>
      </div>
      {!s.dobyto && <p className="km-pozn">Stavět půjde, až družina sídlo dobude.</p>}
      <ul className="sd-seznam">
        {serazene.map((m) => {
          const k = polozka(m.klic);
          const p = m.stav === 'stavba' ? prubeh(m, c.den, s.tempo) : null;
          const majitel = c.detail.druzina.find((d) => d.id === m.majitel);
          return (
            <li key={m.id}>
              <button type="button" className={`sd-mistnost ${m.stav}`} onClick={() => c.otevrit(m.id)}>
                <span className="sd-ikona" aria-hidden>
                  {k?.ikona ?? '🏠'}
                </span>
                <span className="sd-mistnost-text">
                  <b>{m.nazev}</b>
                  <small>
                    {p ? `Zbývá ${pocet(p.zbyva, 'den', 'dny', 'dní')} z ${p.celkem}${m.ukolHotov ? ' · úkol splněn' : ''}` : m.stav === 'poskozeno' ? 'Poškozeno' : k?.prikaz ? `Příkaz: ${k.prikaz}` : 'Zázemí'}
                  </small>
                  {p && (
                    <span className="sd-prubeh" aria-hidden>
                      <i style={{ width: `${Math.round(p.podil * 100)}%` }} />
                    </span>
                  )}
                </span>
                {majitel && <AvatarClena clen={majitel} velikost={34} />}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
