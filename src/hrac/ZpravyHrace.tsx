import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api';
import type { ZpravaHraci } from '../types';
import { zpravaChyby } from './pomocne';

export function casText(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const dnes = new Date();
  const stejnyDen = d.toDateString() === dnes.toDateString();
  const cas = d.toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' });
  return stejnyDen ? cas : `${d.getDate()}. ${d.getMonth() + 1}. ${cas}`;
}

/** Zprávy od Pána jeskyně: dotazuje se každých 5 s, vrací všechny a nepřečtené. */
export function useZpravy(klic: string, zapnuto = true) {
  const [zpravy, setZpravy] = useState<ZpravaHraci[]>([]);
  const nactiRef = useRef<() => Promise<void>>(async () => {});

  const nacti = useCallback(async () => {
    try {
      const z = await api.hracZpravy(klic);
      if (Array.isArray(z)) setZpravy(z);
    } catch {
      /* spojení se obnoví při dalším dotazu */
    }
  }, [klic]);
  nactiRef.current = nacti;

  useEffect(() => {
    if (!zapnuto) return;
    nacti();
    const t = setInterval(() => {
      if (!document.hidden) nactiRef.current();
    }, 5000);
    const vis = () => !document.hidden && nactiRef.current();
    document.addEventListener('visibilitychange', vis);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', vis);
    };
  }, [nacti, zapnuto]);

  const neprectene = zpravy.filter((z) => !z.precteno).sort((a, b) => a.id - b.id);
  return { zpravy, neprectene, obnovit: nacti };
}

/** Jemná celoobrazovková karta se soukromou zprávou na pergamenu. */
export function ZpravaKarta({ zpravy, klic, onPrecteno }: { zpravy: ZpravaHraci[]; klic: string; onPrecteno: () => void }) {
  const [pracuje, setPracuje] = useState(false);
  const [chyba, setChyba] = useState('');
  const vibrovano = useRef(0);

  const nejnovejsi = zpravy.length ? zpravy[zpravy.length - 1].id : 0;
  useEffect(() => {
    if (nejnovejsi && nejnovejsi !== vibrovano.current) {
      vibrovano.current = nejnovejsi;
      try {
        navigator.vibrate?.([120, 60, 120]);
      } catch {
        /* vibrace je jen doplněk a prohlížeč ji může odmítnout */
      }
    }
  }, [nejnovejsi]);

  const rozumim = async () => {
    setPracuje(true);
    setChyba('');
    try {
      await api.hracPrecteno(klic);
      onPrecteno();
    } catch (e) {
      setChyba(zpravaChyby(e));
    } finally {
      setPracuje(false);
    }
  };

  return (
    <div className="hr-zprava-zaves" role="alertdialog" aria-label="Soukromá zpráva od Pána jeskyně">
      <div className="hr-zprava-pergamen">
        <div className="hr-zprava-pecet" aria-hidden>
          ✦
        </div>
        <h2>Soukromá zpráva od Pána jeskyně</h2>
        <div className="hr-zprava-texty">
          {zpravy.map((z) => (
            <p key={z.id}>{z.text}</p>
          ))}
        </div>
        {chyba && <p className="hr-hp-chyba">{chyba}</p>}
        <button type="button" className="hr-tlacitko zlate" disabled={pracuje} onClick={rozumim}>
          {pracuje ? 'Potvrzuji…' : 'Rozumím'}
        </button>
      </div>
    </div>
  );
}
