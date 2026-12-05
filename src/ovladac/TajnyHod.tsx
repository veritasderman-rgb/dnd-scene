import { useMemo, useState } from 'react';
import { haptika } from './Komponenty';
import type { Ctx } from './Komponenty';
import { hodKostkou } from './kostky';

/** Dovednosti a záchranné hody pro tajné hody a editor bonusů hráče. Klíče se ukládají do HracVerejny.bonusy. */
export const DOVEDNOSTI: { klic: string; nazev: string; zkratka: string }[] = [
  { klic: 'vnimani', nazev: 'Vnímání', zkratka: 'Vnímání' },
  { klic: 'vhled', nazev: 'Vhled', zkratka: 'Vhled' },
  { klic: 'patrani', nazev: 'Pátrání', zkratka: 'Pátrání' },
  { klic: 'prezit', nazev: 'Přežití', zkratka: 'Přežití' },
  { klic: 'nenapadnost', nazev: 'Nenápadnost', zkratka: 'Nenápadnost' },
  { klic: 'atletika', nazev: 'Atletika', zkratka: 'Atletika' },
  { klic: 'akrobacie', nazev: 'Akrobacie', zkratka: 'Akrobacie' },
  { klic: 'mystika', nazev: 'Mystika', zkratka: 'Mystika' },
  { klic: 'zachrSil', nazev: 'Záchrana Síla', zkratka: 'Zách. Sil' },
  { klic: 'zachrObr', nazev: 'Záchrana Obratnost', zkratka: 'Zách. Obr' },
  { klic: 'zachrOdl', nazev: 'Záchrana Odolnost', zkratka: 'Zách. Odl' },
  { klic: 'zachrInt', nazev: 'Záchrana Inteligence', zkratka: 'Zách. Int' },
  { klic: 'zachrMou', nazev: 'Záchrana Moudrost', zkratka: 'Zách. Mou' },
  { klic: 'zachrCha', nazev: 'Záchrana Charisma', zkratka: 'Zách. Cha' },
];

interface Vysledek {
  id: number;
  jmeno: string;
  postava: string;
  barva: string;
  kostka: number;
  bonus: number;
  soucet: number;
}

const znamenko = (n: number) => (n >= 0 ? `+${n}` : `−${Math.abs(n)}`);

/** Tajný hod za celou družinu: d20 + bonus každého hráče se počítá jen tady, na server se nic neposílá. */
export function TajnyHodPanel({ c }: { c: Ctx }) {
  const hraci = c.stul.hraci;
  const [klic, setKlic] = useState('vnimani');
  const [dc, setDc] = useState('');
  const [vysledky, setVysledky] = useState<{ klic: string; dc: number | null; radky: Vysledek[] } | null>(null);

  const dovednost = DOVEDNOSTI.find((d) => d.klic === klic) ?? DOVEDNOSTI[0];
  const hodit = () => {
    haptika(25);
    const radky = hraci
      .map((h) => {
        const kostka = hodKostkou(20);
        const bonus = Number(h.bonusy?.[klic] ?? 0) || 0;
        return { id: h.id, jmeno: h.jmeno, postava: h.postava, barva: h.barva, kostka, bonus, soucet: kostka + bonus };
      })
      .sort((a, b) => b.soucet - a.soucet || b.kostka - a.kostka);
    const cislo = dc.trim() === '' ? null : Number(dc.replace(',', '.'));
    setVysledky({ klic, dc: cislo != null && Number.isFinite(cislo) ? cislo : null, radky });
  };

  const zobraz = useMemo(() => vysledky, [vysledky]);
  const prekonali = zobraz?.dc != null ? zobraz.radky.filter((r) => r.soucet >= zobraz.dc!).length : null;

  return (
    <div className="th">
      <p className="ov-napoveda" style={{ marginTop: 0 }}>Hodí d20 + bonus za každého hráče. Výsledek vidíš jen ty, na TV ani hráčům se nic neposílá.</p>
      {hraci.length === 0 ? (
        <p className="ov-prazdno">Nejsou tu žádní hráči. Přidej je v menu „Hráči“.</p>
      ) : (
        <>
          <div className="th-radek">
            <label className="ov-pole">
              <span>Dovednost / záchrana</span>
              <select className="od-select" value={klic} onChange={(e) => setKlic(e.target.value)}>
                {DOVEDNOSTI.map((d) => (
                  <option key={d.klic} value={d.klic}>
                    {d.nazev}
                  </option>
                ))}
              </select>
            </label>
            <label className="ov-pole th-dc">
              <span>Obtížnost (DC)</span>
              <input type="number" inputMode="numeric" className="od-select" value={dc} placeholder="–" onChange={(e) => setDc(e.target.value)} />
            </label>
          </div>
          <button type="button" className="ov-tl zlate siroke" style={{ marginTop: 0 }} onClick={hodit}>
            🕵 Tajný hod za družinu ({hraci.length})
          </button>
        </>
      )}
      {zobraz && (
        <div className="th-vysledky" aria-live="polite">
          <div className="ov-podnadpis" style={{ marginTop: 14 }}>
            {DOVEDNOSTI.find((d) => d.klic === zobraz.klic)?.nazev ?? dovednost.nazev}
            {zobraz.dc != null ? ` · DC ${zobraz.dc} · uspěje ${prekonali} z ${zobraz.radky.length}` : ''}
          </div>
          <ul>
            {zobraz.radky.map((r) => {
              const ok = zobraz.dc != null ? r.soucet >= zobraz.dc : null;
              return (
                <li key={r.id} className={ok === null ? '' : ok ? 'uspech' : 'neuspech'}>
                  <span className="hr-barva th-barva" style={{ background: r.barva }} aria-hidden="true" />
                  <span className="th-jmeno">
                    {r.postava || r.jmeno}
                    <small>
                      d20 {r.kostka}
                      {r.kostka === 20 ? ' (20!)' : r.kostka === 1 ? ' (1…)' : ''} {znamenko(r.bonus)}
                    </small>
                  </span>
                  <b className="th-soucet">{r.soucet}</b>
                  {ok !== null && <span className="th-znak" aria-label={ok ? 'Uspěl' : 'Neuspěl'}>{ok ? '✓' : '✗'}</span>}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
