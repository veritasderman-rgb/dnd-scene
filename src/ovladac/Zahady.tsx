import { useRef, useState } from 'react';
import { api } from '../api';
import { zmensitObrazek } from '../obrazky';
import type { NapovedaZahady, Zahada } from '../types';
import { haptika, Sheet } from './Komponenty';
import type { Ctx } from './Komponenty';
import { Zbalitelna } from './Zbalitelna';

type Koncept = Omit<Zahada, 'id' | 'poradi'> & { id?: number };

const PRAZDNA: Koncept = { nazev: '', typ: 'past', zadani: '', napovedy: [], reseni: '', obrazek: null, poznamky: '' };

function ulozitData(z: Zahada): Koncept {
  const { poradi: _p, ...zbytek } = z;
  void _p;
  return zbytek;
}

function Formular({ c, zahada, onZavrit }: { c: Ctx; zahada?: Zahada; onZavrit: () => void }) {
  const [k, setK] = useState<Koncept>(zahada ? ulozitData(zahada) : PRAZDNA);
  const [url, setUrl] = useState('');
  const [nahrava, setNahrava] = useState(false);
  const [pracuje, setPracuje] = useState(false);
  const vstup = useRef<HTMLInputElement>(null);

  const nahrat = async (file: File | undefined) => {
    if (vstup.current) vstup.current.value = '';
    if (!file) return;
    setNahrava(true);
    try {
      const { blob } = await zmensitObrazek(file, 1280);
      const z = await api.nahratZeton(c.id, blob, k.nazev.trim() || file.name.replace(/\.[^.]+$/, '') || 'Hádanka', 'objekt');
      setK((x) => ({ ...x, obrazek: z.url }));
      c.obnovit();
    } catch (e) {
      c.chyba('Nepodařilo se nahrát obrázek', e);
    }
    setNahrava(false);
  };

  const upravitNapovedu = (i: number, zmena: Partial<NapovedaZahady>) =>
    setK((x) => ({ ...x, napovedy: x.napovedy.map((n, j) => (j === i ? { ...n, ...zmena } : n)) }));
  const presunout = (i: number, smer: -1 | 1) =>
    setK((x) => {
      const j = i + smer;
      if (j < 0 || j >= x.napovedy.length) return x;
      const n = [...x.napovedy];
      [n[i], n[j]] = [n[j], n[i]];
      return { ...x, napovedy: n };
    });

  const ulozit = async () => {
    if (!k.nazev.trim()) return;
    setPracuje(true);
    try {
      await api.ulozitZahadu(c.id, {
        ...k,
        nazev: k.nazev.trim(),
        napovedy: k.napovedy.filter((n) => n.text.trim()).map((n) => ({ ...n, text: n.text.trim() })),
      });
      c.info(zahada ? 'Uloženo' : 'Přidáno');
      c.obnovit();
      onZavrit();
    } catch (e) {
      c.chyba('Nepodařilo se uložit past nebo hádanku', e);
      setPracuje(false);
    }
  };

  return (
    <Sheet nadpis={zahada ? 'Upravit past / hádanku' : 'Nová past / hádanka'} siroky plny onZavrit={onZavrit}>
      <label className="ov-pole">
        <span>Název</span>
        <input type="text" value={k.nazev} maxLength={80} autoFocus={!zahada} onChange={(e) => setK({ ...k, nazev: e.target.value })} placeholder="např. Dveře se třemi pákami" />
      </label>
      <div className="ov-segment" role="radiogroup" aria-label="Typ">
        {(['past', 'hadanka'] as const).map((t) => (
          <button key={t} type="button" role="radio" aria-checked={k.typ === t} className={k.typ === t ? 'aktivni' : ''} onClick={() => setK({ ...k, typ: t })}>
            {t === 'past' ? 'Past' : 'Hádanka'}
          </button>
        ))}
      </div>
      <label className="ov-pole" style={{ marginTop: 12 }}>
        <span>Zadání (vidí hráči na TV)</span>
        <textarea rows={4} value={k.zadani} onChange={(e) => setK({ ...k, zadani: e.target.value })} placeholder="Co družina vidí nebo čte na svitku…" />
      </label>

      <div className="ov-podnadpis">Nápovědy ({k.napovedy.length})</div>
      <ul className="zh-napovedy">
        {k.napovedy.map((n, i) => (
          <li key={i}>
            <span className="zh-cislo">{i + 1}</span>
            <textarea rows={2} value={n.text} onChange={(e) => upravitNapovedu(i, { text: e.target.value })} placeholder="Text nápovědy" aria-label={`Nápověda ${i + 1}`} />
            <div className="zh-nap-tl">
              <button type="button" className="ov-tl maly" aria-label="Posunout nahoru" disabled={i === 0} onClick={() => presunout(i, -1)}>↑</button>
              <button type="button" className="ov-tl maly" aria-label="Posunout dolů" disabled={i === k.napovedy.length - 1} onClick={() => presunout(i, 1)}>↓</button>
              <button type="button" className="ov-tl maly nebezpecne" aria-label="Odebrat nápovědu" onClick={() => setK({ ...k, napovedy: k.napovedy.filter((_, j) => j !== i) })}>✕</button>
            </div>
          </li>
        ))}
      </ul>
      <button type="button" className="ov-tl siroke" style={{ marginTop: 0 }} onClick={() => setK({ ...k, napovedy: [...k.napovedy, { text: '', odhalena: false }] })}>
        ＋ Přidat nápovědu
      </button>

      <label className="ov-pole" style={{ marginTop: 14 }}>
        <span>Řešení (jen pro PJ)</span>
        <textarea rows={3} value={k.reseni} onChange={(e) => setK({ ...k, reseni: e.target.value })} placeholder="Jak past vyřešit nebo zneškodnit" />
      </label>

      <div className="ov-podnadpis">Obrázek</div>
      <div className="npc-form-portret">
        <span className="zh-nahled">{k.obrazek ? <img src={k.obrazek} alt="" draggable={false} /> : <span>bez obrázku</span>}</span>
        <div className="npc-form-tl">
          <input ref={vstup} type="file" accept="image/*" hidden onChange={(e) => nahrat(e.target.files?.[0])} />
          <button type="button" className="ov-tl" disabled={nahrava} onClick={() => vstup.current?.click()}>
            {nahrava ? 'Nahrávám…' : 'Nahrát obrázek'}
          </button>
          {k.obrazek && (
            <button type="button" className="ov-tl nebezpecne" onClick={() => setK({ ...k, obrazek: null })}>
              Odebrat
            </button>
          )}
        </div>
      </div>
      <label className="ov-pole">
        <span>Nebo adresa obrázku (URL)</span>
        <div className="npc-url">
          <input type="url" inputMode="url" value={url} placeholder="https://…" onChange={(e) => setUrl(e.target.value)} />
          <button type="button" className="ov-tl" disabled={!/^https?:\/\//i.test(url.trim())} onClick={() => { setK({ ...k, obrazek: url.trim() }); setUrl(''); }}>
            Použít
          </button>
        </div>
      </label>

      <label className="ov-pole">
        <span>Poznámky (jen pro PJ)</span>
        <textarea rows={3} value={k.poznamky} onChange={(e) => setK({ ...k, poznamky: e.target.value })} placeholder="Obtížnost, následky, odměna…" />
      </label>
      <button type="button" className="ov-tl zlate siroke" disabled={pracuje || nahrava || !k.nazev.trim()} onClick={ulozit}>
        {pracuje ? 'Ukládám…' : 'Uložit'}
      </button>
    </Sheet>
  );
}

function Hrani({ c, id, onZavrit, onUpravit }: { c: Ctx; id: number; onZavrit: () => void; onUpravit: (z: Zahada) => void }) {
  const z = c.stul.zahady.find((x) => x.id === id);
  const [efekt, setEfekt] = useState(true);
  if (!z) return null;
  const naTv = c.stav.zahada.id === z.id && c.stav.zahada.viditelna;

  const zapsat = (napovedy: NapovedaZahady[]) => {
    c.upravit((s) => ({ ...s, zahady: s.zahady.map((x) => (x.id === z.id ? { ...x, napovedy } : x)) }));
    api
      .ulozitZahadu(c.id, { ...ulozitData(z), napovedy })
      .then(() => c.obnovit())
      .catch((e) => {
        c.chyba('Nepodařilo se uložit nápovědu', e);
        c.obnovit();
      });
  };
  const prepnout = (i: number) => {
    haptika(12);
    zapsat(z.napovedy.map((n, j) => (j === i ? { ...n, odhalena: !n.odhalena } : n)));
  };
  const ukazat = () => {
    haptika(15);
    c.zmenit({ zahada: { id: z.id, viditelna: true } });
  };
  const skryt = () => {
    haptika(10);
    c.zmenit({ zahada: { id: z.id, viditelna: false } });
  };
  const vyreseno = () => {
    haptika(30);
    c.zmenit({ zahada: { id: z.id, viditelna: false } });
    c.denik(`${z.typ === 'past' ? 'Past překonána' : 'Hádanka vyřešena'}: ${z.nazev}`, 'poznamka');
    if (efekt) api.udalost(c.id, { typ: 'kouzlo' }).catch((e) => c.chyba('Nepodařilo se spustit efekt', e));
    c.info('Vyřešeno, zapsáno do deníku');
    onZavrit();
  };
  const odhalenych = z.napovedy.filter((n) => n.odhalena).length;

  return (
    <Sheet nadpis={z.nazev} siroky plny onZavrit={onZavrit} extra={<span className={`tx-stav ${naTv ? 'zap' : ''}`}>{naTv ? 'Na TV' : z.typ === 'past' ? 'Past' : 'Hádanka'}</span>}>
      {z.obrazek && <img className="zh-obr" src={z.obrazek} alt="" draggable={false} />}
      {z.zadani && <p className="zh-zadani">{z.zadani}</p>}
      <div className="ov-dva">
        {naTv ? (
          <button type="button" className="ov-tl" onClick={skryt}>Skrýt z TV</button>
        ) : (
          <button type="button" className="ov-tl zlate" onClick={ukazat}>Ukázat na TV</button>
        )}
        <button type="button" className="ov-tl" onClick={() => onUpravit(z)}>Upravit</button>
      </div>

      <div className="ov-podnadpis">Nápovědy ({odhalenych} z {z.napovedy.length} odhaleno)</div>
      {z.napovedy.length === 0 ? (
        <p className="ov-prazdno">Žádné nápovědy. Přidáš je v úpravách.</p>
      ) : (
        <ul className="zh-hrani">
          {z.napovedy.map((n, i) => (
            <li key={i} className={n.odhalena ? 'odhalena' : ''}>
              <span className="zh-cislo">{i + 1}</span>
              <span className="zh-text">{n.text}</span>
              <button type="button" className={`ov-tl maly ${n.odhalena ? 'aktivni' : ''}`} aria-pressed={n.odhalena} onClick={() => prepnout(i)}>
                {n.odhalena ? 'Skrýt' : 'Odhalit'}
              </button>
            </li>
          ))}
        </ul>
      )}

      {z.reseni && (
        <>
          <div className="ov-podnadpis">Řešení (jen pro PJ)</div>
          <p className="zh-reseni">{z.reseni}</p>
        </>
      )}
      {z.poznamky && (
        <>
          <div className="ov-podnadpis">Poznámky</div>
          <p className="zh-reseni">{z.poznamky}</p>
        </>
      )}

      <label className="zh-efekt">
        <input type="checkbox" checked={efekt} onChange={(e) => setEfekt(e.target.checked)} />
        <span>Při vyřešení spustit kouzelný efekt na TV</span>
      </label>
      <button type="button" className="ov-tl zlate siroke zh-vyreseno" onClick={vyreseno}>
        ✓ Vyřešeno!
      </button>
    </Sheet>
  );
}

function Seznam({ c }: { c: Ctx }) {
  const zahady = [...c.stul.zahady].sort((a, b) => a.poradi - b.poradi || a.id - b.id);
  const [edit, setEdit] = useState<null | { zahada?: Zahada }>(null);
  const [hraje, setHraje] = useState<number | null>(null);

  const smazat = async (z: Zahada) => {
    if (!window.confirm(`Opravdu smazat „${z.nazev}“?`)) return;
    c.upravit((s) => ({ ...s, zahady: s.zahady.filter((x) => x.id !== z.id) }));
    try {
      if (c.stav.zahada.id === z.id) c.zmenit({ zahada: { id: null, viditelna: false } });
      await api.smazatZahadu(c.id, z.id);
      c.obnovit();
    } catch (e) {
      c.chyba('Nepodařilo se smazat past nebo hádanku', e);
      c.obnovit();
    }
  };

  return (
    <>
      {zahady.length === 0 ? (
        <p className="ov-prazdno">Zatím žádné pasti ani hádanky. Přidej první a ukazuj ji na TV jako svitek s postupně odhalovanými nápovědami.</p>
      ) : (
        <ul className="zh-seznam">
          {zahady.map((z) => {
            const zive = c.stav.zahada.id === z.id && c.stav.zahada.viditelna;
            const odh = z.napovedy.filter((n) => n.odhalena).length;
            return (
              <li key={z.id} className={`zh-karta ${zive ? 'zive' : ''}`}>
                <button type="button" className="zh-hlavni" onClick={() => setHraje(z.id)}>
                  <span className="zh-ikona" aria-hidden="true">{z.typ === 'past' ? '⚠' : '❓'}</span>
                  <span className="zh-jmeno">
                    <b>{z.nazev}</b>
                    <small>
                      {z.typ === 'past' ? 'Past' : 'Hádanka'} · nápovědy {odh}/{z.napovedy.length}
                    </small>
                  </span>
                  {zive && <span className="npc-natv">Na TV</span>}
                </button>
                <div className="zh-akce">
                  {zive ? (
                    <button type="button" className="ov-tl" onClick={() => c.zmenit({ zahada: { id: z.id, viditelna: false } })}>Skrýt</button>
                  ) : (
                    <button type="button" className="ov-tl zlate" onClick={() => { haptika(15); c.zmenit({ zahada: { id: z.id, viditelna: true } }); }}>Ukázat na TV</button>
                  )}
                  <button type="button" className="ov-tl" onClick={() => setHraje(z.id)}>Otevřít</button>
                  <button type="button" className="ov-tl" onClick={() => setEdit({ zahada: z })} aria-label={`Upravit ${z.nazev}`}>✎</button>
                  <button type="button" className="ov-tl nebezpecne" onClick={() => smazat(z)} aria-label={`Smazat ${z.nazev}`}>🗑</button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <button type="button" className="ov-tl siroke" onClick={() => setEdit({})}>
        ＋ Nová past / hádanka
      </button>
      {hraje != null && <Hrani c={c} id={hraje} onZavrit={() => setHraje(null)} onUpravit={(z) => setEdit({ zahada: z })} />}
      {edit && <Formular c={c} zahada={edit.zahada} onZavrit={() => setEdit(null)} />}
    </>
  );
}

export function ZahadyKarta({ c }: { c: Ctx }) {
  const zive = c.stav.zahada.viditelna && c.stul.zahady.some((z) => z.id === c.stav.zahada.id);
  return (
    <Zbalitelna klic="zahady" nadpis="Pasti a hádanky" napoveda="Svitek na TV s postupně odhalovanými nápovědami." extra={zive ? <span className="tx-stav zap">Na TV</span> : undefined}>
      <Seznam c={c} />
    </Zbalitelna>
  );
}

export function ZahadySheet({ c, onZavrit }: { c: Ctx; onZavrit: () => void }) {
  return (
    <Sheet nadpis="Pasti a hádanky" siroky plny onZavrit={onZavrit}>
      <Seznam c={c} />
    </Sheet>
  );
}

