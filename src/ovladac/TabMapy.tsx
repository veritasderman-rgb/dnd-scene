import { useEffect, useRef, useState } from 'react';
import { api, odkazMapy } from '../api';
import type { MapaPrehled } from '../types';
import { haptika, Prepinac, Sekce } from './Komponenty';
import type { Ctx } from './Komponenty';
import UrlFormular from './UrlFormular';
import PohledTv from './PohledTv';

type Patro = { skupina: string; nazev: string; poradi: number } | null;

/** Patra map se načtou líně (seznam map nemá doplňky), při každém otevření záložky se obnoví; do té doby se ukazuje paměť. */
const cachePater = new Map<number, Patro>();

function usePatra(mapy: MapaPrehled[]) {
  const [, setVerze] = useState(0);
  const bezi = useRef(false);
  const nacteno = useRef(new Set<number>());
  useEffect(() => {
    if (bezi.current) return;
    const chybi = mapy.filter((m) => !nacteno.current.has(m.id));
    if (!chybi.length) return;
    bezi.current = true;
    let zruseno = false;
    (async () => {
      for (const m of chybi) {
        if (zruseno) break;
        try {
          const plna = await api.mapa(m.id);
          cachePater.set(m.id, plna.doplnky?.patro ?? null);
          nacteno.current.add(m.id);
        } catch (err) {
          console.warn('Patro mapy se nepodařilo načíst', err);
          if (!cachePater.has(m.id)) cachePater.set(m.id, null);
          nacteno.current.add(m.id);
        }
        if (!zruseno) setVerze((v) => v + 1);
      }
      bezi.current = false;
    })();
    return () => {
      zruseno = true;
      bezi.current = false;
    };
  }, [mapy]);
  return (id: number) => cachePater.get(id) ?? null;
}

