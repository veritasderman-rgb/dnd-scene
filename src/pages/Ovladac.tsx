import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ChybaApi, odkazTv } from '../api';
import { Listek, PinVyzva, Sheet } from '../ovladac/Komponenty';
import type { Ctx } from '../ovladac/Komponenty';
import Denik from '../ovladac/Denik';
import Hraci from '../ovladac/Hraci';
import { LosovaniSheet } from '../ovladac/Losovani';
import { NpcSheet } from '../ovladac/Npc';
import Statistiky from '../ovladac/Statistiky';
import { KostkyPlovouci } from '../ovladac/KostkyPanel';
import TabBoj from '../ovladac/TabBoj';
import TabEfekty from '../ovladac/TabEfekty';
import TabHudba from '../ovladac/TabHudba';
import TabMapy from '../ovladac/TabMapy';
import TabSceny from '../ovladac/TabSceny';
import TabText from '../ovladac/TabText';
import { useStul } from '../ovladac/useStul';
import { ZahadySheet } from '../ovladac/Zahady';
import Zapisnik from '../ovladac/Zapisnik';
import './ovladac.css';

type Tab = 'sceny' | 'mapy' | 'boj' | 'efekty' | 'hudba' | 'text';
const TABY: { klic: Tab; popisek: string; ikona: string }[] = [
  { klic: 'sceny', popisek: 'Scény', ikona: '🖼' },
  { klic: 'mapy', popisek: 'Mapy', ikona: '🗺' },
  { klic: 'boj', popisek: 'Boj', ikona: '⚔' },
  { klic: 'efekty', popisek: 'Efekty', ikona: '⚡' },
  { klic: 'hudba', popisek: 'Hudba', ikona: '♪' },
  { klic: 'text', popisek: 'Text', ikona: '✎' },
];

function useSirokeOkno() {
  const dotaz = '(min-width: 900px)';
  const [siroke, setSiroke] = useState(() => window.matchMedia(dotaz).matches);
  useEffect(() => {
    const m = window.matchMedia(dotaz);
    const f = () => setSiroke(m.matches);
    m.addEventListener('change', f);
    return () => m.removeEventListener('change', f);
  }, []);
  return siroke;
}

async function zkopirovat(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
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
    } catch {
      return false;
    }
  }
}

