import { useRef, useState } from 'react';
import { api } from '../api';
import { zmensitObrazek } from '../obrazky';
import type { Handout } from '../types';
import { haptika, Sekce, Sheet } from './Komponenty';
import type { Ctx } from './Komponenty';
import UrlFormular from './UrlFormular';

function Uprava({ c, h, onZavrit }: { c: Ctx; h: Handout; onZavrit: () => void }) {
  const [nazev, setNazev] = useState(h.nazev);
  const [text, setText] = useState(h.text);
  const [pracuje, setPracuje] = useState(false);
  const ulozit = async () => {
    setPracuje(true);
    try {
      await api.upravitHandout(c.id, h.id, { nazev: nazev.trim() || h.nazev, text });
      c.obnovit();
      onZavrit();
    } catch (e) {
      c.chyba('Nepodařilo se uložit handout', e);
      setPracuje(false);
    }
  };
  const smazat = async () => {
    if (!window.confirm(`Opravdu smazat handout „${h.nazev}“?`)) return;
    c.upravit((s) => ({ ...s, handouty: s.handouty.filter((x) => x.id !== h.id) }));
    onZavrit();
    try {
      if (c.stav.handout.id === h.id) c.zmenit({ handout: { id: null, viditelny: false } });
      await api.smazatHandout(c.id, h.id);
      c.obnovit();
    } catch (e) {
      c.chyba('Nepodařilo se smazat handout', e);
      c.obnovit();
    }
  };
  return (
    <Sheet nadpis="Upravit handout" siroky onZavrit={onZavrit}>
      <img className="ha-nahled" src={h.url} alt={h.nazev} />
      <label className="ov-pole">
        <span>Název</span>
        <input type="text" value={nazev} onChange={(e) => setNazev(e.target.value)} maxLength={120} />
      </label>
      <label className="ov-pole">
        <span>Text pod obrázkem (nepovinné)</span>
        <textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} placeholder="Znění dopisu, nápis…" />
      </label>
      <div className="ov-dva">
        <button type="button" className="ov-tl zlate" disabled={pracuje} onClick={ulozit}>
          Uložit
        </button>
        <button type="button" className="ov-tl nebezpecne" onClick={smazat}>
          Smazat
        </button>
      </div>
    </Sheet>
  );
}

export default function Handouty({ c }: { c: Ctx }) {
  const { id, stul, stav } = c;
  const handouty = [...stul.handouty].sort((a, b) => a.poradi - b.poradi);
  const vstup = useRef<HTMLInputElement>(null);
  const [nahrava, setNahrava] = useState<string | null>(null);
  const [formular, setFormular] = useState(false);
  const [pracuje, setPracuje] = useState(false);
  const [uprava, setUprava] = useState<Handout | null>(null);

  const ukazano = (h: Handout) => stav.handout.id === h.id && stav.handout.viditelny;

  const ukazat = (h: Handout) => {
    haptika(15);
    c.zmenit({ handout: { id: h.id, viditelny: true } });
    c.denik(`Handout: ${h.nazev}`, 'handout');
  };
  const skryt = () => {
    haptika(10);
    c.zmenit({ handout: { id: stav.handout.id, viditelny: false } });
  };

  const nahrat = async (files: FileList | null) => {
    if (!files?.length) return;
    const seznam = Array.from(files);
    if (vstup.current) vstup.current.value = '';
    for (let i = 0; i < seznam.length; i++) {
      const f = seznam[i];
      setNahrava(`Nahrávám ${i + 1} / ${seznam.length}…`);
      try {
        const { blob } = await zmensitObrazek(f, 2560);
        await api.nahratHandout(id, blob, f.name.replace(/\.[^.]+$/, '') || 'Handout');
        c.obnovit();
      } catch (e) {
        c.chyba(`Nepodařilo se nahrát ${f.name}`, e);
      }
    }
    setNahrava(null);
    c.obnovit();
  };

  const zOdkazu = async (url: string, nazev: string) => {
    setPracuje(true);
    try {
      await api.importZUrl(id, url, 'handout', nazev);
      c.info('Handout přidán');
      setFormular(false);
      c.obnovit();
    } catch (e) {
      c.chyba('Nepodařilo se přidat handout', e);
    }
    setPracuje(false);
  };

  return (
    <Sekce
      klic="handouty"
      tip="Dopisy, mapy pokladů a nápisy pro hráče. „Ukázat hráčům“ obrázek zobrazí na TV, „Skrýt“ ho zase schová."
      nadpis="Handouty"
      extra={stav.handout.viditelny ? <span className="tx-stav zap">Na TV</span> : undefined}
    >
      {stav.handout.id == null && stav.handout.obrazek && stav.handout.viditelny && (
        <p className="ha-volny">
          Na TV: <b>{stav.handout.obrazek.nazev}</b>{' '}
          <button type="button" className="ov-tl maly" onClick={skryt}>
            Skrýt
          </button>
        </p>
      )}
      {handouty.length === 0 ? (
        <p className="ov-prazdno">Dopisy, mapy pokladů, nápisy a obrázky pro hráče. Nahraj první.</p>
      ) : (
        <div className="ha-mrizka">
          {handouty.map((h) => (
            <div key={h.id} className={`ha-karta ${ukazano(h) ? 'aktivni' : ''}`}>
              <button type="button" className="ha-obr" onClick={() => (ukazano(h) ? skryt() : ukazat(h))} aria-label={ukazano(h) ? `Skrýt: ${h.nazev}` : `Ukázat hráčům: ${h.nazev}`}>
                <img src={h.url} alt="" loading="lazy" draggable={false} />
                {ukazano(h) && <span className="ha-na-tv">Na TV</span>}
              </button>
              <div className="ha-telo">
                <b title={h.nazev}>{h.nazev}</b>
                <div className="ha-akce">
                  {ukazano(h) ? (
                    <button type="button" className="ov-tl maly aktivni" onClick={skryt}>
                      Skrýt
                    </button>
                  ) : (
                    <button type="button" className="ov-tl maly zlate" onClick={() => ukazat(h)}>
                      Ukázat hráčům
                    </button>
                  )}
                  <button type="button" className="ov-tl maly" aria-label={`Upravit ${h.nazev}`} onClick={() => setUprava(h)}>
                    ✎
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
      <input ref={vstup} type="file" accept="image/*" multiple hidden onChange={(e) => nahrat(e.target.files)} />
      <div className="ov-dva ha-pridat">
        <button type="button" className="ov-tl zlate" disabled={!!nahrava} onClick={() => vstup.current?.click()}>
          {nahrava ?? 'Nahrát handout'}
        </button>
        <button type="button" className={`ov-tl ${formular ? 'aktivni' : ''}`} onClick={() => setFormular(!formular)}>
          Z odkazu
        </button>
      </div>
      {formular && (
        <UrlFormular
          popisekTlacitka="Přidat handout"
          zastupnyUrl="https://…/dopis.jpg"
          zastupnyNazev="Např. Dopis od barona"
          pracuje={pracuje}
          onOdeslat={zOdkazu}
          onZavrit={() => setFormular(false)}
        />
      )}
      {uprava && <Uprava key={uprava.id} c={c} h={handouty.find((x) => x.id === uprava.id) ?? uprava} onZavrit={() => setUprava(null)} />}
    </Sekce>
  );
}
