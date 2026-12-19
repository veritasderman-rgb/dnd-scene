import './spolecne.css';
import { useEffect, useRef, useState } from 'react';
import { useTvHdmi } from '../hdmi/HdmiDialog';
import { UcetCip, useJa } from './Prihlaseni';
import { ZpetnaVazbaTlacitko } from './ZpetnaVazba';
import Ikona, { type NazevIkony } from './Ikona';
import MenuZvuku from './MenuZvuku';
import MenuTv from './MenuTv';

export type Sekce = 'ovladac' | 'boj' | 'mapy' | 'knihovna' | 'bestiar' | 'generator' | 'nastenka' | 'tv' | 'navod';

const POLOZKY: { sekce: Sekce; nazev: string; ikona: NazevIkony; cesta: (id: string) => string; popis: string; noveOkno?: boolean }[] = [
  { sekce: 'ovladac', nazev: 'Ovladač', ikona: 'ovladac', cesta: (id) => `/ovladac/${id}`, popis: 'Řízení hry: scény, hudba, efekty, boj' },
  { sekce: 'boj', nazev: 'Boj', ikona: 'boj', cesta: (id) => `/boj/${id}`, popis: 'Velká mapa boje – pro notebook a iPad: iniciativa, pohyb, cíle, zásahy a kouzla na jedné obrazovce' },
  { sekce: 'mapy', nazev: 'Mapy', ikona: 'mapy', cesta: (id) => `/mapa/${id}`, popis: 'Mapový editor: mřížka, žetony, mlha války' },
  { sekce: 'knihovna', nazev: 'Knihovna', ikona: 'knihovna', cesta: (id) => `/knihovna/${id}`, popis: 'Mapy, žetony, hudba a zvuky zdarma' },
  { sekce: 'bestiar', nazev: 'Bestiář', ikona: 'bestiar', cesta: (id) => `/bestiar/${id}`, popis: 'Nepřátelé podle pravidel a jejich varianty' },
  { sekce: 'generator', nazev: 'Generátor', ikona: 'generator', cesta: (id) => `/generator/${id}`, popis: 'Náhodný dungeon jedním kliknutím' },
  { sekce: 'nastenka', nazev: 'Nástěnka', ikona: 'nastenka', cesta: (id) => `/nastenka/${id}`, popis: 'Nástěnka stop: stopy, NPC a nitě' },
  { sekce: 'tv', nazev: 'TV', ikona: 'tv', cesta: (id) => `/tv/${id}`, popis: 'Otevře obraz pro televizi v nové záložce (pro Chromecast)', noveOkno: true },
];

/**
 * Jednotná horní navigace pro stránky PJ (ne pro TV a hráče).
 * `vpravo` = vlastní tlačítka stránky (např. uložit). Na úzkém displeji se navigace posouvá vodorovně.
 */
export default function HorniLista({ id, nazev, aktivni, vpravo, mapa }: { id: string; nazev?: string; aktivni: Sekce; vpravo?: React.ReactNode; mapa?: number | null }) {
  // Boj a Mapy si předávají právě otevřenou mapu, aby se při přepínání neztratila
  const cesta = (p: (typeof POLOZKY)[number]) =>
    mapa != null && p.sekce === 'mapy' ? `/mapa/${id}/${mapa}` : mapa != null && p.sekce === 'boj' ? `/boj/${id}?mapa=${mapa}` : p.cesta(id);
  const hdmi = useTvHdmi(id);
  return (
    <header className="horni-lista">
      <a className="hl-domu" href="/" title="Všechna dobrodružství">
        <span className="hl-logo">✦</span>
        <span className="hl-nazev">{nazev || 'DnD scéna'}</span>
      </a>
      <nav className="hl-menu" aria-label="Části aplikace">
        {POLOZKY.map((p) => (
          <a
            key={p.sekce}
            href={cesta(p)}
            className={p.sekce === aktivni ? 'aktivni' : ''}
            aria-current={p.sekce === aktivni ? 'page' : undefined}
            title={`${p.nazev} – ${p.popis}`}
            target={p.noveOkno ? '_blank' : undefined}
            rel={p.noveOkno ? 'noopener' : undefined}
          >
            <Ikona nazev={p.ikona} />
            <span className="hl-text">{p.nazev}</span>
          </a>
        ))}
        <button type="button" className="hl-hdmi" onClick={hdmi.otevrit} title="TV na kabelu – druhý monitor: otevře obraz pro hráče v samostatném okně na televizi připojené kabelem HDMI">
          <Ikona nazev="kabel" />
          <span className="hl-text">TV na kabelu</span>
        </button>
        <a href={`/navod?d=${id}`} className={aktivni === 'navod' ? 'aktivni' : ''} title="Návod – příprava, hraní a ovládání">
          <Ikona nazev="navod" />
          <span className="hl-text">Návod</span>
        </a>
      </nav>
      {aktivni !== 'navod' && <MenuZvuku id={id} />}
      {aktivni !== 'navod' && <MenuTv id={id} />}
      {vpravo && <div className="hl-vpravo">{vpravo}</div>}
      <div className="hl-ucet">
        <UcetCip kompaktni />
        <MenuUctu />
      </div>
      {hdmi.dialog}
    </header>
  );
}

/** Malé menu vedle čipu účtu: účet, správa (jen správce), nahlášení chyby. */
function MenuUctu() {
  const ja = useJa();
  const [otevreno, setOtevreno] = useState(false);
  const obal = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!otevreno) return;
    const venku = (e: MouseEvent) => {
      if (obal.current && !obal.current.contains(e.target as Node)) setOtevreno(false);
    };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOtevreno(false);
    document.addEventListener('mousedown', venku);
    window.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', venku);
      window.removeEventListener('keydown', esc);
    };
  }, [otevreno]);
  const spravce = Boolean(ja?.ucet?.spravce);
  return (
    <div ref={obal} style={{ position: 'relative' }}>
      <button type="button" className="hl-ucet-menu-tl" aria-haspopup="menu" aria-expanded={otevreno} aria-label="Menu účtu" title="Účet, nahlášení chyby" onClick={() => setOtevreno((o) => !o)}>
        ▾
      </button>
      {/* menu zůstává v DOM (jen skryté), aby formulář zpětné vazby otevřený z něj nezmizel se zavřením menu */}
      <div className="hl-ucet-menu" role="menu" hidden={!otevreno} onClick={(e) => (e.target as HTMLElement).closest('a,button') && setOtevreno(false)}>
        <a role="menuitem" href="/ucet"><span aria-hidden>👤</span> {ja?.prihlasen ? 'Můj účet a zálohy' : 'Přihlásit se'}</a>
        {spravce && <a role="menuitem" href="/sprava"><span aria-hidden>⚙</span> Správa</a>}
        <ZpetnaVazbaTlacitko />
      </div>
    </div>
  );
}
