import { useState } from 'react';
import Tip from '../spolecne/Tip';
import { CisloVstup, Posuvnik, Prepinac } from './Ovladani';
import { STAVY_ZETONU, meritkoZetonu } from '../types';
import type { Dynamika, KategorieZetonu, Mapa, Mrizka, Nepritel, Odpocet, PolozkaStatbloku, Stena, Token, Ucastnik, Zeton } from '../types';
import { Ikona } from './Ikony';
import type { Nastroj } from './PlatnoEditoru';
import { BARVY_KATEGORII, KATEGORIE, NAZVY_KATEGORII_JEDN, barvaHp, inicialy } from './tokeny';
import { prepnoutStav, vycistitPotlaceni } from './stavy';
import { CipyStavu } from './StavyUi';
import { PanelDosahu, PanelSveta } from './PanelyDoplnku';
import type { PropsDosahu, PropsSveta } from './PanelyDoplnku';
import { PanelAtmosfery } from './PanelAtmosfery';
import type { PropsAtmosfery } from './PanelAtmosfery';
import Statblok from '../bestiar/Statblok';
import type { DruhHodu } from '../bestiar/Statblok';
import { akceKHodu, crText, textModifikatoru } from '../bestiar';

export type Zalozka = 'zeton' | 'mrizka' | 'mlha' | 'vyhled' | 'dosah' | 'svet' | 'efekty';

export { SVETLA } from './svetla';
import { SVETLA } from './svetla';
const cz = (v: number) => v.toLocaleString('cs-CZ', { maximumFractionDigits: 1 });
export const MAX_TAHU = 600;

/* ------------------------------------------------------------------ inspektor */

type PropsDoplnku = Omit<PropsDosahu, 'mapa' | 'nastroj' | 'onNastroj'> &
  Omit<PropsSveta, 'mapa' | 'nastroj' | 'onNastroj'> &
  Omit<PropsAtmosfery, 'mapa' | 'nastroj' | 'onNastroj' | 'onDoplnky' | 'onUkazatBod'>;

interface Props extends PropsDoplnku {
  zalozka: Zalozka;
  onZalozka: (z: Zalozka) => void;
  mapa: Mapa;
  vybrane: Token[];
  zetony: Zeton[];
  nastroj: Nastroj;
  onNastroj: (n: Nastroj) => void;
  polomer: number;
  onPolomer: (v: number) => void;
  kalibracePolicek: number;
  onKalibracePolicek: (v: number) => void;
  /** úprava vybraných žetonů; plynule = psaní/tažení (bez historie, uložení s prodlevou) */
  onUpravit: (fn: (t: Token) => Token, plynule?: boolean) => void;
  /** otevře tvůrce žetonu: vlastní fotka pro vybrané žetony */
  onVlastniFotka: () => void;
  onSmazatVybrane: () => void;
  onDuplikovat: () => void;
  onMrizka: (m: Mrizka, plynule?: boolean) => void;
  onMlhaZapnuta: (v: boolean) => void;
  onOdkrytVse: () => void;
  onZakrytVse: () => void;
  onZpet: () => void;
  lzeZpet: boolean;
  /* nepřátelé a iniciativa */
  nepratele: Nepritel[];
  onHod: (t: Token, akce: PolozkaStatbloku, druh: DruhHodu) => void;
  onDoIniciativy: () => void;
  /** id žetonů, které už v iniciativě jsou */
  vIniciative: ReadonlySet<string>;
  /* dynamická mlha */
  vybranaStena: Stena | null;
  onDynamika: (d: Dynamika) => void;
  onUpravitStenu: (s: Stena) => void;
  onSmazatStenu: () => void;
  onSmazatVsechnySteny: () => void;
  nahledHracu: boolean;
  onNahledHracu: (v: boolean) => void;
  /* hráči a odpočty */
  hraci: Ucastnik[];
  onNactiHrace: () => void;
  odpocty: Odpocet[];
  onPridatOdpocet: (t: Token, nazev: string, kola: number, stav: string | null) => void;
  onSmazatOdpocet: (id: string) => void;
  /* patra */
  /** přesun vybraných žetonů na jiné patro (jen když má mapa další patra) */
  onPresunoutDoPatra?: () => void;
}

export default function Inspektor(p: Props) {
  return (
    <aside className="me-pravy">
      <div className="me-zalozky" role="tablist">
        {(
          [
            ['zeton', 'Žeton', 'zeton'],
            ['mrizka', 'Mřížka', 'mrizka'],
            ['mlha', 'Mlha', 'mlha'],
            ['vyhled', 'Výhled', 'oko'],
            ['dosah', 'Dosah', 'dosah'],
            ['svet', 'Svět', 'svet'],
            ['efekty', 'Efekty', 'efekt'],
          ] as const
        ).map(([k, t, i]) => (
          <button key={k} type="button" role="tab" aria-selected={p.zalozka === k} className={p.zalozka === k ? 'aktivni' : ''} onClick={() => p.onZalozka(k)}>
            <Ikona jmeno={i} velikost={15} />
            {t}
            {k === 'zeton' && p.vybrane.length > 0 && <span className="me-odznak">{p.vybrane.length}</span>}
            {k === 'mlha' && p.mapa.mlha.zapnuta && <span className="me-odznak tecka" />}
            {k === 'vyhled' && p.mapa.dynamika.zapnuta && <span className="me-odznak tecka" />}
            {k === 'dosah' && p.mapa.doplnky.sablony.length > 0 && <span className="me-odznak">{p.mapa.doplnky.sablony.length}</span>}
            {k === 'svet' && p.mapa.doplnky.svet && <span className="me-odznak tecka" />}
            {k === 'efekty' && (p.mapa.doplnky.efekty?.length || p.mapa.doplnky.zony?.length || p.mapa.doplnky.svetloDne) ? <span className="me-odznak tecka" /> : null}
          </button>
        ))}
      </div>
      <div className="me-pravy-obsah">
        {p.zalozka === 'zeton' && <PanelZetonu {...p} />}
        {p.zalozka === 'mrizka' && <PanelMrizky {...p} />}
        {p.zalozka === 'mlha' && <PanelMlhy {...p} />}
        {p.zalozka === 'vyhled' && <PanelVyhledu {...p} />}
        {p.zalozka === 'dosah' && <PanelDosahu {...p} />}
        {p.zalozka === 'svet' && <PanelSveta {...p} />}
        {p.zalozka === 'efekty' && <PanelAtmosfery {...p} />}
      </div>
    </aside>
  );
}

