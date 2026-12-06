import { useEffect, useMemo, useRef, useState } from 'react';
import { hodKostkou, modifikator, velikostZetonu } from '../bestiar';
import { BARVY_KATEGORII, dalsiJmeno, normalizovatToken, prichytit } from '../mapa/tokeny';
import { serazenaIniciativa } from '../mapa/stavy';
import { rychlostZTextu } from './vzdalenost';
import { HINT_SKRYTI, jeSkrytyNepritel } from './odhaleni';
import type { Iniciativa, Mapa, Nepritel, PolozkaIniciativy, Stul, Token } from '../types';

export function bonusIniciativy(n: Nepritel | null | undefined): number {
  if (!n?.staty) return 0;
  if (typeof n.staty.iniciativa === 'number') return n.staty.iniciativa;
  return modifikator(n.staty.vlastnosti?.obr ?? 10);
}

export function hodIniciativy(n: Nepritel | null | undefined): number {
  return hodKostkou('1d20').soucet + bonusIniciativy(n);
}

const noveId = () => crypto.randomUUID();

/** Položka iniciativy pro žeton (hráči začínají na 0 = čeká na hod). */
export function polozkaZeZetonu(t: Token, nepratele: Nepritel[]): PolozkaIniciativy {
  const n = t.nepritelId != null ? nepratele.find((x) => x.id === t.nepritelId) : null;
  const hrac = t.kategorie === 'hrac';
  return {
    id: noveId(),
    nazev: t.nazev || (hrac ? 'Hráč' : 'Nepřítel'),
    hodnota: hrac ? 0 : hodIniciativy(n),
    tokenId: t.id,
    nepritelId: t.nepritelId ?? null,
    hrac,
    skryta: t.skryty,
  };
}

/** Seřadí položky sestupně (stabilně) – pořadí v poli = pořadí v boji. */
export function seraditPolozky(polozky: PolozkaIniciativy[]): PolozkaIniciativy[] {
  return serazenaIniciativa({ zapnuta: false, kolo: 1, naTahu: 0, ukazatNaTv: true, polozky });
}

interface Props {
  stul: Stul;
  mapa: Mapa | null;
  ini: Iniciativa;
  /** zápis iniciativy (vypnuté – příprava) */
  onIniciativa: (ini: Iniciativa) => void;
  /** nový žeton nepřítele na mapu */
  onTokeny: (tokeny: Token[]) => void;
  onZacit: (o: { ukazatNaTv: boolean; odhalit: boolean }) => void;
  /** střed viditelné části mapy (kam položit nové nepřátele) */
  stredPohledu: () => [number, number] | null;
  /** při otevření rovnou přidat hráče a nepřátele z mapy (ne hned po ukončení boje) */
  automaticky?: boolean;
}

/**
 * Zahájení boje: kdo bojuje (žetony na mapě, nepřátelé z dobrodružství), hod iniciativy nepřátel (d20 + bonus),
 * čekání na hody hráčů (píšou je do telefonu, nebo je zadá PJ) a start.
 */
