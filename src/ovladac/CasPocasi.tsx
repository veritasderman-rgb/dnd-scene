import { jePrestupny, MESICE_HARPTOS, popisData, SVATKY_HARPTOS } from '../harptos';
import type { HerniCas, Pocasi } from '../types';
import { haptika, Posuvnik, Prepinac, Sekce } from './Komponenty';
import type { Ctx } from './Komponenty';

const SHIELDMEET = 'Shieldmeet (Setkání štítů)';

const POCASI: { klic: Pocasi; popisek: string; ikona: string }[] = [
  { klic: 'jasno', popisek: 'Jasno', ikona: '☀️' },
  { klic: 'oblacno', popisek: 'Oblačno', ikona: '⛅' },
  { klic: 'zatazeno', popisek: 'Zataženo', ikona: '☁️' },
  { klic: 'dest', popisek: 'Déšť', ikona: '🌧️' },
  { klic: 'bourka', popisek: 'Bouřka', ikona: '⛈️' },
  { klic: 'snih', popisek: 'Sníh', ikona: '🌨️' },
  { klic: 'vanice', popisek: 'Vánice', ikona: '❄️' },
  { klic: 'mlha', popisek: 'Mlha', ikona: '🌫️' },
];

/** Měsíc, za kterým svátek následuje. */
function mesicSvatku(svatek: string): number {
  if (svatek === SHIELDMEET) return 6;
  const e = Object.entries(SVATKY_HARPTOS).find(([, n]) => n === svatek || n.split(' ')[0] === svatek.split(' ')[0]);
  return e ? Number(e[0]) : 0;
}

/** Posune datum o jeden den dopředu. */
function denDopredu(t: HerniCas): HerniCas {
  if (t.svatek) {
    if (t.svatek.startsWith('Midsummer') && jePrestupny(t.rok)) return { ...t, svatek: SHIELDMEET, mesic: 6 };
    const m = mesicSvatku(t.svatek) + 1;
    return m > 11 ? { ...t, svatek: null, mesic: 0, den: 1, rok: t.rok + 1 } : { ...t, svatek: null, mesic: m, den: 1 };
  }
  if (t.den < 30) return { ...t, den: t.den + 1 };
  if (SVATKY_HARPTOS[t.mesic]) return { ...t, svatek: SVATKY_HARPTOS[t.mesic] };
  if (t.mesic >= 11) return { ...t, mesic: 0, den: 1, rok: t.rok + 1 };
  return { ...t, mesic: t.mesic + 1, den: 1 };
}

export function posunoutCas(t: HerniCas, hodin: number): HerniCas {
  let r = { ...t, hodina: t.hodina + hodin };
  while (r.hodina >= 24) {
    r = denDopredu({ ...r, hodina: r.hodina - 24 });
  }
  return r;
}

