import { useState } from 'react';
import { api } from '../api';
import type { Scenar } from '../types';
import { haptika, Sekce, Sheet } from './Komponenty';
import type { Ctx } from './Komponenty';
import ScenarEditor from './ScenarEditor';
import ScenarHra, { aktualniKrok } from './ScenarHra';
import { celkoveMinuty, formatMinut, noveId, serazene, spustitKrok } from './ScenarPomocne';

function pocetKroku(n: number) {
  return `${n} ${n === 1 ? 'krok' : n >= 2 && n <= 4 ? 'kroky' : 'kroků'}`;
}

export default function TabScenar({ c }: { c: Ctx }) {
  const seznam = serazene(c.stul.scenare);
  const [editor, setEditor] = useState<number | null>(null);
  const [hra, setHra] = useState<number | null>(null);
  const [menu, setMenu] = useState<Scenar | null>(null);
  const [pracuje, setPracuje] = useState(false);
  const aktivniId = c.stav.scenar?.id ?? null;

  const vytvorit = async () => {
    const nazev = window.prompt('Název sezení', `Sezení ${seznam.length + 1}`)?.trim();
    if (!nazev) return;
    setPracuje(true);
    try {
      const { id } = await api.ulozitScenar(c.id, { nazev, kroky: [] });
      c.upravit((s) => ({ ...s, scenare: [...s.scenare, { id, nazev, kroky: [], poradi: s.scenare.length }] }));
      c.obnovit();
      setEditor(id);
    } catch (e) {
      c.chyba('Nepodařilo se vytvořit scénář', e);
    } finally {
      setPracuje(false);
    }
  };

  const prejmenovat = async (s: Scenar) => {
    setMenu(null);
    const novy = window.prompt('Nový název sezení', s.nazev)?.trim();
    if (!novy || novy === s.nazev) return;
    c.upravit((st) => ({ ...st, scenare: st.scenare.map((x) => (x.id === s.id ? { ...x, nazev: novy } : x)) }));
    try {
      await api.ulozitScenar(c.id, { id: s.id, nazev: novy, kroky: s.kroky });
      c.obnovit();
    } catch (e) {
      c.chyba('Nepodařilo se přejmenovat scénář', e);
      c.obnovit();
    }
  };

  const duplikovat = async (s: Scenar) => {
    setMenu(null);
    try {
      const kroky = s.kroky.map((k) => ({ ...JSON.parse(JSON.stringify(k)), id: noveId() }));
      await api.ulozitScenar(c.id, { nazev: `${s.nazev} (kopie)`, kroky });
      c.obnovit();
      c.info('Scénář zduplikován');
    } catch (e) {
      c.chyba('Nepodařilo se zduplikovat scénář', e);
    }
  };

  const smazat = async (s: Scenar) => {
    setMenu(null);
    if (!window.confirm(`Opravdu smazat scénář „${s.nazev}“ (${pocetKroku(s.kroky.length)})? Nejde to vrátit.`)) return;
    c.upravit((st) => ({ ...st, scenare: st.scenare.filter((x) => x.id !== s.id) }));
    if (aktivniId === s.id) c.zmenit({ scenar: { id: null, krok: 0 } });
    try {
      await api.smazatScenar(c.id, s.id);
      c.obnovit();
    } catch (e) {
      c.chyba('Nepodařilo se smazat scénář', e);
      c.obnovit();
    }
  };

  return (
    <>
      <Sekce
        klic="scenar"
        nadpis="Scénář sezení"
        tip="Připrav si celý večer jako řadu kroků. Každý krok umí změnit TV (obraz, hudbu, ambienci, tmu, text) a nese tvůj soukromý tahák. Při hře jen ťukáš na „Další“ a televize se mění, tahák vidíš velký na telefonu."
        extra={seznam.length ? <span className="tx-stav">{seznam.length}</span> : undefined}
      >
        {seznam.length === 0 ? (
          <p className="ov-prazdno">Zatím žádný scénář – vytvoř první sezení. Rozděl večer na kroky (příjezd, hostinec, přepadení…), ke každému přidej obraz, hudbu a poznámky, co říct a jaké hody čekat.</p>
        ) : (
          <ul className="sr-seznam">
            {seznam.map((s) => {
              const aktivni = aktivniId === s.id;
              const idx = aktivni ? aktualniKrok(c, s) : -1;
              const min = celkoveMinuty(s.kroky);
              const krok = idx >= 0 ? s.kroky[idx] : null;
              return (
                <li key={s.id} className={`sr-karta ${aktivni ? 'aktivni' : ''}`}>
                  <div className="sr-karta-hlava">
                    <div className="sr-karta-text">
                      <b>{s.nazev}</b>
                      <small>
                        {pocetKroku(s.kroky.length)}
                        {min ? ` · asi ${formatMinut(min)}` : ''}
                        {aktivni && idx >= 0 ? ` · právě na kroku ${idx + 1}` : ''}
                      </small>
                    </div>
                    <button type="button" className="ov-tl maly" aria-label={`Možnosti: ${s.nazev}`} onClick={() => setMenu(s)}>
                      ⋯
                    </button>
                  </div>
                  {aktivni && krok && (
                    <div className="sr-mini">
                      <button type="button" className="ov-tl maly" aria-label="Předchozí krok" disabled={idx <= 0} onClick={() => spustitKrok(c, s, idx - 1, false)}>
                        ◀
                      </button>
                      <span className="sr-mini-nazev">
                        <small>
                          Krok {idx + 1} / {s.kroky.length}
                        </small>
                        <b>{krok.nazev || 'Bez názvu'}</b>
                      </span>
                      <button type="button" className="ov-tl maly zlate" aria-label="Další krok" disabled={idx >= s.kroky.length - 1} onClick={() => spustitKrok(c, s, idx + 1, false)}>
                        ▶
                      </button>
                    </div>
                  )}
                  <div className="ov-dva">
                    <button type="button" className="ov-tl zlate" disabled={!s.kroky.length} onClick={() => { haptika(15); setHra(s.id); }}>
                      ▶ {aktivni && idx >= 0 ? `Pokračovat od kroku ${idx + 1}` : 'Hrát'}
                    </button>
                    <button type="button" className="ov-tl" onClick={() => setEditor(s.id)}>
                      ✎ Upravit
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        <button type="button" className="ov-tl siroke" disabled={pracuje} onClick={() => void vytvorit()}>
          ＋ Nový scénář
        </button>
      </Sekce>

      {menu && (
        <Sheet nadpis={menu.nazev} onZavrit={() => setMenu(null)}>
          <div className="ov-menu-seznam">
            <button type="button" className="ov-tl zlate" disabled={!menu.kroky.length} onClick={() => { const s = menu; setMenu(null); setHra(s.id); }}>
              ▶ Hrát
            </button>
            <button type="button" className="ov-tl" onClick={() => { const s = menu; setMenu(null); setEditor(s.id); }}>
              ✎ Upravit kroky
            </button>
            <button type="button" className="ov-tl" onClick={() => void prejmenovat(menu)}>
              Přejmenovat
            </button>
            <button type="button" className="ov-tl" onClick={() => void duplikovat(menu)}>
              ⧉ Duplikovat
            </button>
            {aktivniId === menu.id && (
              <button type="button" className="ov-tl" onClick={() => { c.zmenit({ scenar: { id: null, krok: 0 } }); setMenu(null); }}>
                Zrušit „právě hraju“
              </button>
            )}
            <button type="button" className="ov-tl nebezpecne" onClick={() => void smazat(menu)}>
              🗑 Smazat
            </button>
          </div>
        </Sheet>
      )}

      {editor !== null && (
        <ScenarEditor
          c={c}
          scenarId={editor}
          onZavrit={() => setEditor(null)}
          onHrat={() => {
            const id = editor;
            setEditor(null);
            setHra(id);
          }}
        />
      )}
      {hra !== null && (
        <ScenarHra
          c={c}
          scenarId={hra}
          onZavrit={() => setHra(null)}
          onUpravit={() => {
            const id = hra;
            setHra(null);
            setEditor(id);
          }}
        />
      )}
    </>
  );
}
