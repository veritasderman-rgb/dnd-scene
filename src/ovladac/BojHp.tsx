import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api';
import { efektivniStavy, prepnoutStav } from '../mapa/stavy';
import { STAVY_ZETONU } from '../types';
import { SVETLA, indexSvetla } from '../mapa/svetla';
import type { EfektivniStav } from '../mapa/stavy';
import { BARVY_KATEGORII, barvaHp } from '../mapa/tokeny';
import { seraditIniciativu } from '../odpocty';
import type { CilZraneni, VysledekZraneni } from '../zraneni';
import { aplikovatZraneni, naTahu as naTahuPolozka } from '../zraneni';
import type { Iniciativa, KategorieZetonu, Mapa, PolozkaIniciativy, Token } from '../types';
import { haptika } from './Komponenty';
import type { Ctx } from './Komponenty';
import ZraneniSheet from './ZraneniSheet';

/* ------------------------------------------------------------------ model bojovníka */

export interface Bojovnik {
  /** id položky iniciativy, jinak id žetonu */
  klic: string;
  nazev: string;
  kategorie: KategorieZetonu;
  polozka: PolozkaIniciativy | null;
  token: Token | null;
  hp: number | null;
  hpMax: number | null;
  hrac: boolean;
  /** nepřítel padl, nebo hráč zemřel */
  mrtvy: boolean;
  /** hráč na 0 HP, ještě naživu */
  bezvedomi: boolean;
  skryty: boolean;
  stavy: EfektivniStav[];
  smrt: { uspechy: number; neuspechy: number } | null;
}

const PORADI_KATEGORII: Record<KategorieZetonu, number> = { nepritel: 0, hrac: 1, npc: 2, objekt: 3 };

export function sestavit(c: Ctx): { seznam: Bojovnik[]; zIniciativy: boolean } {
  const mapa = c.stul.aktivniMapa;
  const ini = c.stav.iniciativa;
  const tokeny = mapa?.tokeny ?? [];

  if (ini.zapnuta && ini.polozky.length) {
    const seznam = seraditIniciativu(ini.polozky).map((p): Bojovnik => {
      const t = (p.tokenId && tokeny.find((x) => x.id === p.tokenId)) || null;
      const np = p.nepritelId != null ? c.stul.nepratele.find((n) => n.id === p.nepritelId) : undefined;
      let hp: number | null;
      let hpMax: number | null;
      if (t) {
        hpMax = t.hpMax ?? null;
        hp = t.hp ?? hpMax;
      } else {
        hpMax = p.hpMax ?? (np?.staty?.hp != null ? np.staty.hp : null);
        hp = p.hp ?? hpMax;
      }
      const hrac = p.hrac || t?.kategorie === 'hrac';
      const smrt = p.smrt ?? null;
      const mrtvyHrac = hrac && ((smrt?.neuspechy ?? 0) >= 3 || Boolean(t?.mrtvy));
      return {
        klic: p.id,
        nazev: p.nazev,
        kategorie: t?.kategorie ?? (hrac ? 'hrac' : 'nepritel'),
        polozka: p,
        token: t,
        hp,
        hpMax,
        hrac,
        mrtvy: hrac ? mrtvyHrac : Boolean(t?.mrtvy) || (hp != null && hp <= 0),
        bezvedomi: hrac && !mrtvyHrac && hp != null && hp <= 0,
        skryty: p.skryta || Boolean(t?.skryty),
        stavy: t && !t.mrtvy ? efektivniStavy(t) : [],
        smrt,
      };
    });
    return { seznam, zIniciativy: true };
  }

  const seznam = tokeny
    .filter((t) => t.kategorie !== 'objekt' || t.hp != null || t.hpMax != null)
    .map((t, i) => ({ t, i }))
    .sort((a, b) => PORADI_KATEGORII[a.t.kategorie] - PORADI_KATEGORII[b.t.kategorie] || a.i - b.i)
    .map(({ t }): Bojovnik => {
      const hpMax = t.hpMax ?? null;
      const hp = t.hp ?? hpMax;
      const hrac = t.kategorie === 'hrac';
      return {
        klic: t.id,
        nazev: t.nazev || 'Bez jména',
        kategorie: t.kategorie,
        polozka: null,
        token: t,
        hp,
        hpMax,
        hrac,
        mrtvy: t.mrtvy,
        bezvedomi: hrac && !t.mrtvy && hp != null && hp <= 0,
        skryty: t.skryty,
        stavy: t.mrtvy ? [] : efektivniStavy(t),
        smrt: null,
      };
    });
  return { seznam, zIniciativy: false };
}

