import { useMemo, useState } from 'react';
import { api, odkazMapy } from '../api';
import { haptika, Posuvnik, Prepinac, Sekce } from './Komponenty';
import type { Ctx } from './Komponenty';
import { OblibenaLista } from './OblibenaTlacitka';
import { Dlazdice } from './TabSceny';
import { nacistOblibenePlaylisty } from './TabHudba';
import { hudbaBezTv } from './ZvukCil';
import PohledTv from './PohledTv';

/** Tlačítko na konci jednoduché záložky: otevře plné menu (a hledání) se vším ostatním. */
function Dalsi({ onDalsi, text }: { onDalsi: () => void; text: string }) {
  return (
    <button type="button" className="ov-tl siroke ov-dalsi" onClick={onDalsi}>
      ⋯ {text}
    </button>
  );
}

/* ------------------------------------------------------------ Scény */
export function JednoducheScena({ c, onDalsi }: { c: Ctx; onDalsi: () => void }) {
  const { stul, stav } = c;
  const sceny = useMemo(() => [...stul.sceny].sort((a, b) => a.poradi - b.poradi), [stul.sceny]);
  const index = sceny.findIndex((s) => s.id === stav.scena);
  const jdi = (smer: 1 | -1) => {
    if (!sceny.length) return;
    const i = index < 0 ? (smer === 1 ? 0 : sceny.length - 1) : (index + smer + sceny.length) % sceny.length;
    c.zmenit({ scena: sceny[i].id, rezim: 'scena' });
  };

  return (
    <>
      <OblibenaLista c={c} />

      <Sekce klic="sceny-seznam" nadpis="Scény" tip="Klepnutím na obrázek ho ukážeš na TV. Přidat nebo přejmenovat scény můžeš přes Další." extra={sceny.length ? <span className="tx-stav">{sceny.length}</span> : undefined}>
        <div className="sc-ovladani">
          <button type="button" className="ov-tl" onClick={() => jdi(-1)} disabled={!sceny.length}>
            ◀ Předchozí
          </button>
          <button type="button" className="ov-tl" onClick={() => jdi(1)} disabled={!sceny.length}>
            Další ▶
          </button>
          <button type="button" className={`ov-tl ${stav.scena === null ? 'aktivni' : ''}`} onClick={() => c.zmenit({ scena: null })}>
            Skrýt obraz
          </button>
        </div>
        {sceny.length === 0 ? (
          <p className="ov-prazdno">Zatím žádné scény. Nahraj obrázek přes Další.</p>
        ) : (
          <div className="sc-mrizka">
            {sceny.map((s) => (
              <Dlazdice key={s.id} s={s} aktivni={stav.scena === s.id} onVyber={() => c.zmenit({ scena: s.id, rezim: 'scena' })} />
            ))}
          </div>
        )}
      </Sekce>

      <Sekce klic="tma" nadpis="Tma" tip="Ztmaví obraz na TV. 0 % je beze změny, 100 % je skoro černo.">
        <Posuvnik
          popisek="Ztmavit"
          hodnota={stav.tma}
          min={0}
          max={0.9}
          krok={0.01}
          format={(v) => `${Math.round((v / 0.9) * 100)} %`}
          onZmena={(v) => c.zmenit({ tma: v })}
        />
        <div className="ov-rychle">
          {[
            { p: 'Světlo', v: 0 },
            { p: 'Šero', v: 0.4 },
            { p: 'Noc', v: 0.75 },
          ].map((b) => (
            <button key={b.p} type="button" className={`ov-tl ${Math.abs(stav.tma - b.v) < 0.03 ? 'aktivni' : ''}`} onClick={() => c.zmenit({ tma: b.v })}>
              {b.p}
            </button>
          ))}
        </div>
      </Sekce>

      <Dalsi onDalsi={onDalsi} text="Další možnosti a hledání" />
    </>
  );
}

