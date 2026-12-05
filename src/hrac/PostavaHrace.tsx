import type { Token } from '../types';
import { efektivniStavy } from '../mapa/stavy';
import { barvaHp } from '../mapa/tokeny';
import type { Ja } from './pomocne';

interface Props {
  ja: Ja;
  tokeny: Token[];
  /** je k dispozici mapa (aktivní nebo naposledy použitá)? */
  maMapu: boolean;
  /** smí hráč sám upravovat HP (nastavení PJ „vlastniHp“) */
  smiHp?: boolean;
  onHp?: (tokenId: string, rezim: 'zasah' | 'leceni') => void;
  /** ťuknutí na stav vysvětlí pravidlo */
  onStav?: (klic: string) => void;
  /** vložené do listu (bez vlastního posouvání) */
  vlozene?: boolean;
  /** portrét z vizitky */
  portret?: string | null;
}

/** Moje postava: žetony přiřazené hráči na mapě – HP, AC, stavy, světlo a vidění ve tmě. */
export default function PostavaHrace({ ja, tokeny, maMapu, smiHp, onHp, onStav, vlozene, portret }: Props) {
  return (
    <div className={`hr-obsah hr-postava ${vlozene ? 'vlozene' : ''}`}>
      <section className="hr-karta hr-postava-hlava">
        <div className="hr-postava-znak" style={{ background: ja.barva }} aria-hidden>
          {portret || ja.zeton ? <img src={portret || ja.zeton || ""} alt="" draggable={false} /> : (ja.postava || ja.jmeno).slice(0, 1).toUpperCase()}
        </div>
        <div>
          <h2 style={{ color: ja.barva }}>{ja.postava || ja.jmeno}</h2>
          {ja.postava && <p className="hr-drobne">Hraje {ja.jmeno}</p>}
        </div>
      </section>

      {!tokeny.length && (
        <div className="hr-prazdne">
          <p>Pán jeskyně ti zatím nepřiřadil žeton.</p>
          <p className="hr-drobne">{maMapu ? 'Jakmile ti ho na mapě přiřadí, uvidíš tu životy, AC a stavy.' : 'Zatím není otevřená žádná mapa.'}</p>
        </div>
      )}

      {tokeny.map((t) => {
        const stavy = t.mrtvy ? [] : efektivniStavy(t);
        const maHp = t.hp != null && t.hpMax != null && t.hpMax > 0;
        const pomer = maHp ? Math.max(0, Math.min(1, t.hp! / t.hpMax!)) : 0;
        return (
          <section key={t.id} className="hr-karta hr-zeton">
            <div className="hr-zeton-hlava">
              <div className="hr-zeton-obrazek" style={{ borderColor: t.barva }}>
                {t.obrazek ? <img src={t.obrazek} alt="" draggable={false} /> : <span>{t.nazev.slice(0, 2).toUpperCase()}</span>}
              </div>
              <div className="hr-zeton-jmeno">
                <h3>{t.nazev || 'Bez jména'}</h3>
                {t.mrtvy && <span className="hr-stitek cerveny">Mrtvý</span>}
                {t.skryty && <span className="hr-stitek">Skrytý před ostatními</span>}
              </div>
              {t.ac != null && (
                <div className="hr-ac" title="Třída zbroje">
                  <svg viewBox="0 0 40 46" aria-hidden>
                    <path d="M20 2 L37 8 V22 C37 33 29 40 20 44 C11 40 3 33 3 22 V8 Z" />
                  </svg>
                  <span className="hr-ac-cislo">{t.ac}</span>
                  <span className="hr-ac-popis">AC</span>
                </div>
              )}
            </div>

            {maHp ? (
              <div className="hr-hp">
                <div className="hr-hp-popis">
                  <span>Životy</span>
                  <strong>
                    {t.hp} <span>/ {t.hpMax}</span>
                  </strong>
                </div>
                <div className="hr-hp-lista" role="meter" aria-valuemin={0} aria-valuemax={t.hpMax!} aria-valuenow={t.hp!}>
                  <div style={{ width: `${pomer * 100}%`, background: barvaHp(pomer) }} />
                </div>
              </div>
            ) : (
              <p className="hr-drobne">Životy nejsou u žetonu nastavené.</p>
            )}

            {smiHp && onHp && !t.mrtvy && (
              <div className="hr-hp-akce">
                <button type="button" className="hr-tlacitko zasah" onClick={() => onHp(t.id, 'zasah')}>
                  Dostal jsem zásah
                </button>
                <button type="button" className="hr-tlacitko leceni" onClick={() => onHp(t.id, 'leceni')}>
                  Léčení
                </button>
              </div>
            )}

            <div className="hr-stavy">
              {stavy.length ? (
                stavy.map((s) => (
                  <button
                    key={s.def.klic}
                    type="button"
                    className={`hr-stav ${s.auto ? 'auto' : ''} ${onStav ? 'klik' : ''}`}
                    style={{ ['--stav' as string]: s.def.barva }}
                    onClick={() => onStav?.(s.def.klic)}
                    aria-label={`${s.def.nazev}: vysvětlit pravidlo`}
                  >
                    <i aria-hidden />
                    {s.def.nazev}
                    {onStav && <b aria-hidden>?</b>}
                  </button>
                ))
              ) : (
                <span className="hr-drobne">Žádné stavy</span>
              )}
            </div>

            <div className="hr-smysly">
              <div>
                <span className="hr-smysly-nazev">Světlo</span>
                <span>{t.svetlo ? `${t.svetlo.jasne} ft jasné, ${t.svetlo.sere} ft šeré` : 'nenese'}</span>
              </div>
              <div>
                <span className="hr-smysly-nazev">Vidění ve tmě</span>
                <span>{t.videniVeTme ? `${t.videniVeTme} ft` : 'ne'}</span>
              </div>
            </div>
          </section>
        );
      })}
    </div>
  );
}
