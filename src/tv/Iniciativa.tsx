import { useMemo } from 'react';
import type { Iniciativa, KategorieZetonu, Odpocet, PolozkaIniciativy, Token } from '../types';
import OdpoctyTv from './Odpocty';

type Druh = 'hrac' | 'nepritel' | 'npc';

interface Zaznam {
  p: PolozkaIniciativy | null; // null = skrytý, kdo je právě na tahu ("???")
  druh: Druh;
  tah: boolean;
  klic: string;
}

function druhPolozky(p: PolozkaIniciativy, tokeny: Token[]): Druh {
  if (p.hrac) return 'hrac';
  const t = p.tokenId ? tokeny.find((x) => x.id === p.tokenId) : undefined;
  const k: KategorieZetonu | undefined = t?.kategorie;
  if (k === 'hrac') return 'hrac';
  if (k === 'npc') return 'npc';
  if (k === 'nepritel' || p.nepritelId != null) return 'nepritel';
  return 'npc';
}

/** Jak se iniciativa na TV zobrazí: skrytá, svislý panel vpravo, nebo vodorovný pruh nahoře (nad 10 viditelných položek). */
export function rozlozeniIniciativy(ini: Iniciativa): 'skryta' | 'sloupec' | 'pruh' {
  if (!ini.zapnuta || !ini.ukazatNaTv || !ini.polozky.length) return 'skryta';
  const serazene = [...ini.polozky].map((p, i) => ({ p, i })).sort((a, b) => b.p.hodnota - a.p.hodnota || a.i - b.i).map((x) => x.p);
  const naTahu = Math.min(Math.max(0, ini.naTahu), Math.max(0, serazene.length - 1));
  const pocet = serazene.filter((p, i) => !p.skryta || i === naTahu).length;
  if (!pocet) return 'skryta';
  return pocet > 10 ? 'pruh' : 'sloupec';
}

/** Pořadí iniciativy na TV: svislý panel u pravého okraje (nad 10 položek vodorovný pruh nahoře). Veřejné odpočty se ukážou pod svislým panelem. */
export default function IniciativaTv({ ini, tokeny, odpocty = [] }: { ini: Iniciativa; tokeny: Token[]; odpocty?: Odpocet[] }) {
  const viditelna = ini.zapnuta && ini.ukazatNaTv;

  const { zaznamy, vodorovne } = useMemo(() => {
    const serazene = [...ini.polozky]
      .map((p, i) => ({ p, i }))
      .sort((a, b) => b.p.hodnota - a.p.hodnota || a.i - b.i)
      .map((x) => x.p);
    const naTahu = Math.min(Math.max(0, ini.naTahu), Math.max(0, serazene.length - 1));
    const z: Zaznam[] = [];
    serazene.forEach((p, i) => {
      const tah = i === naTahu;
      if (p.skryta) {
        if (tah) z.push({ p: null, druh: 'nepritel', tah: true, klic: 'skryta-' + p.id });
        return;
      }
      z.push({ p, druh: druhPolozky(p, tokeny), tah, klic: p.id });
    });
    return { zaznamy: z, vodorovne: z.length > 10 };
  }, [ini.polozky, ini.naTahu, tokeny]);

  return (
    <div className={`tv-ini ${vodorovne ? 'pruh' : 'sloupec'} ${viditelna && zaznamy.length ? 'zobrazen' : ''}`} aria-hidden>
      <div className="tv-ini-panel">
        <div className="tv-ini-kolo">
          <span className="tv-ini-kolo-ozdoba">◆</span>
          Kolo {ini.kolo}
          <span className="tv-ini-kolo-ozdoba">◆</span>
        </div>
        <ol className="tv-ini-seznam">
          {zaznamy.map((z) => (
            <li key={z.klic} className={`tv-ini-pol ${z.druh} ${z.tah ? 'tah' : ''} ${z.p ? '' : 'skryta'}`}>
              <span className="tv-ini-jmeno">{z.p ? z.p.nazev : '???'}</span>
              {z.p && <span className="tv-ini-hodnota">{z.p.hodnota}</span>}
            </li>
          ))}
        </ol>
      </div>
      {viditelna && !vodorovne && zaznamy.length > 0 && <OdpoctyTv odpocty={odpocty} umisteni="u-iniciativy" />}
    </div>
  );
}
