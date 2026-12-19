import { useEffect, useRef, useState } from 'react';
import Statblok from '../bestiar/Statblok';
import type { DruhHodu } from '../bestiar/Statblok';
import { inicialy, barvaHp } from '../mapa/tokeny';
import type { Odpocet, PolozkaStatbloku, PravidlaBoje, TahBoje } from '../types';
import { polickaText } from './dosah';
import { HINT_SKRYTI } from './odhaleni';
import { BARVY_KRYTU, IKONY_KRYTU, TEXT_KRYTU, type Bojovnik, type InfoCile } from './model';
import { NAZVY_MERENI, ZPUSOBY_MERENI, metryText, stopyNaMetry } from './vzdalenost';

export interface HodPj {
  id: number;
  nazev: string;
  text: string;
}

interface Props {
  aktivni: Bojovnik;
  tah: TahBoje | null;
  maxPohyb: number;
  pravidla: PravidlaBoje;
  stopyNaPole: number;
  cile: InfoCile[];
  cilId: string | null;
  odpocty: Odpocet[];
  hody: HodPj[];
  /** nastavení stránky (ne v boj.pravidla) */
  volby: { preskakovatMrtve: boolean; efektyNaTv: boolean; kameraSleduje: boolean };
  maMapu: boolean;
  onHp: () => void;
  onOdebratStav: (b: Bojovnik, klic: string) => void;
  onTah: (zmena: Partial<TahBoje>) => void;
  onPohybVycerpan: () => void;
  onVratit: () => void;
  onPravidla: (p: PravidlaBoje) => void;
  onVolby: (v: Partial<Props['volby']>) => void;
  onCil: (b: Bojovnik) => void;
  onZasah: () => void;
  onMinul: () => void;
  onLeceni: () => void;
  onStav: () => void;
  onPlosne: () => void;
  onZachrana: (b: Bojovnik, druh: 'uspechy' | 'neuspechy') => void;
  /** odhalit skrytého nepřítele (žeton na mapě i iniciativa na TV) */
  onOdhalit?: (b: Bojovnik) => void;
  /** vybraný cíl má obrázek, který jde ukázat na TV (naTv = právě tam je); null = nemá */
  podobaCile?: { naTv: boolean } | null;
  onPodobaCile?: () => void;
  onNat20: (b: Bojovnik) => void;
  onHod: (akce: PolozkaStatbloku, druh: DruhHodu) => void;
  onSmazatHody: () => void;
  /** obsah místo cílů a akcí (plošné kouzlo) */
  nahradaAkci?: React.ReactNode;
}

const POPISKY_HLIDANI: Record<PravidlaBoje['hlidatPohyb'], string> = { vypnuto: 'Vypnuto', varovat: 'Varovat', blokovat: 'Blokovat' };

