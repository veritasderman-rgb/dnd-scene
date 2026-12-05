import { useState } from 'react';
import { api } from '../api';
import type { Npc } from '../types';
import { haptika, Sekce, Sheet } from './Komponenty';
import type { Ctx } from './Komponenty';
import { TvurceZetonuOvladac } from './TvurceOvladac';

const VZTAHY = ['Přítel', 'Spojenec', 'Neutrální', 'Podezřelý', 'Nepřítel', 'Zaměstnavatel'];

function barvaVztahu(v: string): string {
  const k = v.trim().toLowerCase();
  if (k.startsWith('přítel') || k.startsWith('pritel') || k.startsWith('spojenec')) return '#6fcf6a';
  if (k.startsWith('nepřítel') || k.startsWith('nepritel')) return '#e0594e';
  if (k.startsWith('podez')) return '#f0a030';
  if (k.startsWith('zaměstnav') || k.startsWith('zamestnav')) return '#a982f5';
  return '#9aa3b2';
}

function iniciala(jmeno: string) {
  const s = jmeno.trim().split(/\s+/).filter(Boolean);
  if (!s.length) return '?';
  return (s.length > 1 ? s[0][0] + s[s.length - 1][0] : s[0].slice(0, 2)).toUpperCase();
}

function Portret({ n, velky }: { n: { jmeno: string; obrazek: string | null }; velky?: boolean }) {
  return (
    <span className={`npc-portret ${velky ? 'velky' : ''}`}>
      {n.obrazek ? <img src={n.obrazek} alt="" draggable={false} loading="lazy" /> : <span className="npc-inic">{iniciala(n.jmeno)}</span>}
    </span>
  );
}

