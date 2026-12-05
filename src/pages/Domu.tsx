import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { api, ChybaApi, nacistPin } from '../api';
import Pruvodce from '../navod/Pruvodce';
import { PinVyzva } from '../ovladac/Komponenty';
import type { StulPrehled } from '../types';
import './ovladac.css';
import './domu.css';

type Karta = StulPrehled & { upraveno?: string };

function sceny(n: number) {
  if (n === 1) return '1 scéna';
  if (n >= 2 && n <= 4) return `${n} scény`;
  return `${n} scén`;
}

function hraci(n: number) {
  if (n === 0) return 'bez hráčů';
  if (n === 1) return '1 hráč';
  if (n >= 2 && n <= 4) return `${n} hráči`;
  return `${n} hráčů`;
}

function kdy(iso: string | undefined): string {
  if (!iso) return '';
  const t = new Date(iso);
  if (Number.isNaN(t.getTime())) return '';
  const dny = Math.floor((Date.now() - t.getTime()) / 86400000);
  if (dny <= 0) return 'dnes';
  if (dny === 1) return 'včera';
  if (dny < 7) return `před ${dny} dny`;
  return t.toLocaleDateString('cs-CZ', { day: 'numeric', month: 'numeric', year: 'numeric' });
}

function primoPriprava(): string | null {
  return new URLSearchParams(location.search).get('priprava');
}

