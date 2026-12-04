import type { PolozkaStatbloku, Statblok } from '../types';
import { CR_ZEBRICEK, VELIKOSTI_TVORU, crText, modifikator, prumerKostek, textModifikatoru, xpZaCr } from '../bestiar';

type Seznam = 'rysy' | 'akce' | 'bonusoveAkce' | 'reakce' | 'legendarniAkce';

const SEZNAMY: [Seznam, string, string][] = [
  ['rysy', 'Rysy', 'např. Pack Tactics'],
  ['akce', 'Akce', 'např. Scimitar'],
  ['bonusoveAkce', 'Bonusové akce', 'např. Nimble Escape'],
  ['reakce', 'Reakce', 'např. Parry'],
  ['legendarniAkce', 'Legendární akce', 'např. Tail Swipe'],
];

const VLASTNOSTI: [keyof Statblok['vlastnosti'], string][] = [
  ['sil', 'Síla'],
  ['obr', 'Obratnost'],
  ['odl', 'Odolnost'],
  ['int', 'Inteligence'],
  ['mou', 'Moudrost'],
  ['cha', 'Charisma'],
];

export const TYPY_TVORU = ['Zvíře', 'Drak', 'Nestvůra', 'Běs', 'Humanoid', 'Nemrtvý', 'Elementál', 'Víla', 'Nebešťan', 'Výtvor', 'Obr', 'Zrůda', 'Rostlina', 'Sliz'];

function Cislo({ hodnota, onZmena, min, max, krok = 1 }: { hodnota: number; onZmena: (v: number) => void; min?: number; max?: number; krok?: number }) {
  return (
    <input
      className="bs-vstup cislo"
      type="number"
      inputMode="numeric"
      value={Number.isFinite(hodnota) ? hodnota : ''}
      min={min}
      max={max}
      step={krok}
      onChange={(e) => {
        const v = Number(e.target.value);
        if (e.target.value !== '' && Number.isFinite(v)) onZmena(v);
      }}
    />
  );
}

