import type { KartaNastenky, NitNastenky } from '../types';
import { NAZVY_TYPU, SIRKA_DESKY, SIRKA_KARTY, VYSKA_DESKY, geometrieNite, jeFoto, natoceni, polohaPinu, vyskaKarty } from './konstanty';
import './nastenka.css';

export interface DeskaProps {
  karty: KartaNastenky[];
  nite: NitNastenky[];
  vybranaKarta?: string | null;
  vybranaNit?: string | null;
  /** první vybraná karta v režimu Propojit */
  spojZ?: string | null;
  /** v editoru: ukázat u karet značku „na TV“ a nezveřejněné ztlumit */
  znacitVerejne?: boolean;
}

function inicialy(s: string) {
  return s.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('') || '?';
}

function Karta({ k, vybrana, spoj, znacit }: { k: KartaNastenky; vybrana: boolean; spoj: boolean; znacit: boolean }) {
  const foto = jeFoto(k);
  const v = vyskaKarty(k);
  return (
    <div
      data-karta-id={k.id}
      className={`nn-karta ${foto ? 'foto' : 'papir'} typ-${k.typ}${vybrana ? ' vybrana' : ''}${spoj ? ' spoj' : ''}${znacit && !k.verejna ? ' soukroma' : ''}`}
      style={{
        left: k.x - SIRKA_KARTY / 2,
        top: k.y - v / 2,
        width: SIRKA_KARTY,
        height: v,
        transform: `rotate(${natoceni(k.id).toFixed(2)}deg)`,
      }}
    >
      <span className="nn-stitek">{NAZVY_TYPU[k.typ]}</span>
      {znacit && k.verejna && <span className="nn-tv" title="Vidí hráči na TV">TV</span>}
      {foto && (
        <div className="nn-foto">
          {k.obrazek ? <img src={k.obrazek} alt="" draggable={false} /> : <span className="nn-inicialy">{inicialy(k.nadpis)}</span>}
        </div>
      )}
      <div className="nn-nadpis">{k.nadpis || (k.typ === 'text' ? 'Poznámka' : NAZVY_TYPU[k.typ])}</div>
      {k.text && <div className="nn-text">{k.text}</div>}
    </div>
  );
}

/** Plocha nástěnky 2000 × 1200 bodů (karty jako HTML, nitě a špendlíky jako SVG nad nimi). Žádná interakce – tu řeší rodič. */
export default function Deska({ karty, nite, vybranaKarta, vybranaNit, spojZ, znacitVerejne = false }: DeskaProps) {
  const podle = new Map(karty.map((k) => [k.id, k]));
  const platneNite = nite.flatMap((n) => {
    const a = podle.get(n.od);
    const b = podle.get(n.do);
    return a && b ? [{ n, g: geometrieNite(a, b) }] : [];
  });
  return (
    <div className="nn-deska" style={{ width: SIRKA_DESKY, height: VYSKA_DESKY }}>
      {karty.map((k) => (
        <Karta key={k.id} k={k} vybrana={vybranaKarta === k.id} spoj={spojZ === k.id} znacit={znacitVerejne} />
      ))}
      <svg className="nn-nite" width={SIRKA_DESKY} height={VYSKA_DESKY} viewBox={`0 0 ${SIRKA_DESKY} ${VYSKA_DESKY}`}>
        {platneNite.map(({ n, g }) => {
          const barva = n.barva || '#c0392b';
          const vybrana = vybranaNit === n.id;
          return (
            <g key={n.id}>
              <path d={g.cesta} transform="translate(3 6)" fill="none" stroke="rgba(30,15,5,.38)" strokeWidth={4} strokeLinecap="round" />
              {vybrana && <path d={g.cesta} fill="none" stroke="#f0cf7e" strokeWidth={10} strokeLinecap="round" opacity={0.55} />}
              <path d={g.cesta} fill="none" stroke={barva} strokeWidth={vybrana ? 4.5 : 3.5} strokeLinecap="round" />
              <path d={g.cesta} fill="none" stroke="rgba(255,255,255,.28)" strokeWidth={1} strokeLinecap="round" transform="translate(-0.8 -1)" />
              <path data-nit-id={n.id} className="nn-nit-hit" d={g.cesta} fill="none" stroke="transparent" strokeWidth={22} />
            </g>
          );
        })}
        {platneNite.map(({ n, g }) => {
          if (!n.popis) return null;
          const w = Math.max(30, n.popis.length * 8.4 + 18);
          return (
            <g key={`p-${n.id}`} transform={`translate(${g.sx} ${g.sy})`} className="nn-popisek">
              <rect x={-w / 2} y={-14} width={w} height={26} rx={4} fill="#f4ead2" stroke={n.barva || '#c0392b'} strokeWidth={2} />
              <text y={5} textAnchor="middle">{n.popis}</text>
            </g>
          );
        })}
        {karty.map((k) => {
          const p = polohaPinu(k);
          const b = k.barva || '#c0392b';
          return (
            <g key={`pin-${k.id}`} transform={`translate(${p.x} ${p.y})`}>
              <ellipse cx={4} cy={7} rx={9} ry={5} fill="rgba(30,15,5,.4)" />
              <circle r={10} fill={b} stroke="rgba(0,0,0,.35)" strokeWidth={1} />
              <circle r={10} fill="url(#nn-lesk)" />
              <circle cx={-3.5} cy={-3.5} r={3} fill="rgba(255,255,255,.7)" />
            </g>
          );
        })}
        <defs>
          <radialGradient id="nn-lesk" cx="35%" cy="30%" r="75%">
            <stop offset="0" stopColor="rgba(255,255,255,.35)" />
            <stop offset="0.6" stopColor="rgba(255,255,255,0)" />
            <stop offset="1" stopColor="rgba(0,0,0,.4)" />
          </radialGradient>
        </defs>
      </svg>
    </div>
  );
}