export default function ZahajeniBoje({ stul, mapa, ini, onIniciativa, onTokeny, onZacit, stredPohledu, automaticky = true }: Props) {
  const [skupiny, setSkupiny] = useState(() => localStorage.getItem('dnd-boj-skupiny') === '1');
  const [naTv, setNaTv] = useState(true);
  const [odhalitNepratele, setOdhalitNepratele] = useState(true);
  const [pridat, setPridat] = useState(false);
  const zadano = useRef(new Set<string>());
  const [, prekreslit] = useState(0);
  const iniRef = useRef(ini);
  iniRef.current = ini;

  const tokeny = useMemo(() => (mapa?.tokeny ?? []).filter((t) => t.kategorie !== 'objekt' && !t.mrtvy), [mapa?.tokeny]);
  const vBoji = new Map(ini.polozky.filter((p) => p.tokenId).map((p) => [p.tokenId!, p]));
  const serazene = seraditPolozky(ini.polozky);

  const zapsat = (polozky: PolozkaIniciativy[]) => onIniciativa({ ...iniRef.current, zapnuta: false, kolo: 1, naTahu: 0, polozky: seraditPolozky(polozky) });

  // poprvé: všichni hráči a nepřátelé z mapy rovnou do boje
  const uvodni = useRef(false);
  useEffect(() => {
    if (uvodni.current || !mapa) return;
    uvodni.current = true;
    if (automaticky) pridatVsechny();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapa?.id]);

  function pridatVsechny() {
    if (!mapa) return;
    const uz = new Set(ini.polozky.map((p) => p.tokenId).filter(Boolean));
    const nove = tokeny.filter((t) => (t.kategorie === 'hrac' || t.kategorie === 'nepritel') && !uz.has(t.id)).map((t) => polozkaZeZetonu(t, stul.nepratele));
    if (nove.length) zapsat(sjednotitSkupiny([...ini.polozky, ...nove], skupiny));
  }

  // hod zadaný z telefonu bez vazby na žeton (TV neukazovala mapu) → slouč s položkou hráčova žetonu
  useEffect(() => {
    if (!mapa) return;
    const volne = ini.polozky.filter((p) => p.hrac && !p.tokenId);
    if (!volne.length) return;
    let polozky = ini.polozky;
    let zmena = false;
    for (const v of volne) {
      const h = stul.hraci.find((x) => x.postava === v.nazev || x.jmeno === v.nazev);
      const t = h && mapa.tokeny.find((x) => String(x.hrac ?? '') === String(h.id));
      const cil = t && polozky.find((p) => p.tokenId === t.id);
      if (cil) {
        polozky = polozky.filter((p) => p.id !== v.id).map((p) => (p.id === cil.id ? { ...p, hodnota: v.hodnota } : p));
        zadano.current.add(cil.id);
        zmena = true;
      }
    }
    if (zmena) zapsat(polozky);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ini.polozky, mapa?.tokeny]);

  const prepnoutZeton = (t: Token) => {
    const p = vBoji.get(t.id);
    if (p) zapsat(ini.polozky.filter((x) => x.id !== p.id));
    else zapsat(sjednotitSkupiny([...ini.polozky, polozkaZeZetonu(t, stul.nepratele)], skupiny));
  };

  const hoditNepratelum = () => {
    const polozky = ini.polozky.map((p) => (p.hrac ? p : { ...p, hodnota: hodIniciativy(stul.nepratele.find((n) => n.id === p.nepritelId)) }));
    zapsat(sjednotitSkupiny(polozky, skupiny));
  };

  const nastavitSkupiny = (v: boolean) => {
    setSkupiny(v);
    localStorage.setItem('dnd-boj-skupiny', v ? '1' : '0');
    if (v) zapsat(sjednotitSkupiny(ini.polozky, true));
  };

  const hodnotaHrace = (p: PolozkaIniciativy, text: string) => {
    const v = Number(text.replace(',', '.'));
    if (text.trim() === '' || !Number.isFinite(v)) return;
    zadano.current.add(p.id);
    prekreslit((x) => x + 1);
    zapsat(ini.polozky.map((x) => (x.id === p.id ? { ...x, hodnota: Math.round(v) } : x)));
  };

  const odebrat = (p: PolozkaIniciativy) => zapsat(ini.polozky.filter((x) => x.id !== p.id));

  /** Nepřítel z dobrodružství: s mapou jako nový žeton poblíž středu pohledu, jinak jen do pořadí. */
  const vytvorit = (n: Nepritel, tokenyMapy: Token[], polozky: PolozkaIniciativy[]): { token: Token | null; polozka: PolozkaIniciativy } => {
    if (mapa) {
      const token = zetonNepritele(n, mapa, tokenyMapy, stredPohledu());
      return { token, polozka: polozkaZeZetonu(token, stul.nepratele) };
    }
    return { token: null, polozka: polozkaBezZetonu(n, polozky) };
  };

  const pridatVice = (seznam: Nepritel[]) => {
    let tokenyMapy = mapa?.tokeny ?? [];
    let polozky = ini.polozky;
    for (const n of seznam) {
      const r = vytvorit(n, tokenyMapy, polozky);
      if (r.token) tokenyMapy = [...tokenyMapy, r.token];
      polozky = [...polozky, r.polozka];
    }
    if (mapa && tokenyMapy !== mapa.tokeny) onTokeny(tokenyMapy);
    zapsat(sjednotitSkupiny(polozky, skupiny));
  };

  const pridatNepritele = (n: Nepritel) => pridatVice([n]);

  const pridatSadu = (sadaId: number) => {
    const s = stul.sadyNepratel.find((x) => x.id === sadaId);
    if (!s) return;
    const seznam: Nepritel[] = [];
    for (const pol of s.polozky) {
      const n = stul.nepratele.find((x) => x.id === pol.nepritelId);
      if (n) for (let i = 0; i < pol.pocet; i++) seznam.push(n);
    }
    pridatVice(seznam);
  };

  const chybi = serazene.filter((p) => p.hrac && p.hodnota === 0 && !zadano.current.has(p.id));
  const hraci = serazene.filter((p) => p.hrac);
  const ostatni = serazene.filter((p) => !p.hrac);
  const mimoBoj = tokeny.filter((t) => !vBoji.has(t.id));
  const pocetSkrytych = ini.polozky.filter((p) => jeSkrytyNepritel(p, p.tokenId ? mapa?.tokeny.find((t) => t.id === p.tokenId) : null)).length;

  return (
    <div className="bjz">
      <header className="bjz-hlava">
        <h1>Velká mapa boje</h1>
        <p className="bjz-hint">Ovládat můžeš i z telefonu – záložka Boj.</p>
        <p>Hráči házejí fyzicky a hodnotu napíšou do telefonu, nebo ji zadáš ty. Nepřátelům hodí iniciativu aplikace (d20 + bonus ze statbloku).</p>
      </header>

      <div className="bjz-sloupce">
        <section className="bjz-karta">
          <h2>Hráči <small>{hraci.length - chybi.length} / {hraci.length} hodilo</small></h2>
          {hraci.length === 0 && <p className="bj-prazdno">Na mapě nejsou hráčské žetony. Polož je v mapovém editoru, nebo je přidej níže.</p>}
          <ul className="bjz-seznam">
            {hraci.map((p) => {
              const ceka = chybi.includes(p);
              return (
                <li key={p.id} className={ceka ? 'ceka' : ''}>
                  <span className="bjz-jmeno">{p.nazev}<small>{ceka ? 'čeká na hod…' : 'hodil'}</small></span>
                  <input
                    key={`${p.id}-${p.hodnota}`}
                    className="bjz-hodnota"
                    type="number"
                    inputMode="numeric"
                    defaultValue={ceka ? '' : String(p.hodnota)}
                    placeholder="?"
                    aria-label={`Iniciativa: ${p.nazev}`}
                    onBlur={(e) => hodnotaHrace(p, e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
                  />
                  <button type="button" className="bj-ikona" onClick={() => odebrat(p)} aria-label={`Odebrat ${p.nazev}`}>✕</button>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="bjz-karta">
          <h2>Nepřátelé a další <small>{ostatni.length}</small></h2>
          <ul className="bjz-seznam">
            {ostatni.map((p) => {
              const n = stul.nepratele.find((x) => x.id === p.nepritelId);
              return (
                <li key={p.id}>
                  <span className="bjz-jmeno">{p.nazev}{p.skryta ? ' 🙈' : ''}<small>{n ? `d20 ${bonusIniciativy(n) >= 0 ? '+' : '−'}${Math.abs(bonusIniciativy(n))}` : 'bez statbloku'}{p.tokenId ? '' : ' · bez žetonu'}</small></span>
                  <span className="bjz-hod">{p.hodnota}</span>
                  <button type="button" className="bj-ikona" onClick={() => odebrat(p)} aria-label={`Odebrat ${p.nazev}`}>✕</button>
                </li>
              );
            })}
          </ul>
          <div className="bjz-tl">
            <button type="button" className="bj-tl" onClick={hoditNepratelum} disabled={!ostatni.length}>🎲 Hodit iniciativu nepřátelům</button>
            <label className="bjs-check">
              <input type="checkbox" checked={skupiny} onChange={(e) => nastavitSkupiny(e.target.checked)} />
              <span>Stejní nepřátelé hází společně</span>
            </label>
          </div>
        </section>
      </div>

      {(mimoBoj.length > 0 || pridat) && (
        <section className="bjz-karta">
          <h2>Na mapě, ale mimo boj {mimoBoj.some((t) => t.kategorie === 'hrac' || t.kategorie === 'nepritel') && <button type="button" className="bj-tl male" onClick={pridatVsechny}>Přidat hráče a nepřátele</button>}</h2>
          <div className="bjz-cipy">
            {mimoBoj.map((t) => (
              <button key={t.id} type="button" className="bjz-cip" onClick={() => prepnoutZeton(t)} style={{ ['--kat' as string]: t.barva }}>
                <i aria-hidden /> + {t.nazev || 'Žeton'}
              </button>
            ))}
            {!mimoBoj.length && <span className="bj-prazdno">Všechny žetony jsou v boji.</span>}
          </div>
        </section>
      )}

      <section className="bjz-karta">
        <button type="button" className="bjz-rozbalit" onClick={() => setPridat((v) => !v)} aria-expanded={pridat}>
          {pridat ? '▾' : '▸'} Přidat nepřátele z dobrodružství {mapa ? '(položí se na mapu)' : ''}
        </button>
        {pridat && (
          <>
            {stul.nepratele.length === 0 && <p className="bj-prazdno">Dobrodružství nemá nepřátele. Přidej je v <a href={`/bestiar/${stul.id}`}>Bestiáři</a>.</p>}
            <div className="bjz-cipy">
              {stul.nepratele.map((n) => (
                <button key={n.id} type="button" className="bjz-cip" onClick={() => pridatNepritele(n)}>+ {n.nazev}</button>
              ))}
            </div>
            {stul.sadyNepratel.length > 0 && (
              <>
                <div className="bjs-nadpis">Sady nepřátel</div>
                <div className="bjz-cipy">
                  {stul.sadyNepratel.map((s) => (
                    <button key={s.id} type="button" className="bjz-cip" onClick={() => pridatSadu(s.id)}>+ {s.nazev}</button>
                  ))}
                </div>
              </>
            )}
          </>
        )}
      </section>

      <footer className="bjz-pata">
        <label className="bjs-check">
          <input type="checkbox" checked={naTv} onChange={(e) => setNaTv(e.target.checked)} disabled={!mapa} />
          <span>Ukázat mapu na TV</span>
        </label>
        {pocetSkrytych > 0 && (
          <label className="bjs-check" title={HINT_SKRYTI}>
            <input type="checkbox" checked={odhalitNepratele} onChange={(e) => setOdhalitNepratele(e.target.checked)} />
            <span>Odhalit nepřátele na mapě ({pocetSkrytych} {pocetSkrytych === 1 ? 'skrytý' : pocetSkrytych < 5 ? 'skrytí' : 'skrytých'})</span>
          </label>
        )}
        {pocetSkrytych > 0 && !odhalitNepratele && <span className="bjz-hint">{HINT_SKRYTI}</span>}
        {chybi.length > 0 && <span className="bjz-chybi">Chybí hod: {chybi.map((p) => p.nazev).join(', ')}</span>}
        <button type="button" className="bj-tl hlavni velke" disabled={ini.polozky.length === 0} onClick={() => onZacit({ ukazatNaTv: naTv && Boolean(mapa), odhalit: odhalitNepratele && pocetSkrytych > 0 })}>
          ⚔ Začít boj
        </button>
      </footer>
    </div>
  );
}

/** Nový žeton nepřítele z dobrodružství na nejbližším volném políčku u bodu `stred`. */
export function zetonNepritele(n: Nepritel, mapa: Mapa, tokenyMapy: Token[], stred: [number, number] | null): Token {
  const [cx, cy] = stred ?? [mapa.podklad.sirka / 2, mapa.podklad.vyska / 2];
  const vel = velikostZetonu(n.staty?.velikost);
  const v = mapa.mrizka.velikost;
  const obsazeno = (x: number, y: number) => tokenyMapy.some((t) => Math.abs(t.x - x) < v * 0.6 && Math.abs(t.y - y) < v * 0.6);
  let pozice = prichytit(cx, cy, vel, mapa.mrizka);
  for (let r = 1; r < 8 && obsazeno(pozice[0], pozice[1]); r++) {
    let nalezeno = false;
    for (let i = -r; i <= r && !nalezeno; i++) {
      for (let j = -r; j <= r && !nalezeno; j++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
        const kand = prichytit(cx + i * v, cy + j * v, vel, mapa.mrizka);
        if (kand[0] < 0 || kand[1] < 0 || kand[0] > mapa.podklad.sirka || kand[1] > mapa.podklad.vyska || obsazeno(kand[0], kand[1])) continue;
        pozice = kand;
        nalezeno = true;
      }
    }
  }
  const hp = n.staty?.hp ?? null;
  return normalizovatToken({
    id: noveId(),
    nazev: dalsiJmeno(n.nazev, tokenyMapy),
    obrazek: n.obrazek,
    barva: BARVY_KATEGORII[n.kategorie] ?? BARVY_KATEGORII.nepritel,
    kategorie: n.kategorie,
    x: pozice[0],
    y: pozice[1],
    velikost: vel,
    hp,
    hpMax: hp,
    nepritelId: n.id,
    ac: n.staty?.ac ?? null,
    rychlost: rychlostZTextu(n.staty?.rychlost),
  });
}

/** Položka iniciativy pro nepřítele bez žetonu (boj bez mapy). */
export function polozkaBezZetonu(n: Nepritel, polozky: PolozkaIniciativy[]): PolozkaIniciativy {
  const hp = n.staty?.hp ?? null;
  const jmena = polozky.map((p) => p.nazev);
  let nazev = n.nazev;
  for (let i = 2; jmena.includes(nazev); i++) nazev = `${n.nazev} ${i}`;
  return { id: noveId(), nazev, hodnota: hodIniciativy(n), tokenId: null, nepritelId: n.id, hrac: false, skryta: false, hp, hpMax: hp };
}

/** Stejní nepřátelé (stejné nepritelId) dostanou stejný hod – první položka skupiny určuje hodnotu. */
function sjednotitSkupiny(polozky: PolozkaIniciativy[], zapnuto: boolean): PolozkaIniciativy[] {
  if (!zapnuto) return polozky;
  const prvni = new Map<number, number>();
  return polozky.map((p) => {
    if (p.hrac || p.nepritelId == null) return p;
    const h = prvni.get(p.nepritelId);
    if (h == null) {
      prvni.set(p.nepritelId, p.hodnota);
      return p;
    }
    return { ...p, hodnota: h };
  });
}
