import { useEffect, useState } from 'react';
import Tip from '../spolecne/Tip';
import { api } from '../api';
import { denniDoba, tmaPodleHodiny } from '../harptos';
import type { DoplnkyMapy, EfektNaMape, Mapa, PolozkaKnihovny, ZonaZvuku } from '../types';
import { Ikona } from './Ikony';
import { CisloVstup, Posuvnik, Prepinac } from './Ovladani';
import type { Nastroj } from './PlatnoEditoru';
import { BARVY_EFEKTU, BARVA_ZONY, NAZVY_ANIMACI, VESTAVENE_EFEKTY, aktivniZony, nazevEfektu, stredZony } from './efekty';
import type { AnimaceEfektu, VestavenyEfekt } from './efekty';

export type NovyEfekt = Omit<EfektNaMape, 'id' | 'x' | 'y'>;

export const VYCHOZI_NOVY_EFEKT: NovyEfekt = { nazev: '', velikost: 2, obrazek: null, vestaveny: 'runa', animace: 'pulz', barva: '#7dd3fc', verejny: true };

export interface PropsAtmosfery {
  mapa: Mapa;
  nastroj: Nastroj;
  onNastroj: (n: Nastroj) => void;
  /** herní hodina (Stav.cas.hodina) */
  hodina: number | null;
  onDoplnky: (d: DoplnkyMapy, plynule?: boolean) => void;
  novyEfekt: NovyEfekt;
  onNovyEfekt: (e: NovyEfekt) => void;
  vybranyEfekt: EfektNaMape | null;
  onVybratEfekt: (id: string | null) => void;
  vybranaZona: ZonaZvuku | null;
  onVybratZonu: (id: string | null) => void;
  onUkazatBod: (x: number, y: number) => void;
  /** názvy skupin pater v dobrodružství (nápověda) */
  skupinyPater: string[];
}

const ANIMACE: AnimaceEfektu[] = ['pulz', 'rotace', 'plamen', 'zadna'];

function hodinaText(h: number) {
  const hh = Math.floor(((h % 24) + 24) % 24);
  const mm = Math.round((h - Math.floor(h)) * 60) % 60;
  return `${hh}:${String(mm).padStart(2, '0')}`;
}
const DOBA: Record<ReturnType<typeof denniDoba>, string> = { noc: 'noc', svitani: 'svítání', den: 'den', soumrak: 'soumrak' };

function efektu(n: number) {
  return n === 1 ? 'efekt' : n >= 2 && n <= 4 ? 'efekty' : 'efektů';
}

/** Volba druhu efektu, velikosti, barvy, animace – sdílené pro nový i vybraný efekt. */
function NastaveniEfektu({ e, onZmena }: { e: NovyEfekt; onZmena: (z: Partial<NovyEfekt>, plynule?: boolean) => void }) {
  const vlastni = !e.vestaveny;
  return (
    <>
      <div className="me-efekty-druhy">
        {VESTAVENE_EFEKTY.map((x) => (
          <button
            key={x.klic}
            type="button"
            className={e.vestaveny === x.klic ? 'aktivni' : ''}
            onClick={() => onZmena({ vestaveny: x.klic as VestavenyEfekt, obrazek: null, barva: x.barva, animace: x.animace })}
            title={x.nazev}
          >
            <i className={`me-efekt-ikona ${x.klic}`} style={{ ['--b' as string]: x.barva }} />
            {x.nazev}
          </button>
        ))}
        <button type="button" className={vlastni ? 'aktivni' : ''} onClick={() => onZmena({ vestaveny: null, obrazek: e.obrazek ?? '', animace: 'zadna' })} title="Vlastní obrázek (PNG, GIF, WebP)">
          <i className="me-efekt-ikona obrazek" />
          Obrázek
        </button>
      </div>
      {vlastni && (
        <label className="me-pole">
          <span>Odkaz na obrázek (PNG / GIF / WebP s průhledností)</span>
          <input className="me-vstup" value={e.obrazek ?? ''} placeholder="https://…gif" onChange={(ev) => onZmena({ obrazek: ev.target.value }, true)} />
        </label>
      )}
      <div className="me-svetlo-cisla">
        <label>
          <span>Velikost</span>
          <CisloVstup hodnota={e.velikost} min={0.25} max={40} krok={0.5} sirka={64} onZmena={(v) => v && onZmena({ velikost: v }, true)} />
        </label>
        <span className="me-jednotka">políček</span>
      </div>
      <div className="me-pole radek">
        <span>Barva</span>
        <div className="me-barvy male">
          {BARVY_EFEKTU.map((b) => (
            <button key={b} type="button" className={e.barva.toLowerCase() === b ? 'aktivni' : ''} style={{ background: b }} onClick={() => onZmena({ barva: b })} title={b} />
          ))}
          <input type="color" value={e.barva.length === 7 ? e.barva : '#7dd3fc'} onChange={(ev) => onZmena({ barva: ev.target.value }, true)} title="Vlastní barva" />
        </div>
      </div>
      <div className="me-pole">
        <span>Animace</span>
        <div className="me-segment male">
          {ANIMACE.map((a) => (
            <button key={a} type="button" className={e.animace === a ? 'aktivni' : ''} onClick={() => onZmena({ animace: a })}>
              {NAZVY_ANIMACI[a]}
            </button>
          ))}
        </div>
      </div>
      <Prepinac zapnuto={e.verejny} onZmena={(v) => onZmena({ verejny: v })} popisek="Vidí hráči (TV)" napoveda="Skrytý efekt vidíš jen ty v editoru (poloprůhledně)." />
    </>
  );
}

