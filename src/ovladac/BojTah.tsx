import { useEffect, useMemo, useRef, useState } from 'react';
import './boj-tah.css';
import { api } from '../api';
import { VYCHOZI_RYCHLOST, maxPohyb, metryText, novyTah, stopyNaMetry } from '../boj/pravidla';
import { prepnoutStav, stavZetonu } from '../mapa/stavy';
import { BARVY_KATEGORII, barvaHp } from '../mapa/tokeny';
import { seraditIniciativu } from '../odpocty';
import { STAVY_ZETONU } from '../types';
import type { PravidlaBoje, TahBoje, Token } from '../types';
import BojHp, { maHp, sestavit } from './BojHp';
import type { SheetZvenku } from './BojHp';
import BojTahCil, { spocitatCile } from './BojTahCil';
import BojTahPravidla from './BojTahPravidla';
import { poliText, polozkaNaTahu, rychlostTokenu } from './BojTahPomocne';
import { HINT_SKRYTI, jeSkrytyNepritel, odhalit } from '../boj/odhaleni';
import { haptika, Sheet } from './Komponenty';
import type { Ctx } from './Komponenty';

const cislo = (n: number) => String(n).replace('.', ',');

/** Bojový režim na telefonu: karta „Na tahu“, pohyb, cíl, zásah/léčení, pruh iniciativy a velké „Další tah“. */
export default function BojTah({ c, onTah, onUkoncit }: { c: Ctx; onTah: (smer: 1 | -1) => void; onUkoncit?: () => void }) {
  const { stul, stav } = c;
  const ini = stav.iniciativa;
  const boj = stav.boj;
  const mapa = stul.aktivniMapa;
  const cr = useRef(c);
  cr.current = c;

  const { seznam } = useMemo(() => sestavit(c), [c.stul, c.stav.iniciativa]); // eslint-disable-line react-hooks/exhaustive-deps
  const serazene = useMemo(() => seraditIniciativu(ini.polozky), [ini.polozky]);
  const aktualni = polozkaNaTahu(ini);
  const bAkt = aktualni ? seznam.find((b) => b.klic === aktualni.id) ?? null : null;
  const token = bAkt?.token ?? null;
  const tah: TahBoje | null = boj.tah && aktualni && boj.tah.polozkaId === aktualni.id ? boj.tah : null;

  const [sheet, setSheet] = useState<(SheetZvenku & { puvod: 'cil' | 'ja' }) | null>(null);
  const [pravidla, setPravidla] = useState(false);
  const [stavySheet, setStavySheet] = useState(false);

  /* ---------- tah musí odpovídat tomu, kdo je na tahu (zahájení, ruční přepnutí, žeton přibyl na mapu) */
  const klicTahu = aktualni ? `${aktualni.id}|${token?.id ?? ''}|${boj.tah?.polozkaId ?? ''}|${boj.tah?.tokenId ?? ''}` : '';
  const zapsanyKlic = useRef('');
  useEffect(() => {
    if (!aktualni || !klicTahu || zapsanyKlic.current === klicTahu) return;
    const t = cr.current.stav.boj.tah;
    if (t && t.polozkaId === aktualni.id && t.tokenId === (token?.id ?? null)) return;
    zapsanyKlic.current = klicTahu;
    cr.current.zmenit({ boj: { ...cr.current.stav.boj, tah: novyTah(aktualni.id, token) } });
  }, [klicTahu, aktualni, token]);

  const zapsatTah = (patch: Partial<TahBoje>, vychozi?: TahBoje) => {
    if (!aktualni) return;
    const zaklad = tah ?? vychozi ?? novyTah(aktualni.id, token);
    c.zmenit({ boj: { ...boj, tah: { ...zaklad, ...patch } } });
  };
  const zapsatPravidla = (p: PravidlaBoje) => c.zmenit({ boj: { ...boj, pravidla: p } });

  const zapsatTokeny = (tokeny: Token[]) => {
    if (!mapa) return;
    c.upravit((s) => (s.aktivniMapa ? { ...s, aktivniMapa: { ...s.aktivniMapa, tokeny } } : s));
    api
      .zmenitMapu(mapa.id, { tokeny })
      .then(() => cr.current.obnovit())
      .catch((e) => cr.current.chyba('Nepodařilo se uložit žetony', e));
  };

  /* ---------- pohyb */
  const rychlost = token ? rychlostTokenu(token, stul) : VYCHOZI_RYCHLOST;
  const stopy = mapa?.mrizka.stopy || 5;
  const maxP = mapa ? maxPohyb(rychlost, mapa.mrizka, tah) : 0;
  const ujito = tah?.ujito ?? 0;
  const pomerPohybu = maxP > 0 ? Math.min(1, ujito / maxP) : ujito > 0 ? 1 : 0;
  const preslo = ujito > maxP;

  const vratitNaZacatek = () => {
    if (!token || !tah?.start || !mapa) return;
    haptika(20);
    const s = tah.start;
    zapsatTokeny(mapa.tokeny.map((t) => (t.id === token.id ? { ...t, x: s.x, y: s.y } : t)));
    zapsatTah({ ujito: 0, trasa: [[s.x, s.y]] });
  };
  const jeNaStartu = !token || !tah?.start || (Math.abs(token.x - tah.start.x) < 0.5 && Math.abs(token.y - tah.start.y) < 0.5);

  /* ---------- cíl */
  const radkyCile = useMemo(() => (mapa && token ? spocitatCile(seznam, token, mapa, boj.pravidla.diagonaly) : []), [seznam, token, mapa, boj.pravidla.diagonaly]);
  const cilId = tah?.cil ?? null;
  const cil = radkyCile.find((r) => r.token.id === cilId) ?? null;

  const otevritSheet = (rezim: 'zasah' | 'leceni', klic: string, puvod: 'cil' | 'ja') => {
    haptika(12);
    setSheet({ klic, n: Date.now(), rezim, puvod });
  };

  const minul = () => {
    if (!aktualni || !cil) return;
    haptika(20);
    c.denik(`${aktualni.nazev} minul: ${cil.b.nazev}`, 'boj');
    c.info(`${aktualni.nazev} minul: ${cil.b.nazev}`);
    zapsatTah({ akce: true });
  };

  const prepnoutStavCile = (klic: string) => {
    if (!mapa || !cil) return;
    haptika(8);
    zapsatTokeny(mapa.tokeny.map((t) => (t.id === cil.token.id ? prepnoutStav(t, klic) : t)));
  };

  /* ---------- odhalení skrytého nepřítele (žeton na mapě i iniciativa na TV) */
  const odhalitBojovnika = (polozkaId: string, tokenId: string | null) => {
    haptika(15);
    const o = odhalit(mapa?.tokeny ?? [], ini.polozky, [{ polozkaId, tokenId }]);
    if (mapa && o.tokeny.some((t, i) => t !== mapa.tokeny[i])) zapsatTokeny(o.tokeny);
    c.zmenit({ iniciativa: { ...ini, polozky: o.polozky } });
    c.info('Nepřítel je odhalen');
  };
  const naTahuSkryty = jeSkrytyNepritel(aktualni, token);
  const cilPolozka = cil ? ini.polozky.find((p) => p.id === cil.b.klic) ?? null : null;
  const cilSkryty = cil ? jeSkrytyNepritel(cilPolozka, cil.token) : false;
  const nekdoSkryty = ini.polozky.some((p) => jeSkrytyNepritel(p, p.tokenId ? mapa?.tokeny.find((t) => t.id === p.tokenId) : null));

  /* ---------- pruh iniciativy */
  const idx = aktualni ? serazene.findIndex((p) => p.id === aktualni.id) : 0;
  const pruh = [...serazene.slice(Math.max(0, idx)), ...serazene.slice(0, Math.max(0, idx))];
  const mrtvyPolozky = new Set(seznam.filter((b) => b.mrtvy).map((b) => b.klic));

  const barva = bAkt ? BARVY_KATEGORII[bAkt.kategorie] : '#d4a54a';
  const pomerHp = bAkt && bAkt.hp != null && bAkt.hpMax ? Math.max(0, Math.min(1, bAkt.hp / bAkt.hpMax)) : 0;
  const acNaTahu = token?.ac ?? (aktualni?.nepritelId != null ? stul.nepratele.find((n) => n.id === aktualni.nepritelId)?.staty?.ac ?? null : null);

  if (!aktualni || !bAkt) {
    return (
      <section className="bt-start" aria-label="Na tahu">
        <h2>Nikdo není na tahu</h2>
        <p>V iniciativě nikdo není. Přidej bojovníky ve Správě iniciativy níže, nebo boj vypni a znovu zahaj.</p>
      </section>
    );
  }

  return (
    <div className="bt">
      <div className="bt-hlava">
        <span>
          Na tahu · Kolo {ini.kolo}
        </span>
        <button type="button" className="ov-tl maly bt-ozubene" aria-label="Pravidla boje" onClick={() => setPravidla(true)}>
          ⚙
        </button>
      </div>

      <section className="bt-karta" style={{ ['--kat' as string]: barva }} aria-label="Na tahu">
        <div className="bt-kdo">
          <div className="bt-zeton" aria-hidden>
            {token?.obrazek ? <img src={token.obrazek} alt="" draggable={false} /> : bAkt.nazev.slice(0, 1).toUpperCase()}
          </div>
          <div className="bt-jmeno">
            <b>{bAkt.nazev}</b>
            <small>
              {aktualni.hrac ? 'hráč' : 'nepřítel'}
              {aktualni.skryta ? ' · skrytý před hráči' : ''}
              {' · iniciativa '}
              {aktualni.hodnota}
            </small>
          </div>
          {naTahuSkryty && (
            <button type="button" className="ov-tl maly zlate bt-odhalit" title={HINT_SKRYTI} onClick={() => odhalitBojovnika(aktualni.id, token?.id ?? null)}>
              👁 Odhalit
            </button>
          )}
          {acNaTahu != null && (
            <div className="bt-ac" aria-label={`Obranné číslo ${acNaTahu}`}>
              <b>{acNaTahu}</b>
              <small>OČ</small>
            </div>
          )}
        </div>

        {maHp(bAkt) && (
          <div className="bt-hp">
            <button type="button" className="ov-tl minus" aria-label="Zásah na postavě na tahu" onClick={() => otevritSheet('zasah', bAkt.klic, 'ja')}>
              −
            </button>
            <div className="bt-hp-stred">
              <div className="bt-hp-cislo">
                <b>{bAkt.hp ?? '?'}</b>
                {bAkt.hpMax != null && <small> / {bAkt.hpMax} HP</small>}
              </div>
              {bAkt.hpMax ? (
                <span className="bt-lista" role="meter" aria-valuemin={0} aria-valuemax={bAkt.hpMax} aria-valuenow={bAkt.hp ?? 0}>
                  <span style={{ width: `${pomerHp * 100}%`, background: barvaHp(pomerHp) }} />
                </span>
              ) : null}
            </div>
            <button type="button" className="ov-tl plus" aria-label="Léčení postavy na tahu" onClick={() => otevritSheet('leceni', bAkt.klic, 'ja')}>
              +
            </button>
          </div>
        )}

        {bAkt.stavy.length > 0 && (
          <div className="bt-stavy">
            {bAkt.stavy.map((s) => (
              <span key={s.def.klic} className="zr-stav" style={{ ['--stav' as string]: s.def.barva }}>
                {s.def.nazev}
              </span>
            ))}
          </div>
        )}

        {mapa && token ? (
          <div className={`bt-pohyb ${preslo ? 'preslo' : ''}`}>
            <div className="bt-pohyb-radek">
              <span>Pohyb · {metryText(rychlost)}</span>
              <b aria-live="polite">
                {ujito} / {maxP} polí · {cislo(stopyNaMetry(ujito * stopy))} / {cislo(stopyNaMetry(maxP * stopy))} m
              </b>
            </div>
            <div className="bt-pohyb-lista" role="meter" aria-label="Využitý pohyb" aria-valuemin={0} aria-valuemax={maxP} aria-valuenow={Math.min(ujito, maxP)}>
              <span style={{ width: `${pomerPohybu * 100}%` }} />
            </div>
            {preslo && <div className="bt-pohyb-radek">Překročeno o {poliText(ujito - maxP)}</div>}
            <div className="bt-pohyb-tl">
              <button type="button" className={`ov-tl ${tah?.sprint ? 'aktivni' : ''}`} aria-pressed={Boolean(tah?.sprint)} onClick={() => zapsatTah({ sprint: !tah?.sprint })}>
                Sprint ×2
              </button>
              <button type="button" className={`ov-tl ${tah?.obtiznyTeren ? 'aktivni' : ''}`} aria-pressed={Boolean(tah?.obtiznyTeren)} onClick={() => zapsatTah({ obtiznyTeren: !tah?.obtiznyTeren })}>
                Obtížný terén
              </button>
              <button type="button" className="ov-tl siroke-bt" disabled={jeNaStartu && ujito === 0} onClick={vratitNaZacatek}>
                ↩ Vrátit na začátek
              </button>
            </div>
          </div>
        ) : (
          <p className="ov-napoveda" style={{ margin: 0 }}>
            {mapa ? 'Postava na tahu nemá žeton na mapě, pohyb se neměří.' : 'TV neukazuje mapu, pohyb a cíle nejsou k dispozici.'}
          </p>
        )}

        <div className="bt-zdroje">
          {(
            [
              ['akce', 'Akce'],
              ['bonusova', 'Bonusová'],
              ['reakce', 'Reakce'],
            ] as const
          ).map(([k, nazev]) => (
            <button key={k} type="button" className={`ov-tl ${tah?.[k] ? 'pouzito' : ''}`} aria-pressed={Boolean(tah?.[k])} onClick={() => zapsatTah({ [k]: !tah?.[k] })}>
              {nazev}
              {tah?.[k] ? ' ✓' : ''}
            </button>
          ))}
        </div>
      </section>

      {mapa && token && (
        <section className="bt-sekce" aria-label="Cíl">
          <h3>
            Cíl <small>{cil ? cil.b.nazev : 'vyber, na koho míříš'}</small>
          </h3>
          <BojTahCil radky={radkyCile} aktivniId={token.id} vybrany={cilId} stopy={stopy} onVyber={(id) => zapsatTah({ cil: id })} />
          <div className="bt-akce">
            <button type="button" className="ov-tl zasah" disabled={!cil || !maHp(cil.b)} onClick={() => cil && otevritSheet('zasah', cil.b.klic, 'cil')}>
              Zásah
            </button>
            <button type="button" className="ov-tl minul" disabled={!cil} onClick={minul}>
              Minul
            </button>
            <button type="button" className="ov-tl leceni" disabled={!cil || !maHp(cil.b)} onClick={() => cil && otevritSheet('leceni', cil.b.klic, 'cil')}>
              Léčení
            </button>
            <button type="button" className="ov-tl stav" disabled={!cil} onClick={() => setStavySheet(true)}>
              Stav
            </button>
          </div>
          {cil && cilSkryty && (
            <button type="button" className="ov-tl siroke zlate bt-odhalit-cil" title={HINT_SKRYTI} onClick={() => odhalitBojovnika(cilPolozka?.id ?? cil.b.klic, cil.token.id)}>
              👁 Odhalit: {cil.b.nazev}
            </button>
          )}
        </section>
      )}

      {nekdoSkryty && <p className="bt-hint-skryti">{HINT_SKRYTI}</p>}
      <section aria-label="Pořadí tahů">
        <ol className="bt-pruh">
          {pruh.map((p, i) => {
            const t = (p.tokenId && mapa?.tokeny.find((x) => x.id === p.tokenId)) || null;
            const kat = t?.kategorie ?? (p.hrac ? 'hrac' : 'nepritel');
            return (
              <li key={p.id} className={`${i === 0 ? 'ted' : ''} ${mrtvyPolozky.has(p.id) ? 'mrtvy' : ''}`} style={{ ['--kat' as string]: BARVY_KATEGORII[kat] }} aria-current={i === 0 ? 'true' : undefined}>
                <b>
                  {i === 0 ? '▶ ' : ''}
                  {p.nazev}
                </b>
                <small>
                  {p.hodnota}
                  {p.skryta ? ' 🙈' : ''}
                </small>
              </li>
            );
          })}
        </ol>
      </section>

      <BojHp
        c={c}
        onTah={onTah}
        skrytKartu
        sheetZvenku={sheet}
        onSheetZavren={() => setSheet(null)}
        onPouzit={(rezim) => {
          if (sheet?.puvod === 'cil' && rezim === 'zasah') zapsatTah({ akce: true });
        }}
      />

      <div className="bt-dalsi">
        <button type="button" className="ov-tl" aria-label="Předchozí tah" onClick={() => onTah(-1)}>
          ◀
        </button>
        <button type="button" className="ov-tl zlate" onClick={() => onTah(1)}>
          Další tah ▶
        </button>
        {onUkoncit && (
          <button type="button" className="ov-tl ov-ukoncit-boj bt-ukoncit" aria-label="Ukončit souboj" title="Ukončit souboj (zobrazí shrnutí)" onClick={onUkoncit}>
            <span aria-hidden>⚑</span> Ukončit
          </button>
        )}
      </div>

      {pravidla && <BojTahPravidla pravidla={boj.pravidla} onZmena={zapsatPravidla} onZavrit={() => setPravidla(false)} />}
      {stavySheet && cil && (
        <Sheet nadpis={`Stav: ${cil.b.nazev}`} onZavrit={() => setStavySheet(false)}>
          <div className="bt-stavy" style={{ gap: 8 }}>
            {STAVY_ZETONU.map((s) => {
              const on = Boolean(stavZetonu(cil.token, s.klic));
              return (
                <button key={s.klic} type="button" className={`ov-tl ${on ? 'aktivni' : ''}`} aria-pressed={on} onClick={() => prepnoutStavCile(s.klic)}>
                  <i style={{ width: 10, height: 10, borderRadius: '50%', background: s.barva, display: 'inline-block' }} aria-hidden /> {s.nazev}
                </button>
              );
            })}
          </div>
        </Sheet>
      )}
    </div>
  );
}
