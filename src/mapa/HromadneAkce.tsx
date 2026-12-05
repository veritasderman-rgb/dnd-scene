import { useEffect, useRef, useState } from 'react';
import type { Token } from '../types';
import { Ikona } from './Ikony';
import { barvaHp, inicialy } from './tokeny';

interface Props {
  tokeny: Token[];
  /** zmena < 0 = zásah, > 0 = léčení; polovina = id žetonů s polovičním zásahem */
  onZasah: (zmena: number, polovina: ReadonlySet<string>) => void;
  onStavy: () => void;
  onSkryt: () => void;
  onMrtvi: () => void;
  onDoIniciativy: () => void;
  /** kolik vybraných ještě není v iniciativě */
  mimoIniciativu: number;
  onPatro?: () => void;
  onSmazat: () => void;
  onZrusit: () => void;
}

function zetonu(n: number) {
  return n === 1 ? 'žeton' : n >= 2 && n <= 4 ? 'žetony' : 'žetonů';
}

/** Plovoucí lišta „N vybráno“ s hromadnými akcemi nad vybranými žetony. */
export default function HromadneAkce(p: Props) {
  const [sheet, setSheet] = useState<'zasah' | 'leceni' | null>(null);
  const vsechnySkryte = p.tokeny.every((t) => t.skryty);
  const vsechnyMrtve = p.tokeny.every((t) => t.mrtvy);
  return (
    <>
      <div className="me-hlista" role="toolbar" aria-label="Hromadné akce">
        <span className="me-hlista-pocet">
          <b>{p.tokeny.length}</b> vybráno
        </span>
        <span className="me-oddelovac" />
        <button type="button" className={`me-tl male zraneni ${sheet === 'zasah' ? 'aktivni' : ''}`} onClick={() => setSheet((s) => (s === 'zasah' ? null : 'zasah'))} title="Zásah všem vybraným">
          <Ikona jmeno="mec" velikost={14} /> Zásah
        </button>
        <button type="button" className={`me-tl male leceni ${sheet === 'leceni' ? 'aktivni' : ''}`} onClick={() => setSheet((s) => (s === 'leceni' ? null : 'leceni'))} title="Léčení všem vybraným">
          <Ikona jmeno="srdce" velikost={14} /> Léčení
        </button>
        <button type="button" className="me-tl male" onClick={p.onStavy} title="Přidat / odebrat stav (S)">
          <Ikona jmeno="stavy" velikost={14} /> Stav
        </button>
        <button type="button" className="me-tl male" onClick={p.onSkryt} title={vsechnySkryte ? 'Ukázat hráčům (H)' : 'Skrýt před hráči (H)'}>
          <Ikona jmeno={vsechnySkryte ? 'oko' : 'okoPreskrtnute'} velikost={14} /> {vsechnySkryte ? 'Ukázat' : 'Skrýt'}
        </button>
        <button type="button" className="me-tl male" onClick={p.onMrtvi} title={vsechnyMrtve ? 'Oživit (K)' : 'Označit jako mrtvé (K)'}>
          <Ikona jmeno="lebka" velikost={14} /> {vsechnyMrtve ? 'Živí' : 'Mrtví'}
        </button>
        <button type="button" className="me-tl male" onClick={p.onDoIniciativy} disabled={!p.mimoIniciativu} title="Hodit iniciativu a přidat do boje">
          <Ikona jmeno="kostka" velikost={14} /> Do iniciativy{p.mimoIniciativu && p.mimoIniciativu < p.tokeny.length ? ` (${p.mimoIniciativu})` : ''}
        </button>
        {p.onPatro && (
          <button type="button" className="me-tl male" onClick={p.onPatro} title="Přesunout na jiné patro">
            <Ikona jmeno="patra" velikost={14} /> Patro…
          </button>
        )}
        <button type="button" className="me-tl male nebezpecne" onClick={p.onSmazat} title="Smazat vybrané žetony">
          <Ikona jmeno="kos" velikost={14} />
        </button>
        <button type="button" className="me-ikona-tl" onClick={p.onZrusit} title="Zrušit výběr (Esc)">
          <Ikona jmeno="zavrit" velikost={15} />
        </button>
      </div>
      {sheet && (
        <ZasahSheet
          key={sheet}
          druh={sheet}
          tokeny={p.tokeny}
          onPotvrdit={(z, pol) => {
            p.onZasah(z, pol);
            setSheet(null);
          }}
          onZavrit={() => setSheet(null)}
        />
      )}
    </>
  );
}

