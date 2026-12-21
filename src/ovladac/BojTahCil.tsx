import { useMemo, useState } from 'react';
import type { Bojovnik } from './BojHp';
import { maHp } from './BojHp';
import { NAZVY_KRYTU, viditelnostCile, vzdalenostZetonu } from '../boj/pravidla';
import { BARVY_KATEGORII } from '../mapa/tokeny';
import type { Kryt } from '../boj/pravidla';
import type { Mapa, PravidlaBoje, Token } from '../types';
import { haptika } from './Komponenty';
import { metryText } from '../boj/vzdalenost';
import { poliText } from './BojTahPomocne';

export interface RadekCile {
  b: Bojovnik;
  token: Token;
  pole: number;
  viditelny: boolean;
  kryt: Kryt;
}

/** Cíle seřazené podle vzdálenosti od žetonu na tahu, s viditelností přes zdi a dveře. */
export function spocitatCile(seznam: Bojovnik[], aktivni: Token, mapa: Mapa, diag: PravidlaBoje['diagonaly']): RadekCile[] {
  const out: RadekCile[] = [];
  for (const b of seznam) {
    const t = b.token;
    if (!t) continue;
    if (t.kategorie === 'objekt' && !maHp(b)) continue;
    const pole = t.id === aktivni.id ? 0 : vzdalenostZetonu(aktivni, t, mapa.mrizka, diag);
    let v: { viditelny: boolean; kryt: Kryt } = { viditelny: true, kryt: 'zadny' };
    if (t.id !== aktivni.id) {
      try {
        v = viditelnostCile(aktivni, t, mapa.steny ?? [], mapa.mrizka, mapa.podklad.sirka, mapa.podklad.vyska);
      } catch (err) {
        console.warn('Výpočet viditelnosti cíle selhal', err);
        /* bez zdí */
      }
    }
    out.push({ b, token: t, pole, viditelny: v.viditelny, kryt: v.kryt });
  }
  return out.sort((a, z) => Number(a.b.mrtvy) - Number(z.b.mrtvy) || a.pole - z.pole);
}

const IKONA: Record<Kryt, string> = { zadny: '👁', polovicni: '🛡', triCtvrtiny: '🛡', uplny: '🚫' };

export function IkonaViditelnosti({ kryt }: { kryt: Kryt }) {
  return (
    <span className="bt-vid" role="img" aria-label={NAZVY_KRYTU[kryt]} title={NAZVY_KRYTU[kryt]}>
      {IKONA[kryt]}
    </span>
  );
}

/** Seznam cílů s viditelností (👁 vidí, 🛡 kryt, 🚫 mimo výhled) a vzdáleností od žetonu na tahu. */
export default function BojTahCil({
  radky,
  aktivniId,
  vybrany,
  stopy,
  onVyber,
}: {
  radky: RadekCile[];
  aktivniId: string;
  vybrany: string | null;
  stopy: number;
  onVyber: (tokenId: string | null) => void;
}) {
  const [vse, setVse] = useState(false);
  const KOLIK = 5;
  const zobrazene = useMemo(() => {
    if (vse || radky.length <= KOLIK) return radky;
    const prvni = radky.slice(0, KOLIK);
    const sel = radky.find((r) => r.token.id === vybrany);
    return sel && !prvni.includes(sel) ? [...prvni, sel] : prvni;
  }, [radky, vse, vybrany]);
  const vyb = radky.find((r) => r.token.id === vybrany) ?? null;

  if (!radky.length) return <p className="ov-prazdno">Na mapě nejsou žádné žetony.</p>;
  return (
    <>
      <ul className="bt-cile">
        {zobrazene.map((r) => {
          const je = r.token.id === vybrany;
          const ja = r.token.id === aktivniId;
          return (
            <li key={r.token.id}>
              <button
                type="button"
                className={`bt-cil ${je ? 'vybrany' : ''} ${r.b.mrtvy ? 'mrtvy' : ''}`}
                style={{ ['--kat' as string]: BARVY_KATEGORII[r.token.kategorie] }}
                aria-pressed={je}
                onClick={() => {
                  haptika(10);
                  onVyber(je ? null : r.token.id);
                }}
              >
                <span className="bt-cil-text">
                  <b>
                    {r.b.nazev}
                    {r.token.skryty ? ' 🙈' : ''}
                  </b>
                  <small>
                    {r.b.mrtvy ? 'padl' : maHp(r.b) && r.b.hp != null ? `${r.b.hp}${r.b.hpMax != null ? `/${r.b.hpMax}` : ''} HP` : 'bez HP'}
                    {r.token.ac != null ? ` · OČ ${r.token.ac}` : ''}
                  </small>
                </span>
                {ja ? (
                  <span className="bt-cil-vz">
                    <b>sám</b>
                  </span>
                ) : (
                  <>
                    <span className="bt-cil-vz">
                      <b>{poliText(r.pole)}</b>
                      {metryText(r.pole * stopy)}
                    </span>
                    <IkonaViditelnosti kryt={r.kryt} />
                  </>
                )}
              </button>
            </li>
          );
        })}
      </ul>
      {radky.length > KOLIK && (
        <button type="button" className="ov-tl bt-vice" onClick={() => setVse(!vse)}>
          {vse ? 'Jen nejbližší' : `Všechny cíle (${radky.length})`}
        </button>
      )}
      {vyb && vyb.token.id !== aktivniId && vyb.kryt !== 'zadny' && (
        <p className={`bt-kryt ${vyb.kryt === 'uplny' ? 'nevidi' : 'kryt'}`}>
          {vyb.kryt === 'uplny' ? '🚫 Cíl není ve výhledu (zeď nebo zavřené dveře).' : `🛡 ${NAZVY_KRYTU[vyb.kryt]}.`}
        </p>
      )}
    </>
  );
}
