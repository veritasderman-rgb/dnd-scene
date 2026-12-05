import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';

/** Událost, kterou ovladač pošle, aby otevřel a zobrazil sekci podle klíče (odkazy #zahady, hledání…). */
export const UDALOST_SEKCE = 'ov:otevri-sekci';

/** Sbalitelná karta s nadpisem a krátkým vysvětlením – aby záložky nebyly příliš dlouhé. */
export function Zbalitelna({
  nadpis,
  napoveda,
  extra,
  children,
  vychoziOtevrena = false,
  klic,
}: {
  nadpis: string;
  napoveda?: string;
  extra?: ReactNode;
  children: ReactNode;
  vychoziOtevrena?: boolean;
  /** kotva pro odkazy (#zahady) a hledání v ovladači */
  klic?: string;
}) {
  const [otevrena, setOtevrena] = useState(vychoziOtevrena);
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!klic) return;
    const f = (e: Event) => {
      if ((e as CustomEvent<string>).detail === klic) setOtevrena(true);
    };
    window.addEventListener(UDALOST_SEKCE, f);
    return () => window.removeEventListener(UDALOST_SEKCE, f);
  }, [klic]);
  return (
    <section ref={ref} className={`ov-sekce zb ${otevrena ? 'otevrena' : ''}`} data-ov={klic}>
      <button type="button" className="zb-hlava" aria-expanded={otevrena} onClick={() => setOtevrena(!otevrena)}>
        <span className="zb-text">
          <span className="zb-nadpis">{nadpis}</span>
          {napoveda && <small>{napoveda}</small>}
        </span>
        {extra}
        <span className="zb-sipka" aria-hidden="true">{otevrena ? '▾' : '▸'}</span>
      </button>
      {otevrena && <div className="zb-telo">{children}</div>}
    </section>
  );
}
