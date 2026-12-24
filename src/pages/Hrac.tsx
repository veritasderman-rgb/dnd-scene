import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import '../hrac/hrac.css';
import { ChybaApi, api, spustitPolling } from '../api';
import { sloucitStav } from '../types';
import type { Mapa, Stul } from '../types';
import { normalizovatMapu } from '../mapa/tokeny';
import type { HodHrace, Ja } from '../hrac/pomocne';
import { jeMojePolozka, mojeTokeny, nacistLokalne, stavIniciativy, ulozitLokalne, zpravaChyby } from '../hrac/pomocne';
import { spocitatPohyb, zbyvaText } from '../hrac/pohyb';
import MapaHrace from '../hrac/MapaHrace';
import KostkyHrace from '../hrac/KostkyHrace';
import BojHrace from '../hrac/BojHrace';
import PostavaSheet from '../hrac/PostavaSheet';
import KouzlaHrace from '../hrac/KouzlaHrace';
import ZapisnikHrace from '../hrac/ZapisnikHrace';
import { useZpravy, ZpravaKarta } from '../hrac/ZpravyHrace';
import { PravidlaSheet, StavInfo } from '../hrac/Pravidla';
import type { Vizitka } from '../hrac/VizitkaEditor';
import HandoutHrace from '../hrac/HandoutHrace';
import HpHrace from '../hrac/HpHrace';
import type { RezimHp } from '../hrac/HpHrace';

type Zalozka = 'mapa' | 'kostky' | 'boj' | 'kouzla' | 'denik';
const ZALOZKY: Zalozka[] = ['mapa', 'kostky', 'boj', 'kouzla', 'denik'];

type Nacitani = { stav: 'nacitam' } | { stav: 'neplatny' } | { stav: 'chyba'; zprava: string } | { stav: 'ok'; ja: Ja };

/** Přepíše adresu na dobrodružství, kde hráč skutečně je (družina kampaně se mezi dobrodružstvími přesouvá). */
function opravitAdresu(stulId: string) {
  if (location.pathname !== `/hrac/${stulId}`) history.replaceState(history.state, '', `/hrac/${stulId}${location.search}${location.hash}`);
}

/**
 * Hráčský telefon (osobní odkaz hráče): /hrac/:id?k=KLIC
 * Hráče určuje jen klíč `k` – id z adresy je jen nápověda. Všechno (polling, mapa, kostky) jede přes `stulId`, který vrátí server;
 * když se družina kampaně přesune do jiného dobrodružství, starý odkaz dál funguje a adresa se tiše opraví.
 */
export default function Hrac({ id: idZAdresy }: { id: string }) {
  const klic = useMemo(() => new URLSearchParams(location.search).get('k')?.trim() || '', []);
  const [nacitani, setNacitani] = useState<Nacitani>(klic ? { stav: 'nacitam' } : { stav: 'neplatny' });
  const [pokus, setPokus] = useState(0);
  const stulRef = useRef<string>(idZAdresy);

  useEffect(() => {
    if (!klic) return;
    let zruseno = false;
    setNacitani({ stav: 'nacitam' });
    api
      .hracPodleKlice(klic)
      .then((ja) => {
        if (zruseno) return;
        stulRef.current = String(ja.stulId);
        opravitAdresu(String(ja.stulId));
        setNacitani({ stav: 'ok', ja: { ...ja, stulId: String(ja.stulId) } });
      })
      .catch((e) => {
        if (zruseno) return;
        if (e instanceof ChybaApi && (e.status === 404 || e.status === 403)) setNacitani({ stav: 'neplatny' });
        else setNacitani({ stav: 'chyba', zprava: zpravaChyby(e) });
      });
    return () => {
      zruseno = true;
    };
  }, [klic, pokus]);

  /** Ověří, jestli se hráč (s družinou) nepřesunul jinam – při podezření z pollingu a jednou za 30 s. */
  const overitPresun = useCallback(() => {
    if (!klic) return;
    api
      .hracPodleKlice(klic)
      .then((ja) => {
        const novy = String(ja.stulId);
        if (novy === stulRef.current) return;
        stulRef.current = novy;
        opravitAdresu(novy);
        setNacitani({ stav: 'ok', ja: { ...ja, stulId: novy } });
      })
      .catch((e) => {
        if (e instanceof ChybaApi && (e.status === 404 || e.status === 403)) setNacitani({ stav: 'neplatny' });
      });
  }, [klic]);
  const jeOk = nacitani.stav === 'ok';
  useEffect(() => {
    if (!jeOk) return;
    const t = setInterval(overitPresun, 30_000);
    return () => clearInterval(t);
  }, [jeOk, overitPresun]);

  if (nacitani.stav === 'neplatny') {
    return (
      <Obrazovka>
        <div className="hr-sigil" aria-hidden>
          ✦
        </div>
        <h1>Odkaz není platný</h1>
        <p>Odkaz není platný – požádej Pána jeskyně o nový.</p>
      </Obrazovka>
    );
  }
  if (nacitani.stav === 'chyba') {
    return (
      <Obrazovka>
        <h1>Nepodařilo se připojit</h1>
        <p>{nacitani.zprava}</p>
        <button type="button" className="hr-tlacitko zlate" onClick={() => setPokus((p) => p + 1)}>
          Zkusit znovu
        </button>
      </Obrazovka>
    );
  }
  if (nacitani.stav === 'nacitam') {
    return (
      <Obrazovka>
        <div className="hr-nacitani" aria-hidden />
        <p>Připojuji ke stolu…</p>
      </Obrazovka>
    );
  }
  const stulId = String(nacitani.ja.stulId ?? idZAdresy);
  return <PohledHrace key={stulId} id={stulId} klic={klic} ja={nacitani.ja} onMoznaPresun={overitPresun} />;
}

