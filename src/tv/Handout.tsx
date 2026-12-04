import { useEffect, useState } from 'react';
import type { Handout } from '../types';

/** Handout na celou obrazovku: ztmavené rozmazané pozadí, velký obrázek s pomalým přiblížením a pergamen s textem. */
export default function HandoutTv({ handout, viditelny }: { handout: Handout | null; viditelny: boolean }) {
  const [obsah, setObsah] = useState<Handout | null>(handout);
  const [ukaz, setUkaz] = useState(false);

  useEffect(() => {
    if (handout && viditelny) setObsah(handout);
  }, [handout, viditelny]);

  const chce = viditelny && Boolean(handout);
  useEffect(() => {
    let r2 = 0;
    const r1 = requestAnimationFrame(() => {
      r2 = requestAnimationFrame(() => setUkaz(chce));
    });
    return () => {
      cancelAnimationFrame(r1);
      cancelAnimationFrame(r2);
    };
  }, [chce]);

  if (!obsah) return null;
  const text = (obsah.text ?? '').trim();
  const delka = text.length;
  const velikost = delka > 700 ? 'maly' : delka > 350 ? 'stredni' : 'velky';

  return (
    <div className={`tv-handout ${ukaz ? 'zobrazen' : ''} ${text ? 's-textem' : ''}`} aria-hidden>
      <div className="tv-handout-pozadi" />
      <div className="tv-handout-obsah">
        {obsah.nazev && <h2 className="tv-handout-titul">{obsah.nazev}</h2>}
        <div className="tv-handout-obrazek">
          <img key={obsah.id} src={obsah.url} alt="" draggable={false} />
        </div>
        {text && (
          <div className={`tv-handout-text ${velikost}`}>
            <div className="tv-handout-text-vnitrek">{text}</div>
          </div>
        )}
      </div>
    </div>
  );
}
