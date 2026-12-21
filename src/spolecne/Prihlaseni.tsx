import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { apiUcet, ChybaApi, chcePrihlaseni, zapomenoutPrihlaseni } from '../api';
import type { Ja } from '../api';
import './ucet.css';

/** Přihlášený účet (null = načítá se). Sdílený dotaz pro všechny čipy na stránce. */
let sdileny: Promise<Ja> | null = null;
export function nacistJa(znovu = false) {
  if (!sdileny || znovu) sdileny = apiUcet.ja().catch((err) => { console.warn('Zjištění přihlášeného účtu selhalo', err); return ({ prihlasen: false, posta: false }); });
  return sdileny;
}

export function useJa() {
  const [ja, setJa] = useState<Ja | null>(null);
  useEffect(() => {
    let ok = true;
    nacistJa().then((j) => ok && setJa(j));
    return () => {
      ok = false;
    };
  }, []);
  return ja;
}

export function adresaUctu(zpet = true) {
  return zpet ? `/ucet?zpet=${encodeURIComponent(location.pathname + location.search)}` : '/ucet';
}

export async function odhlasit(kam = '/') {
  await apiUcet.odhlaseni().catch((err) => console.warn('Odhlášení selhalo', err));
  location.href = kam;
}

/** Malý čip účtu do horních lišt: jméno + odkaz na účet, nebo „Přihlásit“. */
export function UcetCip({ kompaktni = false }: { kompaktni?: boolean }) {
  const ja = useJa();
  if (!ja) return <span className="uc-cip uc-cip-prazdny" aria-hidden />;
  if (!ja.prihlasen || !ja.ucet) {
    return (
      <a className="uc-cip" href={adresaUctu()}>
        <span aria-hidden>👤</span> {kompaktni ? '' : 'Přihlásit'}
      </a>
    );
  }
  return (
    <a className="uc-cip prihlasen" href="/ucet" title={`Účet: ${ja.ucet.email}`}>
      <span className="uc-cip-pismeno" aria-hidden>{(ja.ucet.jmeno || ja.ucet.email).charAt(0).toUpperCase()}</span>
      {!kompaktni && <span className="uc-cip-jmeno">{ja.ucet.jmeno}</span>}
    </a>
  );
}

/**
 * Výzva k přihlášení na stránkách PJ, když dobrodružství patří účtu a požadavek k němu nemá přístup
 * (u původních dobrodružství bez vlastníka se dál ukazuje PIN).
 */
export function PrihlaseniVyzva({ onOk }: { onOk: () => void }) {
  const stav = chcePrihlaseni();
  const ja = useJa();
  const [email, setEmail] = useState('');
  const [heslo, setHeslo] = useState('');
  const [chyba, setChyba] = useState<string | null>(null);
  const [pracuje, setPracuje] = useState(false);
  const jiny = Boolean(stav?.jinyUcet && ja?.prihlasen);

  const prihlasit = async (e: FormEvent) => {
    e.preventDefault();
    setPracuje(true);
    setChyba(null);
    try {
      await apiUcet.prihlaseni(email.trim(), heslo);
      zapomenoutPrihlaseni();
      await nacistJa(true);
      onOk();
    } catch (err) {
      setChyba(err instanceof ChybaApi ? err.message : 'Přihlášení se nepovedlo');
    }
    setPracuje(false);
  };

  return (
    <div className="uc-vyzva-obal">
      <div className="uc-vyzva">
        <div className="uc-logo" aria-hidden>✦</div>
        {jiny ? (
          <>
            <h1>Tohle dobrodružství patří jinému Pánovi jeskyně</h1>
            <p>
              Jste přihlášeni jako <b>{ja?.ucet?.jmeno}</b> ({ja?.ucet?.email}). Požádejte vlastníka dobrodružství, ať vás přidá jako spoluvypravěče – pak se vám tu otevře.
            </p>
            <div className="uc-radek">
              <a className="uc-tl" href="/">Moje dobrodružství</a>
              <button type="button" className="uc-tl zlate" onClick={() => odhlasit(adresaUctu())}>
                Přihlásit jiným účtem
              </button>
            </div>
          </>
        ) : (
          <>
            <h1>Přihlaste se</h1>
            <p>Tohle dobrodružství patří účtu Pána jeskyně. Hráči ani televize přihlášení nepotřebují – stačí jim jejich odkazy.</p>
            <form className="uc-formular" onSubmit={prihlasit}>
              <label className="uc-pole">
                <span>E-mail</span>
                <input type="email" autoComplete="username" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} />
              </label>
              <label className="uc-pole">
                <span>Heslo</span>
                <input type="password" autoComplete="current-password" required value={heslo} onChange={(e) => setHeslo(e.target.value)} />
              </label>
              {chyba && <p className="uc-chyba" role="alert">{chyba}</p>}
              <button type="submit" className="uc-tl zlate" disabled={pracuje || !email.trim() || !heslo}>
                {pracuje ? 'Přihlašuji…' : 'Přihlásit se'}
              </button>
            </form>
            <p className="uc-mala">
              <a href={adresaUctu()}>Jiné možnosti přihlášení, zapomenuté heslo nebo nový účet</a>
            </p>
          </>
        )}
      </div>
    </div>
  );
}
