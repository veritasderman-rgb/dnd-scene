import { useEffect, useState } from 'react';
import { api } from '../api';
import type { Nastenka } from '../types';
import NastenkaZobrazeni from '../nastenka/NastenkaZobrazeni';

/** Nástěnka zjištění přes celou obrazovku (jen veřejné karty). Data se obnoví při změně verze dobrodružství. */
export default function NastenkaTv({ stulId, verze, viditelna }: { stulId: string; verze: number | undefined; viditelna: boolean }) {
  const [data, setData] = useState<Nastenka | null>(null);
  const [pripojena, setPripojena] = useState(false);
  const [ukaz, setUkaz] = useState(false);

  useEffect(() => {
    if (!viditelna) return;
    let zruseno = false;
    api
      .nastenka(stulId, true)
      .then((n) => !zruseno && setData({ karty: Array.isArray(n.karty) ? n.karty : [], nite: Array.isArray(n.nite) ? n.nite : [], verze: n.verze }))
      .catch((e) => console.warn('Nástěnku se nepodařilo načíst', e));
    return () => {
      zruseno = true;
    };
  }, [stulId, verze, viditelna]);

  useEffect(() => {
    if (viditelna) {
      setPripojena(true);
      let r2 = 0;
      const r1 = requestAnimationFrame(() => {
        r2 = requestAnimationFrame(() => setUkaz(true));
      });
      return () => {
        cancelAnimationFrame(r1);
        cancelAnimationFrame(r2);
      };
    }
    setUkaz(false);
    const t = setTimeout(() => setPripojena(false), 1100);
    return () => clearTimeout(t);
  }, [viditelna]);

  if (!pripojena) return null;
  return (
    <div className={`tv-nastenka ${ukaz ? 'zobrazen' : ''}`} aria-hidden>
      <div className="tv-nastenka-plocha">{data && <NastenkaZobrazeni karty={data.karty} nite={data.nite} />}</div>
      <div className="tv-nastenka-vinjeta" />
      <div className="tv-nastenka-titul">Nástěnka zjištění</div>
    </div>
  );
}
