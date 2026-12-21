import { useEffect, useState } from 'react';
import { api } from '../api';
import type { Statistiky as StatistikyT } from '../types';
import { Sheet } from './Komponenty';
import type { Ctx } from './Komponenty';

function datum(iso: string | null) {
  if (!iso) return '–';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('cs-CZ', { day: 'numeric', month: 'long', year: 'numeric' });
}

function jakoText(nazev: string, s: StatistikyT): string {
  const r = [
    `Statistiky kampaně: ${nazev}`,
    '',
    `Sezení: ${s.sezeni}`,
    `První sezení: ${datum(s.prvniSezeni)}`,
    `Poslední sezení: ${datum(s.posledniSezeni)}`,
    `Hody kostkou: ${s.hodu}`,
    `Přirozené 20: ${s.prirozenych20}`,
    `Přirozené 1: ${s.prirozenych1}`,
    `Kola boje: ${s.kol}`,
    `Souboje: ${s.boju}`,
    `Použité scény: ${s.scen}`,
    `Ukázané handouty: ${s.handoutu}`,
  ];
  if (s.hraci.length) {
    r.push('', 'Hráči (hodů, nat 20, nat 1):');
    for (const h of s.hraci) r.push(`${h.kdo}: ${h.hodu}, ${h.nat20}, ${h.nat1}`);
  }
  return r.join('\n');
}

async function kopirovat(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch { // Clipboard API není dostupné, zkusí se starší způsob
    try {
      const t = document.createElement('textarea');
      t.value = text;
      t.style.position = 'fixed';
      t.style.opacity = '0';
      document.body.appendChild(t);
      t.select();
      const ok = document.execCommand('copy');
      t.remove();
      return ok;
    } catch (err) {
      console.warn('Kopírování do schránky selhalo', err);
      return false;
    }
  }
}

export default function Statistiky({ c, onZavrit }: { c: Ctx; onZavrit: () => void }) {
  const [s, setS] = useState<StatistikyT | null>(null);
  const [chyba, setChyba] = useState(false);
  const [zkopirovano, setZkopirovano] = useState(false);

  useEffect(() => {
    let zruseno = false;
    api
      .statistiky(c.id)
      .then((r) => !zruseno && setS(r))
      .catch((e) => {
        if (zruseno) return;
        setChyba(true);
        c.chyba('Nepodařilo se načíst statistiky', e);
      });
    return () => {
      zruseno = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const kopie = async () => {
    if (!s) return;
    if (await kopirovat(jakoText(c.stul.nazev, s))) {
      setZkopirovano(true);
      setTimeout(() => setZkopirovano(false), 2000);
    } else c.chyba('Nepodařilo se zkopírovat statistiky');
  };

  const dlazdice: { popisek: string; hodnota: string | number; akcent?: string }[] = s
    ? [
        { popisek: 'Sezení', hodnota: s.sezeni },
        { popisek: 'Hody kostkou', hodnota: s.hodu },
        { popisek: 'Přirozené 20', hodnota: s.prirozenych20, akcent: '#6fcf6a' },
        { popisek: 'Přirozené 1', hodnota: s.prirozenych1, akcent: '#f08a80' },
        { popisek: 'Kola boje', hodnota: s.kol },
        { popisek: 'Souboje', hodnota: s.boju },
        { popisek: 'Scény', hodnota: s.scen },
        { popisek: 'Handouty', hodnota: s.handoutu },
      ]
    : [];
  const nejvic = s ? Math.max(1, ...s.hraci.map((h) => h.hodu)) : 1;

  return (
    <Sheet nadpis="Statistiky kampaně" siroky plny onZavrit={onZavrit}>
      {!s && !chyba && <p className="ov-prazdno">Načítám…</p>}
      {chyba && <p className="ov-prazdno">Statistiky se nepodařilo načíst.</p>}
      {s && (
        <div className="st">
          <div className="st-data">
            <div>
              <small>První sezení</small>
              <b>{datum(s.prvniSezeni)}</b>
            </div>
            <div>
              <small>Poslední sezení</small>
              <b>{datum(s.posledniSezeni)}</b>
            </div>
          </div>
          <div className="st-dlazdice">
            {dlazdice.map((d) => (
              <div key={d.popisek} className="st-dlazdice-bunka">
                <b style={d.akcent ? { color: d.akcent } : undefined}>{d.hodnota}</b>
                <small>{d.popisek}</small>
              </div>
            ))}
          </div>

          <div className="ov-podnadpis">Hráči</div>
          {s.hraci.length === 0 ? (
            <p className="ov-prazdno">Zatím žádné veřejné hody.</p>
          ) : (
            <table className="st-tabulka">
              <thead>
                <tr>
                  <th>Kdo</th>
                  <th>Hodů</th>
                  <th>Nat 20</th>
                  <th>Nat 1</th>
                </tr>
              </thead>
              <tbody>
                {s.hraci.map((h) => (
                  <tr key={h.kdo}>
                    <td className="st-kdo">{h.kdo || '(neznámý)'}</td>
                    <td>
                      <div className="st-sloupec">
                        <span className="st-pruh" style={{ width: `${(h.hodu / nejvic) * 100}%` }} />
                        <b>{h.hodu}</b>
                      </div>
                    </td>
                    <td>
                      <div className="st-sloupec">
                        <span className="st-pruh dobry" style={{ width: `${h.hodu ? (h.nat20 / h.hodu) * 100 : 0}%` }} />
                        <b>{h.nat20}</b>
                      </div>
                    </td>
                    <td>
                      <div className="st-sloupec">
                        <span className="st-pruh zly" style={{ width: `${h.hodu ? (h.nat1 / h.hodu) * 100 : 0}%` }} />
                        <b>{h.nat1}</b>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <button type="button" className="ov-tl siroke" onClick={kopie}>
            {zkopirovano ? '✓ Zkopírováno' : 'Kopírovat jako text'}
          </button>
        </div>
      )}
    </Sheet>
  );
}