export const maHp = (b: Bojovnik) => b.hp != null || b.hpMax != null;

/** Připraví cíl pro aplikovatZraneni (nepřítel z bestiáře bez uložených HP dostane HP ze statbloku). */
export function pripravitCil(b: Bojovnik, ini: Iniciativa): { ini: Iniciativa; cil: CilZraneni } | null {
  if (b.token) return { ini, cil: { druh: 'token', tokenId: b.token.id } };
  if (!b.polozka) return null;
  const id = b.polozka.id;
  const sem = ini.polozky.find((p) => p.id === id);
  if (!sem) return null;
  if (sem.hp == null && sem.hpMax == null && b.hpMax != null) {
    return {
      ini: { ...ini, polozky: ini.polozky.map((p) => (p.id === id ? { ...p, hp: b.hp, hpMax: b.hpMax } : p)) },
      cil: { druh: 'iniciativa', polozkaId: id },
    };
  }
  return { ini, cil: { druh: 'iniciativa', polozkaId: id } };
}

/** Výpočet bez zápisu (náhled v listu). */
export function nahledZraneni(b: Bojovnik, mapa: Mapa | null, ini: Iniciativa, zmena: number, polovina: boolean): { hp: number | null; hpMax: number | null } | null {
  const p = pripravitCil(b, ini);
  if (!p) return null;
  const r = aplikovatZraneni(mapa, p.ini, p.cil, { zmena, polovina });
  return r ? r.nove : null;
}

/* ------------------------------------------------------------------ zpětné vrácení */

interface Zaloha {
  tokeny: { id: string; hp: number | null; stavy: string[] | undefined; mrtvy: boolean }[];
  polozky: { id: string; hp: number | null | undefined; hpMax: number | null | undefined; smrt: PolozkaIniciativy['smrt'] }[];
}

interface Zprava {
  id: number;
  text: string;
  zaloha: Zaloha | null;
  odebrat: { id: string; nazev: string }[];
}

export interface SheetZvenku {
  klic: string;
  n: number;
  /** jen zásah, nebo jen léčení (jinak obojí) */
  rezim?: 'zasah' | 'leceni';
}

/**
 * Seznam bojovníků se zásahy a léčením. V bojovém režimu na telefonu (BojTah) se karta „Na tahu“ skryje
 * (`skrytKartu`) a list zásahu/léčení se otevírá zvenku (`sheetZvenku`).
 */
