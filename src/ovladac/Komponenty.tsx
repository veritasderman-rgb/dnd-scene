import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { chcePrihlaseni, nacistPin, ulozitPin } from '../api';
import { PrihlaseniVyzva } from '../spolecne/Prihlaseni';
import type { Stav, Stul } from '../types';
import Tip from '../spolecne/Tip';

export interface Ctx {
  id: string;
  stul: Stul;
  stav: Stav;
  zmenit: (z: Partial<Stav>) => void;
  upravit: (fn: (s: Stul) => Stul) => void;
  obnovit: () => void;
  /** Zobrazí toast "Nepodařilo se …". */
  chyba: (text: string, e?: unknown) => void;
  info: (text: string, trvaniMs?: number) => void;
  /** Zapíše záznam do deníku sezení (chyby se ignorují). */
  denik: (text: string, typ?: string) => void;
  /** Otevře panel „Hráči“ (osobní odkazy, pozvánky, nastavení pohledu hráčů). */
  otevritHrace: () => void;
  /** Přepne na Text, předvyplní styl Řeč a jméno mluvčího a zaměří řádek textu. */
  mluvi: (jmeno: string) => void;
  predvolbaText: { jmeno: string; n: number } | null;
}

export function haptika(ms = 15) {
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* vibrace je jen doplněk a prohlížeč ji může odmítnout */
  }
}

/** Nadpis sekce s volitelnou nápovědou „?“. `klic` = kotva pro odkazy typu #handouty a hledání. */
export function Sekce({ nadpis, children, extra, tip, klic }: { nadpis: string; children: ReactNode; extra?: ReactNode; tip?: ReactNode; klic?: string }) {
  return (
    <section className="ov-sekce" data-ov={klic}>
      <div className={`ov-sekce-hlava ${tip ? 'ov-tipbox' : ''}`}>
        <h2>
          {nadpis}
          {tip && <Tip nadpis={nadpis}>{tip}</Tip>}
        </h2>
        {extra}
      </div>
      {children}
    </section>
  );
}

export function Posuvnik({
  hodnota,
  min,
  max,
  krok = 1,
  onZmena,
  popisek,
  format,
  tip,
}: {
  hodnota: number;
  min: number;
  max: number;
  krok?: number;
  onZmena: (v: number) => void;
  popisek: string;
  format?: (v: number) => string;
  /** vysvětlení pod „?“ vedle popisku */
  tip?: ReactNode;
}) {
  const [lok, setLok] = useState<number | null>(null);
  const posledni = useRef(0);
  const casovac = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const cekajici = useRef<number | null>(null);
  const cb = useRef(onZmena);
  cb.current = onZmena;

  useEffect(() => () => clearTimeout(casovac.current), []);

  const odeslat = (v: number) => {
    posledni.current = Date.now();
    cekajici.current = null;
    cb.current(v);
  };
  const zmena = (v: number) => {
    setLok(v);
    cekajici.current = v;
    const ubehlo = Date.now() - posledni.current;
    clearTimeout(casovac.current);
    if (ubehlo >= 150) odeslat(v);
    else
      casovac.current = setTimeout(() => {
        if (cekajici.current !== null) odeslat(cekajici.current);
      }, 150 - ubehlo);
  };
  const konec = () => {
    clearTimeout(casovac.current);
    if (cekajici.current !== null) odeslat(cekajici.current);
    setLok(null);
  };
  const v = lok ?? hodnota;
  return (
    <label className={`ov-posuvnik ${tip ? 'ov-tipbox' : ''}`}>
      <span className="ov-posuvnik-radek">
        <span>
          {popisek}
          {tip && <Tip nadpis={popisek}>{tip}</Tip>}
        </span>
        <b>{format ? format(v) : String(Math.round(v))}</b>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={krok}
        value={v}
        onChange={(e) => zmena(Number(e.target.value))}
        onPointerUp={konec}
        onPointerCancel={konec}
        onTouchEnd={konec}
        onMouseUp={konec}
        onKeyUp={konec}
        onBlur={konec}
        style={{ ['--vypln' as string]: `${((v - min) / (max - min)) * 100}%` }}
      />
    </label>
  );
}

export function Prepinac({
  zapnuto,
  onZmena,
  popisek,
  tip,
}: {
  zapnuto: boolean;
  onZmena: (v: boolean) => void;
  popisek: string;
  /** vysvětlení pod „?“ vedle přepínače */
  tip?: ReactNode;
}) {
  const tlacitko = (
    <button
      type="button"
      role="switch"
      aria-checked={zapnuto}
      className={`ov-prepinac ${zapnuto ? 'zap' : ''}`}
      onClick={() => {
        haptika(10);
        onZmena(!zapnuto);
      }}
    >
      <span className="ov-prepinac-popisek">{popisek}</span>
      <span className="ov-prepinac-kolej">
        <span className="ov-prepinac-palec" />
      </span>
    </button>
  );
  if (!tip) return tlacitko;
  return (
    <div className="ov-prep-wrap ov-tipbox prav">
      {tlacitko}
      <Tip nadpis={popisek}>{tip}</Tip>
    </div>
  );
}

