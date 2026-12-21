import { useEffect, useState } from 'react';

type Zamek = { release: () => Promise<void>; addEventListener: (t: 'release', f: () => void) => void };
type NavigatorSWakeLock = Navigator & { wakeLock?: { request: (t: 'screen') => Promise<Zamek> } };

export type StavZamku = 'ceka' | 'drzi' | 'nelze';

/**
 * Screen Wake Lock: dokud TV běží, počítač ani televize neusnou. Prohlížeč zámek uvolní při skrytí okna
 * (minimalizace, jiná záložka) – po návratu se získá znovu.
 */
export function useWakeLock(aktivni: boolean): StavZamku {
  const [stav, setStav] = useState<StavZamku>('ceka');

  useEffect(() => {
    if (!aktivni) return;
    const wl = (navigator as NavigatorSWakeLock).wakeLock;
    if (!wl) {
      setStav('nelze');
      return;
    }
    let zamek: Zamek | null = null;
    let zruseno = false;
    const ziskat = async () => {
      if (zruseno || document.visibilityState !== 'visible' || zamek) return;
      try {
        const z = await wl.request('screen');
        if (zruseno) {
          void z.release().catch(() => /* uvolnění zámku je jen úklid */ {});
          return;
        }
        zamek = z;
        setStav('drzi');
        z.addEventListener('release', () => {
          zamek = null;
          if (!zruseno) setStav('ceka');
        });
      } catch (err) {
        console.warn('Udržení rozsvícené obrazovky se nepodařilo', err);
        setStav('nelze');
      }
    };
    void ziskat();
    const onViditelnost = () => {
      if (document.visibilityState === 'visible') void ziskat();
    };
    document.addEventListener('visibilitychange', onViditelnost);
    document.addEventListener('fullscreenchange', onViditelnost);
    return () => {
      zruseno = true;
      document.removeEventListener('visibilitychange', onViditelnost);
      document.removeEventListener('fullscreenchange', onViditelnost);
      if (zamek) void zamek.release().catch(() => /* uvolnění zámku je jen úklid */ {});
      zamek = null;
    };
  }, [aktivni]);

  return stav;
}
