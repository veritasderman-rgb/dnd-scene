import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChybaApi, knihovnaFasety, knihovnaOblibena, knihovnaStrana } from '../api';
import type { FasetyKnihovny, FiltrKnihovny, PolozkaKn } from '../api';
import type { DruhKnihovny } from '../types';

export type Razeni = 'nazev' | 'nove' | 'oblibene';

export const RAZENI: { klic: Razeni; popisek: string }[] = [
  { klic: 'nazev', popisek: 'Podle názvu' },
  { klic: 'nove', popisek: 'Nejnovější' },
  { klic: 'oblibene', popisek: 'Oblíbené první' },
];

const STRANKA = 60;

/**
 * Společná logika knihovny (stránka i výběr v ovladači): hledání s odložením, filtry, stránkování,
 * fasety pro chipy, řádky Oblíbené a Naposledy použité a přepínání hvězdičky.
 */
export function useKatalog(druh: DruhKnihovny, opts: { stitek?: string | null; radkyVzdy?: boolean; strana?: number; radek?: number; onChyba?: (e: unknown) => void } = {}) {
  const strana = opts.strana ?? STRANKA;
  const radekPocet = opts.radek ?? 12;
  const [hledej, setHledej] = useState('');
  const [q, setQ] = useState('');
  const [stitek, setStitek] = useState<string | null>(opts.stitek ?? null);
  const [zdroj, setZdroj] = useState<string | null>(null);
  const [oblibene, setOblibene] = useState(false);
  const [razeni, setRazeni] = useState<Razeni>('nazev');
  const [polozky, setPolozky] = useState<PolozkaKn[]>([]);
  const [celkem, setCelkem] = useState(0);
  const [nacitam, setNacitam] = useState(true);
  const [dalsiNacita, setDalsiNacita] = useState(false);
  const [chyba, setChyba] = useState<string | null>(null);
  const [fasety, setFasety] = useState<FasetyKnihovny | null>(null);
  const [oblibeneRadek, setOblibeneRadek] = useState<PolozkaKn[]>([]);
  const [nedavneRadek, setNedavneRadek] = useState<PolozkaKn[]>([]);
  const [pokus, setPokus] = useState(0);
  const [radkyVerze, setRadkyVerze] = useState(0);
  const onChyba = useRef(opts.onChyba);
  onChyba.current = opts.onChyba;
  const druhPred = useRef(druh);

  useEffect(() => {
    const t = setTimeout(() => setQ(hledej.trim()), 250);
    return () => clearTimeout(t);
  }, [hledej]);

  // při změně druhu se filtry vyčistí
  useEffect(() => {
    if (druhPred.current === druh) return;
    druhPred.current = druh;
    setStitek(null);
    setZdroj(null);
    setOblibene(false);
  }, [druh]);

  const filtr: FiltrKnihovny = useMemo(() => ({ druh, q, stitek, zdroj, oblibene, razeni }), [druh, q, stitek, zdroj, oblibene, razeni]);
  const filtrKlic = JSON.stringify(filtr);

  const pripadChyby = useCallback((e: unknown) => {
    if (e instanceof ChybaApi && e.status === 401) onChyba.current?.(e);
    else setChyba(`Nepodařilo se načíst knihovnu${e instanceof Error && e.message ? `: ${e.message}` : ''}`);
  }, []);

  useEffect(() => {
    let zruseno = false;
    setNacitam(true);
    setChyba(null);
    knihovnaStrana(filtr, 0, strana)
      .then((r) => {
        if (zruseno) return;
        setPolozky(r.polozky);
        setCelkem(r.celkem);
        setNacitam(false);
      })
      .catch((e) => {
        if (zruseno) return;
        setNacitam(false);
        pripadChyby(e);
      });
    return () => {
      zruseno = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtrKlic, pokus, strana]);

  useEffect(() => {
    let zruseno = false;
    knihovnaFasety(filtr)
      .then((r) => !zruseno && setFasety(r))
      .catch((err) => console.warn('Filtry knihovny se nepodařilo načíst', err));
    return () => {
      zruseno = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtrKlic, pokus]);

  const domaci = !q && !stitek && !zdroj && !oblibene;
  const radky = !q && !zdroj && !oblibene && (!stitek || Boolean(opts.radkyVzdy));
  useEffect(() => {
    if (!radky) return;
    let zruseno = false;
    knihovnaStrana({ druh, oblibene: true, razeni: 'nazev' }, 0, radekPocet)
      .then((r) => !zruseno && setOblibeneRadek(r.polozky))
      .catch((err) => console.warn('Oblíbené položky knihovny se nepodařilo načíst', err));
    knihovnaStrana({ druh, razeni: 'pouzite' }, 0, radekPocet)
      .then((r) => !zruseno && setNedavneRadek(r.polozky))
      .catch((err) => console.warn('Nedávné položky knihovny se nepodařilo načíst', err));
    return () => {
      zruseno = true;
    };
  }, [druh, radky, radekPocet, radkyVerze, pokus]);

  const dalsi = useCallback(async () => {
    if (dalsiNacita || nacitam || polozky.length >= celkem) return;
    setDalsiNacita(true);
    try {
      const r = await knihovnaStrana(filtr, polozky.length, strana);
      setPolozky((stare) => {
        const ids = new Set(stare.map((p) => p.id));
        return [...stare, ...r.polozky.filter((p) => !ids.has(p.id))];
      });
      setCelkem(r.celkem);
    } catch (e) {
      pripadChyby(e);
    }
    setDalsiNacita(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dalsiNacita, nacitam, polozky.length, celkem, filtrKlic, strana]);

  const prepnoutOblibenou = useCallback(async (p: PolozkaKn) => {
    const nova = !p.oblibena;
    const zmen = (seznam: PolozkaKn[]) => seznam.map((x) => (x.id === p.id ? { ...x, oblibena: nova } : x));
    setPolozky(zmen);
    setNedavneRadek(zmen);
    setOblibeneRadek((r) => (nova ? r : r.filter((x) => x.id !== p.id)));
    try {
      await knihovnaOblibena(p.id, nova);
      setRadkyVerze((v) => v + 1);
      if (oblibene && !nova) setPokus((x) => x + 1);
    } catch (e) {
      const zpet = (seznam: PolozkaKn[]) => seznam.map((x) => (x.id === p.id ? { ...x, oblibena: !nova } : x));
      setPolozky(zpet);
      setNedavneRadek(zpet);
      setRadkyVerze((v) => v + 1);
      onChyba.current?.(e);
    }
  }, [oblibene]);

  const zrusitFiltry = useCallback(() => {
    setHledej('');
    setQ('');
    setStitek(null);
    setZdroj(null);
    setOblibene(false);
  }, []);

  return {
    hledej, setHledej, q, stitek, setStitek, zdroj, setZdroj, oblibene, setOblibene, razeni, setRazeni,
    polozky, celkem, nacitam, dalsiNacita, chyba, fasety, oblibeneRadek, nedavneRadek, domaci, radky,
    dalsi, prepnoutOblibenou, zrusitFiltry, obnovit: () => setPokus((x) => x + 1), obnovitRadky: () => setRadkyVerze((v) => v + 1),
    filtrAktivni: !domaci,
  };
}
