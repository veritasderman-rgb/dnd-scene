import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api';
import Tip from '../spolecne/Tip';
import type { KrokScenare, Nadech, StylTextu, VrstvaAmbience } from '../types';
import { haptika, Prepinac, Segment, Sheet } from './Komponenty';
import KnihovnaVyber from './KnihovnaVyber';
import type { Ctx } from './Komponenty';
import { celkoveMinuty, chipyExtra, chipyStavu, formatMinut, kopieKroku, novyKrok, vzitAktualniStav } from './ScenarPomocne';

const NADECHY: { klic: Nadech; popisek: string }[] = [
  { klic: 'nic', popisek: 'Nic' },
  { klic: 'krev', popisek: 'Krev' },
  { klic: 'mraz', popisek: 'Mráz' },
  { klic: 'jed', popisek: 'Jed' },
  { klic: 'zlato', popisek: 'Zlato' },
  { klic: 'noc', popisek: 'Noc' },
];
const STYLY: { klic: StylTextu; popisek: string }[] = [
  { klic: 'kapitola', popisek: 'Kapitola' },
  { klic: 'misto', popisek: 'Místo' },
  { klic: 'rec', popisek: 'Řeč' },
];
const ATMOSFERY = [
  { klic: 'nic', popisek: 'Nic' },
  { klic: 'snih', popisek: 'Sníh' },
  { klic: 'vanice', popisek: 'Vánice' },
  { klic: 'dest', popisek: 'Déšť' },
  { klic: 'bourka', popisek: 'Bouřka' },
  { klic: 'jiskry', popisek: 'Jiskry' },
  { klic: 'mlha', popisek: 'Mlha' },
  { klic: 'magie', popisek: 'Magie' },
  { klic: 'popel', popisek: 'Popel' },
] as const;

type Stav = KrokScenare['stav'];

function oblibeneHudby(): { nazev: string; url: string }[] {
  try {
    const d = JSON.parse(localStorage.getItem('dnd-scene-oblibene-playlisty') || '[]');
    return Array.isArray(d) ? d.filter((x) => x && typeof x.url === 'string') : [];
  } catch { // localStorage může být nedostupný (soukromý režim), použije se výchozí hodnota
    return [];
  }
}

/* ------------------------------------------------------------------ co se ukáže na TV */

