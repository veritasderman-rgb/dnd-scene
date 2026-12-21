/**
 * „TV na kabelu“: otevře obraz pro televizi v samostatném okně Chromu na druhé obrazovce
 * (televize připojená kabelem jako rozšířená plocha). Používá Window Management API, když je k dispozici;
 * jinak okno jen otevře a PJ ho přetáhne na televizi sám.
 */
import { odkazTv } from '../api';

export type StavHdmi = 'druha' | 'okno' | 'zamereno' | 'zablokovano';

export interface VysledekHdmi {
  stav: StavHdmi;
  /** název obrazovky, na kterou se okno přesunulo (je-li známý) */
  obrazovka?: string;
  /** prohlížeč vidí jen jednu obrazovku (televize není připojená nebo je zrcadlená) */
  jednaObrazovka?: boolean;
  /** prohlížeč umí rozmístit okna na obrazovky (Window Management API) */
  umiObrazovky: boolean;
}

interface ObrazovkaDetail {
  availLeft: number;
  availTop: number;
  availWidth: number;
  availHeight: number;
  left: number;
  top: number;
  width: number;
  height: number;
  isPrimary?: boolean;
  label?: string;
}
interface DetailyObrazovek {
  screens: ObrazovkaDetail[];
  currentScreen: ObrazovkaDetail;
}
type OknoSObrazovkami = Window & { getScreenDetails?: () => Promise<DetailyObrazovek> };

let tvOkno: Window | null = null;

export function odkazTvHdmi(id: string) {
  return `${odkazTv(id)}?hdmi=1`;
}

/** Je okno s televizí otevřené? */
export function tvOknoOtevrene() {
  return Boolean(tvOkno && !tvOkno.closed);
}

function vyberDruhou(d: DetailyObrazovek): ObrazovkaDetail | null {
  const jine = d.screens.filter((s) => s !== d.currentScreen);
  return jine.find((s) => !s.isPrimary) ?? jine[0] ?? null;
}

async function stavOpravneni(): Promise<PermissionState | 'nezname'> {
  try {
    const p = await navigator.permissions.query({ name: 'window-management' as PermissionName });
    return p.state;
  } catch { // prohlížeč oprávnění window-management nezná
    return 'nezname';
  }
}

function geometrie(s: ObrazovkaDetail) {
  return `popup,left=${s.availLeft},top=${s.availTop},width=${s.availWidth},height=${s.availHeight}`;
}

/**
 * Otevře (nebo přepne na) okno s televizí. Volej přímo z kliknutí – prohlížeč jinak okno zablokuje.
 */
export async function otevritTvHdmi(id: string): Promise<VysledekHdmi> {
  const w = window as OknoSObrazovkami;
  const umiObrazovky = typeof w.getScreenDetails === 'function';
  const rozsirena = (screen as Screen & { isExtended?: boolean }).isExtended;

  if (tvOkno && !tvOkno.closed) {
    try {
      tvOkno.focus();
    } catch {
      /* zaostření okna je jen pohodlí */
    }
    return { stav: 'zamereno', umiObrazovky };
  }

  const url = odkazTvHdmi(id);
  const zaklad = `popup,width=${Math.min(1280, screen.availWidth)},height=${Math.min(720, screen.availHeight)}`;

  // 1) oprávnění už je udělené → zjisti obrazovky hned (stihne se to během „aktivace“ kliknutím) a otevři rovnou na televizi
  if (umiObrazovky && rozsirena !== false && (await stavOpravneni()) === 'granted') {
    try {
      const d = await w.getScreenDetails!();
      const cil = vyberDruhou(d);
      const okno = window.open(url, 'dnd-tv', cil ? geometrie(cil) : zaklad);
      if (!okno) return { stav: 'zablokovano', umiObrazovky };
      tvOkno = okno;
      return cil ? { stav: 'druha', obrazovka: cil.label, umiObrazovky } : { stav: 'okno', jednaObrazovka: true, umiObrazovky };
    } catch {
      /* spadne na obecný postup */
    }
  }

  // 2) okno otevři hned (dokud platí kliknutí), na televizi ho případně přesuň až po udělení oprávnění
  const okno = window.open(url, 'dnd-tv', zaklad);
  if (!okno) return { stav: 'zablokovano', umiObrazovky };
  tvOkno = okno;
  if (!umiObrazovky || rozsirena === false) return { stav: 'okno', jednaObrazovka: rozsirena === false, umiObrazovky };
  try {
    const d = await w.getScreenDetails!();
    const cil = vyberDruhou(d);
    if (!cil) return { stav: 'okno', jednaObrazovka: true, umiObrazovky };
    okno.moveTo(cil.availLeft, cil.availTop);
    okno.resizeTo(cil.availWidth, cil.availHeight);
    return { stav: 'druha', obrazovka: cil.label, umiObrazovky };
  } catch { // přesun okna může prohlížeč zakázat, zůstane kde je
    return { stav: 'okno', umiObrazovky };
  }
}
