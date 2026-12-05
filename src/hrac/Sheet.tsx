import { useEffect } from 'react';

/** Spodní list přes celou šířku: zavře se ťuknutím mimo, křížkem nebo Esc. `velky` = skoro celá obrazovka. */
export default function Sheet({
  nazev,
  podnazev,
  onZavrit,
  velky,
  children,
  paticka,
}: {
  nazev: string;
  podnazev?: string;
  onZavrit: () => void;
  velky?: boolean;
  children: React.ReactNode;
  paticka?: React.ReactNode;
}) {
  useEffect(() => {
    const f = (e: KeyboardEvent) => e.key === 'Escape' && onZavrit();
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, [onZavrit]);

  return (
    <div className="hr-sheet-zaves" onClick={onZavrit}>
      <div className={`hr-sheet ${velky ? 'velky' : ''}`} role="dialog" aria-label={nazev} onClick={(e) => e.stopPropagation()}>
        <div className="hr-sheet-hlava">
          <div className="hr-sheet-titul">
            <h3>{nazev}</h3>
            {podnazev && <p className="hr-drobne">{podnazev}</p>}
          </div>
          <button type="button" className="hr-kulate" aria-label="Zavřít" onClick={onZavrit}>
            ✕
          </button>
        </div>
        <div className="hr-sheet-telo">{children}</div>
        {paticka && <div className="hr-sheet-paticka">{paticka}</div>}
      </div>
    </div>
  );
}
