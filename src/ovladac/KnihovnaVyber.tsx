import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { knihovnaPouzito } from '../api';
import type { PolozkaKn } from '../api';
import type { DruhKnihovny, PolozkaKnihovny } from '../types';
import { Chipy, Dolni, Hvezda, Kostry, Prazdno } from '../knihovna/Prvky';
import { useKatalog } from '../knihovna/useKatalog';
import { Sheet } from './Komponenty';
import '../knihovna/knihovna.css';

export interface RychlaKategorie {
  popisek: string;
  /** hledané části štítků nebo kategorie, bez ohledu na diakritiku */
  hledat: string[];
}

export const HUDBA_RYCHLE: RychlaKategorie[] = [
  { popisek: 'Boj', hledat: ['boj', 'bitva', 'souboj'] },
  { popisek: 'Taverna', hledat: ['taverna', 'hospoda', 'hostinec'] },
  { popisek: 'Napětí', hledat: ['napeti', 'horor', 'dungeon', 'podtemno', 'temn'] },
  { popisek: 'Průzkum', hledat: ['pruzkum', 'cesta', 'les', 'dobrodruz', 'more'] },
  { popisek: 'Oslava', hledat: ['oslava', 'hostina', 'tanec', 'vesel', 'slavnost'] },
];

export const ZVUKY_RYCHLE: RychlaKategorie[] = [
  { popisek: 'Netvoři', hledat: ['netvor', 'nestvur', 'monstr'] },
  { popisek: 'Boj', hledat: ['boj', 'zbran', 'mec'] },
  { popisek: 'Kouzla', hledat: ['kouzl', 'magie'] },
  { popisek: 'Prostředí', hledat: ['prostred', 'priroda', 'vitr', 'dest'] },
  { popisek: 'Lidé', hledat: ['lide', 'clovek', 'dav', 'hlas'] },
];

