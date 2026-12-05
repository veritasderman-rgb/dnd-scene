import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import type { Mapa, Stav } from '../types';

export type TonReakce = 'zlato' | 'cervene' | 'neutral';

export interface ReakceNapisAPI {
  ukaz: (text: string, ton: TonReakce) => void;
}

/** Krátký velký nápis nad obrazem (reakce na přirozenou 20, smrt nepřítele…). */
const ReakceNapis = forwardRef<ReakceNapisAPI>(function ReakceNapis(_, ref) {
  const [pol, setPol] = useState<{ uid: number; text: string; ton: TonReakce } | null>(null);
  const uid = useRef(0);
  const t = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useImperativeHandle(
    ref,
    () => ({
      ukaz: (text, ton) => {
        if (!text.trim()) return;
        clearTimeout(t.current);
        setPol({ uid: ++uid.current, text, ton });
        t.current = setTimeout(() => setPol(null), 1800);
      },
    }),
    [],
  );
  useEffect(() => () => clearTimeout(t.current), []);
  if (!pol) return null;
  return (
    <div className="tv-reakce" aria-hidden>
      <div key={pol.uid} className={`tv-reakce-text ${pol.ton}`}>
        {pol.text}
      </div>
    </div>
  );
});

export default ReakceNapis;

/* ------------------------------------------------------------ detekce změn stavu */

export interface Snimek {
  mapaId: number | null;
  zetony: Map<string, { kat: string; mrtvy: boolean; hp: number | null; bezvedomi: boolean }>;
  iniciativaZapnuta: boolean;
  kolo: number;
}

export function snimek(stav: Stav, mapa: Mapa | null): Snimek {
  const zetony: Snimek['zetony'] = new Map();
  for (const z of mapa?.tokeny ?? []) {
    zetony.set(z.id, { kat: z.kategorie, mrtvy: Boolean(z.mrtvy), hp: z.hp ?? null, bezvedomi: (z.stavy ?? []).includes('bezvedomi') });
  }
  return { mapaId: mapa?.id ?? null, zetony, iniciativaZapnuta: Boolean(stav.iniciativa.zapnuta), kolo: stav.iniciativa.kolo };
}

/** Které reakce se mají spustit mezi dvěma snímky stavu. */
export function zmenyStavu(a: Snimek, b: Snimek): Array<'smrtNepritele' | 'smrtHrace' | 'noveKolo' | 'zacatekBoje'> {
  const out: Array<'smrtNepritele' | 'smrtHrace' | 'noveKolo' | 'zacatekBoje'> = [];
  if (a.mapaId != null && a.mapaId === b.mapaId) {
    let nepritel = false;
    let hrac = false;
    for (const [id, z] of b.zetony) {
      const p = a.zetony.get(id);
      if (!p) continue;
      if (z.kat === 'hrac') {
        const nula = p.hp != null && p.hp > 0 && z.hp != null && z.hp <= 0;
        if (nula || (!p.bezvedomi && z.bezvedomi) || (!p.mrtvy && z.mrtvy)) hrac = true;
      } else if (z.kat !== 'objekt' && !p.mrtvy && z.mrtvy) {
        nepritel = true;
      }
    }
    if (nepritel) out.push('smrtNepritele');
    if (hrac) out.push('smrtHrace');
  }
  if (!a.iniciativaZapnuta && b.iniciativaZapnuta) out.push('zacatekBoje');
  else if (a.iniciativaZapnuta && b.iniciativaZapnuta && b.kolo > a.kolo) out.push('noveKolo');
  return out;
}
