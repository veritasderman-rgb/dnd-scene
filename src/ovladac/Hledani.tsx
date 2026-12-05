import { useEffect, useMemo, useRef, useState } from 'react';
import { hledat, kategorie } from './katalog';
import type { Polozka } from './katalog';
import { Sheet } from './Komponenty';

/** Hledání po celém ovladači: kdo napíše „hp“, „mlha“ nebo „email“, dostane správnou sekci. Ovládání: šipky, Enter, Esc. */
export default function Hledani({ polozky, onVyber, onZavrit }: { polozky: Polozka[]; onVyber: (p: Polozka) => void; onZavrit: () => void }) {
  const [dotaz, setDotaz] = useState('');
  const [akt, setAkt] = useState(0);
  const seznam = useRef<HTMLUListElement>(null);
  const vysledky = useMemo(() => hledat(polozky, dotaz), [polozky, dotaz]);
  const index = Math.min(akt, Math.max(0, vysledky.length - 1));

  useEffect(() => {
    seznam.current?.querySelector('li.akt')?.scrollIntoView({ block: 'nearest' });
  }, [index, vysledky]);

  const klavesa = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setAkt((index + 1) % Math.max(1, vysledky.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setAkt((index - 1 + vysledky.length) % Math.max(1, vysledky.length));
    } else if (e.key === 'Enter' && vysledky[index]) {
      e.preventDefault();
      onVyber(vysledky[index]);
    }
  };

  return (
    <Sheet nadpis="Hledat v ovladači" onZavrit={onZavrit} plny siroky>
      <div className="hl-hledani">
        <input
          type="search"
          className="hl-pole"
          placeholder="Hledat… (např. hp, mlha, e-mail, blesk)"
          aria-label="Hledat sekci nebo akci"
          value={dotaz}
          autoFocus
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="go"
          onChange={(e) => {
            setDotaz(e.target.value);
            setAkt(0);
          }}
          onKeyDown={klavesa}
        />
        <p className="hl-pocet" aria-live="polite">
          {dotaz.trim() ? (vysledky.length ? `Nalezeno: ${vysledky.length}` : 'Nic nenalezeno') : 'Všechny sekce a akce ovladače'}
        </p>
        {vysledky.length === 0 ? (
          <p className="ov-prazdno">Nic takového tu není. Zkus kratší nebo jiné slovo, třeba „hudba“, „hráč“, „mapa“ nebo „efekt“.</p>
        ) : (
          <ul className="hl-vysledky" ref={seznam} role="listbox" aria-label="Výsledky hledání">
            {vysledky.map((p, i) => (
              <li key={p.id} className={i === index ? 'akt' : ''} role="option" aria-selected={i === index}>
                <button type="button" onClick={() => onVyber(p)} onMouseMove={() => i !== index && setAkt(i)}>
                  <span className="hl-ikona" aria-hidden="true">{p.ikona}</span>
                  <span className="hl-text">
                    <b>{p.nazev}</b>
                    <small>{p.popis}</small>
                  </span>
                  <span className="hl-kat">{kategorie(p)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Sheet>
  );
}
