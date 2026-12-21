import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, ChybaApi, ulozitPin } from '../api';
import type { Handout, KartaNastenky, NitNastenky, Npc, Scena, Stul } from '../types';
import Deska from '../nastenka/Deska';
import NastenkaZobrazeni from '../nastenka/NastenkaZobrazeni';
import { Ikona } from '../mapa/Ikony';
import HorniLista from '../spolecne/HorniLista';
import Tip from '../spolecne/Tip';
import { BARVY_PINU, SIRKA_DESKY, VYSKA_DESKY, korkStyl, noveId, obalkaKaret, pohledPro } from '../nastenka/konstanty';
import '../nastenka/nastenka.css';
import { chcePrihlaseni } from '../api';
import { PrihlaseniVyzva } from '../spolecne/Prihlaseni';

type Faze = 'nacitani' | 'ok' | 'pin' | 'nenalezeno' | 'chyba';
type Ulozeni = 'ulozeno' | 'ukladam' | 'chyba';
interface Data { karty: KartaNastenky[]; nite: NitNastenky[] }
interface Pohled { x: number; y: number; k: number }
type Dialog = null | 'npc' | 'handouty' | 'url';

const MIN_K = 0.15;
const MAX_K = 3;

type Gesto =
  | { typ: 'karta'; id: string; sx: number; sy: number; ox: number; oy: number; pohyb: boolean }
  | { typ: 'nit'; id: string; sx: number; sy: number; pohyb: boolean }
  | { typ: 'pan'; sx: number; sy: number; pohled: Pohled; pohyb: boolean }
  | { typ: 'stipnuti'; d0: number; pohled: Pohled; mx: number; my: number }
  | null;

