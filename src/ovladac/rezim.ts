import { useCallback, useEffect, useState } from 'react';

/** Režim ovladače: Jednoduchý (5 záložek, jen to podstatné) nebo Vše (původní rozložení). Pamatuje se na každém zařízení. */
export type Rezim = 'jednoduchy' | 'vse';

const KLIC_REZIM = 'dnd-scene-ovladac-rezim';
const KLIC_NAPOVEDA = 'dnd-scene-ovladac-rezim-napoveda';

function cist(klic: string): string | null {
  try {
    return localStorage.getItem(klic);
  } catch { // localStorage může být nedostupný (soukromý režim), použije se výchozí hodnota
    return null;
  }
}
function psat(klic: string, hodnota: string) {
  try {
    localStorage.setItem(klic, hodnota);
  } catch {
    /* localStorage může být plný nebo zakázaný, volba se jen nezapamatuje */
  }
}

export function useRezim() {
  const [rezim, setRezimStav] = useState<Rezim>(() => (cist(KLIC_REZIM) === 'vse' ? 'vse' : 'jednoduchy'));
  /** Jednorázová nápověda se ukáže, dokud si režim nikdo nevybral ani ji nezavřel. */
  const [napoveda, setNapoveda] = useState<boolean>(() => cist(KLIC_NAPOVEDA) !== '1' && cist(KLIC_REZIM) == null);

  const setRezim = useCallback((r: Rezim) => {
    setRezimStav(r);
    psat(KLIC_REZIM, r);
    psat(KLIC_NAPOVEDA, '1');
    setNapoveda(false);
  }, []);
  const zavritNapovedu = useCallback(() => {
    psat(KLIC_NAPOVEDA, '1');
    setNapoveda(false);
  }, []);

  /* změna v jiné záložce téhož prohlížeče */
  useEffect(() => {
    const f = (e: StorageEvent) => {
      if (e.key === KLIC_REZIM) setRezimStav(e.newValue === 'vse' ? 'vse' : 'jednoduchy');
    };
    window.addEventListener('storage', f);
    return () => window.removeEventListener('storage', f);
  }, []);

  return { rezim, setRezim, napoveda, zavritNapovedu };
}