export default function BojHp({
  c,
  onTah,
  skrytKartu,
  sheetZvenku,
  onSheetZavren,
  onPouzit,
}: {
  c: Ctx;
  onTah: (smer: 1 | -1) => void;
  skrytKartu?: boolean;
  sheetZvenku?: SheetZvenku | null;
  onSheetZavren?: () => void;
  /** po potvrzeném zásahu / léčení: výsledek pro vnější UI (např. započtení akce) */
  onPouzit?: (rezim: 'zasah' | 'leceni') => void;
}) {
  const ini = c.stav.iniciativa;
  const cr = useRef(c);
  cr.current = c;
  const { seznam, zIniciativy } = useMemo(() => sestavit(c), [c.stul, c.stav.iniciativa]); // eslint-disable-line react-hooks/exhaustive-deps
  const serazene = useMemo(() => seraditIniciativu(ini.polozky), [ini.polozky]);
  const aktualni = naTahuPolozka(ini, serazene);
  const bAktualni = zIniciativy && aktualni ? seznam.find((b) => b.klic === aktualni.id) ?? null : null;

  const [sheetVlastni, setSheet] = useState<SheetZvenku | null>(null);
  const sheet = sheetZvenku ?? sheetVlastni;
  const [zprava, setZprava] = useState<Zprava | null>(null);
  const casovac = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(casovac.current), []);

  const ukazZpravu = (z: Omit<Zprava, 'id'>) => {
    clearTimeout(casovac.current);
    setZprava({ ...z, id: Date.now() });
    casovac.current = setTimeout(() => setZprava(null), z.zaloha || z.odebrat.length ? 10000 : 4000);
  };

  /* ---------- zápisy */
  const zapsatTokeny = (tokeny: Token[]) => {
    const m = cr.current.stul.aktivniMapa;
    if (!m) return;
    cr.current.upravit((s) => (s.aktivniMapa ? { ...s, aktivniMapa: { ...s.aktivniMapa, tokeny } } : s));
    api
      .zmenitMapu(m.id, { tokeny })
      .then(() => cr.current.obnovit())
      .catch((e) => cr.current.chyba('Nepodařilo se uložit životy', e));
  };

  /* ---------- úpravy postavy (stavy, světlo, skrytí, padl) */
  const [upravovany, setUpravovany] = useState<string | null>(null);
  const upravitToken = (b: Bojovnik, fn: (t: Token) => Token) => {
    const m = cr.current.stul.aktivniMapa;
    if (!b.token || !m) return;
    zapsatTokeny(m.tokeny.map((t) => (t.id === b.token!.id ? fn(t) : t)));
  };
  const prepnoutSkryti = (b: Bojovnik) => {
    const skryt = !b.skryty;
    upravitToken(b, (t) => ({ ...t, skryty: skryt }));
    if (b.polozka) {
      const i = cr.current.stav.iniciativa;
      cr.current.zmenit({ iniciativa: { ...i, polozky: i.polozky.map((p) => (p.id === b.polozka!.id ? { ...p, skryta: skryt } : p)) } });
    }
  };

  const potvrdit = (cile: { b: Bojovnik; polovina: boolean }[], zmena: number, kdo: string | null) => {
    const k = cr.current;
    let mapa: Mapa | null = k.stul.aktivniMapa;
    let novaIni: Iniciativa = k.stav.iniciativa;
    const puvodniIni = novaIni;
    const zaloha: Zaloha = { tokeny: [], polozky: [] };
    const vysledky: { b: Bojovnik; r: VysledekZraneni }[] = [];
    let zmenaMapy = false;
    let zmenaIni = false;

    for (const { b, polovina } of cile) {
      const p = pripravitCil(b, novaIni);
      if (!p) continue;
      if (b.token) {
        const t = mapa?.tokeny.find((x) => x.id === b.token!.id);
        if (t) zaloha.tokeny.push({ id: t.id, hp: t.hp, stavy: t.stavy, mrtvy: t.mrtvy });
      }
      const pol = puvodniIni.polozky.find((x) => x.id === b.polozka?.id);
      if (pol) zaloha.polozky.push({ id: pol.id, hp: pol.hp, hpMax: pol.hpMax, smrt: pol.smrt ?? null });
      const r = aplikovatZraneni(mapa, p.ini, p.cil, { zmena, polovina, kdo });
      if (!r) continue;
      if (r.tokeny && mapa) {
        mapa = { ...mapa, tokeny: r.tokeny };
        zmenaMapy = true;
      }
      if (r.iniciativa) {
        novaIni = r.iniciativa;
        zmenaIni = true;
      }
      // hráč se žetonem: záchrany proti smrti drží položka iniciativy
      if (r.tokeny && b.polozka && r.hrac) {
        const hp = r.nove.hp ?? 0;
        novaIni = {
          ...novaIni,
          polozky: novaIni.polozky.map((x) => (x.id === b.polozka!.id ? { ...x, smrt: hp <= 0 ? x.smrt ?? { uspechy: 0, neuspechy: 0 } : null } : x)),
        };
        zmenaIni = true;
      }
      vysledky.push({ b, r });
    }
    if (!vysledky.length) return;

    if (zmenaMapy && mapa) zapsatTokeny(mapa.tokeny);
    if (zmenaIni) k.zmenit({ iniciativa: novaIni });
    for (const v of vysledky) k.denik(v.r.zapis, 'hp');
    haptika(25);

    const padli = vysledky.filter((v) => v.r.padl && !v.r.hrac);
    const odebrat = padli.filter((v) => v.b.polozka).map((v) => ({ id: v.b.polozka!.id, nazev: v.b.nazev }));
    const radky = vysledky.map((v) => (v.r.padl && !v.r.hrac ? `${v.b.nazev} padl` : v.r.padl && v.r.hrac ? `${v.b.nazev} je v bezvědomí` : v.r.zapis));
    const text = radky.length <= 2 ? radky.join(' · ') : `${radky.slice(0, 2).join(' · ')} · a ${radky.length - 2} dalších`;
    ukazZpravu({ text, zaloha, odebrat });
    setSheet(null);
    onSheetZavren?.();
    onPouzit?.(zmena < 0 ? 'zasah' : 'leceni');
  };

  const vratit = (z: Zaloha, text: string) => {
    const k = cr.current;
    const m = k.stul.aktivniMapa;
    if (m && z.tokeny.length) {
      const tokeny = m.tokeny.map((t) => {
        const o = z.tokeny.find((x) => x.id === t.id);
        return o ? { ...t, hp: o.hp, stavy: o.stavy, mrtvy: o.mrtvy } : t;
      });
      zapsatTokeny(tokeny);
    }
    if (z.polozky.length) {
      const i = k.stav.iniciativa;
      k.zmenit({
        iniciativa: {
          ...i,
          polozky: i.polozky.map((p) => {
            const o = z.polozky.find((x) => x.id === p.id);
            return o ? { ...p, hp: o.hp, hpMax: o.hpMax, smrt: o.smrt } : p;
          }),
        },
      });
    }
    k.denik(`Zpět: ${text}`, 'hp');
    setZprava(null);
    k.info('Vráceno zpět');
  };

  const odebratZIniciativy = (ids: string[]) => {
    const i = cr.current.stav.iniciativa;
    const naTahuId = i.polozky[i.naTahu]?.id;
    const polozky = i.polozky.filter((p) => !ids.includes(p.id));
    let nt = polozky.findIndex((p) => p.id === naTahuId);
    if (nt < 0) nt = Math.min(i.naTahu, Math.max(0, polozky.length - 1));
    cr.current.zmenit({ iniciativa: { ...i, polozky, naTahu: nt } });
    setZprava(null);
  };

  /* ---------- záchrany proti smrti */
  const upravitPolozku = (id: string, fn: (p: PolozkaIniciativy) => PolozkaIniciativy) => {
    const i = cr.current.stav.iniciativa;
    cr.current.zmenit({ iniciativa: { ...i, polozky: i.polozky.map((p) => (p.id === id ? fn(p) : p)) } });
  };

  const prepnoutZachranu = (b: Bojovnik, druh: 'uspechy' | 'neuspechy', n: number) => {
    if (!b.polozka) return;
    haptika(15);
    const stare = b.smrt ?? { uspechy: 0, neuspechy: 0 };
    const nove = { ...stare, [druh]: stare[druh] === n ? n - 1 : n };
    const k = cr.current;
    if (nove.uspechy >= 3) {
      upravitPolozku(b.polozka.id, (p) => ({ ...p, smrt: null }));
      k.info(`${b.nazev} je stabilizován`);
      k.denik(`${b.nazev}: stabilizován (3 úspěšné záchrany)`, 'hp');
      return;
    }
    upravitPolozku(b.polozka.id, (p) => ({ ...p, smrt: nove }));
    if (nove.neuspechy >= 3 && stare.neuspechy < 3) {
      const m = k.stul.aktivniMapa;
      if (b.token && m) zapsatTokeny(m.tokeny.map((t) => (t.id === b.token!.id ? { ...t, mrtvy: true } : t)));
      k.info(`${b.nazev} zemřel`);
      k.denik(`${b.nazev}: zemřel (3 neúspěšné záchrany)`, 'hp');
    }
  };

  const zacitZachrany = (b: Bojovnik) => {
    if (b.polozka) upravitPolozku(b.polozka.id, (p) => ({ ...p, smrt: { uspechy: 0, neuspechy: 0 } }));
  };

  const prirozena20 = (b: Bojovnik) => {
    const k = cr.current;
    const p = pripravitCil(b, k.stav.iniciativa);
    if (!p) return;
    const r = aplikovatZraneni(k.stul.aktivniMapa, p.ini, p.cil, { zmena: 1 - (b.hp ?? 0), kdo: null });
    if (!r) return;
    let novaIni = r.iniciativa ?? p.ini;
    if (r.tokeny) {
      zapsatTokeny(r.tokeny);
      novaIni = { ...novaIni, polozky: novaIni.polozky.map((x) => (x.id === b.polozka?.id ? { ...x, smrt: null } : x)) };
    }
    if (r.iniciativa || b.polozka) k.zmenit({ iniciativa: novaIni });
    k.denik(`${b.nazev}: přirozená 20 na záchraně proti smrti → 1 HP`, 'hp');
    k.info(`${b.nazev}: přirozená 20, vstává s 1 HP`);
    haptika(30);
  };

  /* ---------- vykreslení */
  const barvaTahu = bAktualni ? BARVY_KATEGORII[bAktualni.kategorie] : '#d4a54a';
  const otevrit = (b: Bojovnik) => {
    haptika(10);
    setSheet({ klic: b.klic, n: Date.now() });
  };
  const bSheet = sheet ? seznam.find((b) => b.klic === sheet.klic) ?? null : null;

  return (
    <>
      {skrytKartu ? null : zIniciativy && bAktualni && aktualni ? (
        <section className="zr-tah" style={{ ['--kat' as string]: barvaTahu }} aria-label="Na tahu">
          <div className="zr-tah-horni">
            <span>Na tahu</span>
            <span>Kolo {ini.kolo}</span>
          </div>
          <button type="button" className="zr-tah-jmeno" onClick={() => otevrit(bAktualni)} aria-label={`Zásah nebo léčení: ${bAktualni.nazev}`}>
            <b>{bAktualni.nazev}</b>
            {maHp(bAktualni) && bAktualni.hp != null && bAktualni.hpMax != null && (
              <span className="zr-tah-hp">
                {bAktualni.hp}/{bAktualni.hpMax} HP
              </span>
            )}
          </button>
          <div className="zr-tah-tl">
            <button type="button" className="ov-tl" aria-label="Předchozí tah" onClick={() => onTah(-1)}>
              ◀
            </button>
            <button type="button" className="ov-tl zlate" onClick={() => onTah(1)}>
              Další tah ▶
            </button>
          </div>
        </section>
      ) : (
        <section className="zr-tah prazdny" aria-label="Na tahu">
          <div className="zr-tah-horni">
            <span>Boj</span>
            <span>{ini.zapnuta ? `Kolo ${ini.kolo}` : 'Vypnuto'}</span>
          </div>
          <p>
            {ini.polozky.length
              ? 'Iniciativa je vypnutá, seznam níže ukazuje žetony na mapě. Zapni boj dole v Iniciativě.'
              : 'Nikdo v boji. Seznam níže ukazuje žetony na aktivní mapě, přidat do boje můžeš dole.'}
          </p>
        </section>
      )}

      <section className="ov-sekce zr-sekce" data-ov="hp">
        <div className="ov-sekce-hlava">
          <h2>{zIniciativy ? 'Bojovníci' : 'Žetony na mapě'}</h2>
          <span className="tx-stav">{seznam.length}</span>
        </div>
        {seznam.length === 0 ? (
          <p className="ov-prazdno">{c.stul.aktivniMapa ? 'Na mapě nejsou žádné žetony.' : 'TV neukazuje mapu. Spusť mapu v záložce Mapy nebo přidej bojovníky do iniciativy.'}</p>
        ) : (
          <ul className="zr-seznam">
            {seznam.map((b) => (
              <Radek
                key={b.klic}
                b={b}
                naTahu={Boolean(aktualni && b.polozka?.id === aktualni.id)}
                onOtevrit={() => otevrit(b)}
                onZachrana={prepnoutZachranu}
                onZacit={zacitZachrany}
                onNat20={prirozena20}
                upravy={upravovany === b.klic}
                onUpravy={() => setUpravovany((u) => (u === b.klic ? null : b.klic))}
                onToken={(fn) => upravitToken(b, fn)}
                onSkryti={() => prepnoutSkryti(b)}
              />
            ))}
          </ul>
        )}
      </section>

      {zprava && (
        <div className="zr-zprava" role="status" aria-live="polite" key={zprava.id}>
          <span className="zr-zprava-text">{zprava.text}</span>
          <div className="zr-zprava-tl">
            {zprava.odebrat.length > 0 && (
              <button type="button" className="ov-tl maly" onClick={() => odebratZIniciativy(zprava.odebrat.map((o) => o.id))}>
                {zprava.odebrat.length === 1 ? 'Odebrat z iniciativy' : `Odebrat padlé (${zprava.odebrat.length})`}
              </button>
            )}
            {zprava.zaloha && (
              <button type="button" className="ov-tl maly zlate" onClick={() => vratit(zprava.zaloha!, zprava.text)}>
                Zpět
              </button>
            )}
          </div>
        </div>
      )}

      {bSheet && (
        <ZraneniSheet
          key={sheet!.n}
          vse={seznam}
          vychozi={bSheet}
          utocnici={zIniciativy ? serazene.map((p) => p.nazev) : seznam.map((b) => b.nazev)}
          vychoziUtocnik={zIniciativy && aktualni ? aktualni.nazev : ''}
          nahled={(b, zmena, pol) => nahledZraneni(b, c.stul.aktivniMapa, c.stav.iniciativa, zmena, pol)}
          onPotvrdit={potvrdit}
          rezim={sheet!.rezim}
          onZavrit={() => {
            setSheet(null);
            onSheetZavren?.();
          }}
        />
      )}
    </>
  );
}

