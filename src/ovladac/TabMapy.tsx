import { useState } from 'react';
import { api, odkazMapy } from '../api';
import type { MapaPrehled } from '../types';
import { haptika, Sekce } from './Komponenty';
import type { Ctx } from './Komponenty';
import UrlFormular from './UrlFormular';

export default function TabMapy({ c }: { c: Ctx }) {
  const { id, stul, stav } = c;
  const [formular, setFormular] = useState(false);
  const [pracuje, setPracuje] = useState(false);

  const naMape = stav.rezim === 'mapa';

  const pridatYoutube = async (url: string, nazev: string) => {
    setPracuje(true);
    try {
      await api.youtubeMapa(id, url, nazev);
      c.info('Mapa přidána');
      setFormular(false);
      c.obnovit();
    } catch (e) {
      c.chyba('Nepodařilo se přidat mapu', e);
    }
    setPracuje(false);
  };

  const smazat = async (m: MapaPrehled) => {
    if (!window.confirm(`Opravdu smazat mapu „${m.nazev}“ i se žetony a mlhou?`)) return;
    c.upravit((s) => ({ ...s, mapy: s.mapy.filter((x) => x.id !== m.id) }));
    try {
      await api.smazatMapu(m.id);
      if (naMape && stav.mapa === m.id) c.zmenit({ rezim: 'scena', mapa: null });
      c.obnovit();
    } catch (e) {
      c.chyba('Nepodařilo se smazat mapu', e);
      c.obnovit();
    }
  };

  return (
    <Sekce nadpis="Mapy">
      <p className="ov-napoveda">Žetony, mřížku a mlhu upravuj v mapovém editoru na počítači.</p>
      <div className="ov-dva">
        <button type="button" className={`ov-tl ${!naMape ? 'aktivni' : ''}`} onClick={() => c.zmenit({ rezim: 'scena' })}>
          Zpět na scénu
        </button>
        <a className="ov-tl" href={odkazMapy(id)} target="_blank" rel="noreferrer">
          Otevřít mapový editor (PC)
        </a>
      </div>

      {stul.mapy.length === 0 ? (
        <p className="ov-prazdno">Zatím tu nejsou žádné mapy. Přidej je v mapovém editoru, z knihovny nebo z YouTube.</p>
      ) : (
        <ul className="mp-seznam">
          {stul.mapy.map((m) => {
            const zive = naMape && stav.mapa === m.id;
            return (
              <li key={m.id} className={`mp-radek ${zive ? 'aktivni' : ''}`}>
                <button
                  type="button"
                  className="mp-vyber"
                  onClick={() => {
                    haptika(10);
                    c.zmenit({ rezim: 'mapa', mapa: m.id });
                  }}
                >
                  <span className="mp-nahled">
                    <img src={m.podklad.url} alt="" loading="lazy" draggable={false} />
                    {m.podklad.typ === 'youtube' && <span className="sc-dl-video">▶ video</span>}
                  </span>
                  <span className="mp-text">
                    <b>{m.nazev}</b>
                    <small>{zive ? 'Právě na TV' : 'Zobrazit na TV'}</small>
                  </span>
                </button>
                <a className="ov-tl maly" href={odkazMapy(id, m.id)} target="_blank" rel="noreferrer" aria-label={`Upravit mapu ${m.nazev} v editoru`} title="Upravit v editoru (PC)">
                  ✎
                </a>
                <button type="button" className="ov-tl maly nebezpecne" aria-label={`Smazat mapu ${m.nazev}`} onClick={() => smazat(m)}>
                  🗑
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <button type="button" className={`ov-tl siroke ${formular ? 'aktivni' : ''}`} onClick={() => setFormular(!formular)}>
        Animovaná mapa z YouTube
      </button>
      {formular && (
        <UrlFormular
          popisekTlacitka="Přidat animovanou mapu"
          zastupnyUrl="https://www.youtube.com/watch?v=…"
          zastupnyNazev="Např. Jeskyně s lávou"
          pracuje={pracuje}
          onOdeslat={pridatYoutube}
          onZavrit={() => setFormular(false)}
        />
      )}
      <a className="ov-tl siroke" href={`/knihovna/${id}`}>
        Knihovna map a žetonů
      </a>
    </Sekce>
  );
}
