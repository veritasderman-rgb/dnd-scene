import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import './mapovy-editor.css';
import './bestiar.css';
import { api, ChybaApi, spustitPolling, ulozitPin } from '../api';
import type { Bestie, BestiePrehled, KategorieZetonu, Nepritel, PolozkaKnihovny, SadaNepratel, Statblok as StatblokTyp, Stul, UpravaNepritele, Zeton } from '../types';
import Statblok from '../bestiar/Statblok';
import FormularStatbloku from '../bestiar/FormularStatbloku';
import { ilustraceBestie, obrazekProTv, zetonBestie } from '../bestiar/ilustrace';
import { CR_ZEBRICEK, crText, normalizovatStatblok, porovnatStatbloky, prazdnyStatblok, vytvoritVariaci } from '../bestiar';
import type { SmerVariace } from '../bestiar';
import { Ikona } from '../mapa/Ikony';
import HorniLista from '../spolecne/HorniLista';
import Tip from '../spolecne/Tip';
import { SadaDialog, pocetVSade, popisSady } from '../mapa/Sady';
import { KnihovnaDialog } from '../mapa/Dialogy';
import { BARVY_KATEGORII, KATEGORIE, NAZVY_KATEGORII_JEDN, inicialy } from '../mapa/tokeny';
import { nastavitObrazekZetonuNepritele } from '../mapa/zetonyNepratel';
import { TvurceZetonuOkno, obrazkyZDobrodruzstvi } from '../spolecne/TvurceZetonu';
import { chcePrihlaseni } from '../api';
import { PrihlaseniVyzva } from '../spolecne/Prihlaseni';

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

const bezDiakritiky = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

type Zalozka = 'srd' | 'nepratele' | 'sady';

