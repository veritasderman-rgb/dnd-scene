import { useEffect, useRef, useState } from 'react';
import type { StylTextu } from '../types';
import { haptika, Sekce, Segment } from './Komponenty';
import type { Ctx } from './Komponenty';
import { NpcSekce } from './Npc';
import { ZahadyKarta } from './Zahady';

const KLIC = 'dnd-scene-historie-textu';
interface Zaznam {
  titulek: string;
  podtitulek: string;
  styl: StylTextu;
}

function nacist(): Zaznam[] {
  try {
    const d = JSON.parse(localStorage.getItem(KLIC) || '[]');
    return Array.isArray(d) ? d.slice(0, 5) : [];
  } catch { // localStorage může být nedostupný (soukromý režim), použije se výchozí hodnota
    return [];
  }
}

const STYLY: { klic: StylTextu; popisek: string }[] = [
  { klic: 'kapitola', popisek: 'Kapitola' },
  { klic: 'misto', popisek: 'Místo' },
  { klic: 'rec', popisek: 'Řeč' },
];

export default function TabText({ c }: { c: Ctx }) {
  const t = c.stav.text;
  const [titulek, setTitulek] = useState(t.titulek);
  const [podtitulek, setPodtitulek] = useState(t.podtitulek);
  const [styl, setStyl] = useState<StylTextu>(t.styl);
  const [historie, setHistorie] = useState<Zaznam[]>(nacist);
  const formular = useRef<HTMLDivElement>(null);
  const radekTextu = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (formular.current?.contains(document.activeElement)) return;
    setTitulek(t.titulek);
    setPodtitulek(t.podtitulek);
    setStyl(t.styl);
  }, [t.titulek, t.podtitulek, t.styl]);

  const predvolba = c.predvolbaText;
  useEffect(() => {
    if (!predvolba) return;
    setStyl('rec');
    setTitulek(predvolba.jmeno);
    setPodtitulek('');
    const t = setTimeout(() => radekTextu.current?.focus(), 80);
    return () => clearTimeout(t);
  }, [predvolba?.n]); // eslint-disable-line react-hooks/exhaustive-deps

  const rec = styl === 'rec';

  const zobrazit = (z: Zaznam) => {
    haptika(15);
    c.zmenit({ text: { ...t, ...z, viditelny: true } });
    if (!z.titulek.trim() && !z.podtitulek.trim()) return;
    const n = [z, ...historie.filter((h) => !(h.titulek === z.titulek && h.podtitulek === z.podtitulek && h.styl === z.styl))].slice(0, 5);
    setHistorie(n);
    try {
      localStorage.setItem(KLIC, JSON.stringify(n));
    } catch {
      /* localStorage může být plný nebo zakázaný, volba se jen nezapamatuje */
    }
  };

  return (
    <>
      <Sekce
        klic="text-tv"
        tip="Titulek a podtitulek přes obraz na TV. Styl „Řeč“ ukáže, kdo mluví a co říká. Posledních pět textů najdeš dole."
        nadpis="Text na TV"
        extra={<span className={`tx-stav ${t.viditelny ? 'zap' : ''}`}>{t.viditelny ? 'Zobrazen' : 'Skrytý'}</span>}
      >
        <Segment hodnoty={STYLY} vybrano={styl} onVyber={setStyl} />
        <div ref={formular} className="tx-formular">
          <label className="ov-pole">
            <span>{rec ? 'Kdo mluví' : 'Titulek'}</span>
            <input type="text" value={titulek} onChange={(e) => setTitulek(e.target.value)} />
          </label>
          <label className="ov-pole">
            <span>{rec ? 'Co říká' : 'Podtitulek'}</span>
            <textarea ref={radekTextu} rows={rec ? 4 : 3} value={podtitulek} onChange={(e) => setPodtitulek(e.target.value)} />
          </label>
        </div>
        <div className="ov-dva">
          <button type="button" className="ov-tl zlate" onClick={() => zobrazit({ titulek, podtitulek, styl })}>
            Zobrazit na TV
          </button>
          <button
            type="button"
            className="ov-tl"
            onClick={() => {
              haptika(10);
              c.zmenit({ text: { ...t, viditelny: false } });
            }}
          >
            Skrýt
          </button>
        </div>
      </Sekce>

      <NpcSekce c={c} />

      <ZahadyKarta c={c} />

      <Sekce nadpis="Poslední texty">
        {historie.length === 0 ? (
          <p className="ov-prazdno">Zde se objeví posledních 5 zobrazených textů.</p>
        ) : (
          <ul className="tx-historie">
            {historie.map((h, i) => (
              <li key={i}>
                <button
                  type="button"
                  className="ov-tl"
                  onClick={() => {
                    setTitulek(h.titulek);
                    setPodtitulek(h.podtitulek);
                    setStyl(h.styl);
                    zobrazit(h);
                  }}
                >
                  <b>{h.titulek || '(bez titulku)'}</b>
                  {h.podtitulek && <small>{h.podtitulek}</small>}
                  <em>{STYLY.find((s) => s.klic === h.styl)?.popisek}</em>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Sekce>
    </>
  );
}
