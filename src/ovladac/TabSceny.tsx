import { useMemo, useRef, useState } from 'react';
import { api } from '../api';
import { zmensitScenu } from '../obrazky';
import type { Scena } from '../types';
import { haptika, Posuvnik, Prepinac, Sekce, Segment } from './Komponenty';
import Tip from '../spolecne/Tip';
import type { PrechodTyp } from '../types';
import { bezDiakritiky } from './katalog';
import type { Ctx } from './Komponenty';
import UrlFormular from './UrlFormular';
import Presety from './Presety';
import Handouty from './Handouty';
import Cutsceny from './Cutsceny';

export function Dlazdice({
  s,
  aktivni,
  onVyber,
  onMenu,
  radit,
  onPosun,
  prvni,
  posledni,
}: {
  s: Scena;
  aktivni: boolean;
  onVyber: () => void;
  /** bez onMenu se tečky ⋯ a podržení nepoužijí (jednoduchý ovladač) */
  onMenu?: () => void;
  /** režim řazení: místo výběru scény ukazuje šipky doleva/doprava */
  radit?: boolean;
  onPosun?: (smer: -1 | 1) => void;
  prvni?: boolean;
  posledni?: boolean;
}) {
  const casovac = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const dlouhe = useRef(false);
  const start = () => {
    dlouhe.current = false;
    clearTimeout(casovac.current);
    casovac.current = setTimeout(() => {
      dlouhe.current = true;
      haptika(20);
      onMenu?.();
    }, 550);
  };
  const zrusit = () => clearTimeout(casovac.current);
  return (
    <div className={`sc-dl ${aktivni ? 'aktivni' : ''} ${radit ? 'radit' : ''}`}>
      <button
        type="button"
        className="sc-dl-obr"
        disabled={radit}
        onPointerDown={onMenu ? start : undefined}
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
        {s.typ === 'klip' && <span className="sc-dl-video">▶ klip</span>}
        <span className="sc-dl-nazev">{s.nazev}</span>
      </button>
      {radit ? (
        <div className="sc-dl-posun">
          <button type="button" className="ov-tl maly" aria-label={`Posunout doleva: ${s.nazev}`} disabled={prvni} onClick={() => onPosun?.(-1)}>
            ◀
          </button>
          <button type="button" className="ov-tl maly" aria-label={`Posunout doprava: ${s.nazev}`} disabled={posledni} onClick={() => onPosun?.(1)}>
            ▶
          </button>
        </div>
      ) : onMenu ? (
        <button type="button" className="sc-dl-menu" aria-label={`Možnosti: ${s.nazev}`} onClick={onMenu}>
          ⋯
        </button>
      ) : null}
    </div>
  );
}

const PRECHODY: { klic: PrechodTyp; popisek: string }[] = [
  { klic: 'prolnuti', popisek: 'Prolnutí' },
  { klic: 'zatmivacka', popisek: 'Zatmívačka' },
  { klic: 'stranka', popisek: 'Stránka' },
  { klic: 'zadny', popisek: 'Žádný' },
];

