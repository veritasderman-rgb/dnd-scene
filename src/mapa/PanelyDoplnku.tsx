import { useEffect, useState } from 'react';
import Tip from '../spolecne/Tip';
import { STAVY_ZETONU } from '../types';
import type { DoplnkyMapy, Mapa, SablonaDosahu, Token, TrasaMapy } from '../types';
import { Ikona } from './Ikony';
import { CisloVstup, Prepinac } from './Ovladani';
import type { NovaSablona, Nastroj } from './PlatnoEditoru';
import { barvaHp, inicialy } from './tokeny';
import {
  BARVA_TRASY,
  BARVY_SABLON,
  NAZVY_TVARU,
  PRAVIDLO_ZASAHU,
  PRESETY_SABLON,
  TEMPA,
  delkaTrasyPx,
  milNaPole,
  popisVelikosti,
  textCesty,
  textDni,
  textMil,
} from './doplnky';
import type { TvarSablony } from './doplnky';

const TVARY: { tvar: TvarSablony; ikona: string; text: string }[] = [
  { tvar: 'kruh', ikona: 'kruh', text: 'Kruh' },
  { tvar: 'kuzel', ikona: 'kuzel', text: 'Kužel' },
  { tvar: 'cara', ikona: 'cara', text: 'Čára' },
  { tvar: 'ctverec', ikona: 'krychle', text: 'Krychle' },
];

const VYCHOZI_VELIKOST: Record<TvarSablony, number> = { kruh: 20, kuzel: 15, cara: 30, ctverec: 10 };

function zetonu(n: number) {
  return n === 1 ? 'žeton' : n >= 2 && n <= 4 ? 'žetony' : 'žetonů';
}

function Barvy({ hodnota, barvy, onZmena }: { hodnota: string; barvy: string[]; onZmena: (b: string, plynule?: boolean) => void }) {
  return (
    <div className="me-barvy male">
      {barvy.map((b) => (
        <button key={b} type="button" className={hodnota.toLowerCase() === b ? 'aktivni' : ''} style={{ background: b }} onClick={() => onZmena(b)} title={b} />
      ))}
      <input type="color" value={hodnota.length === 7 ? hodnota : '#ef4444'} onChange={(e) => onZmena(e.target.value, true)} title="Vlastní barva" />
    </div>
  );
}

/* ------------------------------------------------------------------ šablony dosahu */

export interface PropsDosahu {
  mapa: Mapa;
  nastroj: Nastroj;
  onNastroj: (n: Nastroj) => void;
  novaSablona: NovaSablona;
  onNovaSablona: (n: NovaSablona) => void;
  vybranaSablona: SablonaDosahu | null;
  onVybratSablonu: (id: string | null) => void;
  onUpravitSablonu: (s: SablonaDosahu, plynule?: boolean) => void;
  onSmazatSablonu: (id: string) => void;
  onSmazatVsechnySablony: () => void;
  /** žetony zasažené vybranou šablonou */
  zasazene: Token[];
  /** hromadné zranění: id žetonu → kolik HP odečíst */
  onHromadneZraneni: (zraneni: { id: string; hp: number }[]) => void;
  onHromadnyStav: (ids: string[], stav: string) => void;
}

