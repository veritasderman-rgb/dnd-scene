import type { Token, ZpravaHraci } from '../types';
import type { Ja } from './pomocne';
import PostavaHrace from './PostavaHrace';
import VizitkaEditor from './VizitkaEditor';
import RychlostEditor from './RychlostEditor';
import type { Vizitka } from './VizitkaEditor';
import Sheet from './Sheet';
import { casText } from './ZpravyHrace';

interface Props {
  klic: string;
  ja: Ja;
  vizitka: Vizitka;
  tokeny: Token[];
  maMapu: boolean;
  smiHp: boolean;
  zpravy: ZpravaHraci[];
  onHp: (tokenId: string, rezim: 'zasah' | 'leceni') => void;
  onStav: (klic: string) => void;
  onVizitka: (v: Vizitka) => void;
  /** rychlost chůze ve stopách (30 = 9 m), pokud je nastavená */
  rychlost?: number;
  onRychlost: (stopy: number | null) => void;
  onPravidla: () => void;
  onToast: (t: string) => void;
  onZavrit: () => void;
}

/** Moje postava v listu: žetony, HP a stavy, vizitka pro TV a historie soukromých zpráv od PJ. */
export default function PostavaSheet({ klic, ja, vizitka, tokeny, maMapu, smiHp, zpravy, onHp, onStav, onVizitka, rychlost, onRychlost, onPravidla, onToast, onZavrit }: Props) {
  const historie = [...zpravy].sort((a, b) => b.id - a.id);
  return (
    <Sheet nazev="Moje postava" onZavrit={onZavrit} velky>
      <div className="hr-sheet-sloupec">
        <PostavaHrace ja={ja} tokeny={tokeny} maMapu={maMapu} smiHp={smiHp} onHp={onHp} onStav={onStav} vlozene portret={vizitka.portret} />
        <RychlostEditor key={`rychlost-${rychlost ?? 0}`} klic={klic} rychlost={rychlost} onUlozeno={onRychlost} onToast={onToast} />
        <VizitkaEditor key={`${vizitka.portret}|${vizitka.citat}|${vizitka.popis}`} klic={klic} vizitka={vizitka} onUlozeno={onVizitka} onToast={onToast} />
        <section className="hr-karta hr-zpravy-historie">
          <h3>Zprávy od Pána jeskyně</h3>
          {historie.length === 0 && <p className="hr-drobne">Zatím žádné. Soukromé zprávy ti PJ pošle sem.</p>}
          <ul>
            {historie.map((z) => (
              <li key={z.id} className={z.precteno ? '' : 'nova'}>
                <time dateTime={z.vytvoreno}>{casText(z.vytvoreno)}</time>
                <p>{z.text}</p>
              </li>
            ))}
          </ul>
        </section>
        <button type="button" className="hr-tlacitko" onClick={onPravidla}>
          Otevřít pravidla
        </button>
      </div>
    </Sheet>
  );
}
