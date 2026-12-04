import type { HerniCas, Pocasi } from '../types';
import { denniDoba, popisData } from '../harptos';

const POCASI: Record<Pocasi, string> = {
  jasno: 'Jasno',
  oblacno: 'Oblačno',
  zatazeno: 'Zataženo',
  dest: 'Déšť',
  bourka: 'Bouřka',
  snih: 'Sněžení',
  vanice: 'Vánice',
  mlha: 'Mlha',
};

export function formatHodiny(hodina: number): string {
  const celkem = Math.round((((hodina % 24) + 24) % 24) * 60) % 1440;
  const h = Math.floor(celkem / 60);
  const m = celkem % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

const sv = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

function Slunce() {
  return (
    <g {...sv}>
      <circle cx="12" cy="12" r="4.2" />
      {Array.from({ length: 8 }, (_, i) => {
        const a = (i * Math.PI) / 4;
        return <line key={i} x1={12 + Math.cos(a) * 7} y1={12 + Math.sin(a) * 7} x2={12 + Math.cos(a) * 9.6} y2={12 + Math.sin(a) * 9.6} />;
      })}
    </g>
  );
}
function Mesic() {
  return <path {...sv} d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z" />;
}
function Obzor({ nahoru }: { nahoru: boolean }) {
  return (
    <g {...sv}>
      <path d="M6.5 16a5.5 5.5 0 0 1 11 0" />
      <line x1="2.5" y1="16" x2="21.5" y2="16" />
      <line x1="6" y1="20" x2="18" y2="20" />
      <path d={nahoru ? 'M12 4.5v5M9.8 6.7 12 4.5l2.2 2.2' : 'M12 9.5v-5M9.8 7.3 12 9.5l2.2-2.2'} />
    </g>
  );
}
const MRAK = 'M7 18a4 4 0 0 1-.6-7.95A5.5 5.5 0 0 1 17 8.6 4.7 4.7 0 0 1 17.5 18z';
function IkonaPocasi({ p }: { p: Pocasi }) {
  switch (p) {
    case 'jasno':
      return <Slunce />;
    case 'oblacno':
      return (
        <g {...sv}>
          <circle cx="8" cy="8" r="2.8" />
          <path d="M8 2.6v1M2.6 8h1M4.2 4.2l.7.7M11.8 4.2l-.7.7" />
          <path d="M8 19a3.6 3.6 0 0 1-.3-7.2 4.8 4.8 0 0 1 9.3 1A3.1 3.1 0 0 1 17 19z" />
        </g>
      );
    case 'zatazeno':
      return <path {...sv} d={MRAK} />;
    case 'dest':
      return (
        <g {...sv}>
          <path d="M7 14.5a4 4 0 0 1-.6-7.95A5.5 5.5 0 0 1 17 5.1a4.7 4.7 0 0 1 .5 9.4z" />
          <path d="M8 17.5l-1 2.5M12 17.5l-1 2.5M16 17.5l-1 2.5" />
        </g>
      );
    case 'bourka':
      return (
        <g {...sv}>
          <path d="M7 14.5a4 4 0 0 1-.6-7.95A5.5 5.5 0 0 1 17 5.1a4.7 4.7 0 0 1 .5 9.4z" />
          <path d="M12.5 13l-2.3 3.6h3.1L11 21" />
        </g>
      );
    case 'snih':
      return (
        <g {...sv}>
          <path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9" />
          <path d="M9.5 4.5 12 6.5l2.5-2M9.5 19.5 12 17.5l2.5 2" />
        </g>
      );
    case 'vanice':
      return (
        <g {...sv}>
          <path d="M3 8h11a2.6 2.6 0 1 0-2.6-2.6" />
          <path d="M3 12.5h15a2.8 2.8 0 1 1-2.8 2.8" />
          <path d="M3 17h8a2.2 2.2 0 1 1-2.2 2.2" />
        </g>
      );
    case 'mlha':
      return (
        <g {...sv}>
          <path d="M5 8h14M3 12h14M7 16h14M5 20h11" />
        </g>
      );
  }
}

/** Malý ukazatel herního data, denní doby, hodiny a počasí v rohu TV. */
export default function CasUkazatel({ cas }: { cas: HerniCas }) {
  const doba = denniDoba(cas.hodina);
  const nazevDoby = { noc: 'Noc', svitani: 'Svítání', den: 'Den', soumrak: 'Soumrak' }[doba];
  return (
    <div className={`tv-cas ${cas.ukazatNaTv ? 'zobrazen' : ''} doba-${doba}`} aria-hidden>
      <div className="tv-cas-datum">{popisData(cas.rok, cas.mesic, cas.den, cas.svatek)}</div>
      <div className="tv-cas-radek">
        <div className="tv-cas-polozka" title={nazevDoby}>
          <svg viewBox="0 0 24 24" className="tv-cas-ikona doba">
            {doba === 'noc' ? <Mesic /> : doba === 'den' ? <Slunce /> : <Obzor nahoru={doba === 'svitani'} />}
          </svg>
          <span className="tv-cas-hodina">{formatHodiny(cas.hodina)}</span>
        </div>
        <span className="tv-cas-oddelovac" />
        <div className="tv-cas-polozka">
          <svg viewBox="0 0 24 24" className="tv-cas-ikona pocasi">
            <IkonaPocasi p={cas.pocasi} />
          </svg>
          <span className="tv-cas-pocasi">{POCASI[cas.pocasi] ?? ''}</span>
        </div>
      </div>
    </div>
  );
}
