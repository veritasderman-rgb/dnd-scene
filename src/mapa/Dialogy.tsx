import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { api } from '../api';
import type { DruhKnihovny, KategorieZetonu, PolozkaKnihovny } from '../types';
import { Ikona } from './Ikony';
import { BARVY_KATEGORII, KATEGORIE, NAZVY_KATEGORII_JEDN } from './tokeny';

export function Modal({ titulek, onZavrit, children, sirka = 520, paticka }: { titulek: string; onZavrit: () => void; children: ReactNode; sirka?: number; paticka?: ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onZavrit();
      }
    };
    window.addEventListener('keydown', k, true);
    return () => window.removeEventListener('keydown', k, true);
  }, [onZavrit]);
  return (
    <div className="me-modal-pozadi" onPointerDown={(e) => e.target === e.currentTarget && onZavrit()}>
      <div className="me-modal" style={{ width: `min(${sirka}px, calc(100vw - 32px))` }} role="dialog" aria-modal aria-label={titulek}>
        <div className="me-modal-hlava">
          <h2>{titulek}</h2>
          <button type="button" className="me-ikona-tl" onClick={onZavrit} title="Zavřít (Esc)">
            <Ikona jmeno="zavrit" />
          </button>
        </div>
        <div className="me-modal-telo">{children}</div>
        {paticka && <div className="me-modal-paticka">{paticka}</div>}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ formulář */

export interface PoleFormulare {
  klic: string;
  popisek: string;
  typ?: 'text' | 'url' | 'kategorie' | 'barva' | 'volba';
  /** u typu 'volba': nabídka výběru */
  moznosti?: { hodnota: string; popisek: string }[];
  vychozi?: string;
  placeholder?: string;
  povinne?: boolean;
}

export interface ZadaniFormulare {
  titulek: string;
  text?: string;
  pole: PoleFormulare[];
  potvrdit: string;
  nebezpecne?: boolean;
}

const BARVY = ['#3b82f6', '#dc2626', '#d4a54a', '#9ca3af', '#22c55e', '#a855f7', '#f97316', '#ec4899', '#14b8a6', '#f5f5f4'];

export function FormularDialog({ zadani, onHotovo }: { zadani: ZadaniFormulare; onHotovo: (v: Record<string, string> | null) => void }) {
  const [hodnoty, setHodnoty] = useState<Record<string, string>>(() =>
    Object.fromEntries(zadani.pole.map((p) => [p.klic, p.vychozi ?? (p.typ === 'kategorie' ? 'nepritel' : p.typ === 'barva' ? BARVY[0] : '')])),
  );
  const prvni = useRef<HTMLInputElement>(null);
  useEffect(() => {
    prvni.current?.focus();
    prvni.current?.select();
  }, []);
  const lze = zadani.pole.every((p) => !p.povinne || (hodnoty[p.klic] ?? '').trim());
  const odeslat = () => lze && onHotovo(hodnoty);
  const nastav = (k: string, v: string) => setHodnoty((h) => ({ ...h, [k]: v }));
  let prvniTextove = true;
  return (
    <Modal
      titulek={zadani.titulek}
      onZavrit={() => onHotovo(null)}
      sirka={460}
      paticka={
        <>
          <button type="button" className="me-tl" onClick={() => onHotovo(null)}>
            Zrušit
          </button>
          <button type="button" className={`me-tl ${zadani.nebezpecne ? 'nebezpecne-plne' : 'zlate'}`} disabled={!lze} onClick={odeslat}>
            {zadani.potvrdit}
          </button>
        </>
      }
    >
      <form
        className="me-formular"
        onSubmit={(e) => {
          e.preventDefault();
          odeslat();
        }}
      >
        {zadani.text && <p className="me-formular-text">{zadani.text}</p>}
        {zadani.pole.map((p) => {
          if (p.typ === 'kategorie') {
            return (
              <div key={p.klic} className="me-pole">
                <span>{p.popisek}</span>
                <div className="me-segment">
                  {KATEGORIE.map((k) => (
                    <button key={k} type="button" className={hodnoty[p.klic] === k ? 'aktivni' : ''} onClick={() => nastav(p.klic, k)}>
                      <i style={{ background: BARVY_KATEGORII[k] }} />
                      {NAZVY_KATEGORII_JEDN[k]}
                    </button>
                  ))}
                </div>
              </div>
            );
          }
          if (p.typ === 'barva') {
            return (
              <div key={p.klic} className="me-pole">
                <span>{p.popisek}</span>
                <div className="me-barvy">
                  {BARVY.map((b) => (
                    <button key={b} type="button" className={hodnoty[p.klic] === b ? 'aktivni' : ''} style={{ background: b }} onClick={() => nastav(p.klic, b)} title={b} />
                  ))}
                  <input type="color" value={hodnoty[p.klic]} onChange={(e) => nastav(p.klic, e.target.value)} title="Vlastní barva" />
                </div>
              </div>
            );
          }
          if (p.typ === 'volba') {
            return (
              <label key={p.klic} className="me-pole">
                <span>{p.popisek}</span>
                <select className="me-vstup" value={hodnoty[p.klic]} onChange={(e) => nastav(p.klic, e.target.value)}>
                  {(p.moznosti ?? []).map((m) => (
                    <option key={m.hodnota} value={m.hodnota}>
                      {m.popisek}
                    </option>
                  ))}
                </select>
              </label>
            );
          }
          const ref = prvniTextove ? prvni : undefined;
          prvniTextove = false;
          return (
            <label key={p.klic} className="me-pole">
              <span>{p.popisek}</span>
              <input
                ref={ref}
                className="me-vstup"
                type={p.typ === 'url' ? 'url' : 'text'}
                value={hodnoty[p.klic]}
                placeholder={p.placeholder}
                onChange={(e) => nastav(p.klic, e.target.value)}
              />
            </label>
          );
        })}
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}

/* ------------------------------------------------------------------ knihovna */

export function KnihovnaDialog({
  titulek,
  druhy,
  sKategorii,
  onPridat,
  onZavrit,
}: {
  titulek: string;
  druhy: DruhKnihovny[];
  sKategorii?: boolean;
  onPridat: (p: PolozkaKnihovny, kategorie: KategorieZetonu) => Promise<void>;
  onZavrit: () => void;
}) {
  const [q, setQ] = useState('');
  const [polozky, setPolozky] = useState<PolozkaKnihovny[] | null>(null);
  const [chyba, setChyba] = useState('');
  const [pridavam, setPridavam] = useState<Set<number>>(new Set());
  const [pridano, setPridano] = useState<Set<number>>(new Set());
  const [kategorie, setKategorie] = useState<KategorieZetonu>('nepritel');
  const [filtr, setFiltr] = useState<DruhKnihovny | 'vse'>('vse');
  const druhyKlic = druhy.join(',');

  useEffect(() => {
    let zruseno = false;
    const t = setTimeout(
      () => {
        Promise.all(druhy.map((d) => api.knihovna(d, q.trim())))
          .then((v) => {
            if (zruseno) return;
            setPolozky(v.flat());
            setChyba('');
          })
          .catch((e) => !zruseno && setChyba(e instanceof Error ? e.message : String(e)));
      },
      q ? 300 : 0,
    );
    return () => {
      zruseno = true;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, druhyKlic]);

  const zobrazene = useMemo(() => (polozky ?? []).filter((p) => filtr === 'vse' || p.druh === filtr), [polozky, filtr]);

  const pridat = async (p: PolozkaKnihovny) => {
    setPridavam((s) => new Set(s).add(p.id));
    try {
      await onPridat(p, kategorie);
      setPridano((s) => new Set(s).add(p.id));
    } catch {
      /* chybu hlásí volající */
    } finally {
      setPridavam((s) => {
        const n = new Set(s);
        n.delete(p.id);
        return n;
      });
    }
  };

  return (
    <Modal titulek={titulek} onZavrit={onZavrit} sirka={sKategorii ? 860 : 1040}>
      <div className="me-kn-hlava">
        <label className="me-kn-hledat">
          <Ikona jmeno="hledat" velikost={16} />
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Hledat podle názvu, štítku nebo autora…" />
        </label>
        {druhy.length > 1 && (
          <div className="me-segment male">
            <button type="button" className={filtr === 'vse' ? 'aktivni' : ''} onClick={() => setFiltr('vse')}>
              Vše
            </button>
            {druhy.map((d) => (
              <button key={d} type="button" className={filtr === d ? 'aktivni' : ''} onClick={() => setFiltr(d)}>
                {d === 'mapa' ? 'Mapy' : d === 'animovana' ? 'Animované' : 'Žetony'}
              </button>
            ))}
          </div>
        )}
        {sKategorii && (
          <div className="me-segment male">
            {KATEGORIE.map((k) => (
              <button key={k} type="button" className={kategorie === k ? 'aktivni' : ''} onClick={() => setKategorie(k)}>
                <i style={{ background: BARVY_KATEGORII[k] }} />
                {NAZVY_KATEGORII_JEDN[k]}
              </button>
            ))}
          </div>
        )}
      </div>
      {chyba && <p className="me-chyba-text">Knihovnu se nepodařilo načíst: {chyba}</p>}
      {!polozky && !chyba && <div className="me-nacitani-maly">Načítám knihovnu…</div>}
      {polozky && !zobrazene.length && <p className="me-prazdno">Nic nenalezeno.</p>}
      <div className={`me-kn-mrizka ${sKategorii ? 'zetony' : ''}`}>
        {zobrazene.map((p) => (
          <div key={`${p.druh}-${p.id}`} className="me-kn-karta">
            <div className={`me-kn-nahled ${p.druh === 'zeton' ? 'kulaty' : ''}`}>
              <img src={p.nahled ?? p.url} alt="" loading="lazy" draggable={false} />
              {p.druh === 'animovana' && <span className="me-kn-stitek">▶ Animovaná</span>}
              {p.mrizka ? <span className="me-kn-stitek vpravo">{(Math.round(p.mrizka * 10) / 10).toLocaleString('cs-CZ')} px</span> : null}
            </div>
            <div className="me-kn-info">
              <b title={p.nazev}>{p.nazev}</b>
              <small>
                {p.autor || 'Neznámý autor'}
                {p.zdroj && (
                  <>
                    {' · '}
                    {/^https?:\/\//.test(p.zdroj) ? (
                      <a href={p.zdroj} target="_blank" rel="noreferrer" title={p.zdroj}>
                        {hostitel(p.zdroj)}
                      </a>
                    ) : (
                      p.zdroj
                    )}
                  </>
                )}
              </small>
              {p.licence && (
                <small className="me-kn-licence" title={p.licence}>
                  {p.licence}
                </small>
              )}
            </div>
            <button type="button" className={`me-tl male ${pridano.has(p.id) ? '' : 'zlate'}`} disabled={pridavam.has(p.id)} onClick={() => pridat(p)}>
              {pridavam.has(p.id) ? 'Přidávám…' : pridano.has(p.id) ? 'Přidáno ✓ (znovu)' : 'Přidat'}
            </button>
          </div>
        ))}
      </div>
    </Modal>
  );
}

function hostitel(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch { // neplatnou URL zobrazíme tak, jak je
    return url;
  }
}

/* ------------------------------------------------------------------ nápověda */

/** Klávesové zkratky mapového editoru, seskupené. Při změně ovládání uprav i Návod. */
export const SKUPINY_ZKRATEK: { nazev: string; polozky: [string, string][] }[] = [
  {
    nazev: 'Nástroje',
    polozky: [
      ['V', 'Výběr a přesun žetonů'],
      ['G', 'Kalibrace mřížky (táhni přes jedno políčko)'],
      ['W', 'Kreslit zdi (Esc / Enter / dvojklik ukončí)'],
      ['D', 'Kreslit dveře (klik v režimu výběru je otevře / zavře)'],
      ['O', 'Kreslit okna (blokují pohyb, ne výhled)'],
      ['A', 'Šablony dosahu kouzel (klik = počátek, tažení = směr a velikost)'],
      ['M', 'Pravítko: klik přidá roh, dvojklik / Enter ukončí, Esc zruší (na mapě světa míle a dny cesty)'],
      ['C', 'Trasa družiny (klik přidá zastávku)'],
      ['E', 'Efekty na mapě (runa, portál, oheň, GIF…)'],
      ['Z', 'Zvuková zóna (klikej body, Enter uzavře)'],
    ],
  },
  {
    nazev: 'Mlha války',
    polozky: [
      ['R', 'Odkrýt mlhu obdélníkem'],
      ['B', 'Odkrýt mlhu štětcem'],
      ['P', 'Odkrýt mlhu mnohoúhelníkem (dvojklik / Enter uzavře)'],
      ['Shift + R / B / P', 'Zakrýt mlhu obdélníkem / štětcem / mnohoúhelníkem'],
    ],
  },
  {
    nazev: 'Žetony',
    polozky: [
      ['Shift + klik', 'Přidat do výběru / odebrat z něj'],
      ['Shift + tažení', 'Rámeček výběru na prázdné ploše'],
      ['Ctrl + A', 'Vybrat všechny žetony'],
      ['Šipky', 'Posun výběru o políčko (Shift = 5 políček)'],
      ['Alt při tažení', 'Bez přichytávání k mřížce'],
      ['H', 'Skrýt / ukázat vybrané žetony hráčům'],
      ['K', 'Označit vybrané jako mrtvé'],
      ['S', 'Rychlý výběr stavů vybraných žetonů'],
      ['Ctrl + D', 'Duplikovat vybrané žetony'],
      ['Delete', 'Smazat vybrané žetony, zeď, šablonu, efekt, zónu nebo zastávku'],
      ['] / [', 'Další / předchozí tah v iniciativě'],
    ],
  },
  {
    nazev: 'Měření při tažení žetonu',
    polozky: [
      ['Mezerník / pravé tlačítko', 'Bod trasy na aktuálním políčku'],
      ['Backspace', 'Odebrat poslední bod trasy'],
      ['Esc', 'Zrušit tažení – žeton se vrátí na start'],
      ['Ctrl při tažení', 'Rovně skrz zeď (jinak trasa zdi obchází)'],
      ['Alt při tažení', 'Bez přichytávání k mřížce'],
      ['Podržení prstu', 'Bod trasy na dotyku (iPad, telefon)'],
      ['↩ Vrátit pohyb', 'Tlačítko dole u vybraného žetonu vrátí poslední přesun'],
    ],
  },
  {
    nazev: 'Pohled',
    polozky: [
      ['Tažení po prázdné ploše', 'Posun mapy (také mezerník + tažení, prostřední / pravé tlačítko)'],
      ['Q', 'Nástroj Posun (ruka) – tažení vždy posouvá'],
      ['Touchpad dva prsty', 'Posun mapy (roztažení prstů přibližuje)'],
      ['Kolečko myši', 'Přiblížení kolem kurzoru (Shift = vodorovný posun)'],
      ['Ctrl + kolečko', 'Vždy přiblížení (i na touchpadu)'],
      ['Šipky', 'Posun pohledu, když nic není vybrané (Shift = rychleji)'],
      ['+ / −', 'Přiblížit / oddálit'],
      ['F nebo 0', 'Přizpůsobit mapu oknu'],
      ['N', 'Náhled hráčů – to, co vidí televize'],
      ['T', 'Ukázat tuto mapu na TV'],
    ],
  },
  {
    nazev: 'Úpravy',
    polozky: [
      ['Ctrl + Z', 'Zpět (žetony, mlha, zdi, šablony i trasa)'],
      ['Esc', 'Zrušit výběr, rozpracovaný tvar a vrátit se k výběru (V)'],
      ['?', 'Tento přehled zkratek'],
    ],
  },
];

export function NapovedaDialog({ onZavrit }: { onZavrit: () => void }) {
  return (
    <Modal titulek="⌨ Klávesové zkratky" onZavrit={onZavrit} sirka={760}>
      <div className="me-zkratky-skupiny">
        {SKUPINY_ZKRATEK.map((g) => (
          <section key={g.nazev} className="me-zkratky-skupina">
            <h3>{g.nazev}</h3>
            <dl className="me-zkratky">
              {g.polozky.map(([k, t]) => (
                <div key={k}>
                  <dt>
                    {k.split(' + ').map((c, i) => (
                      <span key={i}>
                        {i > 0 && ' + '}
                        <kbd>{c}</kbd>
                      </span>
                    ))}
                  </dt>
                  <dd>{t}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
      <p className="me-napoveda-pozn">
        Na iPadu: jeden prst posouvá mapu nebo táhne žeton, dva prsty posouvají a přibližují, dlouhý stisk žetonu ho přidá do výběru. Chování kolečka a touchpadu
        přepneš v ⚙ vpravo dole. Žetony přetáhni z palety vlevo na mapu (nebo na ně klikni – objeví se uprostřed obrazovky). Hráči na televizi vidí jen odkryté části mapy; skryté žetony
        vidíš jen ty. Zkratky nefungují, když píšeš do textového pole.
      </p>
    </Modal>
  );
}
