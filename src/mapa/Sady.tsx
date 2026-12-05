import { useState } from 'react';
import type { Mapa, Nepritel, SadaNepratel, Token } from '../types';
import { crText, hodKostkou, velikostZetonu, videniVeTmeZeSmyslu } from '../bestiar';
import { Modal } from './Dialogy';
import { Ikona } from './Ikony';
import { CisloVstup } from './Ovladani';
import { noveId } from './soubory';
import { BARVY_KATEGORII, normalizovatToken } from './tokeny';

/** „3× Goblin, 1× Hobgoblin“ */
export function popisSady(s: SadaNepratel, nepratele: Nepritel[]) {
  return s.polozky
    .map((p) => {
      const n = nepratele.find((x) => x.id === p.nepritelId);
      return n ? `${p.pocet}× ${n.nazev}` : null;
    })
    .filter(Boolean)
    .join(', ');
}

export function pocetVSade(s: SadaNepratel) {
  return s.polozky.reduce((a, p) => a + Math.max(0, p.pocet), 0);
}

/**
 * Rozestaví nepřátele ze sady do úhledné formace kolem bodu (x, y): po políčkách mřížky, bez překryvu
 * s ostatními žetony, velcí uprostřed. Jména se automaticky čísluji („Goblin 1“, „Goblin 2“…), HP ze statbloku.
 */
export function rozestavitSadu(sada: SadaNepratel, nepratele: Nepritel[], mapa: Mapa, x: number, y: number, nahodneHp: boolean): Token[] {
  const m = mapa.mrizka;
  const v = m.velikost;
  const sloupcu = Math.max(1, Math.ceil((mapa.podklad.sirka - m.posunX) / v));
  const radku = Math.max(1, Math.ceil((mapa.podklad.vyska - m.posunY) / v));
  const obsazeno = new Set<string>();
  const oznacit = (i0: number, j0: number, n: number) => {
    for (let i = i0; i < i0 + n; i++) for (let j = j0; j < j0 + n; j++) obsazeno.add(`${i},${j}`);
  };
  for (const t of mapa.tokeny) {
    const n = Math.max(1, Math.round(t.velikost));
    oznacit(Math.round((t.x - m.posunX) / v - n / 2), Math.round((t.y - m.posunY) / v - n / 2), n);
  }
  const ci = Math.floor((x - m.posunX) / v);
  const cj = Math.floor((y - m.posunY) / v);
  const volno = (i0: number, j0: number, n: number) => {
    if (i0 < 0 || j0 < 0 || i0 + n > sloupcu || j0 + n > radku) return false;
    for (let i = i0; i < i0 + n; i++) for (let j = j0; j < j0 + n; j++) if (obsazeno.has(`${i},${j}`)) return false;
    return true;
  };

  // jednotlivé kusy, největší první (stojí nejblíž středu)
  const kusy: Nepritel[] = [];
  for (const p of sada.polozky) {
    const n = nepratele.find((q) => q.id === p.nepritelId);
    if (n) for (let k = 0; k < Math.max(0, Math.min(50, p.pocet)); k++) kusy.push(n);
  }
  // velcí a nejsilnější (vůdce) uprostřed, ostatní kolem
  kusy.sort((a, b) => velikostZetonu(b.staty.velikost) - velikostZetonu(a.staty.velikost) || (b.staty.cr ?? 0) - (a.staty.cr ?? 0));

  // číslování jmen
  const celkem = new Map<string, number>();
  for (const n of kusy) celkem.set(n.nazev, (celkem.get(n.nazev) ?? 0) + 1);
  const dalsiCislo = new Map<string, number>();
  for (const [nazev, pocet] of celkem) {
    const esc = nazev.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`^${esc}(?: (\\d+))?$`);
    let max = 0;
    let nalezeno = false;
    for (const t of mapa.tokeny) {
      const r = re.exec(t.nazev);
      if (r) {
        nalezeno = true;
        max = Math.max(max, r[1] ? Number(r[1]) : 1);
      }
    }
    dalsiCislo.set(nazev, nalezeno ? max + 1 : pocet > 1 ? 1 : 0);
  }

  const out: Token[] = [];
  for (const n of kusy) {
    const vel = velikostZetonu(n.staty.velikost);
    const bloku = Math.max(1, Math.round(vel));
    let misto: [number, number] | null = null;
    for (let r = 0; r <= 40 && !misto; r++) {
      const kandidati: [number, number, number][] = [];
      for (let di = -r; di <= r; di++) {
        for (let dj = -r; dj <= r; dj++) {
          if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
          const i0 = ci + di - Math.floor((bloku - 1) / 2);
          const j0 = cj + dj - Math.floor((bloku - 1) / 2);
          // řada vedle sebe působí úhledněji než čtverec – vodorovný směr má přednost
          kandidati.push([i0, j0, di * di + dj * dj * 1.35]);
        }
      }
      kandidati.sort((a, b) => a[2] - b[2]);
      for (const [i0, j0] of kandidati) {
        if (volno(i0, j0, bloku)) {
          misto = [i0, j0];
          break;
        }
      }
    }
    if (!misto) misto = [ci, cj];
    oznacit(misto[0], misto[1], bloku);
    const tx = m.posunX + (misto[0] + bloku / 2) * v;
    const ty = m.posunY + (misto[1] + bloku / 2) * v;
    const cislo = dalsiCislo.get(n.nazev) ?? 0;
    if (cislo) dalsiCislo.set(n.nazev, cislo + 1);
    const st = n.staty;
    let hp = st.hp;
    if (nahodneHp && st.hpVzorec) hp = Math.max(1, hodKostkou(st.hpVzorec).soucet);
    out.push(
      normalizovatToken({
        id: noveId(),
        nazev: cislo ? `${n.nazev} ${cislo}` : n.nazev,
        obrazek: n.obrazek,
        barva: BARVY_KATEGORII[n.kategorie],
        kategorie: n.kategorie,
        x: tx,
        y: ty,
        velikost: vel,
        skryty: false,
        mrtvy: false,
        hp,
        hpMax: hp,
        hpVerejne: false,
        stavy: [],
        nepritelId: n.id,
        ac: st.ac,
        videniVeTme: videniVeTmeZeSmyslu(st.smysly),
        svetlo: null,
      }),
    );
  }
  return out;
}

