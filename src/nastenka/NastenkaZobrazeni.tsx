import { useEffect, useMemo, useRef, useState } from 'react';
import type { KartaNastenky, NitNastenky } from '../types';
import Deska from './Deska';
import { korkStyl, obalkaKaret, pohledPro } from './konstanty';

/**
 * Jen pro čtení: vykreslí nástěnku zjištění (karty, špendlíky, nitě, popisky) na korkovém pozadí.
 * Používá ji televize i náhled „Jen veřejné“. Ukáže přesně to, co dostane, a přiblíží se tak, aby karty vyplnily rodiče.
 */
export default function NastenkaZobrazeni({ karty, nite }: { karty: KartaNastenky[]; nite: NitNastenky[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [rozmer, setRozmer] = useState({ w: 0, h: 0 });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const mer = () => setRozmer({ w: el.clientWidth, h: el.clientHeight });
    mer();
    const ro = new ResizeObserver(mer);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const pohled = useMemo(() => pohledPro(obalkaKaret(karty), rozmer.w, rozmer.h, 1.6), [karty, rozmer]);

  return (
    <div ref={ref} className="nn-zobrazeni" style={{ ...korkStyl(pohled.x, pohled.y, pohled.k), width: '100%', height: '100%' }}>
      <div className="nn-platno" style={{ transform: `translate(${pohled.x}px, ${pohled.y}px) scale(${pohled.k})` }}>
        <Deska karty={karty} nite={nite} />
      </div>
      {karty.length === 0 && <div className="nn-prazdno">Nástěnka je prázdná</div>}
    </div>
  );
}