/** Formulář pro všechna pole statbloku (vlastní nepřítel nebo úprava uloženého). */
export default function FormularStatbloku({ staty: s, onZmena }: { staty: Statblok; onZmena: (s: Statblok) => void }) {
  const z = (zm: Partial<Statblok>) => onZmena({ ...s, ...zm });
  const text = (k: keyof Statblok, popisek: string, placeholder = '', siroke = false) => (
    <label className={`bs-pole ${siroke ? 'siroke' : ''}`}>
      <span>{popisek}</span>
      <input className="bs-vstup" value={String(s[k] ?? '')} placeholder={placeholder} onChange={(e) => z({ [k]: e.target.value } as Partial<Statblok>)} />
    </label>
  );
  const upravitPolozku = (k: Seznam, i: number, zm: Partial<PolozkaStatbloku>) => z({ [k]: s[k].map((p, j) => (j === i ? { ...p, ...zm } : p)) } as Partial<Statblok>);
  const posunout = (k: Seznam, i: number, d: -1 | 1) => {
    const n = [...s[k]];
    const j = i + d;
    if (j < 0 || j >= n.length) return;
    [n[i], n[j]] = [n[j], n[i]];
    z({ [k]: n } as Partial<Statblok>);
  };
  const prumerHp = s.hpVzorec ? Math.floor(prumerKostek(s.hpVzorec)) : 0;

  return (
    <div className="bs-formular">
      <fieldset>
        <legend>Základ</legend>
        <div className="bs-radek">
          {text('nazev', 'Jméno', 'např. Skřetí šaman', true)}
        </div>
        <div className="bs-radek">
          <label className="bs-pole">
            <span>Velikost</span>
            <select className="bs-vstup" value={s.velikost} onChange={(e) => z({ velikost: e.target.value })}>
              {!VELIKOSTI_TVORU.includes(s.velikost) && <option value={s.velikost}>{s.velikost || '—'}</option>}
              {VELIKOSTI_TVORU.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <label className="bs-pole">
            <span>Typ</span>
            <input className="bs-vstup" list="bs-typy" value={s.typ} onChange={(e) => z({ typ: e.target.value })} />
            <datalist id="bs-typy">
              {TYPY_TVORU.map((t) => (
                <option key={t} value={t} />
              ))}
            </datalist>
          </label>
          {text('presvedceni', 'Přesvědčení', 'např. chaotic evil')}
        </div>
      </fieldset>

      <fieldset>
        <legend>Obrana a pohyb</legend>
        <div className="bs-radek">
          <label className="bs-pole uzke">
            <span>Obranné číslo</span>
            <Cislo hodnota={s.ac} min={0} max={40} onZmena={(v) => z({ ac: v })} />
          </label>
          {text('acPopis', 'Popis zbroje', 'např. natural armor')}
          {text('rychlost', 'Rychlost', 'např. 30 ft., fly 60 ft.')}
        </div>
        <div className="bs-radek">
          <label className="bs-pole uzke">
            <span>Životy</span>
            <Cislo hodnota={s.hp} min={1} max={9999} onZmena={(v) => z({ hp: v })} />
          </label>
          <label className="bs-pole">
            <span>Vzorec životů</span>
            <span className="bs-s-tlacitkem">
              <input className="bs-vstup" value={s.hpVzorec} placeholder="např. 3d8 + 6" onChange={(e) => z({ hpVzorec: e.target.value })} />
              <button type="button" className="me-tl male" disabled={!prumerHp || prumerHp === s.hp} onClick={() => z({ hp: Math.max(1, prumerHp) })} title="Nastavit životy na průměr vzorce">
                = {prumerHp || '?'}
              </button>
            </span>
          </label>
        </div>
      </fieldset>

      <fieldset>
        <legend>Vlastnosti</legend>
        <div className="bs-vlastnosti">
          {VLASTNOSTI.map(([k, n]) => (
            <label key={k} className="bs-vlastnost">
              <span>{n}</span>
              <Cislo hodnota={s.vlastnosti[k]} min={1} max={30} onZmena={(v) => z({ vlastnosti: { ...s.vlastnosti, [k]: v } })} />
              <small>{textModifikatoru(modifikator(s.vlastnosti[k]))}</small>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend>Podrobnosti</legend>
        <div className="bs-radek">{text('zachrany', 'Záchranné hody', 'např. Obr +4, Mou +2', true)}</div>
        <div className="bs-radek">{text('dovednosti', 'Dovednosti', 'např. stealth +6', true)}</div>
        <div className="bs-radek">{text('odolnosti', 'Odolnosti a imunity', 'např. fire; poisoned', true)}</div>
        <div className="bs-radek">{text('smysly', 'Smysly', 'např. vidění ve tmě 60 ft., pasivní Vnímání 12', true)}</div>
        <div className="bs-radek">{text('jazyky', 'Jazyky', 'např. Common, Goblin', true)}</div>
        <div className="bs-radek">
          <label className="bs-pole">
            <span>Nebezpečnost (CR)</span>
            <select className="bs-vstup" value={String(s.cr)} onChange={(e) => z({ cr: Number(e.target.value), xp: xpZaCr(Number(e.target.value)) })}>
              {CR_ZEBRICEK.map((c) => (
                <option key={c} value={String(c)}>
                  {crText(c)} ({xpZaCr(c).toLocaleString('cs-CZ')} XP)
                </option>
              ))}
            </select>
          </label>
          <label className="bs-pole uzke">
            <span>XP</span>
            <Cislo hodnota={s.xp} min={0} onZmena={(v) => z({ xp: v })} />
          </label>
          <label className="bs-pole uzke">
            <span>Iniciativa</span>
            <span className="bs-s-tlacitkem">
              <Cislo hodnota={s.iniciativa} min={-10} max={30} onZmena={(v) => z({ iniciativa: v })} />
              <button type="button" className="me-tl male" title="Podle Obratnosti" onClick={() => z({ iniciativa: modifikator(s.vlastnosti.obr) })}>
                OBR
              </button>
            </span>
          </label>
        </div>
      </fieldset>

      {SEZNAMY.map(([k, nazev, placeholder]) => (
        <fieldset key={k} className="bs-seznam">
          <legend>
            {nazev} <small>{s[k].length || ''}</small>
          </legend>
          {s[k].map((p, i) => (
            <div key={i} className="bs-polozka">
              <div className="bs-polozka-hlava">
                <input className="bs-vstup tucne" value={p.nazev} placeholder={placeholder} onChange={(e) => upravitPolozku(k, i, { nazev: e.target.value })} />
                <button type="button" className="bs-ikona" onClick={() => posunout(k, i, -1)} disabled={i === 0} title="Posunout nahoru">
                  ↑
                </button>
                <button type="button" className="bs-ikona" onClick={() => posunout(k, i, 1)} disabled={i === s[k].length - 1} title="Posunout dolů">
                  ↓
                </button>
                <button type="button" className="bs-ikona nebezpecne" onClick={() => z({ [k]: s[k].filter((_, j) => j !== i) } as Partial<Statblok>)} title="Odebrat">
                  ✕
                </button>
              </div>
              <textarea
                className="bs-vstup"
                rows={Math.min(8, Math.max(2, Math.ceil(p.popis.length / 70)))}
                value={p.popis}
                placeholder={k === 'akce' ? 'Melee Attack Roll: +4, reach 5 ft. 5 (1d6 + 2) Slashing damage.' : 'Popis…'}
                onChange={(e) => upravitPolozku(k, i, { popis: e.target.value })}
              />
            </div>
          ))}
          <button type="button" className="me-tl male" onClick={() => z({ [k]: [...s[k], { nazev: '', popis: '' }] } as Partial<Statblok>)}>
            + Přidat
          </button>
          {k === 'akce' && (
            <p className="bs-napoveda">
              Útoky piš ve tvaru „Melee Attack Roll: +4 … 5 (1d6 + 2) Slashing damage“ nebo „DC 13“ – mapový editor z nich udělá tlačítka rychlých hodů.
            </p>
          )}
        </fieldset>
      ))}
    </div>
  );
}
