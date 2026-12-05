import { useEffect, useState } from 'react';
import { api } from '../api';
import type { KampanCtx } from '../pages/Kampan';
import type { Stul } from '../types';
import { polozitNaMapu } from '../mapa/zetonyHracu';

/**
 * Okno „Položit družinu na mapu“: vybere se mapa aktivního dobrodružství (výchozí je ta, která je právě na televizi),
 * žetony všech členů družiny se na ni položí (kdo tam žeton už má, tomu se jen obnoví obrázek) a mapu lze rovnou ukázat na televizi.
 * `po === 'presun'` = nabídka hned po přesunu družiny do nového dobrodružství.
 */
export default function PolozitDruzinu({ c, po, onZavrit }: { c: KampanCtx; po: 'presun' | null; onZavrit: () => void }) {
  const { kampan, druzina } = c.detail;
  const stulId = kampan.aktivniStul;
  const nazevStolu = c.detail.dobrodruzstvi.find((d) => d.id === stulId)?.nazev ?? '';
  const [stul, setStul] = useState<Stul | null>(null);
  const [mapa, setMapa] = useState<number | null>(null);
  const [naTv, setNaTv] = useState(true);
  const [pracuje, setPracuje] = useState(false);
  const [chybaNacteni, setChybaNacteni] = useState(false);

  useEffect(() => {
    if (!stulId) return;
    let zrusit = false;
    api
      .stul(stulId)
      .then((s) => {
        if (zrusit) return;
        setStul(s);
        const naTelevizi = s.stav.rezim === 'mapa' && s.stav.mapa != null && s.mapy.some((m) => m.id === s.stav.mapa) ? s.stav.mapa : null;
        setMapa(naTelevizi ?? s.mapy[0]?.id ?? null);
      })
      .catch((e) => {
        if (zrusit) return;
        setChybaNacteni(true);
        c.chyba(e, 'Nepodařilo se načíst mapy dobrodružství');
      });
    return () => {
      zrusit = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stulId]);

  const polozit = async () => {
    if (!stulId || mapa == null || !druzina.length) return;
    setPracuje(true);
    try {
      const v = await polozitNaMapu(mapa, druzina);
      if (naTv) await api.zmenitStav(stulId, { rezim: 'mapa', mapa });
      const nazevMapy = stul?.mapy.find((m) => m.id === mapa)?.nazev ?? 'mapa';
      const casti = [v.pridano ? `přidáno žetonů: ${v.pridano}` : '', v.aktualizovano ? `aktualizováno: ${v.aktualizovano}` : ''].filter(Boolean);
      c.info(`${nazevMapy}: ${casti.join(', ') || 'beze změny'}${naTv ? ' · mapa je na TV' : ''}`);
      onZavrit();
    } catch (e) {
      c.chyba(e, 'Družinu se nepodařilo položit na mapu');
    }
    setPracuje(false);
  };

  const bezObrazku = druzina.filter((h) => !h.zeton && !h.portret).length;

  return (
    <div className="dm-zavesa" role="presentation" onClick={() => !pracuje && onZavrit()}>
      <div className="dm-dialog km-list" role="dialog" aria-modal="true" aria-labelledby="km-polozit-nadpis" onClick={(e) => e.stopPropagation()}>
        <h3 id="km-polozit-nadpis">{po === 'presun' ? `Družina dorazila do: ${nazevStolu}` : 'Položit družinu na mapu'}</h3>
        <p className="dm-tlumene">
          {po === 'presun' ? 'Položit žetony družiny na mapu?' : `Žetony družiny se položí na mapu dobrodružství ${nazevStolu}.`}
        </p>
        {!druzina.length && <p className="dm-tlumene">Družina zatím nemá hráče.</p>}
        {!stul && !chybaNacteni && <p className="dm-tlumene">Načítám mapy…</p>}
        {stul && stul.mapy.length === 0 && <p className="dm-tlumene">Toto dobrodružství zatím nemá žádnou mapu. Mapu vytvoříš v Mapách dobrodružství.</p>}
        {stul && stul.mapy.length > 0 && (
          <>
            <label className="dm-pole">
              <span>Mapa</span>
              <select className="dm-volba-vstup" value={mapa ?? ''} onChange={(e) => setMapa(Number(e.target.value))} disabled={pracuje}>
                {stul.mapy.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.nazev}
                    {stul.stav.rezim === 'mapa' && stul.stav.mapa === m.id ? ' (je na TV)' : ''}
                  </option>
                ))}
              </select>
            </label>
            <label className="km-volba-radek">
              <input type="checkbox" checked={naTv} onChange={(e) => setNaTv(e.target.checked)} disabled={pracuje} />
              <span>Ukázat mapu na TV</span>
            </label>
            {bezObrazku > 0 && <p className="dm-tlumene">{bezObrazku} z družiny nemá žeton ani portrét, na mapě bude barevný kruh s iniciálami.</p>}
          </>
        )}
        <div className="dm-dialog-tl">
          <button type="button" className="dm-tl" disabled={pracuje} onClick={onZavrit} autoFocus>
            {po === 'presun' ? 'Teď ne' : 'Zrušit'}
          </button>
          <button type="button" className="dm-tl zlate" disabled={pracuje || mapa == null || !druzina.length} onClick={polozit}>
            {pracuje ? 'Pokládám…' : 'Položit žetony'}
          </button>
        </div>
      </div>
    </div>
  );
}
