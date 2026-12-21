import { useEffect, useState } from 'react';
import type { Stul } from '../types';
import type { Ctx } from './Komponenty';
import { useTvPripojena } from './useTvPripojena';
import KnihovnaVyber, { HUDBA_RYCHLE } from './KnihovnaVyber';
import { nacistOblibenePlaylisty } from './TabHudba';
import { hudbaBezTv } from './ZvukCil';

/**
 * Jediný odvozený stav hudby pro celý ovladač (jednoduchý i plný režim, rychlá lišta).
 * Zdroj pravdy je `stav.hudba` (zdroj, přehrává) + stav TV; nic se nehlásí „hraje“, když není co hrát.
 */
const KLIC_NAZVY = 'dnd-scene-hudba-nazvy';
const UDALOST_VYBER = 'dnd-scene-hudba-vyber';

function nacistNazvy(): Record<string, string> {
  try {
    const d = JSON.parse(localStorage.getItem(KLIC_NAZVY) || '{}');
    return d && typeof d === 'object' ? d : {};
  } catch { // localStorage může být nedostupný (soukromý režim), použije se výchozí hodnota
    return {};
  }
}

/** Zapamatuje název skladby/playlistu k adrese (vybráno z knihovny nebo z oblíbených). */
export function zapamatovatNazevHudby(url: string, nazev: string) {
  const u = url.trim();
  if (!u || !nazev) return;
  try {
    localStorage.setItem(KLIC_NAZVY, JSON.stringify({ ...nacistNazvy(), [u]: nazev }));
  } catch {
    /* localStorage může být plný nebo zakázaný, volba se jen nezapamatuje */
  }
}

/** Zkrácené id videa/playlistu pro případ, že název neznáme. */
function nazevZUrl(url: string): string {
  const kratke = (s: string) => (s.length > 8 ? `${s.slice(0, 6)}…` : s);
  const pl = url.match(/[?&]list=([\w-]+)/);
  if (pl) return `YouTube playlist ${kratke(pl[1])}`;
  const v = url.match(/(?:youtu\.be\/|[?&]v=|\/embed\/|\/shorts\/|\/live\/)([\w-]{11})/);
  if (v) return `YouTube video ${kratke(v[1])}`;
  return 'YouTube video';
}

export function nazevHudby(stul: Stul, zdroj: string, skladbaZTv?: string): string {
  if (skladbaZTv) return skladbaZTv;
  const u = zdroj.trim();
  const ulozeny = nacistNazvy()[u];
  if (ulozeny) return ulozeny;
  const ob = nacistOblibenePlaylisty().find((o) => o.url.trim() === u);
  if (ob) return ob.nazev;
  const pr = stul.presety.find((p) => p.data.hudba?.zdroj?.trim() === u);
  if (pr) return pr.nazev;
  return nazevZUrl(u);
}

export interface HudbaStatus {
  maZdroj: boolean;
  prehravat: boolean;
  tvJe: boolean;
  nazev: string;
  /** druhý řádek pod názvem */
  radek: string;
  /** upozornění, když zvuk nemá kdo přehrát */
  varovani: string | null;
}

export function useHudbaStatus(c: Ctx): HudbaStatus {
  const tvJe = useTvPripojena(c.stav.info.tvAktivni);
  const h = c.stav.hudba;
  const maZdroj = h.zdroj.trim().length > 0;
  if (!maZdroj) return { maZdroj, prehravat: false, tvJe, nazev: 'Žádná hudba', radek: 'Vyber hudbu z knihovny nebo vlož odkaz z YouTube', varovani: null };
  return {
    maZdroj,
    prehravat: h.prehravat,
    tvJe,
    nazev: nazevHudby(c.stul, h.zdroj, c.stav.info.skladba),
    radek: h.prehravat ? 'YouTube · hraje na televizi' : 'YouTube · na televizi pozastaveno',
    varovani: tvJe ? null : 'Hudba hraje na televizi – otevři obrazovku TV',
  };
}

export function otevritVyberHudby() {
  window.dispatchEvent(new Event(UDALOST_VYBER));
}

/** Přepne přehrávání; bez zdroje otevře výběr hudby (žádné falešné „přehrát“). */
export function prepnoutHudbu(c: Ctx, vyber: () => void = otevritVyberHudby) {
  const h = c.stav.hudba;
  if (!h.zdroj.trim()) return vyber();
  if (!h.prehravat) hudbaBezTv(c);
  c.zmenit({ hudba: { ...h, prehravat: !h.prehravat } });
}

/** Blok „co hraje“: název, řádek zdroje a případné varování. */
export function HudbaStavBlok({ c }: { c: Ctx }) {
  const s = useHudbaStatus(c);
  return (
    <>
      <div className="hu-stav">
        <span className={`hu-ikona ${s.prehravat ? 'hraje' : ''}`}>♪</span>
        <span className="hu-text">
          <span className="hu-skladba">{s.nazev}</span>
          <small className="hu-radek">{s.radek}</small>
        </span>
      </div>
      {s.varovani && (
        <p className="hu-varovani" role="status">
          {s.varovani}
        </p>
      )}
    </>
  );
}

/** Hlavní tlačítko: „Vybrat hudbu“ / „Přehrát“ / „Pozastavit“. */
export function HudbaHlavniTlacitko({ c, vyber }: { c: Ctx; vyber?: () => void }) {
  const s = useHudbaStatus(c);
  return (
    <button
      type="button"
      className={`hu-hrat ${s.prehravat ? 'hraje' : ''}`}
      onClick={() => {
        prepnoutHudbu(c, vyber);
      }}
    >
      {!s.maZdroj ? '🎼 Vybrat hudbu' : s.prehravat ? '⏸ Pozastavit' : '▶ Přehrát'}
    </button>
  );
}

/** Jediný globální výběr hudby z knihovny (otevírá ho „Vybrat hudbu“ z rychlé lišty). */
export function HudbaVyberGlobalni({ c }: { c: Ctx }) {
  const [otevreno, setOtevreno] = useState(false);
  useEffect(() => {
    const f = () => setOtevreno(true);
    window.addEventListener(UDALOST_VYBER, f);
    return () => window.removeEventListener(UDALOST_VYBER, f);
  }, []);
  if (!otevreno) return null;
  const pustit = (p: { url: string; nazev: string }) => {
    zapamatovatNazevHudby(p.url, p.nazev);
    hudbaBezTv(c);
    c.zmenit({ hudba: { ...c.stav.hudba, zdroj: p.url.trim(), prehravat: true } });
    c.info(`Hraje: ${p.nazev}`);
    setOtevreno(false);
  };
  return (
    <KnihovnaVyber
      druh="hudba"
      nadpis="Vybrat hudbu"
      rychle={HUDBA_RYCHLE}
      onZavrit={() => setOtevreno(false)}
      onVyber={pustit}
      akce={(p) => (
        <button type="button" className="ov-tl maly zlate" onClick={() => pustit(p)}>
          ▶ Pustit
        </button>
      )}
    />
  );
}
