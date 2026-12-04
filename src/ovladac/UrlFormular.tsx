import { useState } from 'react';
import type { FormEvent } from 'react';

/** Malý vložený formulář: odkaz + volitelný název. */
export default function UrlFormular({
  popisekTlacitka,
  zastupnyUrl,
  zastupnyNazev,
  pracuje,
  onOdeslat,
  onZavrit,
}: {
  popisekTlacitka: string;
  zastupnyUrl: string;
  zastupnyNazev: string;
  pracuje: boolean;
  onOdeslat: (url: string, nazev: string) => void;
  onZavrit: () => void;
}) {
  const [url, setUrl] = useState('');
  const [nazev, setNazev] = useState('');
  const odeslat = (e: FormEvent) => {
    e.preventDefault();
    if (url.trim()) onOdeslat(url.trim(), nazev.trim());
  };
  return (
    <form className="ov-url-formular" onSubmit={odeslat}>
      <label className="ov-pole">
        <span>Odkaz</span>
        <input type="url" inputMode="url" placeholder={zastupnyUrl} value={url} onChange={(e) => setUrl(e.target.value)} autoFocus />
      </label>
      <label className="ov-pole">
        <span>Název (nepovinné)</span>
        <input type="text" placeholder={zastupnyNazev} value={nazev} onChange={(e) => setNazev(e.target.value)} maxLength={120} />
      </label>
      <div className="ov-dva">
        <button type="submit" className="ov-tl zlate" disabled={pracuje || !url.trim()}>
          {pracuje ? 'Přidávám…' : popisekTlacitka}
        </button>
        <button type="button" className="ov-tl" onClick={onZavrit} disabled={pracuje}>
          Zrušit
        </button>
      </div>
    </form>
  );
}
