import { useState } from 'react';
import type { SidloCtx } from '../pages/Sidlo';
import Dialog from './Dialog';
import { TEMPA } from './pravidla';
import type { Sidlo } from './pravidla';

/** Jméno, úroveň družiny a domácí pravidla sídla. */
export default function NastaveniDialog({ c, onZavrit }: { c: SidloCtx; onZavrit: () => void }) {
  const s = c.sidlo;
  const [nazev, setNazev] = useState(s.nazev);
  const [popis, setPopis] = useState(s.popis);
  const [uroven, setUroven] = useState(String(s.uroven));
  const [pravidla, setPravidla] = useState<Sidlo['pravidla']>(s.pravidla);
  const [tempo, setTempo] = useState(s.tempo);
  return (
    <Dialog nadpis="Nastavení sídla" onZavrit={onZavrit}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (await c.zmenit({ co: 'upravit', nazev, popis, uroven: Number(uroven), pravidla, tempo })) onZavrit();
        }}
      >
        <label className="dm-pole">
          <span>Jméno sídla</span>
          <input type="text" maxLength={120} value={nazev} onChange={(e) => setNazev(e.target.value)} />
        </label>
        <label className="dm-pole">
          <span>Popis</span>
          <textarea rows={3} maxLength={4000} value={popis} onChange={(e) => setPopis(e.target.value)} />
        </label>
        <label className="dm-pole">
          <span>Úroveň družiny</span>
          <input type="number" min={1} max={20} value={uroven} onChange={(e) => setUroven(e.target.value)} />
        </label>
        <label className="dm-pole">
          <span>Zvláštní místnosti</span>
          <select value={pravidla} onChange={(e) => setPravidla(e.target.value as Sidlo['pravidla'])}>
            <option value="domaci">Domácí pravidla: stojí peníze a dny</option>
            <option value="kniha">Podle knihy: zdarma a hned s úrovní</option>
          </select>
        </label>
        <label className="dm-pole">
          <span>Jak rychle se staví</span>
          <select value={tempo} onChange={(e) => setTempo(Number(e.target.value))}>
            {TEMPA.map((t) => (
              <option key={t.hodnota} value={t.hodnota}>
                {t.nazev}
              </option>
            ))}
          </select>
        </label>
        <p className="km-pozn sd-pod">Zkrať stavby, když mezi hrami uteče jen pár herních dní.</p>
        <div className="dm-dialog-tl">
          {s.dobyto && (
            <button type="button" className="dm-tl" disabled={c.pracuje} onClick={() => void c.zmenit({ co: 'dobyto', hodnota: false })}>
              Sídlo je ztracené
            </button>
          )}
          <button type="submit" className="dm-tl zlate" disabled={c.pracuje || !nazev.trim()}>
            Uložit
          </button>
        </div>
      </form>
    </Dialog>
  );
}
