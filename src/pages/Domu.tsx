import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { api, apiHost, apiKampane, apiUcet, apiUkazka, ChybaApi, nacistPin } from '../api';
import type { Ja, Spoluvypravci } from '../api';
import { nacistJa, odhlasit } from '../spolecne/Prihlaseni';
import { ZpetnaVazbaTlacitko } from '../spolecne/ZpetnaVazba';
import HostBanner from '../ukazka/HostBanner';
import Pruvodce from '../navod/Pruvodce';
import { PinVyzva } from '../ovladac/Komponenty';
import type { KampanPrehled, StulPrehled } from '../types';
import { AvataryDruziny } from '../kampan/spolecne';
import './ovladac.css';
import './domu.css';

/** `ukazka`: ukázkové dobrodružství vytvořené z knihovny (nejvýš jedno na účet) */
type Karta = StulPrehled & { upraveno?: string; ukazka?: boolean };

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

/** `/?ukazka=ID` – úvodní list po vytvoření ukázky */
function primoUkazka(): string | null {
  return new URLSearchParams(location.search).get('ukazka');
}

export default function Domu() {
  const [ja, setJa] = useState<Ja | null>(null);
  useEffect(() => {
    nacistJa().then(setJa);
  }, []);
  if (!ja) return <p className="dm-tlumene dm-stred" style={{ minHeight: '100vh', display: 'grid', placeItems: 'center' }}>Načítám…</p>;
  if (!ja.prihlasen || !ja.ucet) return <Uvod />;
  return <Seznam ja={ja} />;
}

/** Úvod pro nepřihlášené: co aplikace umí a přihlášení / registrace. */
function Uvod() {
  const [vstupuje, setVstupuje] = useState(false);
  const [chyba, setChyba] = useState<string | null>(null);
  useEffect(() => {
    document.title = 'DnD scéna';
  }, []);
  const vyzkouset = async () => {
    setVstupuje(true);
    setChyba(null);
    try {
      const r = await apiHost.vstoupit();
      location.href = `/?ukazka=${encodeURIComponent(r.id)}`;
    } catch (e) {
      setVstupuje(false);
      setChyba(e instanceof Error ? e.message : 'Zkoušení se nepodařilo spustit');
    }
  };
  return (
    <div className="dm">
      <nav className="dm-horni" aria-label="Hlavní navigace">
        <a href="/" className="dm-logo">
          <span aria-hidden>✦</span> DnD scéna
        </a>
        <span className="dm-horni-vpravo">
          <a href="/navod" className="dm-navod">Návod</a>
          <a href="/ucet" className="dm-navod">Přihlásit se</a>
        </span>
      </nav>
      <header className="dm-hlava dm-uvod-hlava dm-uvod-hero">
        <img src="/uvod.webp" alt="Herní stůl s kostkami a svíčkami, na televizi v pozadí bojová mapa se žetony" width={1600} height={900} />
        <h1>DnD scéna</h1>
        <p>Obrazy, hudba a efekty na televizi pro tvou herní družinu. Ty vypravuješ z telefonu, hráči sledují TV a mají vlastní odkazy v mobilu.</p>
      </header>
      <section className="dm-panel dm-uvitani">
        <ul className="dm-kroky dm-uvod-body">
          <li>
            <span className="dm-cislo" aria-hidden>✦</span>
            <div>
              <b>Scény, mapy a hudba na televizi</b>
              <span>Promítáš přes Chromecast nebo kabel HDMI, mlha války a efekty jedním klepnutím.</span>
            </div>
          </li>
          <li>
            <span className="dm-cislo" aria-hidden>✦</span>
            <div>
              <b>Ovladač v kapse</b>
              <span>Boj, iniciativa, hádanky, NPC i scénář sezení řídíš z telefonu nebo tabletu.</span>
            </div>
          </li>
          <li>
            <span className="dm-cislo" aria-hidden>✦</span>
            <div>
              <b>Hráči bez registrace</b>
              <span>Každý hráč dostane osobní odkaz – kostky, mapa a pohyb postavy v mobilu. Účet potřebuje jen Pán jeskyně.</span>
            </div>
          </li>
        </ul>
        <div className="dm-uvod-tl">
          <button type="button" className="dm-tl zlate" disabled={vstupuje} onClick={vyzkouset}>{vstupuje ? 'Připravuji ukázku…' : 'Vyzkoušet bez registrace'}</button>
          <a className="dm-tl" href="/ucet?registrace">Vytvořit účet</a>
          <a className="dm-tl" href="/ucet">Přihlásit se</a>
        </div>
        {chyba && <p className="dm-chyba-text dm-stred" role="alert">{chyba}</p>}
        <p className="dm-tlumene dm-pozn">Bez registrace dostaneš hotovou ukázku. Je uložená na serveru a vázaná na cookie v tomto prohlížeči, po 7 dnech bez aktivity zmizí.</p>
        <p className="dm-tlumene dm-pozn">
          Registrace je zdarma. Nejdřív si můžeš přečíst <a href="/navod">návod</a>. Jak nakládáme s údaji, píšeme v <a href="/zasady">zásadách</a>.
        </p>
      </section>
    </div>
  );
}

