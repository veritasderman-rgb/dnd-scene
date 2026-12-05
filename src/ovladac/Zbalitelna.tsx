import { useState } from 'react';
import type { ReactNode } from 'react';

/** Sbalitelná karta s nadpisem a krátkým vysvětlením – aby záložky nebyly příliš dlouhé. */
export function Zbalitelna({
  nadpis,
  napoveda,
  extra,
  children,
  vychoziOtevrena = false,
}: {
  nadpis: string;
  napoveda?: string;
  extra?: ReactNode;
  children: ReactNode;
  vychoziOtevrena?: boolean;
}) {
  const [otevrena, setOtevrena] = useState(vychoziOtevrena);
  return (
    <section className={`ov-sekce zb ${otevrena ? 'otevrena' : ''}`}>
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
