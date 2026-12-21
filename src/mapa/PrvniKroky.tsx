import { useCallback, useState } from 'react';
import { Ikona } from './Ikony';

/** Nápovědy pro první kroky: malá zavíratelná lišta nad plátnem. Zavření se pamatuje po mapách v localStorage. */

export type KlicNapovedy = 'kalibrace' | 'zetony' | 'mlha';

const klic = (mapaId: number, k: KlicNapovedy) => `dnd-scena:napoveda:${mapaId}:${k}`;

function zavrena(mapaId: number, k: KlicNapovedy): boolean {
  try {
    return localStorage.getItem(klic(mapaId, k)) === '1';
  } catch { // localStorage může být nedostupný (soukromý režim), použije se výchozí hodnota
    return false;
  }
}

export interface StavMapyProNapovedu {
  mapaId: number;
  kalibrovana: boolean;
  pocetZetonu: number;
  mlhaPouzita: boolean;
  svet: boolean;
}

interface Props extends StavMapyProNapovedu {
  sPatry?: boolean;
  onKalibrovat: () => void;
  onZetony: () => void;
  onMlha: () => void;
}

export default function PrvniKroky(p: Props) {
  const [, setVerze] = useState(0);
  const zavrit = useCallback(
    (k: KlicNapovedy) => {
      try {
        localStorage.setItem(klic(p.mapaId, k), '1');
      } catch {
        /* soukromý režim: nápověda se jen skryje do obnovení stránky */
        skryte.add(klic(p.mapaId, k));
      }
      setVerze((v) => v + 1);
    },
    [p.mapaId],
  );
  const jeZavrena = (k: KlicNapovedy) => zavrena(p.mapaId, k) || skryte.has(klic(p.mapaId, k));

  let k: KlicNapovedy | null = null;
  if (!p.svet && !p.kalibrovana && !jeZavrena('kalibrace')) k = 'kalibrace';
  else if (p.pocetZetonu === 0 && !jeZavrena('zetony')) k = 'zetony';
  else if (!p.mlhaPouzita && !jeZavrena('mlha')) k = 'mlha';
  if (!k) return null;

  const obsah: Record<KlicNapovedy, { text: React.ReactNode; tl: string; akce: () => void }> = {
    kalibrace: {
      text: (
        <>
          <b>Nejdřív zkalibruj mřížku:</b> táhni rámeček přesně přes jedno políčko na mapě (klávesa <kbd>G</kbd>). Pak sedí pravítko, dosahy kouzel i přichytávání žetonů.
        </>
      ),
      tl: 'Kalibrovat mřížku',
      akce: p.onKalibrovat,
    },
    zetony: {
      text: (
        <>
          <b>Další krok: postavy a nepřátelé.</b> Žeton z palety vlevo přetáhni na mapu, nebo na něj klikni. Nepřátele přidáš v bestiáři.
        </>
      ),
      tl: 'Ukázat paletu',
      akce: p.onZetony,
    },
    mlha: {
      text: (
        <>
          <b>Volitelně mlha války:</b> zapni ji v záložce Mlha a odkrývej, co postavy vidí (<kbd>R</kbd> obdélník, <kbd>B</kbd> štětec). Hráči na TV pak vidí jen odkrytou část.
        </>
      ),
      tl: 'Otevřít Mlhu',
      akce: p.onMlha,
    },
  };
  const o = obsah[k];
  const aktualni = k;
  return (
    <div className={`me-prvni-kroky ${p.sPatry ? 's-patry' : ''}`} role="status">
      <Ikona jmeno="napoveda" velikost={18} />
      <span className="me-prvni-kroky-text">{o.text}</span>
      <button type="button" className="me-tl male zlate" onClick={o.akce}>
        {o.tl}
      </button>
      <button type="button" className="me-ikona-tl" onClick={() => zavrit(aktualni)} title="Skrýt tuto nápovědu" aria-label="Skrýt nápovědu">
        <Ikona jmeno="zavrit" velikost={14} />
      </button>
    </div>
  );
}

const skryte = new Set<string>();