export default function Nastenka({ id }: { id: string }) {
  const [faze, setFaze] = useState<Faze>('nacitani');
  const [pokus, setPokus] = useState(0);
  const [stul, setStul] = useState<Stul | null>(null);
  const [data, setData] = useState<Data>({ karty: [], nite: [] });
  const dataRef = useRef<Data>(data);
  const historie = useRef<Data[]>([]);
  const [pocetHistorie, setPocetHistorie] = useState(0);
  const [zmeny, setZmeny] = useState(0);
  const zmenyRef = useRef(0);
  const ulozenoZmeny = useRef(0);
  const verzeRef = useRef(0);
  const bezi = useRef(false);
  const [stavUlozeni, setStavUlozeni] = useState<Ulozeni>('ulozeno');
  const [vybranaKarta, setVybranaKarta] = useState<string | null>(null);
  const [vybranaNit, setVybranaNit] = useState<string | null>(null);
  const [spojovani, setSpojovani] = useState(false);
  const [spojZ, setSpojZ] = useState<string | null>(null);
  const [barvaNite, setBarvaNite] = useState(BARVY_PINU[0].barva);
  const [jenVerejne, setJenVerejne] = useState(false);
  const [menuPridat, setMenuPridat] = useState(false);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [pohled, setPohled] = useState<Pohled>({ x: 0, y: 0, k: 0.5 });
  const pohledRef = useRef(pohled);
  const vpRef = useRef<HTMLDivElement>(null);
  const gesto = useRef<Gesto>(null);
  const body = useRef(new Map<number, { x: number; y: number }>());
  /** Co se naposledy upravovalo ve formuláři (kvůli sloučení psaní do jednoho kroku Zpět). */
  const upravaZaznam = useRef<string | null>(null);
  const prvniPohled = useRef(true);
  const [tv, setTv] = useState(false);

  dataRef.current = data;
  pohledRef.current = pohled;

  /* ------------------------------------------------------------ úpravy dat */
  const upravit = useCallback((fn: (d: Data) => Data, zaznam = true) => {
    const stary = dataRef.current;
    const novy = fn(stary);
    if (novy === stary) return;
    if (zaznam) {
      historie.current.push(stary);
      if (historie.current.length > 20) historie.current.shift();
      setPocetHistorie(historie.current.length);
    }
    dataRef.current = novy;
    setData(novy);
    zmenyRef.current += 1;
    setZmeny(zmenyRef.current);
    setStavUlozeni('ukladam');
  }, []);

  const zpet = useCallback(() => {
    const p = historie.current.pop();
    setPocetHistorie(historie.current.length);
    if (!p) return;
    dataRef.current = p;
    setData(p);
    zmenyRef.current += 1;
    setZmeny(zmenyRef.current);
    setStavUlozeni('ukladam');
    setVybranaKarta((v) => (v && p.karty.some((k) => k.id === v) ? v : null));
    setVybranaNit((v) => (v && p.nite.some((n) => n.id === v) ? v : null));
  }, []);

  /* ------------------------------------------------------------ načtení */
  useEffect(() => {
    let zruseno = false;
    setFaze('nacitani');
    (async () => {
      try {
        const [s, n] = await Promise.all([api.stul(id), api.nastenka(id)]);
        if (zruseno) return;
        setStul(s);
        setTv(Boolean(s.stav.nastenka?.viditelna));
        const d = { karty: Array.isArray(n.karty) ? n.karty : [], nite: Array.isArray(n.nite) ? n.nite : [] };
        dataRef.current = d;
        setData(d);
        historie.current = [];
        setPocetHistorie(0);
        verzeRef.current = n.verze;
        ulozenoZmeny.current = zmenyRef.current;
        setFaze('ok');
      } catch (e) {
        if (zruseno) return;
        if (e instanceof ChybaApi && e.status === 401) setFaze('pin');
        else if (e instanceof ChybaApi && e.status === 404) setFaze('nenalezeno');
        else setFaze('chyba');
      }
    })();
    return () => { zruseno = true; };
  }, [id, pokus]);

  /* ------------------------------------------------------------ ukládání (debounce 600 ms) */
  const ulozit = useCallback(async () => {
    if (bezi.current) return;
    bezi.current = true;
    try {
      while (ulozenoZmeny.current !== zmenyRef.current) {
        const poslano = zmenyRef.current;
        const d = dataRef.current;
        setStavUlozeni('ukladam');
        try {
          const r = await api.ulozitNastenku(id, { karty: d.karty, nite: d.nite });
          verzeRef.current = r.verze;
          ulozenoZmeny.current = poslano;
        } catch (err) {
          console.warn('Uložení nástěnky selhalo', err);
          setStavUlozeni('chyba');
          return;
        }
      }
      setStavUlozeni('ulozeno');
    } finally {
      bezi.current = false;
    }
  }, [id]);

  useEffect(() => {
    if (zmeny === ulozenoZmeny.current) return;
    const t = setTimeout(() => void ulozit(), 600);
    return () => clearTimeout(t);
  }, [zmeny, ulozit]);

  /* ------------------------------------------------------------ polling každých 5 s (jen když se needituje) */
  useEffect(() => {
    if (faze !== 'ok') return;
    let tik = 0;
    const t = setInterval(async () => {
      const a = document.activeElement;
      const pise = a instanceof HTMLInputElement || a instanceof HTMLTextAreaElement;
      if (gesto.current || bezi.current || pise || zmenyRef.current !== ulozenoZmeny.current) return;
      tik += 1;
      try {
        const n = await api.nastenka(id);
        if (gesto.current || bezi.current || zmenyRef.current !== ulozenoZmeny.current) return;
        if (n.verze !== verzeRef.current) {
          verzeRef.current = n.verze;
          const d = { karty: n.karty ?? [], nite: n.nite ?? [] };
          dataRef.current = d;
          setData(d);
          setVybranaKarta((v) => (v && d.karty.some((k) => k.id === v) ? v : null));
          setVybranaNit((v) => (v && d.nite.some((x) => x.id === v) ? v : null));
        }
        if (tik % 3 === 0) {
          const s = await api.stul(id);
          setStul(s);
          setTv(Boolean(s.stav.nastenka?.viditelna));
        }
      } catch {
        /* příští pokus za 5 s */
      }
    }, 5000);
    return () => clearInterval(t);
  }, [faze, id]);

  /* ------------------------------------------------------------ pohled: přizpůsobit, zoom */
  const prizpusobit = useCallback(() => {
    const vp = vpRef.current;
    if (!vp) return;
    const karty = dataRef.current.karty;
    const obal = karty.length ? obalkaKaret(karty, 80) : { x: -40, y: -40, w: SIRKA_DESKY + 80, h: VYSKA_DESKY + 80 };
    setPohled(pohledPro(obal, vp.clientWidth, vp.clientHeight, 1.4));
  }, []);

  useEffect(() => {
    if (faze === 'ok' && prvniPohled.current) {
      prvniPohled.current = false;
      prizpusobit();
    }
  }, [faze, prizpusobit]);

  const zoomKolem = useCallback((cx: number, cy: number, faktor: number) => {
    setPohled((p) => {
      const k = Math.min(MAX_K, Math.max(MIN_K, p.k * faktor));
      const f = k / p.k;
      return { k, x: cx - (cx - p.x) * f, y: cy - (cy - p.y) * f };
    });
  }, []);

  useEffect(() => {
    const vp = vpRef.current;
    if (!vp || faze !== 'ok') return;
    const kolecko = (e: WheelEvent) => {
      e.preventDefault();
      const r = vp.getBoundingClientRect();
      zoomKolem(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)));
    };
    vp.addEventListener('wheel', kolecko, { passive: false });
    return () => vp.removeEventListener('wheel', kolecko);
  }, [faze, zoomKolem]);

  const stredPohledu = () => {
    const vp = vpRef.current;
    const p = pohledRef.current;
    if (!vp) return { x: SIRKA_DESKY / 2, y: VYSKA_DESKY / 2 };
    return { x: (vp.clientWidth / 2 - p.x) / p.k, y: (vp.clientHeight / 2 - p.y) / p.k };
  };

  /* ------------------------------------------------------------ karty a nitě */
  const pridatKartu = (c: Partial<KartaNastenky> & Pick<KartaNastenky, 'typ'>, otevrit = true) => {
    const s = stredPohledu();
    const n = dataRef.current.karty.length;
    const k: KartaNastenky = {
      id: noveId('k'),
      x: Math.round(Math.min(SIRKA_DESKY - 120, Math.max(120, s.x + ((n % 5) - 2) * 34))),
      y: Math.round(Math.min(VYSKA_DESKY - 100, Math.max(100, s.y + ((n % 4) - 1.5) * 34))),
      ref: null,
      nadpis: '',
      text: '',
      obrazek: null,
      barva: BARVY_PINU[0].barva,
      verejna: false,
      ...c,
    };
    upravit((d) => ({ ...d, karty: [...d.karty, k] }));
    if (otevrit) {
      setVybranaNit(null);
      setVybranaKarta(k.id);
      upravaZaznam.current = k.id;
    }
    return k;
  };

  const zmenitKartu = (kid: string, zmena: Partial<KartaNastenky>) => {
    const novaUprava = upravaZaznam.current !== kid;
    upravaZaznam.current = kid;
    upravit((d) => ({ ...d, karty: d.karty.map((k) => (k.id === kid ? { ...k, ...zmena } : k)) }), novaUprava);
  };

  const smazatKartu = (kid: string) => {
    upravit((d) => ({
      karty: d.karty.filter((k) => k.id !== kid),
      nite: d.nite.filter((n) => n.od !== kid && n.do !== kid),
    }));
    setVybranaKarta(null);
  };

  const duplikovat = (kid: string) => {
    const k = dataRef.current.karty.find((x) => x.id === kid);
    if (!k) return;
    const kopie = { ...k, id: noveId('k'), x: Math.min(SIRKA_DESKY - 120, k.x + 40), y: Math.min(VYSKA_DESKY - 100, k.y + 40) };
    upravit((d) => ({ ...d, karty: [...d.karty, kopie] }));
    setVybranaKarta(kopie.id);
    upravaZaznam.current = kopie.id;
  };

  const zmenitNit = (nid: string, zmena: Partial<NitNastenky>) => {
    const klic = `nit:${nid}`;
    const novaUprava = upravaZaznam.current !== klic;
    upravaZaznam.current = klic;
    upravit((d) => ({ ...d, nite: d.nite.map((n) => (n.id === nid ? { ...n, ...zmena } : n)) }), novaUprava);
  };

  const smazatNit = (nid: string) => {
    upravit((d) => ({ ...d, nite: d.nite.filter((n) => n.id !== nid) }));
    setVybranaNit(null);
  };

  const propojit = (a: string, b: string) => {
    if (a === b) return;
    const jiz = dataRef.current.nite.find((n) => (n.od === a && n.do === b) || (n.od === b && n.do === a));
    if (jiz) {
      setVybranaKarta(null);
      setVybranaNit(jiz.id);
      return;
    }
    const nit: NitNastenky = { id: noveId('n'), od: a, do: b, barva: barvaNite, popis: '' };
    upravit((d) => ({ ...d, nite: [...d.nite, nit] }));
    setVybranaKarta(null);
    setVybranaNit(nit.id);
    upravaZaznam.current = `nit:${nit.id}`;
  };

  const klepnutiNaKartu = (kid: string) => {
    if (spojovani) {
      if (!spojZ) setSpojZ(kid);
      else {
        propojit(spojZ, kid);
        setSpojZ(null);
      }
      return;
    }
    setVybranaNit(null);
    setVybranaKarta(kid);
    upravaZaznam.current = null;
  };

  const zacitSpojovani = (zKarty?: string) => {
    setSpojovani(true);
    setSpojZ(zKarty ?? null);
    setVybranaKarta(null);
    setVybranaNit(null);
  };
  const skoncitSpojovani = () => {
    setSpojovani(false);
    setSpojZ(null);
  };

  /* ------------------------------------------------------------ gesta (táhnutí karet, posun, štípnutí) */
  const bodVp = (e: { clientX: number; clientY: number }) => {
    const r = vpRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const onDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('.nn-ovladani')) return;
    const vp = vpRef.current!;
    vp.setPointerCapture(e.pointerId);
    const p = bodVp(e);
    body.current.set(e.pointerId, p);
    setMenuPridat(false);
    if (body.current.size >= 2) {
      const [a, b] = [...body.current.values()];
      gesto.current = { typ: 'stipnuti', d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, pohled: pohledRef.current, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
      return;
    }
    const el = e.target as Element;
    const kEl = el.closest('[data-karta-id]');
    const nEl = el.closest('[data-nit-id]');
    if (kEl) {
      const kid = kEl.getAttribute('data-karta-id')!;
      const k = dataRef.current.karty.find((x) => x.id === kid);
      if (k) gesto.current = { typ: 'karta', id: kid, sx: p.x, sy: p.y, ox: k.x, oy: k.y, pohyb: false };
    } else if (nEl && !spojovani) {
      gesto.current = { typ: 'nit', id: nEl.getAttribute('data-nit-id')!, sx: p.x, sy: p.y, pohyb: false };
    } else {
      gesto.current = { typ: 'pan', sx: p.x, sy: p.y, pohled: pohledRef.current, pohyb: false };
    }
  };

  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!body.current.has(e.pointerId)) return;
    const p = bodVp(e);
    body.current.set(e.pointerId, p);
    const g = gesto.current;
    if (!g) return;
    if (g.typ === 'stipnuti') {
      if (body.current.size < 2) return;
      const [a, b] = [...body.current.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      const k = Math.min(MAX_K, Math.max(MIN_K, g.pohled.k * (d / g.d0)));
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      const bx = (g.mx - g.pohled.x) / g.pohled.k;
      const by = (g.my - g.pohled.y) / g.pohled.k;
      setPohled({ k, x: mx - bx * k, y: my - by * k });
      return;
    }
    const dx = p.x - g.sx;
    const dy = p.y - g.sy;
    if (!g.pohyb && Math.hypot(dx, dy) < 5) return;
    if (g.typ === 'pan') {
      g.pohyb = true;
      setPohled({ ...g.pohled, x: g.pohled.x + dx, y: g.pohled.y + dy });
    } else if (g.typ === 'karta') {
      if (spojovani) return;
      if (!g.pohyb) {
        g.pohyb = true;
        historie.current.push(dataRef.current);
        if (historie.current.length > 20) historie.current.shift();
        setPocetHistorie(historie.current.length);
        setVybranaNit(null);
        setVybranaKarta(g.id);
        upravaZaznam.current = null;
      }
      const k = pohledRef.current.k;
      const x = Math.round(Math.min(SIRKA_DESKY, Math.max(0, g.ox + dx / k)));
      const y = Math.round(Math.min(VYSKA_DESKY, Math.max(0, g.oy + dy / k)));
      upravit((d) => ({ ...d, karty: d.karty.map((c) => (c.id === g.id ? { ...c, x, y } : c)) }), false);
    } else {
      g.pohyb = true;
    }
  };

  const onUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = gesto.current;
    body.current.delete(e.pointerId);
    if (g?.typ === 'stipnuti') {
      if (body.current.size === 0) gesto.current = null;
      else {
        // zbývající prst už nic netáhne
        gesto.current = { typ: 'pan', sx: -1e9, sy: -1e9, pohled: pohledRef.current, pohyb: true };
        body.current.clear();
      }
      return;
    }
    gesto.current = null;
    if (!g || g.pohyb) return;
    if (g.typ === 'karta') klepnutiNaKartu(g.id);
    else if (g.typ === 'nit') {
      setVybranaKarta(null);
      setVybranaNit(g.id);
      upravaZaznam.current = null;
    } else if (g.typ === 'pan') {
      setVybranaKarta(null);
      setVybranaNit(null);
      if (spojovani) setSpojZ(null);
    }
  };

  const onCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    body.current.delete(e.pointerId);
    gesto.current = null;
  };

  /* ------------------------------------------------------------ klávesy */
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      const a = document.activeElement;
      const pise = a instanceof HTMLInputElement || a instanceof HTMLTextAreaElement;
      if (e.key === 'Escape') {
        if (dialog) setDialog(null);
        else if (spojovani) skoncitSpojovani();
        else {
          setVybranaKarta(null);
          setVybranaNit(null);
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !pise) {
        e.preventDefault();
        zpet();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && !pise) {
        if (vybranaKarta) smazatKartu(vybranaKarta);
        else if (vybranaNit) smazatNit(vybranaNit);
      }
    };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  });

  /* ------------------------------------------------------------ TV */
  const prepnoutTv = async () => {
    const nove = !tv;
    setTv(nove);
    try {
      await api.zmenitStav(id, { nastenka: { viditelna: nove } });
    } catch (err) {
      console.warn('Přepnutí nástěnky na TV selhalo', err);
      setTv(!nove);
    }
  };

  /* ------------------------------------------------------------ odvozené */
  const verejna = useMemo(() => {
    const karty = data.karty.filter((k) => k.verejna);
    const ids = new Set(karty.map((k) => k.id));
    return { karty, nite: data.nite.filter((n) => ids.has(n.od) && ids.has(n.do)) };
  }, [data]);

  const kartaVyb = data.karty.find((k) => k.id === vybranaKarta) ?? null;
  const nitVyb = data.nite.find((n) => n.id === vybranaNit) ?? null;
  const pripnuteNpc = new Set(data.karty.filter((k) => k.typ === 'npc' && k.ref != null).map((k) => k.ref));
  const pripnuteHand = new Set(data.karty.filter((k) => k.typ === 'obrazek' && k.ref != null).map((k) => k.ref));

  /* ------------------------------------------------------------ vykreslení */
  if (faze === 'pin') return chcePrihlaseni() ? <PrihlaseniVyzva onOk={() => setPokus((p) => p + 1)} /> : <PinObrazovka onHotovo={() => setPokus((p) => p + 1)} />;
  if (faze !== 'ok') {
    return (
      <div className="nn-stred">
        {faze === 'nacitani' ? <div className="nn-spinner" /> : (
          <div className="nn-pinkarta">
            <h2>{faze === 'nenalezeno' ? 'Dobrodružství nenalezeno' : 'Nástěnku se nepodařilo načíst'}</h2>
            <div className="nn-radek">
              {faze === 'chyba' && <button type="button" className="nn-tl zlate" onClick={() => setPokus((p) => p + 1)}>Zkusit znovu</button>}
              <a className="nn-tl" href="/">Všechna dobrodružství</a>
            </div>
          </div>
        )}
      </div>
    );
  }

  const stavText = stavUlozeni === 'ulozeno' ? 'Uloženo' : stavUlozeni === 'ukladam' ? 'Ukládám…' : 'Chyba ukládání';

  return (
    <div className="nn-stranka">
      <HorniLista
        id={id}
        nazev={stul?.nazev}
        aktivni="nastenka"
        vpravo={
          <span
            className={`nn-stav ${stavUlozeni}`}
            role={stavUlozeni === 'chyba' ? 'button' : 'status'}
            tabIndex={stavUlozeni === 'chyba' ? 0 : undefined}
            onClick={() => stavUlozeni === 'chyba' && void ulozit()}
            onKeyDown={(e) => e.key === 'Enter' && stavUlozeni === 'chyba' && void ulozit()}
            title={stavUlozeni === 'chyba' ? 'Klepni a zkus znovu' : 'Nástěnka se ukládá sama'}
          >
            {stavText}
          </span>
        }
      />
      <div className="nn-lista nn-ovladani" role="group" aria-label="Nástroje nástěnky">
        <div className="nn-menu-obal">
          <button type="button" className={`nn-tl zlate${menuPridat ? ' aktivni' : ''}`} onClick={() => setMenuPridat((v) => !v)} aria-haspopup="menu" aria-expanded={menuPridat} title="Připnout na nástěnku NPC, místo, stopu, poznámku nebo obrázek">
            <Ikona jmeno="plus" velikost={16} /> <span className="nn-tl-text">Přidat ▾</span>
          </button>
          {menuPridat && (
            <div className="nn-menu">
              <button type="button" onClick={() => { setMenuPridat(false); setDialog('npc'); }}>Z NPC galerie…</button>
              <button type="button" onClick={() => { setMenuPridat(false); setDialog('handouty'); }}>Z handoutů a scén…</button>
              <button type="button" onClick={() => { setMenuPridat(false); pridatKartu({ typ: 'misto', nadpis: 'Nové místo' }); }}>Místo</button>
              <button type="button" onClick={() => { setMenuPridat(false); pridatKartu({ typ: 'stopa', nadpis: 'Nová stopa', barva: BARVY_PINU[3].barva }); }}>Stopa</button>
              <button type="button" onClick={() => { setMenuPridat(false); pridatKartu({ typ: 'text', nadpis: 'Poznámka' }); }}>Volný text</button>
              <button type="button" onClick={() => { setMenuPridat(false); setDialog('url'); }}>Obrázek z URL…</button>
            </div>
          )}
        </div>
        <button type="button" className={`nn-tl${spojovani ? ' aktivni' : ''}`} onClick={() => (spojovani ? skoncitSpojovani() : zacitSpojovani())} title="Propojit dvě karty nití" aria-label="Propojit dvě karty nití">
          <Ikona jmeno="odkaz" velikost={16} /> <span className="nn-tl-text">Propojit</span>
        </button>
        <Tip nadpis="Propojit">Klepni na první kartu a pak na druhou, mezi nimi se napne nit s popiskem („platí mu“, „zná ho“). Barvu niti vybereš v liště dole. Hotovo nebo Esc režim ukončí.</Tip>
        <button type="button" className="nn-tl" onClick={zpet} disabled={pocetHistorie === 0} title="Vrátit poslední změnu (Ctrl+Z)" aria-label="Zpět (Ctrl+Z)">
          <Ikona jmeno="zpet" velikost={16} /> <span className="nn-tl-text">Zpět</span>
        </button>
        <div className="nn-skupina">
          <button type="button" className="nn-tl" onClick={() => { const r = vpRef.current!.getBoundingClientRect(); zoomKolem(r.width / 2, r.height / 2, 1 / 1.25); }} title="Oddálit" aria-label="Oddálit"><Ikona jmeno="minus" velikost={16} /></button>
          <button type="button" className="nn-tl" onClick={() => { const r = vpRef.current!.getBoundingClientRect(); zoomKolem(r.width / 2, r.height / 2, 1.25); }} title="Přiblížit" aria-label="Přiblížit"><Ikona jmeno="plus" velikost={16} /></button>
          <button type="button" className="nn-tl" onClick={prizpusobit} title="Přizpůsobit celou nástěnku oknu" aria-label="Přizpůsobit nástěnku oknu"><Ikona jmeno="prizpusobit" velikost={16} /> <span className="nn-tl-text">Přizpůsobit</span></button>
        </div>
        <button type="button" className={`nn-tl${jenVerejne ? ' aktivni' : ''}`} onClick={() => { setJenVerejne((v) => !v); setVybranaKarta(null); setVybranaNit(null); skoncitSpojovani(); }} title="Ukázat jen to, co vidí hráči" aria-label="Jen veřejné karty (náhled pro hráče)" aria-pressed={jenVerejne}>
          <Ikona jmeno={jenVerejne ? 'oko' : 'okoPreskrtnute'} velikost={16} /> <span className="nn-tl-text">Jen veřejné</span>
        </button>
        <Tip nadpis="Veřejné karty">Každá karta je buď veřejná (vidí ji hráči na TV), nebo jen tvoje. Nit se hráčům ukáže, jen když jsou veřejné obě spojené karty. „Jen veřejné“ ukáže přesně to, co uvidí hráči.</Tip>
        <button type="button" className={`nn-tl${tv ? ' tv-zapnuto' : ''}`} onClick={() => void prepnoutTv()} title="Ukázat veřejnou část nástěnky na TV" aria-label="Ukázat veřejnou část nástěnky na TV" aria-pressed={tv}>
          <Ikona jmeno="tv" velikost={16} /> <span className="nn-tl-text">{tv ? 'Na TV: ukazuje se' : 'Ukázat na TV'}</span>
        </button>
        <Tip nadpis="Ukázat na TV">Zobrazí veřejné karty a nitě na televizi místo aktuální scény. Dalším klepnutím nástěnku z TV schováš.</Tip>
      </div>

      <div className="nn-telo">
        {jenVerejne ? (
          <div className="nn-nahled">
            <NastenkaZobrazeni karty={verejna.karty} nite={verejna.nite} />
            <div className="nn-pilulka">Náhled pro hráče: {verejna.karty.length} karet, {verejna.nite.length} nití</div>
          </div>
        ) : (
          <div
            ref={vpRef}
            className={`nn-viewport${spojovani ? ' spojovani' : ''}`}
            style={korkStyl(pohled.x, pohled.y, pohled.k)}
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onCancel}
          >
            <div className="nn-platno" style={{ transform: `translate(${pohled.x}px, ${pohled.y}px) scale(${pohled.k})` }}>
              <div className="nn-ram" style={{ width: SIRKA_DESKY, height: VYSKA_DESKY }} />
              <Deska karty={data.karty} nite={data.nite} vybranaKarta={vybranaKarta} vybranaNit={vybranaNit} spojZ={spojZ} znacitVerejne />
            </div>
            {data.karty.length === 0 && (
              <div className="nn-prazdno">Nástěnka je prázdná. Přes „Přidat“ připni NPC, místa a stopy a propoj je nití.</div>
            )}
            {spojovani && (
              <div className="nn-pilulka nn-ovladani spoj">
                <span>{spojZ ? 'Vyber druhou kartu' : 'Vyber první kartu'}</span>
                {BARVY_PINU.map((b) => (
                  <button key={b.barva} type="button" className={`nn-vzorek${barvaNite === b.barva ? ' vyb' : ''}`} style={{ background: b.barva }} title={`Nit: ${b.nazev}`} onClick={() => setBarvaNite(b.barva)} />
                ))}
                <button type="button" className="nn-tl male" onClick={skoncitSpojovani}>Hotovo</button>
              </div>
            )}
          </div>
        )}

        {!jenVerejne && kartaVyb && (
          <aside className="nn-panel nn-ovladani">
            <div className="nn-panel-hlava">
              <strong>Karta</strong>
              <button type="button" className="nn-x" onClick={() => setVybranaKarta(null)} aria-label="Zavřít"><Ikona jmeno="zavrit" velikost={16} /></button>
            </div>
            <label className="nn-pole">Nadpis
              <input value={kartaVyb.nadpis} onChange={(e) => zmenitKartu(kartaVyb.id, { nadpis: e.target.value })} />
            </label>
            <label className="nn-pole">Text
              <textarea rows={5} value={kartaVyb.text} onChange={(e) => zmenitKartu(kartaVyb.id, { text: e.target.value })} />
            </label>
            {(kartaVyb.typ === 'obrazek' || kartaVyb.typ === 'npc') && (
              <label className="nn-pole">Obrázek (URL)
                <input value={kartaVyb.obrazek ?? ''} onChange={(e) => zmenitKartu(kartaVyb.id, { obrazek: e.target.value.trim() || null })} placeholder="https://…" />
              </label>
            )}
            <div className="nn-pole">Barva špendlíku
              <div className="nn-vzorky">
                {BARVY_PINU.map((b) => (
                  <button key={b.barva} type="button" className={`nn-vzorek velky${kartaVyb.barva === b.barva ? ' vyb' : ''}`} style={{ background: b.barva }} title={b.nazev} onClick={() => zmenitKartu(kartaVyb.id, { barva: b.barva })} />
                ))}
              </div>
            </div>
            <label className="nn-prepinac">
              <input type="checkbox" checked={kartaVyb.verejna} onChange={(e) => zmenitKartu(kartaVyb.id, { verejna: e.target.checked })} />
              <span>Veřejná (vidí hráči na TV)</span>
            </label>
            <div className="nn-radek">
              <button type="button" className="nn-tl" onClick={() => zacitSpojovani(kartaVyb.id)}><Ikona jmeno="odkaz" velikost={16} /> Propojit odtud</button>
              <button type="button" className="nn-tl" onClick={() => duplikovat(kartaVyb.id)}><Ikona jmeno="kopie" velikost={16} /> Duplikovat</button>
              <button type="button" className="nn-tl nebezpecne" onClick={() => smazatKartu(kartaVyb.id)}><Ikona jmeno="kos" velikost={16} /> Smazat</button>
            </div>
            <p className="nn-napoveda">Veřejná nit se na TV ukáže jen tehdy, když jsou veřejné obě karty, které spojuje.</p>
          </aside>
        )}

        {!jenVerejne && nitVyb && (
          <aside className="nn-panel nn-ovladani">
            <div className="nn-panel-hlava">
              <strong>Nit</strong>
              <button type="button" className="nn-x" onClick={() => setVybranaNit(null)} aria-label="Zavřít"><Ikona jmeno="zavrit" velikost={16} /></button>
            </div>
            <p className="nn-napoveda">
              {data.karty.find((k) => k.id === nitVyb.od)?.nadpis || '?'} — {data.karty.find((k) => k.id === nitVyb.do)?.nadpis || '?'}
            </p>
            <label className="nn-pole">Popisek
              <input value={nitVyb.popis} onChange={(e) => zmenitNit(nitVyb.id, { popis: e.target.value })} placeholder="např. platí mu, zná ho…" />
            </label>
            <div className="nn-pole">Barva niti
              <div className="nn-vzorky">
                {BARVY_PINU.map((b) => (
                  <button key={b.barva} type="button" className={`nn-vzorek velky${nitVyb.barva === b.barva ? ' vyb' : ''}`} style={{ background: b.barva }} title={b.nazev} onClick={() => zmenitNit(nitVyb.id, { barva: b.barva })} />
                ))}
              </div>
            </div>
            <div className="nn-radek">
              <button type="button" className="nn-tl nebezpecne" onClick={() => smazatNit(nitVyb.id)}><Ikona jmeno="kos" velikost={16} /> Smazat nit</button>
            </div>
          </aside>
        )}
      </div>

      {dialog === 'npc' && stul && (
        <VyberDialog nazev="Připnout NPC" onZavrit={() => setDialog(null)} prazdno={stul.npc.length === 0 ? 'V galerii zatím nejsou žádné NPC.' : ''}>
          <div className="nn-mrizka">
            {stul.npc.map((n: Npc) => (
              <button key={n.id} type="button" className={`nn-vyber${pripnuteNpc.has(n.id) ? ' hotovo' : ''}`} onClick={() => pridatKartu({ typ: 'npc', ref: n.id, nadpis: n.jmeno, text: n.vztah, obrazek: n.obrazek }, false)}>
                <span className="nn-vyber-obr">{n.obrazek ? <img src={n.obrazek} alt="" /> : <b>{n.jmeno.slice(0, 1)}</b>}</span>
                <span className="nn-vyber-jmeno">{n.jmeno}</span>
                <span className="nn-vyber-vztah">{n.vztah}</span>
                {pripnuteNpc.has(n.id) && <span className="nn-odznak">Připnuto</span>}
              </button>
            ))}
          </div>
        </VyberDialog>
      )}

      {dialog === 'handouty' && stul && (
        <VyberDialog nazev="Připnout handout nebo scénu" onZavrit={() => setDialog(null)} prazdno={stul.handouty.length + stul.sceny.length === 0 ? 'Zatím nejsou žádné handouty ani scény.' : ''}>
          {stul.handouty.length > 0 && <h4 className="nn-podnadpis">Handouty</h4>}
          <div className="nn-mrizka">
            {stul.handouty.map((h: Handout) => (
              <button key={`h${h.id}`} type="button" className={`nn-vyber${pripnuteHand.has(h.id) ? ' hotovo' : ''}`} onClick={() => pridatKartu({ typ: 'obrazek', ref: h.id, nadpis: h.nazev, text: h.text.slice(0, 140), obrazek: h.url }, false)}>
                <span className="nn-vyber-obr"><img src={h.url} alt="" /></span>
                <span className="nn-vyber-jmeno">{h.nazev}</span>
              </button>
            ))}
          </div>
          {stul.sceny.length > 0 && <h4 className="nn-podnadpis">Scény</h4>}
          <div className="nn-mrizka">
            {stul.sceny.map((s: Scena) => (
              <button key={`s${s.id}`} type="button" className="nn-vyber" onClick={() => pridatKartu({ typ: 'obrazek', ref: null, nadpis: s.nazev, obrazek: s.url }, false)}>
                <span className="nn-vyber-obr"><img src={s.url} alt="" /></span>
                <span className="nn-vyber-jmeno">{s.nazev}</span>
              </button>
            ))}
          </div>
        </VyberDialog>
      )}

      {dialog === 'url' && <UrlDialog onZavrit={() => setDialog(null)} onPridat={(url, nadpis) => { pridatKartu({ typ: 'obrazek', obrazek: url, nadpis }); setDialog(null); }} />}
    </div>
  );
}