export function formatHodiny(h: number) {
  const cele = Math.floor(h);
  const min = Math.round((h - cele) * 60);
  return `${String(cele).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

export default function CasPocasi({ c }: { c: Ctx }) {
  const t = c.stav.cas;
  const prestupny = jePrestupny(t.rok);
  const festivaly = [...Object.values(SVATKY_HARPTOS), ...(prestupny ? [SHIELDMEET] : [])];

  const zapis = (n: HerniCas) => {
    c.zmenit({ cas: n });
    if (n.rok !== t.rok || n.mesic !== t.mesic || n.den !== t.den || n.svatek !== t.svatek) {
      c.denik(`Nový den: ${popisData(n.rok, n.mesic, n.den, n.svatek)}`, 'cas');
    }
  };

  const vychozi = t.svatek && !festivaly.includes(t.svatek) ? [...festivaly, t.svatek] : festivaly;

  return (
    <Sekce klic="cas" tip="Herní datum podle kalendáře Harptos, hodina a počasí. Pomůže ti sledovat, kolik času družina strávila." nadpis="Čas a počasí" extra={<span className="tx-stav">{formatHodiny(t.hodina)}</span>}>
      <div className="cp-souhrn" aria-live="polite">
        <b>{popisData(t.rok, t.mesic, t.den, t.svatek)}</b>
        <span>
          {formatHodiny(t.hodina)} · {POCASI.find((p) => p.klic === t.pocasi)?.popisek ?? t.pocasi}
        </span>
      </div>

      <div className="cp-datum">
        <label className="ov-pole">
          <span>Rok (DR)</span>
          <input
            type="number"
            inputMode="numeric"
            value={t.rok}
            onChange={(e) => {
              const v = Math.round(Number(e.target.value));
              if (Number.isFinite(v) && v > 0 && v < 100000) zapis({ ...t, rok: v, svatek: t.svatek === SHIELDMEET && !jePrestupny(v) ? null : t.svatek });
            }}
          />
        </label>
        <label className="ov-pole">
          <span>Měsíc</span>
          <select value={t.mesic} onChange={(e) => zapis({ ...t, mesic: Number(e.target.value), svatek: null })}>
            {MESICE_HARPTOS.map((m, i) => (
              <option key={m.nazev} value={i}>
                {m.nazev} – {m.prezdivka}
              </option>
            ))}
          </select>
        </label>
        <label className="ov-pole">
          <span>Den</span>
          <select value={t.svatek ? '' : t.den} disabled={!!t.svatek} onChange={(e) => zapis({ ...t, den: Number(e.target.value), svatek: null })}>
            {t.svatek && <option value="">–</option>}
            {Array.from({ length: 30 }, (_, i) => i + 1).map((d) => (
              <option key={d} value={d}>
                {d}.
              </option>
            ))}
          </select>
        </label>
        <label className="ov-pole">
          <span>Nebo svátek</span>
          <select
            value={t.svatek ?? ''}
            onChange={(e) => {
              const v = e.target.value;
              if (!v) zapis({ ...t, svatek: null, den: t.den || 1 });
              else zapis({ ...t, svatek: v, mesic: mesicSvatku(v) });
            }}
          >
            <option value="">— žádný —</option>
            {vychozi.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
      </div>

      <Posuvnik
        popisek="Hodina"
        hodnota={t.hodina}
        min={0}
        max={24}
        krok={0.5}
        format={formatHodiny}
        onZmena={(v) => zapis({ ...t, hodina: v })}
      />
      <div className="cp-rychle">
        <button type="button" className="ov-tl" onClick={() => { haptika(); zapis(posunoutCas(t, 1)); }}>+1 h</button>
        <button type="button" className="ov-tl" onClick={() => { haptika(); zapis(posunoutCas(t, 8)); }}>+8 h (odpočinek)</button>
        <button type="button" className="ov-tl" onClick={() => { haptika(); zapis(denDopredu(t)); }}>+1 den</button>
      </div>
      <div className="cp-rychle ctyri">
        {[
          { p: 'Svítání', h: 6 },
          { p: 'Poledne', h: 12 },
          { p: 'Soumrak', h: 19 },
          { p: 'Půlnoc', h: 0 },
        ].map((b) => (
          <button key={b.p} type="button" className={`ov-tl ${t.hodina === b.h ? 'aktivni' : ''}`} onClick={() => { haptika(); zapis({ ...t, hodina: b.h }); }}>
            {b.p}
          </button>
        ))}
      </div>

      <div className="ov-podnadpis">Počasí</div>
      <div className="cp-pocasi" role="radiogroup" aria-label="Počasí">
        {POCASI.map((p) => (
          <button key={p.klic} type="button" role="radio" aria-checked={t.pocasi === p.klic} className={`cp-cip ${t.pocasi === p.klic ? 'aktivni' : ''}`} onClick={() => { haptika(8); zapis({ ...t, pocasi: p.klic }); }}>
            <span>{p.ikona}</span> {p.popisek}
          </button>
        ))}
      </div>

      <div className="ov-sloupce-prepinacu cp-prepinace">
        <Prepinac zapnuto={t.automatickeSvetlo} onZmena={(v) => zapis({ ...t, automatickeSvetlo: v })} popisek="Automatické světlo podle času" tip="Tma a barevný nádech obrazu na TV se řídí herní hodinou: ve dne světlo, při svítání a soumraku teplý nádech, v noci tma s modrým nádechem." />
        <Prepinac zapnuto={t.ukazatNaTv} onZmena={(v) => zapis({ ...t, ukazatNaTv: v })} popisek="Ukázat na TV" tip="V rohu televize se objeví herní datum, hodina a počasí." />
      </div>
    </Sekce>
  );
}
