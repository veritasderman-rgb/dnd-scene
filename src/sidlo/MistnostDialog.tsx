import { useState } from 'react';
import type { SidloCtx } from '../pages/Sidlo';
import { pocet } from '../kampan/spolecne';
import Dialog from './Dialog';
import { DNU_OPRAVY, formatZl, polozka, prubeh } from './pravidla';
import type { Mistnost } from './pravidla';

/** Detail místnosti: průběh stavby, úkol, majitel, poškození a oprava. */
export default function MistnostDialog({ c, m, onZavrit }: { c: SidloCtx; m: Mistnost; onZavrit: () => void }) {
  const k = polozka(m.klic);
  const [nazev, setNazev] = useState(m.nazev);
  const [majitel, setMajitel] = useState(m.majitel == null ? '' : String(m.majitel));
  const [ukol, setUkol] = useState(m.ukol);
  const [poznamka, setPoznamka] = useState(m.poznamka);
  const [cena, setCena] = useState('0');
  const [dnu, setDnu] = useState(String(DNU_OPRAVY));
  const [bourat, setBourat] = useState(false);
  const p = m.stav === 'stavba' ? prubeh(m, c.den, c.sidlo.tempo) : null;
  const bydli = c.sidlo.obyvatele.filter((o) => o.mistnost === m.id);

  return (
    <Dialog nadpis={`${k?.ikona ?? '🏠'} ${m.nazev}`} onZavrit={onZavrit}>
      {k && <p>{k.popis}</p>}
      {(k?.prikaz || k?.podminka) && (
        <p className="km-pozn sd-pod">
          {k.prikaz && `Příkaz: ${k.prikaz}. `}
          {k.podminka && `Podmínka: ${k.podminka}.`}
        </p>
      )}
      {bydli.length > 0 && <p className="km-pozn sd-pod">Stará se o ni {bydli.map((o) => o.jmeno).join(', ')}.</p>}

      {p && (
        <div className="sd-stavba">
          <div className="sd-prubeh velky" role="progressbar" aria-valuemin={0} aria-valuemax={p.celkem} aria-valuenow={p.uplynulo} aria-label="Průběh stavby">
            <i style={{ width: `${Math.round(p.podil * 100)}%` }} />
          </div>
          <p>
            Zbývá <b>{pocet(p.zbyva, 'den', 'dny', 'dní')}</b> z {p.celkem}
            {m.cena > 0 && `, zaplaceno ${formatZl(m.cena)}`}.
          </p>
          <label className="km-volba-radek">
            <input type="checkbox" checked={m.ukolHotov} disabled={c.pracuje} onChange={(e) => void c.zmenit({ co: 'ukol', id: m.id, hotov: e.target.checked })} />
            <span>Úkol splněn, stavba trvá polovinu</span>
          </label>
          <button type="button" className="dm-tl maly" disabled={c.pracuje} onClick={() => void c.zmenit({ co: 'dokoncit', id: m.id })}>
            Dokončit hned
          </button>
        </div>
      )}

      {m.stav === 'poskozeno' && c.sidlo.dobyto && (
        <div className="sd-stavba">
          <div className="sd-dva">
            <label className="dm-pole">
              <span>Cena opravy (zl)</span>
              <input type="number" min={0} value={cena} onChange={(e) => setCena(e.target.value)} />
            </label>
            <label className="dm-pole">
              <span>Dní</span>
              <input type="number" min={0} value={dnu} onChange={(e) => setDnu(e.target.value)} />
            </label>
          </div>
          <button type="button" className="dm-tl maly zlate" disabled={c.pracuje} onClick={() => void c.zmenit({ co: 'opravit', id: m.id, cena: Number(cena) || 0, dnu: Number(dnu) || 0 })}>
            Začít opravu
          </button>
        </div>
      )}

      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (await c.zmenit({ co: 'mistnost', id: m.id, nazev, majitel: majitel ? Number(majitel) : null, ukol, poznamka })) onZavrit();
        }}
      >
        <label className="dm-pole">
          <span>Název</span>
          <input type="text" maxLength={80} value={nazev} onChange={(e) => setNazev(e.target.value)} />
        </label>
        <label className="dm-pole">
          <span>Komu patří</span>
          <select value={majitel} onChange={(e) => setMajitel(e.target.value)}>
            <option value="">Celé družině</option>
            {c.detail.druzina.map((d) => (
              <option key={d.id} value={d.id}>
                {d.postava || d.jmeno}
              </option>
            ))}
          </select>
        </label>
        {m.stav === 'stavba' && (
          <label className="dm-pole">
            <span>Úkol</span>
            <textarea rows={2} maxLength={500} value={ukol} onChange={(e) => setUkol(e.target.value)} />
          </label>
        )}
        <label className="dm-pole">
          <span>Poznámka</span>
          <textarea rows={3} maxLength={2000} value={poznamka} onChange={(e) => setPoznamka(e.target.value)} />
        </label>
        <div className="dm-dialog-tl">
          {m.stav === 'hotovo' && (
            <button type="button" className="dm-tl" disabled={c.pracuje} onClick={() => void c.zmenit({ co: 'poskodit', id: m.id })}>
              Poškodit
            </button>
          )}
          <button
            type="button"
            className="dm-tl nebezpecne"
            disabled={c.pracuje}
            onClick={async () => {
              if (!bourat) return setBourat(true);
              if (await c.zmenit({ co: 'zrusit', id: m.id })) onZavrit();
            }}
          >
            {bourat ? 'Opravdu?' : m.stav === 'stavba' ? 'Zrušit stavbu' : 'Zbourat'}
          </button>
          <button type="submit" className="dm-tl zlate" disabled={c.pracuje}>
            Uložit
          </button>
        </div>
      </form>
    </Dialog>
  );
}
