import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import './tv.css';
import '../tv/prekryvy.css';
import { api, spustitPolling } from '../api';
import { sloucitStav, vychoziStav } from '../types';
import type { Atmosfera, Handout, Nadech, SpoustecReakce, Stav, Stul, SynthZvuk, UdalostZaznam, ZonaZvuku } from '../types';
import { denniDoba, tmaPodleHodiny } from '../harptos';
import { Efekty } from '../tv/efekty';
import { Zablesky } from '../tv/zablesky';
import { Zvuky } from '../tv/zvuky';
import { HudbaPrehravac } from '../tv/youtube';
import Scena from '../tv/Scena';
import Idle from '../tv/Idle';
import TextPrekryv from '../tv/Text';
import Start from '../tv/Start';
import MapaTv from '../tv/MapaTv';
import VideoScena from '../tv/VideoScena';
import IniciativaTv, { rozlozeniIniciativy } from '../tv/Iniciativa';
import OdpoctyTv from '../tv/Odpocty';
import HandoutTv from '../tv/Handout';
import Kostky from '../tv/Kostky';
import type { KostkyAPI } from '../tv/Kostky';
import CasUkazatel from '../tv/CasUkazatel';
import { AmbiencePrehravac } from '../tv/ambience';
import CutscenaTv from '../tv/Cutscena';
import type { CutscenaAPI, CutscenaVazby } from '../tv/Cutscena';
import ReakceNapis, { snimek, zmenyStavu } from '../tv/Reakce';
import type { ReakceNapisAPI, Snimek, TonReakce } from '../tv/Reakce';
import NpcKarta from '../tv/NpcKarta';
import ZahadaTv from '../tv/ZahadaTv';
import NastenkaTv from '../tv/NastenkaTv';
import LosovaniTv from '../tv/LosovaniTv';
import type { LosovaniAPI } from '../tv/LosovaniTv';
import VizitkaTv from '../tv/VizitkaTv';
import type { VizitkaAPI } from '../tv/VizitkaTv';
import KouzloKartaTv from '../tv/KouzloKartaTv';
import type { KouzloKartaAPI } from '../tv/KouzloKartaTv';
import { ZonyAmbience } from '../tv/zonyAmbience';
import { OchranaKlicu, poslouchat } from '../hdmi/kanal';
import type { ZpravaKanalu } from '../hdmi/kanal';
import { useWakeLock } from '../tv/wakeLock';

const POCASI_ATMOSFERA: Partial<Record<string, Atmosfera>> = { dest: 'dest', bourka: 'bourka', snih: 'snih', vanice: 'vanice', mlha: 'mlha' };

const rnd = Math.random;

/** Kolik id událostí z kanálu si pamatovat (proti dvojímu přehrání, když stejnou událost přinese i polling). */
const PAMET_UDALOSTI = 300;

/** Přepíše chráněné klíče (změněné přes kanál a zatím neuložené / nenačtené) lokálními hodnotami. */
function sloucitSOchranou(novy: Stul, stary: Stul | null, ochranaStav: OchranaKlicu, ochranaMapy: OchranaKlicu): Stul {
  if (!stary) return novy;
  const stav = { ...novy.stav } as unknown as Record<string, unknown>;
  const staryStav = stary.stav as unknown as Record<string, unknown>;
  let zmena = false;
  for (const k of ochranaStav.vse()) {
    if (ochranaStav.chraneny(k, novy.verze)) {
      stav[k] = staryStav[k];
      zmena = true;
    }
  }
  let aktivniMapa = novy.aktivniMapa;
  const sl = sloucitStav(stav as Partial<Stav>);
  // lokálně už je jiná mapa, než o které server zatím ví → nech tu, kterou TV má (pokud sedí), jinak žádnou
  if (sl.rezim === 'mapa' && (!aktivniMapa || aktivniMapa.id !== sl.mapa) && stary.aktivniMapa?.id === sl.mapa) aktivniMapa = stary.aktivniMapa;
  if (aktivniMapa && stary.aktivniMapa && aktivniMapa.id === stary.aktivniMapa.id && aktivniMapa !== stary.aktivniMapa) {
    const pred = `${aktivniMapa.id}:`;
    let m: Record<string, unknown> | null = null;
    for (const k of ochranaMapy.vse()) {
      if (!k.startsWith(pred)) continue;
      if (ochranaMapy.chraneny(k, aktivniMapa.verze)) {
        m ??= { ...aktivniMapa };
        const klic = k.slice(pred.length);
        m[klic] = (stary.aktivniMapa as unknown as Record<string, unknown>)[klic];
      }
    }
    if (m) aktivniMapa = m as unknown as Stul['aktivniMapa'];
  }
  if (!zmena && aktivniMapa === novy.aktivniMapa) return novy;
  return { ...novy, stav: stav as unknown as Stav, aktivniMapa };
}

function animuj(el: HTMLElement | null, kf: Keyframe[], opt: KeyframeAnimationOptions) {
  try {
    el?.animate(kf, opt);
  } catch {
    /* nikdy nespadnout */
  }
}

