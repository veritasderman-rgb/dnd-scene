import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { novyOdpocet } from '../odpocty';
import { kolaText } from '../ovladac/vyprsele';
import type { Stav, Stul } from '../types';

/**
 * Obraz na TV z horní lišty na každé stránce PJ: co se teď ukazuje, přepnutí scéna / mapa,
 * rychlý výběr scény, mapy, handoutu, NPC a hádanky a odpočty kol.
 * Zápisy do stavu jsou stejné jako v ovladači (api.zmenitStav). Data stolu se načtou až při otevření menu.
 */
export default function MenuTv({ id }: { id: string }) {
  const [otevreno, setOtevreno] = useState(false);
  const [stul, setStul] = useState<Stul | null>(null);
  const [chyba, setChyba] = useState('');
  const [nazevOdpoctu, setNazevOdpoctu] = useState('');
  const [kolaOdpoctu, setKolaOdpoctu] = useState(3);
  const obal = useRef<HTMLDivElement>(null);

  const nacist = useCallback(() => {
    api
      .stul(id)
      .then((s) => {
        setStul(s);
        setChyba('');
      })
      .catch((err) => { console.warn('Stav TV se nepodařilo načíst', err); return setChyba('Nepodařilo se načíst stav TV'); });
  }, [id]);

  useEffect(() => {
    if (!otevreno) return;
    nacist();
    // dokud je panel otevřený, drž stav čerstvý (jiné zařízení mezitím posouvá kola, mění scénu…)
    const obnova = window.setInterval(nacist, 3000);
    const venku = (e: MouseEvent) => {
      if (obal.current && !obal.current.contains(e.target as Node)) setOtevreno(false);
    };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOtevreno(false);
    document.addEventListener('mousedown', venku);
    window.addEventListener('keydown', esc);
    return () => {
      window.clearInterval(obnova);
      document.removeEventListener('mousedown', venku);
      window.removeEventListener('keydown', esc);
    };
  }, [otevreno, nacist]);

  /** Změní část stavu hned v panelu a pošle ji na server; při chybě stav znovu načte. */
  const zmenit = async (z: Partial<Stav>) => {
    if (!stul) return;
    setStul({ ...stul, stav: { ...stul.stav, ...z } });
    try {
      await api.zmenitStav(id, z);
    } catch (err) {
      console.warn('Změna obrazu na TV selhala', err);
      setChyba('Nepodařilo se změnit obraz na TV');
      nacist();
    }
  };

  const stav = stul?.stav;
  const sceny = stul ? [...stul.sceny].sort((a, b) => a.poradi - b.poradi) : [];
  const handouty = stul ? [...stul.handouty].sort((a, b) => a.poradi - b.poradi) : [];
  const npc = stul ? [...stul.npc].sort((a, b) => a.poradi - b.poradi || a.id - b.id) : [];
  const zahady = stul ? [...stul.zahady].sort((a, b) => a.poradi - b.poradi) : [];
  const mapy = stul?.mapy ?? [];

  const scena = stav ? sceny.find((s) => s.id === stav.scena) : undefined;
  const mapa = stav ? mapy.find((m) => m.id === stav.mapa) : undefined;
  const naMape = stav?.rezim === 'mapa';
  const mozneMapa = mapy.length > 0 && (stav?.mapa != null || naMape);
  const mozneScena = sceny.length > 0 && stav?.scena != null;
  const prepinac = stav ? (naMape ? mozneScena : mozneMapa) : false;

  const handoutNaTv = stav?.handout.viditelny ? (stav.handout.id != null ? handouty.find((h) => h.id === stav.handout.id) : null) : null;
  const volnyObrazek = stav?.handout.viditelny && stav.handout.id == null ? stav.handout.obrazek : null;
  const npcNaTv = stav?.npc.viditelny ? npc.find((n) => n.id === stav.npc.id) : undefined;
  const zahadaNaTv = stav?.zahada.viditelna ? zahady.find((z) => z.id === stav.zahada.id) : undefined;
  const textNaTv = stav?.text.viditelny && (stav.text.titulek.trim() || stav.text.podtitulek.trim()) ? stav.text : null;

  const naTv: { klic: string; popisek: string; skryt: () => void }[] = [];
  if (stav) {
    if (handoutNaTv) naTv.push({ klic: 'handout', popisek: `Handout: ${handoutNaTv.nazev}`, skryt: () => void zmenit({ handout: { id: stav.handout.id, viditelny: false } }) });
    if (volnyObrazek) naTv.push({ klic: 'obrazek', popisek: `Obrázek: ${volnyObrazek.nazev}`, skryt: () => void zmenit({ handout: { id: stav.handout.id, viditelny: false } }) });
    if (npcNaTv) naTv.push({ klic: 'npc', popisek: `NPC: ${npcNaTv.jmeno}`, skryt: () => void zmenit({ npc: { id: stav.npc.id, viditelny: false } }) });
    if (zahadaNaTv) naTv.push({ klic: 'zahada', popisek: `${zahadaNaTv.typ === 'past' ? 'Past' : 'Hádanka'}: ${zahadaNaTv.nazev}`, skryt: () => void zmenit({ zahada: { id: stav.zahada.id, viditelna: false } }) });
    if (textNaTv) naTv.push({ klic: 'text', popisek: `Text: ${textNaTv.titulek.trim() || textNaTv.podtitulek.trim()}`, skryt: () => void zmenit({ text: { ...stav.text, viditelny: false } }) });
    if (stav.nastenka.viditelna) naTv.push({ klic: 'nastenka', popisek: 'Nástěnka stop', skryt: () => void zmenit({ nastenka: { viditelna: false } }) });
  }

  const odpocty = stav?.odpocty ?? [];
  /** Odpočty se zapisují jako celé pole, proto se těsně před zápisem načte čerstvý stav (kola mezitím mohla ubýt). */
  const zmenitOdpocty = async (uprava: (o: Stav['odpocty']) => Stav['odpocty']) => {
    try {
      const cerstvy = await api.stul(id);
      const nove = uprava(cerstvy.stav.odpocty ?? []);
      setStul({ ...cerstvy, stav: { ...cerstvy.stav, odpocty: nove } });
      await api.zmenitStav(id, { odpocty: nove });
    } catch (err) {
      console.warn('Změna odpočtů selhala', err);
      setChyba('Nepodařilo se změnit odpočty');
      nacist();
    }
  };
  const pridatOdpocet = () => {
    const n = nazevOdpoctu.trim();
    if (!n || !stav) return;
    void zmenitOdpocty((o) => [...o, novyOdpocet(n, kolaOdpoctu)]);
    setNazevOdpoctu('');
    setKolaOdpoctu(3);
  };

  return (
    <div ref={obal} className="hl-zvuk hl-tv">
      <button
        type="button"
        className={`hl-zvuk-tl ${naTv.length ? 'hraje' : ''}`}
        aria-haspopup="menu"
        aria-expanded={otevreno}
        title="Co je na TV: scéna, mapa, handouty, NPC, hádanky, odpočty"
        onClick={() => setOtevreno((o) => !o)}
      >
        📺<span className="hl-text"> TV</span>
      </button>
      {otevreno && (
        <div className="hl-zvuk-menu hl-tv-menu" role="menu">
          {!stul || !stav ? (
            <p className="hl-zvuk-info">{chyba || 'Načítám…'}</p>
          ) : (
            <>
              <div className="hl-zvuk-nadpis">Na TV teď</div>
              <p className="hl-zvuk-info" title={naMape ? mapa?.nazev : scena?.nazev}>
                {naMape ? `🗺 Mapa: ${mapa?.nazev ?? 'žádná'}` : `🖼 Scéna: ${scena?.nazev ?? 'žádná'}`}
              </p>
              {prepinac && (
                <div className="hl-zvuk-rada">
                  <button type="button" className={naMape ? '' : 'aktivni'} disabled={!naMape && !mozneScena} onClick={() => void zmenit({ rezim: 'scena' })}>
                    Scéna
                  </button>
                  <button type="button" className={naMape ? 'aktivni' : ''} disabled={naMape || !mozneMapa} onClick={() => void zmenit({ rezim: 'mapa' })}>
                    Mapa
                  </button>
                </div>
              )}
              {naTv.length > 0 && (
                <ul className="hl-tv-naTv">
                  {naTv.map((n) => (
                    <li key={n.klic}>
                      <span title={n.popisek}>{n.popisek}</span>
                      <button type="button" onClick={n.skryt}>
                        Skrýt
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              <Sekce nadpis="Scény" pocet={sceny.length}>
                {sceny.map((s) => (
                  <button key={s.id} type="button" className={!naMape && stav.scena === s.id ? 'aktivni' : ''} title={s.nazev} onClick={() => void zmenit({ scena: s.id, rezim: 'scena' })}>
                    {s.nazev || `Scéna ${s.id}`}
                  </button>
                ))}
              </Sekce>
              <Sekce nadpis="Mapy" pocet={mapy.length}>
                {mapy.map((m) => (
                  <button key={m.id} type="button" className={naMape && stav.mapa === m.id ? 'aktivni' : ''} title={m.nazev} onClick={() => void zmenit({ rezim: 'mapa', mapa: m.id })}>
                    {m.nazev || `Mapa ${m.id}`}
                  </button>
                ))}
              </Sekce>
              <Sekce nadpis="Handouty" pocet={handouty.length}>
                {handouty.map((h) => {
                  const ukazano = stav.handout.id === h.id && stav.handout.viditelny;
                  return (
                    <button key={h.id} type="button" className={ukazano ? 'aktivni' : ''} title={h.nazev} onClick={() => void zmenit({ handout: { id: h.id, viditelny: !ukazano } })}>
                      {ukazano ? '👁 ' : ''}
                      {h.nazev}
                    </button>
                  );
                })}
              </Sekce>
              <Sekce nadpis="NPC" pocet={npc.length}>
                {npc.map((n) => {
                  const ukazano = stav.npc.id === n.id && stav.npc.viditelny;
                  return (
                    <button key={n.id} type="button" className={ukazano ? 'aktivni' : ''} title={n.jmeno} onClick={() => void zmenit({ npc: { id: n.id, viditelny: !ukazano } })}>
                      {ukazano ? '👁 ' : ''}
                      {n.jmeno}
                    </button>
                  );
                })}
              </Sekce>
              <Sekce nadpis="Hádanky a pasti" pocet={zahady.length}>
                {zahady.map((z) => {
                  const ukazano = stav.zahada.id === z.id && stav.zahada.viditelna;
                  return (
                    <button key={z.id} type="button" className={ukazano ? 'aktivni' : ''} title={z.nazev} onClick={() => void zmenit({ zahada: { id: z.id, viditelna: !ukazano } })}>
                      {ukazano ? '👁 ' : ''}
                      {z.typ === 'past' ? '⚠ ' : '❓ '}
                      {z.nazev}
                    </button>
                  );
                })}
              </Sekce>

              <div className="hl-zvuk-nadpis">Odpočty kol</div>
              {odpocty.length === 0 ? (
                <p className="hl-tv-prazdno">Žádný běžící odpočet</p>
              ) : (
                <ul className="hl-tv-naTv">
                  {odpocty.map((o) => (
                    <li key={o.id}>
                      <span title={o.nazev}>
                        {o.nazev} · {kolaText(o.zbyva)}
                      </span>
                      <button type="button" aria-label={`Smazat odpočet ${o.nazev}`} onClick={() => void zmenitOdpocty((x) => x.filter((y) => y.id !== o.id))}>
                        ✕
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <form
                className="hl-tv-odpocet"
                onSubmit={(e) => {
                  e.preventDefault();
                  pridatOdpocet();
                }}
              >
                <input type="text" value={nazevOdpoctu} maxLength={60} placeholder="Nový odpočet" aria-label="Název odpočtu" onChange={(e) => setNazevOdpoctu(e.target.value)} />
                <input type="number" min={1} max={100} value={kolaOdpoctu} aria-label="Počet kol" onChange={(e) => setKolaOdpoctu(Math.min(100, Math.max(1, Math.round(Number(e.target.value)) || 1)))} />
                <button type="submit" disabled={!nazevOdpoctu.trim()}>
                  Přidat
                </button>
              </form>
              {chyba && <p className="hl-zvuk-chyba">{chyba}</p>}
            </>
          )}
        </div>
      )}
    </div>
  );
}

/** Sbalitelná sekce seznamu; prázdný seznam se nezobrazí. Dlouhý seznam scrolluje uvnitř. */
function Sekce({ nadpis, pocet, children }: { nadpis: string; pocet: number; children: React.ReactNode }) {
  if (pocet === 0) return null;
  return (
    <details className="hl-tv-sekce">
      <summary>
        {nadpis} <span>({pocet})</span>
      </summary>
      <div className="hl-tv-seznam">{children}</div>
    </details>
  );
}