function PanelZetonu(p: Props) {
  const [zraneni, setZraneni] = useState('');
  if (!p.vybrane.length) {
    return (
      <div className="me-panel">
        <div className="me-prazdny-vyber">
          <Ikona jmeno="vyber" velikost={28} />
          <p>Klikni na žeton na mapě, nebo se Shiftem táhni rámeček přes víc žetonů.</p>
          <p className="slabe">
            Nové žetony přetáhni z palety vlevo. <kbd>Shift</kbd> přidává do výběru, <kbd>Alt</kbd> vypne přichytávání.
          </p>
          <p className="slabe">Na mapě je {p.mapa.tokeny.length} {p.mapa.tokeny.length === 1 ? 'žeton' : p.mapa.tokeny.length >= 2 && p.mapa.tokeny.length <= 4 ? 'žetony' : 'žetonů'}.</p>
        </div>
      </div>
    );
  }
  if (p.vybrane.length > 1) {
    const vsechnySkryte = p.vybrane.every((t) => t.skryty);
    const vsechnyMrtve = p.vybrane.every((t) => t.mrtvy);
    return (
      <div className="me-panel">
        <h3 className="me-panel-nadpis">Vybráno {p.vybrane.length} žetonů</h3>
        <div className="me-vybrane-ikony">
          {p.vybrane.slice(0, 24).map((t) => (
            <span key={t.id} className="me-mini-zeton" style={{ borderColor: t.barva }} title={t.nazev}>
              {t.obrazek ? <img src={t.obrazek} alt="" className={t.obrazek.includes('tvar=puvodni') ? 'tvar-puvodni' : undefined} /> : inicialy(t.nazev)}
            </span>
          ))}
        </div>
        <div className="me-pole">
          <span>Velikost</span>
          <VelikostVolba hodnota={p.vybrane.every((t) => t.velikost === p.vybrane[0].velikost) ? p.vybrane[0].velikost : -1} onZmena={(v) => p.onUpravit((t) => ({ ...t, velikost: v }))} />
        </div>
        <h4 className="me-podnadpis">
          Stavy <kbd>S</kbd>
        </h4>
        <CipyStavu tokeny={p.vybrane} onPrepnout={(k, z) => p.onUpravit((t) => prepnoutStav(t, k, z))} />
        <SvetloVolba tokeny={p.vybrane} onUpravit={p.onUpravit} />
        <button type="button" className="me-tl siroke" onClick={p.onVlastniFotka} title="Nahrát fotku z disku nebo galerie a nastavit ji všem vybraným žetonům">
          📷 Vlastní fotka pro všechny ({p.vybrane.length})…
        </button>
        <button type="button" className="me-tl siroke zlate" onClick={p.onDoIniciativy} disabled={p.vybrane.every((t) => p.vIniciative.has(t.id))}>
          <Ikona jmeno="mec" velikost={16} /> Do iniciativy ({p.vybrane.filter((t) => !p.vIniciative.has(t.id)).length})
        </button>
        <div className="me-mrizka-tl">
          <button type="button" className={`me-tl ${vsechnySkryte ? 'aktivni' : ''}`} onClick={() => p.onUpravit((t) => ({ ...t, skryty: !vsechnySkryte }))}>
            <Ikona jmeno={vsechnySkryte ? 'okoPreskrtnute' : 'oko'} velikost={16} /> {vsechnySkryte ? 'Ukázat hráčům' : 'Skrýt hráčům'}
          </button>
          <button type="button" className={`me-tl ${vsechnyMrtve ? 'aktivni' : ''}`} onClick={() => p.onUpravit((t) => ({ ...t, mrtvy: !vsechnyMrtve }))}>
            <Ikona jmeno="lebka" velikost={16} /> {vsechnyMrtve ? 'Oživit' : 'Mrtví'}
          </button>
          <button type="button" className="me-tl" onClick={p.onDuplikovat}>
            <Ikona jmeno="kopie" velikost={16} /> Duplikovat
          </button>
          <button type="button" className="me-tl nebezpecne" onClick={p.onSmazatVybrane}>
            <Ikona jmeno="kos" velikost={16} /> Smazat
          </button>
          {p.onPresunoutDoPatra && (
            <button type="button" className="me-tl siroke" onClick={p.onPresunoutDoPatra}>
              <Ikona jmeno="patra" velikost={16} /> Přesunout do patra…
            </button>
          )}
        </div>
      </div>
    );
  }
  const t = p.vybrane[0];
  const u = (z: Partial<Token>, plynule?: boolean) => p.onUpravit((x) => ({ ...x, ...z }), plynule);
  const hpPomer = t.hp != null && t.hpMax ? Math.max(0, Math.min(1, t.hp / t.hpMax)) : null;
  const zmenitHp = (d: number) => {
    const max = t.hpMax ?? Infinity;
    const zaklad = t.hp ?? t.hpMax ?? 0;
    p.onUpravit((x) => vycistitPotlaceni({ ...x, hp: Math.max(0, Math.min(max, zaklad + d)) }));
  };
  const nepritel = t.nepritelId != null ? p.nepratele.find((n) => n.id === t.nepritelId) ?? null : null;
  const hracToken = t.hrac ? p.hraci.find((h) => String(h.id) === t.hrac) ?? null : null;
  const pouzitZraneni = (znamenko: 1 | -1) => {
    const v = Math.abs(Number(zraneni.replace(',', '.')));
    if (!Number.isFinite(v) || !v) return;
    zmenitHp(znamenko * v);
    setZraneni('');
  };
  return (
    <div className="me-panel">
      <div className="me-zeton-hlava">
        <span className={`me-velky-zeton ${t.mrtvy ? 'mrtvy' : ''}`} style={{ borderColor: t.barva, background: t.obrazek ? '#1d1913' : t.barva }}>
          {t.obrazek ? <img src={t.obrazek} alt="" className={t.obrazek.includes('tvar=puvodni') ? 'tvar-puvodni' : undefined} /> : <b>{inicialy(t.nazev)}</b>}
        </span>
        <input className="me-vstup me-zeton-jmeno" value={t.nazev} onChange={(e) => u({ nazev: e.target.value }, true)} placeholder="Jméno žetonu" aria-label="Jméno žetonu" />
      </div>

      <div className="me-pole">
        <span>Kategorie</span>
        <div className="me-segment male ctyri">
          {KATEGORIE.map((k) => (
            <button key={k} type="button" className={t.kategorie === k ? 'aktivni' : ''} onClick={() => u({ kategorie: k as KategorieZetonu, barva: t.barva === BARVY_KATEGORII[t.kategorie] ? BARVY_KATEGORII[k] : t.barva })}>
              <i style={{ background: BARVY_KATEGORII[k] }} />
              {NAZVY_KATEGORII_JEDN[k]}
            </button>
          ))}
        </div>
      </div>

      <div className="me-pole">
        <span>
          Patří hráči
          <Tip nadpis="Hráč přiřazený k žetonu">
            Hráč, který se přihlásil na svém telefonu, může hýbat jen svým žetonem a vidí jeho výhled. Jeden hráč může mít víc žetonů (družiníci, zvířecí společník).
          </Tip>
        </span>
        <select
          className="me-vstup"
          value={t.hrac ?? ''}
          onFocus={p.onNactiHrace}
          onChange={(e) => u({ hrac: e.target.value || null })}
          aria-label="Patří hráči"
        >
          <option value="">— nikomu —</option>
          {t.hrac && !p.hraci.some((h) => String(h.id) === t.hrac) && <option value={t.hrac}>(smazaný hráč)</option>}
          {p.hraci.map((h) => (
            <option key={h.id} value={String(h.id)}>
              {h.postava ? `${h.jmeno} (${h.postava})` : h.jmeno}
            </option>
          ))}
        </select>
        {hracToken && (
          <span className="me-hrac-odznak">
            <i style={{ background: hracToken.barva }} /> {hracToken.jmeno}
          </span>
        )}
      </div>

      <div className="me-pole radek">
        <span>Barva</span>
        <div className="me-barvy male">
          {Object.values(BARVY_KATEGORII)
            .concat(['#22c55e', '#a855f7', '#f97316'])
            .map((b) => (
              <button key={b} type="button" className={t.barva.toLowerCase() === b ? 'aktivni' : ''} style={{ background: b }} onClick={() => u({ barva: b })} title={b} />
            ))}
          <input type="color" value={t.barva.length === 7 ? t.barva : '#888888'} onChange={(e) => u({ barva: e.target.value }, true)} title="Vlastní barva" />
        </div>
      </div>

      <div className="me-pole">
        <span>Velikost</span>
        <VelikostVolba hodnota={t.velikost} onZmena={(v) => u({ velikost: v })} />
      </div>

      <div className="me-pole">
        <span>Obrázek</span>
        <button type="button" className="me-tl siroke zlate" onClick={p.onVlastniFotka} title="Nahrát fotku z disku nebo galerie (na telefonu i z knihovny fotek) a udělat z ní žeton">
          📷 Vlastní fotka…
        </button>
        <select className="me-vstup" value={t.obrazek ?? ''} onChange={(e) => u({ obrazek: e.target.value || null })}>
          <option value="">— bez obrázku (iniciály) —</option>
          {t.obrazek && !p.zetony.some((z) => z.url === t.obrazek) && <option value={t.obrazek}>(vlastní obrázek)</option>}
          {p.zetony.map((z) => (
            <option key={z.id} value={z.url}>
              {z.nazev}
            </option>
          ))}
        </select>
      </div>

      <div className="me-hp">
        <div className="me-hp-hlava">
          <span>
            <Ikona jmeno="srdce" velikost={14} /> Životy
          </span>
          {hpPomer != null && (
            <span className="me-hp-lista">
              <i style={{ width: `${hpPomer * 100}%`, background: barvaHp(hpPomer) }} />
            </span>
          )}
        </div>
        <div className="me-hp-radek">
          <button type="button" className="me-ikona-tl ramecek" onClick={() => zmenitHp(-1)} title="−1 HP">
            <Ikona jmeno="minus" velikost={15} />
          </button>
          <CisloVstup hodnota={t.hp} prazdne min={-999} max={9999} sirka={64} onZmena={(v) => p.onUpravit((x) => vycistitPotlaceni({ ...x, hp: v }), true)} />
          <span className="me-lomitko">/</span>
          <CisloVstup hodnota={t.hpMax} prazdne min={0} max={9999} sirka={64} onZmena={(v) => u({ hpMax: v, hp: t.hp == null && v != null ? v : t.hp })} />
          <button type="button" className="me-ikona-tl ramecek" onClick={() => zmenitHp(1)} title="+1 HP">
            <Ikona jmeno="plus" velikost={15} />
          </button>
        </div>
        <div className="me-hp-radek">
          <input
            className="me-vstup cislo"
            style={{ width: 70 }}
            inputMode="numeric"
            placeholder="např. 7"
            value={zraneni}
            onChange={(e) => setZraneni(e.target.value.replace(/[^\d.,]/g, ''))}
            onKeyDown={(e) => {
              if (e.key === 'Enter') pouzitZraneni(e.shiftKey ? 1 : -1);
            }}
            aria-label="Zranění nebo léčení"
          />
          <button type="button" className="me-tl male zraneni" onClick={() => pouzitZraneni(-1)} title="Odečíst (Enter)">
            Zranit
          </button>
          <button type="button" className="me-tl male leceni" onClick={() => pouzitZraneni(1)} title="Přičíst (Shift + Enter)">
            Léčit
          </button>
        </div>
        {t.hp != null && t.hp <= 0 && !t.mrtvy && (
          <button type="button" className="me-tl siroke nebezpecne" onClick={() => u({ mrtvy: true })}>
            <Ikona jmeno="lebka" velikost={16} /> Označit jako mrtvý
          </button>
        )}
        <Prepinac zapnuto={t.hpVerejne} onZmena={(v) => u({ hpVerejne: v })} popisek="HP vidí hráči" napoveda="Lišta životů se ukáže i na televizi a hráčům. U nepřátel to většinou nechceš: hráči by znali jejich zdraví přesně." />
        <label className="me-pole radek">
          <span>
            <Ikona jmeno="stit" velikost={14} /> Obranné číslo
          </span>
          <CisloVstup hodnota={t.ac ?? null} prazdne min={0} max={40} sirka={64} onZmena={(v) => u({ ac: v })} />
        </label>
      </div>

      <h4 className="me-podnadpis">
        Stavy <kbd>S</kbd>
      </h4>
      <CipyStavu tokeny={[t]} onPrepnout={(k, z) => p.onUpravit((x) => prepnoutStav(x, k, z))} />

      <OdpoctyZetonu t={t} odpocty={p.odpocty} onPridat={p.onPridatOdpocet} onSmazat={p.onSmazatOdpocet} />

      <SvetloVolba tokeny={[t]} onUpravit={p.onUpravit} />

      {nepritel && <PanelNepritele t={t} n={nepritel} onHod={p.onHod} />}

      <div className="me-prepinace">
        <Prepinac zapnuto={t.skryty} onZmena={(v) => u({ skryty: v })} popisek="Skrytý před hráči (H)" />
        <Prepinac zapnuto={t.mrtvy} onZmena={(v) => u({ mrtvy: v })} popisek="Mrtvý (K)" />
      </div>

      <div className="me-mrizka-tl">
        <button type="button" className="me-tl siroke zlate" onClick={p.onDoIniciativy} disabled={p.vIniciative.has(t.id)}>
          <Ikona jmeno="mec" velikost={16} /> {p.vIniciative.has(t.id) ? 'Už je v iniciativě' : 'Do iniciativy'}
        </button>
        <button type="button" className="me-tl" onClick={p.onDuplikovat}>
          <Ikona jmeno="kopie" velikost={16} /> Duplikovat
        </button>
        <button type="button" className="me-tl nebezpecne" onClick={p.onSmazatVybrane}>
          <Ikona jmeno="kos" velikost={16} /> Smazat
        </button>
        {p.onPresunoutDoPatra && (
          <button type="button" className="me-tl siroke" onClick={p.onPresunoutDoPatra}>
            <Ikona jmeno="patra" velikost={16} /> Přesunout do patra…
          </button>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ odpočty žetonu */

function kola(n: number) {
  return n === 1 ? '1 kolo' : n >= 2 && n <= 4 ? `${n} kola` : `${n} kol`;
}

function OdpoctyZetonu({ t, odpocty, onPridat, onSmazat }: { t: Token; odpocty: Odpocet[]; onPridat: Props['onPridatOdpocet']; onSmazat: (id: string) => void }) {
  const moje = odpocty.filter((o) => o.tokenId === t.id);
  const [otevrene, setOtevrene] = useState(false);
  const [nazev, setNazev] = useState('');
  const [pocet, setPocet] = useState(3);
  const [stav, setStav] = useState('');
  const pridat = () => {
    const n = nazev.trim() || STAVY_ZETONU.find((s) => s.klic === stav)?.nazev || '';
    if (!n) return;
    onPridat(t, n, pocet, stav || null);
    setNazev('');
    setStav('');
    setPocet(3);
    setOtevrene(false);
  };
  return (
    <div className="me-odpocty">
      <h4 className="me-podnadpis">Odpočet kol</h4>
      {moje.length === 0 && !otevrene && <p className="me-odpocty-prazdne">Žádný odpočet u tohoto žetonu.</p>}
      {moje.map((o) => (
        <div key={o.id} className="me-odpocet">
          <span className="me-odpocet-text">
            <b>{o.nazev}</b>
            <small>
              {kola(o.zbyva)}
              {o.stav ? ` · stav: ${STAVY_ZETONU.find((s) => s.klic === o.stav)?.nazev ?? o.stav}` : ''}
              {o.verejny ? '' : ' · skrytý'}
            </small>
          </span>
          <button type="button" className="me-ikona-tl" onClick={() => onSmazat(o.id)} title="Smazat odpočet" aria-label={`Smazat odpočet ${o.nazev}`}>
            <Ikona jmeno="kos" velikost={14} />
          </button>
        </div>
      ))}
      {otevrene ? (
        <form
          className="me-odpocet-formular"
          onSubmit={(e) => {
            e.preventDefault();
            pridat();
          }}
        >
          <select
            className="me-vstup"
            value={stav}
            onChange={(e) => {
              setStav(e.target.value);
              const def = STAVY_ZETONU.find((s) => s.klic === e.target.value);
              if (def && !nazev.trim()) setNazev(def.nazev);
            }}
            aria-label="Stav, který po vypršení zmizí"
          >
            <option value="">— bez stavu —</option>
            {STAVY_ZETONU.map((s) => (
              <option key={s.klic} value={s.klic}>
                {s.nazev}
              </option>
            ))}
          </select>
          <input className="me-vstup" value={nazev} maxLength={60} placeholder="Název (např. Hold Person)" onChange={(e) => setNazev(e.target.value)} aria-label="Název odpočtu" autoFocus />
          <div className="me-hp-radek">
            <button type="button" className="me-ikona-tl ramecek" onClick={() => setPocet((v) => Math.max(1, v - 1))} title="O kolo méně" aria-label="Kol méně">
              <Ikona jmeno="minus" velikost={15} />
            </button>
            <b className="me-odpocet-kola">{kola(pocet)}</b>
            <button type="button" className="me-ikona-tl ramecek" onClick={() => setPocet((v) => Math.min(100, v + 1))} title="O kolo více" aria-label="Kol více">
              <Ikona jmeno="plus" velikost={15} />
            </button>
          </div>
          <div className="me-mrizka-tl">
            <button type="button" className="me-tl" onClick={() => setOtevrene(false)}>
              Zrušit
            </button>
            <button type="submit" className="me-tl zlate" disabled={!nazev.trim() && !stav}>
              Přidat
            </button>
          </div>
        </form>
      ) : (
        <button type="button" className="me-tl siroke" onClick={() => setOtevrene(true)}>
          + Odpočet
        </button>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ světlo a vidění ve tmě */

function SvetloVolba({ tokeny, onUpravit }: { tokeny: Token[]; onUpravit: Props['onUpravit'] }) {
  const t = tokeny[0];
  const stejne = tokeny.every((x) => JSON.stringify(x.svetlo ?? null) === JSON.stringify(t.svetlo ?? null));
  const aktivni = stejne ? SVETLA.findIndex((x) => JSON.stringify(x.svetlo) === JSON.stringify(t.svetlo ?? null)) : -2;
  const temnoStejne = tokeny.every((x) => (x.videniVeTme ?? 0) === (t.videniVeTme ?? 0));
  return (
    <div className="me-svetlo">
      <h4 className="me-podnadpis">
        Světlo a vidění
        <Tip nadpis="Světlo a vidění">
          Světlo žetonu (pochodeň, lucerna…) osvětlí okolí a při dynamické mlze hráčům odkryje výhled. Vidění ve tmě určuje, jak daleko postava vidí i bez světla (ve stopách).
        </Tip>
      </h4>
      <div className="me-segment male svetla">
        {SVETLA.map((x, i) => (
          <button key={x.nazev} type="button" className={aktivni === i ? 'aktivni' : ''} onClick={() => onUpravit((z) => ({ ...z, svetlo: x.svetlo }))} title={x.svetlo ? `${x.svetlo.jasne} ft jasné + ${x.svetlo.sere} ft šeré` : 'Bez světla'}>
            {x.nazev}
          </button>
        ))}
      </div>
      {tokeny.length === 1 && (
        <div className="me-svetlo-cisla">
          <label>
            <span>Jasné</span>
            <CisloVstup hodnota={t.svetlo?.jasne ?? 0} min={0} max={500} krok={5} sirka={58} onZmena={(v) => onUpravit((z) => ({ ...z, svetlo: v || z.svetlo?.sere ? { jasne: v ?? 0, sere: z.svetlo?.sere ?? 0 } : null }), true)} />
          </label>
          <label>
            <span>Šeré</span>
            <CisloVstup hodnota={t.svetlo?.sere ?? 0} min={0} max={500} krok={5} sirka={58} onZmena={(v) => onUpravit((z) => ({ ...z, svetlo: v || z.svetlo?.jasne ? { jasne: z.svetlo?.jasne ?? 0, sere: v ?? 0 } : null }), true)} />
          </label>
          <span className="me-jednotka">ft</span>
        </div>
      )}
      <div className="me-pole radek">
        <span>Vidění ve tmě</span>
        <div className="me-segment male">
          {[0, 60, 120].map((v) => (
            <button key={v} type="button" className={temnoStejne && (t.videniVeTme ?? 0) === v ? 'aktivni' : ''} onClick={() => onUpravit((z) => ({ ...z, videniVeTme: v || null }))}>
              {v ? `${v} ft` : 'ne'}
            </button>
          ))}
          {tokeny.length === 1 && <CisloVstup hodnota={t.videniVeTme ?? 0} min={0} max={1000} krok={5} sirka={56} onZmena={(v) => onUpravit((z) => ({ ...z, videniVeTme: v || null }), true)} />}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ propojený nepřítel */

function PanelNepritele({ t, n, onHod }: { t: Token; n: Nepritel; onHod: Props['onHod'] }) {
  const [statblok, setStatblok] = useState(false);
  const hody = akceKHodu(n.staty);
  return (
    <div className="me-nepritel">
      <div className="me-nepritel-hlava">
        <span>
          <b>{n.nazev}</b>
          <small>
            CR {crText(n.staty.cr)} · OČ {n.staty.ac} · HP {n.staty.hp} · Init {textModifikatoru(n.staty.iniciativa)}
          </small>
        </span>
      </div>
      {hody.length > 0 && (
        <div className="me-rychle-hody">
          {hody.map(({ akce, rozbor }, i) => (
            <div key={i} className="me-rychly-hod">
              <span className="me-rychly-hod-nazev" title={akce.popis}>
                {akce.nazev}
                <small>
                  {rozbor.utok != null ? `${textModifikatoru(rozbor.utok)} k zásahu` : rozbor.dc != null ? `DC ${rozbor.dc}` : ''}
                  {rozbor.zraneni.length ? ` · ${rozbor.zraneni.map((z) => z.vzorec.replace(/ /g, '')).join(' + ')}` : ''}
                </small>
              </span>
              {rozbor.utok != null && (
                <button type="button" className="me-tl male" onClick={() => onHod(t, akce, 'utok')} title="Hod na útok (d20) a poškození">
                  Útok
                </button>
              )}
              {rozbor.zraneni.length > 0 && (
                <button type="button" className="me-tl male zraneni" onClick={() => onHod(t, akce, 'zraneni')} title="Jen poškození">
                  Zranění
                </button>
              )}
            </div>
          ))}
        </div>
      )}
      <button type="button" className={`me-tl siroke ${statblok ? 'aktivni' : ''}`} onClick={() => setStatblok((v) => !v)}>
        <Ikona jmeno="kniha" velikost={15} /> {statblok ? 'Skrýt statblok' : 'Ukázat statblok'}
      </button>
      {statblok && <Statblok staty={n.staty} kompaktni onHod={(a, d) => onHod(t, a, d)} />}
    </div>
  );
}

const VELIKOSTI: [number, string, string][] = [
  [0.5, '½', 'Drobný (Tiny)'],
  [1, '1', 'Střední (Medium / Small)'],
  [2, '2', 'Velký (Large)'],
  [3, '3', 'Obrovský (Huge)'],
  [4, '4', 'Gigantický (Gargantuan)'],
];

function VelikostVolba({ hodnota, onZmena }: { hodnota: number; onZmena: (v: number) => void }) {
  return (
    <div className="me-segment male">
      {VELIKOSTI.map(([v, t, n]) => (
        <button key={v} type="button" className={hodnota === v ? 'aktivni' : ''} title={n} onClick={() => onZmena(v)}>
          {t}
        </button>
      ))}
    </div>
  );
}

function PanelMrizky(p: Props) {
  const m = p.mapa.mrizka;
  const z = (zm: Partial<Mrizka>, plynule = true) => p.onMrizka({ ...m, ...zm }, plynule);
  const kalibruji = p.nastroj === 'kalibrace';
  return (
    <div className="me-panel">
      <Prepinac zapnuto={m.zapnuta} onZmena={(v) => z({ zapnuta: v }, false)} popisek="Mřížka zapnutá" />

      <div className="me-kalibrace">
        <button type="button" className={`me-tl siroke ${kalibruji ? 'aktivni' : 'zlate'}`} onClick={() => p.onNastroj(kalibruji ? 'vyber' : 'kalibrace')}>
          <Ikona jmeno="kalibrace" velikost={16} /> {kalibruji ? 'Kalibruji… (Esc zruší)' : 'Kalibrovat podle mapy (G)'}
          <Tip nadpis="Kalibrace mřížky">
            Mapy z internetu mají vlastní čtvercovou mřížku. Táhni rámeček přesně přes jedno její políčko (nebo víc políček a zadej jejich počet) a editor si velikost i posun mřížky dopočítá. Pak sedí pravítko, šablony dosahu i přichytávání žetonů.
          </Tip>
        </button>
        <p className="me-napoveda">
          {kalibruji ? 'Přibliž si mapu a táhni rámeček přesně přes ' : 'Táhni rámeček přesně přes '}
          {p.kalibracePolicek === 1 ? 'jedno políčko' : `${p.kalibracePolicek} × ${p.kalibracePolicek} políček`} na mapě – velikost i posun se nastaví samy.
        </p>
        <label className="me-pole radek">
          <span>Políček v rámečku</span>
          <CisloVstup hodnota={p.kalibracePolicek} min={1} max={50} sirka={60} onZmena={(v) => v && p.onKalibracePolicek(Math.round(v))} />
        </label>
      </div>

      <div className="me-pole">
        <span className="me-pole-hlava">
          Velikost žetonů
          <Tip nadpis="Velikost žetonů">Jak velké se žetony kreslí vůči svému políčku. Mění jen vzhled na mapě a na TV – pohyb, dosah i plošná kouzla dál počítají s celým políčkem.</Tip>
        </span>
        <div className="me-segment male">
          {[[0.5, '½'], [0.65, '⅔'], [0.8, '¾'], [1, 'celé']].map(([h, t]) => (
            <button key={t} type="button" className={Math.abs(meritkoZetonu(m) - (h as number)) < 0.01 ? 'aktivni' : ''} onClick={() => z({ zetony: h as number }, false)}>{t}</button>
          ))}
        </div>
      </div>

      <div className="me-pole">
        <span className="me-pole-hlava">
          Velikost políčka
          <span className="me-jemne">
            <button type="button" onClick={() => z({ velikost: Math.max(10, +(m.velikost - 0.5).toFixed(2)) })} title="−0,5 px">
              −½
            </button>
            <CisloVstup hodnota={m.velikost} min={2} max={400} krok={0.5} sirka={74} onZmena={(v) => v && z({ velikost: v })} />
            <button type="button" onClick={() => z({ velikost: Math.min(400, +(m.velikost + 0.5).toFixed(2)) })} title="+0,5 px">
              +½
            </button>
            px
          </span>
        </span>
        <Posuvnik hodnota={m.velikost} min={10} max={400} krok={0.5} onZmena={(v) => z({ velikost: v })} />
      </div>

      {(['posunX', 'posunY'] as const).map((k) => (
        <div className="me-pole" key={k}>
          <span className="me-pole-hlava">
            {k === 'posunX' ? 'Posun vodorovně' : 'Posun svisle'}
            <span className="me-jemne">
              <button type="button" onClick={() => z({ [k]: +(m[k] - 0.5).toFixed(2) })} title="−0,5 px">
                −½
              </button>
              <CisloVstup hodnota={+m[k].toFixed(2)} min={-4000} max={4000} krok={0.5} sirka={74} onZmena={(v) => v != null && z({ [k]: v })} />
              <button type="button" onClick={() => z({ [k]: +(m[k] + 0.5).toFixed(2) })} title="+0,5 px">
                +½
              </button>
              px
            </span>
          </span>
          <Posuvnik hodnota={((m[k] % m.velikost) + m.velikost) % m.velikost} min={0} max={m.velikost} krok={0.5} onZmena={(v) => z({ [k]: v })} />
        </div>
      ))}

      <div className="me-pole radek">
        <span>Barva čar</span>
        <div className="me-barvy male">
          {['#000000', '#ffffff', '#d4a54a', '#7fb8d8'].map((b) => (
            <button key={b} type="button" className={m.barva.toLowerCase() === b ? 'aktivni' : ''} style={{ background: b }} onClick={() => z({ barva: b }, false)} title={b} />
          ))}
          <input type="color" value={m.barva.length === 7 ? m.barva : '#000000'} onChange={(e) => z({ barva: e.target.value })} />
        </div>
      </div>

      <div className="me-pole">
        <span className="me-pole-hlava">
          Neprůhlednost <b>{Math.round(m.sila * 100)} %</b>
        </span>
        <Posuvnik hodnota={m.sila} min={0} max={1} krok={0.01} onZmena={(v) => z({ sila: v })} />
      </div>

      <label className="me-pole radek">
        <span>Stop na políčko</span>
        <CisloVstup hodnota={m.stopy} min={0.5} max={100} krok={0.5} sirka={64} onZmena={(v) => v && z({ stopy: v }, false)} />
      </label>
      <p className="me-napoveda">
        Mapa {p.mapa.podklad.sirka} × {p.mapa.podklad.vyska} px ≈ {cz(p.mapa.podklad.sirka / m.velikost)} × {cz(p.mapa.podklad.vyska / m.velikost)} políček.
      </p>
    </div>
  );
}

function PanelMlhy(p: Props) {
  const mlha = p.mapa.mlha;
  const n = p.nastroj;
  const tl = (nastroj: Nastroj, ikona: string, text: string, klavesa: string) => (
    <button type="button" className={`me-nastroj-tl ${n === nastroj ? 'aktivni' : ''}`} onClick={() => p.onNastroj(nastroj)} title={`${text} (${klavesa})`}>
      <Ikona jmeno={ikona} velikost={18} />
      <span>{text}</span>
      <kbd>{klavesa}</kbd>
    </button>
  );
  return (
    <div className="me-panel">
      <Prepinac zapnuto={mlha.zapnuta} onZmena={p.onMlhaZapnuta} popisek="Mlha zapnutá" napoveda="Když je mlha zapnutá, hráči na TV vidí jen odkryté části mapy." />
      {!mlha.zapnuta && <p className="me-napoveda">Zapni mlhu a celá mapa se hráčům zakryje. Pak odkrývej, co postavy vidí.</p>}

      <h4 className="me-podnadpis">Odkrýt</h4>
      <div className="me-nastroje">
        {tl('odkrytObdelnik', 'obdelnik', 'Obdélník', 'R')}
        {tl('odkrytStetec', 'stetec', 'Štětec', 'B')}
        {tl('odkrytMnohouhelnik', 'mnohouhelnik', 'Mnohoúhelník', 'P')}
      </div>
      <h4 className="me-podnadpis">Zakrýt</h4>
      <div className="me-nastroje">
        {tl('zakrytObdelnik', 'obdelnikPlny', 'Obdélník', '⇧R')}
        {tl('zakrytStetec', 'stetec', 'Štětec', '⇧B')}
        {tl('zakrytMnohouhelnik', 'mnohouhelnik', 'Mnohoúhelník', '⇧P')}
      </div>

      <div className="me-pole">
        <span className="me-pole-hlava">
          Velikost štětce <b>{p.polomer.toLocaleString('cs-CZ')} {p.polomer === 1 ? 'políčko' : Number.isInteger(p.polomer) && p.polomer >= 5 ? 'políček' : 'políčka'}</b>
        </span>
        <Posuvnik hodnota={p.polomer} min={0.25} max={6} krok={0.25} onZmena={p.onPolomer} />
      </div>

      {(n === 'odkrytMnohouhelnik' || n === 'zakrytMnohouhelnik') && (
        <p className="me-napoveda">Klikej body obrysu. Dvojklik, Enter nebo klik na první bod tvar uzavře; Backspace smaže poslední bod, Esc zruší.</p>
      )}

      <div className="me-mrizka-tl">
        <button type="button" className="me-tl" onClick={p.onOdkrytVse}>
          <Ikona jmeno="oko" velikost={16} /> Odkrýt vše
        </button>
        <button type="button" className="me-tl" onClick={p.onZakrytVse}>
          <Ikona jmeno="okoPreskrtnute" velikost={16} /> Zakrýt vše
        </button>
        <button type="button" className="me-tl siroke" onClick={p.onZpet} disabled={!p.lzeZpet}>
          <Ikona jmeno="zpet" velikost={16} /> Zpět (Ctrl + Z)
        </button>
      </div>
      <p className={`me-napoveda ${mlha.tahy.length > MAX_TAHU * 0.85 ? 'varovani' : ''}`}>
        Tahů: {mlha.tahy.length} / {MAX_TAHU}
        {mlha.tahy.length > MAX_TAHU * 0.85 && ' – blížíš se limitu, zvaž „Odkrýt vše“ / „Zakrýt vše“ a odkrytí větších ploch.'}
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ dynamická mlha (výhled) */

function PanelVyhledu(p: Props) {
  const d = p.mapa.dynamika;
  const z = (zm: Partial<Dynamika>) => p.onDynamika({ ...d, ...zm });
  const n = p.nastroj;
  const steny = p.mapa.steny;
  const pocet = (typ: Stena['typ']) => steny.filter((x) => x.typ === typ).length;
  const hracu = p.mapa.tokeny.filter((t) => t.kategorie === 'hrac').length;
  const tl = (nastroj: Nastroj, ikona: string, text: string, klavesa: string) => (
    <button type="button" className={`me-nastroj-tl ${n === nastroj ? 'aktivni' : ''}`} onClick={() => p.onNastroj(n === nastroj ? 'vyber' : nastroj)} title={`${text} (${klavesa})`}>
      <Ikona jmeno={ikona} velikost={18} />
      <span>{text}</span>
      <kbd>{klavesa}</kbd>
    </button>
  );
  const svetlo = d.okolniSvetlo;
  const popisSvetla = svetlo <= 0.02 ? 'Tma' : svetlo < 0.5 ? 'Šero – vidí jen ve světle' : svetlo < 0.98 ? 'Den – vidí vše v dohledu' : 'Jasný den';
  const vs = p.vybranaStena;
  return (
    <div className="me-panel">
      <Prepinac zapnuto={d.zapnuta} onZmena={(v) => z({ zapnuta: v })} popisek="Dynamická mlha" napoveda="Hráči na TV vidí jen to, co jejich postavy vidí – zdi a zavřené dveře zakrývají výhled." />
      <p className="me-napoveda">
        {d.zapnuta
          ? `Výhled počítají žetony hráčů (${hracu}). Ruční mlha platí dál – vidět je jen to, co odkrývají obě.`
          : 'Nakresli zdi a dveře, zapni dynamickou mlhu a televize ukáže jen to, co postavy hráčů vidí.'}
      </p>

      <div className="me-pole">
        <span className="me-pole-hlava">
          <span>
            Okolní světlo
            <Tip nadpis="Okolní světlo">
              Jak je na mapě světlo bez pochodní. Tma: hráči vidí jen ve světle žetonů. Šero: jen osvětlená místa. Den: vše v dohledu postav.
            </Tip>
          </span>
          <b>{popisSvetla}</b>
        </span>
        <Posuvnik hodnota={svetlo} min={0} max={1} krok={0.05} onZmena={(v) => z({ okolniSvetlo: v })} />
      </div>
      <Prepinac zapnuto={d.pamatovat} onZmena={(v) => z({ pamatovat: v })} popisek="Pamatovat prozkoumané" napoveda="Jednou viděná místa zůstanou hráčům ztlumeně vidět (bez nepřátel)." />
      {d.pamatovat && (
        <div className="me-pole radek">
          <span className="me-napoveda">Prozkoumané oblasti: {d.prozkoumano.length}</span>
          <button type="button" className="me-tl male" onClick={() => z({ prozkoumano: [] })} disabled={!d.prozkoumano.length}>
            Zapomenout
          </button>
        </div>
      )}
      <Prepinac zapnuto={p.nahledHracu} onZmena={p.onNahledHracu} popisek="Náhled hráčů (N)" napoveda="Editor ukáže přesně to, co vidí televize." />

      <h4 className="me-podnadpis">
        Zdi a dveře
        <Tip nadpis="Zdi, dveře a okna">
          Zdi a zavřené dveře blokují výhled i pohyb při dynamické mlze. Okna blokují pohyb, ale ne výhled. Dveře otevřeš nebo zavřeš klikem v režimu výběru (V). Čáry se přichytávají k mřížce a koncům zdí, Alt = volně.
        </Tip>
      </h4>
      <div className="me-nastroje">
        {tl('zdi', 'zed', 'Zdi', 'W')}
        {tl('dvere', 'dvere', 'Dveře', 'D')}
        {tl('okno', 'okno', 'Okno', 'O')}
      </div>
      <p className="me-napoveda">
        Klikej body – zeď se přichytí k mřížce a k ostatním zdem (Alt = volně). Esc, Enter nebo dvojklik ukončí. Táhni koncový bod pro posun, klik na zeď ji vybere.
        Dveře otevřeš kliknutím i v režimu výběru – klidně za živého vysílání. Okno blokuje pohyb, ne výhled.
      </p>

      {vs && (
        <div className="me-vybrana-stena">
          <div className="me-segment male">
            {(
              [
                ['zed', 'Zeď'],
                ['dvere', 'Dveře'],
                ['okno', 'Okno'],
              ] as const
            ).map(([k, t]) => (
              <button key={k} type="button" className={vs.typ === k ? 'aktivni' : ''} onClick={() => p.onUpravitStenu({ ...vs, typ: k, otevreno: k === 'dvere' ? vs.otevreno : false })}>
                {t}
              </button>
            ))}
          </div>
          {vs.typ === 'dvere' && <Prepinac zapnuto={vs.otevreno} onZmena={(v) => p.onUpravitStenu({ ...vs, otevreno: v })} popisek="Otevřené" />}
          <button type="button" className="me-tl nebezpecne" onClick={p.onSmazatStenu}>
            <Ikona jmeno="kos" velikost={15} /> Smazat (Delete)
          </button>
        </div>
      )}

      <p className="me-napoveda">
        Zdí {pocet('zed')} · dveří {pocet('dvere')} · oken {pocet('okno')}
      </p>
      {steny.length > 0 && (
        <button type="button" className="me-tl nebezpecne" onClick={p.onSmazatVsechnySteny}>
          <Ikona jmeno="kos" velikost={15} /> Smazat všechny zdi
        </button>
      )}
      <p className="me-napoveda">
        Tip: postavám nastav v záložce Žeton vidění ve tmě nebo světlo (pochodeň, lucerna). Při okolním světle pod 50 % hráči vidí jen osvětlená místa.
      </p>
    </div>
  );
}