function Seznam({ ja }: { ja: Ja }) {
  const ucet = ja.ucet!;
  const [spol, setSpol] = useState<Karta | null>(null);
  const [puvodni, setPuvodni] = useState<Awaited<ReturnType<typeof apiUcet.bezVlastnika>> | null>(null);
  const [stoly, setStoly] = useState<Karta[] | null>(null);
  const [pin, setPin] = useState(false);
  const [chyba, setChyba] = useState<string | null>(null);
  const [nazev, setNazev] = useState('');
  const [zaklada, setZaklada] = useState(false);
  const [zaloha, setZaloha] = useState<string | null>(null);
  const [obnovuje, setObnovuje] = useState(false);
  const [priprava, setPriprava] = useState<string | null>(primoPriprava);
  const [, prekreslitPruvodce] = useState(0);
  const [tvoriUkazku, setTvoriUkazku] = useState(false);
  const [prejmenovat, setPrejmenovat] = useState<{ id: string; text: string } | null>(null);
  const [mazat, setMazat] = useState<Karta | null>(null);
  const [maze, setMaze] = useState(false);
  const [vic, setVic] = useState<string | null>(null);
  const [kampane, setKampane] = useState<KampanPrehled[]>([]);
  const [novaKampan, setNovaKampan] = useState<{ nazev: string; popis: string } | null>(null);
  const [pridatDo, setPridatDo] = useState<{ stul: Karta; kampan: string; nazevNove: string; pripojit: boolean } | null>(null);
  const [vyjmout, setVyjmout] = useState<Karta | null>(null);
  const [pracuje, setPracuje] = useState(false);
  const souborVstup = useRef<HTMLInputElement>(null);
  const novyVstup = useRef<HTMLInputElement>(null);

  const nacist = useCallback(async () => {
    try {
      const [s, k] = await Promise.all([api.seznamStolu(), apiKampane.seznam().catch((err) => { console.warn('Seznam kampaní se nepodařilo načíst', err); return [] as KampanPrehled[]; })]);
      setStoly(s as Karta[]); // API vrací nejnověji upravená dobrodružství první
      setKampane(k);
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

  const nacistPuvodni = useCallback(() => {
    if (ucet.spravce) apiUcet.bezVlastnika().then(setPuvodni).catch((err) => { console.warn('Stoly bez vlastníka se nepodařilo načíst', err); return setPuvodni(null); });
  }, [ucet.spravce]);
  useEffect(() => nacistPuvodni(), [nacistPuvodni]);

  const prevzit = async (co: { stul?: string; kampan?: string }) => {
    setPracuje(true);
    try {
      await apiUcet.prevzit(co);
      nacistPuvodni();
      await nacist();
    } catch (err) {
      chybaApi(err, 'Nepodařilo se převzít');
    }
    setPracuje(false);
  };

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

  const vytvoritUkazku = async () => {
    setTvoriUkazku(true);
    try {
      const r = await apiUkazka.vytvorit();
      location.href = `/?ukazka=${encodeURIComponent(r.id)}`;
    } catch (err) {
      setTvoriUkazku(false);
      if (err instanceof ChybaApi && err.status === 409) await nacist();
      chybaApi(err, 'Nepodařilo se vytvořit ukázku');
    }
  };

  const skrytUvodUkazky = (id: string) => {
    pruvodceSkryt(id, true);
    if (primoUkazka()) history.replaceState(null, '', '/');
    prekreslitPruvodce((n) => n + 1);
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
      if (r.kampan) {
        // zpráva se ukáže na stránce kampaně, kam se obnovené dobrodružství vrátilo
        try {
          sessionStorage.setItem('dnd-flash', `Obnoveno do kampaně ${r.kampanNazev ?? ''}`.trim());
        } catch {
          /* bez zprávy */
        }
        location.href = `/kampan/${r.kampan}`;
      } else location.href = `/ovladac/${r.id}`;
    } catch (err) {
      setObnovuje(false);
      if (err instanceof ChybaApi && err.status === 401) setPin(true);
      else if (err instanceof SyntaxError) setChyba('Nepodařilo se obnovit zálohu: soubor není platný JSON');
      else setChyba(`Nepodařilo se obnovit zálohu${err instanceof Error ? `: ${err.message}` : ''}`);
    }
  };

  const zalozitKampan = async (e: FormEvent) => {
    e.preventDefault();
    if (!novaKampan?.nazev.trim()) return;
    setPracuje(true);
    try {
      const r = await apiKampane.ulozit({ nazev: novaKampan.nazev.trim(), popis: novaKampan.popis.trim() });
      location.href = `/kampan/${r.id}`;
    } catch (err) {
      setPracuje(false);
      chybaApi(err, 'Nepodařilo se založit kampaň');
    }
  };

  const otevritPridani = (st: Karta) => {
    setVic(null);
    setPridatDo({ stul: st, kampan: kampane[0]?.id ?? 'nova', nazevNove: '', pripojit: true });
  };

  const potvrditPridani = async (e: FormEvent) => {
    e.preventDefault();
    if (!pridatDo) return;
    setPracuje(true);
    try {
      let kid = pridatDo.kampan;
      if (kid === 'nova') {
        const n = pridatDo.nazevNove.trim();
        if (!n) {
          setPracuje(false);
          return;
        }
        kid = (await apiKampane.ulozit({ nazev: n })).id;
      }
      await apiKampane.pridat(kid, pridatDo.stul.id, pridatDo.pripojit);
      setPridatDo(null);
      await nacist();
    } catch (err) {
      chybaApi(err, 'Nepodařilo se přidat dobrodružství do kampaně');
    }
    setPracuje(false);
  };

  const potvrditVyjmuti = async () => {
    if (!vyjmout?.kampanId) return;
    setPracuje(true);
    try {
      await apiKampane.odebrat(vyjmout.kampanId, vyjmout.id);
      setVyjmout(null);
      await nacist();
    } catch (err) {
      chybaApi(err, 'Nepodařilo se vyjmout dobrodružství z kampaně');
      setVyjmout(null);
    }
    setPracuje(false);
  };

  if (pin) {
    return (
      <div className="ov-stred">
        <PinVyzva onOk={() => nacist()} />
      </div>
    );
  }

  const prazdno = stoly !== null && stoly.length === 0;
  const idKampani = new Set(kampane.map((k) => k.id));
  const samostatna = (stoly ?? []).filter((x) => !x.kampanId || !idKampani.has(x.kampanId));

  const vykreslitKartu = (s: Karta, kampan?: KampanPrehled) => {
    const tady = Boolean(kampan && kampan.aktivniStul === s.id);
    return (
      <li key={s.id} className={`dm-karta ${kampan ? 'v-kampani' : ''} ${tady ? 'druzina-tady' : ''}`}>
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
          {s.ukazka && <span className="dm-cip-ukazka" title="Ukázkové dobrodružství vytvořené z knihovny">Ukázka</span>}
          {tady && <span className="dm-cip-druzina">Družina je tady</span>}
          {s.role === 'spoluvypravec' && <span className="dm-cip-spol">Spoluvypravěč</span>}
          {s.role === 'vlastnik' && (s.pocetSpoluvypravecu ?? 0) > 0 && <span>{s.pocetSpoluvypravecu === 1 ? '1 spoluvypravěč' : `${s.pocetSpoluvypravecu} spoluvypravěči`}</span>}
          <span>{sceny(s.pocetScen)}</span>
          <span>{hraci(s.pocetHracu ?? 0)}</span>
          <span className="dm-cip-cas">{s.upraveno ? `upraveno ${kdy(s.upraveno)}` : `založeno ${kdy(s.vytvoreno)}`}</span>
        </div>
        {s.ukazka && s.role === 'vlastnik' && (
          <details className="dm-pruvodce">
            <summary>Průvodce ukázkou</summary>
            <UkazkaKroky id={s.id} />
          </details>
        )}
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
            <button type="button" className="dm-tl maly" onClick={() => { setVic(null); setSpol(s); }}>
              Spoluvypravěči…
            </button>
            {s.role !== 'spoluvypravec' && (kampan ? (
          <button type="button" className="dm-tl maly" onClick={() => { setVic(null); setVyjmout(s); }}>
            Vyjmout z kampaně
          </button>
        ) : (
          <button type="button" className="dm-tl maly" onClick={() => otevritPridani(s)}>
            Přidat do kampaně…
          </button>
        ))}
        <button type="button" className="dm-tl maly" onClick={() => { setVic(null); setPrejmenovat({ id: s.id, text: s.nazev }); }}>
              Přejmenovat
            </button>
            <button type="button" className="dm-tl maly" disabled={zaloha === s.id} onClick={() => stahnout(s)} title="Stáhnout zálohu dobrodružství jako soubor JSON">
              {zaloha === s.id ? 'Stahuji…' : 'Záloha'}
            </button>
            {s.role !== 'spoluvypravec' && (
              <button type="button" className="dm-tl maly nebezpecne" onClick={() => { setVic(null); setMazat(s); }}>
                {s.ukazka ? 'Smazat ukázku' : 'Smazat'}
              </button>
            )}
          </div>
        )}
      </li>
    );
  };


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
        <span className="dm-horni-vpravo">
          {stoly !== null && stoly.length > 0 && !stoly.some((x) => x.ukazka && x.role === 'vlastnik') && (
            <button type="button" className="dm-ukazka-tl" disabled={tvoriUkazku} onClick={vytvoritUkazku} title="Hotové mini-dobrodružství z knihovny: scény, bojová mapa, hádanka a scénář sezení">
              {tvoriUkazku ? 'Vytvářím ukázku…' : 'Vytvořit ukázku'}
            </button>
          )}
          <a href="/navod" className="dm-navod">
            Návod
          </a>
          <span className="dm-ucet-cip" title={ucet.email}>
            <span className="uc-cip-pismeno" aria-hidden>{(ucet.jmeno || ucet.email).charAt(0).toUpperCase()}</span>
            <span className="dm-ucet-jmeno">{ucet.jmeno}</span>
            <a href="/ucet">Účet</a>
            <button type="button" onClick={() => odhlasit('/')}>Odhlásit</button>
          </span>
        </span>
      </nav>

      {!priprava && <HostBanner />}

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

          {puvodni && (puvodni.stoly.length > 0 || puvodni.kampane.length > 0) && (
            <section className="dm-panel dm-prevzit">
              <h2>Převzít původní dobrodružství</h2>
              <p className="dm-tlumene">
                Tato dobrodružství vznikla před zavedením účtů a nemají vlastníka – dál fungují přes přímé odkazy jako dřív. Když si je převezmete, uvidíte je tady a budou chráněná vaším účtem. Odkazy hráčů i TV se nemění.
              </p>
              <ul className="dm-prevzit-seznam">
                {puvodni.kampane.map((k) => (
                  <li key={`k-${k.id}`}>
                    <span><small>Kampaň</small> {k.nazev}</span>
                    <button type="button" className="dm-tl maly zlate" disabled={pracuje} onClick={() => prevzit({ kampan: k.id })}>Převzít kampaň</button>
                  </li>
                ))}
                {puvodni.stoly.map((x) => (
                  <li key={`s-${x.id}`}>
                    <span>
                      <small>Dobrodružství</small> {x.nazev}{' '}
                      <a href={`/ovladac/${x.id}`} className="dm-prevzit-odkaz">otevřít</a>
                    </span>
                    <button type="button" className="dm-tl maly zlate" disabled={pracuje} onClick={() => prevzit({ stul: x.id })}>Převzít</button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {(() => {
            // úvodní průvodce ukázkou: ukáže se, dokud ho vlastník neskryje (pamatuje se pro každé dobrodružství zvlášť)
            const demo = stoly?.find((x) => x.ukazka && x.role === 'vlastnik');
            return demo && (!pruvodceSkryty(demo.id) || primoUkazka() === demo.id) ? <UkazkaUvod id={demo.id} zavrit={() => skrytUvodUkazky(demo.id)} /> : null;
          })()}

          {prazdno && (
            <section className="dm-panel dm-uvitani">
              <h2>Vítej, vypravěči</h2>
              <p className="dm-kniha">Stůl je prázdný. Jak začneme?</p>
              <div className="dm-start">
                <div className="dm-start-karta dm-start-ukazka">
                  <span className="dm-start-stitek">Doporučujeme</span>
                  <h3>Vyzkoušej ukázkové dobrodružství</h3>
                  <p>
                    Hotové mini-dobrodružství „Ztracený důl u Mlžného brodu“: pět scén, bojová mapa s nepřáteli, hádanka, dvě postavy, hudba a scénář sezení. Za minutu si na televizi vyzkoušíš, co všechno aplikace umí. Kdykoli ho smažeš.
                  </p>
                  <button type="button" className="dm-tl zlate" disabled={tvoriUkazku} onClick={vytvoritUkazku}>
                    {tvoriUkazku ? 'Vytvářím ukázku…' : 'Vyzkoušet ukázku'}
                  </button>
                </div>
                <div className="dm-start-karta">
                  <h3>Začít s prázdným</h3>
                  <p>Pojmenuj vlastní kampaň nebo jednu hru. Otevře se ovladač, kam nahraješ scény, mapy a hudbu nebo si vybereš z knihovny.</p>
                  {formularNovy}
                </div>
              </div>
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
                  <h2>Kampaně</h2>
                  <button type="button" className="dm-tl maly" onClick={() => setNovaKampan({ nazev: '', popis: '' })}>
                    + Nová kampaň
                  </button>
                </div>
                {kampane.length === 0 && (
                  <p className="dm-tlumene dm-kampan-tip">
                    Hrajete dlouhou kampaň přes víc míst? Založ kampaň a přidej do ní dobrodružství – družina se mezi nimi přesouvá i se svými odkazy, žetony a herním časem.
                  </p>
                )}
                {kampane.map((k) => {
                  const jeji = (stoly ?? []).filter((x) => x.kampanId === k.id);
                  return (
                    <div key={k.id} className="dm-kampan">
                      <div className="dm-kampan-hlava">
                        <div className="dm-kampan-titul">
                          <span className="dm-kampan-pretitul">Kampaň</span>
                          <h3 title={k.nazev}>{k.nazev}</h3>
                          {k.popis.trim() && <p className="dm-kampan-popis">{k.popis}</p>}
                        </div>
                        <AvataryDruziny druzina={k.druzina} max={6} velikost={38} />
                      </div>
                      <div className="dm-cipy">
                        {k.aktivniNazev ? <span className="dm-cip-druzina">Družina je v: {k.aktivniNazev}</span> : <span>Zatím bez dobrodružství</span>}
                        <span>{jeji.length === 1 ? '1 dobrodružství' : `${jeji.length} dobrodružství`}</span>
                      </div>
                      <div className="dm-kampan-tl">
                        {k.aktivniStul ? (
                          <a className="dm-tl zlate" href={`/ovladac/${k.aktivniStul}`}>
                            Hrát
                          </a>
                        ) : (
                          <button type="button" className="dm-tl zlate" disabled>
                            Hrát
                          </button>
                        )}
                        <a className="dm-tl" href={`/kampan/${k.id}`}>
                          Kampaň
                        </a>
                      </div>
                      {jeji.length > 0 && <ul className="dm-seznam dm-kampan-seznam">{jeji.map((s) => vykreslitKartu(s, k))}</ul>}
                    </div>
                  );
                })}
              </section>

              <section className="dm-sekce">
                <div className="dm-sekce-hlava">
                  <h2>{kampane.length ? 'Samostatná dobrodružství' : 'Tvoje dobrodružství'}</h2>
                  <span className="dm-tlumene">{samostatna.length}</span>
                </div>
                {samostatna.length === 0 && <p className="dm-tlumene dm-kampan-tip">Všechna dobrodružství patří do kampaní.</p>}
                <ul className="dm-seznam">
                  {samostatna.map((s) => vykreslitKartu(s))}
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

      {!priprava && stoly !== null && (
        <footer className="dm-paticka">
          <ZpetnaVazbaTlacitko />
        </footer>
      )}

      {novaKampan && (
        <div className="dm-zavesa" role="presentation" onClick={() => !pracuje && setNovaKampan(null)}>
          <form className="dm-dialog" role="dialog" aria-modal="true" aria-labelledby="dm-kampan-nadpis" onClick={(e) => e.stopPropagation()} onSubmit={zalozitKampan}>
            <h3 id="dm-kampan-nadpis">Nová kampaň</h3>
            <p className="dm-tlumene">Kampaň spojuje dobrodružství (místa), mezi kterými putuje jedna družina.</p>
            <label className="dm-pole">
              <span>Název</span>
              <input type="text" autoFocus maxLength={120} value={novaKampan.nazev} placeholder="Např. Ztracený důl Phandelveru" onChange={(e) => setNovaKampan({ ...novaKampan, nazev: e.target.value })} />
            </label>
            <label className="dm-pole">
              <span>Popis (nepovinný)</span>
              <textarea rows={3} maxLength={4000} value={novaKampan.popis} onChange={(e) => setNovaKampan({ ...novaKampan, popis: e.target.value })} />
            </label>
            <div className="dm-dialog-tl">
              <button type="button" className="dm-tl" disabled={pracuje} onClick={() => setNovaKampan(null)}>
                Zrušit
              </button>
              <button type="submit" className="dm-tl zlate" disabled={pracuje || !novaKampan.nazev.trim()}>
                {pracuje ? 'Zakládám…' : 'Založit kampaň'}
              </button>
            </div>
          </form>
        </div>
      )}

      {pridatDo && (() => {
        const cil = kampane.find((k) => k.id === pridatDo.kampan) ?? null;
        const prvni = !cil || !cil.aktivniStul;
        const maHrace = (pridatDo.stul.pocetHracu ?? 0) > 0;
        return (
          <div className="dm-zavesa" role="presentation" onClick={() => !pracuje && setPridatDo(null)}>
            <form className="dm-dialog" role="dialog" aria-modal="true" aria-labelledby="dm-pridat-nadpis" onClick={(e) => e.stopPropagation()} onSubmit={potvrditPridani}>
              <h3 id="dm-pridat-nadpis">Přidat do kampaně</h3>
              <p>
                Dobrodružství <b>„{pridatDo.stul.nazev}“</b>
              </p>
              <div className="dm-volby" role="radiogroup" aria-label="Kampaň">
                {kampane.map((k) => (
                  <label key={k.id} className={`dm-volba ${pridatDo.kampan === k.id ? 'vybrana' : ''}`}>
                    <input type="radio" name="kampan" checked={pridatDo.kampan === k.id} onChange={() => setPridatDo({ ...pridatDo, kampan: k.id })} />
                    <span>{k.nazev}</span>
                  </label>
                ))}
                <label className={`dm-volba ${pridatDo.kampan === 'nova' ? 'vybrana' : ''}`}>
                  <input type="radio" name="kampan" checked={pridatDo.kampan === 'nova'} onChange={() => setPridatDo({ ...pridatDo, kampan: 'nova' })} />
                  <span>Nová kampaň</span>
                </label>
                {pridatDo.kampan === 'nova' && (
                  <input type="text" className="dm-volba-vstup" autoFocus maxLength={120} placeholder="Název nové kampaně" aria-label="Název nové kampaně" value={pridatDo.nazevNove} onChange={(e) => setPridatDo({ ...pridatDo, nazevNove: e.target.value })} />
                )}
              </div>
              {prvni ? (
                <p className="dm-poznamka">Je to první dobrodružství kampaně – {maHrace ? 'jeho hráči se stanou družinou.' : 'hráče pak přidej v ovladači a stanou se družinou.'}</p>
              ) : maHrace ? (
                <div className="dm-volby" role="radiogroup" aria-label="Hráči dobrodružství">
                  <label className={`dm-volba ${pridatDo.pripojit ? 'vybrana' : ''}`}>
                    <input type="radio" name="hraci" checked={pridatDo.pripojit} onChange={() => setPridatDo({ ...pridatDo, pripojit: true })} />
                    <span>
                      Hráči tohoto dobrodružství se připojí k družině
                      <small>Přesunou se tam, kde je družina ({cil?.aktivniNazev}).</small>
                    </span>
                  </label>
                  <label className={`dm-volba ${!pridatDo.pripojit ? 'vybrana' : ''}`}>
                    <input type="radio" name="hraci" checked={!pridatDo.pripojit} onChange={() => setPridatDo({ ...pridatDo, pripojit: false })} />
                    <span>
                      Nechat je jen v tomto dobrodružství
                      <small>Družina kampaně se jich netýká.</small>
                    </span>
                  </label>
                </div>
              ) : (
                <p className="dm-poznamka">Družina je teď v dobrodružství {cil?.aktivniNazev}. Přesunout ji sem můžeš na stránce kampaně.</p>
              )}
              <div className="dm-dialog-tl">
                <button type="button" className="dm-tl" disabled={pracuje} onClick={() => setPridatDo(null)}>
                  Zrušit
                </button>
                <button type="submit" className="dm-tl zlate" disabled={pracuje || (pridatDo.kampan === 'nova' && !pridatDo.nazevNove.trim())}>
                  {pracuje ? 'Přidávám…' : 'Přidat'}
                </button>
              </div>
            </form>
          </div>
        );
      })()}

      {vyjmout && (() => {
        const k = kampane.find((x) => x.id === vyjmout.kampanId);
        const tady = k?.aktivniStul === vyjmout.id;
        const dalsi = (stoly ?? []).filter((x) => x.kampanId === vyjmout.kampanId && x.id !== vyjmout.id).length;
        return (
          <div className="dm-zavesa" role="presentation" onClick={() => !pracuje && setVyjmout(null)}>
            <div className="dm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="dm-vyjmout-nadpis" onClick={(e) => e.stopPropagation()}>
              <h3 id="dm-vyjmout-nadpis">Vyjmout z kampaně?</h3>
              <p>
                Dobrodružství <b>„{vyjmout.nazev}“</b> přestane patřit do kampaně {k ? <b>„{k.nazev}“</b> : null}. Nic se nesmaže.
                {tady && dalsi > 0 && ' Družina je teď tady – přesune se do naposledy upraveného dobrodružství kampaně.'}
                {tady && dalsi === 0 && ' Je to poslední dobrodružství kampaně – hráči družiny v něm zůstanou jako jeho hráči.'}
              </p>
              <div className="dm-dialog-tl">
                <button type="button" className="dm-tl" disabled={pracuje} onClick={() => setVyjmout(null)} autoFocus>
                  Ponechat
                </button>
                <button type="button" className="dm-tl zlate" disabled={pracuje} onClick={potvrditVyjmuti}>
                  {pracuje ? 'Vyjímám…' : 'Vyjmout'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {spol && <SpoluvypravciDialog stul={spol} zavrit={() => { setSpol(null); nacist(); }} />}

      {mazat && (
        <div className="dm-zavesa" role="presentation" onClick={() => !maze && setMazat(null)}>
          <div className="dm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="dm-mazat-nadpis" onClick={(e) => e.stopPropagation()}>
            <h3 id="dm-mazat-nadpis">{mazat.ukazka ? 'Smazat ukázku?' : 'Smazat dobrodružství?'}</h3>
            <p>
              {mazat.ukazka ? (
                <>Ukázka <b>„{mazat.nazev}“</b> zmizí i se svým scénářem a změnami, které jsi v ní udělal(a). Obrázky a hudba zůstávají v knihovně, takže si ukázku můžeš kdykoli vytvořit znovu.</>
              ) : (
                <>Dobrodružství <b>„{mazat.nazev}“</b> zmizí i se všemi scénami, mapami, hráči a nahranými soubory. Nejde to vrátit. Můžeš si předtím stáhnout zálohu.</>
              )}
              {mazat.kampanId && kampane.some((k) => k.aktivniStul === mazat.id) && ' Družina kampaně se před smazáním přesune do jiného dobrodružství kampaně (pokud nějaké má).'}
            </p>
            <div className="dm-dialog-tl">
              <button type="button" className="dm-tl" disabled={maze} onClick={() => setMazat(null)} autoFocus>
                Ponechat
              </button>
              <button type="button" className="dm-tl nebezpecne" disabled={maze} onClick={smazat}>
                {maze ? 'Mažu…' : mazat.ukazka ? 'Smazat ukázku' : 'Smazat navždy'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const KLIC_PRUVODCE = (id: string) => `dnd-scene-ukazka-pruvodce:${id}`;
function pruvodceSkryty(id: string): boolean {
  try {
    return localStorage.getItem(KLIC_PRUVODCE(id)) === 'skryto';
  } catch { // localStorage může být nedostupný (soukromý režim), použije se výchozí hodnota
    return false;
  }
}
function pruvodceSkryt(id: string, skryt: boolean) {
  try {
    if (skryt) localStorage.setItem(KLIC_PRUVODCE(id), 'skryto');
    else localStorage.removeItem(KLIC_PRUVODCE(id));
  } catch {
    /* localStorage může být plný nebo zakázaný, volba se jen nezapamatuje */
  }
}

/** Tři kroky ukázky s tlačítky přímo do televize, ovladače a bojového režimu. */
function UkazkaKroky({ id }: { id: string }) {
  const e = encodeURIComponent(id);
  return (
    <ol className="dm-kroky">
      <li>
        <span className="dm-cislo">1</span>
        <div>
          <b>Otevři TV (Chromecast nebo kabel HDMI)</b>
          <span>Na počítači u televize otevři obrazovku TV a pošli ji na Chromecast nebo kabelem HDMI (v ovladači „TV na kabelu“). Zatím ukazuje hospodu.</span>
          <a className="dm-tl maly zlate" href={`/tv/${e}`} target="_blank" rel="noreferrer">Otevřít TV</a>
        </div>
      </li>
      <li>
        <span className="dm-cislo">2</span>
        <div>
          <b>Otevři Ovladač, Scénář, Hrát</b>
          <span>V ovladači je scénář „Ukázkové sezení“ s pěti kroky. Ťukni na Hrát (tím scénář spustíš) a pak na Začít a Další, televize se mění podle kroků. U každého kroku najdeš tahák s tipem, co vyzkoušet.</span>
          <a className="dm-tl maly zlate" href={`/ovladac/${e}#scenar`}>Otevřít ovladač se scénářem</a>
        </div>
      </li>
      <li>
        <span className="dm-cislo">3</span>
        <div>
          <b>Zkus Velkou mapu boje</b>
          <span>Čtvrtý krok přepne televizi na bojovou mapu s koboldy, skřety a ogrem. Na Velké mapě boje spusť iniciativu a zkus tahy a zásahy.</span>
          <a className="dm-tl maly zlate" href={`/boj/${e}`}>Otevřít Velkou mapu boje</a>
        </div>
      </li>
    </ol>
  );
}

/** Úvodní list ukázky: rozbalený, dokud ho vypravěč neskryje. Skrytý zůstává na kartě ukázky jako „Průvodce ukázkou“. */
function UkazkaUvod({ id, zavrit }: { id: string; zavrit: () => void }) {
  return (
    <section className="dm-panel dm-uvitani dm-ukazka-uvod" aria-labelledby="dm-ukazka-nadpis">
      <h2 id="dm-ukazka-nadpis">Ukázka je připravená</h2>
      <p className="dm-kniha">„Ztracený důl u Mlžného brodu“ už leží na tvém stole. Tři kroky a hraješ.</p>
      <UkazkaKroky id={id} />
      <div className="dm-uvod-tl">
        <button type="button" className="dm-tl" onClick={zavrit}>Skrýt návod</button>
      </div>
      <p className="dm-tlumene dm-pozn">Návod zůstane na kartě ukázky v seznamu níže jako „Průvodce ukázkou“. Ukázku kdykoli smažeš a založíš si vlastní dobrodružství.</p>
    </section>
  );
}

/** Spoluvypravěči dobrodružství: vlastník zve další Pány jeskyně e-mailem, spoluvypravěč může odejít. */
function SpoluvypravciDialog({ stul, zavrit }: { stul: Karta; zavrit: () => void }) {
  const [data, setData] = useState<Spoluvypravci | null>(null);
  const [email, setEmail] = useState('');
  const [hlaska, setHlaska] = useState<{ text: string; chyba?: boolean } | null>(null);
  const [pracuje, setPracuje] = useState(false);
  const nacist = useCallback(() => {
    apiUcet.spoluvypravci(stul.id).then(setData).catch((e) => setHlaska({ text: e instanceof Error ? e.message : 'Nepodařilo se načíst', chyba: true }));
  }, [stul.id]);
  useEffect(() => nacist(), [nacist]);
  const vlastnik = data?.role === 'vlastnik';

  const pozvat = async (e: FormEvent) => {
    e.preventDefault();
    setPracuje(true);
    setHlaska(null);
    try {
      const r = await apiUcet.pozvatSpoluvypravece(stul.id, email.trim());
      setHlaska({
        text: r.stav === 'pridan'
          ? `${r.jmeno} má teď k dobrodružství přístup.${r.overen ? '' : ' (Jeho e-mail zatím není ověřený – zkontrolujte, že je to opravdu on.)'}`
          : r.odeslano
            ? 'Tento e-mail zatím nemá účet. Poslali jsme pozvánku s odkazem na registraci – přístup dostane po ověření e-mailu.'
            : 'Tento e-mail zatím nemá účet. Pozvánka čeká: jakmile si s tímto e-mailem založí a ověří účet, dostane přístup.',
      });
      setEmail('');
      nacist();
    } catch (err) {
      setHlaska({ text: err instanceof Error ? err.message : 'Pozvání se nepovedlo', chyba: true });
    }
    setPracuje(false);
  };

  const odebrat = async (f: () => Promise<unknown>, odchod = false) => {
    setPracuje(true);
    try {
      await f();
      if (odchod) zavrit();
      else nacist();
    } catch (err) {
      setHlaska({ text: err instanceof Error ? err.message : 'Nepovedlo se', chyba: true });
    }
    setPracuje(false);
  };

  return (
    <div className="dm-zavesa" role="presentation" onClick={() => !pracuje && zavrit()}>
      <div className="dm-dialog dm-spol" role="dialog" aria-modal="true" aria-labelledby="dm-spol-nadpis" onClick={(e) => e.stopPropagation()}>
        <h3 id="dm-spol-nadpis">Spoluvypravěči</h3>
        <p className="dm-tlumene">
          Spoluvypravěč je další Pán jeskyně s vlastním účtem, který může dobrodružství <b>„{stul.nazev}“</b> připravovat a řídit. Hráči spoluvypravěče nepotřebují – stačí jim jejich odkazy.
        </p>
        {data === null ? (
          <p className="dm-tlumene">Načítám…</p>
        ) : (
          <ul className="dm-spol-seznam">
            {data.vlastnik && (
              <li>
                <span><b>{data.vlastnik.jmeno}</b> <small>{data.vlastnik.email}</small></span>
                <span className="dm-tlumene">vlastník</span>
              </li>
            )}
            {data.spravci.map((x) => (
              <li key={x.id}>
                <span><b>{x.jmeno}</b> <small>{x.email}{x.overen ? '' : ' · neověřený e-mail'}</small></span>
                {(vlastnik || x.id === data.ja) && (
                  <button type="button" className="dm-tl maly" disabled={pracuje} onClick={() => odebrat(() => apiUcet.odebratSpoluvypravece(stul.id, x.id), x.id === data.ja)}>
                    {x.id === data.ja ? 'Odejít' : 'Odebrat'}
                  </button>
                )}
              </li>
            ))}
            {data.pozvanky.map((x) => (
              <li key={x.email}>
                <span><b>{x.email}</b> <small>čeká na registraci</small></span>
                {vlastnik && (
                  <button type="button" className="dm-tl maly" disabled={pracuje} onClick={() => odebrat(() => apiUcet.zrusitPozvanku(stul.id, x.email))}>
                    Zrušit
                  </button>
                )}
              </li>
            ))}
            {!data.spravci.length && !data.pozvanky.length && <li className="dm-tlumene">Zatím žádní spoluvypravěči.</li>}
          </ul>
        )}
        {vlastnik && (
          <form className="dm-novy" onSubmit={pozvat}>
            <input type="email" placeholder="E-mail spoluvypravěče" aria-label="E-mail spoluvypravěče" value={email} onChange={(e) => setEmail(e.target.value)} required />
            <button type="submit" className="dm-tl zlate" disabled={pracuje || !email.trim()}>Pozvat</button>
          </form>
        )}
        {hlaska && <p className={hlaska.chyba ? 'dm-spol-chyba' : 'dm-poznamka'} role="status">{hlaska.text}</p>}
        <div className="dm-dialog-tl">
          <button type="button" className="dm-tl" onClick={zavrit}>Zavřít</button>
        </div>
      </div>
    </div>
  );
}
