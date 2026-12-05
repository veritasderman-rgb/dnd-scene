import './spolecne.css';
import { useTvHdmi } from '../hdmi/HdmiDialog';
import { UcetCip } from './Prihlaseni';

export type Sekce = 'ovladac' | 'boj' | 'mapy' | 'knihovna' | 'bestiar' | 'generator' | 'nastenka' | 'tv' | 'navod';

const POLOZKY: { sekce: Sekce; nazev: string; ikona: string; cesta: (id: string) => string; popis: string; noveOkno?: boolean }[] = [
  { sekce: 'ovladac', nazev: 'Ovladač', ikona: '🎛', cesta: (id) => `/ovladac/${id}`, popis: 'Řízení hry: scény, hudba, efekty, boj' },
  { sekce: 'boj', nazev: 'Boj', ikona: '⚔', cesta: (id) => `/boj/${id}`, popis: 'Bojový režim: iniciativa, pohyb, cíle, zásahy a kouzla na jedné obrazovce' },
  { sekce: 'mapy', nazev: 'Mapy', ikona: '🗺', cesta: (id) => `/mapa/${id}`, popis: 'Mapový editor: mřížka, žetony, mlha války' },
  { sekce: 'knihovna', nazev: 'Knihovna', ikona: '📚', cesta: (id) => `/knihovna/${id}`, popis: 'Mapy, žetony, hudba a zvuky zdarma' },
  { sekce: 'bestiar', nazev: 'Bestiář', ikona: '🐉', cesta: (id) => `/bestiar/${id}`, popis: 'Nepřátelé podle pravidel a jejich varianty' },
  { sekce: 'generator', nazev: 'Generátor', ikona: '🏰', cesta: (id) => `/generator/${id}`, popis: 'Náhodný dungeon jedním kliknutím' },
  { sekce: 'nastenka', nazev: 'Nástěnka', ikona: '📌', cesta: (id) => `/nastenka/${id}`, popis: 'Nástěnka zjištění: stopy, NPC a nitě' },
  { sekce: 'tv', nazev: 'TV', ikona: '📺', cesta: (id) => `/tv/${id}`, popis: 'Otevře obraz pro televizi v nové záložce (pro Chromecast)', noveOkno: true },
];

/**
 * Jednotná horní navigace pro stránky PJ (ne pro TV a hráče).
 * `vpravo` = vlastní tlačítka stránky (např. uložit). Na úzkém displeji se navigace posouvá vodorovně.
 */
export default function HorniLista({ id, nazev, aktivni, vpravo }: { id: string; nazev?: string; aktivni: Sekce; vpravo?: React.ReactNode }) {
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
            href={p.cesta(id)}
            className={p.sekce === aktivni ? 'aktivni' : ''}
            aria-current={p.sekce === aktivni ? 'page' : undefined}
            title={p.popis}
            target={p.noveOkno ? '_blank' : undefined}
            rel={p.noveOkno ? 'noopener' : undefined}
          >
            <span aria-hidden>{p.ikona}</span> {p.nazev}
          </a>
        ))}
        <button type="button" className="hl-hdmi" onClick={hdmi.otevrit} title="TV na druhé obrazovce: otevře obraz pro hráče v samostatném okně na televizi připojené kabelem HDMI">
          <span aria-hidden>🖥</span> TV přes HDMI
        </button>
        <a href={`/navod?d=${id}`} className={aktivni === 'navod' ? 'aktivni' : ''} title="Návod: příprava, hraní a ovládání">
          <span aria-hidden>❓</span> Návod
        </a>
      </nav>
      {vpravo && <div className="hl-vpravo">{vpravo}</div>}
      <div className="hl-ucet">
        <UcetCip kompaktni />
      </div>
      {hdmi.dialog}
    </header>
  );
}
