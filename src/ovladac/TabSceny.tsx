import { useMemo, useRef, useState } from 'react';
import { api } from '../api';
import { zmensitObrazek } from '../obrazky';
import type { Scena } from '../types';
import { haptika, Prepinac, Sekce } from './Komponenty';
import type { Ctx } from './Komponenty';
import UrlFormular from './UrlFormular';
import Presety from './Presety';
import Handouty from './Handouty';
import Cutsceny from './Cutsceny';

function Dlazdice({
  s,
  aktivni,
  onVyber,
  onMenu,
}: {
  s: Scena;
  aktivni: boolean;
  onVyber: () => void;
  onMenu: () => void;
}) {
  const casovac = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const dlouhe = useRef(false);
  const start = () => {
    dlouhe.current = false;
    clearTimeout(casovac.current);
    casovac.current = setTimeout(() => {
      dlouhe.current = true;
      haptika(20);
      onMenu();
    }, 550);
  };
  const zrusit = () => clearTimeout(casovac.current);
  return (
    <div className={`sc-dl ${aktivni ? 'aktivni' : ''}`}>
      <button
        type="button"
        className="sc-dl-obr"
        onPointerDown={start}
        onPointerUp={zrusit}
        onPointerLeave={zrusit}
        onPointerCancel={zrusit}
        onContextMenu={(e) => e.preventDefault()}
        onClick={() => {
          if (dlouhe.current) {
            dlouhe.current = false;
            return;
          }
          haptika(10);
          onVyber();
        }}
      >
        <img src={s.url} alt={s.nazev} loading="lazy" draggable={false} />
        {s.typ === 'youtube' && <span className="sc-dl-video">▶ video</span>}
        <span className="sc-dl-nazev">{s.nazev}</span>
      </button>
      <button type="button" className="sc-dl-menu" aria-label={`Možnosti: ${s.nazev}`} onClick={onMenu}>
        ⋯
      </button>
    </div>
  );
}

