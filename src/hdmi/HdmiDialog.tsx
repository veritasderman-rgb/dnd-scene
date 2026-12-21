import { useCallback, useState } from 'react';
import './hdmi.css';
import { odkazTvHdmi, otevritTvHdmi } from './okno';
import type { VysledekHdmi } from './okno';

/**
 * Tlačítko „TV na kabelu (druhý monitor)“: otevře televizi v samostatném okně na druhé obrazovce a ukáže, co dál.
 * Vrací funkci pro otevření a dialog s pokyny (vlož ho kamkoli do stránky).
 */
export function useTvHdmi(id: string) {
  const [vysledek, setVysledek] = useState<VysledekHdmi | null>(null);

  const otevrit = useCallback(() => {
    otevritTvHdmi(id)
      .then(setVysledek)
      .catch((err) => { console.warn('Otevření televize na druhé obrazovce selhalo', err); return setVysledek({ stav: 'zablokovano', umiObrazovky: false }); });
  }, [id]);

  const dialog = vysledek ? <HdmiDialog id={id} vysledek={vysledek} onZavrit={() => setVysledek(null)} onZnovu={otevrit} /> : null;
  return { otevrit, dialog };
}

function HdmiDialog({ id, vysledek: v, onZavrit, onZnovu }: { id: string; vysledek: VysledekHdmi; onZavrit: () => void; onZnovu: () => void }) {
  const nadpis =
    v.stav === 'druha'
      ? 'Televize je na druhé obrazovce'
      : v.stav === 'zamereno'
        ? 'Televize už je otevřená'
        : v.stav === 'zablokovano'
          ? 'Prohlížeč okno zablokoval'
          : 'Okno s televizí je otevřené';
  return (
    <div className="hdmi-zaves" onClick={onZavrit}>
      <div className="hdmi-dialog" role="dialog" aria-label={nadpis} onClick={(e) => e.stopPropagation()}>
        <h3>📺 {nadpis}</h3>
        {v.stav === 'druha' && (
          <p>
            Obraz pro hráče se otevřel{v.obrazovka ? <> na obrazovce <b>{v.obrazovka}</b></> : ' na televizi'}. Přejeď tam myší a{' '}
            <b>jednou klikni</b> – zapne se celá obrazovka i zvuk.
          </p>
        )}
        {v.stav === 'zamereno' && <p>Přepnul jsem na okno s televizí. Když ho nevidíš, je nejspíš na televizi za jiným oknem.</p>}
        {v.stav === 'okno' && (
          <>
            {v.jednaObrazovka ? (
              <p className="hdmi-pozor">
                Počítač teď vidí jen jednu obrazovku. Připoj televizi kabelem HDMI a nastav <b>rozšíření plochy</b>: ve Windows{' '}
                <kbd>Win</kbd> + <kbd>P</kbd> → <b>Rozšířit</b>, na Macu <b>Nastavení → Monitory → Uspořádat</b> (bez zrcadlení).
              </p>
            ) : null}
            <ol>
              <li>Přetáhni nové okno na televizi (za horní lištu okna).</li>
              <li>
                Na televizi do okna <b>jednou klikni</b> – zapne se celá obrazovka i zvuk. Případně stiskni <kbd>F11</kbd> nebo <kbd>F</kbd>.
              </li>
            </ol>
            {!v.umiObrazovky && <p className="hdmi-slabe">Tento prohlížeč neumí okno na televizi přesunout sám – s Chromem na počítači to jde automaticky.</p>}
          </>
        )}
        {v.stav === 'zablokovano' && (
          <>
            <p>Povol pro tuto stránku vyskakovací okna (ikona v adresním řádku) a zkus to znovu, nebo televizi otevři odkazem:</p>
            <a className="hdmi-odkaz" href={odkazTvHdmi(id)} target="dnd-tv">
              {odkazTvHdmi(id)}
            </a>
          </>
        )}
        <div className="hdmi-tip">
          <b>Zvuk do televize:</b> ve Windows klikni na ikonu reproduktoru vpravo dole a vyber televizi (HDMI); na Macu{' '}
          <b>Ovládací centrum → Zvuk</b> → televize.
        </div>
        <div className="hdmi-tlacitka">
          {v.stav === 'zablokovano' && (
            <button type="button" className="hdmi-tl zlate" onClick={onZnovu}>
              Zkusit znovu
            </button>
          )}
          <button type="button" className="hdmi-tl" onClick={onZavrit}>
            Rozumím
          </button>
        </div>
      </div>
    </div>
  );
}