function VyberDialog({ nazev, onZavrit, prazdno, children }: { nazev: string; onZavrit: () => void; prazdno: string; children: React.ReactNode }) {
  return (
    <div className="nn-zaves" onPointerDown={onZavrit}>
      <div className="nn-dialog" onPointerDown={(e) => e.stopPropagation()}>
        <div className="nn-panel-hlava">
          <strong>{nazev}</strong>
          <button type="button" className="nn-tl zlate male" onClick={onZavrit}>Hotovo</button>
        </div>
        <div className="nn-dialog-telo">{prazdno ? <p className="nn-napoveda">{prazdno}</p> : children}</div>
      </div>
    </div>
  );
}

function UrlDialog({ onZavrit, onPridat }: { onZavrit: () => void; onPridat: (url: string, nadpis: string) => void }) {
  const [url, setUrl] = useState('');
  const [nadpis, setNadpis] = useState('');
  return (
    <div className="nn-zaves" onPointerDown={onZavrit}>
      <form
        className="nn-dialog uzky"
        onPointerDown={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          if (url.trim()) onPridat(url.trim(), nadpis.trim() || 'Obrázek');
        }}
      >
        <div className="nn-panel-hlava"><strong>Obrázek z URL</strong></div>
        <label className="nn-pole">Adresa obrázku
          <input autoFocus value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" />
        </label>
        <label className="nn-pole">Nadpis
          <input value={nadpis} onChange={(e) => setNadpis(e.target.value)} placeholder="Obrázek" />
        </label>
        <div className="nn-radek">
          <button type="submit" className="nn-tl zlate" disabled={!url.trim()}>Připnout</button>
          <button type="button" className="nn-tl" onClick={onZavrit}>Zrušit</button>
        </div>
      </form>
    </div>
  );
}

function PinObrazovka({ onHotovo }: { onHotovo: () => void }) {
  const [pin, setPin] = useState('');
  return (
    <div className="nn-stred">
      <form
        className="nn-pinkarta"
        onSubmit={(e) => {
          e.preventDefault();
          ulozitPin(pin.trim());
          onHotovo();
        }}
      >
        <h2>Zadej PIN</h2>
        <input className="nn-pin" type="password" inputMode="numeric" autoFocus value={pin} onChange={(e) => setPin(e.target.value)} placeholder="PIN" />
        <div className="nn-radek">
          <button type="submit" className="nn-tl zlate" disabled={!pin.trim()}>Odemknout</button>
        </div>
      </form>
    </div>
  );
}
