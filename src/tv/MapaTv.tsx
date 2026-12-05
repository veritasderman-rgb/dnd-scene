import { useEffect, useRef } from 'react';
import type { HerniCas, HracVerejny, Iniciativa, Mapa, SablonaDosahu, StavBoje, Token, ZonaZvuku } from '../types';
import type { PrekryvBoje } from '../boj/kresleniBoje';
import { dosahTahu, prekryvTahu, rychlostZetonuBoj } from '../boj/model';
import type { Kamera, Obdelnik } from '../mapa/kamera';
import { easeInOut, easeOut, prizpusobit, prolnoutKamery } from '../mapa/kamera';
import { aktivniZony } from '../mapa/efekty';
import { normalizovatMapu } from '../mapa/tokeny';
import { polozkaNaTahu } from '../mapa/stavy';
import { VykreslovacMapy } from '../mapa/vykreslovac';
import { VideoPozadi } from '../mapa/videoPozadi';
import { naZmenuDpr, zmerPlatno } from './platno';
import { DOZNIVANI_MS, UKAZAT_POHYB_MS, kreslitTazeni, pohybViditelny, vykresZPohybu } from '../mapa/tazeni';
import type { VykresTazeni } from '../mapa/tazeni';
import { poslouchat, stulZAdresy } from '../hdmi/kanal';

const KAMERA_MS = 800;
/** přesun kamery za žetonem na tahu */
const SLEDOVANI_MS = 900;
/** kolik políček kolem žetonu na tahu má být vidět (šířka × výška) */
const SLEDOVANI_POLI: [number, number] = [8, 5];
const TOKEN_MS = 300;
/** prolnutí šablony dosahu při objevení / zmizení */
const SABLONA_MS = 450;
/** kreslení nového úseku trasy */
const TRASA_MS = 1600;

interface StavSablony {
  s: SablonaDosahu;
  t0: number;
  ven: boolean;
}

/** Tažení žetonu / pravítko z editoru (živě) nebo hotový přesun (doznívá). */
interface ZiveTazeni {
  d: VykresTazeni;
  /** čas puštění (null = pořád se táhne) */
  konec: number | null;
  /** smí to hráči vidět (skrytý žeton / mlha) */
  ok: boolean;
}

interface AnimTokenu {
  zX: number;
  zY: number;
  doX: number;
  doY: number;
  t0: number;
}

interface PropsMapyTv {
  mapa: Mapa | null;
  /** iniciativa ze stavu stolu – zvýrazní žeton na tahu */
  iniciativa?: Iniciativa | null;
  /** herní čas (Stav.cas) – když má mapa zapnuté doplnky.svetloDne, stmívá se podle hodiny a světla žetonů svítí */
  cas?: HerniCas;
  /** kamera plynule sleduje žeton na tahu (Stav.kameraSleduje) */
  kameraSleduje?: boolean;
  /** zvukové zóny, ve kterých stojí aspoň jeden viditelný hráčský žeton; volá se při každé změně této množiny */
  onZony?: (aktivni: ZonaZvuku[]) => void;
  /** bojový režim (Stav.boj): při zapnutém ukazatDosahNaTv ukáže dosah pohybu a trasu žetonu na tahu */
  boj?: StavBoje | null;
  /** hráči (rychlost z profilu hráče pro dosah na TV) */
  hraci?: HracVerejny[];
}

/**
 * Mapa na televizi: mlha neprůhledná s měkkými okraji, skryté žetony vynechané, plynulá kamera i pohyb žetonů,
 * dynamická mlha (výhled hráčů přes zdi a dveře), zvýraznění žetonu na tahu (předej `iniciativa` ze stavu stolu),
 * efekty na mapě, den a noc (`cas`), sledování tahu kamerou (`kameraSleduje`) a zvukové zóny (`onZony`).
 */
