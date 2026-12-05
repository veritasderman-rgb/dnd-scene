import { useState } from 'react';
import type { VrstvaAmbience } from '../types';
import { haptika, Posuvnik, Prepinac, Sekce } from './Komponenty';
import type { Ctx } from './Komponenty';
import KnihovnaVyber from './KnihovnaVyber';

export const MAX_AMBIENCE = 3;

export default function Ambience({ c }: { c: Ctx }) {
  const vrstvy = c.stav.ambience;
  const [knihovna, setKnihovna] = useState(false);
  const [url, setUrl] = useState('');
  const [nazev, setNazev] = useState('');

  const zapis = (n: VrstvaAmbience[]) => c.zmenit({ ambience: n });
  const plno = vrstvy.length >= MAX_AMBIENCE;

  const pridat = (v: Omit<VrstvaAmbience, 'hlasitost' | 'zapnuta'>) => {
    if (plno) return c.chyba('Nepodařilo se přidat vrstvu: maximum jsou 3 vrstvy ambience');
    haptika(15);
    zapis([...vrstvy, { ...v, hlasitost: 50, zapnuta: true }]);
  };
  const upravit = (i: number, z: Partial<VrstvaAmbience>) => zapis(vrstvy.map((v, k) => (k === i ? { ...v, ...z } : v)));

  return (
    <Sekce klic="ambience" tip="Až tři vrstvy zvuků prostředí (déšť, oheň, hluk taverny) hrají současně s hudbou, každá má vlastní hlasitost." nadpis="Ambience" extra={<span className="tx-stav">{vrstvy.length} / {MAX_AMBIENCE}</span>}>
      {vrstvy.length === 0 ? (
        <p className="ov-prazdno">Namíchej si až 3 vrstvy zvuků prostředí: déšť, oheň, hluk taverny…</p>
      ) : (
        <ul className="am-seznam">
          {vrstvy.map((v, i) => (
            <li key={i} className={`am-vrstva ${v.zapnuta ? '' : 'vypnuta'}`}>
              <div className="am-hlava">
                <b title={v.zdroj}>{v.nazev || v.zdroj}</b>
                <button type="button" className="ov-tl maly nebezpecne" aria-label={`Odebrat vrstvu ${v.nazev}`} onClick={() => zapis(vrstvy.filter((_, k) => k !== i))}>
                  ✕
                </button>
              </div>
              <Prepinac zapnuto={v.zapnuta} onZmena={(z) => upravit(i, { zapnuta: z })} popisek={v.zapnuta ? 'Hraje' : 'Vypnuto'} />
              <Posuvnik popisek="Hlasitost" hodnota={v.hlasitost} min={0} max={100} format={(x) => `${Math.round(x)} %`} onZmena={(x) => upravit(i, { hlasitost: x })} />
            </li>
          ))}
        </ul>
      )}

      <button type="button" className="ov-tl siroke" disabled={plno} onClick={() => setKnihovna(true)}>
        Přidat z knihovny
      </button>
      <form
        className="am-url"
        onSubmit={(e) => {
          e.preventDefault();
          const u = url.trim();
          if (!u) return;
          pridat({ zdroj: u, nazev: nazev.trim() || u.replace(/^https?:\/\/(www\.)?/, '').slice(0, 40) });
          setUrl('');
          setNazev('');
        }}
      >
        <input type="url" inputMode="url" placeholder="Odkaz na YouTube" value={url} onChange={(e) => setUrl(e.target.value)} autoCapitalize="off" autoCorrect="off" aria-label="Odkaz na YouTube pro ambienci" />
        <input type="text" placeholder="Název (nepovinné)" value={nazev} onChange={(e) => setNazev(e.target.value)} maxLength={60} aria-label="Název vrstvy" />
        <button type="submit" className="ov-tl" disabled={plno || !url.trim()}>
          Přidat odkaz
        </button>
      </form>
      {plno && <p className="ov-napoveda">Všechny 3 vrstvy jsou obsazené. Jednu odeber.</p>}

      {knihovna && (
        <KnihovnaVyber
          druh="ambience"
          nadpis="Ambience z knihovny"
          rychle={[]}
          onZavrit={() => setKnihovna(false)}
          akce={(p) => {
            const pouzita = vrstvy.some((v) => v.zdroj === p.url);
            return (
              <button
                type="button"
                className={`ov-tl maly ${pouzita ? 'aktivni' : 'zlate'}`}
                disabled={pouzita || plno}
                onClick={() => {
                  pridat({ zdroj: p.url, nazev: p.nazev });
                  c.info(`Přidáno: ${p.nazev}`);
                }}
              >
                {pouzita ? 'Přidáno' : 'Přidat'}
              </button>
            );
          }}
          onVyber={undefined}
        />
      )}
    </Sekce>
  );
}