function TvStav({ c, stav, onZmena }: { c: Ctx; stav: Stav; onZmena: (s: Stav) => void }) {
  const [hudbaUrl, setHudbaUrl] = useState('');
  const [ambUrl, setAmbUrl] = useState('');
  const [ambNazev, setAmbNazev] = useState('');
  const [knihovna, setKnihovna] = useState<null | 'hudba' | 'ambience'>(null);
  const chipy = chipyStavu(stav, c.stul);
  const nastav = (z: Partial<Stav>) => onZmena({ ...stav, ...z });
  const odeber = (klice: (keyof Stav)[]) => {
    const n = { ...stav };
    for (const k of klice) delete n[k];
    onZmena(n);
  };
  const sceny = [...c.stul.sceny].sort((a, b) => a.poradi - b.poradi);
  const hudbyPresetu = c.stul.presety.filter((p) => p.data.hudba?.zdroj);
  const oblibene = oblibeneHudby();
  const obrazMapa = stav.rezim === 'mapa';
  const hudba = (zdroj: string) => nastav({ hudba: { zdroj: zdroj.trim(), prehravat: true, hlasitost: c.stav.hudba.hlasitost, nahodne: c.stav.hudba.nahodne } });
  const ambience = stav.ambience;
  const text = stav.text;

  return (
    <div className="sr-tv">
      <div className="sr-tv-hlava">
        <b>Co se ukáže na TV</b>
        <Tip nadpis="Vzít aktuální stav TV" strana="nahore">
          Ťukni na „Vzít aktuální stav TV“ a krok si zapamatuje, co teď vidí televize: obraz nebo mapu, hudbu, ambienci, atmosféru, tmu a text. Nastav si tedy TV jako chceš (třeba v záložkách Scény a Hudba) a pak to jedním ťuknutím uložíš do kroku. Jednotlivé části můžeš odebrat křížkem nebo upravit ručně níž. Co v kroku chybí, se při spuštění nezmění.
        </Tip>
      </div>
      <button
        type="button"
        className="ov-tl zlate siroke"
        style={{ marginTop: 6 }}
        onClick={() => {
          haptika(20);
          onZmena(vzitAktualniStav(c.stav));
          c.info('Stav TV vložen do kroku');
        }}
      >
        📸 Vzít aktuální stav TV
      </button>

      <div className="sr-chipy" aria-label="Souhrn nastavení TV">
        {chipy.length === 0 && <span className="sr-chip prazdny">TV se nezmění</span>}
        {chipy.map((ch) => (
          <span key={ch.text} className="sr-chip">
            {ch.text}
            <button type="button" aria-label={`Odebrat: ${ch.text}`} onClick={() => odeber(ch.klice)}>
              ✕
            </button>
          </span>
        ))}
      </div>

      <div className="ov-podnadpis">Obraz</div>
      <div className="sr-sceny" role="listbox" aria-label="Scéna">
        <button type="button" className={`sr-scena cerna ${!obrazMapa && stav.scena === null ? 'aktivni' : ''}`} onClick={() => nastav({ rezim: 'scena', scena: null })}>
          ⬛<span>Černo</span>
        </button>
        {sceny.map((s) => (
          <button
            key={s.id}
            type="button"
            role="option"
            aria-selected={!obrazMapa && stav.scena === s.id}
            className={`sr-scena ${!obrazMapa && stav.scena === s.id ? 'aktivni' : ''}`}
            onClick={() => nastav({ rezim: 'scena', scena: s.id })}
          >
            <img src={s.url} alt="" loading="lazy" />
            <span>{s.nazev}</span>
          </button>
        ))}
        {sceny.length === 0 && <p className="ov-prazdno">V dobrodružství zatím nejsou žádné scény.</p>}
      </div>
      {c.stul.mapy.length > 0 && (
        <label className="ov-pole sr-pole">
          <span>Mapa</span>
          <select
            value={obrazMapa && stav.mapa != null ? String(stav.mapa) : ''}
            onChange={(e) => {
              if (e.target.value) nastav({ rezim: 'mapa', mapa: Number(e.target.value) });
              else if (obrazMapa) nastav({ rezim: 'scena' });
            }}
          >
            <option value="">— žádná (použít scénu) —</option>
            {c.stul.mapy.map((m) => (
              <option key={m.id} value={m.id}>
                🗺 {m.nazev}
              </option>
            ))}
          </select>
        </label>
      )}

      <details className="sr-det" open={stav.hudba !== undefined}>
        <summary>🎵 Hudba</summary>
        <form
          className="sr-radek"
          onSubmit={(e) => {
            e.preventDefault();
            if (hudbaUrl.trim()) {
              hudba(hudbaUrl);
              setHudbaUrl('');
            }
          }}
        >
          <input type="url" inputMode="url" placeholder="https://www.youtube.com/…" value={hudbaUrl} onChange={(e) => setHudbaUrl(e.target.value)} autoCapitalize="off" autoCorrect="off" />
          <button type="submit" className="ov-tl" disabled={!hudbaUrl.trim()}>
            Nastavit
          </button>
        </form>
        {(hudbyPresetu.length > 0 || oblibene.length > 0) && (
          <label className="ov-pole sr-pole">
            <span>Z připravených</span>
            <select
              value=""
              onChange={(e) => {
                if (e.target.value) hudba(e.target.value);
              }}
            >
              <option value="">— vybrat —</option>
              {hudbyPresetu.length > 0 && (
                <optgroup label="Připravené scény">
                  {hudbyPresetu.map((p) => (
                    <option key={`p${p.id}`} value={p.data.hudba!.zdroj}>
                      {p.ikona} {p.nazev}
                    </option>
                  ))}
                </optgroup>
              )}
              {oblibene.length > 0 && (
                <optgroup label="Oblíbené playlisty">
                  {oblibene.map((o, i) => (
                    <option key={`o${i}`} value={o.url}>
                      ★ {o.nazev}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </label>
        )}
        <div className="ov-dva">
          <button type="button" className="ov-tl" onClick={() => setKnihovna('hudba')}>
            📚 Z knihovny
          </button>
          <button
            type="button"
            className="ov-tl"
            disabled={!c.stav.hudba.zdroj}
            onClick={() => {
              if (c.stav.hudba.zdroj) hudba(c.stav.hudba.zdroj);
            }}
          >
            Aktuální hudba z TV
          </button>
        </div>
        {stav.hudba?.zdroj && <p className="sr-malo">Hraje: {stav.hudba.zdroj}</p>}
        <div className="ov-dva">
          <button type="button" className="ov-tl" onClick={() => nastav({ hudba: { zdroj: '', prehravat: false, hlasitost: c.stav.hudba.hlasitost, nahodne: false } })}>
            🔇 Zastavit hudbu
          </button>
          <button type="button" className="ov-tl" disabled={stav.hudba === undefined} onClick={() => odeber(['hudba'])}>
            Beze změny
          </button>
        </div>
      </details>

      <details className="sr-det" open={ambience !== undefined}>
        <summary>🔊 Ambience</summary>
        {(ambience ?? []).map((v, i) => (
          <div key={i} className="sr-amb">
            <b title={v.zdroj}>{v.nazev || v.zdroj}</b>
            <input
              type="range"
              min={0}
              max={100}
              value={v.hlasitost}
              aria-label={`Hlasitost: ${v.nazev || v.zdroj}`}
              onChange={(e) => nastav({ ambience: (ambience ?? []).map((x, k) => (k === i ? { ...x, hlasitost: Number(e.target.value) } : x)) })}
            />
            <button type="button" className="ov-tl maly nebezpecne" aria-label="Odebrat vrstvu" onClick={() => nastav({ ambience: (ambience ?? []).filter((_, k) => k !== i) })}>
              ✕
            </button>
          </div>
        ))}
        {(ambience ?? []).length < 3 && (
          <form
            className="sr-radek"
            onSubmit={(e) => {
              e.preventDefault();
              if (!ambUrl.trim()) return;
              const v: VrstvaAmbience = { zdroj: ambUrl.trim(), nazev: ambNazev.trim() || ambUrl.trim().replace(/^https?:\/\/(www\.)?/, '').slice(0, 30), hlasitost: 50, zapnuta: true };
              nastav({ ambience: [...(ambience ?? []), v] });
              setAmbUrl('');
              setAmbNazev('');
            }}
          >
            <input type="url" inputMode="url" placeholder="Odkaz na YouTube…" value={ambUrl} onChange={(e) => setAmbUrl(e.target.value)} autoCapitalize="off" autoCorrect="off" />
            <input type="text" placeholder="Název (déšť, taverna…)" value={ambNazev} onChange={(e) => setAmbNazev(e.target.value)} />
            <button type="submit" className="ov-tl" disabled={!ambUrl.trim()}>
              ＋ Přidat
            </button>
          </form>
        )}
        <div className="ov-dva">
          <button type="button" className="ov-tl" disabled={(ambience ?? []).length >= 3} onClick={() => setKnihovna('ambience')}>
            📚 Z knihovny
          </button>
          <button
            type="button"
            className="ov-tl"
            disabled={c.stav.ambience.length === 0}
            onClick={() => nastav({ ambience: c.stav.ambience.map((v) => ({ ...v })) })}
          >
            Aktuální z TV ({c.stav.ambience.length})
          </button>
        </div>
        <div className="ov-dva">
          <button type="button" className="ov-tl" onClick={() => nastav({ ambience: [] })}>
            🔇 Ztišit vše
          </button>
          <button type="button" className="ov-tl" disabled={ambience === undefined} onClick={() => odeber(['ambience'])}>
            Beze změny
          </button>
        </div>
      </details>

      <details className="sr-det" open={stav.tma !== undefined || stav.nadech !== undefined || stav.atmosfera !== undefined}>
        <summary>🌑 Tma, nádech a atmosféra</summary>
        <label className="sr-posuvnik">
          <span>Tma: {stav.tma === undefined ? 'beze změny' : `${Math.round(stav.tma * 100)} %`}</span>
          <input type="range" min={0} max={100} value={Math.round((stav.tma ?? c.stav.tma) * 100)} onChange={(e) => nastav({ tma: Number(e.target.value) / 100 })} />
        </label>
        <div className="ov-podnadpis">Nádech</div>
        <Segment mrizka hodnoty={NADECHY} vybrano={stav.nadech ?? ('' as Nadech)} onVyber={(k) => nastav({ nadech: k })} />
        <div className="ov-podnadpis">Atmosféra</div>
        <Segment mrizka hodnoty={ATMOSFERY as unknown as { klic: NonNullable<Stav['atmosfera']>; popisek: string }[]} vybrano={stav.atmosfera ?? ('' as NonNullable<Stav['atmosfera']>)} onVyber={(k) => nastav({ atmosfera: k, intenzita: stav.intenzita ?? c.stav.intenzita })} />
        <button
          type="button"
          className="ov-tl siroke"
          disabled={stav.tma === undefined && stav.nadech === undefined && stav.atmosfera === undefined}
          onClick={() => odeber(['tma', 'nadech', 'atmosfera', 'intenzita'])}
        >
          Nechat jak je
        </button>
      </details>

      <details className="sr-det" open={text !== undefined}>
        <summary>✎ Text přes obraz</summary>
        <Segment hodnoty={STYLY} vybrano={text?.styl ?? 'kapitola'} onVyber={(styl) => nastav({ text: { ...(text ?? c.stav.text), styl, viditelny: true } })} />
        <label className="ov-pole sr-pole">
          <span>Titulek</span>
          <input
            type="text"
            value={text?.titulek ?? ''}
            maxLength={120}
            onChange={(e) => nastav({ text: { titulek: e.target.value, podtitulek: text?.podtitulek ?? '', styl: text?.styl ?? 'kapitola', viditelny: true } })}
          />
        </label>
        <label className="ov-pole sr-pole">
          <span>Podtitulek</span>
          <input
            type="text"
            value={text?.podtitulek ?? ''}
            maxLength={200}
            onChange={(e) => nastav({ text: { titulek: text?.titulek ?? '', podtitulek: e.target.value, styl: text?.styl ?? 'kapitola', viditelny: true } })}
          />
        </label>
        <div className="ov-dva">
          <button type="button" className="ov-tl" onClick={() => nastav({ text: { titulek: '', podtitulek: '', styl: text?.styl ?? 'kapitola', viditelny: false } })}>
            Skrýt text
          </button>
          <button type="button" className="ov-tl" disabled={text === undefined} onClick={() => odeber(['text'])}>
            Nechat jak je
          </button>
        </div>
      </details>

      {knihovna === 'hudba' && (
        <KnihovnaVyber
          druh="hudba"
          nadpis="Hudba z knihovny"
          rychle={[]}
          onZavrit={() => setKnihovna(null)}
          onVyber={(p) => {
            hudba(p.url);
            setKnihovna(null);
          }}
          akce={(p) => (
            <button
              type="button"
              className={`ov-tl maly ${stav.hudba?.zdroj === p.url ? 'aktivni' : 'zlate'}`}
              onClick={() => {
                hudba(p.url);
                setKnihovna(null);
              }}
            >
              Vybrat
            </button>
          )}
        />
      )}
      {knihovna === 'ambience' && (
        <KnihovnaVyber
          druh="ambience"
          nadpis="Ambience z knihovny"
          rychle={[]}
          onZavrit={() => setKnihovna(null)}
          onVyber={undefined}
          akce={(p) => {
            const pouzita = (ambience ?? []).some((v) => v.zdroj === p.url);
            return (
              <button
                type="button"
                className={`ov-tl maly ${pouzita ? 'aktivni' : 'zlate'}`}
                disabled={pouzita || (ambience ?? []).length >= 3}
                onClick={() => nastav({ ambience: [...(ambience ?? []), { zdroj: p.url, nazev: p.nazev, hlasitost: 50, zapnuta: true }] })}
              >
                {pouzita ? 'Přidáno' : 'Přidat'}
              </button>
            );
          }}
        />
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ jeden krok */

function Vyber({ popisek, hodnota, onZmena, moznosti }: { popisek: string; hodnota: number | null | undefined; onZmena: (v: number | null) => void; moznosti: { id: number; nazev: string }[] }) {
  return (
    <label className="ov-pole sr-pole">
      <span>{popisek}</span>
      <select value={hodnota ?? ''} onChange={(e) => onZmena(e.target.value ? Number(e.target.value) : null)}>
        <option value="">— žádný —</option>
        {moznosti.map((m) => (
          <option key={m.id} value={m.id}>
            {m.nazev}
          </option>
        ))}
        {hodnota != null && !moznosti.some((m) => m.id === hodnota) && <option value={hodnota}>(smazáno)</option>}
      </select>
    </label>
  );
}

function KrokKarta({
  c,
  krok,
  index,
  pocet,
  otevreny,
  onPrepni,
  onZmena,
  onNahoru,
  onDolu,
  onKopie,
  onSmazat,
  drag,
}: {
  c: Ctx;
  krok: KrokScenare;
  index: number;
  pocet: number;
  otevreny: boolean;
  onPrepni: () => void;
  onZmena: (k: KrokScenare) => void;
  onNahoru: () => void;
  onDolu: () => void;
  onKopie: () => void;
  onSmazat: () => void;
  drag: { zacit: () => void; konec: () => void; nad: (e: React.DragEvent) => void; pustit: () => void; povolen: boolean; cil: boolean; povolit: (v: boolean) => void };
}) {
  const chipy = chipyStavu(krok.stav, c.stul);
  const extra = chipyExtra(krok, c.stul);
  return (
    <li
      id={`sr-krok-${krok.id}`}
      className={`sr-krok ${otevreny ? 'otevreny' : ''} ${drag.cil ? 'cil' : ''}`}
      draggable={drag.povolen}
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', String(index));
        drag.zacit();
      }}
      onDragEnd={() => {
        drag.povolit(false);
        drag.konec();
      }}
      onDragOver={drag.nad}
      onDrop={(e) => {
        e.preventDefault();
        drag.pustit();
      }}
    >
      <div className="sr-krok-hlava">
        <span
          className="sr-drag"
          title="Přetáhni (na počítači) a změň pořadí"
          aria-hidden="true"
          onPointerDown={() => drag.povolit(true)}
          onPointerUp={() => drag.povolit(false)}
        >
          ⠿
        </span>
        <button type="button" className="sr-krok-text" aria-expanded={otevreny} onClick={onPrepni}>
          <span className="sr-cislo">{index + 1}</span>
          <span className="sr-krok-nazev">{krok.nazev || <em>Bez názvu</em>}</span>
          {krok.minuty ? <small>{krok.minuty} min</small> : null}
          <span className="zb-sipka" aria-hidden="true">{otevreny ? '▾' : '▸'}</span>
        </button>
      </div>
      {!otevreny && (chipy.length > 0 || extra.length > 0 || krok.poznamka) && (
        <div className="sr-chipy mala" onClick={onPrepni}>
          {chipy.map((ch) => (
            <span key={ch.text} className="sr-chip">{ch.text}</span>
          ))}
          {extra.map((t) => (
            <span key={t} className="sr-chip extra">{t}</span>
          ))}
          {krok.poznamka && <span className="sr-chip poznamka">📝 {krok.poznamka.length > 40 ? `${krok.poznamka.slice(0, 40)}…` : krok.poznamka}</span>}
        </div>
      )}
      {otevreny && (
        <div className="sr-krok-telo">
          <label className="ov-pole">
            <span>Název kroku</span>
            <input type="text" value={krok.nazev} maxLength={120} placeholder="Např. Příjezd do hostince" onChange={(e) => onZmena({ ...krok, nazev: e.target.value })} />
          </label>
          <label className="ov-pole">
            <span>Tahák pro PJ (vidíš jen ty)</span>
            <textarea
              className="sr-poznamka"
              rows={7}
              value={krok.poznamka}
              placeholder="Co říct, co se stane, obtížnosti hodů, odměny…"
              onChange={(e) => onZmena({ ...krok, poznamka: e.target.value })}
            />
          </label>
          <div className="sr-minuty">
            <span>Odhad: {krok.minuty ? `${krok.minuty} min` : 'neuvedeno'}</span>
            <button type="button" className="ov-tl maly" aria-label="Méně minut" disabled={!krok.minuty} onClick={() => onZmena({ ...krok, minuty: Math.max(0, (krok.minuty ?? 0) - 5) || null })}>
              −5
            </button>
            <button type="button" className="ov-tl maly" aria-label="Více minut" onClick={() => onZmena({ ...krok, minuty: Math.min(600, (krok.minuty ?? 0) + 5) })}>
              +5
            </button>
          </div>

          <TvStav c={c} stav={krok.stav} onZmena={(stav) => onZmena({ ...krok, stav })} />

          <div className="sr-tv">
            <div className="sr-tv-hlava">
              <b>Navíc ke kroku</b>
              <Tip nadpis="Navíc ke kroku" strana="nahore">
                Postava, handout a hádanka se na TV ukážou hned při spuštění kroku. Cut-scéna se může spustit sama (přepínač), jinak je to tlačítko v herním režimu. Sada nepřátel je vždy jen tlačítko „Do boje“, ať ji spustíš ve správnou chvíli. Bez přepínače „Nechat předchozí“ krok schová postavu, handout i hádanku z kroku předchozího.
              </Tip>
            </div>
            <Vyber popisek="🎭 Postava (NPC) na TV" hodnota={krok.npc} onZmena={(v) => onZmena({ ...krok, npc: v })} moznosti={c.stul.npc.map((n) => ({ id: n.id, nazev: n.jmeno }))} />
            <Vyber popisek="📜 Handout" hodnota={krok.handout} onZmena={(v) => onZmena({ ...krok, handout: v })} moznosti={c.stul.handouty} />
            <Vyber popisek="🧩 Past / hádanka" hodnota={krok.zahada} onZmena={(v) => onZmena({ ...krok, zahada: v })} moznosti={c.stul.zahady} />
            <Vyber popisek="🎬 Cut-scéna" hodnota={krok.cutscena} onZmena={(v) => onZmena({ ...krok, cutscena: v, cutscenaAuto: v == null ? false : krok.cutscenaAuto })} moznosti={c.stul.cutsceny} />
            {krok.cutscena != null && (
              <Prepinac zapnuto={!!krok.cutscenaAuto} onZmena={(v) => onZmena({ ...krok, cutscenaAuto: v })} popisek="Spustit cut-scénu automaticky při startu kroku" />
            )}
            <Vyber popisek="⚔ Sada nepřátel (tlačítko Do boje)" hodnota={krok.sadaNepratel} onZmena={(v) => onZmena({ ...krok, sadaNepratel: v })} moznosti={c.stul.sadyNepratel} />
            <Prepinac zapnuto={!!krok.nechatPredchozi} onZmena={(v) => onZmena({ ...krok, nechatPredchozi: v })} popisek="Nechat předchozí NPC / handout / hádanku na TV" />
          </div>

          <div className="sr-krok-akce">
            <button type="button" className="ov-tl maly" aria-label="Posunout nahoru" disabled={index === 0} onClick={onNahoru}>
              ↑
            </button>
            <button type="button" className="ov-tl maly" aria-label="Posunout dolů" disabled={index === pocet - 1} onClick={onDolu}>
              ↓
            </button>
            <button type="button" className="ov-tl maly" onClick={onKopie}>
              ⧉ Duplikovat
            </button>
            <button type="button" className="ov-tl maly nebezpecne" onClick={onSmazat}>
              🗑 Smazat krok
            </button>
          </div>
        </div>
      )}
    </li>
  );
}

/* ------------------------------------------------------------------ editor scénáře */

export default function ScenarEditor({ c, scenarId, onZavrit, onHrat }: { c: Ctx; scenarId: number; onZavrit: () => void; onHrat: () => void }) {
  const puvodni = c.stul.scenare.find((s) => s.id === scenarId);
  const [nazev, setNazev] = useState(puvodni?.nazev ?? '');
  const [kroky, setKroky] = useState<KrokScenare[]>(() => puvodni?.kroky ?? []);
  const [otevreny, setOtevreny] = useState<string | null>(() => puvodni?.kroky[0]?.id ?? null);
  const [stavUlozeni, setStavUlozeni] = useState<'ok' | 'ceka' | 'uklada' | 'chyba'>('ok');
  const [tazeny, setTazeny] = useState<number | null>(null);
  const [cilTahu, setCilTahu] = useState<number | null>(null);
  const [dragPovolen, setDragPovolen] = useState<number | null>(null);
  const aktualni = useRef({ nazev, kroky });
  aktualni.current = { nazev, kroky };
  const spinavy = useRef(false);
  const casovac = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const bezi = useRef<Promise<void>>(Promise.resolve());

  const ulozit = useCallback(async () => {
    clearTimeout(casovac.current);
    if (!spinavy.current) return;
    spinavy.current = false;
    const { nazev: n, kroky: k } = aktualni.current;
    setStavUlozeni('uklada');
    bezi.current = bezi.current.then(async () => {
      try {
        await api.ulozitScenar(c.id, { id: scenarId, nazev: n.trim() || 'Bez názvu', kroky: k });
        c.upravit((s) => ({ ...s, scenare: s.scenare.map((x) => (x.id === scenarId ? { ...x, nazev: n.trim() || 'Bez názvu', kroky: k } : x)) }));
        setStavUlozeni(spinavy.current ? 'ceka' : 'ok');
      } catch (e) {
        spinavy.current = true;
        setStavUlozeni('chyba');
        c.chyba('Nepodařilo se uložit scénář', e);
      }
    });
    await bezi.current;
  }, [c, scenarId]);

  const zmenaDat = useCallback(
    (fn: () => void) => {
      fn();
      spinavy.current = true;
      setStavUlozeni('ceka');
      clearTimeout(casovac.current);
      casovac.current = setTimeout(() => void ulozit(), 900);
    },
    [ulozit],
  );

  useEffect(
    () => () => {
      clearTimeout(casovac.current);
    },
    [],
  );

  const zavrit = async () => {
    await ulozit();
    c.obnovit();
    onZavrit();
  };
  const hrat = async () => {
    await ulozit();
    c.obnovit();
    onHrat();
  };

  const upravKrok = (i: number, k: KrokScenare) => zmenaDat(() => setKroky((x) => x.map((y, j) => (j === i ? k : y))));
  const presun = (z: number, na: number) => {
    if (na < 0 || na >= kroky.length || z === na) return;
    zmenaDat(() =>
      setKroky((x) => {
        const n = [...x];
        const [k] = n.splice(z, 1);
        n.splice(na, 0, k);
        return n;
      }),
    );
  };
  const pridat = () => {
    const k = novyKrok();
    zmenaDat(() => setKroky((x) => [...x, k]));
    setOtevreny(k.id);
    setTimeout(() => document.getElementById(`sr-krok-${k.id}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 80);
  };

  const minuty = celkoveMinuty(kroky);

  return (
    <Sheet
      nadpis={`Scénář: ${nazev || 'Bez názvu'}`}
      onZavrit={() => void zavrit()}
      plny
      siroky
      extra={<span className={`sr-ulozeno ${stavUlozeni}`}>{stavUlozeni === 'ok' ? '✓ Uloženo' : stavUlozeni === 'chyba' ? '⚠ Neuloženo' : 'Ukládám…'}</span>}
    >
      <label className="ov-pole">
        <span>Název sezení</span>
        <input type="text" value={nazev} maxLength={80} placeholder="Např. Sezení 1 – Příjezd do Bryn Shanderu" onChange={(e) => zmenaDat(() => setNazev(e.target.value))} />
      </label>
      <div className="sr-souhrn">
        <span>
          {kroky.length} {kroky.length === 1 ? 'krok' : kroky.length >= 2 && kroky.length <= 4 ? 'kroky' : 'kroků'}
        </span>
        <span>{minuty ? `celkem asi ${formatMinut(minuty)}` : 'délka neuvedena'}</span>
        <button type="button" className="ov-tl zlate maly" disabled={!kroky.length} onClick={() => void hrat()}>
          ▶ Hrát
        </button>
      </div>

      {kroky.length === 0 && <p className="ov-prazdno">Zatím žádné kroky. Přidej první: co se ukáže na TV a co si k tomu chceš připomenout.</p>}
      <ol className="sr-kroky">
        {kroky.map((k, i) => (
            <KrokKarta
              key={k.id}
              c={c}
              krok={k}
              index={i}
              pocet={kroky.length}
              otevreny={otevreny === k.id}
              onPrepni={() => setOtevreny(otevreny === k.id ? null : k.id)}
              onZmena={(n) => upravKrok(i, n)}
              onNahoru={() => presun(i, i - 1)}
              onDolu={() => presun(i, i + 1)}
              onKopie={() => {
                const kop = kopieKroku(k);
                zmenaDat(() =>
                  setKroky((x) => {
                    const n = [...x];
                    n.splice(i + 1, 0, kop);
                    return n;
                  }),
                );
                setOtevreny(kop.id);
              }}
              onSmazat={() => {
                if (!window.confirm(`Opravdu smazat krok ${i + 1}${k.nazev ? ` „${k.nazev}“` : ''}?`)) return;
                zmenaDat(() => setKroky((x) => x.filter((_, j) => j !== i)));
              }}
              drag={{
                povolen: dragPovolen === i || tazeny === i,
                povolit: (v) => setDragPovolen(v ? i : null),
                zacit: () => setTazeny(i),
                konec: () => {
                  setTazeny(null);
                  setCilTahu(null);
                },
                nad: (e) => {
                  if (tazeny === null) return;
                  e.preventDefault();
                  if (cilTahu !== i) setCilTahu(i);
                },
                pustit: () => {
                  if (tazeny !== null) presun(tazeny, i);
                  setTazeny(null);
                  setCilTahu(null);
                },
                cil: cilTahu === i && tazeny !== null && tazeny !== i,
              }}
            />
        ))}
      </ol>
      <button type="button" className="ov-tl siroke" onClick={pridat}>
        ＋ Přidat krok
      </button>
      <button type="button" className="ov-tl zlate siroke" onClick={() => void zavrit()}>
        Hotovo
      </button>
    </Sheet>
  );
}
