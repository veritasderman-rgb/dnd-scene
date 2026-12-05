import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { api, ChybaApi, nacistPin } from '../api';
import { PinVyzva } from '../ovladac/Komponenty';
import type { StulPrehled } from '../types';
import './ovladac.css';

function sceny(n: number) {
  if (n === 1) return '1 scéna';
  if (n >= 2 && n <= 4) return `${n} scény`;
  return `${n} scén`;
}

function hraci(n: number) {
  if (n === 0) return 'bez hráčů';
  if (n === 1) return '1 hráč';
  if (n >= 2 && n <= 4) return `${n} hráči`;
  return `${n} hráčů`;
}

export default function Domu() {
  const [stoly, setStoly] = useState<StulPrehled[] | null>(null);
  const [pin, setPin] = useState(false);
  const [chyba, setChyba] = useState<string | null>(null);
  const [nazev, setNazev] = useState('');
  const [zaklada, setZaklada] = useState(false);
  const [zaloha, setZaloha] = useState<string | null>(null);
  const [obnovuje, setObnovuje] = useState(false);
  const [poctyHracu, setPoctyHracu] = useState<Record<string, number>>({});
  const souborVstup = useRef<HTMLInputElement>(null);

  const nacist = useCallback(async () => {
    try {
      const s = await api.seznamStolu();
      setStoly([...s].sort((a, b) => b.vytvoreno.localeCompare(a.vytvoreno)));
      setChyba(null);
      setPin(false);
    } catch (e) {
      if (e instanceof ChybaApi && e.status === 401) setPin(true);
      else setChyba(`Nepodařilo se načíst dobrodružství${e instanceof Error ? `: ${e.message}` : ''}`);
    }
  }, []);

  useEffect(() => {
    nacist();
  }, [nacist]);

  // počet hráčů u každého dobrodružství (pokud API nevrací pocetHracu přímo)
  useEffect(() => {
    if (!stoly) return;
    let zruseno = false;
    for (const s of stoly) {
      const primo = (s as StulPrehled & { pocetHracu?: number }).pocetHracu;
      if (typeof primo === 'number') {
        setPoctyHracu((p) => (p[s.id] === primo ? p : { ...p, [s.id]: primo }));
        continue;
      }
      api
        .hraci(s.id)
        .then((h) => !zruseno && setPoctyHracu((p) => ({ ...p, [s.id]: h.length })))
        .catch(() => undefined);
    }
    return () => {
      zruseno = true;
    };
  }, [stoly]);

  const zalozit = async (e: FormEvent) => {
    e.preventDefault();
    const n = nazev.trim();
    if (!n) return;
    setZaklada(true);
    try {
      const r = await api.novyStul(n);
      location.href = `/ovladac/${r.id}`;
    } catch (err) {
      setZaklada(false);
      if (err instanceof ChybaApi && err.status === 401) setPin(true);
      else setChyba(`Nepodařilo se založit dobrodružství${err instanceof Error ? `: ${err.message}` : ''}`);
    }
  };

  const smazat = async (s: StulPrehled) => {
    if (!window.confirm(`Opravdu smazat dobrodružství „${s.nazev}“ i se všemi podklady?`)) return;
    try {
      await api.smazatStul(s.id);
      setStoly((l) => l && l.filter((x) => x.id !== s.id));
    } catch (err) {
      if (err instanceof ChybaApi && err.status === 401) setPin(true);
      else setChyba(`Nepodařilo se smazat dobrodružství${err instanceof Error ? `: ${err.message}` : ''}`);
    }
  };

  const stahnout = async (s: StulPrehled) => {
    setZaloha(s.id);
    try {
      const res = await fetch(`/api/export?id=${encodeURIComponent(s.id)}`, { headers: { 'x-pin': nacistPin() }, cache: 'no-store' });
      if (res.status === 401) {
        setPin(true);
        return;
      }
      if (!res.ok) throw new Error(`Chyba ${res.status}`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${s.nazev.replace(/[\\/:*?"<>|]+/g, '_').trim() || 'dobrodruzstvi'}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch (err) {
      setChyba(`Nepodařilo se stáhnout zálohu${err instanceof Error ? `: ${err.message}` : ''}`);
    }
    setZaloha(null);
  };

  const obnovit = async (file: File | undefined) => {
    if (souborVstup.current) souborVstup.current.value = '';
    if (!file) return;
    setObnovuje(true);
    try {
      const data = JSON.parse(await file.text());
      const r = await api.obnovitZalohu(data);
      location.href = `/ovladac/${r.id}`;
    } catch (err) {
      setObnovuje(false);
      if (err instanceof ChybaApi && err.status === 401) setPin(true);
      else if (err instanceof SyntaxError) setChyba('Nepodařilo se obnovit zálohu: soubor není platný JSON');
      else setChyba(`Nepodařilo se obnovit zálohu${err instanceof Error ? `: ${err.message}` : ''}`);
    }
  };

  if (pin) {
    return (
      <div className="ov-stred">
        <PinVyzva onOk={() => nacist()} />
      </div>
    );
  }

  return (
    <div className="dom">
      <header className="dom-hlava">
        <h1>DnD scéna</h1>
        <p>Obrazy, hudba a efekty na televizi pro tvou herní družinu.</p>
      </header>

      {chyba && (
        <button className="ov-toast chyba dom-chyba" onClick={() => setChyba(null)}>
          {chyba}
        </button>
      )}

      <form className="dom-novy" onSubmit={zalozit}>
        <input
          type="text"
          placeholder="Název nového dobrodružství"
          value={nazev}
          onChange={(e) => setNazev(e.target.value)}
          maxLength={80}
        />
        <button type="submit" className="ov-tl zlate" disabled={zaklada || !nazev.trim()}>
          {zaklada ? 'Zakládám…' : 'Založit dobrodružství'}
        </button>
      </form>

      <section className="ov-sekce">
        <div className="ov-sekce-hlava">
          <h2>Dobrodružství</h2>
        </div>
        {stoly === null && !chyba && <p className="ov-prazdno">Načítám…</p>}
        {stoly && stoly.length === 0 && <p className="ov-prazdno">Zatím tu není žádné dobrodružství. Založ první.</p>}
        <ul className="dom-seznam">
          {stoly?.map((s) => (
            <li key={s.id} className="dom-karta">
              <div className="dom-karta-text">
                <b>{s.nazev}</b>
                <span>
                  {sceny(s.pocetScen)}
                  {poctyHracu[s.id] != null ? ` · ${hraci(poctyHracu[s.id])}` : ''}
                </span>
              </div>
              <div className="dom-karta-tl">
                <a className="ov-tl zlate" href={`/ovladac/${s.id}`}>
                  Ovladač
                </a>
                <a className="ov-tl" href={`/tv/${s.id}`} target="_blank" rel="noreferrer">
                  Televize
                </a>
                <a className="ov-tl" href={`/knihovna/${s.id}`}>
                  Knihovna
                </a>
                <a className="ov-tl" href={`/bestiar/${s.id}`}>
                  Bestiář
                </a>
                <a className="ov-tl" href={`/mapa/${s.id}`} target="_blank" rel="noreferrer">
                  Mapový editor
                </a>
                <button type="button" className="ov-tl" disabled={zaloha === s.id} onClick={() => stahnout(s)} title="Stáhnout zálohu dobrodružství jako JSON">
                  {zaloha === s.id ? 'Stahuji…' : 'Záloha'}
                </button>
                <button type="button" className="ov-tl maly nebezpecne" aria-label={`Smazat dobrodružství ${s.nazev}`} onClick={() => smazat(s)}>
                  🗑
                </button>
              </div>
            </li>
          ))}
        </ul>
        <input ref={souborVstup} type="file" accept="application/json,.json" hidden onChange={(e) => obnovit(e.target.files?.[0])} />
        <button type="button" className="ov-tl siroke" disabled={obnovuje} onClick={() => souborVstup.current?.click()}>
          {obnovuje ? 'Obnovuji…' : 'Obnovit ze zálohy'}
        </button>
      </section>

      <section className="ov-sekce dom-napoveda">
        <div className="ov-sekce-hlava">
          <h2>Jak promítat</h2>
        </div>
        <p>Na počítači otevři Televizi v Chromu → ⋮ → Odeslat… → Chromecast. Ovládej z iPhonu přes Ovladač.</p>
      </section>
    </div>
  );
}
