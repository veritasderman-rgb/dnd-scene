import { useEffect, useRef, useState } from 'react';
import type { Odpocet } from '../types';

interface Zobrazeny {
  o: Odpocet;
  odchazi: boolean;
}

const ODCHOD_MS = 700;

function kola(n: number) {
  if (n === 1) return 'kolo';
  if (n >= 2 && n <= 4) return 'kola';
  return 'kol';
}

/**
 * Veřejné odpočty na TV (název + zbývající kola). Poslední kolo se zvýrazní, odebrané odpočty plynule zmizí.
 * `umisteni`: 'u-iniciativy' = pod panelem iniciativy, 'vlevo-dole' = samostatně v levém dolním rohu.
 */
export default function OdpoctyTv({ odpocty, umisteni }: { odpocty: Odpocet[]; umisteni: 'u-iniciativy' | 'vlevo-dole' }) {
  const verejne = odpocty.filter((o) => o && o.verejny && o.zbyva > 0);
  const [seznam, setSeznam] = useState<Zobrazeny[]>(() => verejne.map((o) => ({ o, odchazi: false })));
  const casovace = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const klic = JSON.stringify(verejne.map((o) => [o.id, o.nazev, o.zbyva]));

  useEffect(() => {
    setSeznam((pred) => {
      const nove = new Map(verejne.map((o) => [o.id, o]));
      const out: Zobrazeny[] = [];
      for (const z of pred) {
        const n = nove.get(z.o.id);
        if (n) {
          out.push({ o: n, odchazi: false });
          nove.delete(z.o.id);
          const t = casovace.current.get(z.o.id);
          if (t) {
            clearTimeout(t);
            casovace.current.delete(z.o.id);
          }
        } else {
          out.push({ o: z.o, odchazi: true });
          if (!casovace.current.has(z.o.id)) {
            const id = z.o.id;
            casovace.current.set(
              id,
              setTimeout(() => {
                casovace.current.delete(id);
                setSeznam((s) => s.filter((x) => x.o.id !== id || !x.odchazi));
              }, ODCHOD_MS),
            );
          }
        }
      }
      for (const o of nove.values()) out.push({ o, odchazi: false });
      return out;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [klic]);

  useEffect(() => {
    const c = casovace.current;
    return () => {
      for (const t of c.values()) clearTimeout(t);
      c.clear();
    };
  }, []);

  if (!seznam.length) return null;
  return (
    <div className={`tv-odpocty ${umisteni} ${seznam.every((z) => z.odchazi) ? 'mizi' : ''}`} aria-hidden>
      <div className="tv-odpocty-titul">
        <svg viewBox="0 0 24 24" aria-hidden>
          <path d="M7 2h10M7 22h10M8 2c0 5 8 6 8 10s-8 5-8 10M16 2c0 5-8 6-8 10s8 5 8 10" />
        </svg>
        Odpočet kol
      </div>
      <ul>
        {seznam.map(({ o, odchazi }) => (
          <li key={o.id} className={`tv-odpocet ${o.zbyva <= 1 ? 'posledni' : ''} ${odchazi ? 'odchazi' : ''}`}>
            <span className="tv-odpocet-nazev">{o.nazev}</span>
            <span className="tv-odpocet-zbyva">
              <b key={o.zbyva}>{o.zbyva}</b> {kola(o.zbyva)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
