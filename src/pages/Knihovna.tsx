import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { api, ChybaApi, odkazMapy, odkazOvladac } from '../api';
import { Listek, PinVyzva } from '../ovladac/Komponenty';
import { nahledPolozky, usePrehravac } from '../ovladac/KnihovnaVyber';
import { sloucitStav } from '../types';
import type { DruhKnihovny, KategorieZetonu, PolozkaKnihovny } from '../types';
import './ovladac.css';
import '../knihovna/knihovna.css';

const DRUHY: { klic: DruhKnihovny; popisek: string }[] = [
  { klic: 'mapa', popisek: 'Mapy' },
  { klic: 'animovana', popisek: 'Animované mapy' },
  { klic: 'zeton', popisek: 'Žetony' },
  { klic: 'hudba', popisek: 'Hudba' },
  { klic: 'ambience', popisek: 'Ambience' },
  { klic: 'zvuk', popisek: 'Zvuky' },
];
const KATEGORIE: { klic: KategorieZetonu; popisek: string }[] = [
  { klic: 'nepritel', popisek: 'Nepřítel' },
  { klic: 'npc', popisek: 'NPC' },
  { klic: 'hrac', popisek: 'Hráč' },
  { klic: 'objekt', popisek: 'Objekt' },
];

function videoId(url: string): string | null {
  const m = url.match(/(?:youtu\.be\/|[?&]v=|\/embed\/|\/shorts\/|\/live\/)([\w-]{11})/);
  return m ? m[1] : null;
}

function Karta({
  p,
  pracuje,
  onPridat,
  onOtevrit,
  onPustit,
  onAmbience,
  hraje,
  onPrehrat,
}: {
  p: PolozkaKnihovny;
  pracuje: boolean;
  onPridat: (jako: 'mapa' | 'scena', kategorie?: KategorieZetonu) => void;
  onOtevrit: () => void;
  onPustit: () => void;
  onAmbience: () => void;
  hraje: boolean;
  onPrehrat: () => void;
}) {
  const [kat, setKat] = useState<KategorieZetonu>('nepritel');
  const zeton = p.druh === 'zeton';
  const obr = p.druh === 'hudba' || p.druh === 'ambience' ? nahledPolozky(p) : (p.nahled ?? p.url);
  const zvuk = p.druh === 'zvuk';
  const hudebni = p.druh === 'hudba' || p.druh === 'ambience';
  const kategorie = typeof p.data?.kategorie === 'string' ? p.data.kategorie : null;
  return (
    <article className={`kn-karta ${zeton ? 'zeton' : ''}`}>
      <button
        type="button"
        className="kn-nahled"
        onClick={zvuk ? onPrehrat : onOtevrit}
        disabled={p.druh !== 'animovana' && !zvuk}
        aria-label={p.druh === 'animovana' ? `Přehrát náhled: ${p.nazev}` : zvuk ? `Přehrát zvuk: ${p.nazev}` : p.nazev}
      >
        {obr ? <img src={obr} alt="" loading="lazy" draggable={false} /> : <span className="kn-bez">{zvuk ? '🔊' : '♪'}</span>}
        {p.druh === 'animovana' && <span className="kn-prehrat">▶</span>}
        {zvuk && <span className="kn-prehrat">{hraje ? '■' : '▶'}</span>}
      </button>
      <div className="kn-telo">
        <h3 title={p.nazev}>{p.nazev}</h3>
        <p className="kn-meta">
          {[kategorie, p.autor, p.licence].filter(Boolean).join(' · ') || 'Autor neuveden'}
          {p.mrizka ? ` · mřížka ${p.mrizka} px` : ''}
        </p>
        {p.zdroj && (
          <a className="kn-zdroj" href={p.zdroj} target="_blank" rel="noreferrer">
            Zdroj ↗
          </a>
        )}
        {zvuk ? (
          <div className="kn-akce">
            <button type="button" className={`ov-tl ${hraje ? 'aktivni' : ''}`} onClick={onPrehrat}>
              {hraje ? '■ Zastavit' : '▶ Přehrát'}
            </button>
            <button type="button" className="ov-tl zlate" disabled={pracuje} onClick={() => onPridat('mapa')}>
              {pracuje ? 'Přidávám…' : 'Přidat do zvuků dobrodružství'}
            </button>
          </div>
        ) : hudebni ? (
          <div className="kn-akce">
            <button type="button" className="ov-tl zlate" disabled={pracuje} onClick={onPustit}>
              Pustit jako hudbu
            </button>
            <button type="button" className="ov-tl" disabled={pracuje} onClick={onAmbience}>
              Přidat do ambience
            </button>
          </div>
        ) : zeton ? (
          <div className="kn-akce">
            <select value={kat} onChange={(e) => setKat(e.target.value as KategorieZetonu)} aria-label="Kategorie žetonu">
              {KATEGORIE.map((k) => (
                <option key={k.klic} value={k.klic}>
                  {k.popisek}
                </option>
              ))}
            </select>
            <button type="button" className="ov-tl zlate" disabled={pracuje} onClick={() => onPridat('mapa', kat)}>
              {pracuje ? 'Přidávám…' : 'Přidat do palety'}
            </button>
          </div>
        ) : (
          <div className="kn-akce">
            <button type="button" className="ov-tl zlate" disabled={pracuje} onClick={() => onPridat('mapa')}>
              {pracuje ? 'Přidávám…' : 'Přidat jako mapu'}
            </button>
            <button type="button" className="ov-tl" disabled={pracuje} onClick={() => onPridat('scena')}>
              Přidat jako scénu
            </button>
          </div>
        )}
      </div>
    </article>
  );
}

