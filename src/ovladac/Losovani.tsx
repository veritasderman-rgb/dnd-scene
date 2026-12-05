import { useState } from 'react';
import { api } from '../api';
import { haptika, Sheet } from './Komponenty';
import type { Ctx } from './Komponenty';
import { hodKostkou } from './kostky';
import { Zbalitelna } from './Zbalitelna';

export function LosovaniPanel({ c }: { c: Ctx }) {
  const hraci = c.stul.hraci;
  const [otazka, setOtazka] = useState('');
  const [vypnuti, setVypnuti] = useState<Set<number>>(new Set());
  const [vlastni, setVlastni] = useState<string[]>([]);
  const [nove, setNove] = useState('');
  const [vysledek, setVysledek] = useState<{ jmeno: string; otazka: string } | null>(null);
  const [odesila, setOdesila] = useState(false);

  const jmenoHrace = (h: (typeof hraci)[number]) => (h.postava || h.jmeno).trim();
  const ucastnici = [...hraci.filter((h) => !vypnuti.has(h.id)).map(jmenoHrace), ...vlastni];

  const pridat = () => {
    const n = nove.trim();
    if (!n) return;
    setVlastni((v) => (v.includes(n) ? v : [...v, n]));
    setNove('');
  };

  const losovat = async () => {
    if (ucastnici.length < 2) return;
    haptika(30);
    const vybrany = hodKostkou(ucastnici.length) - 1;
    setOdesila(true);
    try {
      await api.udalost(c.id, { typ: 'losovani', jmena: ucastnici, vybrany, otazka: otazka.trim() });
      setVysledek({ jmeno: ucastnici[vybrany], otazka: otazka.trim() });
      c.denik(`Losování${otazka.trim() ? ` „${otazka.trim()}“` : ''}: ${ucastnici[vybrany]}`, 'hod');
    } catch (e) {
      c.chyba('Nepodařilo se spustit losování na TV', e);
    }
    setOdesila(false);
  };

  return (
    <div className="lo">
      <label className="ov-pole">
        <span>Otázka</span>
        <input type="text" value={otazka} maxLength={100} onChange={(e) => setOtazka(e.target.value)} placeholder="Koho si drak vyhlédne?" />
      </label>
      <div className="ov-podnadpis" style={{ marginTop: 4 }}>Účastníci ({ucastnici.length})</div>
      {hraci.length > 0 && (
        <div className="lo-chipy">
          {hraci.map((h) => {
            const on = !vypnuti.has(h.id);
            return (
              <button
                key={h.id}
                type="button"
                className={`npc-chip ${on ? 'aktivni' : ''}`}
                style={{ ['--akcent' as string]: h.barva }}
                aria-pressed={on}
                onClick={() => setVypnuti((s) => { const n = new Set(s); if (on) n.add(h.id); else n.delete(h.id); return n; })}
              >
                {jmenoHrace(h)}
              </button>
            );
          })}
        </div>
      )}
      {vlastni.length > 0 && (
        <div className="lo-chipy">
          {vlastni.map((j) => (
            <button key={j} type="button" className="npc-chip aktivni" onClick={() => setVlastni((v) => v.filter((x) => x !== j))} aria-label={`Odebrat ${j}`}>
              {j} ✕
            </button>
          ))}
        </div>
      )}
      <form className="bj-pridat lo-pridat" onSubmit={(e) => { e.preventDefault(); pridat(); }}>
        <input type="text" value={nove} maxLength={40} placeholder="Vlastní jméno (NPC, nepřítel…)" onChange={(e) => setNove(e.target.value)} aria-label="Vlastní jméno" />
        <button type="submit" className="ov-tl" disabled={!nove.trim()}>
          Přidat
        </button>
      </form>
      <button type="button" className="ov-tl zlate siroke" disabled={ucastnici.length < 2 || odesila} onClick={losovat}>
        🎰 Losovat na TV
      </button>
      {ucastnici.length < 2 && <p className="ov-napoveda" style={{ marginBottom: 0 }}>K losování jsou potřeba aspoň dva účastníci.</p>}
      {vysledek && (
        <div className="kb-vysledek lo-vysledek" aria-live="polite">
          <div className="kb-detail">
            {vysledek.otazka && <small>{vysledek.otazka}</small>}
            <b className="lo-vybrany">{vysledek.jmeno}</b>
          </div>
        </div>
      )}
    </div>
  );
}

export function LosovaniKarta({ c }: { c: Ctx }) {
  return (
    <Zbalitelna klic="losovani" nadpis="Losování" napoveda="Kolo štěstí na TV: koho si drak vyhlédne?">
      <LosovaniPanel c={c} />
    </Zbalitelna>
  );
}

export function LosovaniSheet({ c, onZavrit }: { c: Ctx; onZavrit: () => void }) {
  return (
    <Sheet nadpis="Losování" siroky onZavrit={onZavrit}>
      <LosovaniPanel c={c} />
    </Sheet>
  );
}
