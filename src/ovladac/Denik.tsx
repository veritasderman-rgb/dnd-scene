import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../api';
import type { ZaznamDeniku } from '../types';
import { Sheet } from './Komponenty';
import type { Ctx } from './Komponenty';

const IKONY: Record<string, string> = {
  poznamka: '📝',
  preset: '🎬',
  scena: '🎬',
  handout: '📜',
  boj: '⚔️',
  kolo: '🔄',
  cas: '🕐',
  hod: '🎲',
};

function datum(iso: string) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('cs-CZ', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}
function klicDne(iso: string) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function hodiny(iso: string) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' });
}

export default function Denik({ c, onZavrit }: { c: Ctx; onZavrit: () => void }) {
  const [zaznamy, setZaznamy] = useState<ZaznamDeniku[] | null>(null);
  const [text, setText] = useState('');
  const [pracuje, setPracuje] = useState(false);
  const [zkopirovano, setZkopirovano] = useState(false);

  const nacist = useCallback(async () => {
    try {
      setZaznamy(await api.denik(c.id));
    } catch (e) {
      c.chyba('Nepodařilo se načíst deník', e);
      setZaznamy((z) => z ?? []);
    }
  }, [c]);

  useEffect(() => {
    nacist();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const chronologicky = useMemo(() => [...(zaznamy ?? [])].sort((a, b) => a.cas.localeCompare(b.cas) || a.id - b.id), [zaznamy]);
  const dny = useMemo(() => {
    const m = new Map<string, ZaznamDeniku[]>();
    for (const z of [...chronologicky].reverse()) {
      const k = klicDne(z.cas);
      m.set(k, [...(m.get(k) ?? []), z]);
    }
    return [...m.entries()];
  }, [chronologicky]);

  const pridat = async () => {
    const t = text.trim();
    if (!t) return;
    setPracuje(true);
    try {
      await api.zapsatDenik(c.id, t);
      setText('');
      await nacist();
    } catch (e) {
      c.chyba('Nepodařilo se zapsat poznámku', e);
    }
    setPracuje(false);
  };

  const smazat = async (z: ZaznamDeniku) => {
    setZaznamy((l) => l && l.filter((x) => x.id !== z.id));
    try {
      await api.smazatZaznamDeniku(c.id, z.id);
    } catch (e) {
      c.chyba('Nepodařilo se smazat záznam', e);
      nacist();
    }
  };

  const kopirovat = async () => {
    let vystup = '';
    let posledniDen = '';
    for (const z of chronologicky) {
      const k = klicDne(z.cas);
      if (k !== posledniDen) {
        vystup += `${vystup ? '\n' : ''}${datum(z.cas)}\n`;
        posledniDen = k;
      }
      vystup += `${hodiny(z.cas)} — ${z.text}\n`;
    }
    let ok = false;
    try {
      await navigator.clipboard.writeText(vystup);
      ok = true;
    } catch { // Clipboard API není dostupné, zkusí se starší způsob
      try {
        const t = document.createElement('textarea');
        t.value = vystup;
        t.style.position = 'fixed';
        t.style.opacity = '0';
        document.body.appendChild(t);
        t.select();
        ok = document.execCommand('copy');
        t.remove();
      } catch (err) {
        console.warn('Kopírování do schránky selhalo', err);
        ok = false;
      }
    }
    if (ok) {
      setZkopirovano(true);
      setTimeout(() => setZkopirovano(false), 2000);
    } else c.chyba('Nepodařilo se zkopírovat deník');
  };

  return (
    <Sheet nadpis="Deník sezení" siroky plny onZavrit={onZavrit}>
      <div className="dn">
        <form
          className="dn-pridat"
          onSubmit={(e) => {
            e.preventDefault();
            pridat();
          }}
        >
          <textarea rows={2} placeholder="Nová poznámka (co se stalo, na co nezapomenout…)" value={text} onChange={(e) => setText(e.target.value)} />
          <button type="submit" className="ov-tl zlate" disabled={pracuje || !text.trim()}>
            Zapsat
          </button>
        </form>
        <button type="button" className="ov-tl siroke" onClick={kopirovat} disabled={!chronologicky.length}>
          {zkopirovano ? '✓ Zkopírováno' : 'Kopírovat jako text'}
        </button>

        {zaznamy === null && <p className="ov-prazdno">Načítám…</p>}
        {zaznamy && zaznamy.length === 0 && <p className="ov-prazdno">Deník je zatím prázdný. Zápisy přibývají i samy: použité scény, handouty, boj a kola.</p>}
        {dny.map(([k, polozky]) => (
          <section key={k} className="dn-den">
            <h4>{datum(polozky[0].cas)}</h4>
            <ul>
              {polozky.map((z) => (
                <li key={z.id} className={`dn-zaznam typ-${z.typ}`}>
                  <span className="dn-cas">{hodiny(z.cas)}</span>
                  <span className="dn-ikona" aria-hidden>{IKONY[z.typ] ?? '•'}</span>
                  <span className="dn-text">{z.text}</span>
                  <button type="button" className="dn-smazat" aria-label="Smazat záznam" onClick={() => smazat(z)}>
                    ✕
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Sheet>
  );
}
