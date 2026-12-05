import { useMemo, useState } from 'react';
import { apiKampane } from '../api';
import type { NpcKampane } from '../types';
import type { KampanCtx } from '../pages/Kampan';

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Sekce „Postavy (NPC) napříč kampaní“: hledání a převzetí NPC do aktivního dobrodružství. */
export default function PostavyKampane({ c }: { c: KampanCtx }) {
  const { kampan, npc, dobrodruzstvi } = c.detail;
  const [hledat, setHledat] = useState('');
  const [prebira, setPrebira] = useState<number | null>(null);
  const [otevrene, setOtevrene] = useState<number | null>(null);
  const aktivni = dobrodruzstvi.find((d) => d.id === kampan.aktivniStul) ?? null;

  const jmenaVAktivnim = useMemo(() => new Set(npc.filter((n) => n.stulId === kampan.aktivniStul).map((n) => norm(n.jmeno))), [npc, kampan.aktivniStul]);
  const vysledky = useMemo(() => {
    const q = norm(hledat.trim());
    if (!q) return npc;
    return npc.filter((n) => norm(`${n.jmeno} ${n.vztah} ${n.popis} ${n.stulNazev}`).includes(q));
  }, [npc, hledat]);

  const prevzit = async (n: NpcKampane) => {
    if (!kampan.aktivniStul) return;
    setPrebira(n.id);
    try {
      await apiKampane.prevzitNpc(kampan.id, n.id, kampan.aktivniStul);
      c.info(`${n.jmeno} je teď i v dobrodružství ${aktivni?.nazev ?? ''}`);
      await c.obnovit();
    } catch (e) {
      c.chyba(e, 'NPC se nepodařilo převzít');
    }
    setPrebira(null);
  };

  return (
    <section className="dm-panel km-sekce km-npc" aria-labelledby="km-npc-nadpis">
      <div className="km-sekce-hlava">
        <h2 id="km-npc-nadpis">Postavy (NPC) napříč kampaní</h2>
        <span className="dm-tlumene">{npc.length}</span>
      </div>
      {npc.length === 0 ? (
        <p className="dm-tlumene">V dobrodružstvích kampaně zatím nejsou žádné NPC. Přidávají se v ovladači (Postavy).</p>
      ) : (
        <>
          <input type="search" className="km-hledat" placeholder="Hledat jméno, vztah, místo…" value={hledat} onChange={(e) => setHledat(e.target.value)} aria-label="Hledat NPC" />
          {vysledky.length === 0 && <p className="dm-tlumene">Nic neodpovídá hledání.</p>}
          <ul className="km-npc-seznam">
            {vysledky.map((n) => {
              const tady = n.stulId === kampan.aktivniStul;
              const uzJe = !tady && jmenaVAktivnim.has(norm(n.jmeno));
              return (
                <li key={n.id} className="km-npc-polozka">
                  <button type="button" className="km-npc-hlava" aria-expanded={otevrene === n.id} onClick={() => setOtevrene(otevrene === n.id ? null : n.id)}>
                    <span className="km-npc-obrazek">{n.obrazek ? <img src={n.obrazek} alt="" loading="lazy" /> : <span aria-hidden>{n.jmeno.slice(0, 1).toUpperCase()}</span>}</span>
                    <span className="km-npc-text">
                      <b>{n.jmeno}</b>
                      <small>
                        {n.vztah ? `${n.vztah} · ` : ''}
                        {n.stulNazev}
                      </small>
                    </span>
                  </button>
                  {otevrene === n.id && (n.popis || n.poznamky) && (
                    <div className="km-npc-detail">
                      {n.popis && <p>{n.popis}</p>}
                      {n.poznamky && <p className="dm-tlumene">Poznámky PJ: {n.poznamky}</p>}
                    </div>
                  )}
                  <div className="km-npc-akce">
                    {tady ? (
                      <span className="km-npc-stav">V aktivním dobrodružství</span>
                    ) : (
                      <button type="button" className="dm-tl maly" disabled={!kampan.aktivniStul || prebira === n.id} onClick={() => prevzit(n)} title={uzJe ? 'NPC se stejným jménem už v aktivním dobrodružství je – vznikne další kopie' : undefined}>
                        {prebira === n.id ? 'Přebírám…' : uzJe ? 'Převzít znovu' : 'Převzít do aktivního dobrodružství'}
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
