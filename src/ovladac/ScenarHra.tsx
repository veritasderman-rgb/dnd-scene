import { useEffect, useState } from 'react';
import Tip from '../spolecne/Tip';
import type { Scenar } from '../types';
import { haptika, Prepinac, Sheet } from './Komponenty';
import type { Ctx } from './Komponenty';
import { chipyExtra, chipyStavu, celkoveMinuty, formatMinut, prehratCutscenu, sadaDoBoje, spustitKrok } from './ScenarPomocne';

const KLIC_VELIKOST = 'dnd-scene-scenar-pismo';
const KLIC_JEN_POZNAMKY = 'dnd-scene-scenar-jen-poznamky';

function nactiCislo(klic: string, vychozi: number) {
  try {
    const n = Number(localStorage.getItem(klic));
    return n >= 16 && n <= 34 ? n : vychozi;
  } catch { // localStorage může být nedostupný (soukromý režim), použije se výchozí hodnota
    return vychozi;
  }
}

/** Index aktuálního kroku tohoto scénáře, nebo -1 (zatím nespuštěn). */
export function aktualniKrok(c: Ctx, s: Scenar): number {
  const sc = c.stav.scenar;
  if (!sc || sc.id !== s.id) return -1;
  return Math.min(Math.max(sc.krok, 0), Math.max(0, s.kroky.length - 1));
}

function Prehled({ c, s, aktualni, onVyber, onZavrit }: { c: Ctx; s: Scenar; aktualni: number; onVyber: (i: number) => void; onZavrit: () => void }) {
  return (
    <Sheet nadpis="Přejít na krok" onZavrit={onZavrit} plny siroky>
      <ol className="sr-prehled">
        {s.kroky.map((k, i) => {
          const chipy = [...chipyStavu(k.stav, c.stul).map((x) => x.text), ...chipyExtra(k, c.stul)];
          return (
            <li key={k.id}>
              <button type="button" className={`sr-prehled-krok ${i === aktualni ? 'aktivni' : ''}`} onClick={() => onVyber(i)}>
                <span className="sr-cislo">{i + 1}</span>
                <span className="sr-prehled-text">
                  <b>{k.nazev || 'Bez názvu'}</b>
                  {chipy.length > 0 && <small>{chipy.join(' · ')}</small>}
                </span>
                {k.minuty ? <small className="sr-prehled-min">{k.minuty} min</small> : null}
              </button>
            </li>
          );
        })}
      </ol>
    </Sheet>
  );
}