export function PanelAtmosfery(p: PropsAtmosfery) {
  const d = p.mapa.doplnky;
  const efekty = d.efekty ?? [];
  const zony = d.zony ?? [];
  const aktivni = new Set(aktivniZony(p.mapa).map((z) => z.id));
  const tma = p.hodina != null ? tmaPodleHodiny(p.hodina) : 0;
  const ve = p.vybranyEfekt;
  const vz = p.vybranaZona;
  const upravitEfekt = (z: Partial<EfektNaMape>, plynule?: boolean) => {
    if (!ve) return;
    p.onDoplnky({ ...d, efekty: efekty.map((x) => (x.id === ve.id ? { ...x, ...z } : x)) }, plynule);
  };
  const upravitZonu = (z: Partial<ZonaZvuku>, plynule?: boolean) => {
    if (!vz) return;
    p.onDoplnky({ ...d, zony: zony.map((x) => (x.id === vz.id ? { ...x, ...z } : x)) }, plynule);
  };
  const tl = (n: Nastroj, ikona: string, text: string, klavesa: string) => (
    <button type="button" className={`me-nastroj-tl ${p.nastroj === n ? 'aktivni' : ''}`} onClick={() => p.onNastroj(p.nastroj === n ? 'vyber' : n)} title={`${text} (${klavesa})`}>
      <Ikona jmeno={ikona} velikost={18} />
      <span>{text}</span>
      <kbd>{klavesa}</kbd>
    </button>
  );

  return (
    <div className="me-panel">
      {/* ---------------------------------------------------------- den a noc */}
      <h4 className="me-podnadpis">
        Den a noc
        <Tip nadpis="Den a noc">Mapa na TV ztmavne podle herní hodiny, kterou posouváš v ovladači. Světlo žetonů a ohně pak prosvítají tmou.</Tip>
      </h4>
      <Prepinac
        zapnuto={Boolean(d.svetloDne)}
        onZmena={(v) => p.onDoplnky({ ...d, svetloDne: v })}
        popisek="Stmívat podle herního času"
        napoveda="Mapa na TV ztmavne podle hodiny (Harptos) a světla žetonů (pochodně, lucerny) a ohně prosvítí tmu."
      />
      <Prepinac zapnuto={d.mihotani !== false} onZmena={(v) => p.onDoplnky({ ...d, mihotani: v })} popisek="Mihotání pochodní a ohňů" napoveda="Světlo pochodní a ohňů jemně kolísá jako živý plamen. Vypni, pokud TV nebo tablet při tom sekají." />
      <p className="me-napoveda">
        {p.hodina != null ? (
          <>
            Herní čas <b>{hodinaText(p.hodina)}</b> – {DOBA[denniDoba(p.hodina)]}
            {d.svetloDne ? (tma > 0 ? `, tma ${Math.round(Math.min(0.92, tma * 1.2) * 100)} %` : ', mapa je plně osvětlená') : ''}. Čas posuneš v ovladači.
          </>
        ) : (
          'Herní čas zatím není nastavený.'
        )}{' '}
        Světlo nastavíš žetonům v záložce Žeton.
      </p>

      {/* ---------------------------------------------------------- efekty */}
      <h4 className="me-podnadpis">
        Efekty na mapě
        <Tip nadpis="Efekty na mapě">Animované runy, portály, magické kruhy, oheň, mlha, záře nebo vlastní GIF. Vyber druh, klikni na mapu a efekt se objeví na TV. Skrytý efekt vidíš jen ty.</Tip>
      </h4>
      <div className="me-nastroje jeden">{tl('efekt', 'efekt', 'Klást efekty', 'E')}</div>
      {ve ? (
        <div className="me-vybrany-efekt">
          <div className="me-pole radek">
            <input className="me-vstup" value={ve.nazev} placeholder={nazevEfektu({ ...ve, nazev: '' })} maxLength={80} onChange={(e) => upravitEfekt({ nazev: e.target.value }, true)} aria-label="Název efektu" />
            <button type="button" className="me-ikona-tl" onClick={() => p.onVybratEfekt(null)} title="Zrušit výběr">
              <Ikona jmeno="zavrit" velikost={15} />
            </button>
          </div>
          <NastaveniEfektu e={ve} onZmena={upravitEfekt} />
          <button
            type="button"
            className="me-tl nebezpecne"
            onClick={() => {
              p.onDoplnky({ ...d, efekty: efekty.filter((x) => x.id !== ve.id) });
              p.onVybratEfekt(null);
            }}
          >
            <Ikona jmeno="kos" velikost={15} /> Smazat efekt (Delete)
          </button>
        </div>
      ) : (
        <>
          <p className="me-napoveda">Nový efekt: vyber druh a klikni nástrojem na mapu. Klik na efekt ho vybere, tažením ho posuneš (Alt = bez přichytávání).</p>
          <NastaveniEfektu e={p.novyEfekt} onZmena={(z) => p.onNovyEfekt({ ...p.novyEfekt, ...z })} />
        </>
      )}
      {efekty.length > 0 && (
        <>
          <ul className="me-seznam-efektu">
            {efekty.map((e) => (
              <li key={e.id} className={ve?.id === e.id ? 'aktivni' : ''}>
                <button
                  type="button"
                  onClick={() => {
                    p.onVybratEfekt(e.id);
                    p.onUkazatBod(e.x, e.y);
                  }}
                >
                  <i className={`me-efekt-ikona ${e.vestaveny ?? 'obrazek'}`} style={{ ['--b' as string]: e.barva }} />
                  <span>{nazevEfektu(e)}</span>
                  {!e.verejny && <Ikona jmeno="okoPreskrtnute" velikost={13} />}
                </button>
              </li>
            ))}
          </ul>
          <p className="me-napoveda">
            Na mapě {efekty.length} {efektu(efekty.length)}
            {efekty.some((e) => !e.verejny) ? `, z toho skrytých ${efekty.filter((e) => !e.verejny).length}` : ''}.
          </p>
        </>
      )}

      {/* ---------------------------------------------------------- zvukové zóny */}
      <h4 className="me-podnadpis">
        Zvukové zóny
        <Tip nadpis="Zvukové zóny">Nakresli oblast na mapě a přiřaď jí zvuk nebo hudbu. Přehraje se, když do oblasti vstoupí žeton hráče (vodopád, hospoda, šepot…).</Tip>
      </h4>
      <div className="me-nastroje jeden">{tl('zona', 'reproduktor', 'Kreslit zónu', 'Z')}</div>
      <p className="me-napoveda">
        Klikej body obrysu (dvojklik / Enter uzavře, Esc zruší). Když do zóny vstoupí žeton hráče, televize přidá její ambienci. Zóny vidíš jen ty.
      </p>
      {vz && <UpravaZony z={vz} aktivni={aktivni.has(vz.id)} onUpravit={upravitZonu} onSmazat={() => {
        p.onDoplnky({ ...d, zony: zony.filter((x) => x.id !== vz.id) });
        p.onVybratZonu(null);
      }} onZavrit={() => p.onVybratZonu(null)} />}
      {zony.length > 0 && (
        <ul className="me-seznam-efektu">
          {zony.map((z) => (
            <li key={z.id} className={vz?.id === z.id ? 'aktivni' : ''}>
              <button
                type="button"
                onClick={() => {
                  p.onVybratZonu(z.id);
                  const [x, y] = stredZony(z.body);
                  p.onUkazatBod(x, y);
                }}
              >
                <Ikona jmeno="reproduktor" velikost={14} />
                <span>{z.nazev || 'Zvuková zóna'}</span>
                {aktivni.has(z.id) ? <small className="me-zona-hraje">hraje</small> : !z.zdroj ? <small className="me-zona-ticho">bez zvuku</small> : null}
              </button>
            </li>
          ))}
        </ul>
      )}

      {/* ---------------------------------------------------------- patro */}
      <PanelPatra {...p} />
    </div>
  );
}

