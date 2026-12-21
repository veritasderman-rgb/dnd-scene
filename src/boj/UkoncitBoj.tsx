import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { api } from '../api';
import type { Iniciativa, Odpocet } from '../types';
import { jeMrtvy, padliVBoji, souhrnBoje, ukoncitIniciativu, ukoncitNaMape, ukoncitOdpocty, VYCHOZI_VOLBY, type VolbyUkonceni } from './ukonceni';
import './ukoncit-boj.css';

/**
 * Dialog „Ukončit souboj“ – sdílený pro ovladač i mapový editor.
 * Uklidí iniciativu, poražené nepřátele z mapy, odpočty a bojové stavy a zapíše souhrn do deníku.
 */
export default function UkoncitBoj({
  id,
  iniciativa,
  odpocty,
  mapaId,
  onZavrit,
  onHotovo,
}: {
  id: string;
  iniciativa: Iniciativa;
  odpocty: Odpocet[];
  /** mapa, na které se boj odehrál (obvykle ta na TV); null = bez mapy */
  mapaId: number | null;
  onZavrit: () => void;
  /** po úspěchu: nová iniciativa a odpočty (pro okamžitou aktualizaci UI) + text souhrnu */
  onHotovo: (z: { iniciativa: Iniciativa; odpocty: Odpocet[]; souhrn: string }) => void;
}) {
  const [v, setV] = useState<VolbyUkonceni>(() => {
    try {
      const ulozene = localStorage.getItem('dnd-ukonceni-boje');
      return ulozene ? { ...VYCHOZI_VOLBY, ...JSON.parse(ulozene) } : VYCHOZI_VOLBY;
    } catch { // localStorage může být nedostupný (soukromý režim), použije se výchozí hodnota
      return VYCHOZI_VOLBY;
    }
  });
  const [mapa, setMapa] = useState<{ mrtvi: string[]; nepratel: number; stavy: number } | null>(null);
  const [pracuji, setPracuji] = useState(false);
  const [chyba, setChyba] = useState('');

  useEffect(() => {
    if (!mapaId) return;
    let zruseno = false;
    api.mapa(mapaId).then((m) => {
      if (zruseno) return;
      const neprat = m.tokeny.filter((t) => t.kategorie === 'nepritel');
      setMapa({
        mrtvi: neprat.filter(jeMrtvy).map((t) => t.nazev),
        nepratel: neprat.length,
        stavy: m.tokeny.filter((t) => (t.stavy ?? []).length).length,
      });
    }).catch((err) => { console.warn('Mapu pro ukončení boje se nepodařilo načíst', err); return setMapa(null); });
    return () => { zruseno = true; };
  }, [mapaId]);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onZavrit();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onZavrit]);

  const nastav = (k: keyof VolbyUkonceni, hodnota: boolean) => {
    const n = { ...v, [k]: hodnota };
    setV(n);
    try { localStorage.setItem('dnd-ukonceni-boje', JSON.stringify(n)); } catch { /* localStorage může být plný nebo zakázaný, volba se jen nezapamatuje */ }
  };

  const potvrdit = async () => {
    setPracuji(true);
    setChyba('');
    try {
      let zbyle: Set<string> | null = null;
      // souhrn počítá jen padlé z tohoto boje (podle iniciativy) – mrtvé žetony z dřívějších bojů na mapě nechává být
      let mrtvi = padliVBoji(iniciativa, []);
      if (mapaId) {
        const m = await api.mapa(mapaId);
        mrtvi = padliVBoji(iniciativa, m.tokeny);
        if (v.mrtveZMapy || v.vsechnyNeprateleZMapy || v.sundatBojoveStavy) {
          const r = ukoncitNaMape(m.tokeny, v);
          if (r.odebrano || r.stavySundany) await api.zmenitMapu(mapaId, { tokeny: r.tokeny });
          zbyle = new Set(r.tokeny.map((t) => t.id));
        }
      }
      const novaIni = ukoncitIniciativu(iniciativa, v);
      const noveOdpocty = ukoncitOdpocty(odpocty, v, zbyle);
      await api.zmenitStav(id, { iniciativa: novaIni, odpocty: noveOdpocty });
      const souhrn = souhrnBoje(iniciativa, mrtvi);
      await api.zapsatDenik(id, souhrn, 'boj').catch((err) => console.warn('Zápis souhrnu boje do deníku selhal', err));
      onHotovo({ iniciativa: novaIni, odpocty: noveOdpocty, souhrn });
    } catch (e) {
      setChyba(e instanceof Error ? e.message : 'Nepodařilo se ukončit souboj');
      setPracuji(false);
    }
  };

  const Volba = ({ k, nadpis, popis, vypnuto }: { k: keyof VolbyUkonceni; nadpis: string; popis?: string; vypnuto?: boolean }) => (
    <label className={`ub-volba ${vypnuto ? 'vypnuto' : ''}`}>
      <input type="checkbox" checked={v[k]} disabled={vypnuto} onChange={(e) => nastav(k, e.target.checked)} />
      <span>
        <b>{nadpis}</b>
        {popis && <small>{popis}</small>}
      </span>
    </label>
  );

  return createPortal(
    <div className="ub-zaves" onClick={onZavrit}>
      <div className="ub-panel" role="dialog" aria-modal="true" aria-labelledby="ub-nadpis" onClick={(e) => e.stopPropagation()}>
        <h2 id="ub-nadpis">Ukončit souboj</h2>
        <p className="ub-uvod">
          Kolo {iniciativa.kolo} · v iniciativě {iniciativa.polozky.length}
          {mapa && ` · nepřátelé na mapě: ${mapa.nepratel} (poražení: ${mapa.mrtvi.length})`}
        </p>
        <div className="ub-volby">
          <Volba k="vymazatIniciativu" nadpis="Vymazat iniciativu" popis="Jinak se pořadí jen vypne a schová z TV." />
          <Volba k="ponechatHrace" nadpis="Ponechat hráče v seznamu" popis="Pro další boj zůstanou jen hráči (s nulovou hodnotou)." vypnuto={!v.vymazatIniciativu} />
          <Volba k="mrtveZMapy" nadpis="Odstranit poražené nepřátele z mapy" popis={mapa ? (mapa.mrtvi.length ? mapa.mrtvi.join(', ') : 'Na mapě nikdo poražený není.') : mapaId ? 'Načítám mapu…' : 'Boj neprobíhá na mapě.'} vypnuto={!mapaId || v.vsechnyNeprateleZMapy} />
          <Volba k="vsechnyNeprateleZMapy" nadpis="Odstranit z mapy všechny nepřátele" popis="I živé – utekli, vzdali se, boj skončil jinak." vypnuto={!mapaId} />
          <Volba k="smazatOdpocty" nadpis="Smazat odpočet kol" popis={odpocty.length ? `Běžící odpočty kol: ${odpocty.length}` : 'Žádný odpočet kol neběží.'} />
          <Volba k="sundatBojoveStavy" nadpis="Sundat bojové stavy ze žetonů" popis="Omráčení, koncentrace, ležící, uchopený… Zranění, bezvědomí, otrava a vyčerpání zůstanou." vypnuto={!mapaId} />
        </div>
        <p className="ub-pozn">Do deníku se zapíše souhrn: kolik kol boj trval a kdo padl.</p>
        {chyba && <p className="ub-chyba">{chyba}</p>}
        <div className="ub-tlacitka">
          <button type="button" className="ub-tl" onClick={onZavrit} disabled={pracuji}>Zpět</button>
          <button type="button" className="ub-tl hlavni" onClick={potvrdit} disabled={pracuji}>{pracuji ? 'Ukončuji…' : 'Ukončit souboj'}</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