export default function TabSceny({ c }: { c: Ctx }) {
  const { id, stul, stav } = c;
  const sceny = useMemo(() => [...stul.sceny].sort((a, b) => a.poradi - b.poradi), [stul.sceny]);
  const [menu, setMenu] = useState<Scena | null>(null);
  const [nahrava, setNahrava] = useState<string | null>(null);
  const vstup = useRef<HTMLInputElement>(null);
  const [formular, setFormular] = useState<null | 'video' | 'odkaz'>(null);
  const [pracuje, setPracuje] = useState(false);

  const pridatZOdkazu = async (url: string, nazev: string) => {
    setPracuje(true);
    try {
      if (formular === 'video') await api.pridatVideoScenu(id, url, nazev);
      else await api.importZUrl(id, url, 'scena', nazev);
      c.info('Scéna přidána');
      setFormular(null);
      c.obnovit();
    } catch (e) {
      c.chyba('Nepodařilo se přidat scénu', e);
    }
    setPracuje(false);
  };

  const index = sceny.findIndex((s) => s.id === stav.scena);
  const jdi = (smer: 1 | -1) => {
    if (!sceny.length) return;
    let i: number;
    if (index < 0) i = smer === 1 ? 0 : sceny.length - 1;
    else i = (index + smer + sceny.length) % sceny.length;
    c.zmenit({ scena: sceny[i].id, rezim: 'scena' });
  };

  const prejmenovat = async (s: Scena) => {
    setMenu(null);
    const novy = window.prompt('Nový název scény', s.nazev)?.trim();
    if (!novy || novy === s.nazev) return;
    c.upravit((st) => ({ ...st, sceny: st.sceny.map((x) => (x.id === s.id ? { ...x, nazev: novy } : x)) }));
    try {
      await api.prejmenovatScenu(id, s.id, novy);
      c.obnovit();
    } catch (e) {
      c.chyba('Nepodařilo se přejmenovat scénu', e);
    }
  };

  const presunout = async (s: Scena, smer: -1 | 1) => {
    const i = sceny.findIndex((x) => x.id === s.id);
    const j = i + smer;
    if (i < 0 || j < 0 || j >= sceny.length) return;
    const ids = sceny.map((x) => x.id);
    [ids[i], ids[j]] = [ids[j], ids[i]];
    c.upravit((st) => ({
      ...st,
      sceny: ids.map((sid, k) => ({ ...(st.sceny.find((x) => x.id === sid) as Scena), poradi: k })),
    }));
    setMenu(null);
    try {
      await api.poradiScen(id, ids);
      c.obnovit();
    } catch (e) {
      c.chyba('Nepodařilo se změnit pořadí', e);
      c.obnovit();
    }
  };

  const smazat = async (s: Scena) => {
    setMenu(null);
    if (!window.confirm(`Opravdu smazat scénu „${s.nazev}“?`)) return;
    c.upravit((st) => ({ ...st, sceny: st.sceny.filter((x) => x.id !== s.id) }));
    try {
      await api.smazatScenu(id, s.id);
      c.obnovit();
    } catch (e) {
      c.chyba('Nepodařilo se smazat scénu', e);
      c.obnovit();
    }
  };

  const nahrat = async (files: FileList | null) => {
    if (!files || !files.length) return;
    const seznam = Array.from(files);
    if (vstup.current) vstup.current.value = '';
    for (let i = 0; i < seznam.length; i++) {
      const f = seznam[i];
      setNahrava(`Nahrávám ${i + 1} / ${seznam.length}…`);
      try {
        const { blob, sirka, vyska } = await zmensitObrazek(f);
        const nazev = f.name.replace(/\.[^.]+$/, '') || 'Scéna';
        await api.nahratScenu(id, blob, nazev, sirka, vyska);
        c.obnovit();
      } catch (e) {
        c.chyba(`Nepodařilo se nahrát ${f.name}`, e);
      }
    }
    setNahrava(null);
    c.obnovit();
  };

  const interval = stav.prezentace.interval;

  return (
    <>
      <Presety c={c} />

      <Cutsceny c={c} />

      <Sekce nadpis="Scény">
        <div className="sc-ovladani">
          <button type="button" className="ov-tl" onClick={() => jdi(-1)} disabled={!sceny.length}>
            ◀ Předchozí
          </button>
          <button type="button" className="ov-tl" onClick={() => jdi(1)} disabled={!sceny.length}>
            Další ▶
          </button>
          <button
            type="button"
            className={`ov-tl ${stav.scena === null ? 'aktivni' : ''}`}
            onClick={() => c.zmenit({ scena: null })}
          >
            Skrýt obraz
          </button>
        </div>

        {sceny.length === 0 ? (
          <p className="ov-prazdno">Zatím tu nejsou žádné scény. Nahraj první obrázky.</p>
        ) : (
          <div className="sc-mrizka">
            {sceny.map((s) => (
              <Dlazdice
                key={s.id}
                s={s}
                aktivni={stav.scena === s.id}
                onVyber={() => c.zmenit({ scena: s.id, rezim: 'scena' })}
                onMenu={() => setMenu(s)}
              />
            ))}
          </div>
        )}

        <input
          ref={vstup}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => nahrat(e.target.files)}
        />
        <button
          type="button"
          className="ov-tl zlate siroke"
          disabled={!!nahrava}
          onClick={() => vstup.current?.click()}
        >
          {nahrava ?? 'Nahrát obrázky'}
        </button>
        <div className="ov-dva sc-pridat">
          <button type="button" className={`ov-tl ${formular === 'video' ? 'aktivni' : ''}`} onClick={() => setFormular(formular === 'video' ? null : 'video')}>
            Animovaná scéna z YouTube
          </button>
          <button type="button" className={`ov-tl ${formular === 'odkaz' ? 'aktivni' : ''}`} onClick={() => setFormular(formular === 'odkaz' ? null : 'odkaz')}>
            Z odkazu
          </button>
        </div>
        {formular && (
          <UrlFormular
            key={formular}
            popisekTlacitka={formular === 'video' ? 'Přidat animovanou scénu' : 'Přidat obrázek jako scénu'}
            zastupnyUrl={formular === 'video' ? 'https://www.youtube.com/watch?v=…' : 'https://…/obrazek.jpg'}
            zastupnyNazev="Např. Tavern v dešti"
            pracuje={pracuje}
            onOdeslat={pridatZOdkazu}
            onZavrit={() => setFormular(null)}
          />
        )}
        <a className="ov-tl siroke" href={`/knihovna/${id}`}>
          Knihovna map a žetonů
        </a>
      </Sekce>

      <Sekce nadpis="Zobrazení">
        <div className="ov-sloupce-prepinacu">
          <Prepinac
            zapnuto={stav.prizpusobeni === 'cely'}
            onZmena={(v) => c.zmenit({ prizpusobeni: v ? 'cely' : 'vyplnit' })}
            popisek={stav.prizpusobeni === 'cely' ? 'Celý obrázek' : 'Vyplnit obrazovku'}
          />
          <Prepinac zapnuto={stav.kenBurns} onZmena={(v) => c.zmenit({ kenBurns: v })} popisek="Pomalý pohyb" />
          <Prepinac
            zapnuto={stav.prezentace.zapnuto}
            onZmena={(v) => c.zmenit({ prezentace: { ...stav.prezentace, zapnuto: v } })}
            popisek="Prezentace"
          />
          <label className="ov-pole-radek">
            <span>Interval prezentace</span>
            <select
              value={interval}
              onChange={(e) => c.zmenit({ prezentace: { ...stav.prezentace, interval: Number(e.target.value) } })}
            >
              {[10, 20, 30, 60].map((n) => (
                <option key={n} value={n}>
                  {n} s
                </option>
              ))}
              {![10, 20, 30, 60].includes(interval) && <option value={interval}>{interval} s</option>}
            </select>
          </label>
        </div>
      </Sekce>

      <Handouty c={c} />

      {menu && (
        <div className="ov-zaves" onClick={() => setMenu(null)}>
          <div className="ov-list" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Možnosti scény">
            <h3>{menu.nazev}</h3>
            <button type="button" className="ov-tl" onClick={() => prejmenovat(menu)}>
              Přejmenovat
            </button>
            <div className="ov-dva">
              <button
                type="button"
                className="ov-tl"
                disabled={sceny[0]?.id === menu.id}
                onClick={() => presunout(menu, -1)}
              >
                ◀ Doleva
              </button>
              <button
                type="button"
                className="ov-tl"
                disabled={sceny[sceny.length - 1]?.id === menu.id}
                onClick={() => presunout(menu, 1)}
              >
                Doprava ▶
              </button>
            </div>
            <button type="button" className="ov-tl nebezpecne" onClick={() => smazat(menu)}>
              Smazat
            </button>
            <button type="button" className="ov-tl" onClick={() => setMenu(null)}>
              Zavřít
            </button>
          </div>
        </div>
      )}
    </>
  );
}
