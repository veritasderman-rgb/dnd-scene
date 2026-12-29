import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { api, apiKampane, ChybaApi } from '../api';
import { PinVyzva } from '../ovladac/Komponenty';
import type { KampanDetail, StulPrehled } from '../types';
import { popisData } from '../harptos';
import DobrodruzstviKampane from '../kampan/Dobrodruzstvi';
import DruzinaKampane from '../kampan/Druzina';
import PostavyKampane from '../kampan/Postavy';
import NeprateleKampane from '../kampan/Nepratele';
import PolozitDruzinu from '../kampan/PolozitDruzinu';
import KronikaKampane from '../kampan/Kronika';
import OdkazSidla from '../sidlo/OdkazSidla';
import { AvataryDruziny } from '../kampan/spolecne';
import '../spolecne/spolecne.css';
import './ovladac.css';
import './domu.css';
import '../kampan/kampan.css';

export interface KampanCtx {
  detail: KampanDetail;
  obnovit: () => Promise<void>;
  chyba: (e: unknown, text: string) => void;
  info: (text: string) => void;
  /** otevře okno „Položit družinu na mapu“ (`presun` = nabídka po přesunu družiny) */
  polozit: (po?: 'presun') => void;
}

/** Stránka kampaně: /kampan/:id – dobrodružství, družina, NPC a nepřátelé napříč kampaní, společná kronika. */
export default function Kampan({ id }: { id: string }) {
  const [detail, setDetail] = useState<KampanDetail | null>(null);
  const [pin, setPin] = useState(false);
  const [neexistuje, setNeexistuje] = useState(false);
  const [zprava, setZprava] = useState<{ text: string; druh: 'chyba' | 'info'; n: number } | null>(null);
  const [upravit, setUpravit] = useState<{ nazev: string; popis: string } | null>(null);
  const [zrusit, setZrusit] = useState(false);
  const [pracuje, setPracuje] = useState(false);
  const [samostatna, setSamostatna] = useState<StulPrehled[]>([]);
  const [verzeKroniky, setVerzeKroniky] = useState(0);
  const [polozit, setPolozit] = useState<{ po: 'presun' | null } | null>(null);

  const chyba = useCallback((e: unknown, text: string) => {
    if (e instanceof ChybaApi && e.status === 401) setPin(true);
    else setZprava({ text: `${text}${e instanceof Error ? `: ${e.message}` : ''}`, druh: 'chyba', n: Date.now() });
  }, []);
  const info = useCallback((text: string) => setZprava({ text, druh: 'info', n: Date.now() }), []);

  const obnovit = useCallback(async () => {
    try {
      const [d, stoly] = await Promise.all([apiKampane.detail(id), api.seznamStolu()]);
      setDetail(d);
      setSamostatna(stoly.filter((s) => !s.kampanId));
      setPin(false);
      setVerzeKroniky((v) => v + 1);
    } catch (e) {
      if (e instanceof ChybaApi && e.status === 404) setNeexistuje(true);
      else chyba(e, 'Nepodařilo se načíst kampaň');
    }
  }, [id, chyba]);

  useEffect(() => {
    obnovit();
  }, [obnovit]);

  useEffect(() => {
    // zpráva z jiné stránky (např. obnovení zálohy do kampaně)
    try {
      const f = sessionStorage.getItem('dnd-flash');
      if (f) {
        sessionStorage.removeItem('dnd-flash');
        setZprava({ text: f, druh: 'info', n: Date.now() });
      }
    } catch {
      /* sessionStorage nedostupný, zpráva se jen neukáže */
    }
  }, []);

  useEffect(() => {
    document.title = detail ? `${detail.kampan.nazev} · Kampaň · DnD scéna` : 'Kampaň · DnD scéna';
  }, [detail]);

  useEffect(() => {
    if (!zprava) return;
    const t = setTimeout(() => setZprava(null), zprava.druh === 'chyba' ? 7000 : 3500);
    return () => clearTimeout(t);
  }, [zprava]);

  const ulozitUpravu = async (e: FormEvent) => {
    e.preventDefault();
    if (!upravit || !detail) return;
    setPracuje(true);
    try {
      await apiKampane.ulozit({ id: detail.kampan.id, nazev: upravit.nazev.trim(), popis: upravit.popis.trim() });
      setUpravit(null);
      await obnovit();
    } catch (err) {
      chyba(err, 'Nepodařilo se uložit kampaň');
    }
    setPracuje(false);
  };

  const zrusitKampan = async () => {
    if (!detail) return;
    setPracuje(true);
    try {
      await apiKampane.smazat(detail.kampan.id);
      location.href = '/';
    } catch (err) {
      setPracuje(false);
      setZrusit(false);
      chyba(err, 'Nepodařilo se zrušit kampaň');
    }
  };

  const lista = (
    <header className="horni-lista km-lista">
      <a className="hl-domu km-zpet" href="/" title="Všechna dobrodružství">
        <span className="hl-logo">✦</span>
        <span>Všechna dobrodružství</span>
      </a>
      <span className="km-lista-nazev">{detail?.kampan.nazev ?? ''}</span>
      <a className="km-lista-navod" href="/navod">
        Návod
      </a>
    </header>
  );

  if (pin) {
    return (
      <div className="ov-stred">
        <PinVyzva onOk={() => obnovit()} />
      </div>
    );
  }
  if (neexistuje) {
    return (
      <div className="km-obal">
        {lista}
        <main className="km">
          <section className="dm-panel km-prazdne">
            <h2>Kampaň neexistuje</h2>
            <p>Možná byla zrušena. Dobrodružství zůstala na úvodní stránce.</p>
            <a className="dm-tl zlate" href="/">
              Všechna dobrodružství
            </a>
          </section>
        </main>
      </div>
    );
  }
  if (!detail) {
    return (
      <div className="km-obal">
        {lista}
        <p className="dm-tlumene dm-stred" style={{ marginTop: 40 }}>
          Načítám kampaň…
        </p>
      </div>
    );
  }

  const { kampan, dobrodruzstvi, druzina } = detail;
  const aktivni = dobrodruzstvi.find((d) => d.id === kampan.aktivniStul) ?? null;
  const ctx: KampanCtx = { detail, obnovit, chyba, info, polozit: (po) => setPolozit({ po: po ?? null }) };

  return (
    <div className="km-obal">
      {lista}
      {zprava && (
        <button type="button" className={`km-zprava ${zprava.druh}`} onClick={() => setZprava(null)} role={zprava.druh === 'chyba' ? 'alert' : 'status'}>
          {zprava.text}
        </button>
      )}
      <main className="km">
        <section className="km-hero">
          <div className="km-hero-text">
            <span className="dm-kampan-pretitul">Kampaň</span>
            <h1>{kampan.nazev}</h1>
            {kampan.popis.trim() ? <p className="km-popis">{kampan.popis}</p> : <p className="km-popis dm-tlumene">Bez popisu.</p>}
            <button type="button" className="dm-tl maly km-upravit" onClick={() => setUpravit({ nazev: kampan.nazev, popis: kampan.popis })}>
              Upravit název a popis
            </button>
          </div>
          <div className="km-hero-stav">
            <AvataryDruziny druzina={druzina} max={8} velikost={44} />
            {aktivni ? (
              <>
                <div className="km-tady">
                  <span className="km-tady-popisek">Družina je v</span>
                  <b>{aktivni.nazev}</b>
                  {aktivni.cas && <span className="km-cas">{popisData(aktivni.cas.rok, aktivni.cas.mesic, aktivni.cas.den, aktivni.cas.svatek)}</span>}
                </div>
                <a className="dm-tl zlate km-hrat" href={`/ovladac/${aktivni.id}`}>
                  Hrát
                </a>
              </>
            ) : (
              <p className="dm-tlumene">Přidej do kampaně první dobrodružství – jeho hráči se stanou družinou.</p>
            )}
          </div>
        </section>

        <OdkazSidla kampan={kampan.id} />

        <div className="km-mrizka">
          <DobrodruzstviKampane c={ctx} samostatna={samostatna} />
          <DruzinaKampane c={ctx} />
          <PostavyKampane c={ctx} />
          <NeprateleKampane c={ctx} />
        </div>
        <KronikaKampane c={ctx} verze={verzeKroniky} />

        <section className="km-dole">
          <button type="button" className="dm-tl nebezpecne" onClick={() => setZrusit(true)}>
            Zrušit kampaň
          </button>
        </section>
      </main>

      {polozit && <PolozitDruzinu c={ctx} po={polozit.po} onZavrit={() => setPolozit(null)} />}

      {upravit && (
        <div className="dm-zavesa" role="presentation" onClick={() => !pracuje && setUpravit(null)}>
          <form className="dm-dialog" role="dialog" aria-modal="true" aria-labelledby="km-upravit-nadpis" onClick={(e) => e.stopPropagation()} onSubmit={ulozitUpravu}>
            <h3 id="km-upravit-nadpis">Upravit kampaň</h3>
            <label className="dm-pole">
              <span>Název</span>
              <input type="text" autoFocus maxLength={120} value={upravit.nazev} onChange={(e) => setUpravit({ ...upravit, nazev: e.target.value })} />
            </label>
            <label className="dm-pole">
              <span>Popis</span>
              <textarea rows={4} maxLength={4000} value={upravit.popis} onChange={(e) => setUpravit({ ...upravit, popis: e.target.value })} />
            </label>
            <div className="dm-dialog-tl">
              <button type="button" className="dm-tl" disabled={pracuje} onClick={() => setUpravit(null)}>
                Zrušit
              </button>
              <button type="submit" className="dm-tl zlate" disabled={pracuje || !upravit.nazev.trim()}>
                {pracuje ? 'Ukládám…' : 'Uložit'}
              </button>
            </div>
          </form>
        </div>
      )}

      {zrusit && (
        <div className="dm-zavesa" role="presentation" onClick={() => !pracuje && setZrusit(false)}>
          <div className="dm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="km-zrusit-nadpis" onClick={(e) => e.stopPropagation()}>
            <h3 id="km-zrusit-nadpis">Zrušit kampaň?</h3>
            <p>
              Kampaň <b>„{kampan.nazev}“</b> zmizí, ale <b>dobrodružství ani hráči se nesmažou</b> – dobrodružství budou samostatná a hráči družiny zůstanou v dobrodružství, kde je družina teď
              {aktivni ? ` (${aktivni.nazev})` : ''}. Sídlo družiny se smaže.
            </p>
            <div className="dm-dialog-tl">
              <button type="button" className="dm-tl" disabled={pracuje} onClick={() => setZrusit(false)} autoFocus>
                Ponechat
              </button>
              <button type="button" className="dm-tl nebezpecne" disabled={pracuje} onClick={zrusitKampan}>
                {pracuje ? 'Ruším…' : 'Zrušit kampaň'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
