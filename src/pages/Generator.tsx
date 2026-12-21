import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import '../generator/generator.css';
import { api, ChybaApi, ulozitPin } from '../api';
import type { BestiePrehled, Stul } from '../types';
import { generovatDungeon } from '../generator/dungeon';
import type { ParametryDungeonu } from '../generator/dungeon';
import { vykreslitDungeon } from '../generator/kresba';
import { noveSemeno } from '../generator/prng';
import { STYLY, STYLY_PODLE_ID, VELIKOSTI } from '../generator/styly';
import type { StylId, VelikostDungeonu } from '../generator/styly';
import { ANGLICKY_OBTIZNOSTI, MIXY, NAZVY_OBTIZNOSTI, NAZVY_PROSTREDI, ROZPOCET_XP, naplanovatStretnuti, rodinaStretnuti, sestavitKandidaty } from '../generator/stretnuti';
import type { MixObtiznosti, ParametryStretnuti, ProstrediVolba } from '../generator/stretnuti';
import { odznakZdroje } from '../generator/rodiny';
import { planNebezpeci } from '../generator/nebezpeci';
import { crText } from '../bestiar';
import { stahnoutPng, vytvoritMapu } from '../generator/vytvoreni';
import HorniLista from '../spolecne/HorniLista';
import Tip from '../spolecne/Tip';
import Nahled from '../generator/Nahled';
import type { VrstvyNahledu } from '../generator/Nahled';
import { chcePrihlaseni } from '../api';
import { PrihlaseniVyzva } from '../spolecne/Prihlaseni';

type Faze = 'nacitani' | 'ok' | 'pin' | 'nenalezeno' | 'chyba';

interface Nastaveni {
  dungeon: ParametryDungeonu;
  stretnuti: ParametryStretnuti;
  hoditZivoty: boolean;
  hraciKeVstupu: boolean;
  /** skryté značky nebezpečí prostředí (Podtemno, Ledová jeskyně) */
  nebezpeci: boolean;
}

const KLIC_NASTAVENI = 'dnd-generator-nastaveni';

function vychoziNastaveni(): Nastaveni {
  return {
    dungeon: { styl: 'krypta', velikost: 'stredni', bunka: 70, seed: noveSemeno(), hustota: 0.35, sirkaChodby: 0, dvere: 0.6, tajneDvere: 1, pasti: 3, poklady: 2, rekvizity: true },
    stretnuti: { prostredi: 'styl', zapnuto: true, pocetPostav: 4, uroven: 3, zdrojDobrodruzstvi: true, zdrojSrd: true, mix: 'vyvazeny', obsazenost: 0.6 },
    hoditZivoty: false,
    hraciKeVstupu: true,
    nebezpeci: true,
  };
}

function nacistNastaveni(): Nastaveni {
  const z = vychoziNastaveni();
  try {
    const s = JSON.parse(localStorage.getItem(KLIC_NASTAVENI) || 'null') as Partial<Nastaveni> | null;
    if (!s) return z;
    const dungeon = { ...z.dungeon, ...(s.dungeon ?? {}) };
    if (!STYLY_PODLE_ID[dungeon.styl]) dungeon.styl = 'krypta';
    if (!VELIKOSTI[dungeon.velikost]) dungeon.velikost = 'stredni';
    dungeon.bunka = Math.max(50, Math.min(maxBunka(dungeon.velikost), Number(dungeon.bunka) || 70));
    return { ...z, ...s, dungeon, stretnuti: { ...z.stretnuti, ...(s.stretnuti ?? {}) } };
  } catch { // poškozené uložené nastavení nahradí výchozí
    return z;
  }
}

/** Největší políčko, aby delší strana obrázku nepřesáhla ~3600 px. */
function maxBunka(velikost: VelikostDungeonu) {
  const v = VELIKOSTI[velikost];
  return Math.floor(3600 / Math.max(v.sirka, v.vyska));
}

const NAZVY_SIRKY = ['Podle stylu', '1', '2', '3'];

