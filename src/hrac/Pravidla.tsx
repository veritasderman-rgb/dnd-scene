import { useState } from 'react';
import { STAVY_ZETONU } from '../types';
import Sheet from './Sheet';

/** Vysvětlení stavů žetonů: vlastními slovy podle pravidel D&D 5.5 (2024) + praktické stavy u stolu. */
export const VYSVETLENI_STAVU: Record<string, { pravidlo: boolean; kratce: string; body: string[] }> = {
  zraneny: {
    pravidlo: false,
    kratce: 'Máš už pořádně pochroumané zdraví.',
    body: ['Praktická značka u stolu: tvoje postava je pod polovinou životů (dle pravidla „Bloodied“).', 'Sama o sobě nic nemění, jen ostatním ukazuje, že jsi na tom hůř. Někteří nepřátelé na to reagují.'],
  },
  vazneZraneny: {
    pravidlo: false,
    kratce: 'Jsi na pokraji sil.',
    body: ['Praktická značka: zbývá ti jen malý zlomek životů.', 'Zvaž léčení, ústup, nebo aspoň neriskuj zbytečně. Pokud klesneš na 0, přijdou záchranné hody proti smrti.'],
  },
  bezvedomi: {
    pravidlo: true,
    kratce: 'Padl jsi na zem a nic nevnímáš.',
    body: [
      'Neschopný jednat, nemůžeš se hýbat ani mluvit a nevíš, co se kolem děje. Upustíš, co držíš, a ležíš.',
      'Automaticky neuspěješ v záchranných hodech na Sílu a Obratnost.',
      'Útoky proti tobě mají výhodu; zásah zblízka (do 5 stop) je automaticky kritický.',
      'Na 0 životech házíš záchranné hody proti smrti, viz Pravidla.',
    ],
  },
  omraceny: {
    pravidlo: true,
    kratce: 'Hlava se ti točí a tělo neposlouchá.',
    body: ['Jsi neschopný: nemáš akce, bonusové akce ani reakce, nemůžeš mluvit a koncentrace se přeruší.', 'Záchranné hody na Sílu a Obratnost automaticky nezvládneš.', 'Útoky proti tobě mají výhodu.'],
  },
  zmameny: {
    pravidlo: true,
    kratce: 'Někdo ti zamotal hlavu a máš ho rád.',
    body: ['Nemůžeš zaútočit na toho, kdo tě zmámil, ani na něj zacílit škodlivou schopností či kouzlem.', 'Ten, kdo tě zmámil, má výhodu při společenských zkouškách proti tobě (přesvědčování, vyjednávání).'],
  },
  otraveny: {
    pravidlo: true,
    kratce: 'Je ti špatně, ruce se třesou.',
    body: ['Máš nevýhodu na hody na útok a na zkoušky vlastností.', 'Nevýhoda znamená hodit dvěma d20 a vzít horší výsledek.'],
  },
  vystraseny: {
    pravidlo: true,
    kratce: 'Něco tě děsí a nemůžeš se přinutit blíž.',
    body: ['Dokud vidíš zdroj strachu, máš nevýhodu na zkoušky vlastností a hody na útok.', 'Nemůžeš se dobrovolně přibližovat ke zdroji strachu.'],
  },
  paralyzovany: {
    pravidlo: true,
    kratce: 'Tělo je úplně ztuhlé.',
    body: ['Jsi neschopný a nemůžeš se hýbat ani mluvit; rychlost je 0.', 'Záchranné hody na Sílu a Obratnost automaticky nezvládneš.', 'Útoky proti tobě mají výhodu a zásah zblízka (do 5 stop) je automaticky kritický.'],
  },
  zkameneny: {
    pravidlo: true,
    kratce: 'Proměnil ses v kámen.',
    body: ['Jsi neschopný, nehýbeš se, nemluvíš a o okolí nevíš. Nestárneš a tvoje váha je desetinásobná.', 'Záchranné hody na Sílu a Obratnost automaticky nezvládneš, útoky proti tobě mají výhodu.', 'Máš odolnost proti veškerému poškození a jsi imunní vůči jedu a nemoci.'],
  },
  zadrzeny: {
    pravidlo: true,
    kratce: 'Něco tě drží nebo svazuje (sítě, pouta, liány).',
    body: ['Rychlost je 0 a nic ji nezvýší.', 'Útoky proti tobě mají výhodu, tvoje útoky mají nevýhodu.', 'Máš nevýhodu v záchranných hodech na Obratnost.'],
  },
  uchopeny: {
    pravidlo: true,
    kratce: 'Někdo tě drží v sevření.',
    body: ['Rychlost je 0.', 'Máš nevýhodu na útoky proti všem kromě toho, kdo tě drží.', 'Skončí, když je držitel neschopný, nebo když tě něco odtáhne z jeho dosahu. Sám se můžeš vyprostit akcí (Atletika nebo Akrobacie proti jeho obraně z uchopení).', 'Držitel tě může táhnout s sebou, pak se pohybuje pomaleji.'],
  },
  lezici: {
    pravidlo: true,
    kratce: 'Ležíš na zemi.',
    body: ['Můžeš se jen plazit, nebo vstát, což stojí polovinu rychlosti pohybu.', 'Máš nevýhodu na útoky.', 'Útok zblízka (do 5 stop) proti tobě má výhodu, útok z dálky nevýhodu.'],
  },
  oslepeny: {
    pravidlo: true,
    kratce: 'Nic nevidíš.',
    body: ['Neuspěješ ve zkouškách, které vyžadují zrak.', 'Útoky proti tobě mají výhodu, tvoje útoky mají nevýhodu.'],
  },
  ohluchly: {
    pravidlo: true,
    kratce: 'Nic neslyšíš.',
    body: ['Neuspěješ ve zkouškách, které vyžadují sluch. Nepřijmeš zvukové pokyny ani varování.'],
  },
  neviditelny: {
    pravidlo: true,
    kratce: 'Nikdo tě nevidí (bez zvláštního smyslu či magie).',
    body: ['Pro skrývání se počítáš jako těžce zakrytý, ale hluk a stopy tě prozradí.', 'Útoky proti tobě mají nevýhodu, tvoje útoky mají výhodu.', 'Na iniciativu máš výhodu.'],
  },
  neschopny: {
    pravidlo: true,
    kratce: 'Nemůžeš jednat.',
    body: ['Nemáš akce, bonusové akce ani reakce, nemůžeš mluvit a koncentrace se přeruší.', 'Pokud jsi byl překvapen, máš nevýhodu na iniciativu.'],
  },
  vycerpany: {
    pravidlo: true,
    kratce: 'Hromadí se únava; čím víc stupňů, tím hůř.',
    body: [
      'Vyčerpání má 6 stupňů. Každý stupeň ti dává −2 ke všem d20 hodům (zkoušky, útoky, záchranné hody) a snižuje rychlost o 5 stop.',
      'Na šestém stupni postava umírá.',
      'Dlouhý odpočinek odebere jeden stupeň (a ke zotavení musíš aspoň trochu jíst a pít).',
    ],
  },
  koncentrace: {
    pravidlo: false,
    kratce: 'Držíš kouzlo, které vyžaduje soustředění.',
    body: [
      'Naráz můžeš držet jen jedno takové kouzlo; sesláním dalšího první končí.',
      'Když dostaneš zásah, hodíš záchranný hod na Odolnost: obtížnost 10, nebo polovina zranění (vyšší číslo, nejvýš 30). Při neúspěchu kouzlo končí.',
      'Koncentrace skončí i tím, že jsi neschopný nebo v bezvědomí.',
    ],
  },
  pozehnany: {
    pravidlo: false,
    kratce: 'Na tobě leží požehnání.',
    body: ['Typicky kouzlo Požehnání (Bless): k hodům na útok a záchranným hodům přičteš navíc 1d4.', 'Platí, dokud nevyprší doba kouzla nebo ho sesilatel neztratí koncentraci.'],
  },
  proklety: {
    pravidlo: false,
    kratce: 'Dopadla na tebe kletba.',
    body: ['Konkrétní účinek určuje kletba, kterou na tebe někdo seslal (např. nevýhoda na něco nebo penalta k hodům).', 'Zeptej se Pána jeskyně, co přesně se ti děje a jak se kletby zbavit.'],
  },
  horici: {
    pravidlo: false,
    kratce: 'Hoříš a dál utrpíš zranění.',
    body: ['Na začátku svého tahu obvykle dostaneš zranění ohněm (výšku určí Pán jeskyně podle zdroje).', 'Oheň se většinou uhasí akcí (válení po zemi, voda, uhašení pláštěm).'],
  },
  oznaceny: {
    pravidlo: false,
    kratce: 'Jsi vybraný jako cíl.',
    body: ['Značka u stolu: nepřátelé tě mají „na mušce“ (třeba po kouzlu Hunter’s Mark nebo kvůli prioritě cíle).', 'Samotná značka nic nemění, jen ti říká, že na tebe míří pozornost.'],
  },
};

