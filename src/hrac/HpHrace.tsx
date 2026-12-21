import { useEffect, useState } from 'react';
import type { Token } from '../types';
import { zpravaChyby } from './pomocne';

const RYCHLE = [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20];

export type RezimHp = 'zasah' | 'leceni';

function vibrace(ms = 8) {
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* vibrace je jen doplněk a prohlížeč ji může odmítnout */
  }
}

/** Spodní list: hráč si sám zapíše zásah nebo léčení své postavy (číselná klávesnice). */
export default function HpHrace({
  token,
  rezim: vychozi,
  onPotvrdit,
  onZavrit,
}: {
  token: Token;
  rezim: RezimHp;
  /** kladné = léčení, záporné = zásah */
  onPotvrdit: (zmena: number) => Promise<void>;
  onZavrit: () => void;
}) {
  const [rezim, setRezim] = useState<RezimHp>(vychozi);
  const [cislo, setCislo] = useState('');
  const [pracuje, setPracuje] = useState(false);
  const [chyba, setChyba] = useState('');

  useEffect(() => {
    const f = (e: KeyboardEvent) => e.key === 'Escape' && onZavrit();
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, [onZavrit]);

  const n = Number(cislo || 0);
  const max = token.hpMax;
  const ted = token.hp ?? max ?? 0;
  const znam = rezim === 'zasah' ? -1 : 1;
  let nove = ted + znam * n;
  if (max != null) nove = Math.min(max, nove);
  nove = Math.max(0, nove);

  const cifra = (d: string) => {
    vibrace(6);
    setChyba('');
    setCislo((c) => {
      const novy = (c + d).replace(/^0+(?=\d)/, '');
      return novy.length > 3 ? c : novy;
    });
  };

  const potvrdit = async () => {
    if (!n || pracuje) return;
    setPracuje(true);
    setChyba('');
    try {
      await onPotvrdit(znam * n);
    } catch (e) {
      setChyba(zpravaChyby(e));
      setPracuje(false);
    }
  };

  return (
    <div className="hr-hp-zaves" onClick={onZavrit}>
      <div className="hr-hp-list" role="dialog" aria-label="Upravit životy" onClick={(e) => e.stopPropagation()}>
        <div className="hr-hp-list-hlava">
          <div>
            <h3>{token.nazev || 'Moje postava'}</h3>
            <p className="hr-drobne">
              Životy {ted}
              {max != null ? ` / ${max}` : ''}
            </p>
          </div>
          <button type="button" className="hr-kulate" aria-label="Zavřít" onClick={onZavrit}>
            ✕
          </button>
        </div>

        <div className="hr-hp-rezim" role="radiogroup" aria-label="Druh změny">
          <button type="button" role="radio" aria-checked={rezim === 'zasah'} className={rezim === 'zasah' ? 'on zasah' : ''} onClick={() => setRezim('zasah')}>
            Dostal jsem zásah
          </button>
          <button type="button" role="radio" aria-checked={rezim === 'leceni'} className={rezim === 'leceni' ? 'on leceni' : ''} onClick={() => setRezim('leceni')}>
            Léčení
          </button>
        </div>

        <div className={`hr-hp-cislo ${rezim}`} aria-live="polite">
          <span>{n > 0 ? `${rezim === 'zasah' ? '−' : '+'}${n}` : '0'}</span>
          {n > 0 && (
            <small>
              → {nove}
              {max != null ? ` / ${max}` : ''}
            </small>
          )}
        </div>

        <div className="hr-hp-rychle">
          {RYCHLE.map((r) => (
            <button
              key={r}
              type="button"
              className={n === r ? 'on' : ''}
              onClick={() => {
                vibrace();
                setChyba('');
                setCislo(String(r));
              }}
            >
              {r}
            </button>
          ))}
        </div>

        <div className="hr-hp-klavesnice">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
            <button key={d} type="button" onClick={() => cifra(d)}>
              {d}
            </button>
          ))}
          <button type="button" aria-label="Vymazat vše" onClick={() => setCislo('')}>
            C
          </button>
          <button type="button" onClick={() => cifra('0')}>
            0
          </button>
          <button type="button" aria-label="Smazat poslední číslici" onClick={() => setCislo((c) => c.slice(0, -1))}>
            ⌫
          </button>
        </div>

        {chyba && <p className="hr-hp-chyba" role="alert">{chyba}</p>}

        <button type="button" className={`hr-hp-potvrdit ${rezim}`} disabled={!n || pracuje} onClick={potvrdit}>
          {pracuje ? 'Ukládám…' : rezim === 'zasah' ? `Dostal jsem zásah −${n}` : `Léčení +${n}`}
        </button>
      </div>
    </div>
  );
}
