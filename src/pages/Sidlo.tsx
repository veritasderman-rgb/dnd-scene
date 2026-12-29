import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { apiKampane, ChybaApi } from '../api';
import { PinVyzva } from '../ovladac/Komponenty';
import { popisData } from '../harptos';
import type { KampanDetail, OdpovedSidla } from '../types';
import { NAZVY_STUPNU, jeDostaveno, nejblizsi, obsazeni, stupen } from '../sidlo/pravidla';
import type { AkceSidla, Sidlo as SidloData } from '../sidlo/pravidla';
import { pocet } from '../kampan/spolecne';
import MapaSidla from '../sidlo/MapaSidla';
import MistnostiSidla from '../sidlo/Mistnosti';
import PokladnaSidla from '../sidlo/Pokladna';
import ObyvateleSidla from '../sidlo/Obyvatele';
import StavetDialog from '../sidlo/StavetDialog';
import MistnostDialog from '../sidlo/MistnostDialog';
import NastaveniDialog from '../sidlo/NastaveniDialog';
import '../spolecne/spolecne.css';
import './ovladac.css';
import './domu.css';
import '../kampan/kampan.css';
import '../sidlo/sidlo.css';

export interface SidloCtx {
  sidlo: SidloData;
  den: number;
  detail: KampanDetail;
  pracuje: boolean;
  /** pošle změnu; vrací true, když prošla */
  zmenit: (a: AkceSidla) => Promise<boolean>;
  stavet: (klic?: string) => void;
  otevrit: (id: string) => void;
}

