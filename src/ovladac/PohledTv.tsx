import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api';
import type { Mapa, Pohled } from '../types';
import type { Obdelnik } from '../mapa/kamera';
import { napomer } from '../mapa/kamera';
import { polozkaNaTahu } from '../mapa/stavy';
import { haptika, Sekce } from './Komponenty';
import type { Ctx } from './Komponenty';
import './pohled-tv.css';

/** Jak dlouho po vlastní změně nepřebírat výřez ze serveru (ať neskáče zpět). */
const OCHRANA_MS = 2500;
const OBNOVA_MS = 4000;
const ODESILANI_MS = 350;

type Gesto =
  | { typ: 'posun'; id: number; sx: number; sy: number; r0: Obdelnik }
  | { typ: 'stipnuti'; ids: [number, number]; d0: number; cx0: number; cy0: number; r0: Obdelnik };

/**
 * Karta „Pohled na TV“: náhled aktivní mapy s rámečkem toho, co ukazuje televize.
 * Rámeček se táhne prstem, sevřením / roztažením se zvětšuje a zmenšuje.
 */
export default function PohledTv({ c, mapaId }: { c: Ctx; mapaId: number }) {
  const [mapa, setMapa] = useState<Mapa | null>(null);
  const [pohled, setPohledState] = useState<Pohled | null>(null);
  const pohledRef = useRef<Pohled | null>(null);
  const posledniZmena = useRef(0);
  const plochaRef = useRef<HTMLDivElement>(null);
  const prsty = useRef(new Map<number, { x: number; y: number }>());
  const gesto = useRef<Gesto | null>(null);
  const odeslano = useRef({ cas: 0, casovac: 0 as number | ReturnType<typeof setTimeout> });

  const setPohled = (p: Pohled | null) => {
    pohledRef.current = p;
    setPohledState(p);
  };

  // načtení mapy a pravidelná obnova (výřez mohl změnit editor na PC)
  useEffect(() => {
    let zruseno = false;
    const nacist = async () => {
      if (document.hidden || gesto.current) return;
      try {
        const m = await api.mapa(mapaId);
        if (zruseno) return;
        setMapa(m);
        if (Date.now() - posledniZmena.current > OCHRANA_MS) setPohled(m.pohled && m.pohled.sirka > 0 && m.pohled.vyska > 0 ? m.pohled : null);
      } catch {
        /* zkusí se příště */
      }
    };
    setMapa(null);
    void nacist();
    const t = setInterval(nacist, OBNOVA_MS);
    return () => {
      zruseno = true;
      clearInterval(t);
    };
  }, [mapaId]);

  const odeslat = useCallback(
    (p: Pohled | null) => {
      api.zmenitMapu(mapaId, { pohled: p }).catch((e) => c.chyba('Výřez na TV se nepodařilo uložit', e));
    },
    [mapaId, c],
  );

  /** Nastaví výřez; během tažení posílá nejvýš jednou za ODESILANI_MS, na konci hned. */
  const zmenit = useCallback(
    (p: Pohled | null, hned = true) => {
      setPohled(p);
      posledniZmena.current = Date.now();
      const o = odeslano.current;
      clearTimeout(o.casovac);
      const ubehlo = Date.now() - o.cas;
      if (hned || ubehlo >= ODESILANI_MS) {
        o.cas = Date.now();
        odeslat(p);
      } else {
        o.casovac = setTimeout(() => {
          o.cas = Date.now();
          odeslat(pohledRef.current);
        }, ODESILANI_MS - ubehlo);
      }
    },
    [odeslat],
  );

  useEffect(() => () => clearTimeout(odeslano.current.casovac), []);

  if (!mapa) {
    return (
      <Sekce klic="pohled-tv" nadpis="Pohled na TV">
        <p className="ov-napoveda">Načítám mapu…</p>
      </Sekce>
    );
  }

  const { sirka, vyska } = mapa.podklad;
  const cela: Obdelnik = { x: 0, y: 0, sirka, vyska };
  const plna = napomer(cela);
  const zobrazeny = napomer(pohled ?? cela);
  const minSirka = Math.min(plna.sirka, Math.max(mapa.mrizka.velikost * 6, 160));

  /** Upraví obdélník na 16 : 9, rozumnou velikost a drží ho na mapě. Celá mapa → null. */
  const sevrit = (r: Obdelnik): Pohled | null => {
    const cx = r.x + r.sirka / 2;
    const cy = r.y + r.vyska / 2;
    const n = napomer(r);
    let w = Math.max(minSirka, Math.min(plna.sirka, n.sirka));
    let h = w / (16 / 9);
    if (h > plna.vyska) {
      h = plna.vyska;
      w = h * (16 / 9);
    }
    if (w >= sirka - 0.5 && h >= vyska - 0.5) return null;
    let x = cx - w / 2;
    let y = cy - h / 2;
    x = w <= sirka ? Math.max(0, Math.min(sirka - w, x)) : (sirka - w) / 2;
    y = h <= vyska ? Math.max(0, Math.min(vyska - h, y)) : (vyska - h) / 2;
    return { x: Math.round(x), y: Math.round(y), sirka: Math.round(w), vyska: Math.round(h) };
  };

  const naMapu = (clientX: number, clientY: number): [number, number] => {
    const r = plochaRef.current?.getBoundingClientRect();
    if (!r || r.width <= 0) return [0, 0];
    return [((clientX - r.left) / r.width) * sirka, ((clientY - r.top) / r.height) * vyska];
  };

  const posunout = (fx: number, fy: number) => {
    haptika(8);
    const r = zobrazeny;
    zmenit(sevrit({ ...r, x: r.x + r.sirka * fx, y: r.y + r.vyska * fy }));
  };
  const priblizit = (f: number) => {
    haptika(8);
    const r = zobrazeny;
    const w = r.sirka * f;
    const h = r.vyska * f;
    zmenit(sevrit({ x: r.x + r.sirka / 2 - w / 2, y: r.y + r.vyska / 2 - h / 2, sirka: w, vyska: h }));
  };

  const polozka = polozkaNaTahu(c.stav.iniciativa);
  const zetonNaTahu = polozka?.tokenId ? mapa.tokeny.find((t) => t.id === polozka.tokenId) ?? null : null;
  const naZeton = () => {
    if (!zetonNaTahu) return;
    haptika(10);
    const w = pohled ? zobrazeny.sirka : Math.min(plna.sirka, mapa.mrizka.velikost * 14);
    const h = w / (16 / 9);
    zmenit(sevrit({ x: zetonNaTahu.x - w / 2, y: zetonNaTahu.y - h / 2, sirka: w, vyska: h }));
  };

  /* ------------------------------------------------------------------ gesta na náhledu */
  const zacitGesto = () => {
    const p = [...prsty.current.entries()];
    const r0 = zobrazeny;
    if (p.length >= 2) {
      const [[ia, a], [ib, b]] = p;
      const [ax, ay] = naMapu(a.x, a.y);
      const [bx, by] = naMapu(b.x, b.y);
      gesto.current = { typ: 'stipnuti', ids: [ia, ib], d0: Math.max(4, Math.hypot(a.x - b.x, a.y - b.y)), cx0: (ax + bx) / 2, cy0: (ay + by) / 2, r0 };
    } else if (p.length === 1) {
      const [[id, a]] = p;
      const [mx, my] = naMapu(a.x, a.y);
      gesto.current = { typ: 'posun', id, sx: mx, sy: my, r0 };
    } else gesto.current = null;
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* zachycení ukazatele není nutné, tažení funguje i bez něj */
    }
    prsty.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (prsty.current.size === 1) {
      // klepnutí mimo rámeček ho rovnou přesune na to místo
      const [mx, my] = naMapu(e.clientX, e.clientY);
      const r = zobrazeny;
      const uvnitr = mx >= r.x && mx <= r.x + r.sirka && my >= r.y && my <= r.y + r.vyska;
      if (!uvnitr) {
        const novy = sevrit({ ...r, x: mx - r.sirka / 2, y: my - r.vyska / 2 });
        setPohled(novy);
        posledniZmena.current = Date.now();
        gesto.current = { typ: 'posun', id: e.pointerId, sx: mx, sy: my, r0: novy ?? r };
        zmenit(novy, false);
        return;
      }
    }
    zacitGesto();
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const pr = prsty.current.get(e.pointerId);
    if (!pr) return;
    pr.x = e.clientX;
    pr.y = e.clientY;
    const g = gesto.current;
    if (!g) return;
    if (g.typ === 'posun') {
      const [mx, my] = naMapu(e.clientX, e.clientY);
      zmenit(sevrit({ ...g.r0, x: g.r0.x + mx - g.sx, y: g.r0.y + my - g.sy }), false);
      return;
    }
    const a = prsty.current.get(g.ids[0]);
    const b = prsty.current.get(g.ids[1]);
    if (!a || !b) return;
    const d = Math.max(4, Math.hypot(a.x - b.x, a.y - b.y));
    const [ax, ay] = naMapu(a.x, a.y);
    const [bx, by] = naMapu(b.x, b.y);
    // roztažení prstů = přiblížit (menší výřez), sevření = oddálit
    const f = g.d0 / d;
    const w = g.r0.sirka * f;
    const h = g.r0.vyska * f;
    const cx = g.r0.x + g.r0.sirka / 2 + ((ax + bx) / 2 - g.cx0);
    const cy = g.r0.y + g.r0.vyska / 2 + ((ay + by) / 2 - g.cy0);
    zmenit(sevrit({ x: cx - w / 2, y: cy - h / 2, sirka: w, vyska: h }), false);
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!prsty.current.delete(e.pointerId)) return;
    if (prsty.current.size === 0) {
      gesto.current = null;
      zmenit(pohledRef.current, true);
      return;
    }
    zacitGesto(); // zbylý prst pokračuje v posunu
  };

  const procento = (o: Obdelnik) => {
    const x0 = Math.max(0, o.x);
    const y0 = Math.max(0, o.y);
    const x1 = Math.min(sirka, o.x + o.sirka);
    const y1 = Math.min(vyska, o.y + o.vyska);
    return { left: `${(x0 / sirka) * 100}%`, top: `${(y0 / vyska) * 100}%`, width: `${((x1 - x0) / sirka) * 100}%`, height: `${((y1 - y0) / vyska) * 100}%` };
  };

  const pomer = sirka / Math.max(1, vyska);
  const sledovani = c.stav.kameraSleduje && c.stav.iniciativa.zapnuta && !!zetonNaTahu;
  const priblizeni = pohled ? Math.round((plna.sirka / zobrazeny.sirka) * 10) / 10 : 1;

  return (
    <Sekce
      klic="pohled-tv"
      nadpis="Pohled na TV"
      tip="Rámeček ukazuje, co je teď vidět na televizi. Táhni ho prstem, roztažením dvou prstů přiblížíš, sevřením oddálíš. Klepnutí mimo rámeček ho přesune na to místo."
    >
      <div className="ptv-obal">
        <div
          ref={plochaRef}
          className="ptv-plocha"
          style={{ width: `min(100%, ${(46 * pomer).toFixed(2)}vh)`, aspectRatio: `${sirka} / ${vyska}` }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onWheel={(e) => priblizit(e.deltaY > 0 ? 1.15 : 1 / 1.15)}
          role="application"
          aria-label="Náhled mapy s výřezem televize – táhni rámeček"
        >
          {mapa.podklad.url && <img src={mapa.podklad.url} alt="" draggable={false} />}
          {mapa.tokeny.map((t) => (
            <span
              key={t.id}
              className={`ptv-zeton ${t.skryty ? 'skryty' : ''} ${zetonNaTahu?.id === t.id ? 'na-tahu' : ''}`}
              style={{ left: `${(t.x / sirka) * 100}%`, top: `${(t.y / vyska) * 100}%`, background: t.barva || '#d4a54a' }}
            />
          ))}
          <div className={`ptv-ramecek ${pohled ? '' : 'cela'}`} style={procento(zobrazeny)}>
            {zobrazeny.sirka / sirka >= 0.3 && <span>TV</span>}
          </div>
        </div>
      </div>
      <p className="ptv-stav" aria-live="polite">
        {pohled ? `Televize ukazuje výřez · přiblížení ${priblizeni.toLocaleString('cs-CZ')}×` : 'Televize ukazuje celou mapu'}
      </p>
      {sledovani && <p className="ptv-pozor">Kamera teď sleduje tah – dokud je přepínač „Kamera sleduje tah“ zapnutý, televize ukazuje žeton na tahu.</p>}
      <div className="ptv-ovladani">
        <div className="ptv-sipky" role="group" aria-label="Posunout výřez">
          <button type="button" className="ov-tl maly ptv-n" onClick={() => posunout(0, -1 / 3)} aria-label="Posunout výřez nahoru">
            ↑
          </button>
          <button type="button" className="ov-tl maly ptv-l" onClick={() => posunout(-1 / 3, 0)} aria-label="Posunout výřez doleva">
            ←
          </button>
          <button type="button" className="ov-tl maly ptv-p" onClick={() => posunout(1 / 3, 0)} aria-label="Posunout výřez doprava">
            →
          </button>
          <button type="button" className="ov-tl maly ptv-d" onClick={() => posunout(0, 1 / 3)} aria-label="Posunout výřez dolů">
            ↓
          </button>
        </div>
        <div className="ptv-zoom">
          <button type="button" className="ov-tl maly" onClick={() => priblizit(0.7)} disabled={!!pohled && zobrazeny.sirka <= minSirka + 1} aria-label="Přiblížit">
            +
          </button>
          <button type="button" className="ov-tl maly" onClick={() => priblizit(1 / 0.7)} disabled={!pohled} aria-label="Oddálit">
            −
          </button>
        </div>
      </div>
      <div className="ov-dva" style={{ marginTop: 8 }}>
        <button
          type="button"
          className={`ov-tl ${!pohled ? 'aktivni' : ''}`}
          onClick={() => {
            haptika(10);
            zmenit(null);
          }}
        >
          Celá mapa
        </button>
        <button type="button" className="ov-tl" onClick={naZeton} disabled={!zetonNaTahu} title={zetonNaTahu ? `Na tahu: ${zetonNaTahu.nazev}` : 'Iniciativa neběží nebo žeton na tahu není na této mapě'}>
          Na žeton na tahu
        </button>
      </div>
    </Sekce>
  );
}
