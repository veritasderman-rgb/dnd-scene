import { useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import type { Podklad } from '../types';
import type { Obdelnik } from './kamera';
import { Ikona } from './Ikony';

/** Co minimapa potřebuje vědět o kameře editoru (posílá se mimo React, ať se při posunu nepřekresluje celé plátno). */
export interface StavMinimapy {
  /** viditelná část mapy v editoru (pixely podkladu) */
  vyrez: Obdelnik;
  /** výřez televize (pixely podkladu, poměr 16 : 9) */
  tv: Obdelnik;
}

interface Props {
  podklad: Podklad;
  /** sem PlatnoEditoru zapisuje odběratele změn kamery */
  odberRef: RefObject<((s: StavMinimapy) => void) | null>;
  pocatecni: StavMinimapy | null;
  rozbalena: boolean;
  onRozbalit: (v: boolean) => void;
  naTv: boolean;
  /** přesune pohled editoru tak, aby byl bod mapy uprostřed */
  onNaStred: (x: number, y: number) => void;
  onZameritTv?: () => void;
  onCelaMapaTv?: () => void;
  tvJeCela: boolean;
}

const MAX_W = 208;
const MAX_H = 150;

const obsahuje = (a: Obdelnik, b: Obdelnik) => a.x <= b.x + 0.5 && a.y <= b.y + 0.5 && a.x + a.sirka >= b.x + b.sirka - 0.5 && a.y + a.vyska >= b.y + b.vyska - 0.5;

export default function Minimapa(p: Props) {
  const [stav, setStav] = useState<StavMinimapy | null>(p.pocatecni);
  const tazeni = useRef<number | null>(null);
  const plochaRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const ref = p.odberRef as { current: ((s: StavMinimapy) => void) | null };
    ref.current = (s) => setStav(s);
    return () => {
      ref.current = null;
    };
  }, [p.odberRef]);

  const { sirka, vyska } = p.podklad;
  const m = Math.min(MAX_W / Math.max(1, sirka), MAX_H / Math.max(1, vyska));
  const w = Math.max(40, Math.round(sirka * m));
  const h = Math.max(30, Math.round(vyska * m));

  // celá mapa je vidět → minimapa nemá co ukazovat
  const mapa: Obdelnik = { x: 0, y: 0, sirka, vyska };
  if (!stav || obsahuje(stav.vyrez, mapa)) return null;

  if (!p.rozbalena) {
    return (
      <button type="button" className="me-minimapa-sbalena" onClick={() => p.onRozbalit(true)} title="Ukázat přehled mapy (minimapu)" aria-label="Ukázat přehled mapy">
        <Ikona jmeno="mapa" velikost={16} />
      </button>
    );
  }

  const presun = (e: React.PointerEvent) => {
    const r = plochaRef.current?.getBoundingClientRect();
    if (!r) return;
    const x = Math.max(0, Math.min(sirka, ((e.clientX - r.left) / r.width) * sirka));
    const y = Math.max(0, Math.min(vyska, ((e.clientY - r.top) / r.height) * vyska));
    p.onNaStred(x, y);
  };

  const ramec = (o: Obdelnik) => {
    // ořízni na plochu minimapy (výřez může přesahovat mapu)
    const x0 = Math.max(0, o.x) * m;
    const y0 = Math.max(0, o.y) * m;
    const x1 = Math.min(sirka, o.x + o.sirka) * m;
    const y1 = Math.min(vyska, o.y + o.vyska) * m;
    return { left: x0, top: y0, width: Math.max(4, x1 - x0), height: Math.max(4, y1 - y0) };
  };

  return (
    <div className="me-minimapa" role="group" aria-label="Přehled mapy">
      <div className="me-minimapa-hlava">
        <span>Přehled</span>
        <span className="me-minimapa-legenda">
          <i className="vyrez" /> ty
          <i className={`tv ${p.naTv ? 'zivy' : ''}`} /> TV
        </span>
        <button type="button" onClick={() => p.onRozbalit(false)} title="Skrýt přehled" aria-label="Skrýt přehled mapy">
          <Ikona jmeno="zavrit" velikost={12} />
        </button>
      </div>
      <div
        ref={plochaRef}
        className="me-minimapa-plocha"
        style={{ width: w, height: h }}
        onPointerDown={(e) => {
          if (e.button !== 0 && e.pointerType === 'mouse') return;
          e.preventDefault();
          e.stopPropagation();
          tazeni.current = e.pointerId;
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            /* zachycení ukazatele není nutné, tažení funguje i bez něj */
          }
          presun(e);
        }}
        onPointerMove={(e) => {
          if (tazeni.current === e.pointerId) presun(e);
        }}
        onPointerUp={(e) => {
          if (tazeni.current === e.pointerId) tazeni.current = null;
        }}
        onPointerCancel={() => {
          tazeni.current = null;
        }}
        title="Klikni nebo táhni – přesune pohled editoru"
      >
        {p.podklad.url ? <img src={p.podklad.url} alt="" draggable={false} /> : null}
        <div className={`me-minimapa-tv ${p.naTv ? 'zivy' : ''}`} style={ramec(stav.tv)} />
        <div className="me-minimapa-vyrez" style={ramec(stav.vyrez)} />
      </div>
      {(p.onZameritTv || p.onCelaMapaTv) && (
        <div className="me-minimapa-akce">
          {p.onZameritTv && (
            <button type="button" onClick={p.onZameritTv} title="Televize ukáže právě viditelnou část mapy (16 : 9)">
              <Ikona jmeno="zamerit" velikost={13} /> Ukázat na TV tento výřez
            </button>
          )}
          {p.onCelaMapaTv && (
            <button type="button" onClick={p.onCelaMapaTv} disabled={p.tvJeCela} title="Televize ukáže celou mapu">
              TV: celá mapa
            </button>
          )}
        </div>
      )}
    </div>
  );
}