export default function Generator({ id }: { id: string }) {
  const [stul, setStul] = useState<Stul | null>(null);
  const [faze, setFaze] = useState<Faze>('nacitani');
  const [pokus, setPokus] = useState(0);
  const [bestiar, setBestiar] = useState<BestiePrehled[]>([]);
  const [nast, setNast] = useState<Nastaveni>(nacistNastaveni);
  /* parametry pro generování se zpožděním (posuvníky nepřegenerují mapu při každém pixelu) */
  const [parGen, setParGen] = useState<ParametryDungeonu>(nast.dungeon);
  const [vrstvy, setVrstvy] = useState<VrstvyNahledu>({ cisla: true, nepratele: true, mrizka: true, zdi: false });
  const [nazev, setNazev] = useState('');
  const [nazevUpraven, setNazevUpraven] = useState(false);
  const [prace, setPrace] = useState<string | null>(null);
  const [hotovo, setHotovo] = useState<{ mapaId: number; text: string } | null>(null);
  const [chyba, setChyba] = useState('');
  const [toast, setToast] = useState('');

  /* ------------------------------------------------------------------ načtení */
  useEffect(() => {
    let zruseno = false;
    setFaze('nacitani');
    api
      .stul(id)
      .then((s) => {
        if (zruseno) return;
        setStul(s);
        setFaze('ok');
      })
      .catch((e) => {
        if (zruseno) return;
        if (e instanceof ChybaApi && e.status === 401) setFaze('pin');
        else if (e instanceof ChybaApi && e.status === 404) setFaze('nenalezeno');
        else setFaze('chyba');
      });
    api
      .bestiar()
      .then((b) => !zruseno && setBestiar(b))
      .catch((err) => console.warn('Bestiář pro generátor se nepodařilo načíst', err));
    return () => {
      zruseno = true;
    };
  }, [id, pokus]);

  useEffect(() => {
    document.title = stul?.nazev ? `Generátor dungeonu – ${stul.nazev}` : 'Generátor dungeonu – DnD scéna';
  }, [stul?.nazev]);

  useEffect(() => {
    try {
      localStorage.setItem(KLIC_NASTAVENI, JSON.stringify(nast));
    } catch {
      /* soukromý režim */
    }
    const t = window.setTimeout(() => setParGen(nast.dungeon), 180);
    return () => window.clearTimeout(t);
  }, [nast]);

  /* ------------------------------------------------------------------ generování */
  /* jedno sdílené plátno – Safari na iPadu má přísný limit paměti pro plátna */
  const platnoRef = useRef<HTMLCanvasElement | null>(null);
  const vysledek = useMemo(() => {
    const t0 = performance.now();
    const dungeon = generovatDungeon(parGen);
    const t1 = performance.now();
    if (!platnoRef.current) platnoRef.current = document.createElement('canvas');
    const obrazek = vykreslitDungeon(dungeon, platnoRef.current);
    const t2 = performance.now();
    return { dungeon, obrazek, casRozlozeni: t1 - t0, casKresby: t2 - t1 };
  }, [parGen]);
  const { dungeon, obrazek } = vysledek;
  const styl = STYLY_PODLE_ID[dungeon.par.styl];

  const kandidati = useMemo(() => sestavitKandidaty(styl, nast.stretnuti, bestiar, stul?.nepratele ?? []), [styl, nast.stretnuti, bestiar, stul?.nepratele]);
  const stretnuti = useMemo(() => naplanovatStretnuti(dungeon, nast.stretnuti, kandidati), [dungeon, nast.stretnuti, kandidati]);

  const nebezpeci = useMemo(() => (nast.nebezpeci ? planNebezpeci(dungeon, stretnuti) : []), [dungeon, stretnuti, nast.nebezpeci]);

  useEffect(() => {
    if (!nazevUpraven) setNazev(`${styl.nazev} – dungeon ${dungeon.par.seed}`);
  }, [styl.nazev, dungeon.par.seed, nazevUpraven]);

  useEffect(() => setHotovo(null), [dungeon]);

  const zmenit = useCallback((z: Partial<ParametryDungeonu>) => setNast((n) => ({ ...n, dungeon: { ...n.dungeon, ...z } })), []);
  const zmenitS = useCallback((z: Partial<ParametryStretnuti>) => setNast((n) => ({ ...n, stretnuti: { ...n.stretnuti, ...z } })), []);
  const znovu = () => zmenit({ seed: noveSemeno() });

  const hlaska = (t: string) => {
    setToast(t);
    window.setTimeout(() => setToast((x) => (x === t ? '' : x)), 3500);
  };

  /* ------------------------------------------------------------------ akce */
  const vytvorit = async () => {
    if (!stul || prace) return;
    setChyba('');
    setHotovo(null);
    setPrace('Začínám…');
    try {
      const r = await vytvoritMapu({
        stulId: id,
        stul,
        dungeon,
        obrazek,
        stretnuti,
        nebezpeci,
        nazev: nazev.trim() || `${styl.nazev} – dungeon`,
        hoditZivoty: nast.hoditZivoty,
        hraciKeVstupu: nast.hraciKeVstupu,
        onPrubeh: setPrace,
      });
      const text = `Mapa je v dobrodružství: ${r.sten} zdí a dveří, ${r.zetonu} žetonů${r.novychNepratel ? `, ${r.novychNepratel} nových nepřátel ze SRD` : ''}.`;
      setHotovo({ mapaId: r.mapaId, text });
      api.stul(id).then(setStul).catch((err) => console.warn('Dobrodružství se po vytvoření mapy nepodařilo obnovit', err));
    } catch (e) {
      if (e instanceof ChybaApi && e.status === 401) setFaze('pin');
      setChyba(`Mapu se nepodařilo vytvořit${e instanceof Error ? `: ${e.message}` : ''}`);
    } finally {
      setPrace(null);
    }
  };

  const ukazatNaTv = async () => {
    if (!hotovo) return;
    try {
      await api.zmenitStav(id, { rezim: 'mapa', mapa: hotovo.mapaId });
      hlaska('Televize teď ukazuje novou mapu.');
    } catch (e) {
      setChyba(`Nepodařilo se přepnout televizi${e instanceof Error ? `: ${e.message}` : ''}`);
    }
  };

  const stahnout = async () => {
    try {
      await stahnoutPng(obrazek, `dungeon-${dungeon.par.styl}-${dungeon.par.seed}.png`);
    } catch (e) {
      setChyba(`Obrázek se nepodařilo stáhnout${e instanceof Error ? `: ${e.message}` : ''}`);
    }
  };

  /* ------------------------------------------------------------------ obrazovky stavu */
  if (faze === 'pin') return chcePrihlaseni() ? <PrihlaseniVyzva onOk={() => setPokus((p) => p + 1)} /> : <PinObrazovka onHotovo={() => setPokus((p) => p + 1)} />;
  if (faze !== 'ok' || !stul) {
    return (
      <div className="gd-stred">
        {faze === 'nacitani' ? (
          <div className="gd-spinner" />
        ) : (
          <div className="gd-karta">
            <h1>{faze === 'nenalezeno' ? 'Dobrodružství nenalezeno' : 'Nepodařilo se načíst'}</h1>
            <p>{faze === 'nenalezeno' ? 'Odkaz je neplatný, nebo bylo dobrodružství smazáno.' : 'Zkontroluj připojení a zkus to znovu.'}</p>
            <div className="gd-radek">
              {faze === 'chyba' && (
                <button type="button" className="gd-tl zlate" onClick={() => setPokus((p) => p + 1)}>
                  Zkusit znovu
                </button>
              )}
              <a className="gd-tl" href="/">
                Na úvod
              </a>
            </div>
          </div>
        )}
      </div>
    );
  }

  const d = nast.dungeon;
  const s = nast.stretnuti;
  const maxB = maxBunka(d.velikost);
  const vel = VELIKOSTI[dungeon.par.velikost];
  const pocetDveri = dungeon.otvory.filter((o) => o.typ === 'dvere').length;
  const tajne = dungeon.otvory.filter((o) => o.typ === 'tajne');
  const celkemXp = stretnuti.reduce((a, x) => a + x.xp, 0);
  const rozpocty = ROZPOCET_XP[Math.max(1, Math.min(20, s.uroven))];
  const nepratelDobr = stul.nepratele.filter((n) => n.kategorie === 'nepritel').length;
  const generuji = parGen !== nast.dungeon;

  return (
    <div className="gd">
      <HorniLista
        id={id}
        nazev={stul.nazev}
        aktivni="generator"
        vpravo={
          <span className="gd-vpravo">
            <button type="button" className="gd-tl" onClick={znovu} title="Vygenerovat nový dungeon s novým semínkem" aria-label="Nový náhodný dungeon">
              ↻ Nový dungeon
            </button>
            <Tip nadpis="Generátor dungeonu">
              Vyber styl a rozměr, doladíš chodby a výbavu a vpravo vidíš hotový náhled. Stejné semínko dá vždy stejný dungeon. Tlačítkem „Vytvořit mapu v dobrodružství“ se mapa uloží i se zdmi, dveřmi a žetony.
            </Tip>
          </span>
        }
      />

      <div className="gd-telo">
        {/* ------------------------------------------------------------ parametry */}
        <aside className="gd-panel gd-levy">
          <section className="gd-sekce">
            <h2>Styl</h2>
            <div className="gd-styly">
              {STYLY.map((st) => (
                <button key={st.id} type="button" className={`gd-styl${d.styl === st.id ? ' aktivni' : ''}`} onClick={() => zmenit({ styl: st.id as StylId })} title={st.popis}>
                  <span className="gd-vzorek" style={{ background: `linear-gradient(135deg, ${st.paleta.podlaha[2]} 0 45%, ${st.paleta.okoliSvetle} 45% 60%, ${st.paleta.okoli} 60%)` }}>
                    <i style={{ background: st.paleta.akcent }} />
                  </span>
                  <span>{st.nazev}</span>
                </button>
              ))}
            </div>
            <p className="gd-pozn">{STYLY_PODLE_ID[d.styl].popis}</p>
          </section>

          <section className="gd-sekce">
            <h2>Rozměr</h2>
            <div className="gd-segment">
              {(Object.keys(VELIKOSTI) as VelikostDungeonu[]).map((k) => (
                <button key={k} type="button" className={d.velikost === k ? 'aktivni' : ''} onClick={() => zmenit({ velikost: k, bunka: Math.min(d.bunka, maxBunka(k)) })}>
                  {VELIKOSTI[k].nazev}
                  <small>
                    {VELIKOSTI[k].sirka}×{VELIKOSTI[k].vyska} · ≈{VELIKOSTI[k].mistnosti}
                  </small>
                </button>
              ))}
            </div>
            <label className="gd-pole">
              <span>
                Políčko <b>{Math.min(d.bunka, maxB)} px</b>
              </span>
              <input type="range" min={50} max={maxB} step={5} value={Math.min(d.bunka, maxB)} onChange={(e) => zmenit({ bunka: Number(e.target.value) })} />
            </label>
            <div className="gd-semeno">
              <label className="gd-pole">
                <span>Semínko</span>
                <input type="number" min={1} value={d.seed} onChange={(e) => zmenit({ seed: Math.max(1, Math.floor(Number(e.target.value) || 1)) })} />
              </label>
              <button type="button" className="gd-tl zlate" onClick={znovu} title="Nové náhodné semínko">
                ↻ Znovu
              </button>
            </div>
          </section>

          <section className="gd-sekce">
            <h2>Chodby a výbava</h2>
            <Posuvnik nazev="Smyčky chodeb" hodnota={d.hustota} onZmena={(v) => zmenit({ hustota: v })} text={d.hustota < 0.15 ? 'jen kostra' : d.hustota < 0.5 ? 'pár smyček' : 'bludiště'} tip="Kolik dalších propojek přibude navíc k základní kostře chodeb. Nízká hodnota = lineární dungeon se slepými rameny, vysoká = okruhy a obchozí cesty, kde se družina může ztratit nebo nepřítele obejít." />
            <div className="gd-pole">
              <span>
                Šířka chodeb
                <Tip nadpis="Šířka chodeb">Kolik políček jsou chodby široké. Jedno políčko je úzký tunel (bojuje se v řadě), širší chodby dovolí manévrovat. Jeskyně mají vlastní nepravidelný tvar.</Tip>
              </span>
              <div className="gd-segment male">
                {([0, 1, 2, 3] as const).map((w) => (
                  <button key={w} type="button" className={d.sirkaChodby === w ? 'aktivni' : ''} onClick={() => zmenit({ sirkaChodby: w })} disabled={STYLY_PODLE_ID[d.styl].tvar === 'jeskyne' && w > 0}>
                    {NAZVY_SIRKY[w]}
                  </button>
                ))}
              </div>
            </div>
            <Posuvnik nazev="Dveře v průchodech" hodnota={d.dvere} onZmena={(v) => zmenit({ dvere: v })} text={`${Math.round(d.dvere * 100)} %`} vypnuto={STYLY_PODLE_ID[d.styl].tvar === 'jeskyne'} tip="V kolika průchodech mezi chodbou a místností budou dveře. Dveře blokují výhled při dynamické mlze, takže hráči nevidí do místnosti, dokud je neotevřou." />
            <div className="gd-mrizka2">
              <Pocitadlo nazev="Tajné dveře" hodnota={d.tajneDvere} min={0} max={4} onZmena={(v) => zmenit({ tajneDvere: v })} vypnuto={STYLY_PODLE_ID[d.styl].tvar === 'jeskyne'} tip="Skryté průchody do místností. Na mapě pro hráče vypadají jako zeď, vidíš je jen ty (fialově v náhledu). Hráči je najdou prohledáváním." />
              <Pocitadlo nazev="Pasti" hodnota={d.pasti} min={0} max={10} onZmena={(v) => zmenit({ pasti: v })} />
              <Pocitadlo nazev="Truhly" hodnota={d.poklady} min={0} max={8} onZmena={(v) => zmenit({ poklady: v })} />
              <label className="gd-zaskrt">
                <input type="checkbox" checked={d.rekvizity} onChange={(e) => zmenit({ rekvizity: e.target.checked })} />
                <span>Rekvizity</span>
              </label>
            </div>
          </section>

          <section className="gd-sekce">
            <h2 className="gd-h2-prepinac">
              <span>
                Nepřátelé
                <Tip nadpis="XP rozpočet a obtížnost">
                  Každá obsazená místnost dostane XP rozpočet podle počtu a úrovně postav (tabulka DMG 2024). Obtížnost dungeonu určuje, kolik místností bude lehkých, středních a vysokých. Nepřátelé se vyberou ze zdrojů níže a na mapě budou skrytí.
                </Tip>
              </span>
              <label className="gd-prepinac">
                <input type="checkbox" checked={s.zapnuto} onChange={(e) => zmenitS({ zapnuto: e.target.checked })} />
                <i />
              </label>
            </h2>
            {s.zapnuto && (
              <>
                <div className="gd-mrizka2">
                  <Pocitadlo nazev="Postav" hodnota={s.pocetPostav} min={1} max={8} onZmena={(v) => zmenitS({ pocetPostav: v })} />
                  <Pocitadlo nazev="Úroveň" hodnota={s.uroven} min={1} max={20} onZmena={(v) => zmenitS({ uroven: v })} />
                </div>
                <p className="gd-pozn">
                  Rozpočet na střetnutí (DMG 2024): nízká {(rozpocty[0] * s.pocetPostav).toLocaleString('cs-CZ')} · střední {(rozpocty[1] * s.pocetPostav).toLocaleString('cs-CZ')} · vysoká{' '}
                  {(rozpocty[2] * s.pocetPostav).toLocaleString('cs-CZ')} XP
                </p>
                <div className="gd-pole">
                  <span>Odkud brát nepřátele</span>
                  <label className="gd-zaskrt">
                    <input type="checkbox" checked={s.zdrojDobrodruzstvi} onChange={(e) => zmenitS({ zdrojDobrodruzstvi: e.target.checked })} />
                    <span>
                      Nepřátelé dobrodružství <small>({nepratelDobr})</small>
                    </span>
                  </label>
                  <label className="gd-zaskrt">
                    <input type="checkbox" checked={s.zdrojSrd} onChange={(e) => zmenitS({ zdrojSrd: e.target.checked })} />
                    <span>
                      Bestiář <small>– {(s.prostredi ?? 'styl') === 'styl' ? styl.popisNepratel : `prostředí: ${NAZVY_PROSTREDI[s.prostredi ?? 'styl']}`}</small>
                    </span>
                  </label>
                </div>
                <div className="gd-pole">
                  <span>
                    Prostředí nepřátel
                    <Tip nadpis="Prostředí nepřátel">Podle stylu bere tvory vhodné pro daný styl (Podtemno a Ledová jeskyně z bestiáře podle značky prostředí). Sever a Podtemno vynutí vybrané prostředí bez ohledu na styl, Vše nabídne celý bestiář. Střetnutí se skládají z tematických skupin.</Tip>
                  </span>
                  <div className="gd-segment male">
                    {(Object.keys(NAZVY_PROSTREDI) as ProstrediVolba[]).map((k) => (
                      <button key={k} type="button" className={(s.prostredi ?? 'styl') === k ? 'aktivni' : ''} onClick={() => zmenitS({ prostredi: k })}>
                        {NAZVY_PROSTREDI[k]}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="gd-pole">
                  <span>Obtížnost dungeonu</span>
                  <div className="gd-segment male">
                    {(Object.keys(MIXY) as MixObtiznosti[]).map((k) => (
                      <button key={k} type="button" className={s.mix === k ? 'aktivni' : ''} onClick={() => zmenitS({ mix: k })}>
                        {MIXY[k].nazev}
                      </button>
                    ))}
                  </div>
                </div>
                <Posuvnik nazev="Obsazené místnosti" hodnota={s.obsazenost} min={0.1} onZmena={(v) => zmenitS({ obsazenost: v })} text={`${Math.round(s.obsazenost * 100)} %`} />
                <label className="gd-zaskrt">
                  <input type="checkbox" checked={nast.hoditZivoty} onChange={(e) => setNast((n) => ({ ...n, hoditZivoty: e.target.checked }))} />
                  <span>Hodit životy podle vzorce</span>
                </label>
              </>
            )}
            {styl.nebezpeci && (
              <label className="gd-zaskrt">
                <input type="checkbox" checked={nast.nebezpeci} onChange={(e) => setNast((n) => ({ ...n, nebezpeci: e.target.checked }))} />
                <span>
                  Nebezpečí prostředí <small>({styl.id === 'ledova' ? 'tenký led, rampouchy, průvan' : 'spory, nestabilní strop, propast'} – skryté značky)</small>
                </span>
              </label>
            )}
            <label className="gd-zaskrt">
              <input type="checkbox" checked={nast.hraciKeVstupu} onChange={(e) => setNast((n) => ({ ...n, hraciKeVstupu: e.target.checked }))} disabled={!stul.hraci.length} />
              <span>
                Postavit hráče ke vstupu <small>({stul.hraci.length ? `${stul.hraci.length}, ve tmě s pochodní` : 'žádní hráči'})</small>
              </span>
            </label>
          </section>
        </aside>

        {/* ------------------------------------------------------------ náhled */}
        <main className="gd-stredni">
          <div className="gd-vrstvy">
            {(
              [
                ['cisla', 'Čísla místností'],
                ['nepratele', 'Nepřátelé a pasti'],
                ['mrizka', 'Mřížka'],
                ['zdi', 'Zdi a dveře'],
              ] as [keyof VrstvyNahledu, string][]
            ).map(([k, t]) => (
              <button key={k} type="button" className={`gd-cip${vrstvy[k] ? ' aktivni' : ''}`} onClick={() => setVrstvy((v) => ({ ...v, [k]: !v[k] }))}>
                {t}
              </button>
            ))}
            <span className="gd-info">
              {generuji ? 'Generuji…' : `${vel.sirka}×${vel.vyska} polí · ${obrazek.width}×${obrazek.height} px · ${Math.round(vysledek.casRozlozeni + vysledek.casKresby)} ms`}
            </span>
          </div>
          <Nahled dungeon={dungeon} obrazek={obrazek} stretnuti={stretnuti} nebezpeci={nebezpeci} vrstvy={vrstvy} verze={`${dungeon.par.styl}-${dungeon.par.seed}-${obrazek.width}x${obrazek.height}-${dungeon.par.hustota}`} />
          <p className="gd-legenda">Čísla, nepřátelé, pasti a tajné dveře vidí jen PJ – do obrázku mapy se nekreslí.</p>
        </main>

        {/* ------------------------------------------------------------ výsledek */}
        <aside className="gd-panel gd-pravy">
          <section className="gd-sekce">
            <h2>Přehled</h2>
            <dl className="gd-staty">
              <div>
                <dt>Místnosti</dt>
                <dd>{dungeon.mistnosti.length}</dd>
              </div>
              <div>
                <dt>Zdi</dt>
                <dd>{dungeon.steny.filter((x) => x.typ === 'zed').length}</dd>
              </div>
              <div>
                <dt>Dveře</dt>
                <dd>{pocetDveri}</dd>
              </div>
              <div>
                <dt>Tajné</dt>
                <dd>{tajne.length}</dd>
              </div>
              <div>
                <dt>Pasti</dt>
                <dd>{dungeon.pasti.length}</dd>
              </div>
              <div>
                <dt>Truhly</dt>
                <dd>{dungeon.truhly.length}</dd>
              </div>
            </dl>
          </section>

          {s.zapnuto && (
            <section className="gd-sekce">
              <h2>Plán střetnutí</h2>
              {!kandidati.length ? (
                <p className="gd-pozn">{bestiar.length || !s.zdrojSrd ? 'Žádní vhodní nepřátelé – zapni další zdroj nebo změň úroveň.' : 'Načítám bestiář…'}</p>
              ) : !stretnuti.length ? (
                <p className="gd-pozn">Žádné střetnutí se nevešlo.</p>
              ) : (
                <>
                  <ol className="gd-plan">
                    {stretnuti.map((x) => {
                      const m = dungeon.mistnosti[x.mistnost];
                      return (
                        <li key={x.mistnost} className={`o-${x.obtiznost}`}>
                          <div className="gd-plan-hlava">
                            <b>Místnost {m.cislo}</b>
                            <span title={`${ANGLICKY_OBTIZNOSTI[x.obtiznost]} – rozpočet ${x.rozpocet.toLocaleString('cs-CZ')} XP`}>{NAZVY_OBTIZNOSTI[x.obtiznost]}</span>
                          </div>
                          {rodinaStretnuti(x) && <div className="gd-plan-rodina">{rodinaStretnuti(x)}</div>}
                          <ul className="gd-plan-skupiny">
                            {x.skupiny.map((g, gi) => (
                              <li key={gi}>
                                {g.pocet}× {g.kandidat.nazev} <span className="gd-cr">CR {crText(g.kandidat.cr)}</span>
                                {g.kandidat.zdroj === 'srd' ? (
                                  <span className={`gd-zdroj z-${g.kandidat.zdrojKlic ?? 'x'}`} title={`${g.kandidat.zdrojNazev ?? ''}${g.kandidat.licence ? ` · ${g.kandidat.licence}` : ''}`}>
                                    {odznakZdroje(g.kandidat.zdrojKlic, g.kandidat.zdrojNazev ?? undefined)}
                                  </span>
                                ) : (
                                  <span className="gd-zdroj z-moje" title="Nepřítel z tohoto dobrodružství">vlastní</span>
                                )}
                              </li>
                            ))}
                          </ul>
                          <div className="gd-plan-xp">
                            {x.xp.toLocaleString('cs-CZ')} / {x.rozpocet.toLocaleString('cs-CZ')} XP
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                  <p className="gd-pozn">
                    Celkem {celkemXp.toLocaleString('cs-CZ')} XP · {stretnuti.reduce((a, x) => a + x.umisteni.length, 0)} tvorů. Nepřátelé budou na mapě skrytí, dokud je neodhalíš.
                  </p>
                </>
              )}
            </section>
          )}

          {nebezpeci.length > 0 && (
            <section className="gd-sekce">
              <h2>Nebezpečí prostředí</h2>
              <ul className="gd-seznam gd-nebezpeci">
                {nebezpeci.map((n, i) => (
                  <li key={i}>
                    <span className="gd-tecka fialova" />
                    <span>
                      <b>{n.nazev}</b> – {n.mistnost != null ? `místnost ${dungeon.mistnosti[n.mistnost].cislo}` : 'chodba'} (skrytý žeton)
                      <small>{n.poznamka}</small>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {(tajne.length > 0 || dungeon.pasti.length > 0 || dungeon.truhly.length > 0) && (
            <section className="gd-sekce">
              <h2>Pro PJ</h2>
              <ul className="gd-seznam">
                {tajne.map((o, i) => (
                  <li key={`t${i}`}>
                    <span className="gd-tecka fialova" />
                    Tajné dveře do místnosti {dungeon.mistnosti[o.mistnost].cislo}
                  </li>
                ))}
                {dungeon.pasti.map((t, i) => {
                  const mi = dungeon.mistnostIdx[t.y * dungeon.sirka + t.x];
                  return (
                    <li key={`p${i}`}>
                      <span className="gd-tecka cervena" />
                      Past {i + 1} – {mi >= 0 ? `místnost ${dungeon.mistnosti[mi].cislo}` : 'chodba'} (skrytý žeton)
                    </li>
                  );
                })}
                {dungeon.truhly.map((t, i) => {
                  const mi = dungeon.mistnostIdx[t.y * dungeon.sirka + t.x];
                  return (
                    <li key={`c${i}`}>
                      <span className="gd-tecka zlata" />
                      Truhla {i + 1} – místnost {mi >= 0 ? dungeon.mistnosti[mi].cislo : '?'}
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          <section className="gd-sekce gd-akce">
            <label className="gd-pole">
              <span>Název mapy</span>
              <input
                type="text"
                value={nazev}
                maxLength={120}
                onChange={(e) => {
                  setNazev(e.target.value);
                  setNazevUpraven(true);
                }}
              />
            </label>
            <button type="button" className="gd-tl zlate velke" onClick={vytvorit} disabled={!!prace || generuji}>
              {prace ? prace : 'Vytvořit mapu v dobrodružství'}
            </button>
            <button type="button" className="gd-tl" onClick={stahnout} disabled={!!prace}>
              Stáhnout obrázek (PNG)
            </button>
            {chyba && <p className="gd-chyba">{chyba}</p>}
            {hotovo && (
              <div className="gd-hotovo">
                <p>{hotovo.text}</p>
                <div className="gd-radek">
                  <a className="gd-tl zlate" href={`/mapa/${id}/${hotovo.mapaId}`}>
                    Otevřít v mapovém editoru
                  </a>
                  <button type="button" className="gd-tl" onClick={ukazatNaTv}>
                    Ukázat na TV
                  </button>
                </div>
              </div>
            )}
            <p className="gd-pozn">Mapa dostane mřížku {Math.min(d.bunka, maxB)} px, zdi a dveře pro dynamickou mlhu (okolní světlo {Math.round(styl.okolniSvetlo * 100)} %) a žetony.</p>
          </section>
        </aside>
      </div>
      {toast && <div className="gd-toast">{toast}</div>}
    </div>
  );
}

/* ================================================================== drobné ovládací prvky */

function Posuvnik({ nazev, hodnota, onZmena, text, min = 0, vypnuto, tip }: { nazev: string; hodnota: number; onZmena: (v: number) => void; text: string; min?: number; vypnuto?: boolean; tip?: string }) {
  return (
    <label className={`gd-pole${vypnuto ? ' vypnuto' : ''}`}>
      <span>
        {tip ? (
          <>
            {nazev}
            <Tip nadpis={nazev}>{tip}</Tip>
          </>
        ) : (
          nazev
        )}{' '}
        <b>{text}</b>
      </span>
      <input type="range" min={min} max={1} step={0.05} value={hodnota} disabled={vypnuto} onChange={(e) => onZmena(Number(e.target.value))} />
    </label>
  );
}

function Pocitadlo({ nazev, hodnota, min, max, onZmena, vypnuto, tip }: { nazev: string; hodnota: number; min: number; max: number; onZmena: (v: number) => void; vypnuto?: boolean; tip?: string }) {
  return (
    <div className={`gd-pocitadlo${vypnuto ? ' vypnuto' : ''}`}>
      <span>
        {nazev}
        {tip && <Tip nadpis={nazev}>{tip}</Tip>}
      </span>
      <div>
        <button type="button" onClick={() => onZmena(Math.max(min, hodnota - 1))} disabled={vypnuto || hodnota <= min} aria-label={`${nazev} méně`}>
          −
        </button>
        <b>{hodnota}</b>
        <button type="button" onClick={() => onZmena(Math.min(max, hodnota + 1))} disabled={vypnuto || hodnota >= max} aria-label={`${nazev} více`}>
          +
        </button>
      </div>
    </div>
  );
}

function PinObrazovka({ onHotovo }: { onHotovo: () => void }) {
  const [pin, setPin] = useState('');
  const vstup = useRef<HTMLInputElement>(null);
  useEffect(() => vstup.current?.focus(), []);
  return (
    <div className="gd-stred">
      <form
        className="gd-karta"
        onSubmit={(e) => {
          e.preventDefault();
          ulozitPin(pin.trim());
          onHotovo();
        }}
      >
        <h1>Zadej PIN</h1>
        <p>Generátor je jen pro vypravěče.</p>
        <input ref={vstup} className="gd-pin" type="password" inputMode="numeric" value={pin} onChange={(e) => setPin(e.target.value)} placeholder="PIN" />
        <div className="gd-radek">
          <button type="submit" className="gd-tl zlate">
            Pokračovat
          </button>
        </div>
      </form>
    </div>
  );
}