/* ------------------------------------------------------------------ řádek */

function Radek({
  b,
  naTahu,
  onOtevrit,
  onZachrana,
  onZacit,
  onNat20,
  upravy,
  onUpravy,
  onToken,
  onSkryti,
}: {
  upravy: boolean;
  onUpravy: () => void;
  onToken: (fn: (t: Token) => Token) => void;
  onSkryti: () => void;
  b: Bojovnik;
  naTahu: boolean;
  onOtevrit: () => void;
  onZachrana: (b: Bojovnik, druh: 'uspechy' | 'neuspechy', n: number) => void;
  onZacit: (b: Bojovnik) => void;
  onNat20: (b: Bojovnik) => void;
}) {
  const pomer = b.hp != null && b.hpMax ? Math.max(0, Math.min(1, b.hp / b.hpMax)) : 0;
  const barva = BARVY_KATEGORII[b.kategorie];
  const smrt = b.smrt ?? { uspechy: 0, neuspechy: 0 };
  const zemrel = b.hrac && b.mrtvy;
  return (
    <li className={`zr-polozka ${naTahu ? 'na-tahu' : ''} ${b.mrtvy ? 'mrtvy' : ''} ${b.bezvedomi ? 'bezvedomi' : ''} ${b.skryty ? 'skryty' : ''}`} style={{ ['--kat' as string]: barva }}>
      <button type="button" className="zr-radek" onClick={onOtevrit} aria-label={`Zásah nebo léčení: ${b.nazev}`}>
        <span className="zr-znak" aria-hidden>
          {b.mrtvy ? '☠' : b.bezvedomi ? '💤' : naTahu ? '▶' : ''}
        </span>
        <span className="zr-jmeno">
          <span className="zr-jmeno-radek">
            <b>{b.nazev}</b>
            {b.skryty && (
              <span className="zr-skryty" title="Skrytý před hráči" aria-label="Skrytý před hráči">
                🙈
              </span>
            )}
          </span>
          {maHp(b) && b.hpMax ? (
            <span className="zr-hp-lista" role="meter" aria-valuemin={0} aria-valuemax={b.hpMax} aria-valuenow={b.hp ?? 0}>
              <span style={{ width: `${pomer * 100}%`, background: barvaHp(pomer) }} />
            </span>
          ) : null}
          {b.stavy.length > 0 && (
            <span className="zr-stavy">
              {b.stavy.slice(0, 4).map((s) => (
                <span key={s.def.klic} className="zr-stav" style={{ ['--stav' as string]: s.def.barva }}>
                  {s.def.nazev}
                </span>
              ))}
              {b.stavy.length > 4 && <span className="zr-stav">+{b.stavy.length - 4}</span>}
            </span>
          )}
        </span>
        <span className="zr-hp">
          {b.hp != null ? (
            <>
              <b>{b.hp}</b>
              {b.hpMax != null && <small>/{b.hpMax}</small>}
            </>
          ) : (
            <small>bez HP</small>
          )}
        </span>
      </button>

      {b.token && (
        <button type="button" className="zr-upravy-tl" onClick={onUpravy} aria-expanded={upravy} aria-label={`Upravit: ${b.nazev}`}>
          {upravy ? '▴ Zavřít úpravy' : '✎ Stavy, světlo, skrytí'}
        </button>
      )}
      {upravy && b.token && (() => {
        const t = b.token;
        const iSv = indexSvetla(t.svetlo);
        const maji = new Set(b.stavy.map((x) => x.def.klic));
        return (
          <div className="zr-upravy">
            <div className="zr-upravy-stavy">
              {b.stavy.map((x) => (
                <button key={x.def.klic} type="button" className="zr-stav" style={{ ['--stav' as string]: x.def.barva }} onClick={() => onToken((z) => prepnoutStav(z, x.def.klic, false))} aria-label={`Odebrat stav ${x.def.nazev}`}>
                  {x.def.nazev} ✕
                </button>
              ))}
              <select value="" onChange={(e) => e.target.value && onToken((z) => prepnoutStav(z, e.target.value, true))} aria-label="Přidat stav">
                <option value="">＋ Stav…</option>
                {STAVY_ZETONU.filter((x) => !maji.has(x.klic)).map((x) => <option key={x.klic} value={x.klic}>{x.nazev}</option>)}
              </select>
            </div>
            <label>
              <span>💡 Světlo</span>
              <select value={iSv} onChange={(e) => { const v = SVETLA[Number(e.target.value)]?.svetlo ?? null; onToken((z) => ({ ...z, svetlo: v })); }}>
                {iSv < 0 && <option value={-1}>Vlastní ({t.svetlo?.jasne}/{t.svetlo?.sere} st.)</option>}
                {SVETLA.map((x, k) => <option key={x.nazev} value={k}>{x.nazev}{x.svetlo ? ` (${x.svetlo.jasne}+${x.svetlo.sere} st.)` : ''}</option>)}
              </select>
            </label>
            <label>
              <span>👁 Vidění ve tmě</span>
              <select value={t.videniVeTme ?? 0} onChange={(e) => { const v = Number(e.target.value) || null; onToken((z) => ({ ...z, videniVeTme: v })); }}>
                {[0, 30, 60, 90, 120].concat([0, 30, 60, 90, 120].includes(t.videniVeTme ?? 0) ? [] : [t.videniVeTme ?? 0]).map((v) => <option key={v} value={v}>{v ? `${v} stop` : 'Nemá'}</option>)}
              </select>
            </label>
            <div className="zr-upravy-tlacitka">
              <button type="button" className="ov-tl maly" onClick={onSkryti}>{b.skryty ? '👁 Odhalit' : '🙈 Skrýt'}</button>
              <button type="button" className="ov-tl maly" onClick={() => onToken((z) => ({ ...z, mrtvy: !z.mrtvy }))}>{t.mrtvy ? '♥ Oživit' : '☠ Padl'}</button>
            </div>
          </div>
        );
      })()}

      {b.hrac && b.polozka && (b.bezvedomi || zemrel) && (
        <div className="zr-smrt">
          {zemrel ? (
            <span className="zr-smrt-vysledek zemrel">Zemřel</span>
          ) : b.smrt ? (
            <>
              <div className="zr-smrt-hlava">Záchrany proti smrti</div>
              <div className="zr-smrt-kolecka">
                <span className="zr-smrt-skupina uspech" role="group" aria-label="Úspěchy">
                  {[1, 2, 3].map((n) => (
                    <button key={n} type="button" className={smrt.uspechy >= n ? 'plne' : ''} aria-pressed={smrt.uspechy >= n} aria-label={`Úspěch ${n}`} onClick={() => onZachrana(b, 'uspechy', n)}>
                      ✓
                    </button>
                  ))}
                </span>
                <span className="zr-smrt-skupina neuspech" role="group" aria-label="Neúspěchy">
                  {[1, 2, 3].map((n) => (
                    <button key={n} type="button" className={smrt.neuspechy >= n ? 'plne' : ''} aria-pressed={smrt.neuspechy >= n} aria-label={`Neúspěch ${n}`} onClick={() => onZachrana(b, 'neuspechy', n)}>
                      ✗
                    </button>
                  ))}
                </span>
              </div>
              <button type="button" className="ov-tl siroke zr-nat20" onClick={() => onNat20(b)}>
                Přirozená 20 → 1 HP
              </button>
            </>
          ) : (
            <div className="zr-smrt-stabilni">
              <span className="zr-smrt-vysledek">Stabilizován</span>
              <button type="button" className="ov-tl maly" onClick={() => onZacit(b)}>
                Znovu záchrany
              </button>
              <button type="button" className="ov-tl maly" onClick={() => onNat20(b)}>
                Nat. 20 → 1 HP
              </button>
            </div>
          )}
        </div>
      )}
    </li>
  );
}