/** Pravý panel: kdo je na tahu, pohyb, akce tahu, cíle a vyhodnocení (zásah / minul / léčení / stav). */
export default function PanelTahu(pr: Props) {
  const { aktivni: a, tah } = pr;
  const [nastaveni, setNastaveni] = useState(false);
  const [statblok, setStatblok] = useState(false);
  const panelRef = useRef<HTMLElement>(null);
  useEffect(() => {
    panelRef.current?.scrollTo({ top: 0 });
  }, [a.p.id, tah?.start?.x, tah?.start?.y]);
  const ujito = tah?.ujito ?? 0;
  const max = pr.maxPohyb;
  const nad = ujito > max;
  const pomer = max > 0 ? Math.min(1, ujito / max) : 0;
  const metry = (pole: number) => metryText(pole * pr.stopyNaPole);
  const cil = pr.cile.find((c) => c.b.p.id === pr.cilId) ?? null;
  const pomerHp = a.hp != null && a.hpMax ? Math.max(0, Math.min(1, a.hp / a.hpMax)) : null;
  const koncentrace = a.stavy.some((s) => s.def.klic === 'koncentrace');
  const odpoctyAktivniho = pr.odpocty.filter((o) => a.t && o.tokenId === a.t.id);

  return (
    <aside className="bj-panel" ref={panelRef} aria-label={`Na tahu: ${a.nazev}`}>
      {/* --- hlavička */}
      <section className="bjp-hlava" style={{ ['--kat' as string]: a.barva }}>
        <span className="bjp-portret" aria-hidden>{a.obrazek ? <img src={a.obrazek} alt="" /> : <span>{inicialy(a.nazev)}</span>}</span>
        <div className="bjp-jmeno">
          <small>Na tahu</small>
          <h2>{a.nazev}</h2>
          <div className="bjp-udaje">
            {a.ac != null && <span title="Obranné číslo">🛡 OČ {a.ac}</span>}
            <span title="Rychlost">🥾 {metryText(a.rychlost)} · {polickaText(Math.floor(a.rychlost / Math.max(1, pr.stopyNaPole)))}</span>
            {koncentrace && <span className="bjp-konc">◎ koncentrace</span>}
            {a.znehybnen && <span className="bjp-znehyb">⛓ nehýbe se ({a.znehybnen})</span>}
          </div>
          {a.skryty && !a.hrac && pr.onOdhalit && (
            <div className="bjp-odhalit">
              <button type="button" className="bj-tl male zlate" onClick={() => pr.onOdhalit?.(a)} title={HINT_SKRYTI}>👁 Odhalit</button>
              <small>Skrytý před hráči: na TV je „???“, dokud ho neodhalíš.</small>
            </div>
          )}
        </div>
        <button type="button" className="bjp-hp" onClick={pr.onHp} aria-label={`Životy ${a.hp ?? '?'} z ${a.hpMax ?? '?'} – upravit`}>
          <b>{a.hp ?? '—'}</b>
          <small>/ {a.hpMax ?? '?'} HP</small>
          {pomerHp != null && <i style={{ width: `${pomerHp * 100}%`, background: barvaHp(pomerHp) }} />}
        </button>
      </section>
      {a.stavy.length > 0 && (
        <div className="bjp-stavy">
          {a.stavy.map((s) => (
            <button key={s.def.klic} type="button" className={`bj-stav ${s.auto ? 'auto' : ''}`} style={{ ['--stav' as string]: s.def.barva }} onClick={() => pr.onOdebratStav(a, s.def.klic)} title="Ťukni pro odebrání">
              {s.def.nazev}
              {(() => {
                const o = odpoctyAktivniho.find((x) => x.stav === s.def.klic);
                return o ? <small> · {o.zbyva} k.</small> : null;
              })()}
              <span aria-hidden> ✕</span>
            </button>
          ))}
        </div>
      )}

      {a.hrac && (a.bezvedomi || (a.mrtvy && a.smrt)) && (
        <section className="bjp-smrt" role="alert">
          {a.mrtvy ? (
            <b>{a.nazev} zemřel.</b>
          ) : a.smrt ? (
            <>
              <div>
                <b>Záchrana proti smrti</b>
                <small>Hráč hodí d20: 10+ úspěch, 1 = dva neúspěchy, 20 = vstává s 1 HP.</small>
              </div>
              <div className="bjp-smrt-tl">
                <button type="button" className="ok" onClick={() => pr.onZachrana(a, 'uspechy')}>✓ Úspěch ({a.smrt.uspechy}/3)</button>
                <button type="button" className="ne" onClick={() => pr.onZachrana(a, 'neuspechy')}>✗ Neúspěch ({a.smrt.neuspechy}/3)</button>
                <button type="button" onClick={() => pr.onNat20(a)}>20 → 1 HP</button>
              </div>
            </>
          ) : (
            <b>{a.nazev} je stabilizovaný (0 HP).</b>
          )}
        </section>
      )}

      {/* --- pohyb */}
      {pr.maMapu && a.t && (
        <section className="bjp-sekce bjp-pohyb">
          <div className="bjp-sekce-hlava">
            <h3>Pohyb</h3>
            <button type="button" className={`bj-ikona ${nastaveni ? 'zap' : ''}`} onClick={() => setNastaveni((v) => !v)} aria-expanded={nastaveni} aria-label="Pravidla boje">⚙</button>
          </div>
          <div className={`bjp-ujito ${nad ? 'nad' : ''}`}>
            <span>
              Ušel <b>{ujito}</b> / {max} {max === 1 ? 'políčka' : 'políček'} <small>({metry(ujito)} / {metry(max)})</small>
            </span>
            <span className="bjp-zbyva">{nad ? `+${ujito - max} nad limit` : `zbývá ${polickaText(max - ujito)}`}</span>
          </div>
          <div className={`bjp-lista ${nad ? 'nad' : ''}`} role="meter" aria-valuemin={0} aria-valuemax={max} aria-valuenow={ujito} aria-label="Ušlý pohyb">
            <span style={{ width: `${pomer * 100}%` }} />
          </div>
          <div className="bjp-prepinace">
            <button type="button" className={`bj-prep ${tah?.sprint ? 'zap' : ''}`} aria-pressed={Boolean(tah?.sprint)} onClick={() => pr.onTah({ sprint: !tah?.sprint })}>🏃 Sprint ×2</button>
            <button type="button" className={`bj-prep ${tah?.obtiznyTeren ? 'zap' : ''}`} aria-pressed={Boolean(tah?.obtiznyTeren)} onClick={() => pr.onTah({ obtiznyTeren: !tah?.obtiznyTeren })}>🪨 Obtížný terén</button>
            <button type="button" className="bj-prep" onClick={pr.onVratit} disabled={!tah?.start || (ujito === 0 && (tah.trasa.length ?? 0) <= 1)}>↺ Vrátit na začátek</button>
          </div>
          {nastaveni && (
            <div className="bjp-nastaveni">
              <div className="bjp-radek">
                <span>Měření</span>
                <select className="bj-vyber-mereni" value={pr.pravidla.diagonaly} onChange={(e) => pr.onPravidla({ ...pr.pravidla, diagonaly: e.target.value as typeof pr.pravidla.diagonaly })} aria-label="Měření vzdáleností">
                  {ZPUSOBY_MERENI.map((d) => <option key={d} value={d}>{NAZVY_MERENI[d]}</option>)}
                </select>
              </div>
              <div className="bjp-radek">
                <span>Hlídání pohybu</span>
                <div className="bj-segment">
                  {(['vypnuto', 'varovat', 'blokovat'] as const).map((h) => (
                    <button key={h} type="button" className={pr.pravidla.hlidatPohyb === h ? 'zap' : ''} onClick={() => pr.onPravidla({ ...pr.pravidla, hlidatPohyb: h })}>{POPISKY_HLIDANI[h]}</button>
                  ))}
                </div>
              </div>
              <label className="bjs-check"><input type="checkbox" checked={pr.pravidla.hraciJenNaTahu} onChange={(e) => pr.onPravidla({ ...pr.pravidla, hraciJenNaTahu: e.target.checked })} /><span>Hráči hýbou žetonem jen na svém tahu</span></label>
              <label className="bjs-check"><input type="checkbox" checked={pr.pravidla.ukazatDosahNaTv} onChange={(e) => pr.onPravidla({ ...pr.pravidla, ukazatDosahNaTv: e.target.checked })} /><span>Ukazovat dosah pohybu na TV</span></label>
              <label className="bjs-check"><input type="checkbox" checked={pr.volby.kameraSleduje} onChange={(e) => pr.onVolby({ kameraSleduje: e.target.checked })} /><span>TV kamera sleduje, kdo je na tahu</span></label>
              <label className="bjs-check"><input type="checkbox" checked={pr.volby.preskakovatMrtve} onChange={(e) => pr.onVolby({ preskakovatMrtve: e.target.checked })} /><span>Přeskakovat padlé nepřátele</span></label>
              <label className="bjs-check"><input type="checkbox" checked={pr.volby.efektyNaTv} onChange={(e) => pr.onVolby({ efektyNaTv: e.target.checked })} /><span>Efekty na TV (zásah, léčení, kouzlo, máchnutí)</span></label>
            </div>
          )}
        </section>
      )}

      {/* --- akce tahu */}
      <section className="bjp-akce-tahu" aria-label="Akce tahu">
        {([['akce', 'Akce'], ['bonusova', 'Bonusová'], ['reakce', 'Reakce']] as const).map(([k, n]) => (
          <button key={k} type="button" className={`bj-cip ${tah?.[k] ? 'pouzito' : ''}`} aria-pressed={Boolean(tah?.[k])} onClick={() => pr.onTah({ [k]: !tah?.[k] })}>
            {tah?.[k] ? '✓ ' : ''}{n}
          </button>
        ))}
        <button type="button" className={`bj-cip ${ujito >= max && max > 0 ? 'pouzito' : ''}`} onClick={pr.onPohybVycerpan} disabled={!pr.maMapu || !a.t}>
          {ujito >= max && max > 0 ? '✓ ' : ''}Pohyb
        </button>
      </section>

      {pr.nahradaAkci ?? (
        <>
          {/* --- cíle */}
          <section className="bjp-sekce">
            <div className="bjp-sekce-hlava">
              <h3>Cíle</h3>
              <small>{cil ? `vybráno: ${cil.b.nazev}` : 'ťukni na cíl (i na mapě)'}</small>
            </div>
            <ul className="bjp-cile">
              {pr.cile.length === 0 && <li className="bj-prazdno">Nikdo další v boji.</li>}
              {pr.cile.map((c) => {
                const vybrany = c.b.p.id === pr.cilId;
                const pomerC = c.b.hp != null && c.b.hpMax ? Math.max(0, Math.min(1, c.b.hp / c.b.hpMax)) : null;
                return (
                  <li key={c.b.p.id}>
                    <button type="button" className={`bjp-cil ${vybrany ? 'vybrany' : ''} ${c.b.mrtvy ? 'mrtvy' : ''}`} onClick={() => pr.onCil(c.b)} aria-pressed={vybrany} style={{ ['--kat' as string]: c.b.barva }}>
                      <span className="bjp-cil-jmeno">
                        <b>{c.b.nazev}</b>
                        {pomerC != null && (
                          <span className="bj-hp-lista"><span style={{ width: `${pomerC * 100}%`, background: barvaHp(pomerC) }} /></span>
                        )}
                      </span>
                      <span className="bjp-cil-hp">{c.b.hp != null ? `${c.b.hp}/${c.b.hpMax ?? '?'}` : ''}{c.b.ac != null ? <small> · OČ {c.b.ac}</small> : null}</span>
                      {c.vzdalenost != null ? (
                        <span className="bjp-cil-vzd">
                          {c.naDosah ? <b className="bjp-dosah">⚔ na dosah</b> : <>{c.vzdalenost} {c.vzdalenost === 1 ? 'pole' : c.vzdalenost <= 4 ? 'pole' : 'polí'} · {String(stopyNaMetry(c.vzdalenost * pr.stopyNaPole)).replace('.', ',')} m</>}
                        </span>
                      ) : <span className="bjp-cil-vzd">—</span>}
                      <span className="bjp-cil-kryt" style={{ color: BARVY_KRYTU[c.kryt] }} title={TEXT_KRYTU[c.kryt]}>
                        {IKONY_KRYTU[c.kryt]} <small>{TEXT_KRYTU[c.kryt]}</small>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>

          {/* --- vyhodnocení */}
          <section className="bjp-sekce bjp-vyhodnoceni">
            <div className="bjp-sekce-hlava">
              <h3>Vyhodnocení</h3>
              <small>{cil ? `${a.nazev} → ${cil.b.nazev}` : 'nejdřív vyber cíl'}</small>
            </div>
            <div className="bjp-akce">
              <button type="button" className="bj-akce zasah" onClick={pr.onZasah} disabled={!cil}>⚔ Zásah</button>
              <button type="button" className="bj-akce minul" onClick={pr.onMinul} disabled={!cil}>✕ Minul</button>
              <button type="button" className="bj-akce leceni" onClick={pr.onLeceni} disabled={!cil}>✚ Léčení</button>
              <button type="button" className="bj-akce stav" onClick={pr.onStav} disabled={!cil}>✦ Stav / kouzlo</button>
            </div>
            {cil && cil.b.skryty && !cil.b.hrac && pr.onOdhalit && (
              <button type="button" className="bj-tl siroke" onClick={() => pr.onOdhalit?.(cil.b)} title={HINT_SKRYTI}>👁 Odhalit: {cil.b.nazev}</button>
            )}
            {cil && pr.podobaCile && pr.onPodobaCile && (
              <button
                type="button"
                className={`bj-tl siroke ${pr.podobaCile.naTv ? 'zap' : ''}`}
                onClick={pr.onPodobaCile}
                disabled={cil.b.skryty && !pr.podobaCile.naTv}
                aria-pressed={pr.podobaCile.naTv}
                title={cil.b.skryty && !pr.podobaCile.naTv ? 'Skrytý nepřítel – nejdřív ho odhal' : undefined}
              >
                {pr.podobaCile.naTv ? `📺 Skrýt z TV: ${cil.b.nazev}` : `📺 Ukázat podobu: ${cil.b.nazev}`}
              </button>
            )}
            <button type="button" className="bj-tl siroke" onClick={pr.onPlosne} disabled={!pr.maMapu}>💥 Plošné kouzlo (šablona)</button>
          </section>
        </>
      )}

      {/* --- statblok nepřítele */}
      {a.n && (
        <section className="bjp-sekce">
          <button type="button" className="bjp-rozbalit" onClick={() => setStatblok((v) => !v)} aria-expanded={statblok}>
            {statblok ? '▾' : '▸'} Statblok: {a.n.nazev}
          </button>
          {pr.hody.length > 0 && (
            <div className="bjp-hody" aria-live="polite">
              <div className="bjp-sekce-hlava"><small>Hody jen pro tebe (nic se nepoužije samo)</small><button type="button" className="bj-ikona" onClick={pr.onSmazatHody} aria-label="Smazat hody">✕</button></div>
              {pr.hody.slice(0, 4).map((h) => (
                <div key={h.id} className="bjp-hod"><b>{h.nazev}</b> {h.text}</div>
              ))}
            </div>
          )}
          {statblok && <Statblok staty={a.n.staty} kompaktni onHod={pr.onHod} />}
        </section>
      )}
    </aside>
  );
}
