import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { api, apiKampane, ChybaApi } from '../api';
import type { Stul, Ucastnik } from '../types';
import Tip from '../spolecne/Tip';

interface Data {
  stul: Stul;
  hraci: Ucastnik[] | null;
  nastenka: number | null;
  nacteno: number;
  /** počet hráčů družiny kampaně (null = dobrodružství není v kampani) */
  druzina?: number | null;
}

const VYCHOZI_NAZEV = 'Nové dobrodružství';

function cteni(klic: string): boolean {
  try {
    return localStorage.getItem(klic) === '1';
  } catch { // localStorage může být nedostupný (soukromý režim), použije se výchozí hodnota
    return false;
  }
}
function zapis(klic: string, v: boolean) {
  try {
    if (v) localStorage.setItem(klic, '1');
    else localStorage.removeItem(klic);
  } catch {
    /* localStorage může být plný nebo zakázaný, volba se jen nezapamatuje */
  }
}

function pocet(n: number, jedna: string, dve: string, pet: string) {
  return `${n} ${n === 1 ? jedna : n >= 2 && n <= 4 ? dve : pet}`;
}

interface KrokProps {
  cislo: number;
  nadpis: string;
  hotovo: boolean;
  nepovinne?: boolean;
  stav: string;
  children?: ReactNode;
  akce?: ReactNode;
}

function Krok({ cislo, nadpis, hotovo, nepovinne, stav, children, akce }: KrokProps) {
  return (
    <li className={`pr-krok ${hotovo ? 'hotovo' : ''} ${nepovinne ? 'nepovinne' : ''}`}>
      <span className="pr-znak" aria-hidden>
        {hotovo ? '✓' : cislo}
      </span>
      <div className="pr-telo">
        <div className="pr-nadpis">
          <h3>{nadpis}</h3>
          {nepovinne && <span className="pr-stitek">nepovinné</span>}
          <span className={`pr-stav ${hotovo ? 'ok' : ''}`}>{hotovo ? 'Hotovo' : 'Zbývá'}</span>
        </div>
        <p className="pr-popis">{stav}</p>
        {children}
        {akce && <div className="pr-akce">{akce}</div>}
      </div>
    </li>
  );
}