export default function Ovladac({ id }: { id: string }) {
  const { stul, faze, online, zmenitStav, upravit, obnovit, opakovat, nastavitChybu } = useStul(id);
  const [tab, setTab] = useState<Tab>('sceny');
  const [toasty, setToasty] = useState<{ id: number; text: string; druh: 'chyba' | 'info' }[]>([]);
  const [odkaz, setOdkaz] = useState<null | boolean>(null);
  const [pinPotreba, setPinPotreba] = useState(false);
  const [menu, setMenu] = useState(false);
  const [denik, setDenik] = useState(false);
  const [hraci, setHraci] = useState(false);
  const [npc, setNpc] = useState(false);
  const [statistiky, setStatistiky] = useState(false);
  const [zahady, setZahady] = useState(false);
  const [losovani, setLosovani] = useState(false);
  const [zapisnik, setZapisnik] = useState(false);
  const [predvolba, setPredvolba] = useState<{ jmeno: string; n: number } | null>(null);
  const cislo = useRef(0);
  const siroke = useSirokeOkno();

  const pridat = useCallback((text: string, druh: 'chyba' | 'info') => {
    const tid = ++cislo.current;
    setToasty((t) => [...t.filter((x) => x.text !== text), { id: tid, text, druh }].slice(-3));
    setTimeout(() => setToasty((t) => t.filter((x) => x.id !== tid)), druh === 'chyba' ? 5000 : 2500);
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
    info: (t) => pridat(t, 'info'),
    denik: (text, typ = 'poznamka') => {
      api.zapsatDenik(id, text, typ).catch(() => undefined);
    },
    otevritHrace: () => {
      setMenu(false);
      setHraci(true);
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

  return (
    <div className="ov">
      <header className="ov-hlava">
        <div className="ov-hlava-text">
          <button type="button" className="ov-nazev" onClick={prejmenovat} title="Přejmenovat dobrodružství">
            {stul.nazev}
          </button>
          <div className="ov-hraje">
            <span className={`ov-tecka ${online ? 'ok' : 'off'}`} title={online ? 'Spojeno' : 'Bez spojení'} />
            <span className="ov-hraje-text">
              {!online ? 'Bez spojení' : stul.stav.info.skladba ? `♪ ${stul.stav.info.skladba}` : stul.stav.info.tvAktivni ? 'TV připojena' : 'TV zatím nepřipojena'}
            </span>
          </div>
        </div>
        <span className={`ov-pilulka ${stul.stav.rezim === 'mapa' ? 'mapa' : ''}`} title="Co právě ukazuje televize">
          {naTv}
        </span>
        <button type="button" className="ov-tl maly" onClick={odkazTvKlik}>
          Odkaz na TV
        </button>
        <button type="button" className="ov-tl maly" aria-label="Další možnosti" onClick={() => setMenu(true)}>
          ⋯
        </button>
      </header>

      <Listek sprava={toasty} zavrit={(tid) => setToasty((t) => t.filter((x) => x.id !== tid))} />

      {siroke ? (
        <main className="ov-obsah siroky">
          <div className="ov-sloupec">
            <TabSceny c={c} />
            <TabMapy c={c} />
          </div>
          <div className="ov-sloupec">
            <TabBoj c={c} />
            <TabEfekty c={c} />
            <TabHudba c={c} />
            <TabText c={c} />
          </div>
        </main>
      ) : (
        <>
          <main className="ov-obsah">
            {tab === 'sceny' && <TabSceny c={c} />}
            {tab === 'mapy' && <TabMapy c={c} />}
            {tab === 'boj' && <TabBoj c={c} />}
            {tab === 'efekty' && <TabEfekty c={c} />}
            {tab === 'hudba' && <TabHudba c={c} />}
            {tab === 'text' && <TabText c={c} />}
          </main>
          <nav className="ov-nav" aria-label="Sekce">
            {TABY.map((t) => (
              <button
                key={t.klic}
                type="button"
                className={tab === t.klic ? 'aktivni' : ''}
                onClick={() => {
                  setTab(t.klic);
                  if (t.klic !== 'text') setPredvolba(null);
                }}
              >
                <span className="ov-nav-ikona">{t.ikona}</span>
                {t.popisek}
              </button>
            ))}
          </nav>
        </>
      )}

      <KostkyPlovouci c={c} />

      {menu && (
        <Sheet nadpis="Menu" onZavrit={() => setMenu(false)}>
          <div className="ov-menu-seznam">
            <button type="button" className="ov-tl" onClick={() => { setMenu(false); setDenik(true); }}>
              📖 Deník sezení
            </button>
            <button type="button" className="ov-tl" onClick={c.otevritHrace}>
              👥 Hráči
            </button>
            <button type="button" className="ov-tl" onClick={() => { setMenu(false); setNpc(true); }}>
              🎭 Postavy (NPC)
            </button>
            <button type="button" className="ov-tl" onClick={() => { setMenu(false); setZahady(true); }}>
              🧩 Pasti a hádanky
            </button>
            <button type="button" className="ov-tl" onClick={() => { setMenu(false); setLosovani(true); }}>
              🎰 Losování
            </button>
            <button type="button" className="ov-tl" onClick={() => { setMenu(false); setZapisnik(true); }}>
              📓 Zápisník družiny
            </button>
            <button type="button" className="ov-tl" onClick={() => { setMenu(false); setStatistiky(true); }}>
              📊 Statistiky
            </button>
            <a className="ov-tl" href={`/bestiar/${id}`}>
              🐲 Bestiář
            </a>
            <a className="ov-tl" href={`/knihovna/${id}`}>
              📚 Knihovna
            </a>
            <a className="ov-tl" href="/">
              ← Všechna dobrodružství
            </a>
          </div>
        </Sheet>
      )}
      {denik && <Denik c={c} onZavrit={() => setDenik(false)} />}
      {hraci && <Hraci c={c} onZavrit={() => setHraci(false)} />}
      {npc && <NpcSheet c={c} onZavrit={() => setNpc(false)} />}
      {zahady && <ZahadySheet c={c} onZavrit={() => setZahady(false)} />}
      {losovani && <LosovaniSheet c={c} onZavrit={() => setLosovani(false)} />}
      {zapisnik && <Zapisnik c={c} onZavrit={() => setZapisnik(false)} />}
      {statistiky && <Statistiky c={c} onZavrit={() => setStatistiky(false)} />}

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
