import { useEffect, useRef, useState } from 'react';
import type { Reakce as ReakceT, SpoustecReakce, SynthZvuk } from '../types';
import { haptika, Prepinac, Sekce } from './Komponenty';
import type { Ctx } from './Komponenty';
import { EFEKTY_SEZNAM, SYNTH_ZVUKY } from './konstanty';
import type { TypEfektu } from './konstanty';

const SPOUSTECE: { klic: SpoustecReakce; popisek: string }[] = [
  { klic: 'nat20', popisek: 'Přirozená 20' },
  { klic: 'nat1', popisek: 'Přirozená 1' },
  { klic: 'smrtNepritele', popisek: 'Smrt nepřítele' },
  { klic: 'smrtHrace', popisek: 'Smrt hráče' },
  { klic: 'noveKolo', popisek: 'Nové kolo' },
  { klic: 'zacatekBoje', popisek: 'Začátek boje' },
];

function hodnotaZvuku(r: ReakceT): string {
  if (r.zvukId != null) return `z:${r.zvukId}`;
  if (r.synth) return `s:${r.synth}`;
  return '';
}

function Radek({ c, r, zmenit, odebrat }: { c: Ctx; r: ReakceT; zmenit: (z: Partial<ReakceT>) => void; odebrat: () => void }) {
  const [text, setText] = useState(r.text);
  const [textZ, setTextZ] = useState(r.text);
  if (r.text !== textZ) {
    setTextZ(r.text);
    setText(r.text);
  }
  const zvuk = hodnotaZvuku(r);
  const zvukZnamy = zvuk === '' || zvuk.startsWith('s:') || c.stul.zvuky.some((z) => `z:${z.id}` === zvuk);

  return (
    <li className={`rk-radek ${r.zapnuta ? '' : 'vypnuto'}`}>
      <div className="rk-hlava">
        <select
          className="od-select"
          aria-label="Spouštěč"
          value={r.kdy}
          onChange={(e) => zmenit({ kdy: e.target.value as SpoustecReakce })}
        >
          {SPOUSTECE.map((s) => (
            <option key={s.klic} value={s.klic}>
              {s.popisek}
            </option>
          ))}
        </select>
        <button type="button" className="ov-tl maly nebezpecne" aria-label="Odebrat reakci" onClick={odebrat}>
          ✕
        </button>
      </div>
      <Prepinac zapnuto={r.zapnuta} onZmena={(v) => zmenit({ zapnuta: v })} popisek={r.zapnuta ? 'Zapnuto' : 'Vypnuto'} />
      <div className="rk-pole">
        <label className="ov-pole">
          <span>Efekt</span>
          <select
            className="od-select"
            value={r.efekt ?? ''}
            onChange={(e) => zmenit({ efekt: (e.target.value || null) as TypEfektu | null })}
          >
            <option value="">Žádný</option>
            {EFEKTY_SEZNAM.map((e) => (
              <option key={e.typ} value={e.typ}>
                {e.ikona} {e.popisek}
              </option>
            ))}
          </select>
        </label>
        <label className="ov-pole">
          <span>Zvuk</span>
          <select
            className="od-select"
            value={zvukZnamy ? zvuk : ''}
            onChange={(e) => {
              const v = e.target.value;
              if (!v) zmenit({ synth: null, zvukId: null });
              else if (v.startsWith('s:')) zmenit({ synth: v.slice(2) as SynthZvuk, zvukId: null });
              else zmenit({ synth: null, zvukId: Number(v.slice(2)) });
            }}
          >
            <option value="">Žádný</option>
            <optgroup label="Zvuky z aplikace">
              {SYNTH_ZVUKY.map((z) => (
                <option key={z.klic} value={`s:${z.klic}`}>
                  {z.popisek}
                </option>
              ))}
            </optgroup>
            {c.stul.zvuky.length > 0 && (
              <optgroup label="Zvuky dobrodružství">
                {c.stul.zvuky.map((z) => (
                  <option key={z.id} value={`z:${z.id}`}>
                    {z.nazev}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </label>
      </div>
      <label className="ov-pole">
        <span>Nápis přes obraz</span>
        <input
          type="text"
          value={text}
          maxLength={60}
          placeholder="Např. Kritický zásah!"
          onChange={(e) => setText(e.target.value)}
          onBlur={() => text !== r.text && zmenit({ text })}
        />
      </label>
    </li>
  );
}

export default function Reakce({ c }: { c: Ctx }) {
  const [reakce, setReakce] = useState<ReakceT[]>(c.stav.reakce);
  const nejnovejsi = useRef(reakce);
  const ceka = useRef(false);
  const casovac = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const zmenitStav = useRef(c.zmenit);
  zmenitStav.current = c.zmenit;

  // změny z jiného zařízení přebereme, jen když nemáme vlastní neodeslanou změnu
  useEffect(() => {
    if (ceka.current) return;
    nejnovejsi.current = c.stav.reakce;
    setReakce(c.stav.reakce);
  }, [c.stav.reakce]);

  const odeslat = () => {
    clearTimeout(casovac.current);
    if (!ceka.current) return;
    ceka.current = false;
    zmenitStav.current({ reakce: nejnovejsi.current });
  };
  useEffect(() => odeslat, []); // eslint-disable-line react-hooks/exhaustive-deps

  /** Změny se slučují a posílají jako celé pole najednou, aby se rychlé zásahy nepřepsaly navzájem. */
  const zapsat = (fn: (r: ReakceT[]) => ReakceT[]) => {
    const n = fn(nejnovejsi.current);
    nejnovejsi.current = n;
    setReakce(n);
    ceka.current = true;
    clearTimeout(casovac.current);
    casovac.current = setTimeout(odeslat, 250);
  };

  const pridat = () => {
    haptika(10);
    zapsat((l) => [
      ...l,
      { id: `r-${Date.now().toString(36)}`, kdy: 'noveKolo', zapnuta: true, efekt: null, synth: 'gong', zvukId: null, text: '' },
    ]);
  };

  return (
    <Sekce klic="reakce" tip="TV sama přehraje efekt, zvuk nebo text, když nastane vybraná událost: přirozená 20 nebo 1, smrt, nové kolo nebo začátek boje." nadpis="Efekty na TV při 20, smrti a novém kole">
      <p className="ov-prazdno rk-napoveda">TV na tyto události zareaguje sama.</p>
      {reakce.length === 0 ? (
        <p className="ov-prazdno">Žádné reakce. Přidej první.</p>
      ) : (
        <ul className="rk-seznam">
          {reakce.map((r) => (
            <Radek
              key={r.id}
              c={c}
              r={r}
              zmenit={(z) => zapsat((l) => l.map((x) => (x.id === r.id ? { ...x, ...z } : x)))}
              odebrat={() => zapsat((l) => l.filter((x) => x.id !== r.id))}
            />
          ))}
        </ul>
      )}
      <button type="button" className="ov-tl siroke" onClick={pridat}>
        ＋ Přidat reakci
      </button>
    </Sekce>
  );
}
