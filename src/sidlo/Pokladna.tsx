import { useState } from 'react';
import type { FormEvent } from 'react';
import type { SidloCtx } from '../pages/Sidlo';
import { formatZl } from './pravidla';

/** Společná pokladna: vklady, výdaje a historie. */
export default function PokladnaSidla({ c }: { c: SidloCtx }) {
  const [castka, setCastka] = useState('');
  const [popis, setPopis] = useState('');
  const [kdo, setKdo] = useState('');
  const [vse, setVse] = useState(false);
  const s = c.sidlo;
  const n = Number(castka.replace(',', '.').replace(/\s/g, ''));
  const plati = Number.isFinite(n) && n > 0;

  const zapsat = async (znamenko: 1 | -1) => {
    if (!plati) return;
    if (await c.zmenit({ co: 'pohyb', castka: znamenko * n, popis, kdo })) {
      setCastka('');
      setPopis('');
    }
  };

  return (
    <section className="dm-panel km-sekce" aria-labelledby="sd-pokladna-nadpis">
      <div className="km-sekce-hlava">
        <h2 id="sd-pokladna-nadpis">Pokladna</h2>
        <b className="sd-zustatek">{formatZl(s.pokladna)}</b>
      </div>
      <form
        className="sd-pohyb"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          void zapsat(1);
        }}
      >
        <input type="text" inputMode="decimal" placeholder="Částka (zl)" aria-label="Částka ve zlatých" value={castka} onChange={(e) => setCastka(e.target.value)} />
        <input type="text" placeholder="Za co" aria-label="Za co" maxLength={200} value={popis} onChange={(e) => setPopis(e.target.value)} />
        <select aria-label="Kdo" value={kdo} onChange={(e) => setKdo(e.target.value)}>
          <option value="">Celá družina</option>
          {c.detail.druzina.map((d) => (
            <option key={d.id} value={d.postava || d.jmeno}>
              {d.postava || d.jmeno}
            </option>
          ))}
        </select>
        <button type="submit" className="dm-tl maly zlate" disabled={!plati || c.pracuje}>
          Vložit
        </button>
        <button type="button" className="dm-tl maly" disabled={!plati || c.pracuje} onClick={() => void zapsat(-1)}>
          Vybrat
        </button>
      </form>
      {s.pohyby.length === 0 ? (
        <p className="km-pozn">Zatím prázdno. Vlož první kořist.</p>
      ) : (
        <ul className="sd-pohyby">
          {s.pohyby.slice(0, vse ? undefined : 6).map((p) => (
            <li key={p.id}>
              <span>
                {p.popis}
                <small>{[p.kdo, p.datum].filter(Boolean).join(' · ')}</small>
              </span>
              <b className={p.castka < 0 ? 'minus' : 'plus'}>
                {p.castka > 0 ? '+' : ''}
                {formatZl(p.castka)}
              </b>
            </li>
          ))}
        </ul>
      )}
      {s.pohyby.length > 6 && (
        <button type="button" className="dm-tl maly" onClick={() => setVse(!vse)}>
          {vse ? 'Jen poslední' : `Všechny pohyby (${s.pohyby.length})`}
        </button>
      )}
    </section>
  );
}