export default function Tv({ id }: { id: string }) {
  /** ?hdmi=1 – televize na kabelu jako druhá obrazovka téhož počítače (okno otevřené z ovladače) */
  const hdmi = useMemo(() => new URLSearchParams(location.search).has('hdmi'), []);
  const [stul, setStul] = useState<Stul | null>(null);
  const [spusteno, setSpusteno] = useState(false);
  const [pripravuji, setPripravuji] = useState(false);
  const [ztraceno, setZtraceno] = useState(false);
  const [maScenu, setMaScenu] = useState(false);
  const [lokalniScena, setLokalniScena] = useState<number | null>(null);

  const stav: Stav = stul ? sloucitStav(stul.stav) : vychoziStav;
  const stulRef = useRef<Stul | null>(null);
  const spustenoRef = useRef(false);
  const infoRef = useRef<Stav['info']>({});
  const zvukyRef = useRef<Zvuky | null>(null);
  const hudbaRef = useRef<HudbaPrehravac | null>(null);
  const ambienceRef = useRef<AmbiencePrehravac | null>(null);
  const ambienceHostRef = useRef<HTMLDivElement>(null);
  const zonyRef = useRef<ZonyAmbience | null>(null);
  const zonyHostRef = useRef<HTMLDivElement>(null);
  const aktivniZonyRef = useRef<ZonaZvuku[]>([]);
  const losRef = useRef<LosovaniAPI>(null);
  const vizRef = useRef<VizitkaAPI>(null);
  const kzRef = useRef<KouzloKartaAPI>(null);
  const kostkyRef = useRef<KostkyAPI>(null);
  const cutRef = useRef<CutscenaAPI>(null);
  const napisRef = useRef<ReakceNapisAPI>(null);
  const cutHudbaRef = useRef(false);
  const posledniReakce = useRef<Map<string, number>>(new Map());
  const snimekRef = useRef<Snimek | null>(null);
  const [cutAktivni, setCutAktivni] = useState(false);
  const cutAktivniRef = useRef(false);
  cutAktivniRef.current = cutAktivni;
  const efektyRef = useRef<Efekty | null>(null);
  const zablyskyRef = useRef<Zablesky | null>(null);
  const bleskRef = useRef<() => void>(() => {});
  const rootRef = useRef<HTMLDivElement>(null);
  const svetRef = useRef<HTMLDivElement>(null);
  const platnoRef = useRef<HTMLCanvasElement>(null);
  const fxPlatnoRef = useRef<HTMLCanvasElement>(null);
  const ytRef = useRef<HTMLDivElement>(null);
  const flashRef = useRef<HTMLDivElement>(null);
  const zasahRef = useRef<HTMLDivElement>(null);
  const vybuchRef = useRef<HTMLDivElement>(null);
  const vybuchBlyskRef = useRef<HTMLDivElement>(null);
  const kouzloRef = useRef<HTMLDivElement>(null);
  const leceniRef = useRef<HTMLDivElement>(null);
  const otresAnim = useRef<Animation | null>(null);
  const casovace = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());

  if (!zvukyRef.current) zvukyRef.current = new Zvuky();

  const odlozit = useCallback((fn: () => void, ms: number) => {
    const t = setTimeout(() => {
      casovace.current.delete(t);
      fn();
    }, ms);
    casovace.current.add(t);
  }, []);

  /* ------------------------------------------------------------ polling + okamžitý kanál (HDMI) */
  const pollRef = useRef<ReturnType<typeof spustitPolling> | null>(null);
  const ochranaStav = useRef(new OchranaKlicu()).current;
  const ochranaMapy = useRef(new OchranaKlicu()).current;
  /** id událostí (kid) už přehraných z kanálu nebo z pollingu */
  const videne = useRef<{ mnozina: Set<string>; fronta: string[] }>({ mnozina: new Set(), fronta: [] });

  const zapamatovat = useCallback((kid: string) => {
    const v = videne.current;
    if (v.mnozina.has(kid)) return false;
    v.mnozina.add(kid);
    v.fronta.push(kid);
    if (v.fronta.length > PAMET_UDALOSTI) v.mnozina.delete(v.fronta.shift()!);
    return true;
  }, []);

  const nastavitStul = useCallback((s: Stul) => {
    stulRef.current = s;
    infoRef.current = { ...(s.stav?.info ?? {}) };
    setStul(s);
  }, []);

  useEffect(() => {
    let ztrataCasovac: ReturnType<typeof setTimeout> | undefined;
    const poll = spustitPolling(id, {
      interval: 600,
      onZmena: (s) => nastavitStul(sloucitSOchranou(s, stulRef.current, ochranaStav, ochranaMapy)),
      onUdalost: (u) => {
        const kid = (u.data as { kid?: unknown } | null)?.kid;
        if (typeof kid === 'string' && !zapamatovat(kid)) return;
        try {
          zpracujRef.current(u);
        } catch (e) {
          console.warn('Událost selhala', e);
        }
      },
      onSpojeni: (ok) => {
        if (ok) {
          clearTimeout(ztrataCasovac);
          ztrataCasovac = undefined;
          setZtraceno(false);
        } else if (!ztrataCasovac) {
          ztrataCasovac = setTimeout(() => setZtraceno(true), 5000);
        }
      },
    });
    pollRef.current = poll;
    return () => {
      poll.zastavit();
      pollRef.current = null;
      clearTimeout(ztrataCasovac);
    };
  }, [id, nastavitStul, ochranaStav, ochranaMapy, zapamatovat]);

  // zprávy z ovladače / mapového editoru v jiném okně téhož prohlížeče: projeví se hned, server je dorovná
  useEffect(() => {
    let obnovaCasovac: ReturnType<typeof setTimeout> | undefined;
    const obnovit = (vynutit = false) => {
      clearTimeout(obnovaCasovac);
      if (vynutit) pollRef.current?.obnovit(true);
      else obnovaCasovac = setTimeout(() => pollRef.current?.obnovit(), 30);
    };
    /** Má TV vše, na co událost odkazuje? Jinak ji nech na pollingu (přijde i s novými daty). */
    const pripravena = (u: Extract<ZpravaKanalu, { druh: 'udalost' }>['u']) => {
      const s = stulRef.current;
      if (!s) return false;
      if (u.typ === 'cutscena') return s.cutsceny?.some((x) => x.id === u.id) ?? false;
      if (u.typ === 'vizitka') return s.hraci?.some((x) => x.id === u.hracId) ?? false;
      if (u.typ === 'zvuk' && u.zvukId != null && !u.synth) return s.zvuky.some((x) => x.id === Number(u.zvukId));
      return true;
    };
    const odhlasit = poslouchat(id, (z) => {
      const s = stulRef.current;
      switch (z.druh) {
        case 'stav': {
          if (!s) return;
          for (const k of Object.keys(z.zmena)) ochranaStav.lokalni(k, z.od, z.seq);
          const stav = { ...s.stav, ...z.zmena } as Stav;
          const sl = sloucitStav(stav);
          // přepnutí na mapu, kterou TV ještě nemá načtenou → načti ji hned (souběžně s ukládáním stavu na serveru)
          if (sl.rezim === 'mapa' && sl.mapa != null && s.aktivniMapa?.id !== sl.mapa) {
            const mapaId = sl.mapa;
            api
              .mapa(mapaId, id)
              .then((m) => {
                const ted = stulRef.current;
                if (!ted) return;
                const st = sloucitStav(ted.stav);
                if (st.rezim !== 'mapa' || st.mapa !== m.id || ted.aktivniMapa?.id === m.id) return;
                nastavitStul({ ...ted, aktivniMapa: m });
              })
              .catch((err) => { console.warn('TV: mapu se nepodařilo načíst, obnovuji celý stav', err); return obnovit(); });
          }
          if (sl.scena != null && !s.sceny.some((x) => x.id === sl.scena)) obnovit();
          nastavitStul({ ...s, stav });
          break;
        }
        case 'stavOk':
          ochranaStav.potvrdit(z.od, z.seq, z.verze);
          if (pollRef.current && pollRef.current.verze() < z.verze) obnovit();
          break;
        case 'stavChyba':
          ochranaStav.zamitnout(z.od, z.seq);
          obnovit(true);
          break;
        case 'mapa': {
          if (!s?.aktivniMapa || s.aktivniMapa.id !== z.mapaId) return;
          for (const k of Object.keys(z.zmena)) ochranaMapy.lokalni(`${z.mapaId}:${k}`, z.od, z.seq);
          nastavitStul({ ...s, aktivniMapa: { ...s.aktivniMapa, ...z.zmena } });
          break;
        }
        case 'mapaOk':
          ochranaMapy.potvrdit(z.od, z.seq, z.verze);
          break;
        case 'mapaChyba':
          ochranaMapy.zamitnout(z.od, z.seq);
          obnovit(true);
          break;
        case 'udalost': {
          const { kid, typ, ...data } = z.u;
          if (videne.current.mnozina.has(kid)) return;
          if (!pripravena(z.u)) {
            obnovit();
            return;
          }
          zapamatovat(kid);
          try {
            zpracujRef.current({ id: 0, typ, data: data as Record<string, unknown> });
          } catch (e) {
            console.warn('Událost selhala', e);
          }
          break;
        }
        case 'obnovit':
          obnovit();
          break;
      }
    });
    return () => {
      clearTimeout(obnovaCasovac);
      odhlasit();
    };
  }, [id, nastavitStul, ochranaStav, ochranaMapy, zapamatovat]);

  /* ------------------------------------------------------------ scéna a prezentace */
  const sceny = useMemo(() => [...(stul?.sceny ?? [])].sort((a, b) => a.poradi - b.poradi), [stul?.sceny]);
  const scenyKlic = sceny.map((s) => s.id).join(',');

  useEffect(() => {
    setLokalniScena(stav.scena);
  }, [stav.scena]);

  const lokalniRef = useRef<number | null>(null);
  lokalniRef.current = lokalniScena;

  useEffect(() => {
    if (!stav.prezentace.zapnuto || sceny.length < 2) return;
    const ms = Math.max(3, stav.prezentace.interval || 20) * 1000;
    const t = setInterval(() => {
      const i = sceny.findIndex((s) => s.id === lokalniRef.current);
      setLokalniScena(sceny[(i + 1) % sceny.length].id);
    }, ms);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stav.prezentace.zapnuto, stav.prezentace.interval, scenyKlic, stav.scena]);

  const aktualniScena = useMemo(
    () => (lokalniScena == null ? null : sceny.find((s) => s.id === lokalniScena) ?? null),
    [lokalniScena, sceny],
  );
  const jeVideo = aktualniScena?.typ === 'youtube' && Boolean(aktualniScena.youtubeId);
  const url = aktualniScena && !jeVideo ? aktualniScena.url : null;
  const videoId = jeVideo ? aktualniScena!.youtubeId : null;
  const videoNahled = jeVideo ? aktualniScena!.url : null;
  const klip = aktualniScena?.typ === 'klip' && aktualniScena.video ? aktualniScena.video : null;

  /* ------------------------------------------------------------ mapa */
  // id musí sedět se stavem: po okamžitém přepnutí z kanálu může mít TV chvíli ještě data předchozí mapy
  const aktivniMapa = stav.rezim === 'mapa' && stul?.aktivniMapa && stul.aktivniMapa.id === stav.mapa ? stul.aktivniMapa : null;
  const mapaViditelna = Boolean(aktivniMapa);
  const [mapaPripojena, setMapaPripojena] = useState(false);
  const posledniMapa = useRef(aktivniMapa);
  if (aktivniMapa) posledniMapa.current = aktivniMapa;

  /* přechody: délka (300–3000 ms) a druh; „žádný“ = 0 */
  const prechodTyp = stav.prechod.typ;
  const prechodDoba = prechodTyp === 'zadny' ? 0 : Math.min(3000, Math.max(300, Number(stav.prechod.delka) || 800));
  const prechodDobaRef = useRef(prechodDoba);
  prechodDobaRef.current = prechodDoba;

  useEffect(() => {
    if (mapaViditelna) {
      setMapaPripojena(true);
      return;
    }
    // po skončení přechodu mapu odpoj (uvolní plátno i případné video)
    const t = setTimeout(() => setMapaPripojena(false), prechodDobaRef.current + 250);
    return () => clearTimeout(t);
  }, [mapaViditelna]);

  /* druh obsahu na obrazovce a jeho změna (pro snap scény po mapě/videu a černou clonu zatmívačky) */
  const druh: 'mapa' | 'video' | 'scena' | 'nic' = mapaViditelna ? 'mapa' : jeVideo ? 'video' : aktualniScena ? 'scena' : 'nic';
  const obsahKlic = mapaViditelna ? `m${aktivniMapa!.id}` : jeVideo ? `v${aktualniScena!.id}` : aktualniScena ? `s${aktualniScena.id}` : 'n';
  const druhRef = useRef({ cur: druh, prev: druh, t: 0 });
  if (druhRef.current.cur !== druh) druhRef.current = { cur: druh, prev: druhRef.current.cur, t: Date.now() };
  const snapScena =
    druh === 'scena' && (druhRef.current.prev === 'mapa' || druhRef.current.prev === 'video') && Date.now() - druhRef.current.t < prechodDoba + 500;
  const [clona, setClona] = useState(0);
  const posledniObsah = useRef(obsahKlic);
  useEffect(() => {
    const pred = posledniObsah.current;
    posledniObsah.current = obsahKlic;
    if (pred === obsahKlic || pred === 'n' || obsahKlic === 'n') return;
    if (prechodTyp === 'zatmivacka') setClona((n) => n + 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [obsahKlic]);

  /* ------------------------------------------------------------ efekty (částice) */
  useEffect(() => {
    const c = platnoRef.current;
    if (!c) return;
    const e = new Efekty(c, () => bleskRef.current());
    efektyRef.current = e;
    e.nastav(stav.atmosfera, stav.intenzita);
    e.start();
    return () => {
      e.zastavit();
      efektyRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // počasí z herního času spustí odpovídající atmosféru, pokud DM žádnou nevybral
  const atmosferaEf: Atmosfera = stav.atmosfera === 'nic' ? POCASI_ATMOSFERA[stav.cas.pocasi] ?? 'nic' : stav.atmosfera;
  useEffect(() => {
    efektyRef.current?.nastav(atmosferaEf, stav.intenzita);
  }, [atmosferaEf, stav.intenzita]);

  useEffect(() => {
    const c = fxPlatnoRef.current;
    if (!c) return;
    const z = new Zablesky(c);
    zablyskyRef.current = z;
    return () => {
      z.zrusit();
      zablyskyRef.current = null;
    };
  }, []);

  /* ------------------------------------------------------------ zvuk a hudba */
  useEffect(() => {
    zvukyRef.current?.nastavHlasitost(stav.hlasitostEfektu);
  }, [stav.hlasitostEfektu]);

  useEffect(() => {
    const z = zvukyRef.current!;
    z.onAktivita = (hraje) => {
      hudbaRef.current?.ztlumit(hraje);
      ambienceRef.current?.ztlumit(hraje);
      zonyRef.current?.ztlumit(hraje);
    };
    return () => {
      z.onAktivita = null;
    };
  }, []);

  const h = stav.hudba;
  useEffect(() => {
    // během cut-scény s vlastní hudbou se stav hudby z ovladače nepřepisuje; po ní se obnoví
    if (cutHudbaRef.current) return;
    hudbaRef.current?.nastav({ zdroj: h.zdroj, prehravat: h.prehravat, hlasitost: h.hlasitost, nahodne: h.nahodne });
  }, [h.zdroj, h.prehravat, h.hlasitost, h.nahodne, spusteno]);

  // ambience: vrstvy se synchronizují podle obsahu, ne podle identity objektu
  const ambienceKlic = JSON.stringify(stav.ambience.map((v) => [v.zdroj, v.hlasitost, v.zapnuta]));
  useEffect(() => {
    ambienceRef.current?.nastav(stav.ambience);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ambienceKlic, spusteno]);

  // zvukové zóny na mapě: když mapa zmizí, ambience zón doznívá
  const onZony = useCallback((aktivni: ZonaZvuku[]) => {
    aktivniZonyRef.current = aktivni;
    zonyRef.current?.nastav(aktivni);
  }, []);
  useEffect(() => {
    if (!mapaPripojena) {
      aktivniZonyRef.current = [];
      zonyRef.current?.nastav([]);
    }
  }, [mapaPripojena]);

  useEffect(
    () => () => {
      hudbaRef.current?.zrusit();
      hudbaRef.current = null;
      ambienceRef.current?.zrusit();
      ambienceRef.current = null;
      zonyRef.current?.zrusit();
      zonyRef.current = null;
      for (const t of casovace.current) clearTimeout(t);
      casovace.current.clear();
    },
    [],
  );

  /* ------------------------------------------------------------ jednorázové efekty */
  const otres = useCallback((amplituda: number, ms: number) => {
    const el = cutAktivniRef.current ? cutRef.current?.koren() ?? svetRef.current : svetRef.current;
    if (!el) return;
    try {
      otresAnim.current?.cancel();
      const A = window.innerWidth * amplituda;
      const n = Math.max(6, Math.round(ms / 33));
      const kf: Keyframe[] = [];
      for (let i = 0; i <= n; i++) {
        const p = i / n;
        const k = (1 - p) * (1 - p) * A;
        kf.push({
          offset: p,
          transform: `translate3d(${((rnd() * 2 - 1) * k).toFixed(1)}px,${((rnd() * 2 - 1) * k * 0.8).toFixed(1)}px,0) rotate(${((rnd() * 2 - 1) * k * 0.012).toFixed(3)}deg) scale(${(1 + 0.04 * (1 - p)).toFixed(4)})`,
        });
      }
      otresAnim.current = el.animate(kf, { duration: ms, easing: 'linear' });
    } catch {
      /* otřes je jen ozdoba a Web Animations nemusí být dostupné */
    }
  }, []);

  const bleskVizual = useCallback(() => {
    animuj(
      flashRef.current,
      [
        { opacity: 0, offset: 0 },
        { opacity: 1, offset: 0.05 },
        { opacity: 0.08, offset: 0.2 },
        { opacity: 0, offset: 0.3 },
        { opacity: 0.6, offset: 0.4 },
        { opacity: 0, offset: 0.6 },
        { opacity: 0, offset: 1 },
      ],
      { duration: 400, easing: 'ease-out' },
    );
  }, []);

  const synth = useCallback((t: SynthZvuk) => {
    try {
      zvukyRef.current?.prehratSynth(t);
    } catch (e) {
      console.warn('Zvuk selhal', e);
    }
  }, []);

  // blesk z bouřky: záblesk hned, hrom s realistickým zpožděním
  bleskRef.current = () => {
    if (!spustenoRef.current) return;
    bleskVizual();
    odlozit(() => synth('hrom'), 350 + rnd() * 900);
  };

  /* ------------------------------------------------------------ cut-scény */
  const cutVazby = useMemo<CutscenaVazby>(
    () => ({
      efekt: (typ) => zpracujRef.current({ id: 0, typ, data: {} }),
      zvuk: (k) => zpracujRef.current({ id: 0, typ: 'zvuk', data: { synth: k.synth, zvukId: k.zvukId } }),
      hudba: (zdroj) => {
        const hp = hudbaRef.current;
        const st = stulRef.current ? sloucitStav(stulRef.current.stav) : vychoziStav;
        if (zdroj) {
          cutHudbaRef.current = true;
          hp?.nastav({ zdroj, prehravat: true, hlasitost: st.hudba.hlasitost, nahodne: false });
        } else {
          cutHudbaRef.current = false;
          hp?.nastav({ zdroj: st.hudba.zdroj, prehravat: st.hudba.prehravat, hlasitost: st.hudba.hlasitost, nahodne: st.hudba.nahodne });
        }
      },
      aktivni: (a) => setCutAktivni(a),
    }),
    [],
  );

  /* ------------------------------------------------------------ automatické reakce */
  const spustReakci = useCallback(
    (kdy: SpoustecReakce, ton: TonReakce) => {
      if (!spustenoRef.current || !stulRef.current) return;
      const nyni = Date.now();
      const posl = posledniReakce.current.get(kdy) ?? 0;
      if (nyni - posl < 900) return;
      const seznam = sloucitStav(stulRef.current.stav).reakce.filter((r) => r.kdy === kdy && r.zapnuta);
      if (!seznam.length) return;
      posledniReakce.current.set(kdy, nyni);
      for (const r of seznam) {
        try {
          if (r.efekt) zpracujRef.current({ id: 0, typ: r.efekt, data: {} });
          if (r.synth || r.zvukId != null) zpracujRef.current({ id: 0, typ: 'zvuk', data: { synth: r.synth ?? undefined, zvukId: r.zvukId ?? undefined } });
          if (r.text?.trim()) napisRef.current?.ukaz(r.text, ton);
        } catch (e) {
          console.warn('Reakce selhala', e);
        }
      }
    },
    [],
  );

  // změny stavu po načtení (smrt na mapě, nové kolo, začátek boje); první snímek se jen zapamatuje
  useEffect(() => {
    if (!stul) return;
    const nyni = snimek(sloucitStav(stul.stav), stul.aktivniMapa ?? null);
    const pred = snimekRef.current;
    snimekRef.current = nyni;
    if (!pred || !spustenoRef.current) return;
    for (const z of zmenyStavu(pred, nyni)) {
      const ton: TonReakce = z === 'smrtHrace' || z === 'smrtNepritele' ? 'cervene' : z === 'zacatekBoje' ? 'zlato' : 'neutral';
      spustReakci(z, ton);
    }
  }, [stul, spustReakci]);

  const dopadHodu = useCallback(
    (hod: { vzorec: string; vysledky: number[] }) => {
      if (!/d20(?!\d)/i.test(hod.vzorec)) return;
      const prirozena = hod.vysledky[0];
      if (prirozena === 20) spustReakci('nat20', 'zlato');
      else if (prirozena === 1) spustReakci('nat1', 'cervene');
    },
    [spustReakci],
  );

  const zpracuj = (u: UdalostZaznam) => {
    if (!spustenoRef.current) return;
    const d = (u.data ?? {}) as Record<string, unknown>;
    switch (u.typ) {
      case 'blesk':
        bleskVizual();
        synth('hrom');
        break;
      case 'otres':
        otres(0.014, 900);
        break;
      case 'zasah':
        animuj(
          zasahRef.current,
          [
            { opacity: 0, offset: 0 },
            { opacity: 1, offset: 0.12 },
            { opacity: 0.35, offset: 0.4 },
            { opacity: 0.8, offset: 0.55 },
            { opacity: 0, offset: 1 },
          ],
          { duration: 700, easing: 'ease-out' },
        );
        otres(0.006, 420);
        break;
      case 'vybuch':
        animuj(
          vybuchRef.current,
          [
            { opacity: 1, transform: 'scale(0.08)', offset: 0 },
            { opacity: 0.95, transform: 'scale(1.1)', offset: 0.35 },
            { opacity: 0, transform: 'scale(2.6)', offset: 1 },
          ],
          { duration: 1100, easing: 'cubic-bezier(.1,.7,.3,1)' },
        );
        animuj(
          vybuchBlyskRef.current,
          [
            { opacity: 0, offset: 0 },
            { opacity: 0.85, offset: 0.06 },
            { opacity: 0, offset: 1 },
          ],
          { duration: 700, easing: 'ease-out' },
        );
        otres(0.02, 1300);
        synth('vybuch');
        break;
      case 'kouzlo':
        animuj(
          kouzloRef.current,
          [
            { opacity: 0, transform: 'scale(0.7)', offset: 0 },
            { opacity: 0.95, transform: 'scale(1)', offset: 0.55 },
            { opacity: 0, transform: 'scale(1.25)', offset: 1 },
          ],
          { duration: 1700, easing: 'ease-in-out' },
        );
        zablyskyRef.current?.kouzlo();
        synth('kouzlo');
        break;
      case 'leceni':
        animuj(
          leceniRef.current,
          [
            { opacity: 0, offset: 0 },
            { opacity: 0.9, offset: 0.35 },
            { opacity: 0, offset: 1 },
          ],
          { duration: 2800, easing: 'ease-in-out' },
        );
        zablyskyRef.current?.leceni();
        synth('leceni');
        break;
      case 'zvuk': {
        const s = d.synth as SynthZvuk | undefined;
        const zid = d.zvukId;
        if (typeof s === 'string') synth(s);
        else if (zid != null) {
          const zv = stulRef.current?.zvuky.find((x) => x.id === Number(zid));
          if (zv) zvukyRef.current?.prehratUrl(zv.url);
        }
        break;
      }
      case 'hod':
        kostkyRef.current?.pridat({
          vzorec: String(d.vzorec ?? ''),
          vysledky: Array.isArray(d.vysledky) ? (d.vysledky as unknown[]).map(Number) : [],
          modifikator: Number(d.modifikator) || 0,
          soucet: Number(d.soucet) || 0,
          popis: String(d.popis ?? ''),
          kdo: String(d.kdo ?? ''),
        });
        break;
      case 'cutscena': {
        const c = stulRef.current?.cutsceny?.find((x) => x.id === Number(d.id));
        if (c) cutRef.current?.spustit(c);
        break;
      }
      case 'losovani': {
        const jmena = Array.isArray(d.jmena) ? (d.jmena as unknown[]).map(String) : [];
        losRef.current?.spustit({ jmena, vybrany: Number(d.vybrany) || 0, otazka: String(d.otazka ?? '') });
        break;
      }
      case 'vizitka': {
        const hrac = stulRef.current?.hraci?.find((x) => x.id === Number(d.hracId));
        if (hrac) vizRef.current?.ukaz(hrac);
        break;
      }
      case 'kouzloKarta':
        if (typeof d.klic === 'string' && d.klic) {
          kzRef.current?.ukaz(d.klic, String(d.kdo ?? ''));
          synth('kouzlo');
        }
        break;
      case 'hudba': {
        const p = d.prikaz;
        if (p === 'dalsi' || p === 'predchozi' || p === 'znovu') hudbaRef.current?.prikaz(p);
        break;
      }
    }
  };
  const zpracujRef = useRef(zpracuj);
  zpracujRef.current = zpracuj;

  /* ------------------------------------------------------------ start, fullscreen, kurzor */
  const prepniCelouObrazovku = useCallback(() => {
    try {
      if (document.fullscreenElement) void document.exitFullscreen();
      else void document.documentElement.requestFullscreen().catch(() => /* celou obrazovku může prohlížeč odmítnout, aplikace běží dál */ {});
    } catch {
      /* celou obrazovku může prohlížeč odmítnout, aplikace běží dál */
    }
  }, []);

  const nahlasitInfo = useCallback(
    (zmena: Partial<Stav['info']>) => {
      infoRef.current = { ...infoRef.current, ...zmena };
      api.zmenitStav(id, { info: infoRef.current }).catch((err) => console.warn('TV: nahlášení stavu selhalo', err));
    },
    [id],
  );

  const wakeLock = useWakeLock(spusteno);

  const spustit = async () => {
    if (pripravuji || spustenoRef.current) return;
    setPripravuji(true);
    try {
      await zvukyRef.current?.start();
    } catch (e) {
      console.warn('Audio se nepodařilo spustit', e);
    }
    zvukyRef.current?.nastavHlasitost(stav.hlasitostEfektu);
    const host = ytRef.current;
    if (host && !hudbaRef.current) {
      const hp = new HudbaPrehravac(host, (skladba) => nahlasitInfo({ skladba }));
      hudbaRef.current = hp;
      hp.nastav({ zdroj: h.zdroj, prehravat: h.prehravat, hlasitost: h.hlasitost, nahodne: h.nahodne });
      hp.init().catch((e) => console.warn('YouTube se nepodařilo spustit', e));
    }
    const amb = ambienceHostRef.current;
    if (amb && !ambienceRef.current) {
      const ap = new AmbiencePrehravac(amb);
      ambienceRef.current = ap;
      ap.nastav(stav.ambience);
    }
    const zh = zonyHostRef.current;
    if (zh && !zonyRef.current) {
      const zp = new ZonyAmbience(zh);
      zonyRef.current = zp;
      zp.nastav(aktivniZonyRef.current);
    }
    spustenoRef.current = true;
    setSpusteno(true);
    setPripravuji(false);
    nahlasitInfo({ tvAktivni: new Date().toISOString() });
  };

  /** HDMI: jedno kliknutí na televizi zapne celou obrazovku i zvuk (obojí potřebuje gesto uživatele). */
  const spustitHdmi = () => {
    try {
      if (!document.fullscreenElement) void document.documentElement.requestFullscreen().catch(() => /* celou obrazovku může prohlížeč odmítnout, aplikace běží dál */ {});
    } catch {
      /* celou obrazovku může prohlížeč odmítnout, aplikace běží dál */
    }
    void spustit();
  };

  // tep TV, ať ovladač ví, že obrazovka běží
  useEffect(() => {
    if (!spusteno) return;
    const t = setInterval(() => nahlasitInfo({ tvAktivni: new Date().toISOString() }), 8000);
    return () => clearInterval(t);
  }, [spusteno, nahlasitInfo]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.key === 'f' || e.key === 'F') && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        prepniCelouObrazovku();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [prepniCelouObrazovku]);

  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined;
    const root = rootRef.current;
    const ukaz = () => {
      root?.classList.remove('bez-kurzoru');
      clearTimeout(t);
      t = setTimeout(() => root?.classList.add('bez-kurzoru'), 3000);
    };
    ukaz();
    window.addEventListener('mousemove', ukaz);
    return () => {
      window.removeEventListener('mousemove', ukaz);
      clearTimeout(t);
    };
  }, []);

  useEffect(() => {
    const prev = document.title;
    document.title = stul?.nazev ? `${stul.nazev} – TV` : 'DnD scéna – TV';
    return () => {
      document.title = prev;
    };
  }, [stul?.nazev]);

  /* ------------------------------------------------------------ vykreslení */
  const posledniNadech = useRef<Exclude<Nadech, 'nic'>>('noc');
  if (stav.nadech !== 'nic') posledniNadech.current = stav.nadech;
  const barvaNadechu = stav.nadech !== 'nic' ? stav.nadech : posledniNadech.current;
  // automatické světlo podle herní hodiny: tma a nádech (noc chladně modrá, svítání/soumrak teple oranžová)
  const auto = stav.cas.automatickeSvetlo;
  const doba = denniDoba(stav.cas.hodina);
  const tmaZakladni = Math.max(0, Number.isFinite(stav.tma) ? stav.tma : 0);
  // když mapa sama řeší den a noc (svetloDne), automatickou tmu TV nepřidává – jinak by se ztmavení sčítalo
  const mapaSamaSvetlo = mapaViditelna && Boolean((aktivniMapa ?? posledniMapa.current)?.doplnky?.svetloDne);
  const tma = Math.max(0, Math.min(0.9, auto && !mapaSamaSvetlo ? Math.max(tmaZakladni, tmaPodleHodiny(stav.cas.hodina)) : tmaZakladni));
  const autoNadech: { barva: Exclude<Nadech, 'nic'>; sila: number } | null =
    auto && stav.nadech === 'nic' ? (doba === 'noc' ? { barva: 'noc', sila: 0.85 } : doba === 'den' ? null : { barva: 'zlato', sila: 0.32 }) : null;
  const posledniAutoNadech = useRef<Exclude<Nadech, 'nic'>>('noc');
  if (autoNadech) posledniAutoNadech.current = autoNadech.barva;
  const nadechAktivni = stav.nadech !== 'nic' || Boolean(autoNadech);
  const barvaNadechuEf: Exclude<Nadech, 'nic'> = stav.nadech !== 'nic' ? barvaNadechu : autoNadech ? autoNadech.barva : posledniAutoNadech.current;
  const silaNadechu = stav.nadech !== 'nic' ? 1 : autoNadech ? autoNadech.sila : 0;
  const tokeny = stul?.aktivniMapa?.tokeny ?? [];
  const npcObj = stav.npc.id != null ? stul?.npc?.find((x) => x.id === stav.npc.id) ?? null : null;
  const recViditelna = stav.text.viditelny && stav.text.styl === 'rec';
  const skrytVykrik = {
    nat20: stav.reakce.some((r) => r.kdy === 'nat20' && r.zapnuta && r.text.trim()),
    nat1: stav.reakce.some((r) => r.kdy === 'nat1' && r.zapnuta && r.text.trim()),
  };
  const zahadaObj = stav.zahada.id != null ? stul?.zahady?.find((x) => x.id === stav.zahada.id) ?? null : null;
  const volnyObrazek = stav.handout.id == null ? stav.handout.obrazek ?? null : null;
  const handoutObj: Handout | null = volnyObrazek
    ? { id: -1, url: volnyObrazek.url, nazev: volnyObrazek.nazev, text: volnyObrazek.text ?? '', poradi: 0 }
    : stav.handout.id != null
      ? stul?.handouty?.find((x) => x.id === stav.handout.id) ?? null
      : null;

  return (
    <div
      className={`tv ${cutAktivni ? 'cutscena' : ''} ${npcObj && stav.npc.viditelny && recViditelna ? 'npc-rec' : ''} ${npcObj && stav.npc.viditelny ? 'npc-viditelne' : ''}`}
      ref={rootRef}
      data-prechod={prechodTyp}
      style={{ ['--pr-d' as string]: `${prechodDoba}ms`, ['--pr-pol' as string]: `${Math.round(prechodDoba / 2)}ms` }}
    >
      <div className="tv-svet" ref={svetRef}>
        <Idle nazev={stul?.nazev ?? ''} skryty={maScenu || url != null || jeVideo || mapaViditelna} />
        <Scena url={url} cely={stav.prizpusobeni === 'cely'} kenBurns={stav.kenBurns && !klip} klip={klip} onMa={setMaScenu} typ={prechodTyp} doba={prechodDoba} snap={snapScena} drzet={jeVideo} />
        <VideoScena youtubeId={videoId} nahled={videoNahled} doba={prechodDoba} />
        <div className={`tv-mapa ${mapaViditelna ? 'viditelna' : mapaPripojena ? 'pripojena' : ''}`}>
          {(mapaPripojena || mapaViditelna) && (
            <MapaTv
              mapa={aktivniMapa ?? posledniMapa.current}
              iniciativa={stav.iniciativa}
              cas={stav.cas}
              kameraSleduje={stav.kameraSleduje}
              onZony={onZony}
              boj={stav.boj}
              hraci={stul?.hraci}
            />
          )}
        </div>
        {clona > 0 && <div className="tv-prechod-cerna" key={clona} />}
        <div className={`tv-nadech a ${barvaNadechuEf}`} style={{ opacity: nadechAktivni ? silaNadechu : 0 }} />
        <div className={`tv-nadech b ${barvaNadechuEf}`} style={{ opacity: nadechAktivni ? silaNadechu : 0 }} />
        <div className="tv-tma" style={{ opacity: tma }} />
        <div className="tv-vinjeta" style={{ opacity: Math.min(1, 0.3 + tma * 1.1) }} />
        <canvas className="tv-castice" ref={platnoRef} />
      </div>

      <div className="tv-fx" aria-hidden>
        <div className="tv-fx-blesk" ref={flashRef} />
        <div className="tv-fx-zasah" ref={zasahRef} />
        <div className="tv-fx-vybuch-blysk" ref={vybuchBlyskRef} />
        <div className="tv-fx-vybuch" ref={vybuchRef} />
        <div className="tv-fx-kouzlo" ref={kouzloRef} />
        <div className="tv-fx-leceni" ref={leceniRef} />
        <canvas className="tv-fx-platno" ref={fxPlatnoRef} />
      </div>

      <TextPrekryv text={stav.text} />
      <NpcKarta npc={npcObj} viditelny={stav.npc.viditelny} sReci={recViditelna} rec={recViditelna && Boolean(stav.text.titulek.trim())} />

      <IniciativaTv ini={stav.iniciativa} tokeny={tokeny} odpocty={stav.odpocty} />
      {rozlozeniIniciativy(stav.iniciativa) !== 'sloupec' && <OdpoctyTv odpocty={stav.odpocty} umisteni="vlevo-dole" />}
      <CasUkazatel cas={stav.cas} />
      <HandoutTv handout={handoutObj} viditelny={stav.handout.viditelny} />
      <Kostky
        ref={kostkyRef}
        onDopad={dopadHodu}
        skrytVykrik={skrytVykrik}
        onStart={(krit) => {
          try {
            zvukyRef.current?.prehratKostky(krit);
          } catch (e) {
            console.warn('Zvuk kostek selhal', e);
          }
        }}
      />

      <NastenkaTv stulId={id} verze={stul?.verze} viditelna={stav.nastenka.viditelna} />
      <ZahadaTv zahada={zahadaObj} viditelna={stav.zahada.viditelna} />
      <VizitkaTv ref={vizRef} />
      <KouzloKartaTv ref={kzRef} />
      <LosovaniTv
        ref={losRef}
        onStart={() => {
          try {
            zvukyRef.current?.prehratLosovani(4.2);
          } catch (e) {
            console.warn('Zvuk losování selhal', e);
          }
        }}
      />

      <CutscenaTv ref={cutRef} vazby={cutVazby} />
      <ReakceNapis ref={napisRef} />

      {ztraceno && <div className="tv-spojeni">Spojení ztraceno…</div>}

      <div className="tv-yt" ref={ytRef} aria-hidden />
      <div className="tv-yt-amb" ref={ambienceHostRef} aria-hidden />
      <div className="tv-yt-amb" ref={zonyHostRef} aria-hidden />

      {spusteno && (
        <div className="tv-stavovy-radek" aria-hidden>
          {wakeLock === 'drzi' ? '🔆 Obrazovka nezhasne' : wakeLock === 'nelze' ? '⚠ Obrazovka může usnout – nech počítač v zásuvce' : '…'}
          <span> · F = celá obrazovka</span>
        </div>
      )}

      {!spusteno && (
        <Start
          id={id}
          nazev={stul?.nazev ?? ''}
          pripravuji={pripravuji}
          hdmi={hdmi}
          host={Boolean(stul?.hostVlastnik)}
          onSpustit={hdmi ? spustitHdmi : spustit}
          onCelaObrazovka={prepniCelouObrazovku}
        />
      )}
    </div>
  );
}
