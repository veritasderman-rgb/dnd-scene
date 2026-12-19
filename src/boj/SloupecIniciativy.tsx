import { HINT_SKRYTI } from './odhaleni';
import { useRef, useState } from 'react';
import { barvaHp, inicialy } from '../mapa/tokeny';
import type { Bojovnik } from './model';
import { SVETLA, indexSvetla } from '../mapa/svetla';

export type UpravaHp = 'zasah' | 'leceni' | 'nastavit';

interface Props {
  bojovnici: Bojovnik[];
  aktivniId: string | null;
  cilId: string | null;
  kolo: number;
  onVybrat: (b: Bojovnik) => void;
  /** nové pořadí (id položek shora dolů) */
  onPoradi: (ids: string[]) => void;
  onHodnota: (id: string, v: number) => void;
  onOdebrat: (id: string) => void;
  onSkryta: (id: string) => void;
  onHoditNepratelum: () => void;
  onPridat: () => void;
  onZachrana: (b: Bojovnik, druh: 'uspechy' | 'neuspechy') => void;
  /** úpravy postavy z rozbalené karty pod řádkem */
  otevreny: string | null;
  onOtevrit: (id: string | null) => void;
  onHp: (b: Bojovnik, rezim: UpravaHp) => void;
  onPridatStav: (b: Bojovnik) => void;
  onOdebratStav: (b: Bojovnik, klic: string) => void;
  onSvetlo: (b: Bojovnik, svetlo: { jasne: number; sere: number } | null) => void;
  onVideni: (b: Bojovnik, stop: number | null) => void;
  onSkryty: (b: Bojovnik) => void;
  onMrtvy: (b: Bojovnik) => void;
  /** obrázek bojovníka, který jde ukázat na TV (null = žádný nemá) */
  podoba: (b: Bojovnik) => string | null;
  /** URL obrázku, který je právě přes TV jako volný handout */
  podobaNaTv: string | null;
  onPodoba: (b: Bojovnik) => void;
}

