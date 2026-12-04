import { useState } from 'react';
import type { ReactNode } from 'react';
import './statblok.css';
import type { PolozkaStatbloku, Statblok as StatblokTyp } from '../types';
import { crText, modifikator, rozebratAkci, textModifikatoru } from '../bestiar';

type Sekce = 'rysy' | 'akce' | 'bonusoveAkce' | 'reakce' | 'legendarniAkce';

const SEKCE: [Sekce, string][] = [
  ['rysy', 'Rysy'],
  ['akce', 'Akce'],
  ['bonusoveAkce', 'Bonusové akce'],
  ['reakce', 'Reakce'],
  ['legendarniAkce', 'Legendární akce'],
];

const VLASTNOSTI: [keyof StatblokTyp['vlastnosti'], string, string][] = [
  ['sil', 'SIL', 'Síla'],
  ['obr', 'OBR', 'Obratnost'],
  ['odl', 'ODL', 'Odolnost'],
  ['int', 'INT', 'Inteligence'],
  ['mou', 'MOU', 'Moudrost'],
  ['cha', 'CHA', 'Charisma'],
];

export type DruhHodu = 'utok' | 'zraneni';

interface Props {
  staty: StatblokTyp;
  /** menší písmo (inspektor v mapovém editoru) */
  kompaktni?: boolean;
  /** sekce rysů a akcí jdou sbalit; výchozí rozbalené */
  sbalitelne?: boolean;
  /** tlačítka hodů u akcí s útokem / poškozením */
  onHod?: (akce: PolozkaStatbloku, druh: DruhHodu) => void;
  /** pole, která se oproti originálu změnila (zvýrazní se) */
  zmeneno?: ReadonlySet<string>;
  className?: string;
}

/** Statblok ve stylu D&D: tmavý pergamen, zlaté linky, název v Cinzelu, sbalitelné sekce. */
export default function Statblok({ staty: s, kompaktni, sbalitelne = true, onHod, zmeneno, className = '' }: Props) {
  const [sbalene, setSbalene] = useState<Record<string, boolean>>({});
  const z = (k: string) => (zmeneno?.has(k) ? ' sb-zmena' : '');
  const radky: [string, string][] = (
    [
      ['Záchranné hody', s.zachrany],
      ['Dovednosti', s.dovednosti],
      ['Odolnosti a imunity', s.odolnosti],
      ['Smysly', s.smysly],
      ['Jazyky', s.jazyky],
    ] as [string, string][]
  ).filter(([, v]) => v && v.trim());

  return (
    <article className={`sb ${kompaktni ? 'kompaktni' : ''} ${className}`}>
      <header className="sb-hlava">
        <h2 className="sb-nazev">{s.nazev || 'Bez jména'}</h2>
        <p className="sb-podtitul">{[s.velikost, s.typ?.toLowerCase(), s.presvedceni].filter(Boolean).join(' · ')}</p>
      </header>
      <div className="sb-linka" />
      <div className="sb-zakladni">
        <span className={`sb-hodnota${z('ac')}`}>
          <b>Obranné číslo</b> {s.ac}
          {s.acPopis ? <em> ({s.acPopis})</em> : null}
        </span>
        <span className="sb-hodnota">
          <b>Iniciativa</b> {textModifikatoru(s.iniciativa)} ({10 + s.iniciativa})
        </span>
        <span className={`sb-hodnota${z('hp')}`}>
          <b>Životy</b> {s.hp}
          {s.hpVzorec ? <em> ({s.hpVzorec})</em> : null}
        </span>
        {s.rychlost && (
          <span className="sb-hodnota">
            <b>Rychlost</b> {s.rychlost}
          </span>
        )}
      </div>
      <div className="sb-linka" />
      <div className="sb-vlastnosti">
        {VLASTNOSTI.map(([k, zkratka, nazev]) => {
          const v = s.vlastnosti?.[k] ?? 10;
          return (
            <div key={k} title={nazev}>
              <b>{zkratka}</b>
              <span>
                {v} <small>({textModifikatoru(modifikator(v))})</small>
              </span>
            </div>
          );
        })}
      </div>
      <div className="sb-linka" />
      <div className="sb-detaily">
        {radky.map(([n, v]) => (
          <p key={n}>
            <b>{n}</b> {v}
          </p>
        ))}
        <p className={z('cr').trim()}>
          <b>Nebezpečnost</b> {crText(s.cr)} <em>({(s.xp ?? 0).toLocaleString('cs-CZ')} XP)</em>
        </p>
      </div>
      {SEKCE.map(([k, nazev]) => {
        const polozky = (s[k] ?? []) as PolozkaStatbloku[];
        if (!polozky.length) return null;
        const zavreno = sbalitelne && sbalene[k];
        return (
          <section key={k} className={`sb-sekce ${zavreno ? 'sbalena' : ''}`}>
            {sbalitelne ? (
              <button type="button" className="sb-sekce-hlava" onClick={() => setSbalene((x) => ({ ...x, [k]: !x[k] }))} aria-expanded={!zavreno}>
                <span>{nazev}</span>
                <small>{polozky.length}</small>
                <i className="sb-sipka" />
              </button>
            ) : (
              <h3 className="sb-sekce-hlava">
                <span>{nazev}</span>
              </h3>
            )}
            {!zavreno &&
              polozky.map((a, i) => {
                const r = onHod ? rozebratAkci(a.popis) : null;
                return (
                  <div key={i} className={`sb-polozka${z(`${k}.${i}`)}`}>
                    {r && (r.utok != null || r.zraneni.length > 0) && (
                      <span className="sb-hody">
                        {r.utok != null && (
                          <button type="button" className="sb-hod" onClick={() => onHod!(a, 'utok')} title={`Hod na útok: 1d20 ${textModifikatoru(r.utok)}${r.zraneni.length ? ' + poškození' : ''}`}>
                            d20
                          </button>
                        )}
                        {r.zraneni.length > 0 && (
                          <button type="button" className="sb-hod zraneni" onClick={() => onHod!(a, 'zraneni')} title={`Hod na poškození: ${r.zraneni.map((x) => x.vzorec).join(' + ')}`}>
                            {r.zraneni[0].vzorec.replace(/ /g, '')}
                          </button>
                        )}
                      </span>
                    )}
                    <b className="sb-polozka-nazev">{a.nazev}.</b> <FormatovanyText text={a.popis} />
                  </div>
                );
              })}
          </section>
        );
      })}
    </article>
  );
}