export default function TabSceny({ c }: { c: Ctx }) {
  const { id, stul, stav } = c;
  const sceny = useMemo(() => [...stul.sceny].sort((a, b) => a.poradi - b.poradi), [stul.sceny]);
  const [menu, setMenu] = useState<Scena | null>(null);
  const [nahrava, setNahrava] = useState<string | null>(null);
  const vstup = useRef<HTMLInputElement>(null);
  const [formular, setFormular] = useState<null | 'video' | 'odkaz'>(null);
  const [pracuje, setPracuje] = useState(false);
  const [pridatOtevreno, setPridatOtevreno] = useState(false);
  const [radit, setRadit] = useState(false);
  const [hledat, setHledat] = useState('');
  const dotaz = bezDiakritiky(hledat.trim());
  const viditelne = dotaz ? sceny.filter((s) => bezDiakritiky(s.nazev).includes(dotaz)) : sceny;
  const mocScen = sceny.length > 8;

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
        const { blob, sirka, vyska } = await zmensitScenu(f);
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
      <Sekce
        klic="sceny-seznam"
        nadpis="Scény"
        tip="Obrázky pro televizi. Klepnutím scénu ukážeš na TV, podržením nebo tečkami ⋯ ji přejmenuješ, přesuneš či smažeš."
        extra={sceny.length ? <span className="tx-stav">{sceny.length}</span> : undefined}
      >
        <div className="sc-ovladani">
          <button type="button" className="ov-tl" onClick={() => jdi(-1)} disabled={!sceny.length} title="Předchozí scéna na TV">
            ◀ Předchozí
          </button>
          <button type="button" className="ov-tl" onClick={() => jdi(1)} disabled={!sceny.length} title="Další scéna na TV">
            Další ▶
          </button>
          <button
            type="button"
            className={`ov-tl ${stav.scena === null ? 'aktivni' : ''}`}
            onClick={() => c.zmenit({ scena: null })}
            title="TV zčerná, dokud nevybereš scénu"
          >
            Skrýt obraz
          </button>
        </div>

        {mocScen && (
          <div className="sc-hledat">
            <input
              type="search"
              value={hledat}
              onChange={(e) => setHledat(e.target.value)}
              placeholder={`Hledat mezi ${sceny.length} scénami…`}
              aria-label="Hledat scénu podle názvu"
              autoCapitalize="off"
              autoCorrect="off"
            />
            {dotaz && (
              <small aria-live="polite">
                Zobrazeno {viditelne.length} z {sceny.length}
              </small>
            )}
          </div>
        )}

        {sceny.length === 0 ? (
          <div className="sc-prazdno">
            <p className="ov-prazdno">Zatím žádné scény – nahraj obrázek nebo vyber z knihovny.</p>
            <div className="ov-dva">
              <button type="button" className="ov-tl zlate" disabled={!!nahrava} onClick={() => vstup.current?.click()}>
                {nahrava ?? 'Nahrát obrázky'}
              </button>
              <a className="ov-tl" href={`/knihovna/${id}`}>
                Vybrat z knihovny
              </a>
            </div>
          </div>
        ) : viditelne.length === 0 ? (
          <p className="ov-prazdno">Žádná scéna neodpovídá „{hledat.trim()}“. Zkus kratší název.</p>
        ) : (
          <div className="sc-mrizka">
            {viditelne.map((s) => {
              const i = sceny.findIndex((x) => x.id === s.id);
              return (
                <Dlazdice
                  key={s.id}
                  s={s}
                  aktivni={stav.scena === s.id}
                  onVyber={() => c.zmenit({ scena: s.id, rezim: 'scena' })}
                  onMenu={() => setMenu(s)}
                  radit={radit && !dotaz}
                  onPosun={(smer) => presunout(s, smer)}
                  prvni={i === 0}
                  posledni={i === sceny.length - 1}
                />
              );
            })}
          </div>
        )}

        <input ref={vstup} type="file" accept="image/*" multiple hidden onChange={(e) => nahrat(e.target.files)} />
        <div className="sc-nastroje">
          <button
            type="button"
            className={`ov-tl zlate ${pridatOtevreno ? 'aktivni' : ''}`}
            aria-expanded={pridatOtevreno}
            onClick={() => setPridatOtevreno(!pridatOtevreno)}
          >
            {nahrava ?? '＋ Přidat scénu'}
          </button>
          {sceny.length > 1 && (
            <button
              type="button"
              className={`ov-tl ${radit ? 'aktivni' : ''}`}
              aria-pressed={radit}
              onClick={() => setRadit(!radit)}
              title="Šipkami u náhledů změníš pořadí scén"
              disabled={!!dotaz}
            >
              ⇅ {radit ? 'Hotovo' : 'Řadit'}
            </button>
          )}
        </div>
        {pridatOtevreno && (
          <div className="sc-pridat-menu" role="group" aria-label="Způsoby přidání scény">
            <button type="button" className="ov-tl" disabled={!!nahrava} onClick={() => vstup.current?.click()}>
              🖼 Nahrát obrázky
            </button>
            <a className="ov-tl" href={`/knihovna/${id}`}>
              📚 Z knihovny
            </a>
            <button type="button" className={`ov-tl ${formular === 'video' ? 'aktivni' : ''}`} onClick={() => setFormular(formular === 'video' ? null : 'video')}>
              ▶ Animovaná z YouTube
            </button>
            <button type="button" className={`ov-tl ${formular === 'odkaz' ? 'aktivni' : ''}`} onClick={() => setFormular(formular === 'odkaz' ? null : 'odkaz')}>
              🔗 Z odkazu na obrázek
            </button>
          </div>
        )}
        {pridatOtevreno && formular && (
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
      </Sekce>

      <Presety c={c} />

      <Cutsceny c={c} />

      <Sekce klic="zobrazeni" nadpis="Zobrazení" tip="Jak se scény ukazují na televizi: celý obrázek, pomalý pohyb nebo automatické střídání.">
        <div className="ov-sloupce-prepinacu">
          <Prepinac
            zapnuto={stav.prizpusobeni === 'cely'}
            onZmena={(v) => c.zmenit({ prizpusobeni: v ? 'cely' : 'vyplnit' })}
            popisek={stav.prizpusobeni === 'cely' ? 'Celý obrázek' : 'Vyplnit obrazovku'}
            tip="Celý obrázek ukáže celý snímek a po stranách mohou zůstat černé pruhy. Vyplnit obrazovku obraz přiblíží přes celou TV, ale okraje se mohou oříznout."
          />
          <Prepinac zapnuto={stav.kenBurns} onZmena={(v) => c.zmenit({ kenBurns: v })} popisek="Pomalý pohyb" tip="Ken Burns: obraz se na TV velmi pomalu přibližuje a posouvá, aby nepůsobil jako statická fotka." />
          <Prepinac
            zapnuto={stav.prezentace.zapnuto}
            onZmena={(v) => c.zmenit({ prezentace: { ...stav.prezentace, zapnuto: v } })}
            popisek="Prezentace"
            tip="Scény se na TV samy střídají po zvoleném intervalu. Hodí se jako úvodní smyčka nebo při vyprávění cesty."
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
        <div className="ov-podnadpis ov-tipbox">
          Přechod mezi scénami
          <Tip nadpis="Přechod">
            Jak se na TV změní obraz. Prolnutí obě scény plynule překryje, zatmívačka na chvíli zčerná a pak ukáže novou, stránka ji odkryje zleva jako otočený list, žádný přepne hned. Platí i při přepnutí mezi scénou a mapou. Hudba se při změně skladby prolíná sama.
          </Tip>
        </div>
        <div className="pr-typy">
          <Segment mrizka hodnoty={PRECHODY} vybrano={stav.prechod.typ} onVyber={(k) => c.zmenit({ prechod: { ...stav.prechod, typ: k } })} />
        </div>
        {stav.prechod.typ !== 'zadny' && (
          <Posuvnik
            popisek="Délka přechodu"
            hodnota={stav.prechod.delka}
            min={300}
            max={3000}
            krok={100}
            format={(v) => `${(v / 1000).toFixed(1).replace('.', ',')} s`}
            onZmena={(v) => c.zmenit({ prechod: { ...stav.prechod, delka: v } })}
          />
        )}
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