function Formular({ c, npc, onZavrit }: { c: Ctx; npc?: Npc; onZavrit: () => void }) {
  const [jmeno, setJmeno] = useState(npc?.jmeno ?? '');
  const [obrazek, setObrazek] = useState<string | null>(npc?.obrazek ?? null);
  const [url, setUrl] = useState('');
  const [popis, setPopis] = useState(npc?.popis ?? '');
  const [vztah, setVztah] = useState(npc?.vztah ?? 'Neutrální');
  const [poznamky, setPoznamky] = useState(npc?.poznamky ?? '');
  const [nepritelId, setNepritelId] = useState<number | null>(npc?.nepritelId ?? null);
  const [paleta, setPaleta] = useState(false);
  const [fotka, setFotka] = useState(false);
  const [pracuje, setPracuje] = useState(false);

  const zPaletyUrl = new Set<string>();
  const obrazky: { url: string; nazev: string }[] = [];
  for (const z of c.stul.zetony) if (!zPaletyUrl.has(z.url)) (zPaletyUrl.add(z.url), obrazky.push({ url: z.url, nazev: z.nazev }));
  for (const n of c.stul.nepratele) if (n.obrazek && !zPaletyUrl.has(n.obrazek)) (zPaletyUrl.add(n.obrazek), obrazky.push({ url: n.obrazek, nazev: n.nazev }));

  const ulozit = async () => {
    if (!jmeno.trim()) return;
    setPracuje(true);
    try {
      await api.ulozitNpc(c.id, {
        id: npc?.id,
        jmeno: jmeno.trim(),
        obrazek: obrazek || null,
        popis: popis.trim(),
        vztah: vztah.trim(),
        poznamky,
        nepritelId,
      });
      c.info(npc ? 'Postava uložena' : 'Postava přidána');
      c.obnovit();
      onZavrit();
    } catch (e) {
      c.chyba('Nepodařilo se uložit postavu', e);
      setPracuje(false);
    }
  };

  return (
    <Sheet nadpis={npc ? 'Upravit postavu' : 'Nová postava'} siroky plny onZavrit={onZavrit}>
      <div className="npc-form-portret">
        <Portret n={{ jmeno, obrazek }} velky />
        <div className="npc-form-tl">
          <button type="button" className="ov-tl zlate" onClick={() => setFotka(true)} title="Nahrát fotku z disku nebo z galerie telefonu">
            📷 Nahrát fotku
          </button>
          <button type="button" className={`ov-tl ${paleta ? 'aktivni' : ''}`} onClick={() => setPaleta((p) => !p)}>
            Z žetonů
          </button>
          {obrazek && (
            <button type="button" className="ov-tl nebezpecne" onClick={() => setObrazek(null)}>
              Odebrat
            </button>
          )}
        </div>
      </div>
      {fotka && (
        <TvurceZetonuOvladac
          c={c}
          nazev={jmeno.trim() || 'Postava'}
          kategorie="npc"
          ramecek="zlaty"
          upravitNazev
          ulozitPuvodni
          nadpis={`Fotka postavy: ${jmeno.trim() || 'nová postava'}`}
          napoveda="Nahraj fotku postavy. Na TV zůstane původní fotka, na mapu se z ní udělá kulatý žeton se zlatým rámem (uloží se do palety žetonů, kategorie NPC)."
          potvrdit="Použít fotku"
          onZavrit={() => setFotka(false)}
          onHotovo={(zeton, puvodni) => {
            // na TV (karta „kdo mluví“) se ukáže původní fotka, kulatý žeton je v paletě pro mapu
            setObrazek(puvodni ?? zeton);
            c.obnovit();
          }}
        />
      )}
      {paleta &&
        (obrazky.length === 0 ? (
          <p className="ov-prazdno">V dobrodružství zatím nejsou žádné žetony s obrázkem.</p>
        ) : (
          <div className="npc-paleta">
            {obrazky.map((o) => (
              <button
                key={o.url}
                type="button"
                className={`npc-paleta-pol ${obrazek === o.url ? 'aktivni' : ''}`}
                title={o.nazev}
                aria-label={o.nazev}
                onClick={() => {
                  setObrazek(o.url);
                  setPaleta(false);
                }}
              >
                <img src={o.url} alt="" loading="lazy" draggable={false} />
              </button>
            ))}
          </div>
        ))}
      <label className="ov-pole">
        <span>Nebo adresa obrázku (URL)</span>
        <div className="npc-url">
          <input type="url" inputMode="url" value={url} placeholder="https://…" onChange={(e) => setUrl(e.target.value)} />
          <button
            type="button"
            className="ov-tl"
            disabled={!/^https?:\/\//i.test(url.trim())}
            onClick={() => {
              setObrazek(url.trim());
              setUrl('');
            }}
          >
            Použít
          </button>
        </div>
      </label>

      <label className="ov-pole">
        <span>Jméno</span>
        <input type="text" value={jmeno} maxLength={80} onChange={(e) => setJmeno(e.target.value)} autoFocus={!npc} />
      </label>
      <label className="ov-pole">
        <span>Popis (vidí se na TV)</span>
        <textarea rows={3} value={popis} maxLength={400} onChange={(e) => setPopis(e.target.value)} placeholder="Vzhled, povaha, čím se zabývá…" />
      </label>
      <div className="ov-podnadpis">Vztah k družině</div>
      <div className="npc-chipy">
        {VZTAHY.map((v) => (
          <button key={v} type="button" className={`npc-chip ${vztah.trim() === v ? 'aktivni' : ''}`} style={{ ['--akcent' as string]: barvaVztahu(v) }} onClick={() => setVztah(v)}>
            {v}
          </button>
        ))}
      </div>
      <label className="ov-pole">
        <span>Vlastní vztah</span>
        <input type="text" value={vztah} maxLength={40} onChange={(e) => setVztah(e.target.value)} />
      </label>
      <label className="ov-pole">
        <span>Soukromé poznámky (jen pro PJ)</span>
        <textarea rows={4} value={poznamky} onChange={(e) => setPoznamky(e.target.value)} placeholder="Tajemství, motivace, co ví…" />
      </label>
      <label className="ov-pole">
        <span>Propojit s nepřítelem dobrodružství</span>
        <select
          className="od-select"
          value={nepritelId ?? ''}
          onChange={(e) => {
            const v = e.target.value ? Number(e.target.value) : null;
            setNepritelId(v);
            const n = c.stul.nepratele.find((x) => x.id === v);
            if (n && !obrazek && n.obrazek) setObrazek(n.obrazek);
          }}
        >
          <option value="">Žádný</option>
          {c.stul.nepratele.map((n) => (
            <option key={n.id} value={n.id}>
              {n.nazev}
            </option>
          ))}
        </select>
      </label>
      <button type="button" className="ov-tl zlate siroke" disabled={pracuje || !jmeno.trim()} onClick={ulozit}>
        {pracuje ? 'Ukládám…' : 'Uložit'}
      </button>
    </Sheet>
  );
}

function Galerie({ c, zavritNadrazene }: { c: Ctx; zavritNadrazene?: () => void }) {
  const postavy = [...c.stul.npc].sort((a, b) => a.poradi - b.poradi || a.id - b.id);
  const [edit, setEdit] = useState<null | { npc?: Npc }>(null);
  const naTv = c.stav.npc;

  const ukazat = (n: Npc) => {
    haptika(15);
    c.zmenit({ npc: { id: n.id, viditelny: true } });
  };
  const skryt = (n: Npc) => {
    haptika(10);
    c.zmenit({ npc: { id: n.id, viditelny: false } });
  };
  const mluvi = (n: Npc) => {
    haptika(15);
    c.zmenit({ npc: { id: n.id, viditelny: true } });
    zavritNadrazene?.();
    c.mluvi(n.jmeno);
  };
  const smazat = async (n: Npc) => {
    if (!window.confirm(`Opravdu smazat postavu „${n.jmeno}“?`)) return;
    c.upravit((s) => ({ ...s, npc: s.npc.filter((x) => x.id !== n.id) }));
    try {
      if (naTv.id === n.id) c.zmenit({ npc: { id: null, viditelny: false } });
      await api.smazatNpc(c.id, n.id);
      c.obnovit();
    } catch (e) {
      c.chyba('Nepodařilo se smazat postavu', e);
      c.obnovit();
    }
  };

  return (
    <>
      {postavy.length === 0 ? (
        <p className="ov-prazdno">Zatím žádné postavy. Přidej NPC a ukazuj je na TV jako „kdo mluví“.</p>
      ) : (
        <div className="npc-mrizka">
          {postavy.map((n) => {
            const zive = naTv.id === n.id && naTv.viditelny;
            return (
              <div key={n.id} className={`npc-karta ${zive ? 'zive' : ''}`}>
                <button type="button" className="npc-hlavni" onClick={() => setEdit({ npc: n })} aria-label={`Upravit: ${n.jmeno}`}>
                  <Portret n={n} />
                  <b className="npc-jmeno">{n.jmeno}</b>
                  {n.vztah && (
                    <span className="npc-odznak" style={{ ['--akcent' as string]: barvaVztahu(n.vztah) }}>
                      {n.vztah}
                    </span>
                  )}
                  {zive && <span className="npc-natv">Na TV</span>}
                </button>
                <div className="npc-akce">
                  {zive ? (
                    <button type="button" className="ov-tl" onClick={() => skryt(n)}>
                      Skrýt
                    </button>
                  ) : (
                    <button type="button" className="ov-tl zlate" onClick={() => ukazat(n)}>
                      Ukázat na TV
                    </button>
                  )}
                  <button type="button" className="ov-tl" onClick={() => mluvi(n)}>
                    Mluví…
                  </button>
                  <button type="button" className="ov-tl" onClick={() => setEdit({ npc: n })}>
                    Upravit
                  </button>
                  <button type="button" className="ov-tl nebezpecne" onClick={() => smazat(n)}>
                    Smazat
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
      <button type="button" className="ov-tl siroke" onClick={() => setEdit({})}>
        ＋ Přidat postavu
      </button>
      {edit && <Formular c={c} npc={edit.npc} onZavrit={() => setEdit(null)} />}
    </>
  );
}

export function NpcSekce({ c }: { c: Ctx }) {
  return (
    <Sekce klic="npc" tip="Galerie postav, které potkává družina. Klepnutím postavu ukážeš na TV, řekneš její repliku nebo upravíš vztah k družině." nadpis="Postavy (NPC)" extra={c.stav.npc.viditelny ? <span className="tx-stav zap">Na TV</span> : undefined}>
      <Galerie c={c} />
    </Sekce>
  );
}

export function NpcSheet({ c, onZavrit }: { c: Ctx; onZavrit: () => void }) {
  return (
    <Sheet nadpis="Postavy (NPC)" siroky plny onZavrit={onZavrit}>
      <Galerie c={c} zavritNadrazene={onZavrit} />
    </Sheet>
  );
}
