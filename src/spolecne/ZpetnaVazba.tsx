import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { FormEvent } from 'react';
import { ChybaApi, poslatZpetnouVazbu } from '../api';
import type { TypZpetneVazby } from '../types';
import { useJa } from './Prihlaseni';
import './spolecne.css';

/** Čas sestavení (doplní Vite přes `define`; ve vývoji chybí). */
declare const __BUILD_TIME__: string | undefined;
function sestaveni() {
  try {
    return typeof __BUILD_TIME__ === 'string' ? __BUILD_TIME__ : 'vývoj';
  } catch { // mimo build Vite konstanta __BUILD_TIME__ neexistuje
    return 'vývoj';
  }
}

/** Cesta stránky bez tajných parametrů (klíč hráče k=, tokeny z e-mailů). */
function cestaBezTajemstvi() {
  const u = new URL(location.href);
  for (const k of ['k', 'overit', 'heslo', 'token', 'pin']) u.searchParams.delete(k);
  const q = u.searchParams.toString();
  return u.pathname + (q ? `?${q}` : '');
}

const TYPY: { typ: TypZpetneVazby; nazev: string; ikona: string; napoveda: string }[] = [
  { typ: 'chyba', nazev: 'Chyba', ikona: '🐞', napoveda: 'Co jste dělali, co se stalo a co jste čekali?' },
  { typ: 'napad', nazev: 'Nápad', ikona: '💡', napoveda: 'Co by vám při hře pomohlo?' },
  { typ: 'dotaz', nazev: 'Dotaz', ikona: '❔', napoveda: 'Na co se chcete zeptat?' },
];
const MAX = 2000;

/**
 * Odkaz „Nahlásit chybu / napsat autorovi“, který otevře formulář zpětné vazby.
 * Samostatná komponenta bez povinných vlastností – funguje pro přihlášené Pány jeskyně i anonymní hráče.
 */
export function ZpetnaVazbaTlacitko({ text, className }: { text?: string; className?: string } = {}) {
  const [otevreno, setOtevreno] = useState(false);
  return (
    <>
      <button type="button" className={`zv-odkaz ${className ?? ''}`} onClick={() => setOtevreno(true)} title="Nahlásit chybu, poslat nápad nebo dotaz autorovi aplikace">
        <span aria-hidden>✉</span> {text ?? 'Nahlásit chybu / napsat autorovi'}
      </button>
      {otevreno && createPortal(<ZpetnaVazbaDialog zavrit={() => setOtevreno(false)} />, document.body)}
    </>
  );
}

function ZpetnaVazbaDialog({ zavrit }: { zavrit: () => void }) {
  const ja = useJa();
  const prihlasen = Boolean(ja?.prihlasen && ja.ucet);
  const [typ, setTyp] = useState<TypZpetneVazby>('chyba');
  const [text, setText] = useState('');
  const [kontakt, setKontakt] = useState('');
  const [web, setWeb] = useState('');
  const [stav, setStav] = useState<'psani' | 'odesila' | 'hotovo'>('psani');
  const [chyba, setChyba] = useState<string | null>(null);
  const pole = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    pole.current?.focus();
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && zavrit();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [zavrit]);

  const odeslat = async (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    setStav('odesila');
    setChyba(null);
    try {
      await poslatZpetnouVazbu({
        typ,
        text: text.trim(),
        kontakt: prihlasen ? undefined : kontakt.trim(),
        web,
        kontext: {
          cesta: cestaBezTajemstvi(),
          prohlizec: navigator.userAgent,
          sestaveni: sestaveni(),
          obrazovka: `${window.innerWidth}×${window.innerHeight}`,
        },
      });
      setStav('hotovo');
    } catch (err) {
      setChyba(err instanceof ChybaApi ? err.message : 'Zprávu se nepodařilo odeslat. Zkuste to prosím znovu.');
      setStav('psani');
    }
  };

  const vybrany = TYPY.find((t) => t.typ === typ)!;

  return (
    <div className="zv-pozadi" onMouseDown={(e) => e.target === e.currentTarget && zavrit()}>
      <div className="zv-list" role="dialog" aria-modal="true" aria-labelledby="zv-titul">
        <div className="zv-hlava">
          <h2 id="zv-titul">Napsat autorovi</h2>
          <button type="button" className="zv-zavrit" onClick={zavrit} aria-label="Zavřít">×</button>
        </div>
        {stav === 'hotovo' ? (
          <div className="zv-hotovo">
            <div className="zv-hotovo-ikona" aria-hidden>✦</div>
            <p><b>Díky, zpráva dorazila.</b></p>
            <p>{prihlasen || kontakt.trim() ? 'Když bude potřeba, ozvu se vám e-mailem.' : 'Přečtu si ji co nejdřív.'}</p>
            <button type="button" className="zv-tl zlate" onClick={zavrit}>Zavřít</button>
          </div>
        ) : (
          <form onSubmit={odeslat} className="zv-formular">
            <div className="zv-typy" role="radiogroup" aria-label="O co jde">
              {TYPY.map((t) => (
                <button key={t.typ} type="button" role="radio" aria-checked={typ === t.typ} className={typ === t.typ ? 'aktivni' : ''} onClick={() => setTyp(t.typ)}>
                  <span aria-hidden>{t.ikona}</span> {t.nazev}
                </button>
              ))}
            </div>
            <label className="zv-pole">
              <span>{vybrany.napoveda}</span>
              <textarea ref={pole} required maxLength={MAX} rows={6} value={text} onChange={(e) => setText(e.target.value)} />
              <small className={text.length > MAX * 0.9 ? 'pozor' : ''}>{text.length} / {MAX}</small>
            </label>
            {!prihlasen && (
              <label className="zv-pole">
                <span>Váš e-mail (nepovinný – jen pokud chcete odpověď)</span>
                <input type="email" autoComplete="email" maxLength={200} value={kontakt} onChange={(e) => setKontakt(e.target.value)} />
              </label>
            )}
            {/* past na roboty: skryté pole, člověk ho nevidí ani nevyplní */}
            <label className="zv-past" aria-hidden="true">
              Web
              <input type="text" tabIndex={-1} autoComplete="off" value={web} onChange={(e) => setWeb(e.target.value)} />
            </label>
            <p className="zv-mala">
              Spolu se zprávou se pošle adresa stránky (bez tajných klíčů z odkazů), typ prohlížeče a verze aplikace{prihlasen ? ' a e-mail vašeho účtu' : ''}.
            </p>
            {chyba && <p className="zv-chyba" role="alert">{chyba}</p>}
            <div className="zv-akce">
              <button type="button" className="zv-tl" onClick={zavrit}>Zrušit</button>
              <button type="submit" className="zv-tl zlate" disabled={stav === 'odesila' || !text.trim()}>
                {stav === 'odesila' ? 'Odesílám…' : 'Odeslat'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
