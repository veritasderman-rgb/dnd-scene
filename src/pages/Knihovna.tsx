import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { api, ChybaApi, knihovnaPouzito } from '../api';
import type { PolozkaKn } from '../api';
import { Listek, PinVyzva } from '../ovladac/Komponenty';
import { nahledPolozky, usePrehravac, videoId } from '../ovladac/KnihovnaVyber';
import HorniLista from '../spolecne/HorniLista';
import { sloucitStav } from '../types';
import type { DruhKnihovny, KategorieZetonu } from '../types';
import { Chipy, Dolni, Hvezda, Kostry, Prazdno } from '../knihovna/Prvky';
import { RAZENI, useKatalog } from '../knihovna/useKatalog';
import type { Razeni } from '../knihovna/useKatalog';
import './ovladac.css';
import '../knihovna/knihovna.css';

const DRUHY: { klic: DruhKnihovny; popisek: string; jednotne: string; hledani: string }[] = [
  { klic: 'mapa', popisek: 'Mapy', jednotne: 'mapy', hledani: 'Hledat mapu: hospoda, jeskyně, loď…' },
  { klic: 'animovana', popisek: 'Animované mapy', jednotne: 'animované mapy', hledani: 'Hledat: les, taverna, lávová jeskyně…' },
  { klic: 'zeton', popisek: 'Žetony', jednotne: 'žetony', hledani: 'Hledat žeton: ork, drak, kněz…' },
  { klic: 'hudba', popisek: 'Hudba', jednotne: 'hudbu', hledani: 'Hledat hudbu: boj, hospoda, napětí…' },
  { klic: 'ambience', popisek: 'Ambience', jednotne: 'ambience', hledani: 'Hledat: déšť, ohniště, přístav…' },
  { klic: 'zvuk', popisek: 'Zvuky', jednotne: 'zvuky', hledani: 'Hledat zvuk: dveře, drak, meč…' },
  { klic: 'klip', popisek: 'Klipy', jednotne: 'klipy', hledani: 'Hledat klip: hrad, mlha, přístav…' },
];
const KATEGORIE: { klic: KategorieZetonu; popisek: string }[] = [
  { klic: 'nepritel', popisek: 'Nepřítel' },
  { klic: 'npc', popisek: 'NPC' },
  { klic: 'hrac', popisek: 'Hráč' },
  { klic: 'objekt', popisek: 'Objekt' },
];

type Pridat = (p: PolozkaKn, jako: 'mapa' | 'scena', kategorie?: KategorieZetonu) => void;

interface Akce {
  pracuje: number | null;
  hraje: number | null;
  pridat: Pridat;
  pustit: (p: PolozkaKn) => void;
  ambience: (p: PolozkaKn) => void;
  prehrat: (p: PolozkaKn) => void;
  otevrit: (p: PolozkaKn) => void;
  oblibena: (p: PolozkaKn) => void;
}

