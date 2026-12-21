import { Fragment, useEffect, useMemo, useRef, useState } from 'react';

import { api } from '../api';
import { KAPITOLY } from '../navod/obsah';
import type { Blok, Kapitola } from '../navod/obsah';
import HorniLista from '../spolecne/HorniLista';
import type { StulPrehled } from '../types';
import './navod.css';

const KLIC_D = 'dnd-navod-dobrodruzstvi';

function bezDiakritiky(s: string) {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

function textBloku(b: Blok): string {
  if (b.t === 'kbd') return b.x.map(([k, t]) => `${k} ${t}`).join(' ');
  return Array.isArray(b.x) ? b.x.join(' ') : b.x;
}

/** Vykreslí drobné značky: **tučně**, `klávesa`, [odkaz](/cesta/{d}). */
function Inline({ x, d }: { x: string; d: string | null }) {
  const casti = x.split(/(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g);
  return (
    <>
      {casti.map((c, i) => {
        // tučný text může obsahovat odkaz: **[Generátorem](/generator/{d})** nebo **Z [knihovny](/knihovna/{d})**
        if (c.startsWith('**')) return <strong key={i}><Inline x={c.slice(2, -2)} d={d} /></strong>;
        if (c.startsWith('`')) return <kbd key={i}>{c.slice(1, -1)}</kbd>;
        const m = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(c);
        if (m) {
          const potrebuje = m[2].includes('{d}');
          const href = potrebuje ? (d ? m[2].replaceAll('{d}', d) : '/') : m[2];
          const tv = m[2].startsWith('/tv/');
          return (
            <a key={i} href={href} target={tv ? '_blank' : undefined} rel={tv ? 'noopener' : undefined} className={potrebuje && !d ? 'nv-bez-d' : undefined} title={potrebuje && !d ? 'Nahoře vyber dobrodružství, ať odkaz míří na to tvoje' : undefined}>
              {m[1]}
            </a>
          );
        }
        return <Fragment key={i}>{c}</Fragment>;
      })}
    </>
  );
}

function BlokView({ b, d }: { b: Blok; d: string | null }) {
  switch (b.t) {
    case 'h':
      return <h3>{b.x}</h3>;
    case 'p':
      return (
        <p>
          <Inline x={b.x} d={d} />
        </p>
      );
    case 'ol':
      return (
        <ol>
          {b.x.map((r, i) => (
            <li key={i}>
              <Inline x={r} d={d} />
            </li>
          ))}
        </ol>
      );
    case 'ul':
      return (
        <ul>
          {b.x.map((r, i) => (
            <li key={i}>
              <Inline x={r} d={d} />
            </li>
          ))}
        </ul>
      );
    case 'tip':
    case 'pozor':
      return (
        <aside className={`nv-poznamka ${b.t}`}>
          <span aria-hidden>{b.t === 'tip' ? '✦' : '⚠'}</span>
          <p>
            <Inline x={b.x} d={d} />
          </p>
        </aside>
      );
    case 'text':
      return <pre className="nv-licence">{b.x}</pre>;
    case 'kbd':
      return (
        <dl className="nv-klavesy">
          {b.x.map(([k, t]) => (
            <div key={k}>
              <dt>
                {k.split(' + ').map((c, i) => (
                  <span key={i}>
                    {i > 0 && ' + '}
                    {c.split(' / ').map((cc, j) => (
                      <span key={j}>
                        {j > 0 && ' / '}
                        <kbd>{cc}</kbd>
                      </span>
                    ))}
                  </span>
                ))}
              </dt>
              <dd><Inline x={t} d={d} /></dd>
            </div>
          ))}
        </dl>
      );
  }
}

/** Při hledání nechá jen skupiny (nadpis + odstavce), které obsahují hledaný text. */
function filtrovat(k: Kapitola, dotaz: string): Blok[] | null {
  if (!dotaz) return k.bloky;
  const q = bezDiakritiky(dotaz);
  if (bezDiakritiky(`${k.nazev} ${k.uvod}`).includes(q)) return k.bloky;
  const skupiny: Blok[][] = [];
  for (const b of k.bloky) {
    if (b.t === 'h' || skupiny.length === 0) skupiny.push([b]);
    else skupiny[skupiny.length - 1].push(b);
  }
  const zbyva = skupiny.filter((s) => s.some((b) => bezDiakritiky(textBloku(b)).includes(q))).flat();
  return zbyva.length ? zbyva : null;
}

export default function Navod() {
  const parametry = new URLSearchParams(location.search);
  const zUrl = parametry.get('d');
  const [d, setD] = useState<string | null>(() => {
    if (zUrl) return zUrl;
    try {
      return sessionStorage.getItem(KLIC_D);
    } catch { // localStorage může být nedostupný (soukromý režim), použije se výchozí hodnota
      return null;
    }
  });
  const [stoly, setStoly] = useState<StulPrehled[] | null>(null);
  const [dotaz, setDotaz] = useState('');
  const siroke = useRef(window.matchMedia('(min-width: 900px)').matches).current;
  const [otevrene, setOtevrene] = useState<Set<string>>(() => {
    const h = location.hash.slice(1);
    if (siroke) return new Set(KAPITOLY.map((k) => k.id));
    return new Set([h && KAPITOLY.some((k) => k.id === h) ? h : KAPITOLY[0].id]);
  });
  const [aktivni, setAktivni] = useState(KAPITOLY[0].id);
  const hledaniRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    document.title = 'Návod · DnD scéna';
    api
      .seznamStolu()
      .then((s) => setStoly(s))
      .catch((err) => { console.warn('Seznam dobrodružství se nepodařilo načíst', err); return setStoly([]); });
  }, []);

  const nazevD = useMemo(() => stoly?.find((s) => s.id === d)?.nazev ?? null, [stoly, d]);

  const zvolitD = (v: string) => {
    const novy = v || null;
    setD(novy);
    try {
      if (novy) sessionStorage.setItem(KLIC_D, novy);
      else sessionStorage.removeItem(KLIC_D);
    } catch {
      /* soukromý režim */
    }
  };

  const filtrovane = useMemo(() => KAPITOLY.map((k) => ({ k, bloky: filtrovat(k, dotaz.trim()) })), [dotaz]);
  const nalezeno = filtrovane.filter((f) => f.bloky);
  const hleda = dotaz.trim().length > 0;

  // sledování aktivní kapitoly pro obsah
  useEffect(() => {
    const prvky = KAPITOLY.map((k) => document.getElementById(k.id)).filter(Boolean) as HTMLElement[];
    if (!prvky.length) return;
    const o = new IntersectionObserver(
      (z) => {
        const videt = z.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (videt) setAktivni(videt.target.id);
      },
      { rootMargin: '-90px 0px -65% 0px' },
    );
    prvky.forEach((p) => o.observe(p));
    return () => o.disconnect();
  }, [hleda, nalezeno.length]);

  // hash v adrese: otevři a odroluj
  useEffect(() => {
    const h = location.hash.slice(1);
    if (h) setTimeout(() => document.getElementById(h)?.scrollIntoView({ block: 'start' }), 80);
  }, []);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName)) {
        e.preventDefault();
        hledaniRef.current?.focus();
      }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);

  const prepnout = (id: string) =>
    setOtevrene((o) => {
      const n = new Set(o);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const jit = (id: string) => {
    setOtevrene((o) => new Set(o).add(id));
    history.replaceState(null, '', `#${id}`);
    setAktivni(id);
    setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 30);
  };

  const vseOtevrit = (otevrit: boolean) => setOtevrene(otevrit ? new Set(KAPITOLY.map((k) => k.id)) : new Set());

  return (
    <div className="nv">
      {d ? (
        <HorniLista id={d} nazev={nazevD ?? undefined} aktivni="navod" />
      ) : (
        <header className="nv-lista">
          <a href="/" className="nv-domu">
            <span aria-hidden>✦</span> DnD scéna
          </a>
        </header>
      )}

      <div className="nv-obal">
        <aside className="nv-obsah" aria-label="Obsah návodu">
          <div className="nv-obsah-vnitr">
            <div className="nv-obsah-nadpis">Obsah</div>
            <nav>
              {KAPITOLY.map((k) => {
                const shoda = !hleda || nalezeno.some((f) => f.k.id === k.id);
                return (
                  <a
                    key={k.id}
                    href={`#${k.id}`}
                    className={`${aktivni === k.id ? 'aktivni' : ''} ${shoda ? '' : 'tlumene'}`}
                    onClick={(e) => {
                      e.preventDefault();
                      jit(k.id);
                    }}
                  >
                    <span aria-hidden>{k.ikona}</span> {k.nazev.replace(/ \(5 minut\)/, '')}
                  </a>
                );
              })}
            </nav>
            <a className="nv-zpet" href={d ? `/ovladac/${d}` : '/'}>
              ← {d ? 'Zpět do ovladače' : 'Na úvodní stránku'}
            </a>
          </div>
        </aside>

        <main className="nv-hlavni">
          <div className="nv-hlava">
            <h1>Návod</h1>
            <p>Jak připravit, promítnout a odehrát hru s DnD scénou.</p>
          </div>

          <div className="nv-nastroje">
            <label className="nv-hledat">
              <span className="nv-lupa" aria-hidden>
                ⌕
              </span>
              <input
                ref={hledaniRef}
                type="search"
                inputMode="search"
                placeholder="Hledat v návodu…"
                value={dotaz}
                onChange={(e) => setDotaz(e.target.value)}
                aria-label="Hledat v návodu"
              />
              {hleda && (
                <button type="button" className="nv-smazat" aria-label="Zrušit hledání" onClick={() => setDotaz('')}>
                  ✕
                </button>
              )}
            </label>
            <label className="nv-vyber-d">
              <span>Odkazy míří na</span>
              <select value={d ?? ''} onChange={(e) => zvolitD(e.target.value)} aria-label="Dobrodružství, na které míří odkazy">
                <option value="">(vyber dobrodružství)</option>
                {d && !stoly?.some((s) => s.id === d) && <option value={d}>{d}</option>}
                {stoly?.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nazev}
                  </option>
                ))}
              </select>
            </label>
            <div className="nv-vse">
              <button type="button" onClick={() => vseOtevrit(true)}>
                Rozbalit vše
              </button>
              <button type="button" onClick={() => vseOtevrit(false)}>
                Sbalit vše
              </button>
            </div>
          </div>

          {hleda && (
            <p className="nv-vysledek" role="status">
              {nalezeno.length === 0 ? 'Nic nenalezeno. Zkus jiné slovo, třeba „mapa“ nebo „hráči“.' : `Nalezeno v ${nalezeno.length} z ${KAPITOLY.length} kapitol.`}
            </p>
          )}

          {nalezeno.map(({ k, bloky }) => {
            const ot = hleda || otevrene.has(k.id);
            return (
              <section key={k.id} id={k.id} className={`nv-kap ${ot ? 'otevrena' : ''}`}>
                <h2>
                  <button type="button" className="nv-kap-hlava" aria-expanded={ot} aria-controls={`${k.id}-obsah`} onClick={() => !hleda && prepnout(k.id)}>
                    <span className="nv-ikona" aria-hidden>
                      {k.ikona}
                    </span>
                    <span className="nv-kap-nazev">{k.nazev}</span>
                    <span className="nv-sipka" aria-hidden>
                      ▾
                    </span>
                  </button>
                </h2>
                {ot && (
                  <div className="nv-kap-telo" id={`${k.id}-obsah`}>
                    <p className="nv-uvod">{k.uvod}</p>
                    {bloky!.map((b, i) => (
                      <BlokView key={i} b={b} d={d} />
                    ))}
                  </div>
                )}
              </section>
            );
          })}

          <footer className="nv-paticka">
            <p>Ať kostky padají dobře a družina nezabloudí.</p>
            <a className="nv-tl" href={d ? `/ovladac/${d}` : '/'}>
              {d ? 'Zpět do ovladače' : 'Na úvodní stránku'}
            </a>
          </footer>
        </main>
      </div>
    </div>
  );
}

