import { useCallback, useEffect, useRef, useState } from 'react';
import { api, apiZalohy, ChybaApi, odkazTv } from '../api';
import { ZpetnaVazbaTlacitko } from '../spolecne/ZpetnaVazba';
import { ZalohyDobrodruzstvi } from '../sprava/Zalohy';
import HorniLista from '../spolecne/HorniLista';
import Ikona, { Znak } from '../spolecne/Ikona';
import Hledani from '../ovladac/Hledani';
import { Listek, PinVyzva, Sheet } from '../ovladac/Komponenty';
import { HASHE, POLOZKY, SKUPINY_MENU, TABY } from '../ovladac/katalog';
import type { Cil, List, Polozka, Tab } from '../ovladac/katalog';
import { UDALOST_SEKCE } from '../ovladac/Zbalitelna';
import type { Ctx } from '../ovladac/Komponenty';
import Denik from '../ovladac/Denik';
import Hraci from '../ovladac/Hraci';
import { NpcSheet } from '../ovladac/Npc';
import Statistiky from '../ovladac/Statistiky';
import { KostkyPlovouci } from '../ovladac/KostkyPanel';
import TabBoj from '../ovladac/TabBoj';
import TabEfekty from '../ovladac/TabEfekty';
import TabHudba from '../ovladac/TabHudba';
import TabMapy from '../ovladac/TabMapy';
import TabSceny from '../ovladac/TabSceny';
import TabScenar from '../ovladac/Scenar';
import TabText from '../ovladac/TabText';
import { useStul } from '../ovladac/useStul';
import { useTvPripojena } from '../ovladac/useTvPripojena';
import { ZvukNikdoVyzva } from '../ovladac/ZvukCil';
import { HudbaVyberGlobalni } from '../ovladac/hudbaStav';
import { useRezim } from '../ovladac/rezim';
import type { Rezim } from '../ovladac/rezim';
import { JednoducheHudba, JednoducheMapa, JednoducheScena } from '../ovladac/JednoducheTaby';
import { OblibenaMini } from '../ovladac/OblibenaTlacitka';
import { useTvHdmi } from '../hdmi/HdmiDialog';
import { ZahadySheet } from '../ovladac/Zahady';
import Zapisnik from '../ovladac/Zapisnik';
import './ovladac.css';

function useSirokeOkno(dotaz = '(min-width: 900px)') {
  const [siroke, setSiroke] = useState(() => window.matchMedia(dotaz).matches);
  useEffect(() => {
    const m = window.matchMedia(dotaz);
    const f = () => setSiroke(m.matches);
    m.addEventListener('change', f);
    return () => m.removeEventListener('change', f);
  }, [dotaz]);
  return siroke;
}

function jeTextovePole(el: EventTarget | null) {
  if (!(el instanceof HTMLElement)) return false;
  return el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName);
}

/** Záložky jednoduchého ovladače (zbytek je přes tlačítko Další). */
const JEDNODUCHE_TABY: { klic: Tab; popisek: string; ikona: string }[] = [
  { klic: 'sceny', popisek: 'Scény', ikona: 'sceny' },
  { klic: 'hudba', popisek: 'Hudba', ikona: 'hudba' },
  { klic: 'mapy', popisek: 'Mapa', ikona: 'mapy' },
  { klic: 'boj', popisek: 'Boj', ikona: 'boj' },
  { klic: 'scenar', popisek: 'Scénář', ikona: 'scenar' },
];
/** Záložky, které mají v jednoduchém režimu odlehčenou podobu (Boj a Scénář jsou stejné jako v plném). */
const ZJEDNODUSENE: Tab[] = ['sceny', 'hudba', 'mapy'];

function PrepinacRezimu({ rezim, onZmena, plny }: { rezim: Rezim; onZmena: (r: Rezim) => void; plny?: boolean }) {
  return (
    <div className={`ov-rezim ${plny ? 'plny' : ''}`} role="radiogroup" aria-label="Režim ovladače">
      {(
        [
          { k: 'jednoduchy', p: 'Jednoduchý' },
          { k: 'vse', p: 'Vše' },
        ] as const
      ).map((x) => (
        <button key={x.k} type="button" role="radio" aria-checked={rezim === x.k} className={rezim === x.k ? 'aktivni' : ''} onClick={() => onZmena(x.k)}>
          {x.p}
        </button>
      ))}
    </div>
  );
}