function Karta({ p, a }: { p: PolozkaKn; a: Akce }) {
  const [kat, setKat] = useState<KategorieZetonu>(((p.data?.kategorie as string) || 'nepritel') as KategorieZetonu);
  const zeton = p.druh === 'zeton';
  const zvuk = p.druh === 'zvuk';
  const hudebni = p.druh === 'hudba' || p.druh === 'ambience';
  const obr = zvuk ? null : p.druh === 'mapa' || zeton ? (p.nahled ?? p.url) : nahledPolozky(p);
  const pracuje = a.pracuje === p.id;
  const hraje = a.hraje === p.id;
  const meta = [p.kategorie.slice(0, 2).join(' · '), p.autor].filter(Boolean).join(' – ') || 'Autor neuveden';
  const prehratSymbol = p.druh === 'animovana' || p.druh === 'klip' || hudebni || zvuk;
  return (
    <article className={`kn-karta ${zeton ? 'zeton' : ''} ${zvuk ? 'zvuk' : ''}`}>
      <div className="kn-obal">
        <button type="button" className="kn-nahled" onClick={() => (zvuk ? a.prehrat(p) : a.otevrit(p))} aria-label={zvuk ? `${hraje ? 'Zastavit' : 'Přehrát'} zvuk: ${p.nazev}` : `Otevřít náhled: ${p.nazev}`}>
          {obr ? <img src={obr} alt="" loading="lazy" draggable={false} /> : zvuk ? null : <span className="kn-bez">♪</span>}
          {prehratSymbol && <span className="kn-prehrat">{zvuk ? (hraje ? '■' : '▶') : '▶'}</span>}
        </button>
        <Hvezda aktivni={p.oblibena} onKlik={() => a.oblibena(p)} />
      </div>
      <div className="kn-telo">
        <h3 title={p.nazev}>{p.nazev}</h3>
        <p className="kn-meta" title={meta}>
          {meta}
          {p.mrizka ? ` · mřížka ${p.mrizka} px` : ''}
        </p>
        <div className="kn-akce">
          {zvuk ? (
            <button type="button" className="ov-tl zlate" disabled={pracuje} onClick={() => a.pridat(p, 'mapa')}>
              {pracuje ? 'Přidávám…' : 'Přidat do zvuků'}
            </button>
          ) : hudebni ? (
            <button type="button" className="ov-tl zlate" disabled={pracuje} onClick={() => (p.druh === 'hudba' ? a.pustit(p) : a.ambience(p))}>
              {p.druh === 'hudba' ? 'Pustit jako hudbu' : 'Přidat do ambience'}
            </button>
          ) : zeton ? (
            <div className="kn-zeton-akce">
              <select value={kat} onChange={(e) => setKat(e.target.value as KategorieZetonu)} aria-label="Kategorie žetonu">
                {KATEGORIE.map((k) => (
                  <option key={k.klic} value={k.klic}>
                    {k.popisek}
                  </option>
                ))}
              </select>
              <button type="button" className="ov-tl zlate" disabled={pracuje} onClick={() => a.pridat(p, 'mapa', kat)}>
                {pracuje ? 'Přidávám…' : 'Přidat'}
              </button>
            </div>
          ) : p.druh === 'klip' ? (
            <button type="button" className="ov-tl" onClick={() => a.otevrit(p)}>
              Náhled
            </button>
          ) : (
            <button type="button" className="ov-tl zlate" disabled={pracuje} onClick={() => a.pridat(p, 'mapa')}>
              {pracuje ? 'Přidávám…' : 'Přidat jako mapu'}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

function Radek({ nadpis, polozky, a, zeton }: { nadpis: string; polozky: PolozkaKn[]; a: Akce; zeton: boolean }) {
  if (polozky.length === 0) return null;
  return (
    <section className="kn-radek" aria-label={nadpis}>
      <h2>{nadpis}</h2>
      <div className={`kn-posuv ${zeton ? 'zetony' : ''}`}>
        {polozky.map((p) => (
          <Karta key={p.id} p={p} a={a} />
        ))}
      </div>
    </section>
  );
}

function embed(p: PolozkaKn, zvukem: boolean): string | null {
  const v = videoId(p.url);
  const pl = typeof p.data?.playlistId === 'string' ? p.data.playlistId : null;
  const parametry = `autoplay=1${zvukem ? '' : '&mute=1&loop=1'}`;
  if (v) return `https://www.youtube-nocookie.com/embed/${v}?${parametry}${zvukem ? '' : `&playlist=${v}`}`;
  if (pl) return `https://www.youtube-nocookie.com/embed/videoseries?list=${pl}&${parametry}`;
  return null;
}

function Nahled({ p, a, onZavrit, onJina }: { p: PolozkaKn; a: Akce; onZavrit: () => void; onJina: (smer: -1 | 1) => void }) {
  const [kat, setKat] = useState<KategorieZetonu>(((p.data?.kategorie as string) || 'nepritel') as KategorieZetonu);
  const pracuje = a.pracuje === p.id;
  const hudebni = p.druh === 'hudba' || p.druh === 'ambience';
  const ytSrc = p.druh === 'animovana' ? embed(p, false) : hudebni ? embed(p, true) : null;

  useEffect(() => {
    const klavesa = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onZavrit();
      else if (e.key === 'ArrowLeft') onJina(-1);
      else if (e.key === 'ArrowRight') onJina(1);
    };
    window.addEventListener('keydown', klavesa);
    return () => window.removeEventListener('keydown', klavesa);
  }, [onZavrit, onJina]);

  return (
    <div className="kn-zaves" onClick={onZavrit}>
      <div className="kn-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={`Náhled: ${p.nazev}`}>
        <div className="kn-modal-hlava">
          <h3 title={p.nazev}>{p.nazev}</h3>
          <Hvezda aktivni={p.oblibena} onKlik={() => a.oblibena(p)} velka />
          <button type="button" className="ov-tl maly" onClick={() => onJina(-1)} aria-label="Předchozí">‹</button>
          <button type="button" className="ov-tl maly" onClick={() => onJina(1)} aria-label="Další">›</button>
          <button type="button" className="ov-tl maly" onClick={onZavrit} aria-label="Zavřít">✕</button>
        </div>
        <div className="kn-scena">
          {ytSrc ? (
            <div className="kn-video">
              <iframe key={p.id} src={ytSrc} title={p.nazev} allow="autoplay; encrypted-media" allowFullScreen />
            </div>
          ) : p.druh === 'zvuk' ? (
            <div className="kn-zvuk-nahled">
              <span aria-hidden="true">🔊</span>
              <audio key={p.id} controls autoPlay src={p.url} />
            </div>
          ) : p.druh === 'klip' ? (
            <video key={p.id} className="kn-klip" src={p.url} controls autoPlay muted loop playsInline />
          ) : hudebni ? (
            <p className="ov-prazdno">Z odkazu se nepodařilo zjistit video.</p>
          ) : (
            <img key={p.id} className={`kn-velky ${p.druh === 'zeton' ? 'zeton' : ''}`} src={p.url} alt={p.nazev} />
          )}
        </div>
        <p className="kn-meta plne">
          {[p.kategorie.join(' · '), p.autor, p.licence].filter(Boolean).join(' · ') || 'Autor neuveden'}
          {p.mrizka ? ` · mřížka ${p.mrizka} px` : ''}
          {p.zdroj && (
            <>
              {' · '}
              <a className="kn-zdroj" href={p.zdroj} target="_blank" rel="noreferrer">
                Zdroj ↗
              </a>
            </>
          )}
        </p>
        <div className="kn-akce kn-modal-akce">
          {p.druh === 'mapa' || p.druh === 'animovana' ? (
            <>
              <button type="button" className="ov-tl zlate" disabled={pracuje} onClick={() => a.pridat(p, 'mapa')}>
                {pracuje ? 'Přidávám…' : 'Použít jako mapu'}
              </button>
              <button type="button" className="ov-tl" disabled={pracuje} onClick={() => a.pridat(p, 'scena')}>
                Použít jako scénu
              </button>
            </>
          ) : p.druh === 'zeton' ? (
            <>
              <select value={kat} onChange={(e) => setKat(e.target.value as KategorieZetonu)} aria-label="Kategorie žetonu">
                {KATEGORIE.map((k) => (
                  <option key={k.klic} value={k.klic}>
                    {k.popisek}
                  </option>
                ))}
              </select>
              <button type="button" className="ov-tl zlate" disabled={pracuje} onClick={() => a.pridat(p, 'mapa', kat)}>
                {pracuje ? 'Přidávám…' : 'Použít v dobrodružství'}
              </button>
            </>
          ) : p.druh === 'zvuk' ? (
            <button type="button" className="ov-tl zlate" disabled={pracuje} onClick={() => a.pridat(p, 'mapa')}>
              {pracuje ? 'Přidávám…' : 'Použít v dobrodružství'}
            </button>
          ) : hudebni ? (
            <>
              <button type="button" className="ov-tl zlate" disabled={pracuje} onClick={() => a.pustit(p)}>
                Pustit jako hudbu
              </button>
              <button type="button" className="ov-tl" disabled={pracuje} onClick={() => a.ambience(p)}>
                Přidat do ambience
              </button>
            </>
          ) : (
            <p className="kn-poznamka">Klipy se vybírají v Ovladači u cut-scén.</p>
          )}
        </div>
      </div>
    </div>
  );
}

function ulozenyDruh(): DruhKnihovny {
  try {
    const d = localStorage.getItem('kn-druh');
    if (DRUHY.some((x) => x.klic === d)) return d as DruhKnihovny;
  } catch {
    /* bez úložiště */
  }
  return 'mapa';
}

export default function Knihovna({ id }: { id: string }) {
  const [druh, setDruhStav] = useState<DruhKnihovny>(ulozenyDruh);
  const [pin, setPin] = useState(false);
  const [pracuje, setPracuje] = useState<number | null>(null);
  const [nahled, setNahled] = useState<string | null>(null);
  const [nazevStolu, setNazevStolu] = useState<string | undefined>();
  const [toasty, setToasty] = useState<{ id: number; text: string; druh: 'chyba' | 'info' }[]>([]);
  const cislo = useRef(0);
  const prehravac = usePrehravac();

  const toast = useCallback((text: string, d: 'chyba' | 'info') => {
    const tid = ++cislo.current;
    setToasty((t) => [...t.slice(-2), { id: tid, text, druh: d }]);
    setTimeout(() => setToasty((t) => t.filter((x) => x.id !== tid)), d === 'chyba' ? 5000 : 2500);
  }, []);

  const k = useKatalog(druh, {
    onChyba: (e) => {
      if (e instanceof ChybaApi && e.status === 401) setPin(true);
      else toast(`Nepodařilo se změnit oblíbené${e instanceof Error && e.message ? `: ${e.message}` : ''}`, 'chyba');
    },
  });

  useEffect(() => {
    api.stul(id).then((s) => setNazevStolu(s.nazev)).catch((err) => console.warn('Název dobrodružství se nepodařilo načíst', err));
  }, [id]);

  const setDruh = (d: DruhKnihovny) => {
    prehravac.zastavit();
    setNahled(null);
    setDruhStav(d);
    try {
      localStorage.setItem('kn-druh', d);
    } catch { // localStorage může být plný nebo zakázaný, volba se jen nezapamatuje
      /* bez úložiště */
    }
  };

  const chybaAkce = (e: unknown, text: string) => {
    if (e instanceof ChybaApi && e.status === 401) setPin(true);
    else toast(`${text}${e instanceof Error && e.message ? `: ${e.message}` : ''}`, 'chyba');
  };

  const pustitHudbu = async (p: PolozkaKn) => {
    setPracuje(p.id);
    try {
      const s = await api.stul(id);
      const h = sloucitStav(s.stav).hudba;
      await api.zmenitStav(id, { hudba: { ...h, zdroj: p.url, prehravat: true } });
      knihovnaPouzito(p.id).then(k.obnovitRadky).catch((err) => console.warn('Zápis použití položky knihovny selhal', err));
      toast(`Hraje: ${p.nazev}`, 'info');
    } catch (e) {
      chybaAkce(e, 'Nepodařilo se pustit hudbu');
    }
    setPracuje(null);
  };

  const doAmbience = async (p: PolozkaKn) => {
    setPracuje(p.id);
    try {
      const s = await api.stul(id);
      const amb = sloucitStav(s.stav).ambience;
      if (amb.length >= 3) toast('Nepodařilo se přidat: ambience má už 3 vrstvy', 'chyba');
      else if (amb.some((v) => v.zdroj === p.url)) toast('Tato vrstva už v ambienci je', 'info');
      else {
        await api.zmenitStav(id, { ambience: [...amb, { zdroj: p.url, nazev: p.nazev, hlasitost: 50, zapnuta: true }] });
        knihovnaPouzito(p.id).then(k.obnovitRadky).catch((err) => console.warn('Zápis použití položky knihovny selhal', err));
        toast(`Přidáno do ambience: ${p.nazev}`, 'info');
      }
    } catch (e) {
      chybaAkce(e, 'Nepodařilo se přidat do ambience');
    }
    setPracuje(null);
  };

  const pridat: Pridat = async (p, jako, kategorie) => {
    setPracuje(p.id);
    try {
      await api.pouzitZKnihovny(id, p.id, jako, kategorie);
      k.obnovitRadky();
      toast('Přidáno do dobrodružství', 'info');
    } catch (e) {
      chybaAkce(e, 'Nepodařilo se přidat');
    }
    setPracuje(null);
  };

  const akce: Akce = {
    pracuje,
    hraje: prehravac.hraje,
    pridat,
    pustit: pustitHudbu,
    ambience: doAmbience,
    prehrat: (p) => prehravac.prepni(p.id, p.url),
    otevrit: (p) => {
      prehravac.zastavit();
      setNahled(String(p.id));
    },
    oblibena: (p) => k.prepnoutOblibenou(p),
  };

  const seznamNahledu = [...k.polozky, ...k.oblibeneRadek, ...k.nedavneRadek];
  const nahledPol = nahled ? seznamNahledu.find((p) => String(p.id) === nahled) ?? null : null;
  const jinyNahled = (smer: -1 | 1) => {
    const i = k.polozky.findIndex((p) => String(p.id) === nahled);
    if (i < 0) return;
    const dalsi = k.polozky[i + smer];
    if (dalsi) setNahled(String(dalsi.id));
    else if (smer === 1) k.dalsi();
  };

  if (pin) {
    return (
      <div className="ov-stred">
        <PinVyzva onOk={() => { setPin(false); k.obnovit(); }} />
      </div>
    );
  }

  const d = DRUHY.find((x) => x.klic === druh)!;
  const zeton = druh === 'zeton';
  const pocetDruhu = (kl: DruhKnihovny) => k.fasety?.druhy.find((x) => x.druh === kl)?.pocet ?? 0;
  const zdroje = k.fasety?.zdroje ?? [];
  const nenalezeno = !k.nacitam && k.polozky.length === 0 && !k.chyba;

  return (
    <div className="kn-stranka">
      <HorniLista id={id} nazev={nazevStolu} aktivni="knihovna" />
      <div className="kn">
        <header className="kn-hlava">
          <div>
            <h1>Knihovna</h1>
            <p>Volně dostupné mapy, žetony, hudba, ambience a zvuky</p>
          </div>
        </header>

        <Listek sprava={toasty} zavrit={(tid) => setToasty((t) => t.filter((x) => x.id !== tid))} />

        <div className="kn-taby" role="tablist">
          {DRUHY.map((t) => (
            <button key={t.klic} type="button" role="tab" aria-selected={druh === t.klic} className={druh === t.klic ? 'aktivni' : ''} onClick={() => setDruh(t.klic)}>
              {t.popisek}
              {k.fasety && <small>{pocetDruhu(t.klic)}</small>}
            </button>
          ))}
        </div>

        <div className="kn-hledani">
          <input type="search" placeholder={d.hledani} aria-label="Hledat v knihovně" value={k.hledej} onChange={(e) => k.setHledej(e.target.value)} />
          {k.hledej && (
            <button type="button" className="kn-smazat" aria-label="Smazat hledání" onClick={() => k.setHledej('')}>
              ✕
            </button>
          )}
        </div>

        <div className="kn-nastroje">
          <button type="button" className={`kn-stitek oblibene ${k.oblibene ? 'zrusit' : ''}`} aria-pressed={k.oblibene} onClick={() => k.setOblibene(!k.oblibene)}>
            {k.oblibene ? '★' : '☆'} Jen oblíbené
          </button>
          {zdroje.length > 1 || k.zdroj ? (
            <label className="kn-vyber">
              <span>Autor</span>
              <select value={k.zdroj ?? ''} onChange={(e) => k.setZdroj(e.target.value || null)} aria-label="Autor nebo balíček">
                <option value="">Všichni autoři</option>
                {k.zdroj && !zdroje.some((z) => z.nazev === k.zdroj) && <option value={k.zdroj}>{k.zdroj}</option>}
                {zdroje.map((z) => (
                  <option key={z.nazev} value={z.nazev}>
                    {z.nazev} ({z.pocet})
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <label className="kn-vyber">
            <span>Řazení</span>
            <select value={k.razeni} onChange={(e) => k.setRazeni(e.target.value as Razeni)} aria-label="Řazení">
              {RAZENI.map((r) => (
                <option key={r.klic} value={r.klic}>
                  {r.popisek}
                </option>
              ))}
            </select>
          </label>
        </div>

        <Chipy popisek="Typ" polozky={k.fasety?.stitky ?? []} vybrany={k.stitek} onVyber={k.setStitek} celkemVse={k.fasety?.celkem} />

        {k.chyba && (
          <p className="kn-chyba">
            {k.chyba} <button type="button" className="ov-tl maly" onClick={k.obnovit}>Zkusit znovu</button>
          </p>
        )}

        {k.domaci && !k.chyba && (
          <>
            <Radek nadpis="★ Oblíbené" polozky={k.oblibeneRadek} a={akce} zeton={zeton} />
            <Radek nadpis="Naposledy použité" polozky={k.nedavneRadek} a={akce} zeton={zeton} />
          </>
        )}

        {k.polozky.length > 0 || k.nacitam ? (
          <h2 className="kn-nadpis-seznamu">
            {k.domaci ? `Všechny — ${d.popisek.toLowerCase()}` : k.oblibene ? 'Oblíbené' : 'Výsledky'}
            {k.filtrAktivni && (
              <button type="button" className="kn-zrusit" onClick={k.zrusitFiltry}>
                Zrušit filtry
              </button>
            )}
          </h2>
        ) : null}

        {k.nacitam && <Kostry pocet={zeton ? 12 : 8} zeton={zeton} />}

        {nenalezeno && (
          k.oblibene && !k.q && !k.stitek && !k.zdroj ? (
            <Prazdno nadpis="Zatím nemáte žádné oblíbené" text={`Hvězdičkou ☆ na kartě označte ${d.jednotne}, ke kterým se budete vracet. Najdete je pak nahoře.`}>
              <button type="button" className="ov-tl" onClick={() => k.setOblibene(false)}>Zobrazit všechny</button>
            </Prazdno>
          ) : k.filtrAktivni ? (
            <Prazdno
              nadpis={k.q ? `Nic jsme nenašli pro „${k.q}“` : 'Tomuto filtru nic neodpovídá'}
              text="Zkuste kratší hledání, jiné slovo (česky i anglicky, diakritika nevadí) nebo zrušte některý filtr."
            >
              <button type="button" className="ov-tl zlate" onClick={k.zrusitFiltry}>Zrušit filtry</button>
            </Prazdno>
          ) : (
            <Prazdno nadpis="Tady zatím nic není" text="Tato část knihovny je zatím prázdná." />
          )
        )}

        {!k.nacitam && k.polozky.length > 0 && (
          <div className={`kn-mrizka ${zeton ? 'zetony' : ''}`}>
            {k.polozky.map((p) => (
              <Karta key={p.id} p={p} a={akce} />
            ))}
          </div>
        )}

        {!k.nacitam && <Dolni zobrazeno={k.polozky.length} celkem={k.celkem} nacita={k.dalsiNacita} onDalsi={k.dalsi} />}

        <ImportZOdkazu id={id} toast={toast} />

        <p className="kn-licence">
          Položky pochází z volně dostupných zdrojů; u každé je uveden autor a licence. Používej je jen pro soukromé hraní.
        </p>

        {nahledPol && <Nahled p={nahledPol} a={akce} onZavrit={() => setNahled(null)} onJina={jinyNahled} />}
      </div>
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
    <details className="ov-sekce kn-import">
      <summary>Import z odkazu</summary>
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
    </details>
  );
}
