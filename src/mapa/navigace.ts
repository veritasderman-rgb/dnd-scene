/**
 * Navigace po mapě v editoru: rozpoznání kolečka myši a touchpadu, uložené předvolby.
 * Touchpad: dva prsty = posun, sevření (wheel s ctrlKey) = přiblížení. Myš: kolečko = přiblížení.
 */

export type RezimKolecka = 'auto' | 'posun' | 'zoom';
export type RezimSipek = 'auto' | 'zap' | 'vyp';

export interface PredvolbyNavigace {
  kolecko: RezimKolecka;
  /** šipky na obrazovce (posun o půl obrazovky) */
  sipky: RezimSipek;
  /** minimapa rozbalená */
  minimapa: boolean;
  /** trasa tažení žetonu obchází zdi a zavřené dveře (Ctrl = rovně skrz) */
  obchazetZdi: boolean;
  /** pravítko (M) se ukazuje i na TV */
  mereniNaTv: boolean;
}

const KLIC = 'dnd-mapa-navigace';
const VYCHOZI: PredvolbyNavigace = { kolecko: 'auto', sipky: 'auto', minimapa: true, obchazetZdi: true, mereniNaTv: false };

export function nacistPredvolby(): PredvolbyNavigace {
  try {
    const raw = localStorage.getItem(KLIC);
    if (!raw) return { ...VYCHOZI };
    const v = JSON.parse(raw) as Partial<PredvolbyNavigace>;
    return {
      kolecko: v.kolecko === 'posun' || v.kolecko === 'zoom' ? v.kolecko : 'auto',
      sipky: v.sipky === 'zap' || v.sipky === 'vyp' ? v.sipky : 'auto',
      minimapa: v.minimapa !== false,
      obchazetZdi: v.obchazetZdi !== false,
      mereniNaTv: v.mereniNaTv === true,
    };
  } catch { // localStorage může být nedostupný (soukromý režim), použije se výchozí hodnota
    return { ...VYCHOZI };
  }
}

export function ulozitPredvolby(p: PredvolbyNavigace) {
  try {
    localStorage.setItem(KLIC, JSON.stringify(p));
  } catch {
    /* soukromé okno / plné úložiště – nevadí */
  }
}

/** Je zařízení dotykové (iPad, telefon, notebook s dotykovým displejem)? */
export function dotykoveZarizeni(): boolean {
  try {
    return window.matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints ?? 0) > 0;
  } catch { // bez matchMedia předpokládáme, že zařízení není dotykové
    return false;
  }
}

export type AkceKolecka = { typ: 'posun'; dx: number; dy: number } | { typ: 'zoom'; faktor: number };

/**
 * Rozliší kolečko myši od touchpadu. Stav drží „gesto“ (události těsně za sebou), aby se
 * jedno gesto nerozpadlo na posun a přiblížení.
 */
export class DetektorKolecka {
  private zarizeni: 'mys' | 'touchpad' | null = null;
  private posledni = 0;

  vyhodnotit(e: WheelEvent, rezim: RezimKolecka): AkceKolecka {
    const jednotka = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1;
    let dx = e.deltaX * jednotka;
    let dy = e.deltaY * jednotka;
    // ⌘ / Ctrl + kolečko a sevření prstů na touchpadu (prohlížeč posílá ctrlKey) = vždy přiblížení
    if (e.ctrlKey || e.metaKey) {
      return { typ: 'zoom', faktor: Math.exp(-dy * (e.deltaMode === 0 && Math.abs(dy) < 50 ? 0.01 : 0.0025)) };
    }
    // Shift + kolečko = vodorovný posun
    if (e.shiftKey) {
      if (dx === 0) {
        dx = dy;
        dy = 0;
      }
      return { typ: 'posun', dx, dy };
    }
    if (rezim === 'posun') return { typ: 'posun', dx, dy };
    if (rezim === 'zoom') return { typ: 'zoom', faktor: Math.exp(-dy * 0.0018) };

    const zarizeni = this.rozpoznat(e);
    if (zarizeni === 'touchpad') return { typ: 'posun', dx, dy };
    return { typ: 'zoom', faktor: Math.exp(-dy * 0.0018) };
  }

  private rozpoznat(e: WheelEvent): 'mys' | 'touchpad' {
    const ted = performance.now();
    const vGestu = ted - this.posledni < 350;
    this.posledni = ted;
    const silna = silnyDukaz(e);
    if (silna) {
      this.zarizeni = silna;
      return silna;
    }
    // během jednoho gesta drž předchozí rozhodnutí
    if (vGestu && this.zarizeni) return this.zarizeni;
    const dy = Math.abs(e.deltaY);
    const cele = Math.abs(dy - Math.round(dy)) < 0.01;
    this.zarizeni = cele && dy >= 50 && e.deltaX === 0 ? 'mys' : 'touchpad';
    return this.zarizeni;
  }
}

function silnyDukaz(e: WheelEvent): 'mys' | 'touchpad' | null {
  if (e.deltaMode !== 0) return 'mys'; // řádky / stránky = kolečko myši (Firefox)
  if (e.deltaX !== 0) return 'touchpad'; // dva prsty šikmo
  // nestandardní wheelDeltaY (Chrome, Safari, Edge): myš po 120, touchpad = −3 × deltaY
  const w = (e as WheelEvent & { wheelDeltaY?: number }).wheelDeltaY;
  if (typeof w === 'number' && w !== 0) {
    if (Math.abs(w + 3 * e.deltaY) < 0.5 && Math.abs(e.deltaY) < 50) return 'touchpad';
    if (Math.abs(w) % 120 === 0 && Math.abs(e.deltaY) >= 50) return 'mys';
  }
  return null;
}
