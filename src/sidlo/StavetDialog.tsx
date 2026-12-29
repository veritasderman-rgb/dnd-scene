import { useState } from 'react';
import type { SidloCtx } from '../pages/Sidlo';
import { pocet } from '../kampan/spolecne';
import Dialog from './Dialog';
import { VELIKOSTI } from './katalog';
import type { PolozkaKatalogu, Velikost } from './katalog';
import { KATALOG, cenaStavby, dobaStavby, formatZl, polozka, prekazka } from './pravidla';

const SKUPINY: { nazev: string; patri: (k: PolozkaKatalogu) => boolean }[] = [
  { nazev: 'Zázemí', patri: (k) => k.druh === 'zakladni' },
  { nazev: 'Maják', patri: (k) => k.druh === 'domaci' },
  { nazev: 'Od 5. úrovně', patri: (k) => k.uroven === 5 },
  { nazev: 'Od 9. úrovně', patri: (k) => k.uroven === 9 },
  { nazev: 'Od 13. úrovně', patri: (k) => k.uroven === 13 },
  { nazev: 'Od 17. úrovně', patri: (k) => k.uroven === 17 },
];

/** Výběr místnosti z katalogu a zahájení stavby. */
export default function StavetDialog({ c, klic, onZavrit }: { c: SidloCtx; klic: string | null; onZavrit: () => void }) {
  const [vybrana, setVybrana] = useState<string | null>(klic);
  const k = vybrana ? polozka(vybrana) : undefined;
  if (k) return <Formular key={k.klic} c={c} k={k} onZpet={() => (klic ? onZavrit() : setVybrana(null))} onZavrit={onZavrit} />;
  return (
    <Dialog nadpis="Co postavit" siroky onZavrit={onZavrit}>
      {SKUPINY.map((g) => {
        const co = KATALOG.filter((x) => g.patri(x) && (x.vickrat || !c.sidlo.mistnosti.some((m) => m.klic === x.klic)));
        if (!co.length) return null;
        return (
          <div key={g.nazev} className="sd-skupina">
            <h4>{g.nazev}</h4>
            <div className="sd-katalog">
              {co.map((x) => {
                const zabrani = prekazka(c.sidlo, x);
                const cena = cenaStavby(x, undefined, c.sidlo.pravidla);
                return (
                  <button key={x.klic} type="button" className="sd-karta" disabled={Boolean(zabrani)} onClick={() => setVybrana(x.klic)}>
                    <span className="sd-ikona" aria-hidden>
                      {x.ikona}
                    </span>
                    <b>{x.nazev}</b>
                    <small>{x.popis}</small>
                    <em>{zabrani ?? (cena.cena || cena.dnu ? `${x.druh === 'zakladni' ? 'od ' : ''}${formatZl(cena.cena)} · ${pocet(cena.dnu, 'den', 'dny', 'dní')}` : 'zdarma a hned')}</em>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </Dialog>
  );
}

function Formular({ c, k, onZpet, onZavrit }: { c: SidloCtx; k: PolozkaKatalogu; onZpet: () => void; onZavrit: () => void }) {
  const s = c.sidlo;
  const [velikost, setVelikost] = useState<Velikost>('mala');
  const zaklad = cenaStavby(k, velikost, s.pravidla);
  const [nazev, setNazev] = useState(k.nazev);
  const [majitel, setMajitel] = useState('');
  const [ukol, setUkol] = useState(k.ukol ?? '');
  // prázdné = cena podle pravidel
  const [cena, setCena] = useState('');
  const [dnu, setDnu] = useState('');
  const vCena = cena === '' ? zaklad.cena : Math.max(0, Number(cena) || 0);
  const vDnu = dnu === '' ? zaklad.dnu : Math.max(0, Math.round(Number(dnu) || 0));
  const doba = dobaStavby({ dnu: vDnu, ukolHotov: false }, s.tempo);
  const chybi = vCena - s.pokladna;
  return (
    <Dialog nadpis={`${k.ikona} ${k.nazev}`} onZavrit={onZavrit}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (await c.zmenit({ co: 'stavet', klic: k.klic, nazev, velikost, majitel: majitel ? Number(majitel) : null, ukol, cena: vCena, dnu: vDnu })) onZavrit();
        }}
      >
        <p>{k.popis}</p>
        {(k.prikaz || k.podminka) && (
          <p className="km-pozn sd-pod">
            {k.prikaz && `Příkaz: ${k.prikaz}. `}
            {k.podminka && `Podmínka: ${k.podminka}.`}
          </p>
        )}
        {k.druh === 'zakladni' && (
          <div className="km-prepinac" role="group" aria-label="Velikost">
            {(Object.keys(VELIKOSTI) as Velikost[]).map((v) => (
              <button key={v} type="button" className={v === velikost ? 'aktivni' : ''} aria-pressed={v === velikost} onClick={() => setVelikost(v)}>
                {VELIKOSTI[v].nazev}
              </button>
            ))}
          </div>
        )}
        <label className="dm-pole">
          <span>Název</span>
          <input type="text" maxLength={80} value={nazev} onChange={(e) => setNazev(e.target.value)} />
        </label>
        <label className="dm-pole">
          <span>Komu patří</span>
          <select value={majitel} onChange={(e) => setMajitel(e.target.value)}>
            <option value="">Celé družině</option>
            {c.detail.druzina.map((d) => (
              <option key={d.id} value={d.id}>
                {d.postava || d.jmeno}
              </option>
            ))}
          </select>
        </label>
        <div className="sd-dva">
          <label className="dm-pole">
            <span>Cena (zl)</span>
            <input type="number" min={0} placeholder={String(zaklad.cena)} value={cena} onChange={(e) => setCena(e.target.value)} />
          </label>
          <label className="dm-pole">
            <span>Dní stavby</span>
            <input type="number" min={0} placeholder={String(zaklad.dnu)} value={dnu} onChange={(e) => setDnu(e.target.value)} />
          </label>
        </div>
        <label className="dm-pole">
          <span>Úkol, který stavbu zkrátí na polovinu</span>
          <textarea rows={2} maxLength={500} value={ukol} onChange={(e) => setUkol(e.target.value)} />
        </label>
        <p className={`sd-souhrn ${chybi > 0 ? 'chybi' : ''}`}>
          {chybi > 0 ? `V pokladně chybí ${formatZl(chybi)}.` : `Zaplatíte ${formatZl(vCena)}, hotovo bude ${doba ? `za ${pocet(doba, 'den', 'dny', 'dní')}` : 'hned'}.`}
        </p>
        <div className="dm-dialog-tl">
          <button type="button" className="dm-tl" onClick={onZpet}>
            Zpět
          </button>
          <button type="submit" className="dm-tl zlate" disabled={c.pracuje || chybi > 0}>
            Začít stavět
          </button>
        </div>
      </form>
    </Dialog>
  );
}