/* ------------------------------------------------------------------ dialog sady */

export function SadaDialog({
  sada,
  nepratele,
  onUlozit,
  onZavrit,
}: {
  sada: SadaNepratel | null;
  nepratele: Nepritel[];
  onUlozit: (s: Omit<SadaNepratel, 'id'> & { id?: number }) => Promise<void>;
  onZavrit: () => void;
}) {
  const [nazev, setNazev] = useState(sada?.nazev ?? '');
  const [radky, setRadky] = useState<{ nepritelId: number; pocet: number }[]>(() =>
    sada?.polozky.length ? sada.polozky.map((p) => ({ ...p })) : nepratele.length ? [{ nepritelId: nepratele[0].id, pocet: 3 }] : [],
  );
  const [ukladam, setUkladam] = useState(false);
  const platne = radky.filter((r) => r.pocet > 0 && nepratele.some((n) => n.id === r.nepritelId));
  const ulozit = async () => {
    if (!nazev.trim() || !platne.length) return;
    setUkladam(true);
    try {
      await onUlozit({ id: sada?.id, nazev: nazev.trim(), polozky: platne });
      onZavrit();
    } catch {
      /* chybu hlásí volající */
    } finally {
      setUkladam(false);
    }
  };
  return (
    <Modal
      titulek={sada ? 'Upravit sadu nepřátel' : 'Nová sada nepřátel'}
      onZavrit={onZavrit}
      sirka={520}
      paticka={
        <>
          <button type="button" className="me-tl" onClick={onZavrit}>
            Zrušit
          </button>
          <button type="button" className="me-tl zlate" disabled={!nazev.trim() || !platne.length || ukladam} onClick={() => void ulozit()}>
            {ukladam ? 'Ukládám…' : 'Uložit sadu'}
          </button>
        </>
      }
    >
      {!nepratele.length ? (
        <p className="me-prazdno">Dobrodružství zatím nemá žádné nepřátele. Přidej je v bestiáři a pak z nich poskládej sadu.</p>
      ) : (
        <div className="me-sada-formular">
          <label className="me-pole">
            <span>Název sady</span>
            <input
              className="me-vstup"
              value={nazev}
              maxLength={80}
              placeholder="např. Goblinní hlídka"
              autoFocus
              onChange={(e) => setNazev(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void ulozit()}
            />
          </label>
          <div className="me-sada-radky">
            {radky.map((r, i) => {
              const n = nepratele.find((x) => x.id === r.nepritelId);
              return (
                <div key={i} className="me-sada-radek">
                  <CisloVstup hodnota={r.pocet} min={1} max={50} sirka={58} onZmena={(v) => v && setRadky((x) => x.map((y, j) => (j === i ? { ...y, pocet: Math.round(v) } : y)))} />
                  <span className="me-sada-krat">×</span>
                  <select className="me-vstup" value={r.nepritelId} onChange={(e) => setRadky((x) => x.map((y, j) => (j === i ? { ...y, nepritelId: Number(e.target.value) } : y)))} aria-label="Nepřítel">
                    {nepratele.map((q) => (
                      <option key={q.id} value={q.id}>
                        {q.nazev} (CR {crText(q.staty.cr)}, HP {q.staty.hp})
                      </option>
                    ))}
                  </select>
                  {n && <small className="me-sada-staty">OČ {n.staty.ac}</small>}
                  <button type="button" className="me-ikona-tl" onClick={() => setRadky((x) => x.filter((_, j) => j !== i))} title="Odebrat řádek">
                    <Ikona jmeno="kos" velikost={14} />
                  </button>
                </div>
              );
            })}
          </div>
          <button type="button" className="me-tl male" onClick={() => setRadky((x) => [...x, { nepritelId: nepratele[0].id, pocet: 1 }])}>
            <Ikona jmeno="plus" velikost={14} /> Přidat nepřítele
          </button>
          <p className="me-napoveda">
            Celkem {platne.reduce((a, r) => a + r.pocet, 0)} žetonů. Sadu přetáhni z palety na mapu – nepřátelé se rozestaví kolem místa puštění a můžeš je rovnou přidat do iniciativy.
          </p>
        </div>
      )}
    </Modal>
  );
}