/** Stránka sídla družiny: /sidlo/:kampan – místnosti, stavby podle herního kalendáře, společná pokladna, obyvatelé. */
export default function Sidlo({ id }: { id: string }) {
  const [detail, setDetail] = useState<KampanDetail | null>(null);
  const [data, setData] = useState<OdpovedSidla | null>(null);
  const [pin, setPin] = useState(false);
  const [neexistuje, setNeexistuje] = useState(false);
  const [zprava, setZprava] = useState<{ text: string; druh: 'chyba' | 'info' } | null>(null);
  const [pracuje, setPracuje] = useState(false);
  const [stavet, setStavet] = useState<{ klic: string | null } | null>(null);
  const [mistnost, setMistnost] = useState<string | null>(null);
  const [nastaveni, setNastaveni] = useState(false);
  const [nazev, setNazev] = useState('Maják na útesu');
  const [dnu, setDnu] = useState('');

  const chyba = useCallback((e: unknown, text: string) => {
    if (e instanceof ChybaApi && e.status === 401) setPin(true);
    else setZprava({ text: e instanceof Error && e.message ? e.message : text, druh: 'chyba' });
  }, []);

  const nacist = useCallback(async () => {
    try {
      const [d, s] = await Promise.all([apiKampane.detail(id), apiKampane.sidlo(id)]);
      setDetail(d);
      setPin(false);
      // místnosti dostavěné od poslední návštěvy (datum se mohlo posunout v ovladači)
      if (s.sidlo?.mistnosti.some((m) => jeDostaveno(m, s.den, s.sidlo!.tempo))) setData(await apiKampane.zmenitSidlo(id, { co: 'srovnat' }).catch(() => s));
      else setData(s);
    } catch (e) {
      if (e instanceof ChybaApi && e.status === 404) setNeexistuje(true);
      else chyba(e, 'Sídlo se nepodařilo načíst');
    }
  }, [id, chyba]);

  useEffect(() => {
    void nacist();
    // návrat z ovladače, kde se mezitím mohl posunout čas
    const zpet = () => document.visibilityState === 'visible' && void nacist();
    document.addEventListener('visibilitychange', zpet);
    return () => document.removeEventListener('visibilitychange', zpet);
  }, [nacist]);

  useEffect(() => {
    document.title = `${data?.sidlo?.nazev ?? 'Sídlo'} · DnD scéna`;
  }, [data?.sidlo?.nazev]);

  useEffect(() => {
    if (!zprava) return;
    const t = setTimeout(() => setZprava(null), zprava.druh === 'chyba' ? 7000 : 3500);
    return () => clearTimeout(t);
  }, [zprava]);

  const poslat = async (co: () => Promise<OdpovedSidla>, text: string) => {
    setPracuje(true);
    try {
      const pred = data?.sidlo;
      const po = await co();
      setData(po);
      const nove = po.sidlo?.mistnosti.filter((m) => m.stav === 'hotovo' && pred?.mistnosti.some((x) => x.id === m.id && x.stav === 'stavba')) ?? [];
      if (nove.length) setZprava({ text: `Dokončeno: ${nove.map((m) => m.nazev).join(', ')}`, druh: 'info' });
      return true;
    } catch (e) {
      chyba(e, text);
      return false;
    } finally {
      setPracuje(false);
    }
  };

  const postav = detail?.druzina.length ?? 0;
  const dalsi = useMemo(() => (data?.sidlo ? nejblizsi(data.sidlo, data.den) : null), [data]);

  const lista = (
    <header className="horni-lista km-lista">
      <a className="hl-domu km-zpet" href={`/kampan/${id}`} title="Zpět na kampaň">
        <span className="hl-logo">✦</span>
        <span>{detail?.kampan.nazev ?? 'Kampaň'}</span>
      </a>
      <span className="km-lista-nazev">{data?.sidlo?.nazev ?? 'Sídlo'}</span>
      {data?.sidlo && (
        <button type="button" className="km-lista-navod" onClick={() => setNastaveni(true)}>
          Nastavení
        </button>
      )}
    </header>
  );

  if (pin) {
    return (
      <div className="ov-stred">
        <PinVyzva onOk={() => void nacist()} />
      </div>
    );
  }
  if (neexistuje || !detail || !data) {
    return (
      <div className="km-obal">
        {lista}
        <p className="dm-tlumene dm-stred" style={{ marginTop: 40 }}>
          {neexistuje ? 'Kampaň neexistuje.' : 'Načítám sídlo…'}
        </p>
      </div>
    );
  }

  const hlaska = zprava && (
    <button type="button" className={`km-zprava ${zprava.druh}`} onClick={() => setZprava(null)} role={zprava.druh === 'chyba' ? 'alert' : 'status'}>
      {zprava.text}
    </button>
  );

  if (!data.sidlo) {
    const zalozit = (e: FormEvent) => {
      e.preventDefault();
      void poslat(() => apiKampane.zalozitSidlo(id, nazev), 'Sídlo se nepodařilo založit');
    };
    return (
      <div className="km-obal">
        {lista}
        {hlaska}
        <main className="km">
          <section className="sd-hero" style={{ backgroundImage: 'url(/sidlo/stupen-1.webp)' }}>
            <div className="sd-hero-text">
              <span className="dm-kampan-pretitul">Sídlo družiny</span>
              <h1>Zatím je to ruina</h1>
              <p>Rozbitý maják na útesu, ve kterém sedí kult. Až ho družina dobude, začne ho pokoj po pokoji opravovat.</p>
              <form className="sd-zalozit" onSubmit={zalozit}>
                <label className="dm-pole">
                  <span>Jméno sídla</span>
                  <input type="text" maxLength={120} value={nazev} onChange={(e) => setNazev(e.target.value)} />
                </label>
                <button type="submit" className="dm-tl zlate" disabled={pracuje || !nazev.trim()}>
                  Založit sídlo
                </button>
              </form>
            </div>
          </section>
        </main>
      </div>
    );
  }

  const s = data.sidlo;
  const st = stupen(s);
  const o = obsazeni(s, postav);
  const ctx: SidloCtx = {
    sidlo: s,
    den: data.den,
    detail,
    pracuje,
    zmenit: (a) => poslat(() => apiKampane.zmenitSidlo(id, a), 'Změnu se nepodařilo uložit'),
    stavet: (klic) => setStavet({ klic: klic ?? null }),
    otevrit: setMistnost,
  };
  const posunout = (n: number) => poslat(() => apiKampane.posunoutCas(id, n), 'Datum se nepodařilo posunout');
  const vybrana = s.mistnosti.find((m) => m.id === mistnost);

  return (
    <div className="km-obal">
      {lista}
      {hlaska}
      <main className="km">
        <section className="sd-hero" style={{ backgroundImage: `url(/sidlo/stupen-${st}.webp)` }}>
          <div className="sd-hero-text">
            <span className="dm-kampan-pretitul">
              Stupeň {st} · {NAZVY_STUPNU[st]}
            </span>
            <h1>{s.nazev}</h1>
            {s.popis && <p>{s.popis}</p>}
            <div className="sd-povest" role="group" aria-label={`Pověst ${s.povest} z 5`}>
              <span>Pověst</span>
              {[1, 2, 3, 4, 5].map((h) => (
                <button key={h} type="button" className={h <= s.povest ? 'plna' : ''} aria-label={`Pověst ${h}`} aria-pressed={h <= s.povest} disabled={pracuje} onClick={() => ctx.zmenit({ co: 'upravit', povest: h === s.povest ? h - 1 : h })}>
                  ★
                </button>
              ))}
            </div>
            {!s.dobyto && (
              <button type="button" className="dm-tl zlate" disabled={pracuje} onClick={() => ctx.zmenit({ co: 'dobyto', hodnota: true })}>
                Družina sídlo dobyla
              </button>
            )}
          </div>
        </section>

        <section className="dm-panel sd-cas" aria-label="Herní datum">
          <div className="sd-cas-text">
            <b>{popisData(data.cas.rok, data.cas.mesic, data.cas.den, data.cas.svatek)}</b>
            <span>{dalsi ? `Nejbližší stavba: ${dalsi.nazev}, ještě ${pocet(dalsi.zbyva, 'den', 'dny', 'dní')}` : 'Nic se zrovna nestaví'}</span>
          </div>
          <div className="sd-cas-tl">
            <button type="button" className="dm-tl maly" disabled={pracuje || !detail.kampan.aktivniStul} onClick={() => posunout(1)}>
              +1 den
            </button>
            <button type="button" className="dm-tl maly" disabled={pracuje || !detail.kampan.aktivniStul} onClick={() => posunout(7)}>
              +7 dní
            </button>
            {dalsi && dalsi.zbyva > 0 && (
              <button type="button" className="dm-tl maly zlate" disabled={pracuje || !detail.kampan.aktivniStul} onClick={() => posunout(dalsi.zbyva)}>
                Do dokončení
              </button>
            )}
            <form
              className="sd-dny"
              onSubmit={async (e) => {
                e.preventDefault();
                if (await posunout(Number(dnu))) setDnu('');
              }}
            >
              <input type="number" min={1} max={1000} inputMode="numeric" placeholder="dní" aria-label="Počet dní" value={dnu} onChange={(e) => setDnu(e.target.value)} />
              <button type="submit" className="dm-tl maly" disabled={pracuje || !dnu || !detail.kampan.aktivniStul}>
                Posunout
              </button>
            </form>
          </div>
          {!detail.kampan.aktivniStul && <p className="km-pozn">Datum se bere z dobrodružství, kde je družina. Nejdřív přidej do kampaně dobrodružství.</p>}
        </section>

        {s.dobyto && postav > 0 && o.ma < o.smi && (
          <p className="sd-tip">
            Zvláštní místnosti: {o.ma} z {o.smi}. Na {s.uroven}. úrovni má každá postava nárok na {o.smi / postav}.
          </p>
        )}
        {o.ma > o.smi && postav > 0 && <p className="sd-tip varuje">Zvláštních místností je {o.ma}, podle úrovně by družina měla mít nejvýš {o.smi}.</p>}

        <MapaSidla c={ctx} stupen={st} />
        <div className="sd-mrizka">
          <MistnostiSidla c={ctx} />
          <div className="sd-sloupec">
            <PokladnaSidla c={ctx} />
            <ObyvateleSidla c={ctx} />
          </div>
        </div>
      </main>

      {stavet && <StavetDialog c={ctx} klic={stavet.klic} onZavrit={() => setStavet(null)} />}
      {vybrana && <MistnostDialog key={vybrana.id} c={ctx} m={vybrana} onZavrit={() => setMistnost(null)} />}
      {nastaveni && <NastaveniDialog c={ctx} onZavrit={() => setNastaveni(false)} />}
    </div>
  );
}
