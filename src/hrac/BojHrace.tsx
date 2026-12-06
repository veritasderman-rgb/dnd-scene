import type { Iniciativa, KategorieZetonu, Odpocet, PolozkaIniciativy, Token } from '../types';
import type { Ja } from './pomocne';
import { jeMojePolozka, kolText, stavIniciativy } from './pomocne';
import { efektivniStavy } from '../mapa/stavy';
import IniciativaHrace from './IniciativaHrace';

interface Props {
  ini: Iniciativa;
  odpocty: Odpocet[];
  tokeny: Token[];
  ja: Ja;
  mojeIds: ReadonlySet<string>;
  naTahuJa: boolean;
  /** „Zbývá 2 pole · 3 m“, když se pohyb hlídá */
  pohybText?: string | null;
  pohybPreslo?: boolean;
  /** moje žetony na mapě (pro stavy) */
  moje: Token[];
  bonusIniciativy?: number;
  onIniciativa: (hodnota: number) => Promise<void>;
  onStav: (klic: string) => void;
  onPravidla: () => void;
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
export default function BojHrace({ ini, odpocty, tokeny, ja, mojeIds, naTahuJa, pohybText, pohybPreslo, moje, bonusIniciativy, onIniciativa, onStav, onPravidla }: Props) {
  const { serazene, naTahu } = stavIniciativy(ini);
  const viditelna = ini.zapnuta && ini.ukazatNaTv && serazene.length > 0;
  const verejne = odpocty.filter((o) => o.verejny && o.zbyva > 0);
  const mojePolozka = serazene.find((p) => jeMojePolozka(p, ja, mojeIds)) ?? null;
  const mojeStavy = moje.flatMap((t) => (t.mrtvy ? [] : efektivniStavy(t))).filter((s, i, a) => a.findIndex((x) => x.def.klic === s.def.klic) === i);

  return (
    <div className="hr-obsah hr-boj">
      {ini.zapnuta && naTahuJa && (
        <div className="hr-boj-tah" role="status">
          <span className="hr-boj-tah-ozdoba">◆</span> Jsi na tahu! <span className="hr-boj-tah-ozdoba">◆</span>
          {pohybText && <div className={`hr-boj-pohyb ${pohybPreslo ? 'preslo' : ''}`}>{pohybText}</div>}
        </div>
      )}
      {ini.zapnuta && naTahuJa && (
        <p className="hr-tip">
          Na tahu máš akci, bonusovou akci (jen pokud ji něco dává), pohyb a drobnou interakci. Reakci si nech na cizí tah.{' '}
          <button type="button" className="hr-odkaz" onClick={onPravidla}>
            Víc v pravidlech
          </button>
        </p>
      )}

      {moje.some((t) => !t.mrtvy && t.hp === 0) && (
        <p className="hr-tip varovani">
          Jsi na 0 životech. Na začátku svého tahu házíš záchranný hod proti smrti: d20 bez bonusů, 10 a víc je úspěch.{' '}
          <button type="button" className="hr-odkaz" onClick={onPravidla}>
            Pravidla
          </button>
        </p>
      )}

      {ini.zapnuta && <IniciativaHrace moje={mojePolozka} bonus={bonusIniciativy} onZapsat={onIniciativa} />}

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

      {mojeStavy.length > 0 && (
        <section className="hr-karta hr-moje-stavy">
          <h3>Moje stavy</h3>
          <div className="hr-stavy">
            {mojeStavy.map((s) => (
              <button key={s.def.klic} type="button" className="hr-stav klik" style={{ ['--stav' as string]: s.def.barva }} onClick={() => onStav(s.def.klic)} aria-label={`${s.def.nazev}: vysvětlit pravidlo`}>
                <i aria-hidden />
                {s.def.nazev}
                <b aria-hidden>?</b>
              </button>
            ))}
          </div>
          <p className="hr-drobne">Ťuknutím na stav se ti vysvětlí, co dělá.</p>
        </section>
      )}

      {!ini.zapnuta && (
        <button type="button" className="hr-odkaz hr-boj-pravidla" onClick={onPravidla}>
          Jak funguje tah a záchranné hody proti smrti?
        </button>
      )}

      {verejne.length > 0 && (
        <section className="hr-karta hr-odpocty">
          <h3>Odpočet kol</h3>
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
