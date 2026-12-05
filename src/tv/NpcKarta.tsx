import { useEffect, useState } from 'react';
import type { Npc } from '../types';

/**
 * „Kdo mluví“: portrét NPC v klenutém rámu se zlatým okrajem, jméno, vztah a krátký popis.
 * Poznámky PJ se na TV nikdy neukazují. Když běží i řeč (text se stylem rec), karta se zúží na portrét,
 * aby spolu s titulkem tvořila jednu kompozici (portrét vlevo od pásu s textem).
 */
export default function NpcKarta({ npc, viditelny, sReci, rec }: { npc: Npc | null; viditelny: boolean; sReci: boolean; rec?: boolean }) {
  const [obsah, setObsah] = useState<Npc | null>(npc);
  const [ukaz, setUkaz] = useState(false);

  useEffect(() => {
    if (npc && viditelny) setObsah(npc);
  }, [npc, viditelny]);

  useEffect(() => {
    let r2 = 0;
    const r1 = requestAnimationFrame(() => {
      r2 = requestAnimationFrame(() => setUkaz(Boolean(viditelny && npc)));
    });
    return () => {
      cancelAnimationFrame(r1);
      cancelAnimationFrame(r2);
    };
  }, [viditelny, npc]);

  const [chybaObrazku, setChybaObrazku] = useState<string | null>(null);
  if (!obsah) return null;
  const maObrazek = Boolean(obsah.obrazek) && chybaObrazku !== obsah.obrazek;
  const vztah = (obsah.vztah || '').trim();
  const popis = (obsah.popis || '').trim();

  return (
    <div className={`tv-npc ${ukaz ? 'zobrazen' : ''} ${sReci ? 's-reci' : ''} ${rec ? 'jmeno-v-reci' : ''}`} aria-hidden>
      <div className="tv-npc-portret">
        {maObrazek ? (
          <img src={obsah.obrazek!} alt="" draggable={false} onError={() => setChybaObrazku(obsah.obrazek)} />
        ) : (
          <span className="tv-npc-monogram">{(obsah.jmeno || '?').trim().charAt(0).toUpperCase()}</span>
        )}
      </div>
      <div className="tv-npc-text">
        <div className="tv-npc-jmeno">{obsah.jmeno}</div>
        {vztah && <div className="tv-npc-vztah">{vztah}</div>}
        {popis && !sReci && <p className="tv-npc-popis">{popis}</p>}
      </div>
    </div>
  );
}
