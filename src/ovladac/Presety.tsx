import { useRef, useState } from 'react';
import { api } from '../api';
import type { Preset, Stav } from '../types';
import { haptika, Sekce, Sheet } from './Komponenty';
import type { Ctx } from './Komponenty';

const IKONY = ['🏰', '🍺', '⚔️', '🐉', '🌲', '🕯️', '💀', '🌊', '❄️', '🔥', '🌙', '☀️', '🏔️', '🕳️', '👑', '🎭', '🛡️', '🧙', '🌧️', '⛺'];

type Cast = 'obraz' | 'hudba' | 'ambience' | 'atmosfera' | 'svetlo' | 'text';
const CASTI: { klic: Cast; popisek: string; klice: (keyof Preset['data'])[] }[] = [
  { klic: 'obraz', popisek: 'Obraz / mapa', klice: ['rezim', 'scena', 'mapa', 'prizpusobeni', 'kenBurns'] },
  { klic: 'hudba', popisek: 'Hudba', klice: ['hudba'] },
  { klic: 'ambience', popisek: 'Ambience', klice: ['ambience'] },
  { klic: 'atmosfera', popisek: 'Atmosféra', klice: ['atmosfera', 'intenzita'] },
  { klic: 'svetlo', popisek: 'Světlo', klice: ['tma', 'nadech'] },
  { klic: 'text', popisek: 'Text', klice: ['text'] },
];

function sestavit(stav: Stav, casti: Cast[]): Preset['data'] {
  const d: Record<string, unknown> = {};
  for (const k of casti) {
    for (const klic of CASTI.find((c) => c.klic === k)!.klice) {
      d[klic] = klic === 'hudba' ? { ...stav.hudba, prehravat: true } : (stav as unknown as Record<string, unknown>)[klic];
    }
  }
  return d as Preset['data'];
}

function vychoziCasti(stav: Stav, preset?: Preset): Cast[] {
  if (preset) return CASTI.filter((c) => c.klice.some((k) => k in preset.data)).map((c) => c.klic);
  const r: Cast[] = ['obraz', 'atmosfera', 'svetlo'];
  if (stav.hudba.zdroj) r.push('hudba');
  if (stav.ambience.length) r.push('ambience');
  if (stav.text.viditelny) r.push('text');
  return r;
}

function UlozitList({ c, preset, onZavrit }: { c: Ctx; preset?: Preset; onZavrit: () => void }) {
  const [nazev, setNazev] = useState(preset?.nazev ?? '');
  const [ikona, setIkona] = useState(preset?.ikona ?? '🏰');
  const [casti, setCasti] = useState<Cast[]>(() => vychoziCasti(c.stav, preset));
  const [pracuje, setPracuje] = useState(false);

  const prepni = (k: Cast) => setCasti((x) => (x.includes(k) ? x.filter((y) => y !== k) : [...x, k]));

  const ulozit = async () => {
    if (!nazev.trim() || !casti.length) return;
    setPracuje(true);
    try {
      await api.ulozitPreset(c.id, { id: preset?.id, nazev: nazev.trim(), ikona: ikona.trim() || '🎬', data: sestavit(c.stav, casti) });
      c.info(preset ? 'Scéna přepsána' : 'Scéna uložena');
      c.obnovit();
      onZavrit();
    } catch (e) {
      c.chyba('Nepodařilo se uložit scénu', e);
      setPracuje(false);
    }
  };

  return (
    <Sheet nadpis={preset ? 'Přepsat aktuálním stavem' : 'Uložit aktuální jako scénu'} siroky onZavrit={onZavrit}>
      <label className="ov-pole">
        <span>Název</span>
        <input type="text" value={nazev} onChange={(e) => setNazev(e.target.value)} placeholder="Např. Hospoda U Lva" maxLength={60} autoFocus={!preset} />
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
      <div className="ov-podnadpis">Co uložit</div>
      <div className="pr-casti">
        {CASTI.map((k) => (
          <button key={k.klic} type="button" role="checkbox" aria-checked={casti.includes(k.klic)} className={`pr-cast ${casti.includes(k.klic) ? 'aktivni' : ''}`} onClick={() => prepni(k.klic)}>
            <span>{casti.includes(k.klic) ? '☑' : '☐'}</span> {k.popisek}
          </button>
        ))}
      </div>
      <button type="button" className="ov-tl zlate siroke" disabled={pracuje || !nazev.trim() || !casti.length} onClick={ulozit}>
        {pracuje ? 'Ukládám…' : 'Uložit'}
      </button>
    </Sheet>
  );
}

