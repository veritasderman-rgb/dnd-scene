import { useEffect, useState } from 'react';
import type { PolozkaIniciativy } from '../types';
import { hodKostkou, zpravaChyby } from './pomocne';

interface Props {
  /** moje položka v pořadí (pokud už existuje) */
  moje: PolozkaIniciativy | null;
  /** bonus k iniciativě z vizitky (bonusy.iniciativa), pokud ho PJ nastavil */
  bonus: number | undefined;
  onZapsat: (hodnota: number) => Promise<void>;
}

/** Karta „Hodit iniciativu“: d20 + bonus, nebo ruční zadání čísla z fyzické kostky. */
export default function IniciativaHrace({ moje, bonus, onZapsat }: Props) {
  const [rezim, setRezim] = useState<'volba' | 'cislo'>('volba');
  const [cislo, setCislo] = useState('');
  const [pracuje, setPracuje] = useState(false);
  const [chyba, setChyba] = useState('');
  const [posledni, setPosledni] = useState<{ kostka: number; bonus: number; soucet: number } | null>(null);

  const zapsano = moje && Number.isFinite(moje.hodnota) ? moje.hodnota : null;
  useEffect(() => {
    if (zapsano != null) setRezim('volba');
  }, [zapsano]);

  const poslat = async (n: number) => {
    setPracuje(true);
    setChyba('');
    try {
      await onZapsat(n);
      setCislo('');
      setRezim('volba');
    } catch (e) {
      setChyba(zpravaChyby(e));
    } finally {
      setPracuje(false);
    }
  };

  const hodit = async () => {
    const b = bonus ?? 0;
    const kostka = hodKostkou(20);
    setPosledni({ kostka, bonus: b, soucet: kostka + b });
    try {
      navigator.vibrate?.(25);
    } catch {
      /* vibrace je jen doplněk a prohlížeč ji může odmítnout */
    }
    await poslat(kostka + b);
  };

  const n = cislo.trim() === '' ? NaN : Math.round(Number(cislo));
  const platne = Number.isFinite(n) && n >= -10 && n <= 60;
  const hotovo = zapsano != null && zapsano !== 0;

  return (
    <section className={`hr-karta hr-iniciativa-karta ${hotovo ? 'hotovo' : 'vyzva'}`}>
      <h3>Moje iniciativa</h3>
      {hotovo && (
        <div className="hr-ini-zapsano" role="status">
          Zapsáno: <strong>{zapsano}</strong>
        </div>
      )}
      {!hotovo && <p className="hr-drobne">Boj začal. Hoď si iniciativu, ať se zapíšeš do pořadí.</p>}

      {rezim === 'volba' && (
        <div className="hr-ini-akce">
          <button type="button" className={`hr-tlacitko ${hotovo ? '' : 'zlate'} hr-ini-velke`} disabled={pracuje} onClick={hodit}>
            {pracuje ? 'Zapisuji…' : hotovo ? 'Hodit znovu' : `Hodit iniciativu (d20${bonus != null ? (bonus >= 0 ? ` + ${bonus}` : ` − ${Math.abs(bonus)}`) : ''})`}
          </button>
          <button type="button" className="hr-tlacitko" disabled={pracuje} onClick={() => setRezim('cislo')}>
            Zadat číslo z kostky
          </button>
        </div>
      )}

      {rezim === 'cislo' && (
        <form
          className="hr-ini-cislo"
          onSubmit={(e) => {
            e.preventDefault();
            if (platne && !pracuje) void poslat(n);
          }}
        >
          <label>
            <span className="hr-drobne">Celkový výsledek (kostka i bonus)</span>
            <input className="hr-pole" type="number" inputMode="numeric" min={-10} max={60} autoFocus value={cislo} onChange={(e) => setCislo(e.target.value)} placeholder="např. 17" />
          </label>
          <div className="hr-ini-akce">
            <button type="submit" className="hr-tlacitko zlate" disabled={!platne || pracuje}>
              {pracuje ? 'Zapisuji…' : 'Zapsat'}
            </button>
            <button type="button" className="hr-tlacitko" onClick={() => setRezim('volba')}>
              Zpět
            </button>
          </div>
        </form>
      )}

      {posledni && rezim === 'volba' && hotovo && (
        <p className="hr-drobne">
          Hod: {posledni.kostka}
          {posledni.bonus ? ` ${posledni.bonus > 0 ? '+' : '−'} ${Math.abs(posledni.bonus)}` : ''} = {posledni.soucet}
        </p>
      )}
      {chyba && (
        <p className="hr-hp-chyba" role="alert">
          {chyba}
        </p>
      )}
    </section>
  );
}