type Prostredi = '' | 'sever' | 'podtemno';
const PROSTREDI: [Prostredi, string, string][] = [
  ['', 'Vše', 'Všechny nestvůry'],
  ['sever', '❄ Sever', 'Stvůry severu: Icewind Dale, Páteř světa, mrazivé pustiny'],
  ['podtemno', '🕳 Podtemno', 'Stvůry Podtemna: jeskyně, hlubiny, podzemní města'],
];
/** Zkratka zdroje pro štítek u stvůr mimo SRD (SRD 5.2 a 5.1 štítek nemají). */
const STITKY_ZDROJU: Record<string, string> = { 'tob-2023': 'ToB', tob2: 'ToB2', tob3: 'ToB3', ccdx: 'CC', 'a5e-mm': 'A5E' };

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
  const [velikost, setVelikost] = useState('');
  const [prostredi, setProstredi] = useState<Prostredi>('');
  const [vse, setVse] = useState<BestiePrehled[] | null>(null);
  const [zalozka, setZalozka] = useState<Zalozka>('srd');
  const [hledatNepratele, setHledatNepratele] = useState('');
  const [sadaDialog, setSadaDialog] = useState<{ sada: SadaNepratel | null } | null>(null);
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
  /** tvůrce žetonu z fotky: pro uložený nepřítel (hned se uloží) nebo pro rozpracovaný koncept */
  const [fotka, setFotka] = useState<null | { nepritel: Nepritel } | { koncept: true }>(null);
  const [aktMapy, setAktMapy] = useState(true);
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
    // celý seznam SRD se načte jednou, hledání a filtry běží na klientovi (bez ohledu na diakritiku)
    api
      .bestiar('')
      .then((v) => {
        setVse(v);
        setChybaHledani('');
      })
      .catch((e) => setChybaHledani(e instanceof Error ? e.message : String(e)));
  }, []);

  const typy = useMemo(() => [...new Set((vse ?? []).map((b) => b.typ).filter((t): t is string => !!t))].sort((a, b) => a.localeCompare(b, 'cs')), [vse]);
  const velikosti = useMemo(() => {
    const poradi = ['Drobná', 'Malá', 'Střední', 'Velká', 'Obrovská', 'Gigantická'];
    const v = [...new Set((vse ?? []).map((b) => b.velikost).filter((t): t is string => !!t))];
    return v.sort((a, b) => (poradi.indexOf(a) < 0 ? 99 : poradi.indexOf(a)) - (poradi.indexOf(b) < 0 ? 99 : poradi.indexOf(b)) || a.localeCompare(b, 'cs'));
  }, [vse]);
  const vysledky = useMemo(() => {
    if (!vse) return null;
    const hledany = bezDiakritiky(q.trim());
    return vse.filter(
      (b) =>
        (!hledany || bezDiakritiky(`${b.nazevCz ?? ''} ${b.nazev}`).includes(hledany)) &&
        (!typ || b.typ === typ) &&
        (!velikost || b.velikost === velikost) &&
        (!prostredi || (b.prostredi ?? []).includes(prostredi)) &&
        (crOd === '' || (b.cr ?? 0) >= crOd) &&
        (crDo === '' || (b.cr ?? 0) <= crDo),
    );
  }, [vse, q, typ, velikost, prostredi, crOd, crDo]);
  const filtruji = Boolean(q.trim() || typ || velikost || prostredi || crOd !== '' || crDo !== '');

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
    obrazek: zdroj.nepritel?.obrazek ?? zetonBestie(zdroj.zaklad),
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
    setKoncept({ nazev: staty.nazev, zaklad: zdroj?.zaklad ?? null, uprava: 'vlastni', staty, obrazek: zdroj?.nepritel?.obrazek ?? zetonBestie(zdroj?.zaklad), kategorie: zdroj?.nepritel?.kategorie ?? 'nepritel', poznamky: '' });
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
      const puvodniObrazek = koncept.id ? (stul?.nepratele ?? []).find((x) => x.id === koncept.id)?.obrazek ?? null : null;
      if (koncept.id && aktMapy && koncept.obrazek && koncept.obrazek !== puvodniObrazek && stul) {
        await aktualizovatMapy(koncept.id, koncept.obrazek, stul.mapy);
      }
      const s = await api.stul(id).catch((err) => { console.warn('Dobrodružství se po uložení nepodařilo obnovit', err); return null; });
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
  /** Žeton z vlastní fotky přibyl do palety. */
  const zetonDoPalety = (z: Zeton) => setStul((s) => (s && !s.zetony.some((x) => x.id === z.id) ? { ...s, zetony: [...s.zetony, z] } : s));

  /** Změní obrázek žetonů nepřítele na všech mapách dobrodružství. */
  const aktualizovatMapy = async (nepritelId: number, url: string, mapy: { id: number }[]) => {
    try {
      const r = await nastavitObrazekZetonuNepritele(mapy, nepritelId, url);
      if (r.zetony) hlaska(`Žetony na mapách aktualizovány: ${r.zetony} (map: ${r.mapy})`);
    } catch (e) {
      chyba('Žetony na mapách se nepodařilo aktualizovat', e);
    }
  };

  /** Nahrání fotky uloženému nepříteli: obrázek se uloží hned. */
  const fotkaNepritele = async (n: Nepritel, url: string, z: Zeton) => {
    zetonDoPalety(z);
    try {
      await api.ulozitNepritele(id, { ...n, obrazek: url });
      hlaska(`Fotka nepřítele „${n.nazev}“ uložena`);
      if (aktMapy && stul) await aktualizovatMapy(n.id, url, stul.mapy);
      const s = await api.stul(id).catch((err) => { console.warn('Dobrodružství se po uložení nepodařilo obnovit', err); return null; });
      if (s) {
        setStul(s);
        const nove = s.nepratele?.find((x) => x.id === n.id);
        if (nove) ukazatNepritele(nove);
      }
      pollRef.current?.obnovit();
    } catch (e) {
      chyba('Fotku se nepodařilo uložit nepříteli', e);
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

  /* ------------------------------------------------------------------ sady nepřátel */
  const ulozitSadu = async (sa: Omit<SadaNepratel, 'id'> & { id?: number }) => {
    try {
      const r = await api.ulozitSadu(id, sa);
      const nova: SadaNepratel = { id: r.id ?? sa.id!, nazev: sa.nazev, polozky: sa.polozky };
      setStul((x) => (x ? { ...x, sadyNepratel: [...(x.sadyNepratel ?? []).filter((q) => q.id !== nova.id), nova].sort((a, b) => a.id - b.id) } : x));
      pollRef.current?.obnovit();
      hlaska(sa.id ? `Sada „${sa.nazev}“ uložena` : `Sada „${sa.nazev}“ vytvořena`);
    } catch (e) {
      chyba('Sadu se nepodařilo uložit', e);
      throw e;
    }
  };
  const smazatSadu = async (sa: SadaNepratel) => {
    if (!window.confirm(`Smazat sadu „${sa.nazev}“? Nepřátelé v bestiáři i žetony na mapách zůstanou.`)) return;
    setStul((x) => (x ? { ...x, sadyNepratel: (x.sadyNepratel ?? []).filter((q) => q.id !== sa.id) } : x));
    try {
      await api.smazatSadu(id, sa.id);
    } catch (e) {
      chyba('Sadu se nepodařilo smazat', e);
    }
    pollRef.current?.obnovit();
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

  if (faze === 'pin') return chcePrihlaseni() ? <PrihlaseniVyzva onOk={() => setPokus((p) => p + 1)} /> : <PinObrazovka onHotovo={() => setPokus((p) => p + 1)} />;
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
  // portrét bestie (nebo fotka uloženého nepřítele) a jeho ukázání na TV jako handout
  const obrazekNaTv = zdroj ? obrazekProTv(zdroj.zaklad, zdroj.nepritel?.obrazek) : null;
  const naTvHandout = stul.stav.handout;
  const naTvTed = Boolean(obrazekNaTv && naTvHandout.viditelny && naTvHandout.id == null && naTvHandout.obrazek?.url === obrazekNaTv);
  const prepnoutNaTv = async () => {
    if (!zdroj || !obrazekNaTv) return;
    const handout = naTvTed
      ? { id: null, viditelny: false, obrazek: naTvHandout.obrazek ?? null }
      : { id: null, viditelny: true, obrazek: { url: obrazekNaTv, nazev: zdroj.nepritel?.nazev ?? zdroj.staty.nazev } };
    setStul((x) => (x ? { ...x, stav: { ...x.stav, handout } } : x));
    try {
      await api.zmenitStav(id, { handout });
    } catch (e) {
      chyba('Nepodařilo se ukázat obrázek na TV', e);
    }
  };

  return (
    <div className="bs">
      <HorniLista
        id={id}
        nazev={stul.nazev}
        aktivni="bestiar"
        vpravo={
          <span className="bs-vpravo">
            <button type="button" className="me-tl male zlate" onClick={() => vlastni()} title="Vytvořit nepřítele od nuly ve formuláři statbloku" aria-label="Vlastní nepřítel">
              <Ikona jmeno="plus" velikost={15} /> Vlastní nepřítel
            </button>
            <Tip nadpis="Vlastní nepřítel">
              Vlastní nepřítel je statblok, který si napíšeš sám (nebo upravíš z SRD): životy, obrana, útoky, schopnosti. Uloží se do dobrodružství a objeví se v paletě mapového editoru.
            </Tip>
          </span>
        }
      />

      {/* ------------------------------------------------ levý sloupec: záložky */}
      <aside className="bs-levy">
        <div className="bs-zalozky" role="tablist" aria-label="Část bestiáře">
          {([
            ['srd', 'Bestiář', vse ? String(vse.length) : '', 'Nestvůry ze SRD 5.2, SRD 5.1 a otevřených knih (stvůry severu a Podtemna): vyber, uprav a přidej do dobrodružství'],
            ['nepratele', 'Nepřátelé dobrodružství', String(nepratele.length), 'Nepřátelé uložení v tomto dobrodružství, které najdeš v paletě mapového editoru'],
            ['sady', 'Sady', String((stul.sadyNepratel ?? []).length), 'Skupiny nepřátel, které rozestavíš na mapu jedním přetažením'],
          ] as [Zalozka, string, string, string][]).map(([k, t, n, popis]) => (
            <button key={k} type="button" role="tab" aria-selected={zalozka === k} className={zalozka === k ? 'aktivni' : ''} onClick={() => setZalozka(k)} title={popis}>
              <span className="bs-zalozka-text">{t}</span>
              {n !== '' && <span className="me-pocet">{n}</span>}
            </button>
          ))}
        </div>

        {zalozka === 'srd' && (
          <>
            <div className="bs-hledani">
              <label className="me-kn-hledat">
                <Ikona jmeno="hledat" velikost={15} />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Hledat česky i anglicky (goblin, drak, dragon…)" aria-label="Hledat nestvůru" autoFocus />
              </label>
              <div className="bs-chipy" role="group" aria-label="Prostředí">
                {PROSTREDI.map(([k, t, popis]) => (
                  <button key={k || 'vse'} type="button" className={`bs-chip ${prostredi === k ? 'aktivni' : ''}`} aria-pressed={prostredi === k} title={popis} onClick={() => setProstredi(k)}>
                    {t}
                    {k && vse ? <small>{vse.filter((b) => (b.prostredi ?? []).includes(k)).length}</small> : null}
                  </button>
                ))}
              </div>
              <div className="bs-filtry">
                <select className="bs-vstup" value={typ} onChange={(e) => setTyp(e.target.value)} aria-label="Typ nestvůry" title="Typ nestvůry">
                  <option value="">Všechny typy</option>
                  {typy.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
                <select className="bs-vstup" value={velikost} onChange={(e) => setVelikost(e.target.value)} aria-label="Velikost" title="Velikost nestvůry">
                  <option value="">Všechny velikosti</option>
                  {velikosti.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
                <span className="bs-cr-filtr">
                  <span>CR</span>
                  <Tip nadpis="CR (úroveň výzvy)">
                    Challenge Rating: hrubé číslo obtížnosti nestvůry. Družina 4 postav úrovně N si typicky poradí s nestvůrou CR kolem N (méně než 1 = slabý tvor, ½ a ¼ jsou běžní goblini a vlci). Součet XP z CR pak porovnáš s rozpočtem střetnutí v generátoru.
                  </Tip>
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
              <div className="bs-pocet-radek">
                <small className="bs-pocet">{vysledky ? `${vysledky.length} ${vysledky.length === 1 ? 'nestvůra' : vysledky.length >= 2 && vysledky.length <= 4 ? 'nestvůry' : 'nestvůr'} · SRD 5.2/5.1 a OGL zdroje` : 'Načítám…'}</small>
                {filtruji && (
                  <button
                    type="button"
                    className="bs-zrusit-filtry"
                    onClick={() => {
                      setQ('');
                      setTyp('');
                      setVelikost('');
                      setProstredi('');
                      setCrOd('');
                      setCrDo('');
                    }}
                  >
                    Zrušit filtry
                  </button>
                )}
              </div>
            </div>
            <div className="bs-vysledky">
              {chybaHledani && <p className="me-chyba-text">{chybaHledani}</p>}
              {vysledky?.map((b) => (
                <button key={b.klic} type="button" className={`bs-bestie ${vybranaKlic === b.klic ? 'aktivni' : ''}`} onClick={() => void vybratBestii(b.klic)}>
                  {ilustraceBestie(b.klic) ? (
                    <img className="bs-bestie-zeton" src={ilustraceBestie(b.klic)!.zeton} alt="" loading="lazy" />
                  ) : (
                    <span className="bs-bestie-zeton prazdny" aria-hidden="true" />
                  )}
                  <span className="bs-cr" title="CR – úroveň výzvy">{crText(b.cr)}</span>
                  <span className="bs-bestie-text">
                    <b>
                      {b.nazevCz || b.nazev}
                      {b.zdrojKlic && STITKY_ZDROJU[b.zdrojKlic] && (
                        <span className="bs-zdroj-stitek" title={`${b.zdroj} · ${b.licence}`}>
                          {STITKY_ZDROJU[b.zdrojKlic]}
                        </span>
                      )}
                    </b>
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
              {vysledky && !vysledky.length && (
                <div className="bs-prazdno">
                  <p>Nic nenalezeno. Zkus jiný název (česky nebo anglicky, diakritika nevadí), nebo zruš filtry.</p>
                  {filtruji && (
                    <button
                      type="button"
                      className="me-tl male"
                      onClick={() => {
                        setQ('');
                        setTyp('');
                        setVelikost('');
                      setProstredi('');
                        setCrOd('');
                        setCrDo('');
                      }}
                    >
                      Zrušit filtry
                    </button>
                  )}
                </div>
              )}
            </div>
          </>
        )}

        {zalozka === 'nepratele' && (
          <>
            <div className="bs-hledani">
              <p className="bs-vysvetleni">
                Tihle nepřátelé jsou uložení v tomto dobrodružství. V mapovém editoru je přetáhneš z palety na mapu.
                <Tip nadpis="Jak dostat nepřítele na mapu">
                  Tři cesty: 1) v mapovém editoru přetáhni nepřítele z palety vlevo na mapu, 2) složte je do sady a přetáhni celou sadu, 3) generátor dungeonů je rozmístí po místnostech sám.
                </Tip>
              </p>
              {nepratele.length > 5 && (
                <label className="me-kn-hledat">
                  <Ikona jmeno="hledat" velikost={15} />
                  <input value={hledatNepratele} onChange={(e) => setHledatNepratele(e.target.value)} placeholder="Hledat mezi nepřáteli…" aria-label="Hledat mezi nepřáteli dobrodružství" />
                </label>
              )}
            </div>
            <div className="bs-vysledky bs-nepratele">
              {!nepratele.length && (
                <div className="bs-prazdno">
                  <p>Zatím tu nejsou žádní nepřátelé. Vyber nestvůru v záložce Bestiář SRD a přidej ji, nebo si vytvoř vlastního.</p>
                  <div className="bs-prazdno-tl">
                    <button type="button" className="me-tl male zlate" onClick={() => setZalozka('srd')}>
                      Procházet bestiář SRD
                    </button>
                    <button type="button" className="me-tl male" onClick={() => vlastni()}>
                      Vlastní nepřítel
                    </button>
                  </div>
                </div>
              )}
              {nepratele
                .filter((n) => !hledatNepratele.trim() || bezDiakritiky(n.nazev).includes(bezDiakritiky(hledatNepratele.trim())))
                .map((n) => {
                  const aktivni = (rezim.typ === 'nahled' && rezim.zdroj.nepritel?.id === n.id) || koncept?.id === n.id;
                  return (
                    <div key={n.id} className={`bs-nepritel ${aktivni ? 'aktivni' : ''}`} onClick={() => ukazatNepritele(n)} role="button" tabIndex={0} aria-label={`Ukázat statblok: ${n.nazev}`} onKeyDown={(e) => e.key === 'Enter' && ukazatNepritele(n)}>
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
                        <button type="button" title="Upravit" aria-label={`Upravit ${n.nazev}`} onClick={() => upravitNepritele(n)}>
                          <Ikona jmeno="tuzka" velikost={14} />
                        </button>
                        <button type="button" title="Duplikovat" aria-label={`Duplikovat ${n.nazev}`} onClick={() => void duplikovat(n)}>
                          <Ikona jmeno="kopie" velikost={14} />
                        </button>
                        <button type="button" title={mazani === n.id ? 'Klikni znovu pro smazání' : 'Smazat'} aria-label={`Smazat ${n.nazev}`} className={`nebezpecne ${mazani === n.id ? 'potvrdit' : ''}`} onClick={() => void smazat(n)}>
                          {mazani === n.id ? 'Smazat?' : <Ikona jmeno="kos" velikost={14} />}
                        </button>
                      </span>
                    </div>
                  );
                })}
            </div>
            <p className="bs-pravy-pozn">
              Na mapu je dostaneš v <a href={`/mapa/${id}`}>mapovém editoru</a>, v paletě vlevo, sekce „Nepřátelé dobrodružství“.
            </p>
          </>
        )}

        {zalozka === 'sady' && (
          <>
            <div className="bs-hledani">
              <p className="bs-vysvetleni">
                Sada je skupina nepřátel (např. 4 goblini a šéf).
                <Tip nadpis="Sady nepřátel">
                  Sadu přetáhneš na mapu jedním tahem a nepřátelé se sami rozestaví kolem místa puštění, očíslovaní a se životy. Sestavuje se z nepřátel dobrodružství, takže je nejdřív přidej.
                </Tip>
              </p>
              <button type="button" className="me-tl male zlate" disabled={!nepratele.length} onClick={() => setSadaDialog({ sada: null })} title={nepratele.length ? 'Poskládat novou sadu' : 'Nejdřív přidej nepřátele do dobrodružství'}>
                <Ikona jmeno="plus" velikost={14} /> Nová sada
              </button>
            </div>
            <div className="bs-vysledky">
              {!(stul.sadyNepratel ?? []).length && (
                <div className="bs-prazdno">
                  <p>{nepratele.length ? 'Zatím žádná sada. Poskládej první, např. „Goblinská hlídka“.' : 'Sady se skládají z nepřátel dobrodružství. Nejdřív nějaké přidej.'}</p>
                  {!nepratele.length && (
                    <button type="button" className="me-tl male zlate" onClick={() => setZalozka('srd')}>
                      Procházet bestiář SRD
                    </button>
                  )}
                </div>
              )}
              {(stul.sadyNepratel ?? []).map((sa) => (
                <div key={sa.id} className="bs-nepritel">
                  <span className="me-sada-odznak" title="Počet nepřátel v sadě">{pocetVSade(sa)}</span>
                  <span className="bs-nepritel-text">
                    <b title={sa.nazev}>{sa.nazev}</b>
                    <small>{popisSady(sa, nepratele) || 'prázdná sada'}</small>
                  </span>
                  <span className="bs-nepritel-akce" style={{ opacity: 1 }}>
                    <button type="button" title="Upravit sadu" aria-label={`Upravit sadu ${sa.nazev}`} onClick={() => setSadaDialog({ sada: sa })}>
                      <Ikona jmeno="tuzka" velikost={14} />
                    </button>
                    <button type="button" title="Smazat sadu" aria-label={`Smazat sadu ${sa.nazev}`} className="nebezpecne" onClick={() => void smazatSadu(sa)}>
                      <Ikona jmeno="kos" velikost={14} />
                    </button>
                  </span>
                </div>
              ))}
            </div>
            <p className="bs-pravy-pozn">
              Sady rozestavíš na mapu v <a href={`/mapa/${id}`}>mapovém editoru</a>, v palete vlevo, sekce „Sady nepřátel“.
            </p>
          </>
        )}
      </aside>

      {/* ------------------------------------------------ střed */}
      <main className="bs-stred">
        {nacitamBestii && <div className="bs-nacitani" />}
        {rezim.typ === 'prazdny' && (
          <div className="bs-uvitani">
            <Ikona jmeno="bestiar" velikost={44} />
            <h2>Nepřátelé pro tvé dobrodružství</h2>
            <p>Vyber vlevo nestvůru ze SRD 5.2 a přidej ji do dobrodružství – tak jak je, nebo jako slabší či silnější variantu. Můžeš si vytvořit i úplně vlastního nepřítele.</p>
            <p>
              Uložené nepřátele najdeš v záložce „Nepřátelé dobrodružství“. Na mapu se dostanou třemi cestami: přetažením z palety v <a href={`/mapa/${id}`}>mapovém editoru</a>, jako sada (skupina nepřátel najednou), nebo je do dungeonu rozmístí <a href={`/generator/${id}`}>generátor</a>.
            </p>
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
                <button type="button" className="me-tl" onClick={() => { setAktMapy(true); setFotka({ nepritel: zdroj.nepritel! }); }} title="Nahrát fotku z disku nebo galerie a udělat z ní žeton nepřítele">
                  📷 Nahrát fotku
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
            <Tip nadpis="Slabší a silnější varianta">
              Přepočítá životy, obranu, útoky a CR nestvůry nahoru či dolů, aby seděla družině (mírně = zhruba o stupeň, výrazně = o víc). Původní statblok se nemění, vznikne nový nepřítel s rozdílem vypsaným v tabulce.
            </Tip>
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
            onFotka={() => { setAktMapy(true); setFotka({ koncept: true }); }}
            aktMapy={aktMapy}
            onAktMapy={setAktMapy}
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
            {obrazekNaTv && (
              <figure className="bs-portret">
                <img src={obrazekNaTv} alt={zdroj.staty.nazev} />
                <figcaption>
                  <button type="button" className={`me-tl ${naTvTed ? 'aktivni' : ''}`} onClick={() => void prepnoutNaTv()} disabled={!stul}>
                    📺 {naTvTed ? 'Skrýt z TV' : 'Ukázat na TV'}
                  </button>
                </figcaption>
              </figure>
            )}
            <Statblok staty={rezim.typ === 'varianta' && koncept ? { ...koncept.staty, nazev: koncept.nazev } : zdroj.staty} zmeneno={zmeneno} />
            {zdroj.bestie && rezim.typ === 'nahled' && (
              <p className="bs-licence">
                Zdroj: {zdroj.bestie.zdroj} · Licence: {zdroj.bestie.licence}
                {(zdroj.bestie.prostredi ?? []).length > 0 && ` · ${(zdroj.bestie.prostredi ?? []).map((p) => (p === 'sever' ? 'Sever' : p === 'podtemno' ? 'Podtemno' : p)).join(', ')}`}
                {' · '}
                <a href="/navod#licence" target="_blank" rel="noopener">Licence a zdroje</a>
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

      {fotka && stul && (
        <TvurceZetonuOkno
          id={id}
          nazev={'nepritel' in fotka ? fotka.nepritel.nazev : koncept?.nazev || 'Nepřítel'}
          kategorie={'nepritel' in fotka ? fotka.nepritel.kategorie : koncept?.kategorie ?? 'nepritel'}
          upravitNazev
          nadpis="Fotka nepřítele"
          napoveda="Nahraj fotku nebo obrázek nepřítele, posuň ho a přibliž do kruhu. Výchozí je červený prsten; pro velké nestvůry můžeš zvolit i „Čtverec / původní tvar“."
          dobrodruzstvi={obrazkyZDobrodruzstvi(stul)}
          potvrdit={'nepritel' in fotka ? 'Uložit fotku nepříteli' : 'Použít jako obrázek'}
          dodatek={
            'nepritel' in fotka ? (
              <label>
                <input type="checkbox" checked={aktMapy} onChange={(e) => setAktMapy(e.target.checked)} />
                <span>Aktualizovat žetony tohoto nepřítele na všech mapách dobrodružství</span>
              </label>
            ) : undefined
          }
          onChyba={chyba}
          onZavrit={() => setFotka(null)}
          onHotovo={async (url, _puvodni, z) => {
            if ('nepritel' in fotka) await fotkaNepritele(fotka.nepritel, url, z);
            else {
              zetonDoPalety(z);
              setKoncept((k) => (k ? { ...k, obrazek: url } : k));
              hlaska('Fotka nastavena. Uložením nepřítele se projeví v paletě žetonů.');
            }
          }}
        />
      )}
      {knihovna && <KnihovnaDialog titulek="Žeton z knihovny" druhy={['zeton']} sKategorii onPridat={zKnihovny} onZavrit={() => setKnihovna(false)} />}
      {sadaDialog && <SadaDialog sada={sadaDialog.sada} nepratele={nepratele} onUlozit={ulozitSadu} onZavrit={() => setSadaDialog(null)} />}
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
  onFotka,
  aktMapy,
  onAktMapy,
  onKnihovna,
  onUlozit,
}: {
  koncept: Koncept;
  stul: Stul;
  ukladam: boolean;
  onZmena: (z: Partial<Koncept>) => void;
  onFotka: () => void;
  aktMapy: boolean;
  onAktMapy: (v: boolean) => void;
  onKnihovna: () => void;
  onUlozit: () => void;
}) {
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
        <button type="button" className="me-tl male zlate" onClick={onFotka} title="Nahrát fotku z disku nebo galerie a udělat z ní žeton">
          📷 Nahrát fotku
        </button>
        <button type="button" className="me-tl male" onClick={onKnihovna}>
          <Ikona jmeno="kniha" velikost={14} /> Knihovna
        </button>
        {koncept.obrazek && (
          <button type="button" className="me-tl male" onClick={() => onZmena({ obrazek: null })}>
            Bez obrázku
          </button>
        )}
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
      {koncept.id != null && (
        <label className="bs-aktmapy">
          <input type="checkbox" checked={aktMapy} onChange={(e) => onAktMapy(e.target.checked)} /> Po uložení aktualizovat žetony tohoto nepřítele na všech mapách dobrodružství (když se změnil obrázek)
        </label>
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
