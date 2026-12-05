import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';

export interface HodKostkou {
  vzorec: string;
  vysledky: number[];
  modifikator: number;
  soucet: number;
  popis: string;
  kdo: string;
}

export interface KostkyAPI {
  pridat: (h: HodKostkou) => void;
}

interface Polozka extends HodKostkou {
  uid: number;
}

type Faze = 'valeni' | 'dopad' | 'odchod';

/** Rozepíše vzorec (např. 2d6+1d4+3) na stěny jednotlivých kostek podle pořadí výsledků. */
export function stenyKostek(vzorec: string, vysledky: number[]): number[] {
  const steny: number[] = [];
  const re = /(\d*)d(\d+)/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(vzorec)) !== null) {
    const n = Math.min(40, Math.max(1, m[1] ? Number(m[1]) : 1));
    for (let i = 0; i < n; i++) steny.push(Number(m[2]));
  }
  if (steny.length !== vysledky.length) {
    const max = Math.max(6, ...vysledky);
    return vysledky.map((_, i) => steny[i] ?? max);
  }
  return steny;
}

function znamenko(n: number) {
  return n >= 0 ? `+ ${n}` : `− ${Math.abs(n)}`;
}

function D20({ cislo, rozmazat, praskliny }: { cislo: number; rozmazat: boolean; praskliny: boolean }) {
  return (
    <svg viewBox="0 0 200 200" className="tv-d20-svg">
      <defs>
        <linearGradient id="d20-plocha" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--d20-a)" />
          <stop offset="1" stopColor="var(--d20-b)" />
        </linearGradient>
        <linearGradient id="d20-stred" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--d20-c)" />
          <stop offset="1" stopColor="var(--d20-a)" />
        </linearGradient>
      </defs>
      <polygon points="100,8 179,54 179,146 100,192 21,146 21,54" fill="url(#d20-plocha)" className="tv-d20-obrys" />
      <polygon points="100,50 144,127 56,127" fill="url(#d20-stred)" className="tv-d20-stred" />
      <g className="tv-d20-hrany">
        <line x1="100" y1="50" x2="100" y2="8" />
        <line x1="100" y1="50" x2="179" y2="54" />
        <line x1="100" y1="50" x2="21" y2="54" />
        <line x1="144" y1="127" x2="179" y2="54" />
        <line x1="144" y1="127" x2="179" y2="146" />
        <line x1="144" y1="127" x2="100" y2="192" />
        <line x1="56" y1="127" x2="21" y2="54" />
        <line x1="56" y1="127" x2="21" y2="146" />
        <line x1="56" y1="127" x2="100" y2="192" />
      </g>
      <text x="100" y="106" textAnchor="middle" dominantBaseline="middle" className={`tv-d20-cislo ${rozmazat ? 'rozmazane' : ''}`} fontSize={cislo >= 10 ? 44 : 50}>
        {cislo}
      </text>
      {praskliny && (
        <g className="tv-d20-praskliny" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d="M100 8 L92 40 L108 62 L90 92 L104 118 L88 150 L100 192" pathLength={1} />
          <path d="M92 40 L60 52 L40 48" pathLength={1} />
          <path d="M108 62 L140 70 L168 62" pathLength={1} />
          <path d="M90 92 L58 112 L30 120" pathLength={1} />
          <path d="M104 118 L132 140 L160 142" pathLength={1} />
        </g>
      )}
    </svg>
  );
}

const JISKRY = Array.from({ length: 16 }, (_, i) => {
  const a = (i / 16) * Math.PI * 2 + (i % 2) * 0.2;
  const r = 24 + (i % 3) * 7;
  return { x: Math.cos(a) * r, y: Math.sin(a) * r, d: 1.15 + (i % 4) * 0.05, s: 0.6 + (i % 3) * 0.25 };
});

