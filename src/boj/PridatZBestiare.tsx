import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api';
import { crText } from '../bestiar';
import { zetonBestie } from '../bestiar/ilustrace';
import { inicialy } from '../mapa/tokeny';
import type { Bestie, BestiePrehled, Nepritel } from '../types';

/** Co PJ vybral: uložený nepřítel dobrodružství, nebo bestie ze základního bestiáře (uloží se až při přidání). */
export type ZdrojBestiare = { nepritel: Nepritel } | { bestie: BestiePrehled };

interface Props {
  nepratele: Nepritel[];
  /** boj běží (nově přidaní si hned hodí iniciativu a zařadí se do pořadí) */
  bezi: boolean;
  maMapu: boolean;
  onZavrit: () => void;
  /** vytvoří žetony a položky iniciativy; vrací se po dokončení (chybu hlásí volající) */
  onPridat: (zdroj: ZdrojBestiare, pocet: number, skryte: boolean) => Promise<boolean>;
}

const bezDiakritiky = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const MAX_VYSLEDKU = 60;
/** celý seznam bestiáře se stahuje jednou za načtení stránky */
let kes: Promise<BestiePrehled[]> | null = null;
const nacistBestiar = () => {
  kes ??= api.bestiar('').catch((e) => {
    kes = null;
    throw e;
  });
  return kes;
};

const klicZdroje = (z: ZdrojBestiare) => ('nepritel' in z ? `n:${z.nepritel.id}` : `b:${z.bestie.klic}`);

