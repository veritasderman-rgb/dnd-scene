import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import type { PrechodTyp } from '../types';

interface V {
  klic: number;
  url: string;
  /** vlastní video scéna (mp4); url je pak náhled */
  klip: string | null;
  obracene: boolean;
  styl: CSSProperties;
  /** přišla nad vrstvu, která sama mizí (mapa, video) – objeví se hned, přechod dělá ta vrstva */
  snap: boolean;
  /** první obraz po prázdné obrazovce – prostě se vpluje */
  sam: boolean;
  /** zpoždění vstupu (jen zatmívačka): střed přechodu minus to, co už uplynulo */
  zpozdeni: number;
}

const PUVODY = ['18% 22%', '82% 20%', '20% 80%', '80% 78%', '50% 30%', '50% 70%', '30% 50%', '70% 50%'];

function nahodnyKb(klic: number, url: string, klip: string | null, snap: boolean, sam: boolean, zpozdeni: number): V {
  const pr = (a: number) => (Math.random() * 2 - 1) * a;
  return {
    klic,
    url,
    klip,
    obracene: Math.random() < 0.4,
    snap,
    sam,
    zpozdeni,
    styl: {
      ['--kb-ox' as string]: PUVODY[Math.floor(Math.random() * PUVODY.length)],
      ['--kb-x' as string]: `${pr(2.4).toFixed(2)}%`,
      ['--kb-y' as string]: `${pr(2.0).toFixed(2)}%`,
    },
  };
}

interface Props {
  url: string | null;
  /** adresa mp4, pokud je scéna vlastní video – hraje ztlumeně ve smyčce, url slouží jako náhled */
  klip?: string | null;
  cely: boolean;
  kenBurns: boolean;
  onMa?: (ma: boolean) => void;
  /** typ přechodu a jeho délka v ms (typ určuje CSS přes data-prechod na .tv, tady jde o načasování) */
  typ: PrechodTyp;
  doba: number;
  /** obraz přichází po mapě / videu, které samy mizí */
  snap: boolean;
  /** místo obrázku teď ukazuje TV video: staré vrstvy nech stát, dokud je video nepřekryje */
  drzet: boolean;
}

/**
 * Vrstvy scén. Nový obrázek se předem načte a dekóduje; starý zůstává pod ním, dokud přechod
 * (prolnutí, zatmívačka, stránka, žádný) neskončí – nikdy neodkryje klidovou obrazovku.
 */
export default function Scena({ url, klip = null, cely, kenBurns, onMa, typ, doba, snap, drzet }: Props) {
  const [vrstvy, setVrstvy] = useState<V[]>([]);
  const [aktualni, setAktualni] = useState<number | null>(null);
  const citac = useRef(0);
  const vlastnosti = useRef({ typ, doba, snap });
  vlastnosti.current = { typ, doba, snap };

  useEffect(() => {
    if (!url) {
      setAktualni(null);
      return;
    }
    let zruseno = false;
    const start = performance.now();
    const snapPri = vlastnosti.current.snap;
    const img = new Image();
    img.decoding = 'async';
    const hotovo = () => {
      if (zruseno) return;
      zruseno = true;
      const klic = ++citac.current;
      const { typ: t, doba: d } = vlastnosti.current;
      const zp = t === 'zatmivacka' ? Math.max(0, d / 2 - (performance.now() - start)) : 0;
      setVrstvy((v) => [...v.slice(-2), nahodnyKb(klic, url, klip, snapPri, v.length === 0, zp)]);
      setAktualni(klic);
    };
    img.src = url;
    img
      .decode()
      .then(hotovo)
      .catch(() => /* decode() může selhat, počkáme na obyčejné načtení */ {
        if (img.complete && img.naturalWidth > 0) hotovo();
        else {
          img.onload = hotovo;
        }
      });
    return () => {
      zruseno = true;
      img.onload = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, klip]);

  // odstraň odeslané vrstvy po dokončení přechodu
  useEffect(() => {
    const id = setTimeout(() => {
      setVrstvy((v) => v.filter((x) => x.klic === aktualni));
    }, doba + 250);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aktualni, vrstvy.length]);

  useEffect(() => {
    onMa?.(aktualni !== null);
  }, [aktualni, onMa]);

  return (
    <div className="tv-scena">
      {vrstvy.map((v) => (
        <div
          key={v.klic}
          className={`tv-scena-vrstva ${
            v.klic === aktualni
              ? `vstup${v.snap ? ' snap' : ''}${v.sam ? ' sam' : ''}`
              : aktualni !== null || drzet
                ? 'vystup stat'
                : 'vystup zhasni'
          }`}
          style={v.zpozdeni ? ({ ['--zpozdeni' as string]: `${Math.round(v.zpozdeni)}ms` } as CSSProperties) : undefined}
        >
          {cely && <img className="tv-scena-pozadi" src={v.url} alt="" draggable={false} />}
          <div
            // klip: bez Ken Burns úplně (pozastavené kb-zpet by video nechalo přiblížené a posunuté)
            className={v.klip ? 'tv-scena-kb' : `tv-scena-kb ${v.obracene ? 'kb-zpet' : 'kb-vpred'} ${kenBurns ? '' : 'kb-pauza'}`}
            style={v.klip ? undefined : v.styl}
          >
            {v.klip ? (
              <video
                className="tv-scena-obraz"
                src={v.klip}
                poster={v.url}
                autoPlay
                muted
                loop
                playsInline
                preload="auto"
                style={{ objectFit: cely ? 'contain' : 'cover' }}
              />
            ) : (
              <img
                className="tv-scena-obraz"
                src={v.url}
                alt=""
                draggable={false}
                style={{ objectFit: cely ? 'contain' : 'cover' }}
              />
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