/** Obsah rychlé nápovědy „Na tahu“. */
export const NA_TAHU: { nazev: string; popis: string }[] = [
  { nazev: 'Akce', popis: 'Jedna za tah. Typicky útok, seslání kouzla, běh (Dash: dvojnásobný pohyb), vyhnutí se (Disengage), úhyb (Dodge), pomoc spojenci (Help), skrytí (Hide), hledání (Search), použití předmětu (Utilize).' },
  { nazev: 'Bonusová akce', popis: 'Jen když ji nějaká schopnost, kouzlo nebo vybavení výslovně dává (např. druhý úder, Léčivé slovo). Za tah max. jedna.' },
  { nazev: 'Pohyb', popis: 'Až do své rychlosti (většinou 30 stop = 6 polí). Můžeš ho rozdělit před akcí, mezi akcemi i po nich. Vstání z lehu stojí polovinu pohybu.' },
  { nazev: 'Reakce', popis: 'Jedna za kolo, obnoví se na začátku tvého tahu. Používá se mimo tvůj tah jako odpověď na spouštěč, třeba příležitostný útok, když ti nepřítel odchází z dosahu, nebo kouzlo Štít.' },
  { nazev: 'Drobná interakce', popis: 'Jednou za tah zadarmo: otevřít dveře, tasit zbraň, zvednout předmět.' },
];

