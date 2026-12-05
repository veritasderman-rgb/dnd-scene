import type { KartaNastenky, NitNastenky } from '../types';

/**
 * Jen pro čtení: vykreslí nástěnku zjištění (karty + nitě) do daného prostoru.
 * Používá ji televize i stránka /nastenka. Souřadnice karet jsou v „bodech nástěnky“ (plocha 2000 × 1200),
 * komponenta je škáluje na velikost rodiče.
 */
export default function NastenkaZobrazeni({ karty, nite }: { karty: KartaNastenky[]; nite: NitNastenky[] }) {
  const podle = new Map(karty.map((k) => [k.id, k]));
  return (
    <svg viewBox="0 0 2000 1200" preserveAspectRatio="xMidYMid meet" style={{ width: '100%', height: '100%', display: 'block' }}>
      <rect width="2000" height="1200" fill="#3b2a1c" />
      {nite.map((n) => {
        const a = podle.get(n.od);
        const b = podle.get(n.do);
        if (!a || !b) return null;
        return <line key={n.id} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={n.barva || '#c0392b'} strokeWidth={4} />;
      })}
      {karty.map((k) => (
        <g key={k.id} transform={`translate(${k.x - 110}, ${k.y - 80})`}>
          <rect width="220" height="160" rx="6" fill="#efe4cc" stroke={k.barva || '#d4a54a'} strokeWidth={4} />
          <text x="110" y="34" textAnchor="middle" fontFamily="Cinzel, serif" fontSize="22" fill="#2a1d12">{k.nadpis}</text>
          <text x="110" y="70" textAnchor="middle" fontFamily="EB Garamond, serif" fontSize="18" fill="#3b2a1c">{k.text.slice(0, 40)}</text>
        </g>
      ))}
    </svg>
  );
}