export default function ScenarHra({ c, scenarId, onZavrit, onUpravit }: { c: Ctx; scenarId: number; onZavrit: () => void; onUpravit: () => void }) {
  const s = c.stul.scenare.find((x) => x.id === scenarId);
  const [velikost, setVelikost] = useState(() => nactiCislo(KLIC_VELIKOST, 22));
  const [jenPoznamky, setJenPoznamky] = useState(() => {
    try {
      return localStorage.getItem(KLIC_JEN_POZNAMKY) === '1';
    } catch { // localStorage může být nedostupný (soukromý režim), použije se výchozí hodnota
      return false;
    }
  });
  const [prehled, setPrehled] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(KLIC_VELIKOST, String(velikost));
      localStorage.setItem(KLIC_JEN_POZNAMKY, jenPoznamky ? '1' : '0');
    } catch {
      /* localStorage může být plný nebo zakázaný, volba se jen nezapamatuje */
    }
  }, [velikost, jenPoznamky]);

  const index = s ? aktualniKrok(c, s) : -1;

  /* po přechodu na jiný krok (i z jiného zařízení) vrátit poznámky na začátek */
  useEffect(() => {
    document.querySelector('.sr-hra-scroll')?.scrollTo({ top: 0 });
  }, [index]);

  if (!s) {
    return (
      <Sheet nadpis="Scénář" onZavrit={onZavrit}>
        <p className="ov-prazdno">Scénář už neexistuje.</p>
      </Sheet>
    );
  }
  if (s.kroky.length === 0) {
    return (
      <Sheet nadpis={s.nazev} onZavrit={onZavrit}>
        <p className="ov-prazdno">Scénář nemá žádné kroky.</p>
        <button type="button" className="ov-tl zlate siroke" onClick={onUpravit}>
          ✎ Upravit scénář
        </button>
      </Sheet>
    );
  }

  const zacal = index >= 0;
  const krok = zacal ? s.kroky[index] : null;
  const dalsi = s.kroky[(zacal ? index : -1) + 1];
  const posledni = zacal && index === s.kroky.length - 1;
  const jdi = (i: number) => {
    if (i < 0 || i >= s.kroky.length) return;
    spustitKrok(c, s, i, jenPoznamky);
  };
  const celkem = celkoveMinuty(s.kroky);
  const zbyva = celkoveMinuty(s.kroky.slice(Math.max(index, 0)));

  const npcVidi = !!krok && krok.npc != null && c.stav.npc.viditelny && c.stav.npc.id === krok.npc;
  const handoutVidi = !!krok && krok.handout != null && c.stav.handout.viditelny && c.stav.handout.id === krok.handout;
  const zahadaVidi = !!krok && krok.zahada != null && c.stav.zahada.viditelna && c.stav.zahada.id === krok.zahada;
  const npc = krok?.npc != null ? c.stul.npc.find((n) => n.id === krok.npc) : undefined;
  const handout = krok?.handout != null ? c.stul.handouty.find((h) => h.id === krok.handout) : undefined;
  const zahada = krok?.zahada != null ? c.stul.zahady.find((h) => h.id === krok.zahada) : undefined;
  const cutscena = krok?.cutscena != null ? c.stul.cutsceny.find((h) => h.id === krok.cutscena) : undefined;
  const sada = krok?.sadaNepratel != null ? c.stul.sadyNepratel.find((h) => h.id === krok.sadaNepratel) : undefined;
  const chipy = krok ? chipyStavu(krok.stav, c.stul) : [];

  return (
    <>
      <Sheet
        nadpis={s.nazev}
        onZavrit={onZavrit}
        plny
        siroky
        extra={
          <>
            <button type="button" className="ov-tl maly" aria-label="Menší písmo" disabled={velikost <= 16} onClick={() => setVelikost((v) => Math.max(16, v - 2))}>
              A−
            </button>
            <button type="button" className="ov-tl maly" aria-label="Větší písmo" disabled={velikost >= 34} onClick={() => setVelikost((v) => Math.min(34, v + 2))}>
              A+
            </button>
          </>
        }
      >
        <div className="sr-hra-kor">
        <div className="sr-hra-scroll">
        <div className="sr-hra-telo">
          {!zacal ? (
            <div className="sr-start">
              <p className="sr-start-text">Scénář ještě není spuštěný. První krok „{s.kroky[0].nazev || 'Bez názvu'}“ změní TV, jakmile ťukneš na Začít.</p>
              <button type="button" className="ov-tl zlate sr-velke" onClick={() => jdi(0)}>
                ▶ Začít od kroku 1
              </button>
              <button type="button" className="ov-tl siroke" onClick={() => setPrehled(true)}>
                Začít od jiného kroku…
              </button>
            </div>
          ) : (
            krok && (
              <>
                <div className="sr-hra-nadpis">
                  <span className="sr-cislo velke">{index + 1}</span>
                  <h2>{krok.nazev || 'Bez názvu'}</h2>
                </div>
                {chipy.length > 0 && !jenPoznamky && (
                  <div className="sr-chipy mala">
                    {chipy.map((ch) => (
                      <span key={ch.text} className="sr-chip">{ch.text}</span>
                    ))}
                  </div>
                )}
                {krok.poznamka.trim() ? (
                  <div className="sr-hra-poznamka" style={{ fontSize: velikost }}>
                    {krok.poznamka}
                  </div>
                ) : (
                  <p className="ov-prazdno">K tomuto kroku není žádný tahák.</p>
                )}

                {(npc || handout || zahada || cutscena || sada || !jenPoznamky) && (
                  <div className="sr-extra">
                    {npc && (
                      <button type="button" className={`ov-tl ${npcVidi ? 'aktivni' : ''}`} onClick={() => { haptika(15); c.zmenit({ npc: { id: npc.id, viditelny: !npcVidi } }); }}>
                        🎭 {npcVidi ? 'Skrýt' : 'Ukázat'}: {npc.jmeno}
                      </button>
                    )}
                    {handout && (
                      <button type="button" className={`ov-tl ${handoutVidi ? 'aktivni' : ''}`} onClick={() => { haptika(15); c.zmenit({ handout: { id: handout.id, viditelny: !handoutVidi } }); }}>
                        📜 {handoutVidi ? 'Skrýt' : 'Ukázat'}: {handout.nazev}
                      </button>
                    )}
                    {zahada && (
                      <button type="button" className={`ov-tl ${zahadaVidi ? 'aktivni' : ''}`} onClick={() => { haptika(15); c.zmenit({ zahada: { id: zahada.id, viditelna: !zahadaVidi } }); }}>
                        🧩 {zahadaVidi ? 'Skrýt' : 'Hádanka na TV'}: {zahada.nazev}
                      </button>
                    )}
                    {cutscena && (
                      <button type="button" className="ov-tl" onClick={() => void prehratCutscenu(c, cutscena.id)}>
                        🎬 Přehrát cut-scénu: {cutscena.nazev}
                      </button>
                    )}
                    {sada && (
                      <button type="button" className="ov-tl zlate" onClick={() => sadaDoBoje(c, sada.id)}>
                        ⚔ Do boje: {sada.nazev}
                      </button>
                    )}
                    {!jenPoznamky && (
                      <button type="button" className="ov-tl" onClick={() => jdi(index)}>
                        ↻ Znovu nastavit TV
                      </button>
                    )}
                  </div>
                )}
              </>
            )
          )}

          <div className="sr-hra-moznosti">
            <Prepinac
              zapnuto={jenPoznamky}
              onZmena={setJenPoznamky}
              popisek="Jen poznámky (TV se nemění)"
              tip="Při zapnutí se tlačítky Předchozí a Další pohybuješ jen po taháku, televize zůstane, jak je. Hodí se, když si TV chceš ovládat sám."
            />
            <div className="sr-hra-odkazy">
              <button type="button" className="ov-tl maly" onClick={onUpravit}>
                ✎ Upravit scénář
              </button>
              <Tip nadpis="Herní režim" strana="nahore">
                Ťukáš na „Další“ a televize se změní podle kroku: obraz, hudba, ambience, tma i text. Dole vidíš tahák k aktuálnímu kroku, nahoře tlačítka pro postavu, handout, hádanku, cut-scénu a boj. Číslem kroku otevřeš seznam pro skok kamkoli.
              </Tip>
            </div>
            {celkem > 0 && zacal && <p className="sr-malo">Do konce zbývá asi {formatMinut(zbyva)} z {formatMinut(celkem)}.</p>}
          </div>
        </div>

        </div>
        {zacal && <div className="sr-spodek">
        {zacal && (
          <div className="sr-dalsi-nahled">
            {dalsi ? (
              <>
                <small>Další:</small> <b>{dalsi.nazev || 'Bez názvu'}</b>
              </>
            ) : (
              <small>Poslední krok scénáře.</small>
            )}
          </div>
        )}
        <div className="sr-lista">
          <button type="button" className="ov-tl sr-lista-zpet" disabled={!zacal || index === 0} onClick={() => jdi(index - 1)} aria-label="Předchozí krok">
            ◀<span> Předchozí</span>
          </button>
          <button type="button" className="sr-lista-pozice" onClick={() => setPrehled(true)} aria-label="Seznam kroků">
            {zacal ? `Krok ${index + 1} / ${s.kroky.length}` : `${s.kroky.length} kroků`}
          </button>
          <button
            type="button"
            className="ov-tl zlate sr-lista-dal"
            onClick={() => {
              if (posledni) onZavrit();
              else jdi(index + 1);
            }}
          >
            {posledni ? 'Hotovo ✓' : 'Další ▶'}
          </button>
        </div>
        </div>}
        </div>
      </Sheet>
      {prehled && (
        <Prehled
          c={c}
          s={s}
          aktualni={index}
          onVyber={(i) => {
            setPrehled(false);
            jdi(i);
          }}
          onZavrit={() => setPrehled(false)}
        />
      )}
    </>
  );
}
