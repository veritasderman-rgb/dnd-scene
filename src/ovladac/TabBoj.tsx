import { useEffect, useState } from 'react';
import type { Iniciativa, PolozkaIniciativy } from '../types';
import { posunoutTah, seraditIniciativu } from '../odpocty';
import { novyTah } from '../boj/pravidla';
import { haptika, Prepinac, Sekce, Stepper } from './Komponenty';
import type { Ctx } from './Komponenty';
import { KostkyPanel } from './KostkyPanel';
import { LosovaniKarta } from './Losovani';
import { pridatSerazene, vytvoritPolozky } from './nepratele';
import { SadyNepratelKarta } from './SadyNepratel';
import BojHp from './BojHp';
import Odpocty from './Odpocty';
import { zpracovatVyprsele } from './vyprsele';
import UkoncitBoj from '../boj/UkoncitBoj';
import BojTah from './BojTah';
import BojTahStart from './BojTahStart';
import { tokenPolozky } from './BojTahPomocne';
import { Zbalitelna } from './Zbalitelna';

let pocitadlo = 0;
function noveId() {
  pocitadlo += 1;
  return `i${Date.now().toString(36)}${pocitadlo}${Math.random().toString(36).slice(2, 5)}`;
}

/** Seřadí podle hodnoty sestupně (stabilně) a zachová, kdo je na tahu. */
export function seradit(ini: Iniciativa): Iniciativa {
  const naTahu = ini.polozky[ini.naTahu]?.id;
  const polozky = ini.polozky
    .map((p, i) => ({ p, i }))
    .sort((a, b) => b.p.hodnota - a.p.hodnota || a.i - b.i)
    .map((x) => x.p);
  const idx = naTahu ? polozky.findIndex((p) => p.id === naTahu) : 0;
  return { ...ini, polozky, naTahu: Math.max(0, idx) };
}

function Radek({ p, na, onHodnota, onSkryta, onOdebrat }: { p: PolozkaIniciativy; na: boolean; onHodnota: (v: number) => void; onSkryta: () => void; onOdebrat: () => void }) {
  const [text, setText] = useState(String(p.hodnota));
  useEffect(() => setText(String(p.hodnota)), [p.hodnota]);
  const potvrdit = () => {
    const v = Number(text.replace(',', '.'));
    if (Number.isFinite(v) && v !== p.hodnota) onHodnota(v);
    else setText(String(p.hodnota));
  };
  return (
    <li className={`bj-radek ${na ? 'na-tahu' : ''} ${p.skryta ? 'skryta' : ''} ${p.hrac ? 'hrac' : 'nepritel'}`} aria-current={na ? 'true' : undefined}>
      <input
        className="bj-hodnota"
        type="number"
        inputMode="decimal"
        aria-label={`Iniciativa: ${p.nazev}`}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={potvrdit}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      />
      <span className="bj-jmeno">
        {na && <span className="bj-sipka">▶</span>}
        {p.nazev}
        <small>{p.hrac ? 'hráč' : 'nepřítel'}{p.skryta ? ' · skrytý' : ''}</small>
      </span>
      <button type="button" className={`ov-tl maly ${p.skryta ? 'aktivni' : ''}`} aria-label={p.skryta ? `Ukázat hráčům: ${p.nazev}` : `Skrýt před hráči: ${p.nazev}`} onClick={onSkryta}>
        {p.skryta ? '🙈' : '👁'}
      </button>
      <button type="button" className="ov-tl maly nebezpecne" aria-label={`Odebrat ${p.nazev}`} onClick={onOdebrat}>
        ✕
      </button>
    </li>
  );
}