function Obrazovka({ children }: { children: React.ReactNode }) {
  return (
    <div className="hr hr-obrazovka">
      <div className="hr-obrazovka-obsah">{children}</div>
    </div>
  );
}

function PohledHrace({ id, klic, ja, onMoznaPresun }: { id: string; klic: string; ja: Ja; onMoznaPresun: () => void }) {
  const [stul, setStul] = useState<Stul | null>(null);
  const [spojeno, setSpojeno] = useState(true);
  const [neexistuje, setNeexistuje] = useState(false);
  const [zalozka, setZalozkaStav] = useState<Zalozka>(() => {
    const z = nacistLokalne<string>(`dnd-hrac-zalozka-${klic}`, 'mapa');
    return (ZALOZKY as string[]).includes(z) ? (z as Zalozka) : 'mapa';
  });
  const [toast, setToast] = useState<{ id: number; text: string } | null>(null);
  const [historie, setHistorie] = useState<HodHrace[]>(() => nacistLokalne<HodHrace[]>(`dnd-hrac-hody-${klic}`, []).slice(0, 15));
  const [zavrenyHandout, setZavrenyHandout] = useState<number | null>(null);
  const [zalozniMapa, setZalozniMapa] = useState<Mapa | null>(null);
  const [postavaOtevrena, setPostavaOtevrena] = useState(false);
  const [pravidlaOtevrena, setPravidlaOtevrena] = useState(false);
  const [stavInfo, setStavInfo] = useState<string | null>(null);
  const [vizitka, setVizitka] = useState<Vizitka>({ portret: ja.portret ?? null, citat: ja.citat ?? '', popis: ja.popis ?? '' });
  const [kouzla, setKouzla] = useState<string[]>(() => (Array.isArray(ja.kouzla) ? ja.kouzla : []));
  const [hpSheet, setHpSheet] = useState<{ tokenId: string; rezim: RezimHp } | null>(null);
  /** moje rychlost po uložení v profilu (než ji doběhne polling); undefined = ještě neměněno */
  const [rychlostMistni, setRychlostMistni] = useState<number | null | undefined>(undefined);
  const pollRef = useRef<ReturnType<typeof spustitPolling> | null>(null);

  const setZalozka = (z: Zalozka) => {
    setZalozkaStav(z);
    ulozitLokalne(`dnd-hrac-zalozka-${klic}`, z);
  };

  const { zpravy, neprectene, obnovit: obnovitZpravy } = useZpravy(klic);

  const ukazToast = useCallback((text: string) => setToast({ id: Date.now(), text }), []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4200);
    return () => clearTimeout(t);
  }, [toast]);

  /* ------------------------------------------------------------ polling */
  const presunRef = useRef(onMoznaPresun);
  presunRef.current = onMoznaPresun;
  useEffect(() => {
    let ztrata: ReturnType<typeof setTimeout> | undefined;
    const poll = spustitPolling(id, {
      interval: 1500,
      onZmena: (s) => {
        setNeexistuje(false);
        setStul(s);
        // hráč z dobrodružství zmizel → nejspíš se družina kampaně přesunula jinam
        if (Array.isArray(s.hraci) && !s.hraci.some((h) => Number(h.id) === Number(ja.id))) presunRef.current();
      },
      onChyba: (e) => {
        if (e instanceof ChybaApi && e.status === 404) {
          setNeexistuje(true);
          presunRef.current();
        }
      },
      onSpojeni: (ok) => {
        if (ok) {
          clearTimeout(ztrata);
          ztrata = undefined;
          setSpojeno(true);
        } else if (!ztrata) ztrata = setTimeout(() => setSpojeno(false), 3500);
      },
    });
    pollRef.current = poll;
    return () => {
      poll.zastavit();
      pollRef.current = null;
      clearTimeout(ztrata);
    };
  }, [id, ja.id]);

  const stav = useMemo(() => sloucitStav(stul?.stav), [stul?.stav]);

  useEffect(() => {
    const prev = document.title;
    document.title = `${ja.postava || ja.jmeno}${stul?.nazev ? ` – ${stul.nazev}` : ''}`;
    return () => {
      document.title = prev;
    };
  }, [ja.postava, ja.jmeno, stul?.nazev]);

  // mapa pro kartu Postava a detekci tahu, i když TV zrovna ukazuje scénu
  const aktivniMapa = stav.rezim === 'mapa' && stul?.aktivniMapa ? stul.aktivniMapa : null;
  const verze = stul?.verze;
  useEffect(() => {
    if (aktivniMapa || stav.mapa == null || !stav.hraci.zapnuto) {
      setZalozniMapa(null);
      return;
    }
    let zruseno = false;
    api
      .mapa(stav.mapa, id)
      .then((m) => {
        if (!zruseno) setZalozniMapa(m);
      })
      .catch((err) => {
          console.warn('Mapu pro hráče se nepodařilo načíst', err);
        if (!zruseno) setZalozniMapa(null);
      });
    return () => {
      zruseno = true;
    };
  }, [aktivniMapa, stav.mapa, stav.hraci.zapnuto, verze]);

  const mapaProPostavu = useMemo(() => {
    const m = aktivniMapa ?? zalozniMapa;
    return m ? normalizovatMapu(m) : null;
  }, [aktivniMapa, zalozniMapa]);
  const moje = useMemo(() => mojeTokeny(mapaProPostavu, ja), [mapaProPostavu, ja]);
  const mojeIds = useMemo(() => new Set(moje.map((t) => t.id)), [moje]);

  /* ------------------------------------------------------------ jsem na tahu? */
  const { aktualni } = stavIniciativy(stav.iniciativa);
  const naTahuJa = Boolean(stav.iniciativa.zapnuta && aktualni && !aktualni.skryta && jeMojePolozka(aktualni, ja, mojeIds));
  const klicTahu = naTahuJa ? `${stav.iniciativa.kolo}:${stav.iniciativa.naTahu}:${aktualni?.id}` : '';
  const predchoziTah = useRef<string | null>(null);
  useEffect(() => {
    if (predchoziTah.current === null) {
      predchoziTah.current = klicTahu;
      return;
    }
    if (klicTahu && klicTahu !== predchoziTah.current) {
      try {
        navigator.vibrate?.([180, 90, 180]);
      } catch {
        /* vibrace je jen doplněk a prohlížeč ji může odmítnout */
      }
    }
    predchoziTah.current = klicTahu;
  }, [klicTahu]);

  /* ------------------------------------------------------------ pohyb v boji */
  const rychlostHrace = rychlostMistni !== undefined ? rychlostMistni : stul?.hraci?.find((h) => Number(h.id) === Number(ja.id))?.bonusy?.rychlost ?? ja.bonusy?.rychlost ?? null;
  const pohyb = useMemo(
    () => spocitatPohyb(stav, mapaProPostavu, ja, mojeTokeny(aktivniMapa ?? zalozniMapa, ja), rychlostHrace),
    [stav, mapaProPostavu, ja, aktivniMapa, zalozniMapa, rychlostHrace],
  );
  const stopyMapy = mapaProPostavu?.mrizka.stopy || 5;
  const pohybText = pohyb.naTahu && pohyb.hlidat !== 'vypnuto' ? (pohyb.zbyva < 0 ? `Překročeno o ${-pohyb.zbyva} polí` : `Zbývá ${zbyvaText(pohyb.zbyva, stopyMapy)}`) : null;

  /* ------------------------------------------------------------ handout */
  const handout = stav.handout.id != null ? stul?.handouty?.find((h) => h.id === stav.handout.id) ?? null : null;
  useEffect(() => {
    if (!stav.handout.viditelny) setZavrenyHandout(null);
  }, [stav.handout.viditelny]);
  const ukazHandout = stav.hraci.zapnuto && stav.handout.viditelny && handout && zavrenyHandout !== handout.id;

  /* ------------------------------------------------------------ akce */
  const presun = useCallback(
    async (tokenId: string, x: number, y: number, trasa?: [number, number][]) => {
      const mapaId = stul?.aktivniMapa?.id;
      if (!mapaId) throw new Error('Mapa už není aktivní');
      const r2 = (n: number) => Math.round(n * 100) / 100;
      await api.pohybHrace(mapaId, tokenId, r2(x), r2(y), klic, trasa?.map(([a, b]) => [r2(a), r2(b)] as [number, number]));
      pollRef.current?.obnovit();
    },
    [stul?.aktivniMapa?.id, klic],
  );

  const smiHp = Boolean(stav.hraci.zapnuto && stav.hraci.vlastniHp && mapaProPostavu);
  const hpToken = hpSheet ? moje.find((t) => t.id === hpSheet.tokenId && !t.mrtvy) ?? null : null;
  const upravitHp = async (zmena: number) => {
    if (!hpToken || !mapaProPostavu) return;
    const r = await api.hpHrace(mapaProPostavu.id, hpToken.id, zmena, klic);
    setHpSheet(null);
    ukazToast(`Životy: ${r.hp}${hpToken.hpMax != null ? ` / ${hpToken.hpMax}` : ''}`);
    pollRef.current?.obnovit();
  };
  const zapsatIniciativu = async (hodnota: number) => {
    await api.hracIniciativa(klic, hodnota);
    ukazToast(`Iniciativa zapsána: ${hodnota}`);
    pollRef.current?.obnovit();
  };
  const ulozitKouzla = async (klice: string[]) => {
    await api.hracProfil(klic, { kouzla: klice });
    setKouzla(klice);
  };
  const prvniZivy = moje.find((t) => !t.mrtvy) ?? null;

  const pridatHod = (h: HodHrace) => {
    setHistorie((p) => {
      const n = [h, ...p].slice(0, 15);
      ulozitLokalne(`dnd-hrac-hody-${klic}`, n);
      return n;
    });
  };
  const upravitHod = (hid: number, zmena: Partial<HodHrace>) => {
    setHistorie((p) => {
      const n = p.map((h) => (h.id === hid ? { ...h, ...zmena } : h));
      ulozitLokalne(`dnd-hrac-hody-${klic}`, n);
      return n;
    });
    if (zmena.chyba) ukazToast(`Hod se nepodařilo poslat: ${zmena.chyba}`);
  };

  /* ------------------------------------------------------------ vykreslení */
  if (neexistuje && !stul) {
    return (
      <Obrazovka>
        <h1>Dobrodružství neexistuje</h1>
        <p>Odkaz není platný – požádej Pána jeskyně o nový.</p>
      </Obrazovka>
    );
  }
  if (!stul) {
    return (
      <Obrazovka>
        <div className="hr-nacitani" aria-hidden />
        <p>Načítám dobrodružství…</p>
      </Obrazovka>
    );
  }

  const hlavicka = (
    <header className="hr-hlavicka">
      <div className="hr-hlavicka-text">
        <div className="hr-dobrodruzstvi">{stul.nazev}</div>
        <div className="hr-ja" style={{ color: ja.barva }}>
          {ja.postava || ja.jmeno}
        </div>
      </div>
      <button type="button" className="hr-kulate hr-hlavicka-tl" aria-label="Pravidla a nápověda" title="Pravidla" onClick={() => setPravidlaOtevrena(true)}>
        ?
      </button>
      <button type="button" className="hr-kulate hr-hlavicka-tl postava" aria-label="Moje postava" title="Moje postava" onClick={() => setPostavaOtevrena(true)} style={{ borderColor: ja.barva }}>
        {vizitka.portret || ja.zeton ? <img src={vizitka.portret || ja.zeton || ""} alt="" draggable={false} /> : <span style={{ color: ja.barva }}>{(ja.postava || ja.jmeno).slice(0, 1).toUpperCase()}</span>}
        {neprectene.length > 0 && <i className="hr-hlavicka-znacka" />}
      </button>
      <span className={`hr-spojeni ${spojeno ? 'ok' : 'ne'}`} title={spojeno ? 'Připojeno' : 'Spojení ztraceno'} aria-label={spojeno ? 'Připojeno' : 'Spojení ztraceno'} />
    </header>
  );

  const listy = (
    <>
      {postavaOtevrena && (
        <PostavaSheet
          klic={klic}
          ja={ja}
          vizitka={vizitka}
          tokeny={moje}
          maMapu={Boolean(mapaProPostavu)}
          smiHp={smiHp}
          zpravy={zpravy}
          onHp={(tokenId, rezim) => {
            setPostavaOtevrena(false);
            setHpSheet({ tokenId, rezim });
          }}
          onStav={setStavInfo}
          onVizitka={setVizitka}
          rychlost={rychlostHrace ?? undefined}
          onRychlost={setRychlostMistni}
          onPravidla={() => setPravidlaOtevrena(true)}
          onToast={ukazToast}
          onZavrit={() => setPostavaOtevrena(false)}
        />
      )}
      {pravidlaOtevrena && <PravidlaSheet onZavrit={() => setPravidlaOtevrena(false)} />}
      {stavInfo && <StavInfo klic={stavInfo} onZavrit={() => setStavInfo(null)} />}

      {neprectene.length > 0 && <ZpravaKarta zpravy={neprectene} klic={klic} onPrecteno={obnovitZpravy} />}
    </>
  );

  if (!stav.hraci.zapnuto) {
    return (
      <div className="hr hr-cekani">
        {hlavicka}
        <div className="hr-obrazovka-obsah">
          <div className="hr-sigil pulz" aria-hidden>
            ✦
          </div>
          <h1>{stul.nazev}</h1>
          <p>Pán jeskyně zatím nezapnul hráčské telefony.</p>
          <p className="hr-drobne">Nech stránku otevřenou – jakmile ho zapne, objeví se tu mapa, kostky a tvoje postava.</p>
        </div>
        {!spojeno && <div className="hr-pruh-spojeni">Spojení ztraceno, zkouším znovu…</div>}
        {listy}
      </div>
    );
  }

  const scena = stav.scena != null ? stul.sceny.find((s) => s.id === stav.scena) ?? null : null;

  return (
    <div className="hr">
      {hlavicka}
      {naTahuJa && zalozka !== 'boj' && (
        <button type="button" className="hr-banner-tah" onClick={() => setZalozka('boj')}>
          ◆ Jsi na tahu! ◆
          {pohybText && <small>{pohybText}</small>}
        </button>
      )}
      {!spojeno && <div className="hr-pruh-spojeni">Spojení ztraceno, zkouším znovu…</div>}

      <main className={`hr-hlavni z-${zalozka}`}>
        {zalozka === 'mapa' &&
          (aktivniMapa ? (
            <MapaHrace
              mapa={aktivniMapa}
              mojeId={ja.id}
              smiPohyb={stav.hraci.pohybZetonu && !pohyb.zamknuto}
              iniciativa={stav.iniciativa}
              onPresun={presun}
              posledniPohyb={stav.boj.pohyb ?? null}
              pohyb={pohyb}
              zamknuto={pohyb.zamknuto ? `Počkej na svůj tah – na tahu je ${pohyb.kdoNaTahu ?? '???'}` : null}
              onChyba={(e) => {
                const zprava = zpravaChyby(e);
                if (/^Nad limit pohybu/.test(zprava)) ukazToast(`${zprava.includes('zbývá') ? zprava : `Nad limit pohybu, zbývá ${zbyvaText(pohyb.zbyva, stopyMapy)}`}. Žeton se vrátil.`);
                else if (/nejsi na tahu/i.test(zprava)) ukazToast('Teď nejsi na tahu, žeton se vrátil.');
                else ukazToast(`Žeton se nepodařilo přesunout: ${zprava}`);
              }}
            />
          ) : (
            <div className="hr-scena">
              {scena?.url ? (
                <>
                  <img src={scena.url} alt={scena.nazev} draggable={false} />
                  <div className="hr-scena-popis">
                    {scena.nazev && <div className="hr-scena-nazev">{scena.nazev}</div>}
                    <div className="hr-drobne">Pán jeskyně ukazuje scénu na televizi</div>
                  </div>
                </>
              ) : (
                <div className="hr-prazdne">
                  <div className="hr-sigil" aria-hidden>
                    ✦
                  </div>
                  <p>Pán jeskyně ukazuje scénu na televizi.</p>
                  <p className="hr-drobne">Mapa se tu objeví, až ji pustí.</p>
                </div>
              )}
            </div>
          ))}
        {zalozka === 'kostky' && <KostkyHrace stulId={id} klic={klic} verejne={stav.hraci.kostky} historie={historie} onHod={pridatHod} onUprava={upravitHod} />}
        {zalozka === 'boj' && (
          <BojHrace
            ini={stav.iniciativa}
            odpocty={stav.odpocty}
            tokeny={mapaProPostavu?.tokeny ?? []}
            ja={ja}
            mojeIds={mojeIds}
            naTahuJa={naTahuJa}
            pohybText={pohybText}
            pohybPreslo={pohyb.zbyva < 0}
            moje={moje}
            bonusIniciativy={typeof ja.bonusy?.iniciativa === 'number' ? ja.bonusy.iniciativa : undefined}
            onIniciativa={zapsatIniciativu}
            onStav={setStavInfo}
            onPravidla={() => setPravidlaOtevrena(true)}
          />
        )}
        {zalozka === 'kouzla' && <KouzlaHrace klic={klic} znama={kouzla} onUlozit={ulozitKouzla} onToast={ukazToast} />}
        {zalozka === 'denik' && <ZapisnikHrace klic={klic} ja={ja} stulId={id} onToast={ukazToast} />}
        {zalozka === 'mapa' && aktivniMapa && smiHp && prvniZivy && (
          <button type="button" className="hr-hp-plovouci" onClick={() => setHpSheet({ tokenId: prvniZivy.id, rezim: 'zasah' })}>
            ♥ Moje životy
          </button>
        )}
      </main>

      <nav className="hr-zalozky" aria-label="Sekce">
        <TlacitkoZalozky aktivni={zalozka === 'mapa'} onClick={() => setZalozka('mapa')} nazev="Mapa">
          <path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14" />
        </TlacitkoZalozky>
        <TlacitkoZalozky aktivni={zalozka === 'kostky'} onClick={() => setZalozka('kostky')} nazev="Kostky">
          <path d="M12 2l9 5v10l-9 5-9-5V7zM12 2v6M3 7l5 3M21 7l-5 3M8 10h8l-4 7zM8 10l-5 7M16 10l5 7M12 17v5" />
        </TlacitkoZalozky>
        <TlacitkoZalozky aktivni={zalozka === 'boj'} onClick={() => setZalozka('boj')} nazev="Boj" znacka={naTahuJa}>
          <path d="M14.5 17.5L3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4M19 21l2-2M9.5 17.5L21 6V3h-3L6.5 14.5M11 19l-6-6M8 16l-4 4M5 21l-2-2" />
        </TlacitkoZalozky>
        <TlacitkoZalozky aktivni={zalozka === 'kouzla'} onClick={() => setZalozka('kouzla')} nazev="Kouzla">
          <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8zM5 3l.6 1.4L7 5l-1.4.6L5 7l-.6-1.4L3 5l1.4-.6z" />
        </TlacitkoZalozky>
        <TlacitkoZalozky aktivni={zalozka === 'denik'} onClick={() => setZalozka('denik')} nazev="Deník">
          <path d="M5 4h11a3 3 0 013 3v13H8a3 3 0 01-3-3zM5 17a3 3 0 013-3h11M9 8h6M9 11h4" />
        </TlacitkoZalozky>
      </nav>

      {listy}

      {smiHp && hpToken && hpSheet && <HpHrace key={`${hpToken.id}-${hpSheet.rezim}-open`} token={hpToken} rezim={hpSheet.rezim} onPotvrdit={upravitHp} onZavrit={() => setHpSheet(null)} />}

      {ukazHandout && handout && <HandoutHrace key={handout.id} handout={handout} onZavrit={() => setZavrenyHandout(handout.id)} />}

      {toast && (
        <div className="hr-toast" role="alert" key={toast.id} onClick={() => setToast(null)}>
          {toast.text}
        </div>
      )}
    </div>
  );
}

function TlacitkoZalozky({ aktivni, onClick, nazev, znacka, children }: { aktivni: boolean; onClick: () => void; nazev: string; znacka?: boolean; children: React.ReactNode }) {
  return (
    <button type="button" className={`hr-zalozka ${aktivni ? 'aktivni' : ''}`} onClick={onClick} aria-current={aktivni ? 'page' : undefined}>
      <span className="hr-zalozka-ikona">
        <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          {children}
        </svg>
        {znacka && <span className="hr-zalozka-znacka" />}
      </span>
      <span>{nazev}</span>
    </button>
  );
}
