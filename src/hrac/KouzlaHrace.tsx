import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api';
import type { Kouzlo, KouzloPrehled } from '../types';
import { normalizovat, zpravaChyby } from './pomocne';
import { barvaSkoly, dosahCz, sesilaniCz, trvaniCz, urovenSkola, urovenText } from './kouzlaPomocne';
import Sheet from './Sheet';

interface Props {
  klic: string;
  znama: string[];
  onUlozit: (klice: string[]) => Promise<void>;
  onToast: (t: string) => void;
}

function skupiny(seznam: KouzloPrehled[]) {
  const m = new Map<number, KouzloPrehled[]>();
  for (const k of seznam) {
    const a = m.get(k.uroven) ?? [];
    a.push(k);
    m.set(k.uroven, a);
  }
  return [...m.entries()].sort((a, b) => a[0] - b[0]);
}

/** Moje kouzla: seznam podle úrovní s hledáním, úprava seznamu ze SRD a detail s tlačítkem „Seslat“. */
export default function KouzlaHrace({ klic, znama, onUlozit, onToast }: Props) {
  const [prehled, setPrehled] = useState<KouzloPrehled[]>([]);
  const [nacitam, setNacitam] = useState(true);
  const [hledat, setHledat] = useState('');
  const [uprava, setUprava] = useState(false);
  const [detail, setDetail] = useState<string | null>(null);
  const znamaKlic = znama.join(',');

  useEffect(() => {
    if (!znama.length) {
      setPrehled([]);
      setNacitam(false);
      return;
    }
    let zruseno = false;
    api
      .kouzla('', { klice: znama })
      .then((r) => !zruseno && setPrehled(Array.isArray(r) ? r : []))
      .catch((e) => !zruseno && onToast(`Kouzla se nepodařilo načíst: ${zpravaChyby(e)}`))
      .finally(() => !zruseno && setNacitam(false));
    return () => {
      zruseno = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [znamaKlic]);

  const q = normalizovat(hledat);
  const viditelna = useMemo(
    () => prehled.filter((k) => !q || normalizovat(k.nazev).includes(q) || normalizovat(k.nazevCz).includes(q)),
    [prehled, q],
  );
  const sk = useMemo(() => skupiny(viditelna), [viditelna]);

  if (uprava) {
    return <UpravaSeznamu znama={znama} onUlozit={onUlozit} onHotovo={() => setUprava(false)} onToast={onToast} onDetail={setDetail} detailOtevren={detail} onZavritDetail={() => setDetail(null)} klic={klic} />;
  }

  return (
    <div className="hr-obsah hr-kouzla">
      <div className="hr-kouzla-radek">
        <input className="hr-pole" type="search" placeholder="Hledat kouzlo…" value={hledat} onChange={(e) => setHledat(e.target.value)} aria-label="Hledat kouzlo" />
        <button type="button" className="hr-tlacitko" onClick={() => setUprava(true)}>
          Upravit seznam
        </button>
      </div>

      {nacitam && <p className="hr-drobne hr-stred">Načítám kouzla…</p>}
      {!nacitam && !znama.length && (
        <div className="hr-prazdne">
          <div className="hr-prazdne-ikona" aria-hidden>
            ✧
          </div>
          <p>Zatím neznáš žádná kouzla.</p>
          <p className="hr-drobne">Ťukni na „Upravit seznam“ a vyber si je ze SRD.</p>
          <button type="button" className="hr-tlacitko zlate" onClick={() => setUprava(true)}>
            Vybrat kouzla
          </button>
        </div>
      )}
      {!nacitam && znama.length > 0 && !viditelna.length && <p className="hr-drobne hr-stred">Nic takového nemáš v seznamu.</p>}

      {sk.map(([uroven, kz]) => (
        <section key={uroven} className="hr-karta hr-kouzla-skupina">
          <h3>{uroven === 0 ? 'Triky' : `${uroven}. úroveň`}</h3>
          <ul>
            {kz.map((k) => (
              <li key={k.klic}>
                <button type="button" className="hr-kouzlo-radek" onClick={() => setDetail(k.klic)} style={{ ['--skola' as string]: barvaSkoly(k.skola) }}>
                  <i aria-hidden />
                  <span className="hr-kouzlo-jmeno">
                    {k.nazevCz || k.nazev}
                    {k.nazevCz && <small>{k.nazev}</small>}
                  </span>
                  <span className="hr-kouzlo-skola">{k.skola}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}

      {detail && <KouzloDetail klic={klic} kouzlo={detail} onZavrit={() => setDetail(null)} onToast={onToast} />}
    </div>
  );
}

function UpravaSeznamu({
  znama,
  onUlozit,
  onHotovo,
  onToast,
  onDetail,
  detailOtevren,
  onZavritDetail,
  klic,
}: {
  znama: string[];
  onUlozit: (k: string[]) => Promise<void>;
  onHotovo: () => void;
  onToast: (t: string) => void;
  onDetail: (k: string) => void;
  detailOtevren: string | null;
  onZavritDetail: () => void;
  klic: string;
}) {
  const [q, setQ] = useState('');
  const [uroven, setUroven] = useState<number | null>(null);
  const [vysledky, setVysledky] = useState<KouzloPrehled[]>([]);
  const [nacitam, setNacitam] = useState(true);
  const [pracuje, setPracuje] = useState<string | null>(null);
  const mnozina = useMemo(() => new Set(znama), [znama]);
  const porad = useRef(0);

  useEffect(() => {
    const n = ++porad.current;
    setNacitam(true);
    const t = setTimeout(() => {
      api
        .kouzla(q.trim(), uroven != null ? { uroven } : {})
        .then((r) => n === porad.current && setVysledky(Array.isArray(r) ? r : []))
        .catch((e) => n === porad.current && onToast(`Hledání selhalo: ${zpravaChyby(e)}`))
        .finally(() => n === porad.current && setNacitam(false));
    }, q ? 250 : 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, uroven]);

  const prepnout = async (k: KouzloPrehled) => {
    if (pracuje) return;
    const novy = mnozina.has(k.klic) ? znama.filter((x) => x !== k.klic) : [...znama, k.klic];
    setPracuje(k.klic);
    try {
      await onUlozit(novy);
    } catch (e) {
      onToast(`Seznam se nepodařilo uložit: ${zpravaChyby(e)}`);
    } finally {
      setPracuje(null);
    }
  };

  const ukazano = vysledky.slice(0, 120);
  return (
    <div className="hr-obsah hr-kouzla hr-kouzla-uprava">
      <div className="hr-kouzla-radek">
        <input className="hr-pole" type="search" placeholder="Hledat ve všech kouzlech SRD…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Hledat v kouzlech SRD" autoFocus />
        <button type="button" className="hr-tlacitko zlate" onClick={onHotovo}>
          Hotovo
        </button>
      </div>
      <div className="hr-urovne" role="group" aria-label="Úroveň">
        <button type="button" className={uroven == null ? 'on' : ''} onClick={() => setUroven(null)}>
          Vše
        </button>
        {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((u) => (
          <button key={u} type="button" className={uroven === u ? 'on' : ''} onClick={() => setUroven(u)}>
            {u === 0 ? 'Triky' : u}
          </button>
        ))}
      </div>
      <p className="hr-drobne">Znáš {znama.length} kouzel. Ťuknutím na zaškrtávátko kouzlo přidáš nebo odebereš, na název otevřeš detail.</p>
      {nacitam && <p className="hr-drobne hr-stred">Hledám…</p>}
      {!nacitam && !vysledky.length && <p className="hr-drobne hr-stred">Nic nenalezeno.</p>}
      <ul className="hr-kouzla-vyber">
        {ukazano.map((k) => {
          const mam = mnozina.has(k.klic);
          return (
            <li key={k.klic} className={mam ? 'mam' : ''} style={{ ['--skola' as string]: barvaSkoly(k.skola) }}>
              <button type="button" className="hr-kouzlo-info" onClick={() => onDetail(k.klic)}>
                <i aria-hidden />
                <span className="hr-kouzlo-jmeno">
                  {k.nazevCz || k.nazev}
                  {k.nazevCz && <small>{k.nazev}</small>}
                </span>
                <span className="hr-kouzlo-skola">
                  {urovenText(k.uroven)}, {k.skola}
                </span>
              </button>
              <button type="button" className={`hr-kouzlo-prepinac ${mam ? 'on' : ''}`} disabled={pracuje === k.klic} aria-pressed={mam} aria-label={mam ? `Odebrat ${k.nazevCz || k.nazev}` : `Přidat ${k.nazevCz || k.nazev}`} onClick={() => prepnout(k)}>
                {mam ? '✓' : '+'}
              </button>
            </li>
          );
        })}
      </ul>
      {vysledky.length > ukazano.length && <p className="hr-drobne hr-stred">Zobrazeno prvních {ukazano.length} z {vysledky.length}. Zpřesni hledání.</p>}
      {detailOtevren && <KouzloDetail klic={klic} kouzlo={detailOtevren} onZavrit={onZavritDetail} onToast={onToast} />}
    </div>
  );
}

export function KouzloDetail({ klic, kouzlo, onZavrit, onToast }: { klic: string; kouzlo: string; onZavrit: () => void; onToast: (t: string) => void }) {
  const [k, setK] = useState<Kouzlo | null>(null);
  const [chyba, setChyba] = useState('');
  const [sesilam, setSesilam] = useState(false);

  useEffect(() => {
    let zruseno = false;
    setK(null);
    setChyba('');
    api
      .kouzlo(kouzlo)
      .then((r) => !zruseno && setK(r))
      .catch((e) => !zruseno && setChyba(zpravaChyby(e)));
    return () => {
      zruseno = true;
    };
  }, [kouzlo]);

  const seslat = async () => {
    if (!k || sesilam) return;
    setSesilam(true);
    try {
      await api.hracSeslatKouzlo(klic, k.klic);
      onToast(`${k.nazevCz || k.nazev}: ukazuji na televizi`);
      try {
        navigator.vibrate?.(30);
      } catch {
        /* vibrace je jen doplněk a prohlížeč ji může odmítnout */
      }
      onZavrit();
    } catch (e) {
      setChyba(zpravaChyby(e));
    } finally {
      setSesilam(false);
    }
  };

  const d = k?.data;
  return (
    <Sheet
      nazev={k ? k.nazevCz || k.nazev : 'Kouzlo'}
      podnazev={k ? `${k.nazevCz ? `${k.nazev} · ` : ''}${urovenSkola(k)}` : undefined}
      onZavrit={onZavrit}
      velky
      paticka={
        k && (
          <button type="button" className="hr-tlacitko zlate hr-seslat" disabled={sesilam} onClick={seslat} style={{ ['--skola' as string]: barvaSkoly(k.skola) }}>
            {sesilam ? 'Sesílám…' : '✦ Seslat (ukázat na TV)'}
          </button>
        )
      }
    >
      {!k && !chyba && <p className="hr-drobne hr-stred">Načítám kouzlo…</p>}
      {chyba && <p className="hr-hp-chyba" role="alert">{chyba}</p>}
      {k && d && (
        <div className="hr-kouzlo-detail" style={{ ['--skola' as string]: barvaSkoly(k.skola) }}>
          <div className="hr-kouzlo-stitky">
            <span className="hr-stitek skola">{k.skola}</span>
            {d.koncentrace && <span className="hr-stitek modry">Koncentrace</span>}
            {d.ritual && <span className="hr-stitek zeleny">Rituál</span>}
          </div>
          <dl className="hr-kouzlo-staty">
            <div>
              <dt>Sesílání</dt>
              <dd>{sesilaniCz(d.sesilani)}</dd>
            </div>
            <div>
              <dt>Dosah</dt>
              <dd>{dosahCz(d.dosah)}</dd>
            </div>
            <div>
              <dt>Složky</dt>
              <dd>
                {d.slozky || '–'}
                {d.material ? <small> ({d.material})</small> : null}
              </dd>
            </div>
            <div>
              <dt>Trvání</dt>
              <dd>{trvaniCz(d.trvani, d.koncentrace)}</dd>
            </div>
          </dl>
          <p className="hr-kouzlo-popis" lang="en">
            {d.popis}
          </p>
          {d.vyssiUrovne && (
            <div className="hr-kouzlo-vyssi" lang="en">
              <strong>Na vyšších úrovních. </strong>
              {d.vyssiUrovne}
            </div>
          )}
          {d.povolani?.length ? <p className="hr-drobne">Povolání: {d.povolani.join(', ')}</p> : null}
          <p className="hr-drobne hr-licence">Text kouzla: anglický originál ze SRD ({k.licence}).</p>
        </div>
      )}
    </Sheet>
  );
}
