import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import './spolecne.css';

/**
 * Malá nápověda „?“: klepnutím (i na dotykovém zařízení) otevře bublinu s vysvětlením.
 * Použití: <Tip>Co tohle tlačítko dělá…</Tip>  nebo  <Tip nadpis="Mlha války">…</Tip>
 */
export default function Tip({ children, nadpis, strana = 'dole' }: { children: ReactNode; nadpis?: string; strana?: 'dole' | 'nahore' }) {
  const [otevreno, setOtevreno] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  const id = useId();
  useEffect(() => {
    if (!otevreno) return;
    const zavrit = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOtevreno(false);
    };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOtevreno(false);
    window.addEventListener('pointerdown', zavrit);
    window.addEventListener('keydown', esc);
    return () => {
      window.removeEventListener('pointerdown', zavrit);
      window.removeEventListener('keydown', esc);
    };
  }, [otevreno]);
  return (
    <span className="tip" ref={ref}>
      <button
        type="button"
        className="tip-tlacitko"
        aria-label={nadpis ? `Nápověda: ${nadpis}` : 'Nápověda'}
        aria-expanded={otevreno}
        aria-describedby={otevreno ? id : undefined}
        onClick={(e) => {
          e.stopPropagation();
          setOtevreno((o) => !o);
        }}
      >
        ?
      </button>
      {otevreno && (
        <span className={`tip-bublina ${strana}`} role="tooltip" id={id}>
          {nadpis && <strong>{nadpis}</strong>}
          <span>{children}</span>
        </span>
      )}
    </span>
  );
}
