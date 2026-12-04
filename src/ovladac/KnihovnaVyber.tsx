import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { api } from '../api';
import type { DruhKnihovny, PolozkaKnihovny } from '../types';
import { Sheet } from './Komponenty';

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

function odpovida(p: PolozkaKnihovny, hledat: string[]) {
  const sada = kategoriePolozky(p).map(normalizovat);
  return hledat.some((h) => sada.some((s) => s.includes(normalizovat(h))));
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
      a.play().catch(() => {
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
  const [hledej, setHledej] = useState('');
  const [q, setQ] = useState('');
  const [polozky, setPolozky] = useState<PolozkaKnihovny[] | null>(null);
  const [chyba, setChyba] = useState<string | null>(null);
  const [kat, setKat] = useState<string | null>(pocatecni ?? null);
  const [stitek, setStitek] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setQ(hledej.trim()), 300);
    return () => clearTimeout(t);
  }, [hledej]);

  useEffect(() => {
    let zruseno = false;
    setPolozky(null);
    setChyba(null);
    api
      .knihovna(druh, q)
      .then((r) => !zruseno && setPolozky(r))
      .catch((e) => !zruseno && setChyba(`Nepodařilo se načíst knihovnu${e instanceof Error && e.message ? `: ${e.message}` : ''}`));
    return () => {
      zruseno = true;
    };
  }, [druh, q]);

  const stitky = useMemo(() => {
    const pocty = new Map<string, number>();
    for (const p of polozky ?? []) for (const s of new Set(kategoriePolozky(p))) pocty.set(s, (pocty.get(s) ?? 0) + 1);
    return [...pocty.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'cs')).slice(0, 30);
  }, [polozky]);

  const zobrazene = useMemo(() => {
    const r = rychle.find((x) => x.popisek === kat);
    return (polozky ?? []).filter((p) => (!r || odpovida(p, r.hledat)) && (!stitek || kategoriePolozky(p).includes(stitek)));
  }, [polozky, kat, stitek, rychle]);

  return (
    <Sheet nadpis={nadpis} siroky plny onZavrit={onZavrit}>
      <div className="kv">
        <input type="search" className="kv-hledani" placeholder="Hledat…" value={hledej} onChange={(e) => setHledej(e.target.value)} />
        <div className="kv-chipy" aria-label="Kategorie">
          <button type="button" className={`kn-stitek ${!kat && !stitek ? 'zrusit' : ''}`} onClick={() => { setKat(null); setStitek(null); }}>
            Vše
          </button>
          {rychle.map((r) => (
            <button key={r.popisek} type="button" className={`kn-stitek ${kat === r.popisek ? 'zrusit' : ''}`} onClick={() => setKat(kat === r.popisek ? null : r.popisek)}>
              {r.popisek}
            </button>
          ))}
        </div>
        {stitky.length > 0 && (
          <div className="kv-chipy" aria-label="Štítky">
            {stitky.map(([s, n]) => (
              <button key={s} type="button" className={`kn-stitek ${stitek === s ? 'zrusit' : ''}`} onClick={() => setStitek(stitek === s ? null : s)}>
                {s} <small>{n}</small>
              </button>
            ))}
          </div>
        )}
        {chyba && <p className="kn-chyba">{chyba}</p>}
        {polozky === null && !chyba && <p className="ov-prazdno">Načítám…</p>}
        {polozky && zobrazene.length === 0 && (
          <p className="ov-prazdno">{polozky.length === 0 && !q ? (prazdno ?? 'Knihovna je zatím prázdná.') : 'Nic nenalezeno. Zkus jinou kategorii nebo hledání.'}</p>
        )}
        <ul className="kv-seznam">
          {zobrazene.map((p) => {
            const nahled = nahledPolozky(p);
            return (
              <li key={p.id} className="kv-polozka">
                <button type="button" className="kv-nahled" onClick={() => onVyber?.(p)} disabled={!onVyber} aria-label={p.nazev}>
                  {nahled ? <img src={nahled} alt="" loading="lazy" draggable={false} /> : <span className="kv-bez">{druh === 'zvuk' ? '🔊' : '♪'}</span>}
                </button>
                <div className="kv-text">
                  <b title={p.nazev}>{p.nazev}</b>
                  <small>{kategoriePolozky(p).slice(0, 4).join(' · ') || p.autor || ''}</small>
                </div>
                <div className="kv-akce">{akce(p)}</div>
              </li>
            );
          })}
        </ul>
      </div>
    </Sheet>
  );
}
