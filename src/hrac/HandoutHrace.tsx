import type { Handout } from '../types';
import ZoomObrazek from './ZoomObrazek';

/** Handout přes celou obrazovku mobilu: obrázek s přiblížením a text pod ním. */
export default function HandoutHrace({ handout, onZavrit }: { handout: Handout; onZavrit: () => void }) {
  const text = (handout.text ?? '').trim();
  return (
    <div className="hr-handout" role="dialog" aria-modal="true" aria-label={handout.nazev || 'Handout'}>
      <div className="hr-handout-hlava">
        <h2>{handout.nazev || 'Handout'}</h2>
        <button type="button" className="hr-kulate" onClick={onZavrit} aria-label="Zavřít">
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden>
            <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
          </svg>
        </button>
      </div>
      {handout.url ? (
        <div className={`hr-handout-obrazek ${text ? 's-textem' : ''}`}>
          <ZoomObrazek src={handout.url} alt={handout.nazev} />
        </div>
      ) : null}
      {text && (
        <div className="hr-handout-text">
          <div>{text}</div>
        </div>
      )}
      <div className="hr-handout-pata">
        {handout.url && <span className="hr-drobne">Přibliž dvěma prsty nebo dvojím ťuknutím</span>}
        <button type="button" className="hr-tlacitko zlate" onClick={onZavrit}>
          Zavřít
        </button>
      </div>
    </div>
  );
}
