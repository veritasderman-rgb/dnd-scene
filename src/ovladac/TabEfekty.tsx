import { useRef, useState } from 'react';
import { api } from '../api';
import type { Atmosfera, Nadech, Udalost } from '../types';
import { haptika, Posuvnik, Sekce, Segment } from './Komponenty';
import Tip from '../spolecne/Tip';
import Ikona, { type NazevIkony } from '../spolecne/Ikona';
import type { Ctx } from './Komponenty';
import CasPocasi from './CasPocasi';
import KnihovnaVyber, { usePrehravac, ZVUKY_RYCHLE } from './KnihovnaVyber';
import { SYNTH_ZVUKY as SYNTH } from './konstanty';
import Reakce from './Reakce';
import { posliUdalost, ZvukCilChip } from './ZvukCil';

const EFEKTY: { typ: 'blesk' | 'otres' | 'zasah' | 'vybuch' | 'kouzlo' | 'leceni'; popisek: string; ikona: NazevIkony; barva: string }[] = [
  { typ: 'blesk', popisek: 'Blesk', ikona: 'blesk', barva: '#f0e08a' },
  { typ: 'otres', popisek: 'Otřes', ikona: 'otres', barva: '#c28a4a' },
  { typ: 'zasah', popisek: 'Zásah', ikona: 'zasah', barva: '#d8453b' },
  { typ: 'vybuch', popisek: 'Výbuch', ikona: 'vybuch', barva: '#f08a2e' },
  { typ: 'kouzlo', popisek: 'Kouzlo', ikona: 'kouzlo', barva: '#a982f5' },
  { typ: 'leceni', popisek: 'Léčení', ikona: 'leceni', barva: '#6fcf6a' },
];

const ATMOSFERY: { klic: Atmosfera; popisek: string }[] = [
  { klic: 'nic', popisek: 'Nic' },
  { klic: 'snih', popisek: 'Sníh' },
  { klic: 'vanice', popisek: 'Vánice' },
  { klic: 'dest', popisek: 'Déšť' },
  { klic: 'bourka', popisek: 'Bouřka' },
  { klic: 'jiskry', popisek: 'Jiskry' },
  { klic: 'mlha', popisek: 'Mlha' },
  { klic: 'magie', popisek: 'Magie' },
  { klic: 'popel', popisek: 'Popel' },
];

const NADECHY: { klic: Nadech; popisek: string }[] = [
  { klic: 'nic', popisek: 'Nic' },
  { klic: 'krev', popisek: 'Krev' },
  { klic: 'mraz', popisek: 'Mráz' },
  { klic: 'jed', popisek: 'Jed' },
  { klic: 'zlato', popisek: 'Zlato' },
  { klic: 'noc', popisek: 'Noc' },
];

const MAX_ZVUK = 4 * 1024 * 1024;

