import { useEffect, useRef } from 'react';
import type { Iniciativa, Mapa, Token } from '../types';
import type { Kamera } from '../mapa/kamera';
import { easeInOut, easeOut, prizpusobit, prolnoutKamery } from '../mapa/kamera';
import { normalizovatMapu } from '../mapa/tokeny';
import { polozkaNaTahu } from '../mapa/stavy';
import { VykreslovacMapy } from '../mapa/vykreslovac';
import { VideoPozadi } from '../mapa/videoPozadi';
import { zmerPlatno } from './platno';

const KAMERA_MS = 800;
const TOKEN_MS = 300;

interface AnimTokenu {
  zX: number;
  zY: number;
  doX: number;
  doY: number;
  t0: number;
}

/**
 * Mapa na televizi: mlha neprůhledná s měkkými okraji, skryté žetony vynechané, plynulá kamera i pohyb žetonů,
 * dynamická mlha (výhled hráčů přes zdi a dveře) a zvýraznění žetonu na tahu (předej `iniciativa` ze stavu stolu).
 */
export default function MapaTv({ mapa: surova, iniciativa }: { mapa: Mapa | null; iniciativa?: Iniciativa | null }) {
  const platnoRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLDivElement>(null);
  const stavRef = useRef({
    mapa: null as Mapa | null,
    mapaId: -1,
    kamera: null as Kamera | null,
    animKamery: null as { z: Kamera; do: Kamera; t0: number } | null,
    tokeny: new Map<string, AnimTokenu>(),
    naTahu: null as string | null,
    videoHraje: false,
    w: 0,
    h: 0,
    dpr: 1,
  });
  const rafRef = useRef(0);
  const vykreslovacRef = useRef<VykreslovacMapy | null>(null);
  const videoPozadiRef = useRef<VideoPozadi | null>(null);
  const kreslitRef = useRef<() => void>(() => {});

  const naplanovat = () => {
    if (!rafRef.current) rafRef.current = requestAnimationFrame(() => kreslitRef.current());
  };

  kreslitRef.current = () => {
    rafRef.current = 0;
    const c = platnoRef.current;
    const s = stavRef.current;
    const v = vykreslovacRef.current;
    if (!c || !v || !s.mapa) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const ted = performance.now();
    let animuje = false;

    const cil = cilovaKamera(s.mapa, s.w, s.h);
    if (!s.kamera) s.kamera = cil;
    if (s.animKamery) {
      const t = Math.min(1, (ted - s.animKamery.t0) / KAMERA_MS);
      s.kamera = prolnoutKamery(s.animKamery.z, s.animKamery.do, easeInOut(t), s.w, s.h);
      if (t >= 1) s.animKamery = null;
      else animuje = true;
    }
    const k = s.kamera;

    const tokeny: Token[] = s.mapa.tokeny.map((tk) => {
      const a = s.tokeny.get(tk.id);
      if (!a) return tk;
      const t = Math.min(1, (ted - a.t0) / TOKEN_MS);
      if (t < 1) animuje = true;
      const e = easeOut(t);
      return { ...tk, x: a.zX + (a.doX - a.zX) * e, y: a.zY + (a.doY - a.zY) * e };
    });

    const p = s.mapa.podklad;
    if (videoRef.current) {
      videoRef.current.style.width = `${p.sirka}px`;
      videoRef.current.style.height = `${p.vyska}px`;
      videoRef.current.style.transform = `translate3d(${k.x}px, ${k.y}px, 0) scale(${k.zoom})`;
    }

    v.kreslit(ctx, {
      sirka: s.w,
      vyska: s.h,
      dpr: s.dpr,
      kamera: k,
      podklad: p,
      mrizka: s.mapa.mrizka,
      mlha: s.mapa.mlha,
      tokeny,
      tokenyVyhledu: s.mapa.tokeny,
      steny: s.mapa.steny,
      dynamika: s.mapa.dynamika,
      naTahu: s.naTahu,
      cas: ted,
      kreslitPodklad: p.typ !== 'youtube' || !s.videoHraje,
      jmena: true,
    });
    if (animuje || s.naTahu) naplanovat();
  };

  // vykreslovač a velikost plátna
  useEffect(() => {
    const v = new VykreslovacMapy('tv', () => naplanovat());
    vykreslovacRef.current = v;
    const zmerit = () => {
      const c = platnoRef.current;
      if (!c) return;
      const { w, h, dpr } = zmerPlatno(c, 2);
      const s = stavRef.current;
      const zmena = w !== s.w || h !== s.h;
      s.w = w;
      s.h = h;
      s.dpr = dpr;
      if (zmena && s.mapa) {
        s.kamera = cilovaKamera(s.mapa, w, h);
        s.animKamery = null;
      }
      naplanovat();
    };
    zmerit();
    const ro = new ResizeObserver(zmerit);
    if (platnoRef.current) ro.observe(platnoRef.current);
    return () => {
      ro.disconnect();
      v.zrusit();
      vykreslovacRef.current = null;
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // video na pozadí (animovaná mapa)
  useEffect(() => {
    const host = videoRef.current;
    if (!host) return;
    const vp = new VideoPozadi(host, (hraje) => {
      // chvíli počkej, ať se schová titulek videa, než zmizí náhled
      setTimeout(() => {
        stavRef.current.videoHraje = hraje;
        naplanovat();
      }, hraje ? 2600 : 0);
    });
    videoPozadiRef.current = vp;
    return () => {
      vp.zrusit();
      videoPozadiRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // nová data mapy
  useEffect(() => {
    const s = stavRef.current;
    if (!surova) {
      s.mapa = null;
      videoPozadiRef.current?.nastav(null);
      return;
    }
    const m = normalizovatMapu(surova);
    const ted = performance.now();
    const novaMapa = m.id !== s.mapaId;
    if (novaMapa) {
      s.mapaId = m.id;
      s.tokeny.clear();
      s.kamera = null;
      s.animKamery = null;
      s.videoHraje = false;
    } else {
      // plynulý přesun kamery
      const stara = s.mapa;
      const zmenaPohledu = JSON.stringify(stara?.pohled ?? null) !== JSON.stringify(m.pohled ?? null);
      if (zmenaPohledu && s.kamera && s.w > 0) {
        s.animKamery = { z: s.kamera, do: cilovaKamera(m, s.w, s.h), t0: ted };
      }
      // plynulý pohyb žetonů
      const predchozi = new Map((stara?.tokeny ?? []).map((t) => [t.id, t]));
      const aktivni = new Set<string>();
      for (const t of m.tokeny) {
        aktivni.add(t.id);
        const a = s.tokeny.get(t.id);
        const pred = predchozi.get(t.id);
        let zX: number;
        let zY: number;
        if (a) {
          const tt = easeOut(Math.min(1, (ted - a.t0) / TOKEN_MS));
          zX = a.zX + (a.doX - a.zX) * tt;
          zY = a.zY + (a.doY - a.zY) * tt;
        } else if (pred) {
          zX = pred.x;
          zY = pred.y;
        } else continue;
        if (Math.abs(zX - t.x) > 0.01 || Math.abs(zY - t.y) > 0.01) {
          s.tokeny.set(t.id, { zX, zY, doX: t.x, doY: t.y, t0: ted });
        } else {
          s.tokeny.delete(t.id);
        }
      }
      for (const id of [...s.tokeny.keys()]) if (!aktivni.has(id)) s.tokeny.delete(id);
    }
    s.mapa = m;
    videoPozadiRef.current?.nastav(m.podklad.typ === 'youtube' ? m.podklad.youtubeId ?? null : null);
    naplanovat();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [surova]);

  // žeton na tahu (skrytá položka iniciativy ani skrytý žeton se nezvýrazní)
  const polozka = polozkaNaTahu(iniciativa ?? null);
  const naTahu = polozka && !polozka.skryta ? polozka.tokenId : null;
  useEffect(() => {
    const s = stavRef.current;
    const t = naTahu && s.mapa?.tokeny.find((x) => x.id === naTahu);
    s.naTahu = t && !t.skryty ? naTahu : null;
    naplanovat();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [naTahu, surova]);

  return (
    <div className="tv-mapa-obsah">
      <div className="tv-mapa-video" ref={videoRef} aria-hidden />
      <canvas className="tv-mapa-platno" ref={platnoRef} />
    </div>
  );
}

function cilovaKamera(m: Mapa, w: number, h: number): Kamera {
  const p = m.podklad;
  const r = m.pohled && m.pohled.sirka > 0 && m.pohled.vyska > 0 ? m.pohled : { x: 0, y: 0, sirka: p.sirka, vyska: p.vyska };
  return prizpusobit(r, Math.max(1, w), Math.max(1, h), 0);
}