function UpravaZony({ z, aktivni, onUpravit, onSmazat, onZavrit }: { z: ZonaZvuku; aktivni: boolean; onUpravit: (z: Partial<ZonaZvuku>, plynule?: boolean) => void; onSmazat: () => void; onZavrit: () => void }) {
  const [knihovna, setKnihovna] = useState(false);
  return (
    <div className="me-vybrana-zona" style={{ ['--b' as string]: BARVA_ZONY }}>
      <div className="me-pole radek">
        <input className="me-vstup" value={z.nazev} placeholder="Název zóny (např. Krčma)" maxLength={80} onChange={(e) => onUpravit({ nazev: e.target.value }, true)} aria-label="Název zóny" />
        <button type="button" className="me-ikona-tl" onClick={onZavrit} title="Zrušit výběr">
          <Ikona jmeno="zavrit" velikost={15} />
        </button>
      </div>
      <label className="me-pole">
        <span>Ambience z YouTube {aktivni && <b className="me-zona-hraje">hraje</b>}</span>
        <input className="me-vstup" value={z.zdroj} placeholder="https://www.youtube.com/watch?v=…" onChange={(e) => onUpravit({ zdroj: e.target.value.trim() }, true)} />
      </label>
      <button type="button" className={`me-tl male ${knihovna ? 'aktivni' : ''}`} onClick={() => setKnihovna((v) => !v)}>
        <Ikona jmeno="kniha" velikost={14} /> {knihovna ? 'Skrýt knihovnu' : 'Vybrat z knihovny ambiencí'}
      </button>
      {knihovna && (
        <VyberAmbience
          onVybrat={(p) => {
            onUpravit({ zdroj: p.url, nazev: z.nazev && !/^Zóna \d+$/.test(z.nazev) ? z.nazev : p.nazev });
            setKnihovna(false);
          }}
        />
      )}
      <div className="me-pole">
        <span className="me-pole-hlava">
          Hlasitost <b>{z.hlasitost} %</b>
        </span>
        <Posuvnik hodnota={z.hlasitost} min={0} max={100} krok={1} onZmena={(v) => onUpravit({ hlasitost: Math.round(v) }, true)} />
      </div>
      <button type="button" className="me-tl nebezpecne" onClick={onSmazat}>
        <Ikona jmeno="kos" velikost={15} /> Smazat zónu (Delete)
      </button>
    </div>
  );
}