export default function Knihovna({ id }: { id: string }) {
  const [druh, setDruh] = useState<DruhKnihovny>('mapa');
  const [hledej, setHledej] = useState('');
  const [q, setQ] = useState('');
  const [polozky, setPolozky] = useState<PolozkaKnihovny[] | null>(null);
  const [chyba, setChyba] = useState<string | null>(null);
  const [pin, setPin] = useState(false);
  const [stitek, setStitek] = useState<string | null>(null);
  const [pracuje, setPracuje] = useState<number | null>(null);
  const [video, setVideo] = useState<PolozkaKnihovny | null>(null);
  const [toasty, setToasty] = useState<{ id: number; text: string; druh: 'chyba' | 'info' }[]>([]);
  const [pokus, setPokus] = useState(0);
  const cislo = useRef(0);

  const toast = useCallback((text: string, druh: 'chyba' | 'info') => {
    const tid = ++cislo.current;
    setToasty((t) => [...t.slice(-2), { id: tid, text, druh }]);
    setTimeout(() => setToasty((t) => t.filter((x) => x.id !== tid)), druh === 'chyba' ? 5000 : 2500);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => setQ(hledej.trim()), 300);
    return () => clearTimeout(t);
  }, [hledej]);

  useEffect(() => {
    prehravac.zastavit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [druh]);

  useEffect(() => {
    let zruseno = false;
    setPolozky(null);
    setChyba(null);
    setStitek(null);
    api
      .knihovna(druh, q)
      .then((r) => !zruseno && setPolozky(r))
      .catch((e) => {
        if (zruseno) return;
        if (e instanceof ChybaApi && e.status === 401) setPin(true);
        else setChyba(`Nepodařilo se načíst knihovnu${e instanceof Error ? `: ${e.message}` : ''}`);
      });
    return () => {
      zruseno = true;
    };
  }, [druh, q, pokus]);

  const stitky = useMemo(() => {
    const pocty = new Map<string, number>();
    for (const p of polozky ?? []) for (const s of p.stitky ?? []) pocty.set(s, (pocty.get(s) ?? 0) + 1);
    return [...pocty.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'cs')).slice(0, 40);
  }, [polozky]);

  const zobrazene = useMemo(
    () => (polozky ?? []).filter((p) => !stitek || (p.stitky ?? []).includes(stitek)),
    [polozky, stitek],
  );

  const prehravac = usePrehravac();

  const pustitHudbu = async (p: PolozkaKnihovny) => {
    setPracuje(p.id);
    try {
      const s = await api.stul(id);
      const h = sloucitStav(s.stav).hudba;
      await api.zmenitStav(id, { hudba: { ...h, zdroj: p.url, prehravat: true } });
      toast(`Hraje: ${p.nazev}`, 'info');
    } catch (e) {
      if (e instanceof ChybaApi && e.status === 401) setPin(true);
      else toast(`Nepodařilo se pustit hudbu${e instanceof Error && e.message ? `: ${e.message}` : ''}`, 'chyba');
    }
    setPracuje(null);
  };

  const doAmbience = async (p: PolozkaKnihovny) => {
    setPracuje(p.id);
    try {
      const s = await api.stul(id);
      const amb = sloucitStav(s.stav).ambience;
      if (amb.length >= 3) toast('Nepodařilo se přidat: ambience má už 3 vrstvy', 'chyba');
      else if (amb.some((v) => v.zdroj === p.url)) toast('Tato vrstva už v ambienci je', 'info');
      else {
        await api.zmenitStav(id, { ambience: [...amb, { zdroj: p.url, nazev: p.nazev, hlasitost: 50, zapnuta: true }] });
        toast(`Přidáno do ambience: ${p.nazev}`, 'info');
      }
    } catch (e) {
      if (e instanceof ChybaApi && e.status === 401) setPin(true);
      else toast(`Nepodařilo se přidat do ambience${e instanceof Error && e.message ? `: ${e.message}` : ''}`, 'chyba');
    }
    setPracuje(null);
  };

  const pridat = async (p: PolozkaKnihovny, jako: 'mapa' | 'scena', kategorie?: KategorieZetonu) => {
    setPracuje(p.id);
    try {
      await api.pouzitZKnihovny(id, p.id, jako, kategorie);
      toast('Přidáno do dobrodružství', 'info');
    } catch (e) {
      if (e instanceof ChybaApi && e.status === 401) setPin(true);
      else toast(`Nepodařilo se přidat${e instanceof Error && e.message ? `: ${e.message}` : ''}`, 'chyba');
    }
    setPracuje(null);
  };

  if (pin) {
    return (
      <div className="ov-stred">
        <PinVyzva onOk={() => { setPin(false); setPokus((x) => x + 1); }} />
      </div>
    );
  }

  const ytId = video ? videoId(video.url) : null;

  return (
    <div className="kn">
      <header className="kn-hlava">
        <div>
          <h1>Knihovna</h1>
          <p>Volně dostupné mapy, žetony, hudba, ambience a zvuky</p>
        </div>
        <nav className="kn-odkazy">
          <a className="ov-tl maly" href={odkazOvladac(id)}>← Ovladač</a>
          <a className="ov-tl maly" href={odkazMapy(id)} target="_blank" rel="noreferrer">Mapový editor</a>
        </nav>
      </header>

      <Listek sprava={toasty} zavrit={(tid) => setToasty((t) => t.filter((x) => x.id !== tid))} />

      <div className="kn-taby" role="tablist">
        {DRUHY.map((d) => (
          <button key={d.klic} type="button" role="tab" aria-selected={druh === d.klic} className={druh === d.klic ? 'aktivni' : ''} onClick={() => setDruh(d.klic)}>
            {d.popisek}
          </button>
        ))}
      </div>

      <div className="ov-pole kn-hledani">
        <input type="search" placeholder="Hledat podle názvu, štítku nebo autora…" value={hledej} onChange={(e) => setHledej(e.target.value)} />
      </div>

      {stitky.length > 0 && (
        <div className="kn-stitky" aria-label="Štítky">
          {stitek && (
            <button type="button" className="kn-stitek zrusit" onClick={() => setStitek(null)}>
              ✕ {stitek}
            </button>
          )}
          {stitky
            .filter(([s]) => s !== stitek)
            .map(([s, n]) => (
              <button key={s} type="button" className="kn-stitek" onClick={() => setStitek(s)}>
                {s} <small>{n}</small>
              </button>
            ))}
        </div>
      )}

      {chyba && <p className="kn-chyba">{chyba}</p>}
      {polozky === null && !chyba && <p className="ov-prazdno">Načítám…</p>}
      {polozky && zobrazene.length === 0 && (
        <p className="ov-prazdno">
          {polozky.length === 0 && !q ? 'Knihovna je zatím prázdná.' : 'Nic nenalezeno. Zkus jiné hledání nebo štítek.'}
        </p>
      )}
      <div className={`kn-mrizka ${druh === 'zeton' ? 'zetony' : ''}`}>
        {zobrazene.map((p) => (
          <Karta
            key={p.id}
            p={p}
            pracuje={pracuje === p.id}
            onPridat={(j, k) => pridat(p, j, k)}
            onOtevrit={() => setVideo(p)}
            onPustit={() => pustitHudbu(p)}
            onAmbience={() => doAmbience(p)}
            hraje={prehravac.hraje === p.id}
            onPrehrat={() => prehravac.prepni(p.id, p.url)}
          />
        ))}
      </div>

      <ImportZOdkazu id={id} toast={toast} />

      <p className="kn-licence">
        Položky pochází z volně dostupných zdrojů; u každé je uveden autor a licence. Používej je jen pro soukromé hraní.
      </p>

      {video && (
        <div className="kn-zaves" onClick={() => setVideo(null)}>
          <div className="kn-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={`Náhled: ${video.nazev}`}>
            <div className="kn-modal-hlava">
              <h3>{video.nazev}</h3>
              <button type="button" className="ov-tl maly" onClick={() => setVideo(null)} aria-label="Zavřít">✕</button>
            </div>
            {ytId ? (
              <div className="kn-video">
                <iframe
                  src={`https://www.youtube-nocookie.com/embed/${ytId}?autoplay=1&mute=1&loop=1&playlist=${ytId}`}
                  title={video.nazev}
                  allow="autoplay; encrypted-media"
                  allowFullScreen
                />
              </div>
            ) : (
              <p className="ov-prazdno">Z odkazu se nepodařilo zjistit video.</p>
            )}
            <div className="kn-akce">
              <button type="button" className="ov-tl zlate" disabled={pracuje === video.id} onClick={() => pridat(video, 'mapa')}>
                Přidat jako mapu
              </button>
              <button type="button" className="ov-tl" disabled={pracuje === video.id} onClick={() => pridat(video, 'scena')}>
                Přidat jako scénu
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ImportZOdkazu({ id, toast }: { id: string; toast: (t: string, d: 'chyba' | 'info') => void }) {
  const [url, setUrl] = useState('');
  const [nazev, setNazev] = useState('');
  const [cil, setCil] = useState<'mapa' | 'scena' | 'zeton'>('mapa');
  const [pracuje, setPracuje] = useState(false);

  const odeslat = async (e: FormEvent) => {
    e.preventDefault();
    if (!url.trim()) return;
    setPracuje(true);
    try {
      await api.importZUrl(id, url.trim(), cil, nazev.trim());
      toast('Přidáno do dobrodružství', 'info');
      setUrl('');
      setNazev('');
    } catch (err) {
      toast(`Nepodařilo se importovat${err instanceof Error && err.message ? `: ${err.message}` : ''}`, 'chyba');
    }
    setPracuje(false);
  };

  return (
    <section className="ov-sekce kn-import">
      <div className="ov-sekce-hlava">
        <h2>Import z odkazu</h2>
      </div>
      <form onSubmit={odeslat}>
        <label className="ov-pole">
          <span>Odkaz na obrázek (nebo YouTube)</span>
          <input type="url" inputMode="url" placeholder="https://…" value={url} onChange={(e) => setUrl(e.target.value)} />
        </label>
        <label className="ov-pole">
          <span>Název (nepovinné)</span>
          <input type="text" value={nazev} onChange={(e) => setNazev(e.target.value)} maxLength={120} />
        </label>
        <div className="ov-segment kn-cil">
          {([['mapa', 'Mapa'], ['scena', 'Scéna'], ['zeton', 'Žeton']] as const).map(([k, p]) => (
            <button key={k} type="button" className={cil === k ? 'aktivni' : ''} onClick={() => setCil(k)}>
              {p}
            </button>
          ))}
        </div>
        <button type="submit" className="ov-tl zlate siroke" disabled={pracuje || !url.trim()}>
          {pracuje ? 'Importuji…' : 'Importovat'}
        </button>
      </form>
    </section>
  );
}
