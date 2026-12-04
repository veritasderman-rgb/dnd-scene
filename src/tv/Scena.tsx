import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';

interface V {
  klic: number;
  url: string;
  obracene: boolean;
  styl: CSSProperties;
}

const PUVODY = ['18% 22%', '82% 20%', '20% 80%', '80% 78%', '50% 30%', '50% 70%', '30% 50%', '70% 50%'];

function nahodnyKb(klic: number, url: string): V {
  const pr = (a: number) => (Math.random() * 2 - 1) * a;
  return {
    klic,
    url,
    obracene: Math.random() < 0.4,
    styl: {
      ['--kb-ox' as string]: PUVODY[Math.floor(Math.random() * PUVODY.length)],
      ['--kb-x' as string]: `${pr(2.4).toFixed(2)}%`,
      ['--kb-y' as string]: `${pr(2.0).toFixed(2)}%`,
    },
  };
}

interface Props {
  url: string | null;
  cely: boolean;
  kenBurns: boolean;
  onMa?: (ma: boolean) => void;
}

/** Dvě (a krátce víc) vrstvy s prolnutím 1,2 s; další obrázek se předem načte a dekóduje. */
export default function Scena({ url, cely, kenBurns, onMa }: Props) {
  const [vrstvy, setVrstvy] = useState<V[]>([]);
  const [aktualni, setAktualni] = useState<number | null>(null);
  const citac = useRef(0);

  useEffect(() => {
    if (!url) {
      setAktualni(null);
      return;
    }
    let zruseno = false;
    const img = new Image();
    img.decoding = 'async';
    const hotovo = () => {
      if (zruseno) return;
      zruseno = true;
      const klic = ++citac.current;
      setVrstvy((v) => [...v.slice(-2), nahodnyKb(klic, url)]);
      setAktualni(klic);
    };
    img.src = url;
    img
      .decode()
      .then(hotovo)
      .catch(() => {
        if (img.complete && img.naturalWidth > 0) hotovo();
        else {
          img.onload = hotovo;
        }
      });
    return () => {
      zruseno = true;
      img.onload = null;
    };
  }, [url]);

  // odstraň odeslané vrstvy po dokončení prolnutí
  useEffect(() => {
    const id = setTimeout(() => {
      setVrstvy((v) => v.filter((x) => x.klic === aktualni));
    }, 1400);
    return () => clearTimeout(id);
  }, [aktualni, vrstvy.length]);

  useEffect(() => {
    onMa?.(aktualni !== null);
  }, [aktualni, onMa]);

  return (
    <div className="tv-scena">
      {vrstvy.map((v) => (
        <div key={v.klic} className={`tv-scena-vrstva ${v.klic === aktualni ? 'vstup' : 'vystup'}`}>
          {cely && <img className="tv-scena-pozadi" src={v.url} alt="" draggable={false} />}
          <div
            className={`tv-scena-kb ${v.obracene ? 'kb-zpet' : 'kb-vpred'} ${kenBurns ? '' : 'kb-pauza'}`}
            style={v.styl}
          >
            <img
              className="tv-scena-obraz"
              src={v.url}
              alt=""
              draggable={false}
              style={{ objectFit: cely ? 'contain' : 'cover' }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}
