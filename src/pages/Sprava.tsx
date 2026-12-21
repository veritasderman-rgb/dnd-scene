import { useCallback, useEffect, useState } from 'react';
import { apiSprava, ChybaApi, velikostText } from '../api';
import type { SpravaDobrodruzstvi, SpravaPrehled, SpravaUcet, ZpravaZpetneVazby } from '../types';
import { useJa } from '../spolecne/Prihlaseni';
import '../spolecne/ucet.css';
import './sprava.css';

type Zalozka = 'ucty' | 'zpetna';
type Filtr = '' | 'neovereni' | 'blokovani' | 'nad80' | 'hoste';
type Razeni = 'vytvoreno' | 'ulozeno' | 'prihlaseni';

const NA_STRANU = 25;
const GB = 1024 ** 3;
const MB = 1024 ** 2;
const LIMITY = [256 * MB, 512 * MB, GB, 2 * GB, 5 * GB, 10 * GB, 20 * GB];

function datum(iso: string | null, cas = false) {
  if (!iso) return '–';
  return new Date(iso).toLocaleString('cs-CZ', cas ? { day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' } : { day: 'numeric', month: 'numeric', year: 'numeric' });
}

function pred(iso: string | null) {
  if (!iso) return 'nikdy';
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 60) return min < 1 ? 'právě teď' : `před ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `před ${h} h`;
  const d = Math.round(h / 24);
  if (d < 31) return d === 1 ? 'včera' : `před ${d} dny`;
  return datum(iso);
}

function textChyby(e: unknown, vychozi = 'Něco se nepovedlo') {
  return e instanceof ChybaApi ? e.message : vychozi;
}

function Pruh({ ulozeno, limit }: { ulozeno: number; limit: number }) {
  const pomer = limit > 0 ? Math.min(1, ulozeno / limit) : 0;
  return (
    <div className={`sp-pruh ${pomer >= 0.95 ? 'plno' : pomer >= 0.8 ? 'skoro' : ''}`} role="meter" aria-valuemin={0} aria-valuemax={limit} aria-valuenow={ulozeno} aria-label="Využití úložiště">
      <div style={{ width: `${Math.max(pomer * 100, ulozeno ? 1.5 : 0)}%` }} />
    </div>
  );
}

/** /sprava – přehled pro správce aplikace: účty, úložiště, zpětná vazba. */
export default function Sprava() {
  const ja = useJa();
  const [zalozka, setZalozka] = useState<Zalozka>(new URLSearchParams(location.search).get('z') === 'zpetna' ? 'zpetna' : 'ucty');
  const [nevyrizeno, setNevyrizeno] = useState<number | null>(null);

  useEffect(() => {
    document.title = 'Správa · DnD scéna';
  }, []);

  const prepnout = (z: Zalozka) => {
    setZalozka(z);
    history.replaceState(null, '', z === 'zpetna' ? '/sprava?z=zpetna' : '/sprava');
  };

  let obsah: React.ReactNode;
  if (!ja) obsah = <p className="sp-tlumene">Načítám…</p>;
  else if (!ja.prihlasen || !ja.ucet) {
    obsah = (
      <div className="uc-panel sp-zamceno">
        <h2>Přihlaste se</h2>
        <p>Správa je jen pro správce aplikace.</p>
        <a className="uc-tl zlate" href="/ucet?zpet=%2Fsprava">Přihlásit se</a>
      </div>
    );
  } else if (!ja.ucet.spravce) {
    obsah = (
      <div className="uc-panel sp-zamceno">
        <h2>Sem nemáte přístup</h2>
        <p>Správa je jen pro správce aplikace.</p>
        <a className="uc-tl" href="/">Moje dobrodružství</a>
      </div>
    );
  } else {
    obsah = (
      <>
        <div className="sp-zalozky" role="tablist" aria-label="Části správy">
          <button type="button" role="tab" aria-selected={zalozka === 'ucty'} onClick={() => prepnout('ucty')}>Účty a úložiště</button>
          <button type="button" role="tab" aria-selected={zalozka === 'zpetna'} onClick={() => prepnout('zpetna')}>
            Zpětná vazba {nevyrizeno ? <span className="sp-odznak">{nevyrizeno}</span> : null}
          </button>
        </div>
        {zalozka === 'ucty' ? <Ucty onSouhrn={(n) => setNevyrizeno(n)} /> : <ZpetnaVazba onZmena={(n) => setNevyrizeno(n)} />}
      </>
    );
  }

  return (
    <div className="uc-stranka sp-stranka">
      <header className="uc-lista">
        <a href="/" className="uc-domu">
          <span aria-hidden>✦</span> DnD scéna <span className="sp-lista-stitek">správa</span>
        </a>
        <nav aria-label="Odkazy">
          <a href="/">Dobrodružství</a>
          <a href="/ucet">Účet</a>
        </nav>
      </header>
      <main className="sp-obsah">{obsah}</main>
    </div>
  );
}

/* ================================================================== účty */

function Ucty({ onSouhrn }: { onSouhrn: (nevyrizeno: number) => void }) {
  const [data, setData] = useState<SpravaPrehled | null>(null);
  const [chyba, setChyba] = useState<string | null>(null);
  const [hlaska, setHlaska] = useState<string | null>(null);
  const [hledat, setHledat] = useState('');
  const [q, setQ] = useState('');
  const [filtr, setFiltr] = useState<Filtr>('');
  const [razeni, setRazeni] = useState<Razeni>('vytvoreno');
  const [strana, setStrana] = useState(0);
  const [otevreny, setOtevreny] = useState<string | null>(null);
  const [prepocet, setPrepocet] = useState(false);

  // hledání se pošle až po chvilce bez psaní
  useEffect(() => {
    const t = setTimeout(() => {
      setQ(hledat.trim());
      setStrana(0);
    }, 300);
    return () => clearTimeout(t);
  }, [hledat]);

  const nacist = useCallback(async () => {
    try {
      const d = await apiSprava.prehled({ q, filtr, razeni, strana, naStranu: NA_STRANU });
      setData(d);
      setChyba(null);
      onSouhrn(d.souhrn.zpetnaVazba);
    } catch (e) {
      setChyba(textChyby(e, 'Přehled se nepodařilo načíst'));
    }
  }, [q, filtr, razeni, strana, onSouhrn]);

  useEffect(() => {
    nacist();
  }, [nacist]);

  const s = data?.souhrn;
  const od = data ? data.strana * data.naStranu : 0;

  return (
    <>
      {s && (
        <section className="sp-karty" aria-label="Souhrn">
          <div className="sp-karta">
            <span>Účty</span>
            <b>{s.ucty}</b>
            <small>{s.overeno} ověřených{s.blokovano ? ` · ${s.blokovano} blokovaných` : ''} · {s.hoste ?? 0} hostů{s.hoste7 ? ` (${s.hoste7} za 7 dní)` : ''}</small>
          </div>
          <div className="sp-karta">
            <span>Registrace</span>
            <b>{s.registrace7}</b>
            <small>za 7 dní · {s.registrace30} za 30 dní</small>
          </div>
          <div className="sp-karta">
            <span>Přihlášení za 7 dní</span>
            <b>{s.prihlaseni7}</b>
            <small>{s.aktivni7} aktivních účtů</small>
          </div>
          <div className="sp-karta">
            <span>Dobrodružství</span>
            <b>{s.dobrodruzstvi}</b>
            <small>{s.kampane} kampaní · {s.bezVlastnika} bez vlastníka</small>
          </div>
          <div className="sp-karta">
            <span>Úložiště účtů</span>
            <b>{velikostText(s.ulozeno)}</b>
            <small>
              <button type="button" className="sp-odkaz" disabled={prepocet} onClick={async () => {
                setPrepocet(true);
                setHlaska(null);
                try {
                  const r = await apiSprava.prepocitatVse();
                  setHlaska(`Využití přepočítané u ${r.uctu} účtů.`);
                  await nacist();
                } catch (e) {
                  setHlaska(textChyby(e));
                }
                setPrepocet(false);
              }}>
                {prepocet ? 'Přepočítávám…' : 'Přepočítat vše'}
              </button>
            </small>
          </div>
          <div className="sp-karta">
            <span>Zálohy na serveru</span>
            <b>{s.zalohy}</b>
            <small>{velikostText(s.zalohyBajtu)}</small>
          </div>
        </section>
      )}

      <section className="sp-panel">
        <div className="sp-nastroje">
          <input type="search" className="sp-hledat" placeholder="Hledat e-mail nebo jméno…" value={hledat} onChange={(e) => setHledat(e.target.value)} aria-label="Hledat účet" />
          <div className="sp-filtry" role="group" aria-label="Filtr">
            {([['', 'Vše'], ['neovereni', 'Neověření'], ['blokovani', 'Blokovaní'], ['nad80', 'Nad 80 % limitu'], ['hoste', 'Hosté']] as [Filtr, string][]).map(([f, n]) => (
              <button key={f || 'vse'} type="button" aria-pressed={filtr === f} onClick={() => { setFiltr(f); setStrana(0); }}>
                {n}
              </button>
            ))}
          </div>
          <label className="sp-razeni">
            <span>Řadit</span>
            <select value={razeni} onChange={(e) => { setRazeni(e.target.value as Razeni); setStrana(0); }}>
              <option value="vytvoreno">od nejnovějších</option>
              <option value="ulozeno">podle úložiště</option>
              <option value="prihlaseni">podle přihlášení</option>
            </select>
          </label>
        </div>
        {hlaska && <p className="uc-info">{hlaska}</p>}
        {chyba && <p className="uc-chyba" role="alert">{chyba}</p>}
        {!data ? (
          <p className="sp-tlumene">Načítám účty…</p>
        ) : data.ucty.length === 0 ? (
          <p className="sp-tlumene">Žádný účet neodpovídá.{filtr !== 'hoste' ? ' (Hosté bez registrace jsou pod filtrem Hosté.)' : ''}</p>
        ) : (
          <div className="sp-tabulka" role="table" aria-label="Účty">
            <div className="sp-radek sp-zahlavi" role="row">
              <span role="columnheader">Účet</span>
              <span role="columnheader">Vytvořen</span>
              <span role="columnheader">Přihlášení</span>
              <span role="columnheader">Dobr.</span>
              <span role="columnheader">Úložiště</span>
              <span role="columnheader" aria-label="Akce" />
            </div>
            {data.ucty.map((u) => (
              <RadekUctu key={u.id} u={u} otevreny={otevreny === u.id} prepnout={() => setOtevreny(otevreny === u.id ? null : u.id)} obnovit={nacist} />
            ))}
          </div>
        )}
        {data && data.celkem > data.naStranu && (
          <div className="sp-strankovani">
            <button type="button" className="uc-tl maly" disabled={strana === 0} onClick={() => setStrana(strana - 1)}>← Předchozí</button>
            <span>{od + 1}–{Math.min(od + data.naStranu, data.celkem)} z {data.celkem}</span>
            <button type="button" className="uc-tl maly" disabled={od + data.naStranu >= data.celkem} onClick={() => setStrana(strana + 1)}>Další →</button>
          </div>
        )}
      </section>
    </>
  );
}

function RadekUctu({ u, otevreny, prepnout, obnovit }: { u: SpravaUcet; otevreny: boolean; prepnout: () => void; obnovit: () => Promise<void> }) {
  const pomer = u.limitBajtu ? u.ulozenoBajtu / u.limitBajtu : 0;
  return (
    <div className={`sp-ucet ${otevreny ? 'otevreny' : ''} ${u.blokovan ? 'blokovany' : ''}`} role="rowgroup">
      <div className="sp-radek" role="row">
        <span role="cell" className="sp-kdo">
          <span className="uc-cip-pismeno" aria-hidden>{(u.jmeno || u.email).charAt(0).toUpperCase()}</span>
          <span className="sp-kdo-text">
            <b>{u.jmeno || '(bez jména)'}{u.ja && <span className="uc-stitek">vy</span>}</b>
            <small>
              {u.email}
              {u.host ? <span className="uc-stitek">host</span> : !u.overen && <span className="uc-stitek pozor">neověřený</span>}
              {u.blokovan && <span className="uc-stitek sp-blok">blokovaný</span>}
              {u.spravce && <span className="uc-stitek">správce</span>}
            </small>
          </span>
        </span>
        <span role="cell" className="sp-bunka" data-popis="Vytvořen">{datum(u.vytvoreno)}</span>
        <span role="cell" className="sp-bunka" data-popis="Přihlášení" title={datum(u.posledniPrihlaseni, true)}>{pred(u.posledniPrihlaseni)}</span>
        <span role="cell" className="sp-bunka" data-popis="Dobrodružství">{u.dobrodruzstvi}</span>
        <span role="cell" className="sp-uloziste" data-popis="Úložiště">
          <Pruh ulozeno={u.ulozenoBajtu} limit={u.limitBajtu} />
          <small className={pomer >= 0.8 ? 'pozor' : ''}>{velikostText(u.ulozenoBajtu)} / {velikostText(u.limitBajtu)}</small>
        </span>
        <span role="cell" className="sp-akce-bunka">
          <button type="button" className="uc-tl maly" aria-expanded={otevreny} onClick={prepnout}>{otevreny ? 'Zavřít' : 'Detail'}</button>
        </span>
      </div>
      {otevreny && <DetailUctu u={u} obnovit={obnovit} />}
    </div>
  );
}

function DetailUctu({ u, obnovit }: { u: SpravaUcet; obnovit: () => Promise<void> }) {
  const [stoly, setStoly] = useState<SpravaDobrodruzstvi[] | null>(null);
  const [limit, setLimit] = useState(String(u.limitBajtu));
  const [vlastniMb, setVlastniMb] = useState(String(Math.round(u.limitBajtu / MB)));
  const [mazani, setMazani] = useState('');
  const [pracuje, setPracuje] = useState<string | null>(null);
  const [hlaska, setHlaska] = useState<{ text: string; chyba?: boolean } | null>(null);

  useEffect(() => {
    apiSprava.dobrodruzstvi(u.id).then(setStoly).catch((err) => { console.warn('Dobrodružství účtu se nepodařilo načíst', err); return setStoly([]); });
  }, [u.id]);

  const akce = async (klic: string, f: () => Promise<{ zprava?: string } | void>, ok?: string) => {
    setPracuje(klic);
    setHlaska(null);
    try {
      const r = await f();
      setHlaska({ text: (r && r.zprava) || ok || 'Hotovo.' });
      await obnovit();
    } catch (e) {
      setHlaska({ text: textChyby(e), chyba: true });
    }
    setPracuje(null);
  };

  const novyLimit = limit === 'vlastni' ? Math.round(Number(vlastniMb) * MB) : Number(limit);
  const predvolby = LIMITY.includes(u.limitBajtu) ? LIMITY : [...LIMITY, u.limitBajtu].sort((a, b) => a - b);

  return (
    <div className="sp-detail">
      {hlaska && <p className={hlaska.chyba ? 'uc-chyba' : 'uc-info'} role="status">{hlaska.text}</p>}
      <div className="sp-detail-mrizka">
        <div className="sp-blok-detailu">
          <h3>Limit úložiště</h3>
          <div className="sp-limit">
            <select value={limit} onChange={(e) => setLimit(e.target.value)} aria-label="Limit úložiště">
              {predvolby.map((l) => <option key={l} value={String(l)}>{velikostText(l)}</option>)}
              <option value="vlastni">Vlastní…</option>
            </select>
            {limit === 'vlastni' && (
              <label className="sp-mb">
                <input type="number" min={0} step={64} value={vlastniMb} onChange={(e) => setVlastniMb(e.target.value)} aria-label="Limit v MB" /> MB
              </label>
            )}
            <button type="button" className="uc-tl maly" disabled={pracuje !== null || !Number.isFinite(novyLimit) || novyLimit === u.limitBajtu}
              onClick={() => akce('limit', () => apiSprava.upravitUcet(u.id, { limitBajtu: novyLimit }), `Limit je nastavený na ${velikostText(novyLimit)}.`)}>
              Uložit limit
            </button>
          </div>
          <small className="sp-tlumene">Využito {velikostText(u.ulozenoBajtu)}{u.limitBajtu ? ` (${Math.round((u.ulozenoBajtu / u.limitBajtu) * 100)} %)` : ''}.</small>
        </div>
        <div className="sp-blok-detailu">
          <h3>Účet</h3>
          <div className="sp-tlacitka">
            {!u.overen && !u.host && (
              <button type="button" className="uc-tl maly" disabled={pracuje !== null} onClick={() => akce('overeni', () => apiSprava.upravitUcet(u.id, { overeniZnovu: true }))}>
                Poslat ověření znovu
              </button>
            )}
            {!u.ja && (
              u.blokovan ? (
                <button type="button" className="uc-tl maly" disabled={pracuje !== null} onClick={() => akce('blok', () => apiSprava.upravitUcet(u.id, { blokovan: false }), 'Účet je odblokovaný.')}>
                  Odblokovat
                </button>
              ) : (
                <button type="button" className="uc-tl maly nebezpecne" disabled={pracuje !== null} onClick={() => {
                  if (!confirm(`Zablokovat účet ${u.email}? Odhlásí se ze všech zařízení, nepřihlásí se a jeho dobrodružství nepůjde spravovat (TV a hráči fungují dál).`)) return;
                  akce('blok', () => apiSprava.upravitUcet(u.id, { blokovan: true }), 'Účet je zablokovaný a odhlášený ze všech zařízení.');
                }}>
                  Zablokovat
                </button>
              )
            )}
          </div>
          <small className="sp-tlumene">Registrace {datum(u.vytvoreno, true)} · poslední přihlášení {datum(u.posledniPrihlaseni, true)}</small>
        </div>
      </div>

      <div className="sp-blok-detailu">
        <h3>Dobrodružství ({stoly?.length ?? '…'})</h3>
        {stoly === null ? (
          <p className="sp-tlumene">Načítám…</p>
        ) : stoly.length === 0 ? (
          <p className="sp-tlumene">Žádné vlastní dobrodružství.</p>
        ) : (
          <ul className="sp-stoly">
            {stoly.map((s) => (
              <li key={s.id}>
                <div>
                  <b>{s.nazev}</b>
                  <small>
                    {s.kampan ? `${s.kampan} · ` : ''}{velikostText(s.bajtu)} · {s.scen} scén · {s.map} map · {s.hracu} hráčů · změna {pred(s.upraveno)}
                    {s.zaloh ? ` · ${s.zaloh} záloh` : ''}
                  </small>
                </div>
                <a className="uc-tl maly" href={`/tv/${s.id}`} target="_blank" rel="noopener" title="Obraz pro televizi (jen ke čtení, bez řízení hry)">TV ↗</a>
              </li>
            ))}
          </ul>
        )}
      </div>

      {!u.ja && (
        <form className="sp-blok-detailu sp-mazani" onSubmit={(e) => {
          e.preventDefault();
          akce('smazat', () => apiSprava.upravitUcet(u.id, { smazat: true, potvrzeni: mazani.trim() }), 'Účet je smazaný.');
        }}>
          <h3>Smazat účet</h3>
          <p className="sp-tlumene">Smaže účet, všechna jeho dobrodružství i s nahranými soubory a zálohami a jeho kampaně. Nejde to vrátit.</p>
          <div className="sp-limit">
            <input type="email" autoComplete="off" placeholder={u.email} value={mazani} onChange={(e) => setMazani(e.target.value)} aria-label="Pro potvrzení opište e-mail účtu" />
            <button type="submit" className="uc-tl maly nebezpecne" disabled={pracuje !== null || mazani.trim().toLowerCase() !== u.email}>Smazat navždy</button>
          </div>
        </form>
      )}
    </div>
  );
}

/* ================================================================== zpětná vazba */

const TYPY: Record<string, { nazev: string; ikona: string }> = {
  chyba: { nazev: 'Chyba', ikona: '🐞' },
  napad: { nazev: 'Nápad', ikona: '💡' },
  dotaz: { nazev: 'Dotaz', ikona: '❔' },
};

function kratkyProhlizec(ua = '') {
  const os = /iPhone|iPad/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /Mac OS X/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : /CrOS/.test(ua) ? 'ChromeOS' : /Linux/.test(ua) ? 'Linux' : '';
  const p = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'prohlížeč';
  return os ? `${p} · ${os}` : p;
}

function ZpetnaVazba({ onZmena }: { onZmena: (nevyrizeno: number) => void }) {
  const [zpravy, setZpravy] = useState<ZpravaZpetneVazby[] | null>(null);
  const [jenNove, setJenNove] = useState(false);
  const [chyba, setChyba] = useState<string | null>(null);

  const nacist = useCallback(async () => {
    try {
      const z = await apiSprava.zpetnaVazba(jenNove);
      setZpravy(z);
      if (!jenNove) onZmena(z.filter((x) => !x.vyrizeno).length);
    } catch (e) {
      setChyba(textChyby(e, 'Zprávy se nepodařilo načíst'));
    }
  }, [jenNove, onZmena]);
  useEffect(() => {
    nacist();
  }, [nacist]);

  const akce = async (f: () => Promise<unknown>) => {
    setChyba(null);
    try {
      await f();
      await nacist();
    } catch (e) {
      setChyba(textChyby(e));
    }
  };

  return (
    <section className="sp-panel">
      <div className="sp-nastroje">
        <label className="uc-zaskrt sp-jen-nove">
          <input type="checkbox" checked={jenNove} onChange={(e) => setJenNove(e.target.checked)} />
          <span>Jen nevyřízené</span>
        </label>
      </div>
      {chyba && <p className="uc-chyba" role="alert">{chyba}</p>}
      {zpravy === null ? (
        <p className="sp-tlumene">Načítám…</p>
      ) : zpravy.length === 0 ? (
        <p className="sp-tlumene">{jenNove ? 'Všechno je vyřízené.' : 'Zatím žádná zpětná vazba.'}</p>
      ) : (
        <ul className="sp-zpravy">
          {zpravy.map((z) => {
            const t = TYPY[z.typ] ?? { nazev: z.typ, ikona: '•' };
            const kontakt = z.ucetEmail ?? z.kontakt;
            return (
              <li key={z.id} className={z.vyrizeno ? 'vyrizena' : ''}>
                <div className="sp-zprava-hlava">
                  <span className={`sp-typ ${z.typ}`}><span aria-hidden>{t.ikona}</span> {t.nazev}</span>
                  <span className="sp-tlumene">{datum(z.vytvoreno, true)}</span>
                  {z.vyrizeno && <span className="uc-stitek ok">vyřízeno</span>}
                </div>
                <p className="sp-zprava-text">{z.text}</p>
                <div className="sp-zprava-meta">
                  <span>
                    Od:{' '}
                    {z.ucetEmail ? <>{z.ucetJmeno} (účet)</> : z.kontakt ? 'nepřihlášený' : 'anonym'}
                    {kontakt && <> · <a href={`mailto:${kontakt}?subject=${encodeURIComponent(`Re: DnD scéna – ${t.nazev}`)}`}>{kontakt}</a></>}
                  </span>
                  {z.kontext?.cesta && <span>Stránka: <code>{z.kontext.cesta}</code></span>}
                  {z.kontext?.prohlizec && <span title={z.kontext.prohlizec}>{kratkyProhlizec(z.kontext.prohlizec)}{z.kontext.obrazovka ? ` · ${z.kontext.obrazovka}` : ''}</span>}
                  {z.kontext?.sestaveni && <span>Sestavení: {z.kontext.sestaveni === 'vývoj' ? 'vývoj' : datum(z.kontext.sestaveni, true)}</span>}
                </div>
                <div className="sp-tlacitka">
                  <button type="button" className="uc-tl maly" onClick={() => akce(() => apiSprava.vyriditZpravu(z.id, !z.vyrizeno))}>
                    {z.vyrizeno ? 'Vrátit mezi nevyřízené' : '✓ Vyřízeno'}
                  </button>
                  <button type="button" className="uc-tl maly nebezpecne" onClick={() => confirm('Smazat tuto zprávu?') && akce(() => apiSprava.smazatZpravu(z.id))}>
                    Smazat
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
