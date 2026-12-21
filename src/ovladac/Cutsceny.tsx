import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api';
import type { Cutscena, KrokCutsceny, PolozkaKnihovny, StylTextu, Stul, SynthZvuk } from '../types';
import { haptika, Prepinac, Sekce, Segment, Sheet, Stepper } from './Komponenty';
import type { Ctx } from './Komponenty';
import KnihovnaVyber, { HUDBA_RYCHLE } from './KnihovnaVyber';
import { EFEKTY_SEZNAM, SYNTH_ZVUKY, youtubeIdZTextu } from './konstanty';

const IKONY = ['🎬', '🏙️', '🕳️', '🎭', '🏰', '🐉', '💀', '🌲', '⚔️', '🌊', '🔥', '👑', '🌙', '☀️', '🚪', '📜'];

type TypKroku = KrokCutsceny['typ'];
const TYPY: { typ: TypKroku; popisek: string; ikona: string }[] = [
  { typ: 'obraz', popisek: 'Obraz', ikona: '🖼' },
  { typ: 'video', popisek: 'Video', ikona: '▶' },
  { typ: 'klip', popisek: 'Filmový klip', ikona: '🎬' },
  { typ: 'text', popisek: 'Text', ikona: '✎' },
  { typ: 'efekt', popisek: 'Efekt', ikona: '⚡' },
  { typ: 'zvuk', popisek: 'Zvuk', ikona: '🔊' },
  { typ: 'hudba', popisek: 'Hudba', ikona: '♪' },
  { typ: 'pauza', popisek: 'Pauza', ikona: '⏸' },
  { typ: 'tma', popisek: 'Tma', ikona: '🌑' },
];

const STYLY: { klic: StylTextu; popisek: string }[] = [
  { klic: 'kapitola', popisek: 'Kapitola' },
  { klic: 'misto', popisek: 'Místo' },
  { klic: 'rec', popisek: 'Řeč' },
];

function novyKrok(typ: TypKroku, stul: Stul): KrokCutsceny {
  switch (typ) {
    case 'obraz':
      return { typ, url: [...stul.sceny].sort((a, b) => a.poradi - b.poradi)[0]?.url ?? '', trvani: 6, kenBurns: true };
    case 'video':
      return { typ, youtubeId: '', trvani: 10 };
    case 'klip':
      return { typ, url: '', trvani: 8, zacatek: 0 };
    case 'text':
      return { typ, titulek: '', podtitulek: '', styl: 'kapitola', trvani: 5 };
    case 'efekt':
      return { typ, efekt: 'blesk' };
    case 'zvuk':
      return { typ, synth: 'gong' };
    case 'hudba':
      return { typ, zdroj: '' };
    case 'pauza':
      return { typ, trvani: 2 };
    case 'tma':
      return { typ, trvani: 2 };
  }
}

