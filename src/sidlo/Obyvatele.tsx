import { useState } from 'react';
import type { FormEvent } from 'react';
import type { SidloCtx } from '../pages/Sidlo';
import Dialog from './Dialog';
import type { Obyvatel } from './pravidla';

type Uprava = Omit<Obyvatel, 'id'> & { id?: string };
const PRAZDNY: Uprava = { jmeno: '', role: '', mistnost: null, poznamka: '' };

/** Obyvatelé: NPC, která družina zachránila nebo najala a která v sídle žijí. */
export default function ObyvateleSidla({ c }: { c: SidloCtx }) {
  const [u, setU] = useState<Uprava | null>(null);
  const s = c.sidlo;
  const ulozit = async (e: FormEvent) => {
    e.preventDefault();
    if (u && (await c.zmenit({ co: 'obyvatel', ...u }))) setU(null);
  };
  return (
    <section className="dm-panel km-sekce" aria-labelledby="sd-obyvatele-nadpis">
      <div className="km-sekce-hlava">
        <h2 id="sd-obyvatele-nadpis">Obyvatelé</h2>
        <button type="button" className="dm-tl maly" onClick={() => setU({ ...PRAZDNY })}>
          Přidat
        </button>
      </div>
      {s.obyvatele.length === 0 ? (
        <p className="km-pozn">Kdo se nastěhuje první? Přidej někoho, koho družina zachránila.</p>
      ) : (
        <ul className="sd-seznam">
          {s.obyvatele.map((o) => (
            <li key={o.id}>
              <button type="button" className="sd-mistnost" onClick={() => setU({ ...o })}>
                <span className="sd-ikona sd-pismeno" aria-hidden>
                  {o.jmeno.slice(0, 1).toUpperCase()}
                </span>
                <span className="sd-mistnost-text">
                  <b>{o.jmeno}</b>
                  <small>{[o.role, s.mistnosti.find((m) => m.id === o.mistnost)?.nazev].filter(Boolean).join(' · ') || 'Bez práce'}</small>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {u && (
        <Dialog nadpis={u.id ? u.jmeno : 'Nový obyvatel'} onZavrit={() => setU(null)}>
          <form onSubmit={ulozit}>
            <label className="dm-pole">
              <span>Jméno</span>
              <input type="text" list="sd-npc" required maxLength={80} value={u.jmeno} onChange={(e) => setU({ ...u, jmeno: e.target.value })} />
              <datalist id="sd-npc">
                {c.detail.npc.map((n) => (
                  <option key={n.id} value={n.jmeno} />
                ))}
              </datalist>
            </label>
            <label className="dm-pole">
              <span>Co tu dělá</span>
              <input type="text" maxLength={80} placeholder="kuchařka, strážce světla…" value={u.role} onChange={(e) => setU({ ...u, role: e.target.value })} />
            </label>
            <label className="dm-pole">
              <span>Místnost</span>
              <select value={u.mistnost ?? ''} onChange={(e) => setU({ ...u, mistnost: e.target.value || null })}>
                <option value="">Žádná</option>
                {s.mistnosti.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.nazev}
                  </option>
                ))}
              </select>
            </label>
            <label className="dm-pole">
              <span>Poznámka</span>
              <textarea rows={3} maxLength={1000} value={u.poznamka} onChange={(e) => setU({ ...u, poznamka: e.target.value })} />
            </label>
            <div className="dm-dialog-tl">
              {u.id && (
                <button
                  type="button"
                  className="dm-tl nebezpecne"
                  disabled={c.pracuje}
                  onClick={async () => {
                    if (await c.zmenit({ co: 'obyvatelPryc', id: u.id! })) setU(null);
                  }}
                >
                  Odstěhovat
                </button>
              )}
              <button type="submit" className="dm-tl zlate" disabled={c.pracuje || !u.jmeno.trim()}>
                Uložit
              </button>
            </div>
          </form>
        </Dialog>
      )}
    </section>
  );
}
