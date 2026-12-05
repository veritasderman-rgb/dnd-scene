import type { Iniciativa, KategorieZetonu, Odpocet, PolozkaIniciativy, Token } from '../types';
import type { Ja } from './pomocne';
import { jeMojePolozka, kolText, stavIniciativy } from './pomocne';

interface Props {
  ini: Iniciativa;
  odpocty: Odpocet[];
  tokeny: Token[];
  ja: Ja;
  mojeIds: ReadonlySet<string>;
  naTahuJa: boolean;
}

function druh(p: PolozkaIniciativy, tokeny: Token[]): 'hrac' | 'nepritel' | 'npc' {
  if (p.hrac) return 'hrac';
  const t = p.tokenId ? tokeny.find((x) => x.id === p.tokenId) : undefined;
  const k: KategorieZetonu | undefined = t?.kategorie;
  if (k === 'hrac') return 'hrac';
  if (k === 'npc') return 'npc';
  if (k === 'nepritel' || p.nepritelId != null) return 'nepritel';
  return 'npc';
}

/** Pořadí iniciativy jako na TV (skryté položky vynechané, skrytý aktér na tahu jako „???“) a veřejné odpočty. */
export default function BojHrace({ ini, odpocty, tokeny, ja, mojeIds, naTahuJa }: Props) {
  const { serazene, naTahu } = stavIniciativy(ini);
  const viditelna = ini.zapnuta && ini.ukazatNaTv && serazene.length > 0;
  const verejne = odpocty.filter((o) => o.verejny && o.zbyva > 0);

  return (
    <div className="hr-obsah hr-boj">
      {ini.zapnuta && naTahuJa && (
        <div className="hr-boj-tah" role="status">
          <span className="hr-boj-tah-ozdoba">◆</span> Jsi na tahu! <span className="hr-boj-tah-ozdoba">◆</span>
        </div>
      )}

      {!ini.zapnuta && (
        <div className="hr-prazdne">
          <div className="hr-prazdne-ikona" aria-hidden>
            ⚔
          </div>
          <p>Boj zatím nezačal.</p>
          <p className="hr-drobne">Až Pán jeskyně spustí iniciativu, uvidíš tu pořadí tahů.</p>
        </div>
      )}
      {ini.zapnuta && !viditelna && (
        <div className="hr-prazdne">
          <p>Pořadí iniciativy je teď skryté.</p>
        </div>
      )}

      {viditelna && (
        <section className="hr-karta hr-ini">
          <div className="hr-ini-kolo">
            <span>◆</span> Kolo {ini.kolo} <span>◆</span>
          </div>
          <ol className="hr-ini-seznam">
            {serazene.map((p, i) => {
              const tah = i === naTahu;
              if (p.skryta) {
                if (!tah) return null;
                return (
                  <li key={p.id} className="hr-ini-pol nepritel tah skryta">
                    <span className="hr-ini-jmeno">???</span>
                  </li>
                );
              }
              const moje = jeMojePolozka(p, ja, mojeIds);
              return (
                <li key={p.id} className={`hr-ini-pol ${druh(p, tokeny)} ${tah ? 'tah' : ''} ${moje ? 'moje' : ''}`}>
                  <span className="hr-ini-jmeno">
                    {p.nazev}
                    {moje && <span className="hr-ini-ty">ty</span>}
                  </span>
                  <span className="hr-ini-hodnota">{p.hodnota}</span>
                </li>
              );
            })}
          </ol>
        </section>
      )}

      {verejne.length > 0 && (
        <section className="hr-karta hr-odpocty">
          <h3>Odpočty</h3>
          <ul>
            {verejne.map((o) => (
              <li key={o.id} className={o.zbyva <= 1 ? 'posledni' : ''}>
                <span className="hr-odpocet-nazev">{o.nazev}</span>
                <span className="hr-odpocet-zbyva">{o.zbyva <= 1 ? 'poslední kolo' : `ještě ${kolText(o.zbyva)}`}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