function trvaniKroku(k: KrokCutsceny): number {
  return 'trvani' in k ? k.trvani : 0;
}
export function celkoveTrvani(kroky: KrokCutsceny[]): number {
  return kroky.reduce((s, k) => s + trvaniKroku(k), 0);
}
function formatTrvani(s: number): string {
  if (s < 60) return `${s} s`;
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} min`;
}

interface Sablona {
  nazev: string;
  ikona: string;
  popis: string;
  kroky: (stul: Stul) => KrokCutsceny[];
}

const SABLONY: Sablona[] = [
  {
    nazev: 'Příjezd do města',
    ikona: '🏙️',
    popis: 'Zatmění, pohled na město, název místa, zvon',
    kroky: (stul) => [
      { typ: 'tma', trvani: 1 },
      { ...(novyKrok('obraz', stul) as Extract<KrokCutsceny, { typ: 'obraz' }>), trvani: 7 },
      { typ: 'zvuk', synth: 'zvon' },
      { typ: 'text', titulek: 'Název města', podtitulek: 'Příjezd za soumraku', styl: 'misto', trvani: 5 },
      { typ: 'pauza', trvani: 2 },
    ],
  },
  {
    nazev: 'Vstup do dungeonu',
    ikona: '🕳️',
    popis: 'Vchod, vítr, otřes, název podzemí, zatmění',
    kroky: (stul) => [
      { ...(novyKrok('obraz', stul) as Extract<KrokCutsceny, { typ: 'obraz' }>), trvani: 6 },
      { typ: 'zvuk', synth: 'vitr' },
      { typ: 'pauza', trvani: 2 },
      { typ: 'efekt', efekt: 'otres' },
      { typ: 'zvuk', synth: 'hrom' },
      { typ: 'text', titulek: 'Název podzemí', podtitulek: 'Sem se nikdo nevrací', styl: 'misto', trvani: 5 },
      { typ: 'tma', trvani: 2 },
    ],
  },
  {
    nazev: 'Odhalení padoucha',
    ikona: '🎭',
    popis: 'Tma, tlukot srdce, blesk, portrét, replika, gong',
    kroky: (stul) => [
      { typ: 'tma', trvani: 2 },
      { typ: 'zvuk', synth: 'srdce' },
      { typ: 'pauza', trvani: 3 },
      { typ: 'efekt', efekt: 'blesk' },
      { ...(novyKrok('obraz', stul) as Extract<KrokCutsceny, { typ: 'obraz' }>), trvani: 6 },
      { typ: 'zvuk', synth: 'gong' },
      { typ: 'text', titulek: 'Jméno padoucha', podtitulek: 'Konečně jsme se potkali…', styl: 'rec', trvani: 6 },
    ],
  },
];

/* ------------------------------------------------------------------ editor kroku */

function ZdrojObrazu({ stul, url, onUrl }: { stul: Stul; url: string; onUrl: (u: string) => void }) {
  const sceny = [...stul.sceny].sort((a, b) => a.poradi - b.poradi);
  const znama = sceny.some((s) => s.url === url) || stul.handouty.some((h) => h.url === url);
  const [vlastni, setVlastni] = useState(!!url && !znama);
  const hodnota = vlastni ? '__url' : znama ? url : '';
  return (
    <>
      <label className="ov-pole">
        <span>Obraz</span>
        <select
          className="od-select"
          value={hodnota}
          onChange={(e) => {
            if (e.target.value === '__url') {
              setVlastni(true);
            } else {
              setVlastni(false);
              onUrl(e.target.value);
            }
          }}
        >
          <option value="">Vyber obrázek…</option>
          {sceny.length > 0 && (
            <optgroup label="Scény">
              {sceny.map((s) => (
                <option key={`s${s.id}`} value={s.url}>
                  {s.nazev}
                </option>
              ))}
            </optgroup>
          )}
          {stul.handouty.length > 0 && (
            <optgroup label="Handouty">
              {stul.handouty.map((h) => (
                <option key={`h${h.id}`} value={h.url}>
                  {h.nazev}
                </option>
              ))}
            </optgroup>
          )}
          <option value="__url">Vlastní adresa (URL)…</option>
        </select>
      </label>
      {vlastni && (
        <label className="ov-pole">
          <span>Adresa obrázku</span>
          <input type="url" inputMode="url" value={url} placeholder="https://…" onChange={(e) => onUrl(e.target.value.trim())} />
        </label>
      )}
    </>
  );
}

function KrokEditor({ c, krok, zmenit, vybratHudbu }: { c: Ctx; krok: KrokCutsceny; zmenit: (k: KrokCutsceny) => void; vybratHudbu: () => void }) {
  switch (krok.typ) {
    case 'obraz':
      return (
        <>
          <ZdrojObrazu stul={c.stul} url={krok.url} onUrl={(url) => zmenit({ ...krok, url })} />
          {krok.url && <img className="cs-nahled" src={krok.url} alt="" />}
          <Stepper popisek="Trvání (s)" hodnota={krok.trvani} min={1} max={120} onZmena={(trvani) => zmenit({ ...krok, trvani })} />
          <Prepinac zapnuto={!!krok.kenBurns} onZmena={(kenBurns) => zmenit({ ...krok, kenBurns })} popisek="Pomalý pohyb obrazu (Ken Burns)" tip="Obraz se během kroku velmi pomalu přibližuje a posouvá, takže nepůsobí jako statická fotka." />
        </>
      );
    case 'klip':
      return (
        <>
          <KlipVyber url={krok.url} onUrl={(url) => zmenit({ ...krok, url })} />
          <Stepper popisek="Začátek (s)" hodnota={krok.zacatek ?? 0} min={0} max={300} onZmena={(zacatek) => zmenit({ ...krok, zacatek })} />
          <Stepper popisek="Trvání (s)" hodnota={krok.trvani} min={1} max={60} onZmena={(trvani) => zmenit({ ...krok, trvani })} />
        </>
      );
    case 'video':
      return (
        <>
          <label className="ov-pole">
            <span>Odkaz na YouTube</span>
            <input
              type="text"
              inputMode="url"
              value={krok.youtubeId}
              placeholder="https://youtu.be/…"
              onChange={(e) => zmenit({ ...krok, youtubeId: youtubeIdZTextu(e.target.value) })}
            />
          </label>
          <Stepper popisek="Trvání (s)" hodnota={krok.trvani} min={1} max={600} onZmena={(trvani) => zmenit({ ...krok, trvani })} />
          <Stepper popisek="Začátek (s)" hodnota={krok.zacatek ?? 0} min={0} max={7200} onZmena={(zacatek) => zmenit({ ...krok, zacatek })} />
        </>
      );
    case 'text':
      return (
        <>
          <Segment hodnoty={STYLY} vybrano={krok.styl} onVyber={(styl) => zmenit({ ...krok, styl })} />
          <label className="ov-pole">
            <span>{krok.styl === 'rec' ? 'Kdo mluví' : 'Titulek'}</span>
            <input type="text" value={krok.titulek} onChange={(e) => zmenit({ ...krok, titulek: e.target.value })} />
          </label>
          <label className="ov-pole">
            <span>{krok.styl === 'rec' ? 'Co říká' : 'Podtitulek'}</span>
            <textarea rows={2} value={krok.podtitulek} onChange={(e) => zmenit({ ...krok, podtitulek: e.target.value })} />
          </label>
          <Stepper popisek="Trvání (s)" hodnota={krok.trvani} min={1} max={60} onZmena={(trvani) => zmenit({ ...krok, trvani })} />
        </>
      );
    case 'efekt':
      return (
        <div className="cs-efekty">
          {EFEKTY_SEZNAM.map((e) => (
            <button key={e.typ} type="button" className={`ov-tl ${krok.efekt === e.typ ? 'aktivni' : ''}`} onClick={() => zmenit({ ...krok, efekt: e.typ })}>
              {e.ikona} {e.popisek}
            </button>
          ))}
        </div>
      );
    case 'zvuk': {
      const hodnota = krok.zvukId != null ? `z:${krok.zvukId}` : krok.synth ? `s:${krok.synth}` : '';
      return (
        <label className="ov-pole">
          <span>Zvuk</span>
          <select
            className="od-select"
            value={hodnota}
            onChange={(e) => {
              const v = e.target.value;
              if (v.startsWith('s:')) zmenit({ typ: 'zvuk', synth: v.slice(2) as SynthZvuk });
              else if (v.startsWith('z:')) zmenit({ typ: 'zvuk', zvukId: Number(v.slice(2)) });
            }}
          >
            <optgroup label="Zvuky z aplikace">
              {SYNTH_ZVUKY.map((z) => (
                <option key={z.klic} value={`s:${z.klic}`}>
                  {z.popisek}
                </option>
              ))}
            </optgroup>
            {c.stul.zvuky.length > 0 && (
              <optgroup label="Zvuky dobrodružství">
                {c.stul.zvuky.map((z) => (
                  <option key={z.id} value={`z:${z.id}`}>
                    {z.nazev}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </label>
      );
    }
    case 'hudba':
      return (
        <>
          <label className="ov-pole">
            <span>Odkaz na YouTube</span>
            <input type="text" inputMode="url" value={krok.zdroj} placeholder="https://youtu.be/…" onChange={(e) => zmenit({ ...krok, zdroj: e.target.value.trim() })} />
          </label>
          <button type="button" className="ov-tl" onClick={vybratHudbu}>
            Vybrat z knihovny
          </button>
        </>
      );
    case 'pauza':
      return <Stepper popisek="Pauza (s)" hodnota={krok.trvani} min={1} max={60} onZmena={(trvani) => zmenit({ ...krok, trvani })} />;
    case 'tma':
      return <Stepper popisek="Zatmění do černa (s)" hodnota={krok.trvani} min={1} max={30} onZmena={(trvani) => zmenit({ ...krok, trvani })} />;
  }
}

function shrnuti(k: KrokCutsceny, c: Ctx): string {
  switch (k.typ) {
    case 'obraz': {
      const s = c.stul.sceny.find((x) => x.url === k.url)?.nazev ?? c.stul.handouty.find((x) => x.url === k.url)?.nazev;
      return `${s ?? (k.url ? 'vlastní obrázek' : 'bez obrázku')} · ${k.trvani} s`;
    }
    case 'video':
      return `${k.youtubeId || 'bez videa'} · ${k.trvani} s`;
    case 'klip':
      return `${k.url ? 'klip' : 'bez klipu'} · ${k.trvani} s`;
    case 'text':
      return `${k.titulek || k.podtitulek || 'prázdný text'} · ${k.trvani} s`;
    case 'efekt':
      return EFEKTY_SEZNAM.find((e) => e.typ === k.efekt)?.popisek ?? k.efekt;
    case 'zvuk':
      return k.zvukId != null ? (c.stul.zvuky.find((z) => z.id === k.zvukId)?.nazev ?? 'zvuk') : (SYNTH_ZVUKY.find((z) => z.klic === k.synth)?.popisek ?? 'zvuk');
    case 'hudba':
      return k.zdroj || 'bez odkazu';
    case 'pauza':
    case 'tma':
      return `${k.trvani} s`;
  }
}

function jePlatny(k: KrokCutsceny): boolean {
  switch (k.typ) {
    case 'obraz':
      return !!k.url;
    case 'video':
      return /^[\w-]{11}$/.test(k.youtubeId);
    case 'klip':
      return /^https:\/\//.test(k.url);
    case 'hudba':
      return !!k.zdroj;
    case 'text':
      return !!(k.titulek.trim() || k.podtitulek.trim());
    default:
      return true;
  }
}

/* ------------------------------------------------------------------ editor cut-scény */

interface KrokSKlicem {
  k: number;
  krok: KrokCutsceny;
}

function Editor({ c, cutscena, pocatek, onZavrit }: { c: Ctx; cutscena?: Cutscena; pocatek?: Sablona; onZavrit: () => void }) {
  const cislo = useRef(0);
  const sKlicem = (kroky: KrokCutsceny[]): KrokSKlicem[] => kroky.map((krok) => ({ k: ++cislo.current, krok }));
  const [nazev, setNazev] = useState(cutscena?.nazev ?? pocatek?.nazev ?? '');
  const [ikona, setIkona] = useState(cutscena?.ikona ?? pocatek?.ikona ?? '🎬');
  const [kroky, setKroky] = useState<KrokSKlicem[]>(() => sKlicem(cutscena?.kroky ?? pocatek?.kroky(c.stul) ?? []));
  const [otevrenyKrok, setOtevrenyKrok] = useState<number | null>(null);
  const [hudbaKrok, setHudbaKrok] = useState<number | null>(null);
  const [pracuje, setPracuje] = useState(false);

  const trvani = celkoveTrvani(kroky.map((x) => x.krok));

  const zmenitKrok = (k: number, krok: KrokCutsceny) => setKroky((l) => l.map((x) => (x.k === k ? { k, krok } : x)));
  const posunout = (i: number, d: -1 | 1) =>
    setKroky((l) => {
      const j = i + d;
      if (j < 0 || j >= l.length) return l;
      const n = [...l];
      [n[i], n[j]] = [n[j], n[i]];
      return n;
    });
  const pridat = (typ: TypKroku) => {
    haptika(10);
    const [novy] = sKlicem([novyKrok(typ, c.stul)]);
    setKroky((l) => [...l, novy]);
    setOtevrenyKrok(novy.k);
  };
  const pridatSablonu = (s: Sablona) => {
    haptika(10);
    setKroky((l) => [...l, ...sKlicem(s.kroky(c.stul))]);
    if (!nazev.trim()) setNazev(s.nazev);
  };

  const ulozit = async () => {
    const platne = kroky.map((x) => x.krok).filter(jePlatny);
    if (!nazev.trim() || !platne.length) return;
    setPracuje(true);
    try {
      await api.ulozitCutscenu(c.id, { id: cutscena?.id, nazev: nazev.trim(), ikona: ikona.trim() || '🎬', kroky: platne });
      const vynechano = kroky.length - platne.length;
      c.info(vynechano ? `Cut-scéna uložena, vynechány prázdné kroky: ${vynechano}` : 'Cut-scéna uložena');
      c.obnovit();
      onZavrit();
    } catch (e) {
      c.chyba('Nepodařilo se uložit cut-scénu', e);
      setPracuje(false);
    }
  };

  const smazat = async () => {
    if (!cutscena || !window.confirm(`Opravdu smazat cut-scénu „${cutscena.nazev}“?`)) return;
    c.upravit((s) => ({ ...s, cutsceny: s.cutsceny.filter((x) => x.id !== cutscena.id) }));
    onZavrit();
    try {
      await api.smazatCutscenu(c.id, cutscena.id);
      c.obnovit();
    } catch (e) {
      c.chyba('Nepodařilo se smazat cut-scénu', e);
      c.obnovit();
    }
  };

  return (
    <Sheet nadpis={cutscena ? 'Upravit cut-scénu' : 'Nová cut-scéna'} siroky plny onZavrit={onZavrit}>
      <label className="ov-pole">
        <span>Název</span>
        <input type="text" value={nazev} maxLength={60} onChange={(e) => setNazev(e.target.value)} placeholder="Např. Příjezd do Waterdeepu" autoFocus={!cutscena && !pocatek} />
      </label>
      <div className="ov-podnadpis">Ikona</div>
      <div className="pr-ikony">
        {IKONY.map((i) => (
          <button key={i} type="button" className={`pr-ikona ${ikona === i ? 'aktivni' : ''}`} onClick={() => setIkona(i)} aria-label={`Ikona ${i}`}>
            {i}
          </button>
        ))}
        <input className="pr-ikona-vlastni" type="text" value={ikona} onChange={(e) => setIkona(e.target.value.slice(-4))} aria-label="Vlastní emoji" />
      </div>

      <div className="ov-podnadpis cs-souhrn">
        Kroky <span>celkem {formatTrvani(trvani)}</span>
      </div>
      {kroky.length === 0 && <p className="ov-prazdno">Zatím žádné kroky. Přidej je níže, nebo vlož šablonu.</p>}
      <ol className="cs-kroky">
        {kroky.map(({ k, krok }, i) => {
          const t = TYPY.find((x) => x.typ === krok.typ)!;
          const otevreny = otevrenyKrok === k;
          return (
            <li key={k} className={`cs-krok ${otevreny ? 'otevreny' : ''} ${jePlatny(krok) ? '' : 'prazdny'}`}>
              <div className="cs-krok-hlava">
                <button type="button" className="cs-krok-titul" aria-expanded={otevreny} onClick={() => setOtevrenyKrok(otevreny ? null : k)}>
                  <span className="cs-krok-cislo">{i + 1}</span>
                  <span className="cs-krok-ikona">{t.ikona}</span>
                  <span className="cs-krok-text">
                    <b>{t.popisek}</b>
                    <small>{shrnuti(krok, c)}</small>
                  </span>
                </button>
                <button type="button" className="ov-tl maly" aria-label="Posunout nahoru" disabled={i === 0} onClick={() => posunout(i, -1)}>
                  ↑
                </button>
                <button type="button" className="ov-tl maly" aria-label="Posunout dolů" disabled={i === kroky.length - 1} onClick={() => posunout(i, 1)}>
                  ↓
                </button>
                <button type="button" className="ov-tl maly nebezpecne" aria-label="Odebrat krok" onClick={() => setKroky((l) => l.filter((x) => x.k !== k))}>
                  ✕
                </button>
              </div>
              {otevreny && (
                <div className="cs-krok-telo">
                  <KrokEditor c={c} krok={krok} zmenit={(n) => zmenitKrok(k, n)} vybratHudbu={() => setHudbaKrok(k)} />
                </div>
              )}
            </li>
          );
        })}
      </ol>

      <div className="ov-podnadpis">Přidat krok</div>
      <div className="cs-typy">
        {TYPY.map((t) => (
          <button key={t.typ} type="button" className="ov-tl" onClick={() => pridat(t.typ)}>
            {t.ikona} {t.popisek}
          </button>
        ))}
      </div>

      <div className="ov-podnadpis">Vložit šablonu</div>
      <div className="cs-sablony">
        {SABLONY.map((s) => (
          <button key={s.nazev} type="button" className="ov-tl cs-sablona" onClick={() => pridatSablonu(s)}>
            <span>{s.ikona}</span>
            <b>{s.nazev}</b>
            <small>{s.popis}</small>
          </button>
        ))}
      </div>

      <div className="ov-dva cs-ulozit">
        <button type="button" className="ov-tl zlate" disabled={pracuje || !nazev.trim() || kroky.length === 0} onClick={ulozit}>
          {pracuje ? 'Ukládám…' : 'Uložit'}
        </button>
        {cutscena ? (
          <button type="button" className="ov-tl nebezpecne" onClick={smazat}>
            Smazat
          </button>
        ) : (
          <button type="button" className="ov-tl" onClick={onZavrit}>
            Zrušit
          </button>
        )}
      </div>

      {hudbaKrok !== null && (
        <KnihovnaVyber
          druh="hudba"
          nadpis="Hudba z knihovny"
          rychle={HUDBA_RYCHLE}
          onZavrit={() => setHudbaKrok(null)}
          onVyber={(p) => {
            const kr = kroky.find((x) => x.k === hudbaKrok);
            if (kr?.krok.typ === 'hudba') zmenitKrok(hudbaKrok, { typ: 'hudba', zdroj: p.url });
            setHudbaKrok(null);
          }}
          akce={(p) => (
            <button
              type="button"
              className="ov-tl maly zlate"
              onClick={() => {
                const kr = kroky.find((x) => x.k === hudbaKrok);
                if (kr?.krok.typ === 'hudba') zmenitKrok(hudbaKrok, { typ: 'hudba', zdroj: p.url });
                setHudbaKrok(null);
              }}
            >
              Vybrat
            </button>
          )}
        />
      )}
    </Sheet>
  );
}

/* ------------------------------------------------------------------ sekce */

export default function Cutsceny({ c }: { c: Ctx }) {
  const seznam = useMemo(() => [...c.stul.cutsceny].sort((a, b) => a.poradi - b.poradi || a.id - b.id), [c.stul.cutsceny]);
  const [edit, setEdit] = useState<null | { cutscena?: Cutscena; pocatek?: Sablona }>(null);
  const [hraje, setHraje] = useState<number | null>(null);
  const casovac = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const dlouhe = useRef(false);

  const prehrat = async (s: Cutscena) => {
    haptika(25);
    setHraje(s.id);
    setTimeout(() => setHraje((h) => (h === s.id ? null : h)), Math.max(1500, Math.min(celkoveTrvani(s.kroky), 60) * 1000));
    try {
      await api.udalost(c.id, { typ: 'cutscena', id: s.id });
      c.info(`Cut-scéna: ${s.nazev}`);
    } catch (e) {
      setHraje(null);
      c.chyba('Nepodařilo se spustit cut-scénu', e);
    }
  };

  return (
    <Sekce klic="cutsceny" nadpis="Cut-scény" tip="Krátký film pro TV. Kroky (obraz, klip, text, efekt, zvuk, pauza) se přehrají za sebou, ty jen ťukneš na spuštění.">
      {seznam.length === 0 ? (
        <>
          <p className="ov-prazdno">Cut-scéna je krátký film pro TV: obraz, text, efekty a zvuky za sebou. Začni šablonou.</p>
          <div className="cs-sablony">
            {SABLONY.map((s) => (
              <button key={s.nazev} type="button" className="ov-tl cs-sablona" onClick={() => setEdit({ pocatek: s })}>
                <span>{s.ikona}</span>
                <b>{s.nazev}</b>
                <small>{s.popis}</small>
              </button>
            ))}
          </div>
        </>
      ) : (
        <div className="cs-mrizka">
          {seznam.map((s) => (
            <div key={s.id} className={`pr-karta cs-karta ${hraje === s.id ? 'aktivni' : ''}`}>
              <button
                type="button"
                className="pr-hlavni"
                onPointerDown={() => {
                  dlouhe.current = false;
                  clearTimeout(casovac.current);
                  casovac.current = setTimeout(() => {
                    dlouhe.current = true;
                    haptika(20);
                    setEdit({ cutscena: s });
                  }, 550);
                }}
                onPointerUp={() => clearTimeout(casovac.current)}
                onPointerLeave={() => clearTimeout(casovac.current)}
                onPointerCancel={() => clearTimeout(casovac.current)}
                onContextMenu={(e) => e.preventDefault()}
                onClick={() => {
                  if (dlouhe.current) {
                    dlouhe.current = false;
                    return;
                  }
                  prehrat(s);
                }}
              >
                <span className="pr-ikona-velka">{s.ikona || '🎬'}</span>
                <span className="pr-nazev">{s.nazev}</span>
                <span className="cs-delka">
                  ▶ {formatTrvani(celkoveTrvani(s.kroky))} · {s.kroky.length} {s.kroky.length === 1 ? 'krok' : s.kroky.length < 5 ? 'kroky' : 'kroků'}
                </span>
              </button>
              <button type="button" className="pr-menu" aria-label={`Upravit: ${s.nazev}`} onClick={() => setEdit({ cutscena: s })}>
                ⋯
              </button>
            </div>
          ))}
        </div>
      )}
      <button type="button" className="ov-tl siroke" onClick={() => setEdit({})}>
        ＋ Nová cut-scéna
      </button>
      {edit && <Editor c={c} cutscena={edit.cutscena} pocatek={edit.pocatek} onZavrit={() => setEdit(null)} />}
    </Sekce>
  );
}

/** Výběr krátkého filmového klipu z knihovny (Mixkit apod.) nebo vlastní odkaz na MP4. */
function KlipVyber({ url, onUrl }: { url: string; onUrl: (url: string) => void }) {
  const [klipy, setKlipy] = useState<PolozkaKnihovny[] | null>(null);
  const [q, setQ] = useState('');
  useEffect(() => {
    api.knihovna('klip').then((k) => setKlipy(k.filter((x) => /\.mp4(\?|$)/i.test(x.url)))).catch((err) => { console.warn('Klipy z knihovny se nepodařilo načíst', err); return setKlipy([]); });
  }, []);
  const filtr = (klipy ?? []).filter((k) => !q || k.nazev.toLowerCase().includes(q.toLowerCase()) || k.stitky.join(' ').toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="cs-klipy">
      <label className="ov-pole">
        <span>Odkaz na MP4</span>
        <input type="text" inputMode="url" value={url} placeholder="https://…mp4" onChange={(e) => onUrl(e.target.value.trim())} />
      </label>
      {url && <video className="cs-nahled" src={url} muted playsInline loop autoPlay />}
      <label className="ov-pole">
        <span>Nebo vyber z knihovny klipů</span>
        <input type="search" value={q} placeholder="hrad, les, taverna…" onChange={(e) => setQ(e.target.value)} />
      </label>
      <div className="cs-klipy-seznam">
        {klipy === null && <p className="ov-prazdno">Načítám…</p>}
        {filtr.slice(0, 30).map((k) => (
          <button key={k.id} type="button" className={`ov-tl maly${k.url === url ? ' aktivni' : ''}`} onClick={() => onUrl(k.url)} title={k.licence ?? ''}>
            🎬 {k.nazev}
          </button>
        ))}
      </div>
    </div>
  );
}
