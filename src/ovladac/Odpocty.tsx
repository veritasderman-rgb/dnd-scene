import { useState } from 'react';
import { api } from '../api';
import { novyOdpocet } from '../odpocty';
import { STAVY_ZETONU } from '../types';
import type { Odpocet } from '../types';
import { haptika, Prepinac, Sekce, Stepper } from './Komponenty';
import type { Ctx } from './Komponenty';
import { kolaText, pridatStavNaZeton, zpracovatVyprsele } from './vyprsele';

const NAZVY_STAVU = new Map(STAVY_ZETONU.map((s) => [s.klic, s]));

export default function Odpocty({ c }: { c: Ctx }) {
  const { stul, stav } = c;
  const odpocty = stav.odpocty ?? [];
  const mapa = stul.aktivniMapa;
  const tokeny = mapa?.tokeny ?? [];
  const [otevrene, setOtevrene] = useState(false);
  const [nazev, setNazev] = useState('');
  const [kola, setKola] = useState(3);
  const [tokenId, setTokenId] = useState('');
  const [klicStavu, setKlicStavu] = useState('');
  const [verejny, setVerejny] = useState(true);

  const jmenoZetonu = (id: string | null) => (id ? tokeny.find((t) => t.id === id)?.nazev ?? 'žeton mimo mapu' : null);

  const pridat = async () => {
    const n = nazev.trim() || (klicStavu ? NAZVY_STAVU.get(klicStavu)?.nazev ?? '' : '');
    if (!n) return;
    const o = novyOdpocet(n, kola, { tokenId: tokenId || null, stav: tokenId && klicStavu ? klicStavu : null, verejny });
    c.zmenit({ odpocty: [...odpocty, o] });
    c.denik(`Odpočet kol: ${o.nazev} (${kolaText(o.zbyva)})`, 'kolo');
    if (o.tokenId && o.stav && mapa) {
      const novy = pridatStavNaZeton(tokeny, o.tokenId, o.stav);
      if (novy) {
        try {
          await api.zmenitMapu(mapa.id, { tokeny: novy });
          c.obnovit();
        } catch (e) {
          c.chyba('Nepodařilo se přidat stav na žeton', e);
        }
      }
    }
    setNazev('');
    setKola(3);
    setTokenId('');
    setKlicStavu('');
    setOtevrene(false);
  };

  const zmenitKola = (o: Odpocet, d: number) => {
    haptika(10);
    const zbyva = o.zbyva + d;
    if (zbyva <= 0) {
      c.zmenit({ odpocty: odpocty.filter((x) => x.id !== o.id) });
      void zpracovatVyprsele([{ ...o, zbyva: 0 }], { info: c.info, chyba: c.chyba, mapaId: stav.mapa });
      return;
    }
    c.zmenit({ odpocty: odpocty.map((x) => (x.id === o.id ? { ...x, zbyva: Math.min(100, zbyva) } : x)) });
  };

  const smazat = (o: Odpocet) => c.zmenit({ odpocty: odpocty.filter((x) => x.id !== o.id) });
  const prepnoutVerejny = (o: Odpocet) => c.zmenit({ odpocty: odpocty.map((x) => (x.id === o.id ? { ...x, verejny: !x.verejny } : x)) });

  return (
    <Sekce klic="odpocty" tip="Odpočet se zkracuje o 1 s každým novým kolem boje. Hodí se pro trvání kouzel, jedů a dalších efektů. Když vyprší, může z žetonu sám zmizet přiřazený stav." nadpis="Odpočet kol" extra={<span className="tx-stav">{odpocty.length ? `Aktivní: ${odpocty.length}` : 'Žádné'}</span>}>
      {odpocty.length === 0 ? (
        <p className="ov-prazdno">Žádný odpočet kol. Přidej třeba kouzlo na 10 kol nebo jed na 3 kola.</p>
      ) : (
        <ul className="od-seznam">
          {odpocty.map((o) => {
            const st = o.stav ? NAZVY_STAVU.get(o.stav) : null;
            const jmeno = jmenoZetonu(o.tokenId);
            return (
              <li key={o.id} className="od-radek">
                <button type="button" className={`ov-tl maly od-oko ${o.verejny ? '' : 'skryta'}`} aria-label={o.verejny ? `Skrýt před hráči: ${o.nazev}` : `Ukázat hráčům: ${o.nazev}`} aria-pressed={o.verejny} title={o.verejny ? 'Vidí hráči' : 'Skrytý před hráči'} onClick={() => prepnoutVerejny(o)}>
                  {o.verejny ? '👁' : '🙈'}
                </button>
                <span className="od-text">
                  <b>{o.nazev}</b>
                  <small>
                    {kolaText(o.zbyva)}
                    {jmeno ? ` · ${jmeno}` : ''}
                    {st ? ` · ${st.nazev}` : ''}
                  </small>
                </span>
                <button type="button" className="ov-tl maly" aria-label={`${o.nazev}: o kolo méně`} onClick={() => zmenitKola(o, -1)}>
                  −1
                </button>
                <button type="button" className="ov-tl maly" aria-label={`${o.nazev}: o kolo více`} disabled={o.zbyva >= 100} onClick={() => zmenitKola(o, 1)}>
                  +1
                </button>
                <button type="button" className="ov-tl maly nebezpecne" aria-label={`Smazat odpočet ${o.nazev}`} onClick={() => smazat(o)}>
                  ✕
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {!otevrene ? (
        <button type="button" className="ov-tl siroke" onClick={() => setOtevrene(true)}>
          + Přidat odpočet
        </button>
      ) : (
        <form
          className="od-formular"
          onSubmit={(e) => {
            e.preventDefault();
            void pridat();
          }}
        >
          <label className="ov-pole">
            <span>Název</span>
            <input type="text" value={nazev} maxLength={60} autoFocus placeholder="např. Hold Person" onChange={(e) => setNazev(e.target.value)} />
          </label>
          <Stepper hodnota={kola} min={1} max={100} popisek="Počet kol" onZmena={setKola} />
          <label className="ov-pole">
            <span>Žeton na aktivní mapě (volitelné)</span>
            <select
              className="od-select"
              value={tokenId}
              onChange={(e) => {
                setTokenId(e.target.value);
                if (!e.target.value) setKlicStavu('');
              }}
            >
              <option value="">— bez žetonu —</option>
              {tokeny.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nazev || 'Žeton'}
                </option>
              ))}
            </select>
            {!mapa && <small className="od-slabe">Na TV teď není mapa, žetony nejsou k dispozici.</small>}
          </label>
          {tokenId && (
            <label className="ov-pole">
              <span>Stav, který po vypršení zmizí</span>
              <select className="od-select" value={klicStavu} onChange={(e) => setKlicStavu(e.target.value)}>
                <option value="">— žádný stav —</option>
                {STAVY_ZETONU.map((s) => (
                  <option key={s.klic} value={s.klic}>
                    {s.nazev}
                  </option>
                ))}
              </select>
            </label>
          )}
          <Prepinac zapnuto={verejny} onZmena={setVerejny} popisek="Ukázat hráčům" tip="Zapnuto: odpočet uvidí hráči na TV. Vypnuto: vidíš ho jen ty na ovladači." />
          <div className="ov-dva">
            <button type="button" className="ov-tl" onClick={() => setOtevrene(false)}>
              Zrušit
            </button>
            <button type="submit" className="ov-tl zlate" disabled={!nazev.trim() && !klicStavu}>
              Přidat
            </button>
          </div>
        </form>
      )}
    </Sekce>
  );
}
