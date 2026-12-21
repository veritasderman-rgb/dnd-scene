import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { api, apiHost, apiUcet, ChybaApi, velikostText, zapomenoutPrihlaseni } from '../api';
import type { StulPrehled } from '../types';
import { ZalohyDobrodruzstvi } from '../sprava/Zalohy';
import { ZpetnaVazbaTlacitko } from '../spolecne/ZpetnaVazba';
import type { Ja, RelaceUctu } from '../api';
import { nacistJa } from '../spolecne/Prihlaseni';
import { PrevodHosta } from '../ukazka/HostBanner';
import '../spolecne/ucet.css';

type Zalozka = 'prihlaseni' | 'registrace' | 'odkaz' | 'zapomenute';

function parametry() {
  return new URLSearchParams(location.search);
}

/** Kam po přihlášení: jen cesty v rámci aplikace. */
function zpet() {
  const z = parametry().get('zpet') || '/';
  return z.startsWith('/') && !z.startsWith('//') && !z.startsWith('/\\') ? z : '/';
}

function textChyby(e: unknown, vychozi: string) {
  return e instanceof ChybaApi ? e.message : vychozi;
}

function popisZarizeni(ua: string) {
  if (!ua) return 'Neznámé zařízení';
  const os = /iPhone|iPad/.test(ua) ? 'iPhone/iPad' : /Android/.test(ua) ? 'Android' : /Mac OS X/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : '';
  const prohl = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : /curl/.test(ua) ? 'curl' : 'Prohlížeč';
  return os ? `${prohl} · ${os}` : prohl;
}

