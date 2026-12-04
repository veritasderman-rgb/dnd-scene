/** Klidové pozadí, když není vybraná žádná scéna: tmavý přechod, dýchající vinětace, zlatý rám a název stolu. */
export default function Idle({ nazev, skryty }: { nazev: string; skryty: boolean }) {
  return (
    <div className={`tv-idle ${skryty ? 'skryty' : ''}`} aria-hidden>
      <div className="tv-idle-vinety" />
      <svg className="tv-idle-ram" viewBox="0 0 1920 1080" preserveAspectRatio="none">
        <defs>
          <linearGradient id="idle-zlato" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#f0cf7e" />
            <stop offset="0.5" stopColor="#b98a35" />
            <stop offset="1" stopColor="#f0cf7e" />
          </linearGradient>
        </defs>
        <g fill="none" stroke="url(#idle-zlato)" strokeWidth="2">
          <rect x="56" y="56" width="1808" height="968" />
          <rect x="74" y="74" width="1772" height="932" strokeWidth="1" opacity="0.6" />
          {[
            [56, 56, 1, 1],
            [1864, 56, -1, 1],
            [56, 1024, 1, -1],
            [1864, 1024, -1, -1],
          ].map(([x, y, sx, sy], i) => (
            <g key={i} transform={`translate(${x} ${y}) scale(${sx} ${sy})`}>
              <path d="M0 0 L90 0 M0 0 L0 90" strokeWidth="5" />
              <path d="M22 22 L22 62 M22 22 L62 22" strokeWidth="2" />
              <path d="M34 34 l10 -10 l10 10 l-10 10 z" fill="#d4a54a" stroke="none" />
            </g>
          ))}
        </g>
      </svg>
      <div className="tv-idle-nazev">
        <span className="tv-idle-orn" />
        <span className="tv-idle-text">{nazev}</span>
        <span className="tv-idle-orn" />
      </div>
    </div>
  );
}
