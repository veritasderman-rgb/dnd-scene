import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api';
import type { Stul, SynthZvuk } from '../types';
import { SYNTH_ZVUKY } from '../ovladac/konstanty';
import { nacistOblibenePlaylisty } from '../ovladac/TabHudba';
import { nazevHudby, zapamatovatNazevHudby } from '../ovladac/hudbaStav';

/**
 * Hudba a zvuky z horní lišty na každé stránce PJ: pustit / zastavit hudbu, přepnout skladbu,
 * vyměnit playlist (oblíbené a hudba z presetů), hlasitost a zvukový efekt na TV.
 * Data stolu se načtou až při otevření menu.
 */
export default function MenuZvuku({ id }: { id: string }) {
  const [otevreno, setOtevreno] = useState(false);
  const [stul, setStul] = useState<Stul | null>(null);
  const [chyba, setChyba] = useState('');
  const obal = useRef<HTMLDivElement>(null);

  const nacist = useCallback(() => {
    api
      .stul(id)
      .then((s) => {
        setStul(s);
        setChyba('');
      })
      .catch((err) => { console.warn('Hudbu se nepodařilo načíst', err); return setChyba('Nepodařilo se načíst hudbu'); });
  }, [id]);

  useEffect(() => {
    if (!otevreno) return;
    nacist();
    const venku = (e: MouseEvent) => {
      if (obal.current && !obal.current.contains(e.target as Node)) setOtevreno(false);
    };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOtevreno(false);
    document.addEventListener('mousedown', venku);
    window.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', venku);
      window.removeEventListener('keydown', esc);
    };
  }, [otevreno, nacist]);

  const h = stul?.stav.hudba;
  const zmenitHudbu = async (z: Partial<NonNullable<typeof h>>) => {
    if (!stul || !h) return;
    const hudba = { ...h, ...z };
    setStul({ ...stul, stav: { ...stul.stav, hudba } });
    try {
      await api.zmenitStav(id, { hudba });
    } catch (err) {
      console.warn('Změna hudby selhala', err);
      setChyba('Nepodařilo se změnit hudbu');
    }
  };
  const prikaz = (p: 'predchozi' | 'dalsi' | 'znovu') => api.udalost(id, { typ: 'hudba', prikaz: p }).catch((err) => { console.warn('Příkaz pro hudbu se nepodařilo odeslat', err); return setChyba('Nepodařilo se odeslat příkaz'); });
  const zvuk = (u: { synth?: SynthZvuk; zvukId?: number }) => api.udalost(id, { typ: 'zvuk', ...u }).catch((err) => { console.warn('Zvuk se nepodařilo pustit', err); return setChyba('Nepodařilo se pustit zvuk'); });

  // nabídka hudby: oblíbené playlisty z tohoto zařízení + hudba uložená v presetech dobrodružství
  const nabidka: { nazev: string; url: string }[] = [];
  const videno = new Set<string>();
  for (const o of nacistOblibenePlaylisty()) if (!videno.has(o.url.trim())) (videno.add(o.url.trim()), nabidka.push({ nazev: o.nazev, url: o.url.trim() }));
  for (const p of stul?.presety ?? []) {
    const u = p.data.hudba?.zdroj?.trim();
    if (u && !videno.has(u)) (videno.add(u), nabidka.push({ nazev: p.nazev, url: u }));
  }

  return (
    <div ref={obal} className="hl-zvuk">
      <button
        type="button"
        className={`hl-zvuk-tl ${h?.prehravat ? 'hraje' : ''}`}
        aria-haspopup="menu"
        aria-expanded={otevreno}
        title="Hudba a zvuky na TV"
        onClick={() => setOtevreno((o) => !o)}
      >
        🎵<span className="hl-text"> Hudba</span>
      </button>
      {otevreno && (
        <div className="hl-zvuk-menu" role="menu">
          {!stul ? (
            <p className="hl-zvuk-info">{chyba || 'Načítám…'}</p>
          ) : (
            <>
              <div className="hl-zvuk-nadpis">Hudba</div>
              <p className="hl-zvuk-info" title={h!.zdroj}>
                {h!.zdroj.trim() ? nazevHudby(stul, h!.zdroj, stul.stav.info.skladba) : 'Žádná hudba není nastavená'}
              </p>
              <div className="hl-zvuk-rada">
                <button type="button" disabled={!h!.zdroj.trim()} onClick={() => void zmenitHudbu({ prehravat: !h!.prehravat })}>
                  {h!.prehravat ? '⏸ Zastavit' : '▶ Pustit'}
                </button>
                <button type="button" aria-label="Předchozí skladba" title="Předchozí skladba" onClick={() => void prikaz('predchozi')}>
                  ⏮
                </button>
                <button type="button" aria-label="Znovu od začátku" title="Znovu od začátku" onClick={() => void prikaz('znovu')}>
                  ↺
                </button>
                <button type="button" aria-label="Další skladba" title="Další skladba" onClick={() => void prikaz('dalsi')}>
                  ⏭
                </button>
              </div>
              <label className="hl-zvuk-hlasitost">
                <span>Hlasitost {Math.round(h!.hlasitost)} %</span>
                <input type="range" min={0} max={100} value={h!.hlasitost} onChange={(e) => void zmenitHudbu({ hlasitost: Number(e.target.value) })} />
              </label>
              {nabidka.length > 0 && (
                <>
                  <div className="hl-zvuk-nadpis">Vyměnit hudbu</div>
                  <div className="hl-zvuk-seznam">
                    {nabidka.map((n) => (
                      <button
                        key={n.url}
                        type="button"
                        className={h!.zdroj.trim() === n.url ? 'aktivni' : ''}
                        onClick={() => {
                          zapamatovatNazevHudby(n.url, n.nazev);
                          void zmenitHudbu({ zdroj: n.url, prehravat: true });
                        }}
                      >
                        ▶ {n.nazev}
                      </button>
                    ))}
                  </div>
                </>
              )}
              <div className="hl-zvuk-nadpis">Zvuk na TV</div>
              <div className="hl-zvuk-mrizka">
                {SYNTH_ZVUKY.map((s) => (
                  <button key={s.klic} type="button" onClick={() => void zvuk({ synth: s.klic })}>
                    {s.popisek}
                  </button>
                ))}
                {stul.zvuky.map((z) => (
                  <button key={z.id} type="button" title={z.nazev} onClick={() => void zvuk({ zvukId: z.id })}>
                    🔊 {z.nazev}
                  </button>
                ))}
              </div>
              {chyba && <p className="hl-zvuk-chyba">{chyba}</p>}
            </>
          )}
        </div>
      )}
    </div>
  );
}
