import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ChybaApi, spustitPolling } from '../api';
import { sloucitStav } from '../types';
import { poslouchat } from '../hdmi/kanal';
import { sladitTah } from './BojTahPomocne';
import type { Stav, Stul } from '../types';

export type Faze = 'nacitani' | 'ok' | 'nenalezeno' | 'pin' | 'chyba';

const OCHRANA = 1500;
const PROBIHA = Number.MAX_SAFE_INTEGER;

export function useStul(id: string) {
  const [stul, setStul] = useState<Stul | null>(null);
  const [faze, setFaze] = useState<Faze>('nacitani');
  const [online, setOnline] = useState(true);
  const [klic, setKlic] = useState(0);
  const lokalni = useRef<Record<string, number>>({});
  const stulRef = useRef<Stul | null>(null);
  const poll = useRef<ReturnType<typeof spustitPolling> | null>(null);
  const chybaRef = useRef<((e: unknown) => void) | null>(null);

  const prijmi = useCallback((novy: Stul) => {
    const stav = sloucitStav(novy.stav) as unknown as Record<string, unknown>;
    const stary = stulRef.current?.stav as unknown as Record<string, unknown> | undefined;
    const ted = Date.now();
    if (stary) {
      for (const k of Object.keys(lokalni.current)) {
        if (ted - lokalni.current[k] < OCHRANA) stav[k] = stary[k];
        else delete lokalni.current[k];
      }
    }
    const hotovo: Stul = { ...novy, stav: stav as unknown as Stav };
    stulRef.current = hotovo;
    setStul(hotovo);
  }, []);

  useEffect(() => {
    let zruseno = false;
    setFaze('nacitani');
    const zpracujChybu = (e: unknown) => {
      if (e instanceof ChybaApi) {
        if (e.status === 401) return setFaze('pin');
        if (e.status === 404) return setFaze('nenalezeno');
      }
      chybaRef.current?.(e);
    };
    api
      .stul(id)
      .then((s) => {
        if (zruseno) return;
        prijmi(s);
        setFaze('ok');
        poll.current = spustitPolling(id, {
          interval: 1500,
          onZmena: (n) => !zruseno && prijmi(n),
          onSpojeni: (ok) => !zruseno && setOnline(ok),
          onChyba: (e) => !zruseno && zpracujChybu(e),
        });
      })
      .catch((e) => {
        if (zruseno) return;
        if (e instanceof ChybaApi && (e.status === 401 || e.status === 404)) zpracujChybu(e);
        else setFaze('chyba');
      });
    return () => {
      zruseno = true;
      poll.current?.zastavit();
      poll.current = null;
    };
  }, [id, klic, prijmi]);

  const zmenitStav = useCallback(
    (puvodniZmena: Partial<Stav>) => {
      const s = stulRef.current;
      // bojový režim: kdykoli se mění iniciativa, tah (pohyb, cíl) musí patřit tomu, kdo je na tahu
      const zmena = s ? sladitTah(s.stav, s.aktivniMapa, puvodniZmena) : puvodniZmena;
      const klice = Object.keys(zmena);
      if (s) {
        const novy = { ...s, stav: { ...s.stav, ...zmena } };
        stulRef.current = novy;
        setStul(novy);
      }
      for (const k of klice) lokalni.current[k] = PROBIHA;
      return api
        .zmenitStav(id, zmena)
        .then(() => {
          for (const k of klice) lokalni.current[k] = Date.now();
        })
        .catch((e) => {
          for (const k of klice) delete lokalni.current[k];
          throw e;
        });
    },
    [id],
  );

  const upravit = useCallback((fn: (s: Stul) => Stul) => {
    const s = stulRef.current;
    if (!s) return;
    const novy = fn(s);
    stulRef.current = novy;
    setStul(novy);
  }, []);

  // jiná záložka téhož prohlížeče (druhý ovladač, mapový editor) něco změnila → hned se zeptej serveru
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined;
    const odhlasit = poslouchat(id, (z) => {
      if (z.druh !== 'stavOk' && z.druh !== 'obnovit' && z.druh !== 'stavChyba') return;
      clearTimeout(t);
      t = setTimeout(() => poll.current?.obnovit(), 60);
    });
    return () => {
      clearTimeout(t);
      odhlasit();
    };
  }, [id]);

  const obnovit = useCallback(() => poll.current?.obnovit(), []);
  const opakovat = useCallback(() => setKlic((k) => k + 1), []);
  const nastavitChybu = useCallback((f: (e: unknown) => void) => {
    chybaRef.current = f;
  }, []);

  return { stul, faze, online, zmenitStav, upravit, obnovit, opakovat, nastavitChybu };
}
