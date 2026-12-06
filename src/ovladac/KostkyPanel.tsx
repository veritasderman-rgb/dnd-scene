import { posliUdalost } from './ZvukCil';
import { useState } from 'react';
import { api } from '../api';
import { haptika, Sheet, Stepper } from './Komponenty';
import type { Ctx } from './Komponenty';
import { KOSTKY, nacistKdo, pridatHod, spocitat, ulozitKdo, useHistorieHodu, vycistitHistorii } from './kostky';
import type { Vyhoda } from './kostky';
import { TajnyHodPanel } from './TajnyHod';
import Ikona from '../spolecne/Ikona';

export function KostkyPanel({ c }: { c: Ctx }) {
  const [strany, setStrany] = useState<number>(20);
  const [pocet, setPocet] = useState(1);
  const [mod, setMod] = useState(0);
  const [vyhoda, setVyhoda] = useState<Vyhoda>('normal');
  const [popis, setPopis] = useState('');
  const [kdo, setKdo] = useState(nacistKdo);
  const [tajny, setTajny] = useState(false);
  const [posledni, setPosledni] = useState<ReturnType<typeof pridatHod> | null>(null);
  const historie = useHistorieHodu();
  const jeD20 = strany === 20 && pocet === 1;
  const vh = jeD20 ? vyhoda : 'normal';

  const hodit = async (verejny: boolean) => {
    haptika(25);
    ulozitKdo(kdo.trim());
    const r = spocitat(pocet, strany, mod, vh);
    const h = pridatHod({ ...r, popis: popis.trim(), kdo: kdo.trim(), verejny });
    setPosledni(h);
    if (verejny) {
      try {
        await posliUdalost(c, {
          typ: 'hod',
          vzorec: h.vzorec,
          vysledky: h.vysledky,
          modifikator: h.modifikator,
          soucet: h.soucet,
          popis: h.popis,
          kdo: h.kdo,
        });
      } catch (e) {
        c.chyba('Nepodařilo se poslat hod na TV', e);
      }
    }
  };

  return (
    <div className="kb">
      <div className="kb-kostky" role="radiogroup" aria-label="Typ kostky">
        {KOSTKY.map((k) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={strany === k}
            className={`ov-tl ${strany === k ? 'aktivni' : ''}`}
            onClick={() => {
              haptika(8);
              setStrany(k);
            }}
          >
            d{k}
          </button>
        ))}
      </div>
      <div className="kb-steppery">
        <Stepper hodnota={pocet} min={1} max={20} onZmena={setPocet} popisek="Počet" />
        <Stepper hodnota={mod} min={-20} max={30} onZmena={setMod} popisek="Modifikátor" format={(v) => (v > 0 ? `+${v}` : String(v))} />
      </div>
      {jeD20 && (
        <div className="ov-segment kb-vyhoda" role="radiogroup" aria-label="Výhoda a nevýhoda">
          {([['nevyhoda', 'Nevýhoda'], ['normal', 'Normálně'], ['vyhoda', 'Výhoda']] as const).map(([k, p]) => (
            <button key={k} type="button" role="radio" aria-checked={vyhoda === k} className={vyhoda === k ? 'aktivni' : ''} onClick={() => setVyhoda(k)}>
              {p}
            </button>
          ))}
        </div>
      )}
      <div className="kb-pole">
        <input type="text" placeholder="Co se hází (např. Útok mečem)" value={popis} onChange={(e) => setPopis(e.target.value)} maxLength={60} />
        <input type="text" placeholder="Kdo hází" value={kdo} onChange={(e) => setKdo(e.target.value)} maxLength={40} />
      </div>
      <div className="ov-dva">
        <button type="button" className="ov-tl zlate" onClick={() => hodit(true)}>
          🎲 Hodit veřejně
        </button>
        <button type="button" className="ov-tl" onClick={() => hodit(false)}>
          🙈 Hodit skrytě
        </button>
      </div>

      {posledni && (
        <div className={`kb-vysledek ${posledni.verejny ? '' : 'skryty'}`} aria-live="polite">
          <div className="kb-soucet">{posledni.soucet}</div>
          <div className="kb-detail">
            <b>{posledni.vzorec}</b>
            <span>
              {posledni.oba ? `${posledni.oba.join(' / ')} → ${posledni.vysledky[0]}` : posledni.vysledky.join(' + ')}
              {posledni.modifikator ? ` ${posledni.modifikator > 0 ? '+' : '−'} ${Math.abs(posledni.modifikator)}` : ''}
            </span>
            <small>
              {[posledni.kdo, posledni.popis].filter(Boolean).join(' · ')}
              {posledni.verejny ? ' · na TV' : ' · skrytý hod'}
            </small>
          </div>
        </div>
      )}

      <button type="button" className={`ov-tl siroke ${tajny ? 'aktivni' : ''}`} aria-expanded={tajny} onClick={() => setTajny(!tajny)}>
        🕵 Tajný hod za družinu
      </button>
      {tajny && <TajnyHodPanel c={c} />}

      {historie.length > 0 && (
        <>
          <div className="ov-podnadpis kb-hist-hlava">
            Poslední hody
            <button type="button" className="kb-vycistit" onClick={vycistitHistorii}>
              Vymazat
            </button>
          </div>
          <ul className="kb-historie">
            {historie.map((h) => (
              <li key={h.id} className={h.verejny ? '' : 'skryty'}>
                <b>{h.soucet}</b>
                <span>
                  {h.vzorec}
                  {h.kdo || h.popis ? ` · ${[h.kdo, h.popis].filter(Boolean).join(' · ')}` : ''}
                </span>
                <em>{h.verejny ? 'TV' : 'skrytě'}</em>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

/** Plovoucí tlačítko 🎲 dostupné v každém tabu. */
export function KostkyPlovouci({ c }: { c: Ctx }) {
  const [otevreno, setOtevreno] = useState(false);
  return (
    <>
      <button type="button" className="kb-plovouci" aria-label="Kostky" onClick={() => setOtevreno(true)}>
        <Ikona nazev="kostka" velikost={28} />
      </button>
      {otevreno && (
        <Sheet nadpis="Kostky" siroky onZavrit={() => setOtevreno(false)}>
          <KostkyPanel c={c} />
        </Sheet>
      )}
    </>
  );
}
