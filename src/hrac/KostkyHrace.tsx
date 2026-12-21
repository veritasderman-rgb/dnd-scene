import { useState } from 'react';
import { api } from '../api';
import type { HodHrace, Vyhoda } from './pomocne';
import { KOSTKY, hodit, nacistLokalne, ulozitLokalne, zpravaChyby } from './pomocne';

interface Props {
  stulId: string;
  klic: string;
  verejne: boolean;
  historie: HodHrace[];
  onHod: (h: HodHrace) => void;
  onUprava: (id: number, zmena: Partial<HodHrace>) => void;
}

let citac = 0;

function znamenko(n: number) {
  return n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : '±0';
}

/** Kostky hráče: výběr kostky, počet, modifikátor, výhoda/nevýhoda, popisek; rychlá iniciativa. */
export default function KostkyHrace({ stulId, klic, verejne, historie, onHod, onUprava }: Props) {
  const [ulozene] = useState(() => nacistLokalne(`dnd-hrac-kostky-${klic}`, { strany: 20, pocet: 1, mod: 0, iniMod: 0 }));
  const [strany, setStrany] = useState<number>(ulozene.strany);
  const [pocet, setPocet] = useState<number>(ulozene.pocet);
  const [mod, setMod] = useState<number>(ulozene.mod);
  const [vyhoda, setVyhoda] = useState<Vyhoda>('normal');
  const [popis, setPopis] = useState('');
  const [iniMod, setIniMod] = useState<number>(ulozene.iniMod);
  const [fyzicky, setFyzicky] = useState('');
  const [posilam, setPosilam] = useState(false);

  const ulozit = (z: Partial<typeof ulozene>) => ulozitLokalne(`dnd-hrac-kostky-${klic}`, { strany, pocet, mod, iniMod, ...z });

  const lzeVyhodu = strany === 20 && pocet === 1;

  const odeslat = async (h: Omit<HodHrace, 'id' | 'cas' | 'verejny'>) => {
    const novy: HodHrace = { ...h, id: ++citac, cas: Date.now(), verejny: verejne };
    onHod(novy);
    if (!verejne) return;
    setPosilam(true);
    try {
      await api.hodHrace(stulId, klic, { vzorec: h.vzorec, vysledky: h.vysledky, modifikator: h.modifikator, soucet: h.soucet, popis: h.popis });
    } catch (e) {
      onUprava(novy.id, { verejny: false, chyba: zpravaChyby(e) });
    } finally {
      setPosilam(false);
    }
  };

  const hoditTed = () => {
    const v = lzeVyhodu ? vyhoda : 'normal';
    const r = hodit(pocet, strany, mod, v);
    void odeslat({ ...r, strany, popis: popis.trim().slice(0, 80) });
    try {
      navigator.vibrate?.(30);
    } catch {
      /* vibrace je jen doplněk a prohlížeč ji může odmítnout */
    }
  };

  const iniciativaHod = () => {
    const r = hodit(1, 20, iniMod, 'normal');
    void odeslat({ ...r, strany: 20, popis: 'Iniciativa' });
  };

  const iniciativaFyzicky = () => {
    const n = Math.round(Number(fyzicky));
    if (!Number.isFinite(n) || n < 1 || n > 20) return;
    void odeslat({ vzorec: `1d20${iniMod > 0 ? `+${iniMod}` : iniMod < 0 ? iniMod : ''}`, vysledky: [n], strany: 20, modifikator: iniMod, soucet: n + iniMod, popis: 'Iniciativa' });
    setFyzicky('');
  };

  const fyzickyPlatny = /^\d{1,2}$/.test(fyzicky) && Number(fyzicky) >= 1 && Number(fyzicky) <= 20;

  return (
    <div className="hr-obsah hr-kostky">
      {!verejne && <p className="hr-poznamka">Pán jeskyně má veřejné hody vypnuté – výsledek uvidíš jen ty.</p>}

      <section className="hr-karta">
        <div className="hr-kostky-mrizka" role="radiogroup" aria-label="Kostka">
          {KOSTKY.map((k) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={strany === k}
              className={`hr-kostka ${strany === k ? 'vybrana' : ''}`}
              onClick={() => {
                setStrany(k);
                ulozit({ strany: k });
              }}
            >
              d{k}
            </button>
          ))}
        </div>

        <div className="hr-radek-ovladacu">
          <Stepper
            nazev="Počet"
            hodnota={pocet}
            min={1}
            max={20}
            onZmena={(n) => {
              setPocet(n);
              ulozit({ pocet: n });
            }}
          />
          <Stepper
            nazev="Modifikátor"
            hodnota={mod}
            min={-20}
            max={30}
            format={znamenko}
            onZmena={(n) => {
              setMod(n);
              ulozit({ mod: n });
            }}
          />
        </div>

        <div className={`hr-vyhoda ${lzeVyhodu ? '' : 'neaktivni'}`} role="radiogroup" aria-label="Výhoda">
          {(
            [
              ['nevyhoda', 'Nevýhoda'],
              ['normal', 'Normálně'],
              ['vyhoda', 'Výhoda'],
            ] as const
          ).map(([k, n]) => (
            <button key={k} type="button" role="radio" aria-checked={vyhoda === k} disabled={!lzeVyhodu} className={vyhoda === k && lzeVyhodu ? 'vybrana' : ''} onClick={() => setVyhoda(k)}>
              {n}
            </button>
          ))}
        </div>
        {!lzeVyhodu && <p className="hr-drobne">Výhoda a nevýhoda platí jen pro jednu d20.</p>}

        <input className="hr-vstup" type="text" placeholder="Popisek (např. Útok mečem)" value={popis} maxLength={80} onChange={(e) => setPopis(e.target.value)} enterKeyHint="done" />

        {historie[0] && <PosledniHod h={historie[0]} />}

        <button type="button" className="hr-hodit" onClick={hoditTed} disabled={posilam}>
          Hodit {pocet}d{strany}
          {mod ? ` ${znamenko(mod)}` : ''}
        </button>
      </section>

      <section className="hr-karta hr-iniciativa">
        <h3>Iniciativa</h3>
        <div className="hr-radek-ovladacu">
          <Stepper
            nazev="Bonus k iniciativě"
            hodnota={iniMod}
            min={-10}
            max={20}
            format={znamenko}
            onZmena={(n) => {
              setIniMod(n);
              ulozit({ iniMod: n });
            }}
          />
          <button type="button" className="hr-tlacitko zlate" onClick={iniciativaHod} disabled={posilam}>
            Hodit d20 {znamenko(iniMod)}
          </button>
        </div>
        <div className="hr-fyzicky">
          <label htmlFor="hr-fyzicky">Hodil jsem fyzicky:</label>
          <input
            id="hr-fyzicky"
            className="hr-vstup cislo"
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            placeholder="1–20"
            value={fyzicky}
            onChange={(e) => setFyzicky(e.target.value.replace(/\D/g, '').slice(0, 2))}
            onKeyDown={(e) => {
              if (e.key === 'Enter') iniciativaFyzicky();
            }}
          />
          <button type="button" className="hr-tlacitko" disabled={!fyzickyPlatny || posilam} onClick={iniciativaFyzicky}>
            Poslat
          </button>
        </div>
        <p className="hr-drobne">Hod se ukáže na televizi s popiskem „Iniciativa“ a Pán jeskyně ho zapíše do pořadí. K číslu z kostky se přičte tvůj bonus.</p>
      </section>

      <section className="hr-historie">
        <h3>Moje hody</h3>
        {!historie.length && <p className="hr-prazdne-male">Zatím jsi neházel.</p>}
        <ol>
          {historie.map((h) => {
            const krit = kritickyHod(h);
            return (
              <li key={h.id} className={`hr-hod ${krit}`}>
                <div className="hr-hod-soucet">{h.soucet}</div>
                <div className="hr-hod-detail">
                  <div className="hr-hod-vzorec">
                    {h.popis && <strong>{h.popis} · </strong>}
                    {h.vzorec}
                  </div>
                  <div className="hr-hod-kostky">
                    {h.oba ? `[${h.oba.join(', ')}] → ${h.vysledky[0]}` : `[${h.vysledky.join(', ')}]`}
                    {h.modifikator ? ` ${znamenko(h.modifikator)}` : ''}
                    {krit === 'k20' && <span className="hr-krit"> přirozená 20!</span>}
                    {krit === 'k1' && <span className="hr-krit spatne"> přirozená 1</span>}
                  </div>
                </div>
                <div className={`hr-hod-stitek ${h.verejny ? 'na-tv' : ''}`} title={h.chyba}>
                  {h.verejny ? 'na TV' : h.chyba ? 'neodesláno' : 'jen u tebe'}
                </div>
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
}

function kritickyHod(h: HodHrace) {
  if (h.strany !== 20 || h.vysledky.length !== 1) return '';
  return h.vysledky[0] === 20 ? 'k20' : h.vysledky[0] === 1 ? 'k1' : '';
}

function PosledniHod({ h }: { h: HodHrace }) {
  const krit = kritickyHod(h);
  return (
    <div key={h.id} className={`hr-posledni ${krit}`} aria-live="polite">
      <span className="hr-posledni-soucet">{h.soucet}</span>
      <span className="hr-posledni-popis">
        {h.popis ? `${h.popis} · ` : ''}
        {h.vzorec}
        <br />
        <span className="hr-drobne">
          {h.oba ? `[${h.oba.join(', ')}] → ${h.vysledky[0]}` : `[${h.vysledky.join(', ')}]`}
          {h.modifikator ? ` ${znamenko(h.modifikator)}` : ''}
          {krit === 'k20' ? ' · přirozená 20!' : krit === 'k1' ? ' · přirozená 1' : ''}
          {h.verejny ? ' · na TV' : ''}
        </span>
      </span>
    </div>
  );
}

function Stepper({ nazev, hodnota, min, max, format, onZmena }: { nazev: string; hodnota: number; min: number; max: number; format?: (n: number) => string; onZmena: (n: number) => void }) {
  return (
    <div className="hr-stepper">
      <span className="hr-stepper-nazev">{nazev}</span>
      <div className="hr-stepper-ovladani">
        <button type="button" aria-label={`${nazev} méně`} onClick={() => onZmena(Math.max(min, hodnota - 1))} disabled={hodnota <= min}>
          −
        </button>
        <output>{format ? format(hodnota) : hodnota}</output>
        <button type="button" aria-label={`${nazev} více`} onClick={() => onZmena(Math.min(max, hodnota + 1))} disabled={hodnota >= max}>
          +
        </button>
      </div>
    </div>
  );
}
