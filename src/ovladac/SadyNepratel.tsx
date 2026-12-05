import { useState } from 'react';
import { api } from '../api';
import type { SadaNepratel } from '../types';
import { haptika, Stepper } from './Komponenty';
import type { Ctx } from './Komponenty';
import { pridatSerazene, vytvoritPolozky } from './nepratele';
import { Zbalitelna } from './Zbalitelna';

function souhrn(c: Ctx, s: SadaNepratel) {
  return s.polozky
    .map((p) => {
      const n = c.stul.nepratele.find((x) => x.id === p.nepritelId);
      return n ? `${p.pocet}× ${n.nazev}` : null;
    })
    .filter(Boolean)
    .join(', ');
}

function Formular({ c, sada, onZavrit }: { c: Ctx; sada?: SadaNepratel; onZavrit: () => void }) {
  const [nazev, setNazev] = useState(sada?.nazev ?? '');
  const [pocty, setPocty] = useState<Record<number, number>>(() => Object.fromEntries((sada?.polozky ?? []).map((p) => [p.nepritelId, p.pocet])));
  const [pracuje, setPracuje] = useState(false);
  const celkem = Object.values(pocty).reduce((a, b) => a + b, 0);

  const ulozit = async () => {
    if (!nazev.trim() || !celkem) return;
    setPracuje(true);
    try {
      await api.ulozitSadu(c.id, {
        id: sada?.id,
        nazev: nazev.trim(),
        polozky: c.stul.nepratele.filter((n) => (pocty[n.id] ?? 0) > 0).map((n) => ({ nepritelId: n.id, pocet: pocty[n.id] })),
      });
      c.info(sada ? 'Sada uložena' : 'Sada přidána');
      c.obnovit();
      onZavrit();
    } catch (e) {
      c.chyba('Nepodařilo se uložit sadu', e);
      setPracuje(false);
    }
  };

  return (
    <div className="sn-formular">
      <label className="ov-pole">
        <span>Název sady</span>
        <input type="text" value={nazev} maxLength={60} onChange={(e) => setNazev(e.target.value)} placeholder="např. Přepadení goblinů" autoFocus />
      </label>
      {c.stul.nepratele.length === 0 ? (
        <p className="ov-prazdno">Nejdřív přidej nepřátele v <a href={`/bestiar/${c.id}`}>Bestiáři</a>.</p>
      ) : (
        <div className="bj-nepratele">
          <ul>
            {c.stul.nepratele.map((n) => (
              <li key={n.id} className={pocty[n.id] ? 'vybrany' : ''}>
                {n.obrazek && <img src={n.obrazek} alt="" />}
                <span className="bj-np-jmeno">{n.nazev}</span>
                <Stepper hodnota={pocty[n.id] ?? 0} min={0} max={20} popisek={n.nazev} onZmena={(v) => setPocty((x) => ({ ...x, [n.id]: v }))} />
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="ov-dva" style={{ marginTop: 10 }}>
        <button type="button" className="ov-tl" onClick={onZavrit}>Zrušit</button>
        <button type="button" className="ov-tl zlate" disabled={pracuje || !nazev.trim() || !celkem} onClick={ulozit}>
          {pracuje ? 'Ukládám…' : `Uložit (${celkem})`}
        </button>
      </div>
    </div>
  );
}

export function SadyNepratelKarta({ c }: { c: Ctx }) {
  const sady = c.stul.sadyNepratel;
  const [forma, setForma] = useState<null | { sada?: SadaNepratel }>(null);
  const ini = c.stav.iniciativa;

  const doBoje = (s: SadaNepratel) => {
    haptika(25);
    const pocty: Record<number, number> = {};
    for (const p of s.polozky) pocty[p.nepritelId] = (pocty[p.nepritelId] ?? 0) + p.pocet;
    const nove = vytvoritPolozky(c.stul.nepratele, pocty, ini.polozky.map((p) => p.nazev));
    if (!nove.length) {
      c.chyba('Nepodařilo se přidat sadu: nepřátelé ze sady už v dobrodružství nejsou');
      return;
    }
    c.zmenit({ iniciativa: { ...pridatSerazene(ini, nove), zapnuta: true } });
    c.denik(`Do boje: ${s.nazev} (${nove.map((p) => p.nazev).join(', ')})`, 'boj');
    c.info(`Do boje přidáno: ${nove.length}`);
  };

  const smazat = async (s: SadaNepratel) => {
    if (!window.confirm(`Opravdu smazat sadu „${s.nazev}“?`)) return;
    c.upravit((st) => ({ ...st, sadyNepratel: st.sadyNepratel.filter((x) => x.id !== s.id) }));
    try {
      await api.smazatSadu(c.id, s.id);
      c.obnovit();
    } catch (e) {
      c.chyba('Nepodařilo se smazat sadu', e);
      c.obnovit();
    }
  };

  return (
    <Zbalitelna klic="sady" nadpis="Sady nepřátel" napoveda="Celá skupina nepřátel do boje jedním ťuknutím." extra={sady.length ? <span className="tx-stav">{sady.length}</span> : undefined}>
      {sady.length === 0 && !forma && <p className="ov-prazdno">Zatím žádné sady. Vytvoř ji z nepřátel dobrodružství, např. „3 goblini a šaman“.</p>}
      <ul className="sn-seznam">
        {sady.map((s) =>
          forma?.sada?.id === s.id ? (
            <li key={s.id} className="sn-karta"><Formular c={c} sada={s} onZavrit={() => setForma(null)} /></li>
          ) : (
            <li key={s.id} className="sn-karta">
              <div className="sn-text">
                <b>{s.nazev}</b>
                <small>{souhrn(c, s) || 'prázdná sada'}</small>
              </div>
              <div className="sn-akce">
                <button type="button" className="ov-tl zlate" onClick={() => doBoje(s)} disabled={!s.polozky.length}>
                  ⚔ Do boje
                </button>
                <button type="button" className="ov-tl maly" onClick={() => setForma({ sada: s })} aria-label={`Upravit sadu ${s.nazev}`}>✎</button>
                <button type="button" className="ov-tl maly nebezpecne" onClick={() => smazat(s)} aria-label={`Smazat sadu ${s.nazev}`}>🗑</button>
              </div>
            </li>
          ),
        )}
      </ul>
      {forma && !forma.sada ? (
        <div className="sn-karta"><Formular c={c} onZavrit={() => setForma(null)} /></div>
      ) : (
        !forma && (
          <button type="button" className="ov-tl siroke" onClick={() => setForma({})}>
            ＋ Nová sada
          </button>
        )
      )}
    </Zbalitelna>
  );
}
