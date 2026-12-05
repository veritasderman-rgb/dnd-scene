import { useState } from 'react';
import type { FormEvent } from 'react';
import { apiKampane } from '../api';
import type { DobrodruzstviKampane as Dobrodruzstvi, StulPrehled } from '../types';
import { popisData } from '../harptos';
import type { KampanCtx } from '../pages/Kampan';
import { kdy, pocet } from './spolecne';

/** Sekce „Dobrodružství“: seznam míst kampaně, kde je družina, přesun družiny, přidání a vyjmutí dobrodružství. */
export default function DobrodruzstviKampane({ c, samostatna }: { c: KampanCtx; samostatna: StulPrehled[] }) {
  const { kampan, dobrodruzstvi, druzina } = c.detail;
  const [presun, setPresun] = useState<Dobrodruzstvi | null>(null);
  const [pridat, setPridat] = useState<{ rezim: 'nove' | 'existujici'; nazev: string; stul: string; pripojit: boolean } | null>(null);
  const [vyjmout, setVyjmout] = useState<Dobrodruzstvi | null>(null);
  const [pracuje, setPracuje] = useState(false);
  const aktivni = dobrodruzstvi.find((d) => d.id === kampan.aktivniStul) ?? null;

  const presunout = async () => {
    if (!presun) return;
    setPracuje(true);
    try {
      await apiKampane.presunout(kampan.id, presun.id);
      c.info(`Družina se přesunula do: ${presun.nazev}`);
      setPresun(null);
      await c.obnovit();
      if (druzina.length) c.polozit('presun');
    } catch (e) {
      c.chyba(e, 'Družinu se nepodařilo přesunout');
    }
    setPracuje(false);
  };

  const potvrditPridani = async (e: FormEvent) => {
    e.preventDefault();
    if (!pridat) return;
    setPracuje(true);
    try {
      if (pridat.rezim === 'nove') {
        const n = pridat.nazev.trim();
        if (!n) throw new Error('Chybí název');
        await apiKampane.noveDobrodruzstvi(kampan.id, n);
      } else {
        if (!pridat.stul) throw new Error('Vyber dobrodružství');
        await apiKampane.pridat(kampan.id, pridat.stul, pridat.pripojit);
      }
      setPridat(null);
      await c.obnovit();
    } catch (err) {
      c.chyba(err, 'Dobrodružství se nepodařilo přidat');
    }
    setPracuje(false);
  };

  const potvrditVyjmuti = async () => {
    if (!vyjmout) return;
    setPracuje(true);
    try {
      await apiKampane.odebrat(kampan.id, vyjmout.id);
      setVyjmout(null);
      await c.obnovit();
    } catch (err) {
      c.chyba(err, 'Dobrodružství se nepodařilo vyjmout');
    }
    setPracuje(false);
  };

  const vybrane = pridat?.rezim === 'existujici' ? samostatna.find((s) => s.id === pridat.stul) ?? null : null;

  return (
    <section className="dm-panel km-sekce km-dobrodruzstvi" aria-labelledby="km-dobr-nadpis">
      <div className="km-sekce-hlava">
        <h2 id="km-dobr-nadpis">Dobrodružství</h2>
        <button type="button" className="dm-tl maly" onClick={() => setPridat({ rezim: samostatna.length ? 'existujici' : 'nove', nazev: '', stul: samostatna[0]?.id ?? '', pripojit: true })}>
          + Přidat
        </button>
      </div>
      {dobrodruzstvi.length === 0 && <p className="dm-tlumene">Kampaň zatím nemá žádné dobrodružství.</p>}
      <ul className="km-seznam">
        {dobrodruzstvi.map((d) => {
          const tady = d.id === kampan.aktivniStul;
          return (
            <li key={d.id} className={`km-misto ${tady ? 'tady' : ''}`}>
              <div className="km-misto-hlava">
                <h3>{d.nazev}</h3>
                {tady && <span className="km-znacka">Družina je tady</span>}
              </div>
              <div className="dm-cipy">
                <span>{pocet(d.pocetScen, 'scéna', 'scény', 'scén')}</span>
                <span>{pocet(d.pocetMap, 'mapa', 'mapy', 'map')}</span>
                {d.pocetNpc > 0 && <span>{pocet(d.pocetNpc, 'NPC', 'NPC', 'NPC')}</span>}
                {d.pocetNepratel > 0 && <span>{pocet(d.pocetNepratel, 'nepřítel', 'nepřátelé', 'nepřátel')}</span>}
                {d.pocetMistnichHracu > 0 && <span title="Hráči jen tohoto dobrodružství (mimo družinu)">{pocet(d.pocetMistnichHracu, 'místní hráč', 'místní hráči', 'místních hráčů')}</span>}
                <span className="dm-cip-cas">naposledy {kdy(d.posledniZmena)}</span>
              </div>
              {d.cas && <p className="km-misto-cas">{popisData(d.cas.rok, d.cas.mesic, d.cas.den, d.cas.svatek)}</p>}
              <div className="km-misto-tl">
                <a className={`dm-tl maly ${tady ? 'zlate' : ''}`} href={`/ovladac/${d.id}`}>
                  Ovladač
                </a>
                <a className="dm-tl maly" href={`/mapa/${d.id}`}>
                  Mapy
                </a>
                {!tady && (
                  <button type="button" className="dm-tl maly km-presun-tl" onClick={() => setPresun(d)}>
                    Přesunout družinu sem
                  </button>
                )}
                <button type="button" className="dm-tl maly km-vyjmout" onClick={() => setVyjmout(d)} aria-label={`Vyjmout z kampaně: ${d.nazev}`} title="Vyjmout z kampaně">
                  Vyjmout
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      {presun && (
        <div className="dm-zavesa" role="presentation" onClick={() => !pracuje && setPresun(null)}>
          <div className="dm-dialog km-list" role="dialog" aria-modal="true" aria-labelledby="km-presun-nadpis" onClick={(e) => e.stopPropagation()}>
            <h3 id="km-presun-nadpis">Družina se přesouvá do: {presun.nazev}</h3>
            <ul className="km-co-se-stane">
              <li>
                <b>{druzina.length ? pocet(druzina.length, 'hráč', 'hráči', 'hráčů') : 'Družina zatím nemá hráče'}</b>
                {druzina.length > 0 && ` (${druzina.map((h) => h.postava || h.jmeno).join(', ')})`} {druzina.length >= 2 && druzina.length <= 4 ? ' se přesunou' : ' se přesune'}
                {aktivni ? ` z dobrodružství ${aktivni.nazev}` : ''}.
              </li>
              <li>Osobní odkazy hráčů dál fungují – telefony se samy přepnou na nové dobrodružství.</li>
              <li>Portréty, žetony, bonusy a kouzla zůstávají. Žetony hráčů na mapách nového dobrodružství, které už tam jsou, budou dál patřit jim.</li>
              <li>
                Herní čas se přenese
                {aktivni?.cas ? `: ${popisData(aktivni.cas.rok, aktivni.cas.mesic, aktivni.cas.den, aktivni.cas.svatek)}, ${aktivni.cas.hodina}:00` : ''}.
              </li>
              <li className="dm-tlumene">Scény, mapy, NPC a deník každého dobrodružství zůstávají na svém místě.</li>
            </ul>
            <div className="dm-dialog-tl">
              <button type="button" className="dm-tl" disabled={pracuje} onClick={() => setPresun(null)} autoFocus>
                Zrušit
              </button>
              <button type="button" className="dm-tl zlate" disabled={pracuje} onClick={presunout}>
                {pracuje ? 'Přesouvám…' : 'Přesunout družinu'}
              </button>
            </div>
          </div>
        </div>
      )}

      {pridat && (
        <div className="dm-zavesa" role="presentation" onClick={() => !pracuje && setPridat(null)}>
          <form className="dm-dialog km-list" role="dialog" aria-modal="true" aria-labelledby="km-pridat-nadpis" onClick={(e) => e.stopPropagation()} onSubmit={potvrditPridani}>
            <h3 id="km-pridat-nadpis">Přidat dobrodružství</h3>
            <div className="km-prepinac" role="tablist">
              <button type="button" role="tab" aria-selected={pridat.rezim === 'existujici'} className={pridat.rezim === 'existujici' ? 'aktivni' : ''} disabled={!samostatna.length} onClick={() => setPridat({ ...pridat, rezim: 'existujici' })}>
                Existující
              </button>
              <button type="button" role="tab" aria-selected={pridat.rezim === 'nove'} className={pridat.rezim === 'nove' ? 'aktivni' : ''} onClick={() => setPridat({ ...pridat, rezim: 'nove' })}>
                Nové
              </button>
            </div>
            {pridat.rezim === 'nove' ? (
              <label className="dm-pole">
                <span>Název nového dobrodružství</span>
                <input type="text" autoFocus maxLength={80} value={pridat.nazev} placeholder="Např. Jeskyně Vlnovřeska" onChange={(e) => setPridat({ ...pridat, nazev: e.target.value })} />
              </label>
            ) : (
              <>
                <label className="dm-pole">
                  <span>Samostatné dobrodružství</span>
                  <select value={pridat.stul} onChange={(e) => setPridat({ ...pridat, stul: e.target.value })}>
                    {samostatna.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.nazev}
                        {s.pocetHracu ? ` (${pocet(s.pocetHracu, 'hráč', 'hráči', 'hráčů')})` : ''}
                      </option>
                    ))}
                  </select>
                </label>
                {!kampan.aktivniStul ? (
                  <p className="dm-poznamka">Je to první dobrodružství kampaně – jeho hráči se stanou družinou.</p>
                ) : vybrane && (vybrane.pocetHracu ?? 0) > 0 ? (
                  <div className="dm-volby" role="radiogroup" aria-label="Hráči dobrodružství">
                    <label className={`dm-volba ${pridat.pripojit ? 'vybrana' : ''}`}>
                      <input type="radio" name="km-hraci" checked={pridat.pripojit} onChange={() => setPridat({ ...pridat, pripojit: true })} />
                      <span>
                        Hráči tohoto dobrodružství se připojí k družině
                        <small>Přesunou se tam, kde je družina{aktivni ? ` (${aktivni.nazev})` : ''}.</small>
                      </span>
                    </label>
                    <label className={`dm-volba ${!pridat.pripojit ? 'vybrana' : ''}`}>
                      <input type="radio" name="km-hraci" checked={!pridat.pripojit} onChange={() => setPridat({ ...pridat, pripojit: false })} />
                      <span>
                        Nechat je jen v tomto dobrodružství
                        <small>Zůstanou místními hráči, družina se jich netýká.</small>
                      </span>
                    </label>
                  </div>
                ) : null}
              </>
            )}
            <div className="dm-dialog-tl">
              <button type="button" className="dm-tl" disabled={pracuje} onClick={() => setPridat(null)}>
                Zrušit
              </button>
              <button type="submit" className="dm-tl zlate" disabled={pracuje || (pridat.rezim === 'nove' ? !pridat.nazev.trim() : !pridat.stul)}>
                {pracuje ? 'Přidávám…' : 'Přidat do kampaně'}
              </button>
            </div>
          </form>
        </div>
      )}

      {vyjmout && (
        <div className="dm-zavesa" role="presentation" onClick={() => !pracuje && setVyjmout(null)}>
          <div className="dm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="km-vyjmout-nadpis" onClick={(e) => e.stopPropagation()}>
            <h3 id="km-vyjmout-nadpis">Vyjmout z kampaně?</h3>
            <p>
              Dobrodružství <b>„{vyjmout.nazev}“</b> bude zase samostatné. Nic se nesmaže.
              {vyjmout.id === kampan.aktivniStul && dobrodruzstvi.length > 1 && ' Družina je teď tady – přesune se do naposledy upraveného dobrodružství kampaně.'}
              {vyjmout.id === kampan.aktivniStul && dobrodruzstvi.length === 1 && ' Je to poslední dobrodružství – hráči družiny v něm zůstanou jako jeho hráči.'}
            </p>
            <div className="dm-dialog-tl">
              <button type="button" className="dm-tl" disabled={pracuje} onClick={() => setVyjmout(null)} autoFocus>
                Ponechat
              </button>
              <button type="button" className="dm-tl zlate" disabled={pracuje} onClick={potvrditVyjmuti}>
                {pracuje ? 'Vyjímám…' : 'Vyjmout'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