function VyberAmbience({ onVybrat }: { onVybrat: (p: PolozkaKnihovny) => void }) {
  const [q, setQ] = useState('');
  const [polozky, setPolozky] = useState<PolozkaKnihovny[] | null>(null);
  const [chyba, setChyba] = useState('');
  useEffect(() => {
    let zruseno = false;
    const t = setTimeout(
      () => {
        api
          .knihovna('ambience', q.trim())
          .then((v) => {
            if (zruseno) return;
            setPolozky(v);
            setChyba('');
          })
          .catch((e) => !zruseno && setChyba(e instanceof Error ? e.message : String(e)));
      },
      q ? 300 : 0,
    );
    return () => {
      zruseno = true;
      clearTimeout(t);
    };
  }, [q]);
  return (
    <div className="me-vyber-ambience">
      <label className="me-kn-hledat male">
        <Ikona jmeno="hledat" velikost={14} />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Hledat (déšť, krčma, les…)" autoFocus />
      </label>
      {chyba && <p className="me-chyba-text">Knihovnu se nepodařilo načíst: {chyba}</p>}
      {!polozky && !chyba && <p className="me-napoveda">Načítám…</p>}
      {polozky && !polozky.length && <p className="me-napoveda">Nic nenalezeno.</p>}
      <ul>
        {(polozky ?? []).slice(0, 40).map((p) => (
          <li key={p.id}>
            <button type="button" onClick={() => onVybrat(p)} title={p.url}>
              {p.nahled ? <img src={p.nahled} alt="" loading="lazy" /> : <Ikona jmeno="reproduktor" velikost={14} />}
              <span>{p.nazev}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ------------------------------------------------------------------ patro */

function PanelPatra(p: PropsAtmosfery) {
  const d = p.mapa.doplnky;
  const patro = d.patro ?? null;
  const [skupina, setSkupina] = useState(patro?.skupina ?? '');
  useEffect(() => setSkupina(patro?.skupina ?? ''), [patro?.skupina, p.mapa.id]);
  const ulozit = (z: Partial<NonNullable<DoplnkyMapy['patro']>>, plynule?: boolean) => {
    const nove = { skupina: patro?.skupina ?? '', nazev: patro?.nazev ?? '', poradi: patro?.poradi ?? 0, ...z };
    p.onDoplnky({ ...d, patro: nove.skupina.trim() ? { ...nove, skupina: nove.skupina.trim() } : null }, plynule);
  };
  return (
    <div className="me-patro-nastaveni">
      <h4 className="me-podnadpis">
        <Ikona jmeno="patra" velikost={14} /> Patro budovy
        <Tip nadpis="Patra">Mapy se stejným názvem budovy tvoří patra. Nad mapou mezi nimi přepínáš a žetony přesouváš o patro výš či níž. Číslo pořadí určuje řazení (0 = přízemí).</Tip>
      </h4>
      <p className="me-napoveda">Mapy se stejným názvem budovy jsou patra jednoho místa – nahoře nad mapou mezi nimi přepínáš a žetony přesouváš o patro výš či níž.</p>
      <label className="me-pole">
        <span>Budova / místo</span>
        <input
          className="me-vstup"
          list="me-skupiny-pater"
          value={skupina}
          placeholder="např. Hrad Bryn Shander"
          maxLength={80}
          onChange={(e) => setSkupina(e.target.value)}
          onBlur={() => skupina.trim() !== (patro?.skupina ?? '') && ulozit({ skupina, nazev: patro?.nazev || p.mapa.nazev })}
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
        />
        <datalist id="me-skupiny-pater">
          {p.skupinyPater.map((x) => (
            <option key={x} value={x} />
          ))}
        </datalist>
      </label>
      {patro && (
        <div className="me-patro-radek">
          <label className="me-pole">
            <span>Název patra</span>
            <input className="me-vstup" value={patro.nazev} placeholder="např. Přízemí" maxLength={60} onChange={(e) => ulozit({ nazev: e.target.value }, true)} />
          </label>
          <label className="me-pole">
            <span>Pořadí</span>
            <CisloVstup hodnota={patro.poradi} min={-50} max={50} krok={1} sirka={64} onZmena={(v) => v != null && ulozit({ poradi: Math.round(v) }, true)} />
          </label>
        </div>
      )}
      {patro && (
        <button type="button" className="me-tl male" onClick={() => ulozit({ skupina: '' })}>
          Odebrat z budovy
        </button>
      )}
    </div>
  );
}