export function normalizovat(s: string) {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

export function kategoriePolozky(p: PolozkaKnihovny): string[] {
  const k = p.data?.kategorie;
  return [...new Set([...(typeof k === 'string' ? [k] : []), ...(p.stitky ?? [])])];
}

export function videoId(url: string): string | null {
  const m = url.match(/(?:youtu\.be\/|[?&]v=|\/embed\/|\/shorts\/|\/live\/)([\w-]{11})/);
  return m ? m[1] : null;
}

export function nahledPolozky(p: PolozkaKnihovny): string | null {
  if (p.nahled) return p.nahled;
  const v = videoId(p.url);
  return v ? `https://i.ytimg.com/vi/${v}/mqdefault.jpg` : null;
}

/** Jednoduchý přehrávač náhledů zvuků (jediný Audio naráz). */
export function usePrehravac() {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [hraje, setHraje] = useState<number | null>(null);
  const zastavit = useCallback(() => {
    audio.current?.pause();
    audio.current = null;
    setHraje(null);
  }, []);
  const prepni = useCallback(
    (id: number, url: string) => {
      if (audio.current && hraje === id) return zastavit();
      audio.current?.pause();
      const a = new Audio(url);
      audio.current = a;
      setHraje(id);
      a.onended = () => {
        if (audio.current === a) {
          audio.current = null;
          setHraje(null);
        }
      };
      a.onerror = () => {
        if (audio.current === a) {
          audio.current = null;
          setHraje(null);
        }
      };
      a.play().catch((err) => {
          console.warn('Přehrání ukázky zvuku selhalo', err);
        if (audio.current === a) {
          audio.current = null;
          setHraje(null);
        }
      });
    },
    [hraje, zastavit],
  );
  useEffect(() => () => audio.current?.pause(), []);
  return { hraje, prepni, zastavit };
}

/** Popisek rychlé kategorie -> štítek v knihovně (jinak platí popisek sám). */
const RYCHLA_NA_STITEK: Record<string, string> = { Taverna: 'Hospoda', Průzkum: 'Cestování' };

function Radek({ p, druh, akce, onVyber, onHvezda }: { p: PolozkaKn; druh: DruhKnihovny; akce: (p: PolozkaKnihovny) => ReactNode; onVyber?: (p: PolozkaKnihovny) => void; onHvezda: (p: PolozkaKn) => void }) {
  const nahled = druh === 'zeton' || druh === 'mapa' ? (p.nahled ?? p.url) : nahledPolozky(p);
  const oznacit = () => knihovnaPouzito(p.id).catch((err) => console.warn('Zápis použití položky knihovny selhal', err));
  return (
    <li className="kv-polozka">
      <button
        type="button"
        className="kv-nahled"
        onClick={() => {
          oznacit();
          onVyber?.(p);
        }}
        disabled={!onVyber}
        aria-label={p.nazev}
      >
        {nahled ? <img src={nahled} alt="" loading="lazy" draggable={false} /> : <span className="kv-bez">{druh === 'zvuk' ? '🔊' : '♪'}</span>}
      </button>
      <div className="kv-text">
        <b title={p.nazev}>{p.nazev}</b>
        <small>{[...p.kategorie.slice(0, 3), p.autor].filter(Boolean).join(' · ')}</small>
      </div>
      <Hvezda aktivni={p.oblibena} onKlik={() => onHvezda(p)} />
      <div
        className="kv-akce"
        onClick={(e) => {
          // náhled zvuku (▶/■) se za použití nepočítá, ostatní tlačítka ano
          const tl = (e.target as HTMLElement).closest('button');
          if (!tl || /náhled/i.test(tl.getAttribute('aria-label') ?? '') || /^[▶■]$/.test((tl.textContent ?? '').trim())) return;
          oznacit();
        }}
      >
        {akce(p)}
      </div>
    </li>
  );
}

export default function KnihovnaVyber({
  druh,
  nadpis,
  rychle,
  pocatecni,
  onZavrit,
  akce,
  onVyber,
  prazdno,
}: {
  druh: DruhKnihovny;
  nadpis: string;
  rychle: RychlaKategorie[];
  /** popisek rychlé kategorie, která je na začátku vybraná */
  pocatecni?: string;
  onZavrit: () => void;
  akce: (p: PolozkaKnihovny) => ReactNode;
  /** klepnutí na kartu */
  onVyber?: (p: PolozkaKnihovny) => void;
  prazdno?: string;
}) {
  const mapovat = (x: string) => RYCHLA_NA_STITEK[x] ?? x;
  const [chyba401, setChyba401] = useState(false);
  const k = useKatalog(druh, { stitek: pocatecni ? mapovat(pocatecni) : null, strana: 40, radek: 6, radkyVzdy: true, onChyba: () => setChyba401(true) });
  const hvezda = useCallback((p: PolozkaKn) => void k.prepnoutOblibenou(p), [k]);

  // rychlé kategorie dostanou přednost před ostatními štítky
  const stitky = (() => {
    const vse = k.fasety?.stitky ?? [];
    const prednost = rychle.map((r) => mapovat(r.popisek));
    const vybrane = prednost.map((n) => vse.find((s) => s.nazev === n)).filter((x): x is { nazev: string; pocet: number } => Boolean(x));
    return [...vybrane, ...vse.filter((s) => !prednost.includes(s.nazev))];
  })();

  const radky = k.radky && !k.chyba;
  const nenalezeno = !k.nacitam && k.polozky.length === 0 && !k.chyba;

  return (
    <Sheet nadpis={nadpis} siroky plny onZavrit={onZavrit}>
      <div className="kv">
        <div className="kv-hledani-obal">
          <input type="search" className="kv-hledani" placeholder="Hledat (diakritika nevadí)…" aria-label="Hledat v knihovně" value={k.hledej} onChange={(e) => k.setHledej(e.target.value)} />
        </div>
        <div className="kv-chipy" aria-label="Filtr">
          <button type="button" className={`kn-stitek ${k.oblibene ? 'zrusit' : ''}`} aria-pressed={k.oblibene} onClick={() => k.setOblibene(!k.oblibene)}>
            {k.oblibene ? '★' : '☆'} Oblíbené
          </button>
        </div>
        <Chipy popisek="Kategorie" polozky={stitky} vybrany={k.stitek} onVyber={k.setStitek} kolik={10} seznam />
        {k.fasety && k.fasety.zdroje.length > 1 && (
          <select className="kv-hledani" value={k.zdroj ?? ''} onChange={(e) => k.setZdroj(e.target.value || null)} aria-label="Autor nebo balíček">
            <option value="">Všichni autoři</option>
            {k.zdroj && !k.fasety.zdroje.some((z) => z.nazev === k.zdroj) && <option value={k.zdroj}>{k.zdroj}</option>}
            {k.fasety.zdroje.map((z) => (
              <option key={z.nazev} value={z.nazev}>
                {z.nazev} ({z.pocet})
              </option>
            ))}
          </select>
        )}
        {(chyba401 || k.chyba) && (
          <p className="kn-chyba">
            {k.chyba ?? 'Je potřeba PIN. Načti ovladač znovu a zadej ho.'} <button type="button" className="ov-tl maly" onClick={() => { setChyba401(false); k.obnovit(); }}>Zkusit znovu</button>
          </p>
        )}

        {radky && k.oblibeneRadek.length > 0 && (
          <>
            <p className="kv-radek-nadpis">★ Oblíbené</p>
            <ul className="kv-seznam">
              {k.oblibeneRadek.map((p) => (
                <Radek key={`o${p.id}`} p={p} druh={druh} akce={akce} onVyber={onVyber} onHvezda={hvezda} />
              ))}
            </ul>
          </>
        )}
        {radky && k.nedavneRadek.length > 0 && (
          <>
            <p className="kv-radek-nadpis">Naposledy použité</p>
            <ul className="kv-seznam">
              {k.nedavneRadek.map((p) => (
                <Radek key={`n${p.id}`} p={p} druh={druh} akce={akce} onVyber={onVyber} onHvezda={hvezda} />
              ))}
            </ul>
          </>
        )}
        {radky && (k.oblibeneRadek.length > 0 || k.nedavneRadek.length > 0) && <p className="kv-radek-nadpis">Všechny</p>}

        {k.nacitam && <Kostry pocet={6} seznam />}
        {nenalezeno &&
          (k.filtrAktivni ? (
            <Prazdno nadpis={k.q ? `Nic jsme nenašli pro „${k.q}“` : k.oblibene ? 'Zatím žádné oblíbené' : 'Tomuto filtru nic neodpovídá'} text={k.oblibene && !k.q ? 'Hvězdičkou ☆ u položky si ji uložíte sem.' : 'Zkuste jiné slovo nebo zrušte filtr.'}>
              <button type="button" className="ov-tl" onClick={k.zrusitFiltry}>Zrušit filtry</button>
            </Prazdno>
          ) : (
            <p className="ov-prazdno">{prazdno ?? 'Knihovna je zatím prázdná.'}</p>
          ))}
        {!k.nacitam && k.polozky.length > 0 && (
          <ul className="kv-seznam">
            {k.polozky.map((p) => (
              <Radek key={p.id} p={p} druh={druh} akce={akce} onVyber={onVyber} onHvezda={hvezda} />
            ))}
          </ul>
        )}
        {!k.nacitam && <Dolni zobrazeno={k.polozky.length} celkem={k.celkem} nacita={k.dalsiNacita} onDalsi={k.dalsi} />}
      </div>
    </Sheet>
  );
}