/** Levý sloupec: pořadí iniciativy s portréty, HP lištou a stavy; v úpravách přetažení, hodnoty a odebrání. */
export default function SloupecIniciativy(pr: Props) {
  const [uprava, setUprava] = useState(false);
  const otevreny = pr.otevreny;
  const [tah, setTah] = useState<{ id: string; nad: number; y0: number; dy: number } | null>(null);
  const seznamRef = useRef<HTMLOListElement>(null);

  const indexPodle = (clientY: number) => {
    const el = seznamRef.current;
    if (!el) return 0;
    const radky = [...el.querySelectorAll<HTMLElement>('[data-radek]')];
    for (let i = 0; i < radky.length; i++) {
      const r = radky[i].getBoundingClientRect();
      if (clientY < r.top + r.height / 2) return i;
    }
    return radky.length - 1;
  };

  const zacitTah = (e: React.PointerEvent, id: string) => {
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    setTah({ id, nad: pr.bojovnici.findIndex((b) => b.p.id === id), y0: e.clientY, dy: 0 });
  };
  const pohyb = (e: React.PointerEvent) => {
    if (!tah) return;
    setTah({ ...tah, nad: indexPodle(e.clientY), dy: e.clientY - tah.y0 });
  };
  const konec = () => {
    if (!tah) return;
    const ids = pr.bojovnici.map((b) => b.p.id).filter((x) => x !== tah.id);
    ids.splice(tah.nad, 0, tah.id);
    setTah(null);
    if (ids.join() !== pr.bojovnici.map((b) => b.p.id).join()) pr.onPoradi(ids);
  };

  return (
    <aside className="bj-sloupec" aria-label="Iniciativa">
      <div className="bj-sloupec-hlava">
        <h2>Iniciativa <small>kolo {pr.kolo}</small></h2>
        <button type="button" className={`bj-tl male ${uprava ? 'zap' : ''}`} onClick={() => setUprava((v) => !v)} aria-pressed={uprava}>
          {uprava ? 'Hotovo' : 'Upravit'}
        </button>
      </div>
      {pr.bojovnici.some((b) => b.skryty && !b.hrac) && <p className="bj-hint-skryti">{HINT_SKRYTI}</p>}
      <ol className={`bj-poradi ${uprava ? 'uprava' : ''}`} ref={seznamRef}>
        {pr.bojovnici.map((b, i) => {
          const na = b.p.id === pr.aktivniId;
          const cil = b.p.id === pr.cilId;
          const pomer = b.hp != null && b.hpMax ? Math.max(0, Math.min(1, b.hp / b.hpMax)) : null;
          const tazeny = tah?.id === b.p.id;
          const cilTahu = tah && !tazeny && i === tah.nad;
          return (
            <li
              key={b.p.id}
              data-radek
              className={`bj-radek ${na ? 'na-tahu' : ''} ${cil ? 'cil' : ''} ${b.mrtvy ? 'mrtvy' : ''} ${b.bezvedomi ? 'bezvedomi' : ''} ${b.skryty ? 'skryty' : ''} ${tazeny ? 'tazeny' : ''} ${cilTahu ? 'misto' : ''}`}
              style={{ ['--kat' as string]: b.barva, transform: tazeny ? `translateY(${tah!.dy}px)` : undefined }}
            >
              {uprava && (
                <span className="bj-uchyt" onPointerDown={(e) => zacitTah(e, b.p.id)} onPointerMove={pohyb} onPointerUp={konec} onPointerCancel={konec} aria-label={`Přetáhnout ${b.nazev}`} role="button">
                  ⋮⋮
                </span>
              )}
              <button type="button" className="bj-radek-tl" onClick={() => { if (uprava) return; pr.onVybrat(b); pr.onOtevrit(otevreny === b.p.id ? null : b.p.id); }} aria-expanded={otevreny === b.p.id} aria-current={na ? 'true' : undefined} aria-label={`${b.nazev}${na ? ', na tahu' : ''}${cil ? ', vybraný cíl' : ''}`} disabled={uprava}>
                <span className="bj-portret" aria-hidden>
                  {b.obrazek ? <img src={b.obrazek} alt="" /> : <span>{inicialy(b.nazev)}</span>}
                  {b.mrtvy && <em>☠</em>}
                </span>
                <span className="bj-radek-text">
                  <span className="bj-radek-jmeno">
                    <b>{b.nazev}</b>
                    {b.skryty && <span title="Skrytý před hráči">🙈</span>}
                  </span>
                  {pomer != null && (
                    <span className="bj-hp-lista" role="meter" aria-valuemin={0} aria-valuemax={b.hpMax ?? 0} aria-valuenow={b.hp ?? 0} aria-label="Životy">
                      <span style={{ width: `${pomer * 100}%`, background: barvaHp(pomer) }} />
                    </span>
                  )}
                  {b.stavy.length > 0 && (
                    <span className="bj-mini-stavy">
                      {b.stavy.slice(0, 5).map((s) => (
                        <i key={s.def.klic} style={{ background: s.def.barva }} title={s.def.nazev} />
                      ))}
                    </span>
                  )}
                </span>
                {!uprava && (
                  <span className="bj-radek-hp">
                    {b.hp != null ? <><b>{b.hp}</b><small>/{b.hpMax ?? '?'}</small></> : <small>—</small>}
                  </span>
                )}
              </button>
              {uprava ? (
                <span className="bj-radek-uprava">
                  <input
                    key={`${b.p.id}-${b.p.hodnota}`}
                    type="number"
                    inputMode="numeric"
                    defaultValue={b.p.hodnota}
                    aria-label={`Iniciativa: ${b.nazev}`}
                    onBlur={(e) => {
                      const v = Number(e.target.value);
                      if (Number.isFinite(v) && v !== b.p.hodnota) pr.onHodnota(b.p.id, v);
                    }}
                    onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
                  />
                  <button type="button" className="bj-ikona" onClick={() => pr.onSkryta(b.p.id)} aria-label={b.p.skryta ? 'Ukázat hráčům' : 'Skrýt před hráči'}>{b.p.skryta ? '🙈' : '👁'}</button>
                  <button type="button" className="bj-ikona nebezpecne" onClick={() => pr.onOdebrat(b.p.id)} aria-label={`Odebrat ${b.nazev}`}>✕</button>
                </span>
              ) : (
                <span className="bj-init" title="Iniciativa">{b.p.hodnota}</span>
              )}
              {!uprava && otevreny === b.p.id && (() => {
                const iSv = indexSvetla(b.t?.svetlo);
                const obr = pr.podoba(b);
                const obrNaTv = Boolean(obr && obr === pr.podobaNaTv);
                return (
                  <div className="bj-karta" ref={(el) => { if (el && el.dataset.videt !== '1') { el.dataset.videt = '1'; el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } }} aria-label={`Úpravy: ${b.nazev}`}>
                    <div className="bj-karta-hp">
                      <button type="button" className="zran" onClick={() => pr.onHp(b, 'zasah')}>− Zranit</button>
                      <button type="button" className="lec" onClick={() => pr.onHp(b, 'leceni')}>＋ Léčit</button>
                      <button type="button" onClick={() => pr.onHp(b, 'nastavit')} aria-label="Nastavit životy">HP =</button>
                    </div>
                    <div className="bj-karta-stavy">
                      {b.stavy.map((s) => (
                        <button key={s.def.klic} type="button" className={`bj-stav ${s.auto ? 'auto' : ''}`} style={{ ['--stav' as string]: s.def.barva }} onClick={() => pr.onOdebratStav(b, s.def.klic)} title="Ťukni pro odebrání">
                          {s.def.nazev} ✕
                        </button>
                      ))}
                      <button type="button" className="bj-stav pridat" onClick={() => pr.onPridatStav(b)}>＋ Stav</button>
                    </div>
                    {b.t ? (
                      <>
                        <label className="bj-karta-radek">
                          <span>💡 Světlo</span>
                          <select value={iSv} onChange={(e) => pr.onSvetlo(b, SVETLA[Number(e.target.value)]?.svetlo ?? null)}>
                            {iSv < 0 && <option value={-1}>Vlastní ({b.t.svetlo?.jasne}/{b.t.svetlo?.sere} st.)</option>}
                            {SVETLA.map((x, k) => <option key={x.nazev} value={k}>{x.nazev}{x.svetlo ? ` (${x.svetlo.jasne}+${x.svetlo.sere} st.)` : ''}</option>)}
                          </select>
                        </label>
                        <label className="bj-karta-radek">
                          <span>👁 Vidění ve tmě</span>
                          <select value={b.t.videniVeTme ?? 0} onChange={(e) => pr.onVideni(b, Number(e.target.value) || null)}>
                            {[0, 30, 60, 90, 120].concat([0, 30, 60, 90, 120].includes(b.t.videniVeTme ?? 0) ? [] : [b.t.videniVeTme ?? 0]).map((v) => <option key={v} value={v}>{v ? `${v} stop` : 'Nemá'}</option>)}
                          </select>
                        </label>
                        <div className="bj-karta-hp">
                          <button type="button" onClick={() => pr.onSkryty(b)}>{b.skryty ? '👁 Odhalit' : '🙈 Skrýt'}</button>
                          <button type="button" onClick={() => pr.onMrtvy(b)}>{b.t.mrtvy ? '♥ Oživit' : '☠ Padl'}</button>
                        </div>
                      </>
                    ) : (
                      <p className="bj-karta-pozn">Bez žetonu na mapě – světlo a stavy nejsou k dispozici.</p>
                    )}
                    {obr && (
                      <div className="bj-karta-hp">
                        <button
                          type="button"
                          className={obrNaTv ? 'zap' : ''}
                          onClick={() => pr.onPodoba(b)}
                          disabled={b.skryty && !obrNaTv}
                          aria-pressed={obrNaTv}
                          title={b.skryty && !obrNaTv ? 'Skrytý nepřítel – nejdřív ho odhal' : obrNaTv ? 'Stáhnout obrázek z TV' : 'Ukázat hráčům obrázek přes celou TV'}
                        >
                          {obrNaTv ? '📺 Skrýt z TV' : '📺 Ukázat podobu'}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })()}
              {b.hrac && b.bezvedomi && b.smrt && !uprava && (
                <span className="bj-smrt" aria-label="Záchrany proti smrti">
                  <button type="button" className="ok" onClick={() => pr.onZachrana(b, 'uspechy')} aria-label="Přidat úspěch">✓ {b.smrt.uspechy}</button>
                  <button type="button" className="ne" onClick={() => pr.onZachrana(b, 'neuspechy')} aria-label="Přidat neúspěch">✗ {b.smrt.neuspechy}</button>
                </span>
              )}
            </li>
          );
        })}
      </ol>
      <div className="bj-sloupec-pata">
        <button type="button" className="bj-tl" onClick={pr.onPridat}>＋ Přidat</button>
        {uprava && <button type="button" className="bj-tl" onClick={pr.onHoditNepratelum}>🎲 Hodit nepřátelům</button>}
      </div>
    </aside>
  );
}
