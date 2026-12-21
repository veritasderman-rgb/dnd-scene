import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { apiHost, apiUcet, ChybaApi } from '../api';
import './host.css';

/**
 * Slabý pruh pro hosta (zkouší bez registrace). Jinak nic nevykreslí. Data hosta leží na serveru a patří k cookie v tomto
 * prohlížeči (TV a telefon se přes server synchronizují); po 7 dnech bez aktivity zmizí. „Vytvořit účet“ převede hosta
 * na skutečný účet na místě, dobrodružství zůstanou.
 */
export default function HostBanner() {
  const [stav, setStav] = useState<{ host: boolean; konec: string | null } | null>(null);
  const [otevreno, setOtevreno] = useState(false);
  useEffect(() => {
    apiHost.stav().then(setStav).catch((err) => { console.warn('Stav hostovského účtu se nepodařilo načíst', err); return setStav(null); });
  }, []);
  if (!stav?.host) return null;
  const konec = stav.konec ? new Date(stav.konec).toLocaleDateString('cs-CZ', { day: 'numeric', month: 'numeric' }) : null;
  return (
    <>
      <div className="hb-pruh" role="status">
        <span>
          Zkoušíš bez účtu. Tvoje dobrodružství jsou uložená na serveru a vázaná na cookie v tomto prohlížeči, za 7 dní bez aktivity zmizí{konec ? ` (nejdřív ${konec})` : ''}.
        </span>
        <button type="button" className="hb-tl" onClick={() => setOtevreno(true)}>
          Vytvořit účet a nechat si svá dobrodružství
        </button>
      </div>
      {otevreno && <PrevodHosta zavrit={() => setOtevreno(false)} />}
    </>
  );
}

export function PrevodHosta({ zavrit }: { zavrit: () => void }) {
  const [jmeno, setJmeno] = useState('');
  const [email, setEmail] = useState('');
  const [heslo, setHeslo] = useState('');
  const [chyba, setChyba] = useState<string | null>(null);
  const [pracuje, setPracuje] = useState(false);
  const [hotovo, setHotovo] = useState<{ odeslano: boolean } | null>(null);

  const odeslat = async (e: FormEvent) => {
    e.preventDefault();
    setPracuje(true);
    setChyba(null);
    try {
      const r = await apiUcet.registrace(email.trim(), jmeno.trim(), heslo);
      setHotovo({ odeslano: Boolean(r.overeniOdeslano) });
    } catch (err) {
      setChyba(err instanceof ChybaApi || err instanceof Error ? err.message : 'Účet se nepodařilo vytvořit');
    }
    setPracuje(false);
  };

  return (
    <div className="hb-zavesa" role="presentation" onClick={() => !pracuje && (hotovo ? location.reload() : zavrit())}>
      <div className="hb-dialog" role="dialog" aria-modal="true" aria-labelledby="hb-nadpis" onClick={(e) => e.stopPropagation()}>
        {hotovo ? (
          <>
            <h3 id="hb-nadpis">Účet je hotový</h3>
            <p>
              Tvoje dobrodružství zůstala.{' '}
              {hotovo.odeslano ? 'Na zadaný e-mail jsme poslali odkaz pro jeho ověření.' : 'E-mail zatím nemůžeme ověřit zprávou, ověření doplníš v nastavení účtu.'}
            </p>
            <div className="hb-tlacitka">
              <button type="button" className="hb-tl zlate" onClick={() => location.reload()}>Pokračovat</button>
            </div>
          </>
        ) : (
          <form onSubmit={odeslat}>
            <h3 id="hb-nadpis">Vytvořit účet a nechat si svá dobrodružství</h3>
            <p>Dobrodružství, která máš, se převedou na nový účet. Hosté bez účtu nemají e-mailové pozvánky a mají menší úložiště.</p>
            <label className="hb-pole"><span>Jméno nebo přezdívka</span><input type="text" value={jmeno} maxLength={80} autoComplete="nickname" onChange={(e) => setJmeno(e.target.value)} required /></label>
            <label className="hb-pole"><span>E-mail</span><input type="email" value={email} autoComplete="email" onChange={(e) => setEmail(e.target.value)} required /></label>
            <label className="hb-pole"><span>Heslo (aspoň 8 znaků)</span><input type="password" value={heslo} minLength={8} autoComplete="new-password" onChange={(e) => setHeslo(e.target.value)} required /></label>
            {chyba && <p className="hb-chyba" role="alert">{chyba}</p>}
            <div className="hb-tlacitka">
              <button type="button" className="hb-tl" disabled={pracuje} onClick={zavrit}>Zrušit</button>
              <button type="submit" className="hb-tl zlate" disabled={pracuje}>{pracuje ? 'Zakládám…' : 'Vytvořit účet'}</button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
