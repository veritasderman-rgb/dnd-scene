import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { api, ChybaApi } from '../api';
import type { Ucastnik } from '../types';
import { Prepinac, Sheet } from './Komponenty';
import type { Ctx } from './Komponenty';

export function pozvanek(n: number, pad: 'ak' | 'gen' = 'ak') {
  if (pad === 'gen') return n === 1 ? 'pozvánky' : 'pozvánek';
  return n === 1 ? 'pozvánku' : n >= 2 && n <= 4 ? 'pozvánky' : 'pozvánek';
}

type Vysledek = { stav: 'ceka' | 'odesila' | 'ok' | 'chyba'; chyba?: string };

/** Potvrzení a odeslání pozvánek: nejdřív seznam příjemců, potom průběh a výsledek u každého hráče. */
export function PozvankySheet({ c, hraci, onZavrit, onHotovo }: { c: Ctx; hraci: Ucastnik[]; onZavrit: () => void; onHotovo: () => void }) {
  const sEmailem = hraci.filter((h) => h.email);
  const nepozvani = sEmailem.filter((h) => !h.pozvano);
  const uPozvani = sEmailem.length - nepozvani.length;
  const [znovu, setZnovu] = useState(false);
  const [bezi, setBezi] = useState(false);
  const [hotovo, setHotovo] = useState(false);
  const [vysledky, setVysledky] = useState<Record<number, Vysledek>>({});
  const zruseno = useRef(false);
  useEffect(() => {
    zruseno.current = false;
    return () => {
      zruseno.current = true;
    };
  }, []);

  const prijemci = hotovo || bezi ? sEmailem.filter((h) => vysledky[h.id]) : znovu ? sEmailem : nepozvani;

  const odeslat = async (komu: Ucastnik[]) => {
    setBezi(true);
    setHotovo(false);
    setVysledky((v) => ({ ...v, ...Object.fromEntries(komu.map((h) => [h.id, { stav: 'ceka' } as Vysledek])) }));
    let ok = 0;
    for (const h of komu) {
      if (zruseno.current) return;
      setVysledky((v) => ({ ...v, [h.id]: { stav: 'odesila' } }));
      try {
        const r = await api.pozvatHrace(c.id, [h.id]);
        const v = r.vysledky.find((x) => x.id === h.id);
        if (v?.ok) {
          ok++;
          setVysledky((s) => ({ ...s, [h.id]: { stav: 'ok' } }));
        } else {
          setVysledky((s) => ({ ...s, [h.id]: { stav: 'chyba', chyba: v?.chyba || 'E-mail se nepodařilo odeslat' } }));
        }
      } catch (e) {
        const zprava = e instanceof ChybaApi || e instanceof Error ? e.message : 'Nepodařilo se spojit se serverem';
        setVysledky((s) => ({ ...s, [h.id]: { stav: 'chyba', chyba: zprava } }));
        if (e instanceof ChybaApi && e.status === 401) break;
      }
    }
    setBezi(false);
    setHotovo(true);
    if (ok) c.info(`Odesláno ${ok} ${pozvanek(ok, 'gen')}`);
    onHotovo();
  };

  const chybne = sEmailem.filter((h) => vysledky[h.id]?.stav === 'chyba');
  const nadpis = hotovo || bezi ? 'Rozesílání pozvánek' : prijemci.length ? `Odeslat ${prijemci.length} ${pozvanek(prijemci.length)}?` : 'Rozeslat pozvánky';

  return (
    <Sheet nadpis={nadpis} onZavrit={onZavrit} siroky>
      {!hotovo && !bezi && (
        <p className="hr-napoveda">
          Každý hráč dostane e-mail se svým osobním odkazem do hry. Odkaz nikomu nepřeposílej, patří jen tomu hráči. Kdo nemá e-mail, tady není.
        </p>
      )}
      {!hotovo && !bezi && uPozvani > 0 && (
        <Prepinac
          zapnuto={znovu}
          onZmena={setZnovu}
          popisek={`I těm, kterým už pozvánka odešla (${uPozvani})`}
          tip="Pozvánku dostanou znovu i hráči, kterým už jednou odešla. Hodí se, když se jim e-mail ztratil nebo ho omylem smazali."
        />
      )}
      {prijemci.length === 0 ? (
        <p className="ov-prazdno">
          {sEmailem.length === 0
            ? 'Žádný hráč nemá vyplněný e-mail. Doplň ho u hráče (tlačítko ✎).'
            : 'Všem hráčům s e-mailem pozvánka už odešla. Zapni přepínač výše, pokud ji chceš poslat znovu.'}
        </p>
      ) : (
        <ul className="hr-prijemci" aria-label="Příjemci pozvánek">
          {prijemci.map((h) => {
            const v = vysledky[h.id];
            return (
              <li key={h.id} className={v?.stav ?? ''}>
                <span className="hr-barva" style={{ background: h.barva }} aria-hidden="true" />
                <span className="hr-text">
                  <b>{h.postava || h.jmeno}</b>
                  <small>
                    {h.postava ? `${h.jmeno} · ` : ''}
                    {h.email}
                  </small>
                  {v?.stav === 'chyba' && <small className="hr-chyba">{v.chyba}</small>}
                </span>
                <span className={`hr-stav ${v?.stav ?? ''}`} aria-live="polite">
                  {!v && h.pozvano ? 'už pozván' : v?.stav === 'ceka' ? 'čeká' : v?.stav === 'odesila' ? 'odesílám…' : v?.stav === 'ok' ? '✓ odesláno' : v?.stav === 'chyba' ? '✕ chyba' : ''}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {hotovo ? (
        <div className="ov-dva">
          {chybne.length > 0 ? (
            <button type="button" className="ov-tl zlate" onClick={() => odeslat(chybne)}>
              Zkusit znovu ({chybne.length})
            </button>
          ) : (
            <span className="hr-souhrn">Hotovo, všechny pozvánky odešly.</span>
          )}
          <button type="button" className="ov-tl" onClick={onZavrit}>
            Zavřít
          </button>
        </div>
      ) : (
        <div className="ov-dva">
          <button type="button" className="ov-tl" disabled={bezi} onClick={onZavrit}>
            Zrušit
          </button>
          <button type="button" className="ov-tl zlate" disabled={bezi || !prijemci.length} onClick={() => odeslat(prijemci)}>
            {bezi ? 'Odesílám…' : `Odeslat ${prijemci.length}`}
          </button>
        </div>
      )}
    </Sheet>
  );
}

/** QR kód s osobním odkazem hráče: naskenuje ho v telefonu a hned je ve hře. */
export function QrSheet({ hrac, onZavrit }: { hrac: Ucastnik; onZavrit: () => void }) {
  const [qr, setQr] = useState('');
  useEffect(() => {
    let zruseno = false;
    QRCode.toDataURL(hrac.odkaz, { margin: 2, width: 420, errorCorrectionLevel: 'M' })
      .then((u) => !zruseno && setQr(u))
      .catch((err) => console.warn('QR kód se nepodařilo vytvořit', err));
    return () => {
      zruseno = true;
    };
  }, [hrac.odkaz]);
  return (
    <Sheet nadpis={`QR kód: ${hrac.postava || hrac.jmeno}`} onZavrit={onZavrit}>
      <div className="hr-qr">
        {qr ? <img src={qr} alt={`QR kód s osobním odkazem hráče ${hrac.jmeno}`} width={260} height={260} /> : <div className="ov-spinner" />}
        <p className="hr-napoveda">Hráč ho naskenuje fotoaparátem v telefonu a hned se otevře jeho pohled do hry. Neukazuj ho ostatním.</p>
        <button type="button" className="ov-tl siroke" onClick={onZavrit}>
          Zavřít
        </button>
      </div>
    </Sheet>
  );
}
