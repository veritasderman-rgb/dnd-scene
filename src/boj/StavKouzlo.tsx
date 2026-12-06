import { useState } from 'react';
import { createPortal } from 'react-dom';
import { STAVY_ZETONU } from '../types';

export interface PresetKouzla {
  nazev: string;
  stavy: string[];
  kola: number | null;
  koncentrace: boolean;
}

/** Rychlé předvolby kouzel a efektů (pravidla 2024, trvání v kolech; 1 minuta = 10 kol). */
export const PRESETY_KOUZEL: PresetKouzla[] = [
  { nazev: 'Požehnání', stavy: ['pozehnany'], kola: 10, koncentrace: true },
  { nazev: 'Prokletí', stavy: ['proklety'], kola: 10, koncentrace: true },
  { nazev: 'Svázání osoby', stavy: ['paralyzovany'], kola: 10, koncentrace: true },
  { nazev: 'Uspání', stavy: ['bezvedomi'], kola: 10, koncentrace: true },
  { nazev: 'Strach', stavy: ['vystraseny'], kola: 10, koncentrace: true },
  { nazev: 'Zmatení', stavy: [], kola: 10, koncentrace: true },
  { nazev: 'Okouzlení osoby', stavy: ['zmameny'], kola: 10, koncentrace: false },
  { nazev: 'Neviditelnost', stavy: ['neviditelny'], kola: 10, koncentrace: true },
  { nazev: 'Omráčení', stavy: ['omraceny'], kola: 1, koncentrace: false },
  { nazev: 'Sražen k zemi', stavy: ['lezici'], kola: null, koncentrace: false },
];

/** Stavy k ručnímu výběru (bez automatických zranění). */
const VYBER = STAVY_ZETONU.filter((s) => !['zraneny', 'vazneZraneny'].includes(s.klic));

export interface VolbaStavu {
  nazev: string;
  stavy: string[];
  kola: number | null;
  koncentrace: boolean;
  verejny: boolean;
}

/** Dialog „Stav / kouzlo“: stav(y) na cíl, volitelně trvání v kolech (odpočet) a koncentrace sesílajícího. */
export default function StavKouzlo({ cil, sesilajici, maZeton, onPotvrdit, onZavrit }: { cil: string; sesilajici: string | null; maZeton: boolean; onPotvrdit: (v: VolbaStavu) => void; onZavrit: () => void }) {
  const [nazev, setNazev] = useState('');
  const [stavy, setStavy] = useState<string[]>([]);
  const [kola, setKola] = useState<number | null>(null);
  const [koncentrace, setKoncentrace] = useState(false);
  const [verejny, setVerejny] = useState(true);

  const preset = (p: PresetKouzla) => {
    setNazev(p.nazev);
    setStavy(p.stavy);
    setKola(p.kola);
    setKoncentrace(p.koncentrace && Boolean(sesilajici));
  };
  const prepnout = (k: string) => setStavy((s) => (s.includes(k) ? s.filter((x) => x !== k) : [...s, k]));
  const jmeno = nazev.trim() || stavy.map((k) => STAVY_ZETONU.find((s) => s.klic === k)?.nazev ?? k).join(', ');
  const mozno = (stavy.length > 0 && maZeton) || (kola != null && jmeno);

  return createPortal(
    <div className="bjk-zaves" onClick={onZavrit}>
      <div className="bjk bjs" role="dialog" aria-modal="true" aria-label={`Stav nebo kouzlo: ${cil}`} onClick={(e) => e.stopPropagation()}>
        <header className="bjk-hlava">
          <div>
            <small>Stav / kouzlo na</small>
            <b>{cil}</b>
          </div>
          <button type="button" className="bj-ikona" onClick={onZavrit} aria-label="Zavřít">✕</button>
        </header>
        <div className="bjs-telo">
          <div className="bjs-nadpis">Kouzla a efekty</div>
          <div className="bjs-presety">
            {PRESETY_KOUZEL.map((p) => (
              <button key={p.nazev} type="button" className={nazev === p.nazev ? 'zap' : ''} onClick={() => preset(p)}>
                <b>{p.nazev}</b>
                <small>{[p.kola ? `${p.kola} ${p.kola === 1 ? 'kolo' : 'kol'}` : 'bez trvání', p.koncentrace ? 'koncentrace' : ''].filter(Boolean).join(' · ')}</small>
              </button>
            ))}
          </div>
          <div className="bjs-nadpis">Stavy {!maZeton && <small>(cíl nemá žeton na mapě – stav se uloží jen jako odpočet)</small>}</div>
          <div className="bjs-stavy">
            {VYBER.map((s) => (
              <button key={s.klic} type="button" className={stavy.includes(s.klic) ? 'zap' : ''} style={{ ['--stav' as string]: s.barva }} onClick={() => prepnout(s.klic)} disabled={!maZeton}>
                <i aria-hidden /> {s.nazev}
              </button>
            ))}
          </div>
          <div className="bjs-radek">
            <label className="bjs-pole">
              <span>Název (do odpočtu)</span>
              <input type="text" value={nazev} onChange={(e) => setNazev(e.target.value)} placeholder={jmeno || 'např. Pavučina'} maxLength={40} />
            </label>
            <div className="bjs-pole">
              <span>Trvání</span>
              <div className="bjs-kola">
                {[null, 1, 3, 10].map((k) => (
                  <button key={String(k)} type="button" className={kola === k ? 'zap' : ''} onClick={() => setKola(k)}>{k == null ? 'bez' : `${k}`}</button>
                ))}
                <button type="button" onClick={() => setKola((k) => Math.max(1, (k ?? 0) - 1))} aria-label="Ubrat kolo">−</button>
                <span className="bjs-kola-n">{kola == null ? '—' : `${kola} k.`}</span>
                <button type="button" onClick={() => setKola((k) => Math.min(600, (k ?? 0) + 1))} aria-label="Přidat kolo">+</button>
              </div>
            </div>
          </div>
          <div className="bjs-radek">
            <label className={`bjs-check ${!sesilajici ? 'vypnuto' : ''}`}>
              <input type="checkbox" checked={koncentrace} disabled={!sesilajici} onChange={(e) => setKoncentrace(e.target.checked)} />
              <span>Koncentrace sesílajícího{sesilajici ? ` (${sesilajici})` : ''}</span>
            </label>
            <label className="bjs-check">
              <input type="checkbox" checked={verejny} onChange={(e) => setVerejny(e.target.checked)} />
              <span>Odpočet kol vidí hráči</span>
            </label>
          </div>
        </div>
        <button type="button" className="bjk-potvrdit" disabled={!mozno} onClick={() => onPotvrdit({ nazev: jmeno, stavy, kola, koncentrace, verejny })}>
          Použít{jmeno ? `: ${jmeno}` : ''}{kola ? ` · ${kola} ${kola === 1 ? 'kolo' : kola <= 4 ? 'kola' : 'kol'}` : ''}
        </button>
      </div>
    </div>,
    document.body,
  );
}
