import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

export type RezimKlavesnice = 'zasah' | 'leceni' | 'nastavit';

export const TYPY_ZRANENI = ['sečné', 'bodné', 'drtivé', 'ohnivé', 'chladné', 'bleskové', 'hromové', 'kyselinové', 'jedové', 'nekrotické', 'zářivé', 'psychické', 'silové'];

const NADPISY: Record<RezimKlavesnice, string> = { zasah: 'Zásah', leceni: 'Léčení', nastavit: 'Nastavit životy' };
const TLACITKA: Record<RezimKlavesnice, string> = { zasah: 'Odečíst', leceni: 'Vyléčit', nastavit: 'Nastavit' };

/**
 * Číselná klávesnice pro PJ: zásah / léčení / přímé nastavení HP. Velká tlačítka (iPad), náhled výsledku,
 * polovina (úspěšná záchrana, odolnost) a volitelný typ zranění do deníku. Klávesnice počítače funguje taky.
 */
export default function Klavesnice({
  rezim,
  cil,
  nahled,
  polovinaPovolena = true,
  onPotvrdit,
  onZavrit,
}: {
  rezim: RezimKlavesnice;
  /** komu („Skřet 2“, „3 cíle“) */
  cil: string;
  /** text náhledu pro zadané číslo („12 → 4 HP“) */
  nahled?: (n: number, polovina: boolean) => string | null;
  polovinaPovolena?: boolean;
  onPotvrdit: (n: number, polovina: boolean, typ: string | null) => void;
  onZavrit: () => void;
}) {
  const [text, setText] = useState('');
  const [polovina, setPolovina] = useState(false);
  const [typ, setTyp] = useState<string | null>(null);
  const [typy, setTypy] = useState(false);
  const n = Number(text || 0);
  const mozno = rezim === 'nastavit' ? text !== '' : n > 0;

  const cifra = (d: string) => setText((c) => {
    const x = (c + d).replace(/^0+(?=\d)/, '');
    return x.length > 3 ? c : x;
  });
  const pricist = (k: number) => setText((c) => String(Math.min(999, Number(c || 0) + k)));
  const potvrdit = () => mozno && onPotvrdit(n, rezim === 'zasah' && polovina, rezim === 'zasah' ? typ : null);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (/^[0-9]$/.test(e.key)) cifra(e.key);
      else if (e.key === 'Backspace') setText((c) => c.slice(0, -1));
      else if (e.key === 'Enter') potvrdit();
      else if (e.key === 'Escape') onZavrit();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });

  const nh = nahled && (mozno || rezim === 'nastavit') ? nahled(n, polovina) : null;

  return createPortal(
    <div className="bjk-zaves" onClick={onZavrit}>
      <div className={`bjk ${rezim}`} role="dialog" aria-modal="true" aria-label={`${NADPISY[rezim]}: ${cil}`} onClick={(e) => e.stopPropagation()}>
        <header className="bjk-hlava">
          <div>
            <small>{NADPISY[rezim]}</small>
            <b>{cil}</b>
          </div>
          <button type="button" className="bj-ikona" onClick={onZavrit} aria-label="Zavřít">✕</button>
        </header>
        <div className="bjk-displej" aria-live="polite">
          <span className="bjk-cislo">{text || '0'}</span>
          {rezim === 'zasah' && polovina && n > 0 && <span className="bjk-pul">½ = {Math.floor(n / 2)}</span>}
          {nh && <span className="bjk-nahled">{nh}</span>}
        </div>
        <div className="bjk-rychle">
          {[1, 5, 10].map((k) => (
            <button key={k} type="button" onClick={() => pricist(k)}>+{k}</button>
          ))}
          {rezim === 'zasah' && polovinaPovolena && (
            <button type="button" className={polovina ? 'zap' : ''} aria-pressed={polovina} onClick={() => setPolovina((v) => !v)} title="Polovina zranění (úspěšná záchrana, odolnost)">½</button>
          )}
        </div>
        <div className="bjk-mrizka">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
            <button key={d} type="button" onClick={() => cifra(d)}>{d}</button>
          ))}
          <button type="button" className="bjk-smazat" onClick={() => setText('')} aria-label="Smazat vše">C</button>
          <button type="button" onClick={() => cifra('0')}>0</button>
          <button type="button" className="bjk-smazat" onClick={() => setText((c) => c.slice(0, -1))} aria-label="Smazat číslici">⌫</button>
        </div>
        {rezim === 'zasah' && (
          <div className="bjk-typy">
            <button type="button" className={`bjk-typy-tl ${typ ? 'zap' : ''}`} onClick={() => setTypy((v) => !v)} aria-expanded={typy}>
              {typ ? `Typ: ${typ}` : 'Typ zranění (nepovinné)'}
            </button>
            {typy && (
              <div className="bjk-cipy">
                {TYPY_ZRANENI.map((t) => (
                  <button key={t} type="button" className={typ === t ? 'zap' : ''} onClick={() => { setTyp(typ === t ? null : t); setTypy(false); }}>{t}</button>
                ))}
              </div>
            )}
          </div>
        )}
        <button type="button" className="bjk-potvrdit" disabled={!mozno} onClick={potvrdit}>
          {TLACITKA[rezim]} {rezim === 'nastavit' ? (text || '') : n > 0 ? (rezim === 'zasah' && polovina ? Math.floor(n / 2) : n) : ''}
        </button>
      </div>
    </div>,
    document.body,
  );
}
