import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import './mapovy-editor.css';
import './bestiar.css';
import { api, ChybaApi, spustitPolling, ulozitPin } from '../api';
import type { Bestie, BestiePrehled, KategorieZetonu, Nepritel, PolozkaKnihovny, Statblok as StatblokTyp, Stul, UpravaNepritele } from '../types';
import Statblok from '../bestiar/Statblok';
import FormularStatbloku from '../bestiar/FormularStatbloku';
import { CR_ZEBRICEK, crText, normalizovatStatblok, porovnatStatbloky, prazdnyStatblok, vytvoritVariaci } from '../bestiar';
import type { SmerVariace } from '../bestiar';
import { Ikona } from '../mapa/Ikony';
import { KnihovnaDialog } from '../mapa/Dialogy';
import { BARVY_KATEGORII, KATEGORIE, NAZVY_KATEGORII_JEDN, inicialy } from '../mapa/tokeny';
import { nazevZeSouboru, pripravitObrazekZetonu } from '../mapa/soubory';

type Faze = 'nacitani' | 'ok' | 'pin' | 'nenalezeno' | 'chyba';

/** Odkud statblok pochází: bestie ze SRD, nebo už uložený nepřítel. */
interface Zdroj {
  staty: StatblokTyp;
  zaklad: string | null;
  bestie?: Bestie;
  nepritel?: Nepritel;
}

/** Co se uloží do dobrodružství. */
interface Koncept {
  id?: number;
  nazev: string;
  zaklad: string | null;
  uprava: UpravaNepritele;
  staty: StatblokTyp;
  obrazek: string | null;
  kategorie: KategorieZetonu;
  poznamky: string;
}

type Rezim =
  | { typ: 'prazdny' }
  | { typ: 'nahled'; zdroj: Zdroj }
  | { typ: 'pridat'; zdroj: Zdroj }
  | { typ: 'varianta'; zdroj: Zdroj; uprava: SmerVariace; sila: 1 | 2 }
  | { typ: 'formular'; nahled: boolean };

const NAZVY_UPRAV: Record<UpravaNepritele, string> = { zaklad: 'SRD', slabsi: 'slabší', silnejsi: 'silnější', vlastni: 'vlastní' };

