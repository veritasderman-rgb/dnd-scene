import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import type { Zapisek } from '../types';
import { Sheet } from './Komponenty';
import type { Ctx } from './Komponenty';

function cas(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('cs-CZ', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });
}

/** Společný zápisník družiny: hráči píšou ze svých telefonů, PJ čte a může psát i mazat. Obnovuje se každých 10 s. */
export default function Zapisnik({ c, onZavrit }: { c: Ctx; onZavrit: () => void }) {
  const [zapisky, setZapisky] = useState<Zapisek[] | null>(null);
  const [text, setText] = useState('');
  const [pracuje, setPracuje] = useState(false);

  const nacist = useCallback(async () => {
    try {
      setZapisky(await api.zapiskyPj(c.id));
    } catch (e) {
      setZapisky((z) => {
        if (z === null) c.chyba('Nepodařilo se načíst zápisník', e);
        return z ?? [];
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c.id]);

  useEffect(() => {
    nacist();
    const t = setInterval(() => {
      if (!document.hidden) nacist();
    }, 10000);
    return () => clearInterval(t);
  }, [nacist]);

  const pridat = async () => {
    const t = text.trim();
    if (!t) return;
    setPracuje(true);
    try {
      await api.zapisekPj(c.id, t);
      setText('');
      await nacist();
    } catch (e) {
      c.chyba('Nepodařilo se přidat zápisek', e);
    }
    setPracuje(false);
  };

  const smazat = async (z: Zapisek) => {
    if (!window.confirm('Opravdu smazat tento zápisek?')) return;
    setZapisky((l) => l && l.filter((x) => x.id !== z.id));
    try {
      await api.smazatZapisek(c.id, z.id);
    } catch (e) {
      c.chyba('Nepodařilo se smazat zápisek', e);
      nacist();
    }
  };

  const serazene = [...(zapisky ?? [])].sort((a, b) => b.vytvoreno.localeCompare(a.vytvoreno) || b.id - a.id);

  return (
    <Sheet nadpis="Zápisník družiny" siroky plny onZavrit={onZavrit}>
      <p className="hr-napoveda">Společné poznámky družiny. Hráči je píšou ze svých telefonů, tady se obnovují každých 10 sekund. V kampani se zápisník nese napříč všemi dobrodružstvími; nové zápisky patří do tohoto dobrodružství.</p>
      <form className="dn-pridat" onSubmit={(e) => { e.preventDefault(); pridat(); }}>
        <textarea rows={2} placeholder="Nový zápisek od PJ…" value={text} onChange={(e) => setText(e.target.value)} />
        <button type="submit" className="ov-tl zlate" disabled={pracuje || !text.trim()}>
          Zapsat
        </button>
      </form>
      {zapisky === null && <p className="ov-prazdno">Načítám…</p>}
      {zapisky && zapisky.length === 0 && <p className="ov-prazdno">Zápisník je zatím prázdný.</p>}
      <ul className="zp-seznam">
        {serazene.map((z) => (
          <li key={z.id} className="zp-zapisek">
            <div className="zp-hlava">
              <b>{z.autor || 'PJ'}</b>
              <small>
                {cas(z.vytvoreno)}
                {z.stulNazev && z.stulId && z.stulId !== c.id && <span className="zp-zdroj"> · {z.stulNazev}</span>}
              </small>
              <button type="button" className="dn-smazat" aria-label="Smazat zápisek" onClick={() => smazat(z)}>
                ✕
              </button>
            </div>
            <p>{z.text}</p>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}