export function Segment<T extends string>({
  hodnoty,
  vybrano,
  onVyber,
  mrizka,
}: {
  hodnoty: { klic: T; popisek: string }[];
  vybrano: T;
  onVyber: (k: T) => void;
  mrizka?: boolean;
}) {
  return (
    <div className={`ov-segment ${mrizka ? 'mrizka' : ''}`} role="radiogroup">
      {hodnoty.map((h) => (
        <button
          key={h.klic}
          type="button"
          role="radio"
          aria-checked={vybrano === h.klic}
          className={vybrano === h.klic ? 'aktivni' : ''}
          onClick={() => {
            haptika(8);
            onVyber(h.klic);
          }}
        >
          {h.popisek}
        </button>
      ))}
    </div>
  );
}

export function PinVyzva({ onOk, text }: { onOk: () => void; text?: string }) {
  const [pin, setPin] = useState(nacistPin());
  // dobrodružství s vlastníkem: místo PINu přihlášení účtem
  if (chcePrihlaseni()) return <PrihlaseniVyzva onOk={onOk} />;
  return (
    <form
      className="ov-pin"
      onSubmit={(e) => {
        e.preventDefault();
        ulozitPin(pin.trim());
        onOk();
      }}
    >
      <h2>Zadej PIN</h2>
      <p>{text ?? 'Aplikace je chráněná PINem.'}</p>
      <input
        type="password"
        inputMode="numeric"
        autoComplete="current-password"
        placeholder="PIN aplikace"
        value={pin}
        onChange={(e) => setPin(e.target.value)}
        autoFocus
      />
      <button type="submit" className="ov-tl zlate">
        Potvrdit
      </button>
    </form>
  );
}

export function Listek({ sprava, zavrit }: { sprava: { id: number; text: string; druh: 'chyba' | 'info' }[]; zavrit: (id: number) => void }) {
  return (
    <div className="ov-toasty" aria-live="polite">
      {sprava.map((s) => (
        <button key={s.id} className={`ov-toast ${s.druh}`} onClick={() => zavrit(s.id)}>
          {s.text}
        </button>
      ))}
    </div>
  );
}

/** Zásobník otevřených listů: Escape zavře jen ten nejvrchnější (jeden společný posluchač). */
const otevreneListy: { zavrit: () => void }[] = [];
function klavesaListu(e: KeyboardEvent) {
  if (e.key === 'Escape') otevreneListy[otevreneListy.length - 1]?.zavrit();
}

/** Spodní lišta (na telefonu), případně celoobrazovkový list. */
export function Sheet({
  nadpis,
  onZavrit,
  children,
  siroky,
  plny,
  extra,
}: {
  nadpis: string;
  onZavrit: () => void;
  children: ReactNode;
  siroky?: boolean;
  plny?: boolean;
  extra?: ReactNode;
}) {
  const zavrit = useRef(onZavrit);
  zavrit.current = onZavrit;
  useEffect(() => {
    const polozka = { zavrit: () => zavrit.current() };
    if (!otevreneListy.length) window.addEventListener('keydown', klavesaListu);
    otevreneListy.push(polozka);
    return () => {
      const i = otevreneListy.indexOf(polozka);
      if (i >= 0) otevreneListy.splice(i, 1);
      if (!otevreneListy.length) window.removeEventListener('keydown', klavesaListu);
    };
  }, []);
  return (
    <div className="ov-zaves" onClick={onZavrit}>
      <div
        className={`ov-sheet ${siroky ? 'siroky' : ''} ${plny ? 'plny' : ''}`}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label={nadpis}
      >
        <div className="ov-sheet-hlava">
          <h3>{nadpis}</h3>
          {extra}
          <button type="button" className="ov-tl maly" aria-label="Zavřít" onClick={onZavrit}>
            ✕
          </button>
        </div>
        <div className="ov-sheet-telo">{children}</div>
      </div>
    </div>
  );
}

/** Stepper − hodnota +. */
export function Stepper({
  hodnota,
  min,
  max,
  onZmena,
  popisek,
  format,
}: {
  hodnota: number;
  min: number;
  max: number;
  onZmena: (v: number) => void;
  popisek: string;
  format?: (v: number) => string;
}) {
  return (
    <div className="ov-stepper" role="group" aria-label={popisek}>
      <span className="ov-stepper-popisek">{popisek}</span>
      <button type="button" className="ov-tl maly" aria-label={`${popisek}: méně`} disabled={hodnota <= min} onClick={() => onZmena(Math.max(min, hodnota - 1))}>
        −
      </button>
      <b>{format ? format(hodnota) : hodnota}</b>
      <button type="button" className="ov-tl maly" aria-label={`${popisek}: více`} disabled={hodnota >= max} onClick={() => onZmena(Math.min(max, hodnota + 1))}>
        +
      </button>
    </div>
  );
}