/* ------------------------------------------------------------ Hudba */
export function JednoducheHudba({ c, onDalsi }: { c: Ctx; onDalsi: () => void }) {
  const { id, stav } = c;
  const h = stav.hudba;
  const [oblibene] = useState(nacistOblibenePlaylisty);
  const vrstvy = stav.ambience;

  const prikaz = async (p: 'predchozi' | 'dalsi' | 'znovu') => {
    haptika(15);
    try {
      await api.udalost(id, { typ: 'hudba', prikaz: p });
    } catch (e) {
      c.chyba('Nepodařilo se odeslat příkaz hudbě', e);
    }
  };
  const upravitVrstvu = (i: number, z: Partial<(typeof vrstvy)[number]>) => c.zmenit({ ambience: vrstvy.map((v, k) => (k === i ? { ...v, ...z } : v)) });

  return (
    <>
      <Sekce klic="hudba-zdroj" nadpis="Hudba" tip="Hudba hraje na TV z YouTube. Nový playlist vložíš přes Další.">
        <div className="hu-stav">
          <span className={`hu-ikona ${h.prehravat ? 'hraje' : ''}`}>♪</span>
          <span className="hu-skladba">{stav.info.skladba || (h.zdroj ? 'Zdroj nastaven' : 'Žádný zdroj')}</span>
        </div>
        <button
          type="button"
          className={`hu-hrat ${h.prehravat ? 'hraje' : ''}`}
          onClick={() => {
            haptika(15);
            if (!h.prehravat) hudbaBezTv(c);
            c.zmenit({ hudba: { ...h, prehravat: !h.prehravat } });
          }}
        >
          {h.prehravat ? '⏸ Pozastavit' : '▶ Přehrát'}
        </button>
        <div className="hu-prikazy">
          <button type="button" className="ov-tl" aria-label="Předchozí skladba" onClick={() => prikaz('predchozi')}>
            ⏮
          </button>
          <button type="button" className="ov-tl" aria-label="Znovu od začátku" onClick={() => prikaz('znovu')}>
            ↺
          </button>
          <button type="button" className="ov-tl" aria-label="Další skladba" onClick={() => prikaz('dalsi')}>
            ⏭
          </button>
        </div>
        <Posuvnik popisek="Hlasitost hudby" hodnota={h.hlasitost} min={0} max={100} format={(v) => `${Math.round(v)} %`} onZmena={(v) => c.zmenit({ hudba: { ...h, hlasitost: v } })} />
      </Sekce>

      <Sekce klic="playlisty" nadpis="Oblíbené playlisty" tip="Uložené odkazy na playlisty. Klepnutím na název hudbu hned pustíš. Ukládají se přes Další, v záložce Hudba.">
        {oblibene.length === 0 ? (
          <p className="ov-prazdno">Zatím žádné. Ulož si je přes Další, v záložce Hudba.</p>
        ) : (
          <ul className="hu-oblibene">
            {oblibene.map((o) => (
              <li key={o.url}>
                <button
                  type="button"
                  className={`ov-tl hu-ob-hrat ${h.zdroj === o.url ? 'aktivni' : ''}`}
                  onClick={() => {
                    haptika(15);
                    hudbaBezTv(c);
                    c.zmenit({ hudba: { ...h, zdroj: o.url.trim(), prehravat: true } });
                  }}
                >
                  ▶ {o.nazev}
                </button>
              </li>
            ))}
          </ul>
        )}
      </Sekce>

      <Sekce klic="ambience" nadpis="Ambience" tip="Zvuky prostředí (déšť, oheň, taverna) hrají současně s hudbou. Nové vrstvy přidáš přes Další.">
        {vrstvy.length === 0 ? (
          <p className="ov-prazdno">Žádná ambience. Přidáš ji přes Další, v záložce Hudba.</p>
        ) : (
          <ul className="am-seznam">
            {vrstvy.map((v, i) => (
              <li key={i} className={`am-vrstva ${v.zapnuta ? '' : 'vypnuta'}`}>
                <div className="am-hlava">
                  <b title={v.zdroj}>{v.nazev || v.zdroj}</b>
                </div>
                <Prepinac zapnuto={v.zapnuta} onZmena={(z) => upravitVrstvu(i, { zapnuta: z })} popisek={v.zapnuta ? 'Hraje' : 'Vypnuto'} />
                <Posuvnik popisek="Hlasitost" hodnota={v.hlasitost} min={0} max={100} format={(x) => `${Math.round(x)} %`} onZmena={(x) => upravitVrstvu(i, { hlasitost: x })} />
              </li>
            ))}
          </ul>
        )}
      </Sekce>

      <Dalsi onDalsi={onDalsi} text="Další možnosti a hledání" />
    </>
  );
}

/* ------------------------------------------------------------ Mapa */
export function JednoducheMapa({ c, onDalsi }: { c: Ctx; onDalsi: () => void }) {
  const { id, stul, stav } = c;
  const naMape = stav.rezim === 'mapa';
  const zivaId = naMape && stav.mapa != null && stul.mapy.some((m) => m.id === stav.mapa) ? stav.mapa : null;

  return (
    <>
      {zivaId != null && <PohledTv c={c} mapaId={zivaId} />}
      <Sekce klic="mapy-seznam" nadpis="Mapa" tip="Klepnutím na mapu ji ukážeš na TV. Žetony, mřížku a mlhu války upravuješ v mapovém editoru na počítači.">
        {stul.mapy.length === 0 ? (
          <p className="ov-prazdno">Zatím tu nejsou žádné mapy. Přidáš je přes Další nebo v mapovém editoru.</p>
        ) : (
          <ul className="mp-seznam">
            {stul.mapy.map((m) => {
              const zive = zivaId === m.id;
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
                      <b>{m.nazev}</b>
                      <small>{zive ? 'Právě na TV' : 'Zobrazit na TV'}</small>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <button type="button" className={`ov-tl siroke ${!naMape ? 'aktivni' : ''}`} onClick={() => c.zmenit({ rezim: 'scena' })}>
          Zpět na scénu
        </button>
        <a className="ov-tl siroke" href={odkazMapy(id, zivaId ?? undefined)} target="_blank" rel="noreferrer">
          🌫 Odkrýt mlhu v mapovém editoru
        </a>
        <div className="ov-podnadpis">Na TV</div>
        <Prepinac zapnuto={stav.kameraSleduje} onZmena={(v) => c.zmenit({ kameraSleduje: v })} popisek="Kamera sleduje tah" tip="Když se změní kolo nebo tah, kamera na TV sama najede na žeton postavy, která je na řadě." />
      </Sekce>
      <Dalsi onDalsi={onDalsi} text="Další možnosti a hledání" />
    </>
  );
}