export function PanelDosahu(p: PropsDosahu) {
  const n = p.novaSablona;
  const aktivni = p.nastroj === 'dosah';
  const sablony = p.mapa.doplnky.sablony;
  const vs = p.vybranaSablona;
  const vybratTvar = (tvar: TvarSablony) => {
    p.onNovaSablona({ ...n, tvar, velikost: n.pevna || n.tvar !== tvar ? VYCHOZI_VELIKOST[tvar] : n.velikost, sirka: tvar === 'cara' ? n.sirka ?? 5 : undefined, nazev: '', pevna: false });
    p.onNastroj('dosah');
  };
  return (
    <div className="me-panel">
      <button type="button" className={`me-tl siroke ${aktivni ? 'aktivni' : 'zlate'}`} onClick={() => p.onNastroj(aktivni ? 'vyber' : 'dosah')}>
        <Ikona jmeno="dosah" velikost={16} /> {aktivni ? 'Kladu šablony… (Esc ukončí)' : 'Klást šablony (A)'}
      </button>

      <h4 className="me-podnadpis">
        Nová šablona
        <Tip nadpis="Šablony dosahu">Barevná oblast kouzla (koule, kužel, čára, krychle) ve stopách. Ukáže, které žetony zasáhne. Klik = počátek, tažení = směr a velikost. Předvolby níže znají běžná kouzla.</Tip>
      </h4>
      <div className="me-segment male ctyri me-tvary">
        {TVARY.map((t) => (
          <button key={t.tvar} type="button" className={!n.pevna && n.tvar === t.tvar ? 'aktivni' : ''} onClick={() => vybratTvar(t.tvar)} title={NAZVY_TVARU[t.tvar]}>
            <Ikona jmeno={t.ikona} velikost={14} />
            {t.text}
          </button>
        ))}
      </div>
      <div className="me-svetlo-cisla">
        <label>
          <span>{n.tvar === 'kruh' ? 'Poloměr' : n.tvar === 'ctverec' ? 'Strana' : 'Délka'}</span>
          <CisloVstup hodnota={n.velikost} min={1} max={2000} krok={5} sirka={64} onZmena={(v) => v && p.onNovaSablona({ ...n, velikost: v })} />
        </label>
        {n.tvar === 'cara' && (
          <label>
            <span>Šířka</span>
            <CisloVstup hodnota={n.sirka ?? 5} min={1} max={500} krok={5} sirka={58} onZmena={(v) => v && p.onNovaSablona({ ...n, sirka: v })} />
          </label>
        )}
        <span className="me-jednotka">ft</span>
      </div>
      <div className="me-pole radek">
        <span>Barva</span>
        <Barvy hodnota={n.barva} barvy={BARVY_SABLON} onZmena={(b) => p.onNovaSablona({ ...n, barva: b })} />
      </div>
      <Prepinac zapnuto={n.verejna} onZmena={(v) => p.onNovaSablona({ ...n, verejna: v })} popisek="Nové šablony vidí hráči" napoveda="Skryté šablony vidíš jen ty v editoru (čárkovaný obrys)." />
      <p className="me-napoveda">
        {n.pevna
          ? `Předvolba „${n.nazev}“: klikni na počátek, tažením natočíš směr. Velikost je pevná.`
          : 'Klikni na počátek a táhni – tažení určí směr i velikost (po 5 ft, Alt = po 1 ft, Shift = úhel po 15°). Krychle se natáčí po 90°.'}
      </p>

      <h4 className="me-podnadpis">Předvolby kouzel</h4>
      <div className="me-presety">
        {PRESETY_SABLON.map((x) => (
          <button
            key={x.nazev}
            type="button"
            className={`me-preset ${n.pevna && n.nazev === x.nazev ? 'aktivni' : ''}`}
            onClick={() => {
              p.onNovaSablona({ tvar: x.tvar, velikost: x.velikost, sirka: x.sirka, barva: x.barva, nazev: x.nazev, verejna: n.verejna, pevna: true });
              p.onNastroj('dosah');
            }}
            title={`${NAZVY_TVARU[x.tvar]} · ${popisVelikosti(x)}`}
          >
            <i style={{ background: x.barva }} />
            {x.nazev}
          </button>
        ))}
      </div>

      {vs && <UpravaSablony key={vs.id} {...p} s={vs} />}

      <h4 className="me-podnadpis">Šablony na mapě ({sablony.length})</h4>
      {sablony.length === 0 ? (
        <p className="me-odpocty-prazdne">Zatím žádná šablona.</p>
      ) : (
        <div className="me-seznam-sablon">
          {sablony.map((s) => (
            <div key={s.id} className={`me-sablona ${vs?.id === s.id ? 'aktivni' : ''}`} onClick={() => p.onVybratSablonu(s.id)}>
              <i style={{ background: s.barva }} />
              <span className="me-odpocet-text">
                <b>{s.nazev || NAZVY_TVARU[s.tvar]}</b>
                <small>
                  {NAZVY_TVARU[s.tvar]} · {popisVelikosti(s)}
                </small>
              </span>
              <button
                type="button"
                className="me-ikona-tl"
                title={s.verejna ? 'Vidí ji hráči – kliknutím skryješ' : 'Skrytá před hráči – kliknutím ukážeš'}
                onClick={(e) => {
                  e.stopPropagation();
                  p.onUpravitSablonu({ ...s, verejna: !s.verejna });
                }}
              >
                <Ikona jmeno={s.verejna ? 'oko' : 'okoPreskrtnute'} velikost={14} />
              </button>
              <button
                type="button"
                className="me-ikona-tl"
                title="Smazat šablonu"
                onClick={(e) => {
                  e.stopPropagation();
                  p.onSmazatSablonu(s.id);
                }}
              >
                <Ikona jmeno="kos" velikost={14} />
              </button>
            </div>
          ))}
          {sablony.length > 1 && (
            <button type="button" className="me-tl male nebezpecne" onClick={p.onSmazatVsechnySablony}>
              <Ikona jmeno="kos" velikost={14} /> Smazat všechny šablony
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function UpravaSablony(p: PropsDosahu & { s: SablonaDosahu }) {
  const s = p.s;
  const u = (z: Partial<SablonaDosahu>, plynule?: boolean) => p.onUpravitSablonu({ ...s, ...z }, plynule);
  const stupne = (Math.round((s.uhel * 180) / Math.PI) % 360 + 360) % 360;
  return (
    <div className="me-vybrana-sablona">
      <div className="me-zeton-hlava">
        <span className="me-sablona-ikona" style={{ borderColor: s.barva, color: s.barva }}>
          <Ikona jmeno={TVARY.find((t) => t.tvar === s.tvar)?.ikona ?? 'dosah'} velikost={18} />
        </span>
        <input className="me-vstup me-zeton-jmeno" value={s.nazev} onChange={(e) => u({ nazev: e.target.value }, true)} placeholder="Název (např. Ohnivá koule)" aria-label="Název šablony" />
      </div>
      <div className="me-segment male ctyri">
        {TVARY.map((t) => (
          <button key={t.tvar} type="button" className={s.tvar === t.tvar ? 'aktivni' : ''} onClick={() => u({ tvar: t.tvar, sirka: t.tvar === 'cara' ? s.sirka ?? 5 : undefined })} title={NAZVY_TVARU[t.tvar]}>
            {t.text}
          </button>
        ))}
      </div>
      <div className="me-svetlo-cisla">
        <label>
          <span>{s.tvar === 'kruh' ? 'Poloměr' : s.tvar === 'ctverec' ? 'Strana' : 'Délka'}</span>
          <CisloVstup hodnota={s.velikost} min={1} max={2000} krok={5} sirka={62} onZmena={(v) => v && u({ velikost: v }, true)} />
        </label>
        {s.tvar === 'cara' && (
          <label>
            <span>Šířka</span>
            <CisloVstup hodnota={s.sirka ?? 5} min={1} max={500} krok={5} sirka={56} onZmena={(v) => v && u({ sirka: v }, true)} />
          </label>
        )}
        {s.tvar !== 'kruh' && (
          <label>
            <span>Úhel</span>
            <CisloVstup hodnota={stupne} min={-360} max={720} krok={15} sirka={58} onZmena={(v) => v != null && u({ uhel: (v * Math.PI) / 180 }, true)} />
          </label>
        )}
      </div>
      <div className="me-pole radek">
        <span>Barva</span>
        <Barvy hodnota={s.barva} barvy={BARVY_SABLON} onZmena={(b, plynule) => u({ barva: b }, plynule)} />
      </div>
      <Prepinac zapnuto={s.verejna} onZmena={(v) => u({ verejna: v })} popisek="Vidí ji hráči (TV, mobily)" />
      <Zasazeni {...p} />
      <button type="button" className="me-tl nebezpecne" onClick={() => p.onSmazatSablonu(s.id)}>
        <Ikona jmeno="kos" velikost={15} /> Smazat šablonu (Delete)
      </button>
    </div>
  );
}

function Zasazeni(p: PropsDosahu & { s: SablonaDosahu }) {
  const [vynechane, setVynechane] = useState<Set<string>>(new Set());
  const [uspeli, setUspeli] = useState<Set<string>>(new Set());
  const [rezim, setRezim] = useState<null | 'zraneni' | 'stav'>(null);
  const [zraneni, setZraneni] = useState('');
  const [polovina, setPolovina] = useState(true);
  const [stav, setStav] = useState('');
  // nový výběr šablony = nový zásah
  useEffect(() => {
    setVynechane(new Set());
    setUspeli(new Set());
    setRezim(null);
  }, [p.s.id]);

  const tokeny = p.zasazene;
  const vybrane = tokeny.filter((t) => !vynechane.has(t.id));
  const cislo = Math.abs(Math.floor(Number(zraneni.replace(',', '.'))));
  const kolik = (t: Token) => (uspeli.has(t.id) ? (polovina ? Math.floor(cislo / 2) : 0) : cislo);
  const prepnout = (mn: Set<string>, nastav: (s: Set<string>) => void, id: string) => {
    const n = new Set(mn);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    nastav(n);
  };

  return (
    <div className="me-zasazeni">
      <div className="me-zasazeni-hlava">
        <b>
          Zasaženo: {tokeny.length} {zetonu(tokeny.length)}
        </b>
        <span className="me-info" title={PRAVIDLO_ZASAHU} aria-label={PRAVIDLO_ZASAHU}>
          ?
        </span>
      </div>
      {tokeny.length === 0 ? (
        <p className="me-odpocty-prazdne">V oblasti není žádný živý žeton.</p>
      ) : (
        <>
          <ul className="me-zasazene">
            {tokeny.map((t) => {
              const pomer = t.hp != null && t.hpMax ? Math.max(0, Math.min(1, t.hp / t.hpMax)) : null;
              const vyn = vynechane.has(t.id);
              return (
                <li key={t.id} className={vyn ? 'vynechany' : ''}>
                  <label className="me-zaskrt" title="Zahrnout do zásahu">
                    <input type="checkbox" checked={!vyn} onChange={() => prepnout(vynechane, setVynechane, t.id)} />
                  </label>
                  <span className="me-mini-zeton" style={{ borderColor: t.barva }}>
                    {t.obrazek ? <img src={t.obrazek} alt="" /> : inicialy(t.nazev)}
                  </span>
                  <span className="me-zasazeny-text">
                    <b>{t.nazev || 'Žeton'}</b>
                    <small>
                      {t.hp != null ? (
                        <>
                          <i className="me-hp-tecka" style={{ background: pomer != null ? barvaHp(pomer) : '#9ca3af' }} />
                          {t.hp}
                          {t.hpMax ? ` / ${t.hpMax}` : ''} HP
                        </>
                      ) : (
                        'bez HP'
                      )}
                      {t.skryty ? ' · skrytý' : ''}
                      {rezim === 'zraneni' && cislo > 0 && !vyn && t.hp != null ? ` → −${kolik(t)}` : ''}
                    </small>
                  </span>
                  <label className={`me-zachrana ${uspeli.has(t.id) ? 'zap' : ''}`} title="Uspěl v záchranném hodu">
                    <input type="checkbox" checked={uspeli.has(t.id)} disabled={vyn} onChange={() => prepnout(uspeli, setUspeli, t.id)} />
                    uspěl
                  </label>
                </li>
              );
            })}
          </ul>
          <div className="me-mrizka-tl">
            <button type="button" className={`me-tl ${rezim === 'zraneni' ? 'aktivni' : ''}`} onClick={() => setRezim(rezim === 'zraneni' ? null : 'zraneni')} disabled={!vybrane.length}>
              <Ikona jmeno="srdce" velikost={15} /> Zásah všem…
            </button>
            <button type="button" className={`me-tl ${rezim === 'stav' ? 'aktivni' : ''}`} onClick={() => setRezim(rezim === 'stav' ? null : 'stav')} disabled={!vybrane.length}>
              <Ikona jmeno="stavy" velikost={15} /> Přidat stav…
            </button>
          </div>
          {rezim === 'zraneni' && (
            <form
              className="me-hromadne"
              onSubmit={(e) => {
                e.preventDefault();
                if (!cislo) return;
                p.onHromadneZraneni(vybrane.filter((t) => t.hp != null).map((t) => ({ id: t.id, hp: kolik(t) })));
                setZraneni('');
                setUspeli(new Set());
                setRezim(null);
              }}
            >
              <div className="me-hp-radek">
                <input
                  className="me-vstup cislo"
                  style={{ width: 80 }}
                  inputMode="numeric"
                  placeholder="např. 28"
                  value={zraneni}
                  onChange={(e) => setZraneni(e.target.value.replace(/[^\d]/g, ''))}
                  aria-label="Zranění"
                  autoFocus
                />
                <span className="me-jednotka">HP</span>
                <button type="submit" className="me-tl male zraneni" disabled={!cislo || !vybrane.some((t) => t.hp != null)}>
                  Zranit {vybrane.filter((t) => t.hp != null).length}
                </button>
              </div>
              <Prepinac zapnuto={polovina} onZmena={setPolovina} popisek="Poloviční při úspěchu" napoveda="Kdo uspěl v záchraně, dostane polovinu (zaokrouhleno dolů); jinak nic." />
            </form>
          )}
          {rezim === 'stav' && (
            <form
              className="me-hromadne"
              onSubmit={(e) => {
                e.preventDefault();
                if (!stav) return;
                const cil = vybrane.filter((t) => !uspeli.has(t.id));
                p.onHromadnyStav(cil.map((t) => t.id), stav);
                setStav('');
                setRezim(null);
              }}
            >
              <select className="me-vstup" value={stav} onChange={(e) => setStav(e.target.value)} aria-label="Stav">
                <option value="">— vyber stav —</option>
                {STAVY_ZETONU.map((x) => (
                  <option key={x.klic} value={x.klic}>
                    {x.nazev}
                  </option>
                ))}
              </select>
              <button type="submit" className="me-tl male zlate" disabled={!stav || !vybrane.some((t) => !uspeli.has(t.id))}>
                Přidat {vybrane.filter((t) => !uspeli.has(t.id)).length} {zetonu(vybrane.filter((t) => !uspeli.has(t.id)).length)}
              </button>
              <p className="me-napoveda">Stav dostanou zahrnuté žetony, které neuspěly v záchraně.</p>
            </form>
          )}
        </>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ mapa světa a trasa */

export interface PropsSveta {
  mapa: Mapa;
  nastroj: Nastroj;
  onNastroj: (n: Nastroj) => void;
  onSvet: (zapnuto: boolean) => void;
  onDoplnky: (d: DoplnkyMapy, plynule?: boolean) => void;
  vybranyBodTrasy: number | null;
  onVybratBodTrasy: (i: number | null) => void;
  onTrasa: (t: TrasaMapy | null, plynule?: boolean) => void;
  onUkazatBod: (x: number, y: number) => void;
}

export function PanelSveta(p: PropsSveta) {
  const d = p.mapa.doplnky;
  const m = p.mapa.mrizka;
  const t = d.trasa;
  const mil = milNaPole(d);
  const delka = d.svet ? (delkaTrasyPx(t) / m.velikost) * mil : 0;
  const tl = (n: Nastroj, ikona: string, text: string, klavesa: string) => (
    <button type="button" className={`me-nastroj-tl ${p.nastroj === n ? 'aktivni' : ''}`} onClick={() => p.onNastroj(p.nastroj === n ? 'vyber' : n)} title={`${text} (${klavesa})`}>
      <Ikona jmeno={ikona} velikost={18} />
      <span>{text}</span>
      <kbd>{klavesa}</kbd>
    </button>
  );
  const upravitBod = (i: number, z: Partial<TrasaMapy['body'][number]>) => {
    if (!t) return;
    p.onTrasa({ ...t, body: t.body.map((b, j) => (j === i ? { ...b, ...z } : b)) }, true);
  };
  return (
    <div className="me-panel">
      <Prepinac zapnuto={d.svet} onZmena={p.onSvet} popisek="Mapa světa / regionu" napoveda="Pravítko měří v mílích a dnech cesty, mřížka se skryje, trasa družiny se kreslí jako cesta na mapě." />
      {d.svet ? (
        <>
          <label className="me-pole radek">
            <span>
              Měřítko: mil na políčko
              <Tip nadpis="Mil na políčko">Kolik mil cesty odpovídá jednomu políčku mřížky. Podle toho pravítko spočítá vzdálenost a dny cesty.</Tip>
            </span>
            <CisloVstup hodnota={mil} min={0.1} max={1000} krok={1} sirka={68} onZmena={(v) => v && p.onDoplnky({ ...d, milNaPole: v }, true)} />
          </label>
          <p className="me-napoveda">
            Políčko = {m.velikost.toLocaleString('cs-CZ', { maximumFractionDigits: 1 })} px · mapa ≈ {textMil((p.mapa.podklad.sirka / m.velikost) * mil)} na šířku. Velikost políčka
            sladíš s měřítkem mapy v záložce Mřížka (kalibrace podle měřítka).
          </p>
          <div className="me-tempa">
            {TEMPA.map((x) => (
              <span key={x.klic} className={x.klic === 'normalni' ? 'zlate' : ''}>
                <b>{x.nazev}</b>
                <small>{x.mil} mil / den</small>
              </span>
            ))}
          </div>
          <p className="me-napoveda">Navštívená místa odkrývej štětcem mlhy.</p>
        </>
      ) : (
        <p className="me-napoveda">Zapni u mapy kontinentu nebo regionu – pravítko pak ukáže míle a dny cesty podle tempa D&amp;D 2024 a mřížka se schová.</p>
      )}

      <div className="me-nastroje">
        {tl('trasa', 'trasa', 'Trasa', 'C')}
        {tl('pravitko', 'pravitko', 'Pravítko', 'M')}
      </div>

      <h4 className="me-podnadpis">Trasa družiny</h4>
      <p className="me-napoveda">Kliknutím nástrojem Trasa přidáš zastávku na konec, táhnutím zastávku posuneš. Delete smaže vybranou zastávku.</p>
      {t && t.body.length > 0 ? (
        <>
          <div className="me-pole radek">
            <span>Barva</span>
            <Barvy hodnota={t.barva} barvy={[BARVA_TRASY, '#f97316', '#ef4444', '#38bdf8', '#e5e7eb']} onZmena={(b, plynule) => p.onTrasa({ ...t, barva: b }, plynule)} />
          </div>
          <Prepinac zapnuto={t.verejna} onZmena={(v) => p.onTrasa({ ...t, verejna: v })} popisek="Trasu vidí hráči (TV, mobily)" />
          {d.svet && t.body.length > 1 && (
            <p className="me-trasa-delka">
              <b>{textMil(delka)}</b> · {textCesty(delka)}
              <small>
                pomalým tempem {textDni(delka / 18)} · rychlým {textDni(delka / 30)}
              </small>
            </p>
          )}
          <ol className="me-zastavky">
            {t.body.map((b, i) => (
              <li key={i} className={p.vybranyBodTrasy === i ? 'aktivni' : ''} onClick={() => p.onVybratBodTrasy(i)}>
                <button
                  type="button"
                  className="me-zastavka-cislo"
                  title="Ukázat na mapě"
                  onClick={(e) => {
                    e.stopPropagation();
                    p.onVybratBodTrasy(i);
                    p.onUkazatBod(b.x, b.y);
                  }}
                >
                  {i + 1}
                </button>
                <span className="me-zastavka-pole">
                  <input className="me-vstup" value={b.popis} placeholder={i === 0 ? 'Odkud (např. Neverwinter)' : 'Zastávka'} maxLength={80} onChange={(e) => upravitBod(i, { popis: e.target.value })} aria-label={`Popis zastávky ${i + 1}`} />
                  <input className="me-vstup male" value={b.den ?? ''} placeholder="Herní datum (nepovinné)" maxLength={60} onChange={(e) => upravitBod(i, { den: e.target.value || undefined })} aria-label={`Datum zastávky ${i + 1}`} />
                </span>
                <button
                  type="button"
                  className="me-ikona-tl"
                  title="Smazat zastávku"
                  onClick={(e) => {
                    e.stopPropagation();
                    const body = t.body.filter((_, j) => j !== i);
                    p.onTrasa(body.length ? { ...t, body } : null);
                    p.onVybratBodTrasy(null);
                  }}
                >
                  <Ikona jmeno="kos" velikost={14} />
                </button>
              </li>
            ))}
          </ol>
          <button type="button" className="me-tl nebezpecne" onClick={() => p.onTrasa(null)}>
            <Ikona jmeno="kos" velikost={15} /> Smazat celou trasu
          </button>
        </>
      ) : (
        <p className="me-odpocty-prazdne">Trasa zatím nemá žádnou zastávku.</p>
      )}
    </div>
  );
}
