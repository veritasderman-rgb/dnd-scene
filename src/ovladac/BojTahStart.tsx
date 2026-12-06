import { useMemo, useState } from 'react';
import './boj-tah.css';
import { novyTah } from '../boj/pravidla';
import { BARVY_KATEGORII } from '../mapa/tokeny';
import { seraditIniciativu } from '../odpocty';
import type { Iniciativa, PolozkaIniciativy, Token } from '../types';
import { haptika } from './Komponenty';
import type { Ctx } from './Komponenty';
import { hodKostkou } from './kostky';
import { tokenPolozky } from './BojTahPomocne';
import { api } from '../api';
import { HINT_SKRYTI } from '../boj/odhaleni';

let pocitadlo = 0;
const noveId = () => {
  pocitadlo += 1;
  return `i${Date.now().toString(36)}${pocitadlo}${Math.random().toString(36).slice(2, 5)}`;
};

const bonus = (n: number) => (n >= 0 ? `+${n}` : `−${Math.abs(n)}`);

/** Karta „Zahájit boj“ (iniciativa vypnutá): vybere bojovníky z mapy, hodí iniciativu nepřátelům a boj spustí. */
export default function BojTahStart({ c }: { c: Ctx }) {
  const { stul, stav } = c;
  const ini = stav.iniciativa;
  const mapa = stul.aktivniMapa;

  const kandidati = useMemo(() => (mapa?.tokeny ?? []).filter((t) => !t.mrtvy && (t.kategorie === 'hrac' || t.kategorie === 'nepritel')), [mapa]);
  const hraci = kandidati.filter((t) => t.kategorie === 'hrac');
  const nepratele = kandidati.filter((t) => t.kategorie === 'nepritel');

  const [vypnute, setVypnute] = useState<Set<string>>(new Set());
  const [hodnoty, setHodnoty] = useState<Record<string, string>>({});
  const [odhalit, setOdhalit] = useState(true);

  const bonusNepritele = (t: Token) => stul.nepratele.find((n) => n.id === t.nepritelId)?.staty?.iniciativa ?? 0;
  const zIni = (t: Token) => ini.polozky.find((p) => p.tokenId === t.id)?.hodnota;
  const hodnotaHrace = (t: Token): string => hodnoty[t.id] ?? (zIni(t) != null ? String(zIni(t)) : '');
  const prepnout = (id: string) => {
    haptika(8);
    setVypnute((v) => {
      const n = new Set(v);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  };

  const zadanyHraci = hraci.filter((t) => !vypnute.has(t.id) && hodnotaHrace(t).trim() !== '' && Number.isFinite(Number(hodnotaHrace(t).replace(',', '.'))));
  const cekajici = hraci.filter((t) => !vypnute.has(t.id) && !zadanyHraci.includes(t));
  const vybraniNepratele = nepratele.filter((t) => !vypnute.has(t.id));
  const celkem = zadanyHraci.length + vybraniNepratele.length;
  const skryti = vybraniNepratele.filter((t) => t.skryty);
  const odhalitTed = odhalit && skryti.length > 0;

  const zahajit = () => {
    if (!celkem) return;
    haptika(30);
    const polozky: PolozkaIniciativy[] = [
      ...zadanyHraci.map((t): PolozkaIniciativy => ({
        id: noveId(),
        nazev: t.nazev || 'Hráč',
        hodnota: Number(hodnotaHrace(t).replace(',', '.')),
        tokenId: t.id,
        nepritelId: null,
        hrac: true,
        skryta: false,
      })),
      ...vybraniNepratele.map((t): PolozkaIniciativy => ({
        id: noveId(),
        nazev: t.nazev || 'Nepřítel',
        hodnota: hodKostkou(20) + bonusNepritele(t),
        tokenId: t.id,
        nepritelId: t.nepritelId ?? null,
        hrac: false,
        skryta: odhalitTed ? false : t.skryty,
      })),
    ];
    if (odhalitTed && mapa) {
      // odhalit skryté nepřátele na mapě (žeton i iniciativa), ať je TV hned ukáže
      const ids = new Set(skryti.map((t) => t.id));
      const tokeny = mapa.tokeny.map((t) => (ids.has(t.id) ? { ...t, skryty: false } : t));
      c.upravit((s) => (s.aktivniMapa ? { ...s, aktivniMapa: { ...s.aktivniMapa, tokeny } } : s));
      api.zmenitMapu(mapa.id, { tokeny }).then(() => c.obnovit()).catch((e) => c.chyba('Nepodařilo se odhalit nepřátele', e));
    }
    const serazene = seraditIniciativu(polozky);
    const nova: Iniciativa = { ...ini, zapnuta: true, kolo: 1, naTahu: 0, ukazatNaTv: true, polozky: serazene };
    const prvni = serazene[0];
    c.zmenit({ iniciativa: nova, boj: { ...stav.boj, tah: novyTah(prvni.id, tokenPolozky(prvni, mapa)) } });
    c.denik(`Boj začal: ${serazene.map((p) => p.nazev).join(', ')}`, 'boj');
    c.info(`Boj začal, na tahu je ${prvni.nazev}`);
    if (cekajici.length) c.info(`Čeká se na iniciativu: ${cekajici.map((t) => t.nazev).join(', ')}`);
  };

  const pokracovat = () => {
    haptika(20);
    const prvni = seraditIniciativu(ini.polozky)[Math.min(ini.naTahu, ini.polozky.length - 1)];
    c.zmenit({ iniciativa: { ...ini, zapnuta: true }, boj: { ...stav.boj, tah: prvni ? novyTah(prvni.id, tokenPolozky(prvni, mapa)) : null } });
    c.denik(`Boj začal: ${ini.polozky.map((p) => p.nazev).join(', ')}`, 'boj');
  };

  return (
    <section className="bt-start" aria-label="Boj na telefonu">
      <h2>⚔ Boj na telefonu</h2>
      {!mapa ? (
        <p>TV teď neukazuje mapu. Spusť mapu se žetony v záložce Mapy, nebo přidej bojovníky ručně ve Správě iniciativy níže.</p>
      ) : kandidati.length === 0 ? (
        <p>Na mapě nejsou žádné žetony hráčů ani nepřátel.</p>
      ) : (
        <>
          <p>Hráči zadají své číslo (z fyzické kostky), nepřátelům se iniciativa hodí sama. Kdo číslo nemá, ho po startu zapíše na svém telefonu.</p>
          {hraci.length > 0 && (
            <>
              <div className="bt-start-podnadpis">Hráči</div>
              <ul className="bt-start-seznam">
                {hraci.map((t) => {
                  const on = !vypnute.has(t.id);
                  const ma = zadanyHraci.includes(t);
                  return (
                    <li key={t.id} className={`bt-start-radek ${on ? '' : 'vyp'}`} style={{ ['--kat' as string]: BARVY_KATEGORII.hrac }}>
                      <button type="button" className="bt-vyber" aria-pressed={on} aria-label={`Zahrnout: ${t.nazev}`} onClick={() => prepnout(t.id)}>
                        {on ? '✓' : ''}
                      </button>
                      <span className="bt-start-text">
                        <b>{t.nazev || 'Hráč'}</b>
                        <small>{on ? (ma ? 'iniciativa zadána' : 'čeká na číslo hráče') : 'mimo boj'}</small>
                      </span>
                      <input
                        className="bt-start-cislo"
                        type="number"
                        inputMode="numeric"
                        placeholder="Init."
                        aria-label={`Iniciativa: ${t.nazev}`}
                        disabled={!on}
                        value={hodnotaHrace(t)}
                        onChange={(e) => setHodnoty((h) => ({ ...h, [t.id]: e.target.value }))}
                      />
                    </li>
                  );
                })}
              </ul>
            </>
          )}
          {nepratele.length > 0 && (
            <>
              <div className="bt-start-podnadpis">Nepřátelé</div>
              <ul className="bt-start-seznam">
                {nepratele.map((t) => {
                  const on = !vypnute.has(t.id);
                  return (
                    <li key={t.id} className={`bt-start-radek ${on ? '' : 'vyp'}`} style={{ ['--kat' as string]: BARVY_KATEGORII.nepritel }}>
                      <button type="button" className="bt-vyber" aria-pressed={on} aria-label={`Zahrnout: ${t.nazev}`} onClick={() => prepnout(t.id)}>
                        {on ? '✓' : ''}
                      </button>
                      <span className="bt-start-text">
                        <b>
                          {t.nazev || 'Nepřítel'}
                          {t.skryty ? ' 🙈' : ''}
                        </b>
                        <small>iniciativa se hodí: d20 {bonus(bonusNepritele(t))}</small>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
          {skryti.length > 0 && (
            <label className="bt-odhalit-volba">
              <input type="checkbox" checked={odhalit} onChange={(e) => setOdhalit(e.target.checked)} />
              <span>
                Odhalit nepřátele na mapě ({skryti.length} {skryti.length === 1 ? 'skrytý' : skryti.length < 5 ? 'skrytí' : 'skrytých'})
                <small>{HINT_SKRYTI}</small>
              </span>
            </label>
          )}
          <button type="button" className="ov-tl zlate bt-start-tl" disabled={!celkem} onClick={zahajit}>
            Zahájit boj ({celkem})
          </button>
          {cekajici.length > 0 && celkem > 0 && <p>Bez čísla: {cekajici.map((t) => t.nazev).join(', ')}. Připíšou se, jakmile číslo zadají na telefonu.</p>}
        </>
      )}
      {ini.polozky.length > 0 && (
        <button type="button" className="ov-tl bt-start-tl" onClick={pokracovat}>
          ▶ Pokračovat v rozehraném boji ({ini.polozky.length})
        </button>
      )}
      <a className="bt-velka-mapa" href={`/boj/${c.id}`} title="Velká mapa boje – pro notebook a iPad">
        Otevřít Velkou mapu boje (notebook / iPad)
      </a>
    </section>
  );
}