/* ------------------------------------------------------------------ text akcí */

const RE_ZVYRAZNIT = /(\*\*[^*]+\*\*|(?:Melee or Ranged|Melee|Ranged) Attack Roll:|(?<=Attack Roll:\s?)[+\-−]\d+|[+\-−]\d+ to hit|\bDC \d+|\d+ \(\d+d\d+(?:\s*[+\-−]\s*\d+)?\)|(?:Failure|Success|Failure or Success|Hit|Trigger|Response):)/g;

function zvyraznit(radek: string, klic: string): ReactNode[] {
  const out: ReactNode[] = [];
  let posl = 0;
  let i = 0;
  for (const m of radek.matchAll(RE_ZVYRAZNIT)) {
    const t = m[0];
    if (m.index! > posl) out.push(radek.slice(posl, m.index));
    if (t.startsWith('**')) out.push(<strong key={`${klic}-${i++}`}>{t.slice(2, -2)}</strong>);
    else if (/Attack Roll:$/.test(t) || /:$/.test(t)) out.push(<em key={`${klic}-${i++}`}>{t}</em>);
    else if (/^\d+ \(/.test(t)) out.push(<span key={`${klic}-${i++}`} className="sb-kostky">{t}</span>);
    else out.push(<span key={`${klic}-${i++}`} className="sb-cislo">{t}</span>);
    posl = m.index! + t.length;
  }
  if (posl < radek.length) out.push(radek.slice(posl));
  return out;
}

export function FormatovanyText({ text }: { text: string }) {
  const radky = String(text || '').split(/\n+/).filter((r) => r.trim());
  if (radky.length <= 1) return <>{zvyraznit(radky[0] ?? '', 'r0')}</>;
  const [prvni, ...dalsi] = radky;
  const seznam = dalsi.every((r) => /^\s*[-*•]\s/.test(r));
  return (
    <>
      {zvyraznit(prvni, 'r0')}
      {seznam ? (
        <ul className="sb-seznam">
          {dalsi.map((r, i) => (
            <li key={i}>{zvyraznit(r.replace(/^\s*[-*•]\s/, ''), `r${i + 1}`)}</li>
          ))}
        </ul>
      ) : (
        dalsi.map((r, i) => (
          <span key={i} className="sb-odstavec">
            {zvyraznit(r.replace(/^\s*[-*•]\s/, '• '), `r${i + 1}`)}
          </span>
        ))
      )}
    </>
  );
}