export default function TabMapy({ c }: { c: Ctx }) {
  const { id, stul, stav } = c;
  const [formular, setFormular] = useState(false);
  const [pracuje, setPracuje] = useState(false);
  const patro = usePatra(stul.mapy);

  const naMape = stav.rezim === 'mapa';

  const pridatYoutube = async (url: string, nazev: string) => {
    setPracuje(true);
    try {
      await api.youtubeMapa(id, url, nazev);
      c.info('Mapa přidána');
      setFormular(false);
      c.obnovit();
    } catch (e) {
      c.chyba('Nepodařilo se přidat mapu', e);
    }
    setPracuje(false);
  };

  const smazat = async (m: MapaPrehled) => {
    if (!window.confirm(`Opravdu smazat mapu „${m.nazev}“ i se žetony a mlhou?`)) return;
    c.upravit((s) => ({ ...s, mapy: s.mapy.filter((x) => x.id !== m.id) }));
    try {
      await api.smazatMapu(m.id);
      if (naMape && stav.mapa === m.id) c.zmenit({ rezim: 'scena', mapa: null });
      c.obnovit();
    } catch (e) {
      c.chyba('Nepodařilo se smazat mapu', e);
      c.obnovit();
    }
  };

  type Polozka = { druh: 'mapa'; mapa: MapaPrehled } | { druh: 'skupina'; skupina: string; mapy: MapaPrehled[] };
  const polozky: Polozka[] = [];
  const skupiny = new Map<string, MapaPrehled[]>();
  for (const m of stul.mapy) {
    const pt = patro(m.id);
    if (pt?.skupina?.trim()) {
      const k = pt.skupina.trim();
      if (!skupiny.has(k)) {
        const pole: MapaPrehled[] = [];
        skupiny.set(k, pole);
        polozky.push({ druh: 'skupina', skupina: k, mapy: pole });
      }
      skupiny.get(k)!.push(m);
    } else polozky.push({ druh: 'mapa', mapa: m });
  }
  for (const pole of skupiny.values()) pole.sort((a, b) => (patro(a.id)?.poradi ?? 0) - (patro(b.id)?.poradi ?? 0) || a.id - b.id);

  const radek = (m: MapaPrehled, patroNazev?: string) => {
    const zive = naMape && stav.mapa === m.id;
    return (
      <li key={m.id} className={`mp-radek ${zive ? 'aktivni' : ''}`}>
        <button
          type="button"
          className="mp-vyber"
          onClick={() => {
            haptika(10);
            c.zmenit({ rezim: 'mapa', mapa: m.id });
          }}
        >
          <span className="mp-nahled">
            <img src={m.podklad.url} alt="" loading="lazy" draggable={false} />
            {m.podklad.typ === 'youtube' && <span className="sc-dl-video">▶ video</span>}
          </span>
          <span className="mp-text">
            <b>{patroNazev || m.nazev}</b>
            <small>{zive ? 'Právě na TV' : patroNazev ? `${m.nazev} · zobrazit na TV` : 'Zobrazit na TV'}</small>
          </span>
        </button>
        <a className="ov-tl maly" href={odkazMapy(id, m.id)} target="_blank" rel="noreferrer" aria-label={`Upravit mapu ${m.nazev} v editoru`} title="Upravit v editoru (PC)">
          ✎
        </a>
        <button type="button" className="ov-tl maly nebezpecne" aria-label={`Smazat mapu ${m.nazev}`} onClick={() => smazat(m)}>
          🗑
        </button>
      </li>
    );
  };

  return (
    <>
      {naMape && stav.mapa != null && stul.mapy.some((m) => m.id === stav.mapa) && <PohledTv c={c} mapaId={stav.mapa} />}
      <Sekce klic="mapy-seznam" nadpis="Mapy" tip="Klepnutím na mapu ji pustíš na TV. Žetony, mřížku a mlhu války upravuješ v mapovém editoru na počítači.">
        <p className="ov-napoveda">Žetony, mřížku a mlhu upravuj v mapovém editoru na počítači.</p>
        <div className="ov-dva">
          <button type="button" className={`ov-tl ${!naMape ? 'aktivni' : ''}`} onClick={() => c.zmenit({ rezim: 'scena' })}>
            Zpět na scénu
          </button>
          <a className="ov-tl" href={odkazMapy(id)} target="_blank" rel="noreferrer">
            Otevřít mapový editor (PC)
          </a>
        </div>

        {stul.mapy.length === 0 ? (
          <p className="ov-prazdno">Zatím tu nejsou žádné mapy. Přidej je v mapovém editoru, z knihovny nebo z YouTube.</p>
        ) : (
          <ul className="mp-seznam">
            {polozky.map((p) =>
              p.druh === 'mapa' ? (
                radek(p.mapa)
              ) : (
                <li key={`s${p.skupina}`} className="mp-skupina">
                  <div className="mp-skupina-hlava">
                    <span aria-hidden="true">🏰</span> {p.skupina}
                    <small>{p.mapy.length} {p.mapy.length >= 2 && p.mapy.length <= 4 ? 'patra' : 'pater'}</small>
                  </div>
                  <ul className="mp-seznam mp-patra">
                    {p.mapy.map((m) => radek(m, patro(m.id)?.nazev))}
                  </ul>
                </li>
              ),
            )}
          </ul>
        )}

        <button type="button" className={`ov-tl siroke ${formular ? 'aktivni' : ''}`} onClick={() => setFormular(!formular)}>
          Animovaná mapa z YouTube
        </button>
        {formular && (
          <UrlFormular
            popisekTlacitka="Přidat animovanou mapu"
            zastupnyUrl="https://www.youtube.com/watch?v=…"
            zastupnyNazev="Např. Jeskyně s lávou"
            pracuje={pracuje}
            onOdeslat={pridatYoutube}
            onZavrit={() => setFormular(false)}
          />
        )}
        <a className="ov-tl siroke" href={`/knihovna/${id}`}>
          Knihovna map a žetonů
        </a>

        <div className="ov-podnadpis">Na TV a nástroje</div>
        <Prepinac zapnuto={stav.kameraSleduje} onZmena={(v) => c.zmenit({ kameraSleduje: v })} popisek="Kamera sleduje tah" tip="Když se změní kolo nebo tah, kamera na TV sama najede na žeton postavy, která je na řadě." />
        <Prepinac zapnuto={stav.nastenka.viditelna} onZmena={(v) => c.zmenit({ nastenka: { viditelna: v } })} popisek="Nástěnka na TV" tip="Ukáže na TV nástěnku zjištění: stopy, postavy a nitě mezi nimi." />
        <div className="ov-dva" style={{ marginTop: 12 }}>
          <a className="ov-tl" href={`/nastenka/${id}`}>
            🧵 Nástěnka stop
          </a>
          <a className="ov-tl" href={`/generator/${id}`}>
            🎲 Generátor dungeonu
          </a>
        </div>
      </Sekce>
    </>
  );
}
