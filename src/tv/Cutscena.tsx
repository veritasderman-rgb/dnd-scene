import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import type { Cutscena, KrokCutsceny, Stav } from '../types';
import { nactiApi } from './youtube';
import type { YTPlayerVerejny } from './youtube';
import TextPrekryv from './Text';

export interface CutscenaAPI {
  /** přehraje cut-scénu; běžící zastaví */
  spustit: (c: Cutscena) => void;
  zastavit: () => void;
  /** kořen vrstvy (pro otřes) */
  koren: () => HTMLElement | null;
}

export interface CutscenaVazby {
  efekt: (typ: Extract<KrokCutsceny, { typ: 'efekt' }>['efekt']) => void;
  zvuk: (k: Extract<KrokCutsceny, { typ: 'zvuk' }>) => void;
  /** zdroj hudby po dobu cut-scény; null = vrátit původní hudbu */
  hudba: (zdroj: string | null) => void;
  /** cut-scéna začala / skončila */
  aktivni: (a: boolean) => void;
}

interface ObrazVrstva {
  klic: number;
  url: string;
  kb: boolean;
  trvani: number;
}

type T = Stav['text'];
const BEZ_TEXTU: T = { titulek: '', podtitulek: '', styl: 'kapitola', viditelny: false };

const UKONCENI_MS = 1100;

/** Video krok: samostatný ztlumený přehrávač YouTube od zadané vteřiny. */
function VideoKrok({ youtubeId, zacatek, onHraje }: { youtubeId: string; zacatek: number; onHraje: () => void }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const onHrajeRef = useRef(onHraje);
  onHrajeRef.current = onHraje;
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let zruseno = false;
    let player: YTPlayerVerejny | null = null;
    void nactiApi()
      .then(() => {
        if (zruseno || !window.YT) return;
        const misto = document.createElement('div');
        host.appendChild(misto);
        player = new window.YT.Player(misto, {
          width: '100%',
          height: '100%',
          videoId: youtubeId,
          playerVars: {
            autoplay: 1,
            mute: 1,
            controls: 0,
            disablekb: 1,
            fs: 0,
            modestbranding: 1,
            rel: 0,
            iv_load_policy: 3,
            playsinline: 1,
            cc_load_policy: 0,
            start: Math.max(0, Math.floor(zacatek)),
            origin: location.origin,
          },
          events: {
            onReady: () => {
              try {
                player?.mute?.();
                player?.setVolume(0);
                player?.playVideo();
              } catch {
                /* přehrávač YouTube může být ještě nepřipravený nebo už zrušený */
              }
            },
            onStateChange: (e) => {
              if (e.data === 1) {
                try {
                  player?.mute?.();
                  player?.setVolume(0);
                } catch {
                  /* přehrávač YouTube může být ještě nepřipravený nebo už zrušený */
                }
                onHrajeRef.current();
              }
            },
          },
        });
        try {
          player.getIframe?.()?.setAttribute('tabindex', '-1');
        } catch {
          /* přehrávač YouTube může být ještě nepřipravený nebo už zrušený */
        }
      })
      .catch((e) => console.warn('YouTube API se nepodařilo načíst', e));
    return () => {
      zruseno = true;
      try {
        player?.destroy();
      } catch {
        /* přehrávač YouTube může být ještě nepřipravený nebo už zrušený */
      }
      host.replaceChildren();
    };
  }, [youtubeId, zacatek]);
  return <div className="tv-cut-video-host" ref={hostRef} />;
}

/**
 * Cut-scéna: celoobrazovkové kino (letterbox 2,39:1) přehrávající kroky za sebou.
 * Vrstva má vlastní kontext vrstvení nad vším kromě startovní obrazovky.
 */