export const SMRT: string[] = [
  'Padneš na 0 životů a jsi v bezvědomí. Na začátku každého svého tahu hodíš d20 bez jakýchkoli bonusů.',
  '10 a víc = úspěch. 9 a míň = neúspěch. Přirozená 1 se počítá jako dva neúspěchy.',
  'Přirozená 20: okamžitě se probereš s 1 životem.',
  '3 úspěchy = jsi stabilizovaný (bezvědomý, ale už neumíráš). 3 neúspěchy = postava umírá.',
  'Dostaneš-li zásah na 0 životech, je to jeden neúspěch navíc (kritický zásah dva). Jakékoli léčení tě vrátí na nohy a počítadlo se vynuluje.',
  'Pokud po tom, co klesneš na 0, ještě zbyde zranění aspoň ve výši tvých maximálních životů, zemřeš na místě.',
];

export const ZAKLADY: { nazev: string; popis: string }[] = [
  { nazev: 'Zkouška d20', popis: 'Hodíš d20, přičteš bonus (vlastnost, dovednost) a porovnáš s obtížností (DC) nebo s třídou zbroje (AC) cíle. Rovno nebo víc znamená úspěch.' },
  { nazev: 'Výhoda a nevýhoda', popis: 'Házíš dvěma d20: při výhodě bereš lepší, při nevýhodě horší. Pokud jedno i druhé platí zároveň, navzájem se ruší.' },
  { nazev: 'Přirozená 20 a 1', popis: 'Na útoku je přirozená 20 kritický zásah (zdvojnásobíš kostky zranění) a přirozená 1 vždy mine.' },
  { nazev: 'Záchranný hod', popis: 'Zkouška, jak se ubráníš nějakému efektu (past, kouzlo, jed). Hodíš d20 + bonus dané vlastnosti.' },
  { nazev: 'Iniciativa', popis: 'Na začátku boje hodíš d20 + bonus Obratnosti. Kdo má víc, jde dřív. Pořadí je pak stejné po celý boj.' },
  { nazev: 'Koncentrace', popis: 'Některá kouzla vyžadují soustředění. Máš jen jedno takové naráz a zásah ti ho může přerušit (záchranný hod na Odolnost).' },
];

