import { useEffect, useRef, useState } from 'react';
import { VideoPozadi } from '../mapa/videoPozadi';

/**
 * Animovaná scéna: ztlumené video z YouTube přes celou obrazovku (cover) ve smyčce.
 * Dokud se video nerozjede, je vidět náhled. Přehrávač se po skrytí zruší, ať nežere výkon.
 */
export default function VideoScena({ youtubeId, nahled, doba = 1200 }: { youtubeId: string | null; nahled: string | null; doba?: number }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const vpRef = useRef<VideoPozadi | null>(null);
  const [hraje, setHraje] = useState(false);
  const [plakat, setPlakat] = useState<string | null>(nahled);
  const [aktivni, setAktivni] = useState(Boolean(youtubeId));

  useEffect(() => {
    if (youtubeId) {
      setAktivni(true);
      setPlakat(nahled);
      setHraje(false);
      return;
    }
    // po prolnutí zruš přehrávač
    const t = setTimeout(() => setAktivni(false), doba + 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [youtubeId, nahled]);

  useEffect(() => {
    if (!aktivni) return;
    const host = hostRef.current;
    if (!host) return;
    let casovac: ReturnType<typeof setTimeout> | undefined;
    const vp = new VideoPozadi(host, (h) => {
      clearTimeout(casovac);
      // titulek videa se při startu ukáže na pár vteřin – náhled necháme chvíli přes něj
      if (h) casovac = setTimeout(() => setHraje(true), 2600);
      else setHraje(false);
    });
    vpRef.current = vp;
    return () => {
      clearTimeout(casovac);
      vp.zrusit();
      vpRef.current = null;
      setHraje(false);
    };
  }, [aktivni]);

  useEffect(() => {
    if (aktivni) vpRef.current?.nastav(youtubeId);
  }, [youtubeId, aktivni]);

  return (
    <div className={`tv-video ${youtubeId ? 'viditelne' : aktivni ? 'zhasina' : ''}`} aria-hidden>
      {aktivni && (
        <>
          <div className="tv-video-host" ref={hostRef} />
          {plakat && <img className={`tv-video-plakat ${hraje ? 'skryty' : ''}`} src={plakat} alt="" draggable={false} />}
        </>
      )}
    </div>
  );
}
