import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';

/** Dialog stránky sídla: zavírá se křížkem, klepnutím vedle i Escapem; fokus se po zavření vrátí. */
export default function Dialog({ nadpis, siroky, onZavrit, children }: { nadpis: string; siroky?: boolean; onZavrit: () => void; children: ReactNode }) {
  const obal = useRef<HTMLDivElement>(null);
  const zavrit = useRef(onZavrit);
  zavrit.current = onZavrit;
  useEffect(() => {
    const pred = document.activeElement as HTMLElement | null;
    obal.current?.focus();
    const klavesa = (e: KeyboardEvent) => e.key === 'Escape' && zavrit.current();
    document.addEventListener('keydown', klavesa);
    return () => {
      document.removeEventListener('keydown', klavesa);
      pred?.focus?.();
    };
  }, []);
  return (
    <div className="dm-zavesa sd-zavesa" role="presentation" onClick={onZavrit}>
      <div ref={obal} tabIndex={-1} className={`dm-dialog sd-dialog ${siroky ? 'siroky' : ''}`} role="dialog" aria-modal="true" aria-label={nadpis} onClick={(e) => e.stopPropagation()}>
        <div className="sd-dialog-hlava">
          <h3>{nadpis}</h3>
          <button type="button" className="sd-krizek" aria-label="Zavřít" onClick={onZavrit}>
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