export function StavInfo({ klic, onZavrit }: { klic: string; onZavrit: () => void }) {
  const def = STAVY_ZETONU.find((s) => s.klic === klic);
  const v = VYSVETLENI_STAVU[klic];
  if (!def || !v) return null;
  return (
    <Sheet nazev={def.nazev} podnazev={v.pravidlo ? 'Stav podle pravidel D&D 5.5 (2024)' : 'Praktická značka u stolu'} onZavrit={onZavrit}>
      <p className="hr-stav-kratce" style={{ ['--stav' as string]: def.barva }}>
        <i aria-hidden /> {v.kratce}
      </p>
      <ul className="hr-pravidlo-seznam">
        {v.body.map((b, i) => (
          <li key={i}>{b}</li>
        ))}
      </ul>
    </Sheet>
  );
}

export function PravidlaSheet({ onZavrit }: { onZavrit: () => void }) {
  const [hledat, setHledat] = useState('');
  const q = hledat.trim().toLowerCase();
  const stavy = STAVY_ZETONU.filter((s) => !q || s.nazev.toLowerCase().includes(q) || VYSVETLENI_STAVU[s.klic]?.kratce.toLowerCase().includes(q));
  return (
    <Sheet nazev="Pravidla" podnazev="Stručně a lidsky, pro nové dobrodruhy" onZavrit={onZavrit} velky>
      <section className="hr-pravidlo-sekce">
        <h4>Na tahu</h4>
        <p className="hr-drobne">Při svém tahu můžeš zhruba tohle (nemusíš využít vše).</p>
        <dl className="hr-pravidlo-dl">
          {NA_TAHU.map((n) => (
            <div key={n.nazev}>
              <dt>{n.nazev}</dt>
              <dd>{n.popis}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="hr-pravidlo-sekce">
        <h4>Záchranné hody proti smrti</h4>
        <ul className="hr-pravidlo-seznam">
          {SMRT.map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ul>
      </section>

      <section className="hr-pravidlo-sekce">
        <h4>Základy</h4>
        <dl className="hr-pravidlo-dl">
          {ZAKLADY.map((n) => (
            <div key={n.nazev}>
              <dt>{n.nazev}</dt>
              <dd>{n.popis}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="hr-pravidlo-sekce">
        <h4>Stavy</h4>
        <input className="hr-pole" type="search" placeholder="Hledat stav…" value={hledat} onChange={(e) => setHledat(e.target.value)} aria-label="Hledat stav" />
        <div className="hr-pravidlo-stavy">
          {stavy.map((s) => {
            const v = VYSVETLENI_STAVU[s.klic];
            return (
              <details key={s.klic} className="hr-pravidlo-stav" style={{ ['--stav' as string]: s.barva }}>
                <summary>
                  <i aria-hidden />
                  {s.nazev}
                  {!v?.pravidlo && <small>u stolu</small>}
                </summary>
                {v && (
                  <>
                    <p className="hr-stav-kratce2">{v.kratce}</p>
                    <ul className="hr-pravidlo-seznam">
                      {v.body.map((b, i) => (
                        <li key={i}>{b}</li>
                      ))}
                    </ul>
                  </>
                )}
              </details>
            );
          })}
        </div>
      </section>
    </Sheet>
  );
}