export default function TabEfekty({ c }: { c: Ctx }) {
  const { id, stul, stav } = c;
  const vstup = useRef<HTMLInputElement>(null);
  const [nahrava, setNahrava] = useState(false);
  const [stisknuto, setStisknuto] = useState<string | null>(null);
  const [knihovna, setKnihovna] = useState(false);
  const [pridano, setPridano] = useState<number[]>([]);
  const [pridava, setPridava] = useState<number | null>(null);
  const prehravac = usePrehravac();

  const pridatZKnihovny = async (pid: number) => {
    setPridava(pid);
    try {
      await api.pouzitZKnihovny(id, pid);
      setPridano((x) => [...x, pid]);
      c.obnovit();
    } catch (e) {
      c.chyba('Nepodařilo se přidat zvuk', e);
    }
    setPridava(null);
  };

  const poslat = async (u: Udalost, klic: string) => {
    haptika(15);
    setStisknuto(klic);
    setTimeout(() => setStisknuto((k) => (k === klic ? null : k)), 220);
    try {
      await posliUdalost(c, u);
    } catch (e) {
      c.chyba('Nepodařilo se spustit efekt', e);
    }
  };

  const nahratZvuk = async (file: File | undefined) => {
    if (vstup.current) vstup.current.value = '';
    if (!file) return;
    if (file.size > MAX_ZVUK) {
      c.chyba('Nepodařilo se nahrát zvuk: soubor je větší než 4 MB');
      return;
    }
    setNahrava(true);
    try {
      await api.nahratZvuk(id, file, file.name.replace(/\.[^.]+$/, '') || 'Zvuk');
      c.obnovit();
    } catch (e) {
      c.chyba(`Nepodařilo se nahrát zvuk ${file.name}`, e);
    }
    setNahrava(false);
  };

  const smazatZvuk = async (zid: number, nazev: string) => {
    if (!window.confirm(`Opravdu smazat zvuk „${nazev}“?`)) return;
    c.upravit((s) => ({ ...s, zvuky: s.zvuky.filter((z) => z.id !== zid) }));
    try {
      await api.smazatZvuk(id, zid);
      c.obnovit();
    } catch (e) {
      c.chyba('Nepodařilo se smazat zvuk', e);
      c.obnovit();
    }
  };

  return (
    <>
      <Sekce klic="okamzite" tip="Jedním klepnutím spustíš krátký efekt přes obraz na TV, třeba blesk při bouřce nebo otřes při výbuchu." nadpis="Okamžité efekty">
        <div className="ef-mrizka">
          {EFEKTY.map((e) => (
            <button
              key={e.typ}
              type="button"
              className={`ef-tl ${stisknuto === e.typ ? 'stisk' : ''}`}
              style={{ ['--akcent' as string]: e.barva }}
              onClick={() => poslat({ typ: e.typ }, e.typ)}
            >
              <span className="ef-ikona"><Ikona nazev={e.ikona} velikost={30} tah={1.6} /></span>
              <span>{e.popisek}</span>
            </button>
          ))}
        </div>
      </Sekce>

      <Sekce klic="atmosfera" tip="Neustálý efekt počasí nebo prostředí přes celý obraz (sníh, déšť, mlha, jiskry…). Vypneš ho volbou Nic." nadpis="Atmosféra">
        <Segment
          mrizka
          hodnoty={ATMOSFERY}
          vybrano={stav.atmosfera}
          onVyber={(k) => c.zmenit({ atmosfera: k })}
        />
        <Posuvnik
          popisek="Intenzita"
          tip="Síla atmosféry na TV: nízká znamená jemné vločky nebo drobný déšť, vysoká vánici nebo průtrž."
          hodnota={stav.intenzita}
          min={0.3}
          max={1.5}
          krok={0.05}
          format={(v) => v.toFixed(2)}
          onZmena={(v) => c.zmenit({ intenzita: v })}
        />
      </Sekce>

      <Sekce klic="tma" tip="Ztmavení obrazu a barevný filtr přes celou televizi. Hodí se pro noc, jeskyni nebo zlou předzvěst." nadpis="Tma a nádech">
        <Posuvnik
          popisek="Tma"
          tip="Ztmaví obraz na TV. 0 % je beze změny, 100 % je skoro černo. Při zapnutém automatickém světle v Čase a počasí se tma řídí hodinou."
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
            <button
              key={b.p}
              type="button"
              className={`ov-tl ${Math.abs(stav.tma - b.v) < 0.03 ? 'aktivni' : ''}`}
              onClick={() => c.zmenit({ tma: b.v })}
            >
              {b.p}
            </button>
          ))}
        </div>
        <div className="ov-podnadpis ov-tipbox">
          Nádech
          <Tip nadpis="Nádech">Barevný filtr přes obraz: krev je červený, mráz modrý, jed zelený, zlato teplý a noc tmavě modrý.</Tip>
        </div>
        <Segment mrizka hodnoty={NADECHY} vybrano={stav.nadech} onVyber={(k) => c.zmenit({ nadech: k })} />
      </Sekce>

      <Sekce klic="zvuky" tip="Zvukové efekty pro TV: vestavěné syntetické zvuky nebo vlastní nahrané soubory a zvuky z knihovny (do 4 MB)." nadpis="Zvuky" extra={<ZvukCilChip c={c} />}>
        <div className="zv-mrizka">
          {SYNTH.map((z) => (
            <button
              key={z.klic}
              type="button"
              className={`ov-tl ${stisknuto === `s-${z.klic}` ? 'stisk' : ''}`}
              onClick={() => poslat({ typ: 'zvuk', synth: z.klic }, `s-${z.klic}`)}
            >
              {z.popisek}
            </button>
          ))}
        </div>

        <div className="ov-podnadpis">Vlastní zvuky</div>
        {stul.zvuky.length === 0 ? (
          <p className="ov-prazdno">Žádné nahrané zvuky.</p>
        ) : (
          <ul className="zv-seznam">
            {stul.zvuky.map((z) => (
              <li key={z.id}>
                <button
                  type="button"
                  className={`ov-tl zv-hrat ${stisknuto === `z-${z.id}` ? 'stisk' : ''}`}
                  onClick={() => poslat({ typ: 'zvuk', zvukId: z.id }, `z-${z.id}`)}
                >
                  ▶ {z.nazev}
                </button>
                <button
                  type="button"
                  className="ov-tl maly nebezpecne"
                  aria-label={`Smazat zvuk ${z.nazev}`}
                  onClick={() => smazatZvuk(z.id, z.nazev)}
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
        )}
        <input ref={vstup} type="file" accept="audio/*" hidden onChange={(e) => nahratZvuk(e.target.files?.[0])} />
        <div className="ov-dva zv-pridat">
          <button type="button" className="ov-tl" disabled={nahrava} onClick={() => vstup.current?.click()}>
            {nahrava ? 'Nahrávám…' : 'Nahrát zvuk'}
          </button>
          <button type="button" className="ov-tl zlate" onClick={() => setKnihovna(true)}>
            Přidat z knihovny
          </button>
        </div>

        <Posuvnik
          popisek="Hlasitost efektů"
          hodnota={stav.hlasitostEfektu}
          min={0}
          max={100}
          format={(v) => `${Math.round(v)} %`}
          onZmena={(v) => c.zmenit({ hlasitostEfektu: v })}
        />
      </Sekce>

      <Reakce c={c} />

      <CasPocasi c={c} />

      {knihovna && (
        <KnihovnaVyber
          druh="zvuk"
          nadpis="Zvuky z knihovny"
          rychle={ZVUKY_RYCHLE}
          onZavrit={() => {
            prehravac.zastavit();
            setKnihovna(false);
          }}
          akce={(p) => (
            <>
              <button type="button" className={`ov-tl maly ${prehravac.hraje === p.id ? 'aktivni' : ''}`} aria-label={`${prehravac.hraje === p.id ? 'Zastavit' : 'Přehrát'} náhled: ${p.nazev}`} onClick={() => prehravac.prepni(p.id, p.url)}>
                {prehravac.hraje === p.id ? '■' : '▶'}
              </button>
              <button
                type="button"
                className={`ov-tl maly ${pridano.includes(p.id) ? 'aktivni' : 'zlate'}`}
                disabled={pridava === p.id || pridano.includes(p.id)}
                onClick={() => pridatZKnihovny(p.id)}
              >
                {pridano.includes(p.id) ? 'Přidáno' : pridava === p.id ? '…' : 'Přidat'}
              </button>
            </>
          )}
        />
      )}
    </>
  );
}