export default function Domu() {
  const [stoly, setStoly] = useState<Karta[] | null>(null);
  const [pin, setPin] = useState(false);
  const [chyba, setChyba] = useState<string | null>(null);
  const [nazev, setNazev] = useState('');
  const [zaklada, setZaklada] = useState(false);
  const [zaloha, setZaloha] = useState<string | null>(null);
  const [obnovuje, setObnovuje] = useState(false);
  const [priprava, setPriprava] = useState<string | null>(primoPriprava);
  const [prejmenovat, setPrejmenovat] = useState<{ id: string; text: string } | null>(null);
  const [mazat, setMazat] = useState<Karta | null>(null);
  const [maze, setMaze] = useState(false);
  const [vic, setVic] = useState<string | null>(null);
  const souborVstup = useRef<HTMLInputElement>(null);
  const novyVstup = useRef<HTMLInputElement>(null);

  const nacist = useCallback(async () => {
    try {
      const s = await api.seznamStolu();
      setStoly(s as Karta[]); // API vrací nejnověji upravená dobrodružství první
      setChyba(null);
      setPin(false);
    } catch (e) {
      if (e instanceof ChybaApi && e.status === 401) setPin(true);
      else setChyba(`Nepodařilo se načíst dobrodružství${e instanceof Error ? `: ${e.message}` : ''}`);
    }
  }, []);

  useEffect(() => {
    nacist();
  }, [nacist]);

  useEffect(() => {
    const f = () => setPriprava(primoPriprava());
    window.addEventListener('popstate', f);
    return () => window.removeEventListener('popstate', f);
  }, []);

  useEffect(() => {
    document.title = priprava ? 'Příprava · DnD scéna' : 'DnD scéna';
  }, [priprava]);

  const otevritPripravu = (id: string | null) => {
    history.pushState(null, '', id ? `/?priprava=${encodeURIComponent(id)}` : '/');
    setPriprava(id);
    window.scrollTo({ top: 0 });
    if (!id) nacist();
  };

  const chybaApi = (err: unknown, text: string) => {
    if (err instanceof ChybaApi && err.status === 401) setPin(true);
    else setChyba(`${text}${err instanceof Error ? `: ${err.message}` : ''}`);
  };

  const zalozit = async (e: FormEvent) => {
    e.preventDefault();
    const n = nazev.trim();
    if (!n) return;
    setZaklada(true);
    try {
      const r = await api.novyStul(n);
      location.href = `/ovladac/${r.id}`;
    } catch (err) {
      setZaklada(false);
      chybaApi(err, 'Nepodařilo se založit dobrodružství');
    }
  };

  const ulozitPrejmenovani = async (e: FormEvent) => {
    e.preventDefault();
    if (!prejmenovat) return;
    const n = prejmenovat.text.trim();
    const id = prejmenovat.id;
    if (!n) return;
    try {
      await api.prejmenovatStul(id, n);
      setStoly((l) => l && l.map((x) => (x.id === id ? { ...x, nazev: n } : x)));
      setPrejmenovat(null);
    } catch (err) {
      chybaApi(err, 'Nepodařilo se přejmenovat dobrodružství');
    }
  };

  const smazat = async () => {
    if (!mazat) return;
    setMaze(true);
    try {
      await api.smazatStul(mazat.id);
      setStoly((l) => l && l.filter((x) => x.id !== mazat.id));
      setMazat(null);
    } catch (err) {
      chybaApi(err, 'Nepodařilo se smazat dobrodružství');
      setMazat(null);
    }
    setMaze(false);
  };

  const stahnout = async (s: Karta) => {
    setZaloha(s.id);
    try {
      const res = await fetch(`/api/export?id=${encodeURIComponent(s.id)}`, { headers: { 'x-pin': nacistPin() }, cache: 'no-store' });
      if (res.status === 401) {
        setPin(true);
        return;
      }
      if (!res.ok) throw new Error(`Chyba ${res.status}`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${s.nazev.replace(/[\\/:*?"<>|]+/g, '_').trim() || 'dobrodruzstvi'}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch (err) {
      setChyba(`Nepodařilo se stáhnout zálohu${err instanceof Error ? `: ${err.message}` : ''}`);
    }
    setZaloha(null);
  };

  const obnovit = async (file: File | undefined) => {
    if (souborVstup.current) souborVstup.current.value = '';
    if (!file) return;
    setObnovuje(true);
    try {
      const data = JSON.parse(await file.text());
      const r = await api.obnovitZalohu(data);
      location.href = `/ovladac/${r.id}`;
    } catch (err) {
      setObnovuje(false);
      if (err instanceof ChybaApi && err.status === 401) setPin(true);
      else if (err instanceof SyntaxError) setChyba('Nepodařilo se obnovit zálohu: soubor není platný JSON');
      else setChyba(`Nepodařilo se obnovit zálohu${err instanceof Error ? `: ${err.message}` : ''}`);
    }
  };

  if (pin) {
    return (
      <div className="ov-stred">
        <PinVyzva onOk={() => nacist()} />
      </div>
    );
  }

  const prazdno = stoly !== null && stoly.length === 0;

  const formularNovy = (
    <form className="dm-novy" onSubmit={zalozit}>
      <input ref={novyVstup} type="text" placeholder="Název nového dobrodružství" value={nazev} onChange={(e) => setNazev(e.target.value)} maxLength={80} aria-label="Název nového dobrodružství" />
      <button type="submit" className="dm-tl zlate" disabled={zaklada || !nazev.trim()}>
        {zaklada ? 'Zakládám…' : 'Založit dobrodružství'}
      </button>
    </form>
  );

  return (
    <div className="dm">
      <nav className="dm-horni" aria-label="Hlavní navigace">
        <a href="/" className="dm-logo">
          <span aria-hidden>✦</span> DnD scéna
        </a>
        <a href="/navod" className="dm-navod">
          Návod
        </a>
      </nav>

      {chyba && (
        <button className="dm-toast" onClick={() => setChyba(null)}>
          {chyba} <small>(klepnutím skryješ)</small>
        </button>
      )}

      {priprava ? (
        <Pruvodce
          id={priprava}
          onZpet={() => otevritPripravu(null)}
          onPrejmenovano={(n) => setStoly((l) => l && l.map((x) => (x.id === priprava ? { ...x, nazev: n } : x)))}
        />
      ) : (
        <>
          <header className="dm-hlava">
            <h1>DnD scéna</h1>
            <p>Obrazy, hudba a efekty na televizi pro tvou herní družinu.</p>
          </header>

          {stoly === null && !chyba && <p className="dm-tlumene dm-stred">Načítám…</p>}

          {prazdno && (
            <section className="dm-panel dm-uvitani">
              <h2>Vítej, vypravěči</h2>
              <p className="dm-kniha">Stůl je prázdný. Pojďme připravit první dobrodružství.</p>
              <ol className="dm-kroky">
                <li>
                  <span className="dm-cislo">1</span>
                  <div>
                    <b>Založ dobrodružství</b>
                    <span>Pojmenuj kampaň nebo jednu hru. Otevře se ovladač.</span>
                  </div>
                </li>
                <li>
                  <span className="dm-cislo">2</span>
                  <div>
                    <b>Nahraj scény, mapy a hudbu</b>
                    <span>Nebo si vyber z knihovny. Průvodce přípravou ukáže, co ještě chybí.</span>
                  </div>
                </li>
                <li>
                  <span className="dm-cislo">3</span>
                  <div>
                    <b>Pošli obraz na televizi</b>
                    <span>V Chromu otevři televizi a pošli ji na Chromecast. Hraješ z telefonu.</span>
                  </div>
                </li>
              </ol>
              {formularNovy}
              <p className="dm-tlumene dm-pozn">
                Nejdřív si můžeš přečíst <a href="/navod">návod</a>. Rychlý start zabere pět minut.
              </p>
            </section>
          )}

          {stoly && stoly.length > 0 && (
            <>
              <section className="dm-panel dm-novy-panel">
                <h2>Nové dobrodružství</h2>
                {formularNovy}
              </section>

              <section className="dm-sekce">
                <div className="dm-sekce-hlava">
                  <h2>Tvoje dobrodružství</h2>
                  <span className="dm-tlumene">{stoly.length}</span>
                </div>
                <ul className="dm-seznam">
                  {stoly.map((s) => (
                    <li key={s.id} className="dm-karta">
                      <div className="dm-karta-hlava">
                        {prejmenovat?.id === s.id ? (
                          <form className="dm-prejmenovat" onSubmit={ulozitPrejmenovani}>
                            <input
                              autoFocus
                              type="text"
                              value={prejmenovat.text}
                              maxLength={80}
                              aria-label={`Nový název dobrodružství ${s.nazev}`}
                              onChange={(e) => setPrejmenovat({ id: s.id, text: e.target.value })}
                              onKeyDown={(e) => e.key === 'Escape' && setPrejmenovat(null)}
                            />
                            <button type="submit" className="dm-tl zlate maly" disabled={!prejmenovat.text.trim()}>
                              Uložit
                            </button>
                            <button type="button" className="dm-tl maly" onClick={() => setPrejmenovat(null)}>
                              Zrušit
                            </button>
                          </form>
                        ) : (
                          <>
                            <h3 title={s.nazev}>{s.nazev}</h3>
                            <button type="button" className="dm-vic" aria-label={`Další možnosti: ${s.nazev}`} aria-expanded={vic === s.id} onClick={() => setVic(vic === s.id ? null : s.id)}>
                              ⋯
                            </button>
                          </>
                        )}
                      </div>
                      <div className="dm-cipy">
                        <span>{sceny(s.pocetScen)}</span>
                        <span>{hraci(s.pocetHracu ?? 0)}</span>
                        <span className="dm-cip-cas">{s.upraveno ? `upraveno ${kdy(s.upraveno)}` : `založeno ${kdy(s.vytvoreno)}`}</span>
                      </div>
                      <div className="dm-tlacitka">
                        <a className="dm-tl zlate" href={`/ovladac/${s.id}`}>
                          Ovladač
                        </a>
                        <a className="dm-tl" href={`/mapa/${s.id}`}>
                          Mapy
                        </a>
                        <a className="dm-tl" href={`/tv/${s.id}`} target="_blank" rel="noreferrer">
                          TV
                        </a>
                        <a
                          className="dm-tl"
                          href={`/?priprava=${encodeURIComponent(s.id)}`}
                          onClick={(e) => {
                            e.preventDefault();
                            otevritPripravu(s.id);
                          }}
                        >
                          Příprava
                        </a>
                      </div>
                      {vic === s.id && (
                        <div className="dm-vic-menu">
                          <a className="dm-tl maly" href={`/knihovna/${s.id}`}>
                            Knihovna
                          </a>
                          <a className="dm-tl maly" href={`/bestiar/${s.id}`}>
                            Bestiář
                          </a>
                          <button type="button" className="dm-tl maly" onClick={() => { setVic(null); setPrejmenovat({ id: s.id, text: s.nazev }); }}>
                            Přejmenovat
                          </button>
                          <button type="button" className="dm-tl maly" disabled={zaloha === s.id} onClick={() => stahnout(s)} title="Stáhnout zálohu dobrodružství jako soubor JSON">
                            {zaloha === s.id ? 'Stahuji…' : 'Záloha'}
                          </button>
                          <button type="button" className="dm-tl maly nebezpecne" onClick={() => { setVic(null); setMazat(s); }}>
                            Smazat
                          </button>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            </>
          )}

          {stoly !== null && (
            <section className="dm-dole">
              <input ref={souborVstup} type="file" accept="application/json,.json" hidden onChange={(e) => obnovit(e.target.files?.[0])} />
              <button type="button" className="dm-tl" disabled={obnovuje} onClick={() => souborVstup.current?.click()}>
                {obnovuje ? 'Obnovuji…' : 'Obnovit ze zálohy'}
              </button>
              <a className="dm-tl" href="/navod">
                Návod
              </a>
            </section>
          )}

          {stoly && stoly.length > 0 && (
            <section className="dm-panel dm-napoveda">
              <h2>Jak promítat</h2>
              <p>
                Na počítači otevři TV v Chromu, klepni na ⋮ → Odeslat… → Chromecast → Odeslat kartu a stiskni <kbd>F</kbd>. Hraješ z telefonu přes Ovladač. Podrobnosti najdeš v <a href="/navod#pred-hrou">návodu</a>.
              </p>
            </section>
          )}
        </>
      )}

      {mazat && (
        <div className="dm-zavesa" role="presentation" onClick={() => !maze && setMazat(null)}>
          <div className="dm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="dm-mazat-nadpis" onClick={(e) => e.stopPropagation()}>
            <h3 id="dm-mazat-nadpis">Smazat dobrodružství?</h3>
            <p>
              Dobrodružství <b>„{mazat.nazev}“</b> zmizí i se všemi scénami, mapami, hráči a nahranými soubory. Nejde to vrátit. Můžeš si předtím stáhnout zálohu.
            </p>
            <div className="dm-dialog-tl">
              <button type="button" className="dm-tl" disabled={maze} onClick={() => setMazat(null)} autoFocus>
                Ponechat
              </button>
              <button type="button" className="dm-tl nebezpecne" disabled={maze} onClick={smazat}>
                {maze ? 'Mažu…' : 'Smazat navždy'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
