import { useMemo, useState } from 'react';
import { apiKampane } from '../api';
import type { KampanCtx } from '../pages/Kampan';

function cr(v: number | null) {
  if (v == null) return '';
  if (v === 0.125) return '1/8';
  if (v === 0.25) return '1/4';
  if (v === 0.5) return '1/2';
  return String(v);
}

/** Sekce „Nepřátelé“: vlastní nepřátelé z dobrodružství kampaně a jejich kopírování mezi dobrodružstvími. */
export default function NeprateleKampane({ c }: { c: KampanCtx }) {
  const { kampan, nepratele, dobrodruzstvi } = c.detail;
  const [vybrane, setVybrane] = useState<Set<number>>(new Set());
  const [cil, setCil] = useState<string>(kampan.aktivniStul ?? dobrodruzstvi[0]?.id ?? '');
  const [pracuje, setPracuje] = useState(false);

  const skupiny = useMemo(
    () => dobrodruzstvi.map((d) => ({ d, polozky: nepratele.filter((n) => n.stulId === d.id) })).filter((s) => s.polozky.length > 0),
    [dobrodruzstvi, nepratele],
  );
  const kopirovatelne = [...vybrane].filter((idN) => nepratele.find((n) => n.id === idN)?.stulId !== cil);

  const prepnout = (idN: number) =>
    setVybrane((s) => {
      const n = new Set(s);
      if (n.has(idN)) n.delete(idN);
      else n.add(idN);
      return n;
    });

  const kopirovat = async () => {
    if (!cil || !kopirovatelne.length) return;
    setPracuje(true);
    try {
      const r = await apiKampane.prevzitNepratele(kampan.id, kopirovatelne, cil);
      c.info(`Zkopírováno nepřátel: ${r.pocet} → ${dobrodruzstvi.find((d) => d.id === cil)?.nazev ?? ''}`);
      setVybrane(new Set());
      await c.obnovit();
    } catch (e) {
      c.chyba(e, 'Nepřátele se nepodařilo zkopírovat');
    }
    setPracuje(false);
  };

  return (
    <section className="dm-panel km-sekce km-nepratele" aria-labelledby="km-nepratele-nadpis">
      <div className="km-sekce-hlava">
        <h2 id="km-nepratele-nadpis">Nepřátelé</h2>
        <span className="dm-tlumene">{nepratele.length}</span>
      </div>
      {nepratele.length === 0 ? (
        <p className="dm-tlumene">Žádné uložené nepřátele. Vytvářejí se v Bestiáři jednotlivých dobrodružství.</p>
      ) : (
        <>
          <div className="km-skupiny">
            {skupiny.map(({ d, polozky }) => (
              <div key={d.id} className="km-skupina">
                <h3>{d.nazev}</h3>
                <ul>
                  {polozky.map((n) => (
                    <li key={n.id}>
                      <label className={`km-nepritel ${vybrane.has(n.id) ? 'vybrany' : ''}`}>
                        <input type="checkbox" checked={vybrane.has(n.id)} onChange={() => prepnout(n.id)} />
                        <span className="km-npc-obrazek mensi">{n.obrazek ? <img src={n.obrazek} alt="" loading="lazy" /> : <span aria-hidden>{n.nazev.slice(0, 1).toUpperCase()}</span>}</span>
                        <span className="km-nepritel-text">
                          <b>{n.nazev}</b>
                          <small>
                            {n.cr != null ? `CR ${cr(n.cr)}` : ''}
                            {n.typ ? ` · ${n.typ}` : ''}
                            {n.uprava === 'slabsi' ? ' · slabší' : n.uprava === 'silnejsi' ? ' · silnější' : ''}
                          </small>
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <div className="km-kopirovat">
            <label className="km-kopirovat-cil">
              <span>Zkopírovat vybrané do</span>
              <select value={cil} onChange={(e) => setCil(e.target.value)}>
                {dobrodruzstvi.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.nazev}
                    {d.id === kampan.aktivniStul ? ' (družina je tady)' : ''}
                  </option>
                ))}
              </select>
            </label>
            <button type="button" className="dm-tl zlate maly" disabled={pracuje || !kopirovatelne.length} onClick={kopirovat}>
              {pracuje ? 'Kopíruji…' : kopirovatelne.length ? `Zkopírovat (${kopirovatelne.length})` : 'Zkopírovat'}
            </button>
          </div>
          {vybrane.size > kopirovatelne.length && <p className="km-pozn">Nepřátelé, kteří už v cílovém dobrodružství jsou, se nekopírují.</p>}
        </>
      )}
    </section>
  );
}
