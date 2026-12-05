import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api';
import type { Zapisek } from '../types';
import { zpravaChyby } from './pomocne';
import { casText } from './ZpravyHrace';

/** Společný zápisník družiny: čtení zápisků všech a psaní vlastních. */
export default function ZapisnikHrace({ klic, ja, stulId, onToast }: { klic: string; ja: { id: number; postava: string; jmeno: string }; stulId?: string; onToast: (t: string) => void }) {
  const [zapisky, setZapisky] = useState<Zapisek[] | null>(null);
  const [text, setText] = useState('');
  const [odesilam, setOdesilam] = useState(false);
  const [chyba, setChyba] = useState('');
  const nactiRef = useRef<() => Promise<void>>(async () => {});

  const nacti = useCallback(async () => {
    try {
      const z = await api.hracZapisky(klic);
      if (Array.isArray(z)) setZapisky(z);
    } catch (e) {
      setChyba((p) => p || zpravaChyby(e));
    }
  }, [klic]);
  nactiRef.current = nacti;

  useEffect(() => {
    nacti();
    const t = setInterval(() => {
      if (!document.hidden) nactiRef.current();
    }, 10000);
    return () => clearInterval(t);
  }, [nacti]);

  const odeslat = async () => {
    const t = text.trim();
    if (!t || odesilam) return;
    setOdesilam(true);
    setChyba('');
    try {
      await api.hracNapsatZapisek(klic, t);
      setText('');
      onToast('Zápisek přidán do deníku družiny');
      await nacti();
    } catch (e) {
      setChyba(zpravaChyby(e));
    } finally {
      setOdesilam(false);
    }
  };

  return (
    <div className="hr-obsah hr-zapisnik">
      <section className="hr-karta hr-zapisek-novy">
        <h3>Nový zápisek</h3>
        <textarea
          className="hr-pole hr-textarea"
          rows={3}
          maxLength={4000}
          placeholder="Co jste zjistili, na co nezapomenout…"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        {chyba && <p className="hr-hp-chyba" role="alert">{chyba}</p>}
        <button type="button" className="hr-tlacitko zlate" disabled={!text.trim() || odesilam} onClick={odeslat}>
          {odesilam ? 'Ukládám…' : 'Zapsat do deníku'}
        </button>
      </section>

      {zapisky == null && <p className="hr-drobne hr-stred">Načítám zápisník…</p>}
      {zapisky && zapisky.length === 0 && (
        <div className="hr-prazdne">
          <div className="hr-prazdne-ikona" aria-hidden>
            ✎
          </div>
          <p>Zápisník družiny je zatím prázdný.</p>
          <p className="hr-drobne">Napiš první zápisek, uvidí ho celá družina i Pán jeskyně.</p>
        </div>
      )}
      {zapisky?.map((z) => {
        const moje = z.ucastnikId === ja.id;
        const pj = z.ucastnikId == null;
        return (
          <article key={z.id} className={`hr-zapisek ${moje ? 'moje' : ''} ${pj ? 'pj' : ''}`}>
            <header>
              <strong>{z.autor}</strong>
              <time dateTime={z.vytvoreno}>{casText(z.vytvoreno)}</time>
              {z.stulNazev && z.stulId && stulId && z.stulId !== stulId && <small className="hr-zapisek-zdroj">{z.stulNazev}</small>}
            </header>
            <p>{z.text}</p>
          </article>
        );
      })}
    </div>
  );
}
