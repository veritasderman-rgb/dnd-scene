import { useEffect, useState } from 'react';
import { apiKampane } from '../api';
import type { OdpovedSidla } from '../types';
import { NAZVY_STUPNU, nejblizsi, stupen } from './pravidla';
import { pocet } from '../kampan/spolecne';
import './sidlo.css';

/** Karta sídla na stránce kampaně. */
export default function OdkazSidla({ kampan }: { kampan: string }) {
  const [d, setD] = useState<OdpovedSidla | null>(null);
  useEffect(() => {
    let plati = true;
    apiKampane
      .sidlo(kampan)
      .then((r) => plati && setD(r))
      .catch((e) => console.warn('Sídlo se nepodařilo načíst', e));
    return () => {
      plati = false;
    };
  }, [kampan]);
  if (!d) return null;
  const s = d.sidlo;
  const st = s ? stupen(s) : 1;
  const stavba = s ? nejblizsi(s, d.den) : null;
  return (
    <a className="km-sidlo" href={`/sidlo/${kampan}`} style={{ backgroundImage: `url(/sidlo/stupen-${st}.webp)` }}>
      <span>
        <b>{s?.nazev ?? 'Sídlo družiny'}</b>
        <small>
          {s ? `${NAZVY_STUPNU[st]}${stavba ? ` · ${stavba.nazev}: ${stavba.zbyva ? `ještě ${pocet(stavba.zbyva, 'den', 'dny', 'dní')}` : 'hotovo'}` : ''}` : 'Založit vlastní místo, které si družina postupně postaví'}
        </small>
      </span>
    </a>
  );
}
