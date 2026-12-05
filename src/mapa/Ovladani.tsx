import { useEffect, useState } from 'react';
import Tip from '../spolecne/Tip';

/* ------------------------------------------------------------------ drobné ovládací prvky */

export function CisloVstup({ hodnota, onZmena, min, max, krok = 1, sirka = 72, prazdne }: { hodnota: number | null; onZmena: (v: number | null) => void; min?: number; max?: number; krok?: number; sirka?: number; prazdne?: boolean }) {
  const [text, setText] = useState(hodnota == null ? '' : String(hodnota));
  const [upravuji, setUpravuji] = useState(false);
  useEffect(() => {
    if (!upravuji) setText(hodnota == null ? '' : String(hodnota));
  }, [hodnota, upravuji]);
  return (
    <input
      className="me-vstup cislo"
      style={{ width: sirka }}
      type="number"
      inputMode="decimal"
      step={krok}
      min={min}
      max={max}
      value={text}
      onFocus={() => setUpravuji(true)}
      onBlur={() => {
        setUpravuji(false);
        setText(hodnota == null ? '' : String(hodnota));
      }}
      onChange={(e) => {
        setText(e.target.value);
        if (e.target.value.trim() === '' && prazdne) return onZmena(null);
        const v = Number(e.target.value.replace(',', '.'));
        if (!Number.isFinite(v)) return;
        if (min != null && v < min) return;
        if (max != null && v > max) return;
        onZmena(v);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
      }}
    />
  );
}

export function Posuvnik({ hodnota, min, max, krok, onZmena }: { hodnota: number; min: number; max: number; krok: number; onZmena: (v: number) => void }) {
  return (
    <input
      className="me-posuvnik"
      type="range"
      min={min}
      max={max}
      step={krok}
      value={hodnota}
      onChange={(e) => onZmena(Number(e.target.value))}
      style={{ ['--vypln' as string]: `${((Math.min(max, Math.max(min, hodnota)) - min) / (max - min)) * 100}%` }}
    />
  );
}

export function Prepinac({ zapnuto, onZmena, popisek, napoveda }: { zapnuto: boolean; onZmena: (v: boolean) => void; popisek: string; napoveda?: string }) {
  const tl = (
    <button type="button" role="switch" aria-checked={zapnuto} className={`me-prepinac ${zapnuto ? 'zap' : ''}`} onClick={() => onZmena(!zapnuto)} title={napoveda}>
      <span>{popisek}</span>
      <i>
        <b />
      </i>
    </button>
  );
  if (!napoveda) return tl;
  return (
    <div className="me-prepinac-obal">
      {tl}
      <Tip nadpis={popisek} strana="dole">
        {napoveda}
      </Tip>
    </div>
  );
}
