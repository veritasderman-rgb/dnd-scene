import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import type { ZpravaHraci } from '../types';
import { Sheet } from './Komponenty';
import type { Ctx } from './Komponenty';

export const SABLONY_ZPRAV = [
  'Cítíš, že tě někdo sleduje…',
  'Všiml sis skryté páčky.',
  'Tvůj bůh k tobě promlouvá…',
  'Zaslechneš šepot ve svém jazyce.',
];

function cas(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('cs-CZ', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });
}

/** Soukromá zpráva jednomu hráči (vidí ji jen on na svém telefonu) a historie zpráv s potvrzením přečtení. */
export default function ZpravyHracum({ c, hrac, onZavrit }: { c: Ctx; hrac: { id: number; jmeno: string; postava: string }; onZavrit: () => void }) {
  const [text, setText] = useState('');
  const [zpravy, setZpravy] = useState<ZpravaHraci[] | null>(null);
  const [posila, setPosila] = useState(false);

  const nacist = useCallback(async () => {
    try {
      const v = await api.zpravyPj(c.id);
      setZpravy(v.filter((z) => z.ucastnikId === hrac.id));
    } catch (e) {
      setZpravy((z) => {
        if (z === null) c.chyba('Nepodařilo se načíst zprávy', e);
        return z ?? [];
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c.id, hrac.id]);

  useEffect(() => {
    nacist();
    const t = setInterval(() => {
      if (!document.hidden) nacist();
    }, 5000);
    return () => clearInterval(t);
  }, [nacist]);

  const poslat = async () => {
    const t = text.trim();
    if (!t) return;
    setPosila(true);
    try {
      await api.poslatZpravu(c.id, hrac.id, t);
      setText('');
      c.info(`Zpráva odeslána: ${hrac.postava || hrac.jmeno}`);
      await nacist();
    } catch (e) {
      c.chyba('Nepodařilo se odeslat zprávu', e);
    }
    setPosila(false);
  };

  const razene = [...(zpravy ?? [])].sort((a, b) => b.vytvoreno.localeCompare(a.vytvoreno) || b.id - a.id);

  return (
    <Sheet nadpis={`Soukromě: ${hrac.postava || hrac.jmeno}`} siroky plny onZavrit={onZavrit}>
      <p className="hr-napoveda">
        Zprávu uvidí jen {hrac.jmeno} na svém telefonu. Ostatní u stolu ani TV nic neuvidí.
        {c.stul.kampan && ' Historie zpráv družiny se v kampani drží napříč dobrodružstvími.'}
      </p>
      <div className="zm-sablony">
        {SABLONY_ZPRAV.map((s) => (
          <button key={s} type="button" className="npc-chip" onClick={() => setText(s)}>
            {s}
          </button>
        ))}
      </div>
      <form className="dn-pridat zm-form" onSubmit={(e) => { e.preventDefault(); poslat(); }}>
        <textarea rows={3} placeholder="Co hráč uvidí…" value={text} maxLength={1000} onChange={(e) => setText(e.target.value)} aria-label="Text zprávy" />
        <button type="submit" className="ov-tl zlate" disabled={posila || !text.trim()}>
          {posila ? 'Odesílám…' : 'Poslat soukromě'}
        </button>
      </form>

      <div className="ov-podnadpis">Historie zpráv</div>
      {zpravy === null && <p className="ov-prazdno">Načítám…</p>}
      {zpravy && zpravy.length === 0 && <p className="ov-prazdno">Tomuto hráči jsi zatím nic nepsal.</p>}
      <ul className="zp-seznam">
        {razene.map((z) => (
          <li key={z.id} className="zp-zapisek">
            <div className="zp-hlava">
              <small>{cas(z.vytvoreno)}</small>
              <span className={`zm-stav ${z.precteno ? 'precteno' : ''}`}>{z.precteno ? '✓ přečteno' : 'nepřečteno'}</span>
            </div>
            <p>{z.text}</p>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}