function hashZAdresy(): string {
  return decodeURIComponent(window.location.hash.replace(/^#/, '')).toLowerCase();
}

/** Počká na vykreslení záložky a pak posune obrazovku k sekci (a otevře ji, je-li sbalená). */
function ukazatSekci(sekce: string | undefined, tab: Tab) {
  let pokus = 0;
  const hledej = () => {
    const el = sekce ? document.querySelector<HTMLElement>(`[data-ov="${sekce}"]`) : document.querySelector<HTMLElement>(`[data-ov-tab="${tab}"]`);
    if (!el) {
      if (++pokus < 15) setTimeout(hledej, 60);
      return;
    }
    if (sekce) window.dispatchEvent(new CustomEvent(UDALOST_SEKCE, { detail: sekce }));
    setTimeout(() => {
      el.scrollIntoView({ block: 'start', behavior: 'smooth' });
      if (sekce) {
        el.classList.add('ov-zvyrazni');
        setTimeout(() => el.classList.remove('ov-zvyrazni'), 1600);
      }
    }, sekce ? 60 : 0);
  };
  requestAnimationFrame(hledej);
}

async function zkopirovat(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch { // Clipboard API není dostupné, zkusí se starší způsob
    try {
      const t = document.createElement('textarea');
      t.value = text;
      t.style.position = 'fixed';
      t.style.opacity = '0';
      document.body.appendChild(t);
      t.select();
      t.setSelectionRange(0, text.length);
      const ok = document.execCommand('copy');
      t.remove();
      return ok;
    } catch (err) {
      console.warn('Kopírování do schránky selhalo', err);
      return false;
    }
  }
}

export default function Ovladac({ id }: { id: string }) {
  const { stul, faze, online, zmenitStav, upravit, obnovit, opakovat, nastavitChybu } = useStul(id);
  const tvJe = useTvPripojena(stul?.stav.info?.tvAktivni);
  const [tab, setTabStav] = useState<Tab>(() => {
    const h = HASHE[hashZAdresy()];
    return h && h.druh === 'tab' ? h.tab : 'sceny';
  });
  const [toasty, setToasty] = useState<{ id: number; text: string; druh: 'chyba' | 'info' }[]>([]);
  const [odkaz, setOdkaz] = useState<null | boolean>(null);
  const [pinPotreba, setPinPotreba] = useState(false);
  const [menu, setMenu] = useState(false);
  const [hledani, setHledani] = useState(false);
  const [zalohy, setZalohy] = useState(false);
  const zalohaPojistka = useRef(false);
  const [list, setListStav] = useState<List | null>(null);
  const [predvolba, setPredvolba] = useState<{ jmeno: string; n: number } | null>(null);
  const { rezim, setRezim, napoveda, zavritNapovedu } = useRezim();
  /** v jednoduchém režimu: záložka otevřená v plné podobě (přes hledání, menu nebo odkaz s #sekcí) */
  const [rozsireny, setRozsireny] = useState<Tab | null>(() => {
    const h = HASHE[hashZAdresy()];
    return h && h.druh === 'tab' && h.sekce ? h.tab : null;
  });
  const cislo = useRef(0);
  const siroke = useSirokeOkno();
  const hdmi = useTvHdmi(id);
  const velke = useSirokeOkno('(min-width: 1000px)');
  const naTabu = useRef<Tab>(tab);
  naTabu.current = tab;
  const nacteno = stul != null;

  /* líná denní záloha: nejvýš jednou za načtení stránky, chyby se ignorují */
  useEffect(() => {
    if (!nacteno || zalohaPojistka.current) return;
    zalohaPojistka.current = true;
    apiZalohy.pojistka(id).catch((err) => console.warn('Pojistná záloha při otevření ovladače selhala', err));
  }, [nacteno, id]);

  const zapsatHash = useCallback((h: string) => {
    try {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#${h}`);
    } catch {
      /* adresa s kotvou je jen pohodlí */
    }
  }, []);
  const setTab = useCallback(
    (t: Tab, hash?: string) => {
      setTabStav(t);
      naTabu.current = t;
      zapsatHash(hash ?? t);
    },
    [zapsatHash],
  );
  const otevritList = useCallback(
    (l: List | null) => {
      setListStav(l);
      zapsatHash(l ?? naTabu.current);
    },
    [zapsatHash],
  );

  const pridat = useCallback((text: string, druh: 'chyba' | 'info', trvaniMs?: number) => {
    const tid = ++cislo.current;
    setToasty((t) => [...t.filter((x) => x.text !== text), { id: tid, text, druh }].slice(-3));
    setTimeout(() => setToasty((t) => t.filter((x) => x.id !== tid)), trvaniMs ?? (druh === 'chyba' ? 5000 : 2500));
  }, []);

  const chyba = useCallback(
    (text: string, e?: unknown) => {
      if (e instanceof ChybaApi && e.status === 401) {
        setPinPotreba(true);
        return;
      }
      const detail = e instanceof Error && e.message ? `: ${e.message}` : '';
      pridat(text.startsWith('Nepodařilo') ? text + detail : `Nepodařilo se ${text}${detail}`, 'chyba');
    },
    [pridat],
  );

  useEffect(() => {
    nastavitChybu((e) => chyba('Nepodařilo se spojit se serverem', e));
  }, [nastavitChybu, chyba]);

  const zmenit = useCallback(
    (z: Parameters<typeof zmenitStav>[0]) => {
      zmenitStav(z).catch((e) => chyba('Nepodařilo se změnit nastavení', e));
    },
    [zmenitStav, chyba],
  );

  const idiRef = useRef<(cil: Cil) => void>(() => undefined);

  /* titulek (tooltip) u každého tlačítka s aria-label, ať si ho jde přečíst i myší */
  useEffect(() => {
    if (!nacteno) return;
    const koren = document.querySelector('.ov');
    if (!koren) return;
    const nastav = (el: Element) => {
      if ((el.tagName === 'BUTTON' || el.tagName === 'A') && !el.hasAttribute('title') && !el.classList.contains('tip-tlacitko')) {
        const a = el.getAttribute('aria-label');
        if (a) el.setAttribute('title', a);
      }
    };
    const projit = (n: ParentNode) => n.querySelectorAll('[aria-label]').forEach(nastav);
    projit(koren);
    const mo = new MutationObserver((zaznamy) => {
      for (const z of zaznamy) {
        if (z.type === 'attributes') nastav(z.target as Element);
        z.addedNodes.forEach((n) => {
          if (n instanceof Element) {
            nastav(n);
            projit(n);
          }
        });
      }
    });
    mo.observe(koren, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-label'] });
    return () => mo.disconnect();
  }, [nacteno]);

  /* klávesové zkratky: „/“ nebo Ctrl/⌘+K otevře hledání */
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if ((k === 'k' && (e.ctrlKey || e.metaKey)) || (k === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !jeTextovePole(e.target))) {
        e.preventDefault();
        setHledani(true);
      }
    };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, []);

  /* #hash v adrese: po načtení dobrodružství a při každé změně */
  const prvniHash = useRef(true);
  useEffect(() => {
    if (!nacteno) return;
    const zpracuj = () => {
      const h = HASHE[hashZAdresy()];
      if (h) idiRef.current(h);
    };
    if (prvniHash.current) {
      prvniHash.current = false;
      zpracuj();
    }
    const f = () => zpracuj();
    window.addEventListener('hashchange', f);
    return () => window.removeEventListener('hashchange', f);
  }, [nacteno]);

  if (pinPotreba || faze === 'pin') {
    return (
      <div className="ov-stred">
        <PinVyzva
          onOk={() => {
            setPinPotreba(false);
            opakovat();
          }}
        />
      </div>
    );
  }
  if (faze === 'nenalezeno') {
    return (
      <div className="ov-stred">
        <h2>Dobrodružství neexistuje</h2>
        <p>Odkaz je asi starý, nebo bylo dobrodružství smazáno.</p>
        <a className="ov-tl zlate" href="/">
          Na úvodní stránku
        </a>
      </div>
    );
  }
  if (faze === 'chyba') {
    return (
      <div className="ov-stred">
        <h2>Nepodařilo se načíst dobrodružství</h2>
        <p>Zkontroluj připojení k internetu.</p>
        <button className="ov-tl zlate" onClick={opakovat}>
          Zkusit znovu
        </button>
      </div>
    );
  }
  if (!stul) {
    return (
      <div className="ov-stred">
        <div className="ov-spinner" />
        <p>Načítám dobrodružství…</p>
      </div>
    );
  }

  const c: Ctx = {
    id,
    stul,
    stav: stul.stav,
    zmenit,
    upravit,
    obnovit,
    chyba,
    info: (t, ms) => pridat(t, 'info', ms),
    denik: (text, typ = 'poznamka') => {
      api.zapsatDenik(id, text, typ).catch((err) => console.warn('Zápis do deníku selhal', err));
    },
    otevritHrace: () => {
      setMenu(false);
      setHledani(false);
      otevritList('hraci');
    },
    mluvi: (jmeno) => {
      setTab('text');
      setPredvolba((p) => ({ jmeno, n: (p?.n ?? 0) + 1 }));
    },
    predvolbaText: predvolba,
  };

  const prejmenovat = async () => {
    const novy = window.prompt('Název dobrodružství', stul.nazev)?.trim();
    if (!novy || novy === stul.nazev) return;
    upravit((s) => ({ ...s, nazev: novy }));
    try {
      await api.prejmenovatStul(id, novy);
      obnovit();
    } catch (e) {
      chyba('Nepodařilo se přejmenovat dobrodružství', e);
    }
  };

  const zivaMapa = stul.stav.rezim === 'mapa' ? stul.mapy.find((m) => m.id === stul.stav.mapa) : undefined;
  const naTv = stul.stav.rezim === 'mapa' ? `Na TV: mapa${zivaMapa ? ` ${zivaMapa.nazev}` : ''}` : 'Na TV: scéna';

  const odkazTvKlik = async () => {
    const ok = await zkopirovat(odkazTv(id));
    setOdkaz(ok);
  };

  /** Provede cíl z hledání, menu nebo hashe. */
  const idi = (cil: Cil) => {
    setMenu(false);
    setHledani(false);
    if (cil.druh === 'tab') {
      setListStav(null);
      setRozsireny(ZJEDNODUSENE.includes(cil.tab) && cil.sekce ? cil.tab : null);
      const hashKlic = cil.sekce && HASHE[cil.sekce] ? cil.sekce : cil.tab;
      setTab(cil.tab, hashKlic);
      if (cil.tab !== 'text') setPredvolba(null);
      ukazatSekci(cil.sekce, cil.tab);
    } else if (cil.druh === 'list') {
      otevritList(cil.list);
    } else if (cil.druh === 'odkaz') {
      const href = cil.href(id);
      if (cil.noveOkno) window.open(href, '_blank', 'noopener');
      else window.location.href = href;
    } else if (cil.akce === 'odkazTv') {
      void odkazTvKlik();
    } else if (cil.akce === 'tvHdmi') {
      hdmi.otevrit();
    } else if (cil.akce === 'prejmenovat') {
      void prejmenovat();
    } else if (cil.akce === 'skrytObraz') {
      zmenit({ scena: null });
      pridat('Obraz na TV skryt', 'info');
    }
  };
  idiRef.current = idi;

  const vyberPolozku = (p: Polozka) => idi(p.cil);

  const jednoduchy = rezim === 'jednoduchy';
  const sirokeRozlozeni = siroke && !jednoduchy;
  /** jednoduchá podoba záložky (jinak se ukáže plná) */
  const lehka = jednoduchy && ZJEDNODUSENE.includes(tab) && rozsireny !== tab;
  const naVicNaviguji = jednoduchy && !JEDNODUCHE_TABY.some((t) => t.klic === tab);
  const zpetNaJednoduche = jednoduchy && (rozsireny === tab || naVicNaviguji);
  const otevritMenu = () => setMenu(true);

  return (
    <div className="ov">
      {velke && (
        <HorniLista
          id={id}
          nazev={stul.nazev}
          aktivni="ovladac"
          vpravo={
            <button type="button" className="ov-tl maly ov-hledat" onClick={() => setHledani(true)} title="Hledat sekci nebo akci (klávesa /)">
              <Ikona nazev="hledat" velikost={16} /> Hledat…
              <kbd>/</kbd>
            </button>
          }
        />
      )}
      <header className="ov-hlava">
        <div className="ov-hlava-text">
          <button type="button" className="ov-nazev" onClick={prejmenovat} title="Přejmenovat dobrodružství">
            {stul.nazev}
          </button>
          {stul.kampan && (
            <a className="ov-kampan" href={`/kampan/${stul.kampan.id}`} title="Otevřít kampaň: družina, NPC napříč dobrodružstvími, kronika">
              ⚔ {stul.kampan.nazev}
              {stul.kampan.aktivniStul && stul.kampan.aktivniStul !== stul.id && <span className="ov-kampan-pozor"> · družina je jinde</span>}
            </a>
          )}
          <div className="ov-hraje">
            <span className={`ov-tecka ${tvJe ? 'ok' : 'off'}`} title={tvJe ? 'TV připojena' : 'TV není připojená'} />
            <span className="ov-hraje-text">
              {tvJe ? 'TV připojena' : 'TV není připojená'}
              {stul.stav.info.skladba ? ` · ♪ ${stul.stav.info.skladba}` : ''}
            </span>
            {!online && <span className="ov-bez-spojeni" title="Ovladač ztratil spojení se serverem">Bez spojení se serverem</span>}
          </div>
        </div>
        <div className="ov-hlava-rada">
          <span className={`ov-pilulka ${stul.stav.rezim === 'mapa' ? 'mapa' : ''}`} title="Co právě ukazuje televize">
            {naTv}
          </span>
          <PrepinacRezimu rezim={rezim} onZmena={setRezim} />
        </div>
        <button type="button" className="ov-tl maly ov-jen-siroke" onClick={odkazTvKlik} title="Zkopírovat odkaz na televizi (Chromecast, prohlížeč v televizi)">
          Odkaz na TV
        </button>
        {!velke && (
          <button type="button" className="ov-tl maly ov-jen-siroke" onClick={hdmi.otevrit} title="TV na kabelu (druhý monitor): otevře obraz pro hráče v samostatném okně na televizi připojené kabelem HDMI">
            🖥 TV na kabelu (druhý monitor)
          </button>
        )}
        {!velke && (
          <button type="button" className="ov-tl maly ov-hledat" aria-label="Hledat sekci nebo akci" title="Hledat sekci nebo akci" onClick={() => setHledani(true)}>
            <Ikona nazev="hledat" velikost={18} />
            <span className="ov-hledat-text"> Hledat…</span>
          </button>
        )}
        <button type="button" className="ov-tl maly" aria-label="Menu: příprava, hráči, záznamy a další stránky" onClick={() => setMenu(true)}>
          <Ikona nazev="dalsi" velikost={20} />
        </button>
      </header>

      <Listek sprava={toasty} zavrit={(tid) => setToasty((t) => t.filter((x) => x.id !== tid))} />

      {!(lehka && tab === 'sceny') && <OblibenaMini c={c} rezimJednoduchy={jednoduchy} />}

      {sirokeRozlozeni ? (
        <main className="ov-obsah siroky">
          <div className="ov-sloupec">
            <div data-ov-tab="sceny">
              <TabSceny c={c} />
            </div>
            <div data-ov-tab="mapy">
              <TabMapy c={c} />
            </div>
          </div>
          <div className="ov-sloupec">
            <div data-ov-tab="scenar">
              <TabScenar c={c} />
            </div>
            <div data-ov-tab="boj">
              <TabBoj c={c} />
            </div>
            <div data-ov-tab="efekty">
              <TabEfekty c={c} />
            </div>
            <div data-ov-tab="hudba">
              <TabHudba c={c} />
            </div>
            <div data-ov-tab="text">
              <TabText c={c} />
            </div>
          </div>
        </main>
      ) : (
        <>
          <main className={`ov-obsah ${jednoduchy ? 'jednoduchy' : ''}`}>
            {jednoduchy && napoveda && (
              <div className="ov-rezim-napoveda" role="note">
                <p>
                  <b>Jednoduchý ovladač:</b> jen to nejdůležitější. Zbytek najdeš pod tlačítkem <b>Další</b>, nebo přepni na <b>Vše</b>.
                </p>
                <div className="ov-dva">
                  <button type="button" className="ov-tl zlate" onClick={zavritNapovedu}>
                    Rozumím
                  </button>
                  <button type="button" className="ov-tl" onClick={() => setRezim('vse')}>
                    Přepnout na Vše
                  </button>
                </div>
              </div>
            )}
            {zpetNaJednoduche && (
              <button
                type="button"
                className="ov-tl maly ov-zpet-jednoduchy"
                onClick={() => {
                  setRozsireny(null);
                  setListStav(null);
                  setTab(naVicNaviguji ? 'sceny' : tab);
                }}
              >
                ← Zpět na jednoduchý ovladač
              </button>
            )}
            <div data-ov-tab={tab}>
              {tab === 'sceny' && (lehka ? <JednoducheScena c={c} onDalsi={otevritMenu} /> : <TabSceny c={c} />)}
              {tab === 'mapy' && (lehka ? <JednoducheMapa c={c} onDalsi={otevritMenu} /> : <TabMapy c={c} />)}
              {tab === 'boj' && <TabBoj c={c} />}
              {tab === 'efekty' && <TabEfekty c={c} />}
              {tab === 'hudba' && (lehka ? <JednoducheHudba c={c} onDalsi={otevritMenu} /> : <TabHudba c={c} />)}
              {tab === 'text' && <TabText c={c} />}
              {tab === 'scenar' && <TabScenar c={c} />}
            </div>
          </main>
          <nav className={`ov-nav ${jednoduchy ? 'jednoduchy' : ''}`} aria-label="Sekce">
            {(jednoduchy ? JEDNODUCHE_TABY : TABY).map((t) => (
              <button
                key={t.klic}
                type="button"
                className={tab === t.klic && !naVicNaviguji ? 'aktivni' : ''}
                aria-current={tab === t.klic && !naVicNaviguji ? 'page' : undefined}
                onClick={() => {
                  setRozsireny(null);
                  setTab(t.klic);
                  document.querySelector('.ov-obsah')?.scrollTo({ top: 0 });
                  if (t.klic !== 'text') setPredvolba(null);
                }}
              >
                <span className="ov-nav-ikona"><Znak z={t.ikona} velikost={22} /></span>
                {t.popisek}
              </button>
            ))}
            {jednoduchy && (
              <button type="button" className={naVicNaviguji ? 'aktivni' : ''} onClick={otevritMenu} aria-label="Další: celé menu a hledání">
                <span className="ov-nav-ikona"><Ikona nazev="dalsi" velikost={22} /></span>
                Další
              </button>
            )}
          </nav>
        </>
      )}

      <ZvukNikdoVyzva />
      <HudbaVyberGlobalni c={c} />
      <KostkyPlovouci c={c} />

      {menu && (
        <Sheet nadpis="Menu" onZavrit={() => setMenu(false)} plny siroky>
          <div className="ov-menu-rezim">
            <PrepinacRezimu rezim={rezim} onZmena={setRezim} plny />
            <small>{jednoduchy ? 'Jednoduchý: 5 záložek a jen to podstatné.' : 'Vše: všechny záložky a nastavení.'}</small>
          </div>
          <button type="button" className="ov-tl siroke ov-menu-hledat" style={{ marginTop: 0 }} onClick={() => { setMenu(false); setHledani(true); }}>
            <Ikona nazev="hledat" velikost={18} /> Hledat sekci nebo akci…
          </button>
          {SKUPINY_MENU.map((sk) => {
            const pol = POLOZKY.filter((p) => p.menu === sk);
            if (!pol.length) return null;
            return (
              <section key={sk} className="ov-menu-skupina" aria-label={sk}>
                <div className="ov-podnadpis">{sk}</div>
                <ul className="ov-menu-seznam">
                  {pol.map((p) => {
                    const obsah = (
                      <>
                        <span className="ov-menu-ikona" aria-hidden="true">{p.ikona}</span>
                        <span className="ov-menu-text">
                          <b>{p.nazev}</b>
                          <small>{p.popis}</small>
                        </span>
                      </>
                    );
                    return (
                      <li key={p.id}>
                        {p.cil.druh === 'odkaz' ? (
                          <a className="ov-menu-pol" href={p.cil.href(id)} target={p.cil.noveOkno ? '_blank' : undefined} rel={p.cil.noveOkno ? 'noopener' : undefined} onClick={() => setMenu(false)}>
                            {obsah}
                          </a>
                        ) : (
                          <button type="button" className="ov-menu-pol" onClick={() => vyberPolozku(p)}>
                            {obsah}
                          </button>
                        )}
                      </li>
                    );
                  })}
                  {sk === 'Nastavení' && (
                    <>
                      <li>
                        <button type="button" className="ov-menu-pol" onClick={() => { setMenu(false); setZalohy(true); }}>
                          <span className="ov-menu-ikona" aria-hidden="true">💾</span>
                          <span className="ov-menu-text">
                            <b>Zálohy</b>
                            <small>Uložit, stáhnout nebo obnovit dobrodružství</small>
                          </span>
                        </button>
                      </li>
                      <li>
                        <ZpetnaVazbaTlacitko className="ov-menu-pol" text="Nahlásit chybu" />
                      </li>
                    </>
                  )}
                </ul>
              </section>
            );
          })}
        </Sheet>
      )}
      {zalohy && (
        <Sheet nadpis="Zálohy" onZavrit={() => setZalohy(false)} siroky>
          <ZalohyDobrodruzstvi id={id} />
        </Sheet>
      )}
      {hdmi.dialog}
      {hledani && <Hledani polozky={POLOZKY} onVyber={vyberPolozku} onZavrit={() => setHledani(false)} />}
      {list === 'denik' && <Denik c={c} onZavrit={() => otevritList(null)} />}
      {list === 'hraci' && <Hraci c={c} onZavrit={() => otevritList(null)} />}
      {list === 'npc' && <NpcSheet c={c} onZavrit={() => otevritList(null)} />}
      {list === 'zahady' && <ZahadySheet c={c} onZavrit={() => otevritList(null)} />}
      {list === 'zapisnik' && <Zapisnik c={c} onZavrit={() => otevritList(null)} />}
      {list === 'statistiky' && <Statistiky c={c} onZavrit={() => otevritList(null)} />}

      {odkaz !== null && (
        <div className="ov-zaves" onClick={() => setOdkaz(null)}>
          <div className="ov-list" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Odkaz na televizi">
            <h3>{odkaz ? 'Odkaz zkopírován' : 'Odkaz na televizi'}</h3>
            <code className="ov-odkaz">{odkazTv(id)}</code>
            <a className="ov-tl zlate" href={odkazTv(id)} target="_blank" rel="noreferrer">
              Otevřít televizi
            </a>
            {!odkaz && (
              <button type="button" className="ov-tl" onClick={odkazTvKlik}>
                Zkusit zkopírovat znovu
              </button>
            )}
            <button type="button" className="ov-tl" onClick={() => setOdkaz(null)}>
              Zavřít
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