/** Překryvný panel „Přidat z bestiáře“: uložení nepřátelé dobrodružství a hledání v celém bestiáři, počet a přidání do boje. */
export default function PridatZBestiare({ nepratele, bezi, maMapu, onZavrit, onPridat }: Props) {
  const [q, setQ] = useState('');
  const [vse, setVse] = useState<BestiePrehled[] | null>(null);
  const [chyba, setChyba] = useState('');
  const [vyber, setVyber] = useState<ZdrojBestiare | null>(null);
  const [detail, setDetail] = useState<Bestie | null>(null);
  const [pocet, setPocet] = useState(1);
  const [skryte, setSkryte] = useState(false);
  const [pracuji, setPracuji] = useState(false);
  const hledaniRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let zruseno = false;
    nacistBestiar()
      .then((v) => !zruseno && setVse(v))
      .catch((e) => !zruseno && setChyba(e instanceof Error ? e.message : 'Bestiář se nepodařilo načíst'));
    hledaniRef.current?.focus();
    return () => {
      zruseno = true;
    };
  }, []);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onZavrit();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onZavrit]);

  // vzorec kostek HP je jen v detailu bestie – dotáhne se pro vybranou
  const vybranyKlic = vyber && 'bestie' in vyber ? vyber.bestie.klic : null;
  useEffect(() => {
    setDetail(null);
    if (!vybranyKlic) return;
    let zruseno = false;
    api.bestie(vybranyKlic).then((b) => !zruseno && setDetail(b)).catch((err) => console.warn('Detail bytosti se nepodařilo načíst', err));
    return () => {
      zruseno = true;
    };
  }, [vybranyKlic]);

  const hledany = bezDiakritiky(q.trim());
  const ulozeni = useMemo(() => (hledany ? nepratele.filter((n) => bezDiakritiky(n.nazev).includes(hledany)) : nepratele), [nepratele, hledany]);
  const nalezene = useMemo(() => {
    if (!vse) return null;
    return hledany ? vse.filter((b) => bezDiakritiky(`${b.nazevCz ?? ''} ${b.nazev}`).includes(hledany)) : vse;
  }, [vse, hledany]);

  const pridat = async () => {
    if (!vyber || pracuji) return;
    setPracuji(true);
    const ok = await onPridat(vyber, pocet, skryte);
    if (ok) onZavrit();
    else setPracuji(false);
  };

  const vybrany = vyber ? klicZdroje(vyber) : '';
  const nazevVyberu = vyber ? ('nepritel' in vyber ? vyber.nepritel.nazev : vyber.bestie.nazevCz || vyber.bestie.nazev) : '';
  const hpVyberu = vyber ? ('nepritel' in vyber ? { hp: vyber.nepritel.staty?.hp ?? null, vzorec: vyber.nepritel.staty?.hpVzorec ?? '' } : { hp: vyber.bestie.hp, vzorec: detail?.hpVzorec ?? '' }) : null;

  const radek = (z: ZdrojBestiare, o: { nazev: string; pod: string; obrazek: string | null; hp: number | null; vzorec: string; ac: number | null; cr: number | null }) => {
    const k = klicZdroje(z);
    return (
      <li key={k}>
        <button type="button" className={`bjb-radek ${vybrany === k ? 'vybrany' : ''}`} onClick={() => setVyber(z)} aria-pressed={vybrany === k}>
          <span className="bjb-zeton" aria-hidden>{o.obrazek ? <img src={o.obrazek} alt="" loading="lazy" /> : <span>{inicialy(o.nazev)}</span>}</span>
          <span className="bjb-text"><b>{o.nazev}</b>{o.pod && <small>{o.pod}</small>}</span>
          <span className="bjb-cisla">
            <span title="Životy (průměr a vzorec kostek)">♥ {o.hp ?? '—'}{o.vzorec ? <small> ({o.vzorec})</small> : null}</span>
            <span title="Obranné číslo">🛡 OČ {o.ac ?? '—'}</span>
            <span title="CR – úroveň výzvy">CR {crText(o.cr)}</span>
          </span>
        </button>
      </li>
    );
  };

  return (
    <div className="bjk-zaves" onClick={onZavrit}>
      <div className="bjk bjs bjb" role="dialog" aria-modal="true" aria-label="Přidat z bestiáře" onClick={(e) => e.stopPropagation()}>
        <header className="bjk-hlava">
          <div><small>{bezi ? 'Boj běží' : 'Příprava boje'}</small><b>Přidat z bestiáře</b></div>
          <button type="button" className="bj-ikona" onClick={onZavrit} aria-label="Zavřít">✕</button>
        </header>
        <input ref={hledaniRef} className="bjb-hledat" type="search" placeholder="Hledat podle jména (česky i anglicky, diakritika nevadí)…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Hledat v bestiáři" />
        <div className="bjb-seznamy">
          <div className="bjs-nadpis">Nepřátelé dobrodružství <small>{ulozeni.length}</small></div>
          {ulozeni.length === 0 && <p className="bj-prazdno">{nepratele.length ? 'Mezi uloženými nepřáteli nic neodpovídá.' : 'V dobrodružství zatím nejsou uložení nepřátelé.'}</p>}
          <ul className="bjb-seznam">
            {ulozeni.map((n) => radek({ nepritel: n }, { nazev: n.nazev, pod: [n.staty?.velikost, n.staty?.typ].filter(Boolean).join(' · '), obrazek: n.obrazek ?? zetonBestie(n.zaklad), hp: n.staty?.hp ?? null, vzorec: n.staty?.hpVzorec ?? '', ac: n.staty?.ac ?? null, cr: n.staty?.cr ?? null }))}
          </ul>
          <div className="bjs-nadpis">Bestiář <small>{nalezene ? `${nalezene.length}${nalezene.length > MAX_VYSLEDKU ? ` · ukazuji prvních ${MAX_VYSLEDKU}, upřesni hledání` : ''}` : ''}</small></div>
          {chyba && <p className="bj-chyba">{chyba}</p>}
          {!nalezene && !chyba && <p className="bj-prazdno">Načítám bestiář…</p>}
          {nalezene && nalezene.length === 0 && <p className="bj-prazdno">Nic nenalezeno. Zkus jiný název.</p>}
          <ul className="bjb-seznam">
            {nalezene?.slice(0, MAX_VYSLEDKU).map((b) => radek({ bestie: b }, { nazev: b.nazevCz || b.nazev, pod: [b.velikost, b.typ, b.nazevCz ? b.nazev : null].filter(Boolean).join(' · '), obrazek: zetonBestie(b.klic), hp: b.hp, vzorec: '', ac: b.ac, cr: b.cr }))}
          </ul>
        </div>
        <footer className="bjb-pata">
          <div className="bjb-vyber">
            {vyber ? (
              <>
                <b>{nazevVyberu}</b>
                <small>
                  ♥ {hpVyberu?.hp ?? '—'}{hpVyberu?.vzorec ? ` (${hpVyberu.vzorec})` : ''}
                  {'bestie' in vyber && !nepratele.some((n) => n.zaklad === vyber.bestie.klic && n.uprava === 'zaklad') ? ' · uloží se mezi nepřátele dobrodružství' : ''}
                </small>
              </>
            ) : (
              <small>Vyber, koho přidat.</small>
            )}
          </div>
          <div className="bjs-kola" role="group" aria-label="Počet">
            <button type="button" onClick={() => setPocet((p) => Math.max(1, p - 1))} disabled={pocet <= 1} aria-label="Méně">−</button>
            <span className="bjs-kola-n" aria-live="polite">{pocet}×</span>
            <button type="button" onClick={() => setPocet((p) => Math.min(10, p + 1))} disabled={pocet >= 10} aria-label="Více">＋</button>
          </div>
          {maMapu && (
            <label className="bjs-check" title="Žetony se položí skryté: hráči je na TV ani v telefonu neuvidí, v iniciativě budou jako „???“, dokud je neodhalíš.">
              <input type="checkbox" checked={skryte} onChange={(e) => setSkryte(e.target.checked)} />
              <span>Skrytě</span>
            </label>
          )}
          <button type="button" className="bj-tl hlavni" onClick={() => void pridat()} disabled={!vyber || pracuji}>{pracuji ? 'Přidávám…' : 'Přidat do boje'}</button>
        </footer>
        <p className="bjb-pozn">{maMapu ? 'Žetony se položí vedle sebe poblíž středu tvého pohledu na mapu.' : 'Boj běží bez mapy – přidají se jen do pořadí.'}{bezi ? ' Iniciativu si hodí samy (d20 + bonus) a zařadí se podle výsledku; kdo je na tahu, se nezmění.' : ''}</p>
      </div>
    </div>
  );
}
