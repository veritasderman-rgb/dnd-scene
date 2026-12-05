import { useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { haptika, Posuvnik, Prepinac, Sekce } from './Komponenty';
import type { Ctx } from './Komponenty';
import Ambience from './Ambience';
import { hudbaBezTv } from './ZvukCil';
import KnihovnaVyber, { HUDBA_RYCHLE } from './KnihovnaVyber';

const KLIC = 'dnd-scene-oblibene-playlisty';
export interface Oblibeny {
  nazev: string;
  url: string;
}

export function nacistOblibenePlaylisty(): Oblibeny[] {
  try {
    const d = JSON.parse(localStorage.getItem(KLIC) || '[]');
    return Array.isArray(d) ? d.filter((x) => x && typeof x.url === 'string') : [];
  } catch {
    return [];
  }
}

export default function TabHudba({ c }: { c: Ctx }) {
  const { id, stav } = c;
  const h = stav.hudba;
  const [url, setUrl] = useState(h.zdroj);
  const [oblibene, setOblibene] = useState<Oblibeny[]>(nacistOblibenePlaylisty);
  const [nazevNovy, setNazevNovy] = useState('');
  const vstup = useRef<HTMLInputElement>(null);
  const [vyber, setVyber] = useState<null | { kat?: string }>(null);

  useEffect(() => {
    if (document.activeElement !== vstup.current) setUrl(h.zdroj);
  }, [h.zdroj]);

  const ulozit = (n: Oblibeny[]) => {
    setOblibene(n);
    try {
      localStorage.setItem(KLIC, JSON.stringify(n));
    } catch {
      /* ignoruj */
    }
  };

  const nastavit = (zdroj: string, prehravat?: boolean) => {
    if (prehravat) hudbaBezTv(c);
    c.zmenit({ hudba: { ...h, zdroj: zdroj.trim(), prehravat: prehravat ?? h.prehravat } });
  };

  const prikaz = async (p: 'predchozi' | 'dalsi' | 'znovu') => {
    haptika(15);
    try {
      await api.udalost(id, { typ: 'hudba', prikaz: p });
    } catch (e) {
      c.chyba('Nepodařilo se odeslat příkaz hudbě', e);
    }
  };

  const pridat = () => {
    const u = url.trim();
    if (!u) return c.chyba('Nepodařilo se uložit: nejdřív vlož odkaz');
    const nazev = nazevNovy.trim() || u.replace(/^https?:\/\/(www\.)?/, '').slice(0, 40);
    ulozit([...oblibene.filter((o) => o.url !== u), { nazev, url: u }]);
    setNazevNovy('');
    c.info('Přidáno do oblíbených');
  };

  return (
    <>
      <Sekce klic="hudba-zdroj" tip="Hudba hraje na TV z YouTube playlistu nebo videa. Odkaz vlož, ťukni na Nastavit a pak na Přehrát. Hotové skladby najdeš i v knihovně." nadpis="Hudba">
        <div className="hu-stav">
          <span className={`hu-ikona ${h.prehravat ? 'hraje' : ''}`}>♪</span>
          <span className="hu-skladba">{stav.info.skladba || (h.zdroj ? 'Zdroj nastaven' : 'Žádný zdroj')}</span>
        </div>

        <form
          className="hu-zdroj"
          onSubmit={(e) => {
            e.preventDefault();
            nastavit(url);
          }}
        >
          <input
            ref={vstup}
            type="url"
            inputMode="url"
            placeholder="https://www.youtube.com/playlist?list=…"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            autoCapitalize="off"
            autoCorrect="off"
          />
          <button type="submit" className="ov-tl zlate">
            Nastavit
          </button>
        </form>
        <p className="ov-napoveda">Vlož odkaz na playlist nebo video z YouTube</p>

        <button
          type="button"
          className={`hu-hrat ${h.prehravat ? 'hraje' : ''}`}
          onClick={() => {
            haptika(15);
            if (!h.prehravat) hudbaBezTv(c);
            c.zmenit({ hudba: { ...h, prehravat: !h.prehravat } });
          }}
        >
          {h.prehravat ? '⏸ Pozastavit' : '▶ Přehrát'}
        </button>

        <div className="hu-prikazy">
          <button type="button" className="ov-tl" aria-label="Předchozí skladba" onClick={() => prikaz('predchozi')}>
            ⏮
          </button>
          <button type="button" className="ov-tl" aria-label="Znovu od začátku" onClick={() => prikaz('znovu')}>
            ↺
          </button>
          <button type="button" className="ov-tl" aria-label="Další skladba" onClick={() => prikaz('dalsi')}>
            ⏭
          </button>
        </div>

        <div className="ov-podnadpis">Z knihovny</div>
        <div className="hu-rychle">
          {HUDBA_RYCHLE.map((k) => (
            <button key={k.popisek} type="button" className="kn-stitek" onClick={() => setVyber({ kat: k.popisek })}>
              {k.popisek}
            </button>
          ))}
        </div>
        <button type="button" className="ov-tl siroke" style={{ marginTop: 8, marginBottom: 12 }} onClick={() => setVyber({})}>
          🎼 Vybrat z knihovny
        </button>

        <Prepinac
          zapnuto={h.nahodne}
          onZmena={(v) => c.zmenit({ hudba: { ...h, nahodne: v } })}
          popisek="Náhodné pořadí"
          tip="Skladby z playlistu se pustí v náhodném pořadí."
        />
        <Posuvnik
          popisek="Hlasitost hudby"
          hodnota={h.hlasitost}
          min={0}
          max={100}
          format={(v) => `${Math.round(v)} %`}
          onZmena={(v) => c.zmenit({ hudba: { ...h, hlasitost: v } })}
        />
      </Sekce>

      <Ambience c={c} />

      <Sekce klic="playlisty" tip="Uložené odkazy na playlisty, které používáš často. Klepnutím na název hudbu hned pustíš." nadpis="Oblíbené playlisty">
        {oblibene.length === 0 && <p className="ov-prazdno">Zatím žádné. Vlož odkaz výše a ulož ho.</p>}
        <ul className="hu-oblibene">
          {oblibene.map((o) => (
            <li key={o.url}>
              <button
                type="button"
                className={`ov-tl hu-ob-hrat ${h.zdroj === o.url ? 'aktivni' : ''}`}
                onClick={() => {
                  setUrl(o.url);
                  nastavit(o.url, true);
                }}
              >
                ▶ {o.nazev}
              </button>
              <button
                type="button"
                className="ov-tl maly nebezpecne"
                aria-label={`Odebrat ${o.nazev}`}
                onClick={() => ulozit(oblibene.filter((x) => x.url !== o.url))}
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
        <div className="hu-zdroj">
          <input
            type="text"
            placeholder="Název (např. Hospoda)"
            value={nazevNovy}
            onChange={(e) => setNazevNovy(e.target.value)}
          />
          <button type="button" className="ov-tl" onClick={pridat}>
            Uložit odkaz
          </button>
        </div>
      </Sekce>
      {vyber && (
        <KnihovnaVyber
          druh="hudba"
          nadpis="Hudba z knihovny"
          rychle={HUDBA_RYCHLE}
          pocatecni={vyber.kat}
          onZavrit={() => setVyber(null)}
          onVyber={(p) => {
            setUrl(p.url);
            nastavit(p.url, true);
            c.info(`Hraje: ${p.nazev}`);
            setVyber(null);
          }}
          akce={(p) => (
            <button
              type="button"
              className={`ov-tl maly ${h.zdroj === p.url ? 'aktivni' : 'zlate'}`}
              onClick={() => {
                setUrl(p.url);
                nastavit(p.url, true);
                c.info(`Hraje: ${p.nazev}`);
                setVyber(null);
              }}
            >
              ▶ Pustit
            </button>
          )}
        />
      )}
    </>
  );
}
