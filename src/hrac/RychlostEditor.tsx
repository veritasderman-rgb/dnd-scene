import { useState } from 'react';
import { api } from '../api';
import { VYCHOZI_RYCHLOST, stopyNaMetry } from '../boj/vzdalenost';
import { zpravaChyby } from './pomocne';

const KROK = 5;
const MIN = 5;
const MAX = 120;
const metry = (stopy: number) => String(stopyNaMetry(stopy)).replace('.', ',');

/** Moje rychlost chůze (v metrech, 1,5 m = 1 políčko): počítá se s ní hlídání pohybu v boji. */
export default function RychlostEditor({ klic, rychlost, onUlozeno, onToast }: { klic: string; rychlost: number | undefined; onUlozeno: (stopy: number | null) => void; onToast: (t: string) => void }) {
  const platna = rychlost && rychlost > 0 ? rychlost : null;
  const [hodnota, setHodnota] = useState(platna ?? VYCHOZI_RYCHLOST);
  const [pracuje, setPracuje] = useState(false);
  const [chyba, setChyba] = useState('');
  const zmeneno = hodnota !== (platna ?? VYCHOZI_RYCHLOST);

  const ulozit = async (stopy: number | null) => {
    setPracuje(true);
    setChyba('');
    try {
      await api.hracProfil(klic, { rychlost: stopy });
      onUlozeno(stopy);
      setHodnota(stopy ?? VYCHOZI_RYCHLOST);
      onToast(stopy ? `Rychlost uložena: ${metry(stopy)} m` : 'Rychlost je zpět na výchozích 9 m');
    } catch (e) {
      setChyba(zpravaChyby(e));
    } finally {
      setPracuje(false);
    }
  };

  return (
    <section className="hr-karta hr-rychlost">
      <h3>Moje rychlost</h3>
      <p className="hr-drobne">Kolik metrů ujdeš za tah. Podle ní hlídá pohyb na mapě v boji.</p>
      <div className="hr-rychlost-radek">
        <button type="button" className="hr-tlacitko" aria-label="Rychlost: méně" disabled={hodnota <= MIN || pracuje} onClick={() => setHodnota((h) => Math.max(MIN, h - KROK))}>
          −
        </button>
        <div className="hr-rychlost-hodnota" aria-live="polite">
          <b>{metry(hodnota)} m</b>
          <small>{Math.floor(hodnota / 5)} polí na tah</small>
        </div>
        <button type="button" className="hr-tlacitko" aria-label="Rychlost: více" disabled={hodnota >= MAX || pracuje} onClick={() => setHodnota((h) => Math.min(MAX, h + KROK))}>
          +
        </button>
      </div>
      {chyba && (
        <p className="hr-hp-chyba" role="alert">
          {chyba}
        </p>
      )}
      <div className="hr-rychlost-tl">
        <button type="button" className="hr-tlacitko zlate" disabled={!zmeneno || pracuje} onClick={() => ulozit(hodnota)}>
          {pracuje ? 'Ukládám…' : 'Uložit rychlost'}
        </button>
        {platna && platna !== VYCHOZI_RYCHLOST && (
          <button type="button" className="hr-tlacitko" disabled={pracuje} onClick={() => ulozit(null)}>
            Výchozích 9 m
          </button>
        )}
      </div>
    </section>
  );
}