/** Průvodce přípravou: kontroluje skutečný stav dobrodružství a ukazuje, co ještě chybí. */
export default function Pruvodce({ id, onZpet, onPrejmenovano }: { id: string; onZpet: () => void; onPrejmenovano: (nazev: string) => void }) {
  const [data, setData] = useState<Data | null>(null);
  const [chyba, setChyba] = useState<string | null>(null);
  const [nenalezeno, setNenalezeno] = useState(false);
  const [nacita, setNacita] = useState(false);
  const [nazev, setNazev] = useState('');
  const [ukladaNazev, setUkladaNazev] = useState(false);
  const [rucneTv, setRucneTv] = useState(() => cteni(`dnd-priprava-tv-${id}`));
  const [preskocit, setPreskocit] = useState(() => cteni(`dnd-priprava-nepovinne-${id}`));
  const upravuje = useRef(false);

  const nacist = useCallback(async () => {
    setNacita(true);
    try {
      const stul = await api.stul(id);
      const [hraci, nastenka] = await Promise.all([
        api.hraci(id).catch((err) => { console.warn('Průvodce: hráče se nepodařilo načíst', err); return null; }),
        api.nastenka(id).then((n) => n.karty.length).catch((err) => { console.warn('Průvodce: nástěnku se nepodařilo načíst', err); return null; }),
      ]);
      const druzina = stul.kampan ? await apiKampane.detail(stul.kampan.id).then((k) => k.druzina.length).catch((err) => { console.warn('Průvodce: kampaň se nepodařilo načíst', err); return null; }) : null;
      setData({ stul, hraci, nastenka, nacteno: Date.now(), druzina });
      setChyba(null);
      if (!upravuje.current) setNazev(stul.nazev);
    } catch (e) {
      if (e instanceof ChybaApi && e.status === 404) setNenalezeno(true);
      else setChyba(e instanceof Error ? e.message : 'Neznámá chyba');
    }
    setNacita(false);
  }, [id]);

  useEffect(() => {
    nacist();
    // po návratu z jiné stránky (ovladač, knihovna…) zkontroluj stav znovu
    const znovu = () => document.visibilityState === 'visible' && nacist();
    document.addEventListener('visibilitychange', znovu);
    window.addEventListener('focus', znovu);
    window.addEventListener('pageshow', znovu);
    return () => {
      document.removeEventListener('visibilitychange', znovu);
      window.removeEventListener('focus', znovu);
      window.removeEventListener('pageshow', znovu);
    };
  }, [nacist]);

  const ulozitNazev = async (e: FormEvent) => {
    e.preventDefault();
    const n = nazev.trim();
    if (!n || !data || n === data.stul.nazev) return;
    setUkladaNazev(true);
    try {
      await api.prejmenovatStul(id, n);
      upravuje.current = false;
      onPrejmenovano(n);
      await nacist();
    } catch (err) {
      setChyba(`Nepodařilo se přejmenovat${err instanceof Error ? `: ${err.message}` : ''}`);
    }
    setUkladaNazev(false);
  };

  if (nenalezeno) {
    return (
      <section className="dm-panel">
        <h2>Dobrodružství neexistuje</h2>
        <p className="dm-tlumene">Odkaz je asi starý, nebo bylo dobrodružství smazáno.</p>
        <button type="button" className="dm-tl zlate" onClick={onZpet}>
          Zpět na všechna dobrodružství
        </button>
      </section>
    );
  }
  if (!data) {
    return (
      <section className="dm-panel">
        {chyba ? (
          <>
            <p className="dm-chyba-text">Nepodařilo se načíst dobrodružství: {chyba}</p>
            <button type="button" className="dm-tl" onClick={nacist}>
              Zkusit znovu
            </button>
          </>
        ) : (
          <p className="dm-tlumene">Kontroluji, co už je připravené…</p>
        )}
      </section>
    );
  }

  const { stul, hraci } = data;
  const nazevHotovo = stul.nazev.trim() !== '' && stul.nazev.trim() !== VYCHOZI_NAZEV;
  const sceny = stul.sceny.length;
  const hudbaHotovo = Boolean(stul.stav.hudba.zdroj) || stul.presety.some((p) => Boolean(p.data.hudba?.zdroj));
  const mapy = stul.mapy.length;
  const nepratele = stul.nepratele.length;
  const sady = stul.sadyNepratel.length;
  const sEmailem = hraci?.filter((h) => h.email.trim()) ?? [];
  const pozvani = sEmailem.filter((h) => h.pozvano);
  // dobrodružství v kampani s družinou: hráči jsou družina kampaně (přijdou sem s ní)
  const zKampane = Boolean(stul.kampan && (data.druzina ?? 0) > 0);
  const hraciHotovo = zKampane || (sEmailem.length > 0 && pozvani.length === sEmailem.length);
  const nepovinneDrobnosti = [
    { klic: 'npc', nazev: 'Postavy (NPC)', n: stul.npc.length, kde: 'Ovladač → Text → Postavy (NPC)', href: `/ovladac/${id}#npc` },
    { klic: 'handouty', nazev: 'Handouty', n: stul.handouty.length, kde: 'Ovladač → Handouty', href: `/ovladac/${id}#handouty` },
    { klic: 'zahady', nazev: 'Pasti a hádanky', n: stul.zahady.length, kde: 'Ovladač → Text → Pasti a hádanky', href: `/ovladac/${id}#zahady` },
    { klic: 'cutsceny', nazev: 'Cut-scény', n: stul.cutsceny.length, kde: 'Ovladač → Cut-scény', href: `/ovladac/${id}#cutsceny` },
    ...(data.nastenka != null ? [{ klic: 'nastenka', nazev: 'Nástěnka stop', n: data.nastenka, kde: 'Nástěnka', href: `/nastenka/${id}` }] : []),
  ];
  const nepovinneHotovo = nepovinneDrobnosti.some((x) => x.n > 0) || preskocit;
  const tvBezi = stul.stav.info.tvAktivni ? Date.now() - new Date(stul.stav.info.tvAktivni).getTime() < 3 * 60 * 1000 : false;
  const tvHotovo = tvBezi || rucneTv;

  const stavy = [nazevHotovo, sceny > 0, hudbaHotovo, mapy > 0, nepratele + sady > 0, hraciHotovo, nepovinneHotovo, tvHotovo];
  const hotovych = stavy.filter(Boolean).length;
  const procent = Math.round((hotovych / 8) * 100);

  return (
    <section className="pr">
      <button type="button" className="dm-zpet" onClick={onZpet}>
        ← Všechna dobrodružství
      </button>
      <header className="pr-hlava">
        <div className="pr-pretitul">Průvodce přípravou</div>
        <h2>{stul.nazev}</h2>
        <div className="pr-prubeh" role="progressbar" aria-valuemin={0} aria-valuemax={8} aria-valuenow={hotovych} aria-label="Hotové kroky přípravy">
          <div className="pr-prubeh-vypln" style={{ width: `${procent}%` }} />
        </div>
        <p className="pr-pocet">
          <b>{hotovych}/8</b> kroků hotovo{hotovych === 8 ? '. Můžeš hrát.' : '. Nic z toho není povinné, ale každý krok ti ušetří čas u stolu.'}
        </p>
        <div className="pr-hlava-tl">
          <button type="button" className="dm-tl maly" onClick={nacist} disabled={nacita}>
            {nacita ? 'Kontroluji…' : 'Zkontrolovat znovu'}
          </button>
          <a className="dm-tl maly" href={`/navod?d=${id}#priprava`}>
            Návod k přípravě
          </a>
        </div>
        {chyba && <p className="dm-chyba-text">{chyba}</p>}
      </header>

      <ol className="pr-kroky">
        <Krok cislo={1} nadpis="Název dobrodružství" hotovo={nazevHotovo} stav={nazevHotovo ? 'Dobrodružství má vlastní název.' : 'Dej dobrodružství jméno, ať ho poznáš v seznamu. Ukáže se i na úvodní obrazovce televize.'}>
          <form className="pr-nazev" onSubmit={ulozitNazev}>
            <input
              type="text"
              value={nazev}
              maxLength={80}
              onChange={(e) => {
                upravuje.current = true;
                setNazev(e.target.value);
              }}
              aria-label="Název dobrodružství"
            />
            <button type="submit" className="dm-tl zlate" disabled={ukladaNazev || !nazev.trim() || nazev.trim() === stul.nazev}>
              {ukladaNazev ? 'Ukládám…' : 'Uložit'}
            </button>
          </form>
        </Krok>

        <Krok
          cislo={2}
          nadpis="Scény a obrázky"
          hotovo={sceny > 0}
          stav={sceny > 0 ? `${pocet(sceny, 'scéna', 'scény', 'scén')} připraveno.` : 'Zatím žádná scéna. Nahraj pár obrázků míst a postav, nebo si je vyber z knihovny.'}
          akce={
            <>
              <a className="dm-tl zlate" href={`/ovladac/${id}#sceny`}>
                Scény v ovladači
              </a>
              <a className="dm-tl" href={`/knihovna/${id}`}>
                Knihovna obrázků
              </a>
            </>
          }
        />

        <Krok
          cislo={3}
          nadpis="Hudba"
          hotovo={hudbaHotovo}
          stav={hudbaHotovo ? 'Hudba je nastavená.' : 'Vlož odkaz na YouTube playlist nebo video, ať má hra od začátku náladu.'}
          akce={
            <>
              <a className="dm-tl zlate" href={`/ovladac/${id}#hudba`}>
                Hudba v ovladači
              </a>
              <a className="dm-tl" href={`/knihovna/${id}`}>
                Hudba z knihovny
              </a>
            </>
          }
        />

        <Krok
          cislo={4}
          nadpis="Mapy"
          hotovo={mapy > 0}
          stav={mapy > 0 ? `${pocet(mapy, 'mapa', 'mapy', 'map')} připraveno.` : 'Zatím žádná mapa. Vyber z knihovny, nahraj vlastní, nebo nech vygenerovat dungeon.'}
          akce={
            <>
              <a className="dm-tl zlate" href={`/mapa/${id}`}>
                Mapový editor
              </a>
              <a className="dm-tl" href={`/knihovna/${id}`}>
                Mapy z knihovny
              </a>
              <a className="dm-tl" href={`/generator/${id}`}>
                Generátor dungeonu
              </a>
            </>
          }
        />

        <Krok
          cislo={5}
          nadpis="Nepřátelé"
          hotovo={nepratele + sady > 0}
          stav={
            nepratele + sady > 0
              ? `${pocet(nepratele, 'nepřítel', 'nepřátelé', 'nepřátel')}${sady ? `, ${pocet(sady, 'sada', 'sady', 'sad')}` : ''}.`
              : 'Přidej nestvůry ze SRD (i slabší nebo silnější varianty), nebo vytvoř vlastní. V boji je pak vložíš jedním klepnutím.'
          }
          akce={
            <a className="dm-tl zlate" href={`/bestiar/${id}`}>
              Bestiář
            </a>
          }
        />

        <Krok
          cislo={6}
          nadpis={zKampane ? 'Družina z kampaně' : 'Hráči a pozvánky'}
          hotovo={hraciHotovo}
          stav={
            zKampane && stul.kampan
              ? `${pocet(data.druzina ?? 0, 'hráč', 'hráči', 'hráčů')} v družině kampaně „${stul.kampan.nazev}“${stul.kampan.aktivniStul === id ? ' – družina je tady.' : ' – sem se přesunou, až sem družina dorazí.'}`
              : hraci === null
              ? 'Nepodařilo se zjistit, kdo je ve hře.'
              : hraci.length === 0
                ? 'Zatím žádný hráč. Přidej jména a e-maily, každý dostane osobní odkaz pro svůj telefon.'
                : sEmailem.length === 0
                  ? `${pocet(hraci.length, 'hráč', 'hráči', 'hráčů')}, ale nikdo nemá e-mail. Bez něj pozvánku neodešleš.`
                  : `${pocet(hraci.length, 'hráč', 'hráči', 'hráčů')}, ${sEmailem.length} s e-mailem, ${pocet(pozvani.length, 'pozvaný', 'pozvaní', 'pozvaných')}.`
          }
          akce={
            <a className="dm-tl zlate" href={`/ovladac/${id}#hraci`}>
              Hráči v ovladači
            </a>
          }
        >
          {!stul.stav.hraci.zapnuto && hraci && hraci.length > 0 && (
            <p className="pr-poznamka">Hráčské telefony jsou zatím vypnuté. Zapneš je v ovladači v části Hráči (přepínač Hráčské telefony), jinak uvidí hráči jen prázdnou stránku. Samy se zapnou při přidání prvního hráče.</p>
          )}
        </Krok>

        <Krok
          cislo={7}
          nadpis="NPC, handouty, pasti a cut-scény"
          nepovinne
          hotovo={nepovinneHotovo}
          stav={nepovinneHotovo ? 'Něco z toho už máš.' : 'Až budeš chtít hru ozvláštnit. Nic z toho není nutné.'}
        >
          <ul className="pr-nepovinne">
            {nepovinneDrobnosti.map((x) => (
              <li key={x.klic} className={x.n > 0 ? 'ma' : ''}>
                <span className="pr-mini" aria-hidden>
                  {x.n > 0 ? '✓' : '·'}
                </span>
                <span className="pr-mini-text">
                  <b>{x.nazev}</b>
                  <small>{x.n > 0 ? `${x.n}×` : x.kde}</small>
                </span>
                <a className="dm-tl maly" href={x.href}>
                  Otevřít
                </a>
              </li>
            ))}
          </ul>
          {!nepovinneDrobnosti.some((x) => x.n > 0) && (
            <label className="pr-preskocit">
              <input
                type="checkbox"
                checked={preskocit}
                onChange={(e) => {
                  setPreskocit(e.target.checked);
                  zapis(`dnd-priprava-nepovinne-${id}`, e.target.checked);
                }}
              />
              <span>Zatím nic z toho nepotřebuji</span>
            </label>
          )}
        </Krok>

        <Krok
          cislo={8}
          nadpis="Test televize"
          hotovo={tvHotovo}
          stav={tvBezi ? 'Televize právě běží a hlásí se ovladači.' : tvHotovo ? 'Označeno jako vyzkoušené.' : 'Vyzkoušej před hrou, ať tě nezaskočí zvuk ani Chromecast.'}
          akce={
            <>
              <a className="dm-tl zlate" href={`/tv/${id}`} target="_blank" rel="noreferrer">
                Otevřít televizi v novém okně
              </a>
              {!tvBezi && (
                <label className="pr-preskocit">
                  <input
                    type="checkbox"
                    checked={rucneTv}
                    onChange={(e) => {
                      setRucneTv(e.target.checked);
                      zapis(`dnd-priprava-tv-${id}`, e.target.checked);
                    }}
                  />
                  <span>Vyzkoušeno</span>
                </label>
              )}
            </>
          }
        >
          <ol className="pr-cast">
            <li>
              V <b>Chromu</b> otevři televizi a klikni na <b>Spustit scénu</b>. Bez toho prohlížeč nepustí zvuk
              <Tip nadpis="Proč klikat">Chrome pouští zvuk a hudbu až po kliknutí uživatele. Úvodní obrazovka televize je tu právě proto.</Tip>.
            </li>
            <li>
              Klepni na <b>⋮</b> → <b>Odeslat…</b> → vyber svůj Chromecast → u zdroje zvol <b>Odeslat kartu</b>.
            </li>
            <li>
              Stiskni <kbd>F</kbd> pro celou obrazovku a v ovladači zkus efekt s hudbou.
            </li>
          </ol>
        </Krok>
      </ol>
    </section>
  );
}