function ZasahSheet({ druh, tokeny, onPotvrdit, onZavrit }: { druh: 'zasah' | 'leceni'; tokeny: Token[]; onPotvrdit: (zmena: number, polovina: ReadonlySet<string>) => void; onZavrit: () => void }) {
  const [cislo, setCislo] = useState('');
  const [polovina, setPolovina] = useState<Set<string>>(new Set());
  const zasah = druh === 'zasah';
  const hodnota = Math.min(9999, Number(cislo) || 0);
  const sHp = tokeny.filter((t) => t.hp != null || t.hpMax != null);
  const bezHp = tokeny.length - sHp.length;
  const cr = useRef({ cislo, hodnota, polovina, onPotvrdit, onZavrit, zasah });
  cr.current = { cislo, hodnota, polovina, onPotvrdit, onZavrit, zasah };

  const pridat = (c: string) => setCislo((v) => (v.length >= 4 ? v : v === '0' ? c : v + c));
  const potvrdit = () => {
    const k = cr.current;
    if (!k.hodnota) return;
    k.onPotvrdit(k.zasah ? -k.hodnota : k.hodnota, k.polovina);
  };

  useEffect(() => {
    const klavesy = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
      let vyrizeno = true;
      if (/^[0-9]$/.test(e.key)) pridat(e.key);
      else if (e.key === 'Backspace') setCislo((v) => v.slice(0, -1));
      else if (e.key === 'Delete') setCislo('');
      else if (e.key === 'Enter') potvrdit();
      else if (e.key === 'Escape') cr.current.onZavrit();
      else vyrizeno = false;
      if (vyrizeno) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    };
    window.addEventListener('keydown', klavesy, true);
    return () => window.removeEventListener('keydown', klavesy, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const nahled = (t: Token) => {
    const max = t.hpMax ?? null;
    const puvodni = t.hp ?? max ?? 0;
    const z = zasah ? -(polovina.has(t.id) ? Math.floor(hodnota / 2) : hodnota) : hodnota;
    let n = puvodni + z;
    if (max != null) n = Math.min(max, n);
    return Math.max(0, n);
  };

  return (
    <div className={`me-zasah ${zasah ? 'zasah' : 'leceni'}`} role="dialog" aria-label={zasah ? 'Hromadný zásah' : 'Hromadné léčení'}>
      <div className="me-zasah-hlava">
        <b>{zasah ? 'Zásah' : 'Léčení'}</b>
        <span>
          {tokeny.length} {zetonu(tokeny.length)}
          {bezHp ? ` · ${bezHp} bez HP se přeskočí` : ''}
        </span>
        <button type="button" className="me-ikona-tl" onClick={onZavrit} title="Zavřít (Esc)">
          <Ikona jmeno="zavrit" velikost={15} />
        </button>
      </div>
      <div className="me-zasah-telo">
        <div className="me-zasah-klavesnice">
          <div className={`me-zasah-cislo ${cislo ? '' : 'prazdne'}`}>
            {zasah ? '−' : '+'}
            {cislo || '0'}
          </div>
          <div className="me-zasah-klavesy">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((c) => (
              <button key={c} type="button" onClick={() => pridat(c)}>
                {c}
              </button>
            ))}
            <button type="button" className="slabe" onClick={() => setCislo('')} title="Vymazat (Delete)">
              C
            </button>
            <button type="button" onClick={() => pridat('0')}>
              0
            </button>
            <button type="button" className="slabe" onClick={() => setCislo((v) => v.slice(0, -1))} title="Smazat číslici (Backspace)">
              ⌫
            </button>
          </div>
        </div>
        <ul className="me-zasah-cile">
          {tokeny.map((t) => {
            const maHp = t.hp != null || t.hpMax != null;
            const n = maHp ? nahled(t) : null;
            const pomer = maHp && t.hpMax ? Math.max(0, Math.min(1, (n ?? 0) / t.hpMax)) : null;
            return (
              <li key={t.id} className={maHp ? '' : 'bez-hp'}>
                <span className="me-mini-zeton" style={{ borderColor: t.barva }}>
                  {t.obrazek ? <img src={t.obrazek} alt="" /> : inicialy(t.nazev)}
                </span>
                <span className="me-zasah-jmeno">
                  <b title={t.nazev}>{t.nazev || 'Žeton'}</b>
                  <small>
                    {maHp ? (
                      <>
                        {t.hp ?? t.hpMax}
                        {t.hpMax != null ? `/${t.hpMax}` : ''}
                        {hodnota ? (
                          <>
                            {' → '}
                            <b style={{ color: pomer != null ? barvaHp(pomer) : undefined }}>{n}</b>
                            {n === 0 && zasah ? (t.kategorie === 'hrac' ? ' · bezvědomí' : ' · padne') : ''}
                          </>
                        ) : null}
                      </>
                    ) : (
                      'bez HP'
                    )}
                  </small>
                </span>
                {zasah && maHp && (
                  <button
                    type="button"
                    className={`me-zasah-pul ${polovina.has(t.id) ? 'aktivni' : ''}`}
                    onClick={() =>
                      setPolovina((s) => {
                        const x = new Set(s);
                        if (x.has(t.id)) x.delete(t.id);
                        else x.add(t.id);
                        return x;
                      })
                    }
                    title="Poloviční zásah (odolnost, úspěšná záchrana)"
                  >
                    ½
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </div>
      <div className="me-zasah-paticka">
        {zasah && sHp.length > 1 && (
          <button type="button" className="me-tl male" onClick={() => setPolovina((s) => (s.size === sHp.length ? new Set() : new Set(sHp.map((t) => t.id))))}>
            {polovina.size === sHp.length ? 'Nikomu ½' : 'Všem ½'}
          </button>
        )}
        <button type="button" className={`me-tl ${zasah ? 'nebezpecne-plne' : 'zlate'}`} disabled={!hodnota || !sHp.length} onClick={potvrdit}>
          {zasah ? `Zasáhnout −${hodnota || 0}` : `Vyléčit +${hodnota || 0}`} <kbd>Enter</kbd>
        </button>
      </div>
    </div>
  );
}