function datum(iso: string) {
  return new Date(iso).toLocaleString('cs-CZ', { day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export default function Ucet() {
  const [ja, setJa] = useState<Ja | null>(null);
  const [hlaska, setHlaska] = useState<{ text: string; chyba?: boolean } | null>(null);
  const p = parametry();
  const tokenOvereni = p.get('overit');
  const tokenHesla = p.get('heslo');

  const nacist = useCallback(async () => {
    setJa(await nacistJa(true));
  }, []);

  useEffect(() => {
    document.title = 'Účet · DnD scéna';
    if (tokenOvereni) {
      // odkaz z e-mailu (přihlášení nebo ověření e-mailu) – token hned zmizí z adresy
      history.replaceState(null, '', '/ucet');
      apiUcet
        .overitToken(tokenOvereni)
        .then(async () => {
          zapomenoutPrihlaseni();
          setHlaska({ text: 'Hotovo – jste přihlášeni a e-mail je ověřený.' });
          await nacist();
        })
        .catch(async (e) => {
          setHlaska({ text: textChyby(e, 'Odkaz se nepodařilo ověřit'), chyba: true });
          await nacist();
        });
      return;
    }
    nacist();
  }, [nacist, tokenOvereni]);

  return (
    <div className="uc-stranka">
      <header className="uc-lista">
        <a href="/" className="uc-domu">
          <span aria-hidden>✦</span> DnD scéna
        </a>
        <nav aria-label="Odkazy">
          {ja?.ucet?.spravce && <a href="/sprava">Správa</a>}
          <a href="/navod#ucty">Návod</a>
          <a href="/zasady">Zásady údajů</a>
        </nav>
      </header>
      <main className="uc-obsah">
        {hlaska && <p className={hlaska.chyba ? 'uc-chyba' : 'uc-info'} role="status">{hlaska.text}</p>}
        {ja === null ? (
          <p className="uc-podtitul">Načítám…</p>
        ) : tokenHesla ? (
          <NoveHeslo token={tokenHesla} />
        ) : ja.prihlasen && ja.ucet ? (
          <Profil ja={ja} obnovit={nacist} hlaska={setHlaska} />
        ) : (
          <Prihlaseni ja={ja} />
        )}
        <p className="uc-zpetna">
          Něco nefunguje, nebo máte nápad? <ZpetnaVazbaTlacitko />
        </p>
      </main>
    </div>
  );
}

/* ------------------------------------------------------------------ nepřihlášený */

function Prihlaseni({ ja }: { ja: Ja }) {
  const p = parametry();
  const [zalozka, setZalozka] = useState<Zalozka>(p.has('registrace') ? 'registrace' : 'prihlaseni');
  const [email, setEmail] = useState(p.get('email') ?? '');
  const [heslo, setHeslo] = useState('');
  const [jmeno, setJmeno] = useState('');
  const [souhlas, setSouhlas] = useState(false);
  const [kod, setKod] = useState('');
  const [odeslano, setOdeslano] = useState<string | null>(null);
  const [chyba, setChyba] = useState<string | null>(null);
  const [pracuje, setPracuje] = useState(false);

  const prepnout = (z: Zalozka) => {
    setZalozka(z);
    setChyba(null);
    setOdeslano(null);
  };

  const hotovo = () => {
    zapomenoutPrihlaseni();
    location.href = zpet();
  };

  const odeslat = async (e: FormEvent) => {
    e.preventDefault();
    setPracuje(true);
    setChyba(null);
    try {
      if (zalozka === 'prihlaseni') {
        await apiUcet.prihlaseni(email.trim(), heslo);
        hotovo();
        return;
      }
      if (zalozka === 'registrace') {
        await apiUcet.registrace(email.trim(), jmeno.trim(), heslo);
        hotovo();
        return;
      }
      if (zalozka === 'odkaz' && odeslano) {
        await apiUcet.overitKod(email.trim(), kod.trim());
        hotovo();
        return;
      }
      const r = zalozka === 'odkaz' ? await apiUcet.odkaz(email.trim()) : await apiUcet.zapomenute(email.trim());
      setOdeslano(r.zprava);
    } catch (err) {
      setChyba(textChyby(err, 'Něco se nepovedlo, zkuste to prosím znovu'));
    }
    setPracuje(false);
  };

  const zalozky: [Zalozka, string][] = [
    ['prihlaseni', 'Přihlášení'],
    ['registrace', 'Nový účet'],
    ['odkaz', 'Odkazem'],
    ['zapomenute', 'Heslo'],
  ];

  return (
    <>
      <h1>Účet Pána jeskyně</h1>
      <p className="uc-podtitul">Každý Pán jeskyně vidí jen svá dobrodružství. Hráči a televize účet nepotřebují.</p>
      <div className="uc-zalozky" role="tablist" aria-label="Způsob přihlášení">
        {zalozky.map(([z, n]) => (
          <button key={z} type="button" role="tab" aria-selected={zalozka === z} onClick={() => prepnout(z)}>
            {n}
          </button>
        ))}
      </div>
      <form className="uc-panel" onSubmit={odeslat}>
        {zalozka === 'prihlaseni' && <h2>Přihlášení heslem</h2>}
        {zalozka === 'registrace' && (
          <>
            <h2>Vytvořit účet</h2>
            <p>Registrace je zdarma. Stačí e-mail, jméno a heslo.</p>
          </>
        )}
        {zalozka === 'odkaz' && (
          <>
            <h2>Přihlášení odkazem z e-mailu</h2>
            <p>{ja.posta ? 'Pošleme vám jednorázový odkaz a šestimístný kód, platí 15 minut.' : 'Přihlášení e-mailem zatím není k dispozici – provozovatel ještě nenastavil odesílání e-mailů. Použijte heslo.'}</p>
          </>
        )}
        {zalozka === 'zapomenute' && (
          <>
            <h2>Zapomenuté heslo</h2>
            <p>{ja.posta ? 'Pošleme vám odkaz, přes který si nastavíte nové heslo.' : 'Obnova hesla e-mailem zatím není k dispozici. Napište provozovateli webu.'}</p>
          </>
        )}

        <label className="uc-pole">
          <span>E-mail</span>
          <input type="email" autoComplete={zalozka === 'registrace' ? 'email' : 'username'} required value={email} disabled={Boolean(odeslano)} onChange={(e) => setEmail(e.target.value)} />
        </label>
        {zalozka === 'registrace' && (
          <label className="uc-pole">
            <span>Jméno nebo přezdívka</span>
            <input type="text" autoComplete="nickname" required maxLength={80} value={jmeno} onChange={(e) => setJmeno(e.target.value)} />
          </label>
        )}
        {(zalozka === 'prihlaseni' || zalozka === 'registrace') && (
          <label className="uc-pole">
            <span>Heslo</span>
            <input type="password" autoComplete={zalozka === 'registrace' ? 'new-password' : 'current-password'} required minLength={zalozka === 'registrace' ? 8 : undefined} value={heslo} onChange={(e) => setHeslo(e.target.value)} />
            {zalozka === 'registrace' && <small>Aspoň 8 znaků.</small>}
          </label>
        )}
        {zalozka === 'registrace' && (
          <label className="uc-zaskrt">
            <input type="checkbox" checked={souhlas} onChange={(e) => setSouhlas(e.target.checked)} />
            <span>
              Rozumím, jak se zpracovávají moje údaje (<a className="odkaz" href="/zasady" target="_blank" rel="noreferrer">zásady zpracování údajů</a>).
            </span>
          </label>
        )}
        {odeslano && <p className="uc-info">{odeslano}</p>}
        {zalozka === 'odkaz' && odeslano && (
          <label className="uc-pole">
            <span>Kód z e-mailu</span>
            <input type="text" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} required value={kod} onChange={(e) => setKod(e.target.value.replace(/\D/g, ''))} />
          </label>
        )}
        {chyba && <p className="uc-chyba" role="alert">{chyba}</p>}
        {!(zalozka === 'zapomenute' && odeslano) && (
          <button
            type="submit"
            className="uc-tl zlate"
            disabled={pracuje || !email.trim() || (zalozka === 'registrace' && (!souhlas || !jmeno.trim() || heslo.length < 8)) || (zalozka === 'prihlaseni' && !heslo) || ((zalozka === 'odkaz' || zalozka === 'zapomenute') && !ja.posta)}
          >
            {pracuje
              ? 'Moment…'
              : zalozka === 'prihlaseni'
                ? 'Přihlásit se'
                : zalozka === 'registrace'
                  ? 'Vytvořit účet'
                  : zalozka === 'odkaz'
                    ? odeslano ? 'Přihlásit kódem' : 'Poslat odkaz'
                    : 'Poslat odkaz pro nové heslo'}
          </button>
        )}
      </form>
    </>
  );
}

function NoveHeslo({ token }: { token: string }) {
  const [heslo, setHeslo] = useState('');
  const [chyba, setChyba] = useState<string | null>(null);
  const [pracuje, setPracuje] = useState(false);
  const odeslat = async (e: FormEvent) => {
    e.preventDefault();
    setPracuje(true);
    setChyba(null);
    try {
      await apiUcet.noveHesloTokenem(token, heslo);
      location.href = '/ucet';
    } catch (err) {
      setChyba(textChyby(err, 'Heslo se nepodařilo změnit'));
      setPracuje(false);
    }
  };
  return (
    <>
      <h1>Nové heslo</h1>
      <form className="uc-panel" onSubmit={odeslat}>
        <p>Zvolte nové heslo k účtu. Ze všech ostatních zařízení vás to odhlásí.</p>
        <label className="uc-pole">
          <span>Nové heslo</span>
          <input type="password" autoComplete="new-password" minLength={8} required autoFocus value={heslo} onChange={(e) => setHeslo(e.target.value)} />
          <small>Aspoň 8 znaků.</small>
        </label>
        {chyba && <p className="uc-chyba" role="alert">{chyba}</p>}
        <button type="submit" className="uc-tl zlate" disabled={pracuje || heslo.length < 8}>
          {pracuje ? 'Ukládám…' : 'Uložit heslo a přihlásit'}
        </button>
      </form>
    </>
  );
}

/* ------------------------------------------------------------------ přihlášený */

function Profil({ ja, obnovit, hlaska }: { ja: Ja; obnovit: () => Promise<void>; hlaska: (h: { text: string; chyba?: boolean } | null) => void }) {
  const u = ja.ucet!;
  const [jmeno, setJmeno] = useState(u.jmeno);
  const [stare, setStare] = useState('');
  const [nove, setNove] = useState('');
  const [relace, setRelace] = useState<RelaceUctu[] | null>(null);
  const [mazani, setMazani] = useState('');
  const [pracuje, setPracuje] = useState<string | null>(null);
  const host = u.email.endsWith('@host.invalid');
  const [konecHosta, setKonecHosta] = useState<string | null>(null);
  const [prevod, setPrevod] = useState(false);
  useEffect(() => {
    if (!host) return;
    apiHost.stav().then((s) => setKonecHosta(s.konec)).catch((err) => console.warn('Stav hostovského účtu se nepodařilo načíst', err));
  }, [host]);

  const nactiRelace = useCallback(() => {
    apiUcet.relace().then(setRelace).catch((err) => { console.warn('Přihlášená zařízení se nepodařilo načíst', err); return setRelace([]); });
  }, []);
  useEffect(() => nactiRelace(), [nactiRelace]);

  const akce = async (klic: string, f: () => Promise<unknown>, ok?: string) => {
    setPracuje(klic);
    hlaska(null);
    try {
      await f();
      if (ok) hlaska({ text: ok });
    } catch (e) {
      hlaska({ text: textChyby(e, 'Něco se nepovedlo'), chyba: true });
    }
    setPracuje(null);
  };

  const pomer = u.limitBajtu > 0 ? Math.min(1, u.ulozenoBajtu / u.limitBajtu) : 0;
  const vracet = zpet();

  return (
    <>
      <h1>Váš účet</h1>
      {vracet !== '/' && (
        <p className="uc-podtitul">
          <a className="odkaz" href={vracet} style={{ color: 'var(--zlato-svetle)' }}>
            ← Zpět, odkud jste přišli
          </a>
        </p>
      )}
      <section className="uc-panel">
        <div className="uc-profil">
          <span className="uc-cip-pismeno" aria-hidden>{(u.jmeno || u.email).charAt(0).toUpperCase()}</span>
          <div>
            <b>{u.jmeno}</b>
            <span>
              {host ? 'Host bez registrace' : u.email}
              {host ? <span className="uc-stitek pozor">host</span> : u.overen ? <span className="uc-stitek ok">ověřený</span> : <span className="uc-stitek pozor">neověřený</span>}
              {u.spravce && <span className="uc-stitek">správce</span>}
            </span>
          </div>
        </div>
        {host && (
          <div className="uc-host-panel">
            <p>
              <b>Jsi host.</b> Zkoušíš aplikaci bez účtu: tvoje dobrodružství jsou uložená na serveru a patří k cookie v tomto prohlížeči. Ovladač na mobilu, e-mailové pozvánky a větší úložiště fungují až s účtem.
            </p>
            <p>
              {konecHosta
                ? `Bez aktivity data zmizí nejdřív ${new Date(konecHosta).toLocaleDateString('cs-CZ', { day: 'numeric', month: 'numeric', year: 'numeric' })}.`
                : 'Po 7 dnech bez aktivity data zmizí.'}
            </p>
            <button type="button" className="uc-tl zlate" onClick={() => setPrevod(true)}>
              Vytvořit účet a nechat si vše
            </button>
          </div>
        )}
        {prevod && <PrevodHosta zavrit={() => setPrevod(false)} />}
        {!host && !u.overen && ja.posta && (
          <p>
            E-mail zatím není ověřený. Přihlásit se můžete i tak, ověření ale potřebujete, aby se vám objevily pozvánky od jiných Pánů jeskyně.{' '}
            <button type="button" className="uc-tl maly" disabled={pracuje === 'overeni'} onClick={() => akce('overeni', () => apiUcet.overeniZnovu(), 'Ověřovací e-mail je na cestě.')}>
              Poslat ověření znovu
            </button>
          </p>
        )}
        <div className="uc-radek" style={{ justifyContent: 'flex-start' }}>
          <a className="uc-tl zlate" href="/">Moje dobrodružství</a>
          <button
            type="button"
            className="uc-tl"
            onClick={async () => {
              await apiUcet.odhlaseni().catch((err) => console.warn('Odhlášení selhalo', err));
              location.href = '/';
            }}
          >
            Odhlásit se
          </button>
        </div>
      </section>

      <form
        className="uc-panel"
        onSubmit={(e) => {
          e.preventDefault();
          akce('jmeno', async () => {
            await apiUcet.profil(jmeno.trim());
            await obnovit();
          }, 'Jméno je uložené.');
        }}
      >
        <h2>Jméno</h2>
        <label className="uc-pole">
          <span>Jak vás uvidí spoluvypravěči</span>
          <input type="text" maxLength={80} value={jmeno} onChange={(e) => setJmeno(e.target.value)} />
        </label>
        <button type="submit" className="uc-tl" disabled={pracuje === 'jmeno' || !jmeno.trim() || jmeno.trim() === u.jmeno}>
          Uložit jméno
        </button>
      </form>

      <section className="uc-panel">
        <h2>Úložiště</h2>
        <div className={`uc-pruh ${pomer >= 0.95 ? 'plno' : ''}`} role="meter" aria-valuemin={0} aria-valuemax={u.limitBajtu} aria-valuenow={u.ulozenoBajtu} aria-label="Využití úložiště">
          <div style={{ width: `${Math.max(pomer * 100, u.ulozenoBajtu ? 1 : 0)}%` }} />
        </div>
        <p>
          Využito {velikostText(u.ulozenoBajtu)} z {velikostText(u.limitBajtu)} – scény, mapy, žetony, zvuky a handouty, které jste nahráli.
        </p>
        <button
          type="button"
          className="uc-tl maly"
          style={{ justifySelf: 'start' }}
          disabled={pracuje === 'prepocet'}
          onClick={() => akce('prepocet', async () => {
            await apiUcet.prepocitat();
            await obnovit();
          }, 'Využití je přepočítané.')}
        >
          Přepočítat
        </button>
      </section>

      <ZalohySekce />

      {!host && <form
        className="uc-panel"
        onSubmit={(e) => {
          e.preventDefault();
          akce('heslo', async () => {
            await apiUcet.zmenaHesla(stare, nove);
            setStare('');
            setNove('');
            nactiRelace();
          }, 'Heslo je změněné. Ostatní zařízení jsme odhlásili.');
        }}
      >
        <h2>Změna hesla</h2>
        <input type="text" autoComplete="username" value={u.email} readOnly hidden />
        {u.maHeslo && (
          <label className="uc-pole">
            <span>Současné heslo</span>
            <input type="password" autoComplete="current-password" required value={stare} onChange={(e) => setStare(e.target.value)} />
          </label>
        )}
        <label className="uc-pole">
          <span>Nové heslo</span>
          <input type="password" autoComplete="new-password" minLength={8} required value={nove} onChange={(e) => setNove(e.target.value)} />
          <small>Aspoň 8 znaků.</small>
        </label>
        <button type="submit" className="uc-tl" disabled={pracuje === 'heslo' || nove.length < 8 || (u.maHeslo && !stare)}>
          Změnit heslo
        </button>
      </form>}

      <section className="uc-panel">
        <h2>Přihlášená zařízení</h2>
        {relace === null ? (
          <p>Načítám…</p>
        ) : (
          <ul className="uc-relace">
            {relace.map((r) => (
              <li key={r.id}>
                <div>
                  <b>
                    {popisZarizeni(r.zarizeni)}
                    {r.aktualni && <span className="uc-stitek ok">toto zařízení</span>}
                  </b>
                  <small>přihlášeno {datum(r.vytvoreno)}</small>
                </div>
                {!r.aktualni && (
                  <button type="button" className="uc-tl maly" onClick={() => akce('relace', async () => { await apiUcet.odhlasitRelaci(r.id); nactiRelace(); })}>
                    Odhlásit
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        <button
          type="button"
          className="uc-tl maly"
          style={{ justifySelf: 'start' }}
          disabled={pracuje === 'vsude' || (relace?.length ?? 0) < 2}
          onClick={() => akce('vsude', async () => { await apiUcet.odhlasitVsude(); nactiRelace(); }, 'Odhlásili jsme všechna ostatní zařízení.')}
        >
          Odhlásit všude jinde
        </button>
      </section>

      <form
        className="uc-panel nebezpecny"
        onSubmit={(e) => {
          e.preventDefault();
          akce('smazat', async () => {
            await (host ? apiUcet.smazatHosta(mazani.trim()) : apiUcet.smazat(mazani.trim()));
            location.href = '/';
          });
        }}
      >
        <h2>{host ? 'Smazat vše' : 'Smazat účet'}</h2>
        {host ? (
          <p>
            Smažou se <b>všechna dobrodružství</b> ze zkoušení (i ukázka) se scénami, mapami a nahranými soubory a tento host zanikne. Nejde to vrátit. Chceš-li si je nechat, nejdřív si výše vytvoř účet.
          </p>
        ) : (
          <p>
            Smaže se účet <b>i všechna vaše dobrodružství</b> se scénami, mapami, hráči a nahranými soubory a také vaše kampaně. Nejde to vrátit – zálohy si můžete předem stáhnout výše v části Zálohy dobrodružství (nebo na úvodní stránce). Dobrodružství, kde jste jen spoluvypravěč, zůstanou jejich vlastníkům.
          </p>
        )}
        {host ? (
          <label className="uc-pole">
            <span>Pro potvrzení napište SMAZAT</span>
            <input type="text" autoComplete="off" autoCapitalize="characters" value={mazani} onChange={(e) => setMazani(e.target.value)} placeholder="SMAZAT" />
          </label>
        ) : (
          <label className="uc-pole">
            <span>Pro potvrzení opište svůj e-mail</span>
            <input type="email" autoComplete="off" value={mazani} onChange={(e) => setMazani(e.target.value)} placeholder={u.email} />
          </label>
        )}
        <button type="submit" className="uc-tl nebezpecne" disabled={pracuje === 'smazat' || (host ? mazani.trim().toUpperCase() !== 'SMAZAT' : mazani.trim().toLowerCase() !== u.email)}>
          {host ? 'Smazat vše navždy' : 'Smazat účet navždy'}
        </button>
      </form>
      <p className="uc-podtitul">
        <button
          type="button"
          className="odkaz"
          style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer', color: 'var(--zlato-svetle)', font: 'inherit' }}
          onClick={() => (window as unknown as { openCookieSettings?: () => void }).openCookieSettings?.()}
        >
          Nastavení cookies (měření návštěvnosti)
        </button>
      </p>
    </>
  );
}

/* ------------------------------------------------------------------ zálohy dobrodružství */

function ZalohySekce() {
  const [stoly, setStoly] = useState<StulPrehled[] | null>(null);
  const [vybrane, setVybrane] = useState('');
  useEffect(() => {
    api
      .seznamStolu()
      .then((s) => {
        setStoly(s);
        const z = new URLSearchParams(location.search).get('zalohy');
        setVybrane(z && s.some((x) => x.id === z) ? z : s[0]?.id ?? '');
      })
      .catch((err) => { console.warn('Seznam dobrodružství se nepodařilo načíst', err); return setStoly([]); });
  }, []);
  return (
    <section className="uc-panel" id="zalohy">
      <h2>Zálohy dobrodružství</h2>
      {stoly === null ? (
        <p>Načítám dobrodružství…</p>
      ) : stoly.length === 0 ? (
        <p>Zatím nemáte žádné dobrodružství, není co zálohovat.</p>
      ) : (
        <>
          <label className="uc-pole">
            <span>Dobrodružství</span>
            <select className="uc-vyber" value={vybrane} onChange={(e) => setVybrane(e.target.value)}>
              {stoly.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nazev}
                  {s.role === 'spoluvypravec' ? ' (spoluvypravěč)' : ''}
                </option>
              ))}
            </select>
          </label>
          {vybrane && <ZalohyDobrodruzstvi id={vybrane} />}
        </>
      )}
    </section>
  );
}