export default function Bestiar({ id }: { id: string }) {
  const [stul, setStul] = useState<Stul | null>(null);
  const [faze, setFaze] = useState<Faze>('nacitani');
  const [pokus, setPokus] = useState(0);
  const pollRef = useRef<ReturnType<typeof spustitPolling> | null>(null);

  const [q, setQ] = useState('');
  const [typ, setTyp] = useState('');
  const [crOd, setCrOd] = useState<number | ''>('');
  const [crDo, setCrDo] = useState<number | ''>('');
  const [vysledky, setVysledky] = useState<BestiePrehled[] | null>(null);
  const [typy, setTypy] = useState<string[]>([]);
  const [chybaHledani, setChybaHledani] = useState('');
  const [vybranaKlic, setVybranaKlic] = useState<string | null>(null);

  const [rezim, setRezim] = useState<Rezim>({ typ: 'prazdny' });
  const [koncept, setKoncept] = useState<Koncept | null>(null);
  const konceptRef = useRef<Koncept | null>(null);
  konceptRef.current = koncept;
  const [nazevUpraven, setNazevUpraven] = useState(false);
  const [ukladam, setUkladam] = useState(false);
  const [toast, setToast] = useState<{ text: string; chyba?: boolean } | null>(null);
  const [knihovna, setKnihovna] = useState(false);
  const [mazani, setMazani] = useState<number | null>(null);
  const [nacitamBestii, setNacitamBestii] = useState(false);

  const hlaska = useCallback((text: string, chyba = false) => {
    setToast({ text, chyba });
    window.setTimeout(() => setToast((t) => (t?.text === text ? null : t)), chyba ? 6000 : 3000);
  }, []);
  const chyba = useCallback(
    (text: string, e?: unknown) => {
      if (e instanceof ChybaApi && e.status === 401) {
        setFaze('pin');
        return;
      }
      hlaska(`${text}${e instanceof Error ? `: ${e.message}` : ''}`, true);
    },
    [hlaska],
  );

  /* ------------------------------------------------------------------ dobrodružství */
  useEffect(() => {
    let zruseno = false;
    setFaze('nacitani');
    api
      .stul(id)
      .then((s) => {
        if (zruseno) return;
        setStul(s);
        setFaze('ok');
        pollRef.current = spustitPolling(id, {
          interval: 4000,
          onZmena: (n) => !zruseno && setStul(n),
          onChyba: (e) => {
            if (!zruseno && e instanceof ChybaApi && e.status === 401) setFaze('pin');
          },
        });
      })
      .catch((e) => {
        if (zruseno) return;
        if (e instanceof ChybaApi && e.status === 401) setFaze('pin');
        else if (e instanceof ChybaApi && e.status === 404) setFaze('nenalezeno');
        else setFaze('chyba');
      });
    return () => {
      zruseno = true;
      pollRef.current?.zastavit();
      pollRef.current = null;
    };
  }, [id, pokus]);

  useEffect(() => {
    const prev = document.title;
    document.title = stul?.nazev ? `Bestiář – ${stul.nazev}` : 'Bestiář – DnD scéna';
    return () => {
      document.title = prev;
    };
  }, [stul?.nazev]);

  const obnovit = useCallback(async () => {
    try {
      setStul(await api.stul(id));
    } catch {
      /* polling to dožene */
    }
    pollRef.current?.obnovit();
  }, [id]);

  /* ------------------------------------------------------------------ hledání v SRD */
  useEffect(() => {
    // jednorázově: seznam typů pro filtr
    api
      .bestiar('')
      .then((v) => setTypy([...new Set(v.map((b) => b.typ).filter((t): t is string => !!t))].sort((a, b) => a.localeCompare(b, 'cs'))))
      .catch(() => {});
  }, []);

  useEffect(() => {
    let zruseno = false;
    const t = window.setTimeout(
      () => {
        api
          .bestiar(q.trim(), { typ: typ || undefined, crOd: crOd === '' ? undefined : crOd, crDo: crDo === '' ? undefined : crDo })
          .then((v) => {
            if (zruseno) return;
            setVysledky(v);
            setChybaHledani('');
          })
          .catch((e) => !zruseno && setChybaHledani(e instanceof Error ? e.message : String(e)));
      },
      q ? 220 : 0,
    );
    return () => {
      zruseno = true;
      window.clearTimeout(t);
    };
  }, [q, typ, crOd, crDo]);

  const vybratBestii = useCallback(
    async (klic: string) => {
      setVybranaKlic(klic);
      setNacitamBestii(true);
      try {
        const b = await api.bestie(klic);
        const staty = normalizovatStatblok({ ...b.staty, nazev: b.nazevCz || b.staty?.nazev || b.nazev });
        setRezim({ typ: 'nahled', zdroj: { staty, zaklad: b.klic, bestie: b } });
        setKoncept(null);
      } catch (e) {
        chyba('Nestvůru se nepodařilo načíst', e);
      } finally {
        setNacitamBestii(false);
      }
    },
    [chyba],
  );

  /* ------------------------------------------------------------------ akce */
  const novyKoncept = (zdroj: Zdroj, uprava: UpravaNepritele, staty: StatblokTyp): Koncept => ({
    nazev: staty.nazev,
    zaklad: zdroj.zaklad,
    uprava,
    staty,
    obrazek: zdroj.nepritel?.obrazek ?? null,
    kategorie: zdroj.nepritel?.kategorie ?? 'nepritel',
    poznamky: '',
  });

  const pridat = (zdroj: Zdroj) => {
    setRezim({ typ: 'pridat', zdroj });
    setKoncept(novyKoncept(zdroj, zdroj.nepritel?.uprava ?? 'zaklad', zdroj.staty));
    setNazevUpraven(false);
  };

  const varianta = (zdroj: Zdroj, uprava: SmerVariace, sila: 1 | 2 = 1) => {
    const staty = vytvoritVariaci(zdroj.staty, uprava, sila);
    setRezim({ typ: 'varianta', zdroj, uprava, sila });
    setKoncept((k) => {
      const zachovat = k && rezim.typ === 'varianta' ? k : null;
      return {
        ...(zachovat ?? novyKoncept(zdroj, uprava, staty)),
        uprava,
        staty,
        nazev: zachovat && nazevUpraven ? zachovat.nazev : staty.nazev,
      };
    });
  };

  const vlastni = (zdroj?: Zdroj) => {
    const staty = zdroj ? { ...zdroj.staty } : prazdnyStatblok();
    setRezim({ typ: 'formular', nahled: false });
    setKoncept({ nazev: staty.nazev, zaklad: zdroj?.zaklad ?? null, uprava: 'vlastni', staty, obrazek: zdroj?.nepritel?.obrazek ?? null, kategorie: zdroj?.nepritel?.kategorie ?? 'nepritel', poznamky: '' });
    setNazevUpraven(false);
  };

  const upravitNepritele = (n: Nepritel) => {
    setRezim({ typ: 'formular', nahled: false });
    setKoncept({ id: n.id, nazev: n.nazev, zaklad: n.zaklad, uprava: n.uprava, staty: normalizovatStatblok(n.staty), obrazek: n.obrazek, kategorie: n.kategorie, poznamky: n.poznamky ?? '' });
    setNazevUpraven(true);
  };

  const ukazatNepritele = (n: Nepritel) => {
    setVybranaKlic(null);
    setKoncept(null);
    setRezim({ typ: 'nahled', zdroj: { staty: normalizovatStatblok(n.staty), zaklad: n.zaklad, nepritel: n } });
  };

  const ulozit = async () => {
    if (!koncept) return;
    const nazev = (koncept.nazev || koncept.staty.nazev || 'Nepřítel').trim();
    setUkladam(true);
    try {
      const r = await api.ulozitNepritele(id, {
        ...(koncept.id ? { id: koncept.id } : {}),
        nazev,
        zaklad: koncept.zaklad,
        uprava: koncept.uprava,
        staty: { ...koncept.staty, nazev },
        obrazek: koncept.obrazek,
        kategorie: koncept.kategorie,
        poznamky: koncept.poznamky,
      });
      hlaska(koncept.id ? `„${nazev}“ uložen` : `„${nazev}“ přidán do dobrodružství`);
      const s = await api.stul(id).catch(() => null);
      if (s) setStul(s);
      pollRef.current?.obnovit();
      // když mezitím PJ přešel jinam, pohled neměň
      if (konceptRef.current === koncept) {
        const n = s?.nepratele?.find((x) => x.id === r.id);
        if (n) ukazatNepritele(n);
        else setRezim({ typ: 'prazdny' });
      }
    } catch (e) {
      chyba('Nepřítele se nepodařilo uložit', e);
    } finally {
      setUkladam(false);
    }
  };

  const duplikovat = async (n: Nepritel) => {
    try {
      const nazev = `${n.nazev} (kopie)`;
      await api.ulozitNepritele(id, { nazev, zaklad: n.zaklad, uprava: n.uprava, staty: { ...n.staty, nazev }, obrazek: n.obrazek, kategorie: n.kategorie, poznamky: n.poznamky ?? '' });
      hlaska(`Vytvořena kopie „${nazev}“`);
      void obnovit();
    } catch (e) {
      chyba('Kopii se nepodařilo vytvořit', e);
    }
  };

  const smazat = async (n: Nepritel) => {
    if (mazani !== n.id) {
      setMazani(n.id);
      window.setTimeout(() => setMazani((m) => (m === n.id ? null : m)), 3500);
      return;
    }
    setMazani(null);
    try {
      await api.smazatNepritele(id, n.id);
      setStul((s) => (s ? { ...s, nepratele: (s.nepratele ?? []).filter((x) => x.id !== n.id) } : s));
      if (rezim.typ === 'nahled' && rezim.zdroj.nepritel?.id === n.id) setRezim({ typ: 'prazdny' });
      if (koncept?.id === n.id) {
        setKoncept(null);
        setRezim({ typ: 'prazdny' });
      }
      hlaska(`„${n.nazev}“ smazán`);
      void obnovit();
    } catch (e) {
      chyba('Smazání selhalo', e);
    }
  };

  /* ------------------------------------------------------------------ obrázek žetonu */
  const nahratObrazek = async (f: File) => {
    if (!koncept) return;
    try {
      const blob = await pripravitObrazekZetonu(f);
      const z = await api.nahratZeton(id, blob, nazevZeSouboru(f, koncept.nazev || 'Žeton'), koncept.kategorie);
      setKoncept((k) => (k ? { ...k, obrazek: z.url } : k));
      setStul((s) => (s ? { ...s, zetony: [...s.zetony, z] } : s));
      hlaska('Obrázek nahrán a přidán do palety žetonů');
    } catch (e) {
      chyba('Nahrání obrázku selhalo', e);
    }
  };

  const zKnihovny = async (p: PolozkaKnihovny, kategorie: KategorieZetonu) => {
    try {
      const r = await api.pouzitZKnihovny(id, p.id, 'mapa', kategorie);
      const s = await api.stul(id);
      setStul(s);
      const z = s.zetony.find((x) => x.id === r.id);
      const url = z?.url ?? p.url;
      setKoncept((k) => (k ? { ...k, obrazek: url, kategorie } : k));
      setKnihovna(false);
    } catch (e) {
      chyba('Žeton z knihovny se nepodařilo přidat', e);
      throw e;
    }
  };

  /* ------------------------------------------------------------------ vykreslení */
  const nepratele = useMemo(() => [...(stul?.nepratele ?? [])].sort((a, b) => a.nazev.localeCompare(b.nazev, 'cs')), [stul?.nepratele]);
  const rozdil = useMemo(() => (rezim.typ === 'varianta' && koncept ? porovnatStatbloky(rezim.zdroj.staty, koncept.staty) : []), [rezim, koncept]);
  const zmeneno = useMemo(() => {
    if (rezim.typ !== 'varianta' || !koncept) return undefined;
    const a = rezim.zdroj.staty;
    const b = koncept.staty;
    const out = new Set<string>();
    if (a.hp !== b.hp) out.add('hp');
    if (a.ac !== b.ac) out.add('ac');
    if (a.cr !== b.cr) out.add('cr');
    for (const k of ['rysy', 'akce', 'bonusoveAkce', 'reakce', 'legendarniAkce'] as const) a[k].forEach((x, i) => b[k][i] && b[k][i].popis !== x.popis && out.add(`${k}.${i}`));
    return out;
  }, [rezim, koncept]);

  if (faze === 'pin') return <PinObrazovka onHotovo={() => setPokus((p) => p + 1)} />;
  if (faze !== 'ok' || !stul) {
    return (
      <div className="me-stred-obrazovka">
        {faze === 'nacitani' ? (
          <div className="me-spinner" />
        ) : (
          <div className="me-karta">
            <h1>{faze === 'nenalezeno' ? 'Dobrodružství nenalezeno' : 'Nepodařilo se načíst'}</h1>
            <p>{faze === 'nenalezeno' ? 'Odkaz je neplatný, nebo bylo dobrodružství smazáno.' : 'Zkontroluj připojení a zkus to znovu.'}</p>
            <div className="me-uvitani-tl">
              {faze === 'chyba' && (
                <button type="button" className="me-tl zlate" onClick={() => setPokus((p) => p + 1)}>
                  Zkusit znovu
                </button>
              )}
              <a className="me-tl" href="/">
                Na úvod
              </a>
            </div>
          </div>
        )}
      </div>
    );
  }

  const zdroj = rezim.typ === 'nahled' || rezim.typ === 'pridat' || rezim.typ === 'varianta' ? rezim.zdroj : null;

  return (
    <div className="bs">
      <header className="bs-lista">
        <a className="me-domu" href="/" title="Všechna dobrodružství">
          ◆
        </a>
        <div className="bs-titul">
          <b>Bestiář</b>
          <span title={stul.nazev}>{stul.nazev}</span>
        </div>
        <div className="bs-lista-akce">
          <button type="button" className="me-tl zlate" onClick={() => vlastni()}>
            <Ikona jmeno="plus" velikost={16} /> Vlastní nepřítel
          </button>
          <a className="me-tl" href={`/mapa/${id}`}>
            <Ikona jmeno="mapa" velikost={16} /> <span className="bs-tl-text">Mapový editor</span>
          </a>
          <a className="me-tl" href={`/ovladac/${id}`}>
            <Ikona jmeno="ovladac" velikost={16} /> <span className="bs-tl-text">Ovladač</span>
          </a>
        </div>
      </header>

      {/* ------------------------------------------------ levý sloupec: SRD */}
      <aside className="bs-levy">
        <div className="bs-hledani">
          <label className="me-kn-hledat">
            <Ikona jmeno="hledat" velikost={15} />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Hledat nestvůru (goblin, dragon…)" autoFocus />
          </label>
          <div className="bs-filtry">
            <select className="bs-vstup" value={typ} onChange={(e) => setTyp(e.target.value)} aria-label="Typ">
              <option value="">Všechny typy</option>
              {typy.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
            <span className="bs-cr-filtr">
              <span>CR</span>
              <select className="bs-vstup" value={crOd === '' ? '' : String(crOd)} onChange={(e) => setCrOd(e.target.value === '' ? '' : Number(e.target.value))} aria-label="CR od">
                <option value="">od</option>
                {CR_ZEBRICEK.map((c) => (
                  <option key={c} value={String(c)}>
                    {crText(c)}
                  </option>
                ))}
              </select>
              <span>–</span>
              <select className="bs-vstup" value={crDo === '' ? '' : String(crDo)} onChange={(e) => setCrDo(e.target.value === '' ? '' : Number(e.target.value))} aria-label="CR do">
                <option value="">do</option>
                {CR_ZEBRICEK.map((c) => (
                  <option key={c} value={String(c)}>
                    {crText(c)}
                  </option>
                ))}
              </select>
            </span>
          </div>
          <small className="bs-pocet">{vysledky ? `${vysledky.length} ${vysledky.length === 1 ? 'nestvůra' : vysledky.length >= 2 && vysledky.length <= 4 ? 'nestvůry' : 'nestvůr'} · SRD 5.2 (CC BY 4.0)` : 'Načítám…'}</small>
        </div>
        <div className="bs-vysledky">
          {chybaHledani && <p className="me-chyba-text">{chybaHledani}</p>}
          {vysledky?.map((b) => (
            <button key={b.klic} type="button" className={`bs-bestie ${vybranaKlic === b.klic ? 'aktivni' : ''}`} onClick={() => void vybratBestii(b.klic)}>
              <span className="bs-cr">{crText(b.cr)}</span>
              <span className="bs-bestie-text">
                <b>{b.nazevCz || b.nazev}</b>
                <small>
                  {[b.velikost, b.typ].filter(Boolean).join(' · ')}
                  {b.nazevCz ? ` · ${b.nazev}` : ''}
                </small>
              </span>
              <span className="bs-bestie-cisla">
                <span title="Životy">♥ {b.hp ?? '—'}</span>
                <span title="Obranné číslo">⛨ {b.ac ?? '—'}</span>
              </span>
            </button>
          ))}
          {vysledky && !vysledky.length && <p className="me-prazdno">Nic nenalezeno. Zkus jiný název nebo zruš filtry.</p>}
        </div>
      </aside>

      {/* ------------------------------------------------ střed */}
      <main className="bs-stred">
        {nacitamBestii && <div className="bs-nacitani" />}
        {rezim.typ === 'prazdny' && (
          <div className="bs-uvitani">
            <Ikona jmeno="bestiar" velikost={44} />
            <h2>Nepřátelé pro tvé dobrodružství</h2>
            <p>Vyber vlevo nestvůru ze SRD 5.2 a přidej ji do dobrodružství – tak jak je, nebo jako slabší či silnější variantu. Můžeš si vytvořit i úplně vlastního nepřítele.</p>
            <p>Uložené nepřátele pak najdeš v mapovém editoru v paletě „Nepřátelé dobrodružství“ – přetáhni je na mapu a máš i statblok a rychlé hody.</p>
            <button type="button" className="me-tl zlate" onClick={() => vlastni()}>
              <Ikona jmeno="plus" velikost={16} /> Vytvořit vlastního nepřítele
            </button>
          </div>
        )}

        {zdroj && (
          <div className={`bs-akce ${nacitamBestii ? 'ceka' : ''}`}>
            {rezim.typ === 'nahled' && zdroj.nepritel && (
              <>
                <button type="button" className="me-tl zlate" onClick={() => upravitNepritele(zdroj.nepritel!)}>
                  <Ikona jmeno="tuzka" velikost={15} /> Upravit
                </button>
                <button type="button" className="me-tl" onClick={() => void duplikovat(zdroj.nepritel!)}>
                  <Ikona jmeno="kopie" velikost={15} /> Duplikovat
                </button>
              </>
            )}
            {!zdroj.nepritel && (
              <button type="button" className={`me-tl ${rezim.typ === 'pridat' ? 'aktivni' : 'zlate'}`} onClick={() => pridat(zdroj)}>
                <Ikona jmeno="plus" velikost={15} /> Přidat do dobrodružství
              </button>
            )}
            <button type="button" className={`me-tl ${rezim.typ === 'varianta' && rezim.uprava === 'slabsi' ? 'aktivni' : ''}`} onClick={() => varianta(zdroj, 'slabsi', rezim.typ === 'varianta' ? rezim.sila : 1)}>
              <span className="bs-sipka dolu">▼</span> Slabší varianta
            </button>
            <button type="button" className={`me-tl ${rezim.typ === 'varianta' && rezim.uprava === 'silnejsi' ? 'aktivni' : ''}`} onClick={() => varianta(zdroj, 'silnejsi', rezim.typ === 'varianta' ? rezim.sila : 1)}>
              <span className="bs-sipka nahoru">▲</span> Silnější varianta
            </button>
            <button type="button" className="me-tl" onClick={() => vlastni(zdroj)} title="Otevřít statblok ve formuláři a upravit cokoli">
              <Ikona jmeno="tuzka" velikost={15} /> {zdroj.nepritel ? 'Jako nový vlastní' : 'Upravit jako vlastní'}
            </button>
            {rezim.typ !== 'nahled' && (
              <button type="button" className="me-tl" onClick={() => setRezim({ typ: 'nahled', zdroj })}>
                Zrušit
              </button>
            )}
          </div>
        )}

        {rezim.typ === 'varianta' && koncept && (
          <section className="bs-varianta">
            <div className="bs-varianta-hlava">
              <h3>{rezim.uprava === 'slabsi' ? 'Slabší varianta' : 'Silnější varianta'}</h3>
              <div className="me-segment male">
                {([1, 2] as const).map((s) => (
                  <button key={s} type="button" className={rezim.sila === s ? 'aktivni' : ''} onClick={() => varianta(rezim.zdroj, rezim.uprava, s)}>
                    {s === 1 ? 'Mírně' : 'Výrazně'}
                  </button>
                ))}
              </div>
            </div>
            <table className="bs-rozdil">
              <thead>
                <tr>
                  <th>Změna</th>
                  <th>Původně</th>
                  <th />
                  <th>Nově</th>
                </tr>
              </thead>
              <tbody>
                {rozdil.map((r) => (
                  <tr key={r.popis}>
                    <td>{r.popis}</td>
                    <td className="stare">{r.stare}</td>
                    <td className="sipka">→</td>
                    <td className={`nove ${rezim.uprava}`}>{r.nove}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {(rezim.typ === 'pridat' || rezim.typ === 'varianta' || rezim.typ === 'formular') && koncept && (
          <PanelUlozeni
            koncept={koncept}
            stul={stul}
            ukladam={ukladam}
            onZmena={(z) => {
              if ('nazev' in z) setNazevUpraven(true);
              setKoncept((k) => (k ? { ...k, ...z } : k));
            }}
            onNahrat={nahratObrazek}
            onKnihovna={() => setKnihovna(true)}
            onUlozit={() => void ulozit()}
          />
        )}

        {rezim.typ === 'formular' && koncept && (
          <>
            <div className="bs-formular-prepinac me-segment">
              <button type="button" className={!rezim.nahled ? 'aktivni' : ''} onClick={() => setRezim({ typ: 'formular', nahled: false })}>
                <Ikona jmeno="tuzka" velikost={14} /> Upravit
              </button>
              <button type="button" className={rezim.nahled ? 'aktivni' : ''} onClick={() => setRezim({ typ: 'formular', nahled: true })}>
                <Ikona jmeno="oko" velikost={14} /> Náhled statbloku
              </button>
            </div>
            {rezim.nahled ? (
              <Statblok staty={{ ...koncept.staty, nazev: koncept.nazev || koncept.staty.nazev }} />
            ) : (
              <FormularStatbloku
                staty={koncept.staty}
                onZmena={(s) => setKoncept((k) => (k ? { ...k, staty: s, nazev: s.nazev !== k.staty.nazev ? s.nazev : k.nazev } : k))}
              />
            )}
          </>
        )}

        {zdroj && rezim.typ !== 'formular' && (
          <div className="bs-statblok-obal">
            <Statblok staty={rezim.typ === 'varianta' && koncept ? { ...koncept.staty, nazev: koncept.nazev } : zdroj.staty} zmeneno={zmeneno} />
            {zdroj.bestie && rezim.typ === 'nahled' && (
              <p className="bs-licence">
                {zdroj.bestie.zdroj} · {zdroj.bestie.licence}
              </p>
            )}
            {zdroj.nepritel?.poznamky && rezim.typ === 'nahled' && (
              <div className="bs-poznamky">
                <b>Poznámky PJ</b>
                <p>{zdroj.nepritel.poznamky}</p>
              </div>
            )}
          </div>
        )}
      </main>

      {/* ------------------------------------------------ pravý sloupec: nepřátelé dobrodružství */}
      <aside className="bs-pravy">
        <div className="me-sekce-hlava bs-pravy-hlava">
          <h2>
            <Ikona jmeno="mec" velikost={15} /> V dobrodružství
          </h2>
          <span className="me-pocet">{nepratele.length}</span>
        </div>
        <div className="bs-nepratele">
          {!nepratele.length && <p className="me-prazdno">Zatím žádní nepřátelé. Přidej nestvůru ze seznamu vlevo nebo vytvoř vlastní.</p>}
          {nepratele.map((n) => {
            const aktivni = (rezim.typ === 'nahled' && rezim.zdroj.nepritel?.id === n.id) || koncept?.id === n.id;
            return (
              <div key={n.id} className={`bs-nepritel ${aktivni ? 'aktivni' : ''}`} onClick={() => ukazatNepritele(n)} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && ukazatNepritele(n)}>
                <span className="bs-zeton" style={{ borderColor: BARVY_KATEGORII[n.kategorie], background: n.obrazek ? '#1d1913' : BARVY_KATEGORII[n.kategorie] }}>
                  {n.obrazek ? <img src={n.obrazek} alt="" /> : <b>{inicialy(n.nazev)}</b>}
                </span>
                <span className="bs-nepritel-text">
                  <b title={n.nazev}>{n.nazev}</b>
                  <small>
                    <span className={`bs-uprava ${n.uprava}`}>{NAZVY_UPRAV[n.uprava]}</span> CR {crText(n.staty.cr)} · ♥ {n.staty.hp} · ⛨ {n.staty.ac}
                  </small>
                </span>
                <span className="bs-nepritel-akce" onClick={(e) => e.stopPropagation()}>
                  <button type="button" title="Upravit" onClick={() => upravitNepritele(n)}>
                    <Ikona jmeno="tuzka" velikost={14} />
                  </button>
                  <button type="button" title="Duplikovat" onClick={() => void duplikovat(n)}>
                    <Ikona jmeno="kopie" velikost={14} />
                  </button>
                  <button type="button" title={mazani === n.id ? 'Klikni znovu pro smazání' : 'Smazat'} className={`nebezpecne ${mazani === n.id ? 'potvrdit' : ''}`} onClick={() => void smazat(n)}>
                    {mazani === n.id ? 'Smazat?' : <Ikona jmeno="kos" velikost={14} />}
                  </button>
                </span>
              </div>
            );
          })}
        </div>
        <p className="bs-pravy-pozn">
          Na mapu je dostaneš v <a href={`/mapa/${id}`}>mapovém editoru</a> – paleta vlevo, sekce „Nepřátelé dobrodružství“.
        </p>
      </aside>

      {knihovna && <KnihovnaDialog titulek="Žeton z knihovny" druhy={['zeton']} sKategorii onPridat={zKnihovny} onZavrit={() => setKnihovna(false)} />}
      {toast && <div className={`bs-toast ${toast.chyba ? 'chyba' : ''}`}>{toast.text}</div>}
    </div>
  );
}

/* ------------------------------------------------------------------ uložení: jméno, žeton, kategorie */

function PanelUlozeni({
  koncept,
  stul,
  ukladam,
  onZmena,
  onNahrat,
  onKnihovna,
  onUlozit,
}: {
  koncept: Koncept;
  stul: Stul;
  ukladam: boolean;
  onZmena: (z: Partial<Koncept>) => void;
  onNahrat: (f: File) => void;
  onKnihovna: () => void;
  onUlozit: () => void;
}) {
  const soubor = useRef<HTMLInputElement>(null);
  const [paleta, setPaleta] = useState(false);
  return (
    <section className="bs-ulozeni">
      <div className="bs-ulozeni-radek">
        <button type="button" className="bs-zeton velky" style={{ borderColor: BARVY_KATEGORII[koncept.kategorie], background: koncept.obrazek ? '#1d1913' : BARVY_KATEGORII[koncept.kategorie] }} onClick={() => setPaleta((v) => !v)} title="Vybrat obrázek žetonu">
          {koncept.obrazek ? <img src={koncept.obrazek} alt="" /> : <b>{inicialy(koncept.nazev || '?')}</b>}
        </button>
        <div className="bs-ulozeni-pole">
          <input className="bs-vstup velky" value={koncept.nazev} onChange={(e) => onZmena({ nazev: e.target.value })} placeholder="Jméno nepřítele" aria-label="Jméno nepřítele" />
          <div className="me-segment male">
            {KATEGORIE.map((k) => (
              <button key={k} type="button" className={koncept.kategorie === k ? 'aktivni' : ''} onClick={() => onZmena({ kategorie: k })}>
                <i style={{ background: BARVY_KATEGORII[k] }} />
                {NAZVY_KATEGORII_JEDN[k]}
              </button>
            ))}
          </div>
        </div>
        <button type="button" className="me-tl zlate bs-ulozit" disabled={ukladam || !(koncept.nazev || '').trim()} onClick={onUlozit}>
          {ukladam ? 'Ukládám…' : koncept.id ? 'Uložit změny' : 'Uložit do dobrodružství'}
        </button>
      </div>
      <div className="bs-obrazek-volba">
        <span>Žeton:</span>
        <button type="button" className={`me-tl male ${paleta ? 'aktivni' : ''}`} onClick={() => setPaleta((v) => !v)}>
          <Ikona jmeno="zeton" velikost={14} /> Z palety ({stul.zetony.length})
        </button>
        <button type="button" className="me-tl male" onClick={() => soubor.current?.click()}>
          <Ikona jmeno="nahrat" velikost={14} /> Nahrát
        </button>
        <button type="button" className="me-tl male" onClick={onKnihovna}>
          <Ikona jmeno="kniha" velikost={14} /> Knihovna
        </button>
        {koncept.obrazek && (
          <button type="button" className="me-tl male" onClick={() => onZmena({ obrazek: null })}>
            Bez obrázku
          </button>
        )}
        <input
          ref={soubor}
          type="file"
          accept="image/png,image/webp,image/jpeg,image/svg+xml,image/gif"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) onNahrat(f);
          }}
        />
      </div>
      {paleta && (
        <div className="bs-paleta">
          {!stul.zetony.length && <p className="me-prazdno">Paleta žetonů je prázdná – nahraj obrázek nebo vyber z knihovny.</p>}
          {stul.zetony.map((z) => (
            <button
              key={z.id}
              type="button"
              className={`bs-paleta-zeton ${koncept.obrazek === z.url ? 'aktivni' : ''}`}
              title={z.nazev}
              onClick={() => {
                onZmena({ obrazek: z.url });
                setPaleta(false);
              }}
            >
              <span className="bs-zeton" style={{ borderColor: BARVY_KATEGORII[z.kategorie] }}>
                <img src={z.url} alt="" loading="lazy" />
              </span>
              <small>{z.nazev}</small>
            </button>
          ))}
        </div>
      )}
      <textarea className="bs-vstup" rows={2} value={koncept.poznamky} onChange={(e) => onZmena({ poznamky: e.target.value })} placeholder="Poznámky PJ (taktika, kořist, kde se objeví…)" />
    </section>
  );
}

function PinObrazovka({ onHotovo }: { onHotovo: () => void }) {
  const [pin, setPin] = useState('');
  return (
    <div className="me-stred-obrazovka">
      <form
        className="me-karta"
        onSubmit={(e) => {
          e.preventDefault();
          ulozitPin(pin.trim());
          onHotovo();
        }}
      >
        <h1>Je potřeba PIN</h1>
        <p>Úpravy jsou chráněné PINem. Zadej ho jednou, prohlížeč si ho zapamatuje.</p>
        <input className="me-vstup velky" type="password" inputMode="numeric" autoFocus value={pin} onChange={(e) => setPin(e.target.value)} placeholder="PIN" />
        <div className="me-uvitani-tl">
          <button type="submit" className="me-tl zlate" disabled={!pin.trim()}>
            Pokračovat
          </button>
        </div>
      </form>
    </div>
  );
}