export default function MapaTv({ mapa: surova, iniciativa, cas, kameraSleduje, onZony, boj, hraci }: PropsMapyTv) {
  const platnoRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLDivElement>(null);
  const stavRef = useRef({
    mapa: null as Mapa | null,
    mapaId: -1,
    kamera: null as Kamera | null,
    animKamery: null as { z: Kamera; do: Kamera; t0: number; ms: number } | null,
    /** klíč cíle kamery (pohled / sledovaný žeton a jeho pozice) – při změně se kamera plynule přesune */
    cilKamery: '',
    sledovat: false,
    hodina: null as number | null,
    tokeny: new Map<string, AnimTokenu>(),
    naTahu: null as string | null,
    boj: null as StavBoje | null,
    hraci: [] as HracVerejny[],
    prekryv: { klic: '', p: null as PrekryvBoje | null },
    videoHraje: false,
    sablony: new Map<string, StavSablony>(),
    trasaBodu: 0,
    trasaT0: 0,
    /** živá tažení a doznívající přesuny podle id žetonu ('' = pravítko) */
    zive: new Map<string, ZiveTazeni>(),
    /** id přesunů, které TV už ukázala (kanál i polling) */
    videnePohyby: new Set<string>(),
    pohybInit: false,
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

    const sledovany = s.sledovat && s.naTahu ? s.mapa.tokeny.find((t) => t.id === s.naTahu) ?? null : null;
    const klic = sledovany ? `t:${sledovany.id}:${Math.round(sledovany.x)}:${Math.round(sledovany.y)}` : `p:${JSON.stringify(s.mapa.pohled ?? null)}`;
    const cil = sledovany ? kameraNaZeton(s.mapa, sledovany, s.w, s.h) : cilovaKamera(s.mapa, s.w, s.h);
    if (!s.kamera) {
      s.kamera = cil;
      s.cilKamery = klic;
    } else if (klic !== s.cilKamery) {
      const zeSledovani = s.cilKamery.startsWith('t:') || klic.startsWith('t:');
      s.cilKamery = klic;
      if (s.w > 0) s.animKamery = { z: s.kamera, do: cil, t0: ted, ms: zeSledovani ? SLEDOVANI_MS : KAMERA_MS };
    }
    if (s.animKamery) {
      const t = Math.min(1, (ted - s.animKamery.t0) / s.animKamery.ms);
      s.kamera = prolnoutKamery(s.animKamery.z, s.animKamery.do, easeInOut(t), s.w, s.h);
      if (t >= 1) s.animKamery = null;
      else animuje = true;
    }
    const k = s.kamera;

    // tažení: doznívání a živá pozice taženého žetonu
    for (const [id, z] of s.zive) {
      if (z.konec != null && ted - z.konec > UKAZAT_POHYB_MS + DOZNIVANI_MS) s.zive.delete(id);
      else animuje = true;
    }
    const tokeny: Token[] = s.mapa.tokeny.map((tk) => {
      const z = s.zive.get(tk.id);
      if (z && z.ok && z.konec == null) return { ...tk, x: z.d.x, y: z.d.y };
      const a = s.tokeny.get(tk.id);
      if (!a) return tk;
      const t = Math.min(1, (ted - a.t0) / TOKEN_MS);
      if (t < 1) animuje = true;
      const e = easeOut(t);
      return { ...tk, x: a.zX + (a.doX - a.zX) * e, y: a.zY + (a.doY - a.zY) * e };
    });

    // šablony dosahu: prolínání
    const pruhlednost = new Map<string, number>();
    const sablony: SablonaDosahu[] = [];
    for (const [id, x] of s.sablony) {
      const t = Math.min(1, (ted - x.t0) / SABLONA_MS);
      const a = x.ven ? 1 - t : t;
      if (x.ven && t >= 1) {
        s.sablony.delete(id);
        continue;
      }
      if (t < 1) animuje = true;
      pruhlednost.set(id, easeInOut(Math.max(0, Math.min(1, a))));
      sablony.push({ ...x.s, verejna: true });
    }
    // trasa: kreslení nového úseku, pulzující poslední zastávka
    const trasa = s.mapa.doplnky?.trasa;
    const trasaVidet = !!trasa && trasa.verejna && trasa.body.length > 0;
    const postupTrasy = trasaVidet ? Math.min(1, (ted - s.trasaT0) / TRASA_MS) : 1;
    if (trasaVidet) animuje = true;

    const p = s.mapa.podklad;
    if (videoRef.current) {
      videoRef.current.style.width = `${p.sirka}px`;
      videoRef.current.style.height = `${p.vyska}px`;
      videoRef.current.style.transform = `translate3d(${k.x}px, ${k.y}px, 0) scale(${k.zoom})`;
    }

    // bojový režim: dosah pohybu a trasa žetonu na tahu (počítá se jen při změně)
    let prekryv: PrekryvBoje | null = null;
    const bj = s.boj;
    if (bj?.tah && bj.pravidla.ukazatDosahNaTv && s.naTahu && bj.tah.tokenId === s.naTahu) {
      const tz = s.mapa.tokeny.find((x) => x.id === s.naTahu);
      if (tz && !tz.skryty) {
        const tah = bj.tah;
        const klicP = `${s.hraci.length}|${s.mapa.id}|${s.mapa.verze}|${tz.x},${tz.y},${tz.velikost},${tz.rychlost ?? ''}|${tah.polozkaId}|${tah.ujito}|${tah.sprint}|${tah.obtiznyTeren}|${tah.trasa.length}|${bj.pravidla.diagonaly}`;
        if (s.prekryv.klic !== klicP) {
          const r = rychlostZetonuBoj(tz, null, s.hraci);
          const d = dosahTahu(s.mapa, bj, tz, r);
          s.prekryv = { klic: klicP, p: prekryvTahu(s.mapa, bj, tz, r, d?.dosah ?? null, true) };
        }
        prekryv = s.prekryv.p;
      }
    }

    const animaceMapy = v.kreslit(ctx, {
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
      doplnky: s.mapa.doplnky ? { ...s.mapa.doplnky, sablony } : null,
      pruhlednostSablon: pruhlednost,
      postupTrasy: easeInOut(postupTrasy),
      hodina: s.hodina,
      boj: prekryv,
      podZetony: s.zive.size ? (c) => kreslitZive(c, 'pod', ted) : undefined,
    });
    if (s.zive.size) kreslitZive(ctx, 'nad', ted);
    if (animuje || animaceMapy || s.naTahu) naplanovat();
  };

  /** Živá tažení a doznívající přesuny (jen ty, které smí hráči vidět). */
  function kreslitZive(ctx: CanvasRenderingContext2D, cast: 'pod' | 'nad', ted: number) {
    const s = stavRef.current;
    if (!s.mapa || !s.kamera) return;
    for (const z of s.zive.values()) {
      if (!z.ok) continue;
      const po = z.konec == null ? 0 : ted - z.konec;
      const alfa = po <= UKAZAT_POHYB_MS ? 1 : Math.max(0, 1 - (po - UKAZAT_POHYB_MS) / DOZNIVANI_MS);
      kreslitTazeni(ctx, z.d, s.kamera, s.dpr, s.mapa.mrizka, { tv: true, alfa, cast });
    }
  }

  /** Smí hráči vidět tažení? Skrytý žeton nikdy, nepřítel jen celou trasou v odkryté oblasti a ve výhledu. */
  const viditelne = (d: VykresTazeni): boolean => {
    const s = stavRef.current;
    if (!s.mapa) return false;
    if (!d.tokenId) return true; // pravítko PJ (předvolba „Ukázat měření na TV“)
    const t = s.mapa.tokeny.find((x) => x.id === d.tokenId);
    return pohybViditelny(s.mapa, t, [...d.trasa, [d.x, d.y]], vykreslovacRef.current?.posledniVyhled ?? null);
  };

  // tažení z editoru / bojové obrazovky v jiném okně téhož prohlížeče (TV přes HDMI)
  useEffect(() => {
    const stul = stulZAdresy();
    if (!stul) return;
    return poslouchat(stul, (z) => {
      if (z.druh !== 'tazeni') return;
      const s = stavRef.current;
      if (!s.mapa || s.mapa.id !== z.mapaId) return;
      if (!z.data) {
        for (const [id, x] of s.zive) if (x.konec == null) s.zive.delete(id);
      } else {
        if (z.konec && z.data.id) {
          if (s.videnePohyby.has(z.data.id)) return;
          s.videnePohyby.add(z.data.id);
        }
        s.zive.set(z.data.tokenId, { d: z.data, konec: z.konec ? performance.now() : null, ok: viditelne(z.data) });
      }
      naplanovat();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // hotový přesun ze stavu (polling – i Chromecast): ukázat na ~2 s
  const posledniPohyb = boj?.pohyb ?? null;
  useEffect(() => {
    const s = stavRef.current;
    const p = posledniPohyb;
    if (!s.pohybInit) {
      // při načtení TV staré přesuny neukazuj
      s.pohybInit = true;
      if (p) s.videnePohyby.add(p.id);
      return;
    }
    if (!p || s.videnePohyby.has(p.id)) return;
    s.videnePohyby.add(p.id);
    if (!s.mapa || s.mapa.id !== p.mapaId) return;
    const d = vykresZPohybu(p, s.mapa.tokeny.find((x) => x.id === p.tokenId));
    d.id = p.id;
    s.zive.set(p.tokenId, { d, konec: performance.now(), ok: viditelne(d) });
    naplanovat();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [posledniPohyb?.id]);

  // vykreslovač a velikost plátna
  useEffect(() => {
    const v = new VykreslovacMapy('tv', () => naplanovat());
    vykreslovacRef.current = v;
    const zmerit = () => {
      const c = platnoRef.current;
      if (!c) return;
      const { w, h, dpr } = zmerPlatno(c, 3);
      const s = stavRef.current;
      const zmena = w !== s.w || h !== s.h;
      s.w = w;
      s.h = h;
      s.dpr = dpr;
      if (zmena && s.mapa) {
        // kamera se přepočítá v dalším snímku (včetně sledování tahu)
        s.kamera = null;
        s.animKamery = null;
      }
      naplanovat();
    };
    zmerit();
    const ro = new ResizeObserver(zmerit);
    if (platnoRef.current) ro.observe(platnoRef.current);
    // okno přetažené na televizi s jiným měřítkem → přepočítej rozlišení plátna
    const odhlasitDpr = naZmenuDpr(zmerit);
    return () => {
      ro.disconnect();
      odhlasitDpr();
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
    // šablony dosahu (jen veřejné): nové se prolnou dovnitř, smazané / skryté ven
    const verejne = new Map(m.doplnky.sablony.filter((x) => x.verejna).map((x) => [x.id, x]));
    if (novaMapa) {
      s.sablony.clear();
      for (const [sid, x] of verejne) s.sablony.set(sid, { s: x, t0: ted - SABLONA_MS, ven: false });
    } else {
      for (const [sid, x] of verejne) {
        const st = s.sablony.get(sid);
        if (!st) s.sablony.set(sid, { s: x, t0: ted, ven: false });
        else if (st.ven) {
          // vrací se dřív, než stihla zmizet – pokračuj z aktuální průhlednosti
          const a = 1 - Math.min(1, (ted - st.t0) / SABLONA_MS);
          s.sablony.set(sid, { s: x, t0: ted - a * SABLONA_MS, ven: false });
        } else st.s = x;
      }
      for (const [sid, st] of s.sablony) {
        if (verejne.has(sid) || st.ven) continue;
        const a = Math.min(1, (ted - st.t0) / SABLONA_MS);
        s.sablony.set(sid, { ...st, t0: ted - (1 - a) * SABLONA_MS, ven: true });
      }
    }
    // trasa: přibyla zastávka → nakresli nový úsek
    const bodu = m.doplnky.trasa && m.doplnky.trasa.verejna ? m.doplnky.trasa.body.length : 0;
    if (!novaMapa && bodu > s.trasaBodu && bodu >= 2) s.trasaT0 = ted;
    else if (novaMapa) s.trasaT0 = ted - TRASA_MS;
    s.trasaBodu = bodu;

    if (novaMapa) {
      s.mapaId = m.id;
      s.tokeny.clear();
      s.kamera = null;
      s.animKamery = null;
      s.cilKamery = '';
      s.videoHraje = false;
    } else {
      // přesun kamery (změna pohledu / sledovaného žetonu) se řeší při kreslení podle klíče cíle
      const stara = s.mapa;
      // plynulý pohyb žetonů
      const predchozi = new Map((stara?.tokeny ?? []).map((t) => [t.id, t]));
      const aktivni = new Set<string>();
      for (const t of m.tokeny) {
        aktivni.add(t.id);
        const zt = s.zive.get(t.id);
        if (zt && Math.abs(zt.d.x - t.x) < 0.6 && Math.abs(zt.d.y - t.y) < 0.6) {
          // žeton přišel tam, kam ho TV už ukázala při tažení – bez animace zpět a znovu
          s.tokeny.delete(t.id);
          continue;
        }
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

  // bojový režim (dosah na TV)
  useEffect(() => {
    stavRef.current.boj = boj && iniciativa?.zapnuta ? boj : null;
    stavRef.current.hraci = hraci ?? [];
    naplanovat();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [boj, iniciativa?.zapnuta, hraci]);

  // sledování tahu kamerou (jen při zapnuté iniciativě)
  const sledovat = Boolean(kameraSleduje && iniciativa?.zapnuta);
  useEffect(() => {
    stavRef.current.sledovat = sledovat;
    naplanovat();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sledovat]);

  // herní hodina (den a noc)
  const hodina = cas && Number.isFinite(cas.hodina) ? cas.hodina : null;
  useEffect(() => {
    stavRef.current.hodina = hodina;
    naplanovat();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hodina]);

  // zvukové zóny s hráči: oznam změnu množiny (včetně změny zdroje / hlasitosti aktivní zóny)
  const onZonyRef = useRef(onZony);
  onZonyRef.current = onZony;
  const posledniZony = useRef('');
  useEffect(() => {
    const m = surova ? normalizovatMapu(surova) : null;
    const aktivni = aktivniZony(m);
    const podpis = aktivni.map((z) => `${z.id}|${z.zdroj}|${z.hlasitost}|${z.nazev}`).join('\n');
    if (podpis === posledniZony.current) return;
    posledniZony.current = podpis;
    onZonyRef.current?.(aktivni);
  }, [surova]);
  useEffect(
    () => () => {
      if (posledniZony.current) onZonyRef.current?.([]);
      posledniZony.current = '';
    },
    [],
  );

  return (
    <div className="tv-mapa-obsah">
      <div className="tv-mapa-video" ref={videoRef} aria-hidden />
      <canvas className="tv-mapa-platno" ref={platnoRef} />
    </div>
  );
}

/** Kamera na žeton na tahu: kolem něj ~8 × 5 políček (doplněno na poměr obrazovky), sevřeno do mapy. */
function kameraNaZeton(m: Mapa, t: Token, w: number, h: number): Kamera {
  const p = m.podklad;
  const v = m.mrizka.velikost;
  const pomer = Math.max(0.1, w / Math.max(1, h));
  let sirka = Math.max(SLEDOVANI_POLI[0] * v, t.velikost * v * 3);
  let vyska = Math.max(SLEDOVANI_POLI[1] * v, t.velikost * v * 2);
  if (sirka / vyska > pomer) vyska = sirka / pomer;
  else sirka = vyska * pomer;
  // větší než mapa → ukaž celou mapu v daném směru
  if (sirka >= p.sirka && vyska >= p.vyska) return cilovaKamera({ ...m, pohled: null }, w, h);
  const r: Obdelnik = { x: t.x - sirka / 2, y: t.y - vyska / 2, sirka, vyska };
  if (sirka <= p.sirka) r.x = Math.max(0, Math.min(p.sirka - sirka, r.x));
  else r.x = (p.sirka - sirka) / 2;
  if (vyska <= p.vyska) r.y = Math.max(0, Math.min(p.vyska - vyska, r.y));
  else r.y = (p.vyska - vyska) / 2;
  return prizpusobit(r, Math.max(1, w), Math.max(1, h), 0);
}

function cilovaKamera(m: Mapa, w: number, h: number): Kamera {
  const p = m.podklad;
  const r = m.pohled && m.pohled.sirka > 0 && m.pohled.vyska > 0 ? m.pohled : { x: 0, y: 0, sirka: p.sirka, vyska: p.vyska };
  return prizpusobit(r, Math.max(1, w), Math.max(1, h), 0);
}
