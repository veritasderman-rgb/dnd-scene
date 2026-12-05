import Tip from '../spolecne/Tip';
import { useState } from 'react';
import { Sheet, haptika } from './Komponenty';
import type { Bojovnik } from './BojHp';
import { maHp } from './BojHp';

const RYCHLE = [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20];

export interface CilVolba {
  b: Bojovnik;
  polovina: boolean;
}

interface Props {
  vse: Bojovnik[];
  vychozi: Bojovnik;
  utocnici: string[];
  vychoziUtocnik: string;
  nahled: (b: Bojovnik, zmena: number, polovina: boolean) => { hp: number | null; hpMax: number | null } | null;
  onPotvrdit: (cile: CilVolba[], zmena: number, kdo: string | null) => void;
  onZavrit: () => void;
  /** jen zásah, nebo jen léčení (jinak obě tlačítka) */
  rezim?: 'zasah' | 'leceni';
}

/** Spodní list „Zásah / Léčení“: cíl → číslo → tlačítko. Víc cílů najednou (kulový blesk) s polovinou u každého. */
export default function ZraneniSheet({ vse, vychozi, utocnici, vychoziUtocnik, nahled, onPotvrdit, onZavrit, rezim }: Props) {
  const [cislo, setCislo] = useState('');
  const [vybrani, setVybrani] = useState<string[]>([vychozi.klic]);
  const [polovina, setPolovina] = useState<Record<string, boolean>>({});
  const [vice, setVice] = useState(false);
  const [utocnik, setUtocnik] = useState(vychoziUtocnik);

  const n = Number(cislo || 0);
  const cile = vybrani.map((k) => vse.find((b) => b.klic === k)).filter((b): b is Bojovnik => Boolean(b));
  const platne = cile.filter(maHp);
  const mozno = n > 0 && platne.length > 0;

  const cifra = (d: string) => {
    haptika(6);
    setCislo((c) => {
      const novy = (c + d).replace(/^0+(?=\d)/, '');
      return novy.length > 3 ? c : novy;
    });
  };
  const prepnout = (k: string) => {
    haptika(8);
    setVybrani((v) => (v.includes(k) ? (v.length > 1 ? v.filter((x) => x !== k) : v) : [...v, k]));
  };
  const hromadne = (fn: (b: Bojovnik) => boolean) => {
    const k = vse.filter((b) => maHp(b) && !b.mrtvy && fn(b)).map((b) => b.klic);
    if (k.length) setVybrani(k);
  };

  const jdi = (znamenko: 1 | -1) => {
    if (!mozno) return;
    onPotvrdit(
      platne.map((b) => ({ b, polovina: znamenko < 0 && Boolean(polovina[b.klic]) })),
      znamenko * n,
      utocnik || null,
    );
  };

  const jedenCil = cile.length === 1;

  return (
    <Sheet nadpis={rezim === 'zasah' ? 'Zásah' : rezim === 'leceni' ? 'Léčení' : 'Zásah / Léčení'} onZavrit={onZavrit}>
      <div className="zs">
        <ul className="zs-cile">
          {cile.map((b) => {
            const ma = maHp(b);
            const ph = Boolean(polovina[b.klic]);
            const v = n > 0 && ma ? nahled(b, -n, ph) : null;
            return (
              <li key={b.klic} className="zs-cil">
                <div className="zs-cil-text">
                  <b>{b.nazev}</b>
                  <small>
                    {ma ? (
                      <>
                        {b.hp ?? b.hpMax}
                        {b.hpMax != null ? `/${b.hpMax}` : ''} HP
                        {v && v.hp != null && (
                          <span className="zs-nahled">
                            {' '}
                            → {v.hp}
                            {v.hpMax != null ? `/${v.hpMax}` : ''}
                          </span>
                        )}
                      </>
                    ) : (
                      'Cíl nemá nastavené HP'
                    )}
                  </small>
                </div>
                <button
                  type="button"
                  className={`ov-tl maly zs-pul ${ph ? 'aktivni' : ''}`}
                  aria-pressed={ph}
                  aria-label={`Polovina zranění: ${b.nazev}`}
                  title="Zranění se sníží na polovinu"
                  onClick={() => {
                    haptika(8);
                    setPolovina((p) => ({ ...p, [b.klic]: !p[b.klic] }));
                  }}
                >
                  ½ polovina
                </button>
                <Tip nadpis="Polovina zranění" strana="nahore">Zranění se sníží na polovinu (zaokrouhleno dolů), například když cíl uspěl v záchraně a kouzlo ho zasáhne jen napůl.</Tip>
              </li>
            );
          })}
        </ul>

        <button type="button" className={`ov-tl siroke zs-vice ${vice ? 'aktivni' : ''}`} onClick={() => setVice(!vice)}>
          {vice ? 'Hotovo s výběrem cílů' : `+ další cíl${jedenCil ? '' : ` (${cile.length})`}`}
        </button>

        {vice && (
          <div className="zs-vyber">
            <div className="zs-hromadne">
              <button type="button" className="ov-tl maly" onClick={() => hromadne((b) => !b.hrac && b.kategorie === 'nepritel')}>
                Všichni nepřátelé
              </button>
              <button type="button" className="ov-tl maly" onClick={() => hromadne((b) => b.hrac)}>
                Všichni hráči
              </button>
            </div>
            <ul>
              {vse.map((b) => {
                const on = vybrani.includes(b.klic);
                return (
                  <li key={b.klic}>
                    <button type="button" className={`zs-vyber-radek ${on ? 'on' : ''} ${b.mrtvy ? 'mrtvy' : ''}`} aria-pressed={on} onClick={() => prepnout(b.klic)} disabled={!maHp(b)}>
                      <span className="zs-krabicka" aria-hidden>
                        {on ? '✓' : ''}
                      </span>
                      <span className="zs-vyber-jmeno">{b.nazev}</span>
                      <small>{maHp(b) ? `${b.hp ?? b.hpMax}${b.hpMax != null ? `/${b.hpMax}` : ''}` : 'bez HP'}</small>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        <div className={`zs-cislo ${n > 0 ? '' : 'prazdne'}`} aria-live="polite" aria-label="Zadané číslo">
          {n}
        </div>

        <div className="zs-rychle" role="group" aria-label="Rychlé hodnoty">
          {RYCHLE.map((r) => (
            <button
              key={r}
              type="button"
              className={`ov-tl ${n === r ? 'aktivni' : ''}`}
              onClick={() => {
                haptika(8);
                setCislo(String(r));
              }}
            >
              {r}
            </button>
          ))}
        </div>

        <div className="zs-klavesnice" role="group" aria-label="Číselná klávesnice">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
            <button key={d} type="button" className="ov-tl" onClick={() => cifra(d)}>
              {d}
            </button>
          ))}
          <button type="button" className="ov-tl" aria-label="Vymazat vše" onClick={() => setCislo('')}>
            C
          </button>
          <button type="button" className="ov-tl" onClick={() => cifra('0')}>
            0
          </button>
          <button type="button" className="ov-tl" aria-label="Smazat poslední číslici" onClick={() => setCislo((c) => c.slice(0, -1))}>
            ⌫
          </button>
        </div>

        <label className="zs-kdo">
          <span>Kdo</span>
          <select value={utocnik} onChange={(e) => setUtocnik(e.target.value)} aria-label="Kdo zasáhl nebo léčí">
            <option value="">(nikdo)</option>
            {Array.from(new Set(utocnici)).map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
        </label>

        <div className="zs-akce">
          {rezim !== 'leceni' && (
            <button type="button" className="ov-tl zs-zasah" disabled={!mozno} onClick={() => jdi(-1)}>
              Zásah −{n}
            </button>
          )}
          {rezim !== 'zasah' && (
            <button type="button" className="ov-tl zs-leceni" disabled={!mozno} onClick={() => jdi(1)}>
              Léčení +{n}
            </button>
          )}
        </div>
      </div>
    </Sheet>
  );
}
