import type { SablonaDosahu } from '../types';
import { barvaHp } from '../mapa/tokeny';
import type { Bojovnik } from './model';

export const PRESETY_AOE: { nazev: string; tvar: SablonaDosahu['tvar']; velikost: number; sirka?: number; barva: string }[] = [
  { nazev: 'Ohnivá koule', tvar: 'kruh', velikost: 20, barva: '#f97316' },
  { nazev: 'Hromová vlna', tvar: 'ctverec', velikost: 15, barva: '#38bdf8' },
  { nazev: 'Hořící ruce', tvar: 'kuzel', velikost: 15, barva: '#ef4444' },
  { nazev: 'Blesk', tvar: 'cara', velikost: 100, sirka: 5, barva: '#facc15' },
  { nazev: 'Kužel chladu', tvar: 'kuzel', velikost: 60, barva: '#7dd3fc' },
  { nazev: 'Dech draka', tvar: 'kuzel', velikost: 30, barva: '#dc2626' },
];

const NAZVY_TVARU: Record<SablonaDosahu['tvar'], string> = { kruh: 'Koule', kuzel: 'Kužel', cara: 'Čára', ctverec: 'Krychle' };

interface Props {
  sablona: SablonaDosahu;
  zasazeni: Bojovnik[];
  /** jména těch, kdo jsou v oblasti, ale od počátku kouzla úplně za zdí */
  zaZdi?: string[];
  polovina: ReadonlySet<string>;
  naTv: boolean;
  onSablona: (s: SablonaDosahu) => void;
  onPolovina: (klic: string) => void;
  onVsichniPolovina: (v: boolean) => void;
  onNaTv: (v: boolean) => void;
  onZranit: () => void;
  onZavrit: () => void;
}

/** Plošné kouzlo: šablona na mapě (tažením po mapě ji posuneš nebo natočíš), kdo je zasažen, ½ za záchranu, hromadné zranění. */
export default function PlosneKouzlo({ sablona: s, zasazeni, zaZdi, polovina, naTv, onSablona, onPolovina, onVsichniPolovina, onNaTv, onZranit, onZavrit }: Props) {
  const nastav = (z: Partial<SablonaDosahu>) => onSablona({ ...s, ...z });
  return (
    <section className="bjp-sekce bja">
      <div className="bjp-sekce-hlava">
        <h3>💥 Plošné kouzlo</h3>
        <button type="button" className="bj-tl male" onClick={onZavrit}>Zavřít</button>
      </div>
      <p className="bja-napoveda">{s.tvar === 'kuzel' || s.tvar === 'cara' ? 'Táhni po mapě: šablona vychází od postavy na tahu a míří za prstem.' : 'Ťukni nebo táhni po mapě: šablona se posune na to místo.'}</p>
      <div className="bja-presety">
        {PRESETY_AOE.map((p) => (
          <button key={p.nazev} type="button" className={s.nazev === p.nazev ? 'zap' : ''} onClick={() => nastav({ nazev: p.nazev, tvar: p.tvar, velikost: p.velikost, sirka: p.sirka, barva: p.barva })}>
            <b>{p.nazev}</b>
            <small>{NAZVY_TVARU[p.tvar]} {p.tvar === 'cara' ? `${p.velikost}×${p.sirka ?? 5}` : p.velikost} ft</small>
          </button>
        ))}
      </div>
      <div className="bja-radek">
        <div className="bj-segment">
          {(['kruh', 'ctverec', 'kuzel', 'cara'] as const).map((t) => (
            <button key={t} type="button" className={s.tvar === t ? 'zap' : ''} onClick={() => nastav({ tvar: t, sirka: t === 'cara' ? s.sirka ?? 5 : undefined })}>{NAZVY_TVARU[t]}</button>
          ))}
        </div>
        <div className="bja-velikost">
          <button type="button" className="bj-ikona" onClick={() => nastav({ velikost: Math.max(5, s.velikost - 5) })} aria-label="Menší">−</button>
          <span>{s.velikost} ft</span>
          <button type="button" className="bj-ikona" onClick={() => nastav({ velikost: Math.min(300, s.velikost + 5) })} aria-label="Větší">+</button>
        </div>
      </div>
      <div className="bjp-sekce-hlava">
        <small>Zasaženo: {zasazeni.length}</small>
        {zasazeni.length > 0 && (
          <button type="button" className="bj-tl male" onClick={() => onVsichniPolovina(polovina.size < zasazeni.length)}>
            {polovina.size < zasazeni.length ? '½ všem' : 'Plné všem'}
          </button>
        )}
      </div>
      <ul className="bja-seznam">
        {zasazeni.length === 0 && <li className="bj-prazdno">V šabloně nikdo není.</li>}
        {zaZdi && zaZdi.length > 0 && <li className="bj-prazdno">🧱 Za zdí (nezasaženi): {zaZdi.join(', ')}</li>}
        {zasazeni.map((b) => {
          const klic = b.t?.id ?? b.p.id;
          const pul = polovina.has(klic);
          const pomer = b.hp != null && b.hpMax ? Math.max(0, Math.min(1, b.hp / b.hpMax)) : null;
          return (
            <li key={klic} style={{ ['--kat' as string]: b.barva }}>
              <span className="bja-jmeno">
                <b>{b.nazev}</b>
                {pomer != null && <span className="bj-hp-lista"><span style={{ width: `${pomer * 100}%`, background: barvaHp(pomer) }} /></span>}
              </span>
              <span className="bja-hp">{b.hp ?? '—'}/{b.hpMax ?? '?'}</span>
              <button type="button" className={`bj-prep ${pul ? 'zap' : ''}`} aria-pressed={pul} onClick={() => onPolovina(klic)} title="Úspěšná záchrana = polovina zranění">
                {pul ? '½ záchrana' : 'plné'}
              </button>
            </li>
          );
        })}
      </ul>
      <label className="bjs-check">
        <input type="checkbox" checked={naTv} onChange={(e) => onNaTv(e.target.checked)} />
        <span>Ukázat šablonu na TV</span>
      </label>
      <button type="button" className="bj-akce zasah siroke" onClick={onZranit} disabled={!zasazeni.length}>💥 Zranit zasažené ({zasazeni.length})</button>
    </section>
  );
}