export default function TabBoj({ c }: { c: Ctx }) {
  const { stul, stav } = c;
  const ini = stav.iniciativa;
  const [jmeno, setJmeno] = useState('');
  const [hodnota, setHodnota] = useState('');
  const [pocty, setPocty] = useState<Record<number, number>>({});
  const [nepratele, setNepratele] = useState(false);
  const [uprava, setUprava] = useState(false);
  const [ukoncovani, setUkoncovani] = useState(false);

  const zapis = (n: Iniciativa) => c.zmenit({ iniciativa: n });

  const prepnoutZapnuta = (v: boolean) => {
    zapis({ ...ini, zapnuta: v });
    if (v && !ini.zapnuta && ini.polozky.length) c.denik(`Boj začal: ${ini.polozky.map((p) => p.nazev).join(', ')}`, 'boj');
  };

  const posunout = (smer: 1 | -1) => {
    haptika(20);
    if (!ini.polozky.length) return;
    const v = posunoutTah({ iniciativa: ini, odpocty: stav.odpocty ?? [] }, smer);
    // nový tah (pohyb, cíl, akce) pro toho, kdo je teď na řadě; stejně ho čte i velká obrazovka a mobil hráče
    const dalsi = seraditIniciativu(v.iniciativa.polozky)[v.iniciativa.naTahu];
    c.zmenit({
      iniciativa: v.iniciativa,
      odpocty: v.odpocty,
      boj: { ...stav.boj, tah: dalsi ? novyTah(dalsi.id, tokenPolozky(dalsi, stul.aktivniMapa)) : null },
    });
    if (v.noveKolo) c.denik(`Kolo ${v.iniciativa.kolo}`, 'kolo');
    if (v.vyprsele.length) {
      for (const o of v.vyprsele) c.denik(`Vypršelo: ${o.nazev}`, 'kolo');
      void zpracovatVyprsele(v.vyprsele, { info: c.info, chyba: c.chyba, mapaId: stav.mapa });
    }
  };

  const pridatHrace = () => {
    const n = jmeno.trim();
    const v = Number(hodnota.replace(',', '.'));
    if (!n || !Number.isFinite(v) || hodnota.trim() === '') return;
    zapis(seradit({ ...ini, polozky: [...ini.polozky, { id: noveId(), nazev: n, hodnota: v, tokenId: null, nepritelId: null, hrac: true, skryta: false }] }));
    setJmeno('');
    setHodnota('');
  };

  const pridatNepratele = () => {
    const nove = vytvoritPolozky(stul.nepratele, pocty, ini.polozky.map((p) => p.nazev));
    if (!nove.length) return;
    zapis(pridatSerazene(ini, nove));
    setPocty({});
    c.info(`Přidáno do boje: ${nove.length}`);
  };

  const upravit = (id: string, fn: (p: PolozkaIniciativy) => PolozkaIniciativy | null) => {
    const polozky = ini.polozky.flatMap((p) => {
      if (p.id !== id) return [p];
      const n = fn(p);
      return n ? [n] : [];
    });
    const naTahuId = ini.polozky[ini.naTahu]?.id;
    let naTahu = polozky.findIndex((p) => p.id === naTahuId);
    if (naTahu < 0) naTahu = Math.min(ini.naTahu, Math.max(0, polozky.length - 1));
    zapis({ ...ini, polozky, naTahu });
  };

  const novyBoj = () => {
    if (ini.polozky.length && !window.confirm('Opravdu začít nový boj? Seznam iniciativy se vymaže.')) return;
    zapis({ ...ini, polozky: [], kolo: 1, naTahu: 0 });
  };

  const celkem = Object.values(pocty).reduce((a, b) => a + b, 0);

  const sprava = (
    <>
      <Sekce
        klic="iniciativa"
        tip="Pořadí bojovníků podle hodu na iniciativu. Po zapnutí boje se počítají kola a vždy je vidět, kdo je na tahu."
        nadpis="Iniciativa"
        extra={<span className={`tx-stav ${ini.zapnuta ? 'zap' : ''}`}>{ini.zapnuta ? `Kolo ${ini.kolo}` : 'Vypnuto'}</span>}
      >
        <div className="ov-sloupce-prepinacu">
          <Prepinac zapnuto={ini.zapnuta} onZmena={prepnoutZapnuta} popisek="Boj zapnut" tip="Spustí boj: začne se počítat kolo a první v pořadí je na tahu. Při vypnutí se pořadí jen schová, nic se nemaže." />
          <Prepinac zapnuto={ini.ukazatNaTv} onZmena={(v) => zapis({ ...ini, ukazatNaTv: v })} popisek="Ukázat na TV" tip="Pořadí iniciativy se zobrazí na televizi, aby hráči viděli, kdo je na tahu. Bojovníky označené jako skryté tam neuvidí." />
        </div>

        {ini.polozky.length === 0 ? (
          <p className="ov-prazdno">Nikdo v boji. Přidej hráče nebo nepřátele.</p>
        ) : (
          <button type="button" className={`ov-tl siroke ${uprava ? 'aktivni' : ''}`} onClick={() => setUprava(!uprava)} aria-expanded={uprava}>
            {uprava ? 'Skrýt úpravy iniciativy' : `Upravit pořadí a hodnoty (${ini.polozky.length})`}
          </button>
        )}
        {uprava && ini.polozky.length > 0 && (
          <ol className="bj-seznam">
            {ini.polozky.map((p, i) => (
              <Radek
                key={p.id}
                p={p}
                na={i === ini.naTahu}
                onHodnota={(v) => zapis(seradit({ ...ini, polozky: ini.polozky.map((x) => (x.id === p.id ? { ...x, hodnota: v } : x)) }))}
                onSkryta={() => upravit(p.id, (x) => ({ ...x, skryta: !x.skryta }))}
                onOdebrat={() => upravit(p.id, () => null)}
              />
            ))}
          </ol>
        )}

        <div className="ov-dva">
          <button type="button" className="ov-tl" onClick={() => zapis(seradit(ini))} disabled={ini.polozky.length < 2}>
            Seřadit
          </button>
          <button type="button" className="ov-tl nebezpecne" onClick={novyBoj}>
            Nový boj
          </button>
        </div>
        {(ini.zapnuta || ini.polozky.length > 0 || (stav.odpocty ?? []).length > 0) && (
          <button type="button" className="ov-tl siroke ov-ukoncit-boj" onClick={() => setUkoncovani(true)}>
            ⚑ Ukončit souboj
          </button>
        )}
      </Sekce>

      <Odpocty c={c} />

      <Sekce klic="pridat" tip="Hráče přidáš ručně s jeho iniciativou. U nepřátel z dobrodružství se iniciativa hodí sama podle jejich bonusu." nadpis="Přidat do boje">
        <div className="ov-podnadpis" style={{ marginTop: 0 }}>Hráč</div>
        <form
          className="bj-pridat"
          onSubmit={(e) => {
            e.preventDefault();
            pridatHrace();
          }}
        >
          <input type="text" placeholder="Jméno" value={jmeno} onChange={(e) => setJmeno(e.target.value)} maxLength={40} aria-label="Jméno hráče" />
          <input type="number" inputMode="decimal" placeholder="Init." value={hodnota} onChange={(e) => setHodnota(e.target.value)} aria-label="Hodnota iniciativy" />
          <button type="submit" className="ov-tl zlate" disabled={!jmeno.trim() || hodnota.trim() === ''}>
            Přidat
          </button>
        </form>

        <button type="button" className={`ov-tl siroke ${nepratele ? 'aktivni' : ''}`} onClick={() => setNepratele(!nepratele)}>
          Nepřátelé z dobrodružství ({stul.nepratele.length})
        </button>
        {nepratele &&
          (stul.nepratele.length === 0 ? (
            <p className="ov-prazdno">Žádní nepřátelé. Přidej je v <a href={`/bestiar/${c.id}`}>Bestiáři</a>.</p>
          ) : (
            <div className="bj-nepratele">
              <ul>
                {stul.nepratele.map((n) => (
                  <li key={n.id} className={pocty[n.id] ? 'vybrany' : ''}>
                    {n.obrazek && <img src={n.obrazek} alt="" />}
                    <span className="bj-np-jmeno">
                      {n.nazev}
                      <small>iniciativa {n.staty?.iniciativa != null ? (n.staty.iniciativa >= 0 ? `+${n.staty.iniciativa}` : n.staty.iniciativa) : '+0'}</small>
                    </span>
                    <Stepper hodnota={pocty[n.id] ?? 0} min={0} max={20} popisek={n.nazev} onZmena={(v) => setPocty((x) => ({ ...x, [n.id]: v }))} />
                  </li>
                ))}
              </ul>
              <button type="button" className="ov-tl zlate siroke" disabled={!celkem} onClick={pridatNepratele}>
                Hodit iniciativu a přidat ({celkem})
              </button>
            </div>
          ))}
      </Sekce>

      <SadyNepratelKarta c={c} />

      <LosovaniKarta c={c} />

      <Sekce klic="hraci-boj" nadpis="Hráči">
        <p className="ov-napoveda">Osobní odkazy hráčů, pozvánky e-mailem a zapnutí hráčských telefonů.</p>
        <button type="button" className="ov-tl siroke" style={{ marginTop: 0 }} onClick={c.otevritHrace}>
          👥 Správa hráčů a odkazů
        </button>
      </Sekce>

      <Sekce klic="kostky" tip="Hody kostkou. „Hodit veřejně“ ukáže výsledek na TV, „Hodit skrytě“ ho uvidíš jen ty." nadpis="Kostky">
        <KostkyPanel c={c} />
      </Sekce>
    </>
  );

  return (
    <>
      {ukoncovani && (
          <UkoncitBoj
            id={stul.id}
            iniciativa={ini}
            odpocty={stav.odpocty ?? []}
            mapaId={stav.mapa ?? null}
            onZavrit={() => setUkoncovani(false)}
            onHotovo={(z) => {
              setUkoncovani(false);
              c.zmenit({ iniciativa: z.iniciativa, odpocty: z.odpocty });
              c.info(z.souhrn);
            }}
          />
        )}

      {ini.zapnuta ? (
        <>
          <section className="bt-start bezi" aria-label="Stav boje">
            <h2>⚔ Boj běží – kolo {ini.kolo}</h2>
            <a className="bt-velka-mapa" href={`/boj/${c.id}`} title="Velká mapa boje – pro notebook a iPad">
            Otevřít Velkou mapu boje (notebook / iPad)
        </a>
          </section>
          <BojTah c={c} onTah={posunout} onUkoncit={() => setUkoncovani(true)} />
          <Zbalitelna klic="sprava-iniciativy" nadpis="Správa iniciativy" napoveda="Pořadí, přidávání bojovníků, sady nepřátel, odpočet kol, hráči a kostky">
            {sprava}
          </Zbalitelna>
        </>
      ) : (
        <>
          <BojTahStart c={c} />
          <BojHp c={c} onTah={posunout} />
          {sprava}
        </>
      )}
    </>
  );
}