const CutscenaTv = forwardRef<CutscenaAPI, { vazby: CutscenaVazby }>(function CutscenaTv({ vazby }, ref) {
  const vazbyRef = useRef(vazby);
  vazbyRef.current = vazby;

  const [aktivni, setAktivni] = useState(false);
  const [pasy, setPasy] = useState(false);
  const [obrazy, setObrazy] = useState<ObrazVrstva[]>([]);
  const [video, setVideo] = useState<{ klic: number; id: string; zacatek: number; hraje: boolean } | null>(null);
  const [klip, setKlip] = useState<{ klic: number; url: string; zacatek: number; hraje: boolean } | null>(null);
  const preskocit = useRef<(() => void) | null>(null);
  const [text, setText] = useState<T>(BEZ_TEXTU);
  const [tma, setTma] = useState<{ o: number; ms: number }>({ o: 0, ms: 0 });
  const [konec, setKonec] = useState(false);
  const korenRef = useRef<HTMLDivElement>(null);
  const beh = useRef(0);
  const casovace = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());
  const klic = useRef(0);
  const hudbaZmenena = useRef(false);

  const zrusitCasovace = () => {
    for (const t of casovace.current) clearTimeout(t);
    casovace.current.clear();
  };
  const odlozit = useCallback((fn: () => void, ms: number) => {
    const t = setTimeout(() => {
      casovace.current.delete(t);
      fn();
    }, ms);
    casovace.current.add(t);
  }, []);

  const vratitHudbu = useCallback(() => {
    if (hudbaZmenena.current) {
      hudbaZmenena.current = false;
      vazbyRef.current.hudba(null);
    }
  }, []);

  const uklidit = useCallback(() => {
    zrusitCasovace();
    setAktivni(false);
    setPasy(false);
    setObrazy([]);
    setVideo(null);
    setKlip(null);
    setText(BEZ_TEXTU);
    setTma({ o: 0, ms: 0 });
    setKonec(false);
  }, []);

  const zastavit = useCallback(() => {
    beh.current++;
    zrusitCasovace();
    vratitHudbu();
    uklidit();
    vazbyRef.current.aktivni(false);
  }, [uklidit, vratitHudbu]);

  const spustit = useCallback(
    (c: Cutscena) => {
      const kroky = Array.isArray(c.kroky) ? c.kroky : [];
      if (!kroky.length) return;
      const jeBeh = ++beh.current;
      zrusitCasovace();
      if (!kroky.some((k) => k.typ === 'hudba')) vratitHudbu();
      setObrazy([]);
      setVideo(null);
      setKlip(null);
      setText(BEZ_TEXTU);
      setTma({ o: 0, ms: 0 });
      setKonec(false);
      setAktivni(true);
      vazbyRef.current.aktivni(true);

      const ziv = () => beh.current === jeBeh;
      const cekej = (ms: number) =>
        new Promise<boolean>((resolve) => {
          odlozit(() => resolve(ziv()), Math.max(0, ms));
        });

      void (async () => {
        // vjezd pruhů
        await cekej(40);
        if (!ziv()) return;
        setPasy(true);
        if (!(await cekej(1000))) return;

        for (const k of kroky) {
          if (!ziv()) return;
          const sek = (n: unknown, vych: number) => Math.max(0, Number.isFinite(Number(n)) ? Number(n) : vych) * 1000;
          switch (k.typ) {
            case 'obraz': {
              if (!k.url) break;
              const trv = sek(k.trvani, 4);
              const kl = ++klic.current;
              setTma({ o: 0, ms: 900 });
              setObrazy((o) => [...o, { klic: kl, url: k.url, kb: Boolean(k.kenBurns), trvani: trv + 1500 }]);
              // po prolnutí odstraň starší vrstvy
              odlozit(() => setObrazy((o) => o.filter((x) => x.klic >= kl)), 1300);
              odlozit(() => setVideo((v) => (v ? null : v)), 1300);
              if (!(await cekej(trv))) return;
              break;
            }
            case 'video': {
              if (!k.youtubeId) break;
              const trv = sek(k.trvani, 6);
              const kl = ++klic.current;
              setTma({ o: 0, ms: 900 });
              setVideo({ klic: kl, id: k.youtubeId, zacatek: Number(k.zacatek) || 0, hraje: false });
              // starší obrazy zmizí, až se video rozjede (viz onHraje); pojistka
              odlozit(() => setObrazy([]), 5000);
              if (!(await cekej(trv))) return;
              break;
            }
            case 'klip': {
              if (!k.url) break;
              const trv = sek(k.trvani, 5);
              const kl = ++klic.current;
              setTma({ o: 0, ms: 900 });
              setKlip({ klic: kl, url: k.url, zacatek: Math.max(0, Number(k.zacatek) || 0), hraje: false });
              const ok = await new Promise<boolean>((resolve) => {
                preskocit.current = () => resolve(true);
                odlozit(() => resolve(ziv()), trv);
              });
              preskocit.current = null;
              if (!ok || !ziv()) return;
              setKlip((v) => (v && v.klic === kl ? { ...v, hraje: false } : v));
              if (!(await cekej(700))) return;
              setKlip((v) => (v && v.klic === kl ? null : v));
              break;
            }
            case 'text': {
              const trv = sek(k.trvani, 4);
              setText({ titulek: k.titulek ?? '', podtitulek: k.podtitulek ?? '', styl: k.styl ?? 'kapitola', viditelny: true });
              if (!(await cekej(trv))) return;
              setText((t) => ({ ...t, viditelny: false }));
              // nech text dohasnout, než přijde další krok
              if (!(await cekej(650))) return;
              break;
            }
            case 'efekt':
              try {
                vazbyRef.current.efekt(k.efekt);
              } catch (e) {
                console.warn('Efekt cut-scény selhal', e);
              }
              break;
            case 'zvuk':
              try {
                vazbyRef.current.zvuk(k);
              } catch (e) {
                console.warn('Zvuk cut-scény selhal', e);
              }
              break;
            case 'hudba':
              hudbaZmenena.current = true;
              vazbyRef.current.hudba(k.zdroj || null);
              break;
            case 'pauza':
              if (!(await cekej(sek(k.trvani, 1)))) return;
              break;
            case 'tma': {
              const trv = sek(k.trvani, 1.5);
              setTma({ o: 1, ms: trv });
              if (!(await cekej(trv))) return;
              break;
            }
          }
        }

        // konec: pruhy odjedou, vrstva se prolne zpět do TV
        if (!ziv()) return;
        setText((t) => ({ ...t, viditelny: false }));
        setPasy(false);
        setKonec(true);
        if (!(await cekej(UKONCENI_MS))) return;
        vratitHudbu();
        uklidit();
        vazbyRef.current.aktivni(false);
      })();
    },
    [odlozit, uklidit, vratitHudbu],
  );

  useImperativeHandle(ref, () => ({ spustit, zastavit, koren: () => korenRef.current }), [spustit, zastavit]);

  useEffect(
    () => () => {
      beh.current++;
      zrusitCasovace();
    },
    [],
  );

  return (
    <div ref={korenRef} className={`tv-cut ${aktivni ? 'aktivni' : ''} ${pasy ? 'pasy' : ''} ${konec ? 'konec' : ''}`} aria-hidden>
      <div className="tv-cut-scena">
        {obrazy.map((o) => (
          <div key={o.klic} className="tv-cut-obraz">
            <img
              src={o.url}
              alt=""
              draggable={false}
              className={o.kb ? 'kb' : ''}
              style={o.kb ? { animationDuration: `${Math.max(3, o.trvani / 1000)}s` } : undefined}
            />
          </div>
        ))}
        {video && (
          <div key={video.klic} className={`tv-cut-video ${video.hraje ? 'hraje' : ''}`}>
            <VideoKrok
              youtubeId={video.id}
              zacatek={video.zacatek}
              onHraje={() => {
                setVideo((v) => (v && v.klic === video.klic ? { ...v, hraje: true } : v));
                odlozit(() => setObrazy([]), 1300);
              }}
            />
          </div>
        )}
        {klip && (
          <div key={klip.klic} className={`tv-cut-video tv-cut-klip ${klip.hraje ? 'hraje' : ''}`}>
            <video
              src={klip.url}
              muted
              playsInline
              preload="auto"
              autoPlay
              onLoadedMetadata={(e) => {
                try {
                  if (klip.zacatek > 0) e.currentTarget.currentTime = klip.zacatek;
                } catch {
                  /* posun na začátek klipu není nutný */
                }
              }}
              onPlaying={() => setKlip((v) => (v && v.klic === klip.klic ? { ...v, hraje: true } : v))}
              onError={() => {
                setKlip(null);
                preskocit.current?.();
              }}
            />
          </div>
        )}
        <div className="tv-cut-tma" style={{ opacity: tma.o, transitionDuration: `${tma.ms}ms` }} />
        <div className="tv-cut-vinjeta" />
        <TextPrekryv text={text} />
      </div>
      <div className="tv-cut-pas horni" />
      <div className="tv-cut-pas dolni" />
    </div>
  );
});

export default CutscenaTv;