/** Animace veřejného hodu kostkou uprostřed obrazovky. Více hodů se řadí do fronty. */
const Kostky = forwardRef<KostkyAPI, { onStart?: (krit: number) => void; onDopad?: (h: HodKostkou) => void; skrytVykrik?: { nat20?: boolean; nat1?: boolean } }>(function Kostky({ onStart, onDopad, skrytVykrik }, ref) {
  const fronta = useRef<Polozka[]>([]);
  const uid = useRef(0);
  const onStartRef = useRef(onStart);
  onStartRef.current = onStart;
  const onDopadRef = useRef(onDopad);
  onDopadRef.current = onDopad;
  const [akt, setAkt] = useState<Polozka | null>(null);
  const aktRef = useRef<Polozka | null>(null);
  aktRef.current = akt;
  const [faze, setFaze] = useState<Faze>('valeni');
  const [nahodne, setNahodne] = useState<number[]>([]);

  const dalsi = useCallback(() => {
    const n = fronta.current.shift() ?? null;
    setFaze('valeni');
    setAkt(n);
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      pridat: (h) => {
        const vysl = Array.isArray(h.vysledky) ? h.vysledky.filter((x) => Number.isFinite(x)) : [];
        const p: Polozka = {
          vzorec: String(h.vzorec ?? ''),
          vysledky: vysl,
          modifikator: Number(h.modifikator) || 0,
          soucet: Number.isFinite(Number(h.soucet)) ? Number(h.soucet) : vysl.reduce((a, b) => a + b, 0) + (Number(h.modifikator) || 0),
          popis: String(h.popis ?? ''),
          kdo: String(h.kdo ?? ''),
          uid: ++uid.current,
        };
        if (aktRef.current) fronta.current.push(p);
        else {
          setFaze('valeni');
          setAkt(p);
        }
      },
    }),
    [],
  );

  const steny = akt ? stenyKostek(akt.vzorec, akt.vysledky) : [];
  const hrdina = Boolean(akt) && akt!.vysledky.length === 1 && steny[0] === 20;
  const prirozena = hrdina ? akt!.vysledky[0] : 0;
  const k20 = hrdina && prirozena === 20;
  const k1 = hrdina && prirozena === 1;

  useEffect(() => {
    if (!akt) return;
    setFaze('valeni');
    const casy: ReturnType<typeof setTimeout>[] = [];
    const nahodneCisla = () => setNahodne(steny.map((s) => 1 + Math.floor(Math.random() * Math.max(2, s))));
    nahodneCisla();
    const iv = setInterval(nahodneCisla, 70);
    onStartRef.current?.(k20 ? 1 : k1 ? -1 : 0);
    casy.push(
      setTimeout(() => {
        clearInterval(iv);
        setFaze('dopad');
        try {
          onDopadRef.current?.(akt);
        } catch (e) {
          console.warn('Reakce na hod selhala', e);
        }
      }, 1150),
    );
    const odejit = () => {
      setFaze('odchod');
      casy.push(setTimeout(dalsi, 500));
    };
    casy.push(
      setTimeout(() => {
        if (fronta.current.length) return odejit();
        casy.push(setTimeout(odejit, k20 || k1 ? 1900 : 900));
      }, 3300),
    );
    return () => {
      clearInterval(iv);
      casy.forEach(clearTimeout);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [akt]);

  if (!akt) return null;
  const valeni = faze === 'valeni';
  const modifikator = akt.modifikator;
  const trida = `tv-kostky faze-${faze} ${k20 ? 'k20' : ''} ${k1 ? 'k1' : ''} ${hrdina ? 'hrdina' : 'cipy'}`;

  return (
    <div className={trida} aria-hidden key={akt.uid}>
      <div className="tv-kostky-zatmeni" />
      {k1 && <div className="tv-kostky-cerven" />}
      <div className="tv-kostky-stred">
        {k20 && (
          <div className="tv-kostky-vybuch">
            <div className="tv-kostky-paprsky" />
            <div className="tv-kostky-zare" />
            <div className="tv-kostky-prstenec" />
            {JISKRY.map((j, i) => (
              <span
                key={i}
                className="tv-kostky-jiskra"
                style={{ ['--jx' as string]: `${j.x}vmin`, ['--jy' as string]: `${j.y}vmin`, ['--jd' as string]: `${j.d}s`, ['--js' as string]: j.s }}
              />
            ))}
          </div>
        )}
        {hrdina ? (
          <div className="tv-d20-scena">
            <div className="tv-d20-stin" />
            <div className="tv-d20">
              <D20 cislo={valeni ? nahodne[0] ?? 20 : prirozena} rozmazat={valeni} praskliny={k1} />
            </div>
          </div>
        ) : (
          <div className="tv-cipy">
            {akt.vysledky.map((v, i) => {
              const s = steny[i] ?? 6;
              const max = s > 1 && v === s;
              const min = s > 3 && v === 1;
              return (
                <div key={i} className={`tv-cip ${max ? 'max' : ''} ${min ? 'min' : ''} ${valeni ? 'valeni' : ''}`} style={{ animationDelay: `${i * 70}ms` }}>
                  <span className="tv-cip-cislo">{valeni ? nahodne[i] ?? v : v}</span>
                  <span className="tv-cip-steny">d{s}</span>
                </div>
              );
            })}
          </div>
        )}

        <div className="tv-kostky-vysledek">
          <div className="tv-kostky-vzorec">{akt.vzorec}</div>
          <div className="tv-kostky-soucet">
            <span className="tv-kostky-nat">{hrdina ? prirozena : akt.vysledky.join(' + ')}</span>
            {modifikator !== 0 && <span className="tv-kostky-mod">{znamenko(modifikator)}</span>}
            <span className="tv-kostky-rovno">=</span>
            <span className="tv-kostky-vysl">{akt.soucet}</span>
          </div>
          {k20 && !skrytVykrik?.nat20 && <div className="tv-kostky-vykrik zlato">Přirozená 20!</div>}
          {k1 && !skrytVykrik?.nat1 && <div className="tv-kostky-vykrik cervene">Přirozená 1…</div>}
          {(akt.popis || akt.kdo) && (
            <div className="tv-kostky-popis">
              {akt.kdo && <span className="tv-kostky-kdo">{akt.kdo}</span>}
              {akt.popis && <span className="tv-kostky-text">{akt.popis}</span>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
});

export default Kostky;