export default function Presety({ c }: { c: Ctx }) {
  const presety = [...c.stul.presety].sort((a, b) => a.poradi - b.poradi);
  const [menu, setMenu] = useState<Preset | null>(null);
  const [uloz, setUloz] = useState<null | { preset?: Preset }>(null);
  const [aktivni, setAktivni] = useState<number | null>(null);
  const casovac = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const dlouhe = useRef(false);

  const pouzit = async (p: Preset) => {
    haptika(20);
    setAktivni(p.id);
    try {
      await api.pouzitPreset(c.id, p.id);
      c.obnovit();
      c.info(`Scéna: ${p.nazev}`);
    } catch (e) {
      c.chyba('Nepodařilo se použít scénu', e);
    }
  };

  const prejmenovat = async (p: Preset) => {
    setMenu(null);
    const novy = window.prompt('Nový název scény', p.nazev)?.trim();
    if (!novy || novy === p.nazev) return;
    try {
      await api.ulozitPreset(c.id, { id: p.id, nazev: novy, ikona: p.ikona, data: p.data });
      c.obnovit();
    } catch (e) {
      c.chyba('Nepodařilo se přejmenovat scénu', e);
    }
  };

  const smazat = async (p: Preset) => {
    setMenu(null);
    if (!window.confirm(`Opravdu smazat scénu „${p.nazev}“?`)) return;
    c.upravit((s) => ({ ...s, presety: s.presety.filter((x) => x.id !== p.id) }));
    try {
      await api.smazatPreset(c.id, p.id);
      c.obnovit();
    } catch (e) {
      c.chyba('Nepodařilo se smazat scénu', e);
      c.obnovit();
    }
  };

  return (
    <Sekce klic="presety" nadpis="Připravené scény" tip="Uloží najednou obraz nebo mapu, hudbu, ambienci, atmosféru, světlo a text. Jedním ťuknutím pak celou náladu zase obnovíš.">
      {presety.length === 0 ? (
        <p className="ov-prazdno">Zatím žádné. Nastav obraz, hudbu a atmosféru a ulož je jako scénu jedním ťuknutím.</p>
      ) : (
        <div className="pr-mrizka">
          {presety.map((p) => (
            <div key={p.id} className={`pr-karta ${aktivni === p.id ? 'aktivni' : ''}`}>
              <button
                type="button"
                className="pr-hlavni"
                onPointerDown={() => {
                  dlouhe.current = false;
                  clearTimeout(casovac.current);
                  casovac.current = setTimeout(() => {
                    dlouhe.current = true;
                    haptika(20);
                    setMenu(p);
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
                  pouzit(p);
                }}
              >
                <span className="pr-ikona-velka">{p.ikona || '🎬'}</span>
                <span className="pr-nazev">{p.nazev}</span>
              </button>
              <button type="button" className="pr-menu" aria-label={`Možnosti: ${p.nazev}`} onClick={() => setMenu(p)}>
                ⋯
              </button>
            </div>
          ))}
        </div>
      )}
      <button type="button" className="ov-tl siroke" onClick={() => setUloz({})}>
        ＋ Uložit aktuální jako scénu
      </button>

      {menu && (
        <Sheet nadpis={`${menu.ikona} ${menu.nazev}`} onZavrit={() => setMenu(null)}>
          <div className="ov-menu-seznam">
            <button type="button" className="ov-tl zlate" onClick={() => { const p = menu; setMenu(null); pouzit(p); }}>
              Použít
            </button>
            <button type="button" className="ov-tl" onClick={() => prejmenovat(menu)}>
              Přejmenovat
            </button>
            <button type="button" className="ov-tl" onClick={() => { const p = menu; setMenu(null); setUloz({ preset: p }); }}>
              Přepsat aktuálním stavem
            </button>
            <button type="button" className="ov-tl nebezpecne" onClick={() => smazat(menu)}>
              Smazat
            </button>
          </div>
        </Sheet>
      )}
      {uloz && <UlozitList c={c} preset={uloz.preset} onZavrit={() => setUloz(null)} />}
    </Sekce>
  );
}
