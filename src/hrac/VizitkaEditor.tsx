import { useState } from 'react';
import { api } from '../api';
import { zpravaChyby } from './pomocne';

export interface Vizitka {
  portret: string | null;
  citat: string;
  popis: string;
}

/** Moje vizitka: portrét (URL), citát a popis, které se ukážou na TV. */
export default function VizitkaEditor({ klic, vizitka, onUlozeno, onToast }: { klic: string; vizitka: Vizitka; onUlozeno: (v: Vizitka) => void; onToast: (t: string) => void }) {
  const [portret, setPortret] = useState(vizitka.portret ?? '');
  const [citat, setCitat] = useState(vizitka.citat ?? '');
  const [popis, setPopis] = useState(vizitka.popis ?? '');
  const [pracuje, setPracuje] = useState(false);
  const [chyba, setChyba] = useState('');
  const [selhal, setSelhal] = useState('');

  const zmeneno = portret.trim() !== (vizitka.portret ?? '') || citat !== (vizitka.citat ?? '') || popis !== (vizitka.popis ?? '');

  const ulozit = async () => {
    setPracuje(true);
    setChyba('');
    try {
      const p = portret.trim() || null;
      await api.hracProfil(klic, { portret: p, citat: citat.trim(), popis: popis.trim() });
      onUlozeno({ portret: p, citat: citat.trim(), popis: popis.trim() });
      onToast('Vizitka uložena');
    } catch (e) {
      setChyba(zpravaChyby(e));
    } finally {
      setPracuje(false);
    }
  };

  const url = portret.trim();
  return (
    <section className="hr-karta hr-vizitka">
      <h3>Moje vizitka</h3>
      <p className="hr-drobne">Pán jeskyně ji může ukázat všem na televizi.</p>
      <div className="hr-vizitka-nahled">
        <div className="hr-vizitka-portret">{url && selhal !== url ? <img src={url} alt="" draggable={false} onError={() => setSelhal(url)} /> : <span aria-hidden>✦</span>}</div>
        <label className="hr-vizitka-pole">
          <span>Portrét (adresa obrázku)</span>
          <input className="hr-pole" type="url" inputMode="url" placeholder="https://…" value={portret} onChange={(e) => setPortret(e.target.value)} />
        </label>
      </div>
      {url && selhal === url && <p className="hr-hp-chyba">Obrázek se z této adresy nenačetl.</p>}
      <label className="hr-vizitka-pole">
        <span>Citát postavy</span>
        <input className="hr-pole" type="text" maxLength={300} placeholder="„Meč mluví pravdivěji než slova.“" value={citat} onChange={(e) => setCitat(e.target.value)} />
      </label>
      <label className="hr-vizitka-pole">
        <span>Popis</span>
        <textarea className="hr-pole hr-textarea" rows={3} maxLength={1000} placeholder="Pár vět o tom, kdo tvoje postava je…" value={popis} onChange={(e) => setPopis(e.target.value)} />
      </label>
      {chyba && (
        <p className="hr-hp-chyba" role="alert">
          {chyba}
        </p>
      )}
      <button type="button" className="hr-tlacitko zlate" disabled={!zmeneno || pracuje} onClick={ulozit}>
        {pracuje ? 'Ukládám…' : 'Uložit vizitku'}
      </button>
    </section>
  );
}
